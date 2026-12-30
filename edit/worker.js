// The CAD engine behind the Edit tab, run off the main thread so the page stays responsive.
// Shapes are kept as real solids in the file's own position. The page sends one message at a time and gets one answer.
import engine from './engine.js';
import * as R from './replicad.js';

let oc, ready, font;
const docs = new Map();      // doc id -> list of part ids, in file order
const shapes = new Map();    // part id -> solid as it is now
let past = [], future = [];  // {id, before, after}; before is null for a part that was just made

const start = wasm => ready ??= new Promise((ok, no) => {
  engine({ print() {}, printErr() {}, instantiateWasm(imports, done) { WebAssembly.instantiate(wasm, imports).then(r => done(r.instance), no); } }).then(ok, no);
}).then(o => { oc = o; R.setOC(o); });
const vec = a => new R.Vector(a), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => a.map((v, i) => v - b[i]), add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), size = a => Math.hypot(...a);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = size(a); return a.map(v => v / l); };
const across = n => unit(cross(Math.abs(n[0]) < .9 ? [1, 0, 0] : [0, 1, 0], n));
const xyz = p => [p.X(), p.Y(), p.Z()];
const stop = t => { throw new Error(t); };

// ---------- shape helpers ----------
function solidsOf(shape) { return [...R.iterTopo(shape.wrapped, 'solid')].map(s => R.cast(s)); }
const volume = s => R.measureVolume(s);
function meshOf(id) {
  const s = shapes.get(id), [lo, hi] = s.boundingBox.bounds, span = size(sub(hi, lo));
  const pos = [], nor = [], idx = [], faces = [];
  const m = s.mesh({ tolerance: Math.max(.004, span * .0004), angularTolerance: .2 });
  // faceGroups come in the same order as shape.faces
  m.faceGroups.forEach(g => faces.push([g.start / 3, (g.start + g.count) / 3 - 1]));
  return { id, pos: Float32Array.from(m.vertices), nor: Float32Array.from(m.normals), idx: Uint32Array.from(m.triangles), faces, volume: volume(s) };
}

// ---------- round holes and posts ----------
// Every round or cone-shaped face, with its center line and the length it covers.
const seen = new WeakMap(); // worked out once per shape
function rounds(shape) {
  if (seen.has(shape)) return seen.get(shape);
  const out = []; seen.set(shape, out);
  shape.faces.forEach((f, i) => {
    const t = f.geomType; if (t !== 'CYLINDRE' && t !== 'CONE') return;
    const a = new oc.BRepAdaptor_Surface(f.wrapped, true), uv = f.UVBounds, turn = uv.uMax - uv.uMin, um = (uv.uMin + uv.uMax) / 2, on = (u, v) => xyz(a.Value(u, v));
    let c, d, z, r;
    if (t === 'CONE') { // the engine cannot hand over a cone's axis, so find it from points across from each other
      const ring = v => { const p = on(um, v), q = on(um + Math.PI, v); return { m: p.map((w, k) => (w + q[k]) / 2), r: size(sub(p, q)) / 2 }; }, lo = ring(uv.vMin), hi = ring(uv.vMax);
      c = lo.m; d = unit(sub(hi.m, lo.m)); z = [0, size(sub(hi.m, lo.m))]; r = [lo.r, hi.r];
    } else { const g = a.Cylinder(), ax = g.Axis(); c = xyz(ax.Location()); d = xyz(ax.Direction()); z = [uv.vMin, uv.vMax]; r = [g.Radius(), g.Radius()]; }
    const q = on(um, (uv.vMin + uv.vMax) / 2), n = f.normalAt(q), v = sub(q, c), rad = add(v, d, -dot(v, d));
    out.push({ i, cone: t === 'CONE', c, d, z, r, turn, hole: dot([n.x, n.y, n.z], rad) < 0 });
  });
  return out;
}
const near = (a, b, e = 1e-4) => Math.abs(a - b) < e;
// The whole hole (or post) that a face belongs to: every full-round step on the same center line that touches the next.
function feature(shape, face, all = rounds(shape)) {
  const s = all.find(q => q.i === face); if (!s) return null;
  const segs = [];
  for (const q of all) {
    if (q.hole !== s.hole) continue;
    const k = dot(q.d, s.d); if (Math.abs(k) < 1 - 1e-7) continue;
    const w = sub(q.c, s.c), h = dot(w, s.d); if (size(add(w, s.d, -h)) > 1e-4) continue;
    let z = q.z.map(v => h + v * Math.sign(k)), r = [...q.r]; if (z[0] > z[1]) { z.reverse(); r.reverse(); }
    const same = segs.find(o => near(o.z[0], z[0]) && near(o.z[1], z[1]) && near(o.r[0], r[0]) && near(o.r[1], r[1]));
    if (same) { same.turn += q.turn; same.faces.push(q.i); } else segs.push({ z, r, turn: q.turn, faces: [q.i], cone: q.cone });
  }
  const mine = segs.find(o => o.faces.includes(face));
  const full = segs.filter(o => o.turn > Math.PI * 2 - .01).sort((a, b) => a.z[0] - b.z[0]);
  if (!full.includes(mine)) return { ...s, whole: false, seg: mine };
  const chain = [mine];
  for (let grew = true; grew;) { grew = false; for (const o of full) if (!chain.includes(o) && chain.some(q => near(q.z[0], o.z[1]) || near(q.z[1], o.z[0]))) { chain.push(o); grew = true; } }
  chain.sort((a, b) => a.z[0] - b.z[0]);
  return { c: s.c, d: s.d, hole: s.hole, whole: true, seg: mine, segs: chain };
}
// A solid that exactly fills the given steps.
function plug(f, segs) {
  const pts = [[0, segs[0].z[0]]];
  for (const s of segs) { pts.push([Math.max(0, s.r[0]), s.z[0]], [Math.max(0, s.r[1]), s.z[1]]); }
  pts.push([0, segs.at(-1).z[1]]);
  const clean = pts.filter((p, i) => !i || !(near(p[0], pts[i - 1][0], 1e-7) && near(p[1], pts[i - 1][1], 1e-7)));
  let d = R.draw(clean[0]); for (const p of clean.slice(1)) d = d.lineTo(p);
  const x = across(f.d); // plane holds x (outward) and y (along the center line)
  return d.close().sketchOnPlane(new R.Plane(f.c, x, unit(cross(x, f.d)))).revolve(f.d, { origin: f.c });
}
function alike(shape, face) { // other holes of the same size and length pointing the same way
  const all = rounds(shape), f = feature(shape, face, all); if (!f?.whole) return [f].filter(Boolean);
  const list = [f], used = new Set(f.segs.flatMap(s => s.faces));
  for (const q of all) {
    if (used.has(q.i) || q.hole !== f.hole || q.cone !== f.seg.cone || !near(q.r[0], f.seg.r[0]) || Math.abs(dot(q.d, f.d)) < 1 - 1e-6 || !near(q.z[1] - q.z[0], f.seg.z[1] - f.seg.z[0], 1e-3)) continue;
    const g = feature(shape, q.i, all); if (!g?.whole || g.segs.length !== f.segs.length) continue;
    g.segs.forEach(s => s.faces.forEach(i => used.add(i))); list.push(g);
  }
  return list;
}

// ---------- flat shapes placed on a face ----------
const planeAt = q => new R.Plane(q.at, q.x, q.n);
async function outline(q) {
  let d;
  if (q.shape === 'round') d = R.drawCircle(q.w / 2);
  else if (q.shape === 'slot') { if (q.w <= q.h + 1e-6) stop('The slot has to be longer than it is wide.'); d = R.drawRoundedRectangle(q.w, q.h, q.h / 2 * (1 - 1e-7)); }
  else if (q.shape === 'text') {
    if (!font) stop('The lettering did not load.');
    const t = R.drawText(q.text, { fontSize: q.h * 1.4, fontFamily: 'letters' }), b = t.boundingBox, [cx, cy] = b.center; d = t.translate(-cx, -cy);
  }
  else if (q.shape === 'outline') { d = R.draw(q.points[0]); for (const p of q.points.slice(1)) d = d.lineTo(p); d = d.close(); if (q.r > 0) d = d.fillet(q.r); }
  else { const r = Math.min(q.r || 0, Math.min(q.w, q.h) / 2 - 1e-4); d = r > 0 ? R.drawRoundedRectangle(q.w, q.h, r) : R.drawRoundedRectangle(q.w, q.h); }
  return q.angle ? d.rotate(q.angle) : d;
}
async function solidOn(q, from, to) { // from and to are heights off the face
  const n = unit(q.n), p = planeAt({ ...q, at: add(q.at, n, from) });
  return (await outline(q)).sketchOnPlane(p).extrude(to - from);
}

// ---------- the edits ----------
const edits = {
  resize(s, q) {
    const list = q.all ? alike(s, q.face) : [feature(s, q.face)], r = q.d / 2;
    for (const f of list) {
      if (!f?.whole) stop('That is a rounded corner or a slot end, not a full circle.');
      if (f.seg.cone) stop('Tap the straight part of the hole, not the taper.');
      const was = f.seg.r[0], fill = { ...f.seg, r: [r, r] };
      if (f.hole) { if (r < was) s = s.fuse(plug(f, [f.seg])); s = s.cut(plug(f, [fill])); }
      else if (r > was) s = s.fuse(plug(f, [fill]));
      else s = s.cut(plug(f, [{ ...f.seg, r: [was * 1.01 + .01, was * 1.01 + .01] }]).cut(plug(f, [fill])));
    }
    return s;
  },
  fill(s, q) { const list = q.all ? alike(s, q.face) : [feature(s, q.face)]; for (const f of list) { if (!f?.whole || !f.hole) stop('That is not a full round hole.'); s = s.fuse(plug(f, f.segs)); } return s; },
  move(s, q) {
    const f = feature(s, q.face); if (!f?.whole) stop('That is a rounded corner or a slot end, not a full circle.');
    const by = add(q.by, f.d, -dot(q.by, f.d)), p = plug(f, f.segs), to = plug(f, f.segs).translate(by);
    return f.hole ? s.fuse(p).cut(to) : s.cut(p).fuse(to);
  },
  sink(s, q) { // countersink (angle) or counterbore (deep) at the end nearest the tap
    const list = q.all ? alike(s, q.face) : [feature(s, q.face)], f0 = list[0]; if (!f0?.whole || !f0.hole) stop('That is not a full round hole.');
    const end = f => { const a = f.segs[0].z[0], b = f.segs.at(-1).z[1]; return [a, b]; };
    const [a0, b0] = end(f0), low = q.top ? dot(q.top, f0.d) < 0 : false, side = low ? -1 : 1, wanted = f0.d.map(v => v * side);
    for (const f of list) {
      if (f.seg.cone) stop('Tap the straight part of the hole, not the taper.');
      const up = dot(wanted, f.d) > 0, [a, b] = end(f), r = f.seg.r[0], R0 = q.d / 2, len = b - a;
      if (R0 <= r) stop('The head has to be bigger than the hole.');
      const deep = q.deep > 0 ? q.deep : (R0 - r) / Math.tan(q.angle * Math.PI / 360);
      if (deep >= len - 1e-3) stop('That is deeper than the hole. Use a smaller head.');
      const seg = up ? { z: [b - deep, b], r: q.deep > 0 ? [R0, R0] : [r, R0] } : { z: [a, a + deep], r: q.deep > 0 ? [R0, R0] : [R0, r] };
      s = s.cut(plug(f, [seg]));
    }
    return s;
  },
  async hole(s, q) {
    const n = unit(q.n), at = { ...q, shape: 'round' }, bottom = -q.deep - (q.through ? q.extra : 0);
    s = s.cut(await solidOn({ ...at, w: q.d }, bottom, 0));
    if (q.head > q.d) {
      const deep = q.bore > 0 ? q.bore : (q.head - q.d) / 2 / Math.tan(q.angle * Math.PI / 360);
      if (deep >= q.deep) stop('The head is deeper than the hole. Use a smaller head.');
      s = s.cut(plug({ c: q.at, d: n }, [{ z: [-deep, 0], r: q.bore > 0 ? [q.head / 2, q.head / 2] : [q.d / 2, q.head / 2] }]));
    }
    return s;
  },
  async shape(s, q) { return q.cut ? s.cut(await solidOn(q, -q.deep - (q.through ? q.extra : 0), 0)) : s.fuse(await solidOn(q, 0, q.deep)); },
  push(s, q) {
    const f = s.faces[q.face]; if (f.geomType !== 'PLANE') stop('Only a flat face can be pushed or pulled.');
    const n = f.normalAt(f.center), t = R.basicFaceExtrusion(f, vec(add([0, 0, 0], unit([n.x, n.y, n.z]), q.by)));
    return q.by > 0 ? s.fuse(t) : s.cut(t);
  },
  edges(s, q) {
    const f = s.faces[q.face], list = (q.holes ? [f.outerWire(), ...f.innerWires()] : [f.outerWire()]).flatMap(w => w.edges), pick = e => list.some(o => o.isSame(e)) ? q.r : null;
    try { return q.bevel ? s.chamfer(pick) : s.fillet(pick); } catch { stop('That size does not fit on these edges. Try a smaller one.'); }
  },
};
async function apply(q) {
  const before = shapes.get(q.id), v0 = volume(before); let s;
  try { s = await edits[q.op](before, q); s = s.simplify(); }
  catch (e) { stop(typeof e === 'object' && e?.message && !/^\d+$/.test(e.message) && !/BRep|Standard_|StdFail|wasm|undefined|null/i.test(e.message) ? e.message : 'That change could not be made. Try a slightly different size or spot.'); }
  const bits = solidsOf(s); if (!bits.length) stop('That would remove the whole part.');
  if (bits.length === 1) s = bits[0];
  if (!new oc.BRepCheck_Analyzer(s.wrapped, true, false, false).IsValid()) stop('That change would leave a broken shape. Try a slightly different size or spot.');
  if (Math.abs(volume(s) - v0) < 1e-6 * Math.max(1, v0) && q.op !== 'move') stop('Nothing changed. Check the size and direction.');
  shapes.set(q.id, s); past.push({ id: q.id, before, after: s }); if (past.length > 60) past.shift(); future = [];
  return { ...meshOf(q.id), pieces: bits.length };
}

// ---------- what the page can ask ----------
const jobs = {
  async start(q) { await start(q.wasm); if (!font && q.font) { await R.loadFont(q.font, 'letters'); font = true; } return {}; },
  async open(q) { // read a STEP file; answer with where each solid is, so the page can match them to what it shows
    if (!docs.has(q.doc)) {
      const s = await R.importSTEP(new Blob([q.bytes])), list = solidsOf(s); if (!list.length) stop('This file holds surfaces, not solids, so it cannot be edited.');
      docs.set(q.doc, list.map((o, i) => { const id = q.doc + '/' + i; shapes.set(id, o); return id; }));
    }
    return { parts: docs.get(q.doc).map(id => ({ id, box: shapes.get(id).boundingBox.bounds })) };
  },
  mesh: q => meshOf(q.id),
  about(q) { // what was tapped, in exact numbers
    const s = shapes.get(q.id), f = s.faces[q.face], t = f.geomType;
    if (t === 'PLANE') { const n = f.normalAt(f.center), c = f.center; return { kind: 'flat', out: [n.x, n.y, n.z], c: [c.x, c.y, c.z], holes: f.innerWires().length }; }
    if (t === 'CYLINDRE' || t === 'CONE') {
      const g = feature(s, q.face); if (!g.whole) return { kind: 'corner' };
      const mid = (g.segs[0].z[0] + g.segs.at(-1).z[1]) / 2;
      return { kind: g.hole ? 'hole' : 'post', cone: g.seg.cone, d: g.seg.r[0] * 2, long: g.seg.z[1] - g.seg.z[0], axis: g.d, c: add(g.c, g.d, mid), steps: g.segs.length, same: g.seg.cone ? 1 : alike(s, q.face).length };
    }
    return { kind: 'curved' };
  },
  edit: apply,
  async make(q) { // a brand new part sitting on the ground, centered
    const base = { at: [0, 0, 0], x: [1, 0, 0], n: [0, 0, 1] }; let s;
    s = await solidOn({ ...base, ...q }, 0, q.tall);
    if (q.wall > 0) {
      const w = q.wall; if (q.tall <= w || Math.min(q.w, q.shape === 'round' ? q.w : q.h) <= 2 * w) stop('The walls are too thick for that size.');
      s = s.cut(await solidOn({ ...base, ...q, w: q.w - 2 * w, h: q.h - 2 * w, r: Math.max(0, (q.r || 0) - w) }, w, q.tall));
    }
    const one = solidsOf(s); if (one.length !== 1) stop('The outline crosses over itself.'); s = one[0];
    if (!(volume(s) > 1e-6) || !new oc.BRepCheck_Analyzer(s.wrapped, true, false, false).IsValid()) stop('The outline crosses over itself.');
    const id = q.doc + '/0'; docs.set(q.doc, [id]); shapes.set(id, s); past.push({ id, before: null, after: s }); future = [];
    return meshOf(id);
  },
  undo() { const h = past.pop(); if (!h) return {}; future.push(h); if (h.before) { shapes.set(h.id, h.before); return meshOf(h.id); } return { id: h.id, gone: true }; },
  redo() { const h = future.pop(); if (!h) return {}; past.push(h); shapes.set(h.id, h.after); return { ...meshOf(h.id), back: !h.before }; },
  async step(q) { const b = R.exportSTEP(docs.get(q.doc).map((id, i) => ({ shape: shapes.get(id), name: q.names?.[id] || 'Part ' + (i + 1), color: q.colors?.[id] })), { unit: 'MM', modelUnit: 'MM' }); return { bytes: await b.arrayBuffer() }; },
  forget() { docs.clear(); shapes.clear(); past = []; future = []; return {}; },
};
let line = Promise.resolve();
export const run = q => (line = line.catch(() => {}).then(async () => { const r = await jobs[q.job](q); return { ...r, undo: past.length, redo: future.length }; }));
if (typeof WorkerGlobalScope !== 'undefined') onmessage = e => { const { tag, ...q } = e.data; run(q).then(r => postMessage({ ...r, tag, ok: true }), err => { postMessage({ tag, ok: false, error: String(err?.message || 'That did not work.') }); }); };
