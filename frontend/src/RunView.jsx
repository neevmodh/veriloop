import React, { useEffect, useRef, useState } from "react";
import { api } from "./api.js";

const pct = (x) => `${Math.round((x || 0) * 100)}%`;

function useRun(id) {
  const [run, setRun] = useState(null);
  const [err, setErr] = useState("");
  const timer = useRef(null);
  const load = async () => {
    try {
      const r = await api.run(id);
      setRun(r); setErr("");
      if (r.status === "running") timer.current = setTimeout(load, 1500);
    } catch (e) { setErr(e.message); }
  };
  useEffect(() => { load(); return () => clearTimeout(timer.current); }, [id]);
  return { run, err, reload: load, setRun };
}

function Status({ run }) {
  const cls = run.status === "ok" ? "ok" : run.status === "running" ? "warn" : "bad";
  const label = { ok: "validated", golden_failed: "testbench fails the golden RTL", error: "failed", running: "running" }[run.status] || run.status;
  return <span className={"pill " + cls}>{label}</span>;
}

function Ledger({ l }) {
  if (!l) return null;
  return (
    <div className="chips">
      <span className="chip">Agnes calls <b>{l.calls}</b></span>
      <span className="chip">cache hits <b>{l.cache_hits}</b></span>
      <span className="chip">tokens <b>{(l.prompt_tokens || 0) + (l.completion_tokens || 0)}</b></span>
      <span className="chip">retries <b>{l.retries}</b></span>
      <span className="chip">429s <b>{l.rate_limited}</b></span>
      <span className="chip">failures <b>{l.failures}</b></span>
    </div>
  );
}

function ScoreCard({ rec }) {
  const s = rec.score;
  if (!s) return null;
  return (
    <section className="card">
      <h3>Evidence</h3>
      <div className="stats">
        <div className={"stat " + (s.golden_pass ? "ok" : "bad")}>
          <b>{s.golden_pass ? "Passes" : "Fails"}</b>
          <span>golden RTL under {s.golden_seeds_passed}/3 seeds</span>
        </div>
        <div className="stat">
          <b>{s.golden_pass ? pct(s.kill_rate) : "—"}</b>
          <span>held-out bugs caught ({s.killed}/{s.distinguishable})</span>
        </div>
        <div className="stat">
          <b>{s.equivalent}</b>
          <span>equivalent mutants excluded (formally unobservable)</span>
        </div>
        <div className="stat">
          <b>{rec.attempts.length - 1}</b>
          <span>repair rounds</span>
        </div>
      </div>
      {s.note && <p className="error">{s.note}</p>}
      <p className="muted small">Kill rate is measured on mutants the model never saw (different random seed from the feedback set). Equivalent mutants are filtered by a bounded model check (24 cycles) and listed separately, never silently dropped.</p>
    </section>
  );
}

function Requirements({ rec }) {
  const reqs = rec.plan?.requirements || [];
  const byName = Object.fromEntries((rec.tests || []).map((t) => [t.name, t]));
  return (
    <section className="card">
      <h3>Requirements ↔ tests <span className="muted small">traceability to the spec</span></h3>
      <table>
        <thead><tr><th>ID</th><th>Requirement (Agnes)</th><th>Source quote</th><th>Tests</th></tr></thead>
        <tbody>
          {reqs.map((q) => (
            <tr key={q.id}>
              <td><b>{q.id}</b></td>
              <td>{q.text}</td>
              <td className="quote">
                {q.quote_verified ? <span className="pill ok">verified</span> : <span className="pill warn" title="This quote was not found verbatim in the spec">unverified</span>}{" "}
                <i>{q.source_quote}</i>
              </td>
              <td>
                {q.tests.length === 0 && <span className="pill bad">no test</span>}
                {q.tests.map((n) => (
                  <span key={n} className={"pill " + (byName[n]?.decision === "reject" ? "bad" : byName[n]?.decision === "approve" ? "ok" : "")}>{n.replace(/^test_/, "")}</span>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {(rec.plan?.ambiguities || []).length > 0 && (
        <p className="muted small"><b>Spec ambiguities Agnes refused to assume:</b> {rec.plan.ambiguities.join(" · ")}</p>
      )}
      {(rec.plan?.port_warnings || []).map((w) => <p key={w} className="error">{w}</p>)}
    </section>
  );
}

function Tests({ id, rec, onChange }) {
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const decide = async (name, decision) => {
    setBusy(name); setErr("");
    try { await api.decide(id, name, decision); await onChange(); } catch (e) { setErr(e.message); }
    setBusy("");
  };
  const tests = rec.tests || [];
  return (
    <section className="card">
      <h3>Review tests <span className="muted small">AI-generated · unvalidated until you approve</span></h3>
      {err && <div className="error">{err}</div>}
      <table>
        <thead><tr><th>Test</th><th>Req</th><th>Bugs caught</th><th>Your decision</th></tr></thead>
        <tbody>
          {tests.map((t) => (
            <tr key={t.name} className={t.decision === "reject" ? "rejected" : ""}>
              <td className="mono">{t.name}</td>
              <td>{t.reqs.length ? t.reqs.join(" ") : /random/.test(t.name) ? "all (random)" : <span className="pill warn">untagged</span>}</td>
              <td>{t.kills}</td>
              <td>
                <button className={"mini " + (t.decision === "approve" ? "on-ok" : "")} disabled={busy === t.name} onClick={() => decide(t.name, t.decision === "approve" ? "clear" : "approve")}>Approve</button>{" "}
                <button className={"mini " + (t.decision === "reject" ? "on-bad" : "")} disabled={busy === t.name} onClick={() => decide(t.name, t.decision === "reject" ? "clear" : "reject")}>Reject</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Mutants({ rec }) {
  const ms = rec.score?.per_mutant || [];
  if (!ms.length) return null;
  const color = { killed: "k", survived: "s", equivalent_within_bound: "e", invalid_mutant: "i" };
  return (
    <section className="card">
      <h3>Injected bugs <span className="muted small">hover for details</span></h3>
      <div className="mgrid">
        {ms.map((m) => (
          <span key={m.id} className={"cell " + color[m.status]} title={`#${m.id} ${m.description}\n${m.status}${m.by?.length ? "\ncaught by: " + m.by.join(", ") : ""}`} />
        ))}
      </div>
      <div className="legend"><span><i className="cell k" /> caught</span><span><i className="cell s" /> missed</span><span><i className="cell e" /> equivalent (excluded)</span></div>
    </section>
  );
}

function Attempts({ rec }) {
  const [open, setOpen] = useState(null);
  return (
    <section className="card">
      <h3>Attempts <span className="muted small">improvement across repair rounds</span></h3>
      <ol className="attempts">
        {rec.attempts.map((a, i) => (
          <li key={i}>
            <div className="row">
              <b>{{ initial: "Initial generation", repair_golden: "Repair: failed the golden RTL", strengthen: "Strengthen: missed bugs" }[a.kind] || a.kind}</b>
              <span className={"pill " + (a.golden_pass ? "ok" : "bad")}>{a.golden_pass ? "passes golden" : "fails golden"}</span>
              {a.train_kill_rate != null && <span className="pill">feedback kill rate {pct(a.train_kill_rate)}</span>}
              {a.lint.length > 0 && <span className="pill warn" title={a.lint.join("\n")}>{a.lint.length} lint note(s)</span>}
              {i > 0 && <button className="mini" onClick={() => setOpen(open === i ? null : i)}>{open === i ? "hide diff" : "show diff"}</button>}
            </div>
            {open === i && <Diff text={rec.diffs[i]} />}
          </li>
        ))}
      </ol>
    </section>
  );
}

function Diff({ text }) {
  if (!text) return <p className="muted">No changes.</p>;
  return (
    <pre className="diff">
      {text.split("\n").map((l, i) => <div key={i} className={l.startsWith("+") && !l.startsWith("+++") ? "add" : l.startsWith("-") && !l.startsWith("---") ? "del" : ""}>{l || " "}</div>)}
    </pre>
  );
}

function Editor({ id, rec }) {
  const [src, setSrc] = useState(rec.final_tb);
  const [res, setRes] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const regrade = async () => {
    setBusy(true); setErr(""); setRes(null);
    try { setRes(await api.rescore(id, src)); } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <section className="card">
      <h3>Testbench source <span className="muted small">edit, then re-grade with the same checks</span></h3>
      <textarea className="code" rows={18} value={src} onChange={(e) => setSrc(e.target.value)} spellCheck={false} />
      <div className="row">
        <button onClick={regrade} disabled={busy}>{busy ? "Grading…" : "Re-grade edited testbench"}</button>
        {res && (
          <span className={"pill " + (res.golden_pass ? "ok" : "bad")}>
            {res.golden_pass ? `passes golden · caught ${res.killed}/${res.distinguishable} (${pct(res.kill_rate)})` : `fails golden: ${res.note || "see checks"}`}
          </span>
        )}
      </div>
      {err && <div className="error">{err}</div>}
    </section>
  );
}

function Export({ id, run, rec }) {
  const d = run.decisions || {};
  const names = (rec.tests || []).map((t) => t.name);
  const ap = names.filter((n) => d[n]?.decision === "approve").length;
  const rj = names.filter((n) => d[n]?.decision === "reject").length;
  return (
    <section className="card">
      <h3>Export</h3>
      <p><b>{ap}</b> approved · <b>{rj}</b> rejected · <b>{names.length - ap - rj}</b> not yet reviewed</p>
      <a className="button primary" href={api.exportUrl(id)}>Download testbench + evidence report</a>
      <p className="muted small">The bundle contains the testbench without rejected tests, the spec, and a JSON report with provenance: model, every attempt, every mutant, token use and your decisions.</p>
    </section>
  );
}

export default function RunView({ id }) {
  const { run, err, reload } = useRun(id);
  if (err) return <div className="card error">{err}</div>;
  if (!run) return <div className="card muted">Loading…</div>;
  const rec = run.record;
  return (
    <div className="stack">
      <section className="card">
        <div className="row spread">
          <h2>{run.title} <Status run={run} /></h2>
          <span className="muted">{run.mode === "agnes" ? `Agnes · ${run.model}` : "offline scripted"}</span>
        </div>
        <Ledger l={rec?.ledger} />
        {run.error && <div className="error" role="alert"><b>Run failed:</b> {run.error}</div>}
        {run.status === "golden_failed" && (
          <div className="error">The generated testbench never passed the known-good RTL within the repair budget, so its bug-catching numbers are not meaningful. Review the attempts below and edit it, or reject it.</div>
        )}
        {run.status === "running" && (
          <ul className="events">{run.events.slice(-8).map((e, i) => <li key={i}>{e.msg}</li>)}</ul>
        )}
      </section>
      {rec && rec.final_tb && (
        <>
          <ScoreCard rec={rec} />
          <Requirements rec={rec} />
          <Tests id={id} rec={rec} onChange={reload} />
          <Mutants rec={rec} />
          <Attempts rec={rec} />
          <Editor id={id} rec={rec} />
          <Export id={id} run={run} rec={rec} />
        </>
      )}
    </div>
  );
}
