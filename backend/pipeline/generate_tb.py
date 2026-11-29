"""Step 2 (Agnes): plan -> cocotb testbench. Static checks catch hallucinated structure before simulation."""
from __future__ import annotations

import ast
import re
from dataclasses import dataclass

from backend.export import req_tags

from .common import extract_python, prompt
from .spec_extract import Plan


def _reqs_block(plan: Plan) -> str:
    return "\n".join(f"- {r.id}: {r.text}" for r in plan.requirements)


def lint_testbench(src: str, plan: Plan) -> list[str]:
    """Return a list of problems (empty = structurally fine)."""
    try:
        tree = ast.parse(src)
    except SyntaxError as e:
        return [f"syntax error line {e.lineno}: {e.msg}"]
    problems: list[str] = []
    tests = [
        n.name for n in ast.walk(tree)
        if isinstance(n, ast.AsyncFunctionDef) and any("test" in ast.dump(d) for d in n.decorator_list)
    ]
    if not tests:
        problems.append("no @cocotb.test() functions found")
    if re.search(r"cocotb\.fork|units\s*=|\byield\b", src):
        problems.append("uses cocotb 1.x API (fork/units=/yield)")
    covered = {r for t in tests for r in req_tags(t)}
    missing = [r.id for r in plan.requirements if r.id not in covered]
    if missing:
        problems.append("no test tagged for requirements: " + ", ".join(missing))
    return problems


@dataclass
class TbResult:
    source: str
    lint: list[str]


def generate(client, plan: Plan, ports: list[dict], tag: str = "generate_tb") -> TbResult:
    p = prompt(
        "generate_tb",
        module=plan.module,
        ports=", ".join(f"{x['name']} ({x['dir']}, {x['width']}b)" for x in ports),
        clock=plan.clock, reset=plan.reset, requirements=_reqs_block(plan),
        ambiguities="; ".join(plan.ambiguities) or "none",
    )
    src = extract_python(client.chat([{"role": "user", "content": p}], temperature=0.2, tag=tag))
    return TbResult(src, lint_testbench(src, plan))


def repair_after_golden_failure(client, plan: Plan, tb: str, failures: str) -> TbResult:
    p = prompt("repair_golden", requirements=_reqs_block(plan), tb=tb, failures=failures[:3000])
    src = extract_python(client.chat([{"role": "user", "content": p}], temperature=0.1, tag="repair_golden"))
    return TbResult(src, lint_testbench(src, plan))


def _stimulus_table(trace: dict) -> str:
    """Inputs only, per cycle. Expected values are intentionally NOT given: Agnes must derive them from the spec."""
    names = trace["inputs"]
    rows = ["cycle | " + " ".join(names)]
    for r in trace["steps"]:
        rows.append(f"{r['step']:>5} | " + " ".join(str(r["in"].get(n, 0)) for n in names))
    return "\n".join(rows)


def describe_survivors(survivors: list[dict], limit: int = 6) -> str:
    """Diverse survivors (round-robin by operator category) as RTL hunk + exposing stimulus."""
    by_cat: dict[str, list[dict]] = {}
    for sv in survivors:
        by_cat.setdefault(sv.get("category", "?"), []).append(sv)
    picked: list[dict] = []
    while len(picked) < limit and any(by_cat.values()):
        for cat in sorted(by_cat):
            if by_cat[cat] and len(picked) < limit:
                picked.append(by_cat[cat].pop(0))
    blocks = []
    for sv in picked:
        b = [f"### Missed bug ({sv.get('category')}: {sv.get('operator')}), RTL line {sv.get('line')}",
             f"correct RTL: {sv.get('original')}", f"buggy RTL  : {sv.get('mutated')}"]
        t = sv.get("trace")
        if t:
            b.append("A stimulus that exposes it (cycle 1 is reset), inputs only:")
            b.append(_stimulus_table(t))
            b.append(f"After the last cycle the output(s) {', '.join(t['diff_outputs'])} differ between the correct and the buggy design.")
        blocks.append("\n".join(b))
    return "\n\n".join(blocks)


def strengthen_for_survivors(client, plan: Plan, tb: str, survivors: list[dict]) -> TbResult:
    p = prompt("repair_mutants", requirements=_reqs_block(plan), tb=tb, survivors=describe_survivors(survivors))
    src = extract_python(client.chat([{"role": "user", "content": p}], temperature=0.2, tag="repair_mutants"))
    return TbResult(src, lint_testbench(src, plan))
