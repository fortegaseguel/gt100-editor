// Arranque, barra superior, biblioteca, carga de prueba y WRITE.
import { $, S, T, LOCAL, FILES, local, state, api, loadTable, onChange, changed, replace, markSaved, isDirty, undo, redo, patchName, place, toast, attempt, dialog, esc, toHex, setName, get, word, edit } from './nucleo.js';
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
  const s = S.status, off = !s.connected || (s.job && !s.job.done && s.job.kind !== 'buscar'); const at = target ?? S.slot; $('#slot').textContent = at == null ? 'Sin posición' : place(at); $('#name').textContent = (target == null ? patchName() : S.names[target]?.name) || '(sin nombre)'; $('#dirty').hidden = target != null || !isDirty(); $('#prev').disabled = $('#next').disabled = off; offline();
  $('#undo').disabled = !S.past.length; $('#redo').disabled = !S.future.length; $('#test').disabled = $('#write').disabled = off || s.readOnly || target != null; $('#back').hidden = !s.canUndo; $('#back').disabled = off; $('#livebox').hidden = !s.canUndo || s.readOnly;
  if (LOCAL) { const l = $('#link'); l.hidden = false; l.textContent = s.connected ? '✓ Conectado' : s.joining ? 'Conectando...' : 'Conectar'; l.classList.toggle('main', !s.connected); }
  if (!s.canUndo && S.live) { S.live = false; $('#live').checked = false; }
  const st = $('#status'); st.className = s.connected ? 'ok' : 'bad'; st.innerHTML = s.joining ? `<b>… Conectando.</b> ${esc(s.joining)}` : !s.connected ? `<b>✕ Sin pedalera.</b> ${esc(s.error || 'Buscando la GT-100...')} Puedes seguir editando.` : `<b>✓ Conectada${s.link === 'Bluetooth' ? ` por Bluetooth a ${esc(s.via)}` : ''}.</b> Suena: ${esc(s.current || '–')}${s.sound ? ` (${esc(s.sound)})` : ''}${s.demo ? ' · <b>pedalera simulada</b>' : ''}${s.readOnly ? ' · <b>solo lectura: Probar y WRITE están bloqueados</b>' : ''}`;
}
onChange(why => {
  drawBar(); if (why === 'status') return; store(); if (['load', 'saved'].includes(why)) follow();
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
  const before = S.status.job, sounding = S.status.place; let s; try { s = await state(); } catch { s = { connected: false, error: 'El programa no responde.' }; }
  S.status = s; changed('status'); if (s.place !== sounding) drawSlots(); const j = s.job;
  if (j && before && (j.id === before.id || !before.id) && j.done && !before.done) { if (!j.error) { await loadView().catch(() => {}); toast(j.kind === 'guitarra' ? 'Listo. Vuelve a buscar opciones para usar tu guitarra.' : 'Listo: estas son las dos opciones con mayor match.'); } else toast(j.error, 'bad'); changed('panel'); }
  else if (j && !j.done && S.selected === 'amp' && document.activeElement?.tagName !== 'SELECT') { const b = $('.job b'), p = $('.job progress'); if (b) { b.textContent = j.text; if (j.progress) p.value = j.progress; } else if ($('#search')) changed('panel'); }
  if (s.connected && (s.scanning || Object.keys(S.names).length < s.names)) { try { S.names = (await api('names')).names; } catch {} drawSlots(); drawBar(); }
  setTimeout(poll, j && !j.done ? 600 : 1500);
}

// ---- presets: lista fija a la izquierda en pantallas anchas, ventana en el teléfono
const wide = matchMedia('(min-width:1100px)');
let bank = 'U', query = '', target = null, loading = false, wait;
function drawSlots() {
  const el = $('#slots'); if (!el) return; const from = bank === 'U' ? 0 : 200, q = query.toLowerCase(), now = target ?? S.slot; let html = '';
  for (let i = from; i < from + 200; i++) { const n = S.names[i]; if (q && !`${place(i)} ${n?.name ?? ''} ${n?.amp ?? ''}`.toLowerCase().includes(q)) continue; html += `<button data-slot="${i}" ${i === now ? 'class="sel" aria-current="true"' : ''}><i>${place(i)}</i><span><b>${esc(n ? n.name || '(sin nombre)' : '...')}</b><small>${esc(n?.amp ?? '')}</small></span>${S.status.connected && i === S.status.place ? '<em>suena</em>' : ''}</button>`; }
  el.innerHTML = html || '<p class="note">Nada coincide con la búsqueda.</p>';
}
const showSel = block => $('#slots .sel')?.scrollIntoView({ block });
function offline() { const b = $('#offline'); if (!b) return; const on = !!S.status.connected; b.hidden = on; $('#now').disabled = !on; $('#slots').inert = !on; $('#slots').classList.toggle('away', !on); }
const done = () => { if (!wide.matches) $('#dialog').close(); };
function fill(box) {
  box.innerHTML = `<div class="dhead"><h2>Presets</h2>${wide.matches ? '' : `<button class="icon" data-close aria-label="Cerrar">${icon('close', 18)}</button>`}</div>
    <div class="sources"><button id="now">Leer el que suena</button><label class="file">Abrir archivo<input type="file" id="import" accept="${LOCAL ? FILES : '.tsl,.syx'}" aria-label="Abrir un archivo .tsl o .syx"></label><button id="restore">Respaldos</button><button id="fresh">Nuevo</button></div>
    <div id="offline" class="warn" hidden>Conecta la pedalera para cargar sus presets.${LOCAL ? ' <button id="link2" class="main">Conectar</button>' : ''}</div>
    <div class="seg tabs" role="tablist"><button role="tab" data-bank="U">Tuyos (U)</button><button role="tab" data-bank="P">De fábrica (P)</button></div>
    <input id="find" type="search" placeholder="Buscar por nombre o ampli" value="${esc(query)}" aria-label="Buscar preset"><div id="slots"></div>`;
  const tabs = () => box.querySelectorAll('[data-bank]').forEach(b => b.setAttribute('aria-selected', b.dataset.bank === bank));
  tabs(); drawSlots(); offline(); box.querySelector('[data-close]')?.addEventListener('click', () => $('#dialog').close());
  const open = (name, b) => attempt(async () => { const r = await api(name); replace(r.patch, { slot: r.slot ?? null, saved: true }); done(); toast(`Abierto: ${r.name}.`); }, b);
  $('#now').onclick = e => open('read', e.target); $('#fresh').onclick = e => open('blank', e.target); $('#restore').onclick = backups; $('#import').onchange = e => { const f = e.target.files[0]; if (f) openFile(f); e.target.value = ''; };
  if ($('#link2')) $('#link2').onclick = async () => (await local).connectDialog();
  $('#find').oninput = e => { query = e.target.value; drawSlots(); };
  box.querySelectorAll('[data-bank]').forEach(b => b.onclick = () => { bank = b.dataset.bank; tabs(); drawSlots(); $('#slots').scrollTop = 0; showSel('nearest'); });
  $('#slots').onclick = e => { const b = e.target.closest('[data-slot]'); if (b) go(+b.dataset.slot, 0); };
}
function follow() { const b = (target ?? S.slot) >= 200 ? 'P' : 'U'; if ((target ?? S.slot) != null && b !== bank && $('#slots')) { bank = b; document.querySelectorAll('[data-bank]').forEach(x => x.setAttribute('aria-selected', x.dataset.bank === bank)); } drawSlots(); showSel('nearest'); }
function library() { if (wide.matches) return $('#find').focus(); if (S.slot != null) bank = S.slot < 200 ? 'U' : 'P'; fill(dialog('', 'library')); showSel('center'); }
function dock() { if ($('#dialog').open && $('#dialog').className === 'library') $('#dialog').close(); $('#dialog').innerHTML = ''; $('#side').innerHTML = ''; if (wide.matches) { fill($('#side')); follow(); } }
// Con las flechas se puede pasar rápido por varios: solo se lee el último.
function go(slot, delay = 350) { target = slot; drawBar(); follow(); clearTimeout(wait); wait = setTimeout(load, delay); }
const step = d => { const at = target ?? S.slot ?? S.status.place; go(at == null ? 0 : (at + d + 400) % 400); };
async function load() {
  if (loading) return; loading = true; let ok = null, from;
  try { while (target != null && from !== target) { from = target; ok = await api('read', { slot: from }); } } catch (e) { ok = null; toast(e.message, 'bad'); }
  loading = false; target = null;
  if (ok) { replace(ok.patch, { slot: ok.slot ?? from, saved: true }); done(); toast(`Cargado: ${place(from)} ${ok.name}. ${S.live ? 'Ya suena en la pedalera.' : 'Para oírlo, pulsa Probar.'}`); } else { drawBar(); follow(); }
}

// ---- archivos y respaldos
const take = r => { replace(r.patch, { slot: null }); $('#dialog').close(); toast(`Abierto: ${r.name}. Aún no está en la pedalera.`); };
function choose(title, note, rows, pick) { const d = dialog(`<div class="dhead"><h2>${title}</h2><button class="icon" data-close aria-label="Cerrar">${icon('close', 18)}</button></div>${note ? `<p class="note">${note}</p>` : ''}<div class="list">${rows.map((r, i) => `<button data-i="${i}">${esc(r)}</button>`).join('') || '<p>Aún no hay respaldos.</p>'}</div>`); d.querySelectorAll('[data-i]').forEach(b => b.onclick = () => pick(+b.dataset.i, b)); }
const openFile = f => attempt(async () => { const { patches } = await api('import', f); if (patches.length === 1) return take(patches[0]); choose('Elige un preset', '', patches.map(p => p.name || '(sin nombre)'), i => take(patches[i])); });
const backups = () => attempt(async () => { const { files } = await api('backups'); choose('Respaldos', 'Lo que había en cada posición antes de guardar encima.', files.map(f => f.replace(/\.syx$/, '')), (i, b) => attempt(async () => take(await api('backup', { file: files[i] })), b)); });

// ---- nombre y WRITE
function rename() {
  const d = dialog(`<form><h2>Nombre del preset</h2><label class="ctl wide"><span>Hasta 16 letras, sin acentos ni ñ</span><input id="newname" maxlength="16" value="${esc(patchName())}" autocomplete="off"></label><p class="note">Queda en la pedalera cuando pulses WRITE.</p><div class="form end"><button type="button" data-close>Cancelar</button><button class="main">Cambiar nombre</button></div></form>`), f = $('#newname');
  f.select(); d.querySelector('form').onsubmit = e => { e.preventDefault(); if (f.value.trimEnd() !== patchName()) setName(plain(f.value)); d.close(); };
}
// La GT-100 solo guarda letras simples: á pasa a a, ñ a n.
const plain = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function write() {
  const own = S.slot != null && S.slot < 200 ? S.slot : S.status.place != null && S.status.place < 200 ? S.status.place : 0;
  dialog(`<form method="dialog"><h2>Guardar en la GT-100</h2><label class="ctl wide"><span>Nombre (hasta 16 letras, sin acentos ni ñ)</span><input id="wname" maxlength="16" value="${esc(patchName())}" autocomplete="off"></label><label class="ctl wide"><span>Guardar en la posición</span><select id="wslot">${Array.from({ length: 200 }, (_, i) => `<option value="${i}" ${i === own ? 'selected' : ''}>${place(i)}   ${esc(S.names[i]?.name ?? '...')}</option>`).join('')}</select></label><p id="wtext" class="warn"></p><div class="form end"><button type="button" data-close>Cancelar</button><button type="button" class="main" id="wgo"></button></div></form>`);
  const draw = () => { const i = +$('#wslot').value, n = S.names[i]; $('#wtext').innerHTML = n ? `Reemplaza <b>${esc(n.name || '(sin nombre)')}</b> en ${place(i)}. Antes se guarda un respaldo de lo que había.` : 'Todavía estoy leyendo el contenido de esa posición.'; $('#wgo').textContent = `Guardar en ${place(i)}`; $('#wgo').disabled = !n; }; draw(); $('#wslot').onchange = draw; $('#dialog form').onsubmit = e => { e.preventDefault(); $('#wname').blur(); };
  $('#wgo').onclick = e => attempt(async () => {
    const i = +$('#wslot').value; const title = plain($('#wname').value).trimEnd(); if (!title) throw new Error('Escribe un nombre para el preset.'); if (title !== patchName()) setName(title); const r = await api('write', { slot: i, patch: toHex(), expected: S.names[i].name });
    S.slot = i; S.names = (await api('names')).names; markSaved(); $('#dialog').close(); toast(`Guardado como ${patchName()} en ${r.place} y comprobado. El anterior quedó en Respaldos.`);
  }, e.target).then(() => $('#wtext') && $('#dialog').open && api('names').then(r => { S.names = r.names; draw(); }).catch(() => {}));
}

// ---- menú: descargas
function menu() {
  const d = dialog(`<div class="dhead"><h2>Descargar este preset</h2><button class="icon" data-close aria-label="Cerrar">${icon('close', 18)}</button></div><div class="list"><button id="tsl">Para BOSS TONE STUDIO (.tsl)</button><button id="syx">Como SysEx (.syx)</button></div>`);
  const save = k => attempt(async () => { const r = await api('export', { patch: toHex(), format: k }, true), a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = (patchName().replace(/[^\w +()-]+/g, ' ').trim() || 'preset') + '.' + k; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); d.close(); });
  $('#tsl').onclick = () => save('tsl'); $('#syx').onclick = () => save('syx');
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
  $('#undo').innerHTML = icon('undo', 20); $('#redo').innerHTML = icon('redo', 20); $('#menu').innerHTML = icon('save', 20); $('#pencil').innerHTML = icon('pencil', 18); $('#prev').innerHTML = icon('left', 22); $('#next').innerHTML = icon('right', 22); $('#listicon').innerHTML = icon('list', 18); dock(); wide.addEventListener('change', dock);
  await loadTable(); const list = document.createElement('datalist'); list.id = 'targets'; list.innerHTML = T.targets.map(t => `<option value="${esc(t)}">`).join(''); document.body.append(list);
  watchControls(); watchPanel(); watchAmp(); watchDrag(); let draft = null; try { draft = JSON.parse(localStorage.draft || 'null'); } catch {}
  if (draft) { replace(draft.patch, { slot: draft.slot, first: true }); S.saved = draft.saved; } else { let r; try { r = await api('read'); } catch { r = await api('blank'); } replace(r.patch, { slot: r.slot ?? null, saved: true, first: true }); }
  $('#chain .tile.sel')?.scrollIntoView({ inline: 'center', block: 'nearest' }); $('#open').onclick = library; $('#prev').onclick = () => step(-1); $('#next').onclick = () => step(1); $('#menu').onclick = menu; $('#rename').onclick = rename; $('#undo').onclick = undo; $('#redo').onclick = redo; $('#write').onclick = write;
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
