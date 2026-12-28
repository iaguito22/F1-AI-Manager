// Puerto Alba: monta la ciudad (primera línea de galerías blancas, ensanche, casco viejo en la ladera, muelles y paseo).
import * as THREE from 'three';
import { between } from '../track.js';
import { Geo, M } from './geo.js';
import { palette, cityMaterial, surfaces } from './surf.js';
import { City, DynSet, hu, pushInst, packItems } from './blocks.js';
import { STYLES } from './modules.js';
import { Occ, occupyTrack, rng, sstep, fbm, noise2 } from './plan.js';
import { groundMaterial, farLand } from './ground.js';
import { QUAY, SEA, PROM, CASTILLO } from './alba.js';
import { surface } from '../render/materials.js';
import { murals } from './murals.js';
import { trazaAereo, pasilloAereo } from './aereo.js';

// monumentos: castillo, basílica, jardines, plaza de la fuente, auditorio, Torre del Alba (horquilla 3) y fuente de la 10
export const LUGARES = [[CASTILLO[0], CASTILLO[1], 92], [330, 640, 46], [700, 560, 60], [-150, 470, 40], [-862, -26, 66], [912, 1217, 24], [-298, 938, 15]];
const pick = (l, r) => l[Math.floor(r() * l.length)];
export function albaPalettes() {
  const T1 = ['#dcd5c6', '#cfc7b6', '#e6e0d3'], AC = ['#24513a', '#1d3d63', '#7b2a22', '#5a3a22', '#2c2f33', '#2f6a78', '#8a6a2a'];
  const mk = (walls, layer, trims = T1, lt = 'ashlar') => walls.flatMap((w, k) => [palette(w, layer, trims[k % trims.length], AC[(k * 3) % AC.length], lt), palette(w, layer, trims[(k + 1) % trims.length], AC[(k * 5 + 2) % AC.length], lt)]);
  return {
    viejo: mk(['#e8cc9f', '#dc9468', '#efe4cb', '#c76d4d', '#e5c56e', '#bccdd2', '#f2efe6', '#d9aa9f', '#9fb8c8', '#e0b182', '#f1d3a4', '#a94a3e', '#ead9b9'], 'plaster').concat(mk(['#dfe9f0', '#d3e3d8', '#ecdfb9', '#c6d8ea'], 'azulejo')),
    bloque: mk(['#e9e4d8', '#d9c9ae', '#c98f6e', '#eef0ee', '#b9a58c', '#d7dbd6'], 'smooth', ['#efece4', '#bdb7ab'], 'smooth').concat(mk(['#b0593c', '#c47a52'], 'brick', ['#e2ddd0'], 'smooth')),
    oficina: mk(['#5d6b74', '#8a949a', '#3b4a55', '#a6a196', '#6d7f7c'], 'smooth', ['#d9dcdc', '#8f9498', '#c9b89a'], 'smooth'),
    torre: mk(['#f0efea', '#dfe3e4', '#e8e0d2'], 'smooth', ['#ffffff', '#c9cccd'], 'smooth'),
    galeria: mk(['#e9e6dc', '#d9d2c2', '#efe9da', '#e3c9a4', '#d8b48e', '#c9d3d6', '#e8d8b8'], 'plaster', ['#fbfaf6', '#f6f4ee', '#f8f6f0', '#dfe9e6', '#f7f5ef', '#e9efe9'], 'smooth'),
    hotel: mk(['#efe6d2', '#e9d3b4', '#dcc7a8'], 'smooth', ['#f3eee2', '#e4dccb']),
    nave: mk(['#a9523a', '#b8694a', '#8d4a38', '#c08a62'], 'brick', ['#d5cbb8', '#c4baa8']),
  };
}

export function buildAlba(ctx) {
  const { T, world, scene, quality } = ctx, L = world.alba, r = rng(20261), P = albaPalettes(), low = quality === 'low';
  const bb = world.bb, X0 = bb.x0 - 1000, X1 = bb.x1 + 900, Z0 = -300, Z1 = bb.z1 + 1000;
  const occ = new Occ(X0, Z0, X1, Z1, 3); occupyTrack(occ, T, world, 1.2, 156); const trk = new Occ(X0, Z0, X1, Z1, 3); trk.g.set(occ.g);
  for (const [x, z, rr] of LUGARES) occ.disc(x, z, rr, 4);                 // sitio para los monumentos (landmarks.js)
  for (let j = 0; j < occ.nz; j++) for (let i = 0; i < occ.nx; i++) if (L.sd(X0 + (i + 0.5) * 3, Z0 + (j + 0.5) * 3) < 24) occ.g[j * occ.nx + i] = 1;
  const via = trazaAereo(T, world, L); pasilloAereo(occ, via);
  const city = new City(scene, world.renderer, { near: low ? 45 : 90 }), nearT = (x, z) => world.trackDist(x, z);
  const S = new Geo(); S.pal(0, 1);                    // aceras, bordillos y pintura (fijo)
  const slabs = new Map(), slab = (x, z) => { const k = Math.floor(x / 620) * 1009 + Math.floor(z / 620); let g = slabs.get(k); if (!g) slabs.set(k, g = new Geo().pal(0, 1)); return g; };
  const gmin = (poly) => Math.min(...poly.map(([x, z]) => L.top(x, z))), gtop = L.top;
  const lots = [];                                       // solares construidos (para vestir la calle)

  const put = (poly, o) => {
    const [a, b, c, d] = poly, cx = (a[0] + c[0]) / 2, cz = (a[1] + c[1]) / 2, dist = nearT(cx, cz), y = (o.y ?? gmin(poly)) - 0.1;
    const res = city.add({ poly, y, seed: Math.floor(r() * 4e6), near: dist < 330 ? 1 : 0, detail: dist < 420, lit: 0.15, ...o });
    const w = Math.hypot(b[0] - a[0], b[1] - a[1]), dp = Math.hypot(c[0] - b[0], c[1] - b[1]);
    if (dist < 420) world.addOccluder(cx, cz, w / 2, dp / 2, Math.atan2(-(b[1] - a[1]), b[0] - a[0]), y - 2, y + res.h + 1.5);
    occ.fill(poly, 2); lots.push({ poly, y, h: res.h, dist, style: o.style, row: o.row, res }); return res;
  };
  // qué se construye en cada zona
  const zone = (x, z) => {
    const q = T.nearest(x, z, 5), sq = q.i * T.ds;
    if (q.i >= 0 && q.d < 95 && sq > 660 && sq < 2330) return 'mar';
    if (z < 330 && x > -430 && x < 760) return 'mar';
    if (L.hill(x, z) > 9 && x > -1000) return 'casitas';
    if (z > 800 && x < 800) return 'viejo';
    if (x < -640) return 'moderno';
    if (z > 1240) return 'viejo';
    return 'ensanche';
  };
  const recipe = (zn) => {
    const q = r();
    switch (zn) {
      case 'mar': return q < 0.72 ? { style: 'galeria', pal: pick(P.galeria, r), floors: 5 + (r() * 3 | 0), roof: r() < 0.6 ? 'hip' : 'flat' } : q < 0.86 ? { style: 'hotel', pal: pick(P.hotel, r), floors: 5 + (r() * 2 | 0), roof: 'flat' } : { style: 'viejo', pal: pick(P.viejo, r), floors: 5 + (r() * 2 | 0), roof: 'hip' };
      case 'viejo': return q < 0.18 ? { style: 'galeria', pal: pick(P.galeria, r), floors: 3 + (r() * 3 | 0), roof: 'hip' } : q < 0.6 ? { style: 'viejo2', pal: pick(P.viejo, r), floors: 3 + (r() * 3 | 0), roof: r() < 0.88 ? 'hip' : 'flat' } : { style: 'viejo', pal: pick(P.viejo, r), floors: 3 + (r() * 3 | 0), roof: 'hip' };
      case 'casitas': return { style: r() < 0.7 ? 'viejo2' : 'pueblo', pal: pick(P.viejo, r), floors: 2 + (r() * 2 | 0), roof: r() < 0.85 ? 'hip' : 'flat' };
      case 'ensanche': return q < 0.34 ? { style: 'galeria', pal: pick(P.galeria, r), floors: 5 + (r() * 3 | 0), roof: r() < 0.5 ? 'hip' : 'flat' } : q < 0.7 ? { style: 'viejo', pal: pick(P.viejo, r), floors: 5 + (r() * 2 | 0), roof: r() < 0.7 ? 'hip' : 'flat' } : q < 0.88 ? { style: 'bloque', pal: pick(P.bloque, r), floors: 6 + (r() * 3 | 0), roof: 'flat' } : { style: 'hotel', pal: pick(P.hotel, r), floors: 5 + (r() * 2 | 0), roof: 'flat' };
      case 'torres': return q < 0.4 ? { style: 'oficina', pal: pick(P.oficina, r), floors: 14, roof: 'flat' } : q < 0.6 ? { style: 'aletas', pal: pick(P.oficina, r), floors: 12, roof: 'flat' } : { style: 'torre', pal: pick(P.torre, r), floors: 14, roof: 'flat' };
      default: return q < 0.35 ? { style: 'bloque', pal: pick(P.bloque, r), floors: 5 + (r() * 5 | 0), roof: 'flat' } : q < 0.6 ? { style: 'bloque2', pal: pick(P.bloque, r), floors: 5 + (r() * 4 | 0), roof: 'flat' } : q < 0.78 ? { style: 'lamas', pal: pick(P.oficina, r), floors: 5 + (r() * 4 | 0), roof: 'flat' } : { style: 'torre', pal: pick(P.torre, r), floors: 6 + (r() * 9 | 0), roof: 'flat' };
    }
  };

  // 1) frentes a la pista: medianeras compartidas, la fachada sigue el muro (también en curva)
  const tp = (s, d) => { const p = T.pos(T.wrap(s), d); return [p[0], p[2]]; };
  for (const side of [1, -1]) {
    let s = 0, gap = 0, prev = null;
    while (s < T.L - 4) {
      const c = tp(s, side * (world.barrier(s, side) + 12)), zn = zone(c[0], c[1]), o = recipe(zn), St = STYLES[o.style], big = o.style === 'torre' || o.style === 'nave';
      const w = St.bay * (big ? 5 + (r() * 4 | 0) : 3 + (r() * 4 | 0)), dp = 12.5 + r() * 3.5, s1 = s + w;
      // a cada pocos edificios, una bocacalle
      if (gap <= 0) { s += 11; gap = 4 + (r() * 5 | 0); prev = null; continue; }
      const B = Math.max(world.barrier(s, side), world.barrier(s1, side), world.barrier(s + w / 2, side)), slope = Math.abs(world.barrier(s, side) - world.barrier(s1, side));
      const front = B + 6.6 + (slope > 3 ? 1 : 0) + (hu(Math.floor(s / 260), 3, side + 9) % 5 === 0 ? 5 : 0), f0 = prev != null && Math.abs(prev - front) < 2.2 ? prev : front;
      const a = tp(s, side * f0), b = tp(s1, side * f0), c1 = tp(s1, side * (f0 + dp)), d1 = tp(s, side * (f0 + dp)), wb = Math.hypot(c1[0] - d1[0], c1[1] - d1[1]);
      const poly = side > 0 ? [b, a, d1, c1] : [a, b, c1, d1];
      const e0 = prev == null ? s : s + 3.4, chk = [tp(e0, side * front), tp(s1, side * front), c1, tp(e0, side * (f0 + dp))];
      if (wb > 4 && wb < w * 1.8 && occ.free(chk)) { put(poly, { ...o, floors: Math.min(o.floors, 8), y: Math.min(gmin(poly), T.y[T.idx(s + w / 2)] - 0.35), edges: [1, prev == null ? 1 : 0, 1, 0], row: 1 }); prev = f0; s = s1; gap--; } else { prev = null; s += 6; }
    }
  }
  // 2) barrios: retículas giradas alrededor de su centro; cada manzana, corona de casas con patio
  const D = [
    { x: 560, z: 420, a: 0.16, pu: 92, pw: 72, st: 15 }, { x: 60, z: 430, a: -0.13, pu: 90, pw: 68, st: 14 }, { x: 980, z: 560, a: -0.95, pu: 88, pw: 66, st: 14 }, { x: 960, z: 900, a: -1.35, pu: 84, pw: 62, st: 13 }, { x: 560, z: 760, a: 0.42, pu: 76, pw: 56, st: 11 },
    { x: 130, z: 760, a: -0.3, pu: 70, pw: 52, st: 10 }, { x: -250, z: 760, a: 0.12, pu: 74, pw: 54, st: 10 }, { x: 640, z: 1130, a: 0.35, pu: 58, pw: 42, st: 7 }, { x: 260, z: 1180, a: -0.18, pu: 56, pw: 40, st: 6.5 }, { x: -110, z: 1160, a: 0.28, pu: 56, pw: 40, st: 6.5 }, { x: 1000, z: 1500, a: 0.7, pu: 64, pw: 46, st: 8 },
    { x: -720, z: 720, a: 0.62, pu: 84, pw: 60, st: 13 }, { x: -1010, z: 330, a: 0.9, pu: 88, pw: 62, st: 14 }, { x: -1000, z: -20, a: 0.2, pu: 88, pw: 60, st: 14 }, { x: -760, z: 1220, a: -0.4, pu: 58, pw: 42, st: 7 }, { x: 400, z: 1600, a: 0.2, pu: 62, pw: 44, st: 8 },
  ];
  const near = (x, z) => { let b = 1e18, k = -1; D.forEach((d, i) => { const q = (d.x - x) ** 2 + (d.z - z) ** 2; if (q < b) { b = q; k = i; } }); return k; };
  const cells = [], blocks = [];
  D.forEach((d, di) => {
    const c = Math.cos(d.a), s = Math.sin(d.a), R = 1500;
    for (let i = -Math.ceil(R / d.pu); i <= R / d.pu; i++) for (let j = -Math.ceil(R / d.pw); j <= R / d.pw; j++) {
      const u = (i + 0.5) * d.pu, w = (j + 0.5) * d.pw, x = d.x + u * c + w * s, z = d.z - u * s + w * c;
      if (x < X0 + 60 || x > X1 - 60 || z < Z0 + 60 || z > Z1 - 60 || near(x, z) !== di || L.sd(x, z) < 20) continue;
      cells.push({ d, x, z, c, s, dist: nearT(x, z), i, j });
    }
  });
  cells.sort((a, b) => a.dist - b.dist);
  const far = low ? 420 : 900, parks = [], courts = [], calles = new Occ(X0, Z0, X1, Z1, 3);
  for (const k of cells) {
    if (k.dist > far + 250 * noise2(k.x * 0.004, k.z * 0.004)) continue;
    const { d, x, z, c, s } = k, W = (d.pu - d.st) / 2, H = (d.pw - d.st) / 2, Q = (u, w) => [x + u * c + w * s, z - u * s + w * c], rect = (u0, w0, u1, w1) => [Q(u0, w1), Q(u1, w1), Q(u1, w0), Q(u0, w0)], blk = rect(-W, -H, W, H), zn = zone(x, z), whole = occ.free(blk), h1 = hu(k.i, k.j, 71) % 100;
    if (whole) blocks.push({ ...k, W, H, Q, zn }); calles.fill(rect(-W - d.st / 2 - 1, -H - d.st / 2 - 1, W + d.st / 2 + 1, H + d.st / 2 + 1));
    const todo = [];                                         // primero se mira qué casas caben y luego se ponen (si no, se estorban las vecinas)
    if (whole && L.hill(x, z) < 90) {                  // acera de la manzana con bordillo
      const G = slab(x, z), P4 = blk.map(([a, b]) => [a, gtop(a, b) + 0.15, b]), lo = blk.map(([a, b]) => [a, gtop(a, b) - 0.6, b]); G.use(M(zn === 'viejo' ? '#d8d2c6' : '#b5b0a8', { l: zn === 'viejo' ? 'cobble' : 'pavers', r: 0.85 })).quad(P4[0], P4[1], P4[2], P4[3]);
      G.use(M('#a9a59c', { l: 'granite', r: 0.8 })); for (let q = 0; q < 4; q++) { const n = (q + 1) % 4; G.quad(lo[q], lo[n], P4[n], P4[q]); }
      if (k.dist < 420) {                                    // línea de aparcamiento y pasos de cebra en las esquinas
        const m = M('#d9d9d4', { r: 0.7 }), st = d.st / 2, line = (u0, w0, u1, w1) => { const q4 = rect(u0, w0, u1, w1); G.use(m).quad(...q4.map(([a, b]) => [a, gtop(a, b) + 0.035, b])); };
        for (let u = -W + 4; u < W - 6; u += 6) line(u, H + st - 0.07, u + 3, H + st + 0.07); for (let w = -H + 4; w < H - 6; w += 6) line(W + st - 0.07, w, W + st + 0.07, w + 3);
        if (d.st > 10) { for (let q = 0; q < Math.floor(d.st / 1.1); q++) { line(W - 4, H + 0.3 + q * 1.1, W - 1, H + 0.8 + q * 1.1); line(W + 0.3 + q * 1.1, H - 4, W + 0.8 + q * 1.1, H - 1); } }
      }
    }
    if (whole && h1 < (zn === 'moderno' ? 13 : 6)) { parks.push({ blk, x, z, W, H, Q, dist: k.dist }); occ.fill(blk, 3); continue; }
    const dp = Math.min(H - 1.5, 10.5 + r() * 2.5), open = H - dp > 5, simple = k.dist > 520;
    const run = (u0, u1, mk, ends) => {                        // hilera de casas entre u0 y u1
      let u = u0; let first = true;
      while (u < u1 - 3) {
        const o = recipe(zn), St = STYLES[o.style]; let w = St.bay * (simple ? 5 + (r() * 3 | 0) : 3 + (r() * 3 | 0)); if (u1 - (u + w) < 8) w = u1 - u;
        const poly = mk(u, u + w), last = u + w >= u1 - 0.1;
        if (occ.free(poly.map(([a, b]) => [a + (x - a) * 0.02, b + (z - b) * 0.02]))) todo.push([poly, { ...o, edges: [1, last && ends ? 1 : 0, open ? 1 : 0, first && ends ? 1 : 0] }]);
        u += w; first = false;
      }
    };
    run(-W, W, (a, b) => rect(a, H - dp, b, H), true);
    run(-W, W, (a, b) => { const q = rect(a, -H, b, -H + dp); return [q[2], q[3], q[0], q[1]]; }, true);
    if (open) {
      run(-H + dp, H - dp, (a, b) => [Q(W, b), Q(W, a), Q(W - dp, a), Q(W - dp, b)], false);
      run(-H + dp, H - dp, (a, b) => [Q(-W, a), Q(-W, b), Q(-W + dp, b), Q(-W + dp, a)], false);
      for (const [p, o] of todo) put(p, o); todo.length = 0;
      courts.push({ x, z, r: Math.min(W, H) - dp, dist: k.dist, Q, W: W - dp, H: H - dp });
    }
    for (const [p, o] of todo) put(p, o);
  }
  if (!low) murals(scene, lots);
  city.finish((x, z) => L.sd(x, z) < 330);
  const slabMat = cityMaterial('static', { std: { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 } });
  const addStatic = (g, cast = false, mat = slabMat) => { if (!g.v) return null; const m = new THREE.Mesh(g.build(), mat); m.castShadow = cast; m.receiveShadow = true; m.userData.noOcclude = m.userData.dynamic = true; m.matrixAutoUpdate = false; m.raycast = () => {}; scene.add(m); return m; };
  // acera junto a los muros de la pista
  const PAV = { mar: M('#cbc2b2', { l: 'pavers', r: 0.8 }), ensanche: M('#b9b1a4', { l: 'pavers', r: 0.85 }), moderno: M('#a9a7a2', { l: 'pavers', r: 0.8 }), viejo: M('#c9bfac', { l: 'cobble', r: 0.85 }), casitas: M('#c9bfac', { l: 'cobble', r: 0.85 }) }, onda = M('#c9c3b7', { l: 'calcada', r: 0.85 });
  for (const side of [1, -1]) for (let a = 0; a < T.L; a += 600) {
    const G = new Geo().pal(0, 1);
    for (let s = a; s < Math.min(a + 600, T.L); s += 3) {
      if (side < 0 && between(T, s, T.wrap(T.pit.entryA - 24), T.wrap(T.pit.exitB + 34))) continue;
      const s1 = Math.min(s + 3, T.L), q = (ss, o, dy) => { const p = T.pos(T.wrap(ss), side * (world.barrier(ss, side) + o)); return [p[0], p[1] + dy, p[2]]; }, A = q(s, 0.42, 0.1), B = q(s1, 0.42, 0.1), C = q(s1, 7, 0.06), E = q(s, 7, 0.06), F = q(s1, 7.4, -0.5), H = q(s, 7.4, -0.5);
      G.use(side > 0 && s > PROM.s0 && s < PROM.s1 ? onda : PAV[zone(C[0], C[2])]); if (side > 0) G.quad(A, B, C, E); else G.quad(B, A, E, C); G.use(M('#a9a59c', { l: 'granite', r: 0.8 })); if (side > 0) G.quad(E, C, F, H); else G.quad(C, E, H, F);
    }
    addStatic(G);
  }
  for (const g of slabs.values()) addStatic(g);
  let quay;
  // muelles: paseo de losa clara hasta el borde y muro de sillería al agua
  {
    const n = QUAY.length, nrm = QUAY.map((p, k) => { const a = QUAY[Math.max(0, k - 1)], b = QUAY[Math.min(n - 1, k + 1)]; const e1 = [p[0] - a[0], p[1] - a[1]], e2 = [b[0] - p[0], b[1] - p[1]], l1 = Math.hypot(...e1) || 1, l2 = Math.hypot(...e2) || 1; const n1 = k ? [-e1[1] / l1, e1[0] / l1] : [-e2[1] / l2, e2[0] / l2], n2 = k < n - 1 ? [-e2[1] / l2, e2[0] / l2] : n1, s = Math.max(0.3, 1 + n1[0] * n2[0] + n1[1] * n2[1]); return [(n1[0] + n2[0]) / s, (n1[1] + n2[1]) / s]; });
    const at = (k, t, d) => { const a = QUAY[k], b = QUAY[k + 1]; return [a[0] + (b[0] - a[0]) * t + (nrm[k][0] * (1 - t) + nrm[k + 1][0] * t) * d, a[1] + (b[1] - a[1]) * t + (nrm[k][1] * (1 - t) + nrm[k + 1][1] * t) * d]; };
    const yq = (x, z) => { const q = T.nearest(x, z, 3); return Math.min(L.E(x, z) - 0.4, q.i >= 0 && q.d < 60 ? T.y[q.i] - 0.42 : 99); };
    world.quayY = yq; quay = { at, n, nrm };
    for (let k = 0; k < n - 1; k++) {
      const G = new Geo().pal(0, 1), len = Math.hypot(QUAY[k + 1][0] - QUAY[k][0], QUAY[k + 1][1] - QUAY[k][1]), m = Math.max(1, Math.ceil(len / 12));
      for (let j = 0; j < m; j++) {
        const V = (t, d, dy) => { const [x, z] = at(k, t, d); return [x, yq(x, z) + dy, z]; }, a = j / m, b = (j + 1) / m;
        const strip = (d0, d1, y0, y1) => G.quad(V(a, d1, y1), V(b, d1, y1), V(b, d0, y0), V(a, d0, y0));
        G.use(M('#cfc8ba', { l: 'granite', r: 0.7 })); strip(0, 1.1, 0.12, 0.12); G.use(M('#d6cfc1', { l: 'calcada', r: 0.85 })); strip(1.1, 11, 0.05, 0.02); G.use(M('#b9b3a8', { l: 'pavers', r: 0.85 })); strip(11, 31, 0.02, 0.0); strip(31, 37, 0, -0.75);
        const A = V(a, 0, 0.12), B = V(b, 0, 0.12); G.use(M('#b8ae9b', { l: 'rustic', r: 0.95 })).quad([B[0], SEA - 5, B[2]], [A[0], SEA - 5, A[2]], A, B);
        G.use(M('#4f5a3c', { l: 'rustic', r: 0.6 })).quad([B[0] + nrm[k][0] * -0.03, SEA - 0.5, B[2] + nrm[k][1] * -0.03], [A[0] + nrm[k][0] * -0.03, SEA - 0.5, A[2] + nrm[k][1] * -0.03], [A[0] + nrm[k][0] * -0.03, SEA + 0.55, A[2] + nrm[k][1] * -0.03], [B[0] + nrm[k][0] * -0.03, SEA + 0.55, B[2] + nrm[k][1] * -0.03]);
      }
      addStatic(G);
    }
  }
  // paseo de la bahía: losa hasta el borde, balaustrada, muro de sillería con escaleras y playa de arena
  {
    const N = Math.round((PROM.s1 - PROM.s0) / 3), V = (s, d, y) => { const p = T.pos(s, d); return [p[0], y, p[2]]; }, yT = (s) => T.y[T.idx(s)], B0 = (s) => Math.min(world.barrier(s, 1) + 7.2, PROM.d - 6);
    const G = new Geo().pal(0, 1), onda = M('#d9d2c3', { l: 'calcada', r: 0.8 }), losa = M('#c4bcae', { l: 'pavers', r: 0.85 }), canto = M('#d2cbbd', { l: 'granite', r: 0.7 }), muro = M('#c2b698', { l: 'rustic', r: 0.95 }), bal = M('#ece6d8', { l: 'smooth', r: 0.7 });
    for (let k = 0; k < N; k++) {
      const s = PROM.s0 + k * 3, e = s + 3, D = PROM.d, y0 = yT(s) - 0.4, y1 = yT(e) - 0.4, st = (a0, a1, b0, b1, m, h = 0, h2 = h) => G.use(m).quad(V(s, b0, y0 + h2), V(s, a0, y0 + h), V(e, a1, y1 + h), V(e, b1, y1 + h2));
      st(B0(s), B0(e), D - 9, D - 9, losa); st(D - 9, D - 9, D - 8.6, D - 8.6, canto, 0.02); st(D - 8.6, D - 8.6, D - 0.6, D - 0.6, onda); st(D - 0.6, D - 0.6, D, D, canto, 0.14);
      const w0 = L.sand(s, 0, yT(s)) - 1.2, w1 = L.sand(e, 0, yT(e)) - 1.2, f0 = L.width(s) < 6 ? SEA - 5 : w0, f1 = L.width(e) < 6 ? SEA - 5 : w1;
      G.use(muro).quad(V(s, D, y0 + 0.14), V(e, D, y1 + 0.14), V(e, D + 0.35, f1), V(s, D + 0.35, f0));
      const puerta = k % 40 < 2 && L.width(s) > 20;          // hueco con escalera hasta la arena
      if (!puerta) { st(D - 0.62, D - 0.62, D - 0.18, D - 0.18, bal, 1.06); G.use(bal).quad(V(s, D - 0.62, y0 + 0.92), V(s, D - 0.62, y0 + 1.06), V(e, D - 0.62, y1 + 1.06), V(e, D - 0.62, y1 + 0.92)).quad(V(e, D - 0.18, y1 + 0.92), V(e, D - 0.18, y1 + 1.06), V(s, D - 0.18, y0 + 1.06), V(s, D - 0.18, y0 + 0.92)); for (let q = 0; q < 6; q++) { const t = (q + 0.5) / 6, p = V(s + t * 3, D - 0.4, y0 + (y1 - y0) * t); G.lathe(p[0], p[2], [[0.09, p[1] + 0.13], [0.13, p[1] + 0.4], [0.06, p[1] + 0.75], [0.1, p[1] + 0.93]], 6); } if (k % 4 === 0) { const p = V(s, D - 0.4, y0); G.cbox(p[0], p[1] + 0.1, p[2], 0.62, 1.12, 0.62); } }
      else { const h = Math.max(0.3, y0 - w0 - 1.2), n = Math.ceil(h / 0.17); for (let q = 0; q < n; q++) { const o = D + 0.3 + q * 0.32, y = y0 - (q + 1) * h / n; G.use(canto).quad(V(s, o + 0.32, y), V(s, o, y), V(e, o, y), V(e, o + 0.32, y)).quad(V(s, o + 0.32, y), V(e, o + 0.32, y), V(e, o + 0.32, y - 0.6), V(s, o + 0.32, y - 0.6)); } }
    }
    addStatic(G);
    // arena: malla fina, con la franja mojada junto al agua en el color
    const pos = [], col = [], ix = [], C = 26, M2 = Math.round((PROM.s1 - PROM.s0) / 4); for (let k = 0; k <= M2; k++) { const s = PROM.s0 + (PROM.s1 - PROM.s0) * k / M2, w = L.width(s); for (let j = 0; j <= C; j++) { const t = (w + 9) * j / C, y = L.sand(s, t, yT(s)) + (j && t < w ? 0.12 * (noise2(s * 0.23, t * 0.3) - 0.5) + 0.35 * (noise2(s * 0.05, t * 0.07) - 0.5) * sstep(0, 6, t) * sstep(w, w - 9, t) : 0), p = V(s, PROM.d + 0.1 + t, y), wet = 1 - sstep(SEA + 0.12, SEA + 0.62 + 0.25 * noise2(s * 0.09, 3), y); pos.push(...p); const c = (1 - 0.5 * wet) * (0.92 + 0.16 * noise2(s * 0.12, t * 0.2)); col.push(c, c * (1 - 0.03 * wet), c * (1 - 0.06 * wet)); if (k && j) { const a = k * (C + 1) + j; ix.push(a, a - 1, a - C - 1, a - 1, a - C - 2, a - C - 1); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); g.computeVertexNormals(); if (g.attributes.normal.getY(200) < 0) { for (let k = 0; k < ix.length; k += 3) [ix[k], ix[k + 1]] = [ix[k + 1], ix[k]]; g.setIndex(ix); g.computeVertexNormals(); }
    const m = new THREE.Mesh(g, surface('arena', { color: 0xdcc6a0, size: 3.2, macro: 0.16, normal: 0.8, vertexColors: true })); m.receiveShadow = true; m.userData.dynamic = m.userData.noOcclude = true; m.raycast = () => {}; scene.add(m);
  }
  // solares que quedan entre barrios: jardín con arboleda (dressAlba.js planta encima)
  const hueco = (x, z) => !occ.at(x, z) && !calles.at(x, z) && !trk.at(x, z) && L.sd(x, z) > 24;
  groundMaterial(world, L, { green: (x, z) => { const h = L.hill(x, z); if (z < 1100 && L.sd(x, z) < 0) return 1; if (L.natural(x, z)) return 1; if (hueco(x, z) && nearT(x, z) < 620) return 1; return Math.max(sstep(6, 40, h) * (0.35 + 0.65 * noise2(x * 0.01, z * 0.01)), sstep(150, 420, nearT(x, z) - far) ); } });
  farLand(scene, world, L);
  return { hueco, via, calles, r, low, trk, blocks, quay, city, occ, lots, parks, courts, addStatic, L, zone, pals: P };
}
