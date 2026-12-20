// Ejecuta una captura NAM (WaveNet) sobre una señal, sin servidor. Mismo orden de pesos que neural-amp-modeler.
const ACT = {
  Tanh: () => Math.tanh, ReLU: () => x => x > 0 ? x : 0, Sigmoid: () => x => 1 / (1 + Math.exp(-x)), SiLU: () => x => x / (1 + Math.exp(-x)), Softsign: () => x => x / (1 + Math.abs(x)),
  Hardtanh: () => x => x < -1 ? -1 : x > 1 ? 1 : x, LeakyReLU: a => { const s = a.negative_slope ?? .01; return x => x > 0 ? x : x * s; }, LeakyHardtanh: a => { const { min_val: lo = -1, max_val: hi = 1, min_slope: p = .01, max_slope: q = .01 } = a; return x => x < lo ? (x - lo) * p + lo : x > hi ? (x - hi) * q + hi : x; },
};
const no = what => { throw new Error(`Esta captura usa ${what}, que la app del teléfono todavía no sabe leer. Prueba con otra versión de la captura.`); };
const activation = a => { const o = typeof a === 'string' ? { type: a } : a; return (ACT[o?.type] ?? no('una activación poco común'))(o); };

/** Submodelo de mayor calidad de un SlimmableContainer. */
export function extract(raw) {
  let m = raw; if (!m || typeof m !== 'object' || !m.architecture) throw new Error('Ese archivo no es una captura NAM (.nam).');
  while (m.architecture === 'SlimmableContainer') { const best = m.config.submodels.reduce((a, b) => b.max_value > a.max_value ? b : a).model; m = { ...best, sample_rate: best.sample_rate || m.sample_rate }; }
  if (m.architecture !== 'WaveNet') no(`la arquitectura ${m.architecture}`); return m;
}

export class Wavenet {
  constructor(raw) {
    const m = extract(raw), w = Float64Array.from(m.weights), c = m.config; let at = 0; this.rate = +m.sample_rate || 48000; this.field = 1; if (c.head || c.condition_dsp) no('un bloque final o de control adicional');
    const take = n => { if (at + n > w.length) throw new Error('La captura está incompleta.'); return w.subarray(at, at += n); }, conv = (I, O, K, bias, D = 1) => { this.field += (K - 1) * D; return { I, O, K, D, w: take(I * O * K), b: bias ? take(O) : null }; };
    this.arrays = c.layers.map(l => {
      const n = l.dilations.length, C = l.channels, each = (v, i) => Array.isArray(v) ? v[i] : v, films = Object.keys(l).filter(k => /film$/.test(k) && l[k]?.active);
      if (films.length || l.head1x1?.active || (l.bottleneck ?? C) !== C || l.layer1x1?.active === false || [l.groups_input, l.groups_input_mixin, l.layer1x1?.groups].some(g => (g ?? 1) !== 1) || l.slimmable) no('una estructura poco común');
      const first = conv(l.input_size, C, 1, false), layers = Array.from({ length: n }, (_, i) => {
        const mode = each(l.gating_mode, i) ?? (l.gated ? 'gated' : 'none'); if (!['none', 'gated'].includes(mode)) no('una compuerta poco común'); const G = mode === 'gated' ? 2 : 1;
        return { act: activation(each(l.activation, i)), leak: each(l.activation, i)?.type === 'LeakyReLU' ? each(l.activation, i).negative_slope ?? .01 : null, gate: G === 2 ? activation(each(l.secondary_activation, i) ?? 'Sigmoid') : null, conv: conv(C, C * G, each(l.kernel_sizes ?? l.kernel_size, i), true, l.dilations[i]), mix: conv(l.condition_size, C * G, 1, false), one: conv(C, C, 1, true) };
      });
      const h = l.head ?? { out_channels: l.head_size, kernel_size: 1, bias: l.head_bias }; if (l.condition_size !== 1) no('un control adicional'); return { C, first, layers, head: conv(C, h.out_channels, h.kernel_size ?? 1, h.bias) };
    });
    this.scale = w[at++]; if (at !== w.length || Number.isNaN(this.scale)) throw new Error('La captura está dañada: no calza el número de pesos.');
  }
  /** Misma cantidad de muestras que la entrada; antes pasa silencio, para partir en reposo. */
  process(x) {
    const pad = this.field - 1, N = x.length + pad, input = new Float32Array(N); input.set(x, pad); let y = [input], head = null;
    for (const a of this.arrays) {
      y = run(a.first, y, N); const sum = head ?? rows(a.C, N);
      for (const l of a.layers) {
        const z = run(l.conv, y, N), C = a.C; run(l.mix, [input], N, z);
        for (let c = 0; c < C; c++) {
          const r = z[c], s = sum[c];
          if (l.gate) { const g = z[c + C]; for (let t = 0; t < N; t++) s[t] += r[t] = l.act(r[t]) * l.gate(g[t]); }
          else if (l.leak !== null) { const k = l.leak; for (let t = 0; t < N; t++) { const v = r[t]; s[t] += r[t] = v > 0 ? v : v * k; } }
          else { const f = l.act; for (let t = 0; t < N; t++) s[t] += r[t] = f(r[t]); }
        }
        run(l.one, z.slice(0, C), N, y);
      }
      head = run(a.head, sum, N);
    }
    const out = head[0].slice(pad); for (let t = 0; t < out.length; t++) out[t] *= this.scale; return out;
  }
}
const rows = (c, n) => Array.from({ length: c }, () => new Float32Array(n));
/** Convolución causal; suma sobre `into` si se entrega. Trabaja por tramos cortos para no salir de la memoria rápida. */
const STEP = 2048;
function run({ I, O, K, D, w, b }, x, N, into) {
  const y = into ?? rows(O, N), X = [], W = new Float64Array(I * K), S = new Int32Array(I * K); while (X.length < I * K) X.push(null);
  for (let from = 0; from < N; from += STEP) {
    const to = Math.min(N, from + STEP);
    for (let o = 0; o < O; o++) {
      let n = 0; for (let i = 0; i < I; i++) for (let k = 0; k < K; k++) { X[n] = x[i]; S[n] = (K - 1 - k) * D; W[n++] = w[(o * I + i) * K + k]; }
      const r = y[o], bias = b ? b[o] : 0; if (bias) for (let t = from; t < to; t++) r[t] += bias;
      let j = 0; for (; j + 4 <= n; j += 4) four(r, X[j], X[j + 1], X[j + 2], X[j + 3], W[j], W[j + 1], W[j + 2], W[j + 3], S[j], S[j + 1], S[j + 2], S[j + 3], from, to);
      for (; j < n; j++) { const a = X[j], g = W[j], s = S[j]; for (let t = Math.max(from, s); t < to; t++) r[t] += g * a[t - s]; }
    }
  }
  return y;
}
function four(r, a, b, c, d, p, q, u, v, A, B, C, D, from, to) {
  const safe = Math.min(to, Math.max(from, A, B, C, D));
  for (let t = from; t < safe; t++) r[t] += (t >= A ? p * a[t - A] : 0) + (t >= B ? q * b[t - B] : 0) + (t >= C ? u * c[t - C] : 0) + (t >= D ? v * d[t - D] : 0);
  for (let t = safe; t < to; t++) r[t] += p * a[t - A] + q * b[t - B] + u * c[t - C] + v * d[t - D];
}
