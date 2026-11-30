import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, GitCompare } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { RunsTable } from "./Runs";

import { ChipExhibit } from "@/components/ChipExhibit";

export default function Dashboard() {
  const { data: ev } = useQuery({ queryKey: ["eval"], queryFn: api.evalLatest });
  const ref = ev?.rows.filter((r) => r.system === "ref") ?? [];
  const mean = ref.length ? ref.reduce((a, r) => a + Number(r.kill_rate), 0) / ref.length : null;
  return (
    <div className="space-y-8">
      <section className="hero">
        <div className="hero-copy"><p className="kicker">RTL verification workspace</p>
        <h1>Put your<br/>testbench<br/><em>to the test.</em></h1>
        <p className="lede">Inject faults into your RTL and see exactly which ones your tests catch. Trace each missed bug back to the waveform.</p>
        <div className="hero-actions"><Button asChild variant="primary" size="lg"><Link to="/audit">Audit a testbench <ArrowRight size={16}/></Link></Button><Button asChild size="lg"><Link to="/new">Generate a testbench</Link></Button></div></div>
        <ChipExhibit/>
      </section>
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Recent runs" right={<Button asChild variant="ghost" size="sm"><Link to="/runs">All runs <ArrowRight className="size-3.5" /></Link></Button>} />
          <CardBody><RunsTable limit={6} /></CardBody>
        </Card>
        <Card>
          <CardHeader title="Benchmark snapshot" hint="Human-written reference testbenches" />
          <CardBody>
            {mean == null ? <p className="text-sm text-muted">No evaluation yet. Run <code className="text-fg">eval/run_eval.py</code>.</p> : (
              <>
                <div className="bench-number">{Math.round(mean * 100)}%</div>
                <p className="mt-1 text-xs text-muted">mean held-out bug-catch rate of the human reference across {ref.length} blocks. The bar an AI testbench has to reach.</p>
                <Button asChild variant="ghost" size="sm" className="mt-3 -ml-2"><Link to="/benchmarks"><GitCompare className="size-3.5" />Open benchmarks</Link></Button>
              </>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
