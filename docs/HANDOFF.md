# VeriLoop

**Testbenches that prove they catch bugs.**

VeriLoop is an [Agnes AI](https://agnes-ai.com)-powered verification copilot for chip designers, built for **CODERED'26 · Agnes AI · "AI for Science and Physical AI"** (chip design and verification track).

Give it a plain-English spec and RTL. Agnes drafts a self-checking **cocotb** testbench; open-source tools **grade it by injecting bugs**; the bugs it missed go back to Agnes as concrete stimulus; and a **human approves** every test. It can also **audit an existing testbench** with no AI and no API key.

> **This file is the project handoff.** If you are picking this up: read [Status](#1-status-at-handoff), run [Quick start](#2-quick-start), then skim [Rules that must not break](#6-rules-that-must-not-break) before changing the engine. The UI is free to redesign.

---

## Contents
1. [Status at handoff](#1-status-at-handoff)
2. [Quick start](#2-quick-start)
3. [What the product does](#3-what-the-product-does)
4. [How it works](#4-how-it-works)
5. [Repository map](#5-repository-map)
6. [Rules that must not break](#6-rules-that-must-not-break)
7. [API reference](#7-api-reference)
8. [Evaluation](#8-evaluation)
9. [Agnes API notes](#9-agnes-api-notes)
10. [Known issues and gotchas](#10-known-issues-and-gotchas)
11. [Roadmap: suggested next steps](#11-roadmap-suggested-next-steps)
12. [Deploying](#12-deploying)
13. [Security, data and licences](#13-security-data-and-licences)
14. [Prior art](#14-prior-art)
15. [Hackathon context and brief checklist](#15-hackathon-context-and-brief-checklist)

---

## 1. Status at handoff

| Area | State |
|---|---|
| Mutation engine (source-level bugs, disjoint train/held-out split) | Done, tested |
| Formal layer (Yosys miter from reset, shortest counterexample, simulation replay and fallback) | Done, tested |
| Generate pipeline (Agnes: requirements, testbench, repair loops) | Done, **ran live on Agnes** (see [Evaluation](#8-evaluation)) |
| Audit mode (deterministic, no key) | Done, tested, checked in a real browser |
| API (FastAPI, SSE progress, review, export) | Done, tested |
| UI (React + TS + Tailwind) | Functional, **first draft: needs design polish** (your job) |
| Evaluation harness (ref / baseline / oneshot / veriloop) | Done; live numbers in [section 8](#8-evaluation) |
| Public deployment | **Not done** (see [section 12](#12-deploying)) |

**Test suite:** `24 tests`, all passing (`.venv/bin/python -m pytest`, about 50 s).
**Not yet measured / unverified:** exact Agnes pricing, the free-tier rate limit (third-party listings disagree: 10, 20 or 30 requests/min; check the console), and whether `agnes-3.0-flash` exists for your account.

---

## 2. Quick start

**You need:** Python 3.11+, Node 20+, and the EDA tools `iverilog`, `yosys`, `verilator`.

```bash
# macOS
brew install icarus-verilog yosys verilator
# Linux: apt install iverilog yosys verilator   (or the OSS CAD Suite)

git clone https://github.com/neevmodh/veriloop && cd veriloop   # private repo: you need a collaborator invite
python3.11 -m venv .venv
.venv/bin/pip install -e '.[dev]'

cp .env.example .env     # then put YOUR OWN key in .env  (AGNES_API_KEY=...). .env is git-ignored.
(cd frontend && npm install && npm run build)

.venv/bin/python -m backend.cli serve      # http://localhost:8000
```

**Dev loop** (hot reload): terminal 1 `.venv/bin/uvicorn backend.api:app --reload`, terminal 2 `cd frontend && npm run dev` (http://localhost:5173, proxies `/api` to :8000).

**No key yet?** Audit mode works without one. For UI work without spending tokens, run the server with `VERILOOP_OFFLINE=1` (replays the hand-written testbenches for the bundled blocks; clearly labelled "offline scripted" everywhere; never use it for reported numbers).

**CLI:** `.venv/bin/python -m backend.cli run eval/problems/fifo` (needs a key).
**Tests:** `.venv/bin/python -m pytest` (needs the EDA tools; no key needed).

---

## 3. What the product does

### Generate (uses Agnes)
Spec + RTL in; a graded, reviewable cocotb testbench out. The page shows a live six-stage pipeline, then a workspace with tabs:

| Tab | What it shows |
|---|---|
| Overview | Held-out bug-catch ring, caught-vs-missed by bug type, improvement per repair round, run cost |
| Requirements | Each requirement Agnes extracted, its spec quote (**verified word for word** or flagged), and the tests covering it |
| Review tests | Per-test approve / reject (persisted), and how many bugs each test catches on its own |
| Bugs | Every injected bug as a one-line RTL diff, status, which test caught it, and a golden-vs-buggy waveform |
| Attempts | Every version Agnes produced with a real side-by-side diff |
| Source | Editable testbench, **Re-grade**, and **Ask Agnes to cover N missed bugs** |

### Audit (no AI, no key)
Paste RTL + a cocotb testbench. Get the bug-catch rate, every missed bug as an RTL diff, and the **shortest input sequence that would expose it** as a waveform. Example: a reset-only testbench for a 4-bit counter *passes* yet misses **26 of 31** injected bugs (Audit → counter → weak).

### Other pages
Overview (dashboard), Runs (history), Benchmarks (reads `results/*/results.csv`).

---

## 4. How it works

```
spec (+RTL)
  │
  ├─[Agnes]  spec_extract: numbered requirements R1..Rn, each with a source_quote
  │           └─ [deterministic] quote must appear verbatim in the spec, else flagged
  ├─[Agnes]  generate_tb: Python reference model + cocotb tests named test_R<n>_...
  │           └─ [deterministic] lint: syntax, cocotb-1.x API misuse, requirement coverage
  │
  ├─[no AI]  compile · run on the correct RTL under 3 random seeds   (must pass: "golden")
  ├─[no AI]  inject source-level bugs (mutants) → formal classification (see below)
  │
  ├─ loop (max 4 repairs):
  │    golden fails      → [Agnes] repair_golden   (failure text in, fixed testbench out)
  │    bugs survive      → [Agnes] repair_mutants  (RTL change + exposing STIMULUS in)
  │
  ├─[no AI]  FINAL SCORE on the held-out half of the bug pool
  └─[human]  approve / edit / reject tests → export zip (testbench + report.json)
```

### Bug classification (the engine's core, `backend/checks/`)
For each mutant of the correct RTL:
1. **Compile check** (Icarus); invalid mutants are dropped.
2. **Formal miter** (Yosys): golden vs mutant, bounded SAT from the **reset state** (reset forced on cycle 1; cycle 1 outputs excluded because power-up state is unknowable). Depths 3, 6, 12 shallow-first, so any counterexample found is the **shortest**. Budget: 10 s per proof.
3. **Outcome:**
   - *counterexample found* → **observable bug**. It is **replayed** on both designs in Icarus to confirm it is real and to produce the waveform.
   - *no counterexample within 12 cycles* → **equivalent within bound**, excluded from the score and listed. **Second opinion:** 2000 steps of random simulation; if it separates them, the mutant is promoted back to an observable bug.
   - *solver cannot decide* (e.g. inferred latch, timeout) → **random differential simulation** as fallback; if still undecided → **inconclusive**, excluded and listed.
4. A testbench **kills** a mutant if any test fails, errors, or hangs on it.

---

## 5. Repository map

```
backend/
  api.py                 FastAPI app: runs, audits, review, export, SSE, serves frontend/dist
  cli.py                 `serve` and `run <problem-dir>`
  export.py              parse tests/requirement tags from a testbench; drop rejected tests
  agnes/
    client.py            OpenAI-compatible Agnes client: backoff on 429/5xx, proactive RPM spacing,
                         truncation retry (reasoning model), disk cache, token ledger
    offline.py           OFFLINE scripted stand-in (UI dev / CI only)
  checks/                ← the deterministic engine (no AI anywhere in here)
    srcmutate.py         Verilog lexer + mutation operators + disjoint train/held-out partition
    mutate.py            builds a classified mutant set (compile → formal → replay), with caching
    formal.py            Yosys miter + SAT, reset detection, counterexample parsing
    replay.py            counterexample replay in Icarus; random differential simulation fallback
    simulate.py          run a cocotb testbench on a DUT (isolated process, timeout); mutation_score()
    sim_worker.py        the isolated cocotb process (cocotb keeps global state)
    rtl_info.py          compile check, port extraction via Yosys JSON
  pipeline/
    spec_extract.py      Agnes → requirements; verifies quotes
    generate_tb.py       Agnes → testbench; lint; builds the survivor/stimulus repair prompt
    run.py               run_veriloop (the loop), run_baseline (naive), run_audit (deterministic)
    score.py             the single scorer used for EVERY system; Problem loader
    common.py            prompt loading, JSON/code extraction
    prompts/*.md         the 5 prompts (spec_extract, generate_tb, baseline_tb, repair_golden, repair_mutants)
  store/db.py            SQLite: runs, events, human decisions (stdlib only)
  tests/                 24 tests

frontend/                React 18 + TypeScript + Tailwind v4 + Radix + TanStack Query + CodeMirror 6 + Recharts
  src/pages/             Dashboard, NewRun, Audit, Runs, RunPage, Benchmarks
  src/components/        Layout, Waveform (custom SVG), CodeEditor/DiffView, StatusBadge
  src/components/run/    Pipeline (SSE stepper), Overview, Requirements, Tests, Bugs, Attempts, Source
  src/components/ui/     button, badge, card, tabs, tooltip (shadcn-style primitives)
  src/lib/               api.ts (typed client), types.ts (mirrors backend payloads), utils.ts

eval/
  run_eval.py            evaluation harness (ref / baseline / oneshot / veriloop)
  problems/<name>/       spec.md, golden.v, ref_tb.py (human testbench), meta.json   (5 blocks, all original)

results/                 evaluation outputs (results.csv, report.md, runs/*.json). work/ dirs are git-ignored
docs/                    CODERED'26 Round 1 deck (.pptx)
Dockerfile, pyproject.toml, .env.example
```

`frontend/src/lib/types.ts` mirrors the JSON the backend returns (`Run`, `RunRecord`, `Score`, `MutantRow`, `Trace`). **If you change a backend payload, change that file.** `tsc` runs as part of `npm run build` and will tell you what broke.

---

## 6. Rules that must not break

These are what make the numbers trustworthy. Each exists because the opposite produces a flattering but wrong result.

1. **Held-out split stays disjoint.** `srcmutate.partition()` gives a *feedback* half (shown to the model) and a *held-out* half (scoring only), deduplicated on mutated text. Never score a system on bugs it was shown.
2. **Repair hints are stimulus only.** `generate_tb.describe_survivors()` gives Agnes the RTL change and the input sequence, **never the expected output values**. They must come from the spec, otherwise the testbench copies the RTL's behaviour (and the RTL may be the buggy thing in real use).
3. **First draft never sees the RTL.** `generate()` gets the spec and port list only. That is what makes the testbench independent verification.
4. **One scorer for all systems.** Everything goes through `score.score_testbench()`: pass the correct design under 3 seeds, then held-out kill rate. A testbench that fails the correct design scores **0**, not "n/a".
5. **Excluded bugs are reported, never dropped silently.** Equivalent / inconclusive counts appear in the score and UI.
6. **An "equivalent" verdict needs the simulation second opinion** (`mutate.build`). A bounded proof alone can hide a real bug and inflate the score.
7. **Never mutate `for`/`while` headers.** `i = i - 1` makes an infinite loop that hangs Yosys (this once cost the arbiter 70 s per run).
8. **Quote verification is deterministic.** Do not let a model grade its own quotes.
9. **Offline mode must stay labelled** and must never feed a reported number.
10. **Never commit `.env`.** Only `.env.example` (blank values) is tracked.

---

## 7. API reference

Base: `http://localhost:8000`. Errors are `{"detail": "<user-readable message>"}` with a 4xx/5xx status; validation errors are ordered **local-first** (does the RTL compile? is the spec long enough?) before environment errors (missing key).

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | tool availability, key set?, offline mode, model |
| GET | `/api/problems` | bundled blocks (spec, rtl, ref_tb) |
| POST | `/api/runs` | start Generate `{spec, rtl, title, problem?}` → `{id}` |
| POST | `/api/audits` | start Audit `{rtl, testbench, title}` → `{id}` (no key needed) |
| GET | `/api/runs`, `/api/runs/{id}` | list / full run (record, tests, diffs, decisions, events) |
| GET | `/api/runs/{id}/stream` | **SSE**: `progress` events (`stage:<key>\|<text>`), then `done` |
| POST | `/api/runs/{id}/tests/{name}/decision` | `{decision: approve\|reject\|clear}` |
| POST | `/api/runs/{id}/rescore` | re-grade an edited testbench `{source}` with the same checks |
| POST | `/api/runs/{id}/suggest` | ask Agnes (once) for tests covering missed bugs; returns source, saves nothing |
| GET | `/api/runs/{id}/export` | zip: `tb_veriloop.py` (rejected tests removed), `report.json`, `spec.md` |
| GET | `/api/eval/latest` | newest `results/*/results.csv` for the Benchmarks page |

**Run record shape** (`GET /api/runs/{id}` → `record`): `plan` (requirements with `quote_verified`), `attempts[]` (each with `kind`, `golden_pass`, `train_kill_rate`, `tb_source`), `final_tb`, `score` (`golden_pass`, `kill_rate`, `killed`, `distinguishable`, `equivalent`, `inconclusive`, `per_mutant[]`), `ledger` (calls, tokens, retries, 429s, truncations).
Each `per_mutant[]` entry: `category, operator, line, original, mutated, status (killed|survived|equivalent_within_bound|inconclusive), by[], trace{steps[], first_diff_step, diff_outputs, widths}`.

Only one pipeline runs at a time (a semaphore in `api.py`), because the free Agnes tier is rate limited.

---

## 8. Evaluation

```bash
.venv/bin/python eval/run_eval.py --systems ref                          # no key; seconds
.venv/bin/python eval/run_eval.py --systems baseline,oneshot,veriloop    # needs key; ~25 min for 5 blocks
.venv/bin/python eval/run_eval.py --systems veriloop --problems fifo --no-cache   # fresh calls (cost/latency)
```

| System | What it is |
|---|---|
| `ref` | the hand-written human testbench (the bar to reach) |
| `baseline` | naive single-shot Agnes prompt, no plan, no feedback |
| `oneshot` | **ablation**: VeriLoop's spec extraction and prompt, but **no repair loop**; isolates the value of feedback from the value of a good prompt |
| `veriloop` | the full pipeline |

Output goes to `results/<run>/` (`results.csv`, `report.md`, `runs/<problem>__<system>.json`). The Benchmarks page reads the newest one. Protocol: see [rules 1, 4, 5](#6-rules-that-must-not-break).

### Results

**Human reference (`ref`)**, verified: 5/5 pass their correct RTL; mean held-out bug-catch **98%** (counter, fifo, arbiter, alu 100%; seqdet 88%). `results/ref_check/report.md`.

**Live Agnes run (`baseline` vs `oneshot` vs `veriloop`): in progress at the time of writing.** The full table will be in `results/live2/report.md`. Interim, first two blocks: on `alu` the naive baseline passed, the one-shot ablation **failed the correct design**, and the full loop **repaired it** in one round and caught 24/24 held-out bugs; on `arbiter` both the baseline and the one-shot ablation failed the correct design. Do not quote these until the full run is in.

<!--RESULTS-->

**Caveats that apply to every number above:**
- **Small bug sets.** 8-24 observable bugs per block. Treat percentages as indicative, not precise.
- **One run per cell** (temperature 0.2). Variance is not measured; repeat before claiming a ranking.
- **Cost columns:** `est_cost_usd` uses *unverified* third-party prices (`$0.03/$0.15` per 1M tokens, set in `eval/run_eval.py`). Override with `--price-in/--price-out` once you know the real rates. Reasoning tokens dominate cost (a single call can be 5-20k).
- **The response cache** (`.cache/agnes`) is shared across systems, so `oneshot` and `veriloop` get the *identical* first draft (good for the ablation). Cache replays now count as billed calls with their original tokens, but entries written **before** that change carry no token data. For clean cost/latency numbers, delete `.cache/agnes` or pass `--no-cache`.

---

## 9. Agnes API notes

- Endpoint: OpenAI-compatible, `AGNES_BASE_URL=https://apihub.agnes-ai.com/v1`, model `AGNES_MODEL=agnes-2.5-flash`.
- **It is a reasoning model.** Hidden reasoning tokens count against `max_tokens`; a small limit returns an *empty* `content` with `finish_reason=length` (`message.reasoning_content` holds the thinking). `client.py` detects truncation, retries with double the budget (to 32k), bills the wasted call, and tracks `reasoning_tokens`. A typical VeriLoop call uses 5-20k reasoning tokens.
- **Latency:** 20-60 s per call, so a full run is 1-3 minutes.
- **Rate limit:** the free tier is dynamic and listings disagree (10 / 20 / 30 requests/min). `client.py` spaces calls by `AGNES_MIN_INTERVAL` (default 6 s) and backs off on HTTP 429 with bounded retries; every retry and 429 is counted in the ledger and shown in the UI.
- **JSON mode / tool calling:** unverified. We do not rely on either: JSON is extracted tolerantly (`common.extract_json`) with one bounded re-ask.
- Finalist teams get US$10 of credit per member (brief), not pooled.

---

## 10. Known issues and gotchas

**Things that already bit us (don't repeat them):**
- **Stale `vite.config.js`** silently overrides `vite.config.ts` (no alias, no Tailwind). Only `vite.config.ts` should exist.
- **cocotb under pytest:** it rejects relative `results_xml` paths when `PYTEST*` env vars exist. `simulate.py` strips them and `sim_worker.py` uses absolute paths.
- **Yosys can't SAT-model latches or memories directly.** Memories need `memory_map` (done); mutants that infer latches fall back to simulation.
- **Power-up state:** the formal model assumes init-zero; real simulation starts at `x`. That is why reset is forced on cycle 1 and cycle-1 outputs are skipped.
- **Navigating to the same URL with a different hash does not reload the page**, so you can test stale JS. Hard reload when testing UI changes.
- macOS `sed -i` needs an empty-string argument; prefer Python for scripted edits.

**Open issues:**
- Bug sets are small for tiny blocks; consider more operators or more/larger blocks.
- Kill rate measures sensitivity to single-fault bugs, not functional completeness (no coverage metric yet).
- Equivalence is bounded at 12 cycles; deep-state bugs may be missed or mis-excluded (mitigated, not eliminated).
- Single-module designs only; no hierarchy.
- The waveform view is a custom SVG: no zoom/pan, fixed 12-ish cycle windows.
- No auth, no multi-user isolation, no job queue (one run at a time, in-process threads, SQLite). Fine for a demo; not for a public deployment.
- Run artefacts accumulate in `.runs/` and `.cache/`; there is no cleanup.

---

## 11. Roadmap: suggested next steps

**UI / UX (the handoff priority)**
- [ ] Visual polish pass: spacing, empty states, loading skeletons, responsive layout, light theme, favicon/brand.
- [ ] Waveform: zoom/pan, signal grouping, hover values, click a cycle to highlight the matching input row.
- [ ] Source tab: show per-test pass/fail; inline "this line exposes bug #N"; diff vs previous attempt in the editor.
- [ ] Bugs tab: group by source line, a "heatmap" of the RTL showing which lines have missed bugs.
- [ ] Audit: drag-and-drop file upload (`.v`, `.sv`, `.py`) instead of paste only.
- [ ] Benchmarks: per-bug drill-down; show variance once multiple runs exist.
- [ ] Guided "demo mode" for judges (pre-filled weak-vs-strong audit, then Generate).

**Product / engine**
- [ ] **Run the full live evaluation multiple times** and report mean ± spread (see caveats in section 8).
- [ ] Add larger blocks (UART, SPI, I2C, small CPU datapath) and/or import a licensed benchmark (check the licence first; the bundled blocks are original).
- [ ] Coverage metric (Verilator line/toggle) alongside kill rate.
- [ ] SystemVerilog assertions (SVA) mode checked with SymbiYosys; guard against vacuous assertions.
- [ ] Self-consistency: sample N testbenches and vote / merge.
- [ ] Streaming Agnes responses to the UI (the API supports `stream=True`).
- [ ] Persist the mutant classification per RTL hash so repeat runs are instant.

**Ops**
- [ ] Rate-limit / auth / spend cap before any public deployment ([section 12](#12-deploying)).
- [ ] CI: GitHub Actions running `pytest` and `npm run build` (needs the EDA tools; use the Dockerfile).
- [ ] Cleanup job for `.runs/` and `.cache/`.

---

## 12. Deploying

**Docker (works anywhere with a VM/container host):**
```bash
docker build -t veriloop . && docker run --env-file .env -p 8000:8000 -v veriloop_data:/data veriloop
```
**Platforms that fit:** Railway, Fly.io, Render, or any VM, because the backend needs native binaries (`iverilog`, `yosys`), a **writable disk**, background threads and runs of several minutes.

**Vercel does not fit the backend.** Its serverless functions have short time limits, an ephemeral filesystem and no way to install the EDA tools, so Generate/Audit cannot run there. Two workable shapes if Vercel is required: (a) host **only the static frontend** on Vercel and point `/api` at a backend deployed elsewhere (add CORS or a rewrite), or (b) ship a **read-only demo build** of the frontend that replays recorded runs (it must be clearly labelled as recorded, per the brief). Neither is built yet.

**Before exposing it publicly:** anyone with the link can trigger Generate runs on your Agnes key and send designs to a third-party model. Put auth or a spend cap in front, or disable Generate and expose Audit only (Audit needs no key and sends nothing to a model).

---

## 13. Security, data and licences

- **Keys:** `AGNES_API_KEY` lives only in `.env` (git-ignored). `.env.example` must stay blank. Each developer uses their **own** key. If a key is ever committed, rotate it immediately.
- **What goes to the model:** the first draft sees only the spec and port list. In repair rounds, the **changed RTL line and the exposing input sequence** for each missed bug are also sent. Do not use confidential designs with a free-tier model (the brief notes free-tier requests may be used to improve products).
- **Data:** run history, specs and RTL are stored in `veriloop.db` / `.runs/` (git-ignored).
- **Licences:** code is MIT. No proprietary EDA tools or datasets; the five bundled blocks are original. Check any third-party benchmark's licence before bundling it.

---

## 14. Prior art

- LLM spec-to-RTL generation is near saturation on standard benchmarks (e.g. MAGE reports about 95% pass@1 on VerilogEval, [arXiv 2412.07822](https://arxiv.org/abs/2412.07822)); LLM **testbench** generation is not: AutoBench/CorrectBench report roughly 50-70% testbench pass rates, weakest on sequential designs ([CorrectBench, arXiv 2411.08510](https://www.alphaxiv.org/abs/2411.08510)); NVIDIA's CVDP finds verification the hardest category ([arXiv 2506.14074](https://arxiv.org/abs/2506.14074)).
- Mutation scoring with surviving-mutant feedback already exists: [an LLM testbench agent scored by coverage and formal-filtered mutation](https://github.com/Ana2601/uvm-testbench-generator-agent), [mutation-guided assertion refinement (arXiv 2606.21451)](https://arxiv.org/pdf/2606.21451). Source-level HDL fault libraries: [VeriBugBench (arXiv 2609.18022)](https://arxiv.org/abs/2609.18022). [GateTruth (arXiv 2608.12635)](https://arxiv.org/pdf/2608.12635) shows some shipped RTL benchmark testbenches catch 0% of injected bugs, which motivates Audit mode.
- **What this project adds:** solver counterexamples as **stimulus-only** repair hints; a disjoint held-out bug split; reset-aware formal classification cross-checked by simulation; requirement-to-test traceability with verified quotes; and a human-in-the-loop product around it. We did not find prior work combining these. We have not searched exhaustively, so read that as "not found", not "does not exist".
- Secondary sources behind some figures above are summaries, not the papers themselves; verify numbers against the originals before quoting them in a submission.

---

## 15. Hackathon context and brief checklist

**CODERED'26** (BMSIT&M, Bengaluru) · track **Agnes AI / Open Challenge 01**, prize pool ₹25k + ₹20k.
**Timeline:** R1 idea deck 30 Nov · R1 results 2 Dec · **R2 online pitch 12-13 Dec** · top 60 on 14 Dec · **R3 24-hour on-campus build 28-29 Dec** · VentureX investor pitch 30 Dec. The R1 deck is in `docs/`.

| Brief requirement | Where it is met |
|---|---|
| One user, one bottleneck, one measurable outcome | Verification engineer; hand-writing trustworthy testbenches; held-out bug-catch rate |
| Agnes used *inside* the product | `spec_extract`, `generate_tb`, `repair_*` prompts in `backend/pipeline/` |
| README says where Agnes is used and which model | [Section 9](#9-agnes-api-notes) and the table below |
| Traceable inputs, checked outputs | Verified quotes, requirement↔test matrix, formal+replayed evidence, SQLite provenance |
| Generated suggestions kept separate from validated results | "AI-generated, unvalidated until you approve"; golden-pass gate; export report |
| Review / revise / approve / reject | Review tests tab, editable Source, Re-grade |
| Repeatable baseline comparison | `eval/run_eval.py` (`ref`, `baseline`, `oneshot`, `veriloop`) |
| Report time, API usage, cost, **failures and retries** | `results.csv` / `report.md` list every run; ledger shows retries, 429s, truncations |
| Handle HTTP 429 and failures with bounded retries | `backend/agnes/client.py` (tested) |
| Invalid-input and API-failure handling in the demo | Local-first validation errors; explicit "AGNES_API_KEY not set" / "Agnes unavailable after N attempts" |
| Protected credentials | `.env` git-ignored; never logged |
| Honest demos, label recordings | Offline mode is labelled everywhere; no recorded demo is presented as live |

| Feature | Model |
|---|---|
| Spec → numbered requirements with source quotes | `agnes-2.5-flash` |
| Reference model + cocotb test generation | `agnes-2.5-flash` |
| Repair loop and "cover my missed bugs" | `agnes-2.5-flash` |

---

## Appendix: bundled blocks

`eval/problems/`: `counter` (4-bit up/down), `fifo` (8×8, simultaneous read/write corner cases), `arbiter` (4-way round-robin), `seqdet` (overlapping 1011 detector with `valid`), `alu` (8-bit combinational). Each has `spec.md` (numbered behaviours), `golden.v`, `ref_tb.py` (human testbench) and `meta.json`. To add one, create a folder with those four files; `run_eval.py` and the UI pick it up automatically.
