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


def strengthen_for_survivors(client, plan: Plan, tb: str, survivors: list[dict]) -> TbResult:
    lines = "\n".join(f"- {s['mode']} fault near signal '{s.get('wire') or 'internal logic'}'" for s in survivors[:12])
    p = prompt("repair_mutants", requirements=_reqs_block(plan), tb=tb, survivors=lines)
    src = extract_python(client.chat([{"role": "user", "content": p}], temperature=0.2, tag="repair_mutants"))
    return TbResult(src, lint_testbench(src, plan))
