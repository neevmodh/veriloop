"""Formal layer (Yosys): is a mutant observably different from the golden design, and how?

Uses a miter + bounded SAT. The check starts from the design's RESET state when a reset port is
detected (both designs are forced into reset on step 1), so "distinguishable" means reachable from
reset rather than from an arbitrary all-zero state. The counterexample (input values per cycle) is
returned so it can be replayed in a real simulator and used as a stimulus hint.
"""
from __future__ import annotations

import re
import subprocess
from dataclasses import dataclass
from pathlib import Path

DEPTH = 12
PROOF_TIMEOUT = 10  # seconds per SAT call; a timeout is 'no verdict', handled by the simulation fallback


@dataclass
class Verdict:
    distinguishable: bool | None   # None = inconclusive (solver/elaboration problem)
    inputs: list[dict] | None = None  # per-cycle input values, only when distinguishable


def detect_clock(ports: list[dict]) -> str | None:
    for p in ports:
        if p["dir"] == "input" and p["width"] == 1 and re.fullmatch(r"(?i)(clk|clock|clk_i|i_clk|clk_in|aclk)", p["name"]):
            return p["name"]
    for p in ports:
        if p["dir"] == "input" and p["width"] == 1 and "clk" in p["name"].lower():
            return p["name"]
    return None


def detect_reset(ports: list[dict]) -> tuple[str, int] | None:
    """(name, active_value) for a reset-looking 1-bit input, else None."""
    for p in ports:
        n = p["name"].lower()
        if p["dir"] == "input" and p["width"] == 1 and re.search(r"(rst|reset)", n):
            low = bool(re.search(r"(rst_?n|reset_?n|n_?rst|n_?reset|_n$|_b$|rstb|resetb)", n))
            return p["name"], 0 if low else 1
    return None


def parse_ce_vcd(text: str, input_names: list[str]) -> list[dict]:
    """Per-step input values from Yosys' counterexample VCD (one value block per time step)."""
    ids: dict[str, str] = {}
    for m in re.finditer(r"\$var\s+\w+\s+\d+\s+(\S+)\s+\\?(\S+)\s+\$end", text):
        ids[m.group(1)] = m.group(2)
    cur: dict[str, int] = {}
    steps: list[dict] = []
    body = text.split("$enddefinitions $end", 1)[-1]
    block: list[str] = []
    blocks: list[list[str]] = []
    for line in body.splitlines():
        line = line.strip()
        if line.startswith("#"):
            if block:
                blocks.append(block)
            block = []
        elif line and line not in ("$dumpvars", "$end"):
            block.append(line)
    if block:
        blocks.append(block)
    for b in blocks:
        touched = False
        for tok in b:
            m = re.fullmatch(r"b([01xXzZ]+)\s+(\S+)", tok) or re.fullmatch(r"([01xXzZ])(\S+)", tok)
            if not m:
                continue
            name = ids.get(m.group(2), "")
            name = name[3:] if name.startswith("in_") else None
            if name in input_names:
                bits = m.group(1)
                cur[name] = int(bits, 2) if set(bits) <= {"0", "1"} else 0
                touched = True
        if touched:
            steps.append({k: cur.get(k, 0) for k in input_names})
    return steps


def _run(golden: Path, mutant: Path, top: str, ports: list[dict], workdir: Path, depth: int) -> Verdict:
    ins = [p["name"] for p in ports if p["dir"] == "input"]
    rst, clk = detect_reset(ports), detect_clock(ports)
    pin = f" -set-at 1 in_{rst[0]} {rst[1]}" if rst else ""
    skip = " -prove-skip 1" if rst else ""
    vcd = workdir / f"{mutant.stem}_ce.vcd"
    vcd.unlink(missing_ok=True)
    script = f"""
read_verilog -sv {golden.name}
proc
rename {top} gold
read_verilog -sv {mutant.name}
proc
rename {top} mut
miter -equiv -flatten -make_assert gold mut miter
hierarchy -top miter
memory_map
opt_clean
sat -seq {depth} -set-init-zero{pin}{skip} -prove-asserts -show-inputs -dump_vcd {vcd.name}
"""
    sfile = workdir / f"_{mutant.stem}.ys"
    sfile.write_text(script)
    try:
        p = subprocess.run(["yosys", "-s", sfile.name], cwd=workdir, capture_output=True, text=True, timeout=PROOF_TIMEOUT)
    except subprocess.TimeoutExpired:
        return Verdict(None)
    log = p.stdout + p.stderr
    if "SAT proof finished - no model found: SUCCESS" in log:
        return Verdict(False)
    if "SAT proof finished - model found: FAIL" in log and vcd.exists():
        steps = parse_ce_vcd(vcd.read_text(), [n for n in ins if n != clk])
        return Verdict(True, steps or None)
    return Verdict(None)


def check(golden: Path, mutant: Path, top: str, ports: list[dict], workdir: Path, depth: int = DEPTH) -> Verdict:
    """Bounded miter check, shallow depths first so a counterexample, when one exists, is a short one.

    `golden`/`mutant` both define module `top`. Short counterexamples make far better stimulus hints
    than the arbitrary long traces a SAT solver returns first. Equivalence ("no counterexample")
    is only claimed after the full-depth proof succeeds.
    """
    last = Verdict(None)
    for d in sorted({3, 6, 12, depth}):
        if d > depth:
            break
        last = _run(golden, mutant, top, ports, workdir, d)
        if last.distinguishable is None:
            return last  # solver/elaboration problem (e.g. latch): caller falls back to simulation
        if last.distinguishable:
            return last
    return last
