import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip as RTip, XAxis, YAxis, Legend } from "recharts";
import { ShieldCheck, Bot, Cpu } from "lucide-react";
import type { Run } from "@/lib/types";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { pct } from "@/lib/utils";

function Ring({ value, label, sub }: { value: number; label: string; sub: string }) {
  const r = 52, c = 2 * Math.PI * r;
  const tone = value >= 0.9 ? "#34d399" : value >= 0.6 ? "#fbbf24" : "#fb7185";
  return (
    <div className="flex items-center gap-5">
      <svg width={128} height={128} viewBox="0 0 128 128" role="img" aria-label={`${label} ${pct(value)}`}>
        <circle cx={64} cy={64} r={r} fill="none" stroke="#25252f" strokeWidth={11} />
        <circle cx={64} cy={64} r={r} fill="none" stroke={tone} strokeWidth={11} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - value)} transform="rotate(-90 64 64)" style={{ transition: "stroke-dashoffset .8s ease" }} />
        <text x={64} y={72} textAnchor="middle" fontSize={28} fontWeight={700} fill="#ececf2">{pct(value)}</text>
      </svg>
      <div><div className="text-sm font-semibold">{label}</div><div className="mt-1 max-w-48 text-xs text-muted">{sub}</div></div>
    </div>
  );
}

export function Overview({ run }: { run: Run }) {
  const rec = run.record!, sc = rec.score;
  if (!sc) return null;
  const cats: Record<string, { cat: string; caught: number; missed: number }> = {};
  for (const m of sc.per_mutant) {
    if (m.status !== "killed" && m.status !== "survived") continue;
    const c = (cats[m.category] ??= { cat: m.category, caught: 0, missed: 0 });
    m.status === "killed" ? c.caught++ : c.missed++;
  }
  const rounds = rec.attempts.map((a, i) => ({ name: i === 0 ? "initial" : `round ${i}`, rate: a.train_kill_rate == null ? 0 : Math.round(a.train_kill_rate * 100), ok: a.golden_pass }));
  const small = sc.distinguishable < 20;

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader title="Evidence" hint="Measured by independent tools, never by the model" />
        <CardBody className="space-y-6">
          <div className="grid gap-6 sm:grid-cols-2">
            <Ring value={sc.golden_pass ? sc.kill_rate : 0} label={run.kind === "audit" ? "Bugs caught" : "Held-out bugs caught"} sub={sc.golden_pass ? (run.kind === "audit" ? `${sc.killed} of ${sc.distinguishable} observable bugs injected into your RTL` : `${sc.killed} of ${sc.distinguishable} observable bugs the model never saw`) : "Not meaningful: the testbench fails the correct design"} />
            <div className="grid grid-cols-2 gap-3">
              <Stat tone={sc.golden_pass ? "ok" : "bad"} k={sc.golden_pass ? "Passes" : "Fails"} v={`golden RTL, ${sc.golden_seeds_passed}/3 seeds`} />
              <Stat k={String(sc.equivalent)} v="equivalent bugs excluded" />
              <Stat k={String(sc.inconclusive)} v="inconclusive excluded" />
              <Stat k={String(Math.max(rec.attempts.length - 1, 0))} v={run.kind === "audit" ? "AI rounds (none)" : "repair rounds"} />
            </div>
          </div>
          {small && <p className="rounded-lg border border-warn/30 bg-warn-soft px-3 py-2 text-xs text-warn">Small bug set ({sc.distinguishable}): treat the percentage as indicative. Small RTL means few distinct bugs to inject.</p>}
          {sc.note && <p className="rounded-lg border border-bad/30 bg-bad-soft px-3 py-2 text-xs whitespace-pre-wrap text-bad">{sc.note}</p>}
          <div>
            <div className="mb-2 text-xs font-medium text-muted">Bugs by type: caught vs missed</div>
            <div className="h-48">
              <ResponsiveContainer>
                <BarChart data={Object.values(cats)} margin={{ left: -20, right: 8 }}>
                  <CartesianGrid stroke="#25252f" vertical={false} />
                  <XAxis dataKey="cat" stroke="#9494a6" fontSize={11} tickLine={false} />
                  <YAxis stroke="#9494a6" fontSize={11} allowDecimals={false} tickLine={false} axisLine={false} />
                  <RTip contentStyle={{ background: "#16161d", border: "1px solid #34343f", borderRadius: 8, fontSize: 12 }} cursor={{ fill: "#ffffff08" }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="caught" stackId="a" fill="#34d399" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="missed" stackId="a" fill="#fb7185" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </CardBody>
      </Card>
      <div className="space-y-5">
        {run.kind === "generate" && rounds.length > 1 && (
          <Card>
            <CardHeader title="Improvement across rounds" hint="Feedback-set kill rate per attempt" />
            <CardBody>
              <div className="h-44">
                <ResponsiveContainer>
                  <BarChart data={rounds} margin={{ left: -24, right: 4 }}>
                    <CartesianGrid stroke="#25252f" vertical={false} />
                    <XAxis dataKey="name" stroke="#9494a6" fontSize={10} tickLine={false} />
                    <YAxis domain={[0, 100]} stroke="#9494a6" fontSize={10} tickLine={false} axisLine={false} unit="%" />
                    <RTip contentStyle={{ background: "#16161d", border: "1px solid #34343f", borderRadius: 8, fontSize: 12 }} cursor={{ fill: "#ffffff08" }} />
                    <Bar dataKey="rate" radius={[4, 4, 0, 0]}>{rounds.map((r, i) => <Cell key={i} fill={r.ok ? "#818cf8" : "#fb7185"} />)}</Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-2 text-[11px] text-muted">Red bars: the testbench failed the correct design that round.</p>
            </CardBody>
          </Card>
        )}
        <Card>
          <CardHeader title="Where AI is, and isn't" />
          <CardBody className="space-y-3 text-xs text-muted">
            {run.kind === "generate" ? (
              <>
                <Row icon={Bot} tone="brand" t="Agnes" d="Extracts requirements, writes the reference model and tests, repairs them." />
                <Row icon={Cpu} tone="info" t="Deterministic" d="Quote checks, compile, golden-RTL runs, bug injection, formal proofs, scoring." />
                <Row icon={ShieldCheck} tone="ok" t="You" d="Approve, edit or reject every test before export." />
              </>
            ) : (
              <>
                <Row icon={Cpu} tone="info" t="Deterministic" d="Everything here is measured by open-source tools. No AI, no API key." />
                <Row icon={Bot} tone="brand" t="Optional" d="On the Source tab, ask Agnes to propose tests for the bugs you missed." />
              </>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Run cost" />
          <CardBody className="flex flex-wrap gap-2">
            <Badge>Agnes calls {rec.ledger?.calls ?? 0}</Badge>
            <Badge>tokens {(rec.ledger?.prompt_tokens ?? 0) + (rec.ledger?.completion_tokens ?? 0)}</Badge>
            <Badge>retries {rec.ledger?.retries ?? 0}</Badge>
            <Badge>429s {rec.ledger?.rate_limited ?? 0}</Badge>
            <Badge>{rec.seconds.toFixed(1)}s</Badge>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

const Stat = ({ k, v, tone }: { k: string; v: string; tone?: "ok" | "bad" }) => (
  <div className="rounded-xl border border-line bg-raised/50 px-3 py-2.5">
    <div className={`text-xl font-bold ${tone === "ok" ? "text-ok" : tone === "bad" ? "text-bad" : ""}`}>{k}</div>
    <div className="text-[11px] text-muted">{v}</div>
  </div>
);
const Row = ({ icon: I, tone, t, d }: { icon: typeof Bot; tone: "brand" | "info" | "ok"; t: string; d: string }) => (
  <div className="flex gap-3">
    <div className={`grid size-7 shrink-0 place-items-center rounded-lg ${tone === "brand" ? "bg-brand-soft text-[#ff8a8d]" : tone === "info" ? "bg-info-soft text-info" : "bg-ok-soft text-ok"}`}><I className="size-4" /></div>
    <div><div className="font-semibold text-fg">{t}</div>{d}</div>
  </div>
);
