export type Health = { ok: boolean; tools?: Record<string, boolean>; agnes_key_set?: boolean; offline_mode?: boolean; model?: string };
export type Problem = { name: string; kind: string; spec: string; rtl: string; ref_tb: string };
export type Sig = Record<string, number | string>;
export type TraceStep = { step: number; in: Sig; gold: Sig; bug: Sig };
export type Trace = {
  steps: TraceStep[]; first_diff_step: number; diff_outputs: string[]; clock: string | null;
  inputs: string[]; outputs: string[]; widths?: Record<string, number>; method?: string;
};
export type MutantStatus = "killed" | "survived" | "equivalent_within_bound" | "inconclusive" | "invalid_mutant";
export type MutantRow = {
  id: number; category: string; operator: string; line: number; original: string; mutated: string;
  distinguishable: boolean | null; trace: Trace | null; status: MutantStatus; by?: string[];
};
export type Score = {
  compiles: boolean; golden_pass: boolean; golden_seeds_passed: number; kill_rate: number; killed: number;
  distinguishable: number; equivalent: number; invalid: number; inconclusive: number; note: string; per_mutant: MutantRow[];
};
export type Requirement = { id: string; text: string; source_quote: string; quote_verified: boolean; tests: string[] };
export type Plan = { module: string; clock: string | null; reset: Record<string, unknown>; requirements: Requirement[]; ambiguities: string[]; port_warnings: string[] };
export type Attempt = {
  round: number; kind: "initial" | "repair_golden" | "strengthen"; lint: string[]; golden_pass: boolean | null;
  train_kill_rate: number | null; survivors: number | null; tb_source: string;
};
export type TestRow = { name: string; reqs: string[]; kills: number; decision: "approve" | "reject" | null };
export type Ledger = {
  calls: number; cache_hits: number; prompt_tokens: number; completion_tokens: number; retries: number;
  rate_limited: number; failures: number; seconds: number; events: number;
};
export type RunRecord = {
  problem: string; system: string; kind: string; status: string; error: string; plan: Plan | null; attempts: Attempt[];
  final_tb: string; score: Score | null; ledger: Ledger; seconds: number; tests?: TestRow[]; diffs?: string[];
};
export type Run = {
  id: string; created: number; title: string; mode: string; model: string; status: string; kind: "generate" | "audit";
  spec: string; top: string; error: string; record: RunRecord | null; events: { ts: number; msg: string }[];
  decisions: Record<string, { decision: "approve" | "reject"; note: string }>;
};
export type RunSummary = { id: string; created: number; title: string; mode: string; model: string; status: string; kind: string };
export type EvalRow = Record<string, string>;
