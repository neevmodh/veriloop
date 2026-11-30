# VeriLoop

**Testbenches that prove they catch bugs.**

VeriLoop is an [Agnes AI](https://agnes-ai.com)-powered verification copilot for chip designers, built for **CODERED'26 · Agnes AI · "AI for Science and Physical AI"** (chip design and verification track).

Give it a plain-English spec and RTL. Agnes drafts a self-checking [cocotb](https://www.cocotb.org/) testbench, open-source tools **grade it by injecting bugs**, the bugs it missed go back to Agnes as concrete stimulus, and a **human approves** every test. It can also **audit an existing testbench** with no AI and no API key.

**Live demo (recorded, read-only):** https://veriloop-demo.vercel.app — real runs captured from the full app. Generate and Audit need the backend, so they are disabled there.

![Overview with the interactive silicon package](docs/screenshots/overview-chip.jpg)

## Why

AI-written testbenches look right but silently miss bugs. A testbench that passes is not evidence that it would *fail* on a broken design. VeriLoop measures that directly: it injects source-level bugs into the RTL, checks which ones the testbench catches, and reports the **held-out bug-catch rate**, measured by independent tools and never by the model.

Example: a reset-only testbench for a 4-bit counter *passes* its correct design yet catches only 5 of 31 injected bugs (16%).

![Audit result: 16% of bugs caught](docs/screenshots/audit-result.jpg)

## Features

- **Generate (Agnes):** requirements extraction with verbatim spec quotes, testbench generation, and repair loops driven by missed bugs.
- **Audit (no AI, no key):** paste RTL and a cocotb testbench, get the bug-catch rate and the **shortest input sequence** that exposes each missed bug.
- **Formal bug classification:** a Yosys miter proves each mutant observable (or equivalent within bound), with a simulation second opinion.
- **Waveforms:** golden vs buggy design, zoom, hex/bin/dec, hover values, click to pin a cycle.
- **RTL heatmap:** every line shaded by how many bugs on it were missed.
- **Human in the loop:** per-test approve / reject, editable source, re-grade, export a bundle.
- **Command palette** (`Ctrl/⌘+K`) and keyboard shortcuts (`?`).
- **Honest benchmarks:** every system is graded by the same scorer; failures count as 0.

![Missed bugs, RTL heatmap and waveform](docs/screenshots/bugs-heatmap-waveform.jpg)

<table>
<tr>
<td><img src="docs/screenshots/audit-editor.jpg" alt="Audit editor"></td>
<td><img src="docs/screenshots/command-palette.jpg" alt="Command palette"></td>
</tr>
</table>

![Benchmarks](docs/screenshots/benchmarks.jpg)

## How it works

```
spec (+RTL)
  ├─[Agnes]  extract requirements R1..Rn, each with a source quote   → quote verified word for word (deterministic)
  ├─[Agnes]  generate reference model + cocotb tests                 → lint, requirement coverage
  ├─[no AI]  compile, run on the correct RTL under 3 seeds           (must pass)
  ├─[no AI]  inject source-level bugs → formal classification (Yosys miter, shortest counterexample, replay in Icarus)
  ├─ loop (max 4 repairs): golden fails → repair; bugs survive → Agnes gets the RTL change + exposing STIMULUS
  ├─[no AI]  final score on a held-out half of the bug pool
  └─[human]  approve / edit / reject tests → export
```

Rules that keep the numbers trustworthy (disjoint held-out split, stimulus-only repair hints, one scorer for every system) are documented in [docs/HANDOFF.md](docs/HANDOFF.md#6-rules-that-must-not-break).

## Quick start

You need Python 3.11+, Node 20+, and `iverilog`, `yosys`, `verilator`.

```bash
brew install icarus-verilog yosys verilator        # macOS; Linux: apt install iverilog yosys verilator
git clone https://github.com/neevmodh/veriloop && cd veriloop
python3.11 -m venv .venv && .venv/bin/pip install -e '.[dev]'
cp .env.example .env                               # add YOUR OWN AGNES_API_KEY (Audit works without one)
(cd frontend && npm install && npm run build)
.venv/bin/python -m backend.cli serve              # http://localhost:8000
```

- **Tests:** `.venv/bin/python -m pytest` (needs the EDA tools; no key).
- **Dev loop:** `uvicorn backend.api:app --reload` and `cd frontend && npm run dev` (proxies `/api` to :8000).
- **UI without spending tokens:** `VERILOOP_OFFLINE=1` replays hand-written testbenches, clearly labelled offline.
- **Docker:** `docker build -t veriloop . && docker run --env-file .env -p 8000:8000 -v veriloop_data:/data veriloop`
- **Recorded demo build:** `cd frontend && VITE_DEMO=1 npm run build` (serves `public/demo/data.json`).

## Evaluation status

Systems compared on identical blocks with one scorer: the hand-written human testbench (`ref`), a naive single-shot Agnes prompt (`baseline`), VeriLoop without the repair loop (`oneshot`), and the full loop (`veriloop`).

- Human reference testbenches: 5/5 pass their correct RTL, mean held-out bug-catch 98%.
- The live Agnes comparison is **not complete**: at the last run some cells were missing or failed, and each cell was run once. Treat any interim numbers as indicative only. Bug sets are small (8–24 observable bugs per block) and cost estimates use unverified third-party prices.

Reproduce with `eval/run_eval.py`; see [docs/HANDOFF.md](docs/HANDOFF.md#8-evaluation) for the protocol and caveats.

## Repository

| Path | What |
|---|---|
| `backend/` | FastAPI app, Agnes client, deterministic engine (`checks/`), pipeline, SQLite store, 25 tests |
| `frontend/` | React 18 + TypeScript + Tailwind v4 + three.js, CodeMirror, Recharts |
| `eval/` | Evaluation harness and five original bundled blocks (alu, arbiter, counter, fifo, seqdet) |
| `docs/` | [Handoff and design notes](docs/HANDOFF.md), QA report, screenshots |

## Security and data

- `AGNES_API_KEY` lives only in `.env` (git-ignored); `.env.example` is blank. Use your own key.
- In repair rounds, the changed RTL line and exposing inputs are sent to the model. Do not use confidential designs with a free-tier model.
- Before any public deployment of the full backend, add auth or a spend cap: anyone who can reach Generate can spend your key. Audit sends nothing to a model.

## License

MIT, see [LICENSE](LICENSE). No proprietary EDA tools or datasets; the bundled blocks are original.
