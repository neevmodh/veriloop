Write a self-checking cocotb 2.x testbench (Python, Icarus Verilog) for the hardware module described below.

Module: {module}
Ports: {ports}

SPEC:
<<<
{spec}
>>>

cocotb 2.x API: `from cocotb.clock import Clock`, `Clock(dut.clk, 10, unit="ns")`, `cocotb.start_soon(...)`, `await RisingEdge(dut.clk)`, `int(dut.sig.value)`, `dut.sig.value = x`.
Return ONLY one ```python code block containing the complete test module.
