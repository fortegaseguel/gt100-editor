// Controles de parámetros: perilla, lista, botones e interruptor.
import { $, S, T, param, get, edit, show, unshow, esc } from './nucleo.js';

const R = 21, C = 26, arc = (from, to) => { const p = a => { const t = (a - 225) * Math.PI / 180; return [C + R * Math.cos(t), C + R * Math.sin(t)]; }, [x, y] = p(from), [u, v] = p(to); return `M${x.toFixed(2)} ${y.toFixed(2)}A${R} ${R} 0 ${to - from > 180 ? 1 : 0} 1 ${u.toFixed(2)} ${v.toFixed(2)}`; };
const nice = p => p.path.split(': ').at(-1).replace('SELECT', 'SEL');
function dial(p, v) {
  const f = Math.max(0, Math.min(1, (v - p.lo) / (p.hi - p.lo))), a = f * 270, mid = p.num?.sign ? 135 : 0, t = (a - 225) * Math.PI / 180;
  return `<svg viewBox="0 0 52 48" aria-hidden="true"><path class="rail" d="${arc(0, 270)}"/>${Math.abs(a - mid) > .5 ? `<path class="fill" d="${arc(Math.min(a, mid), Math.max(a, mid))}"/>` : ''}<circle class="cap" cx="${C}" cy="${C}" r="15"/><path class="tick" d="M${C + 6 * Math.cos(t)} ${C + 6 * Math.sin(t)}L${C + 14 * Math.cos(t)} ${C + 14 * Math.sin(t)}"/></svg>`;
}
export const isSwitch = p => p.enum?.length === 2 && p.enum[0] === 'OFF';
export function control(path, label) {
  const p = param(path), v = get(p), name = esc(label || nice(p)), at = `data-p="${esc(p.path)}"`;
  if (p.big) return `<label class="ctl wide"><span>${name}</span><input ${at} data-target list="targets" value="${esc(show(p))}" autocomplete="off"></label>`;
  if (isSwitch(p)) return `<div class="ctl"><span>${name}</span><button class="onoff" role="switch" aria-checked="${!!v}" ${at} data-switch aria-label="${name}">${v ? 'ON' : 'OFF'}</button></div>`;
  if (p.enum && !p.slide) {
    const list = v < p.enum.length ? p.enum : [...p.enum, ...Array.from({ length: v - p.enum.length + 1 }, (_, i) => `código ${i + p.enum.length}`)];
    if (list.length <= 4 && list.join('').length < 26) return `<div class="ctl fit"><span>${name}</span><div class="seg" role="radiogroup" aria-label="${name}">${list.map((x, i) => `<button role="radio" aria-checked="${i === v}" ${at} data-v="${i}">${esc(x)}</button>`).join('')}</div></div>`;
    return `<label class="ctl fit"><span>${name}</span><select ${at}>${list.map((x, i) => i < p.enum.length || i === v ? `<option value="${i}" ${i === v ? 'selected' : ''}>${esc(x)}</option>` : '').join('')}</select></label>`;
  }
  return `<div class="ctl knob"><span>${name}</span><div class="dial" role="slider" tabindex="0" ${at} aria-label="${name}" aria-valuemin="${p.lo}" aria-valuemax="${p.hi}" aria-valuenow="${v}" aria-valuetext="${esc(show(p))}">${dial(p, v)}</div><output>${esc(show(p))}</output></div>`;
}
export function refreshDial(el) { const p = param(el.dataset.p), v = get(p); el.innerHTML = dial(p, v); el.setAttribute('aria-valuenow', v); el.setAttribute('aria-valuetext', show(p)); el.nextElementSibling.textContent = show(p); }
const clamp = (p, v) => Math.max(p.lo, Math.min(p.hi, Math.round(v)));
const setDial = (el, v) => { const p = param(el.dataset.p); v = clamp(p, v); if (v !== get(p)) { edit({ [p.path]: v }, p.path, 'knob'); refreshDial(el); } };

/** Ventana pequeña para fijar un valor exacto: cómoda con el dedo. */
function popup(el) {
  const p = param(el.dataset.p), pop = $('#pop'), draw = () => { $('#popv').value = show(p); $('#popr').value = get(p); };
  pop.innerHTML = `<b>${esc(p.path.split(': ').slice(-2).join(' · '))}</b><div><button id="less" aria-label="Menos">−</button><input id="popv" aria-label="Valor"><button id="plus" aria-label="Más">+</button></div><input type="range" id="popr" min="${p.lo}" max="${p.hi}" aria-label="Valor">${p.tail ? `<label>Al tempo del patch<select id="popt"><option value="">No</option>${p.tail.map((x, i) => `<option value="${p.tail0 + i}" ${get(p) === p.tail0 + i ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>` : ''}<button id="popok">Listo</button>`;
  pop.hidden = false; const r = el.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight; pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; pop.style.top = Math.max(8, r.bottom + h + 12 > innerHeight ? r.top - h - 8 : r.bottom + 8) + 'px';
  const go = v => { setDial(el, v); draw(); }; draw(); $('#less').onclick = () => go(get(p) - 1); $('#plus').onclick = () => go(get(p) + 1); $('#popr').oninput = e => go(+e.target.value);
  $('#popv').onchange = e => { const v = p.num ? unshow(p, e.target.value) : p.enum.indexOf(e.target.value.trim()); if (v !== null && v >= 0) go(v); else draw(); }; $('#popv').onkeydown = e => { if (e.key === 'Enter') { e.target.onchange(e); closePop(); el.focus(); } };
  if ($('#popt')) $('#popt').onchange = e => go(e.target.value === '' ? Math.min(get(p), p.tail0 - 1) : +e.target.value); $('#popok').onclick = () => { closePop(); el.focus(); }; if (matchMedia('(pointer:fine)').matches) { $('#popv').focus(); $('#popv').select(); }
}
export const closePop = () => { $('#pop').hidden = true; };

export function watchControls() {
  let turn = null;
  addEventListener('pointerdown', e => {
    if (!$('#pop').hidden && !e.target.closest('#pop')) closePop();
    const el = e.target.closest?.('.dial'); if (!el || e.button) return; e.preventDefault(); el.focus({ preventScroll: true }); turn = { el, y: e.clientY, x: e.clientX, v: get(el.dataset.p), moved: false, id: e.pointerId };
  });
  addEventListener('pointermove', e => {
    if (!turn || e.pointerId !== turn.id) return; const d = turn.y - e.clientY + (e.clientX - turn.x) * .6; if (!turn.moved && Math.abs(d) < 4) return; turn.moved = true;
    const p = param(turn.el.dataset.p); setDial(turn.el, turn.v + d / (e.shiftKey ? 700 : 170) * Math.min(p.hi - p.lo, 1200));
  });
  addEventListener('pointerup', e => { if (!turn) return; const t = turn; turn = null; if (!t.moved) popup(t.el); }); addEventListener('pointercancel', () => { turn = null; });
  addEventListener('keydown', e => {
    if (e.key === 'Escape') closePop(); const el = e.target.closest?.('.dial'); if (!el) return; const p = param(el.dataset.p), v = get(p), s = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key];
    if (s) setDial(el, v + s); else if (e.key === 'Home') setDial(el, p.lo); else if (e.key === 'End') setDial(el, p.hi); else if (e.key === 'Enter') popup(el); else return; e.preventDefault();
  });
  $('#panel').addEventListener('wheel', e => { const el = e.target.closest('.dial'); if (el && el === document.activeElement) { e.preventDefault(); setDial(el, get(el.dataset.p) - Math.sign(e.deltaY)); } }, { passive: false });
  $('#panel').addEventListener('click', e => {
    const b = e.target.closest('[data-p]'); if (!b) return;
    if ('switch' in b.dataset) edit({ [b.dataset.p]: get(b.dataset.p) ? 0 : 1 }); else if (b.dataset.v !== undefined) edit({ [b.dataset.p]: +b.dataset.v });
  });
  $('#panel').addEventListener('change', e => {
    const x = e.target; if (x.matches('select[data-p]')) edit({ [x.dataset.p]: +x.value });
    if (x.matches('[data-target]')) { const i = T.targets.indexOf(x.value); if (i >= 0) edit({ [x.dataset.p]: i }); else x.value = show(x.dataset.p); }
  });
}
