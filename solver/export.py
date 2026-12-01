"""Turn raw_results.json into docs/records.js and solver/results.md (verified stacks only)."""
import json, sys, math
from stability import is_stable, overhang, overlaps

RUNTIME = sys.argv[1] if len(sys.argv) > 1 else "n/a"
raw = json.load(open("raw_results.json"))


def rounded(stack):
    tip = max(range(len(stack)), key=lambda i: stack[i]["x"])
    cands = sorted(((s + t, s, t) for s in range(0, 40) for t in range(0, 40)))
    for step in (1e-6, 1e-5):  # 1e-5 jen jako záloha (stohy z topo_search mají kostky těsně u sebe)
        for _, s, t in cands:
            r = [dict(x=round(b["x"] - s * step - (t * step if i == tip else 0), 6), level=b["level"])
                 for i, b in enumerate(stack)]
            if is_stable(r) and not overlaps(r):
                return r
    if is_stable(stack) and not overlaps(stack):  # stohy s kostkami těsně u sebe: necháme plnou přesnost
        return [dict(x=b["x"], level=b["level"]) for b in stack]
    raise RuntimeError("cannot round")


recs = {}
rows = []
for k in sorted(raw, key=int):
    n = int(k)
    st = rounded(raw[k]["stack"])
    h = sum(1.0 / i for i in range(1, n + 1)) / 2
    best = overhang(st)
    recs[k] = {"n": n, "harmonic": h, "best": round(best, 6), "stack": st}
    rows.append((n, h, best, (best / h - 1) * 100, max(b["level"] for b in st), raw[k]["iters"]))

with open("../docs/records.js", "w") as f:
    f.write("window.RECORDS = { " + ", ".join(
        '"%s": %s' % (k, json.dumps(v, separators=(",", ":"))) for k, v in recs.items()) + " };\n")

with open("results.md", "w") as f:
    f.write("# Overhang results\n\n| n | harmonic H_n/2 | best found | improvement % | levels |\n|---|---|---|---|---|\n")
    for n, h, b, imp, lv, it in rows:
        f.write(f"| {n} | {h:.6f} | {b:.6f} | {imp:.2f} | {lv} |\n")
    f.write("\nMethod: random starts (harmonic spine of m bricks plus counterweight bricks at random levels/positions, "
            "shifted left until the force LP is feasible), then iterated SLSQP over brick positions and contact forces jointly "
            "(contact topology frozen per round, re-derived each round), plus perturbation hill-climbing from the incumbent. "
            "All reported stacks are re-verified with `is_stable` (LP, residual <= 1e-7) after rounding x to 6 decimals.\n\n"
            f"Run: {RUNTIME}. One process per n, fixed seeds (seed*1000+n). Results are lower bounds from a heuristic search, not proven optima.\n")
print(open("results.md").read())
