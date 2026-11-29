You are a senior hardware verification engineer. Read the SPEC below and extract a structured verification plan.

Return ONLY a JSON object (no prose, no code fence) with exactly this shape:
{
  "module": "<module name>",
  "clock": "<clock port name or null>",
  "reset": {"name": "<port or null>", "active": "high|low", "sync": true},
  "requirements": [
    {"id": "R1", "text": "<one testable requirement, in your own words>", "source_quote": "<an EXACT contiguous quote copied from the SPEC that this requirement comes from>"}
  ],
  "ambiguities": ["<anything the spec leaves unspecified that a testbench must NOT assume>"]
}

Rules:
- One requirement per independently testable behaviour. Number them R1, R2, ... in spec order.
- `source_quote` MUST be copied verbatim from the SPEC (same characters). Do not paraphrase it.
- Do not invent behaviour that is not in the SPEC. Put gaps in `ambiguities`.

SPEC:
<<<
{spec}
>>>
