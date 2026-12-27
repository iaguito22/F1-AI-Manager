// El pueblo de Punta Serena: casas de colores en gradas sobre las curvas de nivel de la colina, calles empedradas con muro de
// contención, escaleras, y una primera línea de casas altas en el muelle. planPueblo: solo el reparto (antes de plantar árboles).
import { between } from '../track.js';
import { Geo, M } from './geo.js';
import { palette } from './surf.js';
import { Occ, occupyTrack, rng, noise2 } from './plan.js';
import { PUEBLO, MAR } from './serena.js';

export const CIMA = [742, 604], TORRE = [958, 772];
export function planPueblo(ctx, mar) {
  const { T, world } = ctx, Y = world.meshY, r = rng(2207), occ = new Occ(420, 330, 1060, 940, 1.5), occT = new Occ(420, 330, 1060, 940, 1.5); occupyTrack(occT, T, world, 2.5, 60);
  // encima del túnel no hay pista que respetar: solo sus bocas
  const [t0, t1] = T.meta.tunnel, lib = (x, z) => { const q = world.nearest(x, z, 4); if (q.i < 0) return true; const s = q.i * T.ds; return T.inTunnel(s) && T.ahead(t0, s) > 16 && T.ahead(s, t1) > 16; };
  for (let j = 0; j < occT.nz; j++) for (let i = 0; i < occT.nx; i++) { const k = j * occT.nx + i, x = occT.x0 + (i + 0.5) * 1.5, z = occT.z0 + (j + 0.5) * 1.5; if ((occT.g[k] && !lib(x, z)) || mar.sd(x, z) < 11) occ.g[k] = 1; }
  // muelle: paseo de 13 m y casas de 11 m de fondo
  const casas = [], calles = [], muelle = []; { let s = 1816; while (s < 2019) { const w = r() < 0.62 ? 6.6 : 9.9, e = Math.min(2020, s + w), P = (q, d) => { const p = T.pos(q, -(world.barrier(q, -1) + d)); return [p[0], p[2]]; }, dd = 13.2 + (r() - 0.5) * 0.9, poly = [P(s, dd), P(e, dd), P(e, dd + 11), P(s, dd + 11)], y = T.y[T.idx((s + e) / 2)] - 0.12; muelle.push({ poly, y, w: e - s, s: (s + e) / 2 }); occ.fill(poly, 2); s = e; } }
  for (let s = 1806; s < 2034; s += 3) { const a = T.pos(s, -(world.barrier(s, -1) + 0.2)), b = T.pos(s + 3.2, -(world.barrier(s + 3, -1) + 0.2)), c = T.pos(s + 3.2, -(world.barrier(s + 3, -1) + 27)), d = T.pos(s, -(world.barrier(s, -1) + 27)); occ.fill([[a[0], a[2]], [b[0], b[2]], [c[0], c[2]], [d[0], d[2]]], 3); }
  for (let s = 1792; s < 2044; s += 3) { const P = (q, d) => { const p = T.pos(q, d); return [p[0], p[2]]; }; occ.fill([P(s, 9), P(s + 3.2, 9), P(s + 3.2, T.hwAt(s) + 25), P(s, T.hwAt(s) + 25)], 3); }
  occ.disc(CIMA[0], CIMA[1], 27, 4); occ.disc(TORRE[0], TORRE[1], 9, 4);
  // curvas de nivel: de cada cota sale una calle con casas a la parte de arriba
  const [cx, cz] = PUEBLO, NA = 540, niveles = [];
  for (let yk = 15.5; yk < 76; yk += 7.1) {
    const C = []; for (let k = 0; k < NA; k++) { const a = k / NA * 6.28319, ca = Math.cos(a), sa = Math.sin(a); let q = 6; while (q < 300 && Y(cx + ca * q, cz + sa * q) > yk) q += 1.5; C.push(q); }
    for (let p = 0; p < 6; p++) { const D = C.slice(); for (let k = 0; k < NA; k++) { let s = 0; for (let j = -4; j <= 4; j++) s += D[(k + j + NA) % NA]; C[k] = s / 9; } }
    const pts = C.map((q, k) => { const a = k / NA * 6.28319; return [cx + Math.cos(a) * q, cz + Math.sin(a) * q, q]; }); niveles.push({ y: yk, pts });
  }
  // cuánto pueblo hay en cada sitio: lleno hacia el puerto y el sur, suelto (huertos y limoneros) hacia el interior
  const lleno = (x, z, y) => { const a = Math.atan2(z - cz, x - cx), lado = Math.max(0, Math.cos(a - 0.75)); return 0.3 + 0.95 * Math.pow(lado, 0.7) + 0.35 * Math.max(0, (y - 45) / 30) + 0.35 * (noise2(x / 47, z / 47) - 0.5); };
  for (const N of niveles) {
    const P = N.pts, n = P.length, S = [0]; for (let k = 1; k <= n; k++) S.push(S[k - 1] + Math.hypot(P[k % n][0] - P[k - 1][0], P[k % n][1] - P[k - 1][1])); const tot = S[n], at = (s) => { s = ((s % tot) + tot) % tot; let a = 0, b = n; while (b - a > 1) { const m = (a + b) >> 1; if (S[m] <= s) a = m; else b = m; } const t = (s - S[a]) / (S[b] - S[a]), A = P[a], B = P[b % n], l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1; return { x: A[0] + (B[0] - A[0]) * t, z: A[1] + (B[1] - A[1]) * t, tx: (B[0] - A[0]) / l, tz: (B[1] - A[1]) / l }; };
    let s = r() * 10, desde = null; const yc = N.y - 0.5, tramo = []; void desde;
    while (s < tot - 4) {
      const w = r() < 0.66 ? 6.6 : 9.9, a = at(s), b = at(s + w), m = at(s + w / 2), f = lleno(m.x, m.z, N.y); if (r() > f) { s += 5 + r() * 9; continue; } if (r() < 0.07) { s += 3; continue; }
      const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, ix = -dz / l, iz = dx / l, sg = (cx - m.x) * ix + (cz - m.z) * iz > 0 ? 1 : -1, nx = ix * sg, nz = iz * sg, dp = 6.8 + r() * 2.4, r0 = (r() - 0.5) * 0.5, q = (p, d) => [p.x + nx * (d + r0), p.z + nz * (d + r0)], poly = [q(a, 0), q(b, 0), q(b, dp), q(a, dp)];
      if (!occ.free(poly)) { s += 3; continue; } const y1 = Math.max(...poly.map(([x, z]) => Y(x, z))); if (y1 - yc > 9 || poly.some(([x, z]) => Y(x, z) < yc - 5)) { s += 3; continue; }
      occ.fill(poly, 2); casas.push({ poly, y: yc, w, fl: 2 + (r() < 0.45 ? 1 : 0) + (y1 - yc > 6 ? 1 : 0), nx, nz, x: m.x, z: m.z, f }); tramo.push([s, s + w]); s += w + (r() < 0.12 ? 1.6 + r() * 2 : 0.02);
    }
    // calle: donde hay casas cerca, a la parte de abajo
    let q0 = null, q1 = 0; const cierra = () => { if (q0 != null && q1 - q0 > 14) { const L = []; for (let e = q0 - 3; e <= q1 + 3; e += 2.4) { const p = at(e), ix = -p.tz, iz = p.tx, sg = (cx - p.x) * ix + (cz - p.z) * iz > 0 ? 1 : -1; L.push([p.x, p.z, -ix * sg, -iz * sg]); } calles.push({ y: yc, L }); } q0 = null; };
    for (const [a, b] of tramo) { if (q0 == null) q0 = a; else if (a - q1 > 17) { cierra(); q0 = a; } q1 = b; } cierra();
  }
  for (const c of calles) for (const [x, z, ox, oz] of c.L) occ.disc(x + ox * 1.9, z + oz * 1.9, 2.2, 5);
  return { occ, casas, calles, muelle, lleno };
}

const MUROS = ['#ecd09a', '#e0ad8c', '#ecc3b4', '#f0e4cc', '#f5efe2', '#d29283', '#f0e0b4', '#f0d6c0', '#ebcfb0', '#c6d6d6', '#f3e9d2', '#e4b698', '#f2ead9', '#eedbb8'], POST = ['#2f6a4f', '#2f5f8a', '#5c4634', '#3f7f78', '#7a3a2c'];
export function buildPueblo(ctx, plan, city, { add, r, low }) {
  const { world } = ctx, Y = world.meshY, PA = []; for (const m of MUROS) for (const p of [0, 1]) PA.push(palette(m, 'plaster', p ? '#f4ecdc' : '#e9dcc4', POST[(PA.length * 3 + p) % POST.length], 'smooth')); const pick = (l) => l[Math.floor(r() * l.length)], terrazas = [];
  let ant = -1; const pal = () => { let k; do k = Math.floor(r() * PA.length); while (Math.floor(k / 2) === ant); ant = Math.floor(k / 2); return PA[k]; };
  for (const c of plan.muelle) { const fl = 3 + (r() * 2.6 | 0), hip = r() < 0.6, o = city.add({ poly: c.poly, y: c.y, floors: fl, style: 'pueblo', pal: pal(), seed: Math.floor(r() * 4e6), near: 1.25, lit: 0.2, roof: hip ? 'hip' : 'flat', edges: [1, 0, 0, 0] }); world.addOccluder((c.poly[0][0] + c.poly[2][0]) / 2, (c.poly[0][1] + c.poly[2][1]) / 2, c.w / 2, 5.5, Math.atan2(-(c.poly[1][1] - c.poly[0][1]), c.poly[1][0] - c.poly[0][0]), c.y - 2, c.y + o.h + 1); c.h = o.h; c.o = o; }
  for (const c of plan.casas) {
    const hip = r() < 0.5, o = city.add({ poly: c.poly, y: c.y - 0.6, floors: c.fl, style: 'pueblo', pal: pal(), seed: Math.floor(r() * 4e6), near: low ? 0.7 : 1.1, lit: 0.2, roof: hip ? 'hip' : 'flat', edges: [1, 1, 1, 1], detail: world.trackDist(c.x, c.z) < 330 });
    if (world.trackDist(c.x, c.z) < 260) world.addOccluder((c.poly[0][0] + c.poly[2][0]) / 2, (c.poly[0][1] + c.poly[2][1]) / 2, c.w / 2, 4, Math.atan2(-(c.poly[1][1] - c.poly[0][1]), c.poly[1][0] - c.poly[0][0]), c.y - 2, c.y + o.h); c.o = o; c.h = o.h; if (!hip) terrazas.push([(c.poly[0][0] + c.poly[2][0]) / 2, c.y - 0.6 + o.h, (c.poly[0][1] + c.poly[2][1]) / 2, Math.atan2(c.nx, c.nz)]);
  }
  // calles: empedrado, pretil encalado y muro de contención hasta el suelo
  let G = new Geo().pal(0, 1); const losa = M('#c9b893', { l: 'cobble', r: 0.9 }), muro = M('#c2ad86', { l: 'rustic', r: 0.95 }), cal = M('#f1ebdd', { l: 'plaster', r: 0.9 });
  for (const c of plan.calles) {
    const L = c.L, y = c.y + 0.04, W = 3.5; for (let k = 0; k < L.length - 1; k++) {
      const a = L[k], b = L[k + 1], p = (q, d, h) => [q[0] + q[2] * d, h, q[1] + q[3] * d], dentro = (q) => plan.occ.at(q[0] + q[2] * 2, q[1] + q[3] * 2) !== 1; if (!dentro(a) || !dentro(b)) continue; const f = (A, B, C, D) => { const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], ny = u[2] * v[0] - u[0] * v[2]; return ny; };
      const A = p(a, -0.5, y), B = p(b, -0.5, y), C = p(b, W, y), D = p(a, W, y), s = f(A, B, C, D) > 0, q = (e, g, h, i) => (s ? G.quad(e, g, h, i) : G.quad(i, h, g, e)); G.use(losa); q(A, B, C, D); const g0 = Math.min(Y(D[0], D[2]), Y(p(a, W + 2, 0)[0], p(a, W + 2, 0)[2])) - 1, g1 = Math.min(Y(C[0], C[2]), Y(p(b, W + 2, 0)[0], p(b, W + 2, 0)[2])) - 1;
      if (y - Math.max(g0, g1) > 8) continue; const h = 0.95, T1 = p(a, W, y + h), T2 = p(b, W, y + h), U1 = p(a, W + 0.35, y + h), U2 = p(b, W + 0.35, y + h), V1 = p(a, W + 0.35, y - 0.05), V2 = p(b, W + 0.35, y - 0.05), X1 = p(a, W + 0.35, Math.min(g0, y - 0.1)), X2 = p(b, W + 0.35, Math.min(g1, y - 0.1)); G.use(cal); q(D, C, T2, T1); q(T1, T2, U2, U1); q(U1, U2, V2, V1); G.use(muro); q(V1, V2, X2, X1);
    }
    if (G.v > 30000) { add(G); G = new Geo().pal(0, 1); }
  }
  add(G); return { terrazas };
}
// iglesia de la cima: nave encalada, cúpula de tejas vidriadas y campanario; en local mira a −z
export function iglesia() {
  const G = new Geo().pal(0, 1), cal = M('#f4ecdb', { l: 'plaster', r: 0.9 }), oc = M('#e2b562', { l: 'plaster', r: 0.9 }), pi = M('#e3d6ba', { l: 'ashlar', r: 0.85 }), te = M('#c9794f', { l: 'tile', r: 0.85 }), v = [M('#2f7f86', { r: 0.25 }), M('#d9a83a', { r: 0.25 }), M('#e9e3d0', { r: 0.25 })], os = M('#1b1712', { r: 0.6 }), oro = M('#d8b04a', { r: 0.3, m: 0.8 });
  const dos = (x0, x1, z0, z1, h, k) => { const m = (x0 + x1) / 2; G.use(te).quad([x0 - 0.5, h - 0.2, z1], [m, h + k, z1], [m, h + k, z0], [x0 - 0.5, h - 0.2, z0]).quad([m, h + k, z1], [x1 + 0.5, h - 0.2, z1], [x1 + 0.5, h - 0.2, z0], [m, h + k, z0]); G.use(cal).poly([[x1, h, z0], [x0, h, z0], [m, h + k - 0.1, z0]]).poly([[x0, h, z1], [x1, h, z1], [m, h + k - 0.1, z1]]); };
  G.use(pi).cbox(0, -7, 1, 21, 7.4, 31); for (let k = 0; k < 6; k++) G.cbox(0, -7, -15.2 - k * 0.5, 13, 7.2 - k * 0.2, 0.6);
  G.use(cal).cbox(0, 0.4, 1, 10.5, 9.6, 25).cbox(0, 0.4, 5, 18, 8.2, 8.5); dos(-5.25, 5.25, -11.5, 13.5, 10, 2.6); dos(-9, 9, 1, 9.1, 8.5, 0.01); G.use(te).quad([-9.4, 8.5, 9.4], [9.4, 8.5, 9.4], [9.4, 9.4, 5], [-9.4, 9.4, 5]).quad([9.4, 8.5, 0.6], [-9.4, 8.5, 0.6], [-9.4, 9.4, 5], [9.4, 9.4, 5]);
  // fachada barroca con aletas, portada y rosetón
  { const f = [[-6, 0.4], [6, 0.4], [6, 9.6], [5.2, 10.4], [3.4, 11], [2.6, 13], [1.4, 14.2], [0, 14.7], [-1.4, 14.2], [-2.6, 13], [-3.4, 11], [-5.2, 10.4], [-6, 9.6]].map(([x, y]) => [-x, y]); G.at(0, 0, -11.5, Math.PI); G.use(oc).face(f.map(([x, y]) => [-x, y]), 0.55); G.use(cal); for (let k = 0; k < f.length; k++) { const a = f[k], b = f[(k + 1) % f.length]; G.quad([-a[0], a[1], -0.2], [-a[0], a[1], 0.7], [-b[0], b[1], 0.7], [-b[0], b[1], -0.2]).quad([-b[0], b[1], -0.2], [-b[0], b[1], 0.7], [-a[0], a[1], 0.7], [-a[0], a[1], -0.2]); G.bar([-a[0], a[1], 0.6], [-b[0], b[1], 0.6], 0.2, 4); } G.use(cal).cbox(0, 9.2, 0.6, 12.4, 0.45, 0.5); for (const x of [-5.4, -2.7, 2.7, 5.4]) G.cbox(x, 0.4, 0.6, 0.75, 8.9, 0.35); G.cbox(0, 0.4, 0.7, 3.2, 4.9, 0.4); G.use(M('#4b3322', { l: 'wood' })).cbox(0, 0.4, 0.82, 2.1, 3.9, 0.3); G.use(os).poly(Array.from({ length: 16 }, (_, k) => [Math.cos(k * 0.3927) * 1.1, 7.1 + Math.sin(k * 0.3927) * 1.1, 0.62])); G.use(cal); for (let k = 0; k < 16; k++) { const a = k * 0.3927, b = a + 0.3927; G.bar([Math.cos(a) * 1.25, 7.1 + Math.sin(a) * 1.25, 0.66], [Math.cos(b) * 1.25, 7.1 + Math.sin(b) * 1.25, 0.66], 0.16, 4); } G.reset(); }
  // tambor y cúpula en gajos de color
  G.use(cal).lathe(0, 5, [[4.7, 8.8], [4.7, 13.4]], 16); G.use(pi).lathe(0, 5, [[5.1, 13.4], [5.1, 13.9], [4.6, 14]], 16); for (let k = 0; k < 8; k++) { const a = k * 0.7854; G.at(Math.cos(a) * 4.68, 10, 5 + Math.sin(a) * 4.68, Math.PI / 2 - a); G.use(os).box(-0.45, 0, 0, 0.45, 2.2, 0.04, 'F'); G.use(pi).box(-0.65, -0.2, -0.05, -0.45, 2.4, 0.14).box(0.45, -0.2, -0.05, 0.65, 2.4, 0.14).box(-0.65, 2.2, -0.05, 0.65, 2.45, 0.16); G.reset(); }
  for (let j = 0; j < 9; j++) for (let k = 0; k < 24; k++) { const t0 = j / 9 * 1.5, t1 = (j + 1) / 9 * 1.5, a = k / 24 * 6.2832, b = (k + 1) / 24 * 6.2832, q = (t, w) => [4.55 * Math.cos(t) * Math.cos(w), 13.9 + 5.2 * Math.sin(t), 5 + 4.55 * Math.cos(t) * Math.sin(w)], n = (t, w) => [Math.cos(t) * Math.cos(w), Math.sin(t), Math.cos(t) * Math.sin(w)]; G.use(v[(k + j) % 6 < 3 ? 0 : (k + j) % 6 === 4 ? 2 : 1]).quadN(q(t0, b), q(t0, a), q(t1, a), q(t1, b), n(t0, b), n(t0, a), n(t1, a), n(t1, b)); }
  G.use(cal).lathe(0, 5, [[0.95, 18.9], [0.95, 21], [1.2, 21.1], [1.2, 21.3], [0.1, 22.8]], 10); G.use(oro).bar([0, 22.7, 5], [0, 24.6, 5], 0.07).bar([-0.5, 23.9, 5], [0.5, 23.9, 5], 0.07);
  // campanario exento a la derecha
  { const x = 8.6, z = -8.5, w = 5; G.use(cal).cbox(x, 0.4, z, w, 21, w); G.use(pi); for (const y of [7.4, 14.4, 21.2, 27.6]) G.cbox(x, y, z, w + 0.8, 0.5, w + 0.8); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { G.cbox(x + a * w / 2, 0.4, z + b * w / 2, 0.8, 21, 0.8); G.use(cal).cbox(x + a * 1.95, 21.7, z + b * 1.95, 1.3, 6, 1.3); G.use(pi); } G.use(M('#8a6a34', { r: 0.4, m: 0.7 })).lathe(x, z, [[1.15, 23], [0.9, 23.8], [0.6, 24.9], [0.1, 25.3]], 10); for (const [a, b, yw] of [[0, -1, Math.PI], [0, 1, 0], [1, 0, 1.5708], [-1, 0, -1.5708]]) { G.at(x + a * 2.52, 17, z + b * 2.52, yw); G.use(M('#f3ecd8', { r: 0.6 })).poly(Array.from({ length: 18 }, (_, k) => [Math.cos(k * 0.349) * 1.35, Math.sin(k * 0.349) * 1.35, 0.06])); G.use(os).box(-0.06, 0, 0.07, 0.06, 1.1, 0.1, 'F').box(0, -0.06, 0.07, 0.75, 0.06, 0.1, 'F'); G.reset(); }
    for (let j = 0; j < 6; j++) for (let k = 0; k < 16; k++) { const t0 = j / 6 * 1.5, t1 = (j + 1) / 6 * 1.5, a = k / 16 * 6.2832, b = (k + 1) / 16 * 6.2832, q = (t, u) => [x + 2.35 * Math.cos(t) * Math.cos(u), 28.1 + 3.1 * Math.sin(t), z + 2.35 * Math.cos(t) * Math.sin(u)], n = (t, u) => [Math.cos(t) * Math.cos(u), Math.sin(t), Math.cos(t) * Math.sin(u)]; G.use(v[(k >> 1) % 2 ? 0 : 1]).quadN(q(t0, b), q(t0, a), q(t1, a), q(t1, b), n(t0, b), n(t0, a), n(t1, a), n(t1, b)); } G.use(oro).bar([x, 31, z], [x, 33.4, z], 0.07).bar([x - 0.5, 32.7, z], [x + 0.5, 32.7, z], 0.07); }
  return G;
}
// torre de vigía del cabo
export function vigia(H = 15) {
  const G = new Geo().pal(0, 1), s = M('#d9c7a0', { l: 'rustic', r: 0.95 }), c = M('#e6d8ba', { l: 'ashlar', r: 0.9 }); G.use(s).lathe(0, 0, [[7.6, -6], [6.4, 0], [5.3, 5], [5.1, H]], 24); G.use(c).lathe(0, 0, [[5.5, 4.9], [5.6, 5.3], [5.3, 5.6]], 24); for (let k = 0; k < 24; k++) { const a = k * 0.2618; G.at(Math.cos(a) * 5.35, H - 0.6, Math.sin(a) * 5.35, Math.PI / 2 - a).cbox(0, 0, 0.15, 0.55, 1.2, 0.9).reset(); } G.lathe(0, 0, [[5.1, H + 0.5], [5.95, H + 0.6], [5.95, H + 1.6], [5.4, H + 1.6], [5.4, H + 0.7], [0.01, H + 0.7]], 24); for (let k = 0; k < 12; k++) { const a = k * 0.5236; G.at(Math.cos(a) * 5.68, H + 1.6, Math.sin(a) * 5.68, Math.PI / 2 - a).cbox(0, 0, 0, 1.6, 1.0, 0.55).reset(); }
  G.use(M('#1b1712')); for (const [a, y] of [[0.4, 8], [2.2, 9], [4, 7.5], [5.3, 10]]) G.at(Math.cos(a) * 5.2, y, Math.sin(a) * 5.2, Math.PI / 2 - a).box(-0.35, 0, 0, 0.35, 1.3, 0.1, 'F').reset(); return G;
}
