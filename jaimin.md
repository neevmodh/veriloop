# jaimin.md: agent briefing for the VeriLoop project

> **Audience:** an AI coding agent (and Jaimin) taking over this repository.
> **Purpose:** after reading this single file you should understand the hackathon, every problem statement, why we chose ours, what is built, what is broken or unmeasured, and what to do next.
> **Companion:** `README.md` is the full technical handoff (architecture, API, rules). This file is the *context and orientation* layer. When they disagree, the code wins, then README, then this file.

---

## 0. Instructions to the agent (read first)

1. **Do not commit secrets.** `.env` is git-ignored and holds `AGNES_API_KEY`. `.env.example` must stay blank. Each developer uses their **own** key. Never print, log, paste or commit a key. If one leaks, tell the user to rotate it.
2. **Ask before outward-facing actions:** deploying, publishing, changing repo visibility, inviting people, sending messages, spending significant API budget. The repo is **private**; keep it that way unless the user says otherwise.
3. **Never claim a result that was not measured.** This project's value is *trustworthy numbers*. If the live evaluation has not run for a cell, say "not measured". Quote numbers only from `results/<run>/report.md`.
4. **Respect the ten rules in `README.md` section 6** before touching `backend/checks/`, `backend/pipeline/score.py` or the prompts. The UI (`frontend/`) is free to redesign.
5. **Run the tests after backend changes:** `.venv/bin/python -m pytest` (24 tests, about 50 s). After frontend changes: `cd frontend && npm run build` (runs `tsc` too).
6. **Keep `frontend/src/lib/types.ts` in sync** with backend payloads.
7. Prefer small commits with clear messages; the git history is part of the demo story.
8. The hackathon brief forbids certain things (see section 4): a generic chat wrapper, a concept deck without working software, unlabelled prerecorded demos, unsupported claims of production readiness.

---

## 1. The event: CODERED'26

- **What:** national-level, product-focused hackathon by the Entrepreneurship Cell of **BMS Institute of Technology and Management (BMSIT&M), Bengaluru**. Teams build working products for company-set problem statements.
- **Website:** https://www.codered26.xyz/ · **Registration:** Unstop (team already registered: leader + 2 members; max team size is 4).
- **Eligibility:** students of accredited engineering institutes in India; 3-4 per team; cross-college teams allowed. **No pre-existing projects**; open-source libraries and public APIs are allowed.
- **Prize pool:** ₹2,25,000 across 6 tracks (split in section 2).

| Date (2026) | Milestone |
|---|---|
| 14 Nov | Briefs live, registration opens |
| 30 Nov | **Round 1**: idea deck (PPT, official template). Registration closes |
| 2 Dec | Round 1 results |
| **12-13 Dec** | **Round 2**: online evaluation on Google Meet. Shortlisted teams pitch their prototype/methodology and defend it |
| 14 Dec | Top 60 announced |
| **28-29 Dec** | **Round 3**: 24-hour on-campus finale at BMSIT&M, Yelahanka (₹1,500 confirmation fee per team) |
| 30 Dec | VentureX investor pitch for selected teams |

The Round 1 deck is `docs/CODERED26_R1_VeriLoop.pptx` (built on the organisers' template). **Round 2 is the next milestone that needs a working prototype with real Agnes numbers.**

---

## 2. All tracks and problem statements

Six company tracks. A team picks **one problem statement from one company**. Prizes are per track, so what matters is how many problem statements share a track's pool.

| # | Track | Pool | 1st / 2nd | Problems sharing it | IP |
|---|---|---|---|---|---|
| 1 | Niveus Solutions (NTT DATA Google Cloud BU) | ₹45k | 25k / 20k | 2 | Team keeps IP |
| 2 | Cassette Labs | ₹25k | 25k / n/a | 1 | Team keeps IP |
| **3** | **Agnes AI (OUR TRACK)** | **₹45k** | **25k / 20k** | **1 (open challenge)** | Team keeps IP |
| 4 | XP Robotics | ₹25k | 25k / n/a | 2 | Team keeps IP |
| 5 | Unisys | ₹25k | 15k / 10k | **10** | **NDA; Unisys owns all IP; project cannot continue after the event** |
| 6 | Startup Track (Think Robotics, MyStartupWave x2, Sahasranshu, Galent) | ₹45k | 25k / 20k | 5 (one shared pool) | Team keeps IP |

Recurring rules across most briefs: a named user, one bottleneck, one measurable outcome; a **baseline comparison on identical inputs**; report failures and retries too; human review/approval; handle HTTP 429 and API failures; keys out of the repo; **no generic chat wrapper, no concept-only deck**.

### Track 1: Niveus Solutions (must use Google Gemini inside the product)
- **PS1: Verified AI Modernization of Legacy Code.** Use Gemini to understand, translate or test one legacy module (COBOL/PL/I/RPG/old Java/stored procedures), with source-line traceability and executable checks. Directions: COBOL→Java/Python/Go with output parity; business-rule extraction (precision/recall); characterization test generation; stored procedure → service; service decomposition. Required: real module, Gemini inside the product, executable checks (compilation alone does not count), accept/edit/reject UI, fair baseline, correctness + time + tokens + cost per module.
- **PS2: AI Incident Investigation for Cloud-Native Systems.** Gemini investigates reproducible injected faults in a microservices app, cites telemetry for every diagnosis, human approves any change. Directions: root-cause localization; alert grouping; change-aware investigation; guarded runbook execution; evidence-backed postmortems. Suggested about 10+ faults across 3+ fault types. Tools: Online Boutique, OpenTelemetry Demo, Chaos Mesh.

### Track 2: Cassette Labs
- **PS1: The Autonomous Hospital Receptionist.** Voice-first AI receptionist for the full patient journey (call → intent → registration → intake → booking → reminders → follow-up) with safe clinical escalation. Needs streaming ASR with interruptions, patient-journey state machine, mock hospital APIs, RAG over approved knowledge, safety layer (no diagnosis), human handoff, **English + one Indian language**, supervisor dashboard, **50+ evaluation scenarios**, 3 demo journeys. Scoring: journey completion 25, conversation quality 20, safety/escalation 20, integration 15, reliability/grounding 10, product UX 10.

### Track 3: Agnes AI (OUR TRACK: must use Agnes AI models inside the product)
- **PS1 (open challenge): AI for Science and Physical AI.** One user, one workflow bottleneck, one measurable outcome; a working Agnes-powered product with traceable inputs/outputs, domain checks or simulation, review/approve/reject, and a **repeatable baseline comparison** (correctness plus time, API usage, cost). Suggested directions (not mandatory): **chip design and verification (ours)**, operator optimization, protein research support, disaster response planning. Free Agnes APIs for rounds 1-2 (Agnes 2.5/3.0 Flash text, Flash image, Video 2.5 Flash); the **10 finalist teams get US$10 credit per member**, not pooled.

### Track 4: XP Robotics (hardware/simulation heavy)
- **PS1: World Model Based Robotic Sorting.** LeRobot SO-101 leader/follower arms sort R/G/B cubes using a *learned action-conditioned world model* (predict → plan → act → replan). 60-120 teleop demos, 25 scored generalization trials, 10-scene ablation. Scoring: sorting 25, generalization 25, world-model use 25, engineering 15, explanation 10.
- **PS2: Human Video to Humanoid Skill Adaptation.** Human demo videos → extracted supervision → fine-tune GR00T N1.5/N1.6 → humanoid sorting in NVIDIA Isaac Sim. Needs a serious GPU. Scoring: video pipeline 25, post-training evidence 20, sorting 30, robustness 15, reproducibility 10.

### Track 5: Unisys (NDA, Unisys owns IP, no continuation after the event)
| PS | Title | Core ask |
|---|---|---|
| 1 | Intelligent Knowledge Graph Visualization | Neo4j explorer with natural-language questions, abstraction levels, impact analysis (UX 25, viz 25, tech 20, AI 15, usability 15) |
| 2 | Next-Gen Interactive Code Visualization Platform | Source → interactive architecture/call-graph/control-flow maps, bidirectional code navigation, export (viz/UX 30, accuracy 25, navigation 20, AI 15, scalability 10) |
| 3 | Quantum-Readiness Network Map | Rank supplier post-quantum readiness from incomplete data with confidence per assessment |
| 4 | GrammaForge | Grammar + semantics + 5-20 seeds → validated instruction/response fine-tuning data |
| 5 | BenchForge | Contamination-resistant instruction-to-code benchmark for a proprietary language |
| 6 | Shor's Algorithm vs weak RSA | Qiskit/Cirq: factor small composites, break toy RSA |
| 7 | Credit Card Fraud with Quantum ML | Hybrid classical/quantum (QSVM/HQNN/QAE/QAOA) on imbalanced data |
| 8 | Adaptive AI Training Plan Generator | Messy training material → prerequisite graph → time-budgeted plan with spaced repetition |
| 9 | Sustainable Smart Campus Operations | Forecast + optimise campus energy; "a plain LLM wrapper won't score" |
| 10 | MindMom AI | Postpartum-depression screening: EPDS + text/voice, clinician triage, safety escalation, DPDP/HIPAA/GDPR |

### Track 6: Startup Track (five problems, one shared prize pool)
- **Think Robotics: Customer Knowledge Graph** for B2B commerce: resolve fragmented customer records with a confidence score per merge; 4 workflows (mobile account brief, territory queries, lead discovery, next-need signals). Round 1 needs a **video**.
- **MyStartupWave PS1: Catalog Genius:** AI product images + listings + an **AI-image authenticity detector** (hidden-set accuracy target of at least 85%) with Shopify/WooCommerce export.
- **MyStartupWave PS2: HyperSpeed Quick Commerce:** dark-store/rider simulator; beat a baseline by 15% delivery time or 20% on-time rate.
- **Sahasranshu: Space Domain Awareness:** LEO object tracking with simulated LiDAR/radar/optical fusion and collision-risk uncertainty.
- **Galent: Cost-Efficient AI HR Assistant:** RAG over self-written reimbursement policies; KPI is cost per conversation with accuracy held.

---

## 3. Why we chose Agnes AI, Track 3, chip design and verification

- **Prize odds:** the Agnes track has its own ₹45k pool and a single (open) problem statement, so it does not split prizes with other problems (the Startup track splits one pool five ways; Unisys splits ₹25k ten ways).
- **Software-only and hard:** no robot, GPU or lab needed; it runs on a laptop with open-source tools.
- **Fewer competing teams (our judgement; Unstop shows no per-track counts):** Agnes is an unfamiliar API and the science framing deters web/app teams.
- **We keep the IP** (no NDA), so it can continue to the VentureX investor pitch.
- **Research gap:** LLM-written RTL is near saturation on benchmarks; LLM-written **testbenches** are unreliable and verification dominates chip-project effort (only 14% of IC projects reach first-silicon success per Siemens EDA / Wilson 2024). See README section 14.

**Our one user / one bottleneck / one outcome:** a verification engineer who must hand-write a trustworthy testbench for a small block; the bottleneck is that AI-written testbenches look right but silently miss bugs; the measurable outcome is the **held-out bug-catch rate** (plus time, API calls, tokens, cost) compared against a single-shot Agnes baseline and a human-written testbench.

---

## 4. What the Agnes brief requires, and where we meet it

| Brief requirement | Where |
|---|---|
| Agnes used meaningfully *inside* the product (not only as a coding aid) | `backend/pipeline/` prompts: requirement extraction, testbench generation, repair loops |
| README states where Agnes is used and which model | `README.md` sections 9 and 15 |
| Traceable inputs and checked outputs; suggestions separated from validated results | Verified spec quotes, requirement↔test matrix, formal+replayed evidence, SQLite provenance, "unvalidated until approved" |
| Revise / approve / reject | UI: Review tests, editable Source, Re-grade |
| Repeatable baseline comparison with time, API usage, cost | `eval/run_eval.py`: systems `ref`, `baseline`, `oneshot`, `veriloop` |
| Failures and retries reported, not hidden | Every run in `results.csv`; ledger shows retries, 429s, truncations |
| Handle HTTP 429 / temporary failures with bounded retries and a clear failure state | `backend/agnes/client.py` (tested) |
| Invalid-input and API-failure handling in the demo | Local-first validation errors; explicit missing-key and "Agnes unavailable" messages |
| Protected credentials, public/synthetic data only | `.env` git-ignored; bundled blocks are original |
| Honest demos; label recordings | Offline mode is labelled; no recording presented as live |
| Out of scope (do not do): generic chat wrapper, concept-only deck, unsupported claims of production readiness | We build a verified workflow; limitations are listed in README |

---

## 5. The project in one page: VeriLoop

**Tagline:** *Testbenches that prove they catch bugs.*

**Two modes**
- **Generate (Agnes):** spec + RTL → numbered requirements (each with a verbatim-verified spec quote) → Python reference model + cocotb tests → graded by injected bugs → repair loop → human approve/reject → export.
- **Audit (no AI, no key):** paste RTL + an existing cocotb testbench → bug-catch rate, every missed bug as a one-line RTL diff, and the shortest input sequence that would expose it as a golden-vs-buggy waveform. Demo: a reset-only testbench for a 4-bit counter *passes* yet misses 26 of 31 injected bugs.

**Core ideas**
1. **Mutation scoring with a disjoint held-out split.** Source-level bugs (arithmetic, relational, logic, shift, constant, condition-negation, statement-deletion, stuck-at). The bug pool is split into a *feedback* half (shown to the model) and a *held-out* half (scoring only).
2. **Counterexample-guided repair, stimulus only.** For each bug the testbench misses, a bounded formal check (Yosys miter + SAT from reset) yields the *shortest* distinguishing input sequence, replayed in Icarus to confirm. Agnes gets the stimulus, **never the expected values**, so the testbench cannot copy the RTL's behaviour.
3. **Trust the tools, not the model.** Quotes, compile, golden-pass under 3 seeds, formal classification and scoring are deterministic. Equivalent/inconclusive bugs are excluded and *reported*; "equivalent" verdicts get a random-simulation second opinion.

**Stack:** FastAPI + SQLite · React 18 + TypeScript + Tailwind v4 + Radix + TanStack Query + CodeMirror 6 + Recharts · cocotb 2 · Icarus Verilog · Yosys. Model: `agnes-2.5-flash` via the OpenAI-compatible endpoint `https://apihub.agnes-ai.com/v1`.

**Where things live** (full map in README section 5):
`backend/checks/` deterministic engine · `backend/pipeline/` Agnes pipeline + prompts · `backend/agnes/client.py` API client · `backend/api.py` HTTP API · `frontend/src/` UI · `eval/` harness + 5 bundled blocks · `results/` evaluation output.

---

## 6. Current state (honest)

**Built and tested:** mutation engine, formal layer, replay, generate pipeline, audit mode, API (incl. SSE), UI (functional first draft), evaluation harness. **24 tests pass.**

**Live Agnes evaluation (INTERIM; run `results/live2/`, still in progress when this was written; do not quote as final):**

| Block | `baseline` (naive) | `oneshot` (good prompt, no loop) | `veriloop` (full loop) |
|---|---|---|---|
| alu | passes; caught 24/24 | **fails the correct design** | passes after **1 repair round**; caught 24/24 |
| arbiter | fails the correct design | fails the correct design | **errored: Agnes client timeout** (see below) |
| counter | fails the correct design | passes; 14/14 | passes; 14/14 |
| fifo | fails the correct design | pending | pending |
| seqdet | pending | pending | pending |

Reading it carefully: the naive baseline usually fails the correct design (sampling races, `X` before reset); a better prompt (`oneshot`) helps but is not reliable; the repair loop rescued `alu`. **One run per cell, small bug sets (8-24), single block family:** this is suggestive, not a ranking. The human reference testbenches score **98%** mean (verified).

**Known problems found during live runs**
1. **Arbiter `veriloop` timed out.** Agnes 2.5 Flash is a *reasoning model*: hidden reasoning tokens count against `max_tokens`. Twice the model spent the entire budget (24,000 reasoning tokens, no visible output); each doubled-budget retry then exceeded the old 120 s client timeout. **Fixed** by raising the timeout to 360 s (`AGNES_TIMEOUT`), but that cell must be **re-run**.
2. **Cost is dominated by reasoning tokens** (5-20k per call; 20-60 s latency). A full run is 1-3 minutes; a 5-block, 3-system evaluation is about 30 minutes. The price used for estimates (`$0.03/$0.15` per 1M tokens) is an **unverified third-party listing**.
3. **Cache accounting changed mid-evaluation.** Cached replays now count as billed calls; cache entries written earlier carry no token data, so cost columns in `results/live2` are understated. Re-run with `--no-cache` for clean cost/latency numbers.
4. **Variance is unmeasured** (one sample per cell, temperature 0.2).
5. Whether `agnes-3.0-flash` exists for our account, and the real free-tier rate limit (listings say 10, 20 or 30 requests/min), are **unverified**: check the Agnes console.

**Not built yet:** public deployment (Vercel cannot host the backend: it needs native `iverilog`/`yosys`, a writable disk and multi-minute runs; see README section 12), auth/rate limiting for a public site, coverage metric, SVA mode, larger blocks, UI polish pass.

---

## 7. Commands cheat-sheet

```bash
# setup (once)
python3.11 -m venv .venv && .venv/bin/pip install -e '.[dev]'
brew install icarus-verilog yosys verilator            # or apt install iverilog yosys verilator
cp .env.example .env                                    # add YOUR OWN AGNES_API_KEY
(cd frontend && npm install && npm run build)

# run
.venv/bin/python -m backend.cli serve                   # app at http://localhost:8000
.venv/bin/uvicorn backend.api:app --reload              # backend dev
(cd frontend && npm run dev)                            # UI dev at :5173, proxies /api

# no key / no tokens: offline scripted mode (UI dev only, never for reported numbers)
VERILOOP_OFFLINE=1 .venv/bin/uvicorn backend.api:app

# verify
.venv/bin/python -m pytest                              # 24 tests
(cd frontend && npm run build)                          # type-check + production build

# evaluate
.venv/bin/python eval/run_eval.py --systems ref                              # human testbenches, seconds
.venv/bin/python eval/run_eval.py --systems baseline,oneshot,veriloop        # live Agnes, ~30 min
.venv/bin/python eval/run_eval.py --systems veriloop --problems arbiter --no-cache   # re-run the failed cell cleanly
```

---

## 8. Prioritised backlog

**P0: needed for Round 2 (12-13 Dec)**
1. **Re-run the live evaluation cleanly** (`--no-cache`, timeout fixed), ideally 2-3 repeats, and publish mean and spread in `README.md`. Fix the arbiter cell. *Done when `results/<run>/report.md` has every cell filled and the README results section is replaced.*
2. **UI polish pass** (Jaimin's main task): spacing, empty/loading states, responsive layout, light theme, brand. *Done when it looks demo-ready on a projector and a phone.*
3. **Demo script + fallback:** a rehearsed flow (Audit weak-vs-strong → Generate → review → export) and a clearly *labelled* recorded fallback in case the API is slow.
4. **Verify Agnes facts** in the console: real rate limit, pricing, availability of 3.0 Flash; update `eval/run_eval.py` prices and the README.

**P1: strengthens the project**
5. Waveform zoom/pan and per-cycle highlighting; source tab showing per-test results.
6. Drag-and-drop file upload on Audit.
7. Larger blocks (UART, SPI, small datapath) so bug sets are bigger than 8-24.
8. Coverage metric (Verilator) next to kill rate.
9. Reduce reasoning cost: investigate an Agnes parameter for lower reasoning effort (unverified whether one exists), shorten prompts, and stream responses.

**P2: later**
10. SVA/SymbiYosys mode; self-consistency voting; auth + spend cap + queue for a public deployment; CI; cleanup of `.runs/` and `.cache/`.

---

## 9. Do and don't

**Do**
- Quote only measured numbers; label interim data as interim.
- Keep Audit usable without a key: it is the safe thing to expose publicly.
- Keep offline mode visibly labelled.
- Add new bundled blocks as a folder of `spec.md`, `golden.v`, `ref_tb.py`, `meta.json`; everything picks them up.

**Don't**
- Don't score any system on bugs it was shown, and don't give Agnes expected output values in repair prompts.
- Don't mutate `for`/`while` headers (infinite loops hang Yosys).
- Don't let a model grade its own quotes or declare a bug "equivalent".
- Don't leave a stale `vite.config.js` next to `vite.config.ts` (it silently wins).
- Don't deploy publicly with Generate enabled and no auth/spend cap (anyone could burn the Agnes key and send designs to a third-party model).
- Don't use confidential designs with a free-tier model: repair rounds send the changed RTL line and exposing stimulus.

---

## 10. Glossary

- **RTL / golden:** the Verilog design; "golden" is the version assumed correct. A testbench must pass it.
- **cocotb:** Python framework for testbenches that drive a Verilog simulator (Icarus).
- **Mutant / injected bug:** a copy of the RTL with one small fault (e.g. `+` changed to `-`).
- **Kill / caught:** the testbench fails on a mutant. **Survivor / missed:** it still passes.
- **Kill rate / bug-catch rate:** killed / observable mutants. Excludes equivalent and inconclusive ones.
- **Observable vs equivalent:** a mutant is *observable* if some input sequence makes outputs differ; *equivalent* if none exists (within the proof bound), so no testbench could catch it.
- **Miter / counterexample:** a Yosys circuit comparing golden vs mutant; a SAT solution is a *counterexample*, the input sequence that separates them.
- **Held-out vs feedback set:** the two disjoint halves of the bug pool: feedback is shown to the model, held-out is for scoring only.
- **Stimulus-only hint:** the input sequence for a missed bug, without expected outputs.
- **`ref` / `baseline` / `oneshot` / `veriloop`:** human testbench / naive single prompt / VeriLoop prompt without repair loop / full pipeline.
- **Reasoning model:** emits hidden "thinking" tokens that count against `max_tokens` and cost money.

---

## 11. Pointers

- Full technical handoff: `README.md` (architecture, API reference, rules that must not break, known issues, deployment, security).
- Prompts: `backend/pipeline/prompts/*.md`. Engine: `backend/checks/`. Scorer: `backend/pipeline/score.py`.
- Evaluation outputs: `results/` (`ref_check` is the verified human baseline; `live1`, `live2` are live Agnes runs).
- Round 1 deck: `docs/CODERED26_R1_VeriLoop.pptx`.
- Hackathon site: https://www.codered26.xyz/ · prize split: https://www.codered26.xyz/prize-split
