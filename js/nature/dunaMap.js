// Duna Brava: línea de costa, faro y playa de casetas (sin three.js: también lo usa el generador del relieve)
import { sstep, noise2, polyDist } from './noise.js';
export const MAR = -1.5;
// orilla, de norte a sur y luego hacia el este; el mar queda al oeste y al sur
const COSTA = [[-3200, -12000], [-1900, -3200], [-1360, -1300], [-1180, -600], [-1060, -60], [-930, 330], [-760, 640], [-690, 770], [-640, 905], [-520, 948], [-380, 930], [-180, 985], [180, 1040], [700, 1080], [1500, 1140], [3000, 1500], [12000, 2600]];
export const FARO = [-700, 806];                                    // cabo bajo, de frente al bajar hacia la horquilla de la playa
export const CASETAS = [[-430, 868], [-330, 862], [-230, 882], [-120, 914], [20, 948], [150, 968]];   // hilera, por encima de la marea
export const PASEO = [[-560, 850], [-430, 846], [-330, 840], [-230, 858], [-120, 890], [20, 923], [160, 943], [330, 962]];
// distancia con signo a la orilla (negativa: mar)
export function costa(x, z) {
  const p = polyDist(COSTA, x, z), n = 9 * noise2(x / 130, z / 130, 81) + 3 * noise2(x / 37, z / 37, 82), s = -p.d * p.side + n, c = 66 - Math.hypot(x - FARO[0], z - FARO[1]) + n * 0.6;   // el cabo del faro asoma de la playa
  const k = 26, q = Math.max(0, 1 - Math.abs(s - c) / k); return Math.max(s, c) + q * q * k * 0.25;
}
// perfil de playa: fondo tendido, arena y pie de la primera duna
export const playa = (s) => (s < 0 ? MAR + Math.max(-26, s * 0.028) : MAR + 0.034 * Math.min(s, 52) + 0.30 * Math.max(0, s - 52));
// eses entre dunas: 1 donde la arena se arrima a la pista
export const eses = (x, z) => sstep(300, 390, z) * sstep(860, 760, x) * sstep(-250, -170, x);
