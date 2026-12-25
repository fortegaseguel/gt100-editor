// Busca los ajustes de la GT-100 más parecidos a una captura. Es el mismo cálculo de tonematch.py y calibration.py, para el teléfono.
let D, B, N, WEIGHT, SETS, NOON;
/** `data`: amplis, gabinetes y tablas que arma tools/armar_app.py desde gt100.py. */
export function setup(data) { D = data; B = data.bands; N = B.length; D.amp = Object.fromEntries(D.amps.map(a => [a.name, a])); listen(); SETS = []; for (const b of KNOBS) for (const m of KNOBS) for (const t of KNOBS) for (const p of [0, 25, 50, 75, 100]) SETS.push([b, m, t, p]); NOON = SETS.findIndex(s => s.every(x => x === 50)); }
const KNOBS = [10, 30, 50, 70, 90], GUITAR_DBU = -12, PLAY = -24, FAMILY = 2.5, BRAND = 1.5, OTHER_CAB = 1.5, UNKNOWN = .5, IDLE = .08, OFFSETS = [-9, -6, -3, 0, 3, 6], EQ_LIMIT = 6;
export const ZONES = [['Graves', 70, 250], ['Medios graves', 250, 800], ['Medios agudos', 800, 2500], ['Agudos', 2500, 8000]];
const even = x => { const r = Math.round(x); return Math.abs(x % 1) === .5 && r % 2 ? r - 1 : r; }, clip = (x, a, b) => Math.min(b, Math.max(a, x)), db10 = x => 10 * Math.log10(x), db20 = x => 20 * Math.log10(x);
const map = f => B.map(f), add = (...c) => c[0].map((v, i) => c.reduce((s, x) => s + x[i], 0)), sub = (a, b) => a.map((v, i) => v - b[i]), avg = c => c.reduce((s, v) => s + v, 0) / c.length, zero = () => Array(N).fill(0);
const interp = (x, xs, ys) => { if (x <= xs[0]) return ys[0]; for (let i = 1; i < xs.length; i++) if (x <= xs[i]) return ys[i - 1] + (ys[i] - ys[i - 1]) * (x - xs[i - 1]) / (xs[i] - xs[i - 1]); return ys.at(-1); };
const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// ---- cuánto pesa cada banda
export function listen(curve = null) { let w = Array(N).fill(1); if (curve) { const c = curve.map((v, i) => v + db10(B[i])), top = Math.max(...c); w = c.map(v => clip(1 + (v - top) / 40, .2, 1)); } const s = w.reduce((a, b) => a + b); WEIGHT = w.map(v => v / s); }
export const mean = (c, a = 0, b = N) => { let s = 0, w = 0; for (let i = a; i < b; i++) { s += c[i] * WEIGHT[i]; w += WEIGHT[i]; } return s / w; };
const center = c => { const m = mean(c); return c.map(v => v - m); };
const spread = d => { const m = mean(d); return Math.sqrt(mean(d.map(v => (v - m) ** 2))); };

// ---- curvas de la GT-100
const bell = (fc, g, o) => map(f => g * Math.exp(-.5 * (Math.log2(f / fc) / o) ** 2)), shelf = (fc, g, high = true) => map(f => g / (1 + ((high ? fc / f : f / fc) ** 2)));
function toneStack(kind, bass, middle, treble) {
  const [R1, R2, R3, R4, C1, C2, C3] = D.stacks[kind], t = treble / 100, m = middle / 100, l = (10 ** (2 * bass / 100) - 1) / 99;
  const b1 = t * C1 * R1 + m * C3 * R3 + l * (C1 * R2 + C2 * R2) + (C1 * R3 + C2 * R3);
  const b2 = t * (C1 * C2 * R1 * R4 + C1 * C3 * R1 * R4) - m * m * (C1 * C3 * R3 ** 2 + C2 * C3 * R3 ** 2) + m * (C1 * C3 * R1 * R3 + C1 * C3 * R3 ** 2 + C2 * C3 * R3 ** 2) + l * (C1 * C2 * R1 * R2 + C1 * C2 * R2 * R4 + C1 * C3 * R2 * R4) + l * m * (C1 * C3 * R2 * R3 + C2 * C3 * R2 * R3) + (C1 * C2 * R1 * R3 + C1 * C2 * R3 * R4 + C1 * C3 * R3 * R4);
  const c = C1 * C2 * C3, b3 = l * m * c * (R1 * R2 * R3 + R2 * R3 * R4) - m * m * c * (R1 * R3 ** 2 + R3 ** 2 * R4) + m * c * (R1 * R3 ** 2 + R3 ** 2 * R4) + t * c * R1 * R3 * R4 - t * m * c * R1 * R3 * R4 + t * l * c * R1 * R2 * R4;
  const a1 = C1 * R1 + C1 * R3 + C2 * R3 + C2 * R4 + C3 * R4 + m * C3 * R3 + l * (C1 * R2 + C2 * R2);
  const a2 = m * (C1 * C3 * R1 * R3 - C2 * C3 * R3 * R4 + C1 * C3 * R3 ** 2 + C2 * C3 * R3 ** 2) + l * m * (C1 * C3 * R2 * R3 + C2 * C3 * R2 * R3) - m * m * (C1 * C3 * R3 ** 2 + C2 * C3 * R3 ** 2) + l * (C1 * C2 * R2 * R4 + C1 * C2 * R1 * R2 + C1 * C3 * R2 * R4 + C2 * C3 * R2 * R4) + (C1 * C2 * R1 * R4 + C1 * C3 * R1 * R4 + C1 * C2 * R3 * R4 + C1 * C2 * R1 * R3 + C1 * C3 * R3 * R4 + C2 * C3 * R3 * R4);
  const a3 = l * m * c * (R1 * R2 * R3 + R2 * R3 * R4) - m * m * c * (R1 * R3 ** 2 + R3 ** 2 * R4) + m * c * (R3 ** 2 * R4 + R1 * R3 ** 2 - R1 * R3 * R4) + l * c * R1 * R2 * R4 + c * R1 * R3 * R4;
  return map(f => { const w = 2 * Math.PI * f, h = Math.hypot(-b2 * w * w, b1 * w - b3 * w ** 3) / Math.hypot(1 - a2 * w * w, a1 * w - a3 * w ** 3); return db20(h + 1e-9); });
}
function speakerCurve(sp) { const [lo, res, pf, pg, hi] = D.speakers[sp], c = map(f => -db10(1 + (lo / f) ** 4) - db10(1 + (f / hi) ** 16)); return add(c, bell(lo * 1.5, res, .5), bell(pf, pg, .7), bell(450, -2, .8)); }
function micCurve(mic, on, cm) {
  const y = { DYN57: () => add(bell(5500, 5, .7), shelf(120, -4, false)), DYN421: () => add(bell(4500, 3, 1), bell(180, 1.5, .8)), CND451: () => add(shelf(6000, 5), shelf(120, -2, false)), CND87: () => add(shelf(8000, 2), bell(200, .5, 1)), FLAT: zero }[mic]();
  return add(y, shelf(160, on && mic !== 'FLAT' ? (mic.startsWith('DYN') ? 4 : 3) : 0, false), shelf(3000, -.7 * cm));
}
const presence = v => shelf(2800, 8 * v / 100), peaking = (fc, q, g) => { const A = 10 ** (g / 40); return map(f => { const w = f / fc; return db10(((1 - w * w) ** 2 + (A * w / q) ** 2) / ((1 - w * w) ** 2 + (w / (A * q)) ** 2)); }); };
const eqCurve = e => add(shelf(100, e.low, false), shelf(4000, e.high), peaking(e.lm_f, e.lm_q, e.lm_g), peaking(e.hm_f, e.hm_q, e.hm_g));
const toneDelta = (s, b, m, t, p) => sub(add(toneStack(s, b, m, t), presence(p)), add(toneStack(s, 50, 50, 50), presence(50)));
const voiceOf = amp => amp.voice.reduce((s, v) => add(s, bell(...v)), zero()), speakers = () => Object.keys(D.speakers);

// ---- lo medido en la pedalera, si se cargó un perfil
const slug = t => t.toLowerCase().replaceAll('+', 'y').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
export class Profile {
  constructor(samples) { this.s = samples; this.known = {}; }
  curve(id) { return this.s[id]?.curve ?? null; }
  diff(a, b) { const x = this.curve(a), y = this.curve(b); return x && y ? sub(x, y) : null; }
  amp(name) { if (!(name in this.known)) this.known[name] = this.build(name); return this.known[name]; }
  build(name) {
    const k = slug(name), low = this.curve(k + '_base'), cab = this.curve(k + '_cab'), simple = !low; if (simple && !cab) return null;
    const amp = D.amp[name], drive = this.drive(amp, this.s[simple ? k + '_cab' : k + '_base'], this.s[k + '_medio'], this.s[k + '_gain']); let stack = amp.stack; const tone = this.diff(k + '_tono', k + '_base'), high = this.curve(k + '_gain');
    if (tone) { const std = c => { const m = avg(c); return Math.sqrt(avg(c.map(v => (v - m) ** 2))); }; let best = 1 / 0; for (const s in D.stacks) { const e = std(sub(tone, toneDelta(s, 80, 20, 80, 80))); if (e < best) { best = e; stack = s; } } }
    if (simple) return { drive, stack, cab: zero(), withCab: true, voice: (g, has) => has ? cab : high };
    const v = [[20, low], [60, this.curve(k + '_medio')], [100, high]].filter(x => x[1]), g = v.map(x => x[0]); return { drive, stack, cab: cab && sub(cab, low), withCab: false, voice: gain => map((_, i) => interp(gain, g, v.map(x => x[1][i]))) };
  }
  drive(amp, base, mid, high) {
    if (!base || !high || base.knee == null || high.knee == null) return null; let a = base.play_db - base.knee, b = high.play_db - high.knee, slope = (amp.drive[1] - amp.drive[0]) / 120;
    const never = base.knee >= base.levels.at(-1) - .01, always = high.knee <= high.levels[2] + .01; if (never) a = b - 80 * slope; else if (always) b = a + 80 * slope; else slope = Math.max((b - a) / 80, .02);
    const p = [[0, a - 20 * slope], [20, a], [100, b], [120, b + 20 * slope]]; if (mid && mid.knee != null && !never && !always) p.splice(2, 0, [60, clip(mid.play_db - mid.knee, a, Math.max(a, b))]); return p;
  }
  micDelta(mic, on, cm) {
    const ref = 'cab_' + slug('4x12"'), model = (...a) => sub(micCurve(...a), micCurve('DYN57', true, 0)), pick = (id, f) => this.diff(id, ref) ?? f(); let out = mic === 'DYN57' ? zero() : pick('mic_' + mic.toLowerCase(), () => model(mic, true, 0));
    if (!on) out = add(out, pick('mic_off', () => model('DYN57', false, 0))); const p5 = pick('mic_pos5', () => model('DYN57', true, 5)), p10 = pick('mic_pos10', () => model('DYN57', true, 10)); return out.map((v, i) => v + (cm <= 5 ? p5[i] * cm / 5 : p5[i] + (p10[i] - p5[i]) * (cm - 5) / 5));
  }
  micKnown(mic, on, cm) { const need = [...(mic === 'DYN57' ? [] : ['mic_' + mic.toLowerCase()]), ...(on ? [] : ['mic_off']), ...(cm > 0 ? ['mic_pos5'] : []), ...(cm > 5 ? ['mic_pos10'] : [])]; return !need.length || [...need, 'cab_' + slug('4x12"')].every(i => i in this.s); }
  speaker(sp) { const d = this.diff('cab_' + slug(sp), 'cab_off'); return d ? [d, true] : [add(speakerCurve(sp), micCurve('DYN57', true, 0)), false]; }
  bank(name) {
    const m = this.amp(name), bases = [...(m?.cab ? [['ORIGINAL', [m.cab, true]]] : []), ...(m?.withCab ? [] : speakers().map(s => [s, this.speaker(s)]))];
    this.deltas ??= D.mics.flatMap(mic => [true, false].flatMap(on => [0, 2, 4, 6, 8, 10].map(cm => [mic, on, cm]))).map(k => [k, this.micDelta(...k), this.micKnown(...k)]);
    const sets = [], curves = []; for (const [sp, [base, real]] of bases) for (const [k, d, known] of this.deltas) { sets.push([sp, ...k, real && known]); curves.push(add(base, d)); } return [sets, curves];
  }
  get summary() { const amps = D.amps.filter(a => this.amp(a.name)).length, cabs = Object.keys(this.s).filter(k => /^(cab|mic)_/.test(k)).length; return `${amps} de ${D.amps.length} amplis y ${cabs} de 15 gabinetes y micrófonos`; }
}

// ---- análisis de la captura
function fft(re, im) {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len *= 2) { const h = len / 2, a = -2 * Math.PI / len; for (let k = 0; k < h; k++) { const c = Math.cos(a * k), s = Math.sin(a * k); for (let i = k; i < n; i += len) { const j = i + h, x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c; re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y; } } }
}
export function bandDb(x, rate) {
  const n = 8192, win = Float64Array.from({ length: n }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / n)), p = new Float64Array(n / 2 + 1); let count = 0, power = 0; for (const w of win) power += w * w;
  for (let at = 0; at + n <= x.length; at += n / 2, count++) { const re = new Float64Array(n), im = new Float64Array(n); let m = 0; for (let i = 0; i < n; i++) m += x[at + i]; m /= n; for (let i = 0; i < n; i++) re[i] = (x[at + i] - m) * win[i]; fft(re, im); for (let i = 0; i <= n / 2; i++) p[i] += (re[i] ** 2 + im[i] ** 2) * (i && i < n / 2 ? 2 : 1); }
  return map(c => { let s = 0, k = 0; for (let i = 0; i <= n / 2; i++) { const f = i * rate / n; if (f >= c / 2 ** (1 / 6) && f <= c * 2 ** (1 / 6)) { s += p[i]; k++; } } return db10(s / k / (rate * power * count) + 1e-20); });
}
/** Otra frecuencia de muestreo: ruido propio con el mismo balance de guitarra. */
export function noise(rate) {
  const n = 2 ** Math.ceil(Math.log2(rate * 2)), re = new Float64Array(n), im = new Float64Array(n); let s = 1234; const r = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  for (let k = 1; k < n / 2; k++) { const f = Math.max(1, k * rate / n), g = (f / 90) ** 2 / (1 + (f / 90) ** 2) / Math.sqrt(1 + (f / 700) ** 2) * Math.sqrt(-2 * Math.log(1 - r())), a = 2 * Math.PI * r(); re[k] = re[n - k] = g * Math.cos(a); im[k] = g * Math.sin(a); im[n - k] = -im[k]; } fft(re, im);
  let p = 0; for (const v of re) p += v * v; p = Math.sqrt(p / n); return Float32Array.from(re, v => v / p);
}
export function knee(levels, gains, quiet) { const m = median(gains.slice(0, quiet)), loss = gains.map(g => m - g), i = loss.findIndex((l, k) => l >= 3 && k >= quiet - 1); if (i < 0) return levels.at(-1); const a = loss[i - 1], b = loss[i]; return b <= a ? levels[i] : levels[i - 1] + (levels[i] - levels[i - 1]) * clip((3 - a) / (b - a), 0, 1); }
/** Una pasada de la captura con la guitarra a `db`: cuánto la amplifica y, si se pide, su curva de tono. */
export function pass(model, x, db, tone) {
  const g = 10 ** (db / 20), inp = Float32Array.from(x, v => v * g), z = model.process(inp); let m = 0, p = 0; for (const v of z) m += v; m /= z.length; for (const v of z) p += (v - m) ** 2;
  return { gain: db20(Math.sqrt(p / z.length) + 1e-12) - db, curve: tone ? sub(bandDb(z, model.rate), bandDb(inp, model.rate)) : null };
}
/** `run(db, tone)` hace una pasada, quizás en otro núcleo; `lanes` es cuántas a la vez. */
export async function analyze(run, name, meta, progress = () => {}, lanes = 1) {
  const dbu = meta.input_level_dbu, play = typeof dbu === 'number' ? clip(GUITAR_DBU - dbu, -40, -10) : PLAY, levels = Array.from({ length: 16 }, (_, i) => -96 + 6 * i), gains = []; let next = 0, stop = false, count = 0, curve;
  // Cuando la captura ya satura, los niveles siguientes no cambian el resultado. Se mira siempre en orden, aunque terminen desordenados.
  const check = () => { for (let i = 4; i < 16 && gains.slice(0, i + 1).filter(g => g !== undefined).length === i + 1; i++) if (median(gains.slice(0, 5)) - gains[i] >= 3) { stop = true; return i + 1; } return 16; };
  progress(0); const lane = async () => { while (!stop) { const i = next++; if (i > 16) return; if (i === 0) curve = (await run(play, true)).curve; else { const g = (await run(levels[i - 1], false)).gain; gains[i - 1] = g; check(); } progress(++count / 17); } }; await Promise.all(Array.from({ length: lanes }, lane)); const used = check(); gains.length = used;
  const gear = String(meta.t3k_gear || meta.gear_type || '').toLowerCase(), mids = curve.filter((_, i) => B[i] > 1000 && B[i] < 3500), m = avg(curve);
  if (!curve.every(Number.isFinite)) throw new Error('La captura no produce un sonido válido.');
  return { name, curve: curve.map(v => v - m), drive: play - knee(levels.slice(0, used), gains, 5), hasCab: gear ? gear.includes('cab') || gear.includes('rig') : curve.at(-1) < avg(mids) - 12, text: [name, ...['name', 'gear_make', 'gear_model', 'tone_type'].map(k => String(meta[k] || ''))].join(' ').toLowerCase() };
}
export const character = an => { for (const [l, t] of [[-6, 'limpio'], [12, 'al borde de la saturación'], [26, 'crunch / drive'], [38, 'alta ganancia']]) if (an.drive < l) return t; return 'ganancia muy alta'; };

// ---- un ampli frente a la captura
function gainFor(points, drive) {
  const g = points.map(p => p[0]), d = []; points.forEach((p, i) => d.push(i ? Math.max(d[i - 1], p[1]) : p[1])); d.forEach((v, i) => d[i] = v + i * 1e-6); const lo = d[0], hi = d.at(-1);
  for (const [s, sw] of [[0, 'MIDDLE'], [-8, 'LOW'], [8, 'HIGH']]) if (lo + s <= drive && drive <= hi + s) return [even(interp(drive - s, d, g) / 5) * 5, sw, 0];
  return drive < lo ? [0, 'LOW', lo - 8 - drive] : [120, 'HIGH', drive - hi - 8];
}
const tones = {}; const tonesOf = stack => tones[stack] ??= SETS.map(([b, m, t, p]) => add(toneStack(stack, b, m, t), presence(p)));
const COST = () => SETS.map(s => avg(s.map(x => ((x - 50) / 50) ** 2)));
function errors(target, T, C, a = 0, b = N) {
  const n = b - a, pack = (rows, f) => { const o = new Float64Array(rows.length * n), q = new Float64Array(rows.length); rows.forEach((r, i) => { const c = f(r), m = mean(c, a, b); for (let k = a; k < b; k++) { const v = c[k] - m; o[i * n + k - a] = v * R[k - a]; q[i] += o[i * n + k - a] ** 2; } }); return [o, q]; };
  let s = 0; for (let k = a; k < b; k++) s += WEIGHT[k]; const R = WEIGHT.slice(a, b).map(w => Math.sqrt(w / s)), [t, tq] = pack(T, r => r), [c, cq] = pack(C, r => sub(target, r)), out = new Float64Array(T.length * C.length);
  for (let i = 0; i < T.length; i++) for (let j = 0; j < C.length; j++) { let d = 0; const p = i * n, q = j * n; for (let k = 0; k < n; k++) d += t[p + k] * c[q + k]; out[i * C.length + j] = Math.sqrt(Math.max(tq[i] + cq[j] - 2 * d, 0)); }
  return out;
}
function plainBank() { const sets = []; for (const s of speakers()) for (const m of D.mics) for (const on of m === 'FLAT' ? [false] : [true, false]) for (const cm of [0, 2, 4, 6, 8, 10]) sets.push([s, m, on, cm]); return [sets, sets.map(([s, ...m]) => add(speakerCurve(s), micCurve(...m)))]; }
let plain;
function fit(amp, an, target, profile) {
  let real = profile?.amp(amp.name) ?? null; if (real && !real.voice(60, an.hasCab)) real = null;
  const [gain, sw, miss] = gainFor(real?.drive ?? [[0, amp.drive[0]], [120, amp.drive[1]]], an.drive), raw = tonesOf(real ? real.stack : amp.stack), voice = real ? sub(real.voice(gain, an.hasCab), raw[NOON]) : voiceOf(amp);
  let [sets, curves] = profile ? profile.bank(amp.name) : plain ??= plainBank(); const own = sets.some(s => s[0] === 'ORIGINAL') ? 'ORIGINAL' : amp.speaker; if (!an.hasCab) curves = [zero()];
  const T = raw.map(t => center(add(t, voice))), C = curves.map(center), rms = errors(target, T, C), cost = COST(), side = an.hasCab ? sets.map(s => (s[0] === own ? 0 : OTHER_CAB) + .05 * s[3] + (real && !s[4] ? UNKNOWN : 0)) : [0];
  const total = rms.map((v, k) => v + cost[Math.floor(k / C.length)] + side[k % C.length]), hits = amp.keys.filter(k => an.text.includes(k)), bonus = hits.some(k => !D.brands.includes(k)) ? FAMILY : hits.length ? BRAND : 0;
  return { amp, gain, sw, sets, own, T, C, rms, total, hasCab: an.hasCab, real, extra: .25 * miss + .5 * ((gain - 60) / 60) ** 2 - bonus, levels: real ? [raw.map(t => avg(add(t, voice))), curves.map(avg)] : null };
}
function matchOf(f, i, j) {
  const [bass, middle, treble, pres] = SETS[i], s = f.hasCab ? f.sets[j] : null, k = i * f.C.length + j;
  return { type: f.amp.name, gain: f.gain, sw: f.sw, bass, middle, treble, presence: pres, sp: !s ? 'OFF' : s[0] === f.own ? 'ORIGINAL' : s[0], mic: s ? s[1] : 'DYN57', on: s ? s[2] : true, cm: s ? s[3] : 0, rms: f.rms[k], score: f.total[k] + f.extra, curve: add(f.T[i], f.C[j]), level: f.levels ? f.levels[0][i] + f.levels[1][j] : null };
}
const least = a => { let b = 0; for (let i = 1; i < a.length; i++) if (a[i] < a[b]) b = i; return b; };

// ---- mezcla de A y B
const mixCurves = (a, b, off) => [a.map((v, i) => db10(10 ** (v / 10) + 10 ** ((b[i] + off) / 10))), a.map((v, i) => db20(10 ** (v / 20) + 10 ** ((b[i] + off) / 20)))];
function pool(f, target) {
  let cols = f.hasCab ? f.sets.flatMap((s, j) => s[0] === f.own && (!f.real || s[4]) ? [j] : []) : [0]; if (!cols.length) cols = f.C.map((_, j) => j); const picks = new Set(), W = f.C.length, C = cols.map(j => f.C[j]);
  for (const [a, b, n] of [[0, N, 12], [0, 16, 4], [16, 32, 4], [32, N, 4]]) { const e = errors(target, f.T, C, a, b); for (let k = 0; k < e.length; k++) { const q = Math.floor(k / cols.length) * W + cols[k % cols.length]; e[k] += f.total[q] - f.rms[q]; } const taken = []; for (let c = 0; c < n; c++) { const k = least(e); taken.push(k); e[k] = 1 / 0; } taken.forEach(k => picks.add(Math.floor(k / cols.length) * W + cols[k % cols.length])); }
  return [...picks].sort((x, y) => x - y).map(k => [Math.floor(k / W), k % W]);
}
function blends(fits, target, solos, progress) {
  const E = fits.flatMap(f => pool(f, target).map(([i, j]) => ({ f, i, j, name: f.amp.name, curve: add(f.T[i], f.C[j]), extra: f.total[i * f.C.length + j] - f.rms[i * f.C.length + j] }))), fam = Object.fromEntries(solos.map(m => [m.type, m.score - m.rms])), best = new Map(), W = Float64Array.from(WEIGHT);
  const P = E.map(e => Float64Array.from(e.curve, v => 10 ** (v / 10))), A = E.map(e => Float64Array.from(e.curve, v => 10 ** (v / 20))), LOG = 10 / Math.LN10, names = [...new Set(E.map(e => e.name))], t = Float64Array.from(target);
  names.forEach((name, n) => {
    progress(n / names.length); const mine = E.flatMap((e, i) => e.name === name ? [i] : []), rest = E.flatMap((e, i) => e.name > name ? [i] : []);
    for (const off of OFFSETS) { const gp = 10 ** (off / 10), ga = 10 ** (off / 20);
      for (const i of mine) for (const j of rest) {
        const a = E[i], b = E[j]; let top = -1 / 0, low = 1 / 0, m1 = 0, q1 = 0, m2 = 0, q2 = 0; const pa = P[i], pb = P[j], aa = A[i], ab = A[j];
        for (let k = 0; k < N; k++) { const g = a.curve[k] - b.curve[k]; if (g > top) top = g; if (g < low) low = g; }
        const start = .5 * (a.extra + b.extra) + .25 * (fam[name] ?? 0) + .25 * (fam[b.name] ?? 0) + IDLE * (Math.max(0, off - top) + Math.max(0, low - off)), had = best.get(name + '|' + b.name); if (had && start >= had.value) continue;
        for (let k = 0; k < N; k++) { const w = W[k], x = LOG * Math.log(pa[k] + gp * pb[k]) - t[k], y = 2 * LOG * Math.log(aa[k] + ga * ab[k]) - t[k]; m1 += w * x; q1 += w * x * x; m2 += w * y; q2 += w * y * y; }
        const worst = Math.sqrt(Math.max(0, q1 - m1 * m1, q2 - m2 * m2)), value = start + worst; if (!had || value < had.value) best.set(name + '|' + b.name, { value, worst, i, j, off });
      } }
  });
  return [...best.values()].sort((x, y) => x.value - y.value).slice(0, 3).map(p => {
    let a = matchOf(E[p.i].f, E[p.i].i, E[p.i].j), b = matchOf(E[p.j].f, E[p.j].i, E[p.j].j), off = p.off; if (avg(b.curve) + off > avg(a.curve)) [a, b, off] = [b, a, -off];
    const q = 10 ** ((off - (a.level != null && b.level != null ? b.level - a.level : 0)) / 20); return { curve: center(mixCurves(a.curve, b.curve, off)[0]), s: { ...a, other: b, balance: clip(even(100 * q / (1 + q) / 5) * 5, 5, 95) } };
  });
}

// ---- EQ
function solve(A, b) { const n = b.length, M = A.map((r, i) => [...r, b[i]]); for (let c = 0; c < n; c++) { let p = c; for (let r = c; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; [M[c], M[p]] = [M[p], M[c]]; for (let r = 0; r < n; r++) if (r !== c) { const k = M[r][c] / M[c][c]; for (let j = c; j <= n; j++) M[r][j] -= k * M[c][j]; } } return M.map((r, i) => r[n] / r[i]); }
export function fitEq(difference, limit = EQ_LIMIT) {
  const d = center(difference), C = .0025, lows = D.midFreq.filter(f => f >= 160 && f <= 1000), highs = D.midFreq.filter(f => f >= 1000 && f <= 6300), ends = [center(shelf(100, 1, false)), center(shelf(4000, 1))], unit = {}; for (const f of new Set([...lows, ...highs])) for (const q of [.5, 1, 2]) unit[f + '/' + q] = center(peaking(f, q, 6).map(v => v / 6));
  const cost = (X, g) => { let s = 0; for (let i = 0; i < N; i++) s += WEIGHT[i] * (d[i] - g[0] * X[0][i] - g[1] * X[1][i] - g[2] * X[2][i] - g[3] * X[3][i]) ** 2; return s + C * g.reduce((a, v) => a + v * v, 0); }, dot = (a, b) => { let s = 0; for (let i = 0; i < N; i++) s += WEIGHT[i] * a[i] * b[i]; return s; }; let best = null;
  for (const lf of lows) for (const hf of highs) if (hf >= 1.5 * lf) for (const lq of [.5, 1, 2]) for (const hq of [.5, 1, 2]) { const X = [...ends, unit[lf + '/' + lq], unit[hf + '/' + hq]], g = solve(X.map((r, i) => X.map((c, j) => dot(r, c) + (i === j ? C : 0))), X.map(r => dot(r, d))).map(v => clip(even(v), -limit, limit)), e = cost(X, g); if (!best || e < best.e) best = { e, lf, lq, hf, hq, g, X }; }
  let { e, lf, lq, hf, hq, g, X } = best; for (;;) { let near = null, low = 1 / 0; for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const n = g.map((v, k) => clip(v + (k === i ? s : 0), -limit, limit)), c = cost(X, n); if (c < low) { low = c; near = n; } } if (low >= e - 1e-9) break; g = near; e = low; }
  const eq = { low: g[0], high: g[1], lm_f: lf, lm_q: lq, lm_g: g[2], hm_f: hf, hm_q: hq, hm_g: g[3] }; return g.some(v => v) && spread(sub(d, eqCurve(eq))) <= spread(d) - .3 ? eq : null;
}

// ---- resultado
const match = d => 100 * 2 ** (-d / 5), closeness = d => { for (const [l, t] of [[1.5, 'muy parecido'], [3, 'parecido'], [5, 'se nota la diferencia']]) if (d < l) return t; return 'todavía lejos'; }, r1 = x => even(x * 10) / 10, r2 = c => c.map(v => even(v * 100) / 100), flat = c => r2(center(c));
function zones(curve, ref) { const d = center(sub(curve, ref)); return ZONES.map(([name, lo, hi]) => { const k = d.filter((_, i) => B[i] >= lo * .999 && B[i] <= hi * 1.001); return { name, match: even(match(Math.sqrt(avg(k.map(v => v * v))))), shift: r1(avg(k)) }; }); }
const measure = (curve, ref) => { const d = spread(sub(curve, ref)); return { distance: d, match: r1(match(d)), words: closeness(d), zones: zones(curve, ref) }; };
function boostCurve(l) { return map(f => { let y = l[0]; for (let z = 1; z < 4; z++) y += (l[z] - l[z - 1]) / (1 + Math.exp(-(Math.log2(f) - Math.log2(ZONES[z][1])) / .12)); return y; }); }
const settings = s => { const o = { TYPE: s.type, GAIN: s.gain, 'GAIN SW': s.sw, 'T-COMP': 0, BRIGHT: 'OFF', BASS: s.bass, MIDDLE: s.middle, TREBLE: s.treble, PRESENCE: s.presence, LEVEL: 50, 'SP TYPE': s.sp, ...(s.sp === 'OFF' ? {} : { 'MIC TYPE': s.mic, 'MIC DIS': s.on ? 'ON MIC' : 'OFF MIC', 'MIC POS': s.cm ? s.cm + 'cm' : 'CENTER', 'MIC LEVEL': 100, 'DIRECT MIX': 0 }) }, named = (c, x) => Object.fromEntries(Object.entries(x).map(([k, v]) => [c + ': ' + k, v])); return s.other ? { ...named('A', o), ...named('B', settings(s.other)), BALANCE: `${100 - s.balance}:${s.balance}` } : o; };
/** Opciones de mayor a menor match. `dest`: A, B, AB o ANY (lo que más se parezca). */
export function search(an, levels, dest, useEq, calibration, progress = () => {}) {
  listen(calibration?.guitar_curve); const profile = calibration ? new Profile(calibration.samples) : null, boosted = new Set(levels).size > 1, goal = boosted ? add(an.curve, boostCurve(levels)) : an.curve, target = center(goal), all = [];
  const fits = D.amps.map((a, i) => { progress(i / D.amps.length * .4); const f = fit(a, an, target, profile), k = least(f.total); all.push(matchOf(f, Math.floor(k / f.C.length), k % f.C.length)); return f; }), solos = [...all].sort((a, b) => a.score - b.score).slice(0, 4), mixes = dest === 'AB' || dest === 'ANY' ? blends(fits, target, solos, p => progress(.4 + p * .6)) : [];
  const out = [...mixes, ...solos.slice(0, dest === 'AB' ? 1 : 4).map(m => ({ curve: m.curve, s: m }))].map(({ curve, s }) => { const eq = useEq ? fitEq(sub(goal, curve)) : null; if (eq) curve = add(curve, eqCurve(eq)); return { curve, s, eq, ...measure(curve, goal) }; }).sort((a, b) => a.distance - b.distance);
  const options = out.map((o, i) => { const row = { name: `${i + 1}. ` + (o.s.other ? `A: ${o.s.type} + B: ${o.s.other.type} (${100 - o.s.balance}:${o.s.balance})` : o.s.type), match: o.match, words: o.words, curve: flat(o.curve), settings: settings(o.s), zones: o.zones, blend: !!o.s.other }; if (o.eq) row.settings['EQ (dB)'] = ['low', 'lm_g', 'hm_g', 'high'].map(k => (o.eq[k] < 0 ? '' : '+') + o.eq[k]).join(' / '); if (boosted) { row.achieved = levels.map((b, z) => r1(b + o.zones[z].shift)); row.original = even(match(spread(sub(o.curve, an.curve)))); } return row; });
  return { goal, picks: out.map(o => ({ s: o.s, eq: o.eq, curve: o.curve })), view: { name: an.name, character: character(an), boost: boosted ? levels : [0, 0, 0, 0], dest, eq: useEq, measured: false, bands: B.map(r1), reference: flat(an.curve), target: boosted ? flat(goal) : null, guitar: !!calibration?.guitar_curve, options } };
}

// ---- de una opción a los bytes del preset: {página*256 + dirección: valor}
function preamp(s, level) { const v = [1, D.amps.findIndex(a => a.name === s.type), s.gain, 10, s.bass, s.middle, s.treble, s.presence, level, 0, ['LOW', 'MIDDLE', 'HIGH'].indexOf(s.sw), 0, null, ['OFF', 'ORIGINAL', ...speakers()].indexOf(s.sp), D.mics.indexOf(s.mic), +s.on, s.cm, 100, 0]; if (v[1] >= 25) v[1]++; return v; }      // 25 es CUSTOM
export function optionBytes({ s, eq }, slot, level) {
  const out = { 0x642: 0, 0x644: 0, 0x646: 0, 0x648: 0 }, put = (x, c) => preamp(x, level).forEach((v, i) => { if (v !== null) out[(c === 'B' ? 0x100 : 0x50) + i] = v; });
  if (s.other) { put(s, 'A'); put(s.other, 'B'); Object.assign(out, { 0x640: 1, 0x650: 0, 0x651: s.balance, 0x652: 0 }); } else { put(s, slot); out[0x640] = 0; out[0x641] = +(slot === 'B'); }
  if (eq) [1, 0, eq.low + 20, D.midFreq.indexOf(eq.lm_f), D.midQ.indexOf(eq.lm_q), eq.lm_g + 20, D.midFreq.indexOf(eq.hm_f), D.midQ.indexOf(eq.hm_q), eq.hm_g + 20, eq.high + 20, 14, 20].forEach((v, i) => out[0x130 + i] = v); return out;       // sin corrección de EQ, el bloque EQ queda como lo tengas
}

// ---- match de lo que hay puesto a mano
export function ampCurve(get, profile) {
  const dual = get('DIVIDER: MODE'), sides = dual ? 'AB' : 'AB'[get('DIVIDER: CH SELECT')], curves = [], key = [sides], SP = ['OFF', 'ORIGINAL', ...speakers()];
  for (const c of sides) {
    const g = k => get(`PREAMP ${c}: ${k}`), code = g('TYPE'), amp = code === 25 ? null : D.amps[code > 25 ? code - 1 : code], sp = SP[g('SP TYPE')]; if (!g('ON/OFF') || !amp || !sp) return null; let real = profile?.amp(amp.name) ?? null; if (real && !real.voice(60, sp !== 'OFF')) real = null;
    const k = ['BASS', 'MIDDLE', 'TREBLE', 'PRESENCE'].map(g); let curve = real ? add(real.voice(g('GAIN'), sp !== 'OFF'), toneDelta(real.stack, ...k)) : add(toneStack(amp.stack, ...k.slice(0, 3)), presence(k[3]), voiceOf(amp));
    if (sp !== 'OFF') { const mic = [D.mics[g('MIC TYPE')], !!g('MIC DIS'), g('MIC POS')], s = sp === 'ORIGINAL' ? amp.speaker : sp, base = micCurve('DYN57', true, 0); curve = add(curve, sp === 'ORIGINAL' && real?.cab ? real.cab : profile ? profile.speaker(s)[0] : add(speakerCurve(s), base), profile ? profile.micDelta(...mic) : sub(micCurve(...mic), base)); }
    const l = db20(Math.max(g('LEVEL'), 1) / 50); curves.push(curve.map(v => v + l)); key.push(amp.name);
  }
  let curve = curves[0]; if (dual) { const b = get('MIXER: CH.A/B BALANCE'), q = x => db20(Math.max(x, .1) / 50); curve = mixCurves(curves[0].map(v => v + q(100 - b)), curves[1].map(v => v + q(b)), 0)[0]; }
  if (get('EQ: ON/OFF')) { const e = k => get('EQ: ' + k), f = D.midFreq, q = D.midQ; curve = add(curve, eqCurve({ low: e('LOW GAIN') - 20, high: e('HIGH GAIN') - 20, lm_f: f[e('LOW-MID FREQ')], lm_q: q[e('LOW-MID Q')], lm_g: e('LOW-MID GAIN') - 20, hm_f: f[e('HIGH-MID FREQ')], hm_q: q[e('HIGH-MID Q')], hm_g: e('HIGH-MID GAIN') - 20 })); }
  return { curve, key: key.join('|') };
}
export function estimate(get, profile, goal, anchor) { const got = ampCurve(get, profile); if (!got) return null; const c = anchor?.key === got.key ? add(got.curve, anchor.shift) : got.curve, m = measure(c, goal); return { match: m.match, words: m.words, zones: m.zones, curve: flat(c), anchored: false }; }
export function anchorOf(get, profile, curve) { const got = ampCurve(get, profile); return got && { key: got.key, shift: sub(curve, got.curve) }; }
