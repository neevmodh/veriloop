import json
import shutil
from pathlib import Path

import pytest

from backend.agnes.client import Ledger
from backend.pipeline.run import run_baseline, run_veriloop
from backend.pipeline.score import Problem
from backend.pipeline.spec_extract import SpecError, extract_plan

pytestmark = pytest.mark.skipif(shutil.which("yosys") is None or shutil.which("iverilog") is None, reason="EDA tools missing")
PROB = Path(__file__).resolve().parents[2] / "eval/problems/counter"
REF = (PROB / "ref_tb.py").read_text()

PLAN = {
    "module": "counter", "clock": "clk", "reset": {"name": "rst", "active": "high", "sync": True},
    "requirements": [
        {"id": "R1", "text": "sync reset clears count", "source_quote": "if `rst` is high the counter is cleared to 0"},
        {"id": "R2", "text": "counts up/down modulo 16", "source_quote": "increments when `up` is 1 and decrements when `up` is 0"},
        {"id": "R3", "text": "holds when disabled", "source_quote": "`count` holds its value"},
        {"id": "R4", "text": "wrap flag", "source_quote": "`wrap` is a combinational output"},
        {"id": "R5", "text": "hallucinated", "source_quote": "this sentence is not in the spec"},
    ],
    "ambiguities": [],
}
BROKEN = "import cocotb\n@cocotb.test()\nasync def test_R1_x(dut):\n    assert False, 'wrong expectation'\n"
# Weak: only checks reset, so it passes golden but misses most mutants
WEAK = REF.split("@cocotb.test()\nasync def test_R2")[0] + "\n" + "\n".join(
    f"@cocotb.test()\nasync def test_R{i}_stub(dut):\n    await start(dut)\n" for i in (2, 3, 4)
)


class Scripted:
    """Stand-in for Agnes: replies by tag, so the loop logic is tested without network."""

    def __init__(self, tb_by_tag):
        self.ledger = Ledger()
        self.tb_by_tag = tb_by_tag
        self.calls = []

    def chat(self, messages, temperature=0.2, max_tokens=8000, tag=""):
        self.calls.append(tag)
        self.ledger.calls += 1
        if tag.startswith("spec_extract"):
            return json.dumps(PLAN)
        return "```python\n" + self.tb_by_tag[tag if tag in self.tb_by_tag else "default"].pop(0) + "```"


def test_quote_verification_flags_hallucinated_requirement():
    c = Scripted({})
    plan = extract_plan(c, (PROB / "spec.md").read_text())
    verified = {r.id: r.quote_verified for r in plan.requirements}
    assert verified == {"R1": True, "R2": True, "R3": True, "R4": True, "R5": False}


def test_short_spec_is_rejected_clearly():
    with pytest.raises(SpecError, match="too short"):
        extract_plan(Scripted({}), "a counter")


def test_full_loop_repairs_golden_then_strengthens(tmp_path):
    c = Scripted({"generate_tb": [BROKEN], "repair_golden": [WEAK], "repair_mutants": [REF]})
    rec = run_veriloop(c, Problem.load(PROB), tmp_path, max_repairs=4, n_train=20, n_heldout=20, progress=lambda *_: None)
    kinds = [a.kind for a in rec.attempts]
    assert rec.status == "ok", rec.error
    assert c.calls == ["spec_extract", "generate_tb", "repair_golden", "repair_mutants"]
    assert [a.golden_pass for a in rec.attempts] == [False, True, True]
    assert rec.attempts[1].train_kill_rate < rec.attempts[2].train_kill_rate  # improvement across attempts
    assert rec.score["golden_pass"] and rec.score["kill_rate"] > 0.9
    assert kinds == ["initial", "repair_golden", "strengthen"]


def test_baseline_scores_weak_tb_lower(tmp_path):
    c = Scripted({"baseline": [WEAK]})
    rec = run_baseline(c, Problem.load(PROB), tmp_path, n_heldout=20, progress=lambda *_: None)
    assert rec.status == "ok" and rec.score["golden_pass"] and rec.score["kill_rate"] < 0.7


def test_gives_up_with_golden_failed_when_never_fixed(tmp_path):
    c = Scripted({"generate_tb": [BROKEN], "repair_golden": [BROKEN] * 5})
    rec = run_veriloop(c, Problem.load(PROB), tmp_path, max_repairs=2, n_train=10, n_heldout=10, progress=lambda *_: None)
    assert rec.status == "golden_failed"


def test_multi_tag_test_names_cover_all_requirements():
    from backend.export import req_tags
    assert req_tags("test_R2_R3_fill_and_overflow") == ["R2", "R3"]
    assert req_tags("test_R10_x") == ["R10"] and req_tags("test_random_vs_model") == []
