// Křížová kontrola: stohy ze solveru (Python LP) musí projít JS simplexem ze hry.
import fs from 'node:fs';
globalThis.window = globalThis;
const load = f => (0, eval)(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
load('../docs/physics.js'); load('../docs/records.js');
const P = globalThis.Previs, R = globalThis.RECORDS;
let bad = 0;
for (const k of Object.keys(R)) {
  const r = R[k], s = r.stack.map(b => ({ x: b.x, level: b.level, l: b.level }));
  const ok = P.isStable(s), oh = P.overhang(s);
  // posuň nejvzdálenější kostku o 0,01 ven — rekord má být "na hraně"
  const i = s.reduce((m, b, j) => (b.x > s[m].x ? j : m), 0);
  const pushed = s.map((b, j) => j === i ? { ...b, x: b.x + 0.01 } : b);
  const tight = !P.isStable(pushed);
  if (!ok) bad++;
  console.log(`n=${k.padStart(2)} JS stabilní=${ok} převis=${oh.toFixed(6)} (records ${r.best.toFixed(6)}) +0.01 padá=${tight}`);
}
console.log(bad ? `CHYBA: ${bad} nesouhlasí` : 'Shoda Python ↔ JS.');
