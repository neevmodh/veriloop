"""FastAPI backend: create runs, follow progress, review tests (approve/reject/edit), export."""
from __future__ import annotations

import difflib
import io
import json
import os
import re
import tempfile
import threading
import zipfile
from dataclasses import asdict
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from backend.agnes.client import AgnesClient
from backend.agnes.offline import OfflineClient
from backend.checks import rtl_info
from backend.export import filter_rejected, test_names
from backend.pipeline.run import run_veriloop
from backend.pipeline.score import Problem, get_mutants, score_testbench
from backend.store import db

ROOT = Path(__file__).resolve().parents[1]
PROBLEMS = ROOT / "eval" / "problems"
RUNS = Path(os.environ.get("VERILOOP_RUNS", ROOT / ".runs"))
OFFLINE = os.environ.get("VERILOOP_OFFLINE") == "1"
_gate = threading.Semaphore(1)  # one pipeline at a time: the free Agnes tier is ~10 requests/min

app = FastAPI(title="VeriLoop", version="0.1.0")


def _tools() -> dict:
    import shutil
    return {t: shutil.which(t) is not None for t in ("iverilog", "yosys", "verilator")}


@app.get("/api/health")
def health():
    key = bool(os.environ.get("AGNES_API_KEY"))
    return {"ok": True, "tools": _tools(), "agnes_key_set": key, "offline_mode": OFFLINE,
            "model": os.environ.get("AGNES_MODEL", "agnes-2.5-flash")}


@app.get("/api/problems")
def problems():
    out = []
    for d in sorted(PROBLEMS.iterdir()):
        if (d / "meta.json").exists():
            meta = json.loads((d / "meta.json").read_text())
            out.append({"name": d.name, "kind": meta.get("kind"), "spec": (d / "spec.md").read_text(), "rtl": (d / "golden.v").read_text()})
    return out


class RunIn(BaseModel):
    spec: str = Field(min_length=1)
    rtl: str = Field(min_length=1)
    top: str | None = None
    title: str = "untitled"
    problem: str | None = None  # a bundled problem name (enables offline mode)


def _detect_top(rtl: str, top: str | None) -> str:
    mods = re.findall(r"^\s*module\s+(\w+)", rtl, re.M)
    if top:
        if top not in mods:
            raise HTTPException(400, f"module '{top}' not found in the RTL (found: {', '.join(mods) or 'none'})")
        return top
    if not mods:
        raise HTTPException(400, "No `module` declaration found in the RTL.")
    return mods[0]


@app.post("/api/runs")
def create_run(body: RunIn):
    if len(body.spec.split()) < 8:
        raise HTTPException(400, "Spec is too short: describe the module's behaviour in a few sentences or a numbered list.")
    top = _detect_top(body.rtl, body.top)
    tools = _tools()
    missing = [t for t in ("iverilog", "yosys") if not tools[t]]
    if missing:
        raise HTTPException(503, f"Missing tools on the server: {', '.join(missing)}. Install the OSS CAD Suite.")
    with tempfile.TemporaryDirectory() as td:  # cheapest, most specific check first: does the RTL compile?
        (Path(td) / "golden.v").write_text(body.rtl)
        try:
            rtl_info.check_compiles(Path(td) / "golden.v")
        except rtl_info.RtlError as e:
            raise HTTPException(400, str(e))
    use_offline = OFFLINE and body.problem and (PROBLEMS / body.problem).exists()
    if not use_offline and not os.environ.get("AGNES_API_KEY"):
        raise HTTPException(400, "AGNES_API_KEY is not set on the server. Copy .env.example to .env and add your key.")
    rid = db.create_run(body.title, "offline-scripted" if use_offline else "agnes",
                        "offline-scripted" if use_offline else os.environ.get("AGNES_MODEL", "agnes-2.5-flash"),
                        body.spec, body.rtl, top)
    work = RUNS / rid
    work.mkdir(parents=True, exist_ok=True)
    (work / "golden.v").write_text(body.rtl)
    threading.Thread(target=_job, args=(rid, body, top, work, use_offline), daemon=True).start()
    return {"id": rid}


def _job(rid: str, body: RunIn, top: str, work: Path, offline: bool) -> None:
    db.add_event(rid, "queued")
    with _gate:
        db.add_event(rid, "started")
        try:
            client = OfflineClient(PROBLEMS / body.problem) if offline else AgnesClient()
            prob = Problem(body.title, work, top, body.spec, work / "golden.v", "user")
            rec = run_veriloop(client, prob, work / "pipeline", progress=lambda m: db.add_event(rid, m))
            data = json.loads(json.dumps(asdict(rec), default=str))
            db.finish_run(rid, rec.status, data, rec.error)
        except Exception as e:  # never leave a run hanging
            db.finish_run(rid, "error", None, f"{type(e).__name__}: {e}")


def _diffs(attempts: list[dict]) -> list[str]:
    out = [""]
    for prev, cur in zip(attempts, attempts[1:]):
        out.append("".join(difflib.unified_diff(prev["tb_source"].splitlines(True), cur["tb_source"].splitlines(True), "previous", "this attempt", n=2)))
    return out


@app.get("/api/runs")
def runs():
    return db.list_runs()


@app.get("/api/runs/{rid}")
def run(rid: str):
    r = db.get_run(rid)
    if not r:
        raise HTTPException(404, "run not found")
    rec = r["record"]
    if rec and rec.get("final_tb"):
        score = rec.get("score") or {}
        kills: dict[str, int] = {}
        for m in score.get("per_mutant", []):
            for t in m.get("by", []):
                kills[t] = kills.get(t, 0) + 1
        try:
            tests = test_names(rec["final_tb"])
        except SyntaxError:
            tests = []
        for t in tests:
            t["kills"] = kills.get(t["name"], 0)
            t["decision"] = r["decisions"].get(t["name"], {}).get("decision")
        rec["tests"] = tests
        rec["diffs"] = _diffs(rec["attempts"])
        reqs = (rec.get("plan") or {}).get("requirements", [])
        for q in reqs:
            q["tests"] = [t["name"] for t in tests if q["id"] in t["reqs"]]
    r.pop("rtl", None)
    return r


@app.get("/api/runs/{rid}/rtl")
def run_rtl(rid: str):
    r = db.get_run(rid)
    if not r:
        raise HTTPException(404, "run not found")
    return {"rtl": r["rtl"], "spec": r["spec"]}


class Decision(BaseModel):
    decision: str = Field(pattern="^(approve|reject|clear)$")
    note: str = ""


@app.post("/api/runs/{rid}/tests/{name}/decision")
def decide(rid: str, name: str, body: Decision):
    r = db.get_run(rid)
    if not r or not r["record"]:
        raise HTTPException(404, "run not found or not finished")
    if name not in {t["name"] for t in test_names(r["record"]["final_tb"])}:
        raise HTTPException(404, "no such test")
    db.set_decision(rid, name, body.decision, body.note)
    return {"ok": True}


class Rescore(BaseModel):
    source: str


@app.post("/api/runs/{rid}/rescore")
def rescore(rid: str, body: Rescore):
    """Human edited the testbench: re-grade it with the same checks. Synchronous (a few seconds per problem)."""
    r = db.get_run(rid)
    if not r or not r["record"]:
        raise HTTPException(404, "run not found or not finished")
    import ast
    try:
        ast.parse(body.source)
    except SyntaxError as e:
        raise HTTPException(400, f"syntax error on line {e.lineno}: {e.msg}")
    work = RUNS / rid
    prob = Problem(r["title"], work, r["top"], r["spec"], work / "golden.v", "user")
    held = get_mutants(prob, "heldout", 60, work / "pipeline" / "mutants")
    sc = score_testbench(prob, body.source, work / "edited", held)
    return sc.as_dict(full=True)


@app.get("/api/runs/{rid}/export")
def export(rid: str):
    r = db.get_run(rid)
    if not r or not r["record"]:
        raise HTTPException(404, "run not found or not finished")
    rec = r["record"]
    rejected = {t for t, d in r["decisions"].items() if d["decision"] == "reject"}
    approved = {t for t, d in r["decisions"].items() if d["decision"] == "approve"}
    tb = filter_rejected(rec["final_tb"], rejected)
    report = {
        "run": rid, "mode": r["mode"], "model": r["model"], "status": r["status"], "spec": r["spec"],
        "requirements": (rec.get("plan") or {}).get("requirements"), "score": {k: v for k, v in (rec.get("score") or {}).items() if k != "per_mutant"},
        "mutants": (rec.get("score") or {}).get("per_mutant"), "attempts": [{k: v for k, v in a.items() if k != "tb_source"} for a in rec["attempts"]],
        "ledger": rec.get("ledger"), "human_decisions": r["decisions"], "approved": sorted(approved), "rejected": sorted(rejected),
        "unreviewed": sorted({t["name"] for t in test_names(rec["final_tb"])} - approved - rejected),
        "disclaimer": "AI-generated suggestions. Validated only as far as the checks above show; not a sign-off.",
    }
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("tb_veriloop.py", tb)
        z.writestr("report.json", json.dumps(report, indent=2))
        z.writestr("spec.md", r["spec"])
    return Response(buf.getvalue(), media_type="application/zip", headers={"Content-Disposition": f"attachment; filename=veriloop_{rid}.zip"})


DIST = ROOT / "frontend" / "dist"
if DIST.exists():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{path:path}")
    def spa(path: str):
        f = DIST / path
        return FileResponse(f if f.is_file() else DIST / "index.html")
