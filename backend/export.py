"""Turn human decisions into the exported artefact: the testbench minus rejected tests, plus evidence."""
from __future__ import annotations

import ast
import re


def req_tags(test_name: str) -> list[str]:
    """`test_R2_R3_fill` -> ['R2', 'R3']: leading requirement tags of a test name."""
    m = re.match(r"test_((?:R\d+_)+)", test_name + "_")
    return re.findall(r"R\d+", m.group(1)) if m else []


def test_names(src: str) -> list[dict]:
    """[{name, reqs}] for every @cocotb.test() coroutine, with requirement tags parsed from test_R<n>[_R<m>]_."""
    out = []
    for n in ast.parse(src).body:
        if isinstance(n, ast.AsyncFunctionDef) and any("test" in ast.dump(d) for d in n.decorator_list):
            out.append({"name": n.name, "reqs": req_tags(n.name), "doc": ast.get_docstring(n) or ""})
    return out


def filter_rejected(src: str, rejected: set[str]) -> str:
    tree = ast.parse(src)
    tree.body = [n for n in tree.body if not (isinstance(n, ast.AsyncFunctionDef) and n.name in rejected)]
    return ast.unparse(tree) + "\n"
