import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Download } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatusBadge } from "@/components/StatusBadge";
import { Pipeline, useRunStream } from "@/components/run/Pipeline";
import { Overview } from "@/components/run/Overview";
import { Requirements } from "@/components/run/Requirements";
import { Tests } from "@/components/run/Tests";
import { Bugs } from "@/components/run/Bugs";
import { Attempts } from "@/components/run/Attempts";
import { Source } from "@/components/run/Source";

export default function RunPage() {
  const { id = "" } = useParams();
  const { data: run, error, isLoading } = useQuery({
    queryKey: ["run", id], queryFn: () => api.run(id),
    refetchInterval: (q) => (q.state.data?.status === "running" ? 4000 : false),
  });
  useRunStream(id, run?.status === "running");

  if (isLoading) return <div className="text-muted">Loading…</div>;
  if (error || !run) return <Card><CardBody className="pt-5 text-bad">{(error as Error)?.message ?? "Run not found"}</CardBody></Card>;
  const rec = run.record;
  const ready = !!rec?.final_tb;
  const audit = run.kind === "audit";
  const missed = (rec?.score?.per_mutant ?? []).filter((m) => m.status === "survived").length;

  return (
    <div className="space-y-6">
      <div>
        <Link to="/runs" className="mb-3 inline-flex items-center gap-1 text-xs text-muted hover:text-fg"><ArrowLeft className="size-3.5" />All runs</Link>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold tracking-tight">{run.title}</h1>
              <StatusBadge status={run.status} kind={run.kind} />
              <Badge tone={audit ? "info" : "brand"}>{audit ? "Audit" : "Generate"}</Badge>
              <Badge>{run.mode === "agnes" ? `Agnes · ${run.model}` : run.mode === "offline-scripted" ? "offline scripted" : "no AI used"}</Badge>
            </div>
            <p className="mt-1 text-sm text-muted">Module <span className="font-mono text-fg">{run.top}</span></p>
          </div>
          {ready && <Button asChild variant="primary"><a href={api.exportUrl(run.id)}><Download className="size-4" />Export bundle</a></Button>}
        </div>
      </div>

      {run.error && <Card className="border-bad/40"><CardBody className="pt-5 text-sm text-bad"><b>Run failed:</b> {run.error}</CardBody></Card>}
      {run.status === "golden_failed" && (
        <Card className="border-bad/40"><CardBody className="pt-5 text-sm text-bad">
          {audit ? "Your testbench fails the supplied RTL, so its bug-catching numbers are not meaningful. Fix the testbench (or the RTL) first." : "The generated testbench never passed the known-good RTL within the repair budget, so its bug numbers are not meaningful. Inspect the attempts, edit it, or reject it."}
        </CardBody></Card>
      )}

      <Pipeline run={run} />

      {ready && (
        <Tabs defaultValue="overview">
          <TabsList>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            {!audit && <TabsTrigger value="requirements">Requirements</TabsTrigger>}
            {!audit && <TabsTrigger value="tests">Review tests</TabsTrigger>}
            <TabsTrigger value="bugs">Bugs{missed > 0 && <span className="ml-1.5 rounded-full bg-bad-soft px-1.5 text-[10px] text-bad">{missed} missed</span>}</TabsTrigger>
            {!audit && <TabsTrigger value="attempts">Attempts</TabsTrigger>}
            <TabsTrigger value="source">Source</TabsTrigger>
          </TabsList>
          <TabsContent value="overview"><Overview run={run} /></TabsContent>
          {!audit && <TabsContent value="requirements"><Requirements run={run} /></TabsContent>}
          {!audit && <TabsContent value="tests"><Tests run={run} /></TabsContent>}
          <TabsContent value="bugs"><Bugs run={run} /></TabsContent>
          {!audit && <TabsContent value="attempts"><Attempts run={run} /></TabsContent>}
          <TabsContent value="source"><Source run={run} /></TabsContent>
        </Tabs>
      )}
    </div>
  );
}
