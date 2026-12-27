// Porto Cidade: terreno (dársena pegada a la recta de meta, ladera del casco viejo, puerto de contenedores, otra orilla).
import { sstep, polySD, cityPlane, fbm } from './plan.js';

export const SEA = 0.9;                                 // nivel del agua
// muelle (borde del agua) de oeste a este; detrás, tierra
export const QUAY = [[-1500, -210], [-1060, -175], [-960, -122], [-760, -110], [-664, -74], [296, -74], [304, -48], [926, -48], [940, -94], [1262, -94], [1262, 214], [1418, 330], [1980, 330], [2060, 250], [2700, 170]];
const LAND = [[-9000, -260], ...QUAY, [9000, 120], [9000, 9000], [-9000, 9000]];
export function portoTerrain(T) {
  const sdRaw = polySD(LAND), E = cityPlane(T, -2400, -1600, 2900, 2600);
  const north = (x) => 1085 + 60 * Math.sin(x * 0.004) + 70 * sstep(700, 1300, x);
  // otra orilla del río: colinas
  const far = (x, z) => { const b = -1180 + 90 * Math.sin(x * 0.0021 + 1) + 40 * Math.sin(x * 0.0067), d = b - z; return d < 0 ? -20 : -4 + 5 * sstep(0, 14, d) + (12 + 115 * fbm(x * 0.0016 + 5, z * 0.0016, 5)) * sstep(10, 620, d); };
  // ladera del casco viejo, al norte (+z): sube en terrazas hasta el castillo; montes al fondo
  const hill = (x, z) => {
    const d = z - north(x), w = Math.max(0, -x - 1250), e = Math.max(0, x - 2300);
    let h = 78 * sstep(0, 620, d) * (0.55 + 0.75 * fbm(x * 0.0022 + 3, z * 0.0022, 3)) + 30 * Math.exp(-(((x - 230) / 170) ** 2 + ((z - 1560) / 150) ** 2));
    h += Math.max(0, d - 650) * 0.16 * (0.5 + fbm(x * 0.0012, z * 0.0012 + 7, 4)); h += (w * 0.09 + e * 0.05) * (0.5 + fbm(x * 0.0015 + 9, z * 0.0015, 4)); return h;
  };
  const sd = (x, z) => sdRaw(x, z);
  const top = (x, z) => E(x, z) - 0.45 + hill(x, z);      // suelo de la ciudad
  const G = (x, z) => {
    const s = sd(x, z);
    if (s < 17) return s < -500 ? Math.max(-7, far(x, z)) : -7;
    let y = top(x, z) - 0.55 * (1 - sstep(29, 34, s)); const q = T.nearest(x, z, 4);
    if (q.i >= 0) { const e = sstep(26, 90, q.d - T.hw[q.i]); y = (T.y[q.i] - 0.47) * (1 - e) + y * e; }
    return y;
  };
  return { G, sd, top, hill, far, E, SEA };
}
