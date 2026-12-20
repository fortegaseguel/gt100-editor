// Gráfico de la captura y las opciones. Cada línea se distingue por trazo, marca y nombre, no solo por color.
import { T, esc } from './nucleo.js';
let W = 760, H = 300; const L = 40, B = 30, STYLE = [['#8fd0ff', '', 'circle'], ['#ffb454', '9 5', 'square'], ['#e8e2ff', '2 5', 'triangle'], ['#b5c0c8', '12 4 2 4', 'diamond']], hidden = new Set();
const mark = (k, x, y, c) => ({ circle: `<circle cx="${x}" cy="${y}" r="4" fill="${c}"/>`, square: `<rect x="${x - 4}" y="${y - 4}" width="8" height="8" fill="${c}"/>`, triangle: `<path d="M${x} ${y - 5}l5 9h-10z" fill="${c}"/>`, diamond: `<path d="M${x} ${y - 5}l5 5-5 5-5-5z" fill="${c}"/>` })[k];
/** La captura con los refuerzos, al momento: la misma curva que usa la búsqueda. */
export function boosted(reference, bands, levels) {
  const c = reference.map((r, i) => r + levels.slice(1).reduce((y, l, z) => y + (l - levels[z]) / (1 + Math.exp(-(Math.log2(bands[i]) - Math.log2(T.edges[z + 1])) / .12)), levels[0])), m = c.reduce((a, b) => a + b) / c.length; return c.map(x => x - m);
}
export function drawChart(v, picked, between = '') {
  [W, H] = innerWidth < 700 ? [400, 290] : [760, 300];        // en el teléfono, letras y líneas a tamaño legible
  const f = v.bands, x = i => L + (W - L - 8) * Math.log(f[i] / f[0]) / Math.log(f.at(-1) / f[0]), lines = [];
  lines.push({ id: 'ref', name: v.target ? 'Captura original' : 'Captura', c: '#ffffff', w: v.target ? 1.5 : 4, dash: v.target ? '3 4' : '', y: v.reference }); if (v.target) lines.push({ id: 'goal', name: 'Captura con tus refuerzos', c: '#ffffff', w: 4, dash: '', y: v.target });
  v.options.forEach((o, i) => { const [c, dash, m] = STYLE[i % 4]; lines.push({ k: i * 2 + 1, id: 'o' + i, name: `${i + 1}. ${o.name.replace(/^\d+\. /, '')}`, c, dash, m, w: i === picked ? 3 : 1.6, y: o.curve, dim: i !== picked }); });
  const shown = lines.filter(l => !hidden.has(l.id)), all = shown.flatMap(l => l.y), lo = Math.floor(Math.min(-12, ...all) / 6) * 6, hi = Math.ceil(Math.max(6, ...all) / 6) * 6, y = d => 8 + (H - B - 8) * (hi - d) / (hi - lo);
  const grid = []; for (let d = lo; d <= hi; d += 6) grid.push(`<path d="M${L} ${y(d)}H${W - 8}" class="g"/><text x="${L - 6}" y="${y(d) + 4}" text-anchor="end">${d}</text>`);
  const at = hz => L + (W - L - 8) * Math.log(hz / f[0]) / Math.log(f.at(-1) / f[0]); for (const [hz, t] of [[100, '100 Hz'], [250, '250 Hz'], [800, '800 Hz'], [2500, '2,5 kHz'], [8000, '8 kHz']]) grid.push(`<path d="M${at(Math.min(hz, f.at(-1)))} 8V${H - B}" class="g"/><text x="${at(Math.min(hz, f.at(-1)))}" y="${H - 10}" text-anchor="${hz === 8000 ? 'end' : 'middle'}">${t}</text>`);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Curvas de tono en decibeles">${grid.join('')}${shown.map(l => `<path d="M${l.y.map((d, i) => `${x(i).toFixed(1)} ${y(d).toFixed(1)}`).join('L')}" fill="none" stroke="${l.c}" stroke-width="${l.w}" stroke-dasharray="${l.dash}" opacity="${l.dim ? .75 : 1}"/>${l.m ? l.y.map((d, i) => i % 9 === l.k ? mark(l.m, x(i), y(d), l.c) : '').join('') : ''}`).join('')}</svg>${between}
    <div class="legend">${lines.map(l => `<label><input type="checkbox" data-line="${l.id}" ${hidden.has(l.id) ? '' : 'checked'}><svg width="44" height="14" aria-hidden="true"><path d="M1 7H43" stroke="${l.c}" stroke-width="${Math.max(2, l.w)}" stroke-dasharray="${l.dash}"/>${l.m ? mark(l.m, 22, 7, l.c) : ''}</svg>${esc(l.name)}</label>`).join('')}</div>`;
}
export const toggleLine = id => hidden.has(id) ? hidden.delete(id) : hidden.add(id);
