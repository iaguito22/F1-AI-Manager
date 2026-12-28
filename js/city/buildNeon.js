// Bahía Neón: monta la ciudad. Frentes estrechos del barrio viejo pegados a la calle, manzanas con zócalo y torre, rascacielos
// con coronas de luz, la otra orilla de la bahía, el muelle, las aceras y la base del mapa de luz.
import * as THREE from 'three';
import { between } from '../track.js';
import { Geo, M } from './geo.js';
import { palette, cityMaterial, setLightMap } from './surf.js';
import { City, hu } from './blocks.js';
import { STYLES } from './modules.js';
import { Occ, occupyTrack, rng, sstep, noise2 } from './plan.js';
import { LightMap } from './noor.js';
import { led } from './landNoor.js';
import { REFL } from './water.js';
import { neonGround } from './neonSuelo.js';
import { farLand } from './ground.js';
import { MAR, MUELLE, orilla } from './neonMap.js';
import { reserva, SINGULARES, PAGODA } from './neonDetalle.js';
import { trazaTren, viaTren, pasilloTren } from './neonTren.js';

const pick = (l, r) => l[Math.floor(r() * l.length)], G1 = (x, m, w) => Math.exp(-(((x - m) / w) ** 2));
export const LED = ['#ff2f8e', '#27d8ff', '#ffb040', '#8a5bff', '#36ffb0', '#ff4a3a', '#4a86ff'];
export const VIEJO = [940, 2560];                         // tramo de pista del barrio viejo (s)

export function buildNeon(ctx) {
  const { T, world, scene, quality } = ctx, L = world.alba, r = rng(7702), low = quality === 'low', bb = world.bb;
  const X0 = bb.x0 - 900, X1 = bb.x1 + 900, Z0 = -190, Z1 = bb.z1 + 1000, occ = new Occ(X0, Z0, X1, Z1, 3); occupyTrack(occ, T, world, 2, 168);
  const trk = new Occ(X0, Z0, X1, Z1, 3); trk.g.set(occ.g); const tp = (s, d) => { const p = T.pos(T.wrap(s), d); return [p[0], p[2]]; };
  // junto al viaducto, sitio para la grúa y para que se vea volar
  for (let s = T.meta.over[0]; s < T.meta.over[1]; s += 6) { const [x, z] = tp(s, 0); occ.disc(x, z, 21, 2); }
  reserva(occ); const tren = trazaTren(L); pasilloTren(occ, tren);
  const city = new City(scene, world.renderer, { near: low ? 45 : 85, night: 1 }), gmin = (P) => Math.min(...P.map(([x, z]) => L.G(x, z)));
  const mat = cityMaterial('static'), slabMat = cityMaterial('static', { std: { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 } });
  const addStatic = (g, { cast = false, m = slabMat, refl = false } = {}) => { if (!g.v) return null; const o = new THREE.Mesh(g.build(), m); o.castShadow = cast; o.receiveShadow = true; o.userData.noOcclude = o.userData.dynamic = true; o.matrixAutoUpdate = false; o.raycast = () => {}; if (refl) o.layers.enable(REFL); scene.add(o); return o; };
  const LM = new LightMap([-1500, -1250, 2050, 1700], low ? 512 : 1024), luz = (ch, x, z, rr, k) => LM.add(ch, x, z, rr, k);

  // ------------------------------------------------------------ luz de los focos: cae al alejarse del muro (la ciudad se alumbra sola)
  {
    const N = LM.N, D = new Float32Array(N * N).fill(1e9), B = LM.box, R = 150;
    for (let s = 0; s < T.L; s += 6) { const p = T.pos(s, 0), cx = (p[0] - B[0]) * LM.sx, cz = (p[2] - B[1]) * LM.sz, rx = R * LM.sx, rz = R * LM.sz; for (let j = Math.max(0, cz - rz | 0); j < Math.min(N, cz + rz); j++) for (let i = Math.max(0, cx - rx | 0); i < Math.min(N, cx + rx); i++) { const d = ((i + 0.5 - cx) / LM.sx) ** 2 + ((j + 0.5 - cz) / LM.sz) ** 2, k = j * N + i; if (d < D[k]) D[k] = d; } }
    const base = LM.L[0]; for (let k = 0; k < N * N; k++) { const d = Math.sqrt(D[k]); base[k] = 0.03 + 0.72 * (d < 14 ? 1 : Math.exp(-Math.pow((d - 14) / 34, 1.1))); }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = B[0] + (i + 0.5) / LM.sx, z = B[1] + (j + 0.5) / LM.sz; if (x > -300 && x < 340 && z > 10 && z < 175) base[j * N + i] = Math.max(base[j * N + i], 0.8 * sstep(175, 150, z)); }
  }

  // ------------------------------------------------------------ paletas y recetas
  const VJ = ['#75504a', '#8d7a66', '#66746e', '#8f887c', '#6c5f66', '#a0957e', '#6a6f78', '#7c6458', '#5a6869', '#8a7470'];
  const PV = VJ.map((c, k) => palette(c, 'plaster', ['#cfc2a8', '#7a3a30', '#3f5a58', '#d8cfba'][k % 4], ['#8a2a26', '#24606a', '#2f6a48', '#5a3a22'][k % 4], 'plaster'));
  const PB = ['#8d9298', '#a39a90', '#6f7a80', '#9a8f86', '#7f8a86', '#b0a79c'].map((c, k) => palette(c, 'concrete', ['#5a6066', '#c4bcae', '#48525a'][k % 3], ['#8a3a32', '#2c5f6a', '#3a3f46'][k % 3], 'concrete'));
  const PT = ['#2c3a4a', '#3a4652', '#4b5863', '#26303c', '#55606a', '#6a6a72', '#3c3448', '#24404a'].map((c, k) => palette(c, 'smooth', ['#8f9498', '#5a6670', '#b7b2a6'][k % 3], '#20262c', 'smooth'));
  const lots = [], torres = [], corona = new Map(), cor = (x, z) => { const k = Math.floor(x / 700) * 1009 + Math.floor(z / 700); let g = corona.get(k); if (!g) corona.set(k, g = new Geo().pal(0, 5)); return g; };
  const put = (P, o) => {
    const cx = (P[0][0] + P[2][0]) / 2, cz = (P[0][1] + P[2][1]) / 2, dist = world.trackDist(cx, cz), y = (o.y ?? gmin(P) - 0.1), res = city.add({ poly: P, y, seed: Math.floor(r() * 4e6), near: dist < 165 && !o.lejos ? 1 : 0, detail: dist < 150, lit: 0.4 + r() * 0.25, roof: 'flat', ...o });
    const w = Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]), dp = Math.hypot(P[2][0] - P[1][0], P[2][1] - P[1][1]), yaw = Math.atan2(-(P[1][1] - P[0][1]), P[1][0] - P[0][0]);
    if (dist < 420) world.addOccluder(cx, cz, w / 2, dp / 2, yaw, y - 2, y + res.h + 1.5);
    const l = { P, x: cx, z: cz, y, h: res.h, res, dist, w, dp, yaw, front: o.front, style: o.style, top: y + res.h }; lots.push(l); return l;
  };
  // remates de luz de una torre: borde de la azotea, aristas o fachada de pantalla
  const luces = (l, fuerte = 1) => {
    const { P, y, top } = l, q = r(), c = pick(LED, r), G = cor(l.x, l.z), alto = top - y, borde = (yy, w, p) => { G.use(led(c, p)); for (let k = 0; k < 4; k++) { const a = P[k], b = P[(k + 1) % 4]; G.bar([a[0], yy, a[1]], [b[0], yy, b[1]], w, 4); } };
    if (q < 0.62 * fuerte) borde(top + 1.1, 0.4, q < 0.3 ? 0 : 1); if (q < 0.16) for (const t of [0.33, 0.66]) borde(y + alto * t, 0.25, 0);
    if (q > 0.55 && q < 0.8 && alto > 50) for (let e = 0; e < 4; e++) if (q > 0.7 || e % 2) G.use(led(c, 1)).bar([P[e][0], y + 6, P[e][1]], [P[e][0], top + 1, P[e][1]], 0.36, 4);
    if (q > 0.95 && alto > 45) { const e = r() * 4 | 0, a = P[e], b = P[(e + 1) % 4], n = [-(b[1] - a[1]), b[0] - a[0]], ln = Math.hypot(...n), dir = ((a[0] + b[0]) / 2 - l.x) * n[0] + ((a[1] + b[1]) / 2 - l.z) * n[1] > 0 ? 1 : -1, s = 0.4 * dir / ln, F = (u, yy) => [a[0] + (b[0] - a[0]) * u + n[0] * s, yy, a[1] + (b[1] - a[1]) * u + n[1] * s], q4 = [F(0.08, y + alto * 0.3), F(0.92, y + alto * 0.3), F(0.92, top - 4), F(0.08, top - 4)]; G.use(led(c, 2)); if (dir > 0) G.quad(...q4); else G.quad(q4[1], q4[0], q4[3], q4[2]); }
    if (alto > 115) { const hh = 12 + r() * 22; G.use(M('#9aa0a4', { r: 0.4, m: 0.7 })).bar([l.x, top - 1, l.z], [l.x, top + hh, l.z], 0.8, 5, 0.2); G.use(led('#ff3020', 0)).cbox(l.x, top + hh, l.z, 1.3, 1.3, 1.3); }
    torres.push({ x: l.x, z: l.z, top, w: l.w });
  };

  // ------------------------------------------------------------ 1) frentes del barrio viejo: casas estrechas, unas pegadas a otras
  const FR = 5.6;                                          // del muro de la pista a la fachada: acera, valla, farolas y puestos
  for (const side of [1, -1]) {
    let s = 640, gap = 3, prev = false;
    while (s < 2790) {
      if (gap-- <= 0) { s += 8.5; gap = 4 + (r() * 5 | 0); prev = false; continue; }
      const old = s > VIEJO[0] - 40 && s < VIEJO[1], q = r(), o = old ? (q < 0.3 ? { style: 'viejo2', pal: pick(PV, r), floors: 3 + (r() * 3 | 0) } : q < 0.52 ? { style: 'galeria', pal: pick(PV, r), floors: 4 + (r() * 3 | 0) } : { style: 'bloque2', pal: pick(PB, r), floors: 5 + (r() * 4 | 0) }) : { style: pick(['bloque2', 'bloque', 'lamas'], r), pal: pick(PB, r), floors: 6 + (r() * 6 | 0) };
      const w = STYLES[o.style].bay * (2 + (r() * 3 | 0) + (old ? 0 : 2)), dp = 11 + r() * 3, s1 = s + w, B = Math.max(world.barrier(s, side), world.barrier(s1, side), world.barrier(s + w / 2, side)), f = B + FR;
      const a = tp(s, side * f), b = tp(s1, side * f), c = tp(s1, side * (f + dp)), d = tp(s, side * (f + dp)), wf = Math.hypot(b[0] - a[0], b[1] - a[1]), wb = Math.hypot(c[0] - d[0], c[1] - d[1]);
      const e0 = prev ? s + 3.2 : s, chk = [tp(e0, side * (f + 0.5)), tp(s1, side * (f + 0.5)), c, tp(e0, side * (f + dp))], tierra = [a, b, c, d].every(([x, z]) => L.sd(x, z) > 9);
      if (tierra && wf > w * 0.55 && wb > 4 && wb < w * 1.9 && occ.free(chk)) {
        const st = prev ? 0 : 1, P = side > 0 ? [b, a, d, c] : [a, b, c, d]; put(P, { ...o, y: Math.min(gmin(P), T.yb[T.idx(s + w / 2)] - 0.4), edges: side > 0 ? [1, st, 1, 0] : [1, 0, 1, st], front: side, lit: 0.55, roof: o.style === 'viejo2' && r() < 0.5 ? 'hip' : 'flat' }); lots[lots.length - 1].s = s + w / 2; lots[lots.length - 1].side = side; occ.fill(P, 2); prev = true; s = s1;
      } else { prev = false; s += 5; }
    }
  }

  // ------------------------------------------------------------ 2) manzanas: bloques apretados junto al barrio viejo; zócalo comercial y torre en el resto
  const D = [
    { x: 760, z: 420, a: 0.05, pu: 43, pw: 37, st: 7.5, t: 'viejo' }, { x: 520, z: 560, a: 0, pu: 44, pw: 37, st: 7.5, t: 'viejo' }, { x: 340, z: 330, a: -0.05, pu: 52, pw: 44, st: 9, t: 'medio' }, { x: 60, z: 580, a: 0.02, pu: 54, pw: 46, st: 10, t: 'medio' },
    { x: 130, z: 1000, a: 0.02, pu: 80, pw: 66, st: 15, t: 'torres' }, { x: 760, z: 900, a: 0.32, pu: 76, pw: 62, st: 14, t: 'torres' }, { x: -640, z: 760, a: -0.22, pu: 80, pw: 64, st: 15, t: 'torres' }, { x: -1050, z: 260, a: 0.18, pu: 80, pw: 64, st: 15, t: 'torres' }, { x: -250, z: 460, a: 0.1, pu: 66, pw: 54, st: 12, t: 'medio' },
  ];
  const cerca = (x, z) => { let b = 1e18, k = 0; D.forEach((d, i) => { const q = (d.x - x) ** 2 + (d.z - z) ** 2; if (q < b) { b = q; k = i; } }); return k; }, cells = [], calles = [], slab = new Map(), SG = (x, z) => { const k = Math.floor(x / 500) * 1009 + Math.floor(z / 500); let g = slab.get(k); if (!g) slab.set(k, g = new Geo().pal(0, 1)); return g; };
  D.forEach((d, di) => {
    const c = Math.cos(d.a), s = Math.sin(d.a), R = 1300; for (let i = -Math.ceil(R / d.pu); i <= R / d.pu; i++) for (let j = -Math.ceil(R / d.pw); j <= R / d.pw; j++) {
      const u = (i + 0.5) * d.pu, w = (j + 0.5) * d.pw, x = d.x + u * c + w * s, z = d.z - u * s + w * c; if (x < X0 + 50 || x > X1 - 50 || z < -40 || z > Z1 - 50 || cerca(x, z) !== di || L.sd(x, z) < 34) continue; cells.push({ d, x, z, c, s, dist: world.trackDist(x, z) });
    }
  });
  cells.sort((a, b) => a.dist - b.dist); const tope = low ? 420 : 820, lejos = low ? 330 : 640; let nT = 0;
  for (const k of cells) {
    const { d, x, z, c, s } = k; if (k.dist > lejos + 200 * noise2(x * 0.004, z * 0.004) || lots.length > tope) continue;
    const W = (d.pu - d.st) / 2, H = (d.pw - d.st) / 2, Q = (u, w) => [x + u * c + w * s, z - u * s + w * c], rect = (u0, w0, u1, w1) => [Q(u0, w1), Q(u1, w1), Q(u1, w0), Q(u0, w0)], blk = rect(-W, -H, W, H);
    calles.push({ x, z, Q, W, H, st: d.st, a: d.a, dist: k.dist, t: d.t });
    const entero = occ.free(blk);
    if (entero && k.dist < 420) { const P4 = blk.map(([a, b]) => [a, L.G(a, b) + 0.2, b]), lo = blk.map(([a, b]) => [a, L.G(a, b) - 0.6, b]), G = SG(x, z); G.use(M('#77757a', { l: 'pavers', r: 0.7 })).quad(...P4); G.use(M('#8a898c', { l: 'granite', r: 0.7 })); for (let q = 0; q < 4; q++) { const n = (q + 1) % 4; G.quad(lo[q], lo[n], P4[n], P4[q]); } }
    const dc = Math.hypot(x - 140, z - 1010), dw = Math.hypot(x + 760, z - 560), fuera = sstep(60, 260, k.dist), alto = d.t === 'viejo' ? 0 : Math.min(1, 0.25 * fuera + 0.85 * G1(dc, 0, 330) + 0.6 * G1(dw, 0, 300));
    if (d.t === 'viejo') {                                  // dos bloques por manzana, con ropa tendida y aires: 6 a 13 plantas
      for (const e of [0, 1]) { const u0 = e ? 0.4 : -W, u1 = e ? W : -0.4, P = rect(u0, -H, u1, H); if (!occ.free(P)) continue; const fl = 6 + (r() * 5 | 0) + (r() < 0.2 ? 5 : 0); const l = put(P, { style: r() < 0.6 ? 'bloque2' : 'bloque', pal: pick(PB, r), floors: fl, edges: [1, e ? 1 : 0, 1, e ? 0 : 1] }); if (r() < 0.25) luces(l, 0.6); }
      occ.fill(blk, 2); continue;
    }
    if (!entero) { const bajo = Math.hypot(x - PAGODA[0], z - PAGODA[1]) < 165;                                         // al borde de la pista: lo que quepa
      for (const [a, b] of [[-1, 0], [0, 1]]) for (const [e, f] of [[-1, 0], [0, 1]]) { const P = rect(a * W + (a ? 0 : 0.6), e * H + (e ? 0 : 0.6), b * W - (b ? 0 : 0.6), f * H - (f ? 0 : 0.6)); if (!occ.free(P)) continue; put(P, { style: pick(['bloque2', 'lamas', 'bloque', 'torre'], r), pal: pick(PB, r), floors: bajo ? 2 + (r() * 3 | 0) : 5 + (r() * 9 | 0) }); occ.fill(P, 2); } continue;
    }
    if (hu(Math.round(x), Math.round(z), 5) % 100 < 5) { occ.fill(blk, 4); (calles.plazas ||= []).push(calles[calles.length - 1]); continue; }   // plaza
    // alrededor de la pagoda, casas bajas: que se vea desde el viaducto
    if (Math.hypot(x - PAGODA[0], z - PAGODA[1]) < 165 && k.dist < 130) { const m = 2 + (r() * 2 | 0); for (let q = 0; q < m; q++) { const P = rect(-W + 2 * W * q / m, -H, -W + 2 * W * (q + 1) / m, H); put(P, { style: pick(['viejo2', 'galeria', 'bloque2'], r), pal: pick(PV, r), floors: 2 + (r() * 3 | 0), roof: r() < 0.5 ? 'hip' : 'flat', edges: [1, q === m - 1 ? 1 : 0, 1, q ? 0 : 1] }); } occ.fill(blk, 2); continue; }
    const fl = Math.round(9 + 9 * r() + 44 * alto * (0.35 + 0.8 * r())), i = Math.min(W, H) * (0.12 + 0.2 * r()), est = fl > 22 ? pick(['oficina', 'aletas', 'torre', 'oficina'], r) : pick(['torre', 'lamas', 'hotel', 'bloque'], r);
    if (k.dist < 300) { const z0 = put(blk.map(([a, b]) => [x + (a - x) * 0.94, z + (b - z) * 0.94]), { style: r() < 0.5 ? 'bloque2' : 'lamas', pal: pick(PB, r), floors: 2 + (r() * 3 | 0), lit: 0.75 }), P = rect(-W + i, -H + i, W - i, H - i); luces(put(P, { y: z0.top - 0.2, style: est, pal: pick(PT, r), floors: fl, ground: false })); }
    else luces(put(rect(-W + i, -H + i, W - i, H - i), { style: est, pal: pick(PT, r), floors: fl + 3, lejos: true })); nT++;
    occ.fill(blk, 2);
  }

  // ------------------------------------------------------------ 3) la otra orilla: hotelitos, y detrás las torres
  const skyl = (x) => Math.max(0.14, G1(x, 60, 300), 0.8 * G1(x, 820, 260), 0.62 * G1(x, -720, 280), 0.34 * G1(x, 1500, 360)), T2 = SINGULARES.map(([x, b], k) => ({ x, z: orilla(x) - b, w: k === 1 ? 130 : 78 })), libre = (x, z, w) => T2.every((t) => Math.hypot(t.x - x, t.z - z) > (t.w + w) * 0.6 + 6);
  const alza = (x, z, w, d, a, o) => { const c = Math.cos(a), s = Math.sin(a), P = [[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]].map(([u, v]) => [x + u * c + v * s, z - u * s + v * c]), y = gmin(P) - 0.3, h = city.add({ poly: P, y, seed: Math.floor(r() * 4e6), near: 0, detail: false, lit: 0.35 + r() * 0.3, roof: 'flat', ...o }).h; T2.push({ x, z, w }); luces({ P, x, z, y, w, top: y + h }, 1.25); };
  for (let x = -1500; x < 2000; x += 46 + r() * 24) alza(x, orilla(x) - 40 - r() * 10, 32 + r() * 18, 18 + r() * 8, (r() - 0.5) * 0.14, { floors: 4 + (r() * 5 | 0), style: pick(['lamas', 'hotel', 'aletas', 'bloque'], r), pal: pick(PB, r) });
  for (let k = 0; k < (low ? 500 : 1300) && T2.length < (low ? 130 : 260); k++) { const x = -1500 + r() * 3450, back = 84 + Math.pow(r(), 1.3) * 500, z = orilla(x) - back, fl = Math.round(9 + 62 * skyl(x) * (0.4 + 0.75 * r()) * (1 - 0.3 * back / 600)), w = 22 + r() * 12 + fl * 0.12; if (!libre(x, z, w)) continue; alza(x, z, w, w * (0.65 + r() * 0.35), (r() - 0.5) * 0.6, { floors: fl, style: pick(fl > 24 ? ['oficina', 'aletas', 'oficina', 'torre'] : ['torre', 'lamas', 'bloque'], r), pal: pick(PT, r) }); luz(r() < 0.6 ? 1 : 2, x, z + 20, 60, 0.6); }
  city.finish(() => false);
  for (const g of corona.values()) addStatic(g, { m: mat, refl: true });

  // ------------------------------------------------------------ muelles: el del paseo y el de enfrente, con tira de luz sobre el agua
  {
    const G = new Geo().pal(0, 2), C = 9, mu = M('#6f6a64', { l: 'ashlar', r: 0.8 }), lo = M('#8d8a88', { l: 'granite', r: 0.55 }), rej = M('#c9ccd0', { r: 0.3, m: 0.8 }), Y = (x, z) => L.G(x, z) + 0.5;
    for (let k = 1; k < MUELLE.length - 2; k++) {
      const a = MUELLE[k], b = MUELLE[k + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 12)), tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l, P = (t, d, y) => [a[0] + tx * t - tz * d, y, a[1] + tz * t + tx * d], alt = (t) => { const p = P(t, 14, 0); return Math.max(MAR + 1.4, Y(p[0], p[2])); };
      for (let q = 0; q < n; q++) { const t0 = l * q / n, t1 = l * (q + 1) / n, y0 = alt(t0), y1 = alt(t1), m = P((t0 + t1) / 2, 0, 0); G.use(mu).quad(P(t1, 0, MAR - 5), P(t0, 0, MAR - 5), P(t0, 0, y0), P(t1, 0, y1)); if (m[0] < -1500 || m[0] > 1600 || m[2] > 1100) continue; G.use(lo).quad(P(t0, C, y0), P(t1, C, y1), P(t1, 0, y1), P(t0, 0, y0)); G.use(led(Math.floor((m[0] + m[2]) / 130) % 2 ? '#ff2f8e' : '#27d8ff', 0)).bar(P(t0, -0.12, y0 - 0.5), P(t1, -0.12, y1 - 0.5), 0.07, 3); for (const h of [1.05, 0.55]) G.use(rej).bar(P(t0, 0.5, y0 + h), P(t1, 0.5, y1 + h), h > 1 ? 0.045 : 0.02, 4); for (let e = 0; e < 4; e++) { const p = P(t0 + (t1 - t0) * e / 4, 0.5, y0 + (y1 - y0) * e / 4); G.bar(p, [p[0], p[1] + 1.05, p[2]], 0.03, 4); } }
    }
    for (let x = -1600; x < 2100; x += 25) { const P = (xx, d, y) => [xx, y, orilla(xx) - d]; G.use(mu).quad(P(x, 0, MAR - 3), P(x + 25, 0, MAR - 3), P(x + 25, 0, 3.3), P(x, 0, 3.3)); G.use(lo).quad(P(x, 0, 3.3), P(x + 25, 0, 3.3), P(x + 25, 24, 3.3), P(x, 24, 3.3)); G.use(led(LED[Math.floor(x / 150 + 40) % 7], 0)).bar(P(x, -0.2, 2.5), P(x + 25, -0.2, 2.5), 0.3, 3); luz(1, x + 12, orilla(x) - 12, 26, 0.9); }
    addStatic(G, { refl: true });
  }
  // aceras junto al muro de la pista (las del barrio viejo, mojadas y oscuras)
  for (const side of [1, -1]) for (let a = 0; a < T.L; a += 600) {
    const G = new Geo().pal(0, 1); for (let s = a; s < Math.min(a + 600, T.L); s += 4) {
      if (T.over[T.idx(s)] && T.y[T.idx(s)] - T.yb[T.idx(s)] > 0.5) continue; if (side < 0 && between(T, s, T.wrap(T.pit.entryA - 24), T.wrap(T.pit.exitB + 34))) continue;
      const s1 = Math.min(s + 4, T.L), q = (ss, o, dy) => { const p = T.pos(T.wrap(ss), side * (world.barrier(ss, side) + o)); return [p[0], p[1] + dy, p[2]]; }, A = q(s, 0.42, 0.08), B = q(s1, 0.42, 0.08), C = q(s1, FR + 0.6, 0.05), E = q(s, FR + 0.6, 0.05); if (Math.hypot(C[0] - E[0], C[2] - E[2]) < 0.6 || L.sd(C[0], C[2]) < 2 || L.sd(E[0], E[2]) < 2) continue; const F = q(s1, FR + 1, -0.6), H = q(s, FR + 1, -0.6);
      G.use(M('#6b6a6e', { l: 'pavers', r: 0.55 })); if (side > 0) G.quad(A, B, C, E); else G.quad(B, A, E, C); G.use(M('#7c7b80', { l: 'granite', r: 0.6 })); if (side > 0) G.quad(E, C, F, H); else G.quad(C, E, H, F);
    } addStatic(G);
  }
  for (const g of slab.values()) addStatic(g);
  for (const g of viaTren(tren, L, world)) addStatic(g, { m: mat, cast: true, refl: true });

  // terreno: asfalto de ciudad mojado; los montes de alrededor, a oscuras
  neonGround(world, L, (x, z) => Math.max(sstep(1150, 1500, Math.hypot(x - 180, z - 330)), L.sd(x, z) < 0 && z < -600 ? sstep(320, 420, orilla(x) - z) : 0));
  farLand(scene, world, L, { col: [[0.012, 0.016, 0.014], [0.018, 0.02, 0.018], [0.02, 0.02, 0.022]] });
  return { city, occ, trk, r, low, L, LM, luz, lots, calles, torres, tren, addStatic, mat, tp, PV, PB, FR, fin: () => setLightMap(LM, L.G) };
}
