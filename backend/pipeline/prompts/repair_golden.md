Your cocotb testbench FAILED on the reference-correct design (the design is known to be right; the testbench has a bug: a wrong expectation, wrong sampling time, wrong model, or a cocotb API mistake).

Requirements:
{requirements}

Current testbench:
```python
{tb}
```

Failures / errors:
{failures}

Fix the testbench so it matches the spec. Do not weaken checks into no-ops. Return ONLY the full corrected module in one ```python code block.
