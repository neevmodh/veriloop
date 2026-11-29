"""Mutation generation with Yosys `mutate`, plus a bounded formal filter for equivalent mutants.

A mutant is a copy of the golden RTL with one injected fault (inverted bit, stuck-at, control flip).
A good testbench must FAIL on every mutant that is observably different from the golden design.
Mutants that BMC cannot distinguish within the bound are labelled `equivalent_within_bound` and are
excluded from the denominator (reported separately, never silently dropped).
"""
from __future__ import annotations

import re
import shutil
import subprocess
from dataclasses import dataclass
from pathlib import Path


class MutateError(RuntimeError):
    pass


@dataclass
class Mutant:
    id: int
    mode: str
    description: str
    path: Path
    wire: str | None = None
    distinguishable: bool | None = None  # None = not checked / inconclusive


def _yosys(script: str, cwd: Path, timeout: int = 60) -> str:
    sfile = cwd / "_run.ys"
    sfile.write_text(script)
    try:
        p = subprocess.run(
            ["yosys", "-q", "-s", sfile.name], cwd=cwd, capture_output=True, text=True, timeout=timeout
        )
    except subprocess.TimeoutExpired as e:
        raise MutateError("yosys timed out") from e
    if p.returncode != 0:
        raise MutateError(f"yosys failed: {(p.stderr or p.stdout).strip()[:500]}")
    return p.stdout


def generate_mutants(rtl: Path, top: str, workdir: Path, n: int = 40, seed: int = 1) -> list[Mutant]:
    """Create up to `n` single-fault mutants of `rtl` (top module `top`)."""
    if shutil.which("yosys") is None:
        raise MutateError("yosys not found on PATH (install OSS CAD Suite or `brew install yosys`).")
    workdir.mkdir(parents=True, exist_ok=True)
    src = workdir / "golden.v"
    shutil.copyfile(rtl, src)  # relative path keeps yosys cell names short and portable
    prep = f"read_verilog golden.v\nhierarchy -top {top}\nproc\nopt_clean\n"
    _yosys(prep + f"mutate -list {n} -seed {seed} -o muts.txt\n", workdir)
    lines = [l.strip() for l in (workdir / "muts.txt").read_text().splitlines() if l.strip().startswith("mutate")]
    mutants: list[Mutant] = []
    for i, line in enumerate(lines):
        out = workdir / f"mut_{i:03d}.v"
        try:
            _yosys(prep + line + f"\nwrite_verilog -noattr {out.name}\n", workdir)
        except MutateError:
            continue
        mode = re.search(r"-mode (\S+)", line)
        wire = re.search(r"-wire (\S+)", line)
        desc = f"{mode.group(1) if mode else '?'}" + (f" on {wire.group(1)}" if wire else "")
        mutants.append(Mutant(id=i, mode=mode.group(1) if mode else "?", description=desc, path=out, wire=wire.group(1) if wire else None))
    return mutants


def check_distinguishable(golden: Path, mutant: Mutant, top: str, workdir: Path, depth: int = 24) -> bool | None:
    """Bounded model check: True if some input sequence (<= depth cycles) separates mutant from golden."""
    script = f"""
read_verilog golden.v
proc
rename {top} gold
read_verilog {mutant.path.name}
proc
rename {top} mut
miter -equiv -flatten -make_assert gold mut miter
hierarchy -top miter
sat -seq {depth} -set-init-zero -prove-asserts -verify -show-inputs
"""
    sfile = workdir / "_eq.ys"
    sfile.write_text(script)
    p = subprocess.run(["yosys", "-s", sfile.name], cwd=workdir, capture_output=True, text=True, timeout=120)
    log = p.stdout + p.stderr
    if "SAT proof finished - no model found: SUCCESS" in log:
        return False  # proved: no input sequence within the bound separates them
    if "SAT proof finished - model found: FAIL" in log:
        return True  # counterexample: the mutant is observably different
    return None  # setup failed or solver gave no verdict: inconclusive


def classify(golden: Path, top: str, mutants: list[Mutant], workdir: Path, depth: int = 24) -> list[Mutant]:
    for m in mutants:
        try:
            m.distinguishable = check_distinguishable(golden, m, top, workdir, depth)
        except (subprocess.TimeoutExpired, OSError):
            m.distinguishable = None
    return mutants
