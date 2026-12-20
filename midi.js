// MIDI por Bluetooth (o por el USB del equipo) desde el navegador. Envía y arma mensajes SysEx completos.
const SERVICE = '03b80e5a-ede8-4b33-a751-6ce34ec4c700', DATA = '7772e5db-3868-4112-a1a9-f2669d106bf3';
const wait = ms => new Promise(r => setTimeout(r, ms));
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
  onmessage = () => {}; onclose = () => {}; kind = 'Bluetooth';
  static available = () => !!navigator.bluetooth;
  /** `all`: muestra todo lo que haya cerca, por si el transmisor no se anuncia como MIDI. */
  static async choose(all = false) { const t = new Bluetooth(); t.device = await navigator.bluetooth.requestDevice(all ? { acceptAllDevices: true, optionalServices: [SERVICE] } : { filters: [{ services: [SERVICE] }] }); t.name = t.device.name || 'MIDI Bluetooth'; t.device.addEventListener('gattserverdisconnected', () => t.onclose()); await t.open(); return t; }
  async open() {
    const gatt = await this.device.gatt.connect(), s = await gatt.getPrimaryService(SERVICE).catch(e => { gatt.disconnect?.(); throw e.name === 'NotFoundError' ? new Error('Ese aparato no es un transmisor MIDI. Elige el MidiPortA.') : e; }), c = await s.getCharacteristic(DATA), u = new Unpacker(); this.old?.(); this.c = c;
    const hear = e => { const v = e.target.value; for (const m of u.feed(new Uint8Array(v.buffer, v.byteOffset, v.byteLength))) this.onmessage(m); };
    c.addEventListener('characteristicvaluechanged', hear); this.old = () => c.removeEventListener('characteristicvaluechanged', hear); await c.startNotifications();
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
