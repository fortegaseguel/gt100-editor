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
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Las capturas que muestra la lista: busca por nombre y, si pides, solo favoritas. */
// Categorías: la app propone una por el nombre del archivo; tú la cambias o creas las tuyas. '' = sin categoría a propósito.
const BASE = ['Clean', 'Edge of breakup', 'Crunch', 'High gain', 'Lead'];
let cats, mine; try { cats = JSON.parse(localStorage.categorias || '{}'); mine = JSON.parse(localStorage.categoriasPropias || '[]'); } catch { cats = {}; mine = []; }
const saveCats = () => { try { localStorage.categorias = JSON.stringify(cats); localStorage.categoriasPropias = JSON.stringify(mine); } catch {} };
const guess = n => { const s = ' ' + norm(n).replace(/[_.-]+/g, ' ') + ' '; return /edge|break ?up|\bebu\b/.test(s) ? 'Edge of breakup' : /clean|limpi|\bcln\b/.test(s) ? 'Clean' : /lead|\bld\b|solo/.test(s) ? 'Lead' : /hi(gh)? ?gain|\bhg\b|metal|djent/.test(s) ? 'High gain' : /crunch|\bcrn\b|drive|\bod\b/.test(s) ? 'Crunch' : ''; };
export const catOf = k => k in cats ? cats[k] : guess(short(k));
const allCats = () => [...new Set([...BASE, ...mine, ...files.map(catOf).filter(Boolean)])];
const passes = f => show === 'all' || (show === 'fav' ? favs.has(f) : show === '' ? !catOf(f) : catOf(f) === show);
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

// ---- la caja dentro de Emular NAM
const stateText = () => P.error ? `✕ ${P.error}` : P.dry ? '♪ Suena la guitarra sola, sin la captura.' : P.busy != null ? `Preparando la muestra... ${Math.round(P.busy * 100)} %` : P.playing ? `♪ Sonando: guitarra ${LOOPS.find(l => l[0] === P.loop)[1].toLowerCase()}, ${cabOn() ? 'con gabinete' : 'sin gabinete'}.` : 'Detenida.';
export function previaHtml(list, selected, name) {
  files = list || []; short = name; if (!files.length) return '';
  if (selected !== chosen) { chosen = selected; P.key = null; P.error = ''; if (P.playing) queueMicrotask(() => { swap(); render(); }); }
  const k = now(), fav = favs.has(k), nf = files.filter(f => favs.has(f)).length, c = catOf(k), count = x => files.filter(f => catOf(f) === x).length;
  return `<section class="group previa" id="previa"><h3>Escuchar la captura</h3><p class="note">Suena en este equipo, con una guitarra grabada, para que sepas más o menos qué esperar. No es la GT-100 ni tu guitarra.</p>
    <div class="pvname">${files.length > 1 ? `<button data-pv="prev" aria-label="Captura anterior">◀</button>` : ''}<b>${esc(name(k))}</b><button class="pvstar" data-pv="fav" aria-pressed="${fav}" aria-label="${fav ? 'Quitar de favoritas' : 'Marcar como favorita'}">${fav ? '★ Favorita' : '☆ Favorita'}</button>${files.length > 1 ? `<button data-pv="next" aria-label="Captura siguiente">▶</button>` : ''}</div>
    <div class="pvcat"><label for="pvcat">Categoría</label><select id="pvcat">${['', ...allCats()].map(x => `<option value="${esc(x)}" ${x === c ? 'selected' : ''}>${x ? esc(x) : 'Sin categoría'}</option>`).join('')}<option value="__nueva__">+ Nueva categoría…</option></select>${!(k in cats) && c ? '<small>Propuesta por el nombre</small>' : ''}</div>
    ${newCat ? `<div class="pvnew"><input id="pvnewcat" maxlength="30" placeholder="Nombre de la categoría" aria-label="Nombre de la nueva categoría"><button data-pv="addcat" class="main">Crear</button><button data-pv="nocat">Cancelar</button></div>` : ''}
    <div class="form"><button class="main" data-pv="play" aria-pressed="${P.playing}">${P.playing ? '■ Detener' : '▶ Escuchar'}</button><button data-pv="dry" aria-pressed="${P.dry}">${P.dry ? '✓ ' : ''}Guitarra sola</button></div>
    <button class="main pvemular" data-pv="use">Emular esta captura</button>
    <p class="note pvstate" role="status" id="pvstate">${esc(stateText())}</p>
    <div class="ctl fit"><span>Guitarra</span><div class="seg" role="radiogroup" aria-label="Guitarra grabada">${LOOPS.map(([id, t]) => `<button role="radio" aria-checked="${P.loop === id}" data-pvloop="${id}">${t}</button>`).join('')}</div></div>
    <div class="ctl fit"><span>Gabinete</span><div class="seg" role="radiogroup" aria-label="Gabinete">${CABS.map(([id, t]) => `<button role="radio" aria-checked="${P.cab === id}" data-pvcab="${id}">${t}</button>`).join('')}</div></div>
    <label class="ctl pvvol"><span>Volumen de la muestra: <output>${P.vol} %</output></span><input type="range" id="pvvol" min="0" max="100" value="${P.vol}"></label>
    ${files.length > 1 ? `<div class="pvlib"><h4>Tus capturas</h4><div class="pvfind"><input type="search" id="pvq" placeholder="Buscar por nombre" aria-label="Buscar capturas por nombre" value="${esc(query)}"><div class="seg pvshow" role="radiogroup" aria-label="Qué capturas mostrar">${[['all', `Todas (${files.length})`], ['fav', `★ Favoritas (${nf})`], ...allCats().filter(x => count(x) || mine.includes(x) || x === show).map(x => [x, `${x} (${count(x)})`]), ...(count('') ? [['', `Sin categoría (${count('')})`]] : [])].map(([v, l]) => `<button role="radio" aria-checked="${show === v}" data-pvshow="${esc(v)}">${esc(l)}</button>`).join('')}</div></div><div id="pvlist" role="listbox" aria-label="Capturas">${listHtml()}</div></div>` : ''}</section>`;
}
function listHtml() {
  const l = shownList(), k = now();
  if (!l.length) return `<p class="note">${show === 'fav' && !favs.size ? 'Todavía no marcas favoritas. Toca ☆ Favorita en la captura que suena.' : 'Ninguna captura coincide.'}</p>`;
  return l.map(f => `<button role="option" aria-selected="${f === k}" data-pvpick="${esc(f)}"><span class="pvmark" aria-hidden="true">${f === k ? '▶' : ''}</span><span class="pvn">${esc(short(f))}${catOf(f) ? `<small>${esc(catOf(f))}</small>` : ''}</span>${favs.has(f) ? '<span class="pvf">★<span class="vh"> favorita</span></span>' : ''}</button>`).join('');
}
function paint() { const b = $('#previa'); if (!b) return; const s = $('#pvstate'); if (s) s.textContent = stateText(); const p = b.querySelector('[data-pv=play]'); if (p) { p.textContent = P.playing ? '■ Detener' : '▶ Escuchar'; p.setAttribute('aria-pressed', P.playing); } }
const redraw = () => { const b = $('#previa'); if (!b) return; const top = $('#pvlist')?.scrollTop; b.outerHTML = previaHtml(files, chosen, short); const l = $('#pvlist'); if (l && top) l.scrollTop = top; };
export function watchPrevia(panel, use) {
  onUse = use;
  panel.addEventListener('click', e => {
    const b = e.target.closest('[data-pv],[data-pvloop],[data-pvcab],[data-pvshow],[data-pvpick]'); if (!b) return; const d = b.dataset;
    if (d.pv === 'play') play(); if (d.pv === 'dry') { P.dry = !P.dry; redraw(); swap(); }
    if (d.pv === 'prev' || d.pv === 'next') { const l = shownList().length ? shownList() : files, i = l.indexOf(now()), n = l.length; P.key = l[i < 0 ? 0 : (i + (d.pv === 'next' ? 1 : -1) + n) % n]; P.error = ''; redraw(); if (P.playing) { swap(); render(); } }
    if (d.pv === 'fav') { const k = now(); favs.has(k) ? favs.delete(k) : favs.add(k); saveFavs(); redraw(); }
    if (d.pvshow !== undefined) { show = d.pvshow; redraw(); }
    if (d.pv === 'addcat') { const v = $('#pvnewcat').value.trim().replace(/\s+/g, ' '); if (!v) return $('#pvnewcat').focus(); const name = allCats().find(x => norm(x) === norm(v)) || v; if (!allCats().includes(name)) mine.push(name); cats[now()] = name; newCat = false; saveCats(); redraw(); }
    if (d.pv === 'nocat') { newCat = false; redraw(); }
    if (d.pvpick) { P.key = d.pvpick; P.error = ''; redraw(); if (P.playing) { swap(); render(); } }
    if (d.pv === 'use') { const k = now(); P.key = null; onUse(k); }
    if (d.pvloop) { P.loop = d.pvloop; keep(); t0 = null; if (P.playing && !pcm.has(want())) { stopSrc(); P.busy = 0; } redraw(); if (P.playing) loopAt(P.loop, SR).then(() => { swap(); render(); }); }
    if (d.pvcab) { P.cab = d.pvcab; keep(); cab(); redraw(); }
  });
  panel.addEventListener('change', e => { if (e.target.id !== 'pvcat') return; const v = e.target.value; if (v === '__nueva__') { newCat = true; redraw(); $('#pvnewcat')?.focus(); return; } cats[now()] = v; newCat = false; saveCats(); redraw(); });
  panel.addEventListener('keydown', e => { if (e.target.id === 'pvnewcat' && e.key === 'Enter') { e.preventDefault(); $('[data-pv=addcat]').click(); } });
  panel.addEventListener('input', e => { if (e.target.id === 'pvq') { query = e.target.value; const l = $('#pvlist'); if (l) l.innerHTML = listHtml(); return; } if (e.target.id !== 'pvvol') return; P.vol = +e.target.value; e.target.previousElementSibling.querySelector('output').textContent = `${P.vol} %`; keep(); level(); });
}
