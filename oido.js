// Escucha el parlante con el micrófono para comparar volúmenes. No graba ni guarda audio.
const pause = ms => new Promise(r => setTimeout(r, ms)), db = p => 10 * Math.log10(p + 1e-14), STEP = 100;
export const available = () => !!navigator.mediaDevices?.getUserMedia;
/** Volumen percibido de los tramos en que de verdad se toca; los silencios entre notas no cuentan. */
export function loudness(blocks, noise) { const top = Math.max(...blocks), on = blocks.filter(b => b > noise + 6 && b > top - 20); return db(on.reduce((s, b) => s + 10 ** (b / 10), 0) / Math.max(on.length, 1)); }
export class Ear {
  /** `stopped` avisa si hay que dejar de escuchar; `meter` recibe el nivel para mostrarlo. */
  static async open(stopped, meter) {
    const e = new Ear(), ctx = e.ctx = new AudioContext(); e.stopped = stopped; e.meter = meter;
    try { e.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
    catch (x) { ctx.close(); throw new Error(x.name === 'NotAllowedError' ? 'Chrome no tiene permiso para usar el micrófono. Permítelo en el candado de la dirección, o ajusta el volumen a mano.' : 'No pude abrir el micrófono. Ajusta el volumen a mano.'); }
    await ctx.resume(); const src = ctx.createMediaStreamSource(e.stream), low = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 60 }), ear = new BiquadFilterNode(ctx, { type: 'highshelf', frequency: 1500, gain: 4 }); e.raw = new AnalyserNode(ctx, { fftSize: 4096 }); e.an = new AnalyserNode(ctx, { fftSize: 4096 }); src.connect(e.raw); src.connect(low).connect(ear).connect(e.an); e.data = new Float32Array(4096); await pause(300); return e;
  }
  async block() {
    await pause(STEP); if (this.stopped()) throw new Error('Detenido.'); this.raw.getFloatTimeDomainData(this.data); if (this.data.some(x => Math.abs(x) > .985)) this.clipped = true;
    this.an.getFloatTimeDomainData(this.data); let s = 0; for (const x of this.data) s += x * x; const v = db(s / this.data.length); this.meter(v); return v;
  }
  /** Ruido de la sala, sin tocar. */
  async quiet(ms = 1500) { const b = []; for (let t = 0; t < ms; t += STEP) b.push(await this.block()); this.noise = Math.max(b.sort((x, y) => x - y)[Math.floor(b.length * .7)], -85); }
  async playing(ms = 20000) { let n = 0; for (let t = 0; t < ms; t += STEP) { n = await this.block() > this.noise + 10 ? n + 1 : 0; if (n > 4) return; } throw new Error('No alcanzo a oír la guitarra. Acerca el teléfono al parlante y prueba de nuevo.'); }
  /** Junta unos segundos de guitarra de verdad y devuelve su volumen. */
  async hear(want = 30, ms = 12000) {
    const b = []; this.clipped = false; let on = 0; for (let t = 0; t < ms && on < want; t += STEP) { const v = await this.block(); b.push(v); if (v > this.noise + 6) on++; }
    if (on < want / 2) throw new Error('Dejé de oír la guitarra. Prueba de nuevo sin parar de tocar.'); if (this.clipped) throw new Error('Está muy fuerte para el micrófono. Aleja el teléfono del parlante y prueba de nuevo.'); return loudness(b, this.noise);
  }
  close() { this.stream?.getTracks().forEach(t => t.stop()); this.ctx.close().catch(() => {}); }
}
