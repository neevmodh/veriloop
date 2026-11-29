import React, { useEffect, useState } from "react";
import { api } from "./api.js";

export default function NewRun({ health }) {
  const [problems, setProblems] = useState([]);
  const [runs, setRuns] = useState([]);
  const [sel, setSel] = useState("");
  const [title, setTitle] = useState("");
  const [spec, setSpec] = useState("");
  const [rtl, setRtl] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.problems().then(setProblems).catch(() => {});
    api.runs().then(setRuns).catch(() => {});
  }, []);

  const pick = (name) => {
    setSel(name);
    const p = problems.find((x) => x.name === name);
    if (p) { setTitle(p.name); setSpec(p.spec); setRtl(p.rtl); setErr(""); }
  };

  const start = async () => {
    setErr(""); setBusy(true);
    try {
      const r = await api.createRun({ spec, rtl, title: title || "untitled", problem: sel || null });
      window.location.hash = `#/run/${r.id}`;
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  return (
    <div className="grid2">
      <section className="card">
        <h2>New verification run</h2>
        <p className="muted">Give VeriLoop a plain-English spec and the RTL. Agnes drafts the testbench; open-source tools grade it; you approve it.</p>
        <label>Start from a bundled problem</label>
        <select value={sel} onChange={(e) => pick(e.target.value)}>
          <option value="">— or paste your own below —</option>
          {problems.map((p) => <option key={p.name} value={p.name}>{p.name} ({p.kind})</option>)}
        </select>
        <label>Spec</label>
        <textarea rows={11} value={spec} onChange={(e) => setSpec(e.target.value)} placeholder="Describe the module's ports and numbered behaviours…" />
        <label>RTL (Verilog / SystemVerilog) <span className="muted">assumed correct: used as the golden reference</span></label>
        <textarea className="code" rows={13} value={rtl} onChange={(e) => setRtl(e.target.value)} placeholder="module …" spellCheck={false} />
        {err && <div className="error" role="alert">{err}</div>}
        <div className="row">
          <button className="primary" disabled={busy || !spec.trim() || !rtl.trim()} onClick={start}>{busy ? "Starting…" : "Generate and verify"}</button>
          {health && !health.agnes_key_set && !health.offline_mode && <span className="muted">Set AGNES_API_KEY on the server first.</span>}
        </div>
      </section>
      <section className="card">
        <h2>Recent runs</h2>
        {runs.length === 0 && <p className="muted">No runs yet.</p>}
        <ul className="runs">
          {runs.map((r) => (
            <li key={r.id}>
              <a href={`#/run/${r.id}`}>{r.title}</a>
              <span className={"pill " + (r.status === "ok" ? "ok" : r.status === "running" ? "warn" : "bad")}>{r.status}</span>
              <span className="muted">{r.mode === "agnes" ? r.model : "offline"} · {new Date(r.created * 1000).toLocaleString()}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
