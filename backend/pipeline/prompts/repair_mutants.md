Your testbench passes the correct design, but it MISSED some injected bugs (mutants): a deliberately faulty copy of the design behaved differently and the testbench still passed. Strengthen the testbench so these faults would be caught, using only the spec (do not guess at implementation details).

Requirements:
{requirements}

Current testbench:
```python
{tb}
```

Surviving mutants (single-bit/logic faults injected into the design; you are told the kind of fault and the signal near it):
{survivors}

Add or strengthen directed tests and random checks (more cycles, corner cases such as boundary values, back-to-back enables, reset in the middle of operation, simultaneous input changes) so that behaviour in these areas is fully checked against the reference model. Keep every existing test name. New tests must be named `test_R<n>_<name>` for the requirement they exercise. Return ONLY the full updated module in one ```python code block.
