/* Převis – fyzika (stejný model jako offline řešič).
 * Funguje jako <script> v prohlížeči i v node (require). Vystavuje globalThis.Previs.
 * Kostka: délka 1, váha 1. Kostka = {x: levý okraj, level: 1..}. Stůl existuje jen pro x <= 0.
 */
(function (root) {
  'use strict';
  var EPS = 1e-6;

  // ---------- jednoduchý dvoufázový simplex (jen fáze 1) ----------
  // Je soustava A·v = b, v >= 0 řešitelná? A je pole řádků.
  function feasible(A, b, nvars) {
    var m = A.length, n = nvars;
    if (m === 0) return true;
    var N = n + m, i, j;
    var T = [];
    for (i = 0; i < m; i++) {
      var row = new Array(N + 1).fill(0);
      var s = b[i] < 0 ? -1 : 1;
      for (j = 0; j < n; j++) row[j] = s * A[i][j];
      row[n + i] = 1;
      row[N] = s * b[i];
      T.push(row);
    }
    var z = new Array(N + 1).fill(0);
    for (j = 0; j < n; j++) { var c = 0; for (i = 0; i < m; i++) c -= T[i][j]; z[j] = c; }
    var rhs = 0; for (i = 0; i < m; i++) rhs -= T[i][N];
    z[N] = rhs;
    T.push(z);
    var basis = []; for (i = 0; i < m; i++) basis.push(n + i);

    for (var iter = 0; iter < 10000; iter++) {
      var enter = -1;
      for (j = 0; j < N; j++) { if (T[m][j] < -1e-10) { enter = j; break; } } // Blandovo pravidlo
      if (enter < 0) break;
      var leave = -1, best = Infinity;
      for (i = 0; i < m; i++) {
        if (T[i][enter] > 1e-10) {
          var r = T[i][N] / T[i][enter];
          if (r < best - 1e-12 || (Math.abs(r - best) <= 1e-12 && basis[i] < basis[leave])) { best = r; leave = i; }
        }
      }
      if (leave < 0) break; // neomezené – nenastane
      var pv = T[leave][enter];
      for (j = 0; j <= N; j++) T[leave][j] /= pv;
      for (i = 0; i <= m; i++) {
        if (i === leave) continue;
        var f = T[i][enter];
        if (f !== 0) for (j = 0; j <= N; j++) T[i][j] -= f * T[leave][j];
      }
      basis[leave] = enter;
    }
    return -T[m][N] <= 1e-7;
  }

  // ---------- kontakty a stabilita ----------
  function contacts(bricks) {
    var list = [], i, k;
    for (i = 0; i < bricks.length; i++) {
      var u = bricks[i];
      if (u.level === 1) {
        var hi = Math.min(u.x + 1, 0);
        if (hi - u.x > EPS) list.push({ up: i, down: -1, p1: u.x, p2: hi });
      }
      for (k = 0; k < bricks.length; k++) {
        var d = bricks[k];
        if (d.level === u.level - 1) {
          var lo = Math.max(u.x, d.x), h2 = Math.min(u.x, d.x) + 1;
          if (h2 - lo > EPS) list.push({ up: i, down: k, p1: lo, p2: h2 });
        }
      }
    }
    return list;
  }

  function overlapsSameLevel(bricks) {
    for (var i = 0; i < bricks.length; i++)
      for (var k = i + 1; k < bricks.length; k++)
        if (bricks[i].level === bricks[k].level &&
            Math.min(bricks[i].x, bricks[k].x) + 1 - Math.max(bricks[i].x, bricks[k].x) > EPS) return true;
    return false;
  }

  function isStable(bricks) {
    var n = bricks.length;
    if (n === 0) return true;
    if (overlapsSameLevel(bricks)) return false;
    var cs = contacts(bricks);
    var nv = cs.length * 2;
    var A = [], b = [], i, c;
    for (i = 0; i < 2 * n; i++) A.push(new Array(nv).fill(0));
    for (i = 0; i < n; i++) { b.push(1); b.push(bricks[i].x + 0.5); }
    for (c = 0; c < cs.length; c++) {
      var ct = cs[c], ps = [ct.p1, ct.p2];
      for (var e = 0; e < 2; e++) {
        var v = 2 * c + e;
        A[2 * ct.up][v] += 1;
        A[2 * ct.up + 1][v] += ps[e];
        if (ct.down >= 0) {
          A[2 * ct.down][v] -= 1;
          A[2 * ct.down + 1][v] -= ps[e];
        }
      }
    }
    return feasible(A, b, nv);
  }

  function overhang(bricks) {
    var m = 0, any = false;
    for (var i = 0; i < bricks.length; i++) { var r = bricks[i].x + 1; if (!any || r > m) { m = r; any = true; } }
    return any ? m : 0;
  }

  // Úroveň, na kterou kostka v x dopadne mezi `others` (pole {x, level}); -1 = spadne do propasti.
  function dropLevel(others, x) {
    var base = x < -EPS ? 0 : -1;
    for (var i = 0; i < others.length; i++) {
      var o = others[i];
      if (Math.min(o.x, x) + 1 - Math.max(o.x, x) > EPS && o.level > base) base = o.level;
    }
    return base < 0 ? -1 : base + 1;
  }

  function harmonic(n) { var s = 0; for (var k = 1; k <= n; k++) s += 1 / k; return s / 2; }

  // Harmonická věž n kostek (nejnižší první).
  function harmonicStack(n) {
    var res = [], right = 0, k;
    var rights = [];
    for (k = n; k >= 1; k--) { right += 1 / (2 * k); rights.push(right); } // zdola nahoru
    for (var i = 0; i < n; i++) res.push({ x: rights[i] - 1, level: i + 1 });
    return res;
  }

  // ---------- samotest ----------
  function selfTest() {
    var out = [], ok = true;
    function t(name, cond) { out.push((cond ? 'OK   ' : 'CHYBA ') + name); if (!cond) ok = false; }
    t('jedna kostka x=-0.5 stabilní', isStable([{ x: -0.5, level: 1 }]));
    t('jedna kostka x=-0.49 padá', !isStable([{ x: -0.49, level: 1 }]));
    var h3 = harmonicStack(3);
    t('harmonická věž 3: přesah = 11/12', Math.abs(overhang(h3) - 11 / 12) < 1e-12);
    t('harmonická věž 3 stabilní', isStable(h3));
    var p3 = h3.map(function (b) { return { x: b.x, level: b.level }; }); p3[2].x += 0.01;
    t('harmonická věž 3, horní +0.01 padá', !isStable(p3));
    var h2 = harmonicStack(2);
    t('harmonická věž 2 stabilní (3/4)', isStable(h2) && Math.abs(overhang(h2) - 0.75) < 1e-12);
    var h8 = harmonicStack(8);
    t('harmonická věž 8 stabilní', isStable(h8));
    var p8 = h8.map(function (b) { return { x: b.x, level: b.level }; }); p8[7].x += 0.01;
    t('harmonická věž 8, horní +0.01 padá', !isStable(p8));
    t('kostka x=0.2 na stole padá', !isStable([{ x: 0.2, level: 1 }]));
    t('kostka ve vzduchu (úroveň 2 bez podpory) padá', !isStable([{ x: -0.5, level: 1 }, { x: 3, level: 2 }]));
    t('dropLevel: nad stolem 1, v propasti -1',
      dropLevel([], -0.5) === 1 && dropLevel([], 0.3) === -1);
    t('dropLevel: na horní kostku',
      dropLevel([{ x: -0.5, level: 1 }, { x: -0.5, level: 2 }], -0.2) === 3);
    return { ok: ok, lines: out };
  }

  var API = {
    isStable: isStable, overhang: overhang, dropLevel: dropLevel, harmonic: harmonic,
    harmonicStack: harmonicStack, contacts: contacts, selfTest: selfTest, EPS: EPS
  };
  root.Previs = API;
  root['Převis'] = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
