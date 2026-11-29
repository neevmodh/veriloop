"""Repeatable evaluation: REF (human testbench) vs B0 (single-shot Agnes) vs VeriLoop.

    python eval/run_eval.py --systems ref                          # no API key needed
    python eval/run_eval.py --systems baseline,oneshot,veriloop --problems counter,fifo

Systems: ref = human testbench; baseline = naive single-shot prompt; oneshot = VeriLoop's spec extraction and
prompt with NO repair loop (ablation); veriloop = full pipeline.

Every system is scored by the same scorer: passes golden RTL under 3 seeds, and kill rate on a
held-out mutant set (mutants are formally filtered; equivalent ones are reported, not counted).
All runs are written to results/<run>/ including failures and retries.
"""
from __future__ import annotations

import argparse
import csv
import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from backend.agnes.client import AgnesClient  # noqa: E402
from backend.pipeline.run import RunRecord, run_baseline, run_veriloop  # noqa: E402
from backend.pipeline.score import Problem, get_mutants, score_testbench  # noqa: E402

PROBLEMS = ROOT / "eval" / "problems"
DEFAULT_PRICE = (0.03, 0.15)  # USD per 1M tokens: from a third-party price listing, UNVERIFIED; override with --price-in/--price-out


def run_ref(problem: Problem, work: Path, n_heldout: int) -> RunRecord:
    rec = RunRecord(problem.name, "ref")
    t0 = time.monotonic()
    held = get_mutants(problem, "heldout", n_heldout, work / "mutants")
    rec.final_tb = (problem.dir / "ref_tb.py").read_text()
    sc = score_testbench(problem, rec.final_tb, work / "final", held)
    rec.score, rec.status = sc.as_dict(full=True), "ok" if sc.golden_pass else "golden_failed"
    rec.seconds = time.monotonic() - t0
    return rec


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--systems", default="ref")
    ap.add_argument("--problems", default="all")
    ap.add_argument("--n-heldout", type=int, default=60)
    ap.add_argument("--n-train", type=int, default=40)
    ap.add_argument("--max-repairs", type=int, default=4)
    ap.add_argument("--price-in", type=float, default=DEFAULT_PRICE[0])
    ap.add_argument("--price-out", type=float, default=DEFAULT_PRICE[1])
    ap.add_argument("--no-cache", action="store_true", help="bypass the Agnes response cache (fresh calls; use for cost/latency numbers)")
    ap.add_argument("--out", default=None)
    a = ap.parse_args()

    names = sorted(p.name for p in PROBLEMS.iterdir() if (p / "meta.json").exists()) if a.problems == "all" else a.problems.split(",")
    out = Path(a.out) if a.out else ROOT / "results" / time.strftime("run_%Y%m%d_%H%M%S")
    out.mkdir(parents=True, exist_ok=True)
    rows = []
    for name in names:
        prob = Problem.load(PROBLEMS / name)
        for system in a.systems.split(","):
            work = out / "work" / f"{name}__{system}"
            print(f"== {name} / {system}")
            if system == "ref":
                rec = run_ref(prob, work, a.n_heldout)
            else:
                client = AgnesClient(use_cache=not a.no_cache)
                if system == "baseline":
                    rec = run_baseline(client, prob, work, n_heldout=a.n_heldout)
                else:
                    # "oneshot" is the ablation: identical spec extraction + prompt, but NO repair loop
                    reps = 0 if system == "oneshot" else a.max_repairs
                    rec = run_veriloop(client, prob, work, n_heldout=a.n_heldout, max_repairs=reps, n_train=a.n_train)
                    rec.system = system
            rec.save(out / "runs")
            sc, led = rec.score or {}, rec.ledger or {}
            cost = (led.get("prompt_tokens", 0) * a.price_in + led.get("completion_tokens", 0) * a.price_out) / 1e6
            rows.append({
                "problem": name, "kind": prob.kind, "system": system, "status": rec.status, "error": rec.error[:120],
                "golden_pass": sc.get("golden_pass", ""), "kill_rate": round(sc.get("kill_rate", 0), 3),
                "killed": sc.get("killed", ""), "distinguishable": sc.get("distinguishable", ""),
                "equivalent_mutants": sc.get("equivalent", ""), "rounds": max(len(rec.attempts) - 1, 0),
                "agnes_calls": led.get("calls", 0), "cache_hits": led.get("cache_hits", 0),
                "retries": led.get("retries", 0), "rate_limited": led.get("rate_limited", 0), "failures": led.get("failures", 0),
                "prompt_tokens": led.get("prompt_tokens", 0), "completion_tokens": led.get("completion_tokens", 0),
                "est_cost_usd": round(cost, 5), "seconds": round(rec.seconds, 1),
            })
            print("  ", {k: rows[-1][k] for k in ("status", "golden_pass", "kill_rate", "agnes_calls", "seconds")})
    with open(out / "results.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader(); w.writerows(rows)
    write_report(out, rows)
    print("wrote", out / "results.csv", "and", out / "report.md")
    return 0


def write_report(out: Path, rows: list[dict]) -> None:
    systems = sorted({r["system"] for r in rows}, key=["ref", "baseline", "oneshot", "veriloop"].index)
    L = ["# VeriLoop evaluation", "", f"Problems: {len({r['problem'] for r in rows})} · held-out mutants are formally filtered; equivalent ones are excluded and listed.", ""]
    L += ["## Summary", "", "| system | testbench valid (passes golden x3) | mean kill rate (valid only) | mean kill rate (invalid = 0) | Agnes calls | est. $ | seconds |", "|---|---|---|---|---|---|---|"]
    for s in systems:
        rs = [r for r in rows if r["system"] == s]
        valid = [r for r in rs if r["golden_pass"] is True]
        kr_v = sum(r["kill_rate"] for r in valid) / len(valid) if valid else 0
        kr_all = sum(r["kill_rate"] if r["golden_pass"] is True else 0 for r in rs) / len(rs)
        L.append(f"| {s} | {len(valid)}/{len(rs)} | {kr_v:.0%} | {kr_all:.0%} | {sum(r['agnes_calls'] for r in rs)} | ${sum(r['est_cost_usd'] for r in rs):.3f} | {sum(r['seconds'] for r in rs):.0f} |")
    L += ["", "## Every run (including failures)", "", "| problem | system | status | golden | kill rate | killed/distinguishable | equiv. | rounds | calls | retries | 429s | note |", "|---|---|---|---|---|---|---|---|---|---|---|---|"]
    for r in rows:
        L.append(f"| {r['problem']} | {r['system']} | {r['status']} | {r['golden_pass']} | {r['kill_rate']:.0%} | {r['killed']}/{r['distinguishable']} | {r['equivalent_mutants']} | {r['rounds']} | {r['agnes_calls']} | {r['retries']} | {r['rate_limited']} | {r['error']} |")
    (out / "report.md").write_text("\n".join(L) + "\n")


if __name__ == "__main__":
    sys.exit(main())
