# VeriLoop

**Testbenches that prove they catch bugs.**

VeriLoop is an [Agnes AI](https://agnes-ai.com)-powered verification copilot for chip designers. Give it a plain-English spec and RTL: Agnes drafts a self-checking **cocotb** testbench, open-source tools **grade it by injecting bugs**, the bugs it missed come back to Agnes as **concrete stimulus**, and a **human approves** every test. It can also **audit an existing testbench** with no AI and no API key.

Built for CODERED'26 · Agnes AI · *AI for Science and Physical AI* (chip design and verification).

## Why this problem
Verification dominates chip-project effort and only 14% of IC projects reach first-silicon success (Siemens EDA / Wilson Research 2024). LLMs already write plausible RTL; the open gap is **testbenches you can trust**. A passing testbench says nothing about whether it would catch a bug: a reset-only testbench for a 4-bit counter *passes* and still misses **84%** of the bugs injected into it (try it: Audit → counter → weak).

## What it does
**Generate** (Agnes + checks)
```
spec (+RTL) -> [Agnes] numbered requirements, each tied to a spec quote verified word for word
            -> [Agnes] Python reference model + cocotb tests tagged by requirement
            -> [no AI] compile · pass the correct RTL under 3 seeds
            -> [no AI] inject source-level bugs, formally prove which are observable
            -> [Agnes] repair loop (max 4 rounds): golden failures, then the bugs it missed,
                       each as the exact RTL change + the input sequence that exposes it
            -> score on HELD-OUT bugs (a disjoint half of the bug pool, never shown to the model)
            -> [human] approve / edit / reject each test -> export testbench + evidence report
```
**Audit** (deterministic, no key): paste RTL + a cocotb testbench; get the bug-catch rate, every missed bug as a one-line RTL diff, and a golden-vs-buggy **waveform** of the shortest input sequence that would expose it. Optionally ask Agnes to propose tests for the survivors, then re-grade.

### The two ideas that make this more than "LLM writes testbench"
1. **Counterexample-guided repair, stimulus only.** For each bug the testbench misses, a bounded formal check (Yosys miter + SAT, starting from reset) yields the *shortest* input sequence that makes the outputs differ; it is replayed on both designs in Icarus to confirm it is real. Agnes receives that **stimulus** but never the expected values, which it must derive from the spec: the testbench never copies behaviour from the RTL, which may itself be wrong. (We found no prior work using solver counterexamples this way for testbench repair; see Prior art.)
2. **A scoring protocol the model cannot game.** The candidate bug pool is split into disjoint feedback and held-out halves. A testbench only counts if it passes the correct design under 3 random seeds. Bugs that no input can expose are excluded and listed, never silently dropped, and every "equivalent" verdict gets a second opinion from random simulation so a bounded proof cannot hide a real bug.

### Where Agnes is used
| Feature | Model |
|---|---|
| Spec to numbered requirements with source quotes | `agnes-2.5-flash` |
| Reference model + cocotb test generation | `agnes-2.5-flash` |
| Repair loop (golden failures, missed bugs) and "cover my missed bugs" | `agnes-2.5-flash` |

Set by `AGNES_MODEL` (OpenAI-compatible endpoint `AGNES_BASE_URL`). Everything else is deterministic: Icarus Verilog, Yosys, cocotb.

### Deterministic checks (never trusted to the model)
- Requirement quotes verified verbatim against the spec; hallucinated quotes flagged.
- Source-level mutation (arithmetic, relational, logical, shift, constant, condition negation, statement deletion, stuck-at); loop headers are never mutated (infinite-loop mutants are not meaningful bugs).
- Bounded miter proof (12 cycles, 10 s budget per proof) from the reset state; unreachable power-up states excluded; every counterexample re-simulated.
- Rate limits: proactive spacing for the free tier, bounded retry with backoff on HTTP 429/5xx, response cache, explicit failure states.

## Quick start
Requires Python 3.11+, Node 20+, and `iverilog`, `yosys`, `verilator` (`brew install icarus-verilog yosys verilator`, or the OSS CAD Suite).
```bash
python3.11 -m venv .venv && .venv/bin/pip install -e '.[dev]'
cp .env.example .env            # add AGNES_API_KEY (never commit .env); audits work without it
(cd frontend && npm install && npm run build)
.venv/bin/python -m backend.cli serve      # http://localhost:8000
```
Dev: `uvicorn backend.api:app --reload` and `cd frontend && npm run dev` (proxies `/api`). CLI: `python -m backend.cli run eval/problems/fifo`. Docker: `docker build -t veriloop . && docker run --env-file .env -p 8000:8000 veriloop`.

**Stack:** FastAPI + SQLite (provenance) · React 18 + TypeScript + Tailwind v4 + Radix + TanStack Query + CodeMirror 6 + Recharts · cocotb 2 · Icarus Verilog · Yosys.

## Evaluation (repeatable)
```bash
.venv/bin/python eval/run_eval.py --systems ref                     # no key needed
.venv/bin/python eval/run_eval.py --systems ref,baseline,veriloop   # needs AGNES_API_KEY
```
`ref` = human-written testbench, `baseline` = single-shot Agnes prompt, `veriloop` = full pipeline, all graded by the **same scorer** on the same held-out bugs. Output: `results/<run>/results.csv` + `report.md` listing every run including failures, retries and 429s, with Agnes calls, tokens, estimated cost and time. The same data feeds the **Benchmarks** page.

Bundled blocks (`eval/problems/`, all original): `counter`, `fifo`, `arbiter`, `seqdet` (sequential), `alu` (combinational).

### Results so far
**Human reference testbenches** (`results/ref_check/report.md`): 5/5 pass their correct RTL; mean held-out bug-catch rate **98%** (counter, fifo, arbiter, alu 100%; seqdet 88%). This is the bar an AI testbench has to reach.

**Agnes baseline vs VeriLoop: not yet measured.** The pipeline is tested with a scripted stand-in model (both repair loops, failure paths), but it has not yet been run against the live Agnes API, so no claim is made about it. Held-out sets are small (8-24 observable bugs per block); treat percentages as indicative.

## Testing
```bash
.venv/bin/python -m pytest     # 24 tests: Agnes client retry/cache, mutation engine + disjoint split,
                               # formal counterexamples replayed in simulation, both repair loops,
                               # API validation, audit mode, event stream, review/export flow
```
`VERILOOP_OFFLINE=1` enables an **offline scripted mode** for UI development and CI: it replays the hand-written reference testbenches, is labelled `offline-scripted` in the UI and database, and is never used for reported results.

## Prior art and positioning
- LLM spec-to-RTL generation is near saturation on standard benchmarks (e.g. MAGE reports about 95% pass@1 on VerilogEval, [arXiv 2412.07822](https://arxiv.org/abs/2412.07822)); LLM testbench generation is not: AutoBench/CorrectBench report testbench pass rates of roughly 50-70%, weakest on sequential designs ([CorrectBench, arXiv 2411.08510](https://www.alphaxiv.org/abs/2411.08510)); NVIDIA's CVDP finds verification the hardest task category ([arXiv 2506.14074](https://arxiv.org/abs/2506.14074)).
- Mutation scoring of testbenches and assertions with surviving-mutant feedback exists, including [LLM testbench agents scored by coverage and formal-filtered mutation](https://github.com/Ana2601/uvm-testbench-generator-agent) and [mutation-guided assertion refinement (arXiv 2606.21451)](https://arxiv.org/pdf/2606.21451). Source-level HDL fault libraries are described in [VeriBugBench (arXiv 2609.18022)](https://arxiv.org/abs/2609.18022). [GateTruth (arXiv 2608.12635)](https://arxiv.org/pdf/2608.12635) shows some shipped RTL benchmark testbenches catch 0% of injected bugs, which motivates Audit mode.
- What we add: solver counterexamples as stimulus-only repair hints, a disjoint held-out bug split, reset-aware formal classification with simulation cross-checks, requirement-to-test traceability with verified quotes, and a human-in-the-loop product around it. We did not find prior work combining these; we have not exhaustively searched, so treat that as "not found", not "does not exist".

## Limitations (honest list)
- Small blocks only (tens to a few hundred lines of Verilog); toy-scale, not production IP. Single-module designs; hierarchical designs are not handled.
- Mutation kill rate measures sensitivity to single-fault bugs, not functional completeness, and it depends on the operator set; it does not measure coverage.
- Equivalence is only proven within 12 cycles; a random-simulation second opinion reduces, but cannot eliminate, the chance a deep bug is excluded as equivalent. Latch-inferring mutants fall back to simulation (not proof).
- In product mode the supplied RTL is assumed correct (it is the golden reference); a failing test may be a testbench bug or an RTL bug and needs human judgement.
- **Data:** the first draft sees only your spec and the port list, but in repair rounds the changed RTL line and exposing stimulus for each missed bug are sent to the model. Do not submit confidential designs to a free-tier model.
- Free Agnes tier is rate limited (roughly 10 requests/min, dynamic, per third-party listings; confirm in the console), so full runs take a minute or more.

## Licence
Code: MIT. No proprietary EDA tools or datasets. Bundled problems are original.
