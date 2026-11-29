import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { Run } from "@/lib/types";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export function Tests({ run }: { run: Run }) {
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: ({ t, d }: { t: string; d: "approve" | "reject" | "clear" }) => api.decide(run.id, t, d),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["run", run.id] }),
    onError: (e: Error) => toast.error(e.message),
  });
  const tests = run.record?.tests ?? [];
  const ap = tests.filter((t) => t.decision === "approve").length, rj = tests.filter((t) => t.decision === "reject").length;
  const max = Math.max(1, ...tests.map((t) => t.kills));
  return (
    <Card>
      <CardHeader title="Review tests" hint="AI-generated and unvalidated until you decide. Rejected tests are removed from the export."
        right={<div className="flex gap-2"><Badge tone="ok">{ap} approved</Badge><Badge tone="bad">{rj} rejected</Badge><Badge>{tests.length - ap - rj} open</Badge></div>} />
      <CardBody>
        <div className="divide-y divide-line">
          {tests.map((t) => (
            <div key={t.name} className={cn("flex flex-wrap items-center gap-4 py-3", t.decision === "reject" && "opacity-50")}>
              <div className="min-w-0 flex-1">
                <div className={cn("truncate font-mono text-sm", t.decision === "reject" && "line-through")}>{t.name}</div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  {t.reqs.length ? t.reqs.map((r) => <Badge key={r} tone="info">{r}</Badge>) : /random/.test(t.name) ? <Badge>all requirements</Badge> : <Badge tone="warn">untagged</Badge>}
                </div>
              </div>
              <div className="w-48">
                <div className="mb-1 flex justify-between text-[11px] text-muted"><span>bugs caught alone</span><b className="text-fg">{t.kills}</b></div>
                <div className="h-1.5 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full bg-ok" style={{ width: `${(t.kills / max) * 100}%` }} /></div>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant={t.decision === "approve" ? "ok" : "secondary"} onClick={() => m.mutate({ t: t.name, d: t.decision === "approve" ? "clear" : "approve" })}><Check className="size-3.5" />Approve</Button>
                <Button size="sm" variant={t.decision === "reject" ? "danger" : "secondary"} onClick={() => m.mutate({ t: t.name, d: t.decision === "reject" ? "clear" : "reject" })}><X className="size-3.5" />Reject</Button>
              </div>
            </div>
          ))}
        </div>
      </CardBody>
    </Card>
  );
}
