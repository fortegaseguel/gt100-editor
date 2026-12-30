// La conversación con la GT-100, sin computador: leer, probar en el patch temporal y guardar (WRITE).
const ASK = 0x11, SET = 0x12; export const TEMP = [0x60, 0];
/** Únicos ajustes generales que la app puede cambiar: si cada pedal obedece al preset. [página, dirección, valor para que obedezca] */
export const FEET = { acc: [0, 0x42, 0], sw: [0, 0x44, 0], c1: [0, 0x45, 0], c2: [0, 0x46, 0], loop: [1, 0x01, 0] };
const ofFeet = (address, data) => address[0] === 0 && address[1] === 0 && data.length === 1 && data[0] <= 1 && Object.values(FEET).some(([p, a]) => p === address[2] && a === address[3]);
const wait = ms => new Promise(r => setTimeout(r, ms));
export const base = slot => [(slot < 200 ? 0x10 : 0x20) + Math.floor(slot % 200 / 128), slot % 200 % 128];
export const place = i => `${i < 200 ? 'U' : 'P'}${String(Math.floor(i % 200 / 4) + 1).padStart(2, '0')}-${i % 4 + 1}`;
export function sysex(command, address, data) { const body = [...address, ...data], sum = body.reduce((a, b) => a + b, 0); return Uint8Array.from([0xF0, 0x41, 0x7F, 0, 0, 0x60, command, ...body, (128 - sum % 128) % 128, 0xF7]); }
export function parse(m) { if (m.length < 14 || m[0] !== 0xF0 || m[1] !== 0x41 || m[3] || m[4] || m[5] !== 0x60 || m[6] !== SET) return null; const body = m.slice(7, -1); return body.reduce((a, b) => a + b, 0) % 128 ? null : { address: [...m.slice(7, 11)], data: m.slice(11, -2) }; }

/** Lo que la tabla de parámetros exige a los mensajes. */
export class Layout {
  constructor(params) {
    this.params = params; this.known = new Set(); this.glued = new Set(); for (const p of params) for (let i = 0; i < p.size; i++) { this.known.add(p.a + i); if (i) this.glued.add(p.a + i); }
    for (let i = 1; i < 20; i++) this.glued.add(0x720 + i);          // la cadena va siempre en un solo mensaje
  }
  missing(mem) { return [...this.known].filter(a => !(a in mem)).length; }
  messages(mem, where, size = 128) {
    const out = []; let last = null;
    for (const k of Object.keys(mem).map(Number).sort((a, b) => a - b)) { const joined = last && k === last.k + last.d.length && k & 127; if (joined && (last.d.length < size || this.glued.has(k))) last.d.push(mem[k]); else out.push(last = { k, d: [mem[k]] }); }
    // Un tramo no puede empezar a mitad de un valor doble ni de la cadena.
    return out.map(x => ({ address: [...where, x.k >> 8, x.k & 127], data: x.d }));
  }
}
export function checkChain(mem) {
  const c = Array.from({ length: 20 }, (_, i) => mem[0x720 + i]); if ([...c].sort((a, b) => a - b).some((x, i) => x !== i)) throw new Error('La cadena debe tener cada bloque una sola vez.');
  if (!(c.indexOf(17) < c.indexOf(18) && c.indexOf(18) < c.indexOf(19))) throw new Error('El orden debe ser: división, canal A, canal B, mezcla.');
}
export const diff = (a, b) => Object.keys(a).map(Number).filter(k => a[k] !== b[k]);
const nameOf = m => Array.from({ length: 16 }, (_, i) => String.fromCharCode(m[i] ?? 32)).join('');

export class Pedal {
  constructor(params) { this.layout = new Layout(params); this.link = null; this.inbox = []; this.size = 128; this.queue = Promise.resolve(); this.before = null; this.current = ''; this.sound = ''; this.onclose = () => {}; this.heard = 0; }
  attach(link) { this.detach(); this.link = link; this.trusted = false; this.size = 128; this.before = null; link.onmessage = m => { this.heard++; this.inbox.push(m); this.bell?.(); }; link.onclose = () => { this.link = null; this.bell?.(); this.onclose(link); }; }
  /** Suelta el puente sin cortarlo. */
  release() { this.link = null; }
  detach() { const l = this.link; this.link = null; l?.close(); }
  /** Un pedido a la vez: las respuestas no se mezclan. */
  talk(work) { const run = this.queue.then(() => { if (!this.link) throw new Error('Sin conexión con la pedalera. Pulsa Conectar.'); return work(); }); this.queue = run.catch(() => {}); return run; }

  /** Envía un controlador (CC) por el canal en que escucha la GT-100 (SYSTEM: MIDI SETTING: RX CHANNEL, que solo se lee). */
  control(n, v) { return this.talk(async () => { if (this.rx == null) { const r = await this.ask([0, 2, 0, 0], 1); this.rx = r?.[0] ?? 0; } if (!this.link) throw new Error('Se cortó la conexión con la pedalera.'); await this.link.send([0xB0 | this.rx & 15, n & 127, v & 127]); }); }
  /** Cambia el preset que suena, como al pisar en la pedalera: banco (CC0 = posición / 100, CC32 = 0) y Program Change (posición % 100).
   *  Es la misma numeración que la GT-100 envía al cambiar de preset. No escribe nada en su memoria. */
  select(slot) { return this.talk(async () => { if (this.rx == null) { const r = await this.ask([0, 2, 0, 0], 1); this.rx = r?.[0] ?? 0; } if (!this.link) throw new Error('Se cortó la conexión con la pedalera.'); const ch = this.rx & 15; await this.link.send([0xB0 | ch, 0, Math.floor(slot / 100)]); await this.link.send([0xB0 | ch, 32, 0]); await this.link.send([0xC0 | ch, slot % 100]); }); }
  async emit(command, address, data) {
    const slot = address[0] * 256 + address[1]; if (command !== ASK && !(command === SET && (slot === 0x6000 || (slot >= 0x1000 && slot <= 0x1147) || ofFeet(address, data)))) throw new Error('Escritura bloqueada: solo se permite el patch temporal, los patches U y el modo de los pedales.');
    if (!this.link) throw new Error('Se cortó la conexión con la pedalera.'); await this.link.send(sysex(command, address, data));
  }
  async next(ms) { const end = performance.now() + ms; while (!this.inbox.length) { const left = end - performance.now(); if (left <= 0 || !this.link) return null; await new Promise(r => { const t = setTimeout(r, left); this.bell = () => { clearTimeout(t); r(); }; }); this.bell = null; } return parse(this.inbox.shift()) || {}; }
  async ask(address, size, tries = 2) {
    for (let n = 0; n < tries; n++) {
      this.inbox = []; await this.emit(ASK, address, [0, 0, size >> 7, size & 127]); const got = {}; let end = performance.now() + 1200, any = false;
      while (performance.now() < end) { const m = await this.next(end - performance.now()); if (!m) break; if (!m.address || m.address.some((x, i) => i < 3 && x !== address[i])) continue; m.data.forEach((x, i) => got[m.address[3] + i] = x); any = true; end = performance.now() + 160; if (Object.keys(got).length >= size) break; }
      if (any) return got; if (!this.link) break;
    }
    return null;
  }
  async page(where, page) {
    for (let first = true; ; first = false) {
      const size = this.size, got = {}; let ok = true;
      for (let o = 0; o < 128 && ok; o += size) { if (![...Array(size).keys()].some(i => this.layout.known.has(page * 256 + o + i))) continue; const r = await this.ask([...where, page, o], size); if (r) Object.assign(got, r); else ok = false; }
      if (ok) return got; if (!this.link) throw new Error('Se cortó la conexión con la pedalera.');
      if (size <= 32) throw new Error(this.heard ? 'La pedalera no entregó el patch completo. Acércate y repite.' : 'La pedalera no responde. Revisa que el transmisor esté conectado a su MIDI IN y a su MIDI OUT.');
      this.size = size / 2;       // algunos transmisores cortan los mensajes largos
    }
  }
  async _read(where = TEMP, say = () => {}) {
    for (let n = 0; n < 2; n++) { const mem = {}; for (let p = 0; p < 17; p++) { say(p / 17); const g = await this.page(where, p); for (const k in g) mem[p * 256 + +k] = g[k]; } if (!this.layout.missing(mem)) { checkChain(mem); return mem; } }
    throw new Error('La pedalera no entregó el patch completo. Repite.');
  }
  read(where, say) { return this.talk(() => this._read(where, say)); }
  async poll() { return this.talk(async () => { const a = await this.ask([...TEMP, 0, 0], 16), b = a && await this.ask([...TEMP, 6, 0x40], 2); if (!a) return false; this.current = nameOf(a); if (b) this.sound = b[0x40] ? 'A + B' : b[0x41] ? 'B' : 'A'; return true; }); }

  /** Lee unos pocos interruptores y, al final, el nombre: así se sabe si eran de este preset. */
  look(keys) { return this.talk(async () => { const out = {}; for (const k of keys) { const g = await this.ask([...TEMP, k >> 8, k & 255], 1, 1); if (g?.[k & 255] === undefined) return null; out[k] = g[k & 255]; } const a = await this.ask([...TEMP, 0, 0], 16, 1); if (!a || Object.keys(a).length < 16) return null; this.current = nameOf(a); return out; }); }

  async _feet() {
    const a = await this.ask([0, 0, 0, 0x40], 8), b = await this.ask([0, 0, 1, 0], 2), f = await this.ask([0, 0, 2, 0x60], 1); if (!a || !b) throw new Error('La pedalera no entregó el modo de los pedales.');
    const out = { fixed: f?.[0x60] ?? null }; for (const k in FEET) { const [p, at, ok] = FEET[k], v = (p ? b : a)[at]; out[k] = v === undefined ? null : v === ok; } return out;
  }
  /** ¿Cada pedal hace lo que dice el preset, o una función fija para todos? */
  feet() { return this.talk(() => this._feet()); }
  obey(foot, on) { return this.talk(async () => { const [p, at, ok] = FEET[foot]; await this.emit(SET, [0, 0, p, at], [on ? ok : 1 - ok]); await wait(150); const now = await this._feet(); if (now[foot] !== on) throw new Error('La pedalera no aplicó el cambio. Hazlo en ella, con el botón SYSTEM.'); return now; }); }

  // Lo no documentado solo se compara si la pedalera lo entregó.
  differ(mem, now) { return diff(mem, now).filter(k => k in now || this.layout.known.has(k)); }
  async _send(mem, where, slow = 0) { for (const m of this.layout.messages(mem, where, this.size)) { await this.emit(SET, m.address, m.data); await wait(slow || (m.data.length > 32 ? 50 : 12)); } }
  /** Envía, vuelve a leer y reintenta una vez lo que no quedó. Devuelve las direcciones que siguen distintas. */
  async _put(mem, where, now) {
    await this._send(mem, where); await wait(150); let left = this.differ(mem, await this._read(where)); if (!left.length) return left;
    const size = this.size; this.size = Math.max(32, size / 2); await this._send(mem, where); await wait(150); left = this.differ(mem, await this._read(where)); if (left.length) this.size = size; return left;
  }
  test(mem) { return this.talk(() => this._test(mem)); }
  async _test(mem) { const now = await this._read(), old = this.before || now; this.before = old; const d = this.differ(mem, now); if (d.length) { const left = await this._put(mem, TEMP); if (left.length > 8) throw new Error(`La pedalera no aceptó ${left.length} ajustes. Vuelve a probar.`); } this.current = nameOf(mem); return d.length; }
  undoTest() { return this.talk(async () => { if (!this.before) throw new Error('No hay nada que devolver: no has cargado pruebas.'); const old = this.before; await this._test(old); this.before = null; return old; }); }
  tweak(mem, keys) { return this.talk(async () => { const all = new Set(keys); if (keys.some(k => k >= 0x720 && k < 0x734)) for (let i = 0; i < 20; i++) all.add(0x720 + i); for (const p of this.layout.params) if (p.size === 2 && (all.has(p.a) || all.has(p.a + 1))) { all.add(p.a); all.add(p.a + 1); } const part = {}; for (const k of all) part[k] = mem[k]; await this._send(part, TEMP);
    if (this.trusted && keys.length <= 8) return;       // mover una perilla no; el primer cambio de cada conexión y los de varios parámetros se comprueban leyendo
    // Si mientras tanto cambiaron de preset en la pedalera, lo que falta ya no es de este preset: no se reenvía (antes caía en el preset nuevo).
    const was = this.current, pages = [...new Set([...all].map(k => k >> 8))]; let moved = false;
    const left = async () => { await wait(150); const now = {}; for (const p of pages) { const g = await this.page(TEMP, p); for (const k in g) now[p * 256 + +k] = g[k]; } const head = pages.includes(0) ? now : await this.ask([...TEMP, 0, 0], 16), name = head && nameOf(head); if (name && name !== nameOf(mem) && name !== was) { moved = true; this.current = name; return []; } return Object.keys(part).map(Number).filter(k => now[k] !== part[k] && (k in now || this.layout.known.has(k))); };
    let n = (await left()).length; for (const slow of [60, 150]) if (n) { this.size = 32; await this._send(part, TEMP, slow); n = (await left()).length; }       // más cortos y más espaciados
    if (moved) return; if (n) throw new Error(`La GT-100 no aplicó ${n} de los cambios. Acerca el teléfono o revisa el cable entre el transmisor y su MIDI IN.`); this.trusted = true; }); }
  write(slot, mem, expected, backup) {
    return this.talk(async () => {
      if (!(slot >= 0 && slot < 200)) throw new Error('Las posiciones P son de fábrica y no se pueden modificar. Elige una U.'); if (this.layout.missing(mem)) throw new Error('El preset está incompleto.'); checkChain(mem);
      const old = await this._read(base(slot)); if (nameOf(old).trimEnd() !== expected.trimEnd()) { const e = new Error(`${place(slot)} ahora contiene "${nameOf(old).trim()}". Revisa y confirma de nuevo.`); e.page = old; throw e; }
      backup(old); let left; try { left = await this._put(mem, base(slot)); } catch (e) { throw new Error(`${e.message} El guardado pudo quedar a medias: el contenido anterior está en Respaldos.`); }
      if (left.length) throw new Error(`La pedalera no guardó ${left.length} ajustes en ${place(slot)}. El contenido anterior está en Respaldos.`); return old;
    });
  }
}
