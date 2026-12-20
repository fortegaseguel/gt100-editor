// En la app instalada, el Bluetooth lo maneja Android y no el navegador. Mismo trato que Bluetooth en midi.js.
import { Bluetooth, Unpacker, pack } from './midi.js';
const host = globalThis.AndroidGT, kept = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const hex = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join(''), bytes = h => Uint8Array.from(h.match(/../g) ?? [], x => parseInt(x, 16));
export const installed = !!host;
export const version = () => host?.version() ?? '';

let active = null, count = 0, seen = () => {}, answer = {};
const ask = kind => new Promise((ok, no) => { answer[kind]?.no(new Error('Cancelado.')); answer[kind] = { ok, no }; });
const reply = (kind, e) => { const a = answer[kind]; delete answer[kind]; if (a) e.error ? a.no(new Error(e.error)) : a.ok(e); };
if (host) globalThis.__gt = e => {
  if (e.t === 'ready' || e.t === 'saved') return reply(e.t, e);
  if (e.t === 'device' || e.t === 'scanfail') return seen(e);
  if (active && e.id === active.id) active.event(e);
};
export async function ready() { const w = ask('ready'); host.ready(); await w; }
/** Guarda un archivo donde elija el usuario. `false` si se arrepintió. */
export async function save(name, blob) { const b = new Uint8Array(await blob.arrayBuffer()), w = ask('saved'); let s = ''; for (const x of b) s += String.fromCharCode(x); host.save(name, btoa(s)); return !(await w).cancelled; }

export class Native extends Bluetooth {
  id = 0; crashes = 0; tries = 0; opened = false; live = false; waiting = null; sending = null;
  constructor(address, name) { super(); this.address = address; this.name = name || 'MIDI Bluetooth'; this.system = kept('via') === 'sistema'; }
  static available = () => installed;
  /** El transmisor de la última vez, si hay permiso para usarlo sin preguntar. */
  static remembered() { const x = kept('aparato'); return x ? new Native(x.address, x.name) : null; }
  static allowed = () => host.allowed();
  /** Muestra lo que haya cerca, y lo ya vinculado en Android, hasta que elijas. */
  static async choose(all, box) {
    await ready(); const found = new Map();
    return new Promise((ok, no) => {
      const end = () => { seen = () => {}; host.stopScan(); box.replaceChildren(); box.stop = null; };
      box.stop = () => { end(); no(Object.assign(new Error('Búsqueda cancelada.'), { name: 'NotFoundError' })); };
      const draw = () => { const rows = [...found.values()].filter(x => all || x.midi || /midi/i.test(x.name)).sort((a, b) => b.midi - a.midi || a.name.localeCompare(b.name)); box.replaceChildren(...rows.map(x => { const b = document.createElement('button'); b.textContent = (x.name || 'Sin nombre ' + x.address.slice(-5)) + (x.bonded ? ' (vinculado)' : ''); b.dataset.address = x.address; b.onclick = () => { end(); ok(new Native(x.address, x.name)); }; return b; })); };
      seen = e => { if (e.t === 'scanfail') { end(); return no(new Error(e.text)); } const was = found.get(e.address), x = { ...e, midi: e.midi || !!was?.midi, name: e.name || was?.name || '' }; if (was && was.midi === x.midi && was.name === x.name && was.bonded === x.bonded) return; found.set(e.address, x); draw(); };
      host.scan();
    });
  }
  get alive() { return this.live; }
  event(e) {
    if (e.t === 'packet') { this.packets++; for (const m of this.un.feed(bytes(e.hex))) this.onmessage(m); }
    else if (e.t === 'midi') { this.packets++; for (const b of bytes(e.hex)) { if (b >= 0xF8) continue; if (b === 0xF0) this.raw = []; else if (b >= 0x80 && b !== 0xF7) this.raw = null; if (!this.raw) continue; this.raw.push(b); if (b === 0xF7) { this.onmessage(Uint8Array.from(this.raw)); this.raw = null; } else if (this.raw.length > 600) this.raw = null; } }
    else if (e.t === 'sent') { const s = this.sending; this.sending = null; e.error ? s?.no(new Error(e.error)) : s?.ok(); }
    else if (e.t === 'note') this.notes.push(e.text);
    else if (e.t === 'bond') this.tell?.('Vinculando con el transmisor. Acepta la solicitud de Android una vez y espera.');
    else if (e.t === 'restart') { this.crashes++; this.notes.push('el Bluetooth de Android se reinició'); }
    else if (e.t === 'open') { this.live = true; this.waiting?.ok(); this.waiting = null; }
    else if (e.t === 'fail' || e.t === 'closed') { const was = this.live, w = this.waiting; this.gone(e.text); w?.no(Object.assign(new Error(e.text || 'Se cortó la conexión.'), { fatal: /no es un transmisor/.test(e.text) })); if (was && !w) this.onclose(); }
  }
  gone(text) { this.live = false; this.waiting = null; const s = this.sending; this.sending = null; s?.no(new Error(text || 'Se cortó la conexión.')); }
  /** Primero directo. Si conecta pero no llega nada, pide la escucha otra vez; después prueba por el servicio MIDI de Android, y así alternando. */
  async open() {
    await ready(); const again = this.live && !this.system && !this.renewed; if (again) this.renewed = true; else { if (this.tries++) this.system = !this.system; this.renewed = false; this.gone(); active = this; this.id = ++count; this.un = new Unpacker(); this.raw = null; }
    this.notes.push(again ? 'escucha pedida de nuevo' : this.system ? 'vía MIDI de Android' : 'vía directa');
    await new Promise((ok, no) => { this.waiting = { ok, no }; again ? host.again(this.id) : host.open(this.id, this.address, this.system); });
  }
  /** Ya contestó la pedalera: la próxima vez se entra por la misma vía. */
  proven() { this.tries = 0; this.renewed = false; localStorage.setItem('aparato', JSON.stringify({ address: this.address, name: this.name })); localStorage.setItem('via', JSON.stringify(this.system ? 'sistema' : 'directa')); }
  async send(m) { if (!this.live) throw new Error('Se cortó la conexión.'); await new Promise((ok, no) => { this.sending = { ok, no }; host.send(this.id, this.system ? hex(m) : pack(m).map(hex).join()); }); }
  close() { this.onclose = () => {}; const w = this.waiting; this.gone(); w?.no(new Error('Conexión cancelada.')); if (active === this) { active = null; host.close(); } }
}
