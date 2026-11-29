"""Turn human decisions into the exported artefact: the testbench minus rejected tests, plus evidence."""
from __future__ import annotations

import ast
import re


def test_names(src: str) -> list[dict]:
    """[{name, req}] for every @cocotb.test() coroutine, with the requirement tag parsed from test_R<n>_."""
    out = []
    for n in ast.parse(src).body:
        if isinstance(n, ast.AsyncFunctionDef) and any("test" in ast.dump(d) for d in n.decorator_list):
            m = re.match(r"test_(R\d+)", n.name)
            out.append({"name": n.name, "req": m.group(1) if m else None, "doc": ast.get_docstring(n) or ""})
    return out


def filter_rejected(src: str, rejected: set[str]) -> str:
    tree = ast.parse(src)
    tree.body = [n for n in tree.body if not (isinstance(n, ast.AsyncFunctionDef) and n.name in rejected)]
    return ast.unparse(tree) + "\n"
