import io
import json
import time
import zipfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

PROB = Path(__file__).resolve().parents[2] / "eval/problems/counter"


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("VERILOOP_OFFLINE", "1")
    monkeypatch.setenv("VERILOOP_DB", str(tmp_path / "t.db"))
    monkeypatch.setenv("VERILOOP_RUNS", str(tmp_path / "runs"))
    monkeypatch.delenv("AGNES_API_KEY", raising=False)
    import importlib
    from backend.store import db
    importlib.reload(db)
    from backend import api
    importlib.reload(api)
    return TestClient(api.app)


def _wait(c, rid, timeout=120):
    t = time.time()
    while time.time() - t < timeout:
        r = c.get(f"/api/runs/{rid}").json()
        if r["status"] != "running":
            return r
        time.sleep(0.5)
    raise AssertionError("run did not finish")


def test_health_and_problems(client):
    h = client.get("/api/health").json()
    assert h["ok"] and h["offline_mode"] and h["tools"]["yosys"]
    assert {p["name"] for p in client.get("/api/problems").json()} >= {"counter", "fifo", "alu"}


def test_validation_errors_are_clear(client):
    good = (PROB / "golden.v").read_text()
    spec = (PROB / "spec.md").read_text()
    r = client.post("/api/runs", json={"spec": "too short", "rtl": good})
    assert r.status_code == 400 and "too short" in r.json()["detail"]
    r = client.post("/api/runs", json={"spec": spec, "rtl": "wire x;"})
    assert r.status_code == 400 and "module" in r.json()["detail"]
    r = client.post("/api/runs", json={"spec": spec, "rtl": "module m(; endmodule"})
    assert r.status_code == 400 and "compile" in r.json()["detail"].lower()
    r = client.post("/api/runs", json={"spec": spec, "rtl": good})  # offline needs a bundled problem; no key either
    assert r.status_code == 400 and "AGNES_API_KEY" in r.json()["detail"]


def test_full_flow_review_and_export(client):
    spec, rtl = (PROB / "spec.md").read_text(), (PROB / "golden.v").read_text()
    rid = client.post("/api/runs", json={"spec": spec, "rtl": rtl, "title": "counter", "problem": "counter"}).json()["id"]
    r = _wait(client, rid)
    assert r["status"] == "ok", r["error"]
    assert r["mode"] == "offline-scripted"
    rec = r["record"]
    assert rec["score"]["golden_pass"] and rec["score"]["kill_rate"] > 0.9
    assert rec["tests"] and all(isinstance(t["kills"], int) for t in rec["tests"])
    assert rec["plan"]["requirements"][0]["tests"]  # traceability: requirement -> tests
    first = rec["tests"][0]["name"]
    assert client.post(f"/api/runs/{rid}/tests/{first}/decision", json={"decision": "reject", "note": "too weak"}).status_code == 200
    assert client.post(f"/api/runs/{rid}/tests/nope/decision", json={"decision": "approve"}).status_code == 404
    z = zipfile.ZipFile(io.BytesIO(client.get(f"/api/runs/{rid}/export").content))
    tb, rep = z.read("tb_veriloop.py").decode(), json.loads(z.read("report.json"))
    assert first not in tb and rep["rejected"] == [first]
    assert first not in rep["unreviewed"] and rep["disclaimer"]


def test_rescore_edit_and_bad_syntax(client):
    spec, rtl = (PROB / "spec.md").read_text(), (PROB / "golden.v").read_text()
    rid = client.post("/api/runs", json={"spec": spec, "rtl": rtl, "problem": "counter"}).json()["id"]
    r = _wait(client, rid)
    assert client.post(f"/api/runs/{rid}/rescore", json={"source": "def ("}).status_code == 400
    sc = client.post(f"/api/runs/{rid}/rescore", json={"source": r["record"]["final_tb"]}).json()
    assert sc["golden_pass"] and sc["kill_rate"] > 0.9


def test_audit_mode_needs_no_key_and_reports_survivors(client):
    rtl = (PROB / "golden.v").read_text()
    weak = "import cocotb\nfrom cocotb.clock import Clock\nfrom cocotb.triggers import RisingEdge, FallingEdge\n\n@cocotb.test()\nasync def test_R1_reset(dut):\n    cocotb.start_soon(Clock(dut.clk, 10, unit='ns').start())\n    dut.rst.value = 1; dut.en.value = 0; dut.up.value = 1\n    await RisingEdge(dut.clk); await FallingEdge(dut.clk)\n    assert int(dut.count.value) == 0\n"
    r = client.post("/api/audits", json={"rtl": rtl, "testbench": weak, "title": "weak"})
    assert r.status_code == 200
    run = _wait(client, r.json()["id"])
    assert run["kind"] == "audit" and run["status"] == "ok", run["error"]
    s = run["record"]["score"]
    assert s["golden_pass"] and 0 < s["kill_rate"] < 0.6, s["kill_rate"]  # a reset-only testbench is weak
    surv = [m for m in s["per_mutant"] if m["status"] == "survived"]
    assert surv and surv[0]["original"] and surv[0]["mutated"] and surv[0]["trace"]
    # Agnes suggestions need a key; without one the failure is explicit
    assert "AGNES_API_KEY" in client.post(f"/api/runs/{run['id']}/suggest").json()["detail"]


def test_audit_rejects_bad_inputs(client):
    rtl = (PROB / "golden.v").read_text()
    assert client.post("/api/audits", json={"rtl": rtl, "testbench": "def ("}).status_code == 400
    assert "compile" in client.post("/api/audits", json={"rtl": "module m(; endmodule", "testbench": "x=1"}).json()["detail"].lower()


def test_event_stream_ends_with_done(client):
    rtl = (PROB / "golden.v").read_text()
    rid = client.post("/api/audits", json={"rtl": rtl, "testbench": (PROB / "ref_tb.py").read_text()}).json()["id"]
    with client.stream("GET", f"/api/runs/{rid}/stream") as r:
        body = "".join(r.iter_text())
    assert "event: progress" in body and "event: done" in body and "stage:mutants" in body
