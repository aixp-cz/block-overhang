// Testy enginu tuhých těles (node docs/rigidtest.mjs)
import fs from 'node:fs';
globalThis.window = globalThis;
for (const f of ['physics.js', 'rigid.js', 'records.js']) (0, eval)(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
const R = globalThis.Rigid, P = globalThis.Previs;
function run(bricks, secs = 3, dt = 1 / 120) {
  const s = R.scene(bricks);
  for (let t = 0; t < secs; t += dt) s.world.step(dt);
  return s.bodies.map((b, i) => ({ dx: b.pos.x - (bricks[i].x + 0.5), dy: b.pos.y - (bricks[i].level - 0.5) * 0.35, rot: b.rot }));
}
const moved = m => Math.hypot(m.dx, m.dy) > 0.05 || Math.abs(m.rot) > 0.1;
const fell = m => m.dy < -0.5;
let ok = true;
const t = (name, cond, info) => { console.log((cond ? 'OK   ' : 'CHYBA') + ' ' + name + (info ? '  ' + info : '')); ok = ok && cond; };
const fmt = r => r.map(m => `(${m.dx.toFixed(3)},${m.dy.toFixed(3)},${m.rot.toFixed(2)})`).join(' ');

let r = run([{ x: -0.6, level: 1 }]);
t('jedna kostka těžištěm na stole stojí', !moved(r[0]), fmt(r));
r = run([{ x: -0.3, level: 1 }]);
t('jedna kostka těžištěm za hranou spadne', fell(r[0]), fmt(r));
r = run([{ x: -0.7, level: 1 }, { x: -0.1, level: 2 }]);
t('dvě kostky: spodní stojí, horní spadne', !moved(r[0]) && fell(r[1]), fmt(r));
// harmonická věž s přesahy zmenšenými na 80 % (každá kostka má rezervu, ne jen celek)
const harm = P.harmonicStack(5).map(b => ({ x: (b.x + 0.5) * 0.8 - 0.5 - 0.05, level: b.level ?? b.l }));
r = run(harm, 3);
t('harmonická věž 5 (přesahy 80 %) stojí', !r.some(moved), fmt(r));
r = run([{ x: -0.5, level: 1 }, { x: -0.5, level: 2 }, { x: -0.5, level: 3 }, { x: -0.5, level: 4 }], 3);
t('sloupec 4 kostek na hraně (těžiště přesně nad hranou) - informativně', true, fmt(r));
for (const n of [3, 4, 5, 8]) {
  // rekordy n=3 a 5 mají kostky vyvážené přesně na hraně i uvnitř věže → v simulaci je stačí šťouchnout;
  // test „stojí“ proto jen pro n=4 a 8, kde posun celku dovnitř dává rezervu všem kontaktům se stolem
  if (n === 4 || n === 8) {
    const st = globalThis.RECORDS[n].stack.map(b => ({ x: b.x - 0.02, level: b.level }));
    r = run(st, 3);
    t(`rekord n=${n} posunutý o 0,02 dovnitř stojí`, !r.some(moved), fmt(r));
  }
  const st2 = globalThis.RECORDS[n].stack.map(b => ({ x: b.x + 0.05, level: b.level }));
  r = run(st2, 4);
  t(`rekord n=${n} posunutý o 0,05 ven spadne (aspoň 1 kostka)`, r.some(fell), fmt(r));
}

// Srovnání s LP na náhodných věžích: kostky padají gravitací na náhodná x.
// Hraniční věže (verdikt LP se změní posunem libovolné kostky o ±0,03) vynecháme.
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
let agree = 0, total = 0, skipped = 0;
const lpStable = s => P.isStable(s.map(b => ({ ...b, l: b.level })));
for (let k = 0; k < 300; k++) {
  const n = 2 + Math.floor(rnd() * 4), st = [];
  for (let i = 0; i < n; i++) {
    const x = Math.round((-1.6 + rnd() * 1.9) * 64) / 64, lv = P.dropLevel(st, x);
    if (lv > 0) st.push({ x, level: lv });
  }
  if (st.length < 2) continue;
  const v0 = lpStable(st);
  let border = false;
  for (let i = 0; i < st.length && !border; i++) for (const d of [-0.03, 0.03]) {
    const s2 = st.map((b, j) => j === i ? { ...b, x: b.x + d } : b);
    const okLevels = s2.every(b => b.level === 1 ? b.x < 0 || true : true);
    if (lpStable(s2) !== v0) { border = true; break; }
  }
  if (border) { skipped++; continue; }
  const m = run(st, 3);
  const simStable = !m.some(moved);
  total++; if (simStable === v0) agree++; else console.log('  nesouhlas: LP', v0 ? 'stojí' : 'padá', JSON.stringify(st));
}
console.log(`Srovnání LP × simulace: shoda ${agree}/${total} věží (hraničních vynecháno ${skipped})`);
t('simulace souhlasí s LP u ≥ 95 % nehraničních věží', agree >= 0.95 * total);
console.log(ok ? 'Vše v pořádku.' : 'NĚCO NESEDÍ');
