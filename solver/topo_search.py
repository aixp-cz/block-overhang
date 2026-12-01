"""Topology-profile start generator: right spine + left balancing bricks per level
+ optional column stacked on the leftmost top brick. Generic (no hand seeds)."""
import sys, time, json, random, itertools
from stability import is_stable, overhang, overlaps
from optimize import make_stable_by_shift, refine, perturb

def profiles(n, maxlev=6):
    out = []
    for L in range(2, maxlev + 1):
        for counts in itertools.product([1, 2], repeat=L):
            for extra in range(0, 4):
                if sum(counts) + extra == n:
                    out.append((counts, extra))
    return out

def gen(profile, rng):
    counts, extra = profile
    L = len(counts)
    # spine: right edge positions, harmonic-like growth with jitter (top level farthest right)
    xs = []
    r = rng.uniform(0.2, 0.6)
    for lvl in range(L):
        xs.append(r - 1.0)
        r += rng.uniform(0.2, 0.7) / max(1, (L - lvl - 1) or 1) * rng.uniform(0.6, 1.4)
    st = [dict(x=xs[l], level=l + 1) for l in range(L)]
    lefts = {}
    for l in range(L):
        if counts[l] == 2:
            gx = xs[l] - 1.0 - rng.choice([0, 0, rng.uniform(0, 0.8)])
            st.append(dict(x=gx, level=l + 1)); lefts[l + 1] = gx
    # column on leftmost top brick
    top = [b for b in st if b["level"] == L]
    base = min(top, key=lambda b: b["x"])["x"]
    for k in range(extra):
        st.append(dict(x=base + rng.uniform(-0.5, 0.3), level=L + 1 + k))
    if overlaps(st): return None
    return make_stable_by_shift(st)

def run(n, secs, rng, log=print):
    ps = profiles(n)
    best, bp, bst = 0, None, None
    t0 = time.time(); tried = 0
    stats = {}
    while time.time() - t0 < secs:
        p = ps[tried % len(ps)]; tried += 1
        s = gen(p, rng)
        if s is None: continue
        try:
            s = refine(s)
        except Exception:
            s = None
        if s is None: continue
        o = overhang(s)
        stats[p] = max(stats.get(p, 0), o)
        if o > best + 1e-9 and is_stable(s) and not overlaps(s):
            best, bp, bst = o, p, s
            log(f"n={n} {best:.6f} profile={p} t={time.time()-t0:.0f}s")
    # polish best with perturb+refine
    return best, bp, bst, time.time() - t0, tried

OUT = sys.argv[4] if len(sys.argv) > 4 else "topo_results.json"
if __name__ == "__main__":
    ns = [int(a) for a in sys.argv[1].split(",")]
    secs = float(sys.argv[2]); seed = int(sys.argv[3])
    try: res = json.load(open(OUT))
    except Exception: res = {}
    for n in ns:
        b, p, s, t, k = run(n, secs, random.Random(seed))
        print(f"RESULT n={n} best={b:.6f} profile={p} time={t:.0f}s starts={k}", flush=True)
        if s and b > res.get(str(n), {}).get("best", 0):
            res[str(n)] = dict(best=b, profile=[list(p[0]), p[1]], stack=s)
            json.dump(res, open(OUT, "w"), indent=1)
