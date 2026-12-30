// Panel del bloque elegido.
import { $, S, T, get, word, edit, esc, setName, patchName, show } from './nucleo.js';
import { icon, BLOCKS, fxInfo } from './iconos.js';
import { control } from './controles.js';
import { info, switchOf, step, soloButton, soloBar } from './cadena.js';
import { drawAmp } from './ampli.js';
import { pedalBox, view, assignList, assignBack, assignTitle, footDetail, slotHead, paramOf, kept } from './pedales.js';

const under = prefix => T.params.filter(p => p.path.startsWith(prefix + ': ')), leaf = p => p.path.split(': ').at(-1);
const c = p => control(p.path), list = ps => `<div class="ctls">${ps.map(c).join('')}</div>`;
const section = (title, ps, note = '') => ps.length ? `<section class="group"><h3>${esc(title)}</h3>${note ? `<p class="note">${esc(note)}</p>` : ''}${list(ps)}</section>` : '';
const more = (title, html, open = false) => html ? `<details ${open ? 'open' : ''} data-more="${esc(title)}"><summary>${esc(title)}</summary>${html}</details>` : '';

/** Parámetros de un bloque: solo los que el tipo elegido usa. */
function blockBody(id) {
  const key = BLOCKS[id].key;
  if (id === 16) return `<p class="note">Punto de la cadena donde se toma la señal que sale por USB. No tiene ajustes: solo importa su lugar.</p>`;
  if (id === 5 || id === 6) {
    const type = word(key + ': FX TYPE'), f = fxInfo(type), ps = under(`${key}: ${f.sub}`), user = type === 'HARMONIST' ? ps.filter(p => /^HR\d:[A-G][b#]?$/.test(leaf(p))) : [];
    return `<button id="fxtype" class="pick">${icon(f.icon, 28)}<span><b>${esc(f.label)}</b><small>${esc(type)}</small></span>${icon('down', 16)}</button>${ps.length ? list(ps.filter(p => !user.includes(p))) : '<p class="note">Este tipo no tiene ajustes conocidos.</p>'}${user.length ? more('Escala de usuario (solo si HARM es USER)', list(user)) : ''}`;
  }
  const own = under(key).filter(p => leaf(p) !== 'ON/OFF' && p.path.split(': ').length === 2);
  if (id === 15) { const custom = word('OD/DS: TYPE') === 'CUSTOM', isC = p => leaf(p).startsWith('CUSTOM'); return list(own.filter(p => !isC(p))) + (custom ? section('Pedal a medida', own.filter(isC)) : ''); }
  if (id === 7) {
    const t = word('DELAY: TYPE'), dual = t.startsWith('DUAL'), hide = p => (leaf(p) === 'PAN TAP TIME' && t !== 'PAN') || (leaf(p).startsWith('MOD ') && t !== 'MOD') || (dual && ['DELAY TIME', 'F.BACK', 'HIGH CUT', 'EFFECT LEVEL'].includes(leaf(p)));
    return list(own.filter(p => !hide(p))) + (dual ? section('Delay 1', under('DELAY: D1')) + section('Delay 2', under('DELAY: D2')) : '');
  }
  if (id === 9) return list(own.filter(p => leaf(p) !== 'SPRING SENS' || word('REVERB: TYPE') === 'SPRING'));
  if (id === 10) return list(own) + section(word('ACCEL FX: TYPE'), under('ACCEL FX: ' + word('ACCEL FX: TYPE')));
  if (id === 11) return section('Qué controla el pedal de expresión', [T.by['CTL/EXP: EXP: FUNC']]) + section('Wah', under('PEDAL FX: WAH')) + section('Pedal bend', under('PEDAL FX: PEDAL BEND'));
  return list(own);
}
function drawBlock(id) {
  const x = info(id), sw = switchOf(id);
  return `<div class="head k-${x.kind}"><span class="pic">${icon(x.icon, 30)}</span><h2>${esc(x.label)}${id === 5 || id === 6 ? ` <small>${BLOCKS[id].key}</small>` : ''}</h2>${sw ? `<button class="onoff big" role="switch" aria-checked="${x.on}" data-p="${sw}" data-switch aria-label="Encender o apagar">${x.on ? 'ON' : 'OFF'}</button>` : ''}${soloButton(id, 'big')}${movers(id)}</div>${soloBar()}${blockBody(id)}${pedalBox(id)}`;
}
export const movers = id => `<span class="movers"><button class="icon" data-step="-1" data-what="${id}" aria-label="Mover antes" title="Mover antes">${icon('left', 18)}</button><button class="icon" data-step="1" data-what="${id}" aria-label="Mover después" title="Mover después">${icon('right', 18)}</button></span>`;

function drawPatch() {
  const by = k => T.by[k];
  return `<div class="head k-util"><span class="pic">${icon('out', 30)}</span><h2>Salida y ajustes del patch</h2></div>
    <div class="ctls"><label class="ctl wide"><span>Nombre (16 letras)</span><input id="pname" maxlength="16" value="${esc(patchName())}" autocomplete="off"></label>${['PATCH LEVEL', 'OUTPUT SELECT', 'MASTER BPM', 'MASTER KEY', 'MASTER BEAT', 'AMP CONTROL', 'PATCH CATEGORY'].map(k => control(k)).join('')}</div>
    ${section('EQ general del patch', under('MASTER EQ'))}${section('Volumen del pedal', under('FOOT VOLUME'))}`;
}
/** Todos los destinos que ofrece la pedalera para una asignación, agrupados por bloque, con los nombres de la pedalera. */
const GROUP = { COMP: 'Compresor', 'OD/DS': 'Overdrive / distorsión', PREAMP: 'Ampli', DIVIDER: 'Ampli', MIXER: 'Ampli', NS1: 'Noise suppressor', NS2: 'Noise suppressor', EQ: 'Ecualizador', FX1: 'FX1', FX2: 'FX2', DELAY: 'Delay', CHORUS: 'Chorus', REVERB: 'Reverb', 'PEDAL FX': 'Pedal FX', PEDAL: 'Pedal FX', 'FOOT VOLUME': 'Volumen del pedal', FV: 'Volumen del pedal', 'SEND/RETURN': 'Send / Return', 'S/R': 'Send / Return', ACCEL: 'Accel', 'ACCEL FX': 'Accel', 'PHRASE LOOP': 'Phrase Loop', AMP: 'Ampli', MASTER: 'General del patch', 'BPM/KEY': 'General del patch', TUNER: 'General del patch', MANUAL: 'General del patch', TAP: 'General del patch', MIDI: 'General del patch', PATCH: 'General del patch' };
const groupOf = i => { const p = T.targetPaths[i], name = T.targets[i]; const head = p ? p.split(': ')[0] : name.split(':')[0]; const key = Object.keys(GROUP).find(g => head === g || head.startsWith(g + ' ')) ?? head.split(' ')[0]; return GROUP[key] ?? key; };
function targetSelect(k) {
  const now = get(k + ': TARGET'), groups = new Map();
  T.targets.forEach((name, i) => { if (!name || /reserved/i.test(name)) return; const g = groupOf(i); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(i); });
  const known = groups.size && [...groups.values()].some(l => l.includes(now));
  return `<label class="ctl wide"><span>Qué cambia</span><select data-target-of="${k}">${known ? '' : `<option value="${now}" selected>código ${now}</option>`}${[...groups].map(([g, l]) => `<optgroup label="${esc(g)}">${l.map(i => `<option value="${i}" ${i === now ? 'selected' : ''}>${esc(T.targets[i])}</option>`).join('')}</optgroup>`).join('')}</select></label>`;
}
/** Al cambiar el destino, el rango parte del valor actual de ese ajuste. */
function setTarget(k, t) {
  const p = paramOf(t), q = p && T.by[p], out = { [k + ': TARGET']: t };
  if (q) { const now = get(p), span = q.hi - q.lo, step = q.enum ? 1 : Math.ceil(span / 4); out[k + ': TARGET MIN'] = now; out[k + ': TARGET MAX'] = span === 1 ? q.lo + q.hi - now : now + step <= q.hi ? now + step : q.lo; }
  edit(out);
}
function drawAssign(n) {
  const k = 'ASSIGN' + n, target = paramOf(get(k + ': TARGET')), known = target && T.by[target], range = ['TARGET MIN', 'TARGET MAX'].map(m => {
    if (!known || known.size === 2) return control(`${k}: ${m}`); const p = T.by[`${k}: ${m}`], v = get(p), fits = v >= known.lo && v <= known.hi;
    return `<label class="ctl fit"><span>${m}</span><select data-p="${p.path}">${fits ? '' : `<option value="${v}" selected>código ${v}</option>`}${Array.from({ length: known.hi - known.lo + 1 }, (_, i) => `<option value="${known.lo + i}" ${v === known.lo + i ? 'selected' : ''}>${esc(show(known, known.lo + i))}</option>`).join('')}</select></label>`;
  }).join('');
  const rest = under(k).filter(p => !['ON/OFF', 'TARGET', 'TARGET MIN', 'TARGET MAX', 'SOURCE'].includes(leaf(p)) && !(leaf(p).startsWith('INT PDL') && word(k + ': SOURCE') !== 'INT PEDAL') && !(leaf(p).startsWith('WAVE') && word(k + ': SOURCE') !== 'WAVE PEDAL'));
  return `${slotHead(n)}<section class="group"><h3>Ajustes</h3><fieldset class="plain" ${kept().includes(n) ? 'disabled' : ''}><div class="ctls">${control(k + ': ON/OFF')}${control(k + ': SOURCE', 'Qué la activa')}${targetSelect(k)}${range}${rest.map(c).join('')}</div></fieldset></section>`;
}
function drawPedals() {
  const v = view(), head = `<div class="head k-util"><span class="pic">${icon('pedal', 30)}</span><h2>${esc(assignTitle())}</h2></div>${assignBack()}`;
  if (v && /^a\d$/.test(v)) return head + drawAssign(+v.slice(1));
  if (v) return head + footDetail(control);
  return head + assignList() + `<details data-more="Avanzado pedales"><summary>Ajustes de los pedales de expresión y modo manual</summary>
    ${[['Pedal de expresión', 'CTL/EXP: EXP'], ['Interruptor del pedal de expresión', 'CTL/EXP: EXP SW'], ['Pedal ACCEL / CTL', 'CTL/EXP: ACCEL/CTL'], ['SUB CTL 1', 'CTL/EXP: SUB CTL1'], ['SUB CTL 2', 'CTL/EXP: SUB CTL2'], ['Pedal de expresión externo', 'CTL/EXP: SUB EXP']].map(([t, p]) => section(t, under(p))).join('')}
    ${more('Modo manual: función de cada pedal', list(under('MANUAL MODE')))}${section('Nivel de entrada para asignaciones', under('ASSIGN COMMON'))}</details>`;
}

const opened = new Set(), key = el => el?.dataset && ['p', 'v', 'sub', 'step', 'tab', 'pedal', 'block', 'keep', 'pmode', 'of', 'unlink'].map(k => el.dataset[k] ?? '').join('|') + (el.id || '');
export function drawPanel() {
  const el = $('#panel'), act = el.contains(document.activeElement) ? key(document.activeElement) : null, y = scrollY;
  el.innerHTML = `<div class="card">${S.selected === 'amp' ? drawAmp() : S.selected === 'patch' ? drawPatch() : S.selected === 'pedals' ? drawPedals() : drawBlock(S.selected)}</div>`;
  el.querySelectorAll('details').forEach(d => { if (opened.has(d.dataset.more)) d.open = true; d.ontoggle = () => d.open ? opened.add(d.dataset.more) : opened.delete(d.dataset.more); });
  if (act && act.replaceAll('|', '')) [...el.querySelectorAll('button,select,input,.dial')].find(x => key(x) === act)?.focus({ preventScroll: true });
  scrollTo(0, y);
}
export function watchPanel() {
  $('#panel').addEventListener('click', e => { const s = e.target.closest('[data-step]'); if (s) step(s.dataset.what, +s.dataset.step); });
  $('#panel').addEventListener('change', e => { if (e.target.id === 'pname') setName(e.target.value); if (e.target.dataset.targetOf) setTarget(e.target.dataset.targetOf, +e.target.value); });
}
export { more, section, under };
