"""Run one cocotb testbench against one DUT in an isolated process (cocotb keeps global state).

Usage: python -m backend.checks.sim_worker --dut X.v --top T --tb-dir D --module M --build B --out R.json
Writes R.json: {compiled, tests:[{name,passed,message}], error}
"""
from __future__ import annotations

import argparse
import json
import sys
import traceback
import xml.etree.ElementTree as ET
from pathlib import Path


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dut", required=True)
    ap.add_argument("--top", required=True)
    ap.add_argument("--tb-dir", required=True)
    ap.add_argument("--module", required=True)
    ap.add_argument("--build", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--seed", default="1")
    ap.add_argument("--waves", action="store_true")
    a = ap.parse_args()
    result: dict = {"compiled": False, "tests": [], "error": ""}
    try:
        from cocotb_tools.runner import get_runner

        build = Path(a.build)
        build.mkdir(parents=True, exist_ok=True)
        runner = get_runner("icarus")
        runner.build(
            verilog_sources=[Path(a.dut)],
            hdl_toplevel=a.top,
            build_dir=build,
            always=True,
            timescale=("1ns", "1ps"),
            waves=a.waves,
        )
        result["compiled"] = True
        xml_path = runner.test(
            test_module=a.module,
            hdl_toplevel=a.top,
            test_dir=a.tb_dir,
            build_dir=build,
            seed=a.seed,
            results_xml=str((build / "results.xml").resolve()),
            waves=a.waves,
        )
        root = ET.parse(xml_path).getroot()
        for case in root.iter("testcase"):
            bad = case.find("failure")
            if bad is None:
                bad = case.find("error")
            result["tests"].append(
                {
                    "name": case.get("name", "?"),
                    "passed": bad is None and case.find("skipped") is None,
                    "message": (bad.get("message") or bad.text or "")[:400] if bad is not None else "",
                }
            )
    except Exception as e:  # compile errors, missing module, sim crash
        result["error"] = f"{type(e).__name__}: {str(e)[:600]}"
        if not result["compiled"]:
            result["error"] = "compile: " + result["error"]
        else:
            result["error"] += "\n" + traceback.format_exc()[-400:]
    Path(a.out).write_text(json.dumps(result))
    return 0


if __name__ == "__main__":
    sys.exit(main())
