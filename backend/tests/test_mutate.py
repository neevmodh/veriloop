import shutil
from pathlib import Path

import pytest

from backend.checks import srcmutate
from backend.checks.mutate import build
from backend.checks.formal import detect_clock, detect_reset

pytestmark = pytest.mark.skipif(shutil.which("yosys") is None or shutil.which("iverilog") is None, reason="EDA tools missing")
PROBS = Path(__file__).resolve().parents[2] / "eval/problems"
COUNTER = PROBS / "counter/golden.v"


def test_mutants_are_readable_single_line_changes():
    src = COUNTER.read_text()
    ms = srcmutate.sample(src, "train", 40)
    assert len(ms) >= 10
    for m in ms:
        assert m.original_line != m.mutated_line and m.line >= 1
    ops = {m.operator for m in ms}
    assert any("\u2192" in o for o in ops)


def test_train_and_heldout_pools_are_disjoint():
    for name in ("counter", "fifo", "arbiter", "alu"):
        src = (PROBS / name / "golden.v").read_text()
        t = {m.source for m in srcmutate.sample(src, "train", 200)}
        h = {m.source for m in srcmutate.sample(src, "heldout", 200)}
        assert t and h and not (t & h), name


def test_lexer_ignores_declarations_comments_and_ranges():
    src = "module m(input [7:0] a, output [7:0] y);\n// a + b == 3\nassign y = a + 8'd1; /* x < y */\nendmodule"
    ops = {c.operator for c in srcmutate.candidates(src)}
    assert "+\u2192-" in ops
    assert not any("7" in o and "\u2192" in o and o.startswith("7") for o in ops)  # [7:0] range untouched
    assert all("x" not in o for o in ops)


def test_reset_and_clock_detection():
    P = [{"name": "clk", "dir": "input", "width": 1}, {"name": "rst_n", "dir": "input", "width": 1}]
    assert detect_clock(P) == "clk" and detect_reset(P) == ("rst_n", 0)
    P[1]["name"] = "rst"
    assert detect_reset(P) == ("rst", 1)


def test_build_classifies_and_replays_counterexamples(tmp_path):
    ms = build(COUNTER, "counter", tmp_path, "heldout", 40)
    assert len(ms) >= 10
    dist = [m for m in ms if m.distinguishable]
    assert dist and all(m.trace for m in dist), "every distinguishable mutant carries a reproducible trace"
    t = dist[0].trace
    assert t["steps"][0]["in"]["rst"] == 1 and t["first_diff_step"] >= 2 and t["diff_outputs"]
    assert t["steps"][-1]["gold"] != t["steps"][-1]["bug"]
    # known-equivalent mutants must be recognised, not scored
    assert any(m.distinguishable is False for m in ms)


def test_combinational_design_uses_fallback_when_sat_cannot_model(tmp_path):
    ms = build(PROBS / "alu/golden.v", "alu", tmp_path, "heldout", 60)
    assert all(m.distinguishable is not None for m in ms)


def test_loop_headers_are_never_mutated():
    """`i = i - 1` in a for header would be an infinite loop: not a meaningful bug, and it hangs the tools."""
    src = (PROBS / "arbiter/golden.v").read_text()
    header = "for (i = 1; i <= 4; i = i + 1)"
    assert header in src
    for m in srcmutate.sample(src, "train", 200) + srcmutate.sample(src, "heldout", 200):
        assert header in m.source, f"loop header was mutated: {m.operator}"
