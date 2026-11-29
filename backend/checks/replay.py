"""Replay a formal counterexample on golden vs mutant in a real simulator (Icarus) and capture a trace.

This (a) independently confirms the counterexample is real, and (b) gives the UI a cycle-accurate
golden-vs-buggy waveform. Outputs are sampled just before each rising clock edge (combinational view
of the current inputs), matching the formal model's step semantics.
"""
from __future__ import annotations

import re
import subprocess
from pathlib import Path

from .formal import detect_clock, detect_reset


def replay(golden: Path, mutant: Path, top: str, ports: list[dict], steps: list[dict], workdir: Path) -> dict | None:
    clk = detect_clock(ports)
    ins = [p for p in ports if p["dir"] == "input" and p["name"] != clk]
    outs = [p for p in ports if p["dir"] == "output"]
    if not steps or not outs:
        return None
    msrc = re.sub(rf"\bmodule\s+{re.escape(top)}\b", f"module {top}__mut", mutant.read_text(), count=1)
    mfile = workdir / f"{mutant.stem}__renamed.v"
    mfile.write_text(msrc)

    def decl(kind, p, pre=""):
        w = f"[{p['width'] - 1}:0] " if p["width"] > 1 else ""
        return f"  {kind} {w}{pre}{p['name']};"

    lines = ["`timescale 1ns/1ps", "module replay;"]
    if clk:
        lines.append(f"  reg {clk} = 0;")
    lines += [decl("reg", p) for p in ins] + [decl("wire", p, "g_") for p in outs] + [decl("wire", p, "m_") for p in outs]
    conn = lambda pre: ", ".join([f".{clk}({clk})"] if clk else []) + (", " if clk else "") + ", ".join(  # noqa: E731
        [f".{p['name']}({p['name']})" for p in ins] + [f".{p['name']}({pre}{p['name']})" for p in outs])
    lines += [f"  {top} gold({conn('g_')});", f"  {top}__mut bug({conn('m_')});", "  initial begin"]
    fmt = "S %0d " + " ".join(f"i:{p['name']}=%0h" for p in ins) + " " + " ".join(
        f"g:{p['name']}=%0h" for p in outs) + " " + " ".join(f"m:{p['name']}=%0h" for p in outs)
    args = [p["name"] for p in ins] + [f"g_{p['name']}" for p in outs] + [f"m_{p['name']}" for p in outs]
    for k, st in enumerate(steps, 1):
        lines += [f"    {p['name']} = {p['width']}'d{st.get(p['name'], 0)};" for p in ins]
        lines.append("    #1;")
        lines.append(f'    $display("{fmt}", {k}, {", ".join(args)});')
        if clk:
            lines += [f"    {clk} = 1; #1; {clk} = 0; #1;"]
        else:
            lines.append("    #1;")
    lines += ["    $finish;", "  end", "endmodule"]
    tb = workdir / f"{mutant.stem}__replay.v"
    tb.write_text("\n".join(lines))
    exe = workdir / f"{mutant.stem}__replay.vvp"
    c = subprocess.run(["iverilog", "-g2012", "-o", str(exe), str(tb), str(golden), str(mfile)], capture_output=True, text=True, timeout=30)
    if c.returncode != 0:
        return None
    r = subprocess.run(["vvp", str(exe)], capture_output=True, text=True, timeout=30)
    return _finish(r.stdout, ins, outs, clk, skip_first=True)


def _finish(stdout: str, ins, outs, clk, skip_first: bool, keep_last: int | None = None) -> dict | None:
    widths = {p["name"]: p["width"] for p in list(ins) + list(outs)}
    rows = []
    for ln in stdout.splitlines():
        if not ln.startswith("S "):
            continue
        row = {"step": int(ln.split()[1]), "in": {}, "gold": {}, "bug": {}}
        for tok in ln.split()[2:]:
            tag, rest = tok.split(":", 1)
            name, val = rest.split("=", 1)
            try:
                v = int(val, 16)
            except ValueError:
                v = val  # x / z
            row[{"i": "in", "g": "gold", "m": "bug"}[tag]][name] = v
        rows.append(row)
    first = next((r["step"] for r in rows if r["gold"] != r["bug"] and not (skip_first and r["step"] == 1)), None)
    if first is None:
        return None  # counterexample did not reproduce in simulation
    rows = rows[:first]
    if keep_last:
        rows = rows[-keep_last:]
    diff = [n for n in rows[-1]["gold"] if rows[-1]["gold"][n] != rows[-1]["bug"][n]]
    return {"steps": rows, "first_diff_step": first, "diff_outputs": diff, "clock": clk,
            "inputs": [p["name"] for p in ins], "outputs": [p["name"] for p in outs], "widths": widths}


def random_search(golden: Path, mutant: Path, top: str, ports: list[dict], workdir: Path, steps: int = 600, seed: int = 7) -> dict | None:
    """Differential simulation fallback for mutants the SAT backend cannot model (e.g. inferred latches).

    Random inputs (reset asserted on step 1 only) are applied to golden and mutant; the first output
    divergence is returned as a trace (last 12 cycles). `None` means no difference was found, which is
    evidence of equivalence but NOT proof.
    """
    clk = detect_clock(ports)
    rst = detect_reset(ports)
    ins = [p for p in ports if p["dir"] == "input" and p["name"] != clk]
    outs = [p for p in ports if p["dir"] == "output"]
    msrc = re.sub(rf"\bmodule\s+{re.escape(top)}\b", f"module {top}__mut", mutant.read_text(), count=1)
    mfile = workdir / f"{mutant.stem}__renamed.v"
    mfile.write_text(msrc)
    decl = lambda kind, p, pre="": f"  {kind} {('[%d:0] ' % (p['width'] - 1)) if p['width'] > 1 else ''}{pre}{p['name']};"  # noqa: E731
    lines = ["`timescale 1ns/1ps", "module rnd;", "  integer k; integer seed;"]
    if clk:
        lines.append(f"  reg {clk} = 0;")
    lines += [decl("reg", p) for p in ins] + [decl("wire", p, "g_") for p in outs] + [decl("wire", p, "m_") for p in outs]
    conn = lambda pre: ", ".join(([f".{clk}({clk})"] if clk else []) + [f".{p['name']}({p['name']})" for p in ins] + [f".{p['name']}({pre}{p['name']})" for p in outs])  # noqa: E731
    lines += [f"  {top} gold({conn('g_')});", f"  {top}__mut bug({conn('m_')});", f"  initial begin seed = {seed};", f"    for (k = 1; k <= {steps}; k = k + 1) begin"]
    for p in ins:
        if rst and p["name"] == rst[0]:
            lines.append(f"      {p['name']} = (k == 1) ? {rst[1]} : {1 - rst[1]};")
        else:
            lines.append(f"      {p['name']} = $random(seed);")
    lines.append("      #1;")
    fmt = "S %0d " + " ".join(f"i:{p['name']}=%0h" for p in ins) + " " + " ".join(f"g:{p['name']}=%0h" for p in outs) + " " + " ".join(f"m:{p['name']}=%0h" for p in outs)
    args = ["k"] + [p["name"] for p in ins] + [f"g_{p['name']}" for p in outs] + [f"m_{p['name']}" for p in outs]
    cmp_ = " || ".join(f"(g_{p['name']} !== m_{p['name']})" for p in outs)
    lines.append(f'      $display("{fmt}", {", ".join(args)});')
    lines.append(f"      if (k > 1 && ({cmp_})) begin $finish; end")
    lines.append(f"      {clk} = 1; #1; {clk} = 0; #1;" if clk else "      #1;")
    lines += ["    end", "    $finish;", "  end", "endmodule"]
    tb = workdir / f"{mutant.stem}__rnd.v"
    tb.write_text("\n".join(lines))
    exe = workdir / f"{mutant.stem}__rnd.vvp"
    if subprocess.run(["iverilog", "-g2012", "-o", str(exe), str(tb), str(golden), str(mfile)], capture_output=True, timeout=30).returncode != 0:
        return None
    out = subprocess.run(["vvp", str(exe)], capture_output=True, text=True, timeout=60).stdout
    t = _finish(out, ins, outs, clk, skip_first=True, keep_last=12)
    if t:
        t["method"] = "random-simulation"
    return t
