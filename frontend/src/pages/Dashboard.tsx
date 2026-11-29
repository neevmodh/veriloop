import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Bot, ClipboardCheck, Bug, GitCompare, ScanSearch, Sparkles, UserCheck } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { RunsTable } from "./Runs";

const steps = [
  { icon: Bot, t: "Agnes drafts", d: "Numbered requirements tied to your spec, a reference model and cocotb tests." },
  { icon: Bug, t: "Bugs are injected", d: "One-line RTL faults. Formal proofs separate real bugs from unobservable ones." },
  { icon: ScanSearch, t: "Missed bugs come back", d: "With the exact stimulus that exposes them. Expected values must come from the spec." },
  { icon: UserCheck, t: "You decide", d: "Approve, edit or reject each test. Scores use bugs the model never saw." },
];

export default function Dashboard() {
  const { data: ev } = useQuery({ queryKey: ["eval"], queryFn: api.evalLatest });
  const ref = ev?.rows.filter((r) => r.system === "ref") ?? [];
  const mean = ref.length ? ref.reduce((a, r) => a + Number(r.kill_rate), 0) / ref.length : null;
  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-3xl border border-line bg-surface px-8 py-10">
        <div className="pointer-events-none absolute -top-24 -right-24 size-80 rounded-full bg-brand/20 blur-3xl" />
        <div className="relative max-w-2xl">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-line bg-raised px-3 py-1 text-xs text-muted"><span className="size-1.5 rounded-full bg-brand" />Agnes AI · chip design &amp; verification</div>
          <h1 className="text-4xl leading-[1.1] font-extrabold tracking-tight">Don't trust an AI-written testbench.<br /><span className="text-brand">Make it prove itself.</span></h1>
          <p className="mt-4 text-[15px] text-muted">Verification eats most of a chip project, yet LLM testbenches often pass buggy designs. VeriLoop grades every testbench by injecting bugs, shows you the ones it missed, and feeds them back as concrete stimulus.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild variant="primary" size="lg"><Link to="/new"><Sparkles className="size-4" />Generate a testbench</Link></Button>
            <Button asChild size="lg"><Link to="/audit"><ClipboardCheck className="size-4" />Audit an existing one</Link></Button>
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map(({ icon: I, t, d }, i) => (
          <Card key={t}><CardBody className="pt-5">
            <div className="mb-3 flex items-center gap-3"><div className="grid size-9 place-items-center rounded-xl bg-brand-soft text-[#ff8a8d]"><I className="size-4.5" /></div><span className="text-xs font-semibold text-muted">STEP {i + 1}</span></div>
            <div className="font-semibold">{t}</div><p className="mt-1 text-xs leading-relaxed text-muted">{d}</p>
          </CardBody></Card>
        ))}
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
                <div className="text-4xl font-extrabold">{Math.round(mean * 100)}%</div>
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
