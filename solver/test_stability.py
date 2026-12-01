from stability import is_stable, overhang

def harmonic(n, push=0.0):
    # top brick offset 1/2, next 1/4, ...; level 1 = bottom. brick at level k from top has offset 1/(2k)
    # right edge of brick (level n-j+1... ) computed from the top down
    offs = [1.0 / (2 * k) for k in range(1, n + 1)]  # top first
    right_of_top = sum(offs)  # = overhang beyond table edge for top brick's right? see below
    # top brick's left edge relative to the brick below = offs[0]; bottom brick's left edge x_bottom = -1/2*... 
    # centre of mass of everything above level j lies on right edge of level j brick
    # bottom brick right edge = 0 + offs[n-1]?? build explicitly:
    xs = []
    right = 0.0 + push        # right edge of bottom brick at table edge (+push)
    right = offs[n - 1] if False else right
    # bottom brick (level 1) has its right edge at 1/(2n) beyond table edge (stack of n sits on it)
    right = 1.0 / (2 * n) + push
    for lvl in range(1, n + 1):
        xs.append({"x": right - 1.0, "level": lvl})
        if lvl < n:
            right += 1.0 / (2 * (n - lvl))
    return xs

assert is_stable([{"x": -0.5, "level": 1}])
assert not is_stable([{"x": -0.49, "level": 1}])
for n in (2, 3, 5, 8):
    s = harmonic(n)
    H = sum(1.0 / k for k in range(1, n + 1)) / 2
    assert abs(overhang(s) - H) < 1e-12, (n, overhang(s), H)
    assert is_stable(s), n
    assert not is_stable(harmonic(n, 0.01)), n
print("all tests passed")
