# VeriLoop

**Testbenches that prove they catch bugs.**

VeriLoop is an [Agnes AI](https://agnes-ai.com)-powered verification copilot for chip designers. Give it a plain-English spec and RTL for a small block. Agnes drafts a self-checking **cocotb** testbench, open-source tools **grade it by injecting bugs** (mutation testing), survivors go back to Agnes for repair, and a **human approves or rejects every test**.

Built for CODERED'26 · Agnes AI · *AI for Science and Physical AI* (chip design and verification).

## Why this problem
Verification dominates chip-project effort and only 14% of IC projects reach first-silicon success (Siemens EDA / Wilson Research 2024). LLMs already write plausible RTL; the open gap is **testbenches you can trust**: AI-written ones often pass buggy designs or fail correct ones. VeriLoop makes the testbench carry its own evidence.

## How it works
```
spec (+RTL) -> [Agnes] numbered requirements, each tied to a verified spec quote
            -> [Agnes] Python reference model + cocotb tests tagged by requirement
            -> [no AI] compile · pass the golden RTL under 3 seeds · Yosys mutants + formal equivalence filter
            -> score: kill rate on HELD-OUT mutants (a different seed than the feedback set)
            -> [Agnes] repair loop (max 4 rounds): golden failures, then surviving mutants
            -> [human] approve / edit / reject each test -> export testbench + evidence report
```

### Where Agnes is used
| Feature | Model |
|---|---|
| Spec to structured requirements (with source quotes) | `agnes-2.5-flash` |
| Reference model + cocotb test generation | `agnes-2.5-flash` |
| Repair loop (golden failures, surviving mutants) | `agnes-2.5-flash` |

Model is set by `AGNES_MODEL` (OpenAI-compatible endpoint, `AGNES_BASE_URL`). Everything else is deterministic: Icarus Verilog, Yosys, Verilator, cocotb.

### Deterministic AI-boundary checks (not trusted to the model)
- Requirement **source quotes are verified verbatim** against the spec; hallucinated quotes are flagged.
- A testbench only counts if it **passes the known-good RTL under 3 random seeds**.
- **Equivalent mutants** (no observable difference within a 24-cycle bounded model check) are excluded from the denominator and reported separately.
- Final scores use a **held-out mutant set**, so the testbench cannot just memorise the bugs Agnes was shown.
- Rate-limit handling: proactive request spacing (free tier is roughly 10 requests/min), bounded retry with exponential backoff on HTTP 429/5xx, response cache, clear failure states.

## Quick start
Requires Python 3.11+, Node 20+, and `iverilog`, `yosys`, `verilator` (`brew install icarus-verilog yosys verilator`, or the OSS CAD Suite).

```bash
python3.11 -m venv .venv && .venv/bin/pip install -e '.[dev]'
cp .env.example .env            # add your AGNES_API_KEY (never commit .env)
(cd frontend && npm install && npm run build)
.venv/bin/python -m backend.cli serve      # http://localhost:8000
```
CLI: `.venv/bin/python -m backend.cli run eval/problems/fifo`
Docker: `docker build -t veriloop . && docker run --env-file .env -p 8000:8000 veriloop`

## Evaluation (repeatable)
```bash
.venv/bin/python eval/run_eval.py --systems ref                      # no API key needed
.venv/bin/python eval/run_eval.py --systems baseline,veriloop        # needs AGNES_API_KEY
```
Three systems are graded by the **same scorer** on the same held-out mutants:
`ref` = human-written testbench, `baseline` = single-shot Agnes prompt, `veriloop` = full pipeline.
Output: `results/<run>/results.csv` and `report.md` listing **every run, including failures, retries and 429s**, plus Agnes calls, tokens, estimated cost and time.

Bundled problems (`eval/problems/`): `counter`, `fifo`, `arbiter`, `seqdet` (sequential) and `alu` (combinational). Each has a spec, golden RTL and a human reference testbench; all original, written for this project.

### Results so far
**Human reference testbenches** (verified, `results/ref_check/report.md`): 5/5 pass their golden RTL; mean held-out kill rate **98%** (fifo 92%, seqdet 96%, others 100%).

**Agnes baseline vs VeriLoop: not yet measured.** The pipeline logic is covered by tests using a scripted stand-in model, but it has not yet been run against the live Agnes API. Numbers will be added here once those runs exist; they will include misses and failures.

## Testing
```bash
.venv/bin/python -m pytest      # 18 tests: Agnes client retries/cache, mutation + equivalence classifier,
                                # both repair loops, API validation/review/export flow
```
`VERILOOP_OFFLINE=1` enables an **offline scripted mode** for UI development and CI: it replays the hand-written reference testbenches and is clearly labelled `offline-scripted` in the UI and database. It is not a language model and is never used for reported results.

## Limitations (honest list)
- Small blocks only (tens to a few hundred lines); toy-scale designs, not production IP.
- Mutation kill rate measures sensitivity to single-fault bugs, not functional completeness or coverage closure.
- The equivalence filter is a bounded check (24 cycles): deep-state mutants may be misclassified as equivalent or left in the denominator.
- In product mode the supplied RTL is assumed correct (it is the golden reference); a failing test may be a testbench bug or an RTL bug and needs human judgement.
- Free Agnes tier is rate limited (about 10 text requests/min, dynamic), so full evaluation runs take a while.
- Check licences before redistributing third-party benchmark problems; the bundled problems are original.

## Data, security and licences
- Keys live in `.env` (git-ignored). Nothing confidential should be sent to a free-tier model; the app sends only your spec and the generated testbench context.
- Code: MIT. No proprietary EDA tools or datasets.
