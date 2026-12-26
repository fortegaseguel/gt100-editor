// Estado del preset que se edita, historial y comunicación con el servidor.
export const $ = s => document.querySelector(s);
export const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const T = { params: [], by: {}, targets: [], targetPaths: [], zones: [], bands: [] };
export const S = { mem: {}, name: '', slot: null, saved: '', past: [], future: [], selected: 'amp', status: {}, names: {}, live: false, estimate: null, view: null, drafts: {}, screen: 'chain', solo: new Set() };
const listeners = []; export const onChange = f => listeners.push(f);
export const changed = why => listeners.forEach(f => f(why));

// En el teléfono no hay servidor: las mismas órdenes las atiende local.js.
export const LOCAL = document.querySelector('meta[name=modo]')?.content === 'telefono';
// Sin tipos, Android ofrece la cámara y las fotos. Con tipos de documento, o mejor con su selector, abre los archivos.
export const FILES = 'application/octet-stream,application/json,text/plain,.nam,.tsl,.syx';
if (LOCAL && globalThis.showOpenFilePicker) document.addEventListener('click', async e => {
  const i = e.target; if (i.type !== 'file' || i.dataset.plain) return; e.preventDefault();
  try { const hs = await showOpenFilePicker({ multiple: i.multiple }), d = new DataTransfer(); for (const h of hs) d.items.add(await h.getFile()); i.files = d.files; i.dispatchEvent(new Event('change', { bubbles: true })); }
  catch (x) { if (x.name !== 'AbortError') { i.dataset.plain = 1; i.click(); } }
});
export const local = LOCAL ? import('./local.js') : null;
export const state = async () => LOCAL ? (await local).state() : (await fetch('/api/state')).json();
export async function api(name, body = {}, raw = false) {
  if (LOCAL) return (await local).call(name, body);
  let r;
  try { r = await fetch('/api/' + name, { method: 'POST', body: body instanceof Blob ? body : JSON.stringify(body) }); } catch { throw new Error('No hay conexión con el programa. Revisa que siga abierto en el computador.'); }
  if (raw && r.ok) return r;
  const j = await r.json().catch(() => ({ error: 'Respuesta inesperada del programa.' }));
  if (!r.ok) throw new Error(j.error || 'No se pudo completar.');
  return j;
}
export async function loadTable() { const t = LOCAL ? await (await local).table() : await (await fetch('/api/params')).json(); Object.assign(T, t); t.params.forEach(p => T.by[p.path] = p); }

// ---- patch
export const toHex = (mem = S.mem) => {
  const pages = {}; for (let p = 0; p < 17; p++) { let h = ''; for (let i = 0; i < 128; i++) h += (mem[p * 256 + i] ?? 255).toString(16).padStart(2, '0'); pages[p] = h; } return pages;
};
export const fromHex = pages => { const m = {}; for (const p in pages) for (let i = 0; i < 128; i++) { const v = parseInt(pages[p].substr(i * 2, 2), 16); if (v < 128) m[p * 256 + i] = v; } return m; };
const snap = () => JSON.stringify(S.mem);
export const param = p => typeof p === 'string' ? T.by[p] : p;
export const get = p => { p = param(p); return p.size === 1 ? S.mem[p.a] : S.mem[p.a] * 128 + S.mem[p.a + 1]; };
export const word = p => { p = param(p); return p.enum?.[get(p)] ?? `código ${get(p)}`; };
function put(p, v) { p = param(p); if (p.size === 1) S.mem[p.a] = v; else { S.mem[p.a] = v >> 7; S.mem[p.a + 1] = v & 127; } }
export const chain = () => Array.from({ length: 20 }, (_, i) => S.mem[0x720 + i]);
export const patchName = () => Array.from({ length: 16 }, (_, i) => String.fromCharCode(S.mem[i])).join('').trimEnd();
export const isDirty = () => snap() !== S.saved;

let group = null, groupTime = 0;
// Los movimientos seguidos de un mismo control cuentan como un solo paso para Deshacer.
function remember(tag) { const now = Date.now(); if (!tag || tag !== group || now - groupTime > 900) { S.past.push({ mem: snap(), slot: S.slot, saved: S.saved }); if (S.past.length > 120) S.past.shift(); } group = tag; groupTime = now; S.future = []; }
/** Ajustes que deben acompañar a un cambio, como el pedal que enciende ese bloque. */
export const hooks = [];
export function edit(values, tag = null, why = 'edit') { for (const h of hooks) values = h(values); remember(tag); for (const k in values) put(k, values[k]); changed(why); }
export function setChain(order, why = 'chain') { remember(null); order.forEach((x, i) => S.mem[0x720 + i] = x); changed(why); }
export function setName(text) { remember('name'); text = text.padEnd(16).slice(0, 16); for (let i = 0; i < 16; i++) { const c = text.charCodeAt(i); S.mem[i] = c >= 32 && c <= 125 ? c : 63; } changed('name'); }
export function replace(pages, { slot = S.slot, saved = false, base = null, first = false } = {}) { if (!first) remember(null); S.mem = fromHex(pages); S.slot = slot; if (saved) S.saved = snap(); else if (base) S.saved = JSON.stringify(fromHex(base)); changed('load'); }
export function markSaved() { S.saved = snap(); changed('saved'); }
function travel(from, to) { const x = from.pop(); if (!x) return; to.push({ mem: snap(), slot: S.slot, saved: S.saved }); S.mem = JSON.parse(x.mem); S.slot = x.slot; S.saved = x.saved; group = null; S.travel = true; changed('load'); S.travel = false; }
/** Igual para el oído y para la pedalera: no mira los bytes sin documentar. */
export const alike = (a, b) => T.params.every(p => a[p.a] === b[p.a] && (p.size === 1 || a[p.a + 1] === b[p.a + 1])) && Array.from({ length: 16 }, (_, i) => i).every(i => a[i] === b[i]) && Array.from({ length: 20 }, (_, i) => 0x720 + i).every(i => a[i] === b[i]);
export const snapshot = snap;
export const undo = () => travel(S.past, S.future), redo = () => travel(S.future, S.past);

// ---- textos
export function show(p, v = get(p)) {
  p = param(p);
  if (p.enum) return p.enum[v] ?? `código ${v}`;
  if (p.big) return T.targets[v] || `código ${v}`;
  if (p.tail && v >= p.tail0) return '♪ ' + p.tail[v - p.tail0];
  const n = p.num; if (!n) return String(v); if (v > n.hi) return `código ${v}`;
  const x = n.a + (v - n.lo) * (n.b - n.a) / (n.hi - n.lo); return (n.sign && x > 0 ? '+' : '') + x.toFixed(n.dec) + (n.unit ? (n.unit === '"' || n.unit === '%' ? '' : ' ') + n.unit : '');
}
export const unshow = (p, text) => { const n = p.num, x = parseFloat(String(text).replace(',', '.')); if (!n || Number.isNaN(x)) return null; return Math.max(p.lo, Math.min(n.hi, Math.round(n.lo + (x - n.a) * (n.hi - n.lo) / (n.b - n.a)))); };
export const place = i => i == null ? '' : `${i < 200 ? 'U' : 'P'}${String(Math.floor(i % 200 / 4) + 1).padStart(2, '0')}-${i % 4 + 1}`;

// ---- avisos y diálogos
let timer;
export function toast(text, kind = '') { const t = $('#toast'); t.textContent = text; t.className = 'on ' + kind; clearTimeout(timer); timer = setTimeout(() => t.className = '', kind === 'bad' ? 9000 : 4500); }
export const attempt = async (work, button) => { if (button) button.disabled = true; try { return await work(); } catch (e) { toast(e.message, 'bad'); } finally { if (button) button.disabled = false; } };
export function dialog(html, cls = '') { const d = $('#dialog'); d.className = cls; d.innerHTML = html; if (!d.open) d.showModal(); d.querySelectorAll('[data-close]').forEach(b => b.onclick = () => d.close()); return d; }
$('#dialog').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close(); });
