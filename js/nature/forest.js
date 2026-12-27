// Val d'Ambre: río con puentes de piedra y molino, pueblo de pizarra, viñedos con su château, viaducto con tren, globos,
// bruma baja, hojas que caen y hojas que levantan los coches.
import * as THREE from 'three';
import { rng, clamp, polyDist, sstep } from './noise.js';
import { RIVERS } from './layout.js';
import { Kit, church, viaduct, ribbon, windowAt, PAINT, METAL, GLASS } from './kit.js';
import { waterMaterial, river } from './water.js';
import { birds, crowd } from './life.js';
import { beside, wearLine, clearing, fanHill, fence, bales, cows, TEAM_FLAGS } from './places.js';
import { stoneHouse, chateau, mill, archBridge, train, vineyard, balloons } from './burgundy.js';
import { mist, fallingLeaves, kickedLeaves } from './air.js';

const STREET = [[-330, 262], [-210, 300], [-80, 300], [40, 330], [150, 385], [250, 440], [330, 470]], SQ = [40, 330], CH = [-20, 392], BR = [[372, 452], [408, 516]], MILL = [470, 398];
export const HILL = [-565, 470], RAIL = { a: [-1500, 1235], b: [1250, 1590], y: 17 };
const FANS = [{ s: 980, side: 1, off: 16, r: 34, n: 360 }, { s: 1640, side: 1, off: 16, r: 34, n: 340 }, { s: 2520, side: 1, off: 16, r: 36, n: 380 }, { s: 3060, side: 1, off: 14, r: 30, n: 300 }, { s: 4240, side: 1, off: 16, r: 36, n: 380 }, { s: 5000, side: -1, off: 16, r: 32, n: 320 }, { s: 5760, side: -1, off: 16, r: 34, n: 340 }];
const FARMS = [[-820, 640, 0.6], [760, 560, 2.2], [650, 130, 1.1], [1420, 700, -0.8], [-300, 1230, 0.4]];

export function design(nat, ctx) {
  for (const [x, z, r, r2] of [[-60, 330, 190, 270], [170, 410, 150, 215], [-250, 280, 90, 150], [HILL[0], HILL[1], 235, 285], [MILL[0], MILL[1], 50, 85]]) clearing(nat, x, z, r, r2);
  for (const f of FANS) { const p = beside(ctx, f.s, f.side, f.off + f.r * 0.8); clearing(nat, p[0], p[2], f.r * 1.15, f.r * 1.8); }
  for (const [x, z] of FARMS) clearing(nat, x, z, 60, 110);
  { const cv = new THREE.CatmullRomCurve3(RIVERS.forest.pts.map((p) => new THREE.Vector3(p[0], 0, p[1])), false, 'centripetal'), p = new THREE.Vector3(); for (let k = 26; k < 100; k++) { cv.getPointAt(k / 100, p); const w = k > 30 && k < 58 ? 34 : 20; clearing(nat, p.x, p.z, w, w * 1.9); } }
  for (let k = 0; k <= 60; k++) { const f = k / 60; clearing(nat, RAIL.a[0] + (RAIL.b[0] - RAIL.a[0]) * f, RAIL.a[1] + (RAIL.b[1] - RAIL.a[1]) * f, 14, 30); }
  // prados y rastrojos entre los bosques: manchas grandes, más en el valle
  wearLine(nat, STREET, 7, 0.9); wearLine(nat, [[330, 470], BR[0]], 5, 0.9); wearLine(nat, [BR[1], [520, 590], [760, 560]], 4, 0.8); wearLine(nat, [[-330, 262], [-440, 330], [-520, 420], HILL], 4, 0.8); wearLine(nat, [[250, 440], [360, 410], MILL], 3.5, 0.8); wearLine(nat, [SQ, CH], 5, 0.8);
  nat.blockR = [[SQ[0], SQ[1], 17]];
}
export function decorate(nat, ctx, kitMat) {
  const { T, world, scene } = ctx, Y = world.meshY, r = rng(616), g = nat.group, smokes = [], add = (k, o) => { if (!k.empty) g.add(k.mesh(kitMat, o)); };
  const stone = { l: 'piedra', c: [2.0, 1.95, 1.75] }, trim = { l: 'silleria', c: [2.3, 2.35, 2.4] };
  { const k = new Kit(); for (const [a, b] of nat.plan.viaducts) viaduct(k, T, a, b, Y, { span: 13, pier: 3, stone, trim }); add(k); }
  const RV = river(RIVERS.forest, Y, { depth: 1.0, mat: waterMaterial({ deep: [0.03, 0.05, 0.035], shallow: [0.10, 0.12, 0.07] }) }); g.add(RV.mesh); nat.waterY = RV.level;
  // --- pueblo
  {
    const k = new Kit(), taken = [[CH[0], CH[1], 20], [SQ[0], SQ[1], 17], [MILL[0], MILL[1], 16]], green = [], cv = new THREE.CatmullRomCurve3(STREET.map((p) => new THREE.Vector3(p[0], 0, p[1])), false, 'centripetal'), L = cv.getLength(), p = new THREE.Vector3(), t = new THREE.Vector3(), sm = [];
    const place = (x, z, yaw, o) => { if (taken.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2] + 7.5)) return; const ys = [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]].map(([a, b]) => Y(x + a, z + b)), lo = Math.min(...ys); if (Math.max(...ys) - lo > 5 || lo < RV.level(x, z) + 1.5) return; const R = stoneHouse(k, x, lo + 0.3, z, yaw, r, { ...o, smoke: r() < 0.5 ? sm : null }); taken.push([x, z, R]); green.push([x, z, R, yaw]); };
    for (const [row, stp] of [[11.5, 14.5], [35, 23], [60, 30]]) for (const sd of [1, -1]) for (let s = 6; s < L; s += stp * (0.85 + r() * 0.35)) { cv.getPointAt(s / L, p); cv.getTangentAt(s / L, t); const x = p.x - t.z * sd * row, z = p.z + t.x * sd * row; if (row > 30 && r() < 0.35) continue; if (z < 205 || nat.edgeRaw(x, z) < 26) continue; place(x + (r() - 0.5) * 3, z + (r() - 0.5) * 3, Math.atan2(t.z * sd, -t.x * sd) + (row > 20 ? (r() - 0.5) * 0.7 : (r() - 0.5) * 0.08), row < 12 ? { fl: r() < 0.7 ? 2 : 3 } : {}); }
    church(k, CH[0], Y(CH[0], CH[1]) + 0.3, CH[1], 0.35, r); mill(k, nat, g, kitMat, MILL[0], Y, MILL[1], RV);
    for (const [x, z, w] of FARMS) { stoneHouse(k, x, Y(x, z) + 0.3, z, w, r, { w: 9, d: 15, fl: 2, smoke: sm }); stoneHouse(k, x + Math.sin(w + 1.6) * 21, Y(x + Math.sin(w + 1.6) * 21, z + Math.cos(w + 1.6) * 21), z + Math.cos(w + 1.6) * 21, w + 1.57, r, { w: 10, d: 20, fl: 1, barn: true }); bales(k, Y, x + 30, z + 34, 26, 10, x | 0); green.push([x, z, 14, w]); }
    for (const q of sm) smokes.push([q, 1.2, 0.4]);
    ribbon(k, Y, STREET, 6.2, { l: 'adoquin', c: [0.62, 0.6, 0.57] }, 0.07); ribbon(k, Y, [[330, 470], BR[0]], 5, { l: 'adoquin', c: [0.62, 0.6, 0.57] }, 0.07); archBridge(k, BR[0], BR[1], Y, RV.level((BR[0][0] + BR[1][0]) / 2, (BR[0][1] + BR[1][1]) / 2), { w: 5.4, stone, trim });
    { const n = 28; for (let q = 0; q < n; q++) { const a = q / n * 6.2832, b = (q + 1) / n * 6.2832, P = (a, R) => { const x = SQ[0] + Math.cos(a) * R, z = SQ[1] + Math.sin(a) * R; return [x, Y(x, z) + 0.1, z]; }; for (const [R0, R1] of [[0.01, 6], [6, 11], [11, 16]]) k.face([P(b, R0), P(a, R0), P(a, R1), P(b, R1)].reverse(), { l: 'adoquin', c: [0.7, 0.67, 0.62] }); } const c = Y(SQ[0], SQ[1]); k.cyl(SQ[0], c - 0.4, SQ[1], 2.4, 2.3, 1.2, 14, trim); k.cyl(SQ[0], c + 0.6, SQ[1], 0.4, 0.2, 2.8, 8, trim); }
    // árboles entre las casas y plátanos en la plaza
    const on = (x, z, m) => green.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2] + m) || polyDist(STREET, x, z).d < 5.5 || Math.hypot(SQ[0] - x, SQ[1] - z) < 19 || Math.hypot(CH[0] - x, CH[1] - z) < 19 || Y(x, z) < RV.level(x, z) + 1; nat.extraTrees = [];
    for (const [x, z, R, w] of green.slice()) for (let q = 0; q < 4; q++) { const a = w + Math.PI + (r() - 0.5) * 4.4, d = R + 2 + r() * 8, tx = x + Math.sin(a) * d, tz = z + Math.cos(a) * d; if (on(tx, tz, 0.4)) continue; const u = r(); nat.extraTrees.push([tx, tz, u < 0.35 ? 'arce' : u < 0.6 ? 'hayaJoven' : u < 0.8 ? 'abedul' : 'roble', 0.45 + r() * 0.35]); green.push([tx, tz, 2.6, 0]); }
    for (let q = 0; q < 9; q++) { const a = q / 9 * 6.283 + 0.2; nat.extraTrees.push([SQ[0] + Math.cos(a) * 14.2, SQ[1] + Math.sin(a) * 14.2, 'arce', 0.62]); }
    for (let q = 0; q < 34; q++) { const a = [[-330, 262], [-440, 330], [-520, 420], [-548, 452]], i = Math.min(2, Math.floor(q / 11.4)), f = q / 11.4 - i, x = a[i][0] + (a[i + 1][0] - a[i][0]) * f, z = a[i][1] + (a[i + 1][1] - a[i][1]) * f, n = q % 2 ? 1 : -1, dx = a[i + 1][0] - a[i][0], dz = a[i + 1][1] - a[i][1], l = Math.hypot(dx, dz); nat.extraTrees.push([x - dz / l * n * 6.5, z + dx / l * n * 6.5, 'chopo', 0.72 + r() * 0.12]); }   // la avenida del château
    const pl = []; for (let q = 0; q < 110; q++) { const f = r(), sd = r() - 0.5; cv.getPointAt(f, p); cv.getTangentAt(f, t); let x = p.x - t.z * sd * 5.5, z = p.z + t.x * sd * 5.5; if (q < 48) { const a = r() * 6.28, d = 4 + r() * 11; x = SQ[0] + Math.cos(a) * d; z = SQ[1] + Math.sin(a) * d; } pl.push([x, Y(x, z) + 0.08, z, r() * 6.28]); } crowd(g, pl, 9);
    for (const a of [0.4, 1.6, 2.8, 4.1, 5.3]) { const f = TEAM_FLAGS[Math.floor(r() * 12)], x = SQ[0] + Math.cos(a) * 16.5, z = SQ[1] + Math.sin(a) * 16.5; nat.flagList.push([x, Y(x, z), z, 9, 2.2, ...f]); }
    // prados con vacas
    const cw = []; for (let q = 0; q < 34; q++) { const h = [[560, 560, 60], [-150, 470, 55], [640, 230, 55]][q % 3], a = r() * 6.28, d = Math.sqrt(r()) * h[2], x = h[0] + Math.cos(a) * d, z = h[1] + Math.sin(a) * d * 0.7; if (Y(x, z) > RV.level(x, z) + 0.8) cw.push([x, z, r() * 6.28]); } cows(nat, ctx, cw, 5); fence(k, Y, [[480, 520], [540, 640], [640, 640], [650, 520], [560, 490]]); fence(k, Y, [[-240, 430], [-220, 540], [-80, 560], [-60, 440]]); add(k);
  }
  { const k = new Kit(); chateau(k, HILL[0], Y, HILL[1], 2.2, r, nat); add(k); } vineyard(nat, ctx, HILL, { r0: 58, r1: 215 });
  train(nat, ctx, kitMat, RAIL, { stone, trim }); balloons(nat, kitMat, [[-250, 95, 620, 0], [420, 130, 480, 1], [900, 160, 900, 2], [-900, 150, 900, 3]]);
  { const k = new Kit(); FANS.forEach((f, q) => smokes.push(...fanHill(nat, ctx, k, { ...f, seed: 40 + q }))); add(k); }
  nat.smokes.push(...smokes); birds(g, [[100, 60, 520, 90, 26, 0.8], [-560, 95, 470, 70, 18, 0.7], [600, 90, 500, 200, 24, 1.5], [1200, 80, 100, 80, 16, 0.9]]);
  mist(nat, ctx, RV); fallingLeaves(nat); kickedLeaves(nat, ctx);
}
