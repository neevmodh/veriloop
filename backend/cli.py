"""CLI: python -m backend.cli run eval/problems/fifo   |   python -m backend.cli serve"""
from __future__ import annotations

import argparse
import sys
import tempfile
from pathlib import Path

from backend.agnes.client import AgnesClient, AgnesError
from backend.pipeline.run import run_veriloop
from backend.pipeline.score import Problem


def main() -> int:
    ap = argparse.ArgumentParser(prog="veriloop")
    sub = ap.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run", help="generate and grade a testbench for a problem directory")
    r.add_argument("problem", type=Path)
    r.add_argument("--out", type=Path, default=None)
    sub.add_parser("serve", help="start the web app on :8000")
    a = ap.parse_args()
    if a.cmd == "serve":
        import uvicorn
        uvicorn.run("backend.api:app", host="127.0.0.1", port=8000)
        return 0
    prob = Problem.load(a.problem)
    work = a.out or Path(tempfile.mkdtemp(prefix="veriloop_"))
    try:
        rec = run_veriloop(AgnesClient(), prob, work)
    except AgnesError as e:
        print(f"error: {e}", file=sys.stderr)
        return 2
    path = rec.save(work)
    s = rec.score or {}
    print(f"status={rec.status} golden_pass={s.get('golden_pass')} kill_rate={s.get('kill_rate', 0):.0%} "
          f"({s.get('killed')}/{s.get('distinguishable')}) calls={rec.ledger.get('calls')} -> {path}")
    if rec.error:
        print("error:", rec.error, file=sys.stderr)
    return 0 if rec.status == "ok" else 1


if __name__ == "__main__":
    sys.exit(main())
