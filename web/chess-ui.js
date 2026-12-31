// Chess mode: choosing moves, running the arm, keeping the position. ctx is given by index.html.
function ChessMode(ctx) {
  const { S, $, K } = ctx, C = ChessPlan, AR = { p: 'البيدق', r: 'القلعة', n: 'الحصان', b: 'الفيل', q: 'الوزير', k: 'الملك' }, CN = { w: 'الأبيض', b: 'الأسود' };
  const GL = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }, sqs = []; for (let r = 8; r > 0; r--) for (const f of 'abcdefgh') sqs.push(f + r);
  const DEF = { s: 25, x0: 80, H: 100 }, LIM = { s: [18, 30], x0: [60, 160], H: [0, 200] }, L = q => q[1] === 'x' ? 'الجنب' : `\u2066${q}\u2069`;
  const game = new Chess(); let cfg = { ...DEF }, men = [], hist = [], free = false, plan, sel = null, move = null, run = null, V = null, out = [], done = '', held = null, before = null;
  const at = q => men.find(m => m.at === q), occ = () => Object.fromEntries(men.map(m => [m.at, m.t]));
  const snap = () => ({ men: men.map(m => [m.t, m.c, m.at]), fen: game.fen() });
  const fresh = () => { game.reset(); men = []; for (const q of sqs) { const p = game.get(q); if (p) men.push({ t: p.type, c: p.color, at: q }); } };
  const restore = d => { const ok = d && Array.isArray(d.men) && d.men.length < 65 && d.men.every(m => AR[m[0]] && CN[m[1]] && (sqs.includes(m[2]) || /^[wb]x(\d|1[0-5])$/.test(m[2]))) && new Set(d.men.map(m => m[2])).size === d.men.length && game.load(String(d.fen)); if (ok) men = d.men.map(([t, c, a]) => ({ t, c, at: a })); return ok; };
  const store = () => { S.chess = { cfg, free, ...snap() }; };
  function setup() { plan = C.setup(S.D, cfg); out = plan.reach(); if (V) { V.layout(cfg, plan); dress(); } }
  function dress() { // rebuild every piece where the position says it stands
    if (!V) return; for (const m of men) { if (m.obj && m.obj.parent) m.obj.parent.remove(m.obj); m.obj = V.piece(m.t, m.c, plan.k); m.obj.userData.man = m; V.root.add(m.obj); put(m); } }
  const clean = () => { for (const m of men) if (m.obj && m.obj.parent) m.obj.parent.remove(m.obj); };
  const put = m => { const [x, y] = plan.spots[m.at]; m.obj.position.set(x, y, C.TOP); };
  const legal = q => free ? sqs.filter(o => o !== q) : game.moves({ square: q, verbose: true }).map(m => m.to);
  const can = q => { const m = at(q); return m && (free || (m.c === game.turn() && legal(q).length)); };

  function jobs(a, b) {
    const m = at(a), J = [], v = at(b), f = free ? null : game.moves({ square: a, verbose: true }).find(x => x.to === b);
    const dead = v || (f && f.flags.includes('e') ? at(b[0] + a[1]) : null);
    if (dead) { const [x, y] = plan.spots[dead.at], A = plan.pitches(dead.at, dead.t), slot = Object.keys(plan.spots).filter(i => i.startsWith(dead.c + 'x') && !at(i) && plan.pitches(i, dead.t).length).map(i => [i, Math.hypot(plan.spots[i][0] - x, plan.spots[i][1] - y) + (plan.pitches(i, dead.t).some(p => A.includes(p)) ? 0 : 900)]).sort((p, q) => p[1] - q[1])[0]; if (!slot) return null; J.push({ a: dead.at, b: slot[0], t: dead.t }); }
    J.push({ a, b, t: m.t });
    if (f && /[kq]/.test(f.flags)) { const r = a[1], s = f.flags.includes('k'); J.push({ a: (s ? 'h' : 'a') + r, b: (s ? 'f' : 'd') + r, t: 'r' }); }
    return J;
  }
  function choose(a, b) {
    sel = a; const J = jobs(a, b), p = J ? plan.program(plan.HOME, J, occ()) : { bad: a };
    move = { a, b, J, p, sec: p.segs ? p.segs.reduce((s, g) => s + C.time(g, S.v), 0) : 0 }; done = ''; draw();
  }
  function tap(q) { if (run) return; done = ''; if (sel && q !== sel && legal(sel).includes(q)) return choose(sel, q); move = null; sel = can(q) && q !== sel ? q : null; draw(); }
  function start() {
    if (run) { run.hold = !run.hold; draw(); if (!run.hold) ctx.wake(); return; }
    if (!V || !move || !move.p.segs) return; before = snap(); hist.push(before); if (hist.length > 80) hist.shift();
    run = { i: 0, t: 0, hold: false, ...move }; S.q = [...plan.HOME]; S.grip = 30; ctx.last(); draw(); ctx.wake();
  }
  // Knight: how wide it is across the fingers depends on where it faces
  const width = m => { const w = C.gap(m.t, plan.k); if (m.t !== 'n') return w; const y = new THREE.Vector3().setFromMatrixColumn(V.tool().matrixWorld, 1), f = new THREE.Vector3().setFromMatrixColumn(m.obj.matrixWorld, 0).normalize(), c = Math.abs(y.dot(f)); return (15 * c + 7.8 * Math.sqrt(1 - c * c)) * plan.k; };
  function step(dt) {
    if (!run || run.hold) return false; let g = run.p.segs[run.i]; run.t += dt; let T = C.time(g, S.v);
    for (;;) {
      if (g.grab && !run.w) run.w = width(at(g.grab));
      const u = Math.min(1, run.t / T), a = held ? run.w : g.g0, b = held && !g.drop ? run.w : g.grab ? run.w : g.g1;
      S.q = C.pose(g, u); S.grip = a + (b - a) * u; if (run.t < T) break;
      V.pose(); if (g.grab) { held = at(g.grab); V.tool().attach(held.obj); }
      if (g.drop) { V.root.attach(held.obj); const o = held.obj, d = new THREE.Vector3(1, 0, 0).applyQuaternion(o.quaternion); held.at = g.drop; o.rotation.set(0, 0, Math.atan2(d.y, d.x)); put(held); held = null; run.w = 0; }
      run.t -= T; run.i++; if (run.i >= run.p.segs.length) { finish(); break; } g = run.p.segs[run.i]; T = C.time(g, S.v); label();
    }
    return !!run;
  }
  function finish() {
    const { a, b } = run, m = at(b); run = null; held = null; let extra = '';
    if (free) { rebuildFen(); } else { game.move({ from: a, to: b, promotion: 'q' }); if (m.t === 'p' && /[18]/.test(b[1])) { m.t = 'q'; V.root.remove(m.obj); m.obj = V.piece('q', m.c, plan.k); m.obj.userData.man = m; V.root.add(m.obj); put(m); extra = ' البيدق ترقّى لوزير.'; }
      extra += game.in_checkmate() ? ` كش مات، ربح ${CN[game.turn() === 'w' ? 'b' : 'w']}.` : game.in_draw() ? ' تعادل.' : game.in_check() ? ' كش ملك!' : ''; }
    done = `${AR[m.t]} وصل على ${L(b)}.${extra}`; S.q = [...plan.HOME]; S.grip = 30; sel = move = null; store(); draw();
  }
  function rebuildFen(turn = game.turn()) { game.clear(); for (const m of men) if (m.at[1] !== 'x') game.put({ type: m.t, color: m.c }, m.at); const f = game.fen().split(' '); f[1] = turn; f[2] = '-'; f[3] = '-'; return game.load(f.join(' ')); }
  function back(d) { clean(); held = null; run = null; restore(d); sel = move = null; S.q = [...plan.HOME]; S.grip = 30; dress(); store(); draw(); }
  const STEP = { go: 'رايحة على', down: 'نازلة على', grab: 'بتمسك', lift: 'بترفع', carry: 'بتنقل', place: 'بتنزّل', drop: 'بتترك', up: 'بتطلع', home: 'راجعة لوضعها' };
  function label() {
    const m = $('cmsg'); let t, bad = false;
    if (run) { const g = run.p.segs[run.i], j = run.J[g.job]; t = (run.hold ? 'واقفة مؤقتاً. ' : '') + (g.step === 'home' ? 'راجعة لوضعها.' : `${STEP[g.step]} ${AR[j.t]}` + (g.hop < g.hops - 1 ? ' (محطة بالنص).' : '.')) + ` ${run.i + 1} من ${run.p.segs.length}`; }
    else if (move && move.p.segs) { const n = move.p.moves - move.J.length, e = move.J.length > 1; t = `${AR[at(move.a).t]} من ${L(move.a)} لـ ${L(move.b)}${e && at(move.b) ? ` وبتشيل ${AR[at(move.b).t]} قبلها` : ''}، حوالي ${Math.round(move.sec)} ثانية.` + (n ? ' بتحطه بالنص وبترجع تمسكه، لأن الملقط ما بيوصل للمربعين بنفس الميلان.' : '') + ' اضغط Start.'; }
    else if (move) { bad = true; t = `الذراع ما بتقدر توصل لـ ${L(move.p.bad)}. عدّل مكان الرقعة أو ارتفاع القاعدة تحت.`; }
    else if (sel) t = `${AR[at(sel).t]} على ${L(sel)}. اختار وين بدك ياه.`;
    else t = (done ? done + ' ' : '') + (free ? 'اختار أي حجر.' : game.game_over() ? (done ? '' : 'اللعبة خلصت.') : `دور ${CN[game.turn()]}، اختار حجر.`);
    m.textContent = t; m.className = 'msg' + (bad ? ' bad' : '');
  }
  function draw() {
    const to = sel && !move ? legal(sel) : [];
    $('grid').innerHTML = sqs.map((q, i) => { const m = at(q), d = (i + (i >> 3)) % 2, c = [d ? 'dk' : '', m ? 'p' + m.c : '', q === sel ? 'sel' : '', move && move.b === q ? 'to' : '', to.includes(q) && !free ? (m ? 'cp' : 'dt') : '', out.includes(q) ? 'out' : ''].join(' ');
      return `<button data-q="${q}" class="${c}" aria-label="${q}${m ? ' ' + AR[m.t] + ' ' + CN[m.c] : ''}">${m ? GL[m.t] + '\uFE0E' : ''}${i % 8 ? '' : `<i>${q[1]}</i>`}${i > 55 ? `<b>${q[0]}</b>` : ''}</button>`; }).join('');
    if (V) V.mark([...(sel ? [[sel, 'sel']] : []), ...(move ? [[move.b, 'to']] : []), ...(free ? [] : to.map(q => [q, at(q) ? 'cap' : 'dot']))], cfg.s, plan.spots);
    $('cundo').disabled = !hist.length || !!run; $('cfree').checked = free; for (const k of ['s', 'x0', 'H']) { $('c-' + k).value = cfg[k]; $('c-' + k).disabled = !!run; }
    $('creach').textContent = out.length ? `${64 - out.length} مربع من 64 بتوصلهم الذراع. المربعات المخططة برا مداها.` : 'الذراع بتوصل لكل الـ 64 مربع.'; label(); ctx.sync();
  }
  // panel
  $('grid').onclick = e => { const b = e.target.closest('[data-q]'); if (b) tap(b.dataset.q); };
  $('cundo').onclick = () => { if (!run && hist.length) { done = ''; back(hist.pop()); } };
  $('cnew').onclick = () => { if (men.length) hist.push(run ? before : snap()); clean(); run = held = null; fresh(); sel = move = null; done = ''; S.q = [...plan.HOME]; S.grip = 30; dress(); store(); draw(); };
  $('cfree').onchange = e => { if (run) { e.target.checked = free; return; } done = ''; if (!e.target.checked) { const n = c => men.filter(m => m.t === 'k' && m.c === c && m.at[1] !== 'x').length; if (n('w') !== 1 || n('b') !== 1) { e.target.checked = true; done = 'لازم ملك أبيض وملك أسود على الرقعة لترجع القوانين.'; label(); return; } rebuildFen(); } free = e.target.checked; sel = move = null; store(); draw(); };
  for (const k of ['s', 'x0', 'H']) $('c-' + k).onchange = e => { const v = parseFloat(e.target.value); if (isFinite(v)) cfg[k] = Math.min(LIM[k][1], Math.max(LIM[k][0], v)); sel = move = null; setup(); if (ctx.on()) { S.q = [...plan.HOME]; ctx.lift(cfg.H); } store(); draw(); };
  const d = S.chess; if (d && d.cfg) { for (const k in DEF) if (typeof d.cfg[k] === 'number' && d.cfg[k] >= LIM[k][0] && d.cfg[k] <= LIM[k][1]) cfg[k] = d.cfg[k]; free = d.free === true; }
  if (!restore(d)) fresh(); setup();
  return {
    get D() { return plan.D; }, get H() { return cfg.H; }, get running() { return !!run && !run.hold; }, get busy() { return !!run; }, get ready() { return !!(V && move && move.p.segs); }, tap, pick(q) { if (!run) { sel = q; move = null; } }, start, step, choose, can,
    attach3d(v) { V = v; V.layout(cfg, plan); dress(); }, dims() { if (run) back(before); sel = move = null; setup(); },
    enter() { S.q = [...plan.HOME]; S.grip = 30; draw(); }, leave() { if (run) { back(before); hist.pop(); } },
    speed() { if (move && move.p.segs) { move.sec = move.p.segs.reduce((s, g) => s + C.time(g, S.v), 0); label(); } },
    path() { const m = run || move; return m && m.p.segs ? m.p : null; }, get state() { return { men, run, move, game }; },
    squareAt(x, y) { const f = Math.floor((4 * cfg.s - y) / cfg.s), r = Math.floor((x - cfg.x0) / cfg.s); return f >= 0 && f < 8 && r >= 0 && r < 8 ? 'abcdefgh'[f] + (r + 1) : null; }, men: () => men
  };
}
