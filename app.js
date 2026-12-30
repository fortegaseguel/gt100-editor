// Arranque, barra superior, biblioteca, carga de prueba y WRITE.
import { $, S, T, LOCAL, FILES, local, state, api, loadTable, onChange, changed, replace, markSaved, isDirty, undo, redo, patchName, place, toast, attempt, dialog, esc, toHex, setName, get, word, edit, alike, fromHex, snapshot } from './nucleo.js';
import { icon, GROUPS, OWN, FX, fxInfo, BLOCKS } from './iconos.js';
import { tuner } from './afinador.js';
import { drawChain, watchDrag, wasDrag, assign, switchOf, drawList, watchList, soloed, flipAmp, pressKind, flip } from './cadena.js';
import { watchControls, closePop } from './controles.js';
import { drawPanel, watchPanel } from './panel.js';
import { watchAmp, loadFiles, loadView, estimate, ampForm, namNow, lastChange, useProfile, settle, arrived, quiet } from './ampli.js';
import { toggleLine } from './curvas.js';
import { watchPedals, switches } from './pedales.js';

const still = (f, ms) => { let t; return () => { clearTimeout(t); t = setTimeout(f, ms); }; };
const guess = still(estimate, 160), store = still(() => { try { localStorage.draft = JSON.stringify({ patch: toHex(), slot: S.slot, saved: S.saved }); localStorage.pendientes = JSON.stringify(S.drafts); } catch {} }, 400);

// ---- cambios sin guardar: cada preset conserva los suyos aunque pases a otro
const slotKey = (s = S.slot) => s ?? 'n', drafts = () => Object.entries(S.drafts);
function track(why) {
  const k = slotKey(); if (isDirty()) { const base = JSON.parse(S.saved || '{}'); S.drafts[k] = { off: why === 'load' ? !!S.drafts[k]?.off : !S.status.connected, patch: toHex(), name: patchName(), base: S.saved ? toHex(base) : null, was: Array.from({ length: 16 }, (_, i) => String.fromCharCode(base[i] ?? 32)).join('').trimEnd() }; }
  else if (why !== 'load' || S.travel) delete S.drafts[k];       // abrir un preset no borra lo que tenía pendiente
}

// ---- pantallas en el teléfono: la cadena y, aparte, el bloque que se edita
const small = matchMedia('(max-width:900px)'); let entry = null, chainAt = 0;
function screen(name) { S.screen = name; document.body.dataset.screen = small.matches ? name : 'all'; }
export function openBlock(id) {
  S.selected = id; if (small.matches && S.screen !== 'block') { entry = snapshot(); chainAt = scrollY; history.pushState({ block: 1 }, ''); screen('block'); } drawChain(); drawPanel(); drawFoot(); if (small.matches) scrollTo(0, 0);
}
const closeBlock = () => S.screen === 'block' && history.back();
addEventListener('popstate', () => { if (S.screen !== 'block') return; screen('chain'); entry = null; closePop(); quiet(); drawChain(); drawList(); scrollTo(0, chainAt); requestAnimationFrame(() => { drawChain(); scrollTo(0, chainAt); }); });
function drawFoot() {
  if (S.screen !== 'block' || !small.matches) return; const n = S.selected === 'amp' ? namNow() : null, j = n?.busy;
  const html = j ? `<button data-foot="back">Volver</button><div class="job" role="status"><b>Calculando${j.progress ? ` ${Math.round(j.progress * 100)} %` : '...'}</b><progress max="1" ${j.progress ? `value="${j.progress}"` : ''}></progress></div>` : n ? `<button data-foot="back">Volver</button>${n.redo ? '<button class="main" data-foot="again">Recalcular opciones</button>' : n.pick?.on ? '<button class="main" data-foot="back">✓ Listo</button>' : n.pick ? `<button class="main" data-foot="use">Usar opción ${n.pick.n} (${n.pick.match} %)</button>` : ''}` : `${entry && snapshot() !== entry ? '<button data-foot="drop">Descartar cambios</button>' : ''}<button class="main" data-foot="back">✓ Listo</button>`;
  const el = $('#foot'); if (el.dataset.now !== html) { el.innerHTML = html; el.dataset.now = html; }
  $('#topname').innerHTML = `<b>${S.slot != null ? `<span class="tnum">${place(S.slot)}</span> ` : ''}${esc(patchName() || '(sin nombre)')}</b><small>${!S.status.connected ? '✕ sin pedalera' : syncing ? 'sincronizando...' : S.solo.size ? '♪ SOLO' : S.live ? '✓ en vivo' : 'en vivo apagado'}</small>`;
}


// ---- barra
function drawBar() {
  const s = S.status, off = !s.connected || (s.job && !s.job.done && s.job.kind !== 'buscar'); const at = target ?? S.slot; $('#slot').textContent = at == null ? 'Sin posición' : place(at); $('#name').textContent = (target == null ? patchName() : S.names[target]?.name) || '(sin nombre)'; $('#dirty').hidden = target != null || !isDirty(); $('#prev').disabled = $('#next').disabled = off; offline();
  $('#undo').disabled = !S.past.length; $('#redo').disabled = !S.future.length; $('#test').disabled = off || s.readOnly || target != null; $('#write').disabled = (off && s.connected) || s.readOnly || target != null; $('#write').textContent = s.connected ? 'WRITE' : 'Guardar borrador'; $('#back').hidden = !s.canUndo; $('#back').disabled = off; $('#livebox').hidden = !s.canUndo || s.readOnly;
  if (LOCAL) { const l = $('#link'); l.hidden = false; l.textContent = s.connected ? '✓ Conectado' : s.joining ? 'Conectando...' : 'Conectar'; l.classList.toggle('main', !s.connected); }
  if (LOCAL) { $('#livebox').hidden = !s.connected; $('#test').hidden = S.live && s.connected; } else if (!s.canUndo) S.live = false; $('#live').checked = S.live;
  const other = drafts().length; $('#pending').hidden = !other || (other === 1 && isDirty()); $('#pending').textContent = `Sin guardar: ${other}`; drawFoot();
  const st = $('#status'); st.className = s.connected ? 'ok' : 'bad'; st.innerHTML = s.joining ? `<b>… Conectando.</b> ${esc(s.joining)}` : !s.connected ? `<b>✕ Sin pedalera.</b> ${esc(s.error || 'Buscando la GT-100...')} Puedes seguir editando.` : `<b>✓ Conectada${s.link === 'Bluetooth' ? ` por Bluetooth a ${esc(s.via)}` : ''}.</b> Suena: ${esc(s.current || '–')}${s.sound ? ` (${esc(s.sound)})` : ''}${s.demo ? ' · <b>pedalera simulada</b>' : ''}${s.readOnly ? ' · <b>solo lectura: Probar y WRITE están bloqueados</b>' : ''}`;
}
onChange(why => {
  if (why === 'foot') { drawBar(); store(); if (small.matches) drawList(); drawChain(); if (!document.activeElement?.matches('input,select')) drawPanel(); return; }
  if (why === 'load') S.solo.clear();
  if (['edit', 'knob', 'chain', 'name', 'load', 'saved'].includes(why)) { if (why !== 'saved') settle(); track(why); } drawBar(); if (why === 'status') return; store(); if (small.matches && !['knob', 'panel'].includes(why)) drawList(); if (['load', 'saved'].includes(why)) follow();
  if (why === 'knob') { if (S.selected === 'amp') drawChain(); } else { closePop(); if (why !== 'panel' && why !== 'saved') drawChain(); if (why !== 'saved') drawPanel(); }
  if (!['panel', 'saved', 'name'].includes(why)) guess(); if (S.live && !['panel', 'saved'].includes(why)) sendLive();
});

// ---- en vivo: cada cambio suena al momento, sin guardarse
let sending = false, pending = false;
/** Bypass o SOLO: suena en la pedalera, pero no es el preset. Se anota para no confundirlo con él al volver a abrir la app. */
function temporary() { const t = S.hear ?? soloed(); try { if (t) localStorage.temporal = JSON.stringify(t); else localStorage.removeItem('temporal'); } catch {} return t; }
const isTemporary = patch => { try { const t = JSON.parse(localStorage.temporal || 'null'); return !!t && alike(fromHex(t), fromHex(patch)); } catch { return false; } };
async function sendLive() {
  if (S.leveling || LOCAL && (!S.status.connected || syncing)) return; if (sending) { pending = true; return; } sending = true; const name = patchName();
  try { await api('tweak', { patch: temporary() ?? toHex(), slot: S.slot }); known = name; lastSent = toHex(); if (LOCAL) S.status.canUndo = (await state()).canUndo; drawBar(); } catch (e) { S.live = false; $('#live').checked = false; toast('En vivo se apagó: ' + e.message, 'bad'); } sending = false; if (pending && S.live) { pending = false; sendLive(); } else if (S.live) arrived();
}

// ---- sincronizar: al conectar, y cuando cambias de preset en la pedalera, se abre lo que está sonando
let syncing = false, known = null, odd = 0, waiting = false, lastSent = null, clean = false;
/** Lo descartado solo queda un tiempo en Respaldos, por si hacía falta. */
const discarded = () => { try { return JSON.parse(localStorage.descartados || '[]'); } catch { return []; } };
function stash(patch, name) { const d = new Date(), z = n => String(n).padStart(2, '0'); try { localStorage.descartados = JSON.stringify([{ file: `Sin guardar ${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}.${z(d.getMinutes())} ${name}`, name, patch }, ...discarded()].slice(0, 20)); } catch {} }
/** Cambios que ya habían sonado en la pedalera y ella perdió. Los hechos sin conexión se conservan. */
function dropDrafts() { let n = 0; for (const [k, x] of drafts()) if (!x.off) { stash(x.patch, x.name); delete S.drafts[k]; n++; } return n; }
const dropped = n => ` ${n === 1 ? 'Se descartó un cambio' : `Se descartaron ${n} cambios`} sin guardar; hay copia en Respaldos.`;
async function sync(back) {
  if (syncing) return; syncing = true; S.live = false; let at = null; drawBar();
  try {
    const r = await api('read', { fresh: !back }); if (back && r.name === known) {
      const now = fromHex(r.patch), base = S.saved ? JSON.parse(S.saved) : null, reset = base && lastSent && alike(now, base) && !alike(fromHex(lastSent), base);
      if (!reset || S.drafts[slotKey()]?.off) return;       // solo se cortó la conexión: sigue lo que estabas editando
      const n = dropDrafts(); replace(toHex(base), { saved: true }); toast(`La pedalera se reinició.${dropped(Math.max(n, 1))}`); return;
    }
    // Suena justo lo que tenías abierto, aunque no esté guardado: no se pierde cuál es su posición ni qué había guardado ahí.
    if (isTemporary(r.patch) || S.slot != null && alike(fromHex(r.patch), S.mem)) { known = r.name; waiting = false; at = S.slot; changed('place'); toast(`Sincronizado: ${r.name}${isDirty() ? ', con tus cambios sin guardar' : ''}.`); return; }
    clean = LOCAL && known === null; const n = clean ? dropDrafts() : 0, left = isDirty() && S.drafts[slotKey()] ? patchName() : ''; known = r.name; waiting = r.slot == null; replace(r.patch, { slot: r.slot ?? null, saved: true }); toast(`Sincronizado: ${r.name}.${n ? dropped(n) : ''}${left ? ` Tus cambios de ${left} quedaron en Sin guardar.` : ''}`); at = r.slot;
  } catch (e) { toast(e.message, 'bad'); } finally { syncing = false; S.live = localStorage.vivo !== 'no'; drawBar(); if (S.live) sendLive(); if (at != null) adopt(at).catch(() => {}); if (S.selected === 'amp') drawPanel(); }
}
/** Ya se sabe en qué posición está lo que suena: compara con lo guardado ahí y con tus cambios pendientes. */
async function adopt(slot) {
  waiting = false; const first = clean; clean = false; const b = fromHex((await api('read', { slot })).patch), mine = S.drafts[slot];
  for (const k of switches(b).feet) if (!mine) b[k] = S.mem[k];       // pisado en la pedalera
  if (first && !mine && S.mem && !isDirty() && !alike(S.mem, b)) {       // cambios sin grabar hechos desde otro equipo
    const name = patchName(), heard = snapshot(), all = Array.from({ length: 200 }, (_, i) => S.names[i]?.name), sure = all.every(x => x !== undefined) && all.filter(x => x.trimEnd() === name).length === 1;
    const back = () => { stash(toHex(), name); replace(toHex(b), { slot, saved: true }); known = patchName(); toast(`${name} tenía cambios sin grabar. Volví a lo guardado en ${place(slot)}; hay copia en Respaldos.`); };
    if (sure) return back();       // con nombres repetidos, o sin conocerlos todos, podría ser otro preset: se pregunta
    S.slot = slot; S.saved = JSON.stringify(b); track('edit'); changed('place'); const d = dialog(`<h2>Hay cambios sin grabar</h2><p>En la pedalera suena <b>${esc(name)}</b> con cambios que no se guardaron, quizá desde otro equipo. Parece ser ${place(slot)}.</p><div class="list"><button class="main" id="revert">Volver a lo guardado en ${place(slot)}</button><button id="keep">Conservar los cambios</button></div>`);
    $('#revert').onclick = () => { d.close(); if (S.slot === slot && snapshot() === heard) back(); }; $('#keep').onclick = () => d.close(); return;
  } if (S.drafts.n && alike(fromHex(S.drafts.n.patch), S.mem)) delete S.drafts.n; S.slot = slot; S.saved = alike(S.mem, b) ? snapshot() : JSON.stringify(b);
  if (!mine || alike(fromHex(mine.patch), S.mem)) { if (!isDirty()) delete S.drafts[slot]; return changed('place'); }
  changed('place'); const d = dialog(`<h2>${place(slot)} tiene cambios tuyos sin guardar</h2><p>En la pedalera suena <b>${esc(patchName())}</b>, sin esos cambios.</p><div class="list"><button class="main" id="mine">Seguir con mis cambios</button><button id="theirs">Usar lo que suena y descartarlos</button></div>`);
  $('#mine').onclick = () => { d.close(); replace(mine.patch, { slot, base: toHex(b) }); }; $('#theirs').onclick = () => { delete S.drafts[slot]; track('edit'); changed('place'); d.close(); };
}
function follower(s, was) {
  if (!LOCAL || syncing || loading || sending || pending) return; if (!s.connected) { odd = 0; return; } if (!was.connected) return sync(known !== null);
  if (waiting && s.place != null && S.slot == null) return adopt(s.place).catch(() => {}); if (known === null || s.current === known || s.current === patchName()) { odd = 0; if (s.current === patchName()) known = s.current; return; }
  if (++odd > 1) { odd = 0; clean = false; sync(); }
}

// ---- lo que enciendes o apagas en la propia pedalera se ve aquí
let turn = 0, pressing = false; addEventListener('pointerdown', () => pressing = true, true); for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => pressing = false, true);
const steady = () => LOCAL && S.status.connected && S.live && !document.hidden && !syncing && !loading && !sending && !pending && !waiting && !S.leveling && !pressing && !temporary() && target == null && known === patchName();
/** Pisar un pedal no es editar el preset: cambia lo que se ve, sin marcarlo como cambio por guardar. */
function stepped(on, feet) {
  const keys = Object.keys(on).map(Number).filter(k => S.mem[k] !== on[k]); if (!keys.length) return false; const touched = s => { const m = JSON.parse(s); for (const k of keys) if (feet.includes(k)) m[k] = on[k]; return JSON.stringify(m); };
  const draft = S.drafts[slotKey()], clean = !isDirty(); for (const k of keys) S.mem[k] = on[k]; if (S.saved) S.saved = touched(S.saved); if (entry) { const m = JSON.parse(entry); for (const k of keys) m[k] = on[k]; entry = JSON.stringify(m); }
  if (!clean || isDirty()) track('edit'); else if (draft) delete S.drafts[slotKey()]; lastSent = toHex(); changed('foot'); return true;
}
async function watchSwitches() {
  try { if (steady()) { const { feet, rest } = switches(), keys = [...new Set([...feet, ...(S.status.scanning || !rest.length ? [] : [rest[turn++ % rest.length]])])], was = snapshot(); if (keys.length) { const { on } = await api('peek', { keys }); if (on && steady() && snapshot() === was) stepped(on, feet); } } } catch { /* se cortó o cambió: se vuelve a mirar */ }
  setTimeout(watchSwitches, 350);
}

async function poll() {
  const was = S.status;
  const before = S.status.job, sounding = S.status.place; let s; try { s = await state(); } catch { s = { connected: false, error: 'El programa no responde.' }; }
  S.status = s; changed('status'); follower(s, was); if (s.place !== sounding) drawSlots(); const j = s.job;
  if (j && before && (j.id === before.id || !before.id) && j.done && !before.done) { if (!j.error) { await loadView().catch(() => {}); toast(j.kind === 'guitarra' ? 'Listo. Vuelve a buscar opciones para usar tu guitarra.' : lastChange() || 'Listo: estas son las dos opciones con mayor match.'); } else toast(j.error, 'bad'); changed('panel'); }
  else if (j && !j.done && S.selected === 'amp' && document.activeElement?.tagName !== 'SELECT') { const b = $('.job b'), p = $('.job progress'); if (b) { b.textContent = j.text; if (j.progress) p.value = j.progress; } else if ($('#search')) changed('panel'); }
  if (s.connected && (s.scanning || Object.keys(S.names).length < s.names)) { try { S.names = (await api('names')).names; } catch {} drawSlots(); drawBar(); }
  setTimeout(poll, j && !j.done ? 600 : 1500);
}

// ---- presets: lista fija a la izquierda en pantallas anchas, ventana en el teléfono
const wide = matchMedia('(min-width:1100px)');
let bank = 'U', query = '', target = null, loading = false, wait;
let copied = new Set(); const offRead = () => !S.status.connected && LOCAL;
async function loadCopies() { if (!LOCAL) return; try { copied = new Set((await api('copies')).slots); if (!S.status.connected) S.names = { ...(await api('names')).names, ...S.names }; } catch {} drawSlots(); offline(); }
function drawSlots() {
  const el = $('#slots'); if (!el) return; const from = bank === 'U' ? 0 : 200, q = query.toLowerCase(), now = target ?? S.slot; let html = '';
  for (let i = from; i < from + 200; i++) { const n = S.names[i]; if (q && !`${place(i)} ${n?.name ?? ''} ${n?.amp ?? ''}`.toLowerCase().includes(q)) continue; const away = offRead() && !copied.has(i) && !S.drafts[i]; html += `<button data-slot="${i}" ${i === now ? 'class="sel" aria-current="true"' : ''} ${away ? 'disabled' : ''}><i>${place(i)}</i><span><b>${esc(n ? n.name || '(sin nombre)' : '...')}</b><small>${esc(n?.amp ?? '')}</small></span>${S.drafts[i] ? '<em class="edited">sin guardar</em>' : S.status.connected && i === S.status.place ? '<em>suena</em>' : offRead() && copied.has(i) ? '<em>recordado</em>' : ''}</button>`; }
  el.innerHTML = html || '<p class="note">Nada coincide con la búsqueda.</p>';
}
const showSel = block => $('#slots .sel')?.scrollIntoView({ block });
function offline() { const b = $('#offline'); if (!b) return; const on = !!S.status.connected, some = LOCAL && copied.size; b.hidden = on; $('#now').disabled = !on; $('#slots').inert = !on && !some; $('#slots').classList.toggle('away', !on && !some);
  const t = $('#offtext'); if (t) t.textContent = some ? `Sin pedalera puedes abrir y editar los ${copied.size} presets que la app recuerda (dicen «recordado»). Tus cambios quedan pendientes en su posición; al conectar, grábalos con WRITE.` : 'Conecta la pedalera para cargar sus presets. La app recuerda cada preset que abras, para editarlo después sin pedalera.'; }
const done = () => { if (!wide.matches) $('#dialog').close(); };
function fill(box) {
  box.innerHTML = `<div class="dhead"><h2>Presets</h2>${wide.matches ? '' : `<button class="icon" data-close aria-label="Cerrar">${icon('close', 18)}</button>`}</div>
    <div class="sources"><button id="now">Leer el que suena</button><label class="file">Abrir archivo<input type="file" id="import" accept="${LOCAL ? FILES : '.tsl,.syx'}" aria-label="Abrir un archivo .tsl o .syx"></label><button id="phone">Borradores${kept().length ? ` (${kept().length})` : ''}</button><button id="restore">Respaldos</button><button id="fresh">Nuevo</button><button id="clone" ${S.status.connected && !S.status.readOnly ? '' : 'disabled'}>Copiar este a otra posición</button></div>
    <div id="offline" class="warn" hidden><span id="offtext">Conecta la pedalera para cargar sus presets.</span>${LOCAL ? ' <button id="link2" class="main">Conectar</button>' : ''}</div>
    <div class="seg tabs" role="tablist"><button role="tab" data-bank="U">Tuyos (U)</button><button role="tab" data-bank="P">De fábrica (P)</button></div>
    <input id="find" type="search" placeholder="Buscar por nombre o ampli" value="${esc(query)}" aria-label="Buscar preset"><div id="slots"></div>`;
  const tabs = () => box.querySelectorAll('[data-bank]').forEach(b => b.setAttribute('aria-selected', b.dataset.bank === bank));
  tabs(); drawSlots(); offline(); loadCopies(); box.querySelector('[data-close]')?.addEventListener('click', () => $('#dialog').close());
  const open = (name, b) => attempt(async () => { const r = await api(name); waiting = false; if (name === 'read') known = r.name; replace(r.patch, { slot: r.slot ?? null, saved: true }); done(); toast(`Abierto: ${r.name}.`); }, b);
  $('#now').onclick = e => open('read', e.target); $('#fresh').onclick = e => open('blank', e.target); $('#clone').onclick = () => write(true); $('#restore').onclick = backups; $('#phone').onclick = phoneList; $('#import').onchange = e => { const f = e.target.files[0]; if (f) openFile(f); e.target.value = ''; };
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
  waiting = false;
  if (ok && !ok.copy && !S.drafts[from] && LOCAL && S.live && S.status.connected) try { await api('select', { slot: from, patch: ok.patch }); } catch { /* si no cambia, En vivo lo carga igual */ }
  if (ok) { const mine = S.drafts[from]; replace(mine?.patch ?? ok.patch, mine ? { slot: from, base: ok.patch } : { slot: ok.slot ?? from, saved: true }); done(); toast(`Cargado: ${place(from)} ${mine ? patchName() + ', con tus cambios sin guardar' : ok.name}. ${ok.copy ? `Es la versión que la app recordaba (${when(ok.copy)}). Edítalo: al conectar la pedalera, grábalo con WRITE en ${place(from)}.` : S.live ? 'Ya suena en la pedalera.' : 'Para oírlo, pulsa Probar.'}`); if (!ok.copy) copied.add(from); } else { drawBar(); follow(); }
}

// ---- archivos y respaldos
const take = r => { waiting = false; replace(r.patch, { slot: null }); $('#dialog').close(); toast(`Abierto: ${r.name}. Aún no está en la pedalera.`); };
function choose(title, note, rows, pick) { const d = dialog(`<div class="dhead"><h2>${title}</h2><button class="icon" data-close aria-label="Cerrar">${icon('close', 18)}</button></div>${note ? `<p class="note">${note}</p>` : ''}<div class="list">${rows.map((r, i) => `<button data-i="${i}">${esc(r)}</button>`).join('') || '<p>Aún no hay respaldos.</p>'}</div>`); d.querySelectorAll('[data-i]').forEach(b => b.onclick = () => pick(+b.dataset.i, b)); }
const isProfile = async f => LOCAL && /\.json$/i.test(f.name) && (await f.text()).includes('tonelab-gt100-perfil');
const openFile = f => attempt(async () => { if (await isProfile(f)) { $('#dialog').close(); return useProfile(f); } const { patches } = await api('import', f); if (patches.length === 1) return take(patches[0]); choose('Elige un preset', '', patches.map(p => p.name || '(sin nombre)'), i => take(patches[i])); });
const backups = () => attempt(async () => { const { files } = await api('backups'), old = LOCAL ? discarded() : []; choose('Respaldos', 'Lo que había en cada posición antes de guardar encima, y los cambios sin guardar que se descartaron.', [...old.map(x => x.file), ...files.map(f => f.replace(/\.syx$/, ''))], (i, b) => attempt(async () => take(i < old.length ? old[i] : await api('backup', { file: files[i - old.length] })), b)); });

// ---- presets guardados en el teléfono: lo que editas sin pedalera, para grabarlo cuando la conectes
const kept = () => { try { return JSON.parse(localStorage.enTelefono || '[]'); } catch { return []; } };
const when = t => new Date(t).toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'short' });
function keepHere() {
  const d = dialog(`<form><h2>Guardar borrador</h2><p class="note">${S.status.connected ? 'Queda como borrador en la app, aparte de la pedalera. No crea archivos.' : S.slot != null ? `Tus cambios en ${place(S.slot)} ya quedan pendientes en esa posición: al conectar la pedalera, pulsa WRITE para grabarlos. Si además quieres un borrador con nombre propio, guárdalo aquí.` : 'Sin pedalera no se puede grabar en la GT-100.'} Después lo abres en Presets → Borradores y, con la pedalera conectada, lo grabas con WRITE.</p><label class="ctl wide"><span>Nombre (hasta 16 letras, sin acentos ni ñ)</span><input id="kname" maxlength="16" value="${esc(patchName())}" autocomplete="off"></label><p class="note" id="ksame"></p><div class="form end"><button type="button" data-close>Cancelar</button><button class="main">Guardar borrador</button></div></form>`), f = $('#kname');
  const same = () => { $('#ksame').textContent = kept().some(x => x.name === plain(f.value).trimEnd()) ? 'Ya tienes un borrador con ese nombre: se reemplaza.' : ''; }; same(); f.oninput = same; f.select();
  d.querySelector('form').onsubmit = e => { e.preventDefault(); const name = plain(f.value).trimEnd(); if (!name) return f.focus(); if (name !== patchName()) setName(name);
    const l = kept().filter(x => x.name !== name); l.unshift({ name, patch: toHex(), date: Date.now() });
    try { localStorage.enTelefono = JSON.stringify(l); } catch { return toast('No queda espacio en el teléfono para guardar el borrador.', 'bad'); }
    d.close(); toast(`Borrador guardado: ${name}. Con la pedalera conectada, ábrelo en Presets → Borradores y grábalo con WRITE.`); };
}
function phoneList() {
  const draw = () => { const l = kept(); d.querySelector('.kept').innerHTML = l.map((x, i) => `<div class="krow"><button data-kopen="${i}"><b>${esc(x.name)}</b><small>Guardado el ${when(x.date)}</small></button><button data-kdel="${i}" aria-label="Borrar ${esc(x.name)}">Borrar</button></div>`).join('') || '<p class="note">Todavía no guardas borradores. Edita un preset sin pedalera y pulsa «Guardar borrador».</p>'; };
  const d = dialog(`<div class="dhead"><h2>Borradores</h2><button class="icon" data-close aria-label="Cerrar">${icon('close', 18)}</button></div><p class="note">Presets que guardaste como borrador, por ejemplo sin pedalera. Quedan en la app, sin archivos. Abre uno y, con la pedalera conectada, grábalo en una posición con WRITE.</p><div class="form"><button id="keepnow">Guardar el que estoy editando como borrador</button></div><div class="list kept"></div>`);
  draw(); $('#keepnow').onclick = keepHere;
  d.querySelector('.kept').onclick = e => { const b = e.target.closest('button'); if (!b) return; const l = kept();
    if (b.dataset.kopen) { const x = l[+b.dataset.kopen]; waiting = false; replace(x.patch, { slot: null }); d.close(); toast(`Abierto: ${x.name}. ${S.status.connected ? 'Para dejarlo en la pedalera, pulsa WRITE y elige la posición.' : 'Cuando conectes la pedalera, pulsa WRITE para grabarlo.'}`); }
    if (b.dataset.kdel) { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = '¿Borrar? Toca otra vez'; return; } l.splice(+b.dataset.kdel, 1); localStorage.enTelefono = JSON.stringify(l); draw(); } };
}

// ---- nombre y WRITE
function rename() {
  const d = dialog(`<form><h2>Nombre del preset</h2><label class="ctl wide"><span>Hasta 16 letras, sin acentos ni ñ</span><input id="newname" maxlength="16" value="${esc(patchName())}" autocomplete="off"></label><p class="note">Queda en la pedalera cuando pulses WRITE.</p><div class="form end"><button type="button" data-close>Cancelar</button><button class="main">Cambiar nombre</button></div></form>`), f = $('#newname');
  f.select(); d.querySelector('form').onsubmit = e => { e.preventDefault(); if (f.value.trimEnd() !== patchName()) setName(plain(f.value)); d.close(); };
}
// La GT-100 solo guarda letras simples: á pasa a a, ñ a n.
const plain = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function write(copy = false) {
  const mine = S.slot != null && S.slot < 200, own = mine ? S.slot : S.status.place != null && S.status.place < 200 ? S.status.place : 0;
  let mode = mine && !copy ? 'here' : 'copy', to = mine ? (own + 1) % 200 : own;
  const nameOf = i => esc(S.names[i]?.name ?? '...'), at = () => mode === 'here' ? own : to;
  dialog(`<form method="dialog"><h2>Guardar en la GT-100</h2>${mine ? `<div class="seg wmode" role="radiogroup" aria-label="Dónde guardar"><button type="button" role="radio" data-mode="here">Aquí, en ${place(own)}</button><button type="button" role="radio" data-mode="copy">Copia en otra posición</button></div>` : ''}<label class="ctl wide"><span>Nombre (hasta 16 letras, sin acentos ni ñ)</span><input id="wname" maxlength="16" value="${esc(patchName())}" autocomplete="off"></label><div id="wwhere"></div><p id="wtext" class="warn"></p><div class="form end"><button type="button" data-close>Cancelar</button><button type="button" class="main" id="wgo"></button></div></form>`);
  const where = () => { $('#wwhere').innerHTML = mode === 'here' ? '' : `<label class="ctl wide"><span>Banco</span><select id="wbank">${Array.from({ length: 50 }, (_, k) => `<option value="${k}" ${k === Math.floor(to / 4) ? 'selected' : ''}>Banco U${String(k + 1).padStart(2, '0')}</option>`).join('')}</select></label><div class="ctl wide"><span>Posición dentro del banco</span><div class="wnum" role="radiogroup" aria-label="Posición dentro del banco"></div></div>`; nums(); };
  const nums = () => { const el = $('.wnum'); if (el) el.innerHTML = [0, 1, 2, 3].map(k => { const i = Math.floor(to / 4) * 4 + k; return `<button type="button" role="radio" aria-checked="${i === to}" data-num="${i}"><b>${i % 4 + 1}</b> ${nameOf(i)}${i === own && mine ? ' <small>(este)</small>' : ''}</button>`; }).join(''); };
  const draw = () => { const i = at(), n = S.names[i]; document.querySelectorAll('.wmode [data-mode]').forEach(b => b.setAttribute('aria-checked', b.dataset.mode === mode)); nums();
    $('#wtext').innerHTML = !n ? 'Todavía estoy leyendo el contenido de esa posición.' : `${mode === 'copy' && i === own && mine ? 'Es la misma posición en que estás. ' : ''}Reemplaza <b>${esc(n.name || '(sin nombre)')}</b> en ${place(i)}. Antes se guarda un respaldo de lo que había.${mode === 'copy' && mine && i !== own ? ` ${place(own)} queda como estaba guardado.` : ''}`;
    $('#wgo').textContent = `${mode === 'copy' && mine ? 'Copiar' : 'Guardar'} en ${place(i)}`; $('#wgo').disabled = !n; };
  where(); draw(); $('#dialog form').onsubmit = e => { e.preventDefault(); $('#wname').blur(); };
  $('#dialog form').onclick = e => { const b = e.target.closest('button'); if (b?.dataset.mode && b.dataset.mode !== mode) { mode = b.dataset.mode; where(); draw(); } if (b?.dataset.num) { to = +b.dataset.num; draw(); } };
  $('#dialog form').onchange = e => { if (e.target.id === 'wbank') { to = +e.target.value * 4 + to % 4; draw(); } };
  $('#wgo').onclick = e => attempt(async () => {
    const i = at(), from = S.slot; const title = plain($('#wname').value).trimEnd(); if (!title) throw new Error('Escribe un nombre para el preset.'); if (title !== patchName()) setName(title); const r = await api('write', { slot: i, patch: toHex(), expected: S.names[i].name });
    delete S.drafts[slotKey()]; delete S.drafts[i]; S.slot = i; waiting = false; S.names = (await api('names')).names; markSaved(); $('#dialog').close();
    toast((mine && from !== i ? `Copiado como ${patchName()} en ${r.place} y comprobado. Ahora estás en la copia; ${place(from)} quedó como estaba. Lo que había en ${r.place} quedó en Respaldos.` : `Guardado como ${patchName()} en ${r.place} y comprobado. El anterior quedó en Respaldos.`) + (r.moved && from !== i ? ` La pedalera quedó en ${r.place}.` : ''));
  }, e.target).then(() => $('#wtext') && $('#dialog').open && api('names').then(r => { S.names = r.names; draw(); }).catch(() => {}));
}

/** Todos los presets con cambios, para guardarlos de una vez. */
function pendingList() {
  const rows = () => drafts().map(([k, x]) => ({ k, x, own: k !== 'n' && +k < 200 })), ready = () => rows().filter(r => r.own);
  const d = dialog(''), draw = (text = '') => {
    const all = rows(), n = ready().length; if (!all.length) return d.close();
    d.innerHTML = `<div class="dhead"><h2>Cambios sin guardar</h2><button class="icon" data-close aria-label="Cerrar">${icon('close', 18)}</button></div><p class="note">La pedalera no guarda nada hasta que lo aceptes aquí o con WRITE.</p><div class="pend">${all.map(({ k, x, own }) => `<div><button data-go="${k}"><i>${k === 'n' ? 'Sin posición' : place(+k)}</i><b>${esc(x.name || '(sin nombre)')}</b><small>${own ? x.was && x.was !== x.name ? `reemplaza ${esc(x.was)}` : 'mismo nombre' : 'ábrelo y elige dónde guardarlo'}</small></button><button data-drop="${k}">Descartar</button></div>`).join('')}</div>${text ? `<p class="warn" role="status">${esc(text)}</p>` : ''}<div class="form end"><button data-close>Seguir editando</button>${n ? `<button class="main" id="all" ${S.status.connected ? '' : 'disabled'}>Guardar ${n === 1 ? 'este' : 'los ' + n} en la GT-100</button>` : ''}</div>`;
    d.querySelectorAll('[data-close]').forEach(b => b.onclick = () => d.close());
    d.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { const k = b.dataset.go; d.close(); if (k === 'n') { const x = S.drafts.n; if (S.slot !== null) replace(x.patch, { slot: null, ...(x.base ? { base: x.base } : {}) }); } else if (+k !== S.slot) S.status.connected ? go(+k, 0) : replace(S.drafts[k].patch, { slot: +k, base: S.drafts[k].base }); });
    d.querySelectorAll('[data-drop]').forEach(b => b.onclick = () => { const k = b.dataset.drop, x = S.drafts[k]; if (b.dataset.sure) { if (String(slotKey()) === k && x.base) replace(x.base, { saved: true }); delete S.drafts[k]; store(); drawBar(); drawSlots(); draw(); } else { b.dataset.sure = 1; b.textContent = '¿Seguro?'; } });
    if ($('#all')) $('#all').onclick = async () => {
      const list = ready(); let n = 0; d.querySelectorAll('button').forEach(b => b.disabled = true); const b = $('#all');
      try { for (const { k, x } of list) { b.textContent = `Guardando ${++n} de ${list.length}...`; await api('write', { slot: +k, patch: x.patch, expected: x.was }); delete S.drafts[k]; if (S.slot === +k) markSaved(); } S.names = (await api('names')).names; store(); drawSlots(); drawBar(); d.close(); toast(`Guardados y comprobados: ${list.length}. Lo anterior quedó en Respaldos.`); if (drafts().length) pendingList(); }
      catch (e) { store(); drawBar(); draw(`${place(+list[n - 1].k)}: ${e.message}${n > 1 ? ` Los ${n - 1} anteriores sí quedaron guardados.` : ''}`); }
    };
  }; draw();
}

// ---- menú: descargas
function menu() {
  const d = dialog(`<div class="dhead"><h2>Descargar este preset</h2><button class="icon" data-close aria-label="Cerrar">${icon('close', 18)}</button></div><div class="list"><button id="tsl">Para BOSS TONE STUDIO (.tsl)</button><button id="syx">Como SysEx (.syx)</button></div>`);
  const save = k => attempt(async () => { const r = await api('export', { patch: toHex(), format: k }, true), file = (patchName().replace(/[^\w +()-]+/g, ' ').trim() || 'preset') + '.' + k; if (APP) { if (await (await import('./nativo.js')).save(file, await r.blob())) { d.close(); toast('Archivo guardado.'); } return; } const a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = file; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); d.close(); });
  $('#tsl').onclick = () => save('tsl'); $('#syx').onclick = () => save('syx');
}

function settings() {
  const p = S.status.profile, busy = S.status.job && !S.status.job.done;
  const d = dialog(`<div class="dhead"><h2>Ajustes</h2><button class="icon" data-close aria-label="Cerrar">${icon('close', 18)}</button></div><h3>Perfil de mi GT-100</h3><p class="${p ? 'tip' : 'warn'}">${p ? `<b>✓ Cargado.</b> ${esc(p)}.` : '<b>Sin perfil.</b> Emular NAM usa un modelo aproximado.'}</p><p class="note">Son las mediciones de tu pedalera. Mejoran las opciones que propone Emular NAM; no cambian tus presets.</p>${APP ? `<p class="note">App instalada, versión ${esc(APP.version())}. Funciona sin internet y no tiene permiso para usarlo.</p>` : ''}
    <div class="form"><label class="file ${p ? '' : 'main'}">${p ? 'Cambiar perfil' : 'Cargar perfil'}<input type="file" id="myprofile" accept="${FILES}" aria-label="Cargar el perfil de mi GT-100" ${busy ? 'disabled' : ''}></label>${p ? `<button id="dropprofile" ${busy ? 'disabled' : ''}>Quitar</button>` : ''}</div>${busy ? '<p class="note">Espera a que termine el cálculo para cambiarlo.</p>' : ''}`);
  $('#myprofile').onchange = e => { const f = e.target.files[0]; if (f) attempt(async () => { await useProfile(f); settings(); }); }; if ($('#dropprofile')) $('#dropprofile').onclick = e => attempt(async () => { await useProfile(null); d.close(); }, e.target);
}

// ---- elegir efecto
export function palette(only = null) {
  const types = T.by['FX2: FX TYPE'].enum, can = only === 5 ? T.by['FX1: FX TYPE'].enum : types;
  const items = g => [...(only ? [] : OWN.filter(o => o[0] === g).map(([, id, name]) => { const sw = switchOf(id), on = sw && get(sw); return `<button data-own="${id}">${icon(BLOCKS[id].icon, 26)}<b>${name}</b><small>${on ? 'ya encendido' : 'bloque propio'}</small></button>`; })), ...can.filter(t => fxInfo(t).group === g).map(t => `<button data-fx="${esc(t)}">${icon(fxInfo(t).icon, 26)}<b>${esc(fxInfo(t).label)}</b><small>${only ? esc(t) : 'en FX1 o FX2'}</small></button>`)];
  const d = dialog(`<div class="dhead"><h2>${only ? 'Efecto para ' + BLOCKS[only].key : 'Agregar efecto'}</h2><button class="icon" data-close aria-label="Cerrar">${icon('close', 18)}</button></div>${GROUPS.map(g => [g, items(g)]).filter(x => x[1].length).map(([g, x]) => `<h3>${g}</h3><div class="palette">${x.join('')}</div>`).join('')}`, 'library');
  d.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.own) { const id = +b.dataset.own, sw = switchOf(id); S.selected = id; d.close(); sw && !get(sw) ? edit({ [sw]: 1 }) : changed('select'); openBlock(id); }
    if (b.dataset.fx) { const t = b.dataset.fx; if (assign(t, only)) { d.close(); return openBlock(S.selected); } const ids = ['TERA ECHO', 'OVERTONE'].includes(t) ? [6] : [5, 6]; d.innerHTML = `<h2>${ids.length > 1 ? 'FX1 y FX2 están ocupados' : 'Ese efecto solo va en FX2, que está ocupado'}</h2><p>Elige qué reemplazar por <b>${esc(fxInfo(t).label)}</b>.</p><div class="list">${ids.map(i => `<button data-rep="${i}">${BLOCKS[i].key}: ${esc(fxInfo(word(BLOCKS[i].key + ': FX TYPE')).label)}</button>`).join('')}<button data-close>Cancelar</button></div>`; d.querySelector('[data-close]').onclick = () => d.close(); d.querySelectorAll('[data-rep]').forEach(x => x.onclick = () => { assign(t, +x.dataset.rep); d.close(); openBlock(S.selected); }); }
  };
}

// ---- versión nueva: al abrir se instala sola, antes de conectar. Con la pedalera conectada espera a que tú quieras.
let fresh = null;
async function renew() {
  const sw = navigator.serviceWorker; if (!sw) return; let go = false; sw.addEventListener('controllerchange', () => { if (go) location.reload(); });
  const take = () => { go = true; fresh.postMessage('ya'); }, offer = w => { fresh = w; if (!S.status.connected && !S.status.joining && !$('#dialog').open && S.screen === 'chain') take(); else { $('#update').hidden = false; $('#update').onclick = take; } };
  try { const r = await sw.register('sw.js'), see = w => w && sw.controller && (w.state === 'installed' ? offer(w) : w.addEventListener('statechange', () => w.state === 'installed' && offer(w))); r.addEventListener('updatefound', () => see(r.installing)); see(r.waiting ?? r.installing); const late = () => document.hidden || r.update().catch(() => {}); document.addEventListener('visibilitychange', late); await Promise.race([r.update(), new Promise(x => setTimeout(x, 2500))]); for (let i = 0; i < 60 && sw.controller && r.installing; i++) await new Promise(x => setTimeout(x, 100)); } catch {}
}

// ---- app instalada: el botón Atrás de Android
const APP = LOCAL ? globalThis.AndroidGT : null;
if (APP) globalThis.__back = () => { const d = $('#dialog'); if (d.open) { d.close(); return true; } if (!$('#pop').hidden) { closePop(); return true; } if (S.screen === 'block') { closeBlock(); return true; } return false; };

// ---- arranque
async function start() {
  $('#undo').innerHTML = icon('undo', 20); $('#redo').innerHTML = icon('redo', 20); $('#menu').innerHTML = icon('save', 20); $('#config').innerHTML = icon('gear', 20); $('#tuner').innerHTML = icon('fork', 20) + 'Afinador'; $('#tuner').hidden = !LOCAL; $('#tuner').onclick = tuner; $('#config').hidden = !LOCAL; $('#config').onclick = settings; $('#pencil').innerHTML = icon('pencil', 18); $('#prev').innerHTML = icon('left', 22); $('#next').innerHTML = icon('right', 22); $('#listicon').innerHTML = icon('list', 18); dock(); wide.addEventListener('change', dock);
  if (history.state?.block) history.replaceState(null, ''); screen('chain'); small.addEventListener('change', () => { screen('chain'); drawList(); drawPanel(); }); $('#backicon').innerHTML = icon('left', 20); $('#toChain').onclick = closeBlock; S.live = LOCAL && localStorage.vivo !== 'no';
  try { S.drafts = JSON.parse(localStorage.pendientes || '{}') || {}; } catch {}
  await loadTable(); const list = document.createElement('datalist'); list.id = 'targets'; list.innerHTML = T.targets.map(t => `<option value="${esc(t)}">`).join(''); document.body.append(list);
  watchControls(); watchPanel(); watchPedals(openBlock); watchList(); watchAmp(); watchDrag(); let draft = null; try { draft = JSON.parse(localStorage.draft || 'null'); } catch {}
  if (draft) { replace(draft.patch, { slot: draft.slot, first: true }); S.saved = draft.saved; } else { let r; try { r = await api('read'); } catch { r = await api('blank'); } replace(r.patch, { slot: r.slot ?? null, saved: true, first: true }); }
  $('#chain .tile.sel')?.scrollIntoView({ inline: 'center', block: 'nearest' }); $('#open').onclick = library; $('#prev').onclick = () => step(-1); $('#next').onclick = () => step(1); $('#menu').onclick = menu; $('#rename').onclick = rename; $('#undo').onclick = undo; $('#redo').onclick = redo; $('#write').onclick = () => S.status.connected ? write() : keepHere(); $('#pending').onclick = pendingList;
  $('#foot').onclick = e => { const f = e.target.closest('[data-foot]')?.dataset.foot; if (f === 'back') closeBlock(); if (f === 'use') $('#use')?.click(); if (f === 'again') $('#again')?.click(); if (f === 'drop') { const was = JSON.parse(entry); closeBlock(); replace(toHex(was)); toast('Cambios de este bloque descartados.'); } };
  document.addEventListener('usada', closeBlock); $('#list').onclick = e => { const f = e.target.closest('[data-flip]'), o = e.target.closest('[data-open]'); if (f?.dataset.flip === 'amp') flipAmp(); else if (f) { const sw = switchOf(+f.dataset.flip); edit({ [sw]: get(sw) ? 0 : 1 }); } else if (o) openBlock(o.dataset.open === 'amp' ? 'amp' : +o.dataset.open); };
  if (LOCAL) { $('#link').onclick = async () => (await local).connectDialog(); (APP ? Promise.resolve() : renew()).finally(() => local.then(l => l.auto())); watchSwitches(); }
  $('#test').onclick = e => attempt(async () => { await api('test', { patch: toHex(), slot: S.slot }); known = patchName(); S.status.canUndo = true; drawBar(); toast('Suena en la pedalera, sin guardar. Para conservarlo, pulsa WRITE.'); }, e.currentTarget).then(drawBar);
  $('#back').onclick = e => attempt(async () => { S.live = $('#live').checked = false; const r = await api('undo'); known = r.name; S.status.canUndo = false; toast(`Volvió ${r.name}, como sonaba antes. Tus cambios siguen en la app${LOCAL ? ': enciende En vivo para oírlos' : ''}.`); }, e.currentTarget).then(drawBar);
  $('#live').onchange = e => { S.live = e.target.checked; if (LOCAL) localStorage.vivo = S.live ? 'si' : 'no'; drawBar(); if (S.live) sendLive(); if (S.selected === 'amp') drawPanel(); };
  $('#chain').addEventListener('click', e => { if (wasDrag()) return; if (e.target.closest('#add')) return palette(); const b = e.target.closest('[data-open]'); if (!b) return; const t = b.closest('.tile'); if (t && pressKind() === 'tap' && flip(t.dataset.id)) return; const id = b.dataset.open; openBlock(/^\d+$/.test(id) ? +id : id); });
  document.addEventListener('mantener', e => { const id = $(`#chain .tile[data-id="${e.detail}"]`)?.dataset.open ?? e.detail; openBlock(/^\d+$/.test(id) ? +id : id); });
  $('#panel').addEventListener('click', e => { if (e.target.closest('#fxtype')) palette(S.selected); }); $('#panel').addEventListener('change', e => { if (e.target.dataset.line) { toggleLine(e.target.dataset.line); drawPanel(); } });
  addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !/INPUT|SELECT/.test(e.target.tagName)) { e.preventDefault(); e.shiftKey ? redo() : undo(); } });
  loadFiles().then(() => loadView()).then(() => changed('panel')).catch(() => {}); poll();
}
start().catch(e => { $('#name').textContent = 'No se pudo abrir'; toast(e.message, 'bad'); });
