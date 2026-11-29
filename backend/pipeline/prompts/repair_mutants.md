Your testbench passes the correct design, but it MISSED the injected bugs below: a deliberately faulty copy of the design behaved differently and the testbench still passed.

Requirements:
{requirements}

Current testbench:
```python
{tb}
```

Missed bugs. For each one you are shown the one-line RTL change and, where available, a short input sequence (starting with a reset cycle) that makes the outputs differ. IMPORTANT: the sequences give STIMULUS ONLY. Work out the correct expected output yourself from the SPEC REQUIREMENTS and your reference model; never copy behaviour from the RTL lines, because the RTL may itself be wrong in real projects.

{survivors}

Add or strengthen tests so that every missed bug above would be caught, using directed sequences like the ones shown plus broader randomised coverage of the same behaviour. Keep every existing test name. New tests must be named `test_R<n>_<name>` for the requirement they exercise. Return ONLY the full updated module in one ```python code block.
