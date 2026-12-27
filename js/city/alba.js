// Puerto Alba: terreno. Puerto al norte de la recta, playa urbana a lo largo de la avenida de la bahía, casco viejo que sube
// hasta el castillo, isla con faro en medio de la bahía, cabo al sureste y la otra orilla de la ría con el puerto comercial.
import { sstep, polySD, cityPlane, fbm } from './plan.js';

export const SEA = 0.9;                                 // nivel del agua
export const QUAY = [[-1500, -270], [-1060, -160], [-880, -104], [-640, -72], [330, -72], [336, -48], [566, -48], [572, -76], [806, -76], [886, 24], [905, 118]];   // muelle norte
export const PROM = { s0: 905, s1: 2178, d: 34, w: 58 };   // paseo de la bahía: borde a 34 m del eje; debajo, la playa (ancho w)
const SUR = [[1118, 1262], [1150, 1400], [1290, 1540], [1560, 1660], [1900, 1700], [2230, 1600], [2470, 1380], [2700, 1420], [2900, 1700], [3300, 2100], [9000, 2600]];
export const ISLA = [1790, 690], CASTILLO = [-486, 1150];

export function albaTerrain(T) {
  const paseo = []; for (let s = PROM.s0; s <= PROM.s1; s += 14) { const p = T.pos(s, PROM.d); paseo.push([p[0], p[2]]); }
  const LAND = [[-9000, -420], ...QUAY, ...paseo, ...SUR, [9000, 9000], [-9000, 9000]], rawSd = polySD(LAND), E = cityPlane(T, -2300, -1600, 2900, 2700);
  // rejilla gruesa bilineal de 24 m para sd(x,z): O(1) lejos de la orilla, polySD exacto a <=45 m de la costa
  const SC = 24, sx0 = -2400, sz0 = -1700, sNx = Math.ceil(5800 / SC) + 1, sNz = Math.ceil(4500 / SC) + 1;
  const sGrid = new Float32Array(sNx * sNz);
  for (let j = 0; j < sNz; j++) for (let i = 0; i < sNx; i++) sGrid[j * sNx + i] = rawSd(sx0 + i * SC, sz0 + j * SC);
  const sd = (x, z) => {
    const u = (x - sx0) / SC, v = (z - sz0) / SC;
    if (u >= 0 && v >= 0 && u < sNx - 1 && v < sNz - 1) {
      const ix = u | 0, iz = v | 0, fu = u - ix, fv = v - iz, k = iz * sNx + ix;
      const a = (sGrid[k] * (1 - fu) + sGrid[k + 1] * fu) * (1 - fv) + (sGrid[k + sNx] * (1 - fu) + sGrid[k + sNx + 1] * fu) * fv;
      if (a > 45 || a < -45) return a;
    }
    return rawSd(x, z);
  };
  // punto de la playa: metros desde el borde del paseo (t > 0: hacia el agua) y posición a lo largo
  const beachAt = (x, z, q) => { if (q.i < 0) return null; const s = q.i * T.ds; if (s < PROM.s0 - 2 || s > PROM.s1 + 2 || (x - T.x[q.i]) * T.lx[q.i] + (z - T.z[q.i]) * T.lz[q.i] < 0) return null; return { t: q.d - PROM.d, s, y: T.y[q.i] }; };
  const beach = (x, z) => beachAt(x, z, T.nearest(x, z, 6));
  const width = (s) => PROM.w * sstep(PROM.s0, PROM.s0 + 190, s) * (1 - sstep(PROM.s1 - 150, PROM.s1, s)) * (0.86 + 0.14 * Math.sin(s * 0.011));
  const sand = (s, t, yT) => { const w = width(s), y0 = SEA + (yT - 2.4 - SEA) * Math.min(1, w / 30); return t < w ? y0 + (SEA - y0) * Math.pow(Math.max(0, t) / Math.max(w, 1), 0.85) : Math.max(-7, SEA - (t - w) * (w > 8 ? 0.055 : 0.6)); };
  const bump = (x, z, c, r) => Math.hypot(x - c[0], z - c[1]) / r;
  const isla = (x, z) => { const a = Math.atan2(z - ISLA[1], x - ISLA[0]), q = bump(x, z, ISLA, 128 * (1 + 0.16 * Math.sin(a * 3 + 1) + 0.09 * Math.sin(a * 7))); return q > 1.3 ? -20 : -6 + 9 * sstep(1.12, 0.95, q) + 30 * sstep(0.98, 0.22, q) * (0.8 + 0.4 * fbm(x * 0.02, z * 0.02, 3)); };
  // otra orilla: explanada del puerto comercial y colinas
  const orilla = (x) => -690 - 260 * sstep(420, 1100, x) - 200 * sstep(-900, -1500, x) + 26 * Math.sin(x * 0.006) * sstep(380, 700, Math.abs(x + 260)) - 400 * sstep(1500, 2600, x);
  const far = (x, z) => { const d = orilla(x) - z; return d < 0 ? -20 : -4 + 7.6 * sstep(0, 5, d) + (16 + 150 * fbm(x * 0.0015 + 5, z * 0.0015, 5)) * sstep(250, 900, d); };
  const hill = (x, z) => {
    const d = z - (1100 + 380 * sstep(420, 900, x) - 60 * sstep(-500, -900, x)), w = Math.max(0, -x - 980), e = Math.hypot(x - 2380, (z - 1640) * 0.8);
    let h = 86 * sstep(0, 720, d) * (0.5 + 0.8 * fbm(x * 0.0022 + 3, z * 0.0022, 3)) + 40 * sstep(1.75, 0.8, bump(x, z, CASTILLO, 92)) + 64 * Math.exp(-((e / 330) ** 2));
    h += Math.max(0, d - 640) * 0.17 * (0.5 + fbm(x * 0.0012, z * 0.0012 + 7, 4)); return h + w * 0.13 * (0.45 + fbm(x * 0.0015 + 9, z * 0.0015, 4)) * sstep(-250, 100, z);
  };
  const natural = (x, z) => (x > 1000 && z > 1200) || x > 1500;
  const top = (x, z) => E(x, z) - 0.45 + hill(x, z);      // suelo de la ciudad
  const G = (x, z) => {
    const q = T.nearest(x, z, 6);
    const b = beachAt(x, z, q); if (b && b.t > -9) return Math.max(sand(b.s, b.t, b.y), isla(x, z)) - 0.3;
    const s = sd(x, z);
    if (s < 0 || (s < 17 && !natural(x, z))) return Math.max(-7, far(x, z), isla(x, z), natural(x, z) ? SEA + s * 0.3 : -7);
    let y = top(x, z); if (natural(x, z)) return Math.min(y, SEA + s * 0.42 + 3 * fbm(x * 0.03, z * 0.03, 3) * sstep(0, 12, s)); y -= 0.55 * (1 - sstep(29, 34, s));
    if (q.i >= 0 && q.d < 110) { const e = sstep(26, 90, q.d - T.hw[q.i]); y = (T.y[q.i] - 0.47) * (1 - e) + y * e; }
    return y;
  };
  return { G, sd, top, hill, far, E, SEA, beach, width, sand, natural, isla };
}
