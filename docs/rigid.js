/* Rigid – malý 2D engine tuhých kvádrů pro animaci pádu v Převisu.
 * Port algoritmu Box2D-Lite (Erin Catto, 2006, licence zlib): srážka dvou otočených kvádrů
 * metodou separující osy + ořezání dopadající hrany, řešič sekvenčních impulzů
 * s akumulací, warm startingem (párování kontaktů podle hran) a Coulombovým třením.
 * Jednotky: délka kostky = 1, y míří nahoru. Funguje v prohlížeči i v node (globalThis.Rigid).
 */
(function (root) {
  'use strict';

  // ---------- vektory a matice 2×2 ----------
  function v(x, y) { return { x: x, y: y }; }
  function add(a, b) { return v(a.x + b.x, a.y + b.y); }
  function sub(a, b) { return v(a.x - b.x, a.y - b.y); }
  function mul(s, a) { return v(s * a.x, s * a.y); }
  function dot(a, b) { return a.x * b.x + a.y * b.y; }
  function crossVV(a, b) { return a.x * b.y - a.y * b.x; }
  function crossVS(a, s) { return v(s * a.y, -s * a.x); }
  function crossSV(s, a) { return v(-s * a.y, s * a.x); }
  function vabs(a) { return v(Math.abs(a.x), Math.abs(a.y)); }
  function neg(a) { return v(-a.x, -a.y); }

  function rot(angle) { var c = Math.cos(angle), s = Math.sin(angle); return { c1: v(c, s), c2: v(-s, c) }; }
  function mv(m, a) { return v(m.c1.x * a.x + m.c2.x * a.y, m.c1.y * a.x + m.c2.y * a.y); }
  function mT(m) { return { c1: v(m.c1.x, m.c2.x), c2: v(m.c1.y, m.c2.y) }; }
  function mm(a, b) { return { c1: mv(a, b.c1), c2: mv(a, b.c2) }; }
  function mabs(m) { return { c1: vabs(m.c1), c2: vabs(m.c2) }; }

  // ---------- tělesa ----------
  var nextId = 1;
  function Body(w, h, mass, friction) {
    this.id = nextId++;
    this.pos = v(0, 0); this.rot = 0; this.vel = v(0, 0); this.w = 0;
    this.size = v(w, h); this.friction = friction == null ? 0.5 : friction;
    if (mass < Infinity) {
      this.mass = mass; this.invMass = 1 / mass;
      this.I = mass * (w * w + h * h) / 12; this.invI = 1 / this.I;
    } else { this.mass = Infinity; this.invMass = 0; this.I = Infinity; this.invI = 0; }
  }

  // ---------- srážka dvou kvádrů (Box2D-Lite Collide) ----------
  var NO_EDGE = 0, EDGE1 = 1, EDGE2 = 2, EDGE3 = 3, EDGE4 = 4;
  function fp() { return { i1: 0, o1: 0, i2: 0, o2: 0 }; }
  function fpKey(f) { return f.i1 | (f.o1 << 4) | (f.i2 << 8) | (f.o2 << 12); }
  function cv(p, f) { return { v: p, fp: { i1: f.i1, o1: f.o1, i2: f.i2, o2: f.o2 } }; }

  function clipSegmentToLine(vIn, normal, offset, clipEdge) {
    var out = [];
    var d0 = dot(normal, vIn[0].v) - offset, d1 = dot(normal, vIn[1].v) - offset;
    if (d0 <= 0) out.push(cv(vIn[0].v, vIn[0].fp));
    if (d1 <= 0) out.push(cv(vIn[1].v, vIn[1].fp));
    if (d0 * d1 < 0) {
      var t = d0 / (d0 - d1), p = add(vIn[0].v, mul(t, sub(vIn[1].v, vIn[0].v))), c;
      if (d0 > 0) { c = cv(p, vIn[0].fp); c.fp.i1 = clipEdge; c.fp.i2 = NO_EDGE; }
      else { c = cv(p, vIn[1].fp); c.fp.o1 = clipEdge; c.fp.o2 = NO_EDGE; }
      out.push(c);
    }
    return out;
  }

  function incidentEdge(h, pos, R, normal) {
    var n = neg(mv(mT(R), normal)), na = vabs(n), c0 = { v: null, fp: fp() }, c1 = { v: null, fp: fp() };
    if (na.x > na.y) {
      if (n.x > 0) { c0.v = v(h.x, -h.y); c0.fp.i2 = EDGE3; c0.fp.o2 = EDGE4; c1.v = v(h.x, h.y); c1.fp.i2 = EDGE4; c1.fp.o2 = EDGE1; }
      else { c0.v = v(-h.x, h.y); c0.fp.i2 = EDGE1; c0.fp.o2 = EDGE2; c1.v = v(-h.x, -h.y); c1.fp.i2 = EDGE2; c1.fp.o2 = EDGE3; }
    } else {
      if (n.y > 0) { c0.v = v(h.x, h.y); c0.fp.i2 = EDGE4; c0.fp.o2 = EDGE1; c1.v = v(-h.x, h.y); c1.fp.i2 = EDGE1; c1.fp.o2 = EDGE2; }
      else { c0.v = v(-h.x, -h.y); c0.fp.i2 = EDGE2; c0.fp.o2 = EDGE3; c1.v = v(h.x, -h.y); c1.fp.i2 = EDGE3; c1.fp.o2 = EDGE4; }
    }
    c0.v = add(pos, mv(R, c0.v)); c1.v = add(pos, mv(R, c1.v));
    return [c0, c1];
  }

  function collide(A, B) {
    var hA = mul(0.5, A.size), hB = mul(0.5, B.size), pA = A.pos, pB = B.pos;
    var RA = rot(A.rot), RB = rot(B.rot), RAT = mT(RA), RBT = mT(RB);
    var dp = sub(pB, pA), dA = mv(RAT, dp), dB = mv(RBT, dp);
    var C = mm(RAT, RB), absC = mabs(C), absCT = mT(absC);
    var faceA = sub(sub(vabs(dA), hA), mv(absC, hB));
    if (faceA.x > 0 || faceA.y > 0) return [];
    var faceB = sub(sub(vabs(dB), mv(absCT, hA)), hB);
    if (faceB.x > 0 || faceB.y > 0) return [];

    var axis = 0, sep = faceA.x, normal = dA.x > 0 ? RA.c1 : neg(RA.c1);
    var relTol = 0.95, absTol = 0.01;
    if (faceA.y > relTol * sep + absTol * hA.y) { axis = 1; sep = faceA.y; normal = dA.y > 0 ? RA.c2 : neg(RA.c2); }
    if (faceB.x > relTol * sep + absTol * hB.x) { axis = 2; sep = faceB.x; normal = dB.x > 0 ? RB.c1 : neg(RB.c1); }
    if (faceB.y > relTol * sep + absTol * hB.y) { axis = 3; sep = faceB.y; normal = dB.y > 0 ? RB.c2 : neg(RB.c2); }

    var front, side, negSide, posSide, negEdge, posEdge, frontN, sideN, inc;
    if (axis === 0) { frontN = normal; front = dot(pA, frontN) + hA.x; sideN = RA.c2; side = dot(pA, sideN); negSide = -side + hA.y; posSide = side + hA.y; negEdge = EDGE3; posEdge = EDGE1; inc = incidentEdge(hB, pB, RB, frontN); }
    else if (axis === 1) { frontN = normal; front = dot(pA, frontN) + hA.y; sideN = RA.c1; side = dot(pA, sideN); negSide = -side + hA.x; posSide = side + hA.x; negEdge = EDGE2; posEdge = EDGE4; inc = incidentEdge(hB, pB, RB, frontN); }
    else if (axis === 2) { frontN = neg(normal); front = dot(pB, frontN) + hB.x; sideN = RB.c2; side = dot(pB, sideN); negSide = -side + hB.y; posSide = side + hB.y; negEdge = EDGE3; posEdge = EDGE1; inc = incidentEdge(hA, pA, RA, frontN); }
    else { frontN = neg(normal); front = dot(pB, frontN) + hB.y; sideN = RB.c1; side = dot(pB, sideN); negSide = -side + hB.x; posSide = side + hB.x; negEdge = EDGE2; posEdge = EDGE4; inc = incidentEdge(hA, pA, RA, frontN); }

    var cp1 = clipSegmentToLine(inc, neg(sideN), negSide, negEdge);
    if (cp1.length < 2) return [];
    var cp2 = clipSegmentToLine(cp1, sideN, posSide, posEdge);
    if (cp2.length < 2) return [];
    var out = [];
    for (var i = 0; i < 2; i++) {
      var s = dot(frontN, cp2[i].v) - front;
      if (s <= 0) {
        var f = cp2[i].fp;
        if (axis >= 2) f = { i1: f.i2, o1: f.o2, i2: f.i1, o2: f.o1 };
        out.push({ sep: s, normal: normal, pos: sub(cp2[i].v, mul(s, frontN)), key: fpKey(f), Pn: 0, Pt: 0 });
      }
    }
    return out;
  }

  // ---------- svět ----------
  function World(gravity, iterations) {
    this.g = gravity; this.iter = iterations || 20; this.bodies = []; this.arb = new Map();
  }
  World.prototype.add = function (b) { this.bodies.push(b); return b; };

  World.prototype.broadPhase = function () {
    var bs = this.bodies, seen = new Set();
    for (var i = 0; i < bs.length; i++) for (var j = i + 1; j < bs.length; j++) {
      var a = bs[i], b = bs[j];
      if (a.invMass === 0 && b.invMass === 0) continue;
      if (a.id > b.id) { var t = a; a = b; b = t; }
      var key = a.id + ':' + b.id, cs = collide(a, b);
      if (!cs.length) { this.arb.delete(key); continue; }
      seen.add(key);
      var old = this.arb.get(key);
      if (old) { // warm starting: převezmi impulzy kontaktů se stejnými hranami
        cs.forEach(function (c) {
          for (var k = 0; k < old.cs.length; k++) if (old.cs[k].key === c.key) { c.Pn = old.cs[k].Pn; c.Pt = old.cs[k].Pt; break; }
        });
        old.cs = cs;
      } else this.arb.set(key, { a: a, b: b, cs: cs, mu: Math.sqrt(a.friction * b.friction) });
    }
  };

  function preStep(r, invDt) {
    var a = r.a, b = r.b;
    r.cs.forEach(function (c) {
      var r1 = sub(c.pos, a.pos), r2 = sub(c.pos, b.pos);
      var rn1 = dot(r1, c.normal), rn2 = dot(r2, c.normal);
      var kN = a.invMass + b.invMass + a.invI * (dot(r1, r1) - rn1 * rn1) + b.invI * (dot(r2, r2) - rn2 * rn2);
      c.mN = 1 / kN;
      var t = crossVS(c.normal, 1), rt1 = dot(r1, t), rt2 = dot(r2, t);
      var kT = a.invMass + b.invMass + a.invI * (dot(r1, r1) - rt1 * rt1) + b.invI * (dot(r2, r2) - rt2 * rt2);
      c.mT = 1 / kT;
      c.bias = -0.2 * invDt * Math.min(0, c.sep + 0.005);
      var P = add(mul(c.Pn, c.normal), mul(c.Pt, t));
      a.vel = sub(a.vel, mul(a.invMass, P)); a.w -= a.invI * crossVV(r1, P);
      b.vel = add(b.vel, mul(b.invMass, P)); b.w += b.invI * crossVV(r2, P);
    });
  }

  function applyImpulse(r) {
    var a = r.a, b = r.b;
    r.cs.forEach(function (c) {
      var r1 = sub(c.pos, a.pos), r2 = sub(c.pos, b.pos);
      var dv = sub(add(b.vel, crossSV(b.w, r2)), add(a.vel, crossSV(a.w, r1)));
      var vn = dot(dv, c.normal), dPn = c.mN * (-vn + c.bias), Pn0 = c.Pn;
      c.Pn = Math.max(Pn0 + dPn, 0); dPn = c.Pn - Pn0;
      var P = mul(dPn, c.normal);
      a.vel = sub(a.vel, mul(a.invMass, P)); a.w -= a.invI * crossVV(r1, P);
      b.vel = add(b.vel, mul(b.invMass, P)); b.w += b.invI * crossVV(r2, P);

      dv = sub(add(b.vel, crossSV(b.w, r2)), add(a.vel, crossSV(a.w, r1)));
      var t = crossVS(c.normal, 1), vt = dot(dv, t), dPt = c.mT * (-vt);
      var maxPt = r.mu * c.Pn, Pt0 = c.Pt;
      c.Pt = Math.max(-maxPt, Math.min(maxPt, Pt0 + dPt)); dPt = c.Pt - Pt0;
      P = mul(dPt, t);
      a.vel = sub(a.vel, mul(a.invMass, P)); a.w -= a.invI * crossVV(r1, P);
      b.vel = add(b.vel, mul(b.invMass, P)); b.w += b.invI * crossVV(r2, P);
    });
  }

  World.prototype.step = function (dt) {
    var invDt = dt > 0 ? 1 / dt : 0, self = this;
    this.broadPhase();
    this.bodies.forEach(function (b) { if (b.invMass) b.vel = add(b.vel, mul(dt, self.g)); });
    this.arb.forEach(function (r) { preStep(r, invDt); });
    for (var i = 0; i < this.iter; i++) this.arb.forEach(applyImpulse);
    this.bodies.forEach(function (b) {
      if (!b.invMass) return;
      b.pos = add(b.pos, mul(dt, b.vel)); b.rot += dt * b.w;
    });
  };

  // ---------- scéna Převisu ----------
  // bricks: [{x, level}] (levý okraj, patro ≥ 1); stůl je x ≤ 0 s horní plochou y = 0.
  // Vrací svět a pole těles ve stejném pořadí jako bricks.
  function scene(bricks, opts) {
    opts = opts || {};
    var BH = opts.brickHeight || 0.35, mu = opts.friction == null ? 0.5 : opts.friction;
    var w = new World(v(0, -(opts.g || 25)), opts.iterations || 30);
    var table = w.add(new Body(20, 10, Infinity, mu)); table.pos = v(-10, -5);
    if (opts.rightWall != null) { var rw = w.add(new Body(4, 10, Infinity, mu)); rw.pos = v(opts.rightWall + 2, -5 + (opts.rightWallTop || 0)); }
    var bodies = bricks.map(function (b) {
      var body = w.add(new Body(1, BH, 1, mu));
      body.pos = v(b.x + 0.5, (b.level - 0.5) * BH);
      return body;
    });
    return { world: w, bodies: bodies };
  }

  var API = { World: World, Body: Body, collide: collide, scene: scene, vec: v };
  root.Rigid = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
