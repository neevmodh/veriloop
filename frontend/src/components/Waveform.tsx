import type { Sig, Trace } from "@/lib/types";

type Row = { label: string; values: (number | string)[]; kind: "in" | "gold" | "bug"; diff?: boolean[]; width?: number };

const hex = (v: number | string) => (typeof v === "number" ? v.toString(16).toUpperCase() : String(v).toUpperCase());
const isBit = (vals: (number | string)[]) => vals.every((v) => v === 0 || v === 1 || v === "x" || v === "z");

export function Waveform({ trace }: { trace: Trace }) {
  const steps = trace.steps;
  const col = (s: Sig[], name: string) => s.map((x) => x[name] ?? 0);
  const rows: Row[] = [];
  for (const n of trace.inputs) rows.push({ label: n, values: col(steps.map((s) => s.in), n), kind: "in", width: trace.widths?.[n] });
  for (const n of trace.outputs) {
    const g = col(steps.map((s) => s.gold), n), b = col(steps.map((s) => s.bug), n);
    const diff = g.map((v, i) => v !== b[i]);
    rows.push({ label: `${n}`, values: g, kind: "gold", diff, width: trace.widths?.[n] });
    rows.push({ label: `${n} (bug)`, values: b, kind: "bug", diff, width: trace.widths?.[n] });
  }
  const labelW = 132, cw = 52, rh = 30, top = 26, pad = 6;
  const W = labelW + steps.length * cw + 12;
  const H = top + rows.length * (rh + pad) + 8;
  const diffCol = steps.findIndex((s) => JSON.stringify(s.gold) !== JSON.stringify(s.bug) && s.step === trace.first_diff_step);
  const color = (r: Row, bad: boolean) => (bad ? "#fb7185" : r.kind === "in" ? "#818cf8" : r.kind === "gold" ? "#34d399" : "#fbbf24");

  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-[#0d0d12] p-2">
      <svg width={W} height={H} role="img" aria-label="Waveform of correct versus buggy design">
        {diffCol >= 0 && <rect x={labelW + diffCol * cw} y={4} width={cw} height={H - 8} fill="#fb7185" opacity={0.12} rx={6} />}
        {steps.map((s, i) => (
          <g key={s.step}>
            <line x1={labelW + i * cw} x2={labelW + i * cw} y1={top - 4} y2={H - 6} stroke="#25252f" strokeDasharray="2 4" />
            <text x={labelW + i * cw + cw / 2} y={16} fontSize={10} fill={i === diffCol ? "#fb7185" : "#9494a6"} textAnchor="middle" fontFamily="ui-monospace,monospace">
              {i === 0 ? "reset" : `cycle ${s.step}`}
            </text>
          </g>
        ))}
        {rows.map((r, ri) => {
          const y0 = top + ri * (rh + pad);
          const hi = y0 + 5, lo = y0 + rh - 5;
          const bit = r.width != null ? r.width === 1 : isBit(r.values);
          return (
            <g key={ri}>
              <text x={labelW - 10} y={y0 + rh / 2 + 4} fontSize={11.5} fill={r.kind === "bug" ? "#fbbf24" : r.kind === "gold" ? "#34d399" : "#c7c7d4"} textAnchor="end" fontFamily="ui-monospace,monospace">
                {r.label}
              </text>
              {bit
                ? r.values.map((v, i) => {
                    const x = labelW + i * cw;
                    const bad = !!r.diff?.[i];
                    if (v === "x" || v === "z") return <rect key={i} x={x + 2} y={hi} width={cw - 4} height={lo - hi} fill="#3a1d22" stroke="#fb7185" strokeDasharray="3 3" rx={3} />;
                    const y = v === 1 ? hi : lo;
                    const prev = i > 0 ? r.values[i - 1] : v;
                    const py = prev === 1 ? hi : lo;
                    return (
                      <g key={i}>
                        {i > 0 && prev !== v && prev !== "x" && <line x1={x} x2={x} y1={py} y2={y} stroke={color(r, bad)} strokeWidth={2} />}
                        <line x1={x} x2={x + cw} y1={y} y2={y} stroke={color(r, bad)} strokeWidth={2.4} strokeLinecap="round" />
                      </g>
                    );
                  })
                : r.values.map((v, i) => {
                    const x = labelW + i * cw;
                    const bad = !!r.diff?.[i];
                    const unk = v === "x" || v === "z";
                    return (
                      <g key={i}>
                        <path d={`M${x + 3} ${(hi + lo) / 2} l4 -${(lo - hi) / 2} h${cw - 14} l4 ${(lo - hi) / 2} l-4 ${(lo - hi) / 2} h-${cw - 14} z`} fill={unk ? "#3a1d22" : bad ? "#3a1d22" : "#12121a"} stroke={unk ? "#fb7185" : color(r, bad)} strokeWidth={1.6} strokeDasharray={unk ? "3 3" : undefined} />
                        <text x={x + cw / 2} y={(hi + lo) / 2 + 4} fontSize={11.5} fill={bad ? "#fb7185" : "#ececf2"} textAnchor="middle" fontFamily="ui-monospace,monospace">
                          {unk ? "x" : hex(v)}
                        </text>
                      </g>
                    );
                  })}
            </g>
          );
        })}
      </svg>
      <div className="mt-1 flex flex-wrap gap-4 px-2 pb-1 text-[11px] text-muted">
        <span><i className="mr-1 inline-block h-2 w-3 rounded-sm bg-info" />input</span>
        <span><i className="mr-1 inline-block h-2 w-3 rounded-sm bg-ok" />correct design</span>
        <span><i className="mr-1 inline-block h-2 w-3 rounded-sm bg-warn" />buggy design</span>
        <span><i className="mr-1 inline-block h-2 w-3 rounded-sm bg-bad" />outputs differ</span>
        <span className="ml-auto">outputs sampled just before each rising clock edge · hex</span>
      </div>
    </div>
  );
}
