// MIDI por Bluetooth (o por el USB del equipo) desde el navegador. Envía y arma mensajes SysEx completos.
const SERVICE = '03b80e5a-ede8-4b33-a751-6ce34ec4c700', DATA = '7772e5db-3868-4112-a1a9-f2669d106bf3';
const wait = ms => new Promise(r => setTimeout(r, ms));
const limit = (p, ms, what) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error(what + ' tardó demasiado')), ms); })]).finally(() => clearTimeout(t)); };
export const PACKET = 20;      // lo que cabe en cualquier conexión Bluetooth LE

/** Divide un SysEx en paquetes del estándar MIDI por Bluetooth. */
export function pack(m, size = PACKET, now = Date.now()) {
  const t = now & 8191, head = 0x80 | t >> 7, low = 0x80 | t & 127, out = []; let p = [head, low];
  for (const b of m) { if (b === 0xF7) { if (p.length + 2 > size) { out.push(p); p = [head]; } p.push(low, b); } else { if (p.length >= size) { out.push(p); p = [head]; } p.push(b); } }
  out.push(p); return out.map(x => Uint8Array.from(x));
}
/** Rearma los SysEx que llegan partidos en paquetes. Ignora notas, controladores y reloj. */
export class Unpacker {
  buffer = null;
  feed(d) {
    const done = []; let i = 1;
    while (i < d.length) {
      const b = d[i], next = d[i + 1];
      if (b < 0x80) { if (this.buffer) this.buffer.push(b); i++; continue; }
      // Un byte alto es una marca de tiempo si le sigue otro byte alto. Algunos equipos la omiten antes del final.
      let s = b; if (next >= 0x80) { s = next; i += 2; } else if (b === 0xF7 && this.buffer) i++; else { i++; if (!this.buffer) while (i < d.length && d[i] < 0x80) i++; continue; }
      if (s === 0xF0) this.buffer = [0xF0]; else if (s === 0xF7) { if (this.buffer) done.push(Uint8Array.from([...this.buffer, 0xF7])); this.buffer = null; } else if (s < 0xF8) { this.buffer = null; while (i < d.length && d[i] < 0x80) i++; }
    }
    if (this.buffer?.length > 600) this.buffer = null; return done;
  }
}

/** Puente común: `onmessage` recibe cada SysEx; `onclose`, el corte de la conexión. */
export class Bluetooth {
  onmessage = () => {}; onclose = () => {}; kind = 'Bluetooth'; packets = 0; notes = [];
  static available = () => !!navigator.bluetooth;
  /** `all`: muestra todo lo que haya cerca, por si el transmisor no se anuncia como MIDI. */
  static async choose(all = false, name = '') { return Bluetooth.from(await navigator.bluetooth.requestDevice(all ? { acceptAllDevices: true, optionalServices: [SERVICE] } : { filters: [{ services: [SERVICE] }, ...(name ? [{ name }] : [])], optionalServices: [SERVICE] })); }
  /** Un aparato recordado solo se puede conectar después de oírlo cerca. */
  static async near(d, ms = 12000) { if (!d.watchAdvertisements) return; const stop = new AbortController(); try { await limit(new Promise((ok, no) => { d.addEventListener('advertisementreceived', ok, { once: true }); d.watchAdvertisements({ signal: stop.signal }).catch(no); }), ms, 'La búsqueda'); } catch {} finally { stop.abort(); } }
  static from(device) { const t = new Bluetooth(); t.device = device; t.name = t.device.name || 'MIDI Bluetooth'; t.device.addEventListener('gattserverdisconnected', () => t.onclose()); return t; }
  get alive() { return this.device.gatt.connected === true; }
  /** Si algo falla no corta la conexión: cortar a mitad de la vinculación la cancela. */
  async open() {
    // Volver a abrir sin cortar: se apaga la escucha para pedirla de nuevo, ahora quizá ya vinculado.
    if (this.alive) { this.notes.push('escucha pedida de nuevo'); try { await limit(Promise.resolve(this.c?.stopNotifications?.()), 3000, 'Apagar la escucha'); } catch {} }
    const note = x => { this.notes.push(x); }, gatt = await limit(this.device.gatt.connect(), 20000, 'La conexión');
    let s; try { s = await limit(gatt.getPrimaryService(SERVICE), 20000, 'El servicio MIDI'); } catch (e) { if (e.name === 'NotFoundError' && !/midi/i.test(this.name)) { gatt.disconnect(); throw Object.assign(new Error('Ese aparato no es un transmisor MIDI. Elige el MidiPortA.'), { fatal: true }); } throw e; }
    const c = await limit(s.getCharacteristic(DATA), 20000, 'El canal MIDI'), u = new Unpacker(); this.old?.(); this.c = c;
    const hear = e => { const v = e.target.value; if (!v.byteLength) return; this.packets++; for (const m of u.feed(new Uint8Array(v.buffer, v.byteOffset, v.byteLength))) this.onmessage(m); };
    c.addEventListener('characteristicvaluechanged', hear); this.old = () => c.removeEventListener('characteristicvaluechanged', hear);
    // El estándar pide leer al conectar. Si el transmisor exige vincularse, Android lo pregunta aquí y no a mitad de un mensaje.
    if (c.properties.read) try { await limit(c.readValue(), 35000, 'La vinculación'); } catch (e) { note('lectura: ' + e.message); }
    await limit(c.startNotifications(), 35000, 'La escucha');
  }
  async send(m) {
    for (const p of pack(m)) {
      const start = performance.now(); if (this.c.properties.writeWithoutResponse) await this.c.writeValueWithoutResponse(p); else await this.c.writeValueWithResponse(p);
      // El cable MIDI lleva 3125 bytes por segundo: no hay que llenar la memoria del transmisor.
      const left = p.length * .36 - (performance.now() - start); if (left > 0) await wait(left);
    }
  }
  close() { this.onclose = () => {}; this.device.gatt.disconnect(); }
}
/** Puertos MIDI que ve el propio equipo: la GT-100 por cable u otra interfaz. */
export class Ports {
  onmessage = () => {}; onclose = () => {}; kind = 'MIDI del equipo';
  static available = () => !!navigator.requestMIDIAccess;
  static async list() { const a = await navigator.requestMIDIAccess({ sysex: true }), ins = [...a.inputs.values()], found = [...a.outputs.values()].map(o => ({ out: o, in: ins.find(i => i.name === o.name) || ins.find(i => i.manufacturer === o.manufacturer), access: a })); return found.filter(x => x.in && !/through/i.test(x.out.name)).sort((x, y) => /GT/i.test(y.out.name) - /GT/i.test(x.out.name)); }
  static async use(x) {
    const t = new Ports(); t.name = x.out.name; t.x = x; await t.open(); let buffer = [];
    x.in.onmidimessage = e => { for (const b of e.data) { if (b >= 0xF8) continue; if (b === 0xF0) buffer = []; buffer.push(b); if (b === 0xF7) { if (buffer[0] === 0xF0) t.onmessage(Uint8Array.from(buffer)); buffer = []; } } };
    x.access.onstatechange = e => { if (e.port.id === x.out.id && e.port.state === 'disconnected') t.onclose(); }; return t;
  }
  async open() { await this.x.out.open(); await this.x.in.open(); }
  async send(m) { this.x.out.send(m); await wait(m.length * .33); }
  close() { this.onclose = () => {}; this.x.in.close(); this.x.out.close(); }
}
