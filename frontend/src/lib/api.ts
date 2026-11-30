import type { EvalRow, Health, Problem, Run, RunSummary, Score } from "./types";

export const DEMO = import.meta.env.VITE_DEMO === "1";

type Bundle = { health: unknown; problems: unknown; runs: { id: string; title: string }[]; eval: unknown; run: Record<string, unknown>; rtl: Record<string, unknown> };
let bundle: Promise<Bundle> | null = null;

/** Recorded demo: reads are served from a static bundle of real runs; anything that would compute or mutate is refused. */
async function demoReq<T>(path: string, opts: RequestInit): Promise<T> {
  bundle ??= fetch("/demo/data.json").then((r) => r.json());
  const d = await bundle;
  if ((opts.method ?? "GET") !== "GET") throw new Error("Recorded read-only demo: live runs happen on the full backend, not here.");
  const p = path.split("?")[0];
  let m: RegExpMatchArray | null;
  if (p === "/api/health") return d.health as T;
  if (p === "/api/problems") return d.problems as T;
  if (p === "/api/runs") return d.runs as T;
  if (p === "/api/eval/latest") return d.eval as T;
  if ((m = p.match(/^\/api\/runs\/([^/]+)\/rtl$/))) return d.rtl[m[1]] as T;
  if ((m = p.match(/^\/api\/runs\/([^/]+)$/)) && d.run[m[1]]) return d.run[m[1]] as T;
  throw new Error("Not part of the recorded demo.");
}

async function req<T>(path: string, opts: RequestInit = {}): Promise<T> {
  if (DEMO) return demoReq<T>(path, opts);
  const r = await fetch(path, { headers: { "Content-Type": "application/json" }, ...opts });
  const text = await r.text();
  let data: unknown = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* non-JSON body */ }
  if (!r.ok) {
    const d = (data as { detail?: unknown } | null)?.detail;
    throw new Error(typeof d === "string" ? d : d ? JSON.stringify(d) : text || r.statusText);
  }
  return data as T;
}

export const api = {
  health: () => req<Health>("/api/health"),
  problems: () => req<Problem[]>("/api/problems"),
  runs: () => req<RunSummary[]>("/api/runs"),
  run: (id: string) => req<Run>(`/api/runs/${id}`),
  createRun: (b: { spec: string; rtl: string; title: string; problem: string | null }) =>
    req<{ id: string }>("/api/runs", { method: "POST", body: JSON.stringify(b) }),
  createAudit: (b: { rtl: string; testbench: string; title: string }) =>
    req<{ id: string }>("/api/audits", { method: "POST", body: JSON.stringify(b) }),
  decide: (id: string, test: string, decision: "approve" | "reject" | "clear") =>
    req<{ ok: boolean }>(`/api/runs/${id}/tests/${encodeURIComponent(test)}/decision`, { method: "POST", body: JSON.stringify({ decision, note: "" }) }),
  rescore: (id: string, source: string) => req<Score>(`/api/runs/${id}/rescore`, { method: "POST", body: JSON.stringify({ source }) }),
  suggest: (id: string) => req<{ source: string; lint: string[]; covered: number }>(`/api/runs/${id}/suggest`, { method: "POST" }),
  rtl: (id: string) => req<{ rtl: string; spec: string }>(`/api/runs/${id}/rtl`),
  evalLatest: () => req<{ run: string | null; rows: EvalRow[]; report?: string }>("/api/eval/latest"),
  exportUrl: (id: string) => `/api/runs/${id}/export`,
};
