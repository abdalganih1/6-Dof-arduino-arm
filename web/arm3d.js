// Builds the 3D arm from the photo out of simple solids. Needs THREE. z is up, units are mm.
function buildArm(scene) {
  const T = THREE, V = (x, y, z) => new T.Vector3(x, y, z);
  const col = h => new T.Color(h).convertSRGBToLinear();
  const met = new T.MeshStandardMaterial({ color: col(0x33363a), roughness: .55, metalness: .55 });
  const body = new T.MeshStandardMaterial({ color: col(0x2b2d30), roughness: .8, metalness: .1 });
  const alu = new T.MeshStandardMaterial({ color: col(0xd9dde0), roughness: .25, metalness: .95 });
  const hole = new T.MeshStandardMaterial({ color: col(0x08090a), roughness: 1 });
  const lab = new T.MeshStandardMaterial({ color: col(0x8b3fa8), roughness: .5 });
  const wires = [0xe8a21c, 0xb3261e, 0x4a2b1c].map(c => new T.MeshStandardMaterial({ color: col(c), roughness: .7 }));
  const add = (g, geo, mat, x = 0, y = 0, z = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const box = (g, sx, sy, sz, x, y, z, mat = met) => add(g, new T.BoxGeometry(sx, sy, sz), mat, x, y, z);
  const cyl = (g, r, h, x, y, z, ax, mat = alu) => { const m = add(g, new T.CylinderGeometry(r, r, h, 28), mat, x, y, z); if (ax === 'x') m.rotation.z = Math.PI / 2; if (ax === 'z') m.rotation.x = Math.PI / 2; return m; };
  const plate = (g, pts, th, holes, mat = met) => {
    const s = new T.Shape(pts.map(p => new T.Vector2(...p)));
    for (const [x, y, r] of holes || []) { const h = new T.Path(); h.absarc(x, y, r, 0, 7, true); s.holes.push(h); }
    return add(g, new T.ExtrudeGeometry(s, { depth: th, bevelEnabled: false, curveSegments: 10 }), mat);
  };
  const arc = (cx, cy, r, a, b, n = 12) => Array.from({ length: n + 1 }, (_, i) => { const t = (a + (b - a) * i / n) * Math.PI / 180; return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; });
  // U bracket: round ends on the axis at x=0, web at x=len (len may be negative)
  function ubr(g, x0, len) {
    const s = Math.sign(len), n = Math.abs(len);
    for (const y of [-29, 27]) { const m = plate(g, [...arc(0, 0, 12.5, 90, 270), [n, -12.5], [n, 12.5]], 2, [[n * .55, 0, 2], [n * .75, 0, 2]]); m.rotation.x = Math.PI / 2; m.position.set(x0, y + 2, 0); if (s < 0) { m.rotation.z = Math.PI; } }
    box(g, 2, 58, 25, x0 + len - s, 0, 0);
    for (const y of [-15, 0, 15]) cyl(g, 2.6, 2, x0 + len - s * 3, y, 0, 'x', body);
  }
  // Servo with shaft along y at the origin, body reaching along x by dir
  function servoY(g, dir) {
    box(g, 40, 36, 20, dir * 10, -1, 0, body); box(g, 54, 3, 20, dir * 10, 10, 0, body);
    cyl(g, 6, 5, 0, 19, 0, 'y', body); cyl(g, 10.5, 4, 0, 25, 0, 'y'); cyl(g, 5, 9, 0, 22, 0, 'y'); cyl(g, 4.5, 8, 0, -23, 0, 'y');
    // perforated carrier bracket on both faces
    for (const z of [-13, 11]) { const m = plate(g, [[-13, -16], [31, -16], [31, 14], [20, 18], [-13, 18]], 2, [[6, 8, 4.2], [20, -5, 4.2], [13, 1, 1.8], [24, 8, 1.8], [-3, 10, 1.8]]); m.position.z = z; if (dir < 0) { m.rotation.y = Math.PI; m.position.z = z + 2; } }
    box(g, 46, 2, 25, dir * 9, -17, 0);
    box(g, 14, .6, 9, dir * 14, 17.3, 0, lab);
  }
  const cable = (g, pts) => wires.forEach((m, i) => add(g, new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => V(p[0], p[1] + (i - 1) * 1.7, p[2]))), 40, .95, 6), m));

  const rootG = new T.Group(); scene.add(rootG);
  let J = [], fing = [], parts = null;
  function build(D) {
    if (parts) { rootG.remove(parts); parts.traverse(o => o.geometry && o.geometry.dispose()); }
    parts = new T.Group(); rootG.add(parts); fing = [];
    const g = () => new T.Group(), base = g(), yaw = g(), l2 = g(), l3 = g(), l4 = g(), l5 = g();
    J = [yaw, l2, l3, l4, l5]; parts.add(base, yaw); yaw.add(l2); l2.add(l3); l3.add(l4); l4.add(l5);
    // fixed base channel + motor 1
    const h = Math.max(12, D.d1 - 73);
    box(base, 44, 96, 2.4, 0, 0, 1.2); box(base, 44, 96, 2.4, 0, 0, h - 1.2);
    const web = plate(base, [[-48, 0], [48, 0], [48, h], [-48, h]], 2.4, h > 26 ? [-32, 0, 32].flatMap(y => [[y, h / 2, 5.5], [y + 9, h / 2, 1.8], [y - 9, h / 2, 1.8]]) : []);
    web.rotation.set(Math.PI / 2, Math.PI / 2, 0); web.position.set(-22, 0, 0);
    box(base, 20, 40, 38, 0, -10, h + 19, body); box(base, 20, 54, 3, 0, -10, h + 29, body); box(base, 25, 58, 2, 0, -10, h + 26);
    box(base, 25, 2, 28, 0, 19, h + 13); cyl(base, 5, 6, 0, 0, h + 40, 'z', body);
    cable(base, [[-10, -22, h + 8], [-24, -34, h + 12], [-40, -52, h - 4], [-52, -66, 6], [-80, -92, 2.5], [-130, -100, 2.5]]);
    // turning head: horn, cradle, motor 2
    cyl(yaw, 11, 4, 0, 0, D.d1 - 26, 'z'); cyl(yaw, 5, 8, 0, 0, D.d1 - 28, 'z');
    const head = g(); head.position.set(D.a1, 0, D.d1); head.rotation.y = Math.PI / 2; servoY(head, 1); head.scale.set(.82, 1, 1); yaw.add(head);
    box(yaw, 26 + Math.abs(D.a1), 42, 2, D.a1 / 2, 0, D.d1 - 23);
    l2.position.set(D.a1, 0, D.d1);
    // link 2: two U brackets back to back
    ubr(l2, 0, D.a2 / 2); ubr(l2, D.a2, -D.a2 / 2);
    l3.position.set(D.a2, 0, 0);
    // link 3: motor 3, tube, motor 4
    servoY(l3, 1); const m4 = g(); m4.position.x = D.a3; servoY(m4, -1); l3.add(m4);
    const a = 33, b = D.a3 - 33; box(l3, 2, 30, 25, a, 0, 0); box(l3, 2, 30, 25, b, 0, 0);
    if (b - a > 6) { cyl(l3, 6, b - a, (a + b) / 2, 0, 0, 'x'); cyl(l3, 11, 3, a + 3, 0, 0, 'x'); cyl(l3, 11, 3, b - 3, 0, 0, 'x'); }
    cable(l3, [[24, -18, 4], [38, -27, 12], [D.a3 / 2, -20, 17], [D.a3 - 38, -27, 12], [D.a3 - 24, -18, 4]]);
    l4.position.set(D.a3, 0, 0);
    // link 4: U bracket + motor 5 (shaft along the tool)
    const w = Math.max(40, D.L - 122); ubr(l4, 0, w);
    box(l4, 36, 40, 20, w - 14, 0, 0, body); box(l4, 3, 54, 20, w + 2, 0, 0, body); cyl(l4, 6, 8, w + 7, 0, 0, 'x', body);
    cable(l4, [[w - 30, -14, -8], [w - 34, -22, -22], [w - 14, -30, -26], [w + 2, -22, -14]]);
    // gripper, drawn from its flange at x=0 to its closed tips at x=107
    l5.position.x = D.L - 107;
    cyl(l5, 11, 4, 0, 0, 0, 'x'); cyl(l5, 4, 10, -4, 0, 0, 'x'); box(l5, 3, 24, 14, 4, 0, -3);
    const pal = plate(l5, [[3, -10], [3, 10], [18, 22], [32, 20], [50, 12], [50, -12], [32, -20], [18, -22]], 2.5, [[38, 0, 4.4], [12, 0, 1.8]]); pal.position.z = -2.5;
    box(l5, 20, 40, 34, 25, -31, -20, body); box(l5, 20, 54, 2.5, 25, -31, -9, body); box(l5, 10, 14, .6, 25, -38, -2.2, lab);
    for (const s of [1, -1]) {
      const teeth = []; for (let i = 0; i < 9; i++) { const t = (s > 0 ? 180 : 90) + i * 11.5 - 6 + (s > 0 ? 0 : 5.7); teeth.push(...[[11.6, 0], [15.2, 3.4], [15.2, 5.6], [11.6, 9]].map(([r, d]) => [r * Math.cos((t + d) * Math.PI / 180), r * Math.sin((t + d) * Math.PI / 180)])); }
      const drv = g(); drv.position.set(25, 14 * s, 0); l5.add(drv);
      plate(drv, s > 0 ? [[29.3, -5.5], ...arc(29.3, 0, 5.5, -90, 90, 8), ...arc(0, 0, 12.5, 40, 172), ...teeth, [11, -5.5]] : [[29.3, 5.5], ...arc(29.3, 0, 5.5, 90, -90, 8), ...arc(0, 0, 12.5, -40, -172), ...teeth.map(([x, y]) => [x, y]).reverse(), [11, 5.5]], 3);
      cyl(drv, 3, 2, 0, 0, 4, 'z', s > 0 ? alu : body); cyl(drv, 3, 2, 29.3, 0, 6.5, 'z');
      const pas = g(); pas.position.set(46, 8 * s, 0); l5.add(pas); box(pas, 29.3, 6, 2.5, 14.6, 0, 1.6); cyl(pas, 3, 2, 0, 0, 4, 'z'); cyl(pas, 3, 2, 29.3, 0, 6.5, 'z');
      const f = g(); l5.add(f);
      const p = plate(f, [[-4, 5], [3, 5], [22, 0], [49, 0], [53, -5], [53, -16.4], [44, -16.4], [38, -11], [20, -12], [14, -9], [-4, -5]].map(([x, y]) => [x, y * s]), 2.6); p.position.z = 3.1;
      cyl(f, 2.6, 2, 49, -9 * s, 6.5, 'z');
      fing.push({ s, drv, pas, f });
    }
  }
  function pose(q, gap) { // gap between the finger tips in mm, 0..52
    const r = Math.PI / 180;
    J[0].rotation.z = q[0] * r; J[1].rotation.y = -q[1] * r; J[2].rotation.y = -q[2] * r; J[3].rotation.y = -q[3] * r; J[4].rotation.x = q[4] * r;
    const a = Math.asin(Math.min(.985, (2.4 + gap / 2) / 29.3));
    for (const { s, drv, pas, f } of fing) { drv.rotation.z = pas.rotation.z = s * a; f.position.set(25 + 29.3 * Math.cos(a), s * (14 + 29.3 * Math.sin(a)), 0); }
  }
  return { build, pose, lift: h => { rootG.position.z = h; }, tool: () => { rootG.updateMatrixWorld(true); return J[4]; }, tip: D => { rootG.updateMatrixWorld(true); return J[4].localToWorld(V(107, 0, 0)); } };
}
