"""Search for maximum-overhang stacks (n bricks) using LP feasibility + SLSQP refinement."""
import sys, time, json, random, os
import numpy as np
from scipy.optimize import linprog, minimize
from stability import is_stable, overhang, contacts, overlaps

MARGIN = 1e-4


def copy(b):
    return [dict(x=float(q["x"]), level=int(q["level"])) for q in b]


def lp_forces(bricks, cs):
    n = len(bricks)
    m = 2 * len(cs)
    A = np.zeros((2 * n, m))
    rhs = np.zeros(2 * n)
    for i, b in enumerate(bricks):
        rhs[i] = 1.0
        rhs[n + i] = b["x"] + 0.5
    for k, (a, b, lo, hi) in enumerate(cs):
        for e, p in enumerate((lo, hi)):
            A[a, 2 * k + e] += 1
            A[n + a, 2 * k + e] += p
            if b >= 0:
                A[b, 2 * k + e] -= 1
                A[n + b, 2 * k + e] -= p
    r = linprog(np.zeros(m), A_eq=A, b_eq=rhs, bounds=(0, None), method="highs")
    return r.x if r.status == 0 else None


def refine_once(bricks):
    """SLSQP over x and forces with the contact topology of the current stack frozen."""
    n = len(bricks)
    x0 = np.array([b["x"] for b in bricks])
    lv = [b["level"] for b in bricks]
    cs = contacts(bricks)
    f0 = lp_forces(bricks, cs)
    if f0 is None:
        return None
    K = len(cs)
    spec = []
    for (a, b, lo, hi) in cs:
        if b < 0:
            spec.append((a, -1, 0 if x0[a] + 1.0 < 0 else 1))
        else:
            if x0[a] >= x0[b]:
                spec.append((a, b, a, b))
            else:
                spec.append((a, b, b, a))
    ia = np.array([s[0] for s in spec])
    ib = np.array([s[1] for s in spec])

    def pts(x):
        lo = np.empty(K)
        hi = np.empty(K)
        for k, s in enumerate(spec):
            if s[1] < 0:
                lo[k] = x[s[0]]
                hi[k] = 0.0 if s[2] == 1 else x[s[0]] + 1.0
            else:
                lo[k] = x[s[2]]
                hi[k] = x[s[3]] + 1.0
        return lo, hi

    def eq(z):
        x = z[:n]
        f = z[n:].reshape(K, 2)
        lo, hi = pts(x)
        p = np.stack([lo, hi], 1)
        r = np.zeros(2 * n)
        rv = r[:n]
        rm = r[n:]
        np.add.at(rv, ia, f.sum(1))
        np.add.at(rm, ia, (f * p).sum(1))
        m = ib >= 0
        np.add.at(rv, ib[m], -f[m].sum(1))
        np.add.at(rm, ib[m], -(f * p).sum(1)[m])
        rv -= 1.0
        rm -= x + 0.5
        return r

    cons_pairs = []
    for l in set(lv):
        idx = sorted([i for i in range(n) if lv[i] == l], key=lambda i: x0[i])
        cons_pairs += list(zip(idx[:-1], idx[1:]))

    def ineq(z):
        x = z[:n]
        lo, hi = pts(x)
        out = [hi - lo - MARGIN]
        if cons_pairs:
            out.append(np.array([x[j] - x[i] - 1.0 for i, j in cons_pairs]))
        v = []
        for s in spec:
            if s[1] >= 0:
                v.append((x[s[0]] - x[s[1]]) * (1 if x0[s[0]] >= x0[s[1]] else -1))
        if v:
            out.append(np.array(v))
        return np.concatenate(out)

    tip = int(np.argmax(x0))
    z0 = np.concatenate([x0, f0])
    bounds = [(-6, 6)] * n + [(0, None)] * (2 * K)
    g = np.zeros(len(z0))
    g[tip] = -1.0
    r = minimize(lambda z: -z[tip], z0, jac=lambda z: g,
                 constraints=[{"type": "eq", "fun": eq}, {"type": "ineq", "fun": ineq}],
                 bounds=bounds, method="SLSQP", options={"maxiter": 300, "ftol": 1e-13})
    return [dict(x=float(r.x[i]), level=lv[i]) for i in range(n)]


def repair(bricks):
    """Shift left by tiny amounts until the LP accepts. Returns stack or None."""
    if is_stable(bricks) and not overlaps(bricks):
        return bricks
    for d in [1e-9, 1e-8, 1e-7, 1e-6, 1e-5, 1e-4, 1e-3]:
        t = [dict(x=b["x"] - d, level=b["level"]) for b in bricks]
        if is_stable(t) and not overlaps(t):
            return t
    return None


def refine(bricks, rounds=6):
    cur = copy(bricks)
    if not is_stable(cur):
        return None
    best = cur
    bo = overhang(cur)
    for _ in range(rounds):
        try:
            nb = refine_once(best)
        except Exception:
            break
        if nb is None:
            break
        nb = repair(nb)
        if nb is None:
            break
        o = overhang(nb)
        if o > bo + 1e-9:
            best, bo = nb, o
        else:
            break
    return best


def harmonic_stack(m):
    out = []
    right = 1.0 / (2 * m)
    for lvl in range(1, m + 1):
        out.append(dict(x=right - 1.0, level=lvl))
        if lvl < m:
            right += 1.0 / (2 * (m - lvl))
    return out


def make_stable_by_shift(bricks):
    """Shift whole stack left by bisection until stable."""
    lo, hi = 0.0, 4.0
    t = lambda d: [dict(x=b["x"] - d, level=b["level"]) for b in bricks]
    if not is_stable(t(hi)):
        return None
    for _ in range(40):
        mid = (lo + hi) / 2
        if is_stable(t(mid)):
            hi = mid
        else:
            lo = mid
    return t(hi + 1e-9)


def random_start(n, rng):
    m = rng.randint(max(1, n // 2 - 1), n)
    st = harmonic_stack(m)
    L = m
    for _ in range(n - m):
        for _try in range(50):
            l = rng.randint(1, L + 1)
            x = rng.uniform(-2.0, 0.6) + rng.choice([0, 0, -0.5])
            if all(not (b["level"] == l and abs(b["x"] - x) < 1.0) for b in st):
                st.append(dict(x=x, level=l))
                break
        else:
            return None
    for b in st:
        b["x"] += rng.uniform(-0.05, 0.05)
    if overlaps(st):
        return None
    return make_stable_by_shift(st)


def random_all(n, rng):
    """Fully random: few levels, several bricks per level, touching/non-overlapping."""
    L = rng.randint(2, max(2, min(n, 5)))
    st = []
    for _ in range(n):
        for _try in range(60):
            l = rng.randint(1, L)
            x = rng.uniform(-1.8, 0.8)
            same = [b for b in st if b["level"] == l]
            if same and rng.random() < 0.7:
                x = rng.choice(same)["x"] + rng.choice([-1, 1]) * (1.0 + rng.choice([0, 0, rng.uniform(0, 0.15)]))
            if all(not (b["level"] == l and abs(b["x"] - x) < 1.0) for b in st):
                st.append(dict(x=x, level=l))
                break
        else:
            return None
    return make_stable_by_shift(st)


def add_brick(st, rng):
    t = copy(st)
    L = max(b["level"] for b in t)
    for _try in range(80):
        l = rng.randint(1, L + 1)
        x = rng.uniform(-2.0, 1.0)
        same = [b for b in t if b["level"] == l]
        if same and rng.random() < 0.6:
            x = rng.choice(same)["x"] + rng.choice([-1, 1]) * (1.0 + rng.choice([0, 0, rng.uniform(0, 0.15)]))
        if all(not (b["level"] == l and abs(b["x"] - x) < 1.0) for b in t):
            t.append(dict(x=x, level=l))
            return make_stable_by_shift(t)
    return None


def perturb(st, rng, scale):
    t = copy(st)
    k = rng.random()
    n = len(t)
    if k < 0.1:
        i = rng.randrange(n)
        l = rng.randint(1, max(b["level"] for b in t) + 1)
        t[i]["level"] = l
        t[i]["x"] = rng.uniform(-2.0, 1.0)
    elif k < 0.5:
        for b in t:
            b["x"] += rng.gauss(0, scale)
    else:
        i = rng.randrange(n)
        if k < 0.8:
            t[i]["level"] = max(1, t[i]["level"] + rng.choice([-1, 1]))
        t[i]["x"] += rng.gauss(0, 0.3)
    if overlaps(t):
        return None
    return make_stable_by_shift(t)


def search(n, seed, tlimit, log=print, incumbent=None, prev=None):
    rng = random.Random(seed * 1000 + n)
    t0 = time.time()
    best = refine(harmonic_stack(n))
    bo = overhang(best)
    if incumbent is not None and overhang(incumbent) > bo and is_stable(incumbent):
        best, bo = incumbent, overhang(incumbent)
    it = 0
    while time.time() - t0 < tlimit:
        it += 1
        c = it % 5
        if c in (0, 3):
            s = perturb(best, rng, rng.choice([0.02, 0.1, 0.3]))
        elif c == 1:
            s = random_all(n, rng)
        elif c == 2 and prev is not None:
            s = add_brick(prev, rng)
        else:
            s = random_start(n, rng)
        if s is None:
            continue
        r = refine(s)
        if r is None:
            continue
        o = overhang(r)
        if o > bo + 1e-9 and is_stable(r) and not overlaps(r):
            best, bo = r, o
            log(f"n={n} it={it} t={time.time()-t0:.0f}s overhang={bo:.6f} levels={max(b['level'] for b in r)}")
    return best, it


def worker(args):
    n, seed, tl, inc, prev = args
    best, it = search(n, seed, tl, log=lambda s: print(s, flush=True), incumbent=inc, prev=prev)
    return n, best, it


if __name__ == "__main__":
    from multiprocessing import Pool
    nmax = int(sys.argv[1]) if len(sys.argv) > 1 else 10
    tl = float(sys.argv[2]) if len(sys.argv) > 2 else 120
    seed = int(sys.argv[3]) if len(sys.argv) > 3 else 1
    ns = list(range(1, nmax + 1))
    t0 = time.time()
    prevr = json.load(open("prev_results.json")) if os.path.exists("prev_results.json") else {}
    def get(n):
        return prevr[str(n)]["stack"] if str(n) in prevr else None
    jobs = [(n, seed, tl if n >= 3 else 5, get(n), get(n - 1)) for n in ns]
    with Pool(min(len(jobs), os.cpu_count() or 2)) as p:
        res = p.map(worker, jobs, chunksize=1)
    out = {str(n): {"stack": b, "iters": it} for n, b, it in res}
    json.dump(out, open("raw_results.json", "w"))
    print("total", time.time() - t0)
    for n, b, it in res:
        print(n, overhang(b), is_stable(b))
