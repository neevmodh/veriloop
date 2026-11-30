import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Bug, CheckCircle2, CircleSlash, HelpCircle, ShieldAlert } from "lucide-react";
import type { MutantRow, MutantStatus, Run } from "@/lib/types";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Waveform } from "@/components/Waveform";
import { cn } from "@/lib/utils";

const meta: Record<MutantStatus, { label: string; tone: "ok" | "bad" | "neutral" | "warn"; icon: typeof Bug }> = {
  killed: { label: "caught", tone: "ok", icon: CheckCircle2 },
  survived: { label: "missed", tone: "bad", icon: ShieldAlert },
  equivalent_within_bound: { label: "equivalent", tone: "neutral", icon: CircleSlash },
  inconclusive: { label: "inconclusive", tone: "warn", icon: HelpCircle },
  invalid_mutant: { label: "invalid", tone: "neutral", icon: CircleSlash },
};
type Filter = "all" | "survived" | "killed" | "excluded";

export function Bugs({ run }: { run: Run }) {
  const all = run.record?.score?.per_mutant ?? [];
  const [filter, setFilter] = useState<Filter>(all.some((m) => m.status === "survived") ? "survived" : "all");
  const [sel, setSel] = useState<number | null>(null);
  const [view, setView] = useState<"list" | "grouped" | "heat">("list");
  const list = useMemo(() => all.filter((m) => filter === "all" || (filter === "excluded" ? !["killed", "survived"].includes(m.status) : m.status === filter)), [all, filter]);
  const cur: MutantRow | undefined = all.find((m) => m.id === sel) ?? list[0];
  const count = (f: Filter) => all.filter((m) => f === "all" || (f === "excluded" ? !["killed", "survived"].includes(m.status) : m.status === f)).length;

  return (
    <div className="grid gap-5 lg:grid-cols-5">
      <Card className="lg:col-span-2">
        <CardHeader title="Injected bugs" hint="Each is a one-line RTL change a testbench should catch" />
        <CardBody>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {(["survived", "killed", "excluded", "all"] as Filter[]).map((f) => (
              <button key={f} onClick={() => { setFilter(f); setSel(null); }} className={cn("cursor-pointer rounded-full border px-3 py-1 text-xs transition-colors", filter === f ? "border-brand bg-brand-soft text-fg" : "border-line text-muted hover:text-fg")}>
                {{ survived: "Missed", killed: "Caught", excluded: "Excluded", all: "All" }[f]} <span className="text-muted">{count(f)}</span>
              </button>
            ))}
          </div>
          <div className="mb-3 flex gap-1.5" role="group" aria-label="View">
            {([["list", "List"], ["grouped", "By line"], ["heat", "RTL heatmap"]] as const).map(([v, l]) => (
              <button key={v} aria-pressed={view === v} onClick={() => setView(v)} className={cn("cursor-pointer rounded-md border px-2.5 py-1 text-xs", view === v ? "border-brand bg-brand-soft text-fg" : "border-line text-muted hover:text-fg")}>{l}</button>
            ))}
          </div>
          {view === "heat" && <RtlHeatmap run={run} all={all} onPick={(id) => { setSel(id); setFilter("all"); }} />}
          <div className={cn("max-h-[560px] space-y-1 overflow-y-auto pr-1", view === "heat" && "hidden")}>
            {list.length === 0 && <p className="py-6 text-center text-sm text-muted">Nothing here.</p>}
            {(view === "grouped" ? [...list].sort((a, b) => a.line - b.line || a.id - b.id) : list).map((m, idx, arr) => {
              const M = meta[m.status], I = M.icon;
              const head = view === "grouped" && (idx === 0 || arr[idx - 1].line !== m.line);
              return (
                <div key={m.id}>
                {head && <div className="mt-2 px-1 font-mono text-[11px] text-muted">line {m.line} · {arr.filter((x) => x.line === m.line).length} bug(s)</div>}
                <button onClick={() => setSel(m.id)} className={cn("flex w-full cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors", cur?.id === m.id ? "border-brand/60 bg-raised" : "border-transparent hover:bg-raised/60")}>
                  <I className={cn("mt-0.5 size-4 shrink-0", m.status === "killed" ? "text-ok" : m.status === "survived" ? "text-bad" : "text-muted")} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs"><span className="font-mono text-muted">line {m.line}</span><Badge tone="info">{m.category}</Badge></div>
                    <div className="mt-1 truncate font-mono text-xs text-fg">{m.operator}</div>
                  </div>
                </button>
                </div>
              );
            })}
          </div>
        </CardBody>
      </Card>

      <Card className="lg:col-span-3">
        {cur ? <Detail m={cur} /> : <CardBody className="pt-5 text-sm text-muted">Select a bug.</CardBody>}
      </Card>
    </div>
  );
}

function Detail({ m }: { m: MutantRow }) {
  const M = meta[m.status];
  return (
    <>
      <CardHeader title={<span className="flex items-center gap-2">Bug at line {m.line} <Badge tone={M.tone}>{M.label}</Badge></span>} hint={m.operator} />
      <CardBody className="space-y-5">
        <div className="overflow-hidden rounded-xl border border-line font-mono text-xs">
          <div className="flex gap-3 border-b border-line bg-ok-soft/50 px-3 py-2"><span className="text-ok">correct</span><code className="whitespace-pre-wrap text-fg">{m.original}</code></div>
          <div className="flex gap-3 bg-bad-soft/60 px-3 py-2"><span className="text-bad">buggy&nbsp;</span><code className="whitespace-pre-wrap text-fg">{m.mutated}</code></div>
        </div>
        {m.status === "survived" && <p className="rounded-lg border border-bad/30 bg-bad-soft px-3 py-2 text-xs text-bad">Your testbench never drives the stimulus that exposes this bug, so it passes the buggy design. The waveform below is a sequence that does.</p>}
        {m.status === "killed" && m.by && m.by.length > 0 && <p className="text-xs text-muted">Caught by: {m.by.map((b) => <Badge key={b} tone="ok" className="mr-1">{b.replace(/^test_/, "")}</Badge>)}</p>}
        {m.status === "equivalent_within_bound" && <p className="rounded-lg border border-line bg-raised px-3 py-2 text-xs text-muted">A bounded formal proof found no input sequence that makes this bug observable at the outputs, so it is excluded from the score (it cannot be caught by any testbench).</p>}
        {m.status === "inconclusive" && <p className="rounded-lg border border-warn/30 bg-warn-soft px-3 py-2 text-xs text-warn">Neither the solver nor random simulation could decide this one, so it is excluded and reported separately.</p>}
        {m.trace && (
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-semibold">How this bug is exposed</div>
              <Badge tone="neutral">{m.trace.method === "random-simulation" ? "found by random simulation" : "shortest formal counterexample"} · replayed in Icarus</Badge>
            </div>
            <Waveform trace={m.trace} />
            <p className="mt-2 text-xs text-muted">Output <b className="text-fg">{m.trace.diff_outputs.join(", ")}</b> first differs at cycle {m.trace.first_diff_step}. The inputs are applied after a reset on cycle 1.</p>
          </div>
        )}
      </CardBody>
    </>
  );
}

/** Codecov-style heatmap: every RTL line shaded by how many bugs on it the testbench missed. */
function RtlHeatmap({ run, all, onPick }: { run: Run; all: MutantRow[]; onPick: (id: number) => void }) {
  const { data, isLoading } = useQuery({ queryKey: ["rtl", run.id], queryFn: () => api.rtl(run.id) });
  if (isLoading) return <div className="skeleton h-40 w-full" />;
  const lines = (data?.rtl ?? "").split("\n");
  const missed = new Map<number, MutantRow[]>(), caught = new Map<number, number>();
  for (const m of all) {
    if (m.status === "survived") missed.set(m.line, [...(missed.get(m.line) ?? []), m]);
    else if (m.status === "killed") caught.set(m.line, (caught.get(m.line) ?? 0) + 1);
  }
  const max = Math.max(1, ...[...missed.values()].map((v) => v.length));
  return (
    <div className="max-h-[560px] overflow-auto rounded-lg border border-line bg-surface py-2">
      {lines.map((t, i) => {
        const ms = missed.get(i + 1), c = caught.get(i + 1);
        const bg = ms ? `rgba(163,55,42,${0.12 + 0.5 * (ms.length / max)})` : c ? "rgba(36,96,69,.12)" : undefined;
        return (
          <div key={i} className={cn("heat-line", ms && "has")} style={{ background: bg }} title={ms ? `${ms.length} missed bug(s)` : c ? `${c} caught` : undefined}
            onClick={() => ms && onPick(ms[0].id)}><b>{i + 1}</b>{t || " "}</div>
        );
      })}
      <p className="px-3 pt-2 text-[11px] text-muted">Red = missed bugs (darker = more), green = all caught. Click a red line to inspect it.</p>
    </div>
  );
}
