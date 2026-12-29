// Bahía Neón: terreno. La bahía al norte y al este, la ciudad casi llana (la altura sale de la calle, no del viaducto que
// pasa por encima) y, al otro lado del agua, otra orilla con montes. Vale en node: lo usa world.js.
import { sstep, polySD, cityPlane, fbm } from './plan.js';

export const MAR = 0.8;                                   // nivel del agua
// muelle: al norte de la recta, rodea la chicane y baja por el este hasta el barrio de la horquilla
export const MUELLE = [[-9000, -900], [-2200, -420], [-1300, -180], [-900, -84], [-640, -72], [590, -72], [596, -60], [762, -60], [770, -66], [905, -40], [958, 40], [962, 236], [1096, 262], [1124, 430], [1078, 548], [1180, 760], [1520, 980], [2200, 1180], [3400, 1240], [9000, 1700]];
export const PASEO = [-900, 590];                         // tramo recto del paseo (x), delante de la recta de meta
export const orilla = (x) => -760 - 60 * Math.sin(x * 0.0031 + 1) - 26 * Math.sin(x * 0.0083) - 240 * sstep(1200, 2200, x);   // la otra orilla

export function neonTerrain(T) {
  // (el suelo sale de la altura de la calle, también debajo del tramo elevado)
  const E = cityPlane({ N: T.N, x: T.x, z: T.z, y: T.yb }, -2300, -1700, 2900, 2500), rawSd = polySD([...MUELLE, [9000, 9000], [-9000, 9000]]);
  const SC = 24, sx0 = -2400, sz0 = -1700, nX = Math.ceil(5400 / SC) + 1, nZ = Math.ceil(4500 / SC) + 1, S = new Float32Array(nX * nZ);
  for (let j = 0; j < nZ; j++) for (let i = 0; i < nX; i++) S[j * nX + i] = rawSd(sx0 + i * SC, sz0 + j * SC);
  const sd = (x, z) => {                                  // + en tierra; exacta cerca de la orilla
    const u = (x - sx0) / SC, v = (z - sz0) / SC;
    if (u >= 0 && v >= 0 && u < nX - 1 && v < nZ - 1) { const i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * nX + i, a = (S[k] * (1 - f) + S[k + 1] * f) * (1 - g) + (S[k + nX] * (1 - f) + S[k + nX + 1] * f) * g; if (Math.abs(a) > 45) return a; }
    return rawSd(x, z);
  };
  const monte = (x, z) => { const r = Math.hypot(x - 180, z - 330); return Math.max(0, r - 1250) * 0.13 * (0.25 + fbm(x * 0.0013 + 3, z * 0.0013, 4)); };
  const lejos = (x, z) => { const d = orilla(x) - z; return d < 0 ? -20 : -4 + 7 * sstep(0, 5, d) + 330 * sstep(330, 1500, d) * Math.pow(fbm(x * 0.0011 + 5, z * 0.0011, 5), 1.5); };
  const top = (x, z) => E(x, z) - 0.45 + monte(x, z) * sstep(-120, 260, z);
  const G = (x, z) => {
    const s = sd(x, z); if (s < 0) return Math.max(-8, lejos(x, z));
    let y = top(x, z) - 0.5 * (1 - sstep(20, 27, s)); const q = T.nearest(x, z, 5);
    if (q.i >= 0 && q.d < 110) { const e = sstep(26, 90, q.d - T.hw[q.i]); y = (T.yb[q.i] - 0.47) * (1 - e) + y * e;
      // en el cruce manda la calle de abajo aunque en planta quede más cerca el viaducto
      if (q.d < 60) { const b = T.nearest(x, z, 5, -50); if (b.i >= 0 && b.i !== q.i) y = Math.min(y, T.yb[b.i] - 0.47 + 0.12 * Math.max(0, b.d - T.hw[b.i] - 9)); } }
    return y - (s < 12 ? 0.6 : 0);
  };
  return { G, sd, top, E, SEA: MAR };
}
