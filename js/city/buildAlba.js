// Porto Cidade: monta la ciudad (fachadas a pie de pista, barrios, muelles, casco viejo en la ladera).
import * as THREE from 'three';
import { between } from '../track.js';
import { Geo, M } from './geo.js';
import { palette, cityMaterial, surfaces } from './surf.js';
import { City, DynSet, hu, pushInst, packItems } from './blocks.js';
import { STYLES } from './modules.js';
import { Occ, occupyTrack, rng, sstep, fbm, noise2 } from './plan.js';
import { groundMaterial, farLand } from './ground.js';
import { QUAY, SEA } from './porto.js';

// monumentos: castillo, basílica, torre del reloj, fuente de la plaza, estribo del puente
export const LUGARES = [[230, 1560, 88], [560, 1330, 44], [430, 745, 30], [-330, 420, 26], [2050, 560, 40]];
const pick = (l, r) => l[Math.floor(r() * l.length)];
export function portoPalettes() {
  const T1 = ['#dcd5c6', '#cfc7b6', '#e6e0d3'], AC = ['#24513a', '#1d3d63', '#7b2a22', '#5a3a22', '#2c2f33', '#2f6a78', '#8a6a2a'];
  const mk = (walls, layer, trims = T1, lt = 'ashlar') => walls.flatMap((w, k) => [palette(w, layer, trims[k % trims.length], AC[(k * 3) % AC.length], lt), palette(w, layer, trims[(k + 1) % trims.length], AC[(k * 5 + 2) % AC.length], lt)]);
  return {
    viejo: mk(['#e8cc9f', '#dc9468', '#efe4cb', '#c76d4d', '#e5c56e', '#bccdd2', '#f2efe6', '#d9aa9f', '#9fb8c8', '#e0b182', '#f1d3a4', '#a94a3e', '#ead9b9'], 'plaster').concat(mk(['#dfe9f0', '#d3e3d8', '#ecdfb9', '#c6d8ea'], 'azulejo')),
    bloque: mk(['#e9e4d8', '#d9c9ae', '#c98f6e', '#eef0ee', '#b9a58c', '#d7dbd6'], 'smooth', ['#efece4', '#bdb7ab'], 'smooth').concat(mk(['#b0593c', '#c47a52'], 'brick', ['#e2ddd0'], 'smooth')),
    oficina: mk(['#5d6b74', '#8a949a', '#3b4a55', '#a6a196', '#6d7f7c'], 'smooth', ['#d9dcdc', '#8f9498', '#c9b89a'], 'smooth'),
    torre: mk(['#f0efea', '#dfe3e4', '#e8e0d2'], 'smooth', ['#ffffff', '#c9cccd'], 'smooth'),
    hotel: mk(['#efe6d2', '#e9d3b4', '#dcc7a8'], 'smooth', ['#f3eee2', '#e4dccb']),
    nave: mk(['#a9523a', '#b8694a', '#8d4a38', '#c08a62'], 'brick', ['#d5cbb8', '#c4baa8']),
  };
}

export function buildPorto(ctx) {
  const { T, world, scene, quality } = ctx, L = world.porto, r = rng(20261), P = portoPalettes(), low = quality === 'low';
  const bb = world.bb, X0 = bb.x0 - 1000, X1 = bb.x1 + 900, Z0 = -480, Z1 = bb.z1 + 1000;
  const occ = new Occ(X0, Z0, X1, Z1, 3); occupyTrack(occ, T, world, 1.2, 156); const trk = new Occ(X0, Z0, X1, Z1, 3); trk.g.set(occ.g);
  for (const [x, z, rr] of LUGARES) occ.disc(x, z, rr, 4);                 // sitio para los monumentos (landmarks.js)
  for (let j = 0; j < occ.nz; j++) for (let i = 0; i < occ.nx; i++) if (L.sd(X0 + (i + 0.5) * 3, Z0 + (j + 0.5) * 3) < 24) occ.g[j * occ.nx + i] = 1;
  const city = new City(scene, world.renderer, { near: low ? 45 : 90 }), nearT = (x, z) => world.trackDist(x, z);
  const S = new Geo(); S.pal(0, 1);                    // aceras, bordillos y pintura (fijo)
  const slabs = new Map(), slab = (x, z) => { const k = Math.floor(x / 320) * 1009 + Math.floor(z / 320); let g = slabs.get(k); if (!g) slabs.set(k, g = new Geo().pal(0, 1)); return g; };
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
    const h = L.hill(x, z);
    if (x > 1380 && z > 300 && z < 1010) return 'puerto';
    if (z > 1035 && x > -900 && x < 1000) return 'viejo';
    if (x > 1000 && x < 1420 && z < 700) return 'cais';
    if (x > 330 && x < 860 && z > 190 && z < 560) return 'finanzas';
    if (x > -120 && z > 560 && z < 1000) return 'baixa';
    if (h > 14) return 'casitas';
    return z < 160 && x < -560 ? 'hotel' : 'moderno';
  };
  const recipe = (zn, dist) => {
    const q = r();
    switch (zn) {
      case 'viejo': case 'baixa': return q < 0.62 ? { style: 'viejo', pal: pick(P.viejo, r), floors: 4 + (r() * 3 | 0), roof: r() < 0.75 ? 'hip' : 'flat' } : { style: 'viejo2', pal: pick(P.viejo, r), floors: 4 + (r() * 3 | 0), roof: r() < 0.8 ? 'hip' : 'flat' };
      case 'casitas': return { style: 'viejo2', pal: pick(P.viejo, r), floors: 2 + (r() * 3 | 0), roof: 'hip' };
      case 'cais': return q < 0.45 ? { style: 'nave', pal: pick(P.nave, r), floors: 3 + (r() * 2 | 0), roof: r() < 0.5 ? 'hip' : 'flat' } : q < 0.75 ? { style: 'viejo', pal: pick(P.viejo, r), floors: 4 + (r() * 3 | 0), roof: 'hip' } : { style: 'lamas', pal: pick(P.oficina, r), floors: 5 + (r() * 3 | 0), roof: 'flat' };
      case 'finanzas': return q < 0.4 ? { style: 'oficina', pal: pick(P.oficina, r), floors: 9 + (r() * 12 | 0), roof: 'flat' } : q < 0.6 ? { style: 'aletas', pal: pick(P.oficina, r), floors: 8 + (r() * 12 | 0), roof: 'flat' } : q < 0.8 ? { style: 'torre', pal: pick(P.torre, r), floors: 10 + (r() * 12 | 0), roof: 'flat' } : { style: 'bloque', pal: pick(P.bloque, r), floors: 7 + (r() * 4 | 0), roof: 'flat' };
      case 'hotel': return q < 0.4 ? { style: 'hotel', pal: pick(P.hotel, r), floors: 5 + (r() * 2 | 0), roof: 'flat' } : { style: 'torre', pal: pick(P.torre, r), floors: 6 + (r() * 7 | 0), roof: 'flat' };
      case 'puerto': return { style: 'nave', pal: pick(P.nave, r), floors: 2 + (r() * 2 | 0), roof: 'flat' };
      default: return q < 0.42 ? { style: 'bloque', pal: pick(P.bloque, r), floors: 5 + (r() * 5 | 0), roof: 'flat' } : q < 0.7 ? { style: 'bloque2', pal: pick(P.bloque, r), floors: 5 + (r() * 4 | 0), roof: 'flat' } : q < 0.82 ? { style: 'lamas', pal: pick(P.oficina, r), floors: 5 + (r() * 4 | 0), roof: 'flat' } : { style: 'viejo', pal: pick(P.viejo, r), floors: 4 + (r() * 3 | 0), roof: 'hip' };
    }
  };

  // 1) frentes a la pista: medianeras compartidas, la fachada sigue el muro (también en curva)
  const tp = (s, d) => { const p = T.pos(T.wrap(s), d); return [p[0], p[2]]; };
  for (const side of [1, -1]) {
    let s = 0, gap = 0, prev = null;
    while (s < T.L - 4) {
      const c = tp(s, side * (world.barrier(s, side) + 12)), zn = zone(c[0], c[1]), o = recipe(zn), St = STYLES[o.style], big = zn === 'finanzas' || o.style === 'torre' || o.style === 'nave';
      const w = St.bay * (big ? 5 + (r() * 4 | 0) : 3 + (r() * 4 | 0)), dp = 12.5 + r() * 3.5, s1 = s + w;
      // a cada pocos edificios, una bocacalle
      if (gap <= 0) { s += 11; gap = 4 + (r() * 5 | 0); prev = null; continue; }
      const B = Math.max(world.barrier(s, side), world.barrier(s1, side), world.barrier(s + w / 2, side)), slope = Math.abs(world.barrier(s, side) - world.barrier(s1, side));
      const front = B + 6.6 + (slope > 3 ? 1 : 0) + (hu(Math.floor(s / 260), 3, side + 9) % 5 === 0 ? 5 : 0), f0 = prev != null && Math.abs(prev - front) < 2.2 ? prev : front;
      const a = tp(s, side * f0), b = tp(s1, side * f0), c1 = tp(s1, side * (f0 + dp)), d1 = tp(s, side * (f0 + dp)), wb = Math.hypot(c1[0] - d1[0], c1[1] - d1[1]);
      const poly = side > 0 ? [b, a, d1, c1] : [a, b, c1, d1];
      if (wb > 4 && wb < w * 1.8 && occ.free([a, b, c1, d1])) { put(poly, { ...o, floors: Math.min(o.floors, zn === 'finanzas' ? 14 : 8), y: Math.min(gmin(poly), T.y[T.idx(s + w / 2)] - 0.35), edges: [1, prev == null ? 1 : 0, 1, 0], row: 1 }); prev = f0; s = s1; gap--; } else { prev = null; s += 6; }
    }
  }
  // 2) barrios: retículas giradas alrededor de su centro; cada manzana, corona de casas con patio
  const D = [
    { x: 420, z: 760, a: 0.0, pu: 84, pw: 62, st: 11 }, { x: -330, z: 330, a: 0.42, pu: 96, pw: 70, st: 15 }, { x: 560, z: 360, a: 0.0, pu: 88, pw: 74, st: 17 }, { x: 1060, z: 760, a: -0.38, pu: 82, pw: 62, st: 12 },
    { x: 150, z: 1300, a: 0.16, pu: 58, pw: 40, st: 6.5 }, { x: 760, z: 1400, a: -0.28, pu: 60, pw: 42, st: 7 }, { x: -520, z: 1300, a: 0.5, pu: 62, pw: 44, st: 7 }, { x: -1150, z: 420, a: 0.75, pu: 92, pw: 66, st: 15 }, { x: -1250, z: -60, a: 0.05, pu: 90, pw: 62, st: 15 }, { x: 1560, z: 1250, a: -0.3, pu: 88, pw: 64, st: 13 }, { x: 1150, z: 420, a: 0.62, pu: 76, pw: 54, st: 11 }, { x: 1750, z: 700, a: 0, pu: 130, pw: 80, st: 22 }, { x: -900, z: 1000, a: 0.3, pu: 88, pw: 62, st: 13 },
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
  const far = low ? 420 : 900, parks = [], courts = [];
  for (const k of cells) {
    if (k.dist > far + 250 * noise2(k.x * 0.004, k.z * 0.004)) continue;
    const { d, x, z, c, s } = k, W = (d.pu - d.st) / 2, H = (d.pw - d.st) / 2, Q = (u, w) => [x + u * c + w * s, z - u * s + w * c], rect = (u0, w0, u1, w1) => [Q(u0, w1), Q(u1, w1), Q(u1, w0), Q(u0, w0)], blk = rect(-W, -H, W, H), zn = zone(x, z), whole = occ.free(blk), h1 = hu(k.i, k.j, 71) % 100;
    if (zn === 'puerto') continue; if (whole) blocks.push({ ...k, W, H, Q, zn });
    if (whole && L.hill(x, z) < 90) {                  // acera de la manzana con bordillo
      const G = slab(x, z), P4 = blk.map(([a, b]) => [a, gtop(a, b) + 0.15, b]), lo = blk.map(([a, b]) => [a, gtop(a, b) - 0.6, b]); G.use(M(zn === 'viejo' || zn === 'baixa' ? '#d8d2c6' : '#b5b0a8', { l: zn === 'viejo' || zn === 'baixa' ? 'calcada' : 'pavers', r: 0.85 })).quad(P4[0], P4[1], P4[2], P4[3]);
      G.use(M('#a9a59c', { l: 'granite', r: 0.8 })); for (let q = 0; q < 4; q++) { const n = (q + 1) % 4; G.quad(lo[q], lo[n], P4[n], P4[q]); }
      if (k.dist < 420) {                                    // línea de aparcamiento y pasos de cebra en las esquinas
        const m = M('#d9d9d4', { r: 0.7 }), st = d.st / 2, line = (u0, w0, u1, w1) => { const q4 = rect(u0, w0, u1, w1); G.use(m).quad(...q4.map(([a, b]) => [a, gtop(a, b) + 0.035, b])); };
        for (let u = -W + 4; u < W - 6; u += 6) line(u, H + st - 0.07, u + 3, H + st + 0.07); for (let w = -H + 4; w < H - 6; w += 6) line(W + st - 0.07, w, W + st + 0.07, w + 3);
        if (d.st > 10) { for (let q = 0; q < Math.floor(d.st / 1.1); q++) { line(W - 4, H + 0.3 + q * 1.1, W - 1, H + 0.8 + q * 1.1); line(W + 0.3 + q * 1.1, H - 4, W + 0.8 + q * 1.1, H - 1); } }
      }
    }
    if (whole && h1 < (zn === 'moderno' ? 13 : zn === 'finanzas' ? 10 : 6)) { parks.push({ blk, x, z, W, H, Q, dist: k.dist }); occ.fill(blk, 3); continue; }
    // torres exentas en el barrio financiero
    if (zn === 'finanzas' && whole && r() < 0.62) {
      const o = recipe(zn), sz = 15 + r() * 7, fl = 16 + (r() * r() * 34 | 0) + (h1 % 7 === 0 ? 12 : 0), sl = rect(-sz, -Math.min(sz, H - 3), sz, Math.min(sz, H - 3)); put(sl, { ...o, style: o.style === 'bloque' ? 'oficina' : o.style, pal: o.style === 'bloque' ? pick(P.oficina, r) : o.pal, floors: fl }); courts.push({ x, z, r: W, plaza: 1, Q, W, H, dist: k.dist }); occ.fill(blk, 2); continue;
    }
    const dp = Math.min(H - 1.5, 10.5 + r() * 2.5), open = H - dp > 5, simple = k.dist > 520;
    const run = (u0, u1, mk, ends) => {                        // hilera de casas entre u0 y u1
      let u = u0; let first = true;
      while (u < u1 - 3) {
        const o = recipe(zn), St = STYLES[o.style]; let w = St.bay * (simple ? 5 + (r() * 3 | 0) : 3 + (r() * 3 | 0)); if (u1 - (u + w) < 8) w = u1 - u;
        const poly = mk(u, u + w), last = u + w >= u1 - 0.1;
        if (occ.free(poly.map(([a, b]) => [a + (x - a) * 0.02, b + (z - b) * 0.02]))) put(poly, { ...o, edges: [1, last && ends ? 1 : 0, open ? 1 : 0, first && ends ? 1 : 0] });
        u += w; first = false;
      }
    };
    run(-W, W, (a, b) => rect(a, H - dp, b, H), true);
    run(-W, W, (a, b) => { const q = rect(a, -H, b, -H + dp); return [q[2], q[3], q[0], q[1]]; }, true);
    if (open) {
      run(-H + dp, H - dp, (a, b) => [Q(W, b), Q(W, a), Q(W - dp, a), Q(W - dp, b)], false);
      run(-H + dp, H - dp, (a, b) => [Q(-W, a), Q(-W, b), Q(-W + dp, b), Q(-W + dp, a)], false);
      courts.push({ x, z, r: Math.min(W, H) - dp, dist: k.dist, Q, W: W - dp, H: H - dp });
    }
  }
  city.finish();
  const slabMat = cityMaterial('static', { std: { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 } });
  const addStatic = (g, cast = false, mat = slabMat) => { if (!g.v) return null; const m = new THREE.Mesh(g.build(), mat); m.castShadow = cast; m.receiveShadow = true; m.userData.noOcclude = true; m.raycast = () => {}; scene.add(m); return m; };
  // acera junto a los muros de la pista
  for (const side of [1, -1]) for (let a = 0; a < T.L; a += 300) {
    const G = new Geo().pal(0, 1);
    for (let s = a; s < Math.min(a + 300, T.L); s += 3) {
      if (side < 0 && between(T, s, T.wrap(T.pit.entryA - 24), T.wrap(T.pit.exitB + 34))) continue;
      const s1 = Math.min(s + 3, T.L), q = (ss, o, dy) => { const p = T.pos(T.wrap(ss), side * (world.barrier(ss, side) + o)); return [p[0], p[1] + dy, p[2]]; }, A = q(s, 0.42, 0.1), B = q(s1, 0.42, 0.1), C = q(s1, 7, 0.06), E = q(s, 7, 0.06), F = q(s1, 7.4, -0.5), H = q(s, 7.4, -0.5);
      G.use(M('#c9c3b7', { l: 'calcada', r: 0.85 })); if (side > 0) G.quad(A, B, C, E); else G.quad(B, A, E, C); G.use(M('#a9a59c', { l: 'granite', r: 0.8 })); if (side > 0) G.quad(E, C, F, H); else G.quad(C, E, H, F);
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
  groundMaterial(world, L, { green: (x, z) => { const h = L.hill(x, z); return Math.max(sstep(6, 40, h) * (0.35 + 0.65 * noise2(x * 0.01, z * 0.01)), sstep(150, 420, nearT(x, z) - far) ); } });
  farLand(scene, world, L);
  return { r, low, trk, blocks, quay, city, occ, lots, parks, courts, addStatic, L, zone, pals: P };
}
