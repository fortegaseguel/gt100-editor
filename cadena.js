// La cadena: una línea, la bifurcación A / B y el ampli como un solo bloque. Se reordena arrastrando.
import { $, S, get, word, chain, setChain, edit, esc, toast, T } from './nucleo.js';
import { icon, BLOCKS, fxInfo } from './iconos.js';

const A = 2, B = 3, DIV = 17, MID = 18, MIX = 19, ONLY_FX2 = ['TERA ECHO', 'OVERTONE'];
export const switchOf = id => { const k = id === 16 ? null : BLOCKS[id]?.key + ': ON/OFF'; return k && T.by[k] ? k : null; };
const isFX = id => id === 5 || id === 6;
export function info(id) {
  const b = BLOCKS[id]; let { label, icon: pic, kind } = b, sub = '';
  if (isFX(id)) { const f = fxInfo(word(b.key + ': FX TYPE')); label = f.label; pic = f.icon; kind = f.kind; sub = b.label; }
  else if (id === 15 || id === 7 || id === 9 || id === 0 || id === 10) sub = word(b.key + ': TYPE');
  else if (id === 11) sub = ({ 2: 'BEND', 4: 'BEND' })[get('CTL/EXP: EXP: FUNC')] || (({ 3: 'WAH', 5: 'WAH' })[get('CTL/EXP: EXP: FUNC')] ?? '');
  else if (id === 8) sub = word('CHORUS: MODE');
  else if (id === 1) sub = word('SEND/RETURN: MODE');
  const sw = switchOf(id); return { label, icon: pic, kind, sub, on: sw ? get(sw) === 1 : null };
}
export const usedSides = () => get('DIVIDER: MODE') ? 'AB' : 'AB'[get('DIVIDER: CH SELECT')];
/** Partes de la cadena. `united`: cada preamp está en su canal y el ampli se dibuja como un bloque. */
export function parts(order = chain()) {
  const at = x => order.indexOf(x), a = order.slice(at(DIV) + 1, at(MID)), b = order.slice(at(MID) + 1, at(MIX)), united = a.includes(A) && b.includes(B);
  const cut = (lane, pre) => united ? [lane.slice(0, lane.indexOf(pre)), lane.slice(lane.indexOf(pre) + 1)] : [lane, []];
  return { united, before: order.slice(0, at(DIV)), a: cut(a, A), b: cut(b, B), after: order.slice(at(MIX) + 1) };
}

const gap = (before, zone) => `<span class="gap" data-before="${before}" data-zone="${zone}"></span>`;
function tile(id) {
  if (id === A || id === B) { const c = id === A ? 'A' : 'B', on = get(`PREAMP ${c}: ON/OFF`); return `<button class="tile k-amp ${on ? '' : 'off'} ${S.selected === 'amp' ? 'sel' : ''}" data-id="${id}" data-open="amp"><span class="pic">${icon('amp', 30)}</span><b>Ampli ${c}</b><small>${esc(word(`PREAMP ${c}: TYPE`))}</small></button>`; }
  const x = info(id), state = x.on === null ? '' : x.on ? ', encendido' : ', apagado';
  return `<button class="tile k-${x.kind} ${x.on === false ? 'off' : ''} ${S.selected === id ? 'sel' : ''}" data-id="${id}" data-open="${id}" aria-pressed="${S.selected === id}" aria-label="${esc(x.label)}${state}. ${esc(x.sub)}"><span class="pic">${icon(x.icon, 30)}</span><b>${esc(x.label)}</b><small>${x.on === false ? 'OFF' : esc(x.sub) || '&nbsp;'}</small></button>`;
}
const row = (ids, end, zone) => ids.map(id => gap(id, zone) + tile(id)).join('') + gap(end, zone);
function ampTile() {
  const used = usedSides(), half = c => { const live = used.includes(c), on = get(`PREAMP ${c}: ON/OFF`); return `<span class="half ${live && on ? '' : 'idle'}"><i>${c}</i><span><b>${esc(word(`PREAMP ${c}: TYPE`))}</b><small>${!live ? 'sin uso' : on ? esc(word(`PREAMP ${c}: SP TYPE`)) : 'OFF'}</small></span></span>`; };
  return `<button class="tile amp k-amp ${S.selected === 'amp' ? 'sel' : ''}" data-id="amp" data-open="amp" aria-pressed="${S.selected === 'amp'}" aria-label="Ampli, canales A y B">${half('A')}<span class="mid">${icon('amp', 26)}<em>${used === 'AB' ? `A + B ${word('MIXER: CH.A/B BALANCE')}` : 'Canal ' + used}</em></span>${half('B')}</button>`;
}
export function drawChain() {
  const p = parts(), el = $('#chain'), used = usedSides(), left = el.querySelector('.scroll')?.scrollLeft ?? 0, next = p.after[0] ?? 'end', lane = (c, ids, end, side) => `<div class="lane ${c} ${side} ${used.includes(c.toUpperCase()) ? '' : 'idle'}">${row(ids, end, c)}</div>`;
  el.innerHTML = `<div class="scroll"><div class="line"><span class="end">${icon('in', 22)}<small>IN</small></span><div class="serie">${row(p.before, DIV, 's')}</div>
    <div class="fork" data-group><span class="node" aria-hidden="true">${icon('split', 20)}</span>${lane('a', p.a[0], p.united ? A : MID, 'l')}${lane('b', p.b[0], p.united ? B : MIX, 'l')}${p.united ? ampTile() : `<button class="join" id="join">Unir el ampli<br>en un bloque</button>`}${lane('a', p.a[1], MID, 'r')}${lane('b', p.b[1], MIX, 'r')}<span class="node out" aria-hidden="true">${icon('merge', 20)}</span></div>
    <div class="serie">${row(p.after, 'end', 's')}</div><button class="end ${S.selected === 'patch' ? 'sel' : ''}" data-open="patch" aria-label="Salida y ajustes del patch">${icon('out', 22)}<small>OUT</small></button></div></div>
    <div class="under"><button id="add">${icon('plus', 18)} Agregar efecto</button><button data-open="pedals" class="${S.selected === 'pedals' ? 'sel' : ''}">${icon('pedal', 18)} Pedales y asignaciones</button><span class="hint">Arrastra un bloque para moverlo. Con el dedo, mantenlo presionado.</span></div>`;
  el.querySelector('.scroll').scrollLeft = left;
  if ($('#join')) $('#join').onclick = () => setChain(united(chain()));
}
/** En el teléfono, los mismos bloques como lista: se ven completos y se encienden sin entrar. */
export function drawList() {
  const ids = []; for (const id of chain()) { if (id === A || id === B) { if (!ids.includes('amp')) ids.push('amp'); } else if (BLOCKS[id] && id < DIV) ids.push(id); }
  $('#list').innerHTML = `<h3>Bloques en orden</h3>` + ids.map(id => {
    const x = id === 'amp' ? { label: 'Ampli', icon: 'amp', kind: 'amp', on: null, sub: [...usedSides()].map(c => `${c}: ${word(`PREAMP ${c}: TYPE`)}`).join(' + ') } : info(id);
    return `<div class="row"><button class="tile k-${x.kind} ${x.on === false ? 'off' : ''}" data-open="${id}"><span class="pic">${icon(x.icon, 26)}</span><span><b>${esc(x.label)}</b><small>${esc(x.sub) || '&nbsp;'}</small></span>${icon('right', 16)}</button>${x.on === null ? '' : `<button class="onoff" role="switch" aria-checked="${x.on}" data-flip="${id}" aria-label="Encender o apagar ${esc(x.label)}">${x.on ? 'ON' : 'OFF'}</button>`}</div>`;
  }).join('');
}
export function united(order) {
  for (const [pre, start, end] of [[A, DIV, MID], [B, MID, MIX]]) if (!(order.indexOf(start) < order.indexOf(pre) && order.indexOf(pre) < order.indexOf(end))) { order = order.filter(x => x !== pre); order.splice(order.indexOf(start) + 1, 0, pre); }
  return order;
}
/** Orden que resulta de poner `what` justo antes de `before`. El ampli se mueve con su bifurcación completa. */
export function moved(what, before, order = chain()) {
  const i = order.indexOf(DIV), j = order.indexOf(MIX), piece = what === 'amp' ? order.slice(i, j + 1) : [+what];
  if (piece.includes(+before)) return order;
  const rest = order.filter(x => !piece.includes(x)), k = before === 'end' ? rest.length : rest.indexOf(+before); return [...rest.slice(0, k), ...piece, ...rest.slice(k)];
}
/** Para los botones Mover: recorre, en orden, todos los lugares posibles. */
export function step(what, dir) {
  const places = [...document.querySelectorAll('#chain .gap')].filter(g => what !== 'amp' || g.dataset.zone === 's').map(g => moved(what, g.dataset.before).join()), unique = places.filter((x, i) => places.indexOf(x) === i), now = chain().join(), k = unique.indexOf(now) + dir;
  if (unique[k]) setChain(unique[k].split(',').map(Number));
}

// ---- arrastre con ratón, lápiz o dedo
let drag = null;
export function watchDrag() {
  const el = $('#chain');
  el.addEventListener('pointerdown', e => {
    const t = e.target.closest('.tile'); if (!t || e.button || (t.dataset.id < 4 && t.dataset.id > 1)) return;
    drag = { tile: t, id: t.dataset.id, x: e.clientX, y: e.clientY, on: false, pointer: e.pointerId, touch: e.pointerType === 'touch' };
    if (drag.touch) drag.timer = setTimeout(() => drag && begin(), 260);
  });
  const begin = () => {
    drag.on = true; const r = drag.tile.getBoundingClientRect(); drag.dx = drag.x - r.left; drag.dy = drag.y - r.top; drag.ghost = drag.tile.cloneNode(true); drag.ghost.classList.add('ghost'); drag.ghost.style.cssText = `width:${r.width}px;height:${r.height}px`; document.body.append(drag.ghost);
    el.classList.add('dragging', ...(drag.id === 'amp' ? ['group'] : [])); (drag.id === 'amp' ? drag.tile.closest('.fork') : drag.tile).classList.add('moving'); move();
  };
  const move = () => {
    drag.ghost.style.transform = `translate(${drag.x - drag.dx}px,${drag.y - drag.dy}px)`; let best = null, near = 130;
    for (const g of el.querySelectorAll('.gap')) { if (drag.id === 'amp' && g.dataset.zone !== 's') continue; const r = g.getBoundingClientRect(), d = Math.hypot(drag.x - (r.left + r.width / 2), (drag.y - (r.top + r.height / 2)) * 1.2); if (d < near) { near = d; best = g; } }
    if (best !== drag.to) { drag.to?.classList.remove('here'); best?.classList.add('here'); drag.to = best; }
    const s = el.querySelector('.scroll'), r = s.getBoundingClientRect(); if (drag.x > r.right - 50) s.scrollLeft += 12; else if (drag.x < r.left + 50) s.scrollLeft -= 12;
  };
  const stop = drop => {
    if (!drag) return; const d = drag; drag = null; clearTimeout(d.timer); if (!d.on) return; d.ghost.remove(); el.classList.remove('dragging', 'group'); el.querySelectorAll('.moving,.here').forEach(x => x.classList.remove('moving', 'here')); justDragged = Date.now();
    if (drop && d.to) { const order = moved(d.id, d.to.dataset.before); if (order.join() !== chain().join()) setChain(order); }
  };
  addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.pointer) return; const far = Math.hypot(e.clientX - drag.x, e.clientY - drag.y);
    if (!drag.on) { if (drag.touch) { if (far > 10) { clearTimeout(drag.timer); drag = null; } return; } if (far < 6) return; begin(); }
    drag.x = e.clientX; drag.y = e.clientY; move();
  });
  addEventListener('pointerup', () => stop(true)); addEventListener('pointercancel', () => stop(false)); addEventListener('keydown', e => e.key === 'Escape' && stop(false));
  el.addEventListener('touchmove', e => { if (drag?.on) e.preventDefault(); }, { passive: false }); el.addEventListener('contextmenu', e => e.target.closest('.tile') && e.preventDefault());
}
let justDragged = 0; export const wasDrag = () => Date.now() - justDragged < 250;

/** Enciende un efecto en el bloque que corresponda. Devuelve el bloque, o null si hay que elegir cuál reemplazar. */
export function assign(type, force = null) {
  let id = force;
  if (!id) { const free = [5, 6].filter(x => !get(BLOCKS[x].key + ': ON/OFF')); id = ONLY_FX2.includes(type) ? (free.includes(6) ? 6 : null) : free[0] ?? null; }
  if (!id) return null;
  const k = BLOCKS[id].key, i = T.by[k + ': FX TYPE'].enum.indexOf(type); if (i < 0) { toast(`${k} no tiene ese efecto.`, 'bad'); return null; }
  S.selected = id; edit({ [k + ': FX TYPE']: i, [k + ': ON/OFF']: 1 }); return id;
}
