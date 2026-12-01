/* Převis – hra. Potřebuje physics.js (globalThis.Previs) a volitelně records.js (window.RECORDS). */
(function () {
  'use strict';
  var P = globalThis.Previs;
  var W = 1000, H = 640, L = 100, BH = 35, X0 = 560, GY = 390, TRAY_TOP = 500;
  var COLORS = ['#e53935', '#1e88e5', '#fdd835', '#43a047', '#fb8c00', '#8e24aa', '#00acc1', '#ec407a'];
  var DARK = { '#e53935': '#a31515', '#1e88e5': '#0b5aa8', '#fdd835': '#c7a600', '#43a047': '#26742a',
    '#fb8c00': '#b25f00', '#8e24aa': '#5e1175', '#00acc1': '#007a8a', '#ec407a': '#ad1457' };
  var REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var STORE_KEY = 'previs.best.v1';

  var canvas = document.getElementById('c');
  var ctx = canvas.getContext('2d');
  var $ = function (id) { return document.getElementById(id); };
  var elMsg = $('msg'), elBubble = $('bubble'), elMascot = $('mascot');
  var btnGo = $('go'), btnRetry = $('retry'), btnNext = $('next'), btnHint = $('hint');

  var n = 4, bricks = [], sel = null, drag = null, phase = 'build';
  var snapshot = null, sprites = [], sim = null, simAcc = 0, simRest = 0, confetti = [], showHint = false, shake = 0, phaseT = 0;
  var attempts = {}, best = loadBest();

  // ---------- pomocné ----------
  function fmt(v, d) { return v.toFixed(d).replace('.', ','); }
  function snap(x) { return Math.round(x * 64) / 64; }
  function loadBest() { try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch (e) { return {}; } }
  function saveBest() { try { localStorage.setItem(STORE_KEY, JSON.stringify(best)); } catch (e) { /* nic */ } }
  function rec(k) { var R = (window.GRID_RECORDS && window.GRID_RECORDS[k]) || (window.RECORDS && window.RECORDS[k]); return R && typeof R.best === 'number' ? R : null; }
  function placed() { return bricks.filter(function (b) { return b.placed && b !== (drag && drag.b); }); }
  function toPhys(list) { return list.map(function (b) { return { x: b.x, level: b.level }; }); }
  function curOverhang() { return P.overhang(placed()); }
  function say(t) { elMsg.textContent = t; }

  // ---------- zvuk ----------
  var actx = null, soundOn = true;
  function audio() {
    if (!soundOn) return null;
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      return actx;
    } catch (e) { return null; }
  }
  function beep(freq, dur, type, delay, vol) {
    var a = audio(); if (!a) return;
    var t = a.currentTime + (delay || 0);
    var o = a.createOscillator(), g = a.createGain();
    o.type = type || 'square'; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol || 0.08, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  function sndClick() { beep(520, 0.07, 'square', 0, 0.05); }
  function sndWin() { [523, 659, 784, 1047, 1319].forEach(function (f, i) { beep(f, 0.22, 'square', i * 0.11, 0.08); }); }
  function sndFail() { [330, 262, 196, 130].forEach(function (f, i) { beep(f, 0.25, 'sawtooth', i * 0.14, 0.07); }); }
  function sndSplat() { beep(90, 0.18, 'triangle', 0, 0.12); }

  // ---------- maskot ----------
  function mood(m, text) {
    elMascot.setAttribute('class', 'mascot ' + m);
    if (text) elBubble.textContent = text;
  }

  // ---------- úrovně ----------
  function medalOf(o, k) {
    var R = rec(k), h = P.harmonic(k);
    if (R && o >= R.best - 1e-3) return 'gold';
    if (o >= h - 1 / 64) return 'silver'; // harmonická věž neleží na mřížce 1/64
    if (o >= 0.5) return 'bronze';
    return '';
  }
  var MEDAL_CZ = { gold: 'zlato', silver: 'stříbro', bronze: 'bronz', '': '' };
  function buildLevelButtons() {
    var nav = $('levels'); nav.innerHTML = '';
    for (var k = 2; k <= 8; k++) (function (k) {
      var b = document.createElement('button');
      b.className = 'lvl' + (k === n ? ' on' : '');
      var m = best[k] ? best[k].m : '';
      b.setAttribute('data-medal', m);
      b.innerHTML = k + '<small>' + (m ? MEDAL_CZ[m] : (k < 5 ? 'kostky' : 'kostek')) + '</small>';
      b.setAttribute('aria-label', k + (k < 5 ? ' kostky' : ' kostek') + (m ? ', medaile ' + MEDAL_CZ[m] : ''));
      b.onclick = function () { setLevel(k); };
      nav.appendChild(b);
    })(k);
  }
  function setLevel(k) {
    n = k; bricks = [];
    for (var i = 0; i < n; i++) bricks.push({ id: i, color: COLORS[i % COLORS.length], x: 0, level: 0, placed: false });
    sel = null; drag = null; phase = 'build'; sprites = []; sim = null; confetti = []; showHint = false; snapshot = null;
    buildLevelButtons();
    var R = rec(n);
    $('lg-r').hidden = !R;
    say('Máš ' + n + (n < 5 ? ' kostky' : ' kostek') + '. Táhni je z krabice na útes a vystrč je nad propast.');
    refreshUI();
    mood('normal', 'Zvládneš to!');
  }

  function refreshUI() {
    var inBuild = phase === 'build' || phase === 'success';
    btnGo.hidden = !(inBuild);
    btnRetry.hidden = phase !== 'failed';
    btnNext.hidden = !(phase === 'success' && n < 8);
    $('clear').hidden = phase === 'falling';
    var R = rec(n);
    btnHint.hidden = !(R && R.stack && R.stack.length && (attempts[n] || 0) >= 3);
    btnHint.textContent = showHint ? 'Skrýt nápovědu' : 'Nápověda';
  }

  function updateMood() {
    if (phase !== 'build') return;
    var o = curOverhang(), R = rec(n), target = R ? R.best : P.harmonic(n);
    if (o > 0.5 && o >= target * 0.9) mood('worried', 'Ouha! Jsme moc u kraje...');
    else if (o > 0.5) mood('normal', 'Hezky to roste!');
    else mood('normal', 'Vystrč kostky nad propast.');
  }

  // ---------- skládání ----------
  function settle() {
    var list = bricks.filter(function (b) { return b.placed && b !== (drag && drag.b); });
    list.sort(function (a, b) { return a.level - b.level || a.x - b.x; });
    var done = [], fell = 0;
    list.forEach(function (b) {
      var lv = P.dropLevel(done, b.x);
      if (lv < 0) { b.placed = false; fell++; } else { b.level = lv; done.push(b); }
    });
    return fell;
  }
  function slotPos(b) {
    var pitch = 116, start = (W - n * pitch) / 2 + (pitch - L) / 2;
    return { x: start + b.id * pitch, y: TRAY_TOP + (H - TRAY_TOP) / 2 - BH / 2 + 8 };
  }
  function brickPos(b) {
    if (drag && drag.b === b) return { x: drag.px - drag.ox, y: drag.py - drag.oy };
    if (b.placed) return { x: X0 + b.x * L, y: GY - b.level * BH };
    return slotPos(b);
  }

  // Kostka spuštěná v řadě `row`: padá dolů, dokud ji něco nepodepře.
  // null = v řadě koliduje s jinou kostkou; -1 = spadla do propasti.
  function landLevel(others, x, row) {
    var E = P.EPS, ov = function (o) { return Math.min(o.x, x) + 1 - Math.max(o.x, x) > E; };
    if (others.some(function (o) { return o.level === row && ov(o); })) return null;
    for (var lv = row; lv >= 1; lv--) {
      if (lv === 1) return x < -E ? 1 : -1;
      if (others.some(function (o) { return o.level === lv - 1 && ov(o); })) return lv;
    }
    return -1;
  }

  function ovl(a, b) { return Math.min(a.x, b.x) + 1 - Math.max(a.x, b.x) > P.EPS; }
  // Kostky, které leží na `base` (přímo i přes další kostky). Posouvají se s ní.
  function carriedBy(base) {
    var set = [base], grew = true;
    while (grew) {
      grew = false;
      bricks.forEach(function (o) {
        if (!o.placed || set.indexOf(o) >= 0) return;
        if (set.some(function (s) { return o.level === s.level + 1 && ovl(o, s); })) { set.push(o); grew = true; }
      });
    }
    return set.slice(1).map(function (o) { return { b: o, dx: o.x - base.x, dl: o.level - base.level }; });
  }
  // Vejde se náklad, když základní kostka skončí na (x, lv)? others = kostky mimo skupinu.
  function cargoFits(others, carry, x, lv) {
    return carry.every(function (c) {
      var t = { x: x + c.dx, level: lv + c.dl };
      return !others.some(function (o) { return o.level === t.level && ovl(o, t); });
    });
  }

  function nudge(d) {
    if (phase === 'falling' || phase === 'failed') return;
    if (!sel || !sel.placed) { say('Nejdřív klepni na kostku na útesu, kterou chceš posunout.'); return; }
    var nx = snap(sel.x + d);
    var carry = carriedBy(sel), group = [sel].concat(carry.map(function (c) { return c.b; }));
    var others = bricks.filter(function (b) { return b.placed && group.indexOf(b) < 0; });
    var lv = landLevel(others, nx, sel.level); // posun zůstává ve své řadě
    if (lv === null || (lv > 0 && !cargoFits(others, carry, nx, lv))) { say('Tam už leží jiná kostka.'); return; }
    if (lv < 0) { say('Tam už by kostka spadla do propasti.'); return; }
    if (phase === 'success') { phase = 'build'; refreshUI(); }
    sel.x = nx; sel.level = lv;
    carry.forEach(function (c) { c.b.x = nx + c.dx; c.b.level = lv + c.dl; }); // náklad jede s ní
    settle(); sndClick(); afterChange();
  }
  function afterChange() { updateMood(); }

  // ---------- ukazatel ----------
  function pt(e) {
    var r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
  }
  function hit(p) {
    var list = bricks.filter(function (b) { return b.placed; }).sort(function (a, b) { return b.level - a.level; });
    var i, q;
    for (i = 0; i < list.length; i++) {
      q = brickPos(list[i]);
      if (p.x >= q.x && p.x <= q.x + L && p.y >= q.y - 6 && p.y <= q.y + BH) return list[i];
    }
    for (i = 0; i < bricks.length; i++) {
      if (bricks[i].placed) continue;
      q = brickPos(bricks[i]);
      if (p.x >= q.x && p.x <= q.x + L && p.y >= q.y - 6 && p.y <= q.y + BH) return bricks[i];
    }
    return null;
  }
  canvas.addEventListener('pointerdown', function (e) {
    if (phase === 'falling' || phase === 'failed') return;
    audio();
    var p = pt(e), b = hit(p);
    if (!b) { return; }
    if (phase === 'success') { phase = 'build'; refreshUI(); }
    var q = brickPos(b);
    drag = { b: b, ox: p.x - q.x, oy: p.y - q.y, px: p.x, py: p.y, prev: null, wasPlaced: b.placed };
    drag.carry = b.placed ? carriedBy(b) : [];
    drag.orig = [b].concat(drag.carry.map(function (c) { return c.b; })).map(function (o) { return { b: o, x: o.x, level: o.level, placed: o.placed }; });
    if (b.placed) { drag.fromLevel = b.level; b.placed = false; }
    drag.carry.forEach(function (c) { c.b.placed = false; c.b.carried = true; });
    sel = b; // vybraná kostka
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = 'grabbing';
    updatePreview(); e.preventDefault();
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!drag) return;
    var p = pt(e); drag.px = p.x; drag.py = p.y; updatePreview();
  });
  function updatePreview() {
    var d = drag;
    var left = d.px - d.ox, top = d.py - d.oy;
    var centerY = top + BH / 2;
    if (centerY > TRAY_TOP - 12) { d.prev = null; return; }
    var x = snap((left - X0) / L);
    var others = bricks.filter(function (b) { return b.placed && b !== d.b && !b.carried; });
    // řada podle výšky kurzoru (spodní hrana kostky); nad nejvyšší kostku nemá smysl jít výš
    var maxL = 0; others.forEach(function (b) { if (b.level > maxL) maxL = b.level; });
    var row = Math.max(1, Math.min(maxL + 1, Math.round((GY - (top + BH)) / BH) + 1));
    var lv = landLevel(others, x, row);
    if (lv === null) lv = P.dropLevel(others, x); // řada je obsazená → spadne shora na vršek
    d.prev = { x: x, level: lv, blocked: lv > 0 && !cargoFits(others, d.carry, x, lv) };
  }
  function endDrag(e) {
    if (!drag) return;
    var d = drag, b = d.b; drag = null; canvas.style.cursor = 'grab';
    d.carry.forEach(function (c) { c.b.carried = false; });
    if (d.prev && d.prev.blocked) { // náklad by narazil → všechno zpátky
      d.orig.forEach(function (o) { o.b.x = o.x; o.b.level = o.level; o.b.placed = o.placed; });
      say('Tam se věž nevejde, narazila by do jiné kostky.'); afterChange(); refreshUI(); return;
    }
    if (d.prev && d.prev.level > 0) {
      b.x = d.prev.x; b.level = d.prev.level; b.placed = true; sel = b;
      d.carry.forEach(function (c) { c.b.x = b.x + c.dx; c.b.level = b.level + c.dl; c.b.placed = true; });
      var fell = settle();
      sndClick();
      if (fell) say('Něco se ze spodu uvolnilo a spadlo do krabice.');
      else say('Držíš to rukama, nic nespadne. Až budeš chtít, stiskni PUSTIT!');
    } else {
      b.placed = false;
      // základ jde do krabice / do propasti: náklad zůstane, kde byl, a spadne gravitací
      d.carry.forEach(function (c) { var o = d.orig.filter(function (q) { return q.b === c.b; })[0]; c.b.x = o.x; c.b.level = o.level; c.b.placed = true; });
      if (d.carry.length) settle();
      if (d.prev && d.prev.level < 0) say('Plop! Ta kostka by spadla do propasti. Vrací se do krabice.');
    }
    afterChange(); refreshUI();
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  window.addEventListener('keydown', function (e) {
    var d = e.shiftKey ? 0.0625 : 0.015625;
    if (e.key === 'ArrowLeft') { nudge(-d); e.preventDefault(); }
    else if (e.key === 'ArrowRight') { nudge(d); e.preventDefault(); }
  });
  ['n-ll', 'n-l', 'n-r', 'n-rr'].forEach(function (id) {
    var el = $(id), d = parseFloat(el.getAttribute('data-d')), t1 = null, t2 = null;
    function stop() { clearTimeout(t1); clearInterval(t2); }
    el.addEventListener('pointerdown', function (e) {
      e.preventDefault(); nudge(d); stop();
      t1 = setTimeout(function () { t2 = setInterval(function () { nudge(d); }, 70); }, 400);
    });
    ['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach(function (ev) { el.addEventListener(ev, stop); });
    el.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { nudge(d); e.preventDefault(); } });
  });

  // ---------- tlačítka ----------
  btnGo.onclick = function () {
    audio();
    if (phase === 'falling' || phase === 'failed') return;
    var pl = placed();
    if (!pl.length) { say('Nejdřív polož aspoň jednu kostku na útes!'); return; }
    snapshot = bricks.map(function (b) { return { id: b.id, x: b.x, level: b.level, placed: b.placed }; });
    var stable = P.isStable(toPhys(pl)), o = P.overhang(pl);
    attempts[n] = (attempts[n] || 0);
    if (stable) onStable(o, pl.length); else { attempts[n]++; onUnstable(); }
    refreshUI();
  };
  function onStable(o, cnt) {
    phase = 'success'; sndWin(); burst();
    var m = medalOf(o, n), R = rec(n);
    if (m !== 'gold') attempts[n]++;
    var txt = 'Drží to! Převis: ' + fmt(o, 2) + ' kostky. Kdyby měla kostka 10 cm, je to ' + fmt(o * 10, 1) + ' cm.';
    if (cnt < n) txt += ' A to jsi ani nepoužil všechny kostky!';
    var bm = '';
    if (m === 'gold') bm = R && o > R.best + 1e-3 ? ' Porazil jsi počítač!' : ' Vyrovnal jsi počítač!';
    else if (m === 'silver') bm = ' Stříbro! Jsi stejně dobrý jako harmonická věž.';
    else if (m === 'bronze') bm = ' Bronz! Zkus to dotáhnout dál.';
    else txt += ' Zkus vystrčit kostky aspoň o půl kostky.';
    say(txt + bm);
    mood('happy', m === 'gold' ? 'Wow! Jsi mistr!' : 'Hurá, drží to!');
    var old = best[n];
    if (!old || o > old.o + 1e-9) {
      best[n] = { o: o, m: m || (old ? old.m : '') };
    } else if (m && rank(m) > rank(old.m)) best[n].m = m;
    saveBest(); buildLevelButtons();
  }
  function rank(m) { return { '': 0, bronze: 1, silver: 2, gold: 3 }[m] || 0; }
  var FUNNY = ['Bum! Spadlo to jako domeček z karet.', 'Žbluňk! Kostky letí do propasti.',
    'Jejda! Tohle gravitace nepustila.', 'Úúúps! Příště o kousek míň.'];
  function onUnstable() {
    sndFail();
    say(FUNNY[Math.floor(Math.random() * FUNNY.length)]);
    mood('worried', 'Ajaj... zkus to jinak.');
    // Verdikt dal lineární program; pád samotný počítá engine tuhých těles (rigid.js),
    // takže spadne jen to, co opravdu přepadne, a kostky se kloní přes hrany a narážejí do sebe.
    var pl = placed();
    sim = globalThis.Rigid.scene(pl.map(function (b) { return { x: b.x, level: b.level }; }),
      { brickHeight: BH / L, g: 25, friction: 0.5, rightWall: (W - 30 - X0) / L, rightWallTop: -0.55 });
    sim.colors = pl.map(function (b) { return b.color; });
    simAcc = 0; simRest = 0; phaseT = 0;
    if (REDUCED) { for (var i = 0; i < 600; i++) sim.world.step(1 / 120); phase = 'failed'; refreshUI(); return; }
    phase = 'falling'; shake = 0.25;
  }
  btnRetry.onclick = function () {
    if (!snapshot) return;
    snapshot.forEach(function (s) { var b = bricks[s.id]; b.x = s.x; b.level = s.level; b.placed = s.placed; });
    phase = 'build'; sprites = []; sim = null; sel = null;
    say('Zkus to znovu. Nech si ty kostky o kousek víc na stole.');
    mood('normal', 'Znovu to zkusíme!'); refreshUI(); afterChange();
  };
  btnNext.onclick = function () { if (n < 8) setLevel(n + 1); };
  btnHint.onclick = function () { showHint = !showHint; refreshUI(); if (showHint) say('Průhledná věž ukazuje, jak to dokázal počítač. Zkus ji napodobit!'); };
  $('clear').onclick = function () {
    if (phase === 'falling') return;
    bricks.forEach(function (b) { b.placed = false; }); sel = null; phase = 'build'; sprites = []; sim = null;
    say('Všechny kostky jsou v krabici. Stavíme znovu!'); mood('normal', 'Znovu od začátku!'); refreshUI();
  };
  $('sound').onclick = function () {
    soundOn = !soundOn; this.textContent = 'Zvuk: ' + (soundOn ? 'ZAP' : 'VYP'); this.setAttribute('aria-pressed', soundOn);
  };

  // ---------- konfety ----------
  function burst() {
    confetti = [];
    for (var i = 0; i < 140; i++) confetti.push({
      x: 300 + Math.random() * 400, y: 40, vx: (Math.random() - 0.5) * 700, vy: -200 - Math.random() * 500,
      a: Math.random() * 6, va: (Math.random() - 0.5) * 12, c: COLORS[i % COLORS.length], life: 2.5 + Math.random() });
  }

  // ---------- kreslení ----------
  function rr(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function drawBrick(x, y, color, alpha, outlineOnly) {
    ctx.save(); ctx.globalAlpha = alpha == null ? 1 : alpha;
    var dk = DARK[color] || '#333';
    if (!outlineOnly) {
      // hladký natřený dřevěný hranol: bez výstupků, aby nesváděl k představě „zacvaknutí“
      ctx.fillStyle = color; rr(x, y, L, BH, 3); ctx.fill();
      ctx.save(); rr(x, y, L, BH, 3); ctx.clip();
      ctx.strokeStyle = 'rgba(0,0,0,.10)'; ctx.lineWidth = 1.5; // léta dřeva
      for (var g = 0; g < 3; g++) {
        var gy = y + 9 + g * 8;
        ctx.beginPath(); ctx.moveTo(x, gy);
        ctx.bezierCurveTo(x + L * 0.3, gy - 3 + g, x + L * 0.6, gy + 3 - g, x + L, gy - 1); ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = 'rgba(255,255,255,.28)'; rr(x + 3, y + 3, L - 6, 7, 3); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.18)'; rr(x + 3, y + BH - 8, L - 6, 5, 2); ctx.fill();
    }
    ctx.lineWidth = 3; ctx.strokeStyle = outlineOnly ? color : dk; rr(x, y, L, BH, 3); ctx.stroke();
    ctx.restore();
  }
  function drawBackground(t) {
    var g = ctx.createLinearGradient(0, 0, 0, GY);
    g.addColorStop(0, '#6fd0ff'); g.addColorStop(1, '#e6f8ff');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    [[120, 70, 1], [520, 50, 1.3], [840, 100, 0.9]].forEach(function (c) {
      var cx = ((c[0] + t * 6 * c[2]) % (W + 200)) - 100;
      ctx.beginPath(); ctx.ellipse(cx, c[1], 60 * c[2], 22 * c[2], 0, 0, 7); ctx.ellipse(cx + 30, c[1] - 14, 36 * c[2], 20 * c[2], 0, 0, 7);
      ctx.ellipse(cx - 34, c[1] - 6, 34 * c[2], 18 * c[2], 0, 0, 7); ctx.fill();
    });
    // propast
    var gc = ctx.createLinearGradient(0, GY, 0, H);
    gc.addColorStop(0, '#a58ad6'); gc.addColorStop(0.5, '#4b3a8a'); gc.addColorStop(1, '#150d33');
    ctx.fillStyle = gc; ctx.fillRect(X0, GY, W - X0, H - GY);
    ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.ellipse(780, 560, 200, 22, 0, 0, 7); ctx.fill();
    // pravá skála
    ctx.fillStyle = '#7a5a45'; ctx.beginPath(); ctx.moveTo(W, 250); ctx.lineTo(960, 290); ctx.lineTo(975, 360);
    ctx.lineTo(950, 450); ctx.lineTo(968, H); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5f9e3f'; ctx.beginPath(); ctx.moveTo(W, 242); ctx.lineTo(950, 284); ctx.lineTo(962, 300); ctx.lineTo(W, 268); ctx.fill();
    // útes
    ctx.fillStyle = '#8d6e52'; ctx.beginPath(); ctx.moveTo(0, GY); ctx.lineTo(X0, GY); ctx.lineTo(X0 - 6, GY + 60);
    ctx.lineTo(X0 + 8, GY + 130); ctx.lineTo(X0 - 8, GY + 200); ctx.lineTo(X0 + 4, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.12)';
    for (var i = 0; i < 6; i++) { rr(30 + i * 85 + (i % 2) * 20, GY + 50 + (i % 3) * 45, 55, 16, 6); ctx.fill(); }
    ctx.fillStyle = '#54b13b'; ctx.beginPath(); ctx.moveTo(0, GY); ctx.lineTo(X0 + 6, GY); ctx.lineTo(X0 + 10, GY + 14);
    for (var k = X0; k > 0; k -= 28) ctx.quadraticCurveTo(k - 14, GY + 30, k - 28, GY + 16);
    ctx.lineTo(0, GY + 16); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7fd35c'; ctx.fillRect(0, GY, X0 + 6, 5);
  }
  function drawTargets() {
    var items = [{ v: P.harmonic(n), c: '#1e88e5', t: 'Harmonická věž', y: 70 }];
    var R = rec(n);
    if (R) items.push({ v: R.best, c: '#f9a825', t: 'Rekord počítače', y: 110 });
    ctx.save(); ctx.font = '700 17px "Baloo 2", "Trebuchet MS", sans-serif'; ctx.textBaseline = 'middle';
    items.forEach(function (it) {
      var x = X0 + it.v * L;
      ctx.strokeStyle = it.c; ctx.lineWidth = 4; ctx.setLineDash([12, 9]);
      ctx.beginPath(); ctx.moveTo(x, it.y + 14); ctx.lineTo(x, H - 140); ctx.stroke(); ctx.setLineDash([]);
      var label = it.t + ' ' + fmt(it.v, 2);
      var w = ctx.measureText(label).width + 18;
      ctx.fillStyle = it.c; rr(x - 4, it.y - 13, w, 28, 10); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText(label, x + 5, it.y + 1);
    });
    ctx.restore();
  }
  function drawGhost() {
    var R = rec(n);
    if (!showHint || !R || !R.stack) return;
    R.stack.forEach(function (s, i) {
      var x = Array.isArray(s) ? s[0] : s.x, lv = Array.isArray(s) ? s[1] : (s.level || s.l || s.lvl || i + 1);
      var px = X0 + x * L, py = GY - lv * BH;
      ctx.save(); ctx.globalAlpha = 0.5; ctx.fillStyle = '#ffe082'; rr(px, py, L, BH, 5); ctx.fill(); ctx.restore();
      ctx.save(); ctx.setLineDash([6, 4]); ctx.lineWidth = 3; ctx.strokeStyle = '#e65100'; rr(px, py, L, BH, 5); ctx.stroke(); ctx.restore();
    });
  }
  function drawTray() {
    ctx.fillStyle = '#c28a4b'; rr(14, TRAY_TOP, W - 28, H - TRAY_TOP - 10, 18); ctx.fill();
    ctx.fillStyle = '#e2b273'; rr(24, TRAY_TOP + 10, W - 48, H - TRAY_TOP - 30, 12); ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#6d4520'; rr(14, TRAY_TOP, W - 28, H - TRAY_TOP - 10, 18); ctx.stroke();
    ctx.fillStyle = '#6d4520'; ctx.font = '700 16px "Baloo 2", sans-serif'; ctx.textBaseline = 'top';
    ctx.fillText('Krabice s kostkami', 36, TRAY_TOP + 12);
  }
  function glove(x, y, dir) {
    ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1);
    ctx.strokeStyle = '#3949ab'; ctx.lineWidth = 16; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-64, -120); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#263238'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, 0, 13, 15, 0, 0, 7); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(8, -12, 6, 8, 0.6, 0, 7); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  function drawHands() {
    var pl = placed(); if (!pl.length || phase !== 'build') return;
    var minx = Infinity, maxr = -Infinity, maxL = 0;
    pl.forEach(function (b) { minx = Math.min(minx, b.x); maxr = Math.max(maxr, b.x + 1); maxL = Math.max(maxL, b.level); });
    var y = GY - (maxL + 1) * BH / 2 - 8;
    glove(X0 + minx * L - 18, y, 1);
    glove(X0 + maxr * L + 18, y, -1);
    ctx.save(); ctx.font = '800 15px "Baloo 2", sans-serif'; ctx.fillStyle = '#283593'; ctx.textAlign = 'center';
    ctx.fillText('držíš to!', X0 + (minx + maxr) / 2 * L, GY - maxL * BH - 24);
    ctx.restore();
  }
  function drawHUD() {
    var o = curOverhang();
    var txt = 'Převis: ' + fmt(o, 2) + ' kostky ≈ ' + fmt(o * 10, 1) + ' cm';
    ctx.save(); ctx.font = '800 20px "Baloo 2", sans-serif'; ctx.textBaseline = 'middle';
    var w = ctx.measureText(txt).width + 24;
    ctx.fillStyle = 'rgba(255,255,255,.92)'; rr(14, 14, w, 38, 12); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = '#1b2a3a'; ctx.stroke();
    ctx.fillStyle = '#1b2a3a'; ctx.fillText(txt, 26, 34); ctx.restore();
    if (o > 0) { // zelená čára tvého převisu
      var x = X0 + o * L;
      ctx.strokeStyle = '#43a047'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x, GY - 9 * BH); ctx.lineTo(x, GY + 30); ctx.stroke();
    }
  }

  var last = performance.now(), T = 0;
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000); last = now; T += dt;
    update(dt); render(); requestAnimationFrame(frame);
  }
  function update(dt) {
    if (phase === 'falling') {
      phaseT += dt; shake = Math.max(0, shake - dt);
      // pevný krok 1/120 s (stabilní řešič), reálný čas jen rozhoduje, kolik kroků proběhne
      simAcc += dt;
      while (simAcc >= 1 / 120) { sim.world.step(1 / 120); simAcc -= 1 / 120; }
      var moving = sim.bodies.some(function (b) {
        return b.pos.y > -3 && (Math.hypot(b.vel.x, b.vel.y) > 0.02 || Math.abs(b.w) > 0.05);
      });
      simRest = moving ? 0 : simRest + dt;
      if ((phaseT > 0.8 && simRest > 0.4) || phaseT > 7) { phase = 'failed'; refreshUI(); }
    }
    confetti.forEach(function (c) { c.vy += 900 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.a += c.va * dt; c.life -= dt; });
    confetti = confetti.filter(function (c) { return c.life > 0 && c.y < H + 20; });
  }
  function render() {
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    drawBackground(T);
    drawTargets();
    drawGhost();
    var sx = shake > 0 ? Math.sin(T * 60) * 3 * shake * 2 : 0;
    ctx.save(); ctx.translate(sx, 0);
    if ((phase === 'falling' || phase === 'failed') && sim) {
      sim.bodies.forEach(function (b, i) {
        var cx = X0 + b.pos.x * L, cy = GY - b.pos.y * L;
        if (cy > H + 60) return;
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(-b.rot); ctx.translate(-L / 2, -BH / 2);
        drawBrick(0, 0, sim.colors[i]); ctx.restore();
      });
    } else if (phase !== 'failed') {
      {
        bricks.filter(function (b) { return b.placed; }).sort(function (a, b) { return a.level - b.level; })
          .forEach(function (b) { var q = brickPos(b); drawBrick(q.x, q.y, b.color); });
      }
    }
    ctx.restore();
    if (phase === 'build' || phase === 'success') drawHands();
    // vybraná kostka
    if (sel && sel.placed && !drag && (phase === 'build' || phase === 'success')) {
      var q0 = brickPos(sel); ctx.save(); ctx.setLineDash([6, 4]); ctx.lineWidth = 3; ctx.strokeStyle = '#fff';
      rr(q0.x - 3, q0.y - 3, L + 6, BH + 6, 7); ctx.stroke(); ctx.restore();
    }
    drawTray();
    if (phase !== 'falling' && phase !== 'failed') {
      bricks.filter(function (b) { return !b.placed && !b.carried && b !== (drag && drag.b); })
        .forEach(function (b) { var q = brickPos(b); drawBrick(q.x, q.y, b.color); });
    }
    if (drag) {
      var grp = [{ b: drag.b, dx: 0, dl: 0 }].concat(drag.carry);
      if (drag.prev && drag.prev.level > 0) {
        grp.forEach(function (c) {
          var gx = X0 + (drag.prev.x + c.dx) * L, gy = GY - (drag.prev.level + c.dl) * BH;
          drawBrick(gx, gy, drag.prev.blocked ? '#9e9e9e' : c.b.color, 0.45);
          drawBrick(gx, gy, drag.prev.blocked ? '#b71c1c' : c.b.color, 1, true);
        });
      }
      var q = brickPos(drag.b);
      grp.forEach(function (c) { drawBrick(q.x + c.dx * L, q.y - 4 - c.dl * BH, c.b.color, 0.95); });
      if (drag.prev && drag.prev.level < 0) {
        ctx.save(); ctx.font = '800 18px "Baloo 2", sans-serif'; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#b71c1c'; ctx.lineWidth = 5;
        ctx.strokeText('Tady by spadla!', q.x + 4, q.y - 18); ctx.fillText('Tady by spadla!', q.x + 4, q.y - 18); ctx.restore();
      }
    }
    if (phase !== 'falling' && phase !== 'failed') drawHUD();
    if (phase === 'success') {
      ctx.save(); ctx.font = '800 54px "Baloo 2", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 8; ctx.strokeStyle = '#1b2a3a';
      ctx.fillStyle = '#ffeb3b'; ctx.strokeText('DRŽÍ TO!', 280, 240); ctx.fillText('DRŽÍ TO!', 280, 240); ctx.restore();
    }
    confetti.forEach(function (c) {
      ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.a); ctx.fillStyle = c.c; ctx.fillRect(-5, -3, 10, 6); ctx.restore();
    });
  }

  function resize() {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = canvas.getBoundingClientRect().width || W;
    var s = Math.max(1, Math.min(2, dpr * w / W));
    canvas.width = Math.round(W * s); canvas.height = Math.round(H * s);
  }
  window.addEventListener('resize', resize);

  window.Previs.game = { setLevel: setLevel, state: function () { return { n: n, bricks: bricks, phase: phase }; } };
  resize(); setLevel(4); requestAnimationFrame(frame);
})();
