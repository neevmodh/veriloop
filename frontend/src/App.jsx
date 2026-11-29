import React, { useEffect, useState } from "react";
import { api } from "./api.js";
import NewRun from "./NewRun.jsx";
import RunView from "./RunView.jsx";

function useHash() {
  const [h, setH] = useState(window.location.hash);
  useEffect(() => {
    const f = () => setH(window.location.hash);
    window.addEventListener("hashchange", f);
    return () => window.removeEventListener("hashchange", f);
  }, []);
  return h;
}

export default function App() {
  const hash = useHash();
  const [health, setHealth] = useState(null);
  useEffect(() => { api.health().then(setHealth).catch(() => setHealth({ ok: false })); }, []);
  const m = hash.match(/^#\/run\/(\w+)/);

  return (
    <div className="app">
      <header className="top">
        <a href="#/" className="brand"><span className="logo">V</span> VeriLoop<span className="tag">testbenches that prove they catch bugs</span></a>
        <div className="pills">
          {health && health.ok === false && <span className="pill bad">backend unreachable</span>}
          {health && health.tools && Object.entries(health.tools).map(([t, ok]) => (
            <span key={t} className={"pill " + (ok ? "ok" : "bad")}>{t} {ok ? "✓" : "missing"}</span>
          ))}
          {health && health.ok && (
            <span className={"pill " + (health.agnes_key_set ? "ok" : "warn")}>Agnes {health.agnes_key_set ? health.model : "key not set"}</span>
          )}
        </div>
      </header>
      {health && health.offline_mode && (
        <div className="banner">OFFLINE SCRIPTED MODE: runs on bundled problems replay hand-written testbenches. This is not Agnes output.</div>
      )}
      <main>{m ? <RunView id={m[1]} /> : <NewRun health={health} />}</main>
      <footer>AI output is a suggestion until the checks above validate it, and a human approves it. Not a sign-off tool.</footer>
    </div>
  );
}
