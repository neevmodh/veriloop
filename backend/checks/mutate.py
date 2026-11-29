"""Mutant set builder: source-level mutants, compile-checked, formally classified, counterexamples replayed.

`split` is 'train' (shown to the model as feedback) or 'heldout' (used only for scoring); the two
halves of the candidate pool are disjoint by construction (see srcmutate.partition).
"""
from __future__ import annotations

import json
import shutil
import subprocess
from concurrent.futures import ThreadPoolExecutor
from dataclasses import asdict, dataclass, field
from pathlib import Path

from . import formal, srcmutate
from .replay import random_search, replay
from .rtl_info import ports as rtl_ports


class MutateError(RuntimeError):
    pass


@dataclass
class Mutant:
    id: int
    category: str
    operator: str
    line: int
    original: str
    mutated: str
    path: Path
    split: str = "train"
    distinguishable: bool | None = None   # None = inconclusive; False = equivalent within bound
    trace: dict | None = None              # replayed golden-vs-bug trace (only when distinguishable)
    meta: dict = field(default_factory=dict)

    @property
    def description(self) -> str:
        return f"line {self.line}: {self.operator}"

    def public(self) -> dict:
        d = asdict(self)
        d["path"] = str(self.path)
        return d


def _compiles(path: Path) -> bool:
    return subprocess.run(["iverilog", "-g2012", "-t", "null", str(path)], capture_output=True, timeout=30).returncode == 0


def build(rtl: Path, top: str, workdir: Path, split: str, n: int, seed: int = 0, jobs: int = 8) -> list[Mutant]:
    """Create up to `n` valid mutants of `rtl` from the given split, classify them and replay counterexamples."""
    for tool in ("yosys", "iverilog"):
        if shutil.which(tool) is None:
            raise MutateError(f"{tool} not found on PATH (install OSS CAD Suite or `brew install yosys icarus-verilog`).")
    workdir.mkdir(parents=True, exist_ok=True)
    gold = workdir / "golden.v"
    src = rtl.read_text()
    gold.write_text(src)
    P = rtl_ports(gold, top)
    cache = workdir / f"mutants_{split}_{n}_{seed}.json"
    if cache.exists():
        d = json.loads(cache.read_text())
        if d.get("src_hash") == hash(src) and all(Path(m["path"]).exists() for m in d["mutants"]):
            return [Mutant(**{**m, "path": Path(m["path"])}) for m in d["mutants"]]

    raw = srcmutate.sample(src, split, n, seed)
    muts: list[Mutant] = []
    for r in raw:
        p = workdir / f"m_{split}_{len(muts):03d}.v"
        p.write_text(r.source)
        if _compiles(p):
            muts.append(Mutant(len(muts), r.category, r.operator, r.line, r.original_line, r.mutated_line, p, split))
        else:
            p.unlink(missing_ok=True)

    def classify(m: Mutant) -> Mutant:
        try:
            v = formal.check(gold, m.path, top, P, workdir)
        except (subprocess.TimeoutExpired, OSError):
            return m
        m.distinguishable = v.distinguishable
        if v.distinguishable is False:
            # Second opinion: a bounded proof can miss deep behaviour. If random simulation separates
            # them, the mutant is a real bug and must not be silently excluded from the score.
            try:
                t = random_search(gold, m.path, top, P, workdir, steps=2000, seed=11)
            except (subprocess.TimeoutExpired, OSError):
                t = None
            if t:
                m.trace, m.distinguishable = t, True
                m.meta["method"] = "random-simulation"
                m.meta["bound_missed"] = True
            return m
        if v.distinguishable is None:  # SAT cannot model it (latch, ...): differential simulation instead
            try:
                m.trace = random_search(gold, m.path, top, P, workdir)
            except (subprocess.TimeoutExpired, OSError):
                m.trace = None
            m.distinguishable = True if m.trace else None
            m.meta["method"] = "random-simulation"
            return m
        if v.distinguishable and v.inputs:
            try:
                m.trace = replay(gold, m.path, top, P, v.inputs, workdir)
            except (subprocess.TimeoutExpired, OSError):
                m.trace = None
            if m.trace is None:  # solver says different but simulation disagrees: try random stimulus
                try:
                    m.trace = random_search(gold, m.path, top, P, workdir)
                except (subprocess.TimeoutExpired, OSError):
                    m.trace = None
                m.meta["method"] = "random-simulation"
                if m.trace is None:
                    # Not reproducible in a real simulator, so no testbench could ever kill it:
                    # treat as inconclusive (excluded from the score, reported separately).
                    m.distinguishable = None
                    m.meta["unreproducible"] = True
        return m

    with ThreadPoolExecutor(max_workers=jobs) as ex:
        muts = list(ex.map(classify, muts))
    cache.write_text(json.dumps({"src_hash": hash(src), "mutants": [m.public() for m in muts]}))
    return muts
