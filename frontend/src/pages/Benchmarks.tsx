import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "@/lib/api";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const COLORS: Record<string, string> = { ref: "#566a60", baseline: "#b87a36", oneshot: "#6696a5", veriloop: "#265740" };
const NAMES: Record<string, string> = { ref: "Human reference", baseline: "Agnes naive single-shot", oneshot: "Agnes + VeriLoop prompt (no feedback)", veriloop: "VeriLoop (full loop)" };

export default function Benchmarks() {
  const { data, isLoading } = useQuery({ queryKey: ["eval"], queryFn: api.evalLatest });
  if (isLoading) return <p className="text-muted">Loading…</p>;
  const rows = data?.rows ?? [];
  const systems = [...new Set(rows.map((r) => r.system))];
  const problems = [...new Set(rows.map((r) => r.problem))];
  const chart = problems.map((p) => {
    const o: Record<string, string | number> = { problem: p };
    for (const s of systems) { const r = rows.find((x) => x.problem === p && x.system === s); o[s] = r ? (r.golden_pass === "True" ? Math.round(Number(r.kill_rate) * 100) : 0) : 0; }
    return o;
  });
  const summary = systems.map((s) => {
    const rs = rows.filter((r) => r.system === s), valid = rs.filter((r) => r.golden_pass === "True");
    return { s, valid: `${valid.length}/${rs.length}`, kill: valid.length ? Math.round((valid.reduce((a, r) => a + Number(r.kill_rate), 0) / valid.length) * 100) : 0,
      calls: rs.reduce((a, r) => a + Number(r.agnes_calls || 0), 0), cost: rs.reduce((a, r) => a + Number(r.est_cost_usd || 0), 0), secs: rs.reduce((a, r) => a + Number(r.seconds || 0), 0) };
  });
  const missing = ["baseline", "oneshot", "veriloop"].filter((s) => !systems.includes(s));

  return (
    <div className="space-y-6">
      <header className="work-heading">
        <h1 className="text-2xl font-bold tracking-tight">Benchmarks</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted">Every system's testbench is graded by the same scorer: it must pass the correct design under 3 seeds, then is scored on held-out bugs the model was never shown. Failures count as 0.</p>
      </header>
      {!rows.length && <Card><CardBody className="pt-5 text-sm text-muted">No results yet. Run <code className="text-fg">python eval/run_eval.py --systems ref,baseline,veriloop</code>.</CardBody></Card>}
      {missing.length > 0 && rows.length > 0 && (
        <Card className="border-warn/30"><CardBody className="pt-5 text-sm text-warn">Not yet measured: <b>{missing.map((m) => NAMES[m]).join(" and ")}</b>. These need an Agnes API key; until they run, no claim is made about them.</CardBody></Card>
      )}
      {rows.length > 0 && (
        <>
          <Card>
            <CardHeader title="Held-out bug-catch rate by block" hint={`Latest run: ${data?.run}`} />
            <CardBody>
              <div className="h-72">
                <ResponsiveContainer>
                  <BarChart data={chart} margin={{ left: -16, right: 8 }}>
                    <CartesianGrid stroke="#d2d8cc" vertical={false} />
                    <XAxis dataKey="problem" stroke="#566a60" fontSize={12} tickLine={false} />
                    <YAxis domain={[0, 100]} unit="%" stroke="#566a60" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={{ background: "#fffef7", border: "1px solid #bdc9bb", borderRadius: 8, fontSize: 12 }} cursor={{ fill: "#ffffff08" }} formatter={(v: number, n: string) => [`${v}%`, NAMES[n] ?? n]} />
                    <Legend formatter={(n: string) => NAMES[n] ?? n} wrapperStyle={{ fontSize: 12 }} />
                    {systems.map((s) => <Bar key={s} dataKey={s} fill={COLORS[s] ?? "#6696a5"} radius={[4, 4, 0, 0]} />)}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Summary" />
            <CardBody className="overflow-x-auto">
              <table className="w-full text-sm"><thead><tr className="text-left text-xs text-muted"><th className="py-2 font-medium">System</th><th className="font-medium">Valid testbenches</th><th className="font-medium">Mean bug-catch (valid)</th><th className="font-medium">Agnes calls</th><th className="font-medium">Est. cost</th><th className="font-medium">Time</th></tr></thead>
                <tbody>{summary.map((r) => (
                  <tr key={r.s} className="border-t border-line"><td className="py-3 font-medium"><span className="mr-2 inline-block size-2.5 rounded-full" style={{ background: COLORS[r.s] ?? "#6696a5" }} />{NAMES[r.s] ?? r.s}</td><td>{r.valid}</td><td><Badge tone="info">{r.kill}%</Badge></td><td>{r.calls}</td><td>${r.cost.toFixed(3)}</td><td>{Math.round(r.secs)}s</td></tr>
                ))}</tbody></table>
            </CardBody>
          </Card>
        </>
      )}
    </div>
  );
}
