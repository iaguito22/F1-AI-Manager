// Monte Alto: viaductos sobre la garganta, río del glaciar y lago, pueblo alpino con iglesia, teleférico, refugio y afición.
import * as THREE from 'three';
import { rng, clamp, polyDist } from './noise.js';
import { RIVERS } from './layout.js';
import { Kit, chalet, church, viaduct, ribbon, windowAt, PAINT, METAL, GLASS } from './kit.js';
import { waterMaterial, river, lake } from './water.js';
import { birds, cableway, crowd } from './life.js';
import { at, beside, wearLine, clearing, fanHill, fence, bales, cows, TEAM_FLAGS, camper, tent } from './places.js';

const STREET = [[190, 215], [270, 262], [380, 300], [520, 296], [660, 322], [800, 362], [905, 352]], SQ = [520, 296], CH = [470, 372], ST = [762, 424], TOP = [2205, 1590];
const FANS = [{ s: 1290, side: -1, off: 14, r: 30, n: 300 }, { s: 2150, side: 1, off: 16, r: 38, n: 420 }, { s: 3130, side: -1, off: 16, r: 34, n: 320 }, { s: 3720, side: 1, off: 15, r: 32, n: 300 }, { s: 4330, side: -1, off: 16, r: 32, n: 300 }, { s: 5120, side: 1, off: 18, r: 34, n: 340 }];
const HUTS = [[1010, 470, 0.4], [150, 700, 2], [-40, 650, 1], [330, 830, 0.3], [1650, 520, -1.2]];

export function design(nat, ctx) {
  for (const [x, z, r, r2] of [[520, 310, 210, 300], [300, 270, 120, 190], [780, 370, 140, 200], [CH[0], CH[1], 60, 90], [ST[0], ST[1], 40, 60], [TOP[0], TOP[1], 40, 70], [150, 690, 90, 150], [330, 830, 70, 120], [1010, 470, 50, 90]]) clearing(nat, x, z, r, r2);
  for (const f of FANS) { const p = beside(ctx, f.s, f.side, f.off + f.r * 0.8); clearing(nat, p[0], p[2], f.r * 1.15, f.r * 1.9); } for (const [x, z] of HUTS) clearing(nat, x, z, 22, 40);
  // la garganta y los viaductos se ven: ladera despejada a los lados del río
  { const cv = new THREE.CatmullRomCurve3(RIVERS.mount.pts.map((p) => new THREE.Vector3(p[0], 0, p[1])), false, 'centripetal'), p = new THREE.Vector3(); for (let k = 8; k < 80; k++) { cv.getPointAt(k / 100, p); clearing(nat, p.x, p.z, k > 25 && k < 75 ? 30 : 16, k > 25 && k < 75 ? 62 : 34); } for (const [a, b] of nat.plan.viaducts) for (let s = a - 20; s <= b + 20; s += 20) for (const sd of [1, -1]) { const q = beside(ctx, s, sd, 28); clearing(nat, q[0], q[2], 34, 60); } }
  // corte del bosque bajo el teleférico
  for (let k = 0; k <= 40; k++) { const f = k / 40; clearing(nat, ST[0] + (TOP[0] - ST[0]) * f, ST[1] + (TOP[1] - ST[1]) * f, 9, 17); }
  wearLine(nat, STREET, 7, 0.9); wearLine(nat, [[660, 322], [720, 390], ST], 5); wearLine(nat, [SQ, [495, 340], CH], 5); wearLine(nat, [[520, 296], [548, 420], [560, 478]], 2.5, 0.8); wearLine(nat, [[566, 668], [450, 760], [330, 830], [150, 700], [-40, 650]], 2.5, 0.8); wearLine(nat, [[800, 362], [900, 440], [1010, 470], [1120, 420]], 2.5, 0.8);
  nat.blockR = [[SQ[0], SQ[1], 17]];
}
export function decorate(nat, ctx, kitMat) {
  const { T, world, scene } = ctx, Y = world.meshY, r = rng(515), g = nat.group, smokes = [], add = (k, o) => { if (!k.empty) g.add(k.mesh(kitMat, o)); };
  // --- viaductos
  { const k = new Kit(); for (const [a, b] of nat.plan.viaducts) viaduct(k, T, a, b, Y); add(k); }
  // --- río, cascadas y lago
  const RV = river(RIVERS.mount, Y, { depth: 0.9, mat: waterMaterial({ deep: [0.05, 0.13, 0.13], shallow: [0.16, 0.30, 0.29] }) }); g.add(RV.mesh); nat.waterY = RV.level;
  g.add(lake(nat.terrain.H, nat.plan.water.lake, -4600, -700, -3900, 800, 40, waterMaterial({ lake: true, deep: [0.008, 0.035, 0.045], shallow: [0.06, 0.16, 0.15] })));
  // --- pueblo
  {
    const green = [], k = new Kit(), taken = [[CH[0], CH[1], 22], [SQ[0], SQ[1], 17], [ST[0], ST[1], 20]], cv = new THREE.CatmullRomCurve3(STREET.map((p) => new THREE.Vector3(p[0], 0, p[1])), false, 'centripetal'), L = cv.getLength(), p = new THREE.Vector3(), t = new THREE.Vector3(), sm = [];
    const place = (x, z, yaw, o) => { if (taken.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2] + 8.5)) return; const lo = Math.min(Y(x, z), Y(x + 5, z), Y(x - 5, z), Y(x, z + 5), Y(x, z - 5)); if (Math.max(Y(x + 6, z), Y(x - 6, z), Y(x, z + 6), Y(x, z - 6)) - lo > 5) return; const o2 = { ...o, smoke: r() < 0.45 ? sm : null }, R = chalet(k, x, lo + 0.4, z, yaw, r, o2); taken.push([x, z, R]); green.push([x, z, R, yaw]); };
    for (const [row, stp] of [[13.5, 19], [38, 25], [64, 31]]) for (const sd of [1, -1]) for (let s = 8; s < L; s += stp * (0.85 + r() * 0.35)) { cv.getPointAt(s / L, p); cv.getTangentAt(s / L, t); const x = p.x - t.z * sd * row, z = p.z + t.x * sd * row; if (row > 40 && r() < 0.4) continue; if (z < 185 || nat.edgeRaw(x, z) < 26) continue; place(x + (r() - 0.5) * 4, z + (r() - 0.5) * 4, Math.atan2(t.z * sd, -t.x * sd) + (row > 20 ? (r() - 0.5) * 0.7 : (r() - 0.5) * 0.12), row < 14 ? { fl: r() < 0.65 ? 2 : 1 } : {}); }
    place(560, 268, 2.9, { w: 17, d: 13, fl: 3 }); church(k, CH[0], Y(CH[0], CH[1]) + 0.3, CH[1], -0.5, r);
    // árboles y huertos entre las casas (nunca encima de la calle ni de otra casa)
    { const on = (x, z, m) => green.some((g) => Math.hypot(g[0] - x, g[1] - z) < g[2] + m) || polyDist(STREET, x, z).d < 5.5 || Math.hypot(SQ[0] - x, SQ[1] - z) < 19 || Math.hypot(CH[0] - x, CH[1] - z) < 20 || Math.hypot(ST[0] - x, ST[1] - z) < 22; for (const [x, z, R, w] of green.slice()) for (let q = 0; q < 4; q++) { const a = w + Math.PI + (r() - 0.5) * 4.2, d = R + 1.5 + r() * 7, tx = x + Math.sin(a) * d, tz = z + Math.cos(a) * d; if (on(tx, tz, 0.4)) continue; const u = r(); (nat.extraTrees ||= []).push([tx, tz, u < 0.3 ? 'mugo' : u < 0.55 ? 'alerce' : u < 0.7 ? 'alerceVerde' : u < 0.85 ? 'cembro' : 'abetoJoven', u < 0.3 ? 0.6 + r() * 0.5 : 0.5 + r() * 0.45]); green.push([tx, tz, 2.2, 0]); if (green.length > 260) break; }
      for (const [x, z, R, w] of green.slice(0, 60)) { if (R < 5 || r() < 0.45) continue; const a = w + (r() < 0.5 ? 1 : -1) * 1.57, tx = x + Math.sin(a) * (R + 4), tz = z + Math.cos(a) * (R + 4); if (on(tx, tz, 2)) continue; const y = Y(tx, tz); k.push(tx, y, tz, w); for (let u = 0; u < 4; u++) { k.box(0, -0.4, (u - 1.5) * 1.3, 4.6, 0.58, 0.75, { c: [0.06, 0.04, 0.025], r: 0.95 }); for (let e = 0; e < 7; e++) k.cyl((e - 3) * 0.62, 0.16, (u - 1.5) * 1.3, 0.24, 0.05, 0.2 + r() * 0.35, 6, { c: [0.05 + r() * 0.05, 0.12 + r() * 0.07, 0.02], r: 0.95 }); } k.pop(); fence(k, Y, [[tx - 3.4, tz - 3.4], [tx + 3.4, tz - 3.4], [tx + 3.4, tz + 3.4], [tx - 3.4, tz + 3.4], [tx - 3.4, tz - 3.4]], { h: 0.8, step: 1.7 }); } }
    for (const [x, z, w] of HUTS) chalet(k, x, Y(x, z) + 0.3, z, w, r, { w: 6.5, d: 8, fl: 1, smoke: sm }); for (const q of sm) smokes.push([q, 1.3, 0.42]);
    ribbon(k, Y, STREET, 6.4, { l: 'adoquin', c: [1.15, 1.1, 1.05] }, 0.07); ribbon(k, Y, [[660, 322], [720, 390], [745, 412]], 4.5, { l: 'grava', c: [0.95, 0.9, 0.82] }, 0.06); ribbon(k, Y, [[495, 300], [482, 335], [476, 350]], 4, { l: 'adoquin', c: [1.15, 1.1, 1.05] }, 0.06);
    { const n = 28, c = Y(SQ[0], SQ[1]); for (let q = 0; q < n; q++) { const a = q / n * 6.2832, b = (q + 1) / n * 6.2832, P = (a, R) => { const x = SQ[0] + Math.cos(a) * R, z = SQ[1] + Math.sin(a) * R; return [x, Y(x, z) + 0.1, z]; }; for (const [R0, R1] of [[0.01, 6], [6, 11], [11, 16]]) k.face([P(b, R0), P(a, R0), P(a, R1), P(b, R1)].reverse(), { l: 'adoquin', c: [1.2, 1.15, 1.1] }); } k.cyl(SQ[0], c - 0.4, SQ[1], 2.6, 2.5, 1.25, 16, { l: 'silleria', c: [1.4, 1.4, 1.4] }); k.cyl(SQ[0], c + 0.6, SQ[1], 0.35, 0.22, 2.4, 10, { l: 'silleria', c: [1.4, 1.4, 1.4] }); }
    fence(k, Y, [[240, 330], [300, 372], [390, 395], [395, 440]]); fence(k, Y, [[600, 400], [680, 455], [860, 450], [935, 415]]); fence(k, Y, [[80, 690], [150, 640], [240, 660], [260, 740], [170, 770], [90, 750], [80, 690]]); bales(k, Y, 830, 270, 55, 14, 5); bales(k, Y, 150, 330, 60, 12, 6); add(k);
    const cw = []; for (let q = 0; q < 26; q++) { const h = q < 14 ? [170, 705, 60] : [700, 420, 45], a = r() * 6.28, d = Math.sqrt(r()) * h[2]; cw.push([h[0] + Math.cos(a) * d, h[1] + Math.sin(a) * d * 0.6, r() * 6.28]); } cows(nat, ctx, cw);
    const pl = []; for (let q = 0; q < 110; q++) { const f = r(), sd = r() - 0.5; cv.getPointAt(f, p); cv.getTangentAt(f, t); let x = p.x - t.z * sd * 6, z = p.z + t.x * sd * 6; if (q < 45) { const a = r() * 6.28, d = 4 + r() * 11; x = SQ[0] + Math.cos(a) * d; z = SQ[1] + Math.sin(a) * d; } pl.push([x, Y(x, z) + 0.08, z, r() * 6.28]); } crowd(g, pl, 9);
    for (const a of [0.4, 1.6, 2.8, 4.1, 5.3]) { const f = TEAM_FLAGS[Math.floor(r() * 12)], x = SQ[0] + Math.cos(a) * 15.5, z = SQ[1] + Math.sin(a) * 15.5; nat.flagList.push([x, Y(x, z), z, 9, 2.2, ...f]); }
  }
  // --- teleférico: del pueblo a la montaña, por encima de la pista
  {
    const k = new Kit(), con = { l: 'hormigon', c: [1.5, 1.5, 1.5] }, wd = { l: 'tabla' }, rf = { l: 'chapa', c: [0.35, 0.36, 0.38] }, d0 = new THREE.Vector3(TOP[0] - ST[0], 0, TOP[1] - ST[1]).normalize(), yaw = Math.atan2(d0.x, d0.z);
    const station = (x, z, dir, up) => { const y = Y(x, z); k.push(x, y, z, yaw + (dir < 0 ? Math.PI : 0)); k.box(0, -8, -3, 15, 13, 16, con); k.box(0, 5, -4, 15.4, 5.6, 14, wd); for (let q = 0; q < 5; q++) { k.box(-6 + q * 3, 5.8, 3.05, 2.4, 3.6, 0.1, q === 2 ? PAINT(0.02, 0.02, 0.025) : GLASS, 's'); } k.gable(0, 10.6, -4, 15.4, 14, 3.2, 1.6, rf, { l: 'tablaOscura' }, 0.3); k.tri(0, 10.6, 3, 15.4, 3.2, 1, wd); k.tri(0, 10.6, -11, 15.4, 3.2, -1, wd); for (const s of [-1, 1]) for (let q = 0; q < 4; q++) windowAt(k, 0, 0, 0, 0.01, 0.01, 1, r); k.box(0, 4.6, 7, 12, 0.4, 5, con, 'nsewtb'); for (const s of [-1, 1]) { k.box(s * 5.6, -8, 8.6, 0.8, 12.6, 0.8, con); k.beam([s * 2.5, 12, 3], [s * 2.5, 9.6, 8], 0.4, 0.4, METAL); } k.pop(); return new THREE.Vector3(x, y + 11.2, z).addScaledVector(d0, dir * 8); };
    const A = station(ST[0], ST[1], 1), B = station(TOP[0], TOP[1], -1), sup = [A]; for (const [f, h] of [[0.565, 44], [0.8, 26]]) { const x = ST[0] + (TOP[0] - ST[0]) * f, z = ST[1] + (TOP[1] - ST[1]) * f, y = Y(x, z), m = PAINT(0.30, 0.32, 0.33, { r: 0.5, k: 0.4 }); k.push(x, y, z, yaw); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { k.beam([a * 3.4, -2, b * 3.4], [a * 0.9, h, b * 0.9], 0.35, 0.35, m); k.box(a * 3.4, -3, b * 3.4, 1.6, 3.4, 1.6, con); } for (let q = 0; q < 9; q++) { const u = q / 9, v = (q + 1) / 9, R = (u) => 3.4 - 2.5 * u; for (const [a, b, c, d] of [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]]) { k.beam([a * R(u), h * u, b * R(u)], [c * R(v), h * v, d * R(v)], 0.14, 0.14, m); k.beam([a * R(v), h * v, b * R(v)], [c * R(v), h * v, d * R(v)], 0.14, 0.14, m); } } k.beam([-4.2, h, 0], [4.2, h, 0], 0.6, 0.7, m); for (const s of [-1, 1]) k.beam([s * 2.5, h - 0.2, -2], [s * 2.5, h - 0.2, 2], 0.3, 0.5, METAL); k.pop(); sup.push(new THREE.Vector3(x, y + h + 0.1, z)); } sup.push(B); add(k);
    const c = new Kit(), red = PAINT(0.5, 0.02, 0.02, { r: 0.35 }), wh = PAINT(0.68, 0.67, 0.63, { r: 0.4 }); c.box(0, -6.6, 0, 2.7, 0.9, 4.6, red, 'nsewtb'); c.box(0, -5.7, 0, 2.66, 1.35, 4.56, GLASS); c.box(0, -4.35, 0, 2.8, 0.45, 4.7, wh, 'nsewtb'); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [-1, 0], [1, 0]]) c.box(a * 1.34, -5.7, b * 2.28, 0.1, 1.4, 0.1, wh); c.beam([0, -3.9, -0.6], [0, -0.3, 0], 0.22, 0.22, METAL); c.beam([0, -3.9, 0.6], [0, -0.3, 0], 0.22, 0.22, METAL); c.box(0, -0.35, 0, 0.35, 0.5, 2.6, METAL, 'nsewtb'); const cab = c.mesh(kitMat, { shadow: false }); nat.updates.push(cableway(g, sup, cab, { n: 2, speed: 9, sag: 0.03 }));
  }
  // --- puente colgante de madera sobre la garganta
  {
    const k = new Kit(), a = new THREE.Vector3(560, 0, 480), b = new THREE.Vector3(566, 0, 666); a.y = Y(a.x, a.z) + 0.3; b.y = Y(b.x, b.z) + 0.3; const L = a.distanceTo(b), n = Math.round(L / 1.1), pl = { l: 'tablaClara', c: [0.85, 0.75, 0.65] }, rp = PAINT(0.12, 0.1, 0.08), pt = (f, s, h) => { const p = a.clone().lerp(b, f); p.y -= 4 * 7.5 * f * (1 - f); return [p.x + s, p.y + h, p.z]; }, st = { l: 'mamposteria', c: [1.6, 1.6, 1.6] };
    for (let q = 0; q < n; q++) { const f = (q + 0.5) / n, p = pt(f, 0, 0); k.box(p[0], p[1] - 0.06, p[2], 1.7, 0.07, 0.85, pl, 'nsewtb'); } for (let q = 0; q < 60; q++) for (const s of [-0.9, 0.9]) { const u = q / 60, v = (q + 1) / 60, top = (f) => 1.2 + 7 * Math.pow(Math.abs(f * 2 - 1), 2); k.beam(pt(u, s, 1.15), pt(v, s, 1.15), 0.04, 0.04, rp); k.beam(pt(u, s, top(u)), pt(v, s, top(v)), 0.09, 0.09, rp); k.beam(pt(u, s, 0), pt(u, s, top(u)), 0.03, 0.03, rp); }
    for (const e of [a, b]) for (const s of [-1.3, 1.3]) k.box(e.x + s, e.y - 4, e.z, 0.9, 12.6, 0.9, st); for (const e of [a, b]) k.box(e.x, e.y + 7.6, e.z, 4, 0.5, 0.7, { l: 'tablaOscura' }, 'nsewtb'); add(k);
  }
  // --- afición
  { const k = new Kit(); FANS.forEach((f, q) => smokes.push(...fanHill(nat, ctx, k, { ...f, seed: 20 + q }))); add(k); }
  nat.smokes.push(...smokes); birds(g, [[1950, 120, 800, 90, 22, 0.9], [350, 70, 560, 60, 26, 0.7], [-500, 60, 500, 70, 20, 0.8], [1500, 260, 1500, 120, 6, 2.2]]);
}
