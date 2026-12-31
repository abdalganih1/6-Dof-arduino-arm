// 3D chess set and board. Needs THREE and ChessPlan (piece profiles). z is up, units are mm.
function buildChess(scene) {
  const T = THREE, C = ChessPlan, col = h => new T.Color(h).convertSRGBToLinear();
  const M = { w: new T.MeshStandardMaterial({ color: col(0xf3e6cb), roughness: .38, envMapIntensity: .9 }), b: new T.MeshStandardMaterial({ color: col(0x3b2219), roughness: .34, envMapIntensity: 1.1 }) };
  const slit = new T.MeshStandardMaterial({ color: col(0x120b07), roughness: 1 }), geo = {};
  const lathe = t => { // smooth the profile a little so turned shapes read as turned wood
    const p = C.PROF[t].map(([r, z]) => new T.Vector2(Math.max(r, .001), z)); return new T.LatheGeometry(p, 40).rotateX(Math.PI / 2); };
  function knight() {
    const s = new T.Shape(); s.moveTo(-6, 0);
    s.bezierCurveTo(-8.6, 7, -7.6, 15, -2.6, 20); s.lineTo(-1.6, 24); s.lineTo(.7, 20.6); s.bezierCurveTo(3, 19.6, 4.4, 17.6, 5.2, 15.8);
    s.bezierCurveTo(6.6, 13.8, 7.8, 12.6, 7.9, 11.2); s.bezierCurveTo(7.9, 9.4, 6.4, 8.6, 5.2, 9.4); s.bezierCurveTo(3.6, 10.6, 2, 10.6, .9, 10);
    s.bezierCurveTo(1.6, 7.6, 5.4, 6, 5.6, 0); s.lineTo(-6, 0);
    return new T.ExtrudeGeometry(s, { depth: 4.4, bevelEnabled: true, bevelThickness: 1.7, bevelSize: .9, bevelSegments: 4, curveSegments: 14 }).translate(0, 0, -2.2).rotateX(Math.PI / 2).translate(0, 0, 8);
  }
  function parts(t) {
    if (geo[t]) return geo[t]; const L = [[lathe(t)]], b = (x, y, z) => new T.BoxGeometry(x, y, z);
    if (t === 'r') { L[0][0] = new T.LatheGeometry(C.PROF.r.map(([r, z]) => new T.Vector2(Math.max(r, .001), z > 24.5 ? 24.5 : z)), 40).rotateX(Math.PI / 2); for (let i = 0; i < 6; i++) L.push([new T.CylinderGeometry(6.2, 6.2, 2.6, 6, 1, false, 0, .62).rotateX(Math.PI / 2).rotateZ(i * Math.PI / 3).translate(0, 0, 25.7)]); L.push([new T.CylinderGeometry(4.1, 4.1, 2.7, 24).rotateX(Math.PI / 2).translate(0, 0, 25.75), 'hole']); }
    if (t === 'n') { L.push([knight()]); for (const s of [1, -1]) L.push([new T.SphereGeometry(.75, 10, 8).translate(2.6, s * 3.7, 24.4), slit], [b(3.2, .5, .5).rotateY(-.35).translate(6.4, s * 3.5, 18.9), slit]); for (let i = 0; i < 5; i++) L.push([b(2.2, 5.6, .7).rotateY(.5 - i * .22).translate(-7.1 + [0, -.1, .3, 1.2, 2.7][i], 0, 13 + i * 3)]); }
    if (t === 'b') { L.push([new T.SphereGeometry(1.7, 14, 10).translate(0, 0, 35.8)], [b(5, 9.6, .9).rotateY(-.75).translate(2.9, 0, 29.4), slit]); }
    if (t === 'q') { for (let i = 0; i < 8; i++) L.push([new T.SphereGeometry(1.35, 10, 8).translate(5.4 * Math.cos(i * Math.PI / 4), 5.4 * Math.sin(i * Math.PI / 4), 38.6)]); L.push([new T.SphereGeometry(1.8, 14, 10).translate(0, 0, 41.2)]); }
    if (t === 'k') { L.push([b(1.7, 1.7, 7).translate(0, 0, 44.5)], [b(1.7, 5.2, 1.7).translate(0, 0, 45.3)]); }
    return geo[t] = L;
  }
  const root = new T.Group(); scene.add(root); let board, marks = [], pick;
  const cap = { w: new T.MeshStandardMaterial({ color: col(0x8a7350), roughness: 1 }), b: slit };
  function piece(t, c, k) {
    const g = new T.Group(); for (const [ge, m] of parts(t)) { const o = new T.Mesh(ge, m === 'hole' ? cap[c] : m || M[c]); if (m === 'hole') o.scale.z = .965; o.castShadow = o.receiveShadow = true; g.add(o); }
    g.scale.setScalar(k); g.rotation.z = c === 'w' ? 0 : Math.PI; return g;
  }
  function layout(cfg, plan) { // board, side strips and the stand under the arm
    if (board) { root.remove(board); board.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.map) o.material.map.dispose(); }); }
    board = new T.Group(); root.add(board); const { s, x0, H } = cfg, w = 8 * s + 14, h = 2 * (4 * s + 2 * s + 12), px = 5, cv = document.createElement('canvas'); cv.width = h * px; cv.height = w * px;
    const c = cv.getContext('2d'); c.fillStyle = '#4a2a1a'; c.fillRect(0, 0, cv.width, cv.height);
    const X = y => (h / 2 - y) * px, Y = x => (w - 7 - (x - x0)) * px; // canvas: right = -y, up = +x
    c.fillStyle = '#6b4429'; for (const y of [6 * s + 8, -4 * s - 8]) c.fillRect(X(y), Y(x0 + 8 * s), 2 * s * px, 8 * s * px);
    for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) { c.fillStyle = (f + r) % 2 ? '#e9cf9f' : '#8d5a35'; c.fillRect(X((4 - f) * s), Y(x0 + (r + 1) * s), s * px + 1, s * px + 1); }
    c.fillStyle = '#f0dcb8'; c.font = `600 ${5.4 * px}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let i = 0; i < 8; i++) { c.fillText('abcdefgh'[i], X((3.5 - i) * s), Y(x0 - 3.4)); for (const y of [4 * s + 4, -4 * s - 4]) c.fillText(i + 1, X(y), Y(x0 + (i + .5) * s)); }
    const tx = new T.CanvasTexture(cv); tx.encoding = T.sRGBEncoding; tx.anisotropy = 8; const side = new T.MeshStandardMaterial({ color: col(0x4a2a1a), roughness: .6 });
    const slab = new T.Mesh(new T.BoxGeometry(w, h, C.TOP), side); slab.position.set(x0 + 4 * s, 0, C.TOP / 2); slab.castShadow = slab.receiveShadow = true; board.add(slab);
    pick = new T.Mesh(new T.PlaneGeometry(h, w), new T.MeshStandardMaterial({ map: tx, roughness: .55, envMapIntensity: .55, color: col(0xe6e0da) })); pick.rotation.z = -Math.PI / 2; pick.position.set(x0 + 4 * s, 0, C.TOP + .05); pick.receiveShadow = true; board.add(pick);
    if (H > 0) { const st = new T.Mesh(new T.BoxGeometry(110, 130, H), new T.MeshStandardMaterial({ color: col(0x7a4b2a), roughness: .7 })); st.position.z = H / 2; st.castShadow = st.receiveShadow = true; board.add(st); }
  }
  function mark(list, s, spots) { // [[square, 'sel'|'to'|'dot'|'cap']]
    for (const m of marks) { root.remove(m); m.geometry.dispose(); } marks = list.map(([q, kind]) => {
      const g = kind === 'dot' ? new T.CircleGeometry(s * .15, 24) : kind === 'cap' ? new T.RingGeometry(s * .4, s * .48, 32) : new T.PlaneGeometry(s, s);
      const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: col(0x1338c8), transparent: true, opacity: kind === 'sel' ? .55 : kind === 'to' ? .75 : .8, depthWrite: false })); m.position.set(...spots[q], C.TOP + .3); root.add(m); return m; });
  }
  return { root, piece, layout, mark, get plane() { return pick; } };
}
