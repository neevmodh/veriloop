import { api, DEMO } from "./api";

/** Keep only the helpers plus the first @cocotb.test(): a deliberately weak example. */
export const weaken = (tb: string) => {
  const parts = tb.split("@cocotb.test()");
  return parts.length > 2 ? parts.slice(0, 2).join("@cocotb.test()") : tb;
};

/** Guided demo: audit a deliberately weak counter testbench and return the new run id. */
export async function startDemoAudit(): Promise<string> {
  if (DEMO) { const r = (await api.runs()).find((x) => x.title === "counter-weak-demo"); if (r) return r.id; }
  const problems = await api.problems();
  const p = problems.find((x) => x.name === "counter") ?? problems[0];
  if (!p) throw new Error("No bundled problems available");
  const r = await api.createAudit({ rtl: p.rtl, testbench: weaken(p.ref_tb), title: `${p.name}-weak-demo` });
  return r.id;
}
