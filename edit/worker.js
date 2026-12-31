// The CAD engine behind the Build tab, run off the main thread so the page stays responsive.
//
// A project is a list of steps. Each step takes the bodies as they are and gives the bodies as they become, and the
// result after every step is kept, so changing step 3 only redoes step 3 onward. Shapes are never altered in place.
// Everything is in millimeters and degrees, with Z up. See RECIPES.md for what each step can hold.
import engine from './engine.js';
import * as R from './replicad.js';

let oc, ready, font = false;
let files = [];                                   // solids that came from opened files: {key, name, color, shape}
let now = { steps: [], snaps: [], looks: {} };    // snaps[i] is a Map of body id -> shape after step i; looks: id -> {name, color}
let past = [], next = [], tried = null, serial = 1;

const start = wasm => ready ??= new Promise((ok, no) => {
  engine({ print() {}, printErr() {}, instantiateWasm(imports, done) { WebAssembly.instantiate(wasm, imports).then(r => done(r.instance), no); } }).then(ok, no);
}).then(o => { oc = o; R.setOC(o); });

// ---------- small math ----------
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => a.map((v, i) => v - b[i]), add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const size = a => Math.hypot(...a), unit = a => { const l = size(a); return a.map(v => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const near = (a, b, e = 1e-4) => Math.abs(a - b) < e, xyz = p => [p.X(), p.Y(), p.Z()], v3 = v => [v.x, v.y, v.z];
const AX = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, axis = a => typeof a === 'string' ? AX[a] || AX.z : unit(a || AX.z);
const across = n => unit(cross(Math.abs(n[0]) < .9 ? [1, 0, 0] : [0, 1, 0], n));
const upright = n => n[2] > .9 ? [1, 0, 0] : n[2] < -.9 ? [-1, 0, 0] : unit(cross([0, 0, 1], n)); // which way is "right" when looking at a face
class Say extends Error {}
const stop = t => { throw new Say(t); };
const need = (v, what, min = 0) => { if (!Number.isFinite(v)) stop(`${what} needs a number.`); if (v <= min) stop(`${what} has to be more than ${min || 'zero'}.`); return v; };

const volume = s => R.measureVolume(s);
const solidsOf = s => [...R.iterTopo(s.wrapped, 'solid')].map(o => R.cast(o));
const tidy = s => { s = s.simplify(); const b = solidsOf(s); if (!b.length) stop('That would remove the whole part.'); return b.length === 1 ? b[0] : s; };
const boxOf = s => s.boundingBox.bounds;
const join = (a, b) => a.fuse(b), carve = (a, b) => a.cut(b);

// Going face by face is much faster than asking for every edge at once.
// ---------- finding the same face or edge again after an earlier step changes ----------
const rel = (p, [lo, hi]) => p.map((v, i) => hi[i] - lo[i] > 1e-6 ? (v - lo[i]) / (hi[i] - lo[i]) : .5);
const memo = new WeakMap(), once = (s, k, f) => { let m = memo.get(s); if (!m) memo.set(s, m = {}); return m[k] ??= f(); };
const facesOf = s => once(s, 'faces', () => s.faces), edgesOf = s => once(s, 'edges', () => { const seen = new Map(), out = []; for (const f of facesOf(s)) for (const e of f.edges) { const h = e.hashCode, l = seen.get(h); if (l?.some(o => o.isSame(e))) continue; l ? l.push(e) : seen.set(h, [e]); out.push(e); } return out; }), boundsOf = s => once(s, 'box', () => boxOf(s));
function faceMark(s, i) {
  const f = facesOf(s)[i]; if (!f) return null; const c = v3(f.center), m = { i, k: f.geomType, c, u: rel(c, boundsOf(s)) };
  if (m.k === 'PLANE') m.n = v3(f.normalAt(f.center)); else if (m.k === 'CYLINDRE') { const q = rounds(s).find(q => q.i === i); if (q) { m.r = q.r[0]; m.n = q.d; } }
  return m;
}
const marks = s => once(s, 'marks', () => facesOf(s).map((_, i) => faceMark(s, i)));
const SIDES = { top: [0, 0, 1], bottom: [0, 0, -1], left: [-1, 0, 0], right: [1, 0, 0], front: [0, -1, 0], back: [0, 1, 0] };
function findFace(s, ref) {
  if (typeof ref === 'string') {
    const n = SIDES[ref]; if (!n) stop(`There is no face called “${ref}”.`);
    const flat = marks(s).filter(m => m.n && m.k === 'PLANE' && dot(m.n, n) > .999); if (!flat.length) stop(`This part has no flat ${ref} face.`);
    const far = Math.max(...flat.map(m => dot(m.c, n))); return flat.filter(m => dot(m.c, n) > far - 1e-3).map(m => [R.measureArea(facesOf(s)[m.i]), m.i]).sort((a, b) => b[0] - a[0])[0][1];
  }
  if (!ref) stop('Pick a face first.');
  if (ref.at) { // the flat face that holds this spot
    const n = unit(ref.n), l = marks(s).filter(m => m.k === 'PLANE' && dot(m.n, n) > .999 && Math.abs(dot(sub(m.c, ref.at), n)) < .02); if (!l.length) stop('There is no flat face there.'); if (l.length === 1) return l[0].i;
    const p = R.makeVertex(ref.on ? [...ref.on, ref.at[2]] : ref.at); return l.map(m => [R.measureDistanceBetween(facesOf(s)[m.i], p), m.i]).sort((a, b) => a[0] - b[0])[0][1]; }
  const all = marks(s), same = m => m && m.k === ref.k && (!ref.n || (ref.k === 'PLANE' ? dot(m.n, ref.n) > .99 : m.n && Math.abs(dot(m.n, ref.n)) > .99));
  const first = all[ref.i]; if (same(first) && size(sub(first.c, ref.c)) < 1e-3) return ref.i;
  let best = null; for (const m of all) if (same(m)) { const d = Math.min(size(sub(m.c, ref.c)) / (1 + size(sub(boundsOf(s)[1], boundsOf(s)[0]))), size(sub(m.u, ref.u))) + (ref.r ? Math.abs(m.r - ref.r) / ref.r * .3 : 0); if (!best || d < best[0]) best = [d, m.i]; }
  if (!best || best[0] > .8) stop('The face this step used is gone.'); return best[1];
}
const edgeMarks = s => once(s, 'em', () => edgesOf(s).map((e, i) => { let c; try { c = v3(e.pointAt(.5)); } catch { c = v3(e.startPoint); } return { i, k: e.geomType, c, l: e.length, u: rel(c, boundsOf(s)) }; }));
function findEdge(s, ref) {
  const all = edgeMarks(s), f = all[ref.i]; if (f && f.k === ref.k && size(sub(f.c, ref.c)) < 1e-3) return ref.i;
  let best = null; for (const m of all) if (m.k === ref.k) { const d = size(sub(m.u, ref.u)) + Math.abs(m.l - ref.l) / (m.l + ref.l) * .2; if (!best || d < best[0]) best = [d, m.i]; }
  if (!best || best[0] > .6) stop('An edge this step used is gone.'); return best[1];
}
function pickEdges(s, want) { // a list of edge marks, or words: all, top, bottom, vertical
  const E = edgesOf(s), M = edgeMarks(s), [lo, hi] = boundsOf(s), out = new Set();
  for (const w of [].concat(want ?? 'all')) {
    if (w?.face) { const f = facesOf(s)[findFace(s, w.face)]; for (const e of (w.holes ? [f.clone().outerWire(), ...f.clone().innerWires()] : [f.clone().outerWire()]).flatMap(o => o.edges)) { const i = E.findIndex(q => q.isSame(e)); if (i >= 0) out.add(i); } }
    else if (typeof w === 'object') out.add(findEdge(s, w));
    else for (const m of M) {
      const a = v3(E[m.i].startPoint), b = v3(E[m.i].endPoint), at = z => near(a[2], z, 1e-3) && near(b[2], z, 1e-3) && near(m.c[2], z, 1e-3);
      if (seam(s).has(m.i)) continue;
      if (w === 'all' || (w === 'top' && at(hi[2])) || (w === 'bottom' && at(lo[2])) || (w === 'vertical' && m.k === 'LINE' && near(a[0], b[0], 1e-3) && near(a[1], b[1], 1e-3))) out.add(m.i);
    }
  }
  if (!out.size) stop('No edges matched.'); return [...out].map(i => E[i]);
}
// Edges where a round face meets itself are not real corners.
const seam = s => once(s, 'seam', () => { const n = new Map(); for (const f of facesOf(s)) { const mine = new Set(); for (const e of f.edges) mine.add(e.hashCode); for (const h of mine) n.set(h, (n.get(h) || 0) + 1); } return new Set(edgesOf(s).map((e, i) => (n.get(e.hashCode) || 0) < 2 ? i : -1).filter(i => i >= 0)); });

// ---------- round holes and posts ----------
function rounds(shape) {
  return once(shape, 'rounds', () => {
    const out = [];
    facesOf(shape).forEach((f, i) => {
      const t = f.geomType; if (t !== 'CYLINDRE' && t !== 'CONE') return;
      const a = new oc.BRepAdaptor_Surface(f.wrapped, true), uv = f.UVBounds, turn = uv.uMax - uv.uMin, um = (uv.uMin + uv.uMax) / 2, on = (u, v) => xyz(a.Value(u, v)); let c, d, z, r;
      if (t === 'CONE') { // the engine cannot hand over a cone's axis, so find it from points across from each other
        const ring = v => { const p = on(um, v), q = on(um + Math.PI, v); return { m: p.map((w, k) => (w + q[k]) / 2), r: size(sub(p, q)) / 2 }; }, lo = ring(uv.vMin), hi = ring(uv.vMax);
        c = lo.m; d = unit(sub(hi.m, lo.m)); z = [0, size(sub(hi.m, lo.m))]; r = [lo.r, hi.r];
      } else { const g = a.Cylinder(), ax = g.Axis(); c = xyz(ax.Location()); d = xyz(ax.Direction()); z = [uv.vMin, uv.vMax]; r = [g.Radius(), g.Radius()]; }
      const q = on(um, (uv.vMin + uv.vMax) / 2), n = f.normalAt(q), w = sub(q, c), rad = add(w, d, -dot(w, d));
      out.push({ i, cone: t === 'CONE', c, d, z, r, turn, hole: dot(v3(n), rad) < 0 });
    });
    return out;
  });
}
// The whole hole (or post) a face belongs to: every full-round length on the same center line that touches the next.
function feature(shape, face) {
  const all = rounds(shape), s = all.find(q => q.i === face); if (!s) return null; const segs = [];
  for (const q of all) {
    if (q.hole !== s.hole) continue; const k = dot(q.d, s.d); if (Math.abs(k) < 1 - 1e-7) continue;
    const w = sub(q.c, s.c), h = dot(w, s.d); if (size(add(w, s.d, -h)) > 1e-4) continue;
    let z = q.z.map(v => h + v * Math.sign(k)), r = [...q.r]; if (z[0] > z[1]) { z.reverse(); r.reverse(); }
    const same = segs.find(o => near(o.z[0], z[0]) && near(o.z[1], z[1]) && near(o.r[0], r[0]) && near(o.r[1], r[1]));
    if (same) { same.turn += q.turn; same.faces.push(q.i); } else segs.push({ z, r, turn: q.turn, faces: [q.i], cone: q.cone });
  }
  const mine = segs.find(o => o.faces.includes(face)), full = segs.filter(o => o.turn > Math.PI * 2 - .01); if (!full.includes(mine)) return { ...s, whole: false, seg: mine };
  const chain = [mine]; for (let grew = true; grew;) { grew = false; for (const o of full) if (!chain.includes(o) && chain.some(q => near(q.z[0], o.z[1]) || near(q.z[1], o.z[0]))) { chain.push(o); grew = true; } }
  chain.sort((a, b) => a.z[0] - b.z[0]); return { c: s.c, d: s.d, hole: s.hole, whole: true, seg: mine, segs: chain };
}
function plug(f, segs) { // a solid that exactly fills the given lengths
  const pts = [[0, segs[0].z[0]]]; for (const s of segs) pts.push([Math.max(0, s.r[0]), s.z[0]], [Math.max(0, s.r[1]), s.z[1]]); pts.push([0, segs.at(-1).z[1]]);
  const clean = pts.filter((p, i) => !i || !(near(p[0], pts[i - 1][0], 1e-7) && near(p[1], pts[i - 1][1], 1e-7))); let d = R.draw(clean[0]); for (const p of clean.slice(1)) d = d.lineTo(p);
  const x = across(f.d); return d.close().sketchOnPlane(new R.Plane(f.c, x, unit(cross(x, f.d)))).revolve(f.d, { origin: f.c });
}
function alike(shape, face) { // other holes of the same size and length pointing the same way
  const f = feature(shape, face); if (!f?.whole) return [f].filter(Boolean); const list = [f], used = new Set(f.segs.flatMap(s => s.faces));
  for (const q of rounds(shape)) {
    if (used.has(q.i) || q.hole !== f.hole || q.cone !== f.seg.cone || !near(q.r[0], f.seg.r[0]) || Math.abs(dot(q.d, f.d)) < 1 - 1e-6 || !near(q.z[1] - q.z[0], f.seg.z[1] - f.seg.z[0], 1e-3)) continue;
    const g = feature(shape, q.i); if (!g?.whole || g.segs.length !== f.segs.length) continue; g.segs.forEach(s => s.faces.forEach(i => used.add(i))); list.push(g);
  }
  return list;
}
const NOTROUND = 'That is a rounded corner or a slot end, not a full circle.';

// ---------- flat outlines ----------
const area = p => Math.abs(p.reduce((t, a, i) => { const b = p[(i + 1) % p.length]; return t + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
const inside = ([x, y], p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
function outline(q) { // one closed shape, centered on its own x, y
  let d; const at = [q.x || 0, q.y || 0];
  if (q.t === 'circle') d = R.drawCircle(need(q.d, 'The diameter') / 2);
  else if (q.t === 'slot') { need(q.w, 'The slot length'); need(q.h, 'The slot width'); if (q.w <= q.h + 1e-6) stop('The slot has to be longer than it is wide.'); d = R.drawRoundedRectangle(q.w, q.h, q.h / 2 * (1 - 1e-7)); }
  else if (q.t === 'hex') { const r = need(q.d, 'The size') / Math.sqrt(3); d = R.draw([r, 0]); for (let i = 1; i < 6; i++) d = d.lineTo([r * Math.cos(i * Math.PI / 3), r * Math.sin(i * Math.PI / 3)]); d = d.close(); }
  else if (q.t === 'text') { if (!font) stop('The lettering did not load.'); const w = String(q.text || '').trim(); if (!w) stop('Type some words first.'); d = R.drawText(w, { fontSize: need(q.h, 'The letter height') * 1.4, fontFamily: 'letters' }); const [cx, cy] = d.boundingBox.center; d = d.translate(-cx, -cy); }
  else if (q.t === 'path') {
    const p = q.pts; if (!(p?.length >= 2)) stop('An outline needs at least three corners.'); d = R.draw([p[0][0], p[0][1]]);
    p.forEach((a, i) => { const b = p[(i + 1) % p.length], last = i === p.length - 1; if (last && !a[2]) return; d = a[2] ? d.bulgeArcTo([b[0], b[1]], a[2]) : d.lineTo([b[0], b[1]]); }); d = d.close(); if (q.r > 0) d = d.fillet(q.r); return d.translate(...at);
  } else { need(q.w, 'The width'); need(q.h, 'The height'); const r = Math.min(q.r || 0, Math.min(q.w, q.h) / 2 - 1e-4); d = r > 0 ? R.drawRoundedRectangle(q.w, q.h, r) : R.drawRoundedRectangle(q.w, q.h); }
  return (q.a ? d.rotate(q.a) : d).translate(...at);
}
function rough(q) { // the same shape as plain points, only for working out what is inside what
  let p; if (q.t === 'path') p = q.pts.flatMap((a, i) => { const b = q.pts[(i + 1) % q.pts.length], k = a[2]; if (!k) return [[a[0], a[1]]]; const mx = (a[0] + b[0]) / 2 + (b[1] - a[1]) / 2 * k, my = (a[1] + b[1]) / 2 - (b[0] - a[0]) / 2 * k; return [[a[0], a[1]], [mx, my]]; });
  else if (q.t === 'circle' || q.t === 'hex') p = Array.from({ length: 24 }, (_, i) => [q.d / 2 * Math.cos(i * Math.PI / 12), q.d / 2 * Math.sin(i * Math.PI / 12)]);
  else { const w = (q.w || String(q.text || '').length * q.h * .6) / 2, h = q.h / 2, c = Math.cos((q.a || 0) * Math.PI / 180), s = Math.sin((q.a || 0) * Math.PI / 180); p = [[w, h], [-w, h], [-w, -h], [w, -h]].map(([x, y]) => [x * c - y * s, x * s + y * c]); }
  return p.map(([x, y]) => [x + (q.x || 0), y + (q.y || 0)]); }
function drawing(shapes) { // shapes inside other shapes become openings
  if (!shapes?.length) stop('Draw a closed shape first.');
  const list = shapes.map(q => ({ q, p: rough(q) })).map(o => ({ ...o, a: area(o.p) })).sort((a, b) => b.a - a.a); let d = null;
  for (const o of list) { const deep = list.filter(w => w !== o && w.a > o.a && o.p.every(k => inside(k, w.p))).length, one = outline(o.q); d = !d ? one : deep % 2 ? d.cut(one) : d.fuse(one); }
  return d;
}
const plane = (at, x, n) => new R.Plane(at, x, n);
const lift = (d, at, x, n, from, to) => d.sketchOnPlane(plane(add(at, n, from), x, n)).extrude(to - from);

// How far a straight tool has to go to get through the first wall it meets.
function wall(s, tool, at, n, all) {
  const bits = solidsOf(s.intersect(tool)); if (!bits.length) stop('That spot is not over the part.');
  const spans = bits.map(b => { const m = b.mesh({ tolerance: .05, angularTolerance: .5 }).vertices; let lo = 1 / 0, hi = -1 / 0; for (let i = 0; i < m.length; i += 3) { const t = -dot([m[i] - at[0], m[i + 1] - at[1], m[i + 2] - at[2]], n); lo = Math.min(lo, t); hi = Math.max(hi, t); } return [lo, hi]; }).sort((a, b) => a[0] - b[0]);
  if (all) return Math.max(...spans.map(q => q[1])) + .5; const first = spans.filter(q => q[0] < spans[0][0] + .01), deep = Math.max(...first.map(q => q[1])), gap = Math.min(...spans.filter(q => q[0] > deep).map(q => q[0]), 1 / 0) - deep; return deep + Math.min(.5, gap / 2);
}
function frame(s, ref) { // a flat face the way the page measures it: left and bottom edges, size, and a good spot to tap
  const i = findFace(s, ref), f = facesOf(s)[i]; if (f.geomType !== 'PLANE') return null; const n = unit(v3(f.normalAt(f.center))), x = upright(n), y = unit(cross(n, x)), m = f.mesh({ tolerance: .02, angularTolerance: .2 }), P = []; for (let k = 0; k < m.vertices.length; k += 3) P.push([m.vertices[k], m.vertices[k + 1], m.vertices[k + 2]]); const u = P.map(p => dot(p, x)), v = P.map(p => dot(p, y)), u0 = Math.min(...u), v0 = Math.min(...v), d = dot(P[0], n);
  let best = [0, P[0]]; for (let k = 0; k < m.triangles.length; k += 3) { const [a, b, c] = [0, 1, 2].map(j => P[m.triangles[k + j]]), e = [size(sub(a, b)), size(sub(b, c)), size(sub(c, a))], A = size(cross(sub(b, a), sub(c, a))) / 2, r = 2 * A / (e[0] + e[1] + e[2]); if (r > best[0]) best = [r, a.map((_, j) => (a[j] * e[1] + b[j] * e[2] + c[j] * e[0]) / (e[0] + e[1] + e[2]))]; }
  return { n, x, y, o: n.map((_, j) => n[j] * d + x[j] * u0 + y[j] * v0), w: Math.max(...u) - u0, h: Math.max(...v) - v0, tap: best[1] }; }
const reach = s => { const [lo, hi] = boundsOf(s); return size(sub(hi, lo)) + 1; };
function onFace(s, q) { // a spot exactly on a face, and which way is right and out
  const i = findFace(s, q.face), f = facesOf(s)[i]; if (f.geomType !== 'PLANE') stop('That needs a flat face.');
  const c = v3(f.center), n = unit(v3(f.normalAt(f.center))), x = upright(n), y = unit(cross(n, x));
  let at = q.at; if (!at) at = c; else if (at.length === 2) { const [lo, hi] = boundsOf(s), m = lo.map((v, k) => (v + hi[k]) / 2); at = add(add(m, x, at[0]), y, at[1]); } // two numbers count from the middle of the part
  return { f, i, n, x, y, at: add(at, n, -dot(sub(at, c), n)).map(v => +v.toFixed(7)) };
}

// ---------- the steps ----------
const body = (m, id) => m.get(id) || stop('The part this step used is gone.');
const COPIES = { x: [[-1, 1]], y: [[1, -1]], four: [[-1, 1], [1, -1], [-1, -1]] };
function put(m, st, solid, q) { // a new solid: on its own, joined on, or cut away
  if (COPIES[q.copies]) { // the same thing again on the other side of 0, 0
    let [x, y] = q.at || [0, 0]; const { copies, ...one } = q; if (q.op === 'cylinder' && q.axis === 'x') x += q.h / 2; if (q.op === 'cylinder' && q.axis === 'y') y += q.h / 2; [[1, 1], ...COPIES[copies]].forEach(([a, b], i) => put(m, { ...st, id: st.id + (i ? '-' + i : '') }, solid.clone().translate([x * (a - 1), y * (b - 1), 0]), one)); return; }
  if (q.mode === 'add' || q.mode === 'cut') {
    let hit = q.b ? [q.b] : [...m.keys()]; if (q.mode === 'cut' && !q.b) hit = hit.filter(id => { const a = boundsOf(m.get(id)), b = boxOf(solid); return a[0].every((v, i) => v < b[1][i] && b[0][i] < a[1][i]); });
    if (q.mode === 'add') hit = hit.slice(-1); if (!hit.length) { if (q.mode === 'add') { m.set(st.id, solid); return; } stop('There is nothing there to cut.'); }
    for (const id of hit) m.set(id, tidy((q.mode === 'add' ? join : carve)(body(m, id), solid)));
  } else m.set(st.id, solid);
}
const many = (m, q) => { const l = (q.ids?.length ? q.ids : q.b ? [q.b] : [...m.keys()].slice(-1)).filter(id => m.has(id)); if (!l.length) stop('The part this step used is gone.'); return l; };
const middle = shapes => { const b = shapes.map(boundsOf), lo = [0, 1, 2].map(i => Math.min(...b.map(q => q[0][i]))), hi = [0, 1, 2].map(i => Math.max(...b.map(q => q[1][i]))); return lo.map((v, i) => (v + hi[i]) / 2); };
const turn = (s, deg, at, ax) => deg ? s.clone().rotate(deg, at, ax) : s.clone();
const steps = {
  import(m, q) { for (const k of q.keys) { const f = files.find(f => f.key === k); if (f) m.set(k, f.shape); } },
  block(m, q, st) {
    const at = [...(q.at || [0, 0, 0]), 0, 0].slice(0, 3), base = lift(outline({ t: 'rect', w: q.w, h: q.d, r: q.r }), at, AX.x, AX.z, 0, need(q.h, 'The height')); let s = base;
    if (q.wall > 0) { if (q.h <= q.wall || Math.min(q.w, q.d) <= 2 * q.wall) stop('The walls are too thick for that size.'); s = carve(s, lift(outline({ t: 'rect', w: q.w - 2 * q.wall, h: q.d - 2 * q.wall, r: Math.max(0, (q.r || 0) - q.wall) }), at, AX.x, AX.z, q.wall, q.h)); }
    put(m, st, s, q); },
  cylinder(m, q, st) {
    const at = [...(q.at || [0, 0, 0]), 0, 0].slice(0, 3), n = axis(q.axis || 'z'), x = across(n), h = need(q.h, 'The height'), top = q.top ?? q.dia; need(q.dia, 'The diameter'); let s;
    if (near(top, q.dia, 1e-6)) s = lift(R.drawCircle(q.dia / 2), at, x, n, 0, h); else s = plug({ c: at, d: n }, [{ z: [0, h], r: [q.dia / 2, Math.max(0, top) / 2] }]);
    if (q.wall > 0) { if (q.dia <= 2 * q.wall || h <= q.wall) stop('The walls are too thick for that size.'); s = carve(s, lift(R.drawCircle(q.dia / 2 - q.wall), at, x, n, q.open === 'both' ? 0 : q.wall, h)); }
    put(m, st, s, q); },
  sphere(m, q, st) { const r = need(q.dia, 'The diameter') / 2, at = [...(q.at || [0, 0, 0]), 0, 0].slice(0, 3), c = add(at, AX.z, r); put(m, st, R.draw([0, -r]).threePointsArcTo([0, r], [r, 0]).close().sketchOnPlane(plane(c, AX.x, [0, -1, 0])).revolve(AX.z, { origin: c }), q); },
  sketch(m, q, st) {
    const n = unit(q.n || AX.z), x = unit(q.x || upright(n)), o = q.o || [0, 0, 0], y = unit(cross(n, x)), d = drawing(q.shapes); let s;
    if (q.do === 'spin') { const a = q.about || { p: [0, 0], d: [0, 1] }, w = p => add(add(o, x, p[0]), y, p[1]), dir = unit(add(x.map(v => v * a.d[0]), y, a.d[1])); try { s = d.sketchOnPlane(plane(o, x, n)).revolve(dir, { origin: w(a.p), angle: Math.min(360, need(q.angle ?? 360, 'The angle')) }); } catch { stop('The shape cannot cross the line it spins around.'); } if (!(volume(s) > 1e-6)) stop('The shape cannot cross the line it spins around.'); }
    else {
      let from = 0, to = q.h; if (!Number.isFinite(to) || Math.abs(to) < 1e-6) stop('The height needs a number.'); if (q.both) { from = -Math.abs(to) / 2; to = -from; }
      if (q.mode === 'cut' && q.through) { const b = q.b ? body(m, q.b) : [...m.values()].at(-1) || stop('There is nothing to cut.'), L = reach(b); to = -(q.through === 'all' ? L : wall(b, lift(d, o, x, n, -L, 0), o, n)); }
      s = lift(d, o, x, n, Math.min(from, to), Math.max(from, to));
    }
    put(m, st, s, q); },
  stamp(m, q) { // a shape or words raised from a flat face, or cut into it
    const id = many(m, q)[0], s = body(m, id), p = onFace(s, q), d = outline({ ...q.shape, x: 0, y: 0 }), h = q.through ? wall(s, lift(d, p.at, p.x, p.n, -reach(s), 0), p.at, p.n, q.through === 'all') : need(q.h, q.cut ? 'The depth' : 'The height');
    m.set(id, tidy(q.cut ? carve(s, lift(d, p.at, p.x, p.n, -h, 0)) : join(s, lift(d, p.at, p.x, p.n, 0, h)))); },
  hole(m, q) {
    const id = many(m, q)[0]; let s = body(m, id); const spots = Array.isArray(q.at?.[0]) ? q.at : [q.at]; need(q.dia, 'The diameter');
    for (const at of spots) {
      const p = onFace(s, { ...q, at }), n = p.n, r = q.dia / 2, L = reach(s), deep = q.deep > 0 ? q.deep : wall(s, lift(R.drawCircle(r), p.at, p.x, n, -L, 0), p.at, n, q.through === 'all'); let t = lift(R.drawCircle(r), p.at, p.x, n, -deep, 0);
      if (q.head > 0) { if (q.head <= q.dia) stop('The head has to be bigger than the hole.'); const k = q.bore > 0 ? q.bore : (q.head - q.dia) / 2 / Math.tan((q.sink || 90) * Math.PI / 360); if (k >= deep) stop('The head is deeper than the hole. Use a smaller head.'); t = join(t, plug({ c: p.at, d: n }, [{ z: [-k, 0], r: q.bore > 0 ? [q.head / 2, q.head / 2] : [r, q.head / 2] }])); }
      s = carve(s, t);
    }
    m.set(id, tidy(s)); },
  resize(m, q) {
    const id = many(m, q)[0]; let s = body(m, id); const i = findFace(s, q.face), list = q.all ? alike(s, i) : [feature(s, i)], r = need(q.dia, 'The diameter') / 2;
    for (const f of list) {
      if (!f?.whole) stop(NOTROUND); if (f.seg.cone) stop('Tap the straight part of the hole, not the taper.'); const was = f.seg.r[0], to = { ...f.seg, r: [r, r] };
      if (f.hole) { if (r < was) s = join(s, plug(f, [f.seg])); s = carve(s, plug(f, [to])); } else if (r > was) s = join(s, plug(f, [to])); else s = carve(s, carve(plug(f, [{ ...f.seg, r: [was * 1.01 + .01, was * 1.01 + .01] }]), plug(f, [to])));
    }
    m.set(id, tidy(s)); },
  fill(m, q) { const id = many(m, q)[0]; let s = body(m, id); const i = findFace(s, q.face); for (const f of q.all ? alike(s, i) : [feature(s, i)]) { if (!f?.whole || !f.hole) stop('That is not a full round hole.'); s = join(s, plug(f, f.segs)); } m.set(id, tidy(s)); },
  shift(m, q) { // slide a hole or a round post across its face
    const id = many(m, q)[0], s = body(m, id), f = feature(s, findFace(s, q.face)); if (!f?.whole) stop(NOTROUND); const by = add(q.by, f.d, -dot(q.by, f.d)), p = plug(f, f.segs), to = plug(f, f.segs).translate(by); m.set(id, tidy(f.hole ? carve(join(s, p), to) : join(carve(s, p), to))); },
  sink(m, q) {
    const id = many(m, q)[0]; let s = body(m, id); const i = findFace(s, q.face), list = q.all ? alike(s, i) : [feature(s, i)], f0 = list[0]; if (!f0?.whole || !f0.hole) stop('That is not a full round hole.');
    const side = q.side && dot(q.side, f0.d) < 0 ? -1 : 1, want = f0.d.map(v => v * side), R0 = need(q.head, 'The head diameter') / 2;
    for (const f of list) {
      if (f.seg.cone) stop('Tap the straight part of the hole, not the taper.'); const up = dot(want, f.d) > 0, a = f.segs[0].z[0], b = f.segs.at(-1).z[1], r = f.seg.r[0]; if (R0 <= r) stop('The head has to be bigger than the hole.');
      const deep = q.bore > 0 ? q.bore : (R0 - r) / Math.tan((q.sink || 90) * Math.PI / 360); if (deep >= b - a - 1e-3) stop('That is deeper than the hole. Use a smaller head.');
      s = carve(s, plug(f, [up ? { z: [b - deep, b], r: q.bore > 0 ? [R0, R0] : [r, R0] } : { z: [a, a + deep], r: q.bore > 0 ? [R0, R0] : [R0, r] }]));
    }
    m.set(id, tidy(s)); },
  push(m, q) { const id = many(m, q)[0], s = body(m, id), f = facesOf(s)[findFace(s, q.face)]; if (f.geomType !== 'PLANE') stop('Only a flat face can be pushed or pulled.'); if (!q.by) stop('Drag the arrow, or type how far.'); const n = unit(v3(f.normalAt(f.center))), t = R.basicFaceExtrusion(f.clone(), new R.Vector(n.map(v => v * q.by))); m.set(id, tidy(q.by > 0 ? join(s, t) : carve(s, t))); },
  edges(m, q) { const id = many(m, q)[0], s = body(m, id), list = pickEdges(s, q.edges), r = need(q.r, 'The size'), h = new Set(list.map(e => e.hashCode)), pick = e => h.has(e.hashCode) && list.some(o => o.isSame(e)) ? r : null; let o; try { o = q.bevel ? s.chamfer(pick) : s.fillet(pick); } catch { stop('That size does not fit on these edges. Try a smaller one.'); } m.set(id, tidy(o)); },
  hollow(m, q) {
    const id = many(m, q)[0], s = body(m, id), t = need(q.t, 'The wall'), open = [].concat(q.open ?? 'top').map(r => facesOf(s)[findFace(s, r)]), v = volume(s); let o;
    try { o = s.shell(t, f => f.when(({ element }) => open.some(w => w.isSame(element)))); } catch { try { o = s.shell({ filter: new R.FaceFinder().when(({ element }) => open.some(w => w.isSame(element))), thickness: t }); } catch { stop('The walls do not fit this shape. Try thinner walls.'); } }
    if (!(volume(o) < v - 1e-6)) stop('The walls do not fit this shape. Try thinner walls.'); m.set(id, tidy(o)); },
  combine(m, q) {
    const ids = q.ids?.length > 1 ? q.ids : [...m.keys()]; if (ids.length < 2) stop('Pick two or more parts to combine.'); let s = body(m, ids[0]);
    for (const id of ids.slice(1)) { const o = body(m, id); s = q.kind === 'cut' ? carve(s, o) : q.kind === 'common' ? s.intersect(o) : join(s, o); if (!q.keep) m.delete(id); } m.set(ids[0], tidy(s)); },
  move(m, q, st) { const ids = many(m, q), c = q.about || middle(ids.map(id => m.get(id))); ids.forEach((id, i) => { const s = turn(m.get(id), q.angle, c, axis(q.axis)).translate(q.by || [0, 0, 0]); m.set(q.copy ? st.id + (i ? '-' + i : '') : id, s); }); },
  pattern(m, q, st) {
    const ids = many(m, q), n = Math.round(need(q.n, 'How many', 1)), n2 = Math.max(1, Math.round(q.n2 || 1)); if (n * n2 > 200) stop('That is more than 200 copies.');
    ids.forEach((id, k) => {
      const s = m.get(id), out = []; if (q.kind === 'ring') { const full = q.angle ?? 360, each = Math.abs(full) >= 360 ? full / n : full / (n - 1), c = [...(q.at || [0, 0, 0]), 0].slice(0, 3); for (let i = 1; i < n; i++) out.push(turn(s, each * i, c, axis(q.axis))); }
      else for (let j = 0; j < n2; j++) for (let i = 0; i < n; i++) if (i || j) out.push(s.clone().translate(add((q.by || [0, 0, 0]).map(v => v * i), q.by2 || [0, 0, 0], j)));
      if (q.join) m.set(id, tidy(out.reduce(join, s))); else out.forEach((o, i) => m.set(`${st.id}-${k ? k + '-' : ''}${i + 1}`, o));
    }); },
  mirror(m, q, st) { const ids = many(m, q), n = axis(q.axis || 'x'), at = n.map(v => v * (q.at || 0)); ids.forEach((id, i) => { const s = m.get(id), o = s.clone().mirror(new R.Plane(at, across(n), n)); if (q.keep === false) m.set(id, o); else if (q.join) m.set(id, tidy(join(s, o))); else m.set(st.id + (i ? '-' + i : ''), o); }); },
  split(m, q, st) {
    const id = many(m, q)[0], s = body(m, id), n = axis(q.axis || 'z'), L = reach(s) * 2, c = middle([s]), k = q.at ?? dot(c, n), at = add(add(c, n, -dot(c, n)), n, k), t = lift(R.drawRoundedRectangle(L, L), at, across(n), n, 0, L), a = s.intersect(t), b = s.cut(t);
    if (!solidsOf(a).length || !solidsOf(b).length) stop('The cut misses the part.'); m.set(id, tidy(b)); m.set(st.id, tidy(a)); },
  scale(m, q) { const ids = many(m, q), k = need(q.k, 'The scale'), c = middle(ids.map(id => m.get(id))), z = Math.min(...ids.map(id => boundsOf(m.get(id))[0][2])); for (const id of ids) m.set(id, m.get(id).clone().scale(k, [c[0], c[1], z])); },
  remove(m, q) { for (const id of many(m, q)) m.delete(id); },
  turn(m, q) { for (const [id, s] of m) m.set(id, turn(s, q.angle, q.about || [0, 0, 0], axis(q.axis))); },
};
const TITLE = { import: 'Opened file', block: 'Block', cylinder: 'Cylinder', sphere: 'Ball', sketch: 'Sketch', stamp: 'Shape', hole: 'Hole', resize: 'Resize hole', fill: 'Fill hole', shift: 'Move hole', sink: 'Countersink', push: 'Push or pull', edges: 'Edges', hollow: 'Hollow', combine: 'Combine', move: 'Move', pattern: 'Repeat', mirror: 'Mirror', split: 'Split', scale: 'Scale', remove: 'Delete', turn: 'Turn over' };
function play(before, st) {
  const m = new Map(before), f = steps[st.op]; if (!f) stop(`There is no step called “${st.op}”.`);
  try { f(m, st, st); } catch (e) { if (globalThis.CADDEBUG) console.log(st.op, e); if (e instanceof Say) throw e; stop('That did not work on this shape. Try a slightly different size or spot.'); }
  for (const [id, s] of m) if (before.get(id) !== s) {
    if (!new oc.BRepCheck_Analyzer(s.wrapped, true, false, false).IsValid()) stop('That would leave a broken shape. Try a slightly different size or spot.'); const v = volume(s); if (!(v > 1e-9)) stop('That would leave nothing.');
    const o = before.get(id); if (o && ['stamp', 'hole', 'push', 'edges', 'resize', 'fill', 'sink'].includes(st.op) && Math.abs(volume(o) - v) < 1e-7 * v) stop('Nothing changed. Check the size and direction.');
  }
  if (!m.size && st.op !== 'remove' && st.op !== 'import') stop('That would leave nothing.'); return m;
}
const last = s => s.snaps.at(-1) || new Map();
function replay(list, from, old) { // redo steps from a point on
  const snaps = old.snaps.slice(0, from); for (let i = from; i < list.length; i++) try { snaps.push(play(snaps.at(-1) || new Map(), list[i])); } catch (e) { stop(i === from || from >= list.length ? e.message : `Step ${i + 1}, ${TITLE[list[i].op] || list[i].op}, no longer fits: ${e.message}`); }
  return { ...old, steps: list, snaps };
}
function plan(q) { // what the project would be with a new or changed step
  if (q.index >= 0) { const st = { ...q.step, id: now.steps[q.index].id }, list = now.steps.map((s, i) => i === q.index ? st : s); return replay(list, q.index, now); }
  const st = { ...q.step, id: q.step.id || 'b' + serial }; return replay([...now.steps, st], now.steps.length, now);
}
function commit(s) { past.push(now); if (past.length > 80) past.shift(); next = []; now = s; tried = null; serial++; }

// ---------- what the page gets back ----------
function meshOf(id, s, quick) {
  return once(s, quick && !memo.get(s)?.mesh ? 'quick' : 'mesh', () => {
    const [lo, hi] = boundsOf(s), span = size(sub(hi, lo)), opt = quick ? { tolerance: Math.max(.02, span * .0012), angularTolerance: .35 } : { tolerance: Math.max(.004, span * .0004), angularTolerance: .2 }, m = s.mesh(opt), out = { pos: Float32Array.from(m.vertices), nor: Float32Array.from(m.normals), idx: Uint32Array.from(m.triangles), faces: m.faceGroups.map(g => [g.start / 3, (g.start + g.count) / 3 - 1]), volume: volume(s), pieces: quick ? 1 : solidsOf(s).length };
    const e = s.meshEdges(opt); out.line = Float32Array.from(e.lines); if (quick) { out.edges = null; return out; } out.holes = holesOf(s); out.sig = sums(out); const skip = seam(s), at = new Map(e.edgeGroups.map(g => [g.edgeId, g])); out.edges = edgesOf(s).map((o, i) => { const g = skip.has(i) ? null : at.get(o.hashCode); return g ? [g.start, g.start + g.count] : null; }); return out; });
}
function sums({ pos, idx }) { // where the material is, as a few numbers, to tell whether two parts are the same
  const o = [0, 0, 0, 0, 0, 0, 0]; for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [0, 1, 2].map(k => { const j = idx[i + k] * 3; return [pos[j], pos[j + 1], pos[j + 2]]; }), v = dot(a, cross(b, c)) / 6; o[0] += v; for (let k = 0; k < 3; k++) { const t = a[k] + b[k] + c[k]; o[1 + k] += v * t / 4; o[4 + k] += v * (a[k] * a[k] + b[k] * b[k] + c[k] * c[k] + t * t) / 20; } } return o; }
function holesOf(s) { // where the holes are, so a tap over a small opening finds the hole and not the edge around it
  const out = [], used = new Set(); for (const r of rounds(s)) { if (!r.hole || r.cone || used.has(r.i)) continue; const f = feature(s, r.i); if (!f?.whole) continue; f.segs.forEach(g => g.faces.forEach(i => used.add(i))); const a = f.segs[0], b = f.segs.at(-1), p = z => add(f.c, f.d, z); out.push({ face: r.i, r: f.seg.r[0], d: f.d, c: p((a.z[0] + b.z[1]) / 2), ends: [[p(a.z[0]), a.r[0]], [p(b.z[1]), b.r[1]]] }); } return out; }
const seenBy = { page: new Map() };
function report(s, quick) { // only shapes the page has not got yet are sent
  const m = last(s), had = seenBy.page, bodies = [...m].map(([id, sh]) => { const mesh = had.get(id) === sh ? null : meshOf(id, sh, quick); return { id, ...look(s, id), mesh }; });
  seenBy.page = new Map(quick ? [...m].map(([id, sh]) => [id, had.get(id) === sh || memo.get(sh)?.mesh ? sh : null]) : m); return { bodies, steps: s.steps.map(st => ({ ...st, title: (st.op !== 'import' && st.name) || TITLE[st.op] })), undo: past.length, redo: next.length };
}
const PALETTE = ['#f1f4ff', '#ff8a3d', '#5cc4ff', '#ffd84d', '#57d6a0', '#ff7a90', '#b59bff'];
const look = (s, id) => { const w = s.looks[id] || {}, st = s.steps.find(q => id === q.id || id.startsWith(q.id + '-')), f = files.find(f => f.key === id); return { name: w.name || f?.name || (st ? `${st.name || st.as || TITLE[st.op]}` : 'Part'), color: w.color || f?.color || PALETTE[(parseInt(String(id).slice(1)) || 0) % PALETTE.length] }; };
function matrix(s, a) { // place a solid with a 4x4 matrix (column by column) that only moves and turns
  const r = [[a[0], a[4], a[8]], [a[1], a[5], a[9]], [a[2], a[6], a[10]]], tr = r[0][0] + r[1][1] + r[2][2], ang = Math.acos(Math.max(-1, Math.min(1, (tr - 1) / 2))); let ax = [r[2][1] - r[1][2], r[0][2] - r[2][0], r[1][0] - r[0][1]];
  if (ang > 1e-9 && size(ax) < 1e-6) { const k = [0, 1, 2].sort((i, j) => r[j][j] - r[i][i])[0]; ax = [0, 1, 2].map(i => (r[i][k] + (i === k ? 1 : 0)) / 2); } let o = s; if (ang > 1e-9) o = o.clone().rotate(ang * 180 / Math.PI, [0, 0, 0], unit(ax)); const t = [a[12], a[13], a[14]]; return size(t) > 1e-9 ? o.clone().translate(t) : o; }
const stepOf = (s, ids) => R.exportSTEP(ids.map(id => ({ shape: last(s).get(id), ...look(s, id), color: look(s, id).color || '#c9ced6' })), { unit: 'MM', modelUnit: 'MM' }).arrayBuffer();

function linker() { // steps in a list name each other's parts; swap those names for the ids they get here
  const named = {}, of = k => { if (named[k]) return named[k]; const m = /^(.+?)(-\d.*)$/.exec(k); return m && named[m[1]] ? named[m[1]] + m[2] : k; }; return st => { if (st.b) st.b = of(st.b); if (st.ids) st.ids = st.ids.map(of); for (const k of [st.as, st.was]) if (k) named[k] = st.id; delete st.was; return st; }; }
const jobs = {
  async start(q) { await start(q.wasm); if (!font && q.font) { await R.loadFont(q.font, 'letters'); font = true; } return {}; },
  // Read a STEP file and match its solids to what the page already shows.
  async open(q) {
    const s = await R.importSTEP(new Blob([q.bytes])), left = solidsOf(s), got = []; if (!left.length) stop('That file holds loose surfaces, not solids, so it cannot be edited.');
    for (const p of q.parts || left.map((_, i) => ({ key: q.key + i }))) {
      const off = o => boxOf(o).flat().reduce((t, v, i) => t + Math.abs(v - p.box[i]), 0), o = p.box ? left.sort((a, b) => off(a) - off(b))[0] : left[0]; if (!o || (p.box && off(o) > .5 + .02 * size(sub(p.box.slice(3), p.box.slice(0, 3))))) continue;
      left.splice(left.indexOf(o), 1); files.push({ key: p.key, name: p.name, color: p.color, shape: p.place ? matrix(o, p.place) : o }); got.push(p.key);
    }
    if (!got.length) stop('That file could not be matched to its solids.'); const st = { op: 'import', keys: got, name: q.name, id: q.key }; now = { ...replay([...now.steps, st], now.steps.length, now) }; return report(now); },
  solid(q) { // turn a simple triangle file into a real solid by sewing its triangles together
    const t = q.pos, sew = new oc.BRepBuilderAPI_Sewing(1e-3, true, true, true, false), no = 'Those triangles do not make a closed solid, so it cannot be edited.'; let b;
    try { for (let i = 0; i < t.length; i += 9) { const p = [0, 3, 6].map(k => [t[i + k], t[i + k + 1], t[i + k + 2]]); if (size(cross(sub(p[1], p[0]), sub(p[2], p[0]))) > 1e-9) sew.Add(R.makePolygon(p).wrapped); }
      sew.Perform(new oc.Message_ProgressRange()); const shells = [...R.iterTopo(sew.SewedShape(), 'shell')].map(o => R.cast(o)); if (!shells.length) stop(no); b = shells.map(o => R.makeSolid([o]).simplify()).sort((x, y) => Math.abs(volume(y)) - Math.abs(volume(x)))[0]; } catch (e) { if (globalThis.CADDEBUG) console.log(e); stop(no); }
    if (!(volume(b) > 0) || !new oc.BRepCheck_Analyzer(b.wrapped, true, false, false).IsValid()) stop(no); files.push({ key: q.key, name: q.name, color: q.color, shape: b }); now = replay([...now.steps, { op: 'import', keys: [q.key], name: q.name, id: q.key }], now.steps.length, now); return report(now); },
  try(q) { tried = { key: JSON.stringify([q.step, q.index]), state: plan(q) }; return report(tried.state, true); },
  settle() { return report(now); },                 // drop a preview
  do(q) { const s = tried?.key === JSON.stringify([q.step, q.index]) ? tried.state : plan(q); commit(s); return report(now); },
  run(q) { // several steps at once, as one undo
    let s = q.fresh ? { steps: [], snaps: [], looks: {} } : now; const known = linker(); q.steps.forEach((st, i) => { st = known({ ...st, id: 'b' + serial + (i ? '.' + i : '') }); const had = new Set(last(s).keys()); try { s = replay([...s.steps, st], s.steps.length, s); } catch (e) { stop(`Step ${i + 1}, ${TITLE[st.op] || st.op}: ${e.message}`); } if (st.name && st.color) for (const id of last(s).keys()) if (!had.has(id)) s.looks = { ...s.looks, [id]: { name: st.name, color: st.color } }; }); if (q.tint) for (const id of last(s).keys()) if (!last(now).has(id)) s.looks = { ...s.looks, [id]: { color: q.tint } }; commit(s); return report(now); },
  // Try a list of steps on its own, off to the side, and say how the part looks after each one. Steps marked soft may be left out.
  trial(q) {
    let m = new Map(), n = 0; const known = linker(), out = [], total = v => [...v.values()].reduce((t, s) => t + volume(s), 0); q.steps.forEach((raw, i) => { const st = known({ ...raw, id: 'w' + i }); let face = null, spots;
      try { const f = st.op === 'edges' ? st.edges?.[0]?.face : st.op === 'hollow' ? [].concat(st.open ?? 'top')[0] : st.face; if (f || ['hole', 'stamp', 'edges'].includes(st.op)) { const s = Array.isArray(f?.at) && !st.b && !st.ids && [...m.values()].find(b => { try { findFace(b, f); return true; } catch { return false; } }) || body(m, many(m, st)[0]); try { face = frame(s, f || 'top'); } catch (e) { if (st.op !== 'edges') throw e; } if (st.op === 'hole' || st.op === 'stamp') spots = (Array.isArray(st.at?.[0]) ? st.at : [st.at]).map(at => onFace(s, { ...st, at }).at); } const was = m, now = play(m, st); if (st.soft && q.volume && Math.abs(total(now) - q.volume) >= Math.abs(total(was) - q.volume)) return; m = now; }
      catch (e) { if (raw.soft || q.loose) { n++; return; } stop(`Step ${i + 1}, ${TITLE[st.op] || st.op}: ${e.message}`); }
      const all = [...m.values()], b = all.map(boundsOf); out.push({ i, face, at: spots, bodies: all.length, box: [[0, 1, 2].map(k => Math.min(...b.map(v => v[0][k]))), [0, 1, 2].map(k => Math.max(...b.map(v => v[1][k])))], sig: all.map(s => meshOf(0, s).sig).reduce((t, v) => t.map((x, k) => x + v[k])) }); });
    const pos = []; for (const s of m.values()) { const { pos: p, idx } = meshOf(0, s); for (const j of idx) pos.push(p[j * 3], p[j * 3 + 1], p[j * 3 + 2]); } return { steps: out, failed: n, pos: Float32Array.from(pos) }; },
  drop(q) { const list = now.steps.filter((_, i) => i !== q.index); commit(replay(list, q.index, now)); return report(now); },
  dress(q) { const looks = { ...now.looks }; for (const id of q.ids || [q.id]) looks[id] = { ...looks[id], ...q.look }; commit({ ...now, looks }); return report(now); },
  undo() { if (past.length) { next.push(now); now = past.pop(); } return report(now); },
  redo() { if (next.length) { past.push(now); now = next.pop(); } return report(now); },
  about(q) { // what was tapped, in exact numbers
    const s = body(last(now), q.id), f = facesOf(s)[q.face], t = f.geomType, ref = faceMark(s, q.face);
    if (t === 'PLANE') return { kind: 'flat', ref, normal: unit(ref.n), c: ref.c, right: upright(unit(ref.n)), openings: f.clone().innerWires().length, area: R.measureArea(f) };
    if (t === 'CYLINDRE' || t === 'CONE') { const g = feature(s, q.face); if (!g.whole) return { kind: 'corner', ref }; const mid = (g.segs[0].z[0] + g.segs.at(-1).z[1]) / 2; return { kind: g.hole ? 'hole' : 'post', ref, cone: g.seg.cone, dia: g.seg.r[0] * 2, long: g.segs.at(-1).z[1] - g.segs[0].z[0], axis: g.d, c: add(g.c, g.d, mid), lengths: g.segs.length, same: g.seg.cone ? 1 : alike(s, q.face).length }; }
    return { kind: 'curved', ref }; },
  edge(q) { const s = body(last(now), q.id), m = edgeMarks(s)[q.edge]; return { ref: m, len: m.l, line: m.k === 'LINE' }; },
  rim(q) { const s = body(last(now), q.id), E = edgesOf(s), f = facesOf(s)[q.face]; return { list: f.clone().outerWire().edges.map(e => E.findIndex(o => o.isSame(e))).filter(i => i >= 0) }; }, // the edges around a face
  shadow(q) { // corners of a face, to snap a sketch to
    const f = facesOf(body(last(now), q.id))[q.face]; return { pts: [f.clone().outerWire(), ...f.clone().innerWires()].flatMap(w => w.edges.flatMap(e => e.geomType === 'CIRCLE' && near(size(sub(v3(e.startPoint), v3(e.endPoint))), 0) ? [] : [v3(e.startPoint)])) }; },
  async step(q) { const ids = (q.ids || [...last(now).keys()]).filter(id => last(now).has(id)); if (!ids.length) stop('There is nothing to save.'); return { bytes: await stepOf(now, ids) }; },
  async keep() { // everything needed to open this project again with its steps
    const base = []; for (const f of files) if (now.steps.some(s => s.op === 'import' && s.keys.includes(f.key))) base.push({ key: f.key, name: f.name, color: f.color, step: await R.exportSTEP([{ shape: f.shape, name: f.name || 'Part' }], { unit: 'MM', modelUnit: 'MM' }).text() }); return { project: { app: 'cad-viewer', v: 1, steps: now.steps, looks: now.looks, base } }; },
  async load(q) { const p = q.project; if (p?.app !== 'cad-viewer' || !Array.isArray(p.steps)) stop('That is not a project from this app.'); await jobs.forget(); for (const b of p.base || []) { const s = solidsOf(await R.importSTEP(new Blob([b.step]))); if (s.length) files.push({ key: b.key, name: b.name, color: b.color, shape: s.length === 1 ? s[0] : R.makeCompound(s) }); } now = replay(p.steps, 0, { steps: [], snaps: [], looks: p.looks || {} }); serial = 1 + Math.max(0, ...p.steps.map(s => parseInt(String(s.id).slice(1)) || 0)); return report(now); },
  views() { // flat views for a drawing sheet
    const all = [...last(now).values()]; if (!all.length) stop('There is nothing to draw.'); const c = all.length === 1 ? all[0] : R.makeCompound(all), [lo, hi] = boxOf(c), out = {};
    for (const [k, dir, x] of [['front', [0, -1, 0], [1, 0, 0]], ['top', [0, 0, 1], [1, 0, 0]], ['right', [1, 0, 0], [0, 1, 0]], ['iso', unit([.8, -1, .7]), unit([1, .8, 0])]]) { const p = R.drawProjection(c, new R.ProjectionCamera([0, 0, 0], dir, x)), flat = d => { try { return d.toSVGPaths().flat(2); } catch { return []; } }; out[k] = { seen: flat(p.visible), hidden: k === 'iso' ? [] : flat(p.hidden) }; }
    const holes = []; for (const s of all) { const used = new Set(); for (const r of rounds(s)) if (r.hole && !used.has(r.i)) { const f = feature(s, r.i); if (!f?.whole) continue; f.segs.forEach(g => g.faces.forEach(i => used.add(i))); const straight = f.segs.filter(g => !g.cone).map(g => g.r[0]); if (straight.length) holes.push({ dia: Math.min(...straight) * 2, big: Math.max(...f.segs.flatMap(g => g.r)) * 2, long: f.segs.at(-1).z[1] - f.segs[0].z[0] }); } }
    return { views: out, size: sub(hi, lo), holes }; },
  forget() { files = []; now = { steps: [], snaps: [], looks: {} }; past = []; next = []; tried = null; seenBy.page = new Map(); return {}; },
};
let line = Promise.resolve();
export const run = q => (line = line.catch(() => {}).then(() => jobs[q.job](q)));
if (typeof WorkerGlobalScope !== 'undefined') onmessage = e => { const { tag, ...q } = e.data; run(q).then(r => postMessage({ ...r, tag, ok: true }), err => postMessage({ tag, ok: false, error: err instanceof Say ? err.message : 'That did not work.' })); };
