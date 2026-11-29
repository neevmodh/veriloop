"""Simulation check: run a cocotb testbench on a DUT (golden or mutant) with a hard wall-clock timeout."""
from __future__ import annotations

import json
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from pathlib import Path


@dataclass
class SimResult:
    compiled: bool = False
    timed_out: bool = False
    tests: list[dict] = field(default_factory=list)
    error: str = ""

    @property
    def ran(self) -> bool:
        return self.compiled and not self.error and bool(self.tests)

    @property
    def all_passed(self) -> bool:
        return self.ran and all(t["passed"] for t in self.tests)

    @property
    def failed_tests(self) -> list[dict]:
        return [t for t in self.tests if not t["passed"]]


def run_testbench(dut: Path, top: str, tb_dir: Path, module: str, workdir: Path, timeout: int = 60, seed: int = 1, waves: bool = False) -> SimResult:
    workdir.mkdir(parents=True, exist_ok=True)
    out = workdir / "result.json"
    out.unlink(missing_ok=True)
    cmd = [
        sys.executable, "-m", "backend.checks.sim_worker",
        "--dut", str(dut.resolve()), "--top", top, "--tb-dir", str(tb_dir.resolve()),
        "--module", module, "--build", str((workdir / "build").resolve()),
        "--out", str(out.resolve()), "--seed", str(seed),
    ] + (["--waves"] if waves else [])
    try:
        env = {k: v for k, v in os.environ.items() if not k.startswith("PYTEST")}  # cocotb changes behaviour under pytest
        subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, cwd=Path(__file__).resolve().parents[2], env=env)
    except subprocess.TimeoutExpired:
        return SimResult(compiled=True, timed_out=True, error=f"simulation exceeded {timeout}s (possible hang)")
    if not out.exists():
        return SimResult(error="simulator produced no result")
    d = json.loads(out.read_text())
    return SimResult(compiled=d["compiled"], tests=d["tests"], error=d["error"])


@dataclass
class MutationReport:
    total: int = 0
    distinguishable: int = 0
    killed: int = 0
    survivors: list = field(default_factory=list)  # Mutant objects the testbench missed
    equivalent_within_bound: int = 0
    invalid: int = 0  # mutants that did not compile
    inconclusive: int = 0  # formal and simulation both gave no verdict: excluded from the score
    per_mutant: list[dict] = field(default_factory=list)

    @property
    def kill_rate(self) -> float:
        return self.killed / self.distinguishable if self.distinguishable else 0.0


def mutation_score(mutants, top: str, tb_dir: Path, module: str, workdir: Path, timeout: int = 60, jobs: int = 4) -> MutationReport:
    """Run the testbench on every mutant. Killed = any test fails, errors at runtime, or hangs."""
    rep = MutationReport(total=len(mutants))

    def one(m):
        return m, run_testbench(m.path, top, tb_dir, module, workdir / f"m{m.id:03d}", timeout=timeout)

    with ThreadPoolExecutor(max_workers=jobs) as ex:
        results = list(ex.map(one, mutants))
    for m, r in results:
        entry = {"id": m.id, "category": m.category, "operator": m.operator, "line": m.line, "original": m.original, "mutated": m.mutated, "distinguishable": m.distinguishable, "trace": m.trace}
        if m.distinguishable is False:
            rep.equivalent_within_bound += 1
            entry["status"] = "equivalent_within_bound"
        elif m.distinguishable is None:
            rep.inconclusive += 1
            entry["status"] = "inconclusive"
        elif not r.compiled:
            rep.invalid += 1
            entry["status"] = "invalid_mutant"
        else:
            rep.distinguishable += 1
            killed = r.timed_out or bool(r.error) or bool(r.failed_tests)
            entry["status"] = "killed" if killed else "survived"
            entry["by"] = [t["name"] for t in r.failed_tests] or (["timeout"] if r.timed_out else ["runtime-error"] if r.error else [])
            if killed:
                rep.killed += 1
            else:
                rep.survivors.append(m)
        rep.per_mutant.append(entry)
    return rep
