// Qué enciende o apaga cada pedal. Usa la función propia del pedal y, para el resto, asignaciones (ASSIGN) libres.
import { $, S, T, LOCAL, api, attempt, dialog, get, word, chain, edit as put, esc, toast, changed, hooks, show } from './nucleo.js';
import { BLOCKS, fxInfo } from './iconos.js';
import { info, switchOf } from './cadena.js';

const FEET = { acc: { name: 'ACCEL/CTL', source: 'ACC/CTL PDL', own: 'CTL/EXP: ACCEL/CTL' }, loop: { name: 'Phrase Loop', source: 'P.LOOP PEDAL' }, exp: { name: 'Pedal de expresión', source: 'EXP PEDAL', cont: 'CTL/EXP: EXP' }, sw: { name: 'Interruptor del pedal de expresión', source: 'EXP PDL SW', own: 'CTL/EXP: EXP SW' }, c1: { name: 'CTL 1', source: 'SUB CTL1 PDL', own: 'CTL/EXP: SUB CTL1' }, c2: { name: 'CTL 2', source: 'SUB CTL2 PDL', own: 'CTL/EXP: SUB CTL2' }, sexp: { name: 'Pedal de expresión externo', source: 'SUB EXP PDL', cont: 'CTL/EXP: SUB EXP' } };
const MAIN = ['acc', 'loop'], MORE = ['sw', 'c1', 'c2', 'exp', 'sexp'], ALL = [...MAIN, ...MORE], N = [1, 2, 3, 4, 5, 6, 7, 8], TUNER = 'TUNER: TUNER SW', AMP = 'PREAMP: ON/OFF', ACC = 'ACCEL: ON/OFF', FUNC = { 'DIVIDER: CH SELECT': 'DIV CH SELECT', [TUNER]: 'TUNER', [AMP]: 'PREAMP', [ACC]: 'ACCEL' }, TARGET = { 'DIVIDER: CH SELECT': 'DIVIDER: CHANNEL SELECT', [TUNER]: TUNER, [AMP]: AMP, [ACC]: ACC };
const pathOf = id => id === 'amp' ? 'DIVIDER: CH SELECT' : switchOf(id), targetOf = path => TARGET[path] ? T.targets.indexOf(TARGET[path]) : T.targetPaths.indexOf(path), funcOf = path => FUNC[path] ?? path.replace(': ON/OFF', '');
const pathFrom = k => { const t = get(k + ': TARGET'); return Object.keys(TARGET).find(p => targetOf(p) === t) ?? T.targetPaths[t] ?? null; };
const titles = path => path === TUNER ? 'Afinador' : path === AMP ? 'Ampli (encender/apagar)' : path === ACC ? 'Accel' : path === 'DIVIDER: CH SELECT' ? 'Canal A ↔ B' : info(+Object.keys(BLOCKS).find(id => switchOf(+id) === path)).label;
/** Asignaciones que no se tocan: las usa la pedalera MIDI del usuario. */
// Candados: el usuario bloquea una asignación ya fijada para no cambiarla sin querer. Por preset y apagados por defecto.
const locks = () => { try { return JSON.parse(localStorage.candados || '{}'); } catch { return {}; } }, lockKey = () => String(S.slot ?? 'sin posición');
export const kept = () => locks()[lockKey()] ?? [];
const toggleLock = n => { const all = locks(), k = lockKey(), r = all[k] ?? []; all[k] = r.includes(n) ? r.filter(x => x !== n) : [...r, n].sort(); if (!all[k].length) delete all[k]; localStorage.candados = JSON.stringify(all); changed('panel'); };
const lockedMsg = n => `La asignación ${n} está bloqueada 🔒. Desbloquéala dentro de la asignación para cambiarla.`;
/** Ningún cambio de la app toca una asignación bloqueada. */
const edit = (c, ...rest) => { const n = kept().find(n => Object.keys(c).some(k => k.startsWith(`ASSIGN${n}:`))); if (n) { toast(lockedMsg(n), 'bad'); return false; } return put(c, ...rest); };
const free = () => N.filter(n => !get(`ASSIGN${n}: ON/OFF`) && !kept().includes(n));

/** Todo lo que mueve un pedal. `path` es null si no es encender o apagar un bloque. */
function links(foot) {
  const f = FEET[foot], out = []; if (f.own && get(f.own + ': FUNC')) { const name = word(f.own + ': FUNC'), path = quick().map(b => b.path).find(p => funcOf(p) === name) ?? null; out.push({ k: f.own, own: true, path, text: name, lo: f.own + ': MIN', hi: f.own + ': MAX', mode: f.own + ': SRC MODE' }); }
  for (const n of N) { const k = 'ASSIGN' + n; if (get(k + ': ON/OFF') && word(k + ': SOURCE') === f.source) { const p = pathFrom(k), path = p && known(p) ? p : null; out.push({ k, n, path, text: T.targets[get(k + ': TARGET')], lo: k + ': TARGET MIN', hi: k + ': TARGET MAX', mode: k + ': SOURCE MODE' }); } }
  return out;
}
let seen = null, shown = [];
/** El afinador no es un bloque de la cadena, pero se enciende igual: va al final de las listas de asignación rápida. */
const quick = () => [...blocks(), ...[['preamp', AMP], ['accel', ACC], ['tuner', TUNER]].filter(([, p]) => targetOf(p) >= 0).map(([id, path]) => ({ id, path }))], val = path => path === AMP ? get('PREAMP A: ON/OFF') : path === TUNER || path === ACC ? 0 : get(path), known = p => p === 'DIVIDER: CH SELECT' || quick().some(b => b.path === p);
function blocks() { const now = chain().join(); if (seen !== now) { seen = now; shown = [...chain().filter(id => id !== 2 && id !== 3 && id < 16 && switchOf(id) && targetOf(switchOf(id)) >= 0).map(id => ({ id, path: switchOf(id) })), { id: 'amp', path: 'DIVIDER: CH SELECT' }]; } return shown; }

function join(foot, path) {
  const f = FEET[foot], now = val(path), mine = links(foot), mode = mine.length ? get(mine[0].mode) : 1, fn = f.own ? T.by[f.own + ': FUNC'].enum.indexOf(funcOf(path)) : -1;
  if (fn > 0 && !get(f.own + ': FUNC')) return edit({ [f.own + ': FUNC']: fn, [f.own + ': MIN']: now, [f.own + ': MAX']: 1 - now, [f.own + ': SRC MODE']: mode });
  const n = free()[0]; if (!n) return toast(`No quedan asignaciones libres en este preset. Quita alguna en CTL/EXP${kept().length ? `; las ${kept().join(', ')} están bloqueadas` : ''}.`, 'bad'); const k = 'ASSIGN' + n;
  edit({ [k + ': TARGET']: targetOf(path), [k + ': TARGET MIN']: now, [k + ': TARGET MAX']: 1 - now, [k + ': SOURCE']: T.by[k + ': SOURCE'].enum.indexOf(f.source), [k + ': SOURCE MODE']: mode, [k + ': ACT RANGE LO']: 0, [k + ': ACT RANGE HI']: 127, [k + ': ON/OFF']: 1 });
}
const off = l => ({ [l.own ? l.k + ': FUNC' : l.k + ': ON/OFF']: 0 });
/** Sin pisar, el bloque queda como está en el preset; al pisar, al revés. Si cambias el bloque, el pedal se acomoda. */
const follow = (path, v) => { const out = {}; for (const foot of ALL) for (const l of links(foot)) if (l.path === path && get(l.lo) + get(l.hi) === 1 && get(l.lo) !== v) { out[l.lo] = v; out[l.hi] = 1 - v; } return out; };
hooks.push(values => { let more = null; for (const k in values) if (/(: ON\/OFF|CH SELECT)$/.test(k) && !k.startsWith('ASSIGN')) more = { ...more, ...follow(k, +values[k]) }; return more ? { ...more, ...values } : values; });

const ALIAS = { 'DIVIDER: CHANNEL SELECT': 'DIVIDER: CH SELECT', 'REVERB: REVERB TIME': 'REVERB: TIME', 'NS1: THRES': 'NS1: THRESHOLD', 'NS2: THRES': 'NS2: THRESHOLD', 'MASTER: PATCH LEVEL': 'PATCH LEVEL', 'MASTER: MASTER LOW': 'MASTER EQ: LOW GAIN', 'MASTER: MASTER MID F': 'MASTER EQ: MID FREQ', 'MASTER: MASTER MID Q': 'MASTER EQ: MID Q', 'MASTER: MASTER MID G': 'MASTER EQ: MID GAIN', 'MASTER: MASTER HIGH': 'MASTER EQ: HIGH GAIN', 'BPM/KEY: MASTER BPM': 'MASTER BPM', 'BPM/KEY: MASTER KEY': 'MASTER KEY' };
/** El parámetro que mueve el destino i (para mostrar su rango con unidades), si se conoce. */
export const paramOf = i => { const p = T.targetPaths[i] ?? T.targets[i], q = ALIAS[p] ?? ALIAS[T.targets[i]] ?? p; return T.by[q] ? q : null; };
/** Interruptores de los bloques: primero los que mueve un pedal o un controlador MIDI en el preset `m`, después el resto. */
export function switches(m = S.mem) {
  const was = S.mem, feet = new Set(); S.mem = m;
  try { for (const foot of ALL) for (const l of links(foot)) if (l.path) feet.add(l.path); for (const n of N) { const p = get(`ASSIGN${n}: ON/OFF`) && pathFrom('ASSIGN' + n); if (p && (p === 'DIVIDER: CH SELECT' || blocks().some(b => b.path === p))) feet.add(p); }
    // Lo que mueven las asignaciones aunque no sea encender o apagar (feedback, nivel, tiempo…): la pedalera lo cambia sola al pisar.
    for (const n of N) { if (!get(`ASSIGN${n}: ON/OFF`)) continue; const p = paramOf(get(`ASSIGN${n}: TARGET`)); if (p && !/: (ON\/OFF|CH SELECT)$/.test(p)) feet.add(p); }
    const all = blocks().map(b => b.path), at = [...feet].filter(p => T.by[p]).flatMap(p => T.by[p].size === 2 ? [T.by[p].a, T.by[p].a + 1] : [T.by[p].a]);
    return { feet: at, rest: all.filter(p => !feet.has(p)).map(p => T.by[p].a) }; } finally { S.mem = was; }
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
const chip = (foot, path, label, l) => { const n = extra(foot, path), more = n ? ` · +${n} ${n === 1 ? 'ajuste' : 'ajustes'}` : ''; return `<button class="foot" aria-pressed="${!!l}" data-pedal="${foot}" data-block="${path}" title="Mantén presionado para ver todo lo que se puede asignar"><b>${l ? '✓ ' : ''}${esc(label)}</b><small>${l ? act(path, l) + ' al pisar' : 'sin asignar'}${more}</small></button>`; };

// ---- Todo lo que un bloque ofrece para asignar (no solo encender o apagar). Se abre manteniendo presionado el bloque.
const idOf = path => path === 'DIVIDER: CH SELECT' || path === AMP ? 'amp' : blocks().find(b => b.path === path)?.id;
/** Destinos de un bloque, con encender/apagar primero. */
function targetsOf(id) {
  const key = id === 'amp' ? null : BLOCKS[id].key, sw = pathOf(id);
  const pre = id === 'amp' ? ['PREAMP A: ', 'PREAMP B: ', 'DIVIDER: ', 'PREAMP: '] : id === 5 || id === 6 ? [`${key}: ON/OFF`, `${key}: FX TYPE`, `${key}: ${fxInfo(word(key + ': FX TYPE')).sub}: `] : [key + ': '];
  const si = targetOf(sw), out = T.targetPaths.map((p, i) => ({ p: i === si ? sw : p, i })).filter(x => x.p && T.by[x.p] && (x.i === si || pre.some(s => x.p === s || x.p.startsWith(s))));
  return [...out.filter(x => x.i === si), ...out.filter(x => x.i !== si)];
}
const tLabel = (id, p) => { const parts = p.split(': '); return id === 'amp' ? (parts[0] === 'PREAMP A' ? 'Canal A: ' : parts[0] === 'PREAMP B' ? 'Canal B: ' : '') + parts.slice(1).join(': ') : parts.slice(id === 5 || id === 6 ? (parts.length > 2 ? 2 : 1) : 1).join(': '); };
/** Asignaciones de este pedal (o de la asignación n) que mueven otro ajuste del bloque. */
const extraOf = (who, path) => { const id = idOf(path); if (id == null) return []; const ts = new Set(targetsOf(id).filter(x => x.p !== path).map(x => x.i)); return N.filter(n => { const k = 'ASSIGN' + n; return get(k + ': ON/OFF') && ts.has(get(k + ': TARGET')) && (who.slot ? who.slot === n : word(k + ': SOURCE') === FEET[who.foot].source); }); };
const extra = (foot, path) => extraOf({ foot }, path).length;
const ends = who => !who ? ['Sin activar', 'Al activar'] : who.foot && FEET[who.foot].cont || who.src === 'EXP PEDAL' || who.src === 'SUB EXP PDL' ? ['Talón', 'Punta'] : ['Sin activar', 'Al activar'];
function valueField(id, p, v) {
  const q = T.by[p], span = q.hi - q.lo;
  return span <= 200 ? `<select id="${id}">${Array.from({ length: span + 1 }, (_, i) => q.lo + i).map(x => `<option value="${x}" ${x === v ? 'selected' : ''}>${esc(show(q, x))}</option>`).join('')}</select>` : `<input id="${id}" type="number" min="${q.lo}" max="${q.hi}" value="${v}"><small id="${id}t">${esc(show(q, v))}</small>`;
}
/** Elegir qué ajuste del bloque cambia y entre qué valores. `who`: { foot } o { slot } (con `then` para pedir la fuente después). */
function targetPick(who, path, then = null) {
  const id = idOf(path); if (id == null) return; const list = targetsOf(id), name = titles(path), whoName = !who ? '' : who.foot ? FEET[who.foot].name : `Asignación ${who.slot}`;
  const mine = new Set(!who ? [] : N.filter(n => { const k = 'ASSIGN' + n; return get(k + ': ON/OFF') && (who.slot ? who.slot === n : word(k + ': SOURCE') === FEET[who.foot].source); }).map(n => get(`ASSIGN${n}: TARGET`)));
  const d = dialog(`<h2>${esc(name)}${who ? ` con ${esc(whoName)}` : ': asignación avanzada'}</h2><p class="note">Elige qué cambia. Encender/apagar es lo de siempre; el resto mueve ese ajuste entre dos valores.</p><div class="alist">${list.map(x => `<button class="arow" data-tp="${x.i}" data-tpath="${esc(x.p)}"><span><b>${mine.has(x.i) ? '✓ ' : ''}${esc(x.p === pathOf(id) ? (id === 'amp' ? 'Cambiar de canal A ↔ B' : 'Encender / apagar') : tLabel(id, x.p))}</b><small>Ahora: ${esc(show(T.by[x.p]))}</small></span><span aria-hidden="true">›</span></button>`).join('')}</div><div class="form end"><button data-close>Cancelar</button></div>`, 'tall');
  d.querySelectorAll('[data-tp]').forEach(b => b.onclick = () => {
    const t = +b.dataset.tp, p = b.dataset.tpath, q = T.by[p], now = get(p), step = q.enum ? 1 : Math.ceil((q.hi - q.lo) / 4), other = q.hi - q.lo === 1 ? q.lo + q.hi - now : now + step <= q.hi ? now + step : q.lo, [a, z] = ends(who);
    d.innerHTML = `<h2>${esc(name)}: ${esc(p === pathOf(id) ? (id === 'amp' ? 'canal' : 'encender / apagar') : tLabel(id, p))}</h2>${who ? `<p class="note">Con ${esc(whoName)}.</p>` : ''}<div class="ctls"><label class="ctl wide"><span>${a}</span>${valueField('vlo', p, now)}</label><label class="ctl wide"><span>${z}</span>${valueField('vhi', p, other)}</label></div><div class="form end"><button id="back">Volver</button><button class="main" id="ok">${then ? 'Siguiente' : 'Asignar'}</button></div>`;
    for (const f of ['vlo', 'vhi']) { const e = $('#' + f), tx = $('#' + f + 't'); if (tx) e.oninput = () => tx.textContent = show(q, Math.max(q.lo, Math.min(q.hi, +e.value || 0))); }
    $('#back').onclick = () => targetPick(who, path, then);
    $('#ok').onclick = () => { const v = f => Math.max(q.lo, Math.min(q.hi, Math.round(+$('#' + f).value))), lo = v('vlo'), hi = v('vhi'); if (then) return then({ t, lo, hi }); d.close(); putTarget(who, { t, lo, hi }, p); };
  });
}
/** Asignación avanzada desde el bloque: primero qué cambia y entre qué valores, después qué lo activa. */
const advanced = path => targetPick(null, path, tgt => whoPick(path, tgt));
function whoPick(path, tgt) {
  const p = T.targetPaths[tgt.t] ?? path, txt = k => isSlot(k) ? slotText(slotOf(k)) : footText(k);
  const d = dialog(`<h2>¿Qué lo activa?</h2><p class="note">${esc(T.targets[tgt.t])}: ${esc(show(T.by[p] ?? T.by[path], tgt.lo))} → ${esc(show(T.by[p] ?? T.by[path], tgt.hi))}.</p><h3>Pedales y controles</h3><div class="alist">${ORDER.map(k => `<button class="arow" data-who="${k}"><span><b>${esc(itemName(k))}</b><small>${esc(txt(k))}</small></span><span aria-hidden="true">›</span></button>`).join('')}</div>
    <h3>Asignaciones 1 a 8</h3><div class="alist">${SLOTS.map(k => `<button class="arow" data-who="${k}"><span><b>${lockOf(k)}${esc(itemName(k))}</b><small>${esc(txt(k))}</small></span><span aria-hidden="true">›</span></button>`).join('')}</div><div class="form end"><button data-close>Cancelar</button></div>`);
  d.querySelectorAll('[data-who]').forEach(b => b.onclick = () => {
    const k = b.dataset.who; if (!isSlot(k)) { d.close(); return putTarget({ foot: k }, tgt, p); }
    const n = slotOf(k); if (kept().includes(n)) return toast(lockedMsg(n), 'bad'); if (!get(`ASSIGN${n}: ON/OFF`)) return pickFor(path, k, tgt);
    d.innerHTML = `<h2>¿Usar la asignación ${n}?</h2><p>${get(`ASSIGN${n}: ON/OFF`) ? `Ahora hace: <b>${esc(slotText(n))}</b>. Eso se reemplaza.` : ''}</p><div class="form end"><button id="no">Volver</button><button class="main" id="yes">Sí, reemplazar</button></div>`;
    $('#no').onclick = () => whoPick(path, tgt); $('#yes').onclick = () => pickFor(path, k, tgt);
  });
}
/** Desde un pedal en CTL/EXP: elegir el bloque y después el ajuste. */
function blockPick(foot) {
  const d = dialog(`<h2>${esc(FEET[foot].name)}: asignación avanzada</h2><p class="note">Elige el bloque; después, cuál de sus ajustes cambia.</p><div class="alist">${quick().map(b => `<button class="arow" data-bp="${esc(b.path)}"><span><b>${esc(titles(b.path))}</b></span><span aria-hidden="true">›</span></button>`).join('')}</div><div class="form end"><button data-close>Cancelar</button></div>`);
  d.querySelectorAll('[data-bp]').forEach(b => b.onclick = () => { const bp = b.dataset.bp; if (bp !== TUNER && bp !== ACC) return targetPick({ foot }, bp); d.close(); if (!links(foot).some(l => l.path === bp)) join(foot, bp); toast(`Listo: ${FEET[foot].name} activa ${titles(bp)}. Se guarda con WRITE.`); });
}
/** Guarda la asignación de un pedal a un ajuste (reusa la que ya mueve ese mismo ajuste con ese pedal). */
function putTarget(who, { t, lo, hi }, p) {
  const f = FEET[who.foot], same = N.find(n => { const k = 'ASSIGN' + n; return get(k + ': ON/OFF') && get(k + ': TARGET') === t && word(k + ': SOURCE') === f.source; }), n = same ?? free()[0];
  if (!n) return toast(`No quedan asignaciones libres en este preset. Quita alguna en CTL/EXP${kept().length ? `; las ${kept().join(', ')} están bloqueadas` : ''}.`, 'bad');
  const k = 'ASSIGN' + n, mine = links(who.foot), mode = mine.length ? get(mine[0].mode) : 1;
  edit({ [k + ': TARGET']: t, [k + ': TARGET MIN']: lo, [k + ': TARGET MAX']: hi, [k + ': SOURCE']: T.by[k + ': SOURCE'].enum.indexOf(f.source), [k + ': SOURCE MODE']: mode, [k + ': ACT RANGE LO']: 0, [k + ': ACT RANGE HI']: 127, [k + ': ON/OFF']: 1 });
  toast(`Listo: ${f.name} mueve ${T.targets[t]} (asignación ${n}). Se guarda con WRITE.`);
}


// ---- Apartado Asignaciones: Phrase Loop, ACCEL/CTL, SUB CTL 1 y 2, y las 8 asignaciones libres. Se abre desde la cadena o desde cada bloque.
const ORDER = ['loop', 'acc', 'c1', 'c2', 'exp', 'sw', 'sexp'], SLOTS = N.map(n => 'a' + n);
const SOURCES = { 'P.LOOP PEDAL': 'Phrase Loop', 'ACC/CTL PDL': 'ACCEL/CTL', 'SUB CTL1 PDL': 'CTL 1', 'SUB CTL2 PDL': 'CTL 2', 'EXP PEDAL': 'Pedal de expresión', 'EXP PDL SW': 'Interruptor del pedal de expresión', 'SUB EXP PDL': 'Pedal de expresión externo', 'INT PEDAL': 'Pedal interno (automático)', 'WAVE PEDAL': 'Onda (automática)', 'INPUT LEVEL': 'Nivel de entrada' };
const QUICK = ['P.LOOP PEDAL', 'ACC/CTL PDL', 'SUB CTL1 PDL', 'SUB CTL2 PDL', 'EXP PEDAL', 'EXP PDL SW', 'SUB EXP PDL'];
const srcName = w => SOURCES[w] ?? (w?.startsWith('CC#') ? 'MIDI ' + w : w ?? '');
let sub = null;
/** Qué se ve en el apartado: null es la lista; 'loop', 'acc'... un pedal; 'a1'... 'a8' una asignación. */
export const view = () => sub;
const slotOf = k => +k.slice(1), isSlot = k => /^a\d$/.test(k ?? '');
const itemName = k => isSlot(k) ? `Asignación ${slotOf(k)}` : FEET[k].name;
/** Lo que hace la asignación n, en palabras. */
function slotText(n) {
  const k = 'ASSIGN' + n; if (!get(k + ': ON/OFF')) return 'Libre';
  const p = pathFrom(k), b = p && known(p) ? titles(p) : null, t = T.targets[get(k + ': TARGET')] ?? 'código ' + get(k + ': TARGET');
  return `${srcName(word(k + ': SOURCE'))} → ${b ? (p === 'DIVIDER: CH SELECT' ? 'canal A ↔ B' : b + ' (encender/apagar)') : t}`;
}
function footText(foot) { const own = FEET[foot].cont && get(FEET[foot].cont + ': FUNC') ? [word(FEET[foot].cont + ': FUNC')] : [], l = [...own, ...links(foot).map(x => x.path ? titles(x.path) : x.text)]; return l.length ? l.join(', ') : 'Sin asignar'; }
const itemText = k => isSlot(k) ? slotText(slotOf(k)) : footText(k);
const lockOf = k => isSlot(k) && kept().includes(slotOf(k)) ? '🔒 ' : '';
const warnOf = k => !isSlot(k) && feet?.[k] === false && links(k).length ? ' <span class="warn-mark" title="No obedece al preset">✕ no responde</span>' : '';
const row = (k, attrs) => `<button class="arow" ${attrs}><span><b>${lockOf(k)}${esc(itemName(k))}</b>${warnOf(k)}<small>${esc(itemText(k))}</small></span><span aria-hidden="true">›</span></button>`;

/** La lista del apartado. */
export function assignList() {
  look(); const n = free().length;
  return `<p class="note">Toca una para ver qué hace y cambiarla. Se guarda en este preset con WRITE. ${n ? `Quedan ${n} ${n === 1 ? 'asignación libre' : 'asignaciones libres'}.` : '<b>No quedan asignaciones libres.</b>'}</p>
    <section class="group"><h3>Pedales y controles</h3><div class="alist">${ORDER.map(k => row(k, `data-sub="${k}"`)).join('')}</div></section>
    <section class="group"><h3>Asignaciones 1 a 8</h3><div class="alist">${SLOTS.map(k => row(k, `data-sub="${k}"`)).join('')}</div>${kept().length ? '<p class="note">🔒 Bloqueada: no se cambia ni se reemplaza hasta desbloquearla dentro de la asignación.</p>' : ''}</section>`;
}
/** Encabezado del detalle, con la vuelta a la lista. */
export const assignBack = () => sub ? `<button class="withicon back" data-sub="">‹ CTL/EXP</button>` : '';
export const assignTitle = () => sub ? itemName(sub) : 'CTL/EXP';
/** Detalle de un pedal. El de una asignación lo arma panel.js con sus perillas; aquí va lo de arriba. */
const ctl = k => T.params.filter(p => p.path.startsWith(k + ': '));
export const footDetail = ctlHtml => FEET[sub].cont ? contCard(sub, ctlHtml) : card(sub);
/** Pedal de expresión: su función propia (continua) y las asignaciones que lo usan. */
function contCard(foot, ctlHtml) {
  const f = FEET[foot], mine = SLOTS.filter(k => { const a = 'ASSIGN' + slotOf(k); return get(a + ': ON/OFF') && word(a + ': SOURCE') === f.source; });
  return `<section class="group"><h3>Función propia</h3><div class="ctls">${ctl(f.cont).map(p => ctlHtml(p.path)).join('')}</div></section>
    <section class="group"><h3>Asignaciones que lo usan</h3>${mine.length ? `<div class="alist">${mine.map(k => row(k, `data-sub="${k}"`)).join('')}</div>` : '<p class="note">Ninguna. Desde un bloque, con Asignar, puedes hacer que este pedal lo mueva.</p>'}</section>`;
}
/** Otra asignación con la misma fuente (el mismo botón, pedal o CC) que la asignación n. */
function sameSource(n) {
  const a = 'ASSIGN' + n, m = free()[0]; if (!m) return toast(`No quedan asignaciones libres en este preset${kept().length ? `; las ${kept().join(', ')} están bloqueadas` : ''}.`, 'bad');
  const k = 'ASSIGN' + m; edit({ [k + ': SOURCE']: get(a + ': SOURCE'), [k + ': SOURCE MODE']: get(a + ': SOURCE MODE'), [k + ': ACT RANGE LO']: get(a + ': ACT RANGE LO'), [k + ': ACT RANGE HI']: get(a + ': ACT RANGE HI'), [k + ': ON/OFF']: 1 });
  sub = 'a' + m; changed('panel'); toast(`Asignación ${m} creada con ${srcName(word(a + ': SOURCE'))}: elige en «Qué cambia» la otra acción.`);
}
function toOwn(n) {
  const a = 'ASSIGN' + n, foot = ORDER.find(f => FEET[f].own && FEET[f].source === word(a + ': SOURCE')), fn = ownList(foot).indexOf(FROM_TARGET[T.targets[get(a + ': TARGET')]]);
  if (fn < 0) return; edit({ [a + ': ON/OFF']: 0 }); setOwn(foot, fn); sub = foot; changed('panel');
}
const ownOffer = n => { const a = 'ASSIGN' + n; if (!get(a + ': ON/OFF')) return ''; const foot = ORDER.find(f => FEET[f].own && FEET[f].source === word(a + ': SOURCE')), name = FROM_TARGET[T.targets[get(a + ': TARGET')]];
  if (!foot || !name || ownList(foot).indexOf(name) < 0) return ''; const busy = get(FEET[foot].own + ': FUNC');
  return `<div class="altered"><p>${esc(FEET[foot].name)} puede hacer <b>${esc(name)}</b> como función propia${HINT[name] ? `: ${esc(HINT[name])}` : ''}, y así no gasta esta asignación.${busy ? ` Reemplaza su función actual (${esc(word(FEET[foot].own + ': FUNC'))}).` : ''}</p><button class="main" data-toown="${n}">Pasarla a la función propia</button></div>`; };
export function slotHead(n) {
  const on = get(`ASSIGN${n}: ON/OFF`), r = kept().includes(n), src = word(`ASSIGN${n}: SOURCE`), mates = on ? N.filter(m => m !== n && get(`ASSIGN${m}: ON/OFF`) && word(`ASSIGN${m}: SOURCE`) === src) : [];
  return `<div class="lockline"><button class="lock" aria-pressed="${r}" data-keep="${n}">${r ? '🔒 Bloqueada · tocar para desbloquear' : '🔓 Desbloqueada · tocar para bloquear'}</button></div><p class="lead">${esc(slotText(n))}</p>${r ? '' : ownOffer(n)}${mates.length ? `<p class="note">${esc(srcName(src))} también hace: ${mates.map(m => `<button class="link" data-sub="a${m}">${esc(slotText(m).split(' → ')[1] ?? '')} (asignación ${m})</button>`).join(', ')}.</p>` : ''}${on ? `<button class="main plus" data-samesrc="${n}"><span aria-hidden="true">＋</span> Agregar otra acción a ${esc(srcName(src))}</button>` : ''}<div class="form">${on ? `<button data-unslot="${n}">Quitar asignación</button>` : ''}</div>`;
}

/** Dentro de cada bloque: lo que ya lo mueve y el botón Asignar. */
export function pedalBox(id) {
  look(); const path = pathOf(id); if (!path || targetOf(path) < 0) return '';
  const t = targetOf(path), mine = [...ORDER.filter(f => links(f).some(l => l.path === path)), ...SLOTS.filter(k => { const n = slotOf(k), a = 'ASSIGN' + n; return get(a + ': ON/OFF') && get(a + ': TARGET') === t && !ORDER.some(f => FEET[f].source === word(a + ': SOURCE')); })];
  const ts = new Set(targetsOf(id).map(x => x.i)); ts.delete(t); for (const n of N) { const a = 'ASSIGN' + n; if (get(a + ': ON/OFF') && ts.has(get(a + ': TARGET')) && !mine.includes('a' + n)) mine.push('a' + n); }
  const adv = n => { const a = 'ASSIGN' + n, tt = get(a + ': TARGET'), q = T.by[T.targetPaths[tt]]; return get(a + ': TARGET') !== t ? `${srcName(word(a + ': SOURCE'))} · ${tLabel(id, T.targetPaths[tt] ?? '')}${q ? ` ${show(q, get(a + ': TARGET MIN'))} → ${show(q, get(a + ': TARGET MAX'))}` : ''} · asignación ${n}` : null; };
  const what = k => isSlot(k) && adv(slotOf(k)) ? adv(slotOf(k)) : isSlot(k) ? srcName(word(`ASSIGN${slotOf(k)}: SOURCE`)) + ' · ' + (act(path, { lo: `ASSIGN${slotOf(k)}: TARGET MIN`, hi: `ASSIGN${slotOf(k)}: TARGET MAX` })) : (l => act(path, l) + ' al pisar' + (l.n ? ` · asignación ${l.n}` : ''))(links(k).find(l => l.path === path));
  return `<section class="group"><h3>Asignaciones</h3>${mine.length ? `<div class="alist">${mine.map(k => `<div class="arow-wrap"><button class="arow" data-sub="${k}"><span><b>${esc(itemName(k))}</b>${warnOf(k)}<small>${esc(what(k))}</small></span><span aria-hidden="true">›</span></button><button class="icon" data-unlink="${k}" data-block="${path}" aria-label="Quitar ${esc(itemName(k))} de este bloque" title="Quitar">✕</button></div>`).join('')}</div>` : `<p class="note">Nada ${id === 'amp' ? 'cambia de canal' : 'enciende ni apaga este bloque'} todavía.</p>`}
    ${mine.filter(k => !isSlot(k)).map(obeyNote).join('')}<div class="form"><button class="main" data-assignto="${path}">Asignar</button><button data-advanced="${path}">Asignación avanzada</button></div><p class="note">Asignar: ${id === 'amp' ? 'cambia de canal' : 'enciende y apaga'}. Avanzada: cualquier ajuste del bloque (tiempo, nivel, tipo…) entre dos valores.</p></section>`;
}
/** El mismo listado, para elegir a qué asignar el bloque. */
function pickFor(path, step = null, tgt = null) {
  const t = targetOf(path), name = titles(path);
  if (step) {
    const n = slotOf(step), k = 'ASSIGN' + n, list = T.by[k + ': SOURCE'].enum;
    const d = dialog(`<h2>¿Qué activa la asignación ${n}?</h2><p class="note">Al activarlo, <b>${esc(name)}</b> ${path === 'DIVIDER: CH SELECT' ? 'cambia de canal' : 'se enciende o se apaga'}.</p><div class="alist">${QUICK.map(w => `<button class="arow" data-src="${list.indexOf(w)}"><span><b>${esc(srcName(w))}</b></span><span aria-hidden="true">›</span></button>`).join('')}</div>
      <label class="ctl wide"><span>Otra fuente</span><select id="othersrc"><option value="">Elegir…</option>${list.map((w, i) => QUICK.includes(w) ? '' : `<option value="${i}">${esc(srcName(w))}</option>`).join('')}</select></label><div class="form end"><button data-close>Cancelar</button></div>`);
    const go = i => { const now = get(path), mode = get(k + ': SOURCE MODE'); edit({ [k + ': TARGET']: tgt ? tgt.t : t, [k + ': TARGET MIN']: tgt ? tgt.lo : now, [k + ': TARGET MAX']: tgt ? tgt.hi : 1 - now, [k + ': SOURCE']: i, [k + ': SOURCE MODE']: get(k + ': ON/OFF') ? mode : 1, [k + ': ACT RANGE LO']: 0, [k + ': ACT RANGE HI']: 127, [k + ': ON/OFF']: 1 }); d.close(); toast(`Listo: ${srcName(list[i])} mueve ${tgt ? T.targets[tgt.t] : name} (asignación ${n}). Se guarda con WRITE.`); };
    d.querySelectorAll('[data-src]').forEach(b => b.onclick = () => go(+b.dataset.src)); $('#othersrc').onchange = e => e.target.value !== '' && go(+e.target.value);
    return;
  }
  const state = k => { if (!isSlot(k)) return links(k).some(l => l.path === path) ? 'Ya mueve este bloque' : footText(k); const n = slotOf(k), a = 'ASSIGN' + n; return get(a + ': ON/OFF') && get(a + ': TARGET') === t ? 'Ya mueve este bloque' : slotText(n); };
  const d = dialog(`<h2>Asignar ${esc(name)}</h2><p class="note">Elige qué ${path === 'DIVIDER: CH SELECT' ? 'cambiará el canal' : 'lo encenderá y apagará'}.</p><h3>Pedales y controles</h3><div class="alist">${ORDER.map(k => `<button class="arow" data-pick="${k}"><span><b>${esc(itemName(k))}</b><small>${esc(state(k))}</small></span><span aria-hidden="true">›</span></button>`).join('')}</div>
    <h3>Asignaciones 1 a 8</h3><div class="alist">${SLOTS.map(k => `<button class="arow" data-pick="${k}"><span><b>${lockOf(k)}${esc(itemName(k))}</b><small>${esc(state(k))}</small></span><span aria-hidden="true">›</span></button>`).join('')}</div><div class="form end"><button data-close>Cancelar</button></div>`);
  d.dataset.for = path;
  d.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => {
    const k = b.dataset.pick; if (state(k) === 'Ya mueve este bloque') return toast(`${itemName(k)} ya mueve ${name}.`);
    if (!isSlot(k)) { d.close(); join(k, path); if (links(k).some(l => l.path === path)) toast(`Listo: ${itemName(k)} mueve ${name}. Se guarda con WRITE.`); return; }
    const n = slotOf(k), used = get(`ASSIGN${n}: ON/OFF`), r = false; if (kept().includes(n)) return toast(lockedMsg(n), 'bad');
    if (!used) return pickFor(path, k);
    d.innerHTML = `<h2>¿Usar la asignación ${n}?</h2><p>${used ? `Ahora hace: <b>${esc(slotText(n))}</b>. Eso se reemplaza.` : ''}</p><div class="form end"><button id="no">Volver</button><button class="main" id="yes">Sí, reemplazar</button></div>`;
    $('#no').onclick = () => pickFor(path); $('#yes').onclick = () => pickFor(path, k);
  });
}
function card(foot) {
  const f = FEET[foot], mine = links(foot), mode = mine.length ? get(mine[0].mode) : 1;
  const range = l => { if (l.own) return ''; const tp = pathFrom(l.k), q = tp && T.by[tp]; return q ? ` · ${show(q, get(l.lo))} → ${show(q, get(l.hi))}` : ''; };
  const what = l => l.path ? `${titles(l.path)}: ${act(l.path, l)}` : `${l.text}${range(l)}`;
  const rows = mine.map(l => `<div class="arow-wrap">${l.own ? `<div class="arow"><span><b>${esc(what(l))}</b><small>Función propia del pedal</small></span></div>` : `<button class="arow" data-sub="a${l.n}"><span><b>${esc(what(l))}</b><small>Asignación ${l.n}${l.path ? '' : ' · toca para cambiarla'}</small></span><span aria-hidden="true">›</span></button>`}<button class="icon" data-unact="${l.own ? 'own' : l.n}" data-of="${foot}" aria-label="Quitar esta acción" title="Quitar">✕</button></div>`).join('');
  return `<section class="group"><h3>Acciones de ${esc(f.name)}${mine.length ? ` (${mine.length})` : ''}</h3>${mine.length || feet?.[foot] === false && MAIN.includes(foot) ? obeyNote(foot) : ''}
    ${mine.length ? `<p class="note">Al pisar, hace todo esto a la vez.</p><div class="alist">${rows}</div>` : '<p class="note">Todavía no hace nada en este preset.</p>'}
    <button class="main plus" data-addact="${foot}"><span aria-hidden="true">＋</span> ${mine.length ? 'Agregar otra acción' : 'Agregar acción'}</button>
    ${mine.length ? `<div class="seg" role="radiogroup" aria-label="Cómo actúa ${esc(f.name)}">${[[1, 'Pisar y queda'], [0, 'Solo mientras piso']].map(([v, t]) => `<button role="radio" aria-checked="${mode === v}" data-pmode="${v}" data-of="${foot}">${t}</button>`).join('')}</div>` : ''}${mine.length ? backNote(foot) : ''}</section>
    ${ownBox(foot)}<section class="group"><h3>Asignación rápida</h3><p class="note">Toca los bloques que debe encender o apagar. Mantén presionado uno para elegir otro de sus ajustes.</p><div class="feet">${quick().filter(b => b.id !== 'amp' || !get('DIVIDER: MODE') || mine.some(l => l.path === b.path)).map(b => chip(foot, b.path, titles(b.path), mine.find(l => l.path === b.path))).join('')}</div></section>`;
}
// ---- Función propia del pedal (ACCEL/CTL, CTL 1, CTL 2, interruptor): no gasta asignaciones y, con BPM TAP, la luz del pedal sigue el tempo.
const HINT = { 'BPM TAP': 'la luz del pedal parpadea al tempo', 'LED ON/OFF': 'solo enciende o apaga la luz del pedal', TUNER: 'enciende el afinador', 'DELAY TAP': 'marca el tiempo del delay', ACCEL: 'el efecto Accel' };
const FROM_TARGET = { 'TAP: BPM TAP': 'BPM TAP', 'TAP: DELAY TAP': 'DELAY TAP', 'TUNER: TUNER SW': 'TUNER', 'MANUAL: MANUAL MODE SW': 'MANUAL MODE', 'MIDI: START/ STOP': 'MIDI START', 'MIDI: MMC PLY /STOP': 'MMC PLAY', 'PATCH: LEVEL +10': 'LEVEL +10', 'PATCH: LEVEL +20': 'LEVEL +20', 'PATCH: LEVEL -10': 'LEVEL -10', 'PATCH: LEVEL -20': 'LEVEL -20', 'PATCH: NUMBER INC': 'NUMBER INC', 'PATCH: NUMBER DEC': 'NUMBER DEC', 'PATCH: BANK INC': 'BANK INC', 'PATCH: BANK DEC': 'BANK DEC', 'PHRASE LOOP: ON/OFF': 'P.LOOP ON/OFF', 'PHRASE LOOP: REC/ PLAY': 'P.LOOP REC/PLY', 'PHRASE LOOP: STOP/ PLAY': 'P.LOOP STP/PLY', 'PHRASE LOOP: CLEAR': 'P.LOOP CLEAR' };
const ownList = foot => FEET[foot].own ? T.by[FEET[foot].own + ': FUNC'].enum : [];
/** Pone la función propia del pedal. En los bloques, sin pisar queda como está el bloque y al pisar cambia. */
function setOwn(foot, i) {
  const o = FEET[foot].own, name = ownList(foot)[i], path = quick().map(b => b.path).find(p => funcOf(p) === name), now = path ? val(path) : 0;
  edit({ [o + ': FUNC']: i, [o + ': MIN']: now, [o + ': MAX']: 1 - now, [o + ': SRC MODE']: get(o + ': SRC MODE') });
  if (i) toast(`${FEET[foot].name}: ${name}${HINT[name] ? ` (${HINT[name]})` : ''}. Se guarda con WRITE.`);
}
const ownBox = foot => { const o = FEET[foot].own; if (!o) return ''; const v = get(o + ': FUNC'), list = ownList(foot), name = list[v];
  return `<section class="group"><h3>Función propia del pedal</h3><p class="note">Una por preset y no gasta asignaciones. Para sumar más cosas, usa «＋ Agregar acción».</p><label class="ctl wide"><span>Al pisar</span><select data-own="${foot}">${list.map((t, i) => `<option value="${i}" ${i === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>${HINT[name] && v ? `<p class="note">✓ ${esc(HINT[name])}.</p>` : ''}</section>`; };
/** Agregar una acción más a un pedal: un bloque (rápida), otro ajuste de un bloque, o cualquier destino de la lista completa. */
function addAction(foot) {
  const f = FEET[foot], d = dialog(`<h2>Agregar acción a ${esc(f.name)}</h2><p class="note">${f.own ? 'La función propia no gasta asignaciones; el resto ocupa' : 'Cada acción ocupa'} una de las 8 asignaciones del preset. Quedan ${free().length}.</p><div class="alist">${f.own ? `<button class="arow" data-how="own"><span><b>Función propia del pedal</b><small>${get(f.own + ': FUNC') ? `Ahora: ${esc(word(f.own + ': FUNC'))} (se reemplaza)` : 'BPM TAP con la luz al tempo, afinador, Phrase Loop, cambio de patch…'}</small></span><span aria-hidden="true">›</span></button>` : ''}
    <button class="arow" data-how="quick"><span><b>Encender o apagar un bloque</b><small>Lo más común</small></span><span aria-hidden="true">›</span></button>
    <button class="arow" data-how="block"><span><b>Otro ajuste de un bloque</b><small>Tiempo, nivel, tipo, canal…</small></span><span aria-hidden="true">›</span></button>
    <button class="arow" data-how="any"><span><b>Cualquier destino</b><small>La lista completa de la pedalera: afinador, tap, Phrase Loop, cambio de patch…</small></span><span aria-hidden="true">›</span></button></div><div class="form end"><button data-close>Cancelar</button></div>`);
  d.querySelector('[data-how="block"]').onclick = () => blockPick(foot);
  if (f.own) d.querySelector('[data-how="own"]').onclick = () => { const list = ownList(foot); d.innerHTML = `<h2>Función propia de ${esc(f.name)}</h2><div class="alist">${list.map((t, i) => i ? `<button class="arow" data-fn="${i}"><span><b>${esc(t)}</b>${HINT[t] ? `<small>${esc(HINT[t])}</small>` : ''}</span><span aria-hidden="true">›</span></button>` : '').join('')}</div><div class="form end"><button data-close>Cancelar</button></div>`; d.querySelector('[data-close]').onclick = () => d.close(); d.querySelectorAll('[data-fn]').forEach(b => b.onclick = () => { d.close(); setOwn(foot, +b.dataset.fn); }); };
  d.querySelector('[data-how="quick"]').onclick = () => { const left = quick().filter(b => !links(foot).some(l => l.path === b.path)); d.innerHTML = `<h2>¿Qué bloque enciende y apaga?</h2><div class="alist">${left.map(b => `<button class="arow" data-qb="${esc(b.path)}"><span><b>${esc(titles(b.path))}</b><small>${b.id === 'amp' ? 'Cambia de canal A ↔ B' : b.id === 'tuner' ? 'Enciende el afinador de la pedalera' : b.id === 'accel' ? 'Dispara el efecto Accel' : val(b.path) ? 'Ahora encendido' : 'Ahora apagado'}</small></span><span aria-hidden="true">›</span></button>`).join('')}</div><div class="form end"><button data-close>Cancelar</button></div>`; d.querySelector('[data-close]').onclick = () => d.close(); d.querySelectorAll('[data-qb]').forEach(b => b.onclick = () => { d.close(); join(foot, b.dataset.qb); }); };
  d.querySelector('[data-how="any"]').onclick = () => {
    const n = free()[0]; if (!n) { d.close(); return toast(`No quedan asignaciones libres en este preset${kept().length ? `; las ${kept().join(', ')} están bloqueadas` : ''}.`, 'bad'); }
    const k = 'ASSIGN' + n, mine = links(foot); d.close();
    edit({ [k + ': SOURCE']: T.by[k + ': SOURCE'].enum.indexOf(f.source), [k + ': SOURCE MODE']: mine.length ? get(mine[0].mode) : 1, [k + ': ACT RANGE LO']: 0, [k + ': ACT RANGE HI']: 127, [k + ': ON/OFF']: 1 });
    sub = 'a' + n; changed('panel'); toast(`Asignación ${n} lista para ${f.name}: elige en «Qué cambia» lo que quieras.`);
  };
}
/** Mantener presionado un bloque (en un pedal o en Asignar) abre todo lo que ese bloque ofrece. */
function holdOpen(el) {
  if (el.dataset.pedal) return targetPick({ foot: el.dataset.pedal }, el.dataset.block);
  const k = el.dataset.pick, path = el.closest('[data-for]')?.dataset.for; if (!k || !path) return;
  if (!isSlot(k)) return targetPick({ foot: k }, path);
  const n = slotOf(k), go = () => targetPick({ slot: n }, path, tgt => pickFor(path, k, tgt));
  if (kept().includes(n)) return toast(lockedMsg(n), 'bad'); if (!get(`ASSIGN${n}: ON/OFF`)) return go();
  const d = dialog(`<h2>¿Usar la asignación ${n}?</h2><p>${get(`ASSIGN${n}: ON/OFF`) ? `Ahora hace: <b>${esc(slotText(n))}</b>. Eso se reemplaza.` : ''}</p><div class="form end"><button data-close>Cancelar</button><button class="main" id="yes">Sí, reemplazar</button></div>`); $('#yes').onclick = go;
}
// Mantener presionado: abre una sola vez, y solo descarta el toque que viene justo después (en el teléfono a veces no llega ninguno).
let held = null, fired = 0;
const hold = el => { if (Date.now() - fired < 900) return; fired = Date.now(); navigator.vibrate?.(20); holdOpen(el); };
document.addEventListener('pointerdown', e => { const el = e.target.closest('[data-pedal][data-block],[data-pick]'); clearTimeout(held); if (el) held = setTimeout(() => hold(el), 550); });
for (const ev of ['pointerup', 'pointercancel', 'pointerleave', 'scroll']) document.addEventListener(ev, () => clearTimeout(held), true);
document.addEventListener('click', e => { if (Date.now() - fired < 700 && e.target.closest('[data-pedal][data-block],[data-pick]')) { e.stopPropagation(); e.preventDefault(); } }, true);
document.addEventListener('contextmenu', e => { const el = e.target.closest('[data-pedal][data-block],[data-pick]'); if (el) { e.preventDefault(); clearTimeout(held); hold(el); } });
export function watchPedals(open) {
  $('#panel').addEventListener('change', e => { if (e.target.dataset.own) setOwn(e.target.dataset.own, +e.target.value); });
  // Desde la cadena el apartado abre en la lista.
  document.addEventListener('click', e => { if (e.target.closest('[data-open="pedals"]')) sub = null; }, true);
  $('#panel').addEventListener('click', e => {
    const b = e.target.closest('button'), d = b?.dataset; if (!b) return; if (d.obey) return askObey(d.obey, true); if (d.unobey) return askObey(d.unobey, false); if (d.open2) { sub = null; return open(d.open2); }
    if (d.sub !== undefined) { sub = d.sub || null; return S.selected === 'pedals' ? changed('panel') : open('pedals'); }
    if (d.assignto) return pickFor(d.assignto);
    if (d.advanced) return advanced(d.advanced);
    if (d.advfoot) return blockPick(d.advfoot);
    if (d.addact) return addAction(d.addact);
    if (d.samesrc) return sameSource(+d.samesrc);
    if (d.toown) return toOwn(+d.toown);
    if (d.keep) return toggleLock(+d.keep);
    if (d.unact) { const l = links(d.of).find(x => d.unact === 'own' ? x.own : x.n === +d.unact); return l && edit(off(l)); }
    if (d.unlink) { const k = d.unlink; return edit(isSlot(k) ? { [`ASSIGN${slotOf(k)}: ON/OFF`]: 0 } : Object.assign({}, ...links(k).filter(l => l.path === d.block).map(off))); }
    if (d.unslot) return edit({ [`ASSIGN${d.unslot}: ON/OFF`]: 0 });
    if (d.pedal) { const l = links(d.pedal).filter(l => l.path === d.block); l.length ? edit(Object.assign({}, ...l.map(off))) : join(d.pedal, d.block); }
    if (d.clear) edit(Object.assign({}, ...links(d.clear).filter(l => !l.path).map(off))); if (d.pmode) edit(Object.fromEntries(links(d.of).map(l => [l.mode, +d.pmode])));
  });
}
