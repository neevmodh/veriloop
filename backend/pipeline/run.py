"""Orchestrators: VeriLoop (extract -> generate -> repair loops) and the single-shot baseline (B0)."""
from __future__ import annotations

import json
import time
from dataclasses import asdict, dataclass, field
from pathlib import Path

from backend.agnes.client import AgnesError
from backend.checks.rtl_info import RtlError, check_compiles, ports
from backend.checks.simulate import mutation_score
from . import generate_tb as gen
from .common import extract_python, prompt
from .score import Problem, Score, check_golden, get_mutants, score_testbench, write_tb
from .spec_extract import Plan, SpecError, extract_plan


@dataclass
class Attempt:
    round: int
    kind: str                      # initial | repair_golden | strengthen
    lint: list[str]
    golden_pass: bool | None = None
    train_kill_rate: float | None = None
    survivors: int | None = None
    tb_source: str = ""


@dataclass
class RunRecord:
    problem: str
    system: str
    kind: str = "generate"
    status: str = "pending"        # ok | golden_failed | error
    error: str = ""
    plan: dict | None = None
    attempts: list[Attempt] = field(default_factory=list)
    final_tb: str = ""
    score: dict | None = None
    ledger: dict = field(default_factory=dict)
    seconds: float = 0.0

    def save(self, out_dir: Path) -> Path:
        out_dir.mkdir(parents=True, exist_ok=True)
        p = out_dir / f"{self.problem}__{self.system}.json"
        p.write_text(json.dumps(asdict(self), indent=2, default=str))
        return p


def _failure_text(last) -> str:
    if last is None:
        return "no simulation result"
    if last.error:
        return last.error
    return "\n".join(f"- {t['name']}: {t['message']}" for t in last.failed_tests) or "unknown failure"


def run_veriloop(client, problem: Problem, work: Path, max_repairs: int = 4, n_train: int = 40, n_heldout: int = 60, progress=print) -> RunRecord:
    rec = RunRecord(problem.name, "veriloop")
    rec.kind = "generate"
    t0 = time.monotonic()
    try:
        progress("stage:validate|Checking the RTL compiles and reading its ports")
        check_compiles(problem.golden)
        plist = ports(problem.golden, problem.top)
        progress("stage:plan|Agnes is extracting numbered requirements from the spec")
        plan: Plan = extract_plan(client, problem.spec, plist, problem.top)
        rec.plan = asdict(plan)
        progress(f"[{problem.name}] plan: {len(plan.requirements)} requirements, {sum(r.quote_verified for r in plan.requirements)} quotes verified")
        progress("stage:mutants|Building and formally classifying injected bugs")
        train = get_mutants(problem, "train", n_train, work / "mutants")

        progress("stage:generate|Agnes is writing the reference model and cocotb tests")
        tb = gen.generate(client, plan, plist)
        rounds = 0
        produced_by = "initial"
        while True:
            att = Attempt(rounds, produced_by, tb.lint, tb_source=tb.source)
            rec.attempts.append(att)
            if tb.lint and any(l.startswith("syntax") for l in tb.lint):
                att.golden_pass = False
                failure = "; ".join(tb.lint)
            else:
                passed, last = check_golden(problem, write_tb(tb.source, work / f"r{rounds}" / "tb"), work / f"r{rounds}")
                att.golden_pass = passed == 3
                failure = _failure_text(last)
            if not att.golden_pass:
                progress(f"stage:repair|Round {rounds}: testbench fails the known-good RTL, asking Agnes to fix it")
                if rounds >= max_repairs:
                    rec.status = "golden_failed"
                    break
                rounds += 1
                tb = gen.repair_after_golden_failure(client, plan, tb.source, failure)
                produced_by = "repair_golden"
                continue
            rep = mutation_score(train, problem.top, work / f"r{rounds}" / "tb", "tb_gen", work / f"r{rounds}" / "mut")
            att.train_kill_rate, att.survivors = rep.kill_rate, len(rep.survivors)
            progress(f"stage:mutation|Round {rounds}: passes golden; feedback bugs caught {rep.killed}/{rep.distinguishable} ({rep.kill_rate:.0%})")
            if not rep.survivors or rounds >= max_repairs:
                rec.status = "ok"
                break
            rounds += 1
            surv = [e for e in rep.per_mutant if e["status"] == "survived"]
            tb = gen.strengthen_for_survivors(client, plan, tb.source, surv)
            produced_by = "strengthen"
        rec.final_tb = tb.source
        progress("stage:final|Scoring on held-out bugs the model never saw")
        held = get_mutants(problem, "heldout", n_heldout, work / "mutants")
        sc = score_testbench(problem, tb.source, work / "final", held)
        rec.score = sc.as_dict(full=True)
        if rec.status == "ok" and not sc.golden_pass:
            rec.status = "golden_failed"
    except (AgnesError, SpecError, RtlError, ValueError) as e:
        rec.status, rec.error = "error", f"{type(e).__name__}: {e}"
    rec.ledger, rec.seconds = client.ledger.as_dict(), time.monotonic() - t0
    return rec


def run_baseline(client, problem: Problem, work: Path, n_heldout: int = 60, progress=print) -> RunRecord:
    """B0: one prompt, no plan, no feedback. Same scorer as VeriLoop."""
    rec = RunRecord(problem.name, "baseline")
    t0 = time.monotonic()
    try:
        plist = ports(problem.golden, problem.top)
        p = prompt(
            "baseline_tb", module=problem.top, spec=problem.spec,
            ports=", ".join(f"{x['name']} ({x['dir']}, {x['width']}b)" for x in plist),
        )
        src = extract_python(client.chat([{"role": "user", "content": p}], temperature=0.2, tag="baseline"))
        rec.final_tb = src
        held = get_mutants(problem, "heldout", n_heldout, work / "mutants")
        sc = score_testbench(problem, src, work / "final", held)
        rec.score = sc.as_dict(full=True)
        rec.status = "ok" if sc.golden_pass else "golden_failed"
    except (AgnesError, RtlError, ValueError) as e:
        rec.status, rec.error = "error", f"{type(e).__name__}: {e}"
    rec.ledger, rec.seconds = client.ledger.as_dict(), time.monotonic() - t0
    return rec


def run_audit(problem: Problem, tb_source: str, work: Path, n_each: int = 60, progress=print) -> RunRecord:
    """Grade an EXISTING testbench against the RTL by mutation. Deterministic: needs no Agnes key."""
    rec = RunRecord(problem.name, "audit", kind="audit")
    t0 = time.monotonic()
    try:
        progress("stage:validate|Checking the RTL compiles and reading its ports")
        check_compiles(problem.golden)
        import ast
        try:
            ast.parse(tb_source)
        except SyntaxError as e:
            raise ValueError(f"testbench has a syntax error on line {e.lineno}: {e.msg}") from e
        progress("stage:mutants|Building and formally classifying injected bugs")
        muts = get_mutants(problem, "train", n_each, work / "mutants") + get_mutants(problem, "heldout", n_each, work / "mutants")
        for i, m in enumerate(muts):
            m.id = i
        progress("stage:final|Running your testbench against the golden RTL and every injected bug")
        sc = score_testbench(problem, tb_source, work / "final", muts)
        rec.final_tb, rec.score = tb_source, sc.as_dict(full=True)
        rec.status = "ok" if sc.golden_pass else "golden_failed"
    except (RtlError, ValueError) as e:
        rec.status, rec.error = "error", f"{type(e).__name__}: {e}"
    rec.seconds = time.monotonic() - t0
    return rec
