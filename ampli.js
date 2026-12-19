// El ampli como un solo bloque con canales A y B: a mano, o calcado de una captura NAM.
import { $, S, T, LOCAL, get, word, edit, esc, api, attempt, toast, toHex, replace, changed } from './nucleo.js';
import { icon } from './iconos.js';
import { control } from './controles.js';
import { usedSides } from './cadena.js';
import { movers } from './panel.js';
import { drawChart } from './curvas.js';

let tab = 'manual', files = null, form = { key: '', dest: 'A', eq: false, levels: [0, 0, 0, 0] }, picked = 0, slotPick = 'A';
export const ampForm = () => form;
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
function manual() {
  const used = usedSides(), mode = used === 'AB' ? 'AB' : used;
  return `${estimateHtml()}<div class="mode"><div class="seg" role="radiogroup" aria-label="Canales en uso">${[['A', 'Solo A'], ['B', 'Solo B'], ['AB', 'A + B']].map(([k, t]) => `<button role="radio" aria-checked="${k === mode}" data-side="${k}">${t}</button>`).join('')}</div>
    ${used === 'AB' ? `<label class="balance"><span>A ${100 - get('MIXER: CH.A/B BALANCE')} %</span><input type="range" min="0" max="100" value="${get('MIXER: CH.A/B BALANCE')}" id="balance" aria-label="Balance entre A y B"><span>B ${get('MIXER: CH.A/B BALANCE')} %</span></label><div class="ctls">${control('MIXER: MODE')}${word('MIXER: MODE') === 'STEREO' ? control('MIXER: SPREAD') : ''}</div>` : ''}<button id="swap">Intercambiar A y B</button></div>
    <div class="channels">${channel('A', used)}${channel('B', used)}</div>`;
}
const job = () => S.status.job, running = k => job() && !job().done && (!k || job().kind === k);
function nam() {
  const v = S.view, j = job(), busy = running(), locked = S.status.readOnly;
  return `<div class="form"><label class="ctl wide"><span>Captura NAM</span><select id="cap">${files === null ? '<option>Cargando...</option>' : files.length ? files.map(f => `<option value="${esc(f)}" ${f === form.key ? 'selected' : ''}>${esc(f.split('/').slice(1).join('/').replace(/\.(nam|wav)$/i, ''))}</option>`).join('') : '<option value="">No hay capturas todavía</option>'}</select></label><label class="file">Subir .nam<input type="file" id="upload" accept=".nam"></label></div>
    <div class="form"><div class="ctl fit"><span>Dónde ponerla</span><div class="seg" role="radiogroup" aria-label="Dónde ponerla">${[['A', 'Canal A'], ['B', 'Canal B'], ['AB', 'A + B']].map(([k, t]) => `<button role="radio" aria-checked="${form.dest === k}" data-dest="${k}">${t}</button>`).join('')}</div></div><label class="switch"><input type="checkbox" id="useeq" ${form.eq ? 'checked' : ''}><span class="track"></span>Corregir también con el EQ</label></div>
    <details data-more="Reforzar zonas" ${form.levels.some(x => x) ? 'open' : ''}><summary>Reforzar o suavizar zonas de la captura</summary><div class="boosts">${T.zones.map((z, i) => `<label><span>${z}</span><input type="range" min="-6" max="6" step="1" value="${form.levels[i]}" data-boost="${i}"><output>${form.levels[i] > 0 ? '+' : ''}${form.levels[i]} dB</output></label>`).join('')}</div></details>
    <div class="form"><button class="main" id="search" ${busy || !form.key ? 'disabled' : ''}>Buscar opciones</button></div>${j && (busy || j.error) ? `<div class="job" role="status"><b>${esc(j.error || j.text)}</b>${busy ? `<progress max="1" ${j.progress ? `value="${j.progress}"` : ''}></progress>${j.kind === 'medir' ? `<button id="stopjob">Detener</button>` : ''}` : ''}</div>` : ''}
    ${v ? results(v, busy, locked) : '<p class="note">La app busca qué amplis, controles y gabinete de la GT-100 se acercan más al sonido de la captura.</p>'}`;
}
function results(v, busy, locked) {
  const o = v.options[picked] || v.options[0], keys = [...new Set(v.options.flatMap(x => Object.keys(x.settings)))];
  return `<h3>${esc(v.name)} <small>${v.measured ? 'medido en la pedalera' : 'estimado, sin medir'}${v.guitar ? ' · según tu guitarra' : ''}</small></h3>
    <div class="options" role="radiogroup" aria-label="Opciones">${v.options.map((x, i) => `<button role="radio" aria-checked="${i === picked}" data-pick="${i}" class="option"><strong>${Math.round(x.match)} %</strong><span><b>${esc(x.name)}</b><small>${esc(x.words)}</small></span></button>`).join('')}</div>
    <div id="chart">${drawChart(v, picked)}</div>${zoneBars(o.zones)}${o.achieved ? `<p class="note">Refuerzo logrado: ${o.achieved.map((a, i) => `${T.zones[i].toLowerCase()} ${a > 0 ? '+' : ''}${a} dB`).join(', ')}. Match con la captura sin refuerzos: ${o.original} %.</p>` : ''}
    <div class="form">${o.blend ? '' : `<div class="seg" role="radiogroup" aria-label="Canal donde se pone">${['A', 'B'].map(k => `<button role="radio" aria-checked="${slotPick === k}" data-slot="${k}">Canal ${k}</button>`).join('')}</div>`}<button class="main" id="use">Usar esta opción</button><button id="measure" ${busy || locked || !S.status.connected ? 'disabled' : ''}>Medir en mi pedalera</button><button id="guitar" ${busy || locked || !S.status.connected ? 'disabled' : ''}>Ajustar a mi guitarra</button></div>
    <p class="note">Usar una opción cambia el ampli, la mezcla y el EQ del preset; tus demás efectos no se tocan. Medir prueba cada opción en la pedalera por USB y afina los controles: son varios minutos de ruido, así que baja el volumen antes.${locked ? ' Está bloqueado en modo de solo lectura.' : ''}</p>
    <details data-more="Comparar"><summary>Comparar parámetros</summary><div class="scrollx"><table><thead><tr><th></th>${v.options.map((x, i) => `<th>${i + 1}<br>${Math.round(x.match)} %</th>`).join('')}</tr></thead><tbody>${keys.map(k => `<tr><th>${esc(k)}</th>${v.options.map(x => `<td>${esc(x.settings[k] ?? '–')}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
}
export function drawAmp() {
  return `<div class="head k-amp"><span class="pic">${icon('amp', 30)}</span><h2>Ampli</h2>${LOCAL ? '' : `<div class="seg tabs" role="tablist"><button role="tab" data-tab="manual" aria-selected="${tab === 'manual'}">A mano</button><button role="tab" data-tab="nam" aria-selected="${tab === 'nam'}">Calcar captura NAM</button></div>`}${movers('amp')}</div>${tab === 'manual' ? manual() : nam()}`;
}

const keep = () => { try { localStorage.nam = JSON.stringify(form); } catch {} };
export async function loadFiles() { try { files = (await api('captures')).files.filter(f => /\.nam$/i.test(f)); } catch { files = []; } if (!files.includes(form.key)) form.key = files[0] || ''; }
export async function loadView() { const v = (await api('view')).view; S.view = v; picked = 0; if (v) { form = { key: v.capture, dest: v.dest, eq: v.eq, levels: [...v.boost] }; slotPick = v.dest === 'B' ? 'B' : 'A'; } await estimate(); }
let asking = false, again = false;
export async function estimate() {
  if (!S.view) return; if (asking) { again = true; return; } asking = true;
  try { S.estimate = (await api('estimate', { patch: toHex() })).estimate; } catch { S.estimate = null; } asking = false;
  const el = $('#estimate'); if (el) el.outerHTML = estimateHtml(); if (again) { again = false; estimate(); }
}
export function watchAmp() {
  try { Object.assign(form, JSON.parse(localStorage.nam || '{}')); } catch {}
  const p = $('#panel'), redraw = () => changed('panel');
  p.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.tab) { tab = d.tab; redraw(); if (tab === 'nam' && !files) loadFiles().then(redraw); }
    if (d.side) edit({ 'DIVIDER: MODE': +(d.side === 'AB'), ...(d.side === 'AB' ? { 'PREAMP A: ON/OFF': 1, 'PREAMP B: ON/OFF': 1 } : { 'DIVIDER: CH SELECT': +(d.side === 'B'), [`PREAMP ${d.side}: ON/OFF`]: 1 }) });
    if (d.dest) { form.dest = d.dest; keep(); redraw(); } if (d.pick) { picked = +d.pick; redraw(); } if (d.slot) { slotPick = d.slot; redraw(); }
    if (b.id === 'swap') { const v = {}; for (const x of T.params) if (x.path.startsWith('PREAMP A: ')) { const y = x.path.replace('PREAMP A', 'PREAMP B'); v[x.path] = get(y); v[y] = get(x.path); } v['MIXER: CH.A/B BALANCE'] = 100 - get('MIXER: CH.A/B BALANCE'); if (usedSides() !== 'AB') v['DIVIDER: CH SELECT'] = 1 - get('DIVIDER: CH SELECT'); edit(v); }
    if (b.id === 'search') attempt(async () => { keep(); await api('search', form); S.status.job = { kind: 'buscar', text: 'Buscando...', done: false }; redraw(); }, b);
    if (b.id === 'measure') attempt(async () => { await api('measure'); S.status.job = { kind: 'medir', text: 'Empezando...', done: false }; redraw(); }, b);
    if (b.id === 'guitar') attempt(async () => { await api('guitar'); S.status.job = { kind: 'guitarra', text: 'Toca ahora...', done: false }; redraw(); }, b);
    if (b.id === 'stopjob') attempt(() => api('stop'), b);
    if (b.id === 'use') attempt(async () => { const r = await api('apply', { patch: toHex(), index: picked, slot: slotPick }); S.estimate = r.estimate; tab = 'manual'; replace(r.patch); toast('Opción puesta en el preset. Pulsa Probar para oírla.'); }, b);
  });
  p.addEventListener('input', e => {
    const x = e.target; if (x.id === 'balance') { edit({ 'MIXER: CH.A/B BALANCE': +x.value }, 'bal', 'knob'); x.previousElementSibling.textContent = `A ${100 - x.value} %`; x.nextElementSibling.textContent = `B ${x.value} %`; }
    if (x.dataset.boost) { form.levels[x.dataset.boost] = +x.value; x.nextElementSibling.textContent = `${x.value > 0 ? '+' : ''}${x.value} dB`; keep(); }
  });
  p.addEventListener('change', e => {
    const x = e.target; if (x.id === 'cap') { form.key = x.value; keep(); } if (x.id === 'useeq') { form.eq = x.checked; keep(); }
    if (x.id === 'upload' && x.files[0]) attempt(async () => { const r = await api('upload?name=' + encodeURIComponent(x.files[0].name), x.files[0]); await loadFiles(); form.key = r.key; keep(); redraw(); toast('Captura agregada.'); });
  });
}
