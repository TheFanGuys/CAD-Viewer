// The Edit tab: tap a hole or face, pick a change, type the sizes. The solid work happens in edit/worker.js.
// Sizes are kept in millimeters here and shown in whichever unit the page is set to.
export function editor(app) {
  const { T, V, $, say, paint, stage } = app, el = (t, p = {}, ...kids) => { const e = Object.assign(document.createElement(t), p); e.append(...kids); return e; };
  const ghost = new T.Group(); app.scene.add(ghost);
  let worker = null, waiting = new Map(), n = 0, sel = null, act = '', docs = new Map(), counts = { undo: 0, redo: 0 }, gone = new Map(), busy = false, lastDoc = '', saveTimer = 0, making = false;

  // ---------- talking to the engine ----------
  const ENGINE_SIZE = 22942327;
  async function engine() {
    if (worker) return;
    const get = async (u, big) => { const r = await fetch(u); if (!r.ok) throw new Error('The editing tools did not download. Check your connection.'); if (!big) return r.arrayBuffer(); const rd = r.body.getReader(), bits = []; let k = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; bits.push(value); k += value.length; say('Getting the editing tools, 23 MB (first time only)…', { bar: Math.min(1, k / ENGINE_SIZE) }); } return new Blob(bits).arrayBuffer(); };
    say('Starting the editing tools…', { bar: -1 });
    const [wasm, font] = await Promise.all([get('./edit/engine.wasm', true), get('./edit/letters.ttf')]);
    say('Starting the editing tools…', { bar: -1 });
    const w = app.makeWorker();
    w.onmessage = e => { const { tag, ok, error, ...r } = e.data, p = waiting.get(tag); waiting.delete(tag); if (!p) return; if (ok) { counts = { undo: r.undo, redo: r.redo }; p.ok(r); } else p.no(new Error(error)); };
    w.onerror = e => { e.preventDefault?.(); const err = new Error('The editing tools stopped. Your last change is in Recent work.'); for (const p of waiting.values()) p.no(err); waiting.clear(); w.terminate(); worker = null; for (const p of app.parts()) p.ed = null; counts = { undo: 0, redo: 0 }; };
    worker = w;
    try { await call({ job: 'start', wasm, font }); } catch (e) { w.terminate(); worker = null; throw new Error('The editing tools could not start in this browser.'); }
  }
  const call = q => new Promise((ok, no) => { const k = ++n; waiting.set(k, { ok, no }); worker.postMessage({ ...q, tag: k }); });
  async function work(text, fn) { // one job at a time, with a message if it takes a moment
    if (busy) return; busy = true; const slow = setTimeout(() => say(text, { bar: -1 }), 250); let bad = '';
    try { return await fn(); } catch (e) { bad = e?.message || 'That did not work.'; } finally { clearTimeout(slow); busy = false; say(bad, { ok: true }); draw(); }
  }

  // ---------- matching what is on screen to the real solids ----------
  function geometry(m) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(m.pos, 3)); g.setAttribute('normal', new T.BufferAttribute(m.nor, 3)); g.setIndex(new T.BufferAttribute(m.idx, 1)); return g; }
  function swap(p, m) { app.replaceGeometry(p, geometry(m), m.faces, m.volume); }
  async function ready(p) {
    if (p.ed && worker) return;
    const d = docs.get(p.doc); if (!d) throw new Error(p.sample ? 'The sample can’t be edited. Open a STEP file, or start a new part.' : 'Only STEP files can be edited. This one is just triangles, so open the STEP version of it.');
    await engine();
    const { parts } = await call({ job: 'open', doc: p.doc, bytes: d.bytes }), left = [...parts];
    for (const q of app.parts().filter(q => q.doc === p.doc)) {
      const a = [...q.first.min.toArray(), ...q.first.max.toArray()], off = s => s.box.flat().reduce((t, v, i) => t + Math.abs(v - a[i]), 0), best = left.sort((x, y) => off(x) - off(y))[0];
      if (best && off(best) < .5 + .02 * q.first.getSize(V()).length()) { q.ed = best.id; left.splice(left.indexOf(best), 1); }
    }
    if (!p.ed) throw new Error('This part is made of loose surfaces, not a solid, so it cannot be edited.');
    swap(p, await call({ job: 'mesh', id: p.ed }));
  }

  // ---------- numbers ----------
  const inch = () => app.unit() === 'in', shown = v => String(+(inch() ? v / 25.4 : v).toFixed(inch() ? 4 : 3));
  function typed(t) { // 12.5, 1/4, 1 3/8, -2
    const m = String(t).trim().replace(/["”]|in$|mm$/g, '').trim().match(/^(-?)(?:(\d+)[ -]+)?(\d*\.?\d+)(?:\/(\d+))?$/); if (!m || (m[2] && !m[4])) return NaN;
    const v = (+(m[2] || 0) + +m[3] / +(m[4] || 1)) * (m[1] ? -1 : 1); return inch() ? v * 25.4 : v; }

  // ---------- what was tapped ----------
  const back = (p, v, dir) => { const m = p.geo.xf.clone().invert(); return dir ? v.clone().transformDirection(m) : v.clone().applyMatrix4(m); };
  const there = (p, a, dir) => { const v = V(...a); return dir ? v.transformDirection(p.geo.xf) : v.applyMatrix4(p.geo.xf); };
  function across(nn) { return nn.z > .9 ? V(1, 0, 0) : nn.z < -.9 ? V(-1, 0, 0) : V(0, 0, 1).cross(nn).normalize(); }
  function clear() { sel = null; act = ''; app.clearExtra(); draw(); }
  async function tap(x, y) {
    if (busy) return; const hit = app.cast(x, y); if (!hit) return making ? undefined : clear();
    await work('Getting the part ready…', async () => {
      await ready(hit.part); const h = app.cast(x, y); if (!h || h.part !== hit.part) return;
      await choose(h);
    });
  }
  async function choose(h) {
    const p = h.part, face = p.faces.findIndex(f => h.faceIndex >= f[0] && h.faceIndex <= f[1]); if (face < 0) return;
    const again = sel && sel.p === p && sel.face === face, a = await call({ job: 'about', id: p.ed, face }); making = false;
    app.clearExtra(); const look = app.readFace(h); look.mesh.material.opacity = .45; app.extra.add(look.mesh);
    const s = { p, face, a, at: h.point.clone(), kind: a.kind }; lastDoc = p.doc;
    if (a.kind === 'flat') {
      s.n = there(p, a.out, true); s.x = across(s.n); s.y = s.n.clone().cross(s.x).normalize();
      let u0 = 1 / 0, u1 = -1 / 0, v0 = 1 / 0, v1 = -1 / 0; const q = look.mesh.geometry.attributes.position, w = V(); for (let i = 0; i < q.count; i++) { w.fromBufferAttribute(q, i); const u = w.dot(s.x), v = w.dot(s.y); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
      Object.assign(s, { u0, v0, w: u1 - u0, h: v1 - v0 }); const snap = inch() ? 25.4 / 32 : .5, r = v => Math.round(v / snap) * snap; val.u = r(h.point.dot(s.x) - u0); val.v = r(h.point.dot(s.y) - v0);
      if (!again) { const m = Math.min(s.w, s.h), fitted = (v, most) => v <= most ? v : r(most) || most; val.d = fitted(want.d, m / 2); val.w = fitted(want.w, s.w * .75); val.h = fitted(want.h, s.h * .75); }
    } else if (a.kind === 'hole' || a.kind === 'post') {
      s.n = there(p, a.axis, true); if (s.n.dot(app.cam().position.clone().sub(h.point)) < 0) s.n.negate(); s.x = across(s.n); s.y = s.n.clone().cross(s.x).normalize(); s.c = there(p, a.c);
      if (!again) { val.all = false; val.size = +a.d.toFixed(4); val.dx = val.dy = 0; val.head = +(a.d * 1.9).toFixed(1); }
    }
    sel = s; const list = actions(); if (!list.some(l => l[0] === act)) act = list[0]?.[0] || '';
  }
  const actions = () => !sel ? [] : sel.kind === 'flat' ? [['hole', 'Hole'], ['add', 'Add shape'], ['cut', 'Cut shape'], ['push', 'Push or pull'], ['edges', 'Edges']]
    : sel.kind === 'hole' ? (sel.a.cone ? [['move', 'Move'], ['fill', 'Fill']] : [['resize', 'Resize'], ['move', 'Move'], ['sink', 'Countersink'], ['fill', 'Fill']]) : sel.kind === 'post' && !sel.a.cone ? [['resize', 'Resize'], ['move', 'Move']] : [];
  // How thick the part is under a spot, and how much open space is behind it.
  function thick(s, u, v) {
    const p0 = s.n.clone().multiplyScalar(s.at.dot(s.n)).addScaledVector(s.x, s.u0 + u).addScaledVector(s.y, s.v0 + v).addScaledVector(s.n, -1e-3);
    const r = new T.Raycaster(p0, s.n.clone().negate()), d = r.intersectObject(s.p.mesh, false).map(h => h.distance).filter((x, i, a) => x > .01 && (!i || x - a[i - 1] > 1e-4)); if (d.length % 2 === 0) return null; // over an opening
    return { t: d[0] + 1e-3, gap: d[1] ? d[1] - d[0] : 1 / 0 }; }

  // ---------- the form ----------
  const val = { d: 4.5, size: 5, u: 10, v: 10, w: 20, h: 10, r: 0, angle: 0, deep: 5, by: 2, dx: 0, dy: 0, head: 9, bore: 4, edge: 1, text: 'FAN GUYS', th: 8, through: true, all: false, holes: false, shape: 'block', headType: '', sinkType: '82', edgeType: 'round',
    nshape: 'block', nw: 80, nh: 50, ntall: 20, nr: 3, nwall: 0, nd: 40, nname: 'My part', keep: false, pad: 100 };
  const want = { d: 4.5, w: 20, h: 10 }; // the last sizes typed, so a tiny face does not shrink them for good
  const sizes = [['', 'Pick a common size'], [3.4, 'M3 screw, 3.4 mm'], [4.5, 'M4 screw, 4.5 mm'], [5.5, 'M5 screw, 5.5 mm'], [6.6, 'M6 screw, 6.6 mm'], [3.797, '#6 screw, 0.1495 in'], [4.496, '#8 screw, 0.177 in'], [5.105, '#10 screw, 0.201 in'], [6.756, '1/4 screw, 0.266 in'], [5.6, 'M4 heat-set insert, 5.6 mm (check yours)']];
  const L = (id, label, more = {}) => ({ id, label, type: 'len', ...more }), C = (id, label) => ({ id, label, type: 'check' }), P = (id, label, options, more = {}) => ({ id, label, type: 'pick', options, ...more });
  const allLike = () => sel.a.same > 1 ? [C('all', `Do all ${sel.a.same} like this`)] : [];
  function shapeFields(cut) {
    const t = val.shape;
    return [P('shape', 'Shape', [['block', 'Rectangle'], ['round', 'Circle'], ['slot', 'Slot'], ['text', 'Text']]), ...(t === 'text' ? [{ id: 'text', label: 'Words', type: 'text' }, L('th', 'Letter height')] : t === 'round' ? [L('w', 'Diameter')] : [L('w', t === 'slot' ? 'Length' : 'Width'), L('h', t === 'slot' ? 'Slot width' : 'Height')]), ...(t === 'block' ? [L('r', 'Corner radius')] : []),
      L('u', 'Center from left'), L('v', 'Center from bottom'), ...(t === 'round' ? [] : [{ id: 'angle', label: 'Turn, degrees', type: 'num' }]), ...(cut ? [C('through', 'All the way through'), ...(val.through ? [] : [L('deep', 'How deep')])] : [L('deep', 'How tall')])]; }
  const forms = {
    hole: () => [P('preset', 'Size', sizes), L('d', 'Diameter'), L('u', 'Center from left'), L('v', 'Center from bottom'), C('through', 'All the way through'), ...(val.through ? [] : [L('deep', 'How deep')]), P('headType', 'Screw head', [['', 'None'], ['82', 'Countersink 82° (inch)'], ['90', 'Countersink 90° (metric)'], ['bore', 'Flat recess']]), ...(val.headType ? [L('head', 'Head diameter')] : []), ...(val.headType === 'bore' ? [L('bore', 'Recess depth')] : [])],
    add: () => shapeFields(false), cut: () => shapeFields(true),
    push: () => [L('by', 'Distance (minus goes inward)')],
    edges: () => [P('edgeType', 'Shape', [['round', 'Rounded'], ['bevel', 'Beveled']]), L('edge', 'Size'), ...(sel.a.holes ? [C('holes', 'Openings in this face too')] : [])],
    resize: () => [...(sel.kind === 'hole' ? [P('preset', 'Size', sizes)] : []), L('size', 'New diameter'), ...allLike()],
    move: () => [L('dx', 'Move right (minus is left)'), L('dy', 'Move up (minus is down)')],
    sink: () => [P('sinkType', 'Type', [['82', 'Countersink 82° (inch)'], ['90', 'Countersink 90° (metric)'], ['bore', 'Flat recess']]), L('head', 'Head diameter'), ...(val.sinkType === 'bore' ? [L('bore', 'Recess depth')] : []), ...allLike()],
    fill: () => allLike(),
    make: () => [{ id: 'nname', label: 'Name', type: 'text' }, P('nshape', 'Shape', [['block', 'Block'], ['round', 'Cylinder'], ['outline', 'Draw an outline']]), ...(val.nshape === 'block' ? [L('nw', 'Width'), L('nh', 'Depth'), L('ntall', 'Height'), L('nr', 'Corner radius'), L('nwall', 'Hollow it out: wall (0 is solid)')] : val.nshape === 'round' ? [L('nd', 'Diameter'), L('ntall', 'Height'), L('nwall', 'Hollow it out: wall (0 is solid)')] : [{ id: 'pad', type: 'pad' }, L('ntall', 'Height'), L('nr', 'Corner radius')]), ...(app.parts().some(p => !p.sample) ? [C('keep', 'Keep the open model in view')] : [])],
  };
  const labels = { hole: 'Make hole', add: 'Add it', cut: 'Cut it', push: 'Push or pull', edges: 'Change edges', resize: 'Resize', move: 'Move', sink: 'Add recess', fill: 'Fill hole', make: 'Make part' };
  function field(f) {
    const id = 'e-' + f.id;
    if (f.type === 'pad') return pad();
    if (f.type === 'check') { const i = el('input', { type: 'checkbox', id, checked: val[f.id] }); i.onchange = () => { val[f.id] = i.checked; draw(); }; return el('label', { className: 'chk' }, i, f.label); }
    let i;
    if (f.type === 'pick') { i = el('select', { id }); for (const [v, t] of f.options) i.append(new Option(t, v)); i.value = f.id === 'preset' ? '' : val[f.id]; i.onchange = () => { if (f.id === 'preset') { if (i.value) { if (act === 'resize') val.size = +i.value; else val.d = want.d = +i.value; } } else val[f.id] = i.value; draw(); }; }
    else { const isLen = f.type === 'len'; i = el('input', { type: 'text', id, value: isLen ? shown(val[f.id]) : val[f.id], autocomplete: 'off', maxLength: 60 }); if (f.type !== 'text' && !inch() && !['by', 'dx', 'dy', 'angle'].includes(f.id)) i.inputMode = 'decimal'; // the number pad has no minus or slash
      i.oninput = () => { const v = f.type === 'text' ? i.value : isLen ? typed(i.value) : parseFloat(i.value); i.setAttribute('aria-invalid', f.type !== 'text' && !Number.isFinite(v)); val[f.id] = v; if (f.id in want && v > 0) want[f.id] = v; show(); }; i.onfocus = () => i.select(); }
    return el('label', {}, el('span', { textContent: f.label + (f.type === 'len' ? ', ' + app.unit() : '') }), i); }
  function draw() {
    if (app.tab() !== 'edit') { ghost.clear(); app.redraw(); return; }
    const box = $('ebody'); $('eundo').disabled = !counts.undo; $('eredo').disabled = !counts.redo; const p = app.parts().find(p => p.doc === lastDoc && p.ed); $('esave').disabled = !p; $('esave').textContent = 'Save STEP';
    const kids = [], go = making ? 'make' : act;
    if (making) kids.push(el('p', { className: 'big', textContent: 'New part' }));
    else if (!sel) kids.push(el('p', { className: 'big', textContent: 'Tap a hole or a face' }), el('p', { className: 'sub', textContent: 'Holes can be resized, moved, countersunk or filled. Flat faces can get holes, shapes and text, or be pushed and pulled.' }));
    else {
      const t = sel.kind, ti = t === 'hole' ? (sel.a.cone ? 'Tapered part of a hole' : 'Hole ⌀ ' + app.len(sel.a.d)) : t === 'post' ? (sel.a.cone ? 'Tapered post' : 'Round post ⌀ ' + app.len(sel.a.d)) : t === 'flat' ? 'Flat face' : t === 'corner' ? 'Rounded corner or slot end' : 'Curved face';
      kids.push(el('p', { className: 'big', textContent: ti }), el('p', { className: 'sub', textContent: t === 'flat' ? `${sel.p.name}, ${app.len(sel.w)} by ${app.len(sel.h)}. Tap it again to move the spot.` : actions().length ? sel.p.name : 'This one can’t be changed directly. Tap a flat face or a full round hole.' }));
      const g = el('div', { className: 'acts' }); for (const [k, name] of actions()) { const b = el('button', { textContent: name, className: k === act ? 'on' : '' }); b.dataset.act = k; b.onclick = () => { act = k; draw(); }; g.append(b); } if (actions().length) kids.push(g);
    }
    if (go && (making || sel) && forms[go]) { const f = el('form', { id: 'eform' }); f.append(...forms[go]().map(field)); const b = el('button', { textContent: labels[go], className: 'on', id: 'ego' }), r = el('div', { className: 'gorow' }, b); if (making) { const c = el('button', { type: 'button', textContent: 'Cancel' }); c.onclick = () => { making = false; draw(); }; r.append(c); } f.append(r); f.onsubmit = e => { e.preventDefault(); document.activeElement?.blur?.(); making ? make() : apply(); }; kids.push(f); }
    box.replaceChildren(...kids); $('enew').hidden = making; app.hint(making || sel ? '' : 'Tap a hole or a face to change it'); show();
  }

  // ---------- a yellow outline of what is about to happen ----------
  function loop(pts, s, n0 = 0) { if (!pts.flat().every(Number.isFinite)) return; const o = s.n.clone().multiplyScalar(s.at.dot(s.n) + n0), g = new T.BufferGeometry().setFromPoints(pts.map(([u, v]) => o.clone().addScaledVector(s.x, u).addScaledVector(s.y, v))), l = new T.LineLoop(g, new T.LineBasicMaterial({ color: 0x0b1230, depthTest: false, transparent: true })); l.renderOrder = 9; ghost.add(l);
    const f = new T.ShapeGeometry(new T.Shape(pts.map(p => new T.Vector2(...p)))); f.applyMatrix4(new T.Matrix4().makeBasis(s.x, s.y, s.n).setPosition(o)); const m = new T.Mesh(f, new T.MeshBasicMaterial({ color: 0x1c3da6, opacity: .55, transparent: true, depthTest: false, side: T.DoubleSide })); m.renderOrder = 8; ghost.add(m); }
  const ring = (u, v, r) => Array.from({ length: 48 }, (_, i) => [u + r * Math.cos(i * Math.PI / 24), v + r * Math.sin(i * Math.PI / 24)]);
  function show() {
    for (const o of [...ghost.children]) { o.geometry.dispose(); o.material.dispose(); ghost.remove(o); }
    if (sel && !making) {
      const s = sel;
      if (s.kind === 'flat' && ['hole', 'add', 'cut'].includes(act)) { const u = s.u0 + val.u, v = s.v0 + val.v;
        if (act === 'hole') { loop(ring(u, v, val.d / 2), s); if (val.headType) loop(ring(u, v, val.head / 2), s); }
        else { const t = val.shape, a = (t === 'round' ? 0 : val.angle || 0) * Math.PI / 180, turn = ([x, y]) => [u + x * Math.cos(a) - y * Math.sin(a), v + x * Math.sin(a) + y * Math.cos(a)]; let q;
          if (t === 'round') q = ring(0, 0, val.w / 2); else { const w = t === 'text' ? String(val.text).length * val.th * .68 : val.w, h = t === 'text' ? val.th : val.h, r = t === 'slot' ? h / 2 : t === 'block' ? Math.min(val.r || 0, w / 2, h / 2) : 0; q = [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]].flatMap(([i, j, k]) => Array.from({ length: r ? 9 : 1 }, (_, m) => { const b = (k + m / 8) * Math.PI / 2; return [i * (w / 2 - r) + r * Math.cos(b) * (r ? 1 : 0), j * (h / 2 - r) + r * Math.sin(b) * (r ? 1 : 0)]; })); }
          loop(q.map(turn), s, .01); } }
      if (s.c && (act === 'move' || act === 'resize')) { const t = { ...s, at: s.at }, u = s.c.dot(s.x), v = s.c.dot(s.y); loop(ring(u + (act === 'move' ? val.dx : 0), v + (act === 'move' ? val.dy : 0), (act === 'move' ? s.a.d : val.size) / 2), t); }
    }
    app.redraw(); }

  // ---------- doing it ----------
  function check(form) { for (const f of forms[form]()) { if ((f.type === 'len' || f.type === 'num') && !Number.isFinite(val[f.id])) throw new Error(`Check “${f.label}”. It needs a number.`); if (f.type === 'len' && !['by', 'dx', 'dy', 'u', 'v', 'r', 'nr', 'nwall'].includes(f.id) && !(val[f.id] > 0)) throw new Error(`“${f.label}” has to be more than zero.`); } }
  function place(s) { // the spot on the face, in the file's own position and exactly on the face
    const w = s.n.clone().multiplyScalar(s.at.dot(s.n)).addScaledVector(s.x, s.u0 + val.u).addScaledVector(s.y, s.v0 + val.v), at = back(s.p, w), nn = V(...s.a.out), c = V(...s.a.c); at.addScaledVector(nn, -at.clone().sub(c).dot(nn));
    const x = back(s.p, s.x, true); x.addScaledVector(nn, -x.dot(nn)).normalize(); return { at: at.toArray().map(v => +v.toFixed(5)), x: x.toArray(), n: s.a.out }; }
  function depth(s, reach) { if (!val.through) return { deep: val.deep, through: false, extra: 0 };
    const mid = thick(s, val.u, val.v), spots = [0, 1, 2, 3, 4, 5, 6, 7].map(i => thick(s, val.u + reach * Math.cos(i * Math.PI / 4), val.v + reach * Math.sin(i * Math.PI / 4))).filter(Boolean), base = mid || spots[0]; if (!base) throw new Error('That spot is over an opening. Move it onto the face, or type a depth.');
    const ok = [base, ...spots].filter(q => q.t <= base.t * 1.5), t = Math.max(...ok.map(q => q.t)), gap = Math.min(...ok.map(q => q.gap)); return { deep: +t.toFixed(4), through: true, extra: Math.min(.5, gap / 2) }; }
  function request() {
    const s = sel, top = s.n ? back(s.p, s.n, true).toArray() : null, all = val.all && s.a.same > 1;
    if (act === 'hole') { const d = depth(s, val.d / 2 * .95); return { op: 'hole', ...place(s), d: val.d, ...d, head: val.headType ? val.head : 0, bore: val.headType === 'bore' ? val.bore : 0, angle: +val.headType || 90 }; }
    if (act === 'add' || act === 'cut') { const cut = act === 'cut', t = val.shape; if (t === 'text' && !val.text.trim()) throw new Error('Type some words first.'); const h = t === 'text' ? val.th : val.h, d = cut ? depth(s, Math.min(t === 'round' ? val.w : h, val.w) / 2 * .9) : { deep: val.deep }; return { op: 'shape', cut, shape: t, text: val.text.trim(), ...place(s), w: val.w, h, r: val.r, angle: t === 'round' ? 0 : val.angle, ...d }; }
    if (act === 'push') { if (!val.by) throw new Error('Type how far to push or pull.'); return { op: 'push', by: val.by }; }
    if (act === 'edges') return { op: 'edges', r: val.edge, bevel: val.edgeType === 'bevel', holes: val.holes };
    if (act === 'resize') return { op: 'resize', d: val.size, all };
    if (act === 'move') { if (!val.dx && !val.dy) throw new Error('Type how far to move it.'); return { op: 'move', by: back(s.p, s.x, true).multiplyScalar(val.dx).add(back(s.p, s.y, true).multiplyScalar(val.dy)).toArray().map(v => +v.toFixed(6)) }; }
    if (act === 'sink') return { op: 'sink', d: val.head, angle: +val.sinkType || 90, deep: val.sinkType === 'bore' ? val.bore : 0, top, all };
    return { op: 'fill', all };
  }
  async function apply() {
    await work('Making the change…', async () => {
      check(act); const p = sel.p, m = await call({ job: 'edit', id: p.ed, face: sel.face, ...request() });
      swap(p, m); sel = null; act = ''; app.clearExtra(); keepCopy(p.doc);
      if (m.pieces > 1) setTimeout(() => say(`That cut the part into ${m.pieces} separate pieces. Undo if you didn’t mean to.`, { ok: true }), 0);
    }); }
  async function make() {
    await work('Making the part…', async () => {
      check('make'); const t = val.nshape, name = (val.nname || '').replace(/[^\w .-]+/g, '').trim() || 'My part'; if (t === 'outline' && pts.length < 3) throw new Error('Tap at least three corners on the grid.');
      await engine(); const keep = val.keep && app.parts().some(p => !p.sample); if (!keep) { await call({ job: 'forget' }); docs.clear(); gone.clear(); }
      const doc = 'new' + Date.now(), m = await call({ job: 'make', doc, shape: t, w: t === 'round' ? val.nd : val.nw, h: val.nh, r: val.nr, tall: val.ntall, wall: t === 'outline' ? 0 : val.nwall, points: pts });
      making = false; docs.set(doc, { name: name + '.step', fresh: true }); app.loadMade({ name, geo: geometry(m), faces: m.faces, vol: m.volume, file: name + '.step', doc, ed: m.id }, name, keep); sel = null; act = ''; lastDoc = doc; keepCopy(doc);
    }); if (!making) requestAnimationFrame(() => requestAnimationFrame(app.fit)); }
  async function step(job) {
    await work(job === 'undo' ? 'Undoing…' : 'Redoing…', async () => {
      const m = await call({ job }); if (!m.id) return; sel = null; act = ''; app.clearExtra(); const p = app.parts().find(p => p.ed === m.id);
      if (m.gone) { if (p) { gone.set(m.id, p); app.removePart(p); } return; }
      if (m.back) { const g = gone.get(m.id); if (g) app.loadMade({ name: g.name, geo: geometry(m), faces: m.faces, vol: m.volume, color: g.mesh.material.color.clone(), file: g.file, doc: g.doc, ed: m.id }, g.name, app.parts().length > 0); }
      else if (p) swap(p, m); if (p) { lastDoc = p.doc; keepCopy(p.doc); }
    }); }

  // ---------- saving ----------
  const outName = doc => { const d = docs.get(doc), s = (d?.name || 'part.step').replace(/\.(step|stp)$/i, ''); return (d?.fresh || / edited$/.test(s) ? s : s + ' edited') + '.step'; };
  async function bytes(doc) { const names = {}, colors = {}; for (const p of app.parts()) if (p.doc === doc && p.ed) { names[p.ed] = p.name; colors[p.ed] = '#' + p.mesh.material.color.getHexString(); } return (await call({ job: 'step', doc, names, colors })).bytes; }
  function keepCopy(doc) { clearTimeout(saveTimer); saveTimer = setTimeout(async () => { try { if (worker) app.remember(outName(doc), await bytes(doc)); } catch {} }, 1200); } // so a closed tab loses nothing
  $('esave').onclick = () => work('Saving…', async () => { await app.save(outName(lastDoc), new Blob([await bytes(lastDoc)], { type: 'model/step' })); });
  $('eundo').onclick = () => step('undo'); $('eredo').onclick = () => step('redo');
  $('enew').onclick = () => { sel = null; act = ''; app.clearExtra(); making = true; draw(); $('sheet').scrollTop = 0; };

  // ---------- drawing pad for a new outline ----------
  let pts = [], spot = -1;
  function pad() {
    const NS = 'http://www.w3.org/2000/svg', mk = (t, a, txt) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; return e; };
    const wrap = el('div', { className: 'pad' }), svg = mk('svg', { viewBox: '-4 -4 308 308', role: 'img', 'aria-label': 'Grid for drawing the outline' }), pick = el('select', { id: 'e-pad' }), info = el('p', { className: 'sub' }), xy = el('div', { className: 'row' });
    const ranges = inch() ? [2, 4, 8, 16].map(v => v * 25.4) : [50, 100, 200, 400]; if (!ranges.some(r => Math.abs(r - val.pad) < .01)) val.pad = ranges[1]; for (const r of ranges) pick.append(new Option('Grid is ' + shown(r) + ' ' + app.unit() + ' wide', r)); pick.value = val.pad; pick.onchange = () => { val.pad = +pick.value; paintPad(); };
    const grid = () => inch() ? val.pad / 32 : val.pad / 50, S = () => 300 / val.pad, at = p => [p[0] * S() + 150, 150 - p[1] * S()], snap = v => +(Math.round(v / grid()) * grid()).toFixed(5);
    const where = e => { const r = svg.getBoundingClientRect(), k = 308 / r.width, x = (e.clientX - r.left) * k - 154, y = 154 - (e.clientY - r.top) * k, lim = val.pad / 2; return [x, y].map(v => Math.max(-lim, Math.min(lim, snap(v / S())))); };
    const undo = el('button', { type: 'button', textContent: 'Remove corner' }), wipe = el('button', { type: 'button', textContent: 'Clear' }); undo.onclick = () => { pts.splice(spot >= 0 ? spot : -1, 1); spot = pts.length - 1; paintPad(); }; wipe.onclick = () => { pts = []; spot = -1; paintPad(); };
    let drag = false; svg.onpointerdown = e => { e.preventDefault(); const p = where(e), near = pts.findIndex(q => Math.hypot(q[0] - p[0], q[1] - p[1]) * S() < 16); if (near >= 0) spot = near; else { pts.push(p); spot = pts.length - 1; } drag = true; svg.setPointerCapture(e.pointerId); paintPad(); }; svg.onpointermove = e => { if (drag && spot >= 0) { pts[spot] = where(e); paintPad(); } }; svg.onpointerup = svg.onpointercancel = () => drag = false;
    function paintPad() {
      svg.replaceChildren(mk('rect', { x: 0, y: 0, width: 300, height: 300, fill: '#1c3da6' })); const big = 10; for (let i = 0; i <= big; i++) { const k = i * 30, a = { stroke: i === 5 ? '#ffffff99' : '#ffffff33', 'stroke-width': 1 }; svg.append(mk('line', { x1: k, x2: k, y1: 0, y2: 300, ...a }), mk('line', { y1: k, y2: k, x1: 0, x2: 300, ...a })); }
      if (pts.length > 1) svg.append(mk('polygon', { points: pts.map(p => at(p).join()).join(' '), fill: '#c9ced688', stroke: '#fff', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
      pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], [x, y] = at(p), [x2, y2] = at(q), l = Math.hypot(p[0] - q[0], p[1] - q[1]); if (pts.length > 1 && (pts.length > 2 || !i) && l * S() > 34) svg.append(mk('text', { x: (x + x2) / 2, y: (y + y2) / 2 - 4, 'text-anchor': 'middle', fill: '#fff', stroke: '#122a78', 'stroke-width': 3, 'paint-order': 'stroke', 'font-size': 13, 'font-weight': 700 }, shown(l))); });
      pts.forEach((p, i) => { const [x, y] = at(p); svg.append(mk('circle', { cx: x, cy: y, r: i === spot ? 8 : 6, fill: i === spot ? '#ffd21f' : '#fff', stroke: '#0b1230', 'stroke-width': 2 })); });
      info.textContent = pts.length < 3 ? 'Tap the grid to place corners in order. Drag a corner to move it.' : pts.length + ' corners. It closes by itself.'; undo.disabled = wipe.disabled = !pts.length;
      xy.replaceChildren(...(pts[spot] ? [0, 1].map(k => { const i = el('input', { type: 'text', id: 'e-xy' + k, value: shown(pts[spot][k]) }); i.onchange = () => { const v = typed(i.value); if (Number.isFinite(v)) pts[spot][k] = v; paintPad(); }; return el('label', {}, el('span', { textContent: k ? 'Corner up/down' : 'Corner left/right' }), i); }) : []));
    }
    paintPad(); wrap.append(pick, svg, info, xy, el('div', { className: 'row' }, undo, wipe)); return wrap;
  }

  return { tap, draw, clear, busy: () => busy, hint: () => making ? '' : sel ? '' : 'Tap a hole or a face to change it',
    file(doc, name, bytes) { docs.set(doc, { name, bytes }); },
    forget() { docs.clear(); gone.clear(); sel = null; act = ''; lastDoc = ''; making = false; clearTimeout(saveTimer); counts = { undo: 0, redo: 0 }; if (worker) call({ job: 'forget' }).catch(() => {}); },
    leave() { sel = null; act = ''; making = false; app.clearExtra(); draw(); } };
}
