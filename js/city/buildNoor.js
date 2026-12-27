// Al Noor: monta el sitio. Horizonte de torres al otro lado de la laguna, zoco de adobe, paseo con carretera y mapa de luz.
import * as THREE from 'three';
import { between } from '../track.js';
import { Geo, M } from './geo.js';
import { palette, cityMaterial, setLightMap } from './surf.js';
import { City } from './blocks.js';
import { Occ, occupyTrack, rng, sstep, noise2 } from './plan.js';
import { groundMaterial, farLand, sandMat } from './ground.js';
import { AGUA, HOTEL, QASR, MEDINA, CAMPAMENTO, OASIS, PASEO, costaS, costaN, LightMap } from './noor.js';
import { led } from './landNoor.js';
import { REFL } from './water.js';

const pick = (l, r) => l[Math.floor(r() * l.length)];
const G1 = (x, m, w) => Math.exp(-(((x - m) / w) ** 2));
// monumentos del horizonte: aguja, aro y vela (x, separación de la orilla)
export const AGUJA = [150, 330], ARO = [-560, 150], VELA = [900, 210];

export function buildNoor(ctx) {
  const { T, world, scene, quality } = ctx, L = world.alba, r = rng(4401), low = quality === 'low', bb = world.bb;
  const X0 = bb.x0 - 1000, X1 = bb.x1 + 800, Z0 = -160, Z1 = bb.z1 + 700, occ = new Occ(X0, Z0, X1, Z1, 3); occupyTrack(occ, T, world, 2, 168);
  const trk = new Occ(X0, Z0, X1, Z1, 3); trk.g.set(occ.g); occ.disc(QASR[0], QASR[1], 74, 4);
  const city = new City(scene, world.renderer, { near: low ? 45 : 85, night: 1 }), gmin = (P) => Math.min(...P.map(([x, z]) => L.G(x, z)));
  const mat = cityMaterial('static'), slabMat = cityMaterial('static', { std: { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 } });
  const addStatic = (g, { cast = false, m = slabMat, refl = false } = {}) => { if (!g.v) return null; const o = new THREE.Mesh(g.build(), m); o.castShadow = cast; o.receiveShadow = true; o.userData.noOcclude = o.userData.dynamic = true; o.matrixAutoUpdate = false; o.raycast = () => {}; if (refl) o.layers.enable(REFL); scene.add(o); return o; };
  const LM = new LightMap([-1750, -1250, 2350, 1650], low ? 512 : 1024), luz = (ch, x, z, rr, k) => { LM.add(ch, x, z, rr, k); if (rr >= 20 && z > -200) (world.glows ||= []).push({ x, z, r: rr, e: Math.min(0.6, k * 0.3), y: L.G(x, z) + 9 }); };

  // ------------------------------------------------------------ luz de los focos: se cae al alejarse del muro
  {
    const N = LM.N, D = new Float32Array(N * N).fill(1e9), B = LM.box, R = 230;
    for (let s = 0; s < T.L; s += 6) { const p = T.pos(s, 0), cx = (p[0] - B[0]) * LM.sx, cz = (p[2] - B[1]) * LM.sz, rx = R * LM.sx, rz = R * LM.sz; for (let j = Math.max(0, cz - rz | 0); j < Math.min(N, cz + rz); j++) for (let i = Math.max(0, cx - rx | 0); i < Math.min(N, cx + rx); i++) { const d = ((i + 0.5 - cx) / LM.sx) ** 2 + ((j + 0.5 - cz) / LM.sz) ** 2, k = j * N + i; if (d < D[k]) D[k] = d; } }
    const base = LM.L[0]; for (let k = 0; k < N * N; k++) { const d = Math.sqrt(D[k]); base[k] = 0.035 + 0.965 * (d < 24 ? 1 : Math.exp(-Math.pow((d - 24) / 62, 1.25))); }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = B[0] + (i + 0.5) / LM.sx, z = B[1] + (j + 0.5) / LM.sz; if (x > -420 && x < 380 && z > -20 && z < 175) base[j * N + i] = Math.max(base[j * N + i], 0.85 * sstep(175, 150, z)); }   // boxes y paddock
  }

  // ------------------------------------------------------------ horizonte
  const alba = ['#8f9aa3', '#5e6b76', '#a9a294', '#4b5863', '#7d8b90', '#b8ad98'], PT = alba.map((c, k) => palette(c, 'smooth', ['#d9dcdc', '#8f9498', '#cdb88c'][k % 3], '#2c2f33', 'smooth')), corona = new Geo().pal(0, 5);
  const LED = ['#ffb040', '#37b8ff', '#ff5a9a', '#7affd0', '#ffffff', '#b06aff'], torres = [], tope = (P, y, c, p, w = 0.55) => { corona.use(led(c, p)); for (let k = 0; k < 4; k++) { const a = P[k], b = P[(k + 1) % 4]; corona.bar([a[0], y, a[1]], [b[0], y, b[1]], w, 4); } };
  const raise = (x, z, w, d, a, fl, style, lit) => {
    const c = Math.cos(a), s = Math.sin(a), P = [[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]].map(([u, v]) => [x + u * c + v * s, z - u * s + v * c]), y = gmin(P) - 0.3;
    const o = city.add({ poly: P, y, floors: fl, style, pal: pick(PT, r), seed: Math.floor(r() * 4e6), near: 0, detail: false, lit, roof: 'flat' }), top = y + o.h + 1.2; torres.push({ x, z, top, w }); return { P, top, y };
  };
  const alto = (x) => Math.max(0.12, G1(x, 150, 340), 0.72 * G1(x, 930, 270), 0.6 * G1(x, -620, 300), 0.35 * G1(x, 1600, 380), 0.3 * G1(x, -1300, 300)), libreN = (x, z, q) => [AGUJA, ARO, VELA].every(([a, b]) => Math.hypot(x - a, z - (costaN(a) - b)) > q + (a === AGUJA[0] ? 58 : 82)) && torres.every((t) => Math.hypot(t.x - x, t.z - z) > (t.w + q) * 0.62 + 7);
  for (let x = -1560; x < 2050; x += 44 + r() * 26) { const z = costaN(x) - 62 - r() * 12; if (!libreN(x, z, 38)) continue; const { P, top } = raise(x, z, 34 + r() * 22, 20 + r() * 8, (r() - 0.5) * 0.16, 3 + (r() * 5 | 0), pick(['lamas', 'hotel', 'medina', 'aletas', 'torre'], r), 0.5 + r() * 0.25); if (r() < 0.6) tope(P, top, pick(LED, r), r() < 0.5 ? 0 : 1, 0.35); }
  for (let k = 0; k < (low ? 700 : 1500); k++) {
    const x = -1600 + r() * 3650, back = 110 + Math.pow(r(), 1.3) * 620, z = costaN(x) - back, h = alto(x) * (0.45 + 0.75 * r()) * (1 - 0.25 * back / 700), fl = Math.round(7 + 58 * h), w = 21 + r() * 13 + fl * 0.12; if (z < -1370 || !libreN(x, z, w)) continue;
    const { P, top, y } = raise(x, z, w, w * (0.62 + r() * 0.38), (r() - 0.5) * 0.7, fl, pick(fl > 24 ? ['oficina', 'aletas', 'oficina', 'torre', 'lamas'] : ['torre', 'lamas', 'hotel', 'aletas', 'bloque'], r), 0.28 + r() * 0.34);
    const q = r(), c = pick(LED, r); if (q < 0.5) tope(P, top, c, q < 0.25 ? 0 : 1);
    if (q > 0.62 && fl > 18) for (let e = 0; e < 4; e++) if (q > 0.8 || e % 2) corona.use(led(c, 1)).bar([P[e][0], y + 6, P[e][1]], [P[e][0], top, P[e][1]], 0.5, 4);
    if (q > 0.44 && q < 0.6 && fl > 14) { const [a, b] = P, n = [-(b[1] - a[1]), b[0] - a[0]], l = Math.hypot(...n), e = 0.5 / l, F = (u, yy) => { const m = [a[0] + (b[0] - a[0]) * u + n[0] * e, a[1] + (b[1] - a[1]) * u + n[1] * e]; return [m[0], yy, m[1]]; }; corona.use(led(c, 2)).quad(F(0.06, y + 9), F(0.94, y + 9), F(0.94, top - 3), F(0.06, top - 3)); }   // fachada de pantalla
    if (fl > 34) { const m = [(P[0][0] + P[2][0]) / 2, (P[0][1] + P[2][1]) / 2], hh = 14 + r() * 26; corona.use(M('#9aa0a4', { r: 0.4, m: 0.7 })).bar([m[0], top - 1, m[1]], [m[0], top + hh, m[1]], 0.9, 5, 0.2); corona.use(led('#ff3020', 0)).cbox(m[0], top + hh, m[1], 1.5, 1.5, 1.5); }
    if (torres.length > (low ? 150 : 300)) break;
  }
  // muelle de la otra orilla: muro, tira de luz y zócalo iluminado que se refleja en la laguna
  {
    const G = new Geo().pal(0, 2), P = (x, d, y) => [x, y, costaN(x) - d]; for (let x = -1600; x < 2100; x += 20) { const a = x, b = x + 20, yy = 3.4; G.use(M('#b7ae9d', { l: 'granite' })).quad(P(a, 0, AGUA - 3), P(b, 0, AGUA - 3), P(b, 0, yy), P(a, 0, yy)); G.use(M('#a99f8d', { l: 'pavers' })).quad(P(a, 0, yy), P(b, 0, yy), P(b, 26, yy), P(a, 26, yy)); G.use(led(Math.floor(x / 220) % 2 ? '#ffb560' : '#48c0ff', 0)).bar(P(a, -0.2, yy - 0.8), P(b, -0.2, yy - 0.8), 0.28, 3); luz(1, x + 10, costaN(x) - 14, 26, 0.9); }
    addStatic(G, { refl: true });
  }
  for (let x = -1500; x < 2050; x += 90) for (let b = 60; b < 640; b += 90) luz(r() < 0.7 ? 1 : 2, x + r() * 40, costaN(x) - b, 100, 0.35 + 0.5 * alto(x));
  addStatic(corona, { m: mat, refl: true });

  // ------------------------------------------------------------ zoco: manzanas pequeñas de adobe con callejas y patios
  const AD = ['#d9b07a', '#cfa06a', '#e2c08e', '#c4925c', '#e8cfa4', '#d3a878', '#ead8b8'], PA = AD.map((c, k) => palette(c, 'plaster', ['#efe2c6', '#b98650', '#e6d2ac'][k % 3], ['#24606a', '#7b3a22', '#2f6a48', '#5a3a22'][k % 4], 'plaster')), lots = [], calle = [], pl = [], slab = new Geo().pal(0, 1);
  {
    const [mx, mz, R] = MEDINA, a = 0.3, c = Math.cos(a), s = Math.sin(a), pu = 47, pw = 37, st = 6, Qm = (u, w) => [mx + u * c + w * s, mz - u * s + w * c];
    for (let i = -9; i <= 9; i++) for (let j = -11; j <= 11; j++) {
      const u = i * pu + (j & 1) * 9, w = j * pw, [x, z] = Qm(u, w), W = (pu - st) / 2, H = (pw - st) / 2, Q = (p, q) => Qm(u + p, w + q); if (Math.hypot(x - mx, z - mz) > R * (0.78 + 0.16 * noise2(i * 0.7, j * 0.7))) continue;
      const rect = (u0, w0, u1, w1) => [Q(u0, w1), Q(u1, w1), Q(u1, w0), Q(u0, w0)], blk = rect(-W, -H, W, H), dist = world.trackDist(x, z); if (!occ.free(blk)) continue;
      calle.push({ x, z, Q, W, H, a, st, dist, i, j }); if ((i + 4) % 5 === 0 && j % 4 === 0) { pl.push({ x, z, Q, W, H, a, dist }); occ.fill(blk, 3); continue; }
      const dp = H - 0.2 - r() * 1.4, fila = (z0, inv) => { let p = -W; while (p < W - 3) { let w1 = 3.2 * (2 + (r() * 3 | 0)); if (W - p - w1 < 7) w1 = W - p; const e = Math.min(W, p + w1), q = inv ? rect(p, -z0, e, -z0 + dp) : rect(p, z0 - dp, e, z0), P = inv ? [q[2], q[3], q[0], q[1]] : q, y = gmin(P) - 0.2, f = 1 + (r() * 3 | 0) + (dist < 120 ? 1 : 0), first = p === -W, last = e >= W;
        const o = city.add({ poly: P, y, floors: f, style: 'medina', pal: pick(PA, r), seed: Math.floor(r() * 4e6), near: dist < 260 ? 1 : 0, detail: false, lit: 0.42 + r() * 0.2, roof: 'flat', edges: [1, inv ? +first : +last, dp < H - 0.8 ? 0 : -1, inv ? +last : +first] }); const cx = (P[0][0] + P[2][0]) / 2, cz = (P[0][1] + P[2][1]) / 2; if (dist < 420) world.addOccluder(cx, cz, w1 / 2, dp / 2, a, y - 2, y + o.h + 1); lots.push({ x: cx, z: cz, y, h: o.h, res: o, dist, a, w: w1, dp }); p = e; } };
      fila(H, false); fila(H, true); occ.fill(blk, 2);
    }
    for (const k of calle) if (k.dist < 420) { const q = [[-k.W - 5, k.H + 5], [k.W + 5, k.H + 5], [k.W + 5, -k.H - 5], [-k.W - 5, -k.H - 5]].map(([p, w]) => k.Q(p, w)); if (q.some(([x, z]) => trk.at(x, z))) continue; slab.use(M('#b79a72', { l: 'cobble', r: 0.9 })).quad(...q.map(([x, z]) => [x, L.G(x, z) + 0.09, z])); }
    addStatic(slab);
  }
  city.finish(() => false);

  // ------------------------------------------------------------ paseo de la laguna: muro, losa, palmeral, carril y avenida
  const [PA0, PA1] = PASEO, yP = (() => { const y = []; for (let x = PA0 - 10; x <= PA1 + 10; x += 10) { y.push(Math.max(AGUA + 1.6, (L.G(x, costaS(x) + 58) + L.G(x, costaS(x) + 62)) / 2 + 0.12)); } const s = y.map((_, k) => { let a = 0, n = 0; for (let q = -5; q <= 5; q++) if (y[k + q] != null) { a += y[k + q]; n++; } return a / n; }), t = s; return (x) => { const u = Math.min(t.length - 1.001, Math.max(0, (x - PA0 + 10) / 10)), i = u | 0; return t[i] + (t[i + 1] - t[i]) * (u - i); }; })();
  {
    const P = (x, d, dy) => { const e = 1, n = [-(costaS(x + e) - costaS(x - e)) / 2, 1], l = Math.hypot(...n); return [x + n[0] / l * d, yP(x) + dy, costaS(x) + n[1] / l * d]; }, onda = M('#cfc4ae', { l: 'calcada', r: 0.7 }), losa = M('#a39a8a', { l: 'pavers', r: 0.8 }), canto = M('#d8d0c0', { l: 'granite', r: 0.6 }), asf = M('#3a3b3e', { l: 'bitumen', r: 0.85 }), muro = M('#b39f7f', { l: 'rustic' }), raya = M('#e6e4da', { r: 0.7 }), ver = M('#33451c', { l: 'gravel', r: 0.95 });
    for (let a = PA0; a < PA1; a += 260) {
      const G = new Geo().pal(0, 1); for (let x = a; x < Math.min(PA1, a + 260); x += 10) {
        const e = x + 10, st = (d0, d1, h, m, h2 = h) => G.use(m).quad(P(x, d1, h2), P(e, d1, h2), P(e, d0, h), P(x, d0, h));
        G.use(muro).quad(P(e, 0, AGUA - 4 - yP(e)), P(x, 0, AGUA - 4 - yP(x)), P(x, 0, 0.1), P(e, 0, 0.1)); st(0, 1, 0.14, canto); st(1, 12.6, 0.08, onda); st(12.6, 13, 0.16, canto); st(13, 17, 0.12, ver); st(17, 17.3, 0.16, canto); st(17.3, 20.5, 0.06, M('#8a3f2c', { l: 'smooth', r: 0.9 })); st(20.5, 27, 0.1, ver); st(27, 27.4, 0.17, canto); st(27.4, 41, 0.03, asf); st(41, 41.4, 0.17, canto); st(41.4, 45, 0.08, losa); st(45, 48, 0.08, losa, -1.2);
        st(27.8, 27.95, 0.045, raya); st(40.4, 40.55, 0.045, raya); st(34.05, 34.3, 0.045, raya); if (x % 20 === 0) { st(31, 31.13, 0.045, raya); st(37.3, 37.43, 0.045, raya); }
        G.use(led('#48c4ff', 1)).bar(P(x, -0.12, -0.5), P(e, -0.12, -0.5), 0.045, 3); G.use(led('#ffbe70', 0)).bar(P(x, 13.02, 0.2), P(e, 13.02, 0.2), 0.045, 3);
        for (const [h, w] of [[1.08, 0.045], [0.62, 0.018], [0.34, 0.018]]) G.use(M('#c9ccd0', { r: 0.3, m: 0.8 })).bar(P(x, 0.5, h), P(e, 0.5, h), w, 4); for (let q = 0; q < 4; q++) { const p = P(x + q * 2.5, 0.5, 0.12); G.bar(p, [p[0], p[1] + 0.96, p[2]], 0.03, 4); }
      }
      addStatic(G, { refl: true });
    }
    world.paseo = P;
  }
  // terreno: césped regado alrededor del lago y del oasis, suelo pisado en zoco, campamento y paddock
  const jardin = (x, z) => { const l = -L.lago(x, z), o = Math.hypot(x - OASIS[0], (z - OASIS[1]) * 1.15); let v = l > -1 && l < 120 ? sstep(74, 58, l + 16 * (noise2(x * 0.02, z * 0.02) - 0.5)) * sstep(3, 7, l) : 0; v = Math.max(v, sstep(74, 60, o + 18 * (noise2(x * 0.03, z * 0.03) - 0.5))); if (z < -40 && x > PA0 && x < PA1) v = Math.max(v, sstep(PA0, PA0 + 90, x) * sstep(PA1, PA1 - 90, x) * (z > costaS(x) + 44 ? 1 : 0)); return v; };
  groundMaterial(world, L, { green: jardin });
  { const c = world.terrainGeo.attributes.color, p = world.terrainGeo.attributes.position; for (let k = 0; k < c.count; k++) { const x = p.getX(k), z = p.getZ(k), m = 1 - sstep(MEDINA[2] * 0.8, MEDINA[2] * 0.98, Math.hypot(x - MEDINA[0], z - MEDINA[1])), f = 1 - sstep(26, 52, Math.hypot(x - CAMPAMENTO[0], z - CAMPAMENTO[1])); let v = Math.max(m, f, z < -640 ? 1 : 0); if (x > -420 && x < 380 && z > 10 && z < 190) v = 1; else if (L.inf(x, z) > 0 && z > 0) v = Math.max(v, 0.62 * sstep(0.5, 0.62, noise2(x * 0.012, z * 0.012))); c.setY(k, v); const y = p.getY(k); c.setZ(k, y < AGUA + 1.1 && (L.agua(x, z) > -40) ? 1 - sstep(AGUA + 0.2, AGUA + 1.1, y) : 0); } }
  const sm = sandMat(); world.terrain.material = sm; farLand(scene, world, L, { mat: sm, paint: null, col: [[0, 0, 0], [0, 0, 0], [0, 0, 0]] });
  return { city, occ, trk, r, low, L, LM, luz, lots, calle, plazas: pl, torres, addStatic, mat, yP, jardin, fin: () => setLightMap(LM, L.G) };
}
