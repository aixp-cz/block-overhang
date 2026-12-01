// Jaký nejlepší převis jde postavit, když hra zarovnává x na mřížku 1/64?
// Pro každý rekord zkusí všechny kombinace sousedních bodů mřížky (floor-1, floor, ceil).
// Výsledek je dolní odhad nejlepšího stohu na mřížce, ne důkaz optima.
import fs from 'node:fs';
globalThis.window = globalThis;
const load = f => (0, eval)(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
load('../docs/physics.js'); load('../docs/records.js');
const P = globalThis.Previs, R = globalThis.RECORDS, G = 64;
const out = {};
for (let n = 2; n <= 8; n++) {
  const st = R[n].stack, opts = st.map(b => { const f = Math.floor(b.x * G); return [f - 1, f, f + 1].map(v => v / G); });
  let best = -1, bestS = null;
  const cur = new Array(n);
  (function rec(i) {
    if (i === n) {
      const s = st.map((b, j) => ({ x: cur[j], level: b.level, l: b.level }));
      // stejné patro se nesmí překrývat
      for (let a = 0; a < n; a++) for (let c = a + 1; c < n; c++)
        if (s[a].level === s[c].level && Math.abs(s[a].x - s[c].x) < 1 - 1e-9) return;
      const o = P.overhang(s);
      if (o > best + 1e-12 && P.isStable(s)) { best = o; bestS = s.map(b => ({ x: b.x, level: b.level })); }
      return;
    }
    for (const v of opts[i]) { cur[i] = v; rec(i + 1); }
  })(0);
  out[n] = { n, best, harmonic: R[n].harmonic, exact: R[n].best, stack: bestS };
  console.log(`n=${n} rekord ${R[n].best.toFixed(4)}  nejlepší na mřížce ${best.toFixed(4)}  rozdíl ${(R[n].best - best).toFixed(4)}`);
}
fs.writeFileSync(new URL('../docs/grid-records.js', import.meta.url),
  '// Rekordy počítače na mřížce 1/64 kostky (stejná pravidla jako hráč). Generuje solver/gridcheck.mjs.\n' +
  'window.GRID_RECORDS = ' + JSON.stringify(out) + ';\n');
