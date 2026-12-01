"""Doladění n=5 z topologie odečtené z obrázku 3 v Paterson & Zwick (2009).
Polohy jsou odečtené od oka (±0,05) — SLSQP je pak doladí; výsledek ověří LP."""
import json
from optimize import refine, make_stable_by_shift
from stability import is_stable, overhang

guess = [  # (x, level) odečteno z obrázku, délka kostky = 59 px, hrana stolu x = 183 px
    (-0.644, 1),
    (-1.19, 2), (-0.186, 2),
    (-0.763, 3), (0.305, 3),
]
import random
rng = random.Random(5)
best = None
for t in range(400):  # odečet od oka je nepřesný: náhodné odchylky ±0,2 kolem obrázku
    cand = [dict(x=x + rng.uniform(-0.2, 0.2), level=l) for x, l in guess]
    cand = make_stable_by_shift(cand)
    if cand is None:
        continue
    r = refine(cand, rounds=20)
    if r is not None and (best is None or overhang(r) > overhang(best)):
        best = r
        print(t, "nejlepší zatím:", round(overhang(best), 6))
st = best
for _ in range(10):
    nb = refine(st, rounds=20)
    if nb is None or overhang(nb) <= overhang(st) + 1e-9:
        break
    st = nb
    print("refine:", round(overhang(st), 6))
assert is_stable(st)
print("VÝSLEDEK n=5:", round(overhang(st), 6), [(round(b['x'], 6), b['level']) for b in st])
json.dump(st, open("n5_paper_seed.json", "w"))
