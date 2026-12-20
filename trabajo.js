// Cálculo pesado en segundo plano, para que la pantalla siga respondiendo. Nada sale del teléfono.
import { Wavenet } from './nam.js';
import { setup, analyze, pass, search, noise } from './calco.js';
let ready, model, x;
async function load(capture) {
  const raw = JSON.parse(capture.text); model = new Wavenet(raw);
  if (model.rate === 48000) { const i = new Int16Array(await (await fetch('senal.bin')).arrayBuffer()); let p = 0; for (const v of i) p += v * v; p = Math.sqrt(p / i.length); x = Float32Array.from(i, v => v / p); } else x = noise(model.rate);
  return raw.metadata ?? {};
}
/** Reparte las pasadas entre ayudantes, uno por núcleo libre. */
async function listenTo(data, capture) {
  const meta = await load(capture), n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 2)), here = ask => pass(model, x, ...ask);
  const team = n < 2 ? [] : Array.from({ length: n }, () => { const t = { w: new Worker(new URL('./trabajo.js', import.meta.url), { type: 'module' }) }; t.w.onerror = e => { e.preventDefault(); t.dead = true; t.end?.(null); }; t.w.onmessage = ({ data: d }) => { if (d.error) t.dead = true; t.end?.(d.pass ?? null); }; t.w.postMessage({ data, helper: capture }); return t; }), free = [...team];
  // Si el teléfono no deja abrir ayudantes, o uno falla, esa pasada se hace aquí mismo: más lento, mismo resultado.
  const run = async (...ask) => { const t = free.pop(); let got = null; if (t && !t.dead) { got = await new Promise(ok => { t.end = ok; t.w.postMessage({ pass: ask }); }); t.end = null; } if (t) free.push(t); return got ?? here(ask); };
  try { return await analyze(run, capture.name, meta, p => postMessage({ text: 'Escuchando la captura...', progress: p * .8 }), n); } finally { team.forEach(t => t.w.terminate()); }
}
onmessage = async ({ data: { data, helper, pass: ask, capture, an, levels, dest, eq, calibration } }) => {
  try {
    if (data) ready ??= setup(data) ?? true;
    if (helper) return void (ready = load(helper)); if (ask) { await ready; return postMessage({ pass: pass(model, x, ...ask) }); }
    if (!an) { an = await listenTo(data, capture); postMessage({ an }); }
    const from = capture ? .8 : 0; postMessage({ found: search(an, levels, dest, eq, calibration, p => postMessage({ text: 'Comparando con los amplis de la GT-100...', progress: from + p * (1 - from) })) });
  } catch (e) { postMessage({ error: e.message }); }
};
