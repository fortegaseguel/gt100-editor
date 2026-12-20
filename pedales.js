// Qué enciende o apaga cada pedal. Usa la función propia del pedal y, para el resto, asignaciones (ASSIGN) libres.
import { $, S, T, LOCAL, api, attempt, dialog, get, word, chain, edit, esc, toast, changed, hooks } from './nucleo.js';
import { BLOCKS } from './iconos.js';
import { info, switchOf } from './cadena.js';

const FEET = { acc: { name: 'ACCEL/CTL', source: 'ACC/CTL PDL', own: 'CTL/EXP: ACCEL/CTL' }, loop: { name: 'PHRASE LOOP', source: 'P.LOOP PEDAL' }, sw: { name: 'Interruptor del pedal de expresión', source: 'EXP PDL SW', own: 'CTL/EXP: EXP SW' }, c1: { name: 'CTL 1 externo', source: 'SUB CTL1 PDL', own: 'CTL/EXP: SUB CTL1' }, c2: { name: 'CTL 2 externo', source: 'SUB CTL2 PDL', own: 'CTL/EXP: SUB CTL2' } };
const MAIN = ['acc', 'loop'], MORE = ['sw', 'c1', 'c2'], ALL = [...MAIN, ...MORE], N = [1, 2, 3, 4, 5, 6, 7, 8], FUNC = { 'DIVIDER: CH SELECT': 'DIV CH SELECT' }, TARGET = { 'DIVIDER: CH SELECT': 'DIVIDER: CHANNEL SELECT' };
const pathOf = id => id === 'amp' ? 'DIVIDER: CH SELECT' : switchOf(id), targetOf = path => TARGET[path] ? T.targets.indexOf(TARGET[path]) : T.targetPaths.indexOf(path), funcOf = path => FUNC[path] ?? path.replace(': ON/OFF', '');
const pathFrom = k => { const t = get(k + ': TARGET'); return Object.keys(TARGET).find(p => targetOf(p) === t) ?? T.targetPaths[t] ?? null; };
const titles = path => path === 'DIVIDER: CH SELECT' ? 'Canal A ↔ B' : info(+Object.keys(BLOCKS).find(id => switchOf(+id) === path)).label;
/** Asignaciones que no se tocan: las usa la pedalera MIDI del usuario. */
const kept = () => { try { return JSON.parse(localStorage.reservadas ?? '[5,6,7,8]'); } catch { return [5, 6, 7, 8]; } };
const free = () => N.filter(n => !get(`ASSIGN${n}: ON/OFF`) && !kept().includes(n));

/** Todo lo que mueve un pedal. `path` es null si no es encender o apagar un bloque. */
function links(foot) {
  const f = FEET[foot], out = []; if (f.own && get(f.own + ': FUNC')) { const name = word(f.own + ': FUNC'), path = blocks().map(b => b.path).find(p => funcOf(p) === name) ?? null; out.push({ k: f.own, own: true, path, text: name, lo: f.own + ': MIN', hi: f.own + ': MAX', mode: f.own + ': SRC MODE' }); }
  for (const n of N) { const k = 'ASSIGN' + n; if (get(k + ': ON/OFF') && word(k + ': SOURCE') === f.source) { const p = pathFrom(k), path = p && (p === 'DIVIDER: CH SELECT' || blocks().some(b => b.path === p)) ? p : null; out.push({ k, n, path, text: T.targets[get(k + ': TARGET')], lo: k + ': TARGET MIN', hi: k + ': TARGET MAX', mode: k + ': SOURCE MODE' }); } }
  return out;
}
let seen = null, shown = [];
function blocks() { const now = chain().join(); if (seen !== now) { seen = now; shown = [...chain().filter(id => id !== 2 && id !== 3 && id < 16 && switchOf(id) && targetOf(switchOf(id)) >= 0).map(id => ({ id, path: switchOf(id) })), { id: 'amp', path: 'DIVIDER: CH SELECT' }]; } return shown; }

function join(foot, path) {
  const f = FEET[foot], now = get(path), mine = links(foot), mode = mine.length ? get(mine[0].mode) : 1, fn = f.own ? T.by[f.own + ': FUNC'].enum.indexOf(funcOf(path)) : -1;
  if (fn > 0 && !get(f.own + ': FUNC')) return edit({ [f.own + ': FUNC']: fn, [f.own + ': MIN']: now, [f.own + ': MAX']: 1 - now, [f.own + ': SRC MODE']: mode });
  const n = free()[0]; if (!n) return toast(`No quedan asignaciones libres en este preset. Quita alguna en Pedales y asignaciones${kept().length ? `; las ${kept().join(', ')} están reservadas` : ''}.`, 'bad'); const k = 'ASSIGN' + n;
  edit({ [k + ': TARGET']: targetOf(path), [k + ': TARGET MIN']: now, [k + ': TARGET MAX']: 1 - now, [k + ': SOURCE']: T.by[k + ': SOURCE'].enum.indexOf(f.source), [k + ': SOURCE MODE']: mode, [k + ': ACT RANGE LO']: 0, [k + ': ACT RANGE HI']: 127, [k + ': ON/OFF']: 1 });
}
const off = l => ({ [l.own ? l.k + ': FUNC' : l.k + ': ON/OFF']: 0 });
/** Sin pisar, el bloque queda como está en el preset; al pisar, al revés. Si cambias el bloque, el pedal se acomoda. */
const follow = (path, v) => { const out = {}; for (const foot of ALL) for (const l of links(foot)) if (l.path === path && get(l.lo) + get(l.hi) === 1 && get(l.lo) !== v) { out[l.lo] = v; out[l.hi] = 1 - v; } return out; };
hooks.push(values => { let more = null; for (const k in values) if (/(: ON\/OFF|CH SELECT)$/.test(k) && !k.startsWith('ASSIGN')) more = { ...more, ...follow(k, +values[k]) }; return more ? { ...more, ...values } : values; });

/** Interruptores de los bloques: primero los que mueve un pedal o un controlador MIDI en el preset `m`, después el resto. */
export function switches(m = S.mem) {
  const was = S.mem, feet = new Set(); S.mem = m;
  try { for (const foot of ALL) for (const l of links(foot)) if (l.path) feet.add(l.path); for (const n of N) { const p = get(`ASSIGN${n}: ON/OFF`) && pathFrom('ASSIGN' + n); if (p && (p === 'DIVIDER: CH SELECT' || blocks().some(b => b.path === p))) feet.add(p); }
    const all = blocks().map(b => b.path); return { feet: [...feet].map(p => T.by[p].a), rest: all.filter(p => !feet.has(p)).map(p => T.by[p].a) }; } finally { S.mem = was; }
}

/** Lo mismo para un preset completo que todavía no se abre. */
export function realign(m) { const was = S.mem; S.mem = m; try { for (const b of blocks()) { const x = follow(b.path, get(b.path)); for (const k in x) { const p = T.by[k]; if (p.size === 1) m[p.a] = x[k]; else { m[p.a] = x[k] >> 7; m[p.a + 1] = x[k] & 127; } } } } finally { S.mem = was; } }

const act = (path, l) => { const a = get(l.lo), b = get(l.hi), ch = path === 'DIVIDER: CH SELECT'; return a === b ? 'no cambia' : ch ? `pasa al canal ${'AB'[b]}` : b ? 'se enciende' : 'se apaga'; };
// ---- ¿el pedal obedece al preset? Es un ajuste general de la pedalera: se lee de ella y se cambia solo si lo pides.
let feet = null, asked = 0;
async function look() {
  if (!LOCAL) return; if (!S.status.connected) { feet = null; asked = 0; return; } if (Date.now() - asked < 8000) return; asked = Date.now();
  const was = JSON.stringify(feet); try { feet = await api('feet'); } catch { feet = null; } if (JSON.stringify(feet) !== was) changed('panel');
}
const fixedName = () => feet?.fixed == null ? 'una función fija' : `<b>${esc(T.by['CTL/EXP: ACCEL/CTL: FUNC'].enum[feet.fixed] ?? 'una función fija')}</b>`;
const obeyNote = foot => {
  const f = FEET[foot], ok = feet?.[foot] ?? null;
  if (ok === true) return ''; if (ok === false) return `<div class="altered"><p><b>✕ ${esc(f.name)} no está obedeciendo al preset.</b> ${foot === 'loop' ? 'La pedalera lo usa para el looper (Phrase Loop).' : `La pedalera lo tiene en SYSTEM${foot === 'acc' ? `: hace ${fixedName()} en todos los presets` : ', con una función fija para todos los presets'}.`} Por eso tus asignaciones no responden.</p><button class="main" data-obey="${foot}">Hacer que obedezca</button></div>`;
  return foot === 'loop' ? '<p class="tip"><b>Si sigue activando el looper:</b> en la pedalera, botón SYSTEM, perilla 4 hasta PHRASE LOOP y perilla 8 (PEDAL FUNC) en OFF.</p>' : foot === 'acc' ? '<p class="note">Si ACCEL/CTL no responde, revisa en SYSTEM que su PREFERENCE esté en PATCH. En SYSTEM ignora lo que guarda el preset.</p>' : '';
};
const backNote = foot => feet?.[foot] === true && ['acc', 'loop'].includes(foot) ? `<p class="note">✓ Obedece a cada preset. <button class="link" data-unobey="${foot}">${foot === 'loop' ? 'Devolverlo al looper' : `Volver a ${fixedName().replace(/<\/?b>/g, '')} en todos`}</button></p>` : '';
function askObey(foot, on) {
  const name = esc(FEET[foot].name), d = dialog(`<h2>${on ? `¿Que ${name} obedezca al preset?` : `¿Devolver ${name} a su función fija?`}</h2><p>${on ? foot === 'loop' ? 'El pedal dejará de controlar el looper y hará lo que asignes en cada preset.' : `El pedal dejará de hacer ${foot === 'acc' ? fixedName() : 'su función fija'} en todos los presets y hará lo que diga cada uno. En los presets donde no tenga nada asignado, no hará nada.` : 'Las asignaciones de tus presets no se borran, pero el pedal las ignorará.'}</p><p class="note">Es un ajuste general de la pedalera, no del preset, así que no depende de WRITE. Puedes devolverlo desde Pedales y asignaciones.</p><div class="form end"><button data-close>Cancelar</button><button class="main" id="yes">${on ? 'Sí, que obedezca' : 'Sí, devolver'}</button></div>`);
  $('#yes').onclick = e => attempt(async () => { feet = await api('obey', { foot, on }); asked = Date.now(); d.close(); changed('panel'); toast(on ? `Listo: ${FEET[foot].name} ahora obedece a cada preset.` : `${FEET[foot].name} volvió a su función fija.`); }, e.target);
}
const chip = (foot, path, label, l) => `<button class="foot" aria-pressed="${!!l}" data-pedal="${foot}" data-block="${path}"><b>${l ? '✓ ' : ''}${esc(label)}</b><small>${l ? act(path, l) + ' al pisar' : 'sin asignar'}</small></button>`;
/** Para poner dentro de cada bloque. */
export function pedalBox(id) {
  look(); const path = pathOf(id); if (!path || targetOf(path) < 0) return ''; const at = foot => links(foot).find(l => l.path === path), list = ALL.filter(x => MAIN.includes(x) || at(x)); if (id === 'amp' && get('DIVIDER: MODE') && !list.some(at)) return '';
  const mates = list.filter(at).map(x => { const o = links(x).filter(l => l.path !== path); return o.length ? `${FEET[x].name} también cambia: ${o.map(l => l.path ? titles(l.path) : l.text).join(', ')}.` : ''; }).filter(Boolean).join(' ');
  return `<section class="group"><h3>${id === 'amp' ? 'Cambiar de canal con un pedal' : 'Encender o apagar con un pedal'}</h3><div class="feet">${list.map(x => chip(x, path, FEET[x].name, at(x))).join('')}</div>${mates ? `<p class="note">${esc(mates)}</p>` : ''}${list.filter(at).map(obeyNote).join('')}<div class="form"><button data-open2="pedals">Ver todos los pedales</button></div></section>`;
}
function card(foot) {
  const f = FEET[foot], mine = links(foot), other = mine.filter(l => !l.path), mode = mine.length ? get(mine[0].mode) : 1;
  return `<section class="group"><h3>${esc(f.name)}</h3>${mine.length || feet?.[foot] === false && MAIN.includes(foot) ? obeyNote(foot) : ''}<p class="note">Toca todos los bloques que debe cambiar a la vez.</p><div class="feet">${blocks().filter(b => b.id !== 'amp' || !get('DIVIDER: MODE') || mine.some(l => l.path === b.path)).map(b => chip(foot, b.path, titles(b.path), mine.find(l => l.path === b.path))).join('')}</div>
    ${other.length ? `<p class="warn">Este pedal además hace: ${other.map(l => `<b>${esc(l.text)}</b>`).join(', ')}. <button data-clear="${foot}">Quitar eso</button></p>` : ''}
    ${mine.length ? `<div class="seg" role="radiogroup" aria-label="Cómo actúa ${esc(f.name)}">${[[1, 'Pisar y queda'], [0, 'Solo mientras piso']].map(([v, t]) => `<button role="radio" aria-checked="${mode === v}" data-pmode="${v}" data-of="${foot}">${t}</button>`).join('')}</div>` : ''}${mine.length ? backNote(foot) : ''}</section>`;
}
export function pedalCards() {
  look();
  const r = kept(), n = free().length;
  return `<p class="note">Se guarda en este preset con WRITE. ${n ? `Quedan ${n} ${n === 1 ? 'asignación libre' : 'asignaciones libres'}.` : '<b>No quedan asignaciones libres.</b>'}</p>${MAIN.map(card).join('')}<details data-more="Otros pedales"><summary>Pedales externos e interruptor de expresión</summary>${MORE.map(card).join('')}</details>
    <section class="group"><h3>Asignaciones reservadas</h3><p class="note">La app no usa las marcadas con 🔒. Déjalas así si las ocupa tu pedalera MIDI.</p><div class="feet small">${N.map(i => `<button class="foot" aria-pressed="${r.includes(i)}" data-keep="${i}" aria-label="Asignación ${i}, ${r.includes(i) ? 'reservada' : 'disponible para la app'}"><b>${r.includes(i) ? '🔒 ' : ''}${i}</b><small>${get(`ASSIGN${i}: ON/OFF`) ? esc(word(`ASSIGN${i}: SOURCE`)) : 'sin usar'}</small></button>`).join('')}</div></section>`;
}
export function watchPedals(open) {
  $('#panel').addEventListener('click', e => {
    const b = e.target.closest('button'), d = b?.dataset; if (!b) return; if (d.obey) return askObey(d.obey, true); if (d.unobey) return askObey(d.unobey, false); if (d.open2) return open(d.open2);
    if (d.pedal) { const l = links(d.pedal).filter(l => l.path === d.block); l.length ? edit(Object.assign({}, ...l.map(off))) : join(d.pedal, d.block); }
    if (d.clear) edit(Object.assign({}, ...links(d.clear).filter(l => !l.path).map(off))); if (d.pmode) edit(Object.fromEntries(links(d.of).map(l => [l.mode, +d.pmode])));
    if (d.keep) { const n = +d.keep, r = kept(); localStorage.reservadas = JSON.stringify(r.includes(n) ? r.filter(x => x !== n) : [...r, n].sort()); changed('panel'); }
  });
}
