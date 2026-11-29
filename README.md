# VeriLoop

**Testbenches that prove they catch bugs.**
An Agnes AI-powered verification copilot: give it a natural-language spec for a small hardware block and it writes a self-checking cocotb testbench, then *grades its own work* by injecting bugs (mutation testing) and feeding survivors back to Agnes. A human approves or rejects every test.

Built for CODERED'26 · Agnes AI / AI for Science and Physical AI (chip design and verification).

> Status: under construction. See the roadmap below.

## Where Agnes is used
| Feature | Model |
|---|---|
| Spec to structured requirements (R1..Rn, source-linked) | `agnes-2.5-flash` |
| Python reference model + cocotb tests | `agnes-2.5-flash` |
| Repair loop (mismatch and surviving-mutant analysis) | `agnes-2.5-flash` |

Everything else (compile, simulate, mutate, coverage) is deterministic open-source tooling: Icarus Verilog, Verilator, Yosys, cocotb.

## Roadmap
- [ ] Agnes client (retry/backoff on 429, token/cost ledger, cache)
- [ ] Checks: compile, simulate, mutate, coverage
- [ ] Pipeline: spec extraction, testbench generation, repair loop
- [ ] Evaluation harness: baseline vs VeriLoop
- [ ] Review UI (approve / edit / reject)
