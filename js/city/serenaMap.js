// Punta Serena: lo que el mapa natural tiene que saber antes de plantar (claros, huecos de pueblo y caminos, olivares).
import { clearing, wearLine, wearDisc, fanHill, beside } from '../nature/places.js';
import { Kit } from '../nature/kit.js';
import { birds } from '../nature/life.js';
import { noise2, sstep, rng } from '../nature/noise.js';
import { planPueblo } from './pueblo.js';
import { acantilados } from './costaMalla.js';
import { PUEBLO, TEMPLO, FARO, CABO, playa } from './serena.js';

export const VILLA = [-330, 640], MOLINOS = [[-508, 392], [-474, 378], [-438, 366]];
// masías: x, z, rumbo, casas
export const MASIAS = [[-300, 190, 0.3, 3], [70, 345, -0.4, 3], [-820, 470, 0.9, 2], [560, 190, 0.1, 3], [-60, 700, 0.5, 2], [330, 640, -0.3, 2], [-930, 150, 0.4, 3]];
// laderas con afición: tiendas, sombrillas y banderas
const CORROS = [{ s: 690, side: -1, off: 13, r: 32, n: 300 }, { s: 1290, side: -1, off: 12, r: 26, n: 260 }, { s: 3340, side: -1, off: 13, r: 34, n: 340 }, { s: 4120, side: -1, off: 13, r: 28, n: 260 }, { s: 4400, side: 1, off: 14, r: 34, n: 360 }, { s: 5230, side: -1, off: 13, r: 34, n: 340 }, { s: 5560, side: 1, off: 13, r: 30, n: 260 }];
// olivar en bancales entre el templo y el pueblo, y otro al oeste; viñas en la loma de la villa
export const olivar = (x, z) => sstep(-0.25, 0.1, noise2(x / 150, z / 150, 61)) * (x > 60 && x < 610 && z > 470 && z < 800 ? 1 : x > -560 && x < -120 && z > 130 && z < 330 ? 1 : x > 420 && x < 900 && z > 90 && z < 330 ? 1 : 0);
export const vinas = (x, z) => { const d = Math.hypot((x - VILLA[0]) / 1.35, z - VILLA[1]); return d > 34 && d < 92 && z > 520 ? 1 : 0; };
export function design(nat, ctx) {
  const { world } = ctx, r = rng(5150), S = nat.sitio = { pueblo: planPueblo(ctx, nat.mar) }, occ = S.pueblo.occ, E = nat.edgeRaw, T = ctx.T;
  clearing(nat, ...PUEBLO, 40, 90); clearing(nat, TEMPLO[0], TEMPLO[1], 62, 130); clearing(nat, ...FARO, 40, 90); clearing(nat, ...CABO, 34, 70); clearing(nat, ...VILLA, 30, 60);
  S.corros = CORROS.map((c) => { const p = beside(ctx, c.s, c.side, c.off + c.r * 0.7); clearing(nat, p[0], p[2], c.r * 0.9, c.r * 1.5); return [p[0], p[2], c.r * 1.05]; }); nat.blockR = [[...VILLA, 32], [...FARO, 16], [TEMPLO[0], TEMPLO[1], 24]]; for (const [x, z] of MASIAS) { clearing(nat, x, z, 24, 46); nat.blockR.push([x, z, 15]); S.corros.push([x, z, 21]); } for (const [x, z] of MOLINOS) { clearing(nat, x, z, 24, 50); nat.blockR.push([x, z, 6]); S.corros.push([x, z, 14]); }
  // encima del túnel, en la galería y junto a las bocas no crece nada alto; en el cortado, tampoco
  const [t0, t1] = T.meta.tunnel, tunel = (x, z) => { const q = world.nearest(x, z, 5); if (q.i < 0 || q.d > 34) return false; const s = q.i * T.ds, lat = (x - T.x[q.i]) * T.lx[q.i] + (z - T.z[q.i]) * T.lz[q.i], m = Math.min(Math.abs(T.rel(t0, s)), Math.abs(T.rel(t1, s))); return (T.inTunnel(s) && (Math.abs(lat) < 14 || (lat > 0 && s > 2270))) || m < 14; };
  // entre la pista y el mar, solo bosquetes sueltos: que se vea el agua
  const vista = (x, z) => { const s = nat.mar.sd(x, z); if (s > 200 || Math.hypot(x - CABO[0], z - CABO[1]) < 120) return 1; const q = world.nearest(x, z, 6); return q.i < 0 || q.d > 220 ? 1 : 1 - nat.mar.hacia(x, z, q.i) * sstep(200, 140, s) * (noise2(x / 38, z / 38, 64) > 0.42 ? 0.25 : 1); };
  nat.ocupado = (x, z) => (occ.at(x, z) !== 255 && occ.at(x, z) > 1) || (nat.mar.sd(x, z) < 13.5 && !playa(x, z)) || tunel(x, z);
  nat.openAt = (x, z) => { if (tunel(x, z)) return 0; if (nat.ocupado(x, z) || olivar(x, z) > 0.4 || vinas(x, z)) return 0; const [a, b] = PUEBLO, d = Math.hypot(x - a, z - b); return (d < 230 ? 1 - 0.75 * S.pueblo.lleno(x, z, 40) : 1) * (1 - playa(x, z)) * vista(x, z); };
  const X = nat.extraTrees ||= [], ok = (x, z, m) => E(x, z) > m && !S.corros.some((c) => (c[0] - x) ** 2 + (c[1] - z) ** 2 < c[2] * c[2]) && !nat.ocupado(x, z) && nat.mar.sd(x, z) > 16;
  for (let x = -600; x < 920; x += 8.2) for (let z = 90; z < 820; z += 8.2) { const a = x + (r() - 0.5) * 2, b = z + (r() - 0.5) * 2; if (olivar(a, b) < 0.5 || !ok(a, b, 15) || r() < 0.1 || Math.hypot(a - TEMPLO[0], b - TEMPLO[1]) < 64) continue; X.push([a, b, 'olivo', 0.75 + r() * 0.5]); }
  // cipreses: avenida de la villa, corro del templo y sueltos por el pueblo; buganvillas y limoneros entre las casas
  for (let k = 0; k < 26; k++) for (const s of [-1, 1]) { const a = VILLA[0] + 18 + k * 7.5, b = VILLA[1] - 14 - k * 2.2 + s * 4.2; if (ok(a, b, 10)) X.push([a, b, 'cipres', 0.75 + r() * 0.3]); }
  for (let k = 0; k < 22; k++) { const a = k / 22 * 6.283, d = 46 + (k % 3) * 5; if (k % 11 < 6) X.push([TEMPLO[0] + Math.cos(a) * d * 1.2, TEMPLO[1] + Math.sin(a) * d, 'cipres', 0.6 + r() * 0.3]); }
  for (const c of S.pueblo.casas) for (let q = 0; q < 2; q++) { const a = r() * 6.283, d = 5.5 + r() * 5, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; if (!ok(x, z, 8) || occ.at(x, z)) continue; const u = r(), w = 1 - Math.min(1, c.f); X.push([x, z, u < 0.3 ? 'buganvilla' : u < 0.42 ? 'cipres' : u < 0.62 + 0.2 * w ? 'limonero' : u < 0.8 ? 'adelfa' : u < 0.9 ? 'olivo' : 'pinoJoven', u < 0.3 ? 0.6 + r() * 0.6 : 0.55 + r() * 0.45]); occ.disc(x, z, 1.4, 6); }
  // garriga: matas bajas a corros por los claros
  for (let x = -1500; x < 1240; x += 9) for (let z = -120; z < 1000; z += 9) { const a = x + r() * 8, b = z + r() * 8, n = noise2(a / 46, b / 46, 63); if (n < 0.05 || r() > 0.25 + n * 0.9 || !ok(a, b, 7) || playa(a, b) > 0.2 || olivar(a, b) > 0.3 || vinas(a, b) || tunel(a, b) || world.trackDist(a, b) > 420 || (ctx.occFree && !ctx.occFree(a, b, 2))) continue; X.push([a, b, r() < 0.86 ? 'lentisco' : 'olivo', 0.4 + r() * 0.6]); }
  for (const [x, z] of MASIAS) for (let k = 0; k < 17; k++) { const a = k / 17 * 6.283 + r() * 0.2, d = 18 + r() * 5, X1 = x + Math.cos(a) * d, Z1 = z + Math.sin(a) * d; if (E(X1, Z1) < 8 || r() < 0.25) continue; X.push([X1, Z1, k % 5 < 2 ? 'cipres' : k % 5 === 2 ? 'pino' : k % 5 === 3 ? 'olivo' : 'limonero', 0.7 + r() * 0.4]); }
  // adelfas y buganvillas junto a la pista, a manchas
  for (const sd of [1, -1]) for (let s = 0; s < T.L; s += 3.4) { if (T.inTunnel(s) || (s > 1780 && s < 2580) || noise2(s / 60, sd * 4, 77) < 0.12) continue; const p = T.pos(s, sd * (world.barrier(s, sd) + 5.5 + r() * 2)); if (E(p[0], p[2]) < 4.5 || nat.mar.sd(p[0], p[2]) < 14 || (ctx.occFree && !ctx.occFree(p[0], p[2], 2))) continue; X.push([p[0], p[2], noise2(s / 130, sd * 9, 78) > 0 ? 'adelfa' : 'lentisco', 0.55 + r() * 0.4]); }
  wearDisc(nat, TEMPLO[0], TEMPLO[1], 34, 0.75); wearDisc(nat, FARO[0], FARO[1], 26, 0.7); wearDisc(nat, VILLA[0], VILLA[1], 28, 0.7); wearDisc(nat, ...CABO, 24, 0.6);
  S.caminos = [[[470, 520], [420, 470], [372, 448], [TEMPLO[0] + 14, TEMPLO[1] + 14]], [[VILLA[0] + 14, VILLA[1] - 12], [VILLA[0] + 210, VILLA[1] - 72]], [[-800, 800], [-860, 822], [FARO[0] + 10, FARO[1] - 6]], [[560, 470], [600, 520], [640, 560]]]; for (const c of S.caminos) wearLine(nat, c, 4.5, 0.95);
}
export function decorate(nat, ctx, kitMat) {
  const k = new Kit(); nat.flagList ||= []; CORROS.forEach((c, i) => nat.smokes.push(...fanHill(nat, ctx, k, { ...c, seed: 40 + i, tents: 9, flagsN: 11 }))); if (!k.empty) nat.group.add(k.mesh(kitMat)); void birds;
  // la roca va antes que el bosque: en las repisas del cortado crecen matas y algún pino torcido
  nat.roca = acantilados(nat, ctx); const r = rng(6161); for (const [x, y, z, m] of nat.roca.repisas) nat.extraTrees.push([x, z, m > 14 && r() < 0.07 ? 'pinoJoven' : r() < 0.88 ? 'lentisco' : 'olivo', 0.4 + r() * r() * 0.75, y]);
}
