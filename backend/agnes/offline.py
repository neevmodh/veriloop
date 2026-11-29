"""OFFLINE SCRIPTED MODE: a stand-in for Agnes used only for UI development and CI (VERILOOP_OFFLINE=1).

It is NOT a language model: it derives requirements from the spec's numbered list and returns the
problem's hand-written reference testbench. Runs made with it are flagged `mode: offline-scripted`
and the UI shows a banner, so it can never be mistaken for real Agnes output.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

from .client import Ledger


class OfflineClient:
    mode = "offline-scripted"
    model = "offline-scripted"

    def __init__(self, problem_dir: Path | None):
        self.ledger = Ledger()
        self.problem_dir = problem_dir

    def chat(self, messages, temperature=0.2, max_tokens=8000, tag=""):
        self.ledger.calls += 1
        text = messages[-1]["content"]
        if tag.startswith("spec_extract"):
            spec = text.split("<<<", 1)[-1].rsplit(">>>", 1)[0]
            items = re.findall(r"^\s*(\d+)\.\s+(.*)$", spec, re.M)
            reqs = [{"id": f"R{n}", "text": t.strip(), "source_quote": t.strip()[:120]} for n, t in items] or [
                {"id": "R1", "text": "behaves as specified", "source_quote": spec.strip()[:60]}]
            return json.dumps({"module": "", "clock": "clk", "reset": {"name": "rst", "active": "high", "sync": True},
                               "requirements": reqs, "ambiguities": []})
        if self.problem_dir and (self.problem_dir / "ref_tb.py").exists():
            return "```python\n" + (self.problem_dir / "ref_tb.py").read_text() + "```"
        raise RuntimeError("offline mode only supports the bundled problems")
