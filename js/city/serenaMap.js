// Punta Serena: lo que el mapa natural tiene que saber antes de plantar (claros, huecos de pueblo y caminos, olivares).
import { clearing, wearLine, wearDisc } from '../nature/places.js';
import { noise2, sstep, rng } from '../nature/noise.js';
import { planPueblo } from './pueblo.js';
import { PUEBLO, TEMPLO, FARO, CABO, playa } from './serena.js';

export const VILLA = [-330, 640];
// olivar en bancales entre el templo y el pueblo, y otro al oeste; viñas en la loma de la villa
export const olivar = (x, z) => sstep(-0.25, 0.1, noise2(x / 150, z / 150, 61)) * (x > 60 && x < 610 && z > 470 && z < 800 ? 1 : x > -560 && x < -120 && z > 130 && z < 330 ? 1 : x > 420 && x < 900 && z > 90 && z < 330 ? 1 : 0);
export const vinas = (x, z) => { const d = Math.hypot((x - VILLA[0]) / 1.35, z - VILLA[1]); return d > 34 && d < 92 && z > 520 ? 1 : 0; };
export function design(nat, ctx) {
  const { world } = ctx, r = rng(5150), S = nat.sitio = { pueblo: planPueblo(ctx, nat.mar) }, occ = S.pueblo.occ, E = nat.edgeRaw, T = ctx.T;
  clearing(nat, ...PUEBLO, 40, 90); clearing(nat, ...TEMPLO, 34, 62); clearing(nat, ...FARO, 30, 60); clearing(nat, ...CABO, 34, 70); clearing(nat, ...VILLA, 30, 60);
  nat.ocupado = (x, z) => occ.at(x, z) !== 255 && occ.at(x, z) > 1;
  nat.openAt = (x, z) => { if (nat.ocupado(x, z) || olivar(x, z) > 0.4 || vinas(x, z)) return 0; const [a, b] = PUEBLO, d = Math.hypot(x - a, z - b); return (d < 230 ? 1 - 0.75 * S.pueblo.lleno(x, z, 40) : 1) * (1 - playa(x, z)); };
  const X = nat.extraTrees ||= [], ok = (x, z, m) => E(x, z) > m && !nat.ocupado(x, z) && nat.mar.sd(x, z) > 16;
  for (let x = -600; x < 920; x += 8.2) for (let z = 90; z < 820; z += 8.2) { const a = x + (r() - 0.5) * 2, b = z + (r() - 0.5) * 2; if (olivar(a, b) < 0.5 || !ok(a, b, 15) || r() < 0.1 || Math.hypot(a - TEMPLO[0], b - TEMPLO[1]) < 60) continue; X.push([a, b, 'olivo', 0.75 + r() * 0.5]); }
  // cipreses: avenida de la villa, corro del templo y sueltos por el pueblo; buganvillas y limoneros entre las casas
  for (let k = 0; k < 26; k++) for (const s of [-1, 1]) { const a = VILLA[0] + 18 + k * 7.5, b = VILLA[1] - 14 - k * 2.2 + s * 4.2; if (ok(a, b, 10)) X.push([a, b, 'cipres', 0.75 + r() * 0.3]); }
  for (let k = 0; k < 22; k++) { const a = k / 22 * 6.283, d = 40 + (k % 3) * 3; X.push([TEMPLO[0] + Math.cos(a) * d * 1.2, TEMPLO[1] + Math.sin(a) * d, k % 4 === 0 ? 'pino' : 'cipres', 0.7 + r() * 0.35]); }
  for (const c of S.pueblo.casas) for (let q = 0; q < 2; q++) { const a = r() * 6.283, d = 5.5 + r() * 5, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; if (!ok(x, z, 8) || occ.at(x, z)) continue; const u = r(), w = 1 - Math.min(1, c.f); X.push([x, z, u < 0.3 ? 'buganvilla' : u < 0.42 ? 'cipres' : u < 0.62 + 0.2 * w ? 'limonero' : u < 0.8 ? 'adelfa' : u < 0.9 ? 'olivo' : 'pinoJoven', u < 0.3 ? 0.6 + r() * 0.6 : 0.55 + r() * 0.45]); occ.disc(x, z, 1.4, 6); }
  // adelfas y buganvillas junto a la pista, a manchas
  for (const sd of [1, -1]) for (let s = 0; s < T.L; s += 3.4) { if (T.inTunnel(s) || (s > 1780 && s < 2580) || noise2(s / 60, sd * 4, 77) < 0.12) continue; const p = T.pos(s, sd * (world.barrier(s, sd) + 5.5 + r() * 2)); if (E(p[0], p[2]) < 4.5 || nat.mar.sd(p[0], p[2]) < 14 || (ctx.occFree && !ctx.occFree(p[0], p[2], 2))) continue; X.push([p[0], p[2], noise2(s / 130, sd * 9, 78) > 0 ? 'adelfa' : 'lentisco', 0.55 + r() * 0.4]); }
  wearDisc(nat, TEMPLO[0], TEMPLO[1], 34, 0.75); wearDisc(nat, FARO[0], FARO[1], 26, 0.7); wearDisc(nat, VILLA[0], VILLA[1], 28, 0.7); wearDisc(nat, ...CABO, 24, 0.6);
  S.caminos = [[[470, 520], [420, 470], [372, 448], [TEMPLO[0] + 14, TEMPLO[1] + 14]], [[VILLA[0] + 14, VILLA[1] - 12], [VILLA[0] + 210, VILLA[1] - 72]], [[-800, 800], [-860, 822], [FARO[0] + 10, FARO[1] - 6]], [[560, 470], [600, 520], [640, 560]]]; for (const c of S.caminos) wearLine(nat, c, 4.5, 0.95);
}
export function decorate() {}
