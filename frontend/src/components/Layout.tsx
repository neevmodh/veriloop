import { Link, NavLink, Outlet } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Activity } from "lucide-react";
import { api, DEMO } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { CommandPalette } from "@/components/CommandPalette";

const nav = [
  { to: "/", label: "Overview", end: true },
  { to: "/new", label: "Generate" },
  { to: "/audit", label: "Audit a testbench" },
  { to: "/runs", label: "Runs" },
  { to: "/benchmarks", label: "Benchmarks" },
];

export default function Layout() {
  const { data: h, isError } = useQuery({ queryKey: ["health"], queryFn: api.health, refetchInterval: 15000 });
  return (
    <div className="studio">
      <a className="skip" href="#workspace">Skip to workspace</a>
      <CommandPalette/>
      <header className="mast">
        <Link to="/" className="wordmark"><Activity aria-hidden="true"/>VeriLoop</Link>
        <nav aria-label="Workspace">{nav.map(({to,label,end})=><NavLink key={to} to={to} end={end} className={({isActive})=>cn("navitem",isActive && "current")}>{label}</NavLink>)}</nav>
        <details className="env"><summary><i className={h?.ok ? "online" : ""}/>{isError ? "Disconnected" : "Environment"}</summary>
        <div>{h && Object.entries(h.tools ?? {}).map(([t,ok])=><Badge key={t} tone={ok?"ok":"bad"}>{t}</Badge>)}<p>{h?.agnes_key_set ? h.model : "Agnes key unavailable"}</p></div></details>
      </header>
      <div>
        {DEMO && <div className="border-b border-info/30 bg-info-soft px-6 py-2 text-xs text-info" role="note">Recorded read-only demo: these are real runs captured from the full app (Audit is deterministic; the Generate run used Agnes). Live Generate and Audit need the backend.</div>}
        {h?.offline_mode && (
          <div className="border-b border-warn/30 bg-warn-soft px-6 py-2 text-xs text-warn">
            Offline scripted mode: bundled problems replay hand-written testbenches. This is <b>not</b> Agnes output.
          </div>
        )}
        <main id="workspace" className="workspace"><Outlet /></main>
        <footer className="px-8 pb-8 text-center text-xs text-muted">
          AI output is a suggestion until the checks validate it and a human approves it. VeriLoop is not a sign-off tool.
        </footer>
      </div>
    </div>
  );
}
