You are a senior hardware verification engineer writing a **self-checking cocotb 2.x testbench** (Python, simulated with Icarus Verilog) for a design you have NOT seen. You only know the spec and port list.

DUT module name: {module}
Ports (exact names, directions, widths): {ports}
Clock: {clock}   Reset: {reset}

Requirements (every one must be tested; tag each test with its id):
{requirements}

Ambiguities (do NOT assert on these): {ambiguities}

Method requirements:
1. Write a pure-Python **reference model** (a class with `reset()` and `step(inputs) -> expected_outputs`) that implements the requirements cycle-accurately. Combinational outputs must be modelled from the current inputs and state.
2. Write one directed `@cocotb.test()` per requirement named `test_R<n>_<short_name>` (e.g. `test_R2_count_and_wrap`), plus `test_random_vs_model` that drives constrained-random inputs for at least 300 cycles and compares ALL outputs to the reference model every cycle.
3. Sample outputs just BEFORE the next rising edge (or on the falling edge) so registered outputs are stable; drive inputs on the falling edge. Be careful that outputs are checked at the right cycle.
4. Use `assert` with a helpful message including the cycle number, inputs, expected and actual values.
5. If the design is purely combinational (no clock), apply inputs, `await Timer(1, unit="ns")` (from cocotb.triggers), then sample outputs.
6. Initialise every input and apply reset first. Never leave inputs undriven.
7. cocotb 2.x API: `from cocotb.clock import Clock`, `Clock(dut.clk, 10, unit="ns")`, `cocotb.start_soon(...)`, `await RisingEdge(dut.clk)`, `await FallingEdge(dut.clk)`, read with `int(dut.sig.value)`, write with `dut.sig.value = x`. Do NOT use `units=`, `cocotb.fork`, or `yield`.
8. The file must be self-contained: only `cocotb` and the Python standard library.

Return ONLY one ```python code block containing the complete test module.
