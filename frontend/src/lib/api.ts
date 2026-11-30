import type { EvalRow, Health, Problem, Run, RunSummary, Score } from "./types";

async function req<T>(path: string, opts: RequestInit = {}): Promise<T> {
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
