"""Static stability LP for the 2D brick overhang problem."""
import numpy as np
from scipy.optimize import linprog

TOUCH = 1e-6      # minimal contact length
OVERLAP_TOL = 1e-9
RESID_TOL = 1e-7


def overhang(bricks):
    return max(b["x"] + 1.0 for b in bricks)


def contacts(bricks):
    """List of (upper_index, lower_index or -1 for ground, lo, hi)."""
    out = []
    for a, A in enumerate(bricks):
        xa, la = A["x"], A["level"]
        if la == 1:
            lo, hi = xa, min(xa + 1.0, 0.0)
            if hi - lo > TOUCH:
                out.append((a, -1, lo, hi))
        for b, B in enumerate(bricks):
            if B["level"] == la - 1:
                lo = max(xa, B["x"])
                hi = min(xa, B["x"]) + 1.0
                if hi - lo > TOUCH:
                    out.append((a, b, lo, hi))
    return out


def overlaps(bricks):
    for i in range(len(bricks)):
        for j in range(i + 1, len(bricks)):
            if bricks[i]["level"] == bricks[j]["level"]:
                if abs(bricks[i]["x"] - bricks[j]["x"]) < 1.0 - OVERLAP_TOL:
                    return True
    return False


def stability_residual(bricks):
    """Minimal L1 equation residual of the force LP (0 = perfectly stable)."""
    n = len(bricks)
    if overlaps(bricks):
        return float("inf")
    cs = contacts(bricks)
    m = 2 * len(cs)
    A = np.zeros((2 * n, m))
    rhs = np.zeros(2 * n)
    for i, b in enumerate(bricks):
        rhs[i] = 1.0
        rhs[n + i] = b["x"] + 0.5
    for k, (a, b, lo, hi) in enumerate(cs):
        for e, p in enumerate((lo, hi)):
            col = 2 * k + e
            A[a, col] += 1.0
            A[n + a, col] += p
            if b >= 0:
                A[b, col] -= 1.0
                A[n + b, col] -= p
    # variables: f (m) , s+ (2n), s- (2n);  A f + s+ - s- = rhs
    I = np.eye(2 * n)
    Aeq = np.hstack([A, I, -I])
    c = np.concatenate([np.zeros(m), np.ones(4 * n)])
    res = linprog(c, A_eq=Aeq, b_eq=rhs, bounds=(0, None), method="highs")
    if res.status != 0:
        return float("inf")
    return float(res.fun)


def is_stable(bricks, tol=RESID_TOL):
    return stability_residual(bricks) <= tol
