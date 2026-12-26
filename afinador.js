// Afinador de la GT-100. BOSS no documenta una orden directa para encenderlo desde fuera; lo documentado es una asignación
// del preset con TARGET «TUNER: TUNER SW» y un controlador (CC) como SOURCE. La app la arma una vez y luego envía el CC.
import { $, S, T, get, edit, esc, api, toast, dialog, toHex, attempt } from './nucleo.js';
import { icon } from './iconos.js';

const TARGET = 'TUNER: TUNER SW', NS = [1, 2, 3, 4, 5, 6, 7, 8], CCS = [...Array.from({ length: 31 }, (_, i) => i + 1), ...Array.from({ length: 32 }, (_, i) => i + 64)];
const A = (n, k) => `ASSIGN${n}: ${k}`, tIdx = () => T.targets.indexOf(TARGET);
const ccIdx = n => n <= 31 ? 9 + n : 41 + n - 64, ccOf = i => i >= 10 && i <= 40 ? i - 9 : i >= 41 && i <= 72 ? i + 23 : null;
let pref; try { pref = JSON.parse(localStorage.afinador || 'null'); } catch {}
const keepPref = p => { pref = p; try { localStorage.afinador = JSON.stringify(p); } catch {} };
/** ¿La asignación n enciende el afinador con un CC, en modo momentáneo? */
const ready = n => get(A(n, 'ON/OFF')) === 1 && get(A(n, 'TARGET')) === tIdx() && ccOf(get(A(n, 'SOURCE'))) != null && get(A(n, 'SOURCE MODE')) === 0;
const found = () => NS.find(ready), free = n => !get(A(n, 'ON/OFF'));
const what = n => free(n) ? 'Libre' : `Ocupada: ${T.targets[get(A(n, 'TARGET'))] ?? '?'}`;
const preset = () => `${S.slot != null ? (S.slot < 200 ? 'U' : 'P') + String(Math.floor(S.slot % 200 / 4) + 1).padStart(2, '0') + '-' + (S.slot % 4 + 1) + ' ' : ''}${esc((S.mem && Array.from({ length: 16 }, (_, i) => String.fromCharCode(S.mem[i] ?? 32)).join('').trimEnd()) || 'este preset')}`;

export function tuner() {
  if (!S.status.connected) return toast('Conecta la pedalera para usar su afinador.', 'bad');
  if (tIdx() < 0) return toast('No encuentro el destino TUNER SW en la tabla de parámetros.', 'bad');
  const n = found(); if (n) return start(n);
  if (pref && free(pref.n)) return quick(); wizard(1);
}
/** Preset sin la asignación, pero ya la armaste en otros: un toque. */
function quick() {
  const d = dialog(`<h2>${icon('fork', 22)} Afinador</h2><p class="note">${preset()} todavía no tiene la asignación del afinador. ¿La agrego en la asignación ${pref.n}, como en tus otros presets? Está libre.</p><div class="form end"><button data-other>Elegir otra</button><button class="main" data-go>Agregar y encender</button></div>`);
  d.querySelector('[data-other]').onclick = () => wizard(2); d.querySelector('[data-go]').onclick = () => assign(pref.n, pref.cc, true);
}
function wizard(step, pick = null, cc = pref?.cc ?? 80) {
  if (step === 1) {
    const d = dialog(`<h2>${icon('fork', 22)} Afinador de la GT-100</h2><p class="note">La GT-100 no deja que una app encienda su afinador directamente. La forma que documenta BOSS es una <b>asignación</b> del preset: la app ocupa una de tus 8 asignaciones para encender el afinador (TUNER SW) y después lo enciende y lo apaga desde aquí.</p><p class="note">${preset()} todavía no la tiene. Se arma una vez; queda en el preset cuando lo grabas con WRITE.</p><div class="form end"><button data-close>Cancelar</button><button class="main" data-next>Siguiente</button></div>`);
    return d.querySelector('[data-next]').onclick = () => wizard(2);
  }
  const frees = NS.filter(free); pick ??= frees.includes(pref?.n) ? pref.n : frees[0] ?? null;
  if (step === 2) {
    const d = dialog(`<h2>¿En cuál asignación lo dejo?</h2><p class="note">Elige una libre. Las ocupadas no se tocan.</p><div class="wnum tsel" role="radiogroup" aria-label="Asignación para el afinador">${NS.map(n => `<button type="button" role="radio" aria-checked="${n === pick}" data-n="${n}" ${free(n) ? '' : 'disabled'}><b>${n}</b> ${esc(what(n))}</button>`).join('')}</div>
      ${frees.length ? '' : '<p class="warn">Las 8 asignaciones de este preset están ocupadas. Libera una en Pedales y asignaciones y vuelve a intentarlo.</p>'}
      <details><summary>Avanzado: número de controlador</summary><label class="ctl wide"><span>CC que envía la app (si tu controlador MIDI ya usa este número, elige otro)</span><select id="tcc">${CCS.map(c => `<option value="${c}" ${c === cc ? 'selected' : ''}>CC#${c}</option>`).join('')}</select></label></details>
      <div class="form end"><button data-back>Atrás</button><button class="main" data-go ${pick ? '' : 'disabled'}>Asignar</button></div>`);
    d.querySelector('.tsel').onclick = e => { const b = e.target.closest('[data-n]'); if (b) wizard(2, +b.dataset.n, +$('#tcc').value); };
    d.querySelector('[data-back]').onclick = () => wizard(1); d.querySelector('[data-go]').onclick = () => assign(pick, +$('#tcc').value, false);
  }
}
async function assign(n, cc, go) {
  edit({ [A(n, 'ON/OFF')]: 1, [A(n, 'TARGET')]: tIdx(), [A(n, 'TARGET MIN')]: 0, [A(n, 'TARGET MAX')]: 1, [A(n, 'SOURCE')]: ccIdx(cc), [A(n, 'SOURCE MODE')]: 0, [A(n, 'ACT RANGE LO')]: 0, [A(n, 'ACT RANGE HI')]: 127 }, 'afinador');
  keepPref({ n, cc });
  if (!S.live) await attempt(() => api('test', { patch: toHex(), slot: S.slot }));   // que la pedalera ya la tenga, aunque En vivo esté apagado
  if (go) return start(n);
  const d = dialog(`<h2>✓ Listo</h2><p class="note">La asignación ${n} quedó para el afinador (CC#${cc}). Ya suena en la pedalera, sin guardar: para que quede en ${preset()}, grábalo con WRITE.</p><p class="note">En los demás presets te ofrezco agregarla en la asignación ${n} con un solo toque.</p><div class="form end"><button data-write>Grabar con WRITE</button><button class="main" data-go>Encender el afinador</button></div>`);
  d.querySelector('[data-go]').onclick = () => start(n); d.querySelector('[data-write]').onclick = () => { d.close(); $('#write').click(); };
}
const send = v => api('control', { n: ccOf(get(A(found() ?? pref?.n, 'SOURCE'))) ?? pref?.cc ?? 80, v });
/** Pantalla del afinador: se afina mirando la pedalera; desde aquí se entra y se sale. */
function start(n) {
  attempt(async () => {
    await send(127);
    const d = dialog(`<div class="tunerbox"><span class="tfork">${icon('fork', 64)}</span><h2>Afinador encendido</h2><p class="note">Mira la pantalla de la GT-100 para afinar. Usa la asignación ${n} de este preset.</p><button class="main tout" data-off>Salir del afinador</button><button data-fix>¿No entró? Revisar la asignación</button></div>`, 'tuner');
    let off = false; const leave = async () => { if (off) return; off = true; await send(0).catch(e => toast(e.message, 'bad')); };
    d.querySelector('[data-off]').onclick = async () => { await leave(); d.close(); toast('Saliste del afinador.'); };
    d.querySelector('[data-fix]').onclick = async () => { await leave(); wizard(2, n); };
    d.addEventListener('close', leave, { once: true });
  });
}
