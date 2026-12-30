// GT-100 simulada: responde como la real, para conocer la app o probarla sin escribir en nada.
import { fromHex } from './nucleo.js';
import { sysex } from './pedal.js';
const SPAN = { 5: [1, 128], 9: [16, 128], 10: [16, 128], 16: [16, 60] };
export class Demo {
  onmessage = () => {}; onclose = () => {}; kind = 'Simulación'; name = 'la pedalera simulada'; writes = []; limit = 999; drop = null;
  constructor(T) { this.T = T; this.slots = {}; this.system = { 0x40: 0, 0x41: 0, 0x42: 1, 0x43: 0, 0x44: 0, 0x45: 0, 0x46: 0, 0x47: 0, 0x100: 0, 0x101: 1, 0x260: 24 }; this.temp = this.make(0); }
  make(i) {
    const m = {}, blank = fromHex(this.T.blank); for (let p = 0; p < 17; p++) { const [a, b] = SPAN[p] || [0, 128]; for (let k = a; k < b; k++) m[p * 256 + k] = blank[p * 256 + k] ?? 0; }
    const [name, type, on] = [['CLEAN TWIN', 9, 0x600], ['CRUNCH AC', 13, 0x30], ['PLEXI', 18, 0x560], ['SOLO 5150', 24, 0x30]][i % 4]; for (let k = 0; k < 16; k++) m[k] = name.charCodeAt(k) || 32; m[0x51] = type; m[on] = 1; m[0x52] = i % 100; m[0x53] = 40 + Math.floor(i / 100); return m;
  }
  mem([a, b]) { if (a === 0x60) return this.temp; if (a === 0 && b === 0) return this.system; const i = (a & 15) * 128 + b, k = a * 128 + b; return (a >> 4 === 1 || a >> 4 === 2) && i < 200 ? this.slots[k] ??= this.make(i) : null; }
  async send(m) {
    if (m[0] !== 0xF0) { (this.controls ??= []).push([...m]); const t = m[0] & 0xF0;     // controladores (CC) y cambio de preset
      if (t === 0xB0 && m[1] === 0) this.bank = m[2]; if (t === 0xC0) { const i = (this.bank ?? 0) * 100 + m[1], src = this.mem([(i < 200 ? 0x10 : 0x20) + Math.floor(i % 200 / 128), i % 200 % 128]); if (src) { this.temp = { ...src }; this.pc = i; } } return; }
    const where = [m[7], m[8]], page = m[9], lo = m[10], mem = this.mem(where); if (m.length > this.limit || !mem) return;
    if (m[6] === 0x12) { if (where[0] >> 4 === 2) throw new Error('posición de fábrica'); if (page === 7 && lo > 0x20 && lo < 0x34) throw new Error('cadena partida'); this.writes.push(where.join()); m.slice(11, -2).forEach((v, i) => { if (page * 256 + lo + i !== this.drop) mem[page * 256 + lo + i] = v; }); return; }
    const n = m[13] * 128 + m[14], keys = []; for (let i = lo; i < Math.min(128, lo + n); i++) if (page * 256 + i in mem) keys.push(i); if (!keys.length) return;
    const r = sysex(0x12, [...where, page, keys[0]], keys.map(i => mem[page * 256 + i])); r[2] = 0; if (r.length <= this.limit) setTimeout(() => this.onmessage(r), 3);
  }
  close() {}
}
