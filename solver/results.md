# Overhang results

| n | harmonic H_n/2 | best found | improvement % | levels |
|---|---|---|---|---|
| 1 | 0.500000 | 0.500000 | 0.00 | 1 |
| 2 | 0.750000 | 0.750000 | 0.00 | 2 |
| 3 | 0.916667 | 1.000000 | 9.09 | 2 |
| 4 | 1.041667 | 1.167893 | 12.12 | 3 |
| 5 | 1.141667 | 1.304554 | 14.27 | 3 |
| 6 | 1.225000 | 1.436700 | 17.28 | 4 |
| 7 | 1.296429 | 1.530045 | 18.02 | 5 |
| 8 | 1.358929 | 1.631506 | 20.06 | 5 |
| 9 | 1.414484 | 1.715272 | 21.26 | 6 |
| 10 | 1.464484 | 1.787122 | 22.03 | 6 |
| 11 | 1.509939 | 1.858779 | 23.10 | 7 |
| 12 | 1.551605 | 1.925088 | 24.07 | 8 |
| 13 | 1.590067 | 1.974737 | 24.19 | 8 |

Method: random starts (harmonic spine of m bricks plus counterweight bricks at random levels/positions, shifted left until the force LP is feasible), then iterated SLSQP over brick positions and contact forces jointly (contact topology frozen per round, re-derived each round), plus perturbation hill-climbing from the incumbent. All reported stacks are re-verified with `is_stable` (LP, residual <= 1e-7) after rounding x to 6 decimals.

Run: 4 runs ~13 min; n=5 seeded from paper topology; n=11-13 from topo_search.py. One process per n, fixed seeds (seed*1000+n). Results are lower bounds from a heuristic search, not proven optima.

## Srovnání s literaturou (doplněno orchestrátorem)

Paterson & Zwick, *Overhang*, arXiv:0710.2357, obr. 3 a 4 (optimální stohy pro 2–19 kostek).

| n | článek | první běh solveru | konečná hodnota | zdroj konečné hodnoty |
|---|---|---|---|---|
| 2–4 | 0.75 / 1 / 1.16789 | shoda | shoda | optimize.py |
| 5 | 1.30455 | 1.267893 (uvízl) | 1.304554 | seed_from_paper.py (topologie z obrázku), nezávisle i topo_search.py |
| 6–10 | 1.4367 … 1.78713 | shoda | shoda | optimize.py |
| 11 | 1.85878 | 1.849751 (uvízl) | 1.858779 | topo_search.py (profil [1,2,2,2,2] + sloupec 2) |
| 12 | 1.92509 | 1.905045 (uvízl) | 1.925088 | topo_search.py (profil [1,2,2,2,2] + sloupec 3) |
| 13 | — (v článku není) | — | 1.974737 | topo_search.py; jen náš nejlepší nález |

Pozn.: stohy n = 11–13 jsou v records.js v plné přesnosti (zaokrouhlení na 6 míst rozbíjelo kontakty kostek těsně u sebe).
