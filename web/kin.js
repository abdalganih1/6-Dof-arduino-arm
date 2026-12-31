// Kinematics of the 5-DOF arm. Lengths in mm, angles in degrees.
// q = [θ1 yaw, θ2 shoulder elevation, θ3 elbow, θ4 wrist pitch, θ5 roll]. Servo reading = q + OFF, 0..180.
// World: x forward, y left, z up, origin on the table under motor 1.
(function (root) {
  const R = Math.PI / 180, OFF = [90, 0, 90, 90, 90];
  const LO = OFF.map(o => -o), HI = OFF.map(o => 180 - o);
  const sin = a => Math.sin(a * R), cos = a => Math.cos(a * R);
  const wrap = a => ((a + 180) % 360 + 360) % 360 - 180;
  const DEF = { d1: 115, a1: 0, a2: 105, a3: 115, L: 173 };

  function dh(D) { return q => [
    [q[0], D.d1, D.a1, 90], [q[1], 0, D.a2, 0], [q[2], 0, D.a3, 0], [q[3] + 90, 0, 0, 90], [q[4], D.L, 0, 0]]; }
  const mul = (A, B) => A.map(r => B[0].map((_, j) => r.reduce((s, v, k) => s + v * B[k][j], 0)));
  const A = ([t, d, a, al]) => [
    [cos(t), -sin(t) * cos(al), sin(t) * sin(al), a * cos(t)],
    [sin(t), cos(t) * cos(al), -cos(t) * sin(al), a * sin(t)],
    [0, sin(al), cos(al), d], [0, 0, 0, 1]];
  // Forward kinematics as the product of the DH matrices
  const T05 = (D, q) => dh(D)(q).map(A).reduce(mul);

  // Forward kinematics, closed form: every joint position
  function fk(D, q) {
    const [t1, t2, t3, t4] = q, a = t2 + t3, phi = a + t4;
    const at = (r, z) => [r * cos(t1), r * sin(t1), z];
    const r2 = D.a1, r3 = r2 + D.a2 * cos(t2), r4 = r3 + D.a3 * cos(a), r = r4 + D.L * cos(phi);
    const z3 = D.d1 + D.a2 * sin(t2), z4 = z3 + D.a3 * sin(a), z = z4 + D.L * sin(phi);
    return { r, phi, rw: r4, zw: z4, shoulder: at(r2, D.d1), elbow: at(r3, z3), wrist: at(r4, z4), tip: at(r, z) };
  }

  // Inverse kinematics for a tip position and tool elevation phi (in the arm's plane): up to 4 solutions
  function ik(D, p, phi, roll = 0) {
    const out = [], rho = Math.hypot(p[0], p[1]), yaw = Math.atan2(p[1], p[0]) / R;
    for (const side of [1, -1]) {
      const r = side * rho, t1 = wrap(side > 0 ? yaw : yaw + 180);
      const rw = r - D.a1 - D.L * cos(phi), zw = p[2] - D.d1 - D.L * sin(phi);
      const c3 = (rw * rw + zw * zw - D.a2 ** 2 - D.a3 ** 2) / (2 * D.a2 * D.a3);
      if (Math.abs(c3) > 1 + 1e-9) continue;
      const m = Math.acos(Math.max(-1, Math.min(1, c3))) / R;
      for (const e of [1, -1]) {
        const t3 = e * m;
        let t2 = wrap((Math.atan2(zw, rw) - Math.atan2(D.a3 * sin(t3), D.a2 + D.a3 * cos(t3))) / R);
        if (t2 < -90) t2 += 360;
        out.push([t1, t2, t3, wrap(phi - t2 - t3), roll]);
      }
    }
    return out;
  }

  // First broken rule for a pose, or null: {k:'limit',j} | {k:'floor'} | {k:'base'}
  function check(D, q) {
    for (let j = 0; j < 5; j++) if (q[j] < LO[j] - 1e-6 || q[j] > HI[j] + 1e-6) return { k: 'limit', j };
    const f = fk(D, q);
    if (f.elbow[2] < 28 || f.wrist[2] < 28 || f.tip[2] < -0.01) return { k: 'floor' };
    for (const [a, b] of [[f.elbow, f.wrist], [f.wrist, f.tip]]) for (let i = 1; i <= 8; i++) {
      const p = a.map((v, k) => v + (b[k] - v) * i / 8);
      if (Math.hypot(p[0], p[1]) < 48 && p[2] < D.d1 - 15) return { k: 'base' };
    }
    return null;
  }
  const dist = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
  const nearest = (list, q) => list.reduce((b, s) => !b || dist(s, q) < dist(b, q) ? s : b, null);
  const ease = u => u ** 3 * (10 - 15 * u + 6 * u * u); // zero speed and acceleration at both ends
  const N = 80;

  function sample(D, q0, q1, line) {
    const f0 = fk(D, q0), f1 = fk(D, q1), qs = [];
    let prev = q0;
    for (let i = 0; i <= N; i++) {
      const s = ease(i / N), mix = (a, b) => a + (b - a) * s;
      let q;
      if (i === 0) q = q0; else if (!line) q = q0.map((v, j) => mix(v, q1[j]));
      else {
        const all = ik(D, f0.tip.map((v, k) => mix(v, f1.tip[k])), mix(f0.phi, f1.phi), mix(q0[4], q1[4]));
        if (!all.length) return { bad: { k: 'reach' }, at: s };
        const ok = all.filter(c => !check(D, c));
        q = nearest(ok.length ? ok : all, prev);
        if (!ok.length) return { bad: check(D, q), at: s };
        if (dist(q, prev) > 14) return { bad: { k: 'jump', j: q.map((v, j) => Math.abs(v - prev[j])).reduce((b, v, j, a) => v > a[b] ? j : b, 0) }, at: s };
      }
      if (!line && i) { const bad = check(D, q); if (bad) return { bad, at: s }; }
      qs.push(q); prev = q;
    }
    if (line && dist(prev, q1) > 0.5) return { bad: { k: 'jump', j: 0 }, at: 1 };
    return { qs };
  }

  // Plan from pose q0 to a target {p, pitch|null, roll}. Falls back from a straight line to a joint move and says so.
  function plan(D, q0, tg, line, vmax) {
    const phis = [];
    if (tg.pitch == null) { phis.push(fk(D, q0).phi); for (let a = -180; a < 180; a += 5) phis.push(a); }
    else phis.push(tg.pitch, 180 - tg.pitch);
    const want = tg.pitch, sols = []; let why = null, any = false;
    for (const f of phis) for (const q of ik(D, tg.p, f, tg.roll)) {
      if (want != null) { // keep only poses whose outward elevation is the requested one
        const back = fk(D, q).r < 0, el = wrap(back ? 180 - f : f);
        if (Math.abs(wrap(el - want)) > 1e-6) continue;
      }
      any = true;
      const bad = check(D, q); if (bad) { why = why || bad; continue; }
      sols.push(q);
    }
    if (!sols.length) return { ok: false, bad: any ? why : { k: 'reach' } };
    sols.sort((a, b) => dist(a, q0) - dist(b, q0));
    let miss = null, got = null, kind = line ? 'line' : 'joint';
    if (line) for (const q of sols) { const r = sample(D, q0, q, true); if (r.qs) { got = r.qs; break; } if (!miss || r.at > miss.at) miss = r; }
    if (!got) { kind = 'joint'; for (const q of sols) { const r = sample(D, q0, q, false); if (r.qs) { got = r.qs; break; } if (!line && (!miss || r.at > miss.at)) miss = r; } }
    if (!got) return { ok: false, blocked: true, bad: miss.bad, at: miss.at };
    let peak = 0;
    for (let i = 1; i <= N; i++) peak = Math.max(peak, dist(got[i], got[i - 1]) * N);
    return { ok: true, kind, qs: got, T: Math.max(0.4, peak / vmax), miss: line && kind === 'joint' ? miss : null };
  }
  const at = (qs, u) => { const x = Math.max(0, Math.min(1, u)) * N, i = Math.min(N - 1, Math.floor(x)); return qs[i].map((v, j) => v + (qs[i + 1][j] - v) * (x - i)); };
  const K = { DEF, OFF, LO, HI, dh, T05, fk, ik, check, plan, at, wrap, N, dist };
  if (typeof module !== 'undefined') module.exports = K; else root.Kin = K;
})(this);
