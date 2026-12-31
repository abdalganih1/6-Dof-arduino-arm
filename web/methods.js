// Ways to solve IK for the arm's side plane, to compare them in the lessons. Target = tip position (r, z) only.
// q = [θ2, θ3, θ4] in degrees. The simulator itself uses only the closed-form solver in kin.js.
(function (root) {
  const K = typeof module !== 'undefined' ? require('./kin.js') : root.Kin, R = Math.PI / 180;
  const LO = K.LO.slice(1, 4), HI = K.HI.slice(1, 4), clamp = q => q.map((v, i) => Math.max(LO[i], Math.min(HI[i], v)));
  const len = D => [D.a2, D.a3, D.L], full = q => [0, ...q, 0];
  function joints(D, q) { let a = 0, p = [0, D.d1]; const out = [p]; len(D).forEach((l, i) => { a += q[i] * R; p = [p[0] + l * Math.cos(a), p[1] + l * Math.sin(a)]; out.push(p); }); return out; }
  const err = (D, q, t) => { const p = joints(D, q)[3]; return Math.hypot(t[0] - p[0], t[1] - p[1]); };
  // Column j: how the tip moves (mm per radian) when joint j turns
  const jac = (D, q) => { const P = joints(D, q), t = P[3]; return P.slice(0, 3).map(p => [-(t[1] - p[1]), t[0] - p[0]]); };
  // Smallest singular value: tip speed (mm per radian) in the arm's weakest direction
  function weakest(J) { const [a, b, c] = gram(J), m = (a + c) / 2; return Math.sqrt(Math.max(0, m - Math.hypot((a - c) / 2, b))); }
  const gram = J => J.reduce((s, [x, z]) => [s[0] + x * x, s[1] + x * z, s[2] + z * z], [0, 0, 0]);
  const delta = (D, q, t, max) => { const p = joints(D, q)[3], e = [t[0] - p[0], t[1] - p[1]], n = Math.hypot(...e), k = n > max ? max / n : 1; return [e[0] * k, e[1] * k]; };
  const back = (J, f) => J.map(([x, z]) => (x * f[0] + z * f[1]) / R);
  const add = (q, d) => clamp(q.map((v, i) => v + d[i]));

  const step = {
    // Jacobian transpose = gradient descent on the squared distance
    jt(D, q, t) { const J = jac(D, q), e = delta(D, q, t, 1e9), [a, b, c] = gram(J), g = [a * e[0] + b * e[1], b * e[0] + c * e[1]], n = g[0] ** 2 + g[1] ** 2; if (n < 1e-9) return q; const k = (e[0] * g[0] + e[1] * g[1]) / n; return add(q, back(J, [e[0] * k, e[1] * k])); },
    jp(D, q, t) { return solve(D, q, t, 0); },
    dls(D, q, t) { return solve(D, q, t, 25); },
    // Cyclic coordinate descent: from the wrist to the shoulder, turn each joint so the tip points at the target
    ccd(D, q, t) { q = [...q]; for (let j = 2; j >= 0; j--) { const P = joints(D, q), o = P[j], p = P[3]; q[j] += K.wrap((Math.atan2(t[1] - o[1], t[0] - o[0]) - Math.atan2(p[1] - o[1], p[0] - o[0])) / R); q = clamp(q); } return q; },
    // FABRIK: slide the joints along straight lines, back from the target then forward from the shoulder
    fab(D, q, t) {
      const P = joints(D, q), l = len(D), S = P[0], pull = (a, b, d) => { const n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9; return [a[0] + (b[0] - a[0]) * d / n, a[1] + (b[1] - a[1]) * d / n]; };
      P[3] = t; for (let i = 2; i >= 0; i--) P[i] = pull(P[i + 1], P[i], l[i]);
      P[0] = S; for (let i = 0; i < 3; i++) P[i + 1] = pull(P[i], P[i + 1], l[i]);
      let a = 0; return clamp(l.map((_, i) => { const b = Math.atan2(P[i + 1][1] - P[i][1], P[i + 1][0] - P[i][0]) / R, v = K.wrap(b - a); a = b; return i === 0 && v < -90 ? v + 360 : v; }));
    }
  };
  function solve(D, q, t, lam) { const J = jac(D, q), e = delta(D, q, t, 40); let [a, b, c] = gram(J); a += lam * lam; c += lam * lam; const d = a * c - b * b; if (Math.abs(d) < 1e-6) return q; return add(q, back(J, [(c * e[0] - b * e[1]) / d, (a * e[1] - b * e[0]) / d])); }

  // One-shot methods
  function exact(D, q, t) { let best = null; for (let f = -180; f < 180; f += 5) for (const s of K.ik(D, [t[0], 0, t[1]], f)) { if (Math.abs(s[0]) > 1 || K.check(D, s)) continue; const c = K.dist(s, full(q)); if (!best || c < best[0]) best = [c, s]; } return best && best[1].slice(1, 4); }
  let tab, key;
  function table(D) { const k = JSON.stringify(D); if (key !== k) { key = k; tab = []; for (let a = 0; a <= 180; a += 10) for (let b = -90; b <= 90; b += 10) for (let c = -90; c <= 90; c += 10) { const q = [a, b, c]; if (!K.check(D, full(q))) tab.push([q, joints(D, q)[3]]); } } return tab; }
  function lookup(D, q, t) { let b = null, m = 1e9; for (const [s, p] of table(D)) { const d = Math.hypot(p[0] - t[0], p[1] - t[1]); if (d < m) { m = d; b = s; } } return b; }
  const once = { exact, lookup };

  function run(m, D, q, t, tol = 0.5, max = 100) {
    if (once[m]) { const s = once[m](D, q, t); return { q: s, n: 1, err: s ? err(D, s, t) : Infinity }; }
    let n = 0; while (n < max && err(D, q, t) > tol) { q = step[m](D, q, t); n++; } return { q, n, err: err(D, q, t) };
  }
  // Same random reachable targets for every method
  function bench(D, q0, count) {
    const T = []; while (T.length < count) { const q = LO.map(l => l + Math.random() * 180), p = joints(D, q)[3]; if (p[0] > 20 && !K.check(D, full(q))) T.push(p); }
    table(D); const now = () => performance.now();
    return ['exact', 'jt', 'jp', 'dls', 'ccd', 'fab', 'lookup'].map(m => {
      const s = now(), out = T.map(t => run(m, D, q0, t)), us = (now() - s) * 1000 / count, hit = out.filter(o => o.err <= 0.5 + 1e-9), n = hit.map(o => o.n).sort((a, b) => a - b);
      return { m, us, reach: hit.length / count, safe: hit.filter(o => !K.check(D, full(o.q))).length / count, n: n.length ? n[n.length >> 1] : 0, miss: out.reduce((a, o) => a + (o.q ? o.err : 0), 0) / count };
    });
  }
  const M = { joints, jac, weakest, step, once, run, bench, err, full, table };
  if (typeof module !== 'undefined') module.exports = M; else root.Methods = M;
})(this);
