from __future__ import annotations

import json
import re
from pathlib import Path

PROMPTS = Path(__file__).parent / "prompts"


def prompt(name: str, **kw) -> str:
    """Load a prompt template. Uses {name} placeholders but leaves other braces (JSON) untouched."""
    text = (PROMPTS / f"{name}.md").read_text()
    for k, v in kw.items():
        text = text.replace("{" + k + "}", str(v))
    return text


def extract_json(text: str) -> dict:
    t = text.strip()
    m = re.search(r"```(?:json)?\s*(.*?)```", t, re.S)
    if m:
        t = m.group(1).strip()
    start, end = t.find("{"), t.rfind("}")
    if start < 0 or end <= start:
        raise ValueError("no JSON object in model reply")
    return json.loads(t[start : end + 1])


def extract_python(text: str) -> str:
    blocks = re.findall(r"```(?:python|py)?\s*\n(.*?)```", text, re.S)
    if not blocks:
        raise ValueError("no code block in model reply")
    return max(blocks, key=len).strip() + "\n"


def norm(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip().lower()
