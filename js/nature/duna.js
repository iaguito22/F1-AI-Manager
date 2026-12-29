// Duna Brava: mar, playa con casetas de colores, faro en el cabo, pasarelas y empalizadas entre las dunas, y la afición subida a ellas.
import * as THREE from 'three';
import { rng, noise2 } from './noise.js';
import { Kit, PAINT, METAL, GLASS } from './kit.js';
import { birds, crowd } from './life.js';
import { beside, wearLine, wearDisc, clearing, fanHill, at, TEAM_FLAGS, COLORS } from './places.js';
import { sailboats } from './campus.js';
import { Water } from '../city/water.js';
import { MAR, FARO, CASETAS, PASEO, costa } from './dunaMap.js';

// aficionados en lo alto de las dunas: [estación, lado, distancia a la valla, radio, personas]
const FANS = [[690, 1, 14, 26, 240], [1010, -1, 12, 24, 200], [1290, 1, 13, 26, 240], [1720, 1, 11, 26, 280], [1930, -1, 11, 24, 240], [2150, 1, 11, 26, 280], [2330, -1, 11, 24, 240], [2700, -1, 12, 24, 220], [2960, 1, 12, 26, 260], [3230, 1, 12, 24, 200]];
const SENDAS = [[[-560, 850], [-600, 838], [-650, 822], [-684, 808]], [[-330, 840], [-338, 822], [-352, 806]], [[330, 962], [345, 930], [338, 880], [352, 820], [345, 760], [330, 690]], [[-120, 890], [-104, 868], [-112, 836], [-100, 812]]];
const VIVOS = [[0.62, 0.05, 0.04], [0.85, 0.5, 0.03], [0.03, 0.16, 0.5], [0.03, 0.34, 0.18], [0.02, 0.38, 0.46], [0.75, 0.2, 0.04], [0.5, 0.06, 0.24], [0.2, 0.42, 0.6]], CAL = [0.8, 0.79, 0.74];

export function design(nat, ctx) {
  for (const [s, side, off, r] of FANS) { const p = beside(ctx, s, side, off + r * 0.7); clearing(nat, p[0], p[2], r * 1.2, r * 2); }
  clearing(nat, FARO[0], FARO[1], 60, 90); for (const [x, z] of PASEO) clearing(nat, x, z, 50, 80);
  for (const l of [PASEO, ...SENDAS]) wearLine(nat, l, 2.4, 0.5); wearDisc(nat, FARO[0], FARO[1], 18, 0.5);
  nat.blockR = [[FARO[0], FARO[1], 7], [FARO[0] + 15, FARO[1] - 5, 9]];
}

// recorre una línea a pasos iguales: f(x, z, rumbo, distancia)
function along(pts, step, f) { let d = 0, q = 0; for (let i = 1; i < pts.length; i++) { const [a, b] = pts[i - 1], [c, e] = pts[i], L = Math.hypot(c - a, e - b), w = Math.atan2(c - a, e - b); while (q <= d + L) { const t = (q - d) / L; f(a + (c - a) * t, b + (e - b) * t, w, q); q += step; } d += L; } }

// caseta de baño: tablas a rayas, tejado a dos aguas y tres peldaños. Mira a −z local
function caseta(k, c, r) {
  const w = 2.1 + r() * 0.3, d = 2.5, h = 2.05, y = 0.55, bl = PAINT(...CAL, { r: 0.7 }), co = PAINT(...c, { r: 0.65 }), n = 7, liso = r() < 0.35, te = PAINT(...(r() < 0.6 ? c.map((v) => v * 0.7) : [0.42, 0.4, 0.36]), { r: 0.8 }), rise = 0.75;
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(a * (w / 2 - 0.12), -0.6, b * (d / 2 - 0.12), 0.16, 0.65 + y, 0.16, { l: 'tablaOscura' }, 'nsew');
  k.box(0, y - 0.12, -0.35, w + 0.1, 0.12, d + 0.9, { l: 'tablaClara', c: [1, 0.9, 0.75] }, 'nsewtb');
  for (const s of [-1, 1]) for (let q = 0; q < n; q++) { const x0 = -w / 2 + w * q / n, x1 = x0 + w / n, m = !liso && q % 2 ? bl : co, z = s * d / 2, top = (x) => y + h + rise * (1 - Math.abs(x) / (w / 2)), P = [[x0, y, z], [x1, y, z], [x1, top(x1), z], [x0, top(x0), z]]; k.face(s > 0 ? P : P.reverse(), m); }
  for (const s of [-1, 1]) for (let q = 0; q < 6; q++) { const z0 = -d / 2 + d * q / 6, z1 = z0 + d / 6, P = [[s * w / 2, y, z1], [s * w / 2, y, z0], [s * w / 2, y + h, z0], [s * w / 2, y + h, z1]]; k.face(s > 0 ? P : P.reverse(), !liso && q % 2 ? bl : co); }
  k.gable(0, y + h, 0, w, d, rise, 0.2, te, bl, 0.07); k.box(0, y, -d / 2 - 0.03, 0.8, 1.75, 0.05, liso ? bl : PAINT(...c.map((v) => v * 0.55)), 'nsewt'); k.box(0.28, y + 0.85, -d / 2 - 0.07, 0.06, 0.06, 0.05, METAL);
  for (let q = 0; q < 2; q++) k.box(0, y - 0.32 - q * 0.22, -d / 2 - 0.95 - q * 0.28, 0.9, 0.07, 0.28, { l: 'tablaClara', c: [1, 0.9, 0.75] }, 'nsewtb');
}

function faro(k, x, y, z) {
  const H = 25, R = (h) => 3.5 - 1.25 * h / H, bl = PAINT(...CAL, { r: 0.55 }), rj = PAINT(0.58, 0.035, 0.03, { r: 0.5 }), hi = PAINT(0.05, 0.055, 0.06, { r: 0.45 }), n = 28;
  k.push(x, y, z); k.cyl(0, -4, 0, 5.4, 5.2, 4.7, 24, { l: 'piedra', c: [1.5, 1.4, 1.25] }); const B = [0, 5, 10, 15, 20, H];
  for (let q = 0; q < 5; q++) k.cyl(0, 0.6 + B[q], 0, R(B[q]), R(B[q + 1]), B[q + 1] - B[q], n, q % 2 ? rj : bl, false);
  for (const [a, h] of [[0.4, 3], [1.9, 8], [3.4, 13], [4.9, 18]]) { k.push(0, 0.6 + h, 0, a); k.box(0, 0, R(h) - 0.12, 0.8, 1.35, 0.25, bl); k.box(0, 0.15, R(h) - 0.02, 0.5, 1.0, 0.2, GLASS, 's'); k.pop(); }
  const t = H + 0.6; k.cyl(0, t, 0, 2.3, 3.3, 0.5, n, bl); k.cyl(0, t + 0.5, 0, 3.35, 3.35, 0.16, n, hi);
  for (let q = 0; q < 20; q++) { const a = q / 20 * 6.2832, b = (q + 1) / 20 * 6.2832, c = [Math.cos(a) * 3.2, Math.sin(a) * 3.2], e = [Math.cos(b) * 3.2, Math.sin(b) * 3.2]; k.beam([c[0], t + 0.6, c[1]], [c[0], t + 1.75, c[1]], 0.05, 0.05, hi); for (const h of [1.2, 1.75]) k.beam([c[0], t + h, c[1]], [e[0], t + h, e[1]], 0.05, 0.05, hi); }
  k.cyl(0, t + 0.6, 0, 1.75, 1.75, 1.1, n, rj, false); k.cyl(0, t + 1.7, 0, 0.75, 0.75, 1.9, 14, { c: [1, 0.86, 0.55], r: 0.3, e: 2.2 }); for (let q = 0; q < 12; q++) { const a = q / 12 * 6.2832; k.beam([Math.cos(a) * 1.7, t + 1.7, Math.sin(a) * 1.7], [Math.cos(a) * 1.7, t + 3.9, Math.sin(a) * 1.7], 0.07, 0.07, hi); }
  k.cyl(0, t + 3.9, 0, 2.05, 1.9, 0.25, n, rj); k.cyl(0, t + 4.15, 0, 1.9, 0.25, 1.35, n, rj); k.cyl(0, t + 5.4, 0, 0.12, 0.05, 1.6, 6, hi); k.pop();
  // casa del farero, con su cercado de cal
  const cal = PAINT(...CAL, { r: 0.85 }), az = PAINT(0.03, 0.16, 0.4, { r: 0.5 }); k.push(x + 15, y, z - 5, 0.35); k.box(0, -3, 0, 11, 6.1, 6.6, cal); k.gable(0, 3.1, 0, 6.6, 11, 1, 0, cal, cal, 0.01); k.pop();
  k.push(x + 15, y, z - 5, 0.35 + Math.PI / 2); k.tri(0, 3.1, 5.5, 6.6, 1.9, 1, cal); k.tri(0, 3.1, -5.5, 6.6, 1.9, -1, cal); k.gable(0, 3.1, 0, 6.6, 11, 1.9, 0.45, { l: 'teja', c: [1.35, 0.85, 0.65] }, cal, 0.18); k.box(1.3, 3.6, 3, 0.8, 2.6, 0.8, cal);
  for (const s of [-1, 1]) for (const q of [-3.6, -1.2, 1.2, 3.6]) { k.box(s * 3.32, q === 1.2 ? 0.05 : 0.95, q, 0.08, q === 1.2 ? 2.1 : 1.15, 0.95, q === 1.2 ? az : GLASS, 'ew'); if (q !== 1.2) for (const e of [-0.72, 0.72]) k.box(s * 3.35, 0.9, q + e, 0.09, 1.25, 0.45, az); } k.pop();
}

export function decorate(nat, ctx, kitMat) {
  const { T, world, scene } = ctx, Y = world.meshY, r = rng(5150), g = nat.group, low = ctx.quality === 'low', add = (k, o) => { if (!k.empty) g.add(k.mesh(kitMat, o)); }; nat.extraTrees = [];
  const alta = (x, z, R) => Math.max(...[[0, 0], [R, 0], [-R, 0], [0, R], [0, -R]].map(([a, b]) => Y(x + a, z + b))), madera = { l: 'tablaClara', c: [0.95, 0.88, 0.78] }, vieja = { l: 'tablaOscura', c: [1.7, 1.55, 1.35], s: 1 };
  // --- mar
  nat.waterY = (x, z) => (costa(x, z) < 10 ? MAR : -1e9); world.isSea = (x, z, R = 0) => costa(x, z) < R + 26;
  const W = new Water(scene, world.renderer, { y: MAR, ground: nat.terrain.H, box: [-1700, -1100, 1900, 2100], res: low ? 512 : 1024, amp: 0.5, chop: 1.15, deep: '#0b3448', mid: '#1f6276', shallow: '#8fb9a4', sky: ['#c4d2dc', '#5f86ad'], reflect: 0, clar: 4.2, shore: 1.25 }); W.mesh.matrixAutoUpdate = true; nat.updates.push((dt, cam) => W.update(dt, cam));
  sailboats(nat, kitMat, MAR, [[-1250, 500, 90, 1.4], [-1000, 1050, 120, -1.3], [-300, 1420, 140, 1.6], [-1500, 900, 160, 1.2], [400, 1500, 110, -1.5]]);
  { const k = new Kit(); faro(k, FARO[0], alta(FARO[0], FARO[1], 4) + 0.1, FARO[1]); add(k, { occlude: true }); }
  // --- casetas, de espaldas a la pista y mirando al mar
  {
    const k = new Kit(), gente = []; let n = 0; along(CASETAS, 3.9, (x, z, w, d) => { if (Math.floor(d / 3.9) % 11 > 8) return; const y = Math.min(Y(x, z), Y(x + 1, z + 1), Y(x - 1, z - 1)); k.push(x + (r() - 0.5) * 0.3, y - 0.02, z + (r() - 0.5) * 0.6, w - Math.PI / 2 + Math.PI + (r() - 0.5) * 0.06); caseta(k, VIVOS[(n++ * 5 + Math.floor(r() * 3)) % VIVOS.length], r); k.pop(); nat.blockR.push([x, z, 2.2]); if (r() < 0.5) gente.push([x + (r() - 0.5) * 5, 0, z + 4 + r() * 12, r() * 6.28]); }); add(k);
    // sombrillas, toallas y barcas en la arena
    const p = new Kit(); along(CASETAS, 9, (x, z) => { for (let q = 0; q < 2; q++) { const a = x + (r() - 0.5) * 9, b = z + 9 + r() * 22; if (costa(a, b) < 16) continue; const c = VIVOS[Math.floor(r() * 8)], y = Y(a, b); if (r() < 0.6) { p.cyl(a, y - 0.3, b, 0.03, 0.03, 2.4, 5, METAL, false); for (let e = 0; e < 8; e++) { const u = e / 8 * 6.2832, v = (e + 1) / 8 * 6.2832; p.face([[a, y + 2.35, b], [a + Math.cos(v) * 1.15, y + 1.9, b + Math.sin(v) * 1.15], [a + Math.cos(u) * 1.15, y + 1.9, b + Math.sin(u) * 1.15]], PAINT(...(e % 2 ? CAL : c), { r: 0.8 }), null, true); } } p.push(a + 1, y + 0.03, b + 0.6, r() * 6.28); p.box(0, 0, 0, 0.9, 0.03, 1.8, PAINT(...c, { r: 0.95 }), 't'); p.pop(); gente.push([a + 0.8, 0, b - 0.4, r() * 6.28]); } });
    for (const [x, z, w] of [[-470, 884, 0.4], [-462, 889, 0.5], [-455, 893, 0.3], [70, 985, 1.2], [78, 988, 1.1]]) { const c = VIVOS[Math.floor(r() * 8)]; p.push(x, Y(x, z), z, w); p.mul(new THREE.Matrix4().makeRotationZ(0.16)); const S = [[-2.4, 0.1, 0.5], [-1.4, 0.75, 0.05], [0, 0.9, 0], [1.4, 0.75, 0.05], [2.6, 0.05, 0.65]]; for (let q = 1; q < 5; q++) { const [za, wa, ya] = S[q - 1], [zb, wb, yb] = S[q]; for (const s of [-1, 1]) { const P = [[s * wa * 0.55, ya, za], [s * wb * 0.55, yb, zb], [s * wb, yb * 0.6 + 0.72, zb], [s * wa, ya * 0.6 + 0.72, za]]; p.face(P, PAINT(...c), null, true); } p.face([[-wa * 0.55, ya, za], [wa * 0.55, ya, za], [wb * 0.55, yb, zb], [-wb * 0.55, yb, zb]], PAINT(...CAL), null, true); } p.box(0, 0.5, 0, 1.6, 0.05, 0.25, madera); p.pop(); p.pop(); }
    add(p); crowd(g, gente.map(([x, , z, w]) => [x, Y(x, z), z, w]), 71);
  }
  // --- pasarelas de madera sobre la arena, con barandilla de cuerda
  { const k = new Kit(); for (const l of [PASEO, ...SENDAS]) { let a = null; along(l, 2, (x, z, w, d) => { if (nat.edgeRaw(x, z) < 3) { a = null; return; } const y = Y(x, z) + 0.34, s = Math.cos(w), c = -Math.sin(w), L = [x + s * 0.95, y, z + c * 0.95], R = [x - s * 0.95, y, z - c * 0.95]; if (a) { k.face([a.R, a.L, L, R], madera, null, true); if (a.p) for (const [u, v] of [[a.L, L], [a.R, R]]) k.beam([u[0], u[1] + 0.85, u[2]], [v[0], v[1] + 0.85, v[2]], 0.04, 0.04, vieja); } for (const q of [L, R]) k.box(q[0], y - 0.9, q[2], 0.11, 1.85, 0.11, vieja, 'nsewt'); a = { L, R, p: 1 }; }); } add(k); }
  // --- empalizadas que sujetan la arena: listones desiguales en la cara de las dunas junto a las eses
  {
    const k = new Kit(), lis = low ? 0.5 : 0.26; for (let q = 0; q < 46; q++) { const s = 1340 + r() * 1230, sd = r() < 0.5 ? 1 : -1, L = 12 + r() * 16, o = 3.5 + r() * 9, inc = (r() - 0.5) * 0.35; for (let u = 0; u < L; u += lis) { const p = at(T, s + u, sd * (world.barrier(T.wrap(s + u), sd) + o + u * inc)); if (nat.edgeRaw(p[0], p[2]) < 2) continue; const y = Y(p[0], p[2]), h = 0.85 + 0.35 * r(); k.box(p[0], y - 0.3, p[2], 0.05, h + 0.3, 0.05, vieja, 'nsew'); } } add(k, { shadow: !low });
  }
  // --- la afición, en las dunas
  { const k = new Kit(); FANS.forEach(([s, side, off, rr, n], q) => nat.smokes.push(...fanHill(nat, ctx, k, { s, side, off, r: rr, n: low ? n >> 1 : n, tents: 4, seed: 90 + q, flagsN: 11 }))); add(k); }
  // mangas de viento y banderas del paseo
  { along(PASEO, 34, (x, z, w, d) => { nat.flagList.push([x, Y(x, z), z - 2.2, 7.5, 1.5, ...TEAM_FLAGS[Math.floor(d / 34) % 12].slice(0, 3), 3]); }); for (const s of [1420, 1760, 2050, 2280]) { const sd = s % 3 ? 1 : -1, p = beside(ctx, s, sd, 3); nat.flagList.push([p[0], Y(p[0], p[2]), p[2], 6.5, 2.4, COLORS.rojo, COLORS.blanco, COLORS.rojo, 0]); } }
  birds(g, [[-560, 26, 860, 60, 16, 1.2], [-250, 30, 960, 90, 18, 1.2], [200, 45, 700, 90, 12, 1.1], [-850, 24, 300, 70, 14, 1.2], [500, 60, 900, 120, 12, 1.1]]);
}
