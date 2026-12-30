// Hace en el teléfono lo que en la versión de computador hace el servidor: mismas órdenes, mismas respuestas.
import { T, fromHex, toHex, dialog, $, toast, esc } from './nucleo.js';
import { Pedal, base, place, parse, sysex, Layout, TEMP, checkChain, diff } from './pedal.js';
import { Bluetooth, Ports } from './midi.js';
import { Native, installed } from './nativo.js';
import { setup, Profile, optionBytes, estimate, anchorOf, listen } from './calco.js';
import { extract } from './nam.js';

let pedal, sounding = null, link = null, error = '', scanning = false, found = null, live = null, busy = 0, demo = false, names = {}; const pages = {};
const keep = (k, v) => localStorage.setItem(k, JSON.stringify(v)), recall = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const nameOf = m => Array.from({ length: 16 }, (_, i) => String.fromCharCode(m[i] ?? 32)).join('').trimEnd(), answer = (mem, more = {}) => ({ patch: toHex(mem), name: nameOf(mem), ...more });
const ampOf = m => { const t = T.by['PREAMP A: TYPE'].enum; return t[m[0x51]] ?? `código ${m[0x51]}`; };
const whole = mem => { if (pedal.layout.missing(mem)) throw new Error('El preset está incompleto.'); checkChain(mem); return mem; };

export async function table() { const t = await (await fetch('tabla.json')).json(); pedal = new Pedal(t.params); pedal.onclose = lost; setup(t.calco); calibration = recall('perfil', null); useProfile(); result = recall('calco', null); names = { ...t.factory, ...recall('nombres', {}) }; return t; }
export function state() { return { connected: !!link, joining: phase, via: link?.name ?? '', error: error || 'Pulsa Conectar para usar la pedalera.', current: pedal.current.trimEnd(), sound: pedal.sound, place: found, readOnly: false, demo, names: Object.keys(names).length, scanning, canUndo: !!pedal.before, job: job && { ...job }, profile: profile?.summary ?? '', link: link?.kind }; }

// ---- conexión
let joining = null, phase = '', last = null, cut = false;
const pause = ms => new Promise(r => setTimeout(r, ms)), CHECK = ' Revisa: la GT-100 encendida, sin cable USB o con MIDI IN SELECT en MIDI, y el transmisor en MIDI IN y MIDI OUT.';
/** Insiste hasta que conteste la pedalera. La primera vuelta es larga: puede haber una solicitud de vinculación en pantalla. */
async function join(l, rounds, say = () => {}) {
  const bt = l instanceof Bluetooth, tell = t => { phase = t; say(t); }; joining = l;
  try {
    // Conectado pero mudo: cortar haría que Android pida vincular otra vez. Primero se piden los datos de nuevo sin cortar.
    let kept = 0; for (let r = 0; r < (bt ? rounds : 1) + kept; r++) {
      const keep = bt && r > 0 && kept < 2 && l.alive && !l.packets; if (keep) { kept++; pedal.release(); await pause(join.rest); } else if (r) { pedal.detach(); l.close(); await pause(join.rest * (r - kept)); } if (joining !== l) return false;
      if (bt) { tell(keep ? `${l.name} está conectado, pero no llegan datos. Los pido de nuevo sin cortar...` : r ? `Reintentando con ${l.name} (${r + 1 - kept} de ${rounds})...` : `Conectando con ${l.name}. Si Android pide vincularlo, acepta y espera.`); l.tell = tell; try { await l.open(); } catch (e) { if (e.fatal) throw e; l.notes.push(e.message); l.opened = false; continue; } if (joining !== l) { l.close(); return false; } l.opened = true; }
      tell(`${l.name} conectado por Bluetooth. Esperando a la GT-100...`.replace(bt ? '' : ' por Bluetooth', '')); pedal.attach(l);
      for (const end = performance.now() + (r ? join.next : join.first); pedal.link === l && joining === l;) { if (await pedal.poll().catch(() => false)) return joining === l; if (!bt || performance.now() > end) break; }
    }
    return false;
  } finally { if (joining === l) { joining = null; phase = ''; } }
}
Object.assign(join, { rest: 1200, first: 15000, next: 6000 });
export const pace = x => Object.assign(join, x);
function cancel() { const l = joining; if (!l) return; l.cancelled = true; joining = null; phase = ''; error = ''; pedal.detach(); l.close(); }
/** Al abrir: si este Chrome recuerda el transmisor, conecta solo. Si no, hay que tocar Conectar. */
export async function auto() {
  if (installed) { const l = Native.remembered(); if (l && Native.allowed() && !link && !joining) await connect(l, undefined, 2).catch(() => { error = ''; }); return; }
  try { const name = recall('ultimo', null), ds = name ? await navigator.bluetooth?.getDevices?.() : null, d = ds?.find(x => x.name === name); if (d && !link && !joining) { await Bluetooth.near(d); if (!link && !joining) await connect(Bluetooth.from(d), undefined, 2); } } catch { error = ''; }
}
export async function connect(made, say, rounds = 3) {
  const l = await made; l.cancelled = false; link = null; if (l instanceof Bluetooth) { last = l; l.notes = []; l.packets = 0; l.opened = false; l.crashes = 0; } error = ''; const heard = pedal.heard;
  if (!await join(l, rounds, say)) {
    const stopped = l.cancelled; if (joining || link) throw new Error('Conexión cancelada.'); pedal.detach(); l.close(); link = null;
    error = stopped ? '' : l.crashes ? `El Bluetooth de este equipo se reinició solo ${l.crashes === 1 ? 'una vez' : l.crashes + ' veces'} al usar ${l.name}. Es una falla del equipo, no del transmisor ni de la pedalera: reinícialo y prueba de nuevo.` : l instanceof Bluetooth && !l.opened ? `No se pudo completar la conexión con ${l.name}. Apágalo y enciéndelo, y prueba de nuevo.` : pedal.heard > heard ? `${l.name} recibe datos de la GT-100, pero no su respuesta completa. Acércate y prueba de nuevo.` : l.packets ? `${l.name} conectó y recibe MIDI, pero la GT-100 no contesta lo que le pregunto. Revisa el lado de MIDI IN y que MIDI IN SELECT esté en MIDI.` : `${l.name} conectó, pero la GT-100 no contesta.` + (l instanceof Bluetooth ? ` No llegó ningún dato. Si este equipo te pide vincular una y otra vez, no está guardando la vinculación: olvida ${l.name} en sus ajustes de Bluetooth, reinícialo y prueba con tus otros equipos apagados.` : '') + CHECK;
    throw Object.assign(new Error(error || 'Conexión cancelada.'), { detail: l instanceof Bluetooth && !stopped ? `paquetes ${l.packets}, SysEx ${pedal.heard - heard}${l.c ? ', canal ' + ['read', 'write', 'writeWithoutResponse', 'notify'].filter(k => l.c.properties[k]).join('/') : ''}${l.notes.length ? ', ' + [...new Set(l.notes)].join('; ') : ''}` : '' });
  }
  link = l; cut = false; if (l instanceof Bluetooth) { keep('ultimo', l.name); l.proven?.(); } toast('Conectado a ' + l.name + '. Leyendo lo que suena...'); navigator.wakeLock?.request('screen').catch(() => {}); navigator.storage?.persist?.(); scan(); return l.name;
}
async function lost(l) {
  if (joining) return;       // ya se está conectando: no abrir otra conexión en paralelo
  link = null; found = null; if (!(l instanceof Bluetooth)) { error = 'Se desconectó la pedalera.'; return; }
  cut = true; error = 'Se cortó la conexión.'; const before = pedal.before; let ok = false; try { await pause(join.rest); if (joining || link) return; ok = await join(l, 8); } catch {}
  if (ok) { l.proven?.(); link = l; pedal.before = before; error = ''; toast('Conexión recuperada.'); } else if (!joining && !link) { pedal.detach(); l.close(); error = 'Se cortó la conexión. Pulsa Conectar.'; }
}
/** Al volver a la app después de un corte, lo intenta de nuevo sin preguntar. */
globalThis.document?.addEventListener('visibilitychange', () => { if (!document.hidden && cut && last && !link && !joining) connect(last, undefined, 2).catch(() => {}); });
export function connectDialog() {
  if (joining) cancel();
  if (link) { const d = dialog(`<h2>Conectado</h2><p>${esc(link.name)}</p><div class="form end"><button data-close>Cerrar</button><button id="off">Desconectar</button></div>`); $('#off').onclick = () => { cut = false; pedal.detach(); link = null; demo = false; found = null; error = ''; d.close(); }; return; }
  const bt = installed || Bluetooth.available(), pick = (all, name) => installed ? Native.choose(all, $('#cfound')) : Bluetooth.choose(all, name), d = dialog(`<h2>Conectar la pedalera</h2><ol class="steps"><li>Deja libre el transmisor: apaga otros controladores que lo usen y cierra la app en tus otros equipos.</li><li>${installed ? 'Si Android pide vincular el transmisor, acepta una vez y espera. También puedes dejarlo vinculado antes, en los ajustes de Bluetooth.' : 'Conéctalo desde aquí, no desde los ajustes del teléfono. Si Android pide vincularlo, acepta y espera.'}</li><li>Enciende la GT-100. El transmisor va en su MIDI IN y su MIDI OUT.</li><li>Quita el cable USB de la pedalera, o deja MIDI IN SELECT en MIDI.</li></ol>
    <div id="cfound" class="list"></div><div class="list"><button class="main" id="cagain" hidden></button><button class="main" id="cbt" ${bt ? '' : 'disabled'}>Buscar por Bluetooth</button>${bt ? '<button id="call">Ver todos los aparatos</button>' : '<p class="note">Este navegador no permite Bluetooth. Abre la app en Chrome.</p>'}${Ports.available() ? '<button id="cusb">Cable USB o puerto MIDI</button>' : ''}<button id="cdemo">Probar sin pedalera</button><button data-close>Cancelar</button></div><p id="cmsg" class="warn" role="status" hidden></p><p id="cdet" class="note" hidden></p>`);
  d.addEventListener('close', () => { box?.stop?.(); cancel(); }, { once: true }); const box = $('#cfound'), old = () => last ?? (installed ? Native.remembered() : null); const again = () => { const b = $('#cagain'); const l = old(); if (!b || !l) return; b.hidden = false; b.textContent = (last ? 'Reintentar con ' : 'Conectar con ') + l.name; $('#cbt').classList.remove('main'); }; again(); if ($('#cagain')) $('#cagain').onclick = () => { demo = false; go(old); };
  const go = async made => { const m = $('#cmsg'); const det = $('#cdet'); d.querySelectorAll('button:not([data-close])').forEach(b => b.disabled = true); if (det) det.hidden = true; m.hidden = false; m.textContent = installed && !demo ? 'Buscando aparatos cerca. Toca el tuyo cuando aparezca.' : 'Conectando...'; try { await connect(made(), t => { m.textContent = t; }); d.close(); } catch (e) { if (!m.isConnected) return; if (det && e.detail) { det.hidden = false; det.textContent = 'Detalle técnico: ' + e.detail; } again(); m.textContent = e.name === 'NotFoundError' ? 'No elegiste ningún transmisor. ¿No aparecía? Olvídalo en los ajustes de Bluetooth del teléfono, desenchúfalo y enchúfalo, y prueba «Ver todos los aparatos».' : e.name === 'NetworkError' ? 'No se pudo conectar. ¿Sigue usándolo el controlador u otra app?' : e.message; d.querySelectorAll('button').forEach(b => b.disabled = false); if ($('#cbt')) $('#cbt').disabled = !bt; } };
  $('#cbt').onclick = () => { demo = false; go(() => pick(false)); }; if ($('#call')) $('#call').onclick = () => { demo = false; go(() => pick(true)); }; $('#cdemo').onclick = () => { go(async () => { const { Demo } = await import('./demo.js'); demo = true; return new Demo(T); }); };
  // Ya lo usaste antes: directo a Reintentar o a la lista de Chrome, sin más pasos.
  const name = recall('ultimo', null); if (bt && name) { demo = false; go(() => old() ?? pick(false, name)); }
  if ($('#cusb')) $('#cusb').onclick = async () => { demo = false; const m = $('#cmsg'); try { const ps = await Ports.list(); if (!ps.length) throw new Error('No veo ningún puerto MIDI.'); if (ps.length === 1) return go(() => Ports.use(ps[0])); d.innerHTML = `<h2>Elige el puerto</h2><div class="list">${ps.map((p, i) => `<button data-i="${i}">${esc(p.out.name)}</button>`).join('')}</div><p id="cmsg" class="warn" hidden></p>`; d.querySelectorAll('[data-i]').forEach(b => b.onclick = () => go(() => Ports.use(ps[b.dataset.i]))); } catch (e) { m.hidden = false; m.textContent = e.message; } };
}
/** Nombres de tus 200 patches, de a poco, sin estorbar a lo demás. Los de fábrica ya vienen en la app. */
async function scan() {
  if (scanning) return; scanning = true; const l = link;
  try { const now = pedal.current.trimEnd(), order = Array.from({ length: 200 }, (_, i) => i).sort((a, b) => (names[b]?.name === now) - (names[a]?.name === now) || a - b); let n = 0;
    for (const i of order) { if (link !== l) break; while (busy) await new Promise(r => setTimeout(r, 60)); const g = await pedal.talk(() => pedal.page(base(i), 0)); pages[i] = g; names[i] = { name: nameOf(g), amp: ampOf(g) };
      if (sounding && names[i].name === nameOf(sounding)) found = await locate(sounding) ?? found; if (++n % 8 === 0) await listenIn(); } const own = {}; for (let i = 0; i < 200; i++) if (names[i]) own[i] = names[i]; if (!demo) keep('nombres', own); } catch {}
  scanning = false;
}
async function listenIn() { const was = pedal.current; if (await pedal.poll() && was !== pedal.current) found = sounding = null; }
setInterval(() => { if (link && !busy && !scanning && !document.hidden) listenIn().catch(() => {}); }, 2500);
async function locate(mem) {
  const same = Object.keys(pages).map(Number).filter(i => names[i].name === nameOf(mem)); if (!same.length) return null; const differ = (g, p) => Object.keys(g).filter(k => mem[p * 256 + +k] !== g[k]).length, score = {}; for (const i of same) score[i] = differ(pages[i], 0);
  const tied = () => { const low = Math.min(...Object.values(score)); return Object.keys(score).map(Number).filter(i => score[i] === low); };
  for (const p of [1, 7]) { const t = tied(); if (t.length === 1 || t.length > 6) break; for (const i of t) score[i] += differ(await pedal.talk(() => pedal.page(base(i), p)), p); } const t = tied(); return t.length === 1 && score[t[0]] < 12 ? t[0] : null;
}

// ---- archivos
const toBytes = mem => new Blob(new Layout(T.params).messages(mem, TEMP).map(m => sysex(0x12, m.address, m.data)));
function fromSyx(raw) { const mem = {}; let m = []; for (const b of raw) { if (b === 0xF0) m = []; m.push(b); if (b === 0xF7) { const x = parse(Uint8Array.from(m)); if (x && x.address[0] === 0x60 && x.address[1] === 0) x.data.forEach((v, i) => mem[x.address[2] * 256 + x.address[3] + i] = v); } } return whole(mem); }
function fromTsl(text) {
  let d; try { d = JSON.parse(text); } catch { throw new Error('Ese archivo no es un preset .tsl ni .syx.'); } if (d?.device !== 'GT' || !Array.isArray(d.patchList) || !d.patchList.length) throw new Error('El archivo .tsl no es de una GT-100.');
  return d.patchList.slice(0, 400).map(({ params }) => { const mem = fromHex(T.blank); for (const [a, k, n] of T.tsl) { if (!(k in params)) continue; const v = n === 2 && k + '_h' in params ? params[k + '_h'] * 128 + +params[k + '_l'] : +params[k]; if (n === 1) mem[a] = v; else { mem[a] = v >> 7; mem[a + 1] = v & 127; } } return whole(mem); });
}
function toTsl(mem) {
  const p = {}, id = () => String(Math.floor(1e9 + Math.random() * 9e9)); for (const [a, k, n] of T.tsl) { const h = mem[a] ?? 0, l = mem[a + 1] ?? 0; p[k] = h; if (n === 2) { p[k] = h * 128 + l; p[k + '_h'] = h; p[k + '_l'] = l; } }
  const chain = Array.from({ length: 20 }, (_, i) => p['fx_chain_position' + (i + 1)]), raw = nameOf(mem).padEnd(16), name = raw.split(/\s+/).filter(Boolean).join(' '), live = id(); Object.assign(p, { chainParams: { ...Object.fromEntries(chain.map((x, i) => ['position' + (i + 1), x])), positionList: chain }, patchname: name, currentPatchNo: 0, prevCurrentPatchNo: 0, pitch_detection: 0, patchCategoryName: null });
  return JSON.stringify({ liveSetData: { image: null, name, id: live, url: null, path: null, orderNumber: 1 }, patchList: [{ patchNo: null, patchID: null, id: id(), tcPatch: false, liveSetId: live, logPatchName: null, gt100Name1: raw.slice(0, 8), gt100Name2: raw.slice(8), note: '', params: p, orderNumber: 1, name, category: T.by['PATCH CATEGORY'].enum[Math.min(p.patch_category, 15)] }], device: 'GT', version: '1.0.0' });
}
const key = () => demo ? 'respaldos-demo' : 'respaldos';
function backup(slot, mem) {
  const d = new Date(), z = n => String(n).padStart(2, '0'), all = recall(key(), []); all.unshift({ file: `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}.${z(d.getMinutes())}.${z(d.getSeconds())} ${place(slot)} ${nameOf(mem)}`, patch: toHex(mem) });
  try { keep(key(), all.slice(0, 400)); } catch { throw new Error('No hay espacio para el respaldo en el teléfono, así que no se escribió nada.'); } return all[0].file;
}

// ---- emular una captura NAM: se calcula en segundo plano, en este teléfono
let calibration = null, profile = null, result = null, anchor = null, job = null, worker = null; const raw = {}, heard = () => recall('capturas', {});
// El archivo original de cada captura, para escucharla antes: localStorage no alcanza, va en IndexedDB.
// Copia de cada preset que abres o grabas, para abrirlo y editarlo sin pedalera.
const copies = (mode, fn) => new Promise((ok, no) => { const r = indexedDB.open('gt100-presets', 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onerror = () => no(r.error); r.onsuccess = () => { const t = r.result.transaction('p', mode), q = fn(t.objectStore('p')); t.oncomplete = () => { r.result.close(); ok(q?.result); }; t.onerror = t.onabort = () => { r.result.close(); no(t.error); }; }; });
const remember = (slot, patch) => demo ? null : copies('readwrite', s => s.put({ patch, date: Date.now() }, slot)).catch(() => {});
const shelf = (mode, fn) => new Promise((ok, no) => { const r = indexedDB.open('gt100-capturas', 1); r.onupgradeneeded = () => r.result.createObjectStore('nam'); r.onerror = () => no(r.error); r.onsuccess = () => { const t = r.result.transaction('nam', mode), q = fn(t.objectStore('nam')); t.oncomplete = () => { r.result.close(); ok(q?.result); }; t.onerror = t.onabort = () => { r.result.close(); no(t.error); }; }; });
function useProfile() { profile = calibration ? new Profile(calibration.samples) : null; listen(calibration?.guitar_curve); }
const getter = mem => k => { const p = T.by[k]; return p.size === 1 ? mem[p.a] : mem[p.a] * 128 + mem[p.a + 1]; }, guess = mem => result ? estimate(getter(mem), profile, result.goal, anchor) : null;
function keepSafe(k, v) { try { keep(k, v); } catch { throw new Error('No queda espacio en el teléfono. Quita alguna captura o respaldo.'); } }
async function look({ key, levels, dest, eq }) {
  if (job && !job.done) throw new Error('Ya hay una búsqueda en curso.'); const an = heard()[key];
  // Las capturas de la biblioteca guardan su archivo en el teléfono: se lee de ahí si no está en memoria.
  if (!an && !raw[key]) raw[key] = await shelf('readonly', s => s.get(key)).catch(() => undefined);
  if (job && !job.done) throw new Error('Ya hay una búsqueda en curso.');
  if (!an && !raw[key]) { delete raw[key]; throw new Error('No encuentro el archivo de esa captura en este teléfono. Cárgala de nuevo una vez y quedará guardada.'); }
  const mine = job = { id: Date.now(), kind: 'buscar', text: 'Preparando la captura...', progress: 0, done: false, error: null }, end = error => { mine.done = true; mine.error = error; worker?.terminate(); worker = null; };
  worker = new Worker(new URL('./trabajo.js', import.meta.url), { type: 'module' }); worker.onerror = () => end('No se pudo leer la captura en este teléfono.');
  worker.onmessage = ({ data: d }) => {
    if (d.error) return end(d.error); if (d.text) Object.assign(mine, d);
    try { if (d.an) { keepSafe('capturas', { ...heard(), [key]: d.an }); delete raw[key]; } if (d.found) { d.found.view.capture = key; d.found.picks.length = Math.min(2, d.found.picks.length); result = d.found; anchor = null; keepSafe('calco', result); end(null); } } catch (e) { end(e.message); }
  };
  worker.postMessage({ data: T.calco, capture: an ? null : { name: key.split('/').pop().replace(/\.nam$/i, ''), text: raw[key] }, an, levels, dest, eq, calibration }); return {};
}

const A = {
  async control({ n, v }) { if (!link) throw new Error('Conecta la pedalera.'); await pedal.control(n, v); return {}; },
  async read({ slot = null, fresh = false }) { if (slot !== null) {
    if (!link) { const c = await copies('readonly', s => s.get(slot)).catch(() => null); if (!c) throw new Error('La app todavía no recuerda ese preset. Ábrelo una vez con la pedalera conectada.'); return answer(whole(fromHex(c.patch)), { slot, copy: c.date }); }
    const m = await pedal.read(base(slot)), a = answer(m, { slot }); remember(slot, a.patch); names[slot] = { name: nameOf(m), amp: ampOf(m) }; if (!demo) { const own = recall('nombres', {}); own[slot] = names[slot]; keep('nombres', own); } return a; } const m = await pedal.read(); live = { ...m }; sounding = m; pedal.current = nameOf(m).padEnd(16); if (fresh) pedal.before = null; found = await locate(m); return answer(m, { slot: found }); },
  /** Cómo están ahora los interruptores pedidos. Si mientras tanto cambió el preset, no dice nada. */
  async peek({ keys }) {
    if (!link || !live || scanning && keys.length > 8) return {}; const was = live, out = await pedal.look(keys), name = out && nameOf(live); if (!out) return {}; if (live !== was || pedal.current.trimEnd() !== name) return {};
    live = { ...live, ...out }; return { on: out };
  },
  feet: () => pedal.feet(), obey: ({ foot, on }) => pedal.obey(foot, !!on),
  names: () => ({ names, done: !scanning }), blank: () => ({ patch: T.blank, name: 'NUEVO' }),
  /** La pedalera pasa a ese preset (como al pisar), y la app sabe que lo que suena es justo eso. */
  async select({ slot, patch }) { if (!link) return { moved: false }; await pedal.select(slot); await new Promise(r => setTimeout(r, 250)); const m = whole(fromHex(patch)); found = slot; sounding = null; live = { ...m }; pedal.current = nameOf(m).padEnd(16); return { moved: true }; },
  async test({ patch, slot = null }) { const m = whole(fromHex(patch)), changed = await pedal.test(m); live = { ...m }; found = slot; sounding = null; return { changed }; },
  async undo() { const m = await pedal.undoTest(); live = { ...m }; sounding = m; found = await locate(m); return { name: nameOf(m) }; },
/** En vivo: manda solo lo que cambió. Si cambió mucho, como al pasar de preset, manda las páginas completas. */
  async tweak({ patch, slot = null }) {
    const m = whole(fromHex(patch)); live ??= await pedal.read(); let d = pedal.differ(m, live); if (!d.length) return { changed: 0 };
    pedal.before ??= { ...live }; if (d.length > 60) { const ps = new Set(d.map(k => k >> 8)); d = Object.keys(m).map(Number).filter(k => ps.has(k >> 8)); }
    try { await pedal.tweak(m, d); } catch (e) { live = null; throw e; } if (nameOf(live) !== nameOf(m)) { found = slot; sounding = null; } live = { ...live, ...m }; pedal.current = nameOf(m).padEnd(16); return { changed: d.length };
  },
  async write({ slot, patch, expected }) { const m = whole(fromHex(patch)); let file; try { await pedal.write(slot, m, expected, old => file = backup(slot, old)); } catch (e) { if (e.page) names[slot] = { name: nameOf(e.page), amp: ampOf(e.page) }; throw e; } names[slot] = { name: nameOf(m), amp: ampOf(m) }; pages[slot] = Object.fromEntries(Object.entries(m).filter(([k]) => k < 128)); remember(slot, toHex(m));
    // Que la pedalera quede en el preset recién guardado (si no, sigue mostrando el número anterior aunque suene igual).
    let moved = false; if (link) { try { await pedal.select(slot); await new Promise(r => setTimeout(r, 250)); found = slot; sounding = null; live = { ...m }; pedal.current = nameOf(m).padEnd(16); moved = true; } catch { /* queda guardado igual */ } }
    return { place: place(slot), backup: file, moved }; },
  copies: async () => ({ slots: (await copies('readonly', s => s.getAllKeys()).catch(() => [])).map(Number) }),
  backups: () => ({ files: recall(key(), []).map(x => x.file) }), backup({ file }) { const x = recall(key(), []).find(x => x.file === file); if (!x) throw new Error('Ese respaldo no existe.'); return answer(whole(fromHex(x.patch))); },
  async export({ patch, format }) { const m = whole(fromHex(patch)); return new Response(format === 'tsl' ? toTsl(m) : toBytes(m)); },
  async import(file) { const raw = new Uint8Array(await file.arrayBuffer()); return { patches: (raw[0] === 0xF0 ? [fromSyx(raw)] : fromTsl(new TextDecoder().decode(raw))).map(m => answer(m)) }; },
  captures: async () => ({ files: [...new Set([...Object.keys(raw), ...Object.keys(heard()), ...await shelf('readonly', s => s.getAllKeys()).catch(() => [])])] }), view: () => ({ view: result?.view ?? null }), estimate: ({ patch }) => ({ estimate: guess(fromHex(patch)) }), search: look,
  async upload(file) {
    const text = await file.text(); let m; try { m = JSON.parse(text); } catch { throw new Error(/\.wav$/i.test(file.name) ? 'Ese archivo es un gabinete (IR), no un ampli. Elige una captura .nam.' : 'Ese archivo no es una captura NAM (.nam).'); }
    extract(m); const key = 'telefono/' + file.name.replaceAll('/', ' '), all = heard(); delete all[key]; keepSafe('capturas', all); raw[key] = text; await shelf('readwrite', s => s.put(text, key)).catch(() => {}); return { key };
  },
  async capture({ key }) { const text = raw[key] ?? await shelf('readonly', s => s.get(key)).catch(() => null); if (!text) throw new Error('para escucharla, vuelve a cargar el archivo .nam'); return { text }; },
  forget({ key }) { if (job && !job.done) throw new Error('Espera a que termine la búsqueda.'); shelf('readwrite', s => s.delete(key)).catch(() => {}); const all = heard(); delete all[key]; delete raw[key]; keep('capturas', all); if (result?.view.capture === key) { result = anchor = null; keep('calco', null); } return {}; },
  async profile({ file, remove }) {
    let next = null; if (!remove) { let d; try { d = JSON.parse(await file.text()); } catch {} const s = d?.calibration?.samples; if (d?.format !== 'tonelab-gt100-perfil' || !s || !Object.keys(s).length) throw new Error('Ese archivo no es un perfil de calibración de ToneLab.'); if (d.bands_hz?.length !== T.calco.bands.length || Object.values(s).some(x => x.curve?.length !== T.calco.bands.length)) throw new Error('El perfil usa otras bandas de frecuencia.'); next = { samples: s, guitar_curve: d.calibration.guitar_curve ?? null }; }
    keepSafe('perfil', next); calibration = next; anchor = null; useProfile(); return { profile: profile?.summary ?? '' };
  },
  apply({ patch, index, slot }) {
    const pick = result?.picks[index]; if (!pick) throw new Error('Primero busca opciones para una captura.'); const mem = whole(fromHex(patch)), s = slot === 'B' ? 'B' : 'A', set = (k, v) => mem[T.by[k].a] = v; Object.assign(mem, optionBytes(pick, s, 60)); for (const c of pick.s.other ? 'AB' : s) set(`PREAMP ${c}: SOLO SW`, 0);
    let order = Array.from({ length: 20 }, (_, i) => mem[0x720 + i]); for (const [pre, a, b] of [[2, 17, 18], [3, 18, 19]]) if (!(order.indexOf(a) < order.indexOf(pre) && order.indexOf(pre) < order.indexOf(b))) { order = order.filter(x => x !== pre); order.splice(order.indexOf(a) + 1, 0, pre); } order.forEach((x, i) => mem[0x720 + i] = x);
    anchor = anchorOf(getter(mem), profile, pick.curve); return answer(whole(mem), { estimate: guess(mem) });
  },
};
export async function call(name, body) { const f = A[name.split('?')[0]]; if (!f) throw new Error('Eso solo está en la versión de computador.'); busy++; try { return await f(body); } finally { busy--; } }
