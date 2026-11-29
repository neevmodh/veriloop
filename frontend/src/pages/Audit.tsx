import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ClipboardCheck, Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CodeEditor } from "@/components/CodeEditor";

/** Keep only the helpers plus the first @cocotb.test(): a deliberately weak example. */
const weaken = (tb: string) => {
  const parts = tb.split("@cocotb.test()");
  return parts.length > 2 ? parts.slice(0, 2).join("@cocotb.test()") : tb;
};

export default function Audit() {
  const nav = useNavigate();
  const { data: problems = [] } = useQuery({ queryKey: ["problems"], queryFn: api.problems });
  const [name, setName] = useState("");
  const [rtl, setRtl] = useState("");
  const [tb, setTb] = useState("");
  const [title, setTitle] = useState("audit");
  const load = (n: string, mode: "strong" | "weak") => {
    const p = problems.find((x) => x.name === n);
    if (!p) return;
    setName(n); setRtl(p.rtl); setTb(mode === "weak" ? weaken(p.ref_tb) : p.ref_tb); setTitle(`${n}-${mode}-audit`);
  };
  useEffect(() => { if (!name && problems.length) load(problems[0].name, "weak"); /* eslint-disable-next-line */ }, [problems]);
  const run = useMutation({ mutationFn: () => api.createAudit({ rtl, testbench: tb, title }), onSuccess: (r) => nav(`/runs/${r.id}`) });

  return (
    <div className="space-y-6">
      <header>
        <div className="flex items-center gap-3"><h1 className="text-2xl font-bold tracking-tight">Audit an existing testbench</h1><Badge tone="info">no AI · no API key</Badge></div>
        <p className="mt-1 max-w-3xl text-sm text-muted">
          A passing testbench says nothing about whether it would catch a bug. VeriLoop injects one-line bugs into your RTL, proves which ones are observable, and reports exactly which ones your testbench misses, with the stimulus that would expose each.
        </p>
      </header>
      <Card>
        <CardHeader title="Try an example" hint="Load a bundled block with either the strong human testbench or a deliberately weak version." />
        <CardBody className="flex flex-wrap gap-2">
          {problems.map((p) => (
            <div key={p.name} className="flex overflow-hidden rounded-xl border border-line">
              <span className="bg-raised px-3 py-1.5 text-sm font-medium">{p.name}</span>
              <button onClick={() => load(p.name, "weak")} className="cursor-pointer border-l border-line px-3 text-xs text-warn hover:bg-warn-soft">weak</button>
              <button onClick={() => load(p.name, "strong")} className="cursor-pointer border-l border-line px-3 text-xs text-ok hover:bg-ok-soft">strong</button>
            </div>
          ))}
        </CardBody>
      </Card>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card><CardHeader title="RTL" hint="Verilog / SystemVerilog; treated as correct." /><CardBody><CodeEditor value={rtl} onChange={setRtl} lang="verilog" height="380px" /></CardBody></Card>
        <Card><CardHeader title="cocotb testbench" hint="A Python module with @cocotb.test() coroutines." /><CardBody><CodeEditor value={tb} onChange={setTb} lang="python" height="380px" /></CardBody></Card>
      </div>
      {run.error && <p className="rounded-lg border border-bad/30 bg-bad-soft px-3 py-2 text-sm whitespace-pre-wrap text-bad" role="alert">{(run.error as Error).message}</p>}
      <Button variant="primary" size="lg" disabled={run.isPending || !rtl.trim() || !tb.trim()} onClick={() => run.mutate()}>
        {run.isPending ? <Loader2 className="size-4 animate-spin" /> : <ClipboardCheck className="size-4" />}Audit this testbench
      </Button>
    </div>
  );
}
