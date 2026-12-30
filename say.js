// Turns plain shop words into build steps, with no server and no key. Also writes the message to paste into any AI chat,
// and reads the recipe that comes back. The step format is described in RECIPES.md.
const FR = { '½': ' 1/2', '¼': ' 1/4', '¾': ' 3/4', '⅛': ' 1/8', '⅜': ' 3/8', '⅝': ' 5/8', '⅞': ' 7/8' };
const WORDS = { one: 1, a: 1, an: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };
const SCREW = { m2: 2.4, 'm2.5': 2.9, m3: 3.4, m4: 4.5, m5: 5.5, m6: 6.6, m8: 9, m10: 11, '#4': 3.251, '#6': 3.797, '#8': 4.496, '#10': 5.105, '#12': 5.791 };
const COLOR = { red: '#f0476c', orange: '#ff6b1a', yellow: '#ffd21f', green: '#2fc58b', blue: '#3aa6ff', purple: '#9b7bff', white: '#f4f6ff', black: '#23262e', gray: '#aab2c5', grey: '#aab2c5', silver: '#c9ced6', brown: '#9a6a42', pink: '#ff8fc0' };
const N = '(?:\\d+[ -]\\d+/\\d+|\\d+/\\d+|\\d*\\.?\\d+)', U = '(?: ?(?:mm|cm|inches|inch|in\\b|"|ft\\b|feet|foot|\'))?', Q = `(${N})(${U})`;

export function plain(text, unit) { // -> {steps, missed}
  let t = ' ' + text.toLowerCase().replace(/[½¼¾⅛⅜⅝⅞]/g, c => FR[c]).replace(/[“”″]/g, '"').replace(/[’′]/g, "'").replace(/[×✕]/g, 'x').replace(/⌀|ø/g, ' diameter ').replace(/–|—/g, '-').replace(/\s+/g, ' ') + ' ';
  // words in quotes are lettering: keep them exactly as typed
  const words = []; const src = text.replace(/[“”]/g, '"').replace(/[‘’]/g, "'"); for (const m of src.matchAll(/(?:words?|text|letters?|lettering|label|say(?:s|ing)?|name|reads?|engraved?|stamp(?:ed)?)\s*:?\s*["']([^"'\n]{1,60})["']/gi)) words.push(m[1]);
  for (const w of words) t = t.replace(new RegExp(`["']${w.toLowerCase().replace(/\s+/g, ' ').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']`), ' @@ ');
  t = t.replace(/(\d)\s*-\s*(\d+\/\d+)/g, '$1 $2').replace(/\bby\b/g, 'x').replace(new RegExp(`(${N}${U})\\s*x\\s*(?=${N})`, 'g'), '$1 x ');
  t = t.replace(/\b(\d+) (\d+\/\d+)((?: ?(?:in|inch|"))?) holes\b/g, '$1 holes $2$3'); // "4 3/16 holes" is four holes
  const base = /\d ?(?:mm|cm)\b/.test(t) ? 'mm' : /\d ?(?:inches|inch|in\b|")|\d\/\d/.test(t) ? 'in' : unit;
  const val = s => { s = s.trim(); const m = s.match(/^(\d+)[ -](\d+)\/(\d+)$/); if (m) return +m[1] + m[2] / m[3]; const f = s.match(/^(\d+)\/(\d+)$/); return f ? f[1] / f[2] : +s; };
  const mm = (n, u = '') => { u = u.trim() || base; const k = u === 'mm' ? 1 : u === 'cm' ? 10 : /^f|^'/.test(u) ? 304.8 : 25.4; return +(val(n) * k).toFixed(4); };
  const nums = s => [...s.matchAll(new RegExp(Q, 'g'))].map(m => mm(m[1], m[2]));
  // "4 in diameter" and "walls 2 mm" put the number on different sides, so each word has the side it is usually on.
  const after = (s, re, first) => { const lead = s.match(new RegExp(`(?:${re})\\s*(?:is|of|to|at|:|=)?\\s*${Q}`)), trail = s.match(new RegExp(`${Q}\\s*(?:${re})`)), m = first ? lead || trail : trail || lead; return m ? mm(m[1], m[2]) : null; };
  const steps = [], missed = []; let size = null, lastHole = null, w = 0; const add = s => (steps.push(s), s);
  const count = s => { const m = s.match(/(?:^|[^\d/.])(\d+)\s+(?!(?:mm|cm|in|inch|inches|ft|x|\d+\/)\b|")(?:[\w#."/ -]{0,24}?\s)?(?:holes?|slots?|copies|posts?|screws?)/) || s.match(new RegExp(`\\b(${Object.keys(WORDS).join('|')})\\b[^,]*?(?:holes?|slots?|copies|posts?|screws?)`)); return m ? +m[1] || WORDS[m[1]] || 1 : 1; };
  const parts = t.split(/[,;\n]|\.(?=\s|$)|\band then\b|\bthen\b|\bplus\b|\bwith\b|\band\b(?=\s+(?:a |an |the |round|bevel|chamfer|hollow|\d|one|two|three|four|six|put|add|cut|counter|text|words|make|color|paint|mirror))/).map(s => s.trim()).filter(Boolean);
  const tail = new RegExp(`^${N}${U}\\s*(?:od|id|thick|tall|high|long|wide|deep|diameter|dia|inside|outside|walls?)$`); for (let i = 1; i < parts.length; i++) if (tail.test(parts[i])) { parts.splice(i - 1, 2, parts[i - 1] + ' ' + parts[i]); i--; } // "washer 1 in od, 3/8 id"
  for (let c of parts) {
    c = c.replace(/^(?:please |can you |could you |i (?:want|need) |give me |make(?: me)? |create |build |draw |and |add |put |also )+/g, '').replace(/^(?:a|an|the) /, ''); if (!c || /^(?:thanks|thank you|please)$/.test(c)) continue;
    const dims = c.match(new RegExp(`${Q}(?:\\s*(?:wide|long|deep|tall|high|thick))? x ${Q}(?:\\s*(?:wide|long|deep|tall|high|thick))?(?: x ${Q})?`)), n = nums(c.replace(/#\d+|\bm\d+(?:\.\d)?\b/g, ' ')), hue = Object.keys(COLOR).find(k => new RegExp(`\\b${k}\\b`).test(c));
    if (hue && /^(?:color|paint|make it|it )|^\w+$/.test(c) && !n.length) { if (steps.length) steps[0].tint = COLOR[hue]; else missed.push(c); continue; }
    if (/\b(?:hollow|shell)\b/.test(c) || (/\bwalls?\b/.test(c) && size && !dims)) { const v = after(c, 'walls?', true) ?? n[0]; if (v && steps.length) { add({ op: 'hollow', t: v, open: /closed/.test(c) ? [] : 'top' }); continue; } }
    if (/\bround(?:ed)?\b.*\b(?:corner|edge)|\bfillet|\bradius(?:ed)?\b.*\bcorner|\b(?:corner|edge)s?\b.*\bround|\bbevel|\bchamfer/.test(c) && size) { const v = n[0]; if (v) { add({ op: 'edges', edges: /top/.test(c) ? 'top' : /bottom/.test(c) ? 'bottom' : /all|every/.test(c) ? 'all' : /corner|vertical/.test(c) ? 'vertical' : 'top', r: v, ...(/bevel|chamfer/.test(c) ? { bevel: true } : {}) }); continue; } }
    if (/\bcounter ?(?:sink|sunk|bore|bored)/.test(c) && lastHole && !/\bholes?\b.*\d/.test(c)) { headed(lastHole, c, n); continue; }
    if (/\bholes?\b|\bdrill/.test(c)) {
      const sc = c.match(/#\d+|\bm\d+(?:\.\d)?\b/), k = count(c), inset = after(c, 'inset|in from (?:the |each )?(?:edges?|sides?|corners?)|from (?:the |each )?(?:edges?|sides?|corners?)', /inset/.test(c)), ringD = c.match(new RegExp(`${Q}\\s*(?:bolt )?(?:circle|ring|pattern)`)) || c.match(new RegExp(`(?:circle|ring)\\s*(?:of)?\\s*${Q}`)), gap = after(c, 'apart|spacing|spaced|on centers?|centers', /spac/.test(c)), at = c.match(new RegExp(`\\bat\\s+(-?)${Q}\\s*(?:x|,|/)?\\s+(-?)${Q}`));
      let left = c.replace(/#\d+|\bm\d+(?:\.\d)?\b/g, ' ').replace(new RegExp(`(^|[^\\d/.])\\d+\\s+(?!(?:mm|cm|in|inch|inches|ft|x)\\b)(?=(?:[a-z]+\\s+)*holes?)`), '$1 '); const skip = new Set([inset, gap, ringD && mm(ringD[1], ringD[2])].filter(v => v != null)); const cand = nums(left).filter(v => !skip.has(v));
      const dia = sc && SCREW[sc[0]] ? SCREW[sc[0]] : after(c, 'diameter|dia\\b') ?? cand[0]; if (!dia || !size) { missed.push(c); continue; }
      const h = { op: 'hole', face: 'top', dia }; const deep = after(c, 'deep'); if (deep) h.deep = deep; let spots = [[0, 0]];
      if (ringD) { const r = mm(ringD[1], ringD[2]) / 2; spots = Array.from({ length: k }, (_, i) => [+(r * Math.cos(i * 2 * Math.PI / k)).toFixed(4), +(r * Math.sin(i * 2 * Math.PI / k)).toFixed(4)]); }
      else if (at) spots = [[(at[1] ? -1 : 1) * mm(at[2], at[3]), (at[4] ? -1 : 1) * mm(at[5], at[6])]];
      else if (/corner/.test(c) || (k === 4 && !gap && !/center|middle|row/.test(c))) { const i = inset ?? Math.max(dia * 1.5, Math.min(size[0], size[1]) * .1), x = size[0] / 2 - i, y = size[1] / 2 - i; spots = [[x, y], [-x, y], [-x, -y], [x, -y]].map(p => p.map(v => +v.toFixed(4))); }
      else if (k > 1) { const s = gap ?? size[0] / k; spots = Array.from({ length: k }, (_, i) => [+((i - (k - 1) / 2) * s).toFixed(4), 0]); }
      h.at = spots; lastHole = add(h); if (/counter ?(?:sink|sunk|bore)/.test(c)) headed(h, c, []); continue;
    }
    if (/@@/.test(c)) { const v = after(c, 'tall|high|letters') ?? n[0] ?? (size ? Math.min(size[0], size[1]) * .18 : 8); add({ op: 'stamp', face: /front/.test(c) ? 'front' : 'top', shape: { t: 'text', text: words[w++], h: v }, h: 1, ...(/cut|engrave|carve|sunk|into/.test(c) ? { cut: true } : {}) }); continue; }
    if (/\bslot\b/.test(c) && size && dims) { add({ op: 'stamp', face: 'top', shape: { t: 'slot', w: Math.max(mm(dims[1], dims[2]), mm(dims[3], dims[4])), h: Math.min(mm(dims[1], dims[2]), mm(dims[3], dims[4])) }, cut: true, through: true }); continue; }
    if (/\b(?:window|opening|cut ?out|cutout|pocket|recess)\b/.test(c) && size && (dims || n[0])) { const deep = after(c, 'deep'), sq = dims ? [mm(dims[1], dims[2]), mm(dims[3], dims[4])] : [n[0], n[0]]; add({ op: 'stamp', face: 'top', shape: /round|circle/.test(c) ? { t: 'circle', d: sq[0] } : { t: 'rect', w: sq[0], h: sq[1] }, cut: true, ...(deep || /pocket|recess/.test(c) ? { h: deep || (dims?.[5] ? mm(dims[5], dims[6]) : size[2] / 2) } : { through: true }) }); continue; }
    if (/\bpost\b|\bboss\b|\bpeg\b|\bstud\b/.test(c) && size && n.length >= 2) { add({ op: 'stamp', face: 'top', shape: { t: 'circle', d: n[0] }, h: n[1] }); continue; }
    if (/\bmirror/.test(c) && steps.length) { add({ op: 'mirror', axis: /front|back/.test(c) ? 'y' : 'x', at: 0, join: true }); continue; }
    if (/\bcop(?:y|ies)\b/.test(c) && steps.length) { const k = count(c), s = after(c, 'apart|spaced|spacing', /spac/.test(c)) ?? size[0] * 1.2; add({ op: 'pattern', n: k + (/more|extra/.test(c) ? 1 : 0) || 2, by: [s, 0, 0] }); continue; }
    if (/\b(?:sphere|ball)\b/.test(c) && n[0]) { size = [n[0], n[0], n[0]]; add({ op: 'sphere', dia: n[0], mode: 'new' }); continue; }
    if (/\b(?:cylinder|rod|disc|disk|puck|round|post|pin|dowel|tube|pipe|spacer|washer|bushing|ring|cone|knob)\b/.test(c) && n.length) {
      const h = after(c, 'tall|high|long|thick|height|length') ?? n.at(-1), inner = after(c, 'id\\b|inside|bore|inner'), wl = after(c, 'walls?', true), d = after(c, 'od\\b|outside|outer|diameter|dia\\b|round') ?? n.find(v => v !== inner) ?? n[0], bore = inner ?? (/tube|pipe|spacer|washer|bushing|ring/.test(c) && n.length >= 3 ? n[1] : null) ?? (wl ? d - 2 * wl : null);
      add({ op: 'cylinder', dia: d, h, ...(/cone/.test(c) ? { top: n.length >= 3 ? n[1] : 0 } : {}), mode: 'new' }); size = [d, d, h]; if (bore) lastHole = add({ op: 'hole', face: 'top', at: [[0, 0]], dia: bore }); continue;
    }
    if (/\bcube\b/.test(c) && n[0]) { size = [n[0], n[0], n[0]]; add({ op: 'block', w: n[0], d: n[0], h: n[0], mode: 'new' }); continue; }
    if (dims) {
      const a = [mm(dims[1], dims[2]), mm(dims[3], dims[4])]; let h = dims[5] ? mm(dims[5], dims[6]) : after(c, 'thick|tall|high|deep') ?? 3; const wl = after(c, 'walls?', true); size = [...a, h]; add({ op: 'block', w: a[0], d: a[1], h, mode: 'new', ...(wl ? { wall: wl } : {}) }); if (hue) steps.at(-1).tint = COLOR[hue]; continue;
    }
    if (/\b(?:thick|tall|high|deep)\b/.test(c) && n[0] && size && steps[0].op === 'block') { steps[0].h = size[2] = n[0]; continue; }
    if (/\bwide|long|square\b/.test(c) && n[0] && !size) { size = [n[0], n[0], 3]; add({ op: 'block', w: n[0], d: n[0], h: 3, mode: 'new' }); continue; }
    missed.push(c.replace(/@@/g, '“' + (words[w] || '') + '”'));
  }
  function headed(h, c, n) { h.head = n[0] && n[0] > h.dia ? n[0] : +(h.dia * 2).toFixed(3); if (/bore/.test(c)) h.bore = n[1] || +(h.dia * .9).toFixed(3); else h.sink = base === 'in' ? 82 : 90; }
  const tint = steps.find(s => s.tint)?.tint; steps.forEach(s => delete s.tint); return { steps, missed, tint };
}

const OPS = ['block', 'cylinder', 'sphere', 'sketch', 'stamp', 'hole', 'edges', 'hollow', 'combine', 'move', 'pattern', 'mirror', 'split', 'scale', 'remove', 'push'];
const LEN = new Set('w d h r wall dia top x y deep head bore t by by2 at o'.split(' ')), KEEPNUM = new Set(['n', 'a', 'angle', 'sink', 'k', 'n2']);
export function recipe(text) { // the JSON an AI chat gives back, however it is wrapped
  let s = text.replace(/[“”]/g, '"').replace(/```(?:json)?/gi, '\n'), at = s.search(/[{[]/); if (at < 0) return null; let r = null;
  for (let end = s.length; end > at && !r; end--) { if (!/[}\]]/.test(s[end - 1])) continue; try { r = JSON.parse(s.slice(at, end).replace(/^\s*\/\/.*$/gm, '').replace(/,\s*([}\]])/g, '$1')); } catch {} if (s.length - end > 4000) break; }
  if (!r) return /"op"\s*:/.test(s) ? { error: 'That looks like a recipe, but part of it is missing or broken. Copy the whole answer and paste it again.' } : null; if (Array.isArray(r)) r = { steps: r }; if (!Array.isArray(r.steps)) return { error: 'That recipe has no steps in it.' };
  const inch = /^in/i.test(r.units || ''), conv = (v, k) => typeof v === 'number' ? (inch && !KEEPNUM.has(k) ? v * 25.4 : v) : Array.isArray(v) ? v.map(o => conv(o, k)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([q, o]) => [q, q === 'pts' ? o.map(p => [conv(p[0], 'x'), conv(p[1], 'x'), p[2] || 0]) : LEN.has(q) || q === 'shapes' || q === 'shape' || q === 'p' || q === 'about' ? conv(o, q) : o])) : v;
  const steps = []; for (const st of r.steps.slice(0, 200)) { if (!st || !OPS.includes(st.op)) return { error: `The recipe uses “${String(st?.op).slice(0, 30)}”, which this app does not have.` }; const o = {}; for (const [k, v] of Object.entries(st)) if (k !== 'v' && k !== 'id') o[k] = LEN.has(k) && !(k === 'at' && ['mirror', 'split'].includes(st.op) && typeof v !== 'number') || ['shape', 'shapes', 'about'].includes(k) ? conv(v, k) : v; steps.push(o); }
  return { steps, name: typeof r.name === 'string' ? r.name.slice(0, 60) : '', add: r.add === true };
}

export const askAI = (want, now) => `You are helping me make a 3D part in my CAD app. Answer with ONE JSON code block and nothing else. The app builds exactly what the JSON says.

What I want: ${want || '(describe the part here, with sizes)'}

Format: {"name":"...","units":"mm" or "in","steps":[...]}
X is right, Y is away from me, Z is up. Parts sit on Z=0, centered on X=0 Y=0. "at" for a block or cylinder is the center of its bottom. Angles are degrees. Use plain numbers, no math. Work out every position so features really touch and nothing floats.

Steps, in order:
{"op":"block","as":"base","w":80,"d":50,"h":10,"r":5,"at":[0,0,0],"mode":"new"}  r = corner radius. "wall":2 makes an open-top box. mode: new, add (join) or cut. For add or cut, "b":"base" names the part.
{"op":"cylinder","dia":20,"h":30,"top":20,"axis":"z","at":[0,0,10],"mode":"add","b":"base"}  top = top diameter, for cones.
{"op":"sphere","dia":20,"at":[0,0,0],"mode":"new"}
{"op":"hole","b":"base","face":"top","at":[[30,15],[-30,15]],"dia":4.5,"deep":5,"head":9,"sink":90}  at counts from the middle of the part. Leave out deep to go through. sink = countersink angle, or use "bore":4 for a flat recess.
{"op":"stamp","b":"base","face":"front","at":[0,0],"shape":{"t":"rect","w":20,"h":10,"r":2,"a":0},"h":3,"cut":true,"through":true}  raises a shape from a face, or cuts it. Shapes: rect, circle (d), slot (w,h), hex (d), text (text,h). Faces: top bottom front back left right.
{"op":"sketch","o":[0,0,0],"n":[0,0,1],"x":[1,0,0],"shapes":[{"t":"path","pts":[[0,0],[40,0],[40,10,0.5],[0,20]],"r":2}],"h":5,"mode":"new"}  pulls an outline along n. A third number bends the line to the next point (1 = half circle). Shapes inside a shape become openings. "do":"spin","about":{"p":[0,0],"d":[0,1]},"angle":360 spins it instead.
{"op":"edges","b":"base","edges":"vertical","r":3,"bevel":false}  edges: all, top, bottom, vertical. Keep r under half the thickness.
{"op":"hollow","b":"base","t":2,"open":"top"}
{"op":"move","ids":["base"],"by":[10,0,0],"axis":"z","angle":90,"copy":false}
{"op":"pattern","ids":["base"],"n":4,"by":[20,0,0],"join":true}  or "kind":"ring","axis":"z","at":[0,0,0]
{"op":"mirror","ids":["base"],"axis":"x","at":0,"join":true}
{"op":"combine","ids":["a","b"],"kind":"join"}  kind: join, cut, common
Round or bevel edges last.${now ? `\n\nThe part as it is now, as steps. Give me the full new recipe with my change made:\n${now}` : ''}`;
