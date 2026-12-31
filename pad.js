// The number pad. On a phone it stands in for the keyboard, so the size being typed, the size the lesson asks for and the part all stay in view.
const $ = id => document.getElementById(id);
export const touchy = () => matchMedia('(pointer:coarse)').matches;
export function numberPad({ el, icon, inch, wants, shown, resize }) { // wants(): what the lesson asks for, by field
  let id = '', last = null, text = '', fresh = true, box = null; const names = new Map();
  const field = (k = id) => $(k) || (k === id ? last : null), all = () => [...document.querySelectorAll('#card input[data-pad]')];
  const goal = k => wants()[k.slice(2)], fits = k => { const g = goal(k), i = field(k); return g !== undefined && !!i && Math.abs(i.pad.value() - g) <= .02; };
  const left = () => all().map(i => i.id).filter(k => goal(k) !== undefined && !fits(k));
  function put(t) { const i = field(); text = t; fresh = false; i.value = t; i.oninput(); paint(); }
  function press(k) {
    if (k === 'back') return put(fresh ? '' : text.slice(0, -1)); if (k === 'sign') return put(/^[-−]/.test(text) ? text.slice(1) : '-' + text);
    const t = fresh ? '' : text; if (t.length >= 14 || (k === '.' && /\.\d*$/.test(t)) || (k === '/' && (/\//.test(t) || !/\d$/.test(t))) || (k === ' ' && !/^-?\d+$/.test(t))) return; put(t + k); }
  function settle() { const i = field(); if (i) i.onblur?.(); }
  function next() { const l = left(); if (Object.keys(wants()).length) { if (!l.length) return close(); const a = all().map(i => i.id), from = a.indexOf(id); return open(l.find(k => a.indexOf(k) > from) || l[0]); } const a = all(), k = a.findIndex(i => i.id === id); return a[k + 1] ? open(a[k + 1].id) : close(); }
  function open(k) {
    if (id && id !== k) settle(); id = k; last = field(k); text = last.value; fresh = true; document.activeElement?.blur?.(); const first = !document.body.classList.contains('typing'); document.body.classList.add('typing'); $('pad').hidden = false; if (first || !box) build(); paint(); if (first) resize(); }
  function close() { if (!id) return; settle(); id = ''; last = null; $('pad').hidden = true; document.body.classList.remove('typing'); resize(); }
  function build() {
    const key = (t, k, cls = '') => { const b = el('button', { type: 'button', className: cls }); b.append(t); b.setAttribute('aria-label', { back: 'Delete', sign: 'Plus or minus', ' ': 'Space, for a fraction', '/': 'Over, for a fraction', '.': 'Point' }[k] || k); b.onclick = () => press(k); return b; };
    const bs = key('⌫', 'back', 'alt'), sg = key('+ / −', 'sign', 'alt small'), sl = inch() ? key('/', '/', 'alt') : el('i'), sp = inch() ? key('space', ' ', 'alt small') : el('i'), go = el('button', { type: 'button', id: 'padgo', className: 'hot' }), n = '789456123'.split('').map(d => key(d, d)); go.onclick = next;
    const x = el('button', { type: 'button', id: 'padx', innerHTML: icon('no', 18) }); x.setAttribute('aria-label', 'Close the number pad'); x.onclick = close; const use = el('button', { type: 'button', id: 'paduse' }); use.onclick = () => { const g = goal(id); if (g !== undefined) put(field().pad.show(g)); fresh = true; };
    box = $('pad'); box.replaceChildren(el('div', { id: 'padtop' }, el('div', {}, el('span', { id: 'padname' }), el('output', { id: 'padval' })), use, x), el('div', { id: 'padlist', className: 'strip' }), el('div', { id: 'padkeys' }, ...n.slice(0, 3), bs, ...n.slice(3, 6), sg, ...n.slice(6, 9), sl, key('.', '.'), key('0', '0'), sp, go)); }
  function paint() {
    const i = field(); if (!id || !i || !box) return; const g = goal(id), good = fits(id), bad = !!text && !Number.isFinite(i.pad.value()); $('padname').textContent = i.pad.label; const v = $('padval'); v.textContent = text.replace('-', '−') || '…'; v.className = (good ? 'good' : bad ? 'bad' : '') + (fresh ? ' fresh' : '');
    const u = $('paduse'); u.hidden = g === undefined; if (g !== undefined) { u.textContent = good ? '✓ Matches' : 'Needs ' + i.pad.show(g); u.classList.toggle('did', good); }
    const list = $('padlist'), a = all(), at = list.scrollLeft; list.replaceChildren(...a.map(q => { const k = q.id, ok = fits(k), b = el('button', { type: 'button', className: (k === id ? 'now' : '') + (goal(k) !== undefined ? ok ? ' did' : ' todo' : '') }); b.append(q.pad.short + ' ', el('b', { textContent: (k === id ? text.replace('-', '−') : q.value) || '…' })); b.onclick = () => open(k); return b; })); list.hidden = a.length < 2; list.scrollLeft = at; const c = list.querySelector('.now'); if (c) { const L = c.offsetLeft - list.offsetLeft; if (L < at || L + c.offsetWidth > at + list.clientWidth) list.scrollLeft = L - 20; }
    const l = left().filter(k => k !== id), more = Object.keys(wants()).length ? l.length || !good : a.at(-1)?.id !== id; $('padgo').textContent = more ? 'Next' : 'Done'; }
  addEventListener('keydown', e => { if (!id || e.metaKey || e.ctrlKey) return; const k = e.key; if (/^[\d./ ]$/.test(k)) press(k); else if (k === '-') press('sign'); else if (k === 'Backspace') press('back'); else if (k === 'Enter' || k === 'Tab') next(); else if (k === 'Escape') close(); else return; e.preventDefault(); e.stopImmediatePropagation(); }, true); // a real keyboard still works
  return { open, close, paint, check: () => { if (id && !$(id)) close(); else if (id) paint(); }, live: () => !!id }; }
