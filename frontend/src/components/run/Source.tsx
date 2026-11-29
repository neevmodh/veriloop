import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, RefreshCw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { Run, Score } from "@/lib/types";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CodeEditor } from "@/components/CodeEditor";
import { pct } from "@/lib/utils";

export function Source({ run }: { run: Run }) {
  const rec = run.record!;
  const [src, setSrc] = useState(rec.final_tb);
  const [res, setRes] = useState<Score | null>(null);
  useEffect(() => setSrc(rec.final_tb), [rec.final_tb]);
  const missed = (rec.score?.per_mutant ?? []).filter((m) => m.status === "survived").length;

  const regrade = useMutation({ mutationFn: () => api.rescore(run.id, src), onSuccess: setRes, onError: (e: Error) => toast.error(e.message) });
  const suggest = useMutation({
    mutationFn: () => api.suggest(run.id),
    onSuccess: (r) => { setSrc(r.source); setRes(null); toast.success(`Agnes proposed tests for ${r.covered} missed bugs. Review, then re-grade.`); },
    onError: (e: Error) => toast.error(e.message),
  });
  const dirty = src !== rec.final_tb;
  const qc = useQueryClient();

  return (
    <Card>
      <CardHeader title="Testbench source" hint="Edit freely. Re-grading runs the same checks against the same bugs."
        right={
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => suggest.mutate()} disabled={suggest.isPending || missed === 0} title={missed === 0 ? "No missed bugs to cover" : "Needs an Agnes API key"}>
              {suggest.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}Ask Agnes to cover {missed} missed
            </Button>
            <Button size="sm" variant="primary" onClick={() => regrade.mutate()} disabled={regrade.isPending}>
              {regrade.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}Re-grade{dirty ? " edited version" : ""}
            </Button>
          </div>
        } />
      <CardBody className="space-y-3">
        <CodeEditor value={src} onChange={setSrc} height="460px" />
        {res && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Badge tone={res.golden_pass ? "ok" : "bad"}>{res.golden_pass ? "passes correct design" : "fails correct design"}</Badge>
            {res.golden_pass
              ? <><Badge tone="info">caught {res.killed}/{res.distinguishable} ({pct(res.kill_rate)})</Badge>
                  <span className="text-xs text-muted">was {pct(rec.score?.kill_rate)} ({rec.score?.killed}/{rec.score?.distinguishable})</span></>
              : <span className="text-xs whitespace-pre-wrap text-bad">{res.note}</span>}
            <Button size="sm" variant="ghost" onClick={() => qc.invalidateQueries({ queryKey: ["run", run.id] })}>Refresh run</Button>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
