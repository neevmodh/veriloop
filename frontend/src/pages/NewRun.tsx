import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Loader2, ShieldCheck, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CodeEditor } from "@/components/CodeEditor";
import { cn } from "@/lib/utils";

export default function NewRun() {
  const nav = useNavigate();
  const { data: problems = [] } = useQuery({ queryKey: ["problems"], queryFn: api.problems });
  const { data: health } = useQuery({ queryKey: ["health"], queryFn: api.health });
  const [sel, setSel] = useState<string>("");
  const [title, setTitle] = useState("my-block");
  const [spec, setSpec] = useState("");
  const [rtl, setRtl] = useState("");
  useEffect(() => {
    if (!sel && problems.length) pick(problems[0].name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [problems]);
  const pick = (name: string) => {
    const p = problems.find((x) => x.name === name);
    if (p) { setSel(name); setTitle(p.name); setSpec(p.spec); setRtl(p.rtl); }
  };
  const run = useMutation({ mutationFn: () => api.createRun({ spec, rtl, title, problem: sel || null }), onSuccess: (r) => nav(`/runs/${r.id}`) });
  const needsKey = health && !health.agnes_key_set && !health.offline_mode;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Generate a verified testbench</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">Give VeriLoop a plain-English spec and the RTL. Agnes drafts the testbench, open-source tools grade it by injecting bugs, and you approve it.</p>
      </header>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card>
            <CardHeader title="Start from a bundled block" hint="Or edit / paste your own below" />
            <CardBody className="flex flex-wrap gap-2">
              {problems.map((p) => (
                <button key={p.name} onClick={() => pick(p.name)} className={cn("cursor-pointer rounded-xl border px-4 py-2 text-left text-sm transition-colors", sel === p.name ? "border-brand bg-brand-soft" : "border-line bg-raised/40 hover:border-line-strong")}>
                  <div className="font-semibold">{p.name}</div><div className="text-[11px] text-muted">{p.kind}</div>
                </button>
              ))}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Spec" hint="Numbered behaviours work best: each becomes a requirement tied to a quote." />
            <CardBody><CodeEditor value={spec} onChange={(v) => { setSpec(v); setSel(""); }} lang="text" height="240px" placeholder="Module name, ports, numbered behaviours…" /></CardBody>
          </Card>
          <Card>
            <CardHeader title="RTL" hint="Verilog / SystemVerilog. Treated as correct: it is the golden reference the testbench is graded against." />
            <CardBody><CodeEditor value={rtl} onChange={(v) => { setRtl(v); setSel(""); }} lang="verilog" height="300px" placeholder="module …" /></CardBody>
          </Card>
        </div>
        <div className="space-y-5">
          <Card className="sticky top-6">
            <CardHeader title="Run" />
            <CardBody className="space-y-4">
              <label className="block text-xs text-muted">Name
                <input value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1 w-full rounded-lg border border-line bg-raised px-3 py-2 text-sm text-fg outline-none focus:border-brand" />
              </label>
              {run.error && <p className="rounded-lg border border-bad/30 bg-bad-soft px-3 py-2 text-xs whitespace-pre-wrap text-bad" role="alert">{(run.error as Error).message}</p>}
              {needsKey && <p className="rounded-lg border border-warn/30 bg-warn-soft px-3 py-2 text-xs text-warn">Set <code>AGNES_API_KEY</code> on the server to generate. You can still <b>audit</b> existing testbenches without a key.</p>}
              <Button variant="primary" size="lg" className="w-full" disabled={run.isPending || !spec.trim() || !rtl.trim()} onClick={() => run.mutate()}>
                {run.isPending ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}Generate and verify
              </Button>
              <ul className="space-y-2 text-xs text-muted">
                <li className="flex gap-2"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-ok" />Spec quotes are verified word for word.</li>
                <li className="flex gap-2"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-ok" />Must pass the correct design under 3 random seeds.</li>
                <li className="flex gap-2"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-ok" />Scored on bugs the model never saw.</li>
              </ul>
              <div className="rounded-lg border border-line bg-raised/40 p-3 text-[11px] text-muted">
                <Badge tone="warn" className="mb-1.5">Data note</Badge><br />
                The first draft sees only your spec and the port list. In repair rounds, the changed RTL line and input stimulus for each missed bug are also sent to Agnes. Don't submit confidential designs to a free-tier model.
              </div>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
