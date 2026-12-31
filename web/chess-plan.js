// Pick-and-place planning for the chess mode. Pure maths, no drawing. Needs Kin (kin.js). mm and degrees.
// A piece stays upright only if it is put down at the same tool pitch and roll it was picked at. When the two
// squares share no reachable pitch, the arm sets the piece on a free spot in between and grips it again.
(function (root, K) {
  const R = Math.PI / 180, TOP = 8; // height of the board's surface above the table
  // Side profiles [radius, height] for a 25 mm square; everything scales with the square.
  const base = [[0, 0], [8.6, 0], [8.6, 2], [7.4, 3], [7.6, 4.2], [6, 5.6]];
  const PROF = {
    p: [...base, [3.6, 8], [2.9, 13], [4.6, 14.6], [3, 15.8], [4.2, 17.6], [4.7, 20], [4.2, 22.4], [2.4, 24.3], [0, 25]],
    r: [...base, [4.9, 8], [4.4, 17], [6, 19], [6.2, 20.5], [6.2, 27], [4.2, 27], [4.2, 24.5], [0, 24.5]],
    n: [...base, [5.6, 7], [6, 8.2], [0, 8.2]],
    b: [...base, [3.9, 8], [3, 19], [5.3, 20.6], [3.3, 22], [4.4, 25], [4.8, 27.5], [3.9, 31.5], [1.6, 34.6], [1.6, 35.4], [0, 37]],
    q: [...base, [4.4, 8], [3.3, 24], [5.8, 26], [3.8, 27.6], [4.2, 31], [6.2, 38], [4.6, 38.6], [2, 40.4], [0, 42.5]],
    k: [...base, [4.6, 8], [3.6, 26], [6, 28], [4, 29.6], [4.4, 33], [5.9, 39], [3, 41], [0, 41.6]] };
  const HT = { p: 25, r: 27, n: 32, b: 37, q: 42.5, k: 48 };
  const GRIP = { p: 13.5, r: 15, n: 15, b: 20, q: 26, k: 28 }; // height of the finger tips on the piece
  function radius(t, z) { // widest half-width at height z
    if (z < 0 || z > HT[t]) return 0;
    if (t === 'n' && z > 8) return 6.6; if (t === 'k' && z > 41) return 2.6;
    const P = PROF[t]; let r = 0;
    for (let i = 1; i < P.length; i++) { const [a, y] = P[i - 1], [b, w] = P[i]; if (w > y && z >= y && z <= w) r = Math.max(r, a + (b - a) * (z - y) / (w - y)); }
    return r;
  }
  const gap = (t, k) => { let r = 0; for (let z = GRIP[t]; z <= GRIP[t] + 9; z += 1) r = Math.max(r, radius(t, z)); return 2 * r * k; };

  function setup(D0, C) { // C = {s: square, x0: near edge of the board, H: stand under the arm}
    const D = { ...D0, d1: D0.d1 + C.H }, s = C.s, k = s / 25, spots = {}, lift = z => TOP + 48 * k + z + 6;
    for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) spots['abcdefgh'[f] + (r + 1)] = [C.x0 + (r + .5) * s, (3.5 - f) * s];
    // side strips for captured pieces and re-gripping: w = left strip, b = right strip
    for (const [c, y] of [['w', 1], ['b', -1]]) for (let i = 0; i < 16; i++) spots[c + 'x' + i] = [C.x0 + (i % 8 + .5) * s, y * (4 * s + 8 + (i < 8 ? .5 : 1.5) * s)];
    const solve = (r, z, phi, t1, roll) => {
      if (r <= 0) return null;
      for (const q of K.ik(D, [r * Math.cos(t1 * R), r * Math.sin(t1 * R), z], phi, roll).slice(0, 2)) if (q[2] <= 1e-6 && Math.abs(K.wrap(q[0] - t1)) < 1e-6 && !K.check(D, q)) return q;
      return null;
    };
    const near = (r, z, phi) => { // reachable pitch closest to phi
      const ok = p => solve(r, z, p, 0, 0);
      if (ok(phi)) return phi;
      for (let d = 1; d < 100; d++) for (const g of [1, -1]) if (ok(phi + g * d)) { let a = phi + g * d, b = a - g; for (let i = 0; i < 12; i++) { const m = (a + b) / 2; ok(m) ? a = m : b = m; } return a; }
      return null;
    };
    const cache = {};
    function pitches(id, t) {
      const key = id + t; if (cache[key]) return cache[key];
      const [x, y] = spots[id], r = Math.hypot(x, y), z = TOP + GRIP[t] * k, out = [];
      if (near(r, lift(GRIP[t] * k), -75) != null) for (let p = -135; p <= -30; p += 3) if (solve(r, z, p, 0, 0) && solve(r, z + 8, p, 0, 0)) out.push(p);
      return cache[key] = out;
    }
    // Smallest distance from the open fingers to any other piece, at a spot. occ: {spot: type}
    function clearance(id, t, phi, roll, occ, skip) {
      const [x, y] = spots[id], t1 = Math.atan2(y, x), g = (gap(t, k) + 4) / 2, c = Math.cos(phi * R), s1 = Math.sin(phi * R), cr = Math.cos(roll * R), sr = Math.sin(roll * R);
      const X = [c * Math.cos(t1), c * Math.sin(t1), s1], Y0 = [-Math.sin(t1), Math.cos(t1), 0], Z0 = [-s1 * Math.cos(t1), -s1 * Math.sin(t1), c];
      const Y = Y0.map((v, i) => v * cr + Z0[i] * sr), Z = Z0.map((v, i) => v * cr - Y0[i] * sr);
      const pts = []; for (const [b, i, o] of [[0, 0, 11.4], [4, 0, 16.4], [15, 5, 16.4], [31, 4, 16.6], [52, 6, 24]]) for (const l of [i, (i + o) / 2, o]) for (const m of [1, -1]) for (const h of [0, 5]) pts.push([-b, m * (g + l), h]);
      for (const b of [70, 92]) for (const l of [-51, -30, -11]) pts.push([-b, l, -38]);
      const tip = [x, y, GRIP[t] * k]; let best = 60;
      const nb = Object.keys(occ).filter(o => o !== id && o !== skip && Math.hypot(spots[o][0] - x, spots[o][1] - y) < 95);
      for (const [a, b, h] of pts) { const p = tip.map((v, i) => v + X[i] * a + Y[i] * b + Z[i] * h); if (p[2] < 0) return -9;
        for (const o of nb) { const T = occ[o]; if (p[2] > HT[T] * k) continue; best = Math.min(best, Math.hypot(p[0] - spots[o][0], p[1] - spots[o][1]) - radius(T, p[2] / k) * k); } }
      return best;
    }
    let ban = {}; // hops whose motion turned out blocked in the current plan
    function hop(a, b, t, occ) { // best shared pitch and roll for one carry
      const B = pitches(b, t), both = pitches(a, t).filter(p => B.includes(p)); let best = null;
      for (const phi of both) if (!ban[a + b + phi]) for (let roll = -90; roll <= 90; roll += 7.5) {
        const c = Math.min(clearance(a, t, phi, roll, occ, a), clearance(b, t, phi, roll, occ, a)), score = Math.min(c, 4) - Math.abs(roll) / 400 - Math.abs(phi + 80) / 400;
        if (!best || score > best.score) best = { a, b, phi, roll, c, score };
      }
      return best;
    }
    // Chain of carries from a to b, as few as possible
    function route(a, b, t, occ) {
      const d = hop(a, b, t, occ); if (d && d.c > 0) return [d];
      const share = (p, q) => { const Q = pitches(q, t); return pitches(p, t).some(v => Q.includes(v)); };
      const len = (p, q) => Math.hypot(spots[p][0] - spots[q][0], spots[p][1] - spots[q][1]);
      const free = Object.keys(spots).filter(o => o !== b && !occ[o] && pitches(o, t).length);
      let best = d && { hops: [d], c: d.c };
      const mids = free.filter(m => share(a, m) && share(m, b)).sort((p, q) => len(a, p) + len(p, b) - len(a, q) - len(q, b)).slice(0, 14);
      for (const m of mids) { const u = hop(a, m, t, occ), v = hop(m, b, t, occ); if (!u || !v) continue; const c = Math.min(u.c, v.c); if (!best || c > best.c) best = { hops: [u, v], c }; if (c > .5) break; }
      if (!best) { const A = free.filter(m => share(a, m)), Z = free.filter(m => share(m, b)), L = [];
        for (const m of A) for (const n of Z) if (m !== n && share(m, n)) L.push([m, n, len(a, m) + len(m, n) + len(n, b)]);
        L.sort((p, q) => p[2] - q[2]);
        for (const [m, n] of L.slice(0, 8)) { const h = [hop(a, m, t, occ), hop(m, n, t, occ), hop(n, b, t, occ)]; if (h.includes(null)) continue; const c = Math.min(...h.map(v => v.c)); if (!best || c > best.c) best = { hops: h, c }; if (c > .5) break; } }
      if (!best) { // extreme corners: breadth-first over the free spots
        const from = { [a]: null }, Q = [a];
        while (Q.length && !(b in from)) { const m = Q.shift(); for (const n of [b, ...free]) if (!(n in from) && share(m, n)) { from[n] = m; Q.push(n); } }
        if (b in from) { const h = []; for (let n = b; from[n]; n = from[n]) h.unshift(hop(from[n], n, t, occ)); if (!h.includes(null)) best = { hops: h }; }
      }
      return best && best.hops;
    }
    // Straight move in (angle, radius, height) with the pitch held wherever it can be
    function leg(q0, to, from) {
      const f = K.fk(D, q0), A = from || { t1: q0[0], r: f.r, z: f.tip[2], phi: f.phi, roll: q0[4] }, qs = [q0], n = 48; let prev = q0;
      for (let i = 1; i <= n; i++) { const m = e => A[e] + (to[e] - A[e]) * i / n, r = m('r'), z = m('z'), p = near(r, z, m('phi')); if (p == null) return null;
        const q = solve(r, z, p, m('t1'), m('roll')); if (!q) return null; if (K.dist(q, prev) > 15) { // fast but continuous near full stretch: accept only if the halfway pose lies in between
          const h = e => A[e] + (to[e] - A[e]) * (i - .5) / n, u = near(h('r'), h('z'), h('phi')), w = u != null && solve(h('r'), h('z'), u, h('t1'), h('roll'));
          if (!w || K.dist(q, prev) > 30 || K.dist(w, prev) > .8 * K.dist(q, prev) + 2) return null; }
        qs.push(q); prev = q; }
      return qs;
    }
    // Full program for a list of jobs [{a, b, t}]. occ is the board before the first job.
    function program(q, jobs, occ0) {
      ban = {}; let p; // when a carry can't be moved through, plan again without it
      for (let i = 0; i < 12; i++) { p = attempt(q, jobs, occ0); if (!p.hop) return p; ban[p.hop.a + p.hop.b + p.hop.phi] = 1; }
      return p;
    }
    function attempt(q, jobs, occ0) {
      const occ = { ...occ0 }, segs = [], home = q; let open = 30, moves = 0, worst = 60;
      const go = (qs, x = {}) => { if (!qs) return false; segs.push({ qs, g0: open, g1: open, ...x }); q = qs[qs.length - 1]; return true; };
      const hand = (g, x) => { segs.push({ qs: [q, q], g0: open, g1: g, wait: .35, ...x }); open = g; };
      for (const [n, { a, b, t }] of jobs.entries()) {
        const hops = route(a, b, t, occ); if (!hops) return { bad: pitches(a, t).length ? b : a };
        moves += hops.length; const zg = TOP + GRIP[t] * k, zl = lift(GRIP[t] * k), w = gap(t, k);
        for (const [hi, h] of hops.entries()) {
          worst = Math.min(worst, h.c);
          const P = id => { const [x, y] = spots[id]; return { t1: Math.atan2(y, x) / R, r: Math.hypot(x, y), phi: h.phi, roll: h.roll }; }, A = P(h.a), B = P(h.b), tag = { job: n, hop: hi, hops: hops.length };
          const ok = go(leg(q, { ...A, z: zl }), { ...tag, step: 'go', g1: w + 4 }); open = w + 4;
          if (!ok || !go(leg(q, { ...A, z: zg }), { ...tag, step: 'down' })) return { bad: h.a, hop: h };
          hand(w, { ...tag, step: 'grab', grab: h.a });
          if (!go(leg(q, { ...A, z: zg + 8 }), { ...tag, step: 'lift' }) || !go(leg(q, { ...A, z: zl }), { ...tag, step: 'lift' }) || !go(leg(q, { ...B, z: zl }), { ...tag, step: 'carry' }) || !go(leg(q, { ...B, z: zg + 8 }), { ...tag, step: 'place' }) || !go(leg(q, { ...B, z: zg }), { ...tag, step: 'place' })) return { bad: h.b, hop: h };
          hand(w + 4, { ...tag, step: 'drop', drop: h.b });
          if (!go(leg(q, { ...B, z: zl }), { ...tag, step: 'up' })) return { bad: h.b, hop: h };
          delete occ[h.a]; occ[h.b] = t;
        }
      }
      const n = 48; go(Array.from({ length: n + 1 }, (_, i) => q.map((v, j) => v + (HOME[j] - v) * i / n)), { step: 'home', g1: 30 });
      return { segs, moves, worst };
    }
    const HOME = [0, 110, -70, -70, 0];
    const reach = () => Object.keys(spots).filter(i => i[1] !== 'x' && ['p', 'k'].some(t => !pitches(i, t).length));
    return { D, spots, k, program, route, pitches, reach, clearance, HOME };
  }
  // Seconds for a segment (eased at both ends): joint speed limit v, and never under 0.6 s so short lifts do not jolt the arm
  const time = (g, v) => { if (g.wait) return g.wait; let p = 0; for (let i = 1; i < g.qs.length; i++) p = Math.max(p, K.dist(g.qs[i], g.qs[i - 1])); return Math.max(.6, p * (g.qs.length - 1) * 1.875 / v); };
  const pose = (g, u) => { const e = u ** 3 * (10 - 15 * u + 6 * u * u), x = e * (g.qs.length - 1), i = Math.min(g.qs.length - 2, Math.floor(x)); return g.qs[i].map((v, j) => v + (g.qs[i + 1][j] - v) * (x - i)); };
  const API = { setup, time, pose, PROF, HT, GRIP, TOP, gap };
  if (typeof module !== 'undefined') module.exports = API; else root.ChessPlan = API;
})(this, typeof require !== 'undefined' ? require('./kin.js') : this.Kin);
