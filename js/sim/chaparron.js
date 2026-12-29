// Bahía Neón: el chaparrón tropical. Cae sobre el barrio viejo, deja algo en el viaducto y casi nada en el paseo; y cada zona
// se seca a su ritmo: las calles estrechas guardan el agua, el tablero elevado la escurre y le da el aire.
import { newTrackState } from '../physics/trackstate.js';

const mancha = (x, z, cx, cz, R) => 1 / (1 + Math.pow(Math.hypot(x - cx, z - cz) / R, 6));
/**
 * Reparto por tramos de la rejilla de la pista. Depende de la posición en planta, no de s: en el cruce llueve lo mismo arriba y abajo.
 * rain: cuánto cae respecto a la intensidad general. dry: cuántas veces más deprisa que lo normal se seca.
 */
export function zonasChaparron(T, r, kind) {
  const { n, step } = newTrackState(T), rain = new Float32Array(n), dry = new Float32Array(n), cx = 745 + (r() - 0.5) * 90, cz = 425 + (r() - 0.5) * 70, via = 0.4 + 0.25 * r(), todo = kind === 'wet', [a, b] = T.meta.over;
  for (let c = 0; c < n; c++) {
    const s = (c + 0.5) * step, i = T.idx(s), x = T.x[i], z = T.z[i], viejo = mancha(x, z, cx, cz, 345), loop = mancha(x, z, 80, 540, 270), alto = Math.max(0, Math.min(1, (T.y[i] - T.yb[i]) / 3));
    rain[c] = todo ? 0.72 + 0.4 * viejo : 0.05 + 1.25 * viejo + via * loop * (1 - viejo);
    dry[c] = s > a && s < b ? 1 + 1.7 * alto : 1.15 - 0.7 * viejo;
  }
  const at = (s) => { const c = Math.floor(T.wrap(s) / step); return c >= n ? 0 : c; };
  return { rain, dry, rainAt: (s) => rain[at(s)], rateAt: (s) => dry[at(s)] / 420 };
}
/** Guion corto: de golpe, de uno a cuatro minutos, y se va. dur: lo que dura la sesión (s) */
export function guionChaparron(r, dur) { const a = dur * (0.1 + 0.45 * r()), l = Math.min(dur * 0.3, 80 + 160 * r()); return [{ t: 0, rain: 0 }, { t: a, rain: 0.62 + 0.38 * r() }, { t: a + l, rain: 0 }]; }
