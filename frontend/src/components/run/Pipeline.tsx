import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Circle, Loader2, X } from "lucide-react";
import type { Run } from "@/lib/types";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const STAGES: Record<string, { key: string; label: string; ai?: boolean }[]> = {
  generate: [
    { key: "validate", label: "Validate RTL" },
    { key: "plan", label: "Extract requirements", ai: true },
    { key: "mutants", label: "Inject & classify bugs" },
    { key: "generate", label: "Write testbench", ai: true },
    { key: "loop", label: "Verify & repair loop", ai: true },
    { key: "final", label: "Score on held-out bugs" },
  ],
  audit: [
    { key: "validate", label: "Validate RTL" },
    { key: "mutants", label: "Inject & classify bugs" },
    { key: "final", label: "Run your testbench" },
  ],
};
const alias: Record<string, string> = { repair: "loop", mutation: "loop" };

export function useRunStream(id: string, enabled: boolean) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    const es = new EventSource(`/api/runs/${id}/stream`);
    const refresh = () => qc.invalidateQueries({ queryKey: ["run", id] });
    es.addEventListener("progress", refresh);
    es.addEventListener("done", () => { refresh(); es.close(); });
    es.onerror = () => es.close();
    return () => es.close();
  }, [id, enabled, qc]);
}

export function Pipeline({ run }: { run: Run }) {
  const stages = STAGES[run.kind] ?? STAGES.generate;
  const evs = run.events.filter((e) => e.msg.startsWith("stage:")).map((e) => {
    const [k, text] = e.msg.slice(6).split("|");
    return { key: alias[k] ?? k, text };
  });
  const running = run.status === "running";
  const currentKey = evs.length ? evs[evs.length - 1].key : "";
  const curIdx = Math.max(stages.findIndex((s) => s.key === currentKey), running ? 0 : stages.length);
  const failed = !running && run.status === "error";
  const lastText = evs.length ? evs[evs.length - 1].text : running ? "Queued…" : "";
  const loopMsgs = run.events.filter((e) => /stage:(repair|mutation)\|/.test(e.msg)).map((e) => e.msg.split("|")[1]);

  return (
    <Card>
      <CardHeader title="Pipeline" hint={run.kind === "audit" ? "Deterministic: no AI is used in an audit." : "Agnes steps are marked; every other step is a deterministic open-source check."} />
      <CardBody>
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          {stages.map((s, i) => {
            const done = !running && !failed ? true : i < curIdx;
            const active = running && i === curIdx;
            const bad = failed && i === curIdx;
            return (
              <li key={s.key} className={cn("rounded-xl border px-3 py-2.5 transition-colors", active ? "border-brand/60 bg-brand-soft" : done ? "border-ok/30 bg-ok-soft/40" : bad ? "border-bad/40 bg-bad-soft" : "border-line bg-raised/40")}>
                <div className="flex items-center gap-2 text-xs font-medium">
                  {active ? <Loader2 className="size-4 animate-spin text-brand" /> : bad ? <X className="size-4 text-bad" /> : done ? <Check className="size-4 text-ok" /> : <Circle className="size-4 text-muted" />}
                  <span className={cn(done || active ? "text-fg" : "text-muted")}>{s.label}</span>
                </div>
                {s.ai && <div className="mt-1.5 text-[10px] font-semibold tracking-wider text-[#ff8a8d] uppercase">Agnes</div>}
              </li>
            );
          })}
        </ol>
        {(running || loopMsgs.length > 0) && (
          <div className="mt-4 rounded-xl border border-line bg-[#0d0d12] p-3 font-mono text-xs text-muted">
            {running && <div className="mb-1 flex items-center gap-2 text-fg"><span className="size-2 rounded-full bg-brand pulse-ring" />{lastText}</div>}
            {loopMsgs.map((m, i) => <div key={i} className="truncate">› {m}</div>)}
          </div>
        )}
      </CardBody>
    </Card>
  );
}
