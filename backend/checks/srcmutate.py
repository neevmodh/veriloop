"""Source-level Verilog mutation: human-readable single-fault mutants with line numbers.

Operators follow the classic HDL mutation families (arithmetic, relational, logical/bitwise, shift,
constant, condition negation, statement deletion) as used in recent RTL mutation work. A small lexer
keeps us out of comments, strings, declarations and `[...]` index/range expressions, so mutants are
overwhelmingly syntactically valid; every mutant is additionally compile-checked before use.
"""
from __future__ import annotations

import random
import re
from dataclasses import dataclass

TOKEN_RE = re.compile(
    r"""
    (?P<ws>\s+)
   |(?P<lcomment>//[^\n]*)
   |(?P<bcomment>/\*.*?\*/)
   |(?P<string>"(?:\\.|[^"\\])*")
   |(?P<number>(?:\d[\d_]*)?'[sS]?[bBoOdDhH][0-9a-fA-FxXzZ_?]+|'[01xXzZ]|\d[\d_]*)
   |(?P<ident>[A-Za-z_$][A-Za-z0-9_$]*)
   |(?P<op><<<|>>>|===|!==|<<|>>|<=|>=|==|!=|&&|\|\||~&|~\||~\^|\^~|[-+*/%&|^<>!~?:=])
   |(?P<punct>[\[\](){};,.@#])
    """,
    re.X | re.S,
)
DECL = {"input", "output", "inout", "wire", "reg", "integer", "parameter", "localparam", "genvar", "logic", "tri"}
OPERAND_END = {"ident", "number"}


@dataclass
class Tok:
    kind: str
    text: str
    start: int
    end: int


@dataclass
class Cand:
    category: str
    operator: str
    start: int
    end: int
    repl: str


def lex(src: str) -> list[Tok]:
    toks, pos = [], 0
    while pos < len(src):
        m = TOKEN_RE.match(src, pos)
        if not m:  # unknown char (e.g. backtick directive): skip it
            pos += 1
            continue
        k = m.lastgroup
        if k not in ("ws", "lcomment", "bcomment"):
            toks.append(Tok(k, m.group(), m.start(), m.end()))
        pos = m.end()
    return toks


def _num_variants(text: str) -> list[str]:
    m = re.fullmatch(r"(\d+)?'([sS]?)([bBoOdDhH])([0-9a-fA-F_]+)", text)
    if m:
        width, sgn, base, digits = m.group(1), m.group(2), m.group(3), m.group(4).replace("_", "")
        radix = {"b": 2, "o": 8, "d": 10, "h": 16}[base.lower()]
        try:
            v = int(digits, radix)
        except ValueError:
            return []  # contains x/z
        mask = (1 << int(width)) - 1 if width else 0xFFFFFFFF
        out = []
        for nv in ((v + 1) & mask, (v - 1) & mask):
            if nv != v:
                d = format(nv, {2: "b", 8: "o", 10: "d", 16: "x"}[radix])
                out.append(f"{width or ''}'{sgn}{base}{d}")
        return out
    if re.fullmatch(r"\d[\d_]*", text):
        v = int(text.replace("_", ""))
        return [str(v + 1)] + ([str(v - 1)] if v > 0 else [])
    if text in ("'0", "'1"):
        return ["'1" if text == "'0" else "'0"]
    return []


def candidates(src: str) -> list[Cand]:
    toks = lex(src)
    out: list[Cand] = []
    paren = bracket = 0
    in_decl, decl_depth = False, 0
    for_paren: int | None = None  # paren depth inside a for/while header: never mutate loop control
    prev: Tok | None = None
    i = 0
    n = len(toks)
    while i < n:
        t = toks[i]
        if t.kind == "ident" and t.text in DECL and not in_decl:
            in_decl, decl_depth = True, paren
        if in_decl:
            if t.text == ";" or (t.text == "," and paren == decl_depth) or (t.text == ")" and paren - 1 < decl_depth):
                in_decl = False
        if t.text == "(":
            paren += 1
        elif t.text == ")":
            paren -= 1
        elif t.text == "[":
            bracket += 1
        elif t.text == "]":
            bracket -= 1
        if t.text == "(" and prev is not None and prev.kind == "ident" and prev.text in ("for", "while"):
            for_paren = paren  # depth just inside the loop header's opening parenthesis
        if for_paren is not None and paren < for_paren:
            for_paren = None
        in_loop_header = for_paren is not None and paren >= for_paren
        active = not in_decl and bracket == 0 and t.text not in "[]" and not in_loop_header
        binary_ctx = prev is not None and (prev.kind in OPERAND_END or prev.text in (")", "]"))
        if active and t.kind == "op":
            x = t.text
            if x in "+-" and binary_ctx:
                out.append(Cand("arith", f"{x}→{'-' if x == '+' else '+'}", t.start, t.end, "-" if x == "+" else "+"))
            elif x == "==":
                out.append(Cand("rel", "==→!=", t.start, t.end, "!="))
            elif x == "!=":
                out.append(Cand("rel", "!=→==", t.start, t.end, "=="))
            elif x == "<":
                out += [Cand("rel", "<→<=", t.start, t.end, "<="), Cand("rel", "<→>", t.start, t.end, ">")]
            elif x == ">":
                out += [Cand("rel", ">→>=", t.start, t.end, ">="), Cand("rel", ">→<", t.start, t.end, "<")]
            elif x == ">=":
                out.append(Cand("rel", ">=→>", t.start, t.end, ">"))
            elif x == "<=" and paren > 0:
                out.append(Cand("rel", "<=→<", t.start, t.end, "<"))
            elif x == "&&":
                out.append(Cand("logic", "&&→||", t.start, t.end, "||"))
            elif x == "||":
                out.append(Cand("logic", "||→&&", t.start, t.end, "&&"))
            elif x == "&" and binary_ctx:
                out.append(Cand("logic", "&→|", t.start, t.end, "|"))
            elif x == "|" and binary_ctx:
                out.append(Cand("logic", "|→&", t.start, t.end, "&"))
            elif x == "^" and binary_ctx:
                out.append(Cand("logic", "^→&", t.start, t.end, "&"))
            elif x == "<<":
                out.append(Cand("shift", "<<→>>", t.start, t.end, ">>"))
            elif x == ">>":
                out.append(Cand("shift", ">>→<<", t.start, t.end, "<<"))
        elif active and t.kind == "number" and not (prev and prev.text == "#"):
            for v in _num_variants(t.text)[:2]:
                out.append(Cand("const", f"{t.text}→{v}", t.start, t.end, v))
        elif active and t.kind == "ident" and t.text == "if" and i + 1 < n and toks[i + 1].text == "(":
            depth, j = 0, i + 1
            while j < n:
                depth += toks[j].text == "("
                depth -= toks[j].text == ")"
                if depth == 0:
                    break
                j += 1
            if j < n:
                inner_s, inner_e = toks[i + 1].end, toks[j].start
                out.append(Cand("cond", "if (c)→if (!c)", inner_s, inner_e, "!(" + src[inner_s:inner_e].strip() + ")"))
        # statement deletion: `lhs <= rhs;` / `lhs = rhs;` inside procedural code
        if (active and paren == 0 and t.kind == "ident" and t.text not in DECL | {"assign", "if", "else", "begin", "end", "case", "endcase", "always", "initial", "module", "endmodule", "for", "while", "default"}
                and prev is not None and (prev.text in (";", "begin", "else") or prev.text == ")")
                and not (prev.text == ")" and False)):
            j, depth, assign_at = i, 0, None
            while j < n and not (toks[j].text == ";" and depth == 0):
                depth += toks[j].text in "([{"
                depth -= toks[j].text in ")]}"
                if depth == 0 and toks[j].text in ("<=", "=") and assign_at is None:
                    assign_at = j
                j += 1
            if j < n and assign_at is not None and assign_at - i <= 6:
                out.append(Cand("stmt", "delete assignment", t.start, toks[j].end, ";"))
                rhs_s, rhs_e = toks[assign_at + 1].start, toks[j].start
                out += [Cand("stuck", "rhs\u2192'0", rhs_s, rhs_e, "'0"), Cand("stuck", "rhs\u2192'1", rhs_s, rhs_e, "'1")]
        if active and t.kind == "ident" and t.text == "assign":
            j, depth, eq = i + 1, 0, None
            while j < n and not (toks[j].text == ";" and depth == 0):
                depth += toks[j].text in "([{"
                depth -= toks[j].text in ")]}"
                if depth == 0 and toks[j].text == "=" and eq is None:
                    eq = j
                j += 1
            if j < n and eq is not None and eq + 1 < j:
                rhs_s, rhs_e = toks[eq + 1].start, toks[j].start
                out += [Cand("stuck", "rhs\u2192'0", rhs_s, rhs_e, "'0"), Cand("stuck", "rhs\u2192'1", rhs_s, rhs_e, "'1")]
        prev = t
        i += 1
    return out


@dataclass
class RawMutant:
    category: str
    operator: str
    line: int
    original_line: str
    mutated_line: str
    source: str


def _line_of(src: str, pos: int) -> int:
    return src.count("\n", 0, pos) + 1


def _stratified(cands: list[Cand], n: int, rng: random.Random) -> list[Cand]:
    by_cat: dict[str, list[Cand]] = {}
    for c in cands:
        by_cat.setdefault(c.category, []).append(c)
    for v in by_cat.values():
        rng.shuffle(v)
    picked: list[Cand] = []
    while len(picked) < n and any(by_cat.values()):
        for cat in sorted(by_cat):
            if by_cat[cat] and len(picked) < n:
                picked.append(by_cat[cat].pop())
    return picked


def partition(src: str, seed: int = 0) -> tuple[list[Cand], list[Cand]]:
    """Split the candidate pool into DISJOINT (feedback, held-out) halves, stratified by operator category.

    The held-out half is never shown to the model, so its kill rate cannot be inflated by memorising
    the bugs used for feedback. (Seeded, so every system is scored on the identical held-out set.)
    """
    rng = random.Random(seed)
    train: list[Cand] = []
    held: list[Cand] = []
    by_cat: dict[str, list[Cand]] = {}
    for c in candidates(src):
        by_cat.setdefault(c.category, []).append(c)
    for cat in sorted(by_cat):
        v = by_cat[cat]
        rng.shuffle(v)
        for k, c in enumerate(v):
            (train if k % 2 == 0 else held).append(c)
    # different operators can yield byte-identical mutants: never let one straddle the split
    key = lambda c: src[: c.start] + c.repl + src[c.end:]  # noqa: E731
    seen = {key(c) for c in train} | {src}
    held = [c for c in held if key(c) not in seen]
    return train, held


def to_raw(src: str, cands: list[Cand]) -> list[RawMutant]:
    lines, seen, out = src.split("\n"), set(), []
    for c in cands:
        new = src[: c.start] + c.repl + src[c.end:]
        if new in seen or new == src:
            continue
        seen.add(new)
        ln = _line_of(src, c.start)
        out.append(RawMutant(c.category, c.operator, ln, lines[ln - 1].strip(), new.split("\n")[ln - 1].strip(), new))
    return out


def sample(src: str, split: str, n: int, seed: int = 0) -> list[RawMutant]:
    """`split` is 'train' (feedback set) or 'heldout' (scoring set); the two never overlap."""
    train, held = partition(src, seed)
    pool = train if split == "train" else held
    return to_raw(src, _stratified(pool, n, random.Random(seed + 1)))
