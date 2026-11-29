"""Shared scoring: every system's testbench is graded identically (same golden, same held-out mutants)."""
from __future__ import annotations

import json
from dataclasses import asdict, dataclass, field
from pathlib import Path

from backend.checks.mutate import Mutant, classify, generate_mutants
from backend.checks.simulate import MutationReport, mutation_score, run_testbench

HELDOUT_SEED = 2
TRAIN_SEED = 1


@dataclass
class Problem:
    name: str
    dir: Path
    top: str
    spec: str
    golden: Path
    kind: str = "unknown"

    @classmethod
    def load(cls, d: Path) -> "Problem":
        meta = json.loads((d / "meta.json").read_text())
        return cls(d.name, d, meta["top"], (d / "spec.md").read_text(), d / "golden.v", meta.get("kind", "unknown"))


@dataclass
class Score:
    compiles: bool = False
    golden_pass: bool = False          # passes golden under every seed (no flaky/over-strict tb)
    golden_seeds_passed: int = 0
    kill_rate: float = 0.0
    killed: int = 0
    distinguishable: int = 0
    equivalent: int = 0
    invalid: int = 0
    note: str = ""
    per_mutant: list[dict] = field(default_factory=list)

    def as_dict(self, full: bool = False) -> dict:
        d = asdict(self)
        if not full:
            d.pop("per_mutant")
        return d


def get_mutants(problem: Problem, seed: int, n: int, cache: Path) -> list[Mutant]:
    """Deterministic mutant set, formally filtered; cached so all systems see the same bugs."""
    wd = cache / f"{problem.name}_s{seed}_n{n}"
    ms = generate_mutants(problem.golden, problem.top, wd, n=n, seed=seed)
    return classify(problem.golden, problem.top, ms, wd)


def write_tb(tb_source: str, d: Path, module: str = "tb_gen") -> Path:
    d.mkdir(parents=True, exist_ok=True)
    (d / f"{module}.py").write_text(tb_source)
    return d


def check_golden(problem: Problem, tb_dir: Path, work: Path, seeds=(1, 2, 3), module: str = "tb_gen"):
    last = None
    passed = 0
    for s in seeds:
        r = run_testbench(problem.golden, problem.top, tb_dir, module, work / f"golden_s{s}", seed=s)
        last = r
        if r.all_passed:
            passed += 1
        else:
            break
    return passed, last


def score_testbench(problem: Problem, tb_source: str, work: Path, mutants: list[Mutant], module: str = "tb_gen") -> Score:
    tb_dir = write_tb(tb_source, work / "tb", module)
    passed, last = check_golden(problem, tb_dir, work, module=module)
    sc = Score(compiles=bool(last and last.compiled), golden_seeds_passed=passed, golden_pass=passed == 3)
    if not sc.golden_pass:
        sc.note = (last.error or "; ".join(f"{t['name']}: {t['message']}" for t in last.failed_tests))[:300] if last else "no result"
        return sc
    rep: MutationReport = mutation_score(mutants, problem.top, tb_dir, module, work / "mut")
    sc.kill_rate, sc.killed, sc.distinguishable = rep.kill_rate, rep.killed, rep.distinguishable
    sc.equivalent, sc.invalid, sc.per_mutant = rep.equivalent_within_bound, rep.invalid, rep.per_mutant
    return sc
