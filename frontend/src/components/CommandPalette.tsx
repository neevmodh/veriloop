import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Command } from "cmdk";
import { toast } from "sonner";
import { Keyboard, Play, Search } from "lucide-react";
import { api } from "@/lib/api";
import { startDemoAudit } from "@/lib/demo";

const pages = [
  { to: "/", label: "Overview", keys: "g o" },
  { to: "/new", label: "Generate a testbench", keys: "g n" },
  { to: "/audit", label: "Audit a testbench", keys: "g a" },
  { to: "/runs", label: "Runs", keys: "g r" },
  { to: "/benchmarks", label: "Benchmarks", keys: "g b" },
];
const shortcuts: [string, string][] = [
  ["Ctrl/\u2318 K  or  /", "Open command palette"],
  ["?", "Show this cheat-sheet"],
  ["g then o / n / a / r / b", "Go to Overview / Generate / Audit / Runs / Benchmarks"],
  ["Esc", "Close dialogs"],
];
const isTyping = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) || !!el.closest?.(".cm-editor"));
};

export function CommandPalette() {
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [help, setHelp] = useState(false);
  const { data: runs = [] } = useQuery({ queryKey: ["runs"], queryFn: api.runs, enabled: open });

  useEffect(() => {
    let g = 0;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); return; }
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      if (e.key === "/") { e.preventDefault(); setOpen(true); return; }
      if (e.key === "?") { setHelp((h) => !h); return; }
      if (g && Date.now() - g < 1200) {
        const hit = pages.find((p) => p.keys.endsWith(e.key.toLowerCase()));
        g = 0;
        if (hit) { e.preventDefault(); nav(hit.to); }
        return;
      }
      if (e.key === "g") g = Date.now();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [nav]);

  const go = (to: string) => { setOpen(false); nav(to); };
  const demo = async () => {
    setOpen(false);
    const t = toast.loading("Running demo audit on a weak counter testbench\u2026");
    try { const id = await startDemoAudit(); toast.success("Demo ready: see which bugs the weak testbench misses.", { id: t }); nav(`/runs/${id}`); }
    catch (e) { toast.error((e as Error).message, { id: t }); }
  };

  return (
    <>
      <Command.Dialog open={open} onOpenChange={setOpen} label="Command palette" className="palette" overlayClassName="palette-overlay" contentClassName="palette-box">
        <div className="palette-input"><Search size={16} aria-hidden="true" /><Command.Input placeholder={"Search pages, runs, actions\u2026"} autoFocus /></div>
        <Command.List>
          <Command.Empty>No results.</Command.Empty>
          <Command.Group heading="Go to">
            {pages.map((p) => <Command.Item key={p.to} value={`go ${p.label}`} onSelect={() => go(p.to)}>{p.label}<kbd>{p.keys}</kbd></Command.Item>)}
          </Command.Group>
          <Command.Group heading="Actions">
            <Command.Item value="demo guided weak audit" onSelect={demo}><Play size={14} aria-hidden="true" />Run guided demo (weak vs strong audit)</Command.Item>
            <Command.Item value="keyboard shortcuts help" onSelect={() => { setOpen(false); setHelp(true); }}><Keyboard size={14} aria-hidden="true" />Keyboard shortcuts<kbd>?</kbd></Command.Item>
          </Command.Group>
          {runs.length > 0 && (
            <Command.Group heading="Runs">
              {runs.slice(0, 20).map((r) => <Command.Item key={r.id} value={`run ${r.title} ${r.kind}`} onSelect={() => go(`/runs/${r.id}`)}>{r.title}<kbd>{r.kind}</kbd></Command.Item>)}
            </Command.Group>
          )}
        </Command.List>
      </Command.Dialog>
      {help && (
        <div className="palette-overlay" onClick={() => setHelp(false)} role="presentation">
          <div className="palette-box help" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" onClick={(e) => e.stopPropagation()}>
            <h2>Keyboard shortcuts</h2>
            <dl>{shortcuts.map(([k, d]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{d}</dd></div>)}</dl>
            <button className="chip-control" onClick={() => setHelp(false)}>Close</button>
          </div>
        </div>
      )}
    </>
  );
}
