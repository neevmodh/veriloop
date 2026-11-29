import shutil
import subprocess
from pathlib import Path

import pytest

from backend.checks.mutate import Mutant, check_distinguishable, generate_mutants

pytestmark = pytest.mark.skipif(shutil.which("yosys") is None, reason="yosys not installed")
GOLDEN = Path(__file__).resolve().parents[2] / "eval/problems/counter/golden.v"


@pytest.fixture()
def work(tmp_path):
    generate_mutants(GOLDEN, "counter", tmp_path, n=1)  # stages golden.v in tmp_path
    return tmp_path


def _variant(work, name, old, new):
    p = work / name
    p.write_text(GOLDEN.read_text().replace(old, new))
    return Mutant(0, "manual", name, p)


def test_generates_mutants(tmp_path):
    ms = generate_mutants(GOLDEN, "counter", tmp_path, n=10)
    assert 5 <= len(ms) <= 10 and all(m.path.exists() for m in ms)


def test_identical_design_is_not_distinguishable(work):
    (work / "_n.ys").write_text("read_verilog golden.v\nhierarchy -top counter\nproc\nopt_clean\nwrite_verilog -noattr same.v\n")
    subprocess.run(["yosys", "-q", "-s", "_n.ys"], cwd=work, check=True)
    assert check_distinguishable(GOLDEN, Mutant(0, "n", "same", work / "same.v"), "counter", work) is False


def test_equivalent_rewrite_is_not_distinguishable(work):
    m = _variant(work, "eq.v", "count + 4'd1", "count - 4'hF")
    assert check_distinguishable(GOLDEN, m, "counter", work) is False


def test_real_bug_is_distinguishable(work):
    m = _variant(work, "bug.v", "count + 4'd1", "count + 4'd2")
    assert check_distinguishable(GOLDEN, m, "counter", work) is True
