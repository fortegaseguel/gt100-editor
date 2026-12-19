// Arranque, barra superior, biblioteca, carga de prueba y WRITE.
import { $, S, T, LOCAL, local, state, api, loadTable, onChange, changed, replace, markSaved, isDirty, undo, redo, patchName, place, toast, attempt, dialog, esc, toHex, setName, get, word, edit } from './nucleo.js';
import { icon, GROUPS, OWN, FX, fxInfo, BLOCKS } from './iconos.js';
import { drawChain, watchDrag, wasDrag, assign, switchOf } from './cadena.js';
import { watchControls, closePop } from './controles.js';
import { drawPanel, watchPanel } from './panel.js';
import { watchAmp, loadFiles, loadView, estimate, ampForm } from './ampli.js';
import { toggleLine } from './curvas.js';

const still = (f, ms) => { let t; return () => { clearTimeout(t); t = setTimeout(f, ms); }; };
const guess = still(estimate, 160), store = still(() => { try { localStorage.draft = JSON.stringify({ patch: toHex(), slot: S.slot, saved: S.saved }); } catch {} }, 400);

// ---- barra
function drawBar() {
  const s = S.status, off = !s.connected || (s.job && !s.job.done && s.job.kind !== 'buscar'); $('#slot').textContent = S.slot == null ? '' : place(S.slot); $('#name').textContent = patchName() || '(sin nombre)'; $('#dirty').hidden = !isDirty();
  $('#undo').disabled = !S.past.length; $('#redo').disabled = !S.future.length; $('#test').disabled = $('#write').disabled = off || s.readOnly; $('#back').hidden = !s.canUndo; $('#back').disabled = off; $('#livebox').hidden = !s.canUndo || s.readOnly;
  if (LOCAL) { const l = $('#link'); l.hidden = false; l.textContent = s.connected ? 'Conectado' : 'Conectar'; l.classList.toggle('main', !s.connected); }
  if (!s.canUndo && S.live) { S.live = false; $('#live').checked = false; }
  const st = $('#status'); st.className = s.connected ? 'ok' : 'bad'; st.innerHTML = !s.connected ? `<b>✕ Sin pedalera.</b> ${esc(s.error || 'Buscando la GT-100...')} Puedes seguir editando.` : `<b>✓ Conectada.</b> Suena: ${esc(s.current || '–')}${s.sound ? ` (${esc(s.sound)})` : ''}${s.demo ? ' · <b>pedalera simulada</b>' : ''}${s.readOnly ? ' · <b>solo lectura: Probar y WRITE están bloqueados</b>' : ''}`;
}
onChange(why => {
  drawBar(); if (why === 'status') return; store();
  if (why === 'knob') { if (S.selected === 'amp') drawChain(); } else { closePop(); if (why !== 'panel' && why !== 'saved') drawChain(); if (why !== 'saved') drawPanel(); }
  if (!['panel', 'saved', 'name'].includes(why)) guess(); if (S.live && !['panel', 'saved'].includes(why)) sendLive();
});

// ---- en vivo: cada cambio suena al momento, sin guardarse
let sending = false, pending = false;
async function sendLive() {
  if (sending) { pending = true; return; } sending = true;
  try { await api('tweak', { patch: toHex() }); } catch (e) { S.live = false; $('#live').checked = false; toast('En vivo se apagó: ' + e.message, 'bad'); } sending = false; if (pending && S.live) { pending = false; sendLive(); }
}

async function poll() {
  const before = S.status.job; let s; try { s = await state(); } catch { s = { connected: false, error: 'El programa no responde.' }; }
  S.status = s; changed('status'); const j = s.job;
  if (j && before && (j.id === before.id || !before.id) && j.done && !before.done) { if (!j.error) { await loadView().catch(() => {}); toast(j.kind === 'guitarra' ? 'Listo. Vuelve a buscar opciones para usar tu guitarra.' : 'Listo: ya están las opciones.'); } else toast(j.error, 'bad'); changed('panel'); }
  else if (j && !j.done && S.selected === 'amp' && document.activeElement?.tagName !== 'SELECT') { const b = $('.job b'), p = $('.job progress'); if (b) { b.textContent = j.text; if (j.progress) p.value = j.progress; } else if ($('#search')) changed('panel'); }
  if (s.connected && (s.scanning || Object.keys(S.names).length < s.names)) { try { S.names = (await api('names')).names; } catch {} if ($('#slots')) drawSlots(); }
  setTimeout(poll, j && !j.done ? 600 : 1500);
}

// ---- biblioteca
let bank = 'U', query = '';
function drawSlots() {
  const from = bank === 'U' ? 0 : 200, q = query.toLowerCase(), el = $('#slots'); if (!el) return; let html = '';
  for (let i = from; i < from + 200; i++) { const n = S.names[i]; if (q && !`${place(i)} ${n?.name ?? ''} ${n?.amp ?? ''}`.toLowerCase().includes(q)) continue; html += `<button data-slot="${i}" class="${i === S.slot ? 'sel' : ''}"><i>${place(i)}</i><span><b>${esc(n ? n.name || '(sin nombre)' : '...')}</b><small>${esc(n?.amp ?? '')}</small></span></button>`; }
  el.innerHTML = html || '<p class="note">Nada coincide con la búsqueda.</p>';
}
function library() {
  dialog(`<div class="dhead"><h2>Abrir preset</h2><button class="icon" data-close aria-label="Cerrar">${icon('close', 18)}</button></div><div class="form"><button id="now" class="main">Leer el que suena</button><button id="fresh">Nuevo</button></div>
    <div class="form"><div class="seg tabs" role="tablist"><button role="tab" data-bank="U" aria-selected="${bank === 'U'}">Tuyos (U)</button><button role="tab" data-bank="P" aria-selected="${bank === 'P'}">De fábrica (P)</button></div><input id="find" type="search" placeholder="Buscar por nombre o ampli" value="${esc(query)}" aria-label="Buscar"></div><div id="slots"></div>`, 'library');
  drawSlots(); const d = $('#dialog'), open = (body, text, b) => attempt(async () => { const r = await api(...body); replace(r.patch, { slot: r.slot ?? null, saved: true }); d.close(); toast(`${text} ${r.name}. Deshacer vuelve al anterior.`); }, b);
  $('#now').onclick = e => open(['read'], 'Abierto:', e.target); $('#fresh').onclick = e => open(['blank'], 'Abierto:', e.target); $('#find').oninput = e => { query = e.target.value; drawSlots(); };
  d.querySelectorAll('[data-bank]').forEach(b => b.onclick = () => { bank = b.dataset.bank; library(); }); $('#slots').onclick = e => { const b = e.target.closest('[data-slot]'); if (b) open(['read', { slot: +b.dataset.slot }], 'Abierto:', b); }; $('#slots .sel')?.scrollIntoView({ block: 'center' });
}

// ---- WRITE
function write() {
  const own = S.slot != null && S.slot < 200 ? S.slot : S.status.place != null && S.status.place < 200 ? S.status.place : 0;
  dialog(`<form method="dialog"><h2>Guardar en la GT-100</h2><label class="ctl wide"><span>Nombre (16 letras)</span><input id="wname" maxlength="16" value="${esc(patchName())}" autocomplete="off"></label><label class="ctl wide"><span>Posición</span><select id="wslot">${Array.from({ length: 200 }, (_, i) => `<option value="${i}" ${i === own ? 'selected' : ''}>${place(i)}   ${esc(S.names[i]?.name ?? '...')}</option>`).join('')}</select></label><p id="wtext" class="warn"></p><div class="form end"><button type="button" data-close>Cancelar</button><button type="button" class="main" id="wgo"></button></div></form>`);
  const draw = () => { const i = +$('#wslot').value, n = S.names[i]; $('#wtext').innerHTML = n ? `Reemplaza <b>${esc(n.name || '(sin nombre)')}</b> en ${place(i)}. Antes se guarda un respaldo de lo que había.` : 'Todavía estoy leyendo el contenido de esa posición.'; $('#wgo').textContent = `Guardar en ${place(i)}`; $('#wgo').disabled = !n; }; draw(); $('#wslot').onchange = draw;
  $('#wgo').onclick = e => attempt(async () => {
    const i = +$('#wslot').value; if ($('#wname').value.trimEnd() !== patchName()) setName($('#wname').value); const r = await api('write', { slot: i, patch: toHex(), expected: S.names[i].name });
    S.slot = i; S.names = (await api('names')).names; markSaved(); $('#dialog').close(); toast(`Guardado en ${r.place} y comprobado. El anterior quedó en Respaldos.`);
  }, e.target).then(() => $('#wtext') && $('#dialog').open && api('names').then(r => { S.names = r.names; draw(); }).catch(() => {}));
}

// ---- menú: archivos y respaldos
function menu() {
  const d = dialog(`<div class="dhead"><h2>Más opciones</h2><button class="icon" data-close aria-label="Cerrar">${icon('close', 18)}</button></div><div class="list"><button id="tsl">Descargar para BOSS TONE STUDIO (.tsl)</button><button id="syx">Descargar como SysEx (.syx)</button><label class="file">Abrir un archivo .tsl o .syx<input type="file" id="import" accept=".tsl,.syx"></label><button id="backups">Respaldos</button></div>`);
  const save = k => attempt(async () => { const r = await api('export', { patch: toHex(), format: k }, true), a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = (patchName().replace(/[^\w +()-]+/g, ' ').trim() || 'preset') + '.' + k; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); d.close(); });
  $('#tsl').onclick = () => save('tsl'); $('#syx').onclick = () => save('syx');
  const take = r => { replace(r.patch, { slot: null }); d.close(); toast(`Abierto: ${r.name}. Aún no está en la pedalera.`); };
  $('#import').onchange = e => attempt(async () => { const { patches } = await api('import', e.target.files[0]); if (patches.length === 1) return take(patches[0]); d.innerHTML = `<h2>Elige un preset</h2><div class="list">${patches.map((p, i) => `<button data-i="${i}">${esc(p.name || '(sin nombre)')}</button>`).join('')}</div>`; d.querySelectorAll('[data-i]').forEach(b => b.onclick = () => take(patches[b.dataset.i])); });
  $('#backups').onclick = () => attempt(async () => { const { files } = await api('backups'); d.innerHTML = `<h2>Respaldos</h2><p class="note">Lo que había en cada posición antes de guardar encima.</p><div class="list">${files.map(f => `<button data-f="${esc(f)}">${esc(f.replace(/\.syx$/, ''))}</button>`).join('') || '<p>Aún no hay respaldos.</p>'}</div>`; d.querySelectorAll('[data-f]').forEach(b => b.onclick = () => attempt(async () => take(await api('backup', { file: b.dataset.f })), b)); });
}

// ---- elegir efecto
export function palette(only = null) {
  const types = T.by['FX2: FX TYPE'].enum, can = only === 5 ? T.by['FX1: FX TYPE'].enum : types;
  const items = g => [...(only ? [] : OWN.filter(o => o[0] === g).map(([, id, name]) => { const sw = switchOf(id), on = sw && get(sw); return `<button data-own="${id}">${icon(BLOCKS[id].icon, 26)}<b>${name}</b><small>${on ? 'ya encendido' : 'bloque propio'}</small></button>`; })), ...can.filter(t => fxInfo(t).group === g).map(t => `<button data-fx="${esc(t)}">${icon(fxInfo(t).icon, 26)}<b>${esc(fxInfo(t).label)}</b><small>${only ? esc(t) : 'en FX1 o FX2'}</small></button>`)];
  const d = dialog(`<div class="dhead"><h2>${only ? 'Efecto para ' + BLOCKS[only].key : 'Agregar efecto'}</h2><button class="icon" data-close aria-label="Cerrar">${icon('close', 18)}</button></div>${GROUPS.map(g => [g, items(g)]).filter(x => x[1].length).map(([g, x]) => `<h3>${g}</h3><div class="palette">${x.join('')}</div>`).join('')}`, 'library');
  d.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.own) { const id = +b.dataset.own, sw = switchOf(id); S.selected = id; d.close(); sw && !get(sw) ? edit({ [sw]: 1 }) : changed('select'); }
    if (b.dataset.fx) { const t = b.dataset.fx; if (assign(t, only)) return d.close(); const ids = ['TERA ECHO', 'OVERTONE'].includes(t) ? [6] : [5, 6]; d.innerHTML = `<h2>${ids.length > 1 ? 'FX1 y FX2 están ocupados' : 'Ese efecto solo va en FX2, que está ocupado'}</h2><p>Elige qué reemplazar por <b>${esc(fxInfo(t).label)}</b>.</p><div class="list">${ids.map(i => `<button data-rep="${i}">${BLOCKS[i].key}: ${esc(fxInfo(word(BLOCKS[i].key + ': FX TYPE')).label)}</button>`).join('')}<button data-close>Cancelar</button></div>`; d.querySelector('[data-close]').onclick = () => d.close(); d.querySelectorAll('[data-rep]').forEach(x => x.onclick = () => { assign(t, +x.dataset.rep); d.close(); }); }
  };
}

// ---- arranque
async function start() {
  $('#undo').innerHTML = icon('undo', 20); $('#redo').innerHTML = icon('redo', 20); $('#menu').innerHTML = icon('menu', 22);
  await loadTable(); const list = document.createElement('datalist'); list.id = 'targets'; list.innerHTML = T.targets.map(t => `<option value="${esc(t)}">`).join(''); document.body.append(list);
  watchControls(); watchPanel(); watchAmp(); watchDrag(); let draft = null; try { draft = JSON.parse(localStorage.draft || 'null'); } catch {}
  if (draft) { replace(draft.patch, { slot: draft.slot, first: true }); S.saved = draft.saved; } else { let r; try { r = await api('read'); } catch { r = await api('blank'); } replace(r.patch, { slot: r.slot ?? null, saved: true, first: true }); }
  $('#chain .tile.sel')?.scrollIntoView({ inline: 'center', block: 'nearest' }); $('#open').onclick = library; $('#menu').onclick = menu; $('#undo').onclick = undo; $('#redo').onclick = redo; $('#write').onclick = write;
  if (LOCAL) { $('#link').onclick = async () => (await local).connectDialog(); navigator.serviceWorker?.register('sw.js').catch(() => {}); }
  $('#test').onclick = e => attempt(async () => { await api('test', { patch: toHex() }); S.status.canUndo = true; drawBar(); toast('Suena en la pedalera, sin guardar. Para conservarlo, pulsa WRITE.'); }, e.currentTarget).then(drawBar);
  $('#back').onclick = e => attempt(async () => { S.live = $('#live').checked = false; const r = await api('undo'); S.status.canUndo = false; toast(`Volvió ${r.name}, como sonaba antes de probar.`); }, e.currentTarget).then(drawBar);
  $('#live').onchange = e => { S.live = e.target.checked; if (S.live) sendLive(); };
  $('#chain').addEventListener('click', e => { if (wasDrag()) return; if (e.target.closest('#add')) return palette(); const b = e.target.closest('[data-open]'); if (!b) return; const id = b.dataset.open; S.selected = /^\d+$/.test(id) ? +id : id; drawChain(); drawPanel(); });
  $('#chain').addEventListener('dblclick', e => { const sw = switchOf(+e.target.closest('.tile')?.dataset.id); if (sw) edit({ [sw]: get(sw) ? 0 : 1 }); });
  $('#panel').addEventListener('click', e => { if (e.target.closest('#fxtype')) palette(S.selected); }); $('#panel').addEventListener('change', e => { if (e.target.dataset.line) { toggleLine(e.target.dataset.line); drawPanel(); } });
  addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !/INPUT|SELECT/.test(e.target.tagName)) { e.preventDefault(); e.shiftKey ? redo() : undo(); } });
  loadFiles().then(() => loadView()).then(() => changed('panel')).catch(() => {}); poll();
}
start().catch(e => { $('#name').textContent = 'No se pudo abrir'; toast(e.message, 'bad'); });
