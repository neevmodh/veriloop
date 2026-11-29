"""Step 1 (Agnes): spec text -> numbered, source-linked requirements. Quotes are verified deterministically."""
from __future__ import annotations

from dataclasses import dataclass, field

from .common import extract_json, norm, prompt


class SpecError(ValueError):
    pass


@dataclass
class Requirement:
    id: str
    text: str
    source_quote: str
    quote_verified: bool  # True only if the quote really occurs in the spec (anti-hallucination check)


@dataclass
class Plan:
    module: str
    clock: str | None
    reset: dict
    requirements: list[Requirement]
    ambiguities: list[str] = field(default_factory=list)
    port_warnings: list[str] = field(default_factory=list)


def extract_plan(client, spec: str, rtl_ports: list[dict] | None = None, module: str | None = None) -> Plan:
    if len(spec.split()) < 8:
        raise SpecError("Spec is too short to extract testable requirements (need at least a sentence or two).")
    reply = client.chat(
        [{"role": "user", "content": prompt("spec_extract", spec=spec)}], temperature=0.0, tag="spec_extract"
    )
    try:
        d = extract_json(reply)
    except ValueError as e:
        # one bounded re-ask with the error, then fail clearly
        reply = client.chat(
            [
                {"role": "user", "content": prompt("spec_extract", spec=spec)},
                {"role": "assistant", "content": reply},
                {"role": "user", "content": f"That was not valid JSON ({e}). Return ONLY the JSON object."},
            ],
            temperature=0.0, tag="spec_extract_retry",
        )
        try:
            d = extract_json(reply)
        except ValueError as e2:
            raise SpecError(f"Agnes did not return a usable verification plan: {e2}") from e2
    haystack = norm(spec)
    reqs = [
        Requirement(
            id=str(r.get("id") or f"R{i+1}"),
            text=str(r.get("text", "")).strip(),
            source_quote=str(r.get("source_quote", "")).strip(),
            quote_verified=bool(r.get("source_quote")) and norm(str(r["source_quote"])) in haystack,
        )
        for i, r in enumerate(d.get("requirements", []))
        if str(r.get("text", "")).strip()
    ]
    if not reqs:
        raise SpecError("No testable requirements were found in the spec.")
    warnings: list[str] = []
    mod = module or d.get("module") or ""
    if rtl_ports is not None:
        names = {p["name"] for p in rtl_ports}
        for key in ("clock",):
            if d.get(key) and d[key] not in names:
                warnings.append(f"Agnes named {key} '{d[key]}', which is not a port of the RTL.")
        rst = (d.get("reset") or {}).get("name")
        if rst and rst not in names:
            warnings.append(f"Agnes named reset '{rst}', which is not a port of the RTL.")
    return Plan(
        module=mod, clock=d.get("clock"), reset=d.get("reset") or {}, requirements=reqs,
        ambiguities=[str(a) for a in d.get("ambiguities", [])], port_warnings=warnings,
    )
