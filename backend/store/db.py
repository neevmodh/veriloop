"""SQLite provenance store: runs, events, and human decisions. Stdlib only."""
from __future__ import annotations

import json
import os
import sqlite3
import threading
import time
import uuid
from pathlib import Path

DB_PATH = Path(os.environ.get("VERILOOP_DB", "veriloop.db"))
_lock = threading.Lock()

SCHEMA = """
CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY, created REAL, title TEXT, mode TEXT, model TEXT, status TEXT,
  spec TEXT, rtl TEXT, top TEXT, record TEXT, error TEXT);
CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY AUTOINCREMENT, run_id TEXT, ts REAL, msg TEXT);
CREATE TABLE IF NOT EXISTS decisions (
  run_id TEXT, test TEXT, decision TEXT, note TEXT, ts REAL, PRIMARY KEY (run_id, test));
"""


def conn() -> sqlite3.Connection:
    c = sqlite3.connect(DB_PATH, check_same_thread=False)
    c.row_factory = sqlite3.Row
    c.executescript(SCHEMA)
    try:  # lightweight migration for databases created before runs had a kind
        c.execute("ALTER TABLE runs ADD COLUMN kind TEXT DEFAULT 'generate'")
    except sqlite3.OperationalError:
        pass
    return c


def create_run(title: str, mode: str, model: str, spec: str, rtl: str, top: str, kind: str = "generate") -> str:
    rid = uuid.uuid4().hex[:10]
    with _lock, conn() as c:
        c.execute("INSERT INTO runs(id,created,title,mode,model,status,spec,rtl,top,kind) VALUES (?,?,?,?,?,?,?,?,?,?)",
                  (rid, time.time(), title, mode, model, "running", spec, rtl, top, kind))
    return rid


def add_event(rid: str, msg: str) -> None:
    with _lock, conn() as c:
        c.execute("INSERT INTO events(run_id,ts,msg) VALUES (?,?,?)", (rid, time.time(), msg))


def finish_run(rid: str, status: str, record: dict | None, error: str = "") -> None:
    with _lock, conn() as c:
        c.execute("UPDATE runs SET status=?, record=?, error=? WHERE id=?",
                  (status, json.dumps(record, default=str) if record else None, error, rid))


def get_run(rid: str) -> dict | None:
    with _lock, conn() as c:
        r = c.execute("SELECT * FROM runs WHERE id=?", (rid,)).fetchone()
        if not r:
            return None
        ev = [dict(e) for e in c.execute("SELECT ts,msg FROM events WHERE run_id=? ORDER BY id", (rid,))]
        dec = {d["test"]: {"decision": d["decision"], "note": d["note"]} for d in c.execute("SELECT * FROM decisions WHERE run_id=?", (rid,))}
    d = dict(r)
    d["record"] = json.loads(d["record"]) if d["record"] else None
    d["events"], d["decisions"] = ev, dec
    return d


def events_since(rid: str, after_id: int) -> list[dict]:
    with _lock, conn() as c:
        return [dict(e) for e in c.execute("SELECT id,ts,msg FROM events WHERE run_id=? AND id>? ORDER BY id", (rid, after_id))]


def run_status(rid: str) -> str | None:
    with _lock, conn() as c:
        r = c.execute("SELECT status FROM runs WHERE id=?", (rid,)).fetchone()
    return r["status"] if r else None


def list_runs() -> list[dict]:
    with _lock, conn() as c:
        return [dict(r) for r in c.execute("SELECT id,created,title,mode,model,status,kind FROM runs ORDER BY created DESC LIMIT 50")]


def set_decision(rid: str, test: str, decision: str, note: str = "") -> None:
    with _lock, conn() as c:
        if decision == "clear":
            c.execute("DELETE FROM decisions WHERE run_id=? AND test=?", (rid, test))
        else:
            c.execute("INSERT OR REPLACE INTO decisions VALUES (?,?,?,?,?)", (rid, test, decision, note, time.time()))
