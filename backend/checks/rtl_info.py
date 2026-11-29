"""Deterministic facts about an RTL file (ports, compile errors). Never trusts the LLM for these."""
from __future__ import annotations

import json
import subprocess
import tempfile
from pathlib import Path


class RtlError(ValueError):
    """User-presentable problem with the supplied RTL."""


def check_compiles(rtl: Path) -> None:
    p = subprocess.run(["iverilog", "-g2012", "-t", "null", str(rtl)], capture_output=True, text=True, timeout=30)
    if p.returncode != 0:
        raise RtlError("RTL does not compile: " + (p.stderr or p.stdout).strip()[:400])


def ports(rtl: Path, top: str) -> list[dict]:
    """Return [{name, dir, width}] for module `top` using Yosys' JSON netlist."""
    with tempfile.TemporaryDirectory() as d:
        out = Path(d) / "n.json"
        p = subprocess.run(
            ["yosys", "-q", "-p", f"read_verilog -sv {rtl.resolve()}; hierarchy -top {top}; proc; write_json {out}"],
            capture_output=True, text=True, timeout=60,
        )
        if p.returncode != 0 or not out.exists():
            raise RtlError(f"cannot elaborate module '{top}': " + (p.stderr or p.stdout).strip()[:300])
        mods = json.loads(out.read_text())["modules"]
    if top not in mods:
        raise RtlError(f"module '{top}' not found")
    return [
        {"name": n, "dir": v["direction"], "width": len(v["bits"])}
        for n, v in mods[top]["ports"].items()
    ]
