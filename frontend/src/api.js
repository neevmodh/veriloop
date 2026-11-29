async function req(path, opts = {}) {
  const r = await fetch(path, { headers: { "Content-Type": "application/json" }, ...opts });
  const text = await r.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  if (!r.ok) {
    const detail = data && data.detail ? (typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail)) : text || r.statusText;
    throw new Error(detail);
  }
  return data;
}

export const api = {
  health: () => req("/api/health"),
  problems: () => req("/api/problems"),
  runs: () => req("/api/runs"),
  run: (id) => req(`/api/runs/${id}`),
  createRun: (body) => req("/api/runs", { method: "POST", body: JSON.stringify(body) }),
  decide: (id, test, decision, note = "") =>
    req(`/api/runs/${id}/tests/${encodeURIComponent(test)}/decision`, { method: "POST", body: JSON.stringify({ decision, note }) }),
  rescore: (id, source) => req(`/api/runs/${id}/rescore`, { method: "POST", body: JSON.stringify({ source }) }),
  exportUrl: (id) => `/api/runs/${id}/export`,
};
