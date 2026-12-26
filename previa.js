// Escuchar una captura antes de buscar: suena en este equipo, sobre un loop de guitarra grabada. Es una muestra, no la GT-100.
// Motor y loops de NAM Player: NeuralAmpModelerCore en WebAssembly (MIT) y tomas DI de TONE3000 (MIT).
import { $, esc, api } from './nucleo.js';

const SR = 48000, LOOPS = [['celestial', 'Limpia'], ['pop-punk', 'Rítmica'], ['hammer-lead', 'Solo']], CABS = [['auto', 'Automático'], ['on', 'Con gabinete'], ['off', 'Sin gabinete']];
const P = { key: null, loop: 'celestial', cab: 'auto', vol: 80, dry: false, playing: false, busy: null, error: '' };
try { Object.assign(P, JSON.parse(localStorage.previa || '{}'), { key: null, dry: false, playing: false }); } catch {}
const keep = () => { try { localStorage.previa = JSON.stringify({ loop: P.loop, cab: P.cab, vol: P.vol }); } catch {} };
let files = [], chosen = '', short = f => f, onUse = () => {}, query = '', show = 'all', newCat = false;
// Favoritas: se guardan en este equipo, por clave de captura.
let favs; try { favs = new Set(JSON.parse(localStorage.favoritas || '[]')); } catch { favs = new Set(); }
const saveFavs = () => { try { localStorage.favoritas = JSON.stringify([...favs]); } catch {} };
const toggleFav = k => { try { favs = new Set(JSON.parse(localStorage.favoritas || '[]')); } catch {} favs.has(k) ? favs.delete(k) : favs.add(k); saveFavs(); };
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Las capturas que muestra la lista: busca por nombre y, si pides, solo favoritas. */
// Categorías: la app propone una por el nombre del archivo; tú la cambias o creas las tuyas. '' = sin categoría a propósito.
const BASE = ['Clean', 'Edge of breakup', 'Crunch', 'High gain', 'Lead'];
let cats, mine; try { cats = JSON.parse(localStorage.categorias || '{}'); mine = JSON.parse(localStorage.categoriasPropias || '[]'); } catch { cats = {}; mine = []; }
const saveCats = () => { try { localStorage.categorias = JSON.stringify(cats); localStorage.categoriasPropias = JSON.stringify(mine); } catch {} };
/** Etiqueta una captura y lo guarda al instante. Queda a la vista aunque el filtro ya no la incluya. */
const setCat = (k, v) => { try { cats = JSON.parse(localStorage.categorias || '{}'); mine = JSON.parse(localStorage.categoriasPropias || '[]'); } catch {} if (v && !BASE.includes(v) && !mine.includes(v)) mine.push(v); cats[k] = v; stay = k; saveCats(); };
let stay = null;
addEventListener('storage', e => { if (!/^(categorias|categoriasPropias|favoritas)$/.test(e.key)) return; try { cats = JSON.parse(localStorage.categorias || '{}'); mine = JSON.parse(localStorage.categoriasPropias || '[]'); favs = new Set(JSON.parse(localStorage.favoritas || '[]')); } catch {} redrawSala(); });
const guess = n => { const s = ' ' + norm(n).replace(/[_.-]+/g, ' ') + ' '; return /edge|break ?up|\bebu\b/.test(s) ? 'Edge of breakup' : /clean|limpi|\bcln\b/.test(s) ? 'Clean' : /lead|\bld\b|solo/.test(s) ? 'Lead' : /hi(gh)? ?gain|\bhg\b|metal|djent/.test(s) ? 'High gain' : /crunch|\bcrn\b|drive|\bod\b/.test(s) ? 'Crunch' : ''; };
export const catOf = k => k in cats ? cats[k] : guess(short(k));
const allCats = () => [...new Set([...BASE, ...mine, ...files.map(catOf).filter(Boolean)])];
const passes = f => show === 'all' || f === stay || (show === 'fav' ? favs.has(f) : show === '' ? !catOf(f) : catOf(f) === show);
const shownList = () => { const w = norm(query).split(/\s+/).filter(Boolean); return files.filter(f => passes(f) && w.every(x => norm(short(f) + ' ' + catOf(f)).includes(x))); };
const now = () => P.key && files.includes(P.key) ? P.key : chosen;

// ---- motor: un worker; cada captura se procesa una vez por loop y queda guardada en memoria
let motor = null, jobN = 0, task = null; const pcm = new Map(), dry = new Map(), info = new Map();
function engine() {
  return motor ??= (async () => {
    const wasm = await (await fetch('namp.wasm')).arrayBuffer(), w = new Worker('namp-motor.js');
    w.postMessage({ wasm });
    w.onmessage = ({ data: m }) => {
      if (m.fatal) return fail('Este navegador no puede procesar capturas NAM.');
      if (!task || m.job !== task.n) return;
      if (m.progress != null) { P.busy = m.progress; return paint(); }
      const t = task; task = null;
      if (m.out) { store(t.k, m.out, t.sr); if (t.k === want()) swap(); else if (P.playing) render(); }
      if (m.error) fail(`No pude abrir esta captura: ${m.error}.`);
    };
    w.onerror = () => fail('Este navegador no puede procesar capturas NAM.');
    return w;
  })();
}
const want = () => `${now()}|${P.loop}`;
function store(k, out, sr) {
  let e = 0, x1 = 0, y = 0; for (const x of out) { y = .97 * (y + x - x1); x1 = x; e += y * y + .15 * x * x; } // nivel percibido, para igualar capturas
  const b = new AudioBuffer({ length: out.length, numberOfChannels: 1, sampleRate: sr }); b.copyToChannel(out, 0);
  pcm.set(k, { buf: b, level: Math.sqrt(e / out.length) }); while (pcm.size > 8) pcm.delete(pcm.keys().next().value);
}
async function loopAt(id, sr) {
  const k = id + sr; if (dry.has(k)) return dry.get(k);
  let x = dry.get(id + SR);
  if (!x) { const b = await new OfflineAudioContext(1, 1, SR).decodeAudioData(await (await fetch(`loop-${id}.flac`)).arrayBuffer()); x = b.getChannelData(0).slice(); dry.set(id + SR, x); }
  if (sr !== SR) { const o = new OfflineAudioContext(1, Math.round(x.length * sr / SR), sr), b = new AudioBuffer({ length: x.length, sampleRate: SR }), s = o.createBufferSource(); b.copyToChannel(x, 0); s.buffer = b; s.connect(o.destination); s.start(); x = (await o.startRendering()).getChannelData(0); dry.set(k, x); }
  return x;
}
/** Lee la captura y su ficha: frecuencia de muestreo y si ya trae gabinete. */
async function capture(key) {
  const text = (await api('capture', { key })).text; let j; try { j = JSON.parse(text); } catch { throw new Error('el archivo no es una captura NAM'); }
  const m = { ...j.config?.submodels?.[0]?.model?.metadata, ...j.metadata }, sr = Math.round(+(j.sample_rate ?? j.config?.submodels?.[0]?.model?.sample_rate)) || SR;
  info.set(key, { type: String(m.gear_type || ''), sr: sr >= 8000 && sr <= 96000 ? sr : SR });
  return new TextEncoder().encode(text);
}
async function render() {
  const k = want(), key = now(); if (!key || pcm.has(k) || task?.k === k) return;
  const w = await engine(), n = ++jobN; if (task) w.postMessage({ cancel: true, job: -1 });
  task = { k, n }; P.busy = 0; P.error = ''; paint();
  try { const bytes = await capture(key), sr = info.get(key).sr, input = await loopAt(P.loop, sr); if (task?.n !== n) return; task.sr = sr; w.postMessage({ job: n, cap: key, bytes, input, gain: 1, sr }); }
  catch (e) { if (task?.n === n) { task = null; fail(e.message); } }
}
function fail(text) { P.error = text; P.busy = null; stopSrc(); paint(); }

// ---- sonido: gabinete genérico 4x12 si la captura es solo el ampli, y un limitador para no saturar
let ac, wet, viaCab, noCab, master, src = null, t0 = null;
async function cabinet(sr) {
  const o = new OfflineAudioContext(1, Math.round(sr * .06), sr), b = new AudioBuffer({ length: 64, sampleRate: sr }); b.getChannelData(0)[0] = 1;
  const s = o.createBufferSource(); s.buffer = b; let n = s;
  for (const [type, f, Q, g] of [['highpass', 75, .9], ['peaking', 115, 1.1, 4], ['peaking', 420, .9, -4], ['peaking', 2600, 1.1, 6], ['lowpass', 4900, .9], ['lowpass', 5600, .7]]) { const q = o.createBiquadFilter(); q.type = type; q.frequency.value = f; q.Q.value = type === 'peaking' ? Q : 20 * Math.log10(Q); if (g) q.gain.value = g; n.connect(q); n = q; }
  n.connect(o.destination); s.start(); const ir = await o.startRendering();
  const x = (await loopAt(LOOPS[0][0], SR)).subarray(0, SR * 3), t = new OfflineAudioContext(1, sr * 3, sr), xb = new AudioBuffer({ length: x.length, sampleRate: SR }), ts = t.createBufferSource(), c = t.createConvolver(); // mismo volumen con y sin gabinete
  xb.copyToChannel(x, 0); c.normalize = false; c.buffer = ir; ts.buffer = xb; ts.connect(c).connect(t.destination); ts.start();
  const rms = a => { let e = 0; for (const v of a) e += v * v; return Math.sqrt(e / a.length); }, g = rms(x) / Math.max(1e-7, rms((await t.startRendering()).getChannelData(0)));
  const out = new AudioBuffer({ length: ir.length, sampleRate: sr }); out.copyToChannel(ir.getChannelData(0).map(v => v * g), 0); return out;
}
function audio() {
  if (ac) return; ac = new AudioContext({ latencyHint: 'playback' });
  wet = ac.createGain(); viaCab = ac.createGain(); noCab = ac.createGain(); master = ac.createGain(); const conv = ac.createConvolver(), lim = ac.createDynamicsCompressor();
  conv.normalize = false; lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = .002; lim.release.value = .08;
  wet.connect(viaCab).connect(conv).connect(master); wet.connect(noCab).connect(master); master.connect(lim).connect(ac.destination);
  cabinet(ac.sampleRate).then(b => conv.buffer = b).catch(() => {}); level(); cab();
}
export const cabOn = () => { if (P.cab !== 'auto') return P.cab === 'on'; const t = info.get(now())?.type; if (t) return !/cab/i.test(t) && /amp|pedal/i.test(t); return /\b(no[ _-]?cab|head|di)\b/i.test(short(now())); };
const level = () => master?.gain.setTargetAtTime((P.vol / 100) ** 2 * 1.4, ac.currentTime, .02);
const cab = () => { if (!ac) return; const on = cabOn(), t = ac.currentTime; viaCab.gain.setTargetAtTime(on ? 1 : 0, t, .015); noCab.gain.setTargetAtTime(on ? 0 : 1, t, .015); };
function stopSrc() { if (!src) return; const { s, g } = src, t = ac.currentTime; src = null; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, .012); s.stop(t + .1); }
/** Pone a sonar lo que toca, en el mismo punto del loop y con un fundido corto. */
function swap() {
  if (!P.playing || !ac) return paint();
  let buf, lv, key; const x = dry.get(P.loop + SR);
  if (P.dry) { if (!x) return; key = 'seco' + P.loop; if (src?.key === key) return paint(); buf = new AudioBuffer({ length: x.length, sampleRate: SR }); buf.copyToChannel(x, 0); let e = 0; for (const v of x) e += v * v; lv = Math.sqrt(e / x.length) * 1.4; }
  else { key = want(); const p = pcm.get(key); if (!p) { stopSrc(); render(); return paint(); } if (src?.key === key) return paint(); ({ buf, level: lv } = p); P.busy = null; }
  stopSrc(); cab(); const t = ac.currentTime + .02, d = buf.duration; t0 ??= t;
  const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf; s.loop = true;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(Math.min(40, .13 / Math.max(lv, 1e-5)), t + .03);
  s.connect(g).connect(P.dry ? master : wet); s.start(t, (((t - t0) % d) + d) % d); src = { s, g, key }; paint();
}
export async function play(on = !P.playing) {
  if (!now()) return;
  if (on) { audio(); if (ac.state !== 'running') await ac.resume(); P.playing = true; t0 = null; P.error = ''; await loopAt(P.loop, SR).catch(e => fail(e.message)); swap(); render(); }
  else { P.playing = false; stopSrc(); P.busy = task ? P.busy : null; paint(); }
}
export const stop = () => { if (P.playing) play(false); };

// ---- la sala de escucha: pantalla propia para recorrer la biblioteca, escuchar, comparar y elegir
let upload = async () => {}, spot = null;
const stateText = () => P.error ? `✕ ${P.error}` : P.dry ? '♪ Suena la guitarra sola, sin la captura.' : P.busy != null ? `Preparando la muestra... ${Math.round(P.busy * 100)} %` : P.playing ? `♪ Sonando · guitarra ${LOOPS.find(l => l[0] === P.loop)[1].toLowerCase()} · ${cabOn() ? 'con gabinete' : 'sin gabinete'}` : 'Toca ▶ para escuchar.';
const counts = () => ({ nf: files.filter(f => favs.has(f)).length, n: x => files.filter(f => catOf(f) === x).length });
/** La entrada dentro de Emular NAM: abre la sala y, si algo suena, lo dice y deja detenerlo. */
export function previaHtml(list, selected, name) {
  files = list || []; short = name; if (!files.length) return '';
  if (selected !== chosen) { chosen = selected; P.key = null; P.error = ''; if (P.playing) queueMicrotask(() => { swap(); render(); }); }
  const { nf } = counts();
  queueMicrotask(redrawSala);
  return `<section class="group previa" id="previa"><button class="pvopen" data-pv="open"><span class="pvico" aria-hidden="true">♫</span><span class="pvtx"><b>Sala de escucha</b><small>${files.length} ${files.length === 1 ? 'captura' : 'capturas'} · ${nf} ★ favoritas. Escucha, compara y elige cuál emular.</small></span><span class="pvgo" aria-hidden="true">›</span></button>
    <div class="pvmini" ${P.playing ? '' : 'hidden'}><span id="pvministate">${esc(name(now()))}: ${esc(stateText())}</span><button data-pv="play">■ Detener</button></div></section>`;
}
function card(f, k) {
  const on = f === k, fav = favs.has(f), c = catOf(f), busy = on && P.busy != null && !P.dry;
  return `<div class="pvcard" role="listitem" aria-current="${on}"><button class="pvplay" data-pvplay="${esc(f)}" aria-label="${on && P.playing ? 'Detener' : 'Escuchar'} ${esc(short(f))}">${on && P.playing ? (busy ? `${Math.round(P.busy * 100)}%` : '■') : '▶'}</button>
    <button class="pvbody" data-pvpick="${esc(f)}"><b>${esc(short(f))}</b><span class="pvmeta">${c ? `<span class="pvtag">${esc(c)}</span>` : ''}${on ? `<em>${P.playing ? '♪ Sonando' : '● Seleccionada'}</em>` : ''}</span></button>
    <button class="pvstar" data-pvstar="${esc(f)}" aria-pressed="${fav}" aria-label="${fav ? 'Quitar de favoritas' : 'Marcar como favorita'}: ${esc(short(f))}">${fav ? '★' : '☆'}</button></div>`;
}
function listHtml() {
  const l = shownList(), k = now();
  if (!l.length) return `<p class="note pvempty">${show === 'fav' && !files.some(f => favs.has(f)) ? 'Todavía no tienes favoritas. Toca ☆ en una captura para marcarla.' : 'Ninguna captura coincide.'}</p>`;
  return l.map(f => card(f, k)).join('');
}
function chipsHtml() {
  const { nf, n } = counts(), opts = [['all', `Todas`, files.length], ['fav', '★ Favoritas', nf], ...allCats().filter(x => n(x) || mine.includes(x) || x === show).map(x => [x, x, n(x)]), ...(n('') || show === '' ? [['', 'Sin categoría', n('')]] : [])];
  return opts.map(([v, l, c]) => `<button role="radio" aria-checked="${show === v}" data-pvshow="${esc(v)}">${show === v ? '✓ ' : ''}${esc(l)} <span>${c}</span></button>`).join('');
}
function barHtml() {
  const k = now(), c = catOf(k), fav = favs.has(k);
  return `<div class="pvnow"><div class="pvnowtx"><small>Seleccionada${c ? ` · ${esc(c)}` : ''}${fav ? ' · ★ favorita' : ''}</small><b>${esc(short(k))}</b><span id="pvstate" role="status">${esc(stateText())}</span></div></div>
    <div class="pvprog" ${P.busy != null && !P.dry ? '' : 'hidden'}><i style="width:${Math.round((P.busy || 0) * 100)}%"></i></div>
    <div class="pvctl"><button data-pv="prev" aria-label="Captura anterior" ${files.length > 1 ? '' : 'disabled'}>⏮</button><button class="main pvbig" data-pv="play" aria-pressed="${P.playing}" aria-label="${P.playing ? 'Detener' : 'Escuchar'}">${P.playing ? '■' : '▶'}</button><button data-pv="next" aria-label="Captura siguiente" ${files.length > 1 ? '' : 'disabled'}>⏭</button><button class="pvdry" data-pv="dry" aria-pressed="${P.dry}">${P.dry ? '✓ ' : ''}Guitarra sola</button></div>
    <div class="pvcat"><span id="pvcatl">Categoría${!(k in cats) && c ? ' <small>(propuesta por el nombre; tócala para confirmar)</small>' : ''}</span><div class="pvchips pvtags" role="radiogroup" aria-labelledby="pvcatl">${[...allCats(), ''].map(x => `<button role="radio" aria-checked="${x === c}" data-pvcat="${esc(x)}">${x === c ? '✓ ' : ''}${x ? esc(x) : 'Sin categoría'}</button>`).join('')}<button data-pv="newcat" aria-expanded="${newCat}">+ Nueva</button></div>
      ${newCat ? `<div class="pvnew"><input id="pvnewcat" maxlength="30" placeholder="Nombre de la categoría" aria-label="Nombre de la nueva categoría" enterkeyhint="done"><button data-pv="addcat" class="main">Crear</button><button data-pv="nocat">Cancelar</button></div>` : ''}</div>
    <details class="pvmore" ${spot ? 'open' : ''}><summary>Ajustes de la muestra</summary>
      <div class="ctl fit"><span>Guitarra grabada</span><div class="seg" role="radiogroup" aria-label="Guitarra grabada">${LOOPS.map(([id, t]) => `<button role="radio" aria-checked="${P.loop === id}" data-pvloop="${id}">${t}</button>`).join('')}</div></div>
      <div class="ctl fit"><span>Gabinete</span><div class="seg" role="radiogroup" aria-label="Gabinete">${CABS.map(([id, t]) => `<button role="radio" aria-checked="${P.cab === id}" data-pvcab="${id}">${t}</button>`).join('')}</div></div>
      <label class="ctl pvvol"><span>Volumen de la muestra: <output>${P.vol} %</output></span><input type="range" id="pvvol" min="0" max="100" value="${P.vol}"></label>
    </details>
    <button class="main pvemular" data-pv="use">Emular esta captura</button>`;
}
function salaHtml() {
  return `<header class="pvhead"><button data-pv="close" aria-label="Volver a Emular NAM">‹ Volver</button><h2>Sala de escucha</h2><label class="file">+ Cargar<input type="file" id="pvup" multiple accept=".nam,application/octet-stream,application/json,text/plain" aria-label="Cargar capturas NAM"></label></header>
    <div class="pvscroll"><p class="note">Suena en este equipo con una guitarra grabada, para que sepas más o menos qué esperar. No es la GT-100 ni tu guitarra.</p>
    <input type="search" id="pvq" placeholder="Buscar por nombre o categoría" aria-label="Buscar capturas" value="${esc(query)}">
    <div class="pvchips" role="radiogroup" aria-label="Qué capturas mostrar">${chipsHtml()}</div>
    <div id="pvlist" role="list" aria-label="Capturas">${listHtml()}</div></div>
    <footer class="pvbar" id="pvbar">${barHtml()}</footer>`;
}
const sala = () => { let d = $('#sala'); if (!d) { d = document.createElement('dialog'); d.id = 'sala'; d.className = 'sala'; d.setAttribute('aria-label', 'Sala de escucha'); document.body.append(d); listen(d); } return d; };
function redrawSala() {
  const d = $('#sala'); if (!d?.open) return; const s = d.querySelector('.pvscroll'), top = s?.scrollTop, more = d.querySelector('.pvmore')?.open;
  const q = document.activeElement?.id === 'pvq'; spot = more;
  d.querySelector('.pvchips').innerHTML = chipsHtml(); d.querySelector('#pvlist').innerHTML = listHtml(); d.querySelector('#pvbar').innerHTML = barHtml();
  if (s) s.scrollTop = top; if (q) $('#pvq').focus();
  const on = d.querySelector('.pvscroll .pvchips [aria-checked=true]'), row = on?.parentElement; if (on) row.scrollLeft = Math.max(0, on.offsetLeft - row.offsetLeft - 40);
}
function openSala() { const d = sala(); d.innerHTML = salaHtml(); spot = null; d.showModal(); d.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'center' }); }
function paint() {
  const m = $('.pvmini'); if (m) { m.hidden = !P.playing; const s = $('#pvministate'); if (s) s.textContent = `${short(now())}: ${stateText()}`; }
  const d = $('#sala'); if (!d?.open) return;
  const s = $('#pvstate'); if (s) s.textContent = stateText();
  const g = d.querySelector('.pvprog'); if (g) { g.hidden = !(P.busy != null && !P.dry); g.firstElementChild.style.width = `${Math.round((P.busy || 0) * 100)}%`; }
  const b = d.querySelector('[data-pv=play]'); if (b) { b.textContent = P.playing ? '■' : '▶'; b.setAttribute('aria-pressed', P.playing); b.setAttribute('aria-label', P.playing ? 'Detener' : 'Escuchar'); }
  const k = now(); for (const c of d.querySelectorAll('.pvcard')) { const f = c.querySelector('[data-pvplay]').dataset.pvplay; if ((c.getAttribute('aria-current') === 'true') !== (f === k) || f === k) c.outerHTML = card(f, k); }
}
const pick = k => { addCat(); P.key = k; P.error = ''; newCat = false; redrawSala(); if (P.playing) { swap(); render(); } };
/** Lo escrito como categoría nueva se guarda al crear, al pulsar Enter o al salir del campo: no se pierde. */
function addCat() {
  const i = $('#pvnewcat'), v = i?.value.trim().replace(/\s+/g, ' '); if (!v) return false; i.value = '';
  setCat(now(), allCats().find(c => norm(c) === norm(v)) || v); newCat = false; redrawSala(); return true;
}
function listen(d) {
  d.addEventListener('click', e => {
    if (e.target === d) return; const b = e.target.closest('[data-pv],[data-pvloop],[data-pvcab],[data-pvshow],[data-pvpick],[data-pvplay],[data-pvstar],[data-pvcat]'); if (!b) return; const x = b.dataset;
    if (x.pv === 'close') d.close();
    if (x.pv === 'play') play(); if (x.pv === 'dry') { P.dry = !P.dry; redrawSala(); swap(); }
    if (x.pv === 'prev' || x.pv === 'next') { const l = shownList().length ? shownList() : files, i = l.indexOf(now()), n = l.length; pick(l[i < 0 ? 0 : (i + (x.pv === 'next' ? 1 : -1) + n) % n]); d.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'nearest' }); }
    if (x.pvplay) { if (x.pvplay === now() && P.playing) play(false); else { pick(x.pvplay); if (!P.playing) play(true); } }
    if (x.pvpick) pick(x.pvpick);
    if (x.pvstar) { toggleFav(x.pvstar); redrawSala(); }
    if (x.pvshow !== undefined) { show = x.pvshow; stay = null; const l = shownList(); if (l.length && !l.includes(now())) { pick(l[0]); return d.querySelector('.pvscroll').scrollTop = 0; } redrawSala(); }
    if (x.pvcat !== undefined) { setCat(now(), x.pvcat); newCat = false; redrawSala(); }
    if (x.pv === 'newcat') { newCat = !newCat; redrawSala(); $('#pvnewcat')?.focus(); }
    if (x.pv === 'addcat') { if (!addCat()) $('#pvnewcat')?.focus(); }
    if (x.pv === 'nocat') { newCat = false; redrawSala(); }
    if (x.pv === 'use') { const k = now(); P.key = null; d.close(); onUse(k); }
    if (x.pvloop) { P.loop = x.pvloop; keep(); t0 = null; if (P.playing && !pcm.has(want())) { stopSrc(); P.busy = 0; } redrawSala(); if (P.playing) loopAt(P.loop, SR).then(() => { swap(); render(); }); }
    if (x.pvcab) { P.cab = x.pvcab; keep(); cab(); redrawSala(); }
  });
  d.addEventListener('change', async e => {
    const t = e.target;
    if (t.id === 'pvup' && t.files.length) { const first = await upload([...t.files]); t.value = ''; if (first) { show = 'all'; query = ''; d.innerHTML = salaHtml(); pick(first); d.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'center' }); } }
  });
  d.addEventListener('keydown', e => { if (e.target.id === 'pvnewcat' && e.key === 'Enter') { e.preventDefault(); addCat(); } });
  d.addEventListener('focusout', e => { if (e.target.id === 'pvnewcat' && !e.relatedTarget?.closest?.('[data-pv=nocat],[data-pv=addcat]')) setTimeout(addCat); });
  d.addEventListener('input', e => { if (e.target.id === 'pvq') { query = e.target.value; d.querySelector('#pvlist').innerHTML = listHtml(); return; } if (e.target.id !== 'pvvol') return; P.vol = +e.target.value; e.target.previousElementSibling.querySelector('output').textContent = `${P.vol} %`; keep(); level(); });
  d.addEventListener('toggle', e => { if (e.target.classList?.contains('pvmore')) spot = e.target.open; }, true);
  d.addEventListener('close', () => { addCat(); stay = null; const p = $('#previa'); if (p) p.outerHTML = previaHtml(files, chosen, short); });
}
/** El ampli entrega cómo elegir una captura para emular y cómo cargar archivos nuevos. */
export function watchPrevia(panel, use, load) {
  onUse = use; upload = load;
  panel.addEventListener('click', e => { const b = e.target.closest('#previa [data-pv]'); if (!b) return; if (b.dataset.pv === 'open') openSala(); if (b.dataset.pv === 'play') play(false); });
}
