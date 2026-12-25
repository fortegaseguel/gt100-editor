// El ampli como un solo bloque con canales A y B: a mano, o calcado de una captura NAM.
import { $, S, T, LOCAL, FILES, get, word, edit, esc, api, attempt, toast, toHex, replace, changed, onChange, fromHex, isDirty, alike } from './nucleo.js';
import { icon } from './iconos.js';
import { control, refreshDial } from './controles.js';
import { usedSides, ampOn, soloButton, soloBar } from './cadena.js';
import { movers } from './panel.js';
import { pedalBox, realign } from './pedales.js';
import { Ear, available } from './oido.js';
import { drawChart, boosted } from './curvas.js';

let tab = 'manual', files = null, form = { key: '', dest: 'ANY', eq: false, levels: [0, 0, 0, 0] }, picked = 0, slotPick = 'A', before = null, change = '', usedProfile, heard = null;
export const ampForm = () => form, lastChange = () => change;
/** Lo que necesita la barra de abajo en el teléfono. */
export const namNow = () => { if (tab !== 'nam') return null; const j = job(), o = S.view?.capture === form.key ? S.view.options[picked] : null; return { busy: running() ? j : null, redo: !!o && waits(), pick: o && !running() ? { on: heard === picked, n: picked + 1, match: Math.round(o.match) } : null }; };
/** ¿Moviste refuerzos que las opciones todavía no toman en cuenta? */
const waits = () => !!S.view && S.view.capture === form.key && form.levels.join() !== S.view.boost.join();
const shown = v => { const some = new Set(form.levels).size > 1; return { ...v, options: v.options.slice(0, 2), target: !waits() ? v.target : some ? boosted(v.reference, v.bands, form.levels) : null }; };
const touched = l => l.some(x => x), zoneList = l => l.map((x, i) => x ? `${T.zones[i].toLowerCase()} ${x > 0 ? '+' : ''}${x} dB` : '').filter(Boolean).join(', ');
/** Plegadas, para no moverlas sin querer al deslizar la pantalla. */
const sliders = dis => `<details class="zoning" data-more="Refuerzos" ${touched(form.levels) ? 'open' : ''}><summary>Cambiar el tono de la captura</summary><p class="note">Opcional. Pide que las opciones tengan más o menos de una zona que la captura. Para imitarla tal cual, deja todo en 0.</p><div class="boosts" role="group" aria-label="Reforzar o suavizar zonas">${T.zones.map((z, i) => `<label><span>${z}</span><input type="range" min="-6" max="6" step="1" value="${form.levels[i]}" data-boost="${i}" ${dis}><output>${form.levels[i] > 0 ? '+' : ''}${form.levels[i]} dB</output></label>`).join('')}<p class="note" id="redo" ${waits() ? '' : 'hidden'}>La línea blanca ya muestra tu cambio. Las opciones todavía son las de antes. <button class="main" id="again" ${dis}>Recalcular opciones</button></p></div></details>`;
/** Dice siempre que el objetivo no es la captura tal cual, y cómo quitarlo. */
const altered = dis => { const l = touched(form.levels) ? form.levels : S.view.boost; return touched(l) ? `<div class="altered"><p><b>No estás imitando la captura tal cual.</b> Tiene cambios tuyos: ${zoneList(l)}.</p><button id="flat" ${dis}>Quitar cambios y recalcular</button></div>` : ''; };
/** Mueve solo el dibujo: la perilla que estás arrastrando no se toca. */
function slide() { const t = document.createElement('template'); t.innerHTML = drawChart(shown(S.view), picked); for (const s of ['svg', '.legend']) $('#chart>' + s)?.replaceWith(t.content.querySelector(s)); $('#redo').hidden = !waits(); changed('status'); }
const gapDb = m => (5 * Math.log2(100 / Math.max(m, 1))).toFixed(1).replace('.', ',') + ' dB';
const PRE = c => k => `PREAMP ${c}: ${k}`, MAIN = ['GAIN', 'BASS', 'MIDDLE', 'TREBLE', 'PRESENCE', 'LEVEL', 'T-COMP', 'GAIN SW', 'BRIGHT'];
const bits = (c, ks) => `<div class="ctls">${ks.map(k => control(PRE(c)(k))).join('')}</div>`;

function channel(c, used) {
  const P = PRE(c), live = used.includes(c), customAmp = word(P('TYPE')) === 'CUSTOM', customSp = word(P('SP TYPE')) === 'CUSTOM';
  return `<section class="channel ${live ? '' : 'idle'}"><div class="chead"><i>${c}</i><label class="grow"><span class="sr">Ampli del canal ${c}</span>${control(P('TYPE')).replace('class="ctl fit"', 'class="ctl fit plain"')}</label><button class="onoff" role="switch" aria-checked="${!!get(P('ON/OFF'))}" data-p="${P('ON/OFF')}" data-switch aria-label="Encender canal ${c}">${get(P('ON/OFF')) ? 'ON' : 'OFF'}</button></div>
    ${live ? '' : '<p class="note">Este canal no está en uso. Elige A + B para mezclarlo.</p>'}${bits(c, MAIN)}${customAmp ? `<h3>Ampli a medida</h3>${bits(c, ['CUSTOM TYPE', 'CUSTOM BOTTOM', 'CUSTOM EDGE', 'CUSTOM PREAMP LOW', 'CUSTOM PREAMP HIGH', 'CUSTOM CHAR'])}` : ''}
    <h3>Gabinete y micrófono</h3>${bits(c, ['SP TYPE', 'MIC TYPE', 'MIC DIS', 'MIC POS', 'MIC LEVEL', 'DIRECT MIX'])}${customSp ? bits(c, ['CUSTOM SP SIZE', 'CUSTOM SP NUM', 'CUSTOM SP CABINET', 'CUSTOM SP COLOR LOW', 'CUSTOM SP COLOR HIGH']) : ''}
    <details data-more="Solo ${c}"><summary>Solo y filtros del canal ${c}</summary>${bits(c, ['SOLO SW', 'SOLO LEVEL'])}<div class="ctls">${['DYNAMIC', 'DYNAMIC SENS', 'FILTER', 'CUTOFF FREQ'].map(k => control(`DIVIDER: CH.${c} ${k}`, k)).join('')}</div></details></section>`;
}
export const zoneText = z => `${z.name}: ${z.match} %, ${Math.abs(z.shift) < .5 ? 'igual' : `${z.shift > 0 ? 'sobran' : 'faltan'} ${Math.abs(z.shift).toFixed(1)} dB`}`;
const zoneBars = zones => `<div class="zones">${zones.map(z => `<div title="${esc(zoneText(z))}"><span>${esc(z.name)}</span><span class="bar"><i style="width:${Math.max(3, z.match)}%"></i></span><b>${z.match} %</b><small>${Math.abs(z.shift) < .5 ? '= igual' : `${z.shift > 0 ? '▲ sobran' : '▼ faltan'} ${Math.abs(z.shift).toFixed(1)} dB`}</small></div>`).join('')}</div>`;
export function estimateHtml() {
  if (!S.view) return ''; const e = S.estimate;
  return `<div class="estimate" id="estimate"><div class="score"><strong>${e ? Math.round(e.match) + ' %' : '–'}</strong><span>${e ? `de match con <b>${esc(S.view.name)}</b><br><small>${e.anchored ? 'calculado desde tu medición' : 'estimado'}</small>` : `Con estos ajustes no puedo estimar el match con <b>${esc(S.view.name)}</b>.`}</span></div>${e ? zoneBars(e.zones) : ''}</div>`;
}
// ---- volumen general: mueve el LEVEL de los canales en uso sin cambiar su proporción
let blend = null;       // proporción de partida: el redondeo o pasar por 0 no la va cambiando
const levels = () => Object.fromEntries([...usedSides()].map(c => [c, get(PRE(c)('LEVEL'))])), scaled = (b, v) => { const top = Math.max(...Object.values(b)); return Object.fromEntries(Object.entries(b).map(([c, x]) => [c, top ? Math.round(x * v / top) : v])); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), master = () => Math.max(...Object.values(levels())), masterText = () => Object.entries(levels()).map(([c, v]) => `${c} ${v}`).join(' · ');
function setMaster(v) {
  const now = levels(); if (!blend || !same(scaled(blend, master()), now)) blend = now; const next = scaled(blend, v); edit(Object.fromEntries(Object.entries(next).map(([c, x]) => [PRE(c)('LEVEL'), x])), 'ampvol', 'knob'); showMaster();
  for (const c in next) { const el = $(`#panel .dial[data-p="${PRE(c)('LEVEL')}"]`); if (el) refreshDial(el); }
}
function showMaster() { const x = $('#ampvol'); if (!x) return; x.value = master(); $('#ampvolv').textContent = masterText(); }
const masterBox = () => `<section class="volume" aria-label="Volumen general del ampli"><label><span><b>Volumen del ampli</b></span><input type="range" id="ampvol" min="0" max="100" step="1" value="${master()}"><output id="ampvolv">${masterText()}</output></label><p class="note">${usedSides() === 'AB' ? 'Mueve A y B juntos y mantiene su proporción.' : `Es el LEVEL del canal ${usedSides()}.`} No cambia la saturación.</p><div class="form"><button id="bypass" aria-pressed="${!!S.hear}" ${S.live && S.status.connected ? '' : 'disabled'}>${S.hear ? '♪ Suena bypass: volver al preset' : 'Oír bypass'}</button></div><p class="note">${S.live && S.status.connected ? 'Bypass apaga todos los efectos y el ampli, para comparar con la guitarra directa. Tu preset no cambia.' : 'Para oír el bypass, conecta la pedalera y enciende En vivo.'}</p>${ampOn() ? '' : `<p class="note">${usedSides() === 'AB' ? 'A y B están apagados' : 'El ampli está apagado'}: la guitarra pasa directo a los demás efectos.</p>`}</section>`;
function manual() {
  const used = usedSides(), mode = used === 'AB' ? 'AB' : used;
  return `${estimateHtml()}<div class="mode"><div class="seg" role="radiogroup" aria-label="Canales en uso">${[['A', 'Solo A'], ['B', 'Solo B'], ['AB', 'A + B']].map(([k, t]) => `<button role="radio" aria-checked="${k === mode}" data-side="${k}">${t}</button>`).join('')}</div>
    ${used === 'AB' ? `<label class="balance"><span>A ${100 - get('MIXER: CH.A/B BALANCE')} %</span><input type="range" min="0" max="100" value="${get('MIXER: CH.A/B BALANCE')}" id="balance" aria-label="Balance entre A y B"><span>B ${get('MIXER: CH.A/B BALANCE')} %</span></label><div class="ctls">${control('MIXER: MODE')}${word('MIXER: MODE') === 'STEREO' ? control('MIXER: SPREAD') : ''}</div>` : ''}<button id="swap">Intercambiar A y B</button></div>${masterBox()}
    <div class="channels">${channel('A', used)}${channel('B', used)}</div>${pedalBox('amp')}`;
}
const job = () => S.status.job, running = k => job() && !job().done && (!k || job().kind === k);
const short = f => f.split('/').slice(1).join('/').replace(/\.(nam|wav)$/i, ''), DEST = [['ANY', 'Automático'], ['A', 'Solo canal A'], ['B', 'Solo canal B'], ['AB', 'Mezcla A + B']];
function nam() {
  const v = S.view, j = job(), busy = running(), mine = v && v.capture === form.key, some = files?.length;
  return `<div class="form load"><label class="file ${some ? '' : 'main'}">${icon('plus', 18)} Cargar captura<input type="file" id="upload" accept="${LOCAL ? FILES : '.nam'}" ${busy ? 'disabled' : ''} aria-label="Cargar una captura NAM"></label>${some ? `<label class="ctl wide"><span>Captura NAM</span><select id="cap" ${busy ? 'disabled' : ''}>${files.map(f => `<option value="${esc(f)}" ${f === form.key ? 'selected' : ''}>${esc(short(f))}</option>`).join('')}</select></label>` : ''}</div>
    ${some ? '' : `<p class="note">${files === null ? 'Buscando tus capturas...' : 'Carga una captura .nam (por ejemplo, de TONE3000). La app la escucha y te propone los dos ajustes de la GT-100 que más se le parecen.'}${LOCAL ? ' La captura no sale de este teléfono.' : ''}</p>`}
    ${j && (busy || j.error) ? `<div class="job" role="status"><b>${esc(j.error || j.text)}</b>${busy ? `<progress max="1" ${j.progress ? `value="${j.progress}"` : ''}></progress>${j.kind === 'medir' ? `<button id="stopjob">Detener</button>` : ''}` : ''}</div>` : ''}
    ${mine ? `${change && !busy ? `<p class="change" role="status">${esc(change)}</p>` : ''}${busy ? '<p class="note">Lo de abajo es el resultado anterior. Se actualiza al terminar.</p>' : ''}<div class="${busy ? 'stale' : ''}">${results(v, busy, S.status.readOnly)}</div>` : ''}${some ? tuning(busy, mine) : ''}`;
}
const eqSwitch = dis => `<div class="eqrow"><label class="switch"><input type="checkbox" id="useeq" ${form.eq ? 'checked' : ''} ${dis}><span class="track"></span><span><b>Corregir también con el EQ: ${form.eq ? 'activado' : 'apagado'}</b><small>${form.eq ? 'Las opciones usan el bloque EQ para parecerse más.' : 'Actívalo para acercar más la curva. Vuelve a calcular.'}</small></span></label></div>`;
/** Dónde y cómo buscar. Cambiar algo aquí vuelve a buscar. */
function tuning(busy, mine) {
  const dis = busy ? 'disabled' : '', p = LOCAL ? S.status.profile : null;
  return `<section class="group"><h3>Cómo imitar la captura</h3><p class="note">Cada cambio de aquí vuelve a calcular las dos opciones.</p><div class="form"><div class="ctl fit"><span>Canales del ampli que puede usar</span><div class="seg" role="radiogroup" aria-label="Canales del ampli que puede usar">${DEST.map(([k, t]) => `<button role="radio" aria-checked="${form.dest === k}" data-dest="${k}" ${dis}>${t}</button>`).join('')}</div></div></div>${mine ? '' : eqSwitch(dis)}<p class="note">Automático prueba un ampli solo y mezclas, y deja lo más parecido.</p>
    ${LOCAL ? `<details data-more="Mi GT-100"><summary>Mediciones de mi GT-100</summary><p class="note">${p ? `En uso: ${esc(p)}.` : 'Sin mediciones: el match se calcula con un modelo aproximado de la GT-100. Con el perfil de tu pedalera es más fiel.'}</p><div class="form"><label class="file">${p ? 'Cambiar perfil' : 'Cargar perfil'}<input type="file" id="profile" accept="${FILES}" aria-label="Cargar el perfil de calibración" ${dis}></label>${p ? `<button id="noprofile" ${dis}>Quitar</button>` : ''}</div></details>` : ''}
    <div class="form"><button id="search" class="${mine ? '' : 'main'}" ${busy || !form.key ? 'disabled' : ''}>${mine ? 'Buscar de nuevo' : 'Buscar opciones'}</button>${LOCAL ? `<button id="forget" ${dis}>Quitar esta captura</button>` : ''}</div></section>`;
}
const guide = v => `<details data-more="Criterio"><summary>¿Cuánto match es suficiente?</summary><table class="grades"><tbody>${[['81 a 100 %', 'Muy parecido', 'menos de 1,5 dB'], ['66 a 80 %', 'Parecido', '1,5 a 3 dB'], ['50 a 65 %', 'Se nota la diferencia', '3 a 5 dB'], ['Menos de 50 %', 'Insuficiente', 'más de 5 dB']].map(r => `<tr><th>${r[0]}</th><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')}</tbody></table><p class="note">Los dB son la diferencia promedio de tono. El match compara solo el tono: la saturación y la respuesta a la púa se juzgan de oído.${v.measured ? '' : ' Además es una estimación: en tu pedalera puede quedar algo más lejos.'}</p></details>
    <details data-more="Mezcla"><summary>¿Un solo ampli o A + B?</summary><p class="note"><b>Un solo ampli:</b> más predecible, más fácil de corregir en vivo y con el otro canal libre para un segundo sonido.</p><p class="note"><b>A + B:</b> si cada ampli satura distinto, uno puede dar el ataque y el otro el cuerpo, y la mezcla cambia más al bajar el volumen de la guitarra. Su match es menos seguro: al sumarse, algunas frecuencias pueden reforzarse o cancelarse.</p><p class="note">Para el público no cambia nada físico: A + B sale ya mezclado, como una sola señal. Deja MIXER MODE en STEREO, como lo pone la app: en PAN L/R cada ampli va por un lado, y con un solo cable perderías uno.</p></details>
    <details data-more="Guitarra"><summary>¿Influye mi guitarra?</summary><p class="note">En el match, casi nada: la misma guitarra entra a la captura y a la GT-100, así que su timbre se cancela al compararlas. Por eso no hace falta grabarla.</p><p class="note">Sí influye al comparar con los audios de TONE3000: esos se grabaron con otra guitarra. Si la tuya es más oscura o brillante, sonará distinto aunque el ampli esté bien imitado. Para acercarte a ese audio, usa «Cambiar el tono de la captura».</p></details>`;
const listenBar = () => `${!S.status.connected ? '<p class="note">Conecta la pedalera para oírlas al tocarlas.</p>' : !S.live ? '<p class="note">Enciende En vivo para oírlas al tocarlas.</p>' : base === null ? '<p class="note">Toca una opción para ponerla en el preset y oírla en la pedalera. No se guarda hasta que pulses WRITE.</p>' : ''}${base !== null ? '<div class="form"><button id="mine2">Volver a como estaba</button></div>' : S.slot != null && S.saved && isDirty() ? '<div class="form"><button id="saved">Volver al preset guardado</button></div>' : ''}`;
/** Con match casi igual decide lo práctico, no el número. */
const tie = two => { const [a, b] = two; if (!b || a.blend === b.blend || Math.abs(a.match - b.match) >= 3) return ''; const n = a.blend ? 2 : 1; return `<p class="tip"><b>Casi empatadas: parte por la opción ${n}, de un solo ampli.</b> Es más predecible y deja libre el otro canal. Quédate con A + B si al tocar te gusta más su ataque o su cuerpo.</p>`; };
// ---- volumen de la opción, en dB sobre PATCH LEVEL 100. Hasta +6 lo da PATCH LEVEL; lo que falte, el LEVEL del EQ.
const FLAT = { 'EQ: LOW CUT': 0, 'EQ: LOW GAIN': 20, 'EQ: LOW-MID GAIN': 20, 'EQ: HIGH-MID GAIN': 20, 'EQ: HIGH GAIN': 20, 'EQ: HIGH CUT': 14 }, db = x => 20 * Math.log10(Math.max(x, 1) / 50), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const volumes = () => { try { return JSON.parse(localStorage.volumenes || '{}'); } catch { return {}; } }, volumeKey = o => Object.values(o.settings).join('|'), eqOf = o => !!o.settings['EQ (dB)'];
/** ¿El EQ va después de los amplis? Si va antes, su LEVEL cambia la saturación y no sirve como volumen. */
const eqLast = m => { const at = x => { for (let i = 0; i < 20; i++) if (m[0x720 + i] === x) return i; }; return at(4) > Math.max(at(2), at(3)); };
/** Volumen que ya traía el preset: PATCH LEVEL, LEVEL del EQ y LEVEL del canal que sonaba frente al que la opción copia. */
function broughtBy(m, own) {
  const g = k => m[T.by[k].a], used = g('DIVIDER: MODE') ? Math.max(db(g('PREAMP A: LEVEL')), db(g('PREAMP B: LEVEL'))) : db(g(`PREAMP ${g('DIVIDER: CH SELECT') ? 'B' : 'A'}: LEVEL`));
  return Math.round(db(g('PATCH LEVEL')) + (g('EQ: ON/OFF') && eqLast(m) ? g('EQ: LEVEL') - 20 : 0) + used - db(own));
}
// `own`: LEVEL con que la opción llega a sus amplis. `sides`: canales que usa.
/** Amplis que aún no igualas parten con la corrección promedio de los que ya igualaste. */
const usual = all => { const v = Object.entries(all).filter(([k]) => k[0] === '+').map(x => x[1]); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; };
let volume = 0, volume0 = 0, own = 50, sides = 'A';
const most = () => 6 + Math.max(0, db(100) - db(own)) + (eqLast(S.mem) ? 20 : 0), fit = v => clamp(Math.round(v), -20, Math.floor(most()));
/** Primero PATCH LEVEL, después LEVEL del ampli y, solo si falta, LEVEL del EQ. */
function volumeBytes(v, eq) {
  const patch = Math.min(v, 6), pre = clamp(v - 6, 0, Math.max(0, db(100) - db(own))), extra = clamp(Math.round(v - 6 - pre), 0, 20), r = { 'PATCH LEVEL': clamp(Math.round(50 * 10 ** (patch / 20)), 1, 100), 'EQ: LEVEL': 20 + extra, 'EQ: ON/OFF': +(eq || extra > 0), ...(eq ? {} : FLAT) };
  for (const c of sides) r[`PREAMP ${c}: LEVEL`] = clamp(Math.round(own * 10 ** (pre / 20)), 0, 100); return r;
}
/** Deja el preset con ese volumen y lo recuerda: para estos ajustes exactos y, de referencia, para los mismos amplis. */
function setVolume(v) {
  const o = S.view.options[picked]; volume = fit(v); S.own = true; try { edit(volumeBytes(volume, eqOf(o)), 'volumen', 'knob'); } finally { S.own = false; }
  const all = volumes(); for (const [k, x] of [['+' + o.name, volume - volume0], [volumeKey(o), volume]]) { delete all[k]; all[k] = x; } localStorage.volumenes = JSON.stringify(Object.fromEntries(Object.entries(all).slice(-300))); remember();
}

// ---- igualar con bypass: el micrófono oye los dos, alternados, mientras tocas
let ear = null;
const speak = (text, big = '') => { if (ear) { ear.text = text; ear.big = big; const b = $('#eartext'); if (b) { b.textContent = text; $('#earbig').textContent = big; } } };
async function match() {
  if (ear) return; const me = ear = { stop: false, text: 'Abriendo el micrófono...', big: '' }, o = S.view.options[picked]; S.leveling = true; S.hear = null; changed('panel'); let mic, said = '', bad = false;
  const play = async plain => { if (me.stop) throw new Error('Detenido.'); await api('tweak', { patch: plain ? bypassed() : toHex(), slot: S.slot }); if (me.stop) throw new Error('Detenido.'); await new Promise(r => setTimeout(r, 350)); };
  const gap = async (times, note) => { let d = 0; for (let i = 0; i < times; i++) { await play(true); speak(note, 'Suena BYPASS'); const a = await mic.hear(); await play(false); speak(note, 'Suena LA OPCIÓN'); d += a - await mic.hear(); } return d / times; };
  try {
    mic = await Ear.open(() => me.stop, v => { const m = $('#earmeter'); if (m) m.value = clamp(v + 75, 0, 75); });
    speak('No toques todavía: escucho el ruido de la sala.', 'Silencio'); await play(true); await mic.quiet(); speak('Repite el mismo rasgueo, parejo, y no pares hasta que te avise.', '♪ Toca ahora'); await mic.playing();
    let left = await gap(2, 'Sigue igual, sin parar. Comparo los dos volúmenes.'), n = 0; const first = left;
    while (Math.abs(left) > 1 && n++ < 3) { const was = volume; setVolume(volume + left); if (volume === was) break; left = await gap(1, `Corregí ${sign(volume - was)}. Compruebo si ya suenan iguales.`); }
    setVolume(volume); const x = Math.abs(left).toFixed(1).replace('.', ',');
    said = Math.abs(left) <= 1.5 ? `Listo, ya puedes parar. La opción quedó al volumen de bypass (diferencia: ${x} dB).${Math.abs(first) > 1.5 ? ` Estaba ${Math.abs(first).toFixed(0)} dB más ${first > 0 ? 'baja' : 'fuerte'}.` : ''}` : `Puedes parar. Quedó ${x} dB más ${left > 0 ? 'baja' : 'fuerte'} que bypass${volume >= Math.floor(most()) ? ': es todo el volumen que da la GT-100 con esta opción' : '. Repite tocando más parejo o termina a mano'}.`; me.ok = true;
  } catch (e) { said = e.message; bad = !me.stop; } finally { mic?.close(); if (ear === me) ear = null; S.leveling = false; result = said; sent = me.ok === true; changed('hear'); if (bad || me.ok) toast(said, bad ? 'bad' : ''); }
}
let result = '';
const sign = v => `${v > 0 ? '+' : ''}${v} dB`;
const volumeBox = o => heard !== picked ? '' : `<section class="volume" aria-label="Volumen de esta opción">${ear ? `<div class="ear" role="status"><b id="earbig">${ear.big}</b><p id="eartext">${ear.text}</p><progress id="earmeter" max="75" aria-label="Lo que oye el micrófono"></progress><button id="earstop">Detener</button></div>` : `<label><span><b>Volumen de esta opción</b></span><input type="range" min="${Math.max(-20, -20 - volume0)}" max="${Math.floor(most()) - volume0}" step="1" value="${volume - volume0}" id="vol"><output>${sign(volume - volume0)}</output></label><div class="form"><button id="bypass" aria-pressed="${!!S.hear}" ${S.live && S.status.connected ? '' : 'disabled'}>${S.hear ? '♪ Suena bypass: volver a la opción' : 'Oír bypass'}</button></div><p class="note">Alterna con bypass y mueve el volumen hasta que suenen igual de fuerte. La app lo recuerda.</p>${result ? `<p class="tip">${esc(result)}</p>` : ''}${LOCAL && available() ? `<details data-more="Oido"><summary>Que lo iguale el micrófono</summary><p class="note">Toca unos 30 segundos con el teléfono quieto frente al parlante. La app alterna bypass y la opción, y corrige la <b>diferencia</b> entre los dos. Esa diferencia sale de la pedalera, así que el ajuste vale igual a cualquier volumen. No graba nada.</p><div class="form"><button id="level" ${S.live && S.status.connected && sent ? '' : 'disabled'}>Igualar con bypass</button></div></details>` : ''}`}</section>`;
/** Todo apagado y PATCH LEVEL 100, solo para comparar: el preset que editas no cambia. */
function bypassed() {
  const m = { ...S.mem }, set = (k, v) => { if (T.by[k]) m[T.by[k].a] = v; }; for (const k of ['COMP', 'OD/DS', 'PREAMP A', 'PREAMP B', 'EQ', 'FX1', 'FX2', 'DELAY', 'CHORUS', 'REVERB', 'PEDAL FX', 'ACCEL FX', 'SEND/RETURN', 'NS1', 'NS2']) set(k + ': ON/OFF', 0);
  set('DIVIDER: MODE', 0); set('DIVIDER: CH SELECT', 0); set('PATCH LEVEL', 50); for (const a of [0x711, 0x714, 0x715]) m[a] = 20; return toHex(m);
}
/** Tocar una opción la pone en el preset y, con En vivo, en la pedalera. `base` es el preset como estaba antes de probar opciones. */
let turn = 0, base = null, sent = false;
async function choose(i) {
  if (running() || ear) return; const mine = ++turn, was = base ?? toHex(), o = S.view.options[i], r = await api('apply', { patch: was, index: i, slot: slotPick }); if (mine !== turn) return;
  const m = fromHex(r.patch); if (!o.blend) m[T.by[`PREAMP ${slotPick === 'B' ? 'A' : 'B'}: ON/OFF`].a] = 0;       // el canal que no se usa queda apagado, también a la vista
  sides = o.blend ? 'AB' : slotPick === 'B' ? 'B' : 'A'; own = m[T.by[`PREAMP ${sides[0]}: LEVEL`].a] || 50; volume0 = fit(broughtBy(S.slot != null && S.saved ? JSON.parse(S.saved) : fromHex(was), own)); const known = volumes(); volume = fit(known[volumeKey(o)] ?? volume0 + (known['+' + o.name] ?? usual(known))); result = ''; const vs = volumeBytes(volume, eqOf(o)); for (const k in vs) m[T.by[k].a] = vs[k]; realign(m);
  put(toHex(m), i); base = was; remember(); S.estimate = r.estimate; changed('panel');
}
function put(patch, i) { heard = i; S.hear = null; sent = false; S.own = true; try { replace(patch); } finally { S.own = false; } }
/** Cualquier otro cambio hace tuya la opción: ya no hay un «antes» al que volver. */
export const settle = () => { if (S.own) return; turn++; if (ear) ear.stop = true; heard = base = S.hear = null; resume(); };
/** Lo que se está probando sobrevive a cerrar la app: si el preset sigue tal cual, «como estaba» es el de antes de probar. */
let trial; const stored = () => { if (trial === undefined) try { trial = JSON.parse(localStorage.probando || 'null'); } catch { trial = null; } return trial; };
function remember() { trial = { base, now: toHex(), slot: S.slot, key: volumeKey(S.view.options[heard]), capture: S.view.capture, volume, volume0, own, sides }; try { localStorage.probando = JSON.stringify(trial); } catch {} }
function resume() {
  const t = stored(); if (!t?.base || !alike(fromHex(t.now), S.mem)) return; base = t.base; const i = S.view?.capture === t.capture ? S.view.options.slice(0, 2).findIndex(o => volumeKey(o) === t.key) : -1;
  if (i >= 0) { heard = picked = i; sent = false; ({ volume, volume0, own, sides } = t); slotPick = sides === 'B' ? 'B' : slotPick; }
}
/** Al mover un volumen vuelve a sonar el preset. */
function unhear() { if (!S.hear) return; S.hear = null; const b = $('#bypass'); if (b) { b.textContent = 'Oír bypass'; b.setAttribute('aria-pressed', false); } }
/** Deja de sonar el bypass de comparación. */
export const quiet = () => { if (ear) ear.stop = true; if (S.hear) { S.hear = null; changed('hear'); } };
export const arrived = () => { if (heard !== null && !sent) { sent = true; changed('panel'); } };
function results(v, busy, locked) {
  const two = v.options.slice(0, 2); if (picked >= two.length) picked = 0; const o = two[picked], keys = [...new Set(two.flatMap(x => Object.keys(x.settings)))];
  return `<h3>${esc(v.name)} <small>${esc(v.character)} · ${v.measured ? 'medido en la pedalera' : 'match estimado, sin medir'}${v.guitar ? ' · según tu guitarra' : ''}</small></h3>
    ${altered(busy || ear ? 'disabled' : '')}<div id="chart">${drawChart(shown(v), picked, sliders(busy || ear ? 'disabled' : ''))}</div>
    ${eqSwitch(busy || ear ? 'disabled' : '')}
    <div class="options" role="radiogroup" aria-label="Las dos opciones con mayor match">${two.map((x, i) => `<button role="radio" aria-checked="${i === picked}" data-pick="${i}" class="option"><strong>${Math.round(x.match)} %</strong><span><b>${esc(x.name)}</b><small>${esc(x.words)} · difiere ${gapDb(x.match)} en promedio${i === picked ? ' · elegida' : ''}</small>${heard === i ? `<em>${!S.live || !S.status.connected ? '✓ puesta en el preset' : S.hear ? '✓ puesta, pero suena bypass' : sent ? '♪ sonando en la pedalera' : 'enviando a la pedalera...'}</em>` : ''}</span></button>`).join('')}</div>${volumeBox(o)}${listenBar()}${tie(two)}
    <div class="form">${o.blend ? '' : `<div class="seg" role="radiogroup" aria-label="Canal donde se pone">${['A', 'B'].map(k => `<button role="radio" aria-checked="${slotPick === k}" data-slot="${k}">Canal ${k}</button>`).join('')}</div>`}<button class="main" id="use" ${busy ? 'disabled' : ''}>Usar opción ${picked + 1}</button>${LOCAL ? '' : `<button id="measure" ${busy || locked || !S.status.connected ? 'disabled' : ''}>Medir en mi pedalera</button><button id="guitar" ${busy || locked || !S.status.connected ? 'disabled' : ''}>Ajustar a mi guitarra</button>`}</div>
    ${zoneBars(o.zones)}${guide(v)}${o.achieved ? `<p class="note">Refuerzo logrado: ${o.achieved.map((a, i) => `${T.zones[i].toLowerCase()} ${a > 0 ? '+' : ''}${a} dB`).join(', ')}. Match con la captura sin refuerzos: ${o.original} %.</p>` : ''}
    <p class="note">Usar una opción cambia el ampli, la mezcla y el EQ del preset; tus demás efectos no se tocan.${LOCAL ? '' : ` Medir prueba cada opción en la pedalera por USB y afina los controles: son varios minutos de ruido, así que baja el volumen antes.${locked ? ' Está bloqueado en modo de solo lectura.' : ''}`}</p>
    <details data-more="Comparar"><summary>Comparar parámetros</summary><div class="scrollx"><table><thead><tr><th></th>${two.map((x, i) => `<th>${i + 1}<br>${Math.round(x.match)} %</th>`).join('')}</tr></thead><tbody>${keys.map(k => `<tr><th>${esc(k)}</th>${two.map(x => `<td>${esc(x.settings[k] ?? '–')}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
}
export function drawAmp() {
  return `<div class="head k-amp"><span class="pic">${icon('amp', 30)}</span><h2>Ampli</h2>${soloButton('amp', 'big')}${movers('amp')}</div>${soloBar()}<div class="seg tabs modes" role="tablist" aria-label="Modo del ampli"><button role="tab" data-tab="manual" aria-selected="${tab === 'manual'}">Normal</button><button role="tab" data-tab="nam" aria-selected="${tab === 'nam'}">Emular NAM</button></div>${tab === 'manual' ? manual() : nam()}`;
}

const keep = () => { try { localStorage.nam = JSON.stringify(form); } catch {} };
export async function loadFiles() { try { files = (await api('captures')).files.filter(f => /\.nam$/i.test(f)); } catch { files = []; } if (!files.includes(form.key)) form.key = files[0] || ''; }
export async function loadView() { const v = (await api('view')).view; S.view = v; picked = 0; heard = null; change = ''; result = ''; if (v && before?.key === v.capture) { const now = Math.round(v.options[0].match), old = Math.round(before.match), what = before.eq !== v.eq ? (v.eq ? 'Con la corrección de EQ' : 'Sin la corrección de EQ') : 'Con este cambio'; change = before.profile !== undefined && before.profile !== S.status.profile ? (S.status.profile ? `Recalculado con las mediciones de tu GT-100: ${now} %. Antes decía ${old} %, con el modelo aproximado. El número nuevo es más confiable.` : `Recalculado sin tu perfil: ${now} %. Es menos confiable que el ${old} % de antes.`) : now === old ? `${what}: el mejor match sigue en ${now} %.` : `${what}: el mejor match pasó de ${old} % a ${now} % (${now > old ? '+' : '−'}${Math.abs(now - old)} puntos).`; } before = null; if (v) { form = { key: v.capture, dest: v.dest, eq: v.eq, levels: [...v.boost] }; slotPick = v.dest === 'B' ? 'B' : 'A'; } resume(); if (replay) { replay = false; if (v && heard === null && base !== null) await choose(0).catch(() => {}); } await estimate(); }
let research = () => {}, replay = false;
/** Carga o quita el perfil y, si ya había opciones, las vuelve a calcular. */
export async function useProfile(file) {
  const r = await api('profile', file ? { file } : { remove: true }); S.status.profile = r.profile; toast(file ? `Perfil cargado: ${r.profile}.${S.view ? ' Recalculando las opciones NAM.' : ''}` : 'Perfil quitado.'); if (S.view && !running()) await research(); else changed('panel');
}
let asking = false, again = false;
export async function estimate() {
  if (!S.view) return; if (asking) { again = true; return; } asking = true;
  try { S.estimate = (await api('estimate', { patch: toHex() })).estimate; } catch { S.estimate = null; } asking = false;
  const el = $('#estimate'); if (el) el.outerHTML = estimateHtml(); if (again) { again = false; estimate(); }
}
export function watchAmp() {
  try { Object.assign(form, JSON.parse(localStorage.nam || '{}')); } catch {}
  const p = $('#panel'), redraw = () => changed('panel');
  const look = b => { if (!form.key) return redraw(); return attempt(async () => { keep(); const was = S.view?.capture === form.key ? { key: form.key, match: S.view.options[0].match, eq: S.view.eq, profile: usedProfile } : null; const again = heard !== null && base !== null; await api('search', form); replay = again; before = was; usedProfile = S.status.profile; change = ''; S.status.job = { kind: 'buscar', text: 'Preparando...', done: false }; redraw(); }, b); };
  research = look;
  p.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || ear && b.id !== 'earstop') return; const d = b.dataset;
    if (d.tab) { tab = d.tab; quiet(); redraw(); if (tab === 'nam' && !files) loadFiles().then(redraw); }
    if (d.side) edit({ 'DIVIDER: MODE': +(d.side === 'AB'), ...(d.side === 'AB' ? { 'PREAMP A: ON/OFF': 1, 'PREAMP B: ON/OFF': 1 } : { 'DIVIDER: CH SELECT': +(d.side === 'B'), [`PREAMP ${d.side}: ON/OFF`]: 1 }) });
    if (d.dest) { form.dest = d.dest; look(b); } if (d.pick) { picked = +d.pick; redraw(); attempt(() => choose(picked)); } if (d.slot) { slotPick = d.slot; redraw(); if (heard !== null) attempt(() => choose(picked)); }
    if (b.id === 'level') match(); if (b.id === 'earstop') { ear.stop = true; b.disabled = true; }
    if (b.id === 'saved') { replace(toHex(JSON.parse(S.saved))); toast('Volviste al preset guardado en la pedalera.'); }
    if (b.id === 'bypass') { S.hear = S.hear ? null : bypassed(); sent = false; changed('hear'); }
    if (b.id === 'mine2') { const was = base; put(was, null); base = null; toast('El preset volvió a como estaba.'); redraw(); } if (b.id === 'flat') { form.levels = [0, 0, 0, 0]; keep(); if (touched(S.view.boost)) look(b); else redraw(); } if (b.id === 'again') look(b);
    if (b.id === 'swap') { const v = {}; for (const x of T.params) if (x.path.startsWith('PREAMP A: ')) { const y = x.path.replace('PREAMP A', 'PREAMP B'); v[x.path] = get(y); v[y] = get(x.path); } v['MIXER: CH.A/B BALANCE'] = 100 - get('MIXER: CH.A/B BALANCE'); if (usedSides() !== 'AB') v['DIVIDER: CH SELECT'] = 1 - get('DIVIDER: CH SELECT'); edit(v); }
    if (b.id === 'search') look(b);
    if (b.id === 'forget') attempt(async () => { await api('forget', { key: form.key }); await loadFiles(); await loadView(); keep(); redraw(); }, b);
    if (b.id === 'noprofile') attempt(() => useProfile(null), b);
    if (b.id === 'measure') attempt(async () => { await api('measure'); S.status.job = { kind: 'medir', text: 'Empezando...', done: false }; redraw(); }, b);
    if (b.id === 'guitar') attempt(async () => { await api('guitar'); S.status.job = { kind: 'guitarra', text: 'Toca ahora...', done: false }; redraw(); }, b);
    if (b.id === 'stopjob') attempt(() => api('stop'), b);
    if (b.id === 'use') attempt(async () => { if (heard !== picked) await choose(picked); tab = 'manual'; changed('panel'); toast(S.live ? 'Opción puesta. Ya suena en la pedalera.' : 'Opción puesta en el preset. Pulsa Probar para oírla.'); document.dispatchEvent(new Event('usada')); }, b);
  });
  onChange(why => { if (why === 'knob' && document.activeElement?.id !== 'ampvol') showMaster(); });
  p.addEventListener('input', e => {
    const x = e.target; if (x.id === 'balance') { edit({ 'MIXER: CH.A/B BALANCE': +x.value }, 'bal', 'knob'); x.previousElementSibling.textContent = `A ${100 - x.value} %`; x.nextElementSibling.textContent = `B ${x.value} %`; }
    if (x.id === 'ampvol') { unhear(); setMaster(+x.value); }
    if (x.id === 'vol') {
      x.nextElementSibling.textContent = sign(+x.value); unhear();
      setVolume(volume0 + +x.value);
    }
    if (x.dataset.boost) { form.levels[x.dataset.boost] = +x.value; x.nextElementSibling.textContent = `${x.value > 0 ? '+' : ''}${x.value} dB`; keep(); slide(); }
  });
  p.addEventListener('change', e => {
    const x = e.target; if (x.id === 'cap') { form.key = x.value; look(); } if (x.id === 'useeq') { form.eq = x.checked; look(); } if (x.dataset.boost) redraw();
    if (x.id === 'profile' && x.files[0]) attempt(() => useProfile(x.files[0]));
    if (x.id === 'upload' && x.files[0]) attempt(async () => { const r = await api('upload?name=' + encodeURIComponent(x.files[0].name), x.files[0]); await loadFiles(); form.key = r.key; await look(); });
  });
}
