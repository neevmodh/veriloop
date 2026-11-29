import { NavLink, Outlet } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, ClipboardCheck, Home, History, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const nav = [
  { to: "/", label: "Overview", icon: Home, end: true },
  { to: "/new", label: "Generate", icon: Sparkles },
  { to: "/audit", label: "Audit a testbench", icon: ClipboardCheck },
  { to: "/runs", label: "Runs", icon: History },
  { to: "/benchmarks", label: "Benchmarks", icon: BarChart3 },
];

export default function Layout() {
  const { data: h, isError } = useQuery({ queryKey: ["health"], queryFn: api.health, refetchInterval: 15000 });
  return (
    <div className="flex min-h-full flex-col md:flex-row">
      <aside className="border-b border-line bg-surface md:sticky md:top-0 md:h-screen md:w-64 md:shrink-0 md:border-r md:border-b-0">
        <div className="flex items-center gap-3 px-5 py-4">
          <div className="grid size-9 place-items-center rounded-xl bg-brand text-lg font-extrabold shadow-[0_0_30px_-4px_rgb(237_32_36/.7)]">V</div>
          <div>
            <div className="text-[17px] leading-tight font-bold tracking-tight">VeriLoop</div>
            <div className="text-[11px] text-muted">testbenches that prove they catch bugs</div>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col md:pb-0">
          {nav.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end}
              className={({ isActive }) => cn("flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm whitespace-nowrap transition-colors", isActive ? "bg-raised text-fg" : "text-muted hover:bg-raised/60 hover:text-fg")}>
              <Icon className="size-4" />{label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-6 hidden space-y-2 px-5 md:block">
          <div className="text-[11px] font-semibold tracking-wider text-muted uppercase">Environment</div>
          {isError && <Badge tone="bad">backend unreachable</Badge>}
          <div className="flex flex-wrap gap-1.5">
            {h?.tools && Object.entries(h.tools).map(([t, ok]) => <Badge key={t} tone={ok ? "ok" : "bad"}>{t}</Badge>)}
          </div>
          {h && <Badge tone={h.agnes_key_set ? "ok" : "warn"}>{h.agnes_key_set ? `Agnes · ${h.model}` : "Agnes key not set"}</Badge>}
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        {h?.offline_mode && (
          <div className="border-b border-warn/30 bg-warn-soft px-6 py-2 text-xs text-warn">
            Offline scripted mode: bundled problems replay hand-written testbenches. This is <b>not</b> Agnes output.
          </div>
        )}
        <main className="mx-auto w-full max-w-6xl px-5 py-8 md:px-8"><Outlet /></main>
        <footer className="px-8 pb-8 text-center text-xs text-muted">
          AI output is a suggestion until the checks validate it and a human approves it. VeriLoop is not a sign-off tool.
        </footer>
      </div>
    </div>
  );
}
