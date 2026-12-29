// Segunda capa de Bahía Neón: lo que cuelga de las fachadas y puebla azoteas y aceras, los pórticos del
// viaducto, las puertas y la pagoda, y los monumentos del horizonte. Lo menudo va por trozos que se apagan de lejos.
import * as THREE from 'three';
import { Geo, M } from './geo.js';
import { cityMaterial } from './surf.js';
import { led, noriaLed } from './landNoor.js';
import { REFL } from './water.js';
import { MAR, orilla } from './neonMap.js';
import { ESTACION } from './neonTren.js';
import * as PZ from './neonPiezas.js';
import { vueloFachada } from './neonCarteles.js';
import { Pantallas, Dragon } from './neonPantallas.js';

export const PAGODA = [94, 584, 11, 11], TEMPLO = [806, 290, 6, 6.4], NORIA = [806, -2];   // x, z, pisos, media base
export const PUERTAS = [1112, 1612, 2230];
const ARCOS = [3560, 3990, 21];
/** Sitio de los monumentos, antes de levantar los edificios */
export function reserva(occ) { occ.disc(PAGODA[0], PAGODA[1], 47, 3); occ.disc(TEMPLO[0], TEMPLO[1], 17, 3); occ.fill([[NORIA[0] - 15, NORIA[1] + 24], [NORIA[0] + 15, NORIA[1] + 24], [NORIA[0] + 15, NORIA[1] - 24], [NORIA[0] - 15, NORIA[1] - 24]], 3); occ.fill([[694, 26], [792, 26], [792, -34], [694, -34]], 3); }

// geometría repartida en celdas; cada una se ve hasta `ver` metros
class Trozos {
  constructor(scene, mat, cel, ver, refl) { this.scene = scene; this.mat = mat; this.cel = cel; this.ver = ver; this.refl = refl; this.m = new Map(); this.l = []; }
  g(x, z) { const k = Math.floor(x / this.cel) * 1009 + Math.floor(z / this.cel); let g = this.m.get(k); if (!g || g.v > 60000) { if (g) this.l.push(g); this.m.set(k, g = new Geo().pal(0, 3, 0, 0.6)); } return g; }
  finish(cast = false) { this.o = [...this.l, ...this.m.values()].filter((g) => g.v).map((g) => { const m = new THREE.Mesh(g.build(), this.mat); m.geometry.computeBoundingSphere(); m.castShadow = cast; m.receiveShadow = true; if (this.refl) m.layers.enable(REFL); m.userData.noOcclude = m.userData.dynamic = true; m.raycast = () => {}; m.matrixAutoUpdate = false; this.scene.add(m); return m; }); this.m.clear(); this.l = []; }
  update(cam, k = 1) { const z = Math.max(0.3, Math.min(1, Math.tan(cam.fov * Math.PI / 360) / 0.577)); for (const m of this.o) { const b = m.geometry.boundingSphere; m.visible = (b.center.distanceTo(cam.position) - b.radius) * z < this.ver * k; } }
}
const metal = M('#b4b8bb', { r: 0.5, m: 0.4 }), osc = M('#24262b', { r: 0.7 }), oxido = M('#6a4a38', { r: 0.9 }), tubo = M('#7a7d80', { r: 0.6, m: 0.3 }), agua = M('#9fb0ba', { r: 0.4, m: 0.6 }), cable = M('#0f0f11', { r: 0.9 }), hoja = M('#2f5a2a', { r: 0.9 }), maceta = M('#9a4a30', { r: 0.9 });
const TELA = ['#e9e4d8', '#b83a3a', '#2f6a9a', '#e0b04a', '#4a8a6a', '#c86a9a', '#5a5f8a', '#d8d2c2'].map((c) => M(c, { r: 0.95 })), TOLDO = ['#2f7a6a', '#a8322a', '#2a5a8a', '#c98a2a', '#6a6d70'].map((c) => M(c, { r: 0.85 }));

// Elegir las fachadas antes de colgar los anuncios. Mantener el sorteo de
// tamaño y programa en detalle para no cambiar las luces de la ciudad.
export function fachadasLed(T, lots, low) {
  const paneles = new Map(), hechas = [];
  for (const l of lots.filter(q => q.h > 26 && q.dist < 330 && q.w > 9).sort((a, b) => a.dist - b.dist)) {
    if (paneles.size >= (low ? 12 : 34)) break;
    if (hechas.some(q => Math.hypot(q.x - l.x, q.z - l.z) < 62)) continue;
    const { P } = l, { i } = T.nearest(l.x, l.z, 4);
    if (i < 0) continue;
    let best = null;
    for (let e = 0; e < 4; e++) {
      const a = P[e], b = P[(e + 1) % 4], w = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (w <= 8) continue;
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      let nx = -(b[1] - a[1]) / w, nz = (b[0] - a[0]) / w;
      if ((m[0] - l.x) * nx + (m[1] - l.z) * nz < 0) { nx = -nx; nz = -nz; }
      const dx = T.x[i] - m[0], dz = T.z[i] - m[1];
      const c = (dx * nx + dz * nz) / (Math.hypot(dx, dz) || 1);
      if (!best || c > best.c) best = { c, w, m, nx, nz, e };
    }
    if (best) { paneles.set(l, best); hechas.push(l); }
  }
  return paneles;
}

export function detalle(ctx, C, { conCartel, paneles, M: _, put, luz, tinte, r, low, trk, occ, movers, puntosLuz }) {
  const { T, world, scene } = ctx, { L, lots } = C, mat = cityMaterial('static'), pick = (l) => l[Math.floor(r() * l.length)], FI = new Trozos(scene, mat, 90, low ? 90 : 210), GR = new Trozos(scene, mat, 260, 2400, true);
  const plaza = [], two = (G, a, b, c, d) => G.quad(a, b, c, d).quad(b, a, d, c);

  // ------------------------------------------------------------ fachadas: aires, jaulas, ropa, toldos, tubos y cables
  for (const l of lots) {
    const calle = l.s != null; if (l.dist > (low ? 40 : 125) || (!calle && l.style !== 'bloque' && l.style !== 'bloque2' && l.style !== 'viejo2')) continue; const { P, res, x: cx, z: cz } = l, G = FI.g(cx, cz), nf = Math.min(res.floors, 12);
    for (let e = 0; e < 4; e++) {
      const a = P[e], b = P[(e + 1) % 4], w = Math.hypot(b[0] - a[0], b[1] - a[1]); if (w < 4) continue; let nx = -(b[1] - a[1]) / w, nz = (b[0] - a[0]) / w; if (((a[0] + b[0]) / 2 - cx) * nx + ((a[1] + b[1]) / 2 - cz) * nz < 0) { nx = -nx; nz = -nz; } const mx = (a[0] + b[0]) / 2 + nx * 2.5, mz = (a[1] + b[1]) / 2 + nz * 2.5; if (occ.at(mx, mz) === 2 || (calle && e > 0 && r() < 0.5)) continue;
      const ux = nz, uz = -nx, O = (u, y, d) => [(a[0] + b[0]) / 2 + ux * u + nx * d, y, (a[1] + b[1]) / 2 + uz * u + nz * d], caja = (u, y, d, W, H, D, m) => { G.at(...O(u, y, d), Math.atan2(nx, nz)); G.use(m).box(-W / 2, 0, 0, W / 2, H, D, 'FLRUD'); G.reset(); };
      for (let f = 1; f < nf; f++) {
        const y = l.y + res.hG + (f - 1) * res.fl; for (let u = -w / 2 + 1.6; u < w / 2 - 0.8; u += 3.1) {
          const q = r(); if (q < 0.2) { caja(u + 0.5, y + 0.28, 0.12, 0.82, 0.58, 0.4, metal); caja(u + 0.42, y + 0.34, 0.5, 0.48, 0.46, 0.03, osc); if (r() < 0.5) G.use(tubo).bar(O(u + 0.95, y + 0.3, 0.1), O(u + 0.95, y - res.fl * 0.8, 0.1), 0.03, 3); }
          else if (q < 0.27) { const W = 1.9, H = 1.7, D = 0.62; caja(u, y + 0.35, 0.02, W, 0.08, D, osc); for (let k = 0; k <= 6; k++) { const t = u - W / 2 + W * k / 6; G.use(tubo).bar(O(t, y + 0.4, D), O(t, y + H, D), 0.018, 3); } G.bar(O(u - W / 2, y + H, D), O(u + W / 2, y + H, D), 0.025, 3).bar(O(u - W / 2, y + 1.1, D), O(u + W / 2, y + 1.1, D), 0.02, 3).bar(O(u - W / 2, y + H, 0), O(u - W / 2, y + H, D), 0.02, 3).bar(O(u + W / 2, y + H, 0), O(u + W / 2, y + H, D), 0.02, 3); for (let k = 0; k < 3; k++) if (r() < 0.7) { const t = u - 0.6 + k * 0.6; caja(t, y + 0.43, 0.24, 0.24, 0.2, 0.24, maceta); G.use(hoja).cyl(...O(t, y + 0.62, 0.36), 0.2, y + 0.95 + r() * 0.3, 0.05, 5); } }
          else if (q < 0.36) { const y1 = y + 1.75, n = 4 + (r() * 3 | 0); for (const t of [-1.1, 1.1]) G.use(tubo).bar(O(u + t, y1, 0), O(u + t, y1 + 0.1, 1.15), 0.02, 3); G.use(tubo).bar(O(u - 1.3, y1 + 0.08, 0.95), O(u + 1.3, y1 + 0.08, 0.95), 0.018, 3); for (let k = 0; k < n; k++) { const t = u - 1.15 + 2.3 * k / n, W = 1.7 / n, H = 0.5 + r() * 0.6; G.use(pick(TELA)); two(G, O(t, y1 + 0.06 - H, 0.97 + r() * 0.08), O(t + W, y1 + 0.06 - H, 0.97), O(t + W, y1 + 0.06, 0.95), O(t, y1 + 0.06, 0.95)); } }
          else if (q < 0.45) { G.use(pick(TOLDO)); two(G, O(u - 1, y + 2.05, 0.85), O(u + 1, y + 2.05, 0.85), O(u + 1, y + 2.55, 0.03), O(u - 1, y + 2.55, 0.03)); }
          else if (q < 0.48) { const p = O(u, y + 1.1, 0.5); G.at(p[0], p[1], p[2], Math.atan2(nx, nz) + r() - 0.5); G.use(metal); for (let k = 0; k < 8; k++) { const c = k * 0.785, d = c + 0.785; two(G, [0, 0, 0], [Math.cos(c) * 0.36, Math.sin(c) * 0.36, 0.14], [Math.cos(d) * 0.36, Math.sin(d) * 0.36, 0.14], [0, 0, 0]); } G.reset(); G.use(tubo).bar(O(u, y + 1.1, 0), O(u, y + 1.1, 0.5), 0.025, 3); }
        }
      }
      for (const t of [0.04, 0.96, 0.3 + r() * 0.4]) if (r() < 0.7) { const u = (t - 0.5) * w; G.use(r() < 0.5 ? tubo : oxido).bar(O(u, l.y + 0.1, 0.12), O(u, l.top - 0.4, 0.12), 0.055, 5); }
      if (calle) for (let k = 0; k < 4; k++) { const y = l.y + res.hG - 0.15 + k * 0.1 + r() * 0.12, s = 0.15 + r() * 0.35; for (let i = 0; i < 4; i++) { const f = (t) => O((t - 0.5) * (w + 0.4), y - s * 4 * t * (1 - t), 0.2 + k * 0.03); G.use(cable).bar(f(i / 4), f((i + 1) / 4), 0.016, 3); } }
    }
    // azotea: depósitos, casetas de chapa, antenas y tendedero
    if (l.h < 48) { const at = (u, w) => [cx + (P[1][0] - P[0][0]) * u + (P[2][0] - P[1][0]) * w, cz + (P[1][1] - P[0][1]) * u + (P[2][1] - P[1][1]) * w], n = 1 + (r() * 3 | 0), Y = l.top + 0.1; for (let k = 0; k < n; k++) { const [x, z] = at((r() - 0.5) * 0.6, (r() - 0.5) * 0.6), q = r(); G.at(x, Y, z, l.yaw + (r() < 0.5 ? 0 : 1.57)); if (q < 0.45) { G.use(osc); for (const a of [-0.7, 0.7]) for (const b of [-0.7, 0.7]) G.bar([a, 0, b], [a, 1.5, b], 0.05, 4); G.use(agua).cyl(0, 1.5, 0, 1, 3.3, 1, 12).cyl(0, 3.3, 0, 1, 3.7, 0.15, 12); } else if (q < 0.7) { G.use(pick([oxido, metal, TOLDO[0], TOLDO[2]])).box(-1.8, 0, -1.3, 1.8, 2.3, 1.3, 'FBLR'); G.use(metal).quad([-2, 2.25, 1.6], [2, 2.25, 1.6], [2, 2.65, -1.6], [-2, 2.65, -1.6]); G.use(M('#ffcf90', { k: 'glow' })).quad([-0.9, 1, 1.32], [0.1, 1, 1.32], [0.1, 1.8, 1.32], [-0.9, 1.8, 1.32]); } else { G.use(tubo).bar([0, 0, 0], [0, 4.5, 0], 0.035, 4); for (let i = 0; i < 6; i++) G.bar([-0.9 + i * 0.05, 4.4 - i * 0.02, -0.5 + i * 0.2], [0.9 - i * 0.05, 4.4 - i * 0.02, -0.5 + i * 0.2], 0.014, 3); } G.reset(); } }
    // de vez en cuando, tejado de aleros levantados con su ribete de luz
    if (calle && l.s > 930 && l.s < 2570 && r() < 0.09 && l.w > 5) { const g = new Geo().pal(0, 3, 0, 0.6); PZ.tejado(g, l.w / 2, l.dp / 2, 0, 2.6, 0.8, { luz: false, cum: Math.max(0, l.w / 2 - 3), sube: 0.8, m: r() < 0.5 ? undefined : M('#6a2420', { l: 'tile', r: 0.6 }) }); const H = GR.g(cx, cz); H.at(cx, l.top + 0.75, cz, l.yaw); H.use(M('#7a1a16', { r: 0.5 })).box(-l.w / 2 + 0.2, -0.9, -l.dp / 2 + 0.2, l.w / 2 - 0.2, 0.1, l.dp / 2 - 0.2, 'FBLR'); H.add(g); H.reset(); }
  }
  FI.finish();

  // ------------------------------------------------------------ postes con la maraña de cables y sus transformadores
  { const PO = new Trozos(scene, mat, 120, low ? 140 : 330); for (const side of [1, -1]) { let p0 = null; for (let s = 950; s < 2560; s += 27) { const B = world.barrier(s, side), p = T.pos(s, side * (B + 5.0)), q = T.pos(s, side * (B + 7.5)); if (conCartel(p[0], p[2], 1) || occ.at(q[0], q[2]) !== 2 || trk.at(...[0, 2].map((k) => T.pos(s, side * (B + 5.4))[k]))) { p0 = null; continue; } const G = PO.g(p[0], p[2]), i = T.idx(s), y = p[1] - 0.2, H = 8.6; G.use(M('#6f6a62', { l: 'concrete', r: 0.9 })).cyl(p[0], y, p[2], 0.17, y + H, 0.11, 7); const N = (d, h, a = 0) => [p[0] + side * T.lx[i] * d + T.tx[i] * a, y + h, p[2] + side * T.lz[i] * d + T.tz[i] * a]; G.use(osc).bar(N(-0.8, 8.1), N(0.4, 8.1), 0.05, 4).bar(N(-0.8, 7.4), N(0.4, 7.4), 0.05, 4); if (Math.round(s / 27) % 2) { const t = N(-0.42, 6.1); G.use(M('#7d8488', { r: 0.6, m: 0.3 })).cyl(t[0], t[1], t[2], 0.27, t[1] + 0.95, 0.27, 9); } const E = [N(-0.75, 8.15), N(-0.35, 8.15), N(0.35, 8.15), N(-0.7, 7.45), N(0.3, 7.45), N(0, 6.6), N(0.1, 6.3)];
      if (p0) E.forEach((e, k) => { const a = p0[k], f = 0.5 + (k % 3) * 0.28, q = (t) => [a[0] + (e[0] - a[0]) * t, a[1] + (e[1] - a[1]) * t - f * 4 * t * (1 - t), a[2] + (e[2] - a[2]) * t]; for (let j = 0; j < 6; j++) G.use(cable).bar(q(j / 6), q((j + 1) / 6), k > 4 ? 0.035 : 0.018, 3); }); p0 = E; } } PO.finish(); }

  // ------------------------------------------------------------ tiras de luz en lo alto de los muros (9f19044)
  { const pit0 = T.wrap(T.pit.entryA - 24), pit1 = T.wrap(T.pit.exitB + 34), dentro = (s) => (pit0 < pit1 ? s > pit0 && s < pit1 : s > pit0 || s < pit1), a = led('#ff2f8e', 0), b = led('#27d8ff', 3), c = led('#ffb040', 0);
    for (const side of [1, -1]) for (let s = 640; s < 4400; s += 6) { if (side < 0 && dentro(s)) continue; const viejo = s < 2800, z = Math.floor(s / 24) % 4; if (viejo && z === 3) continue; const q = (ss) => { const p = T.pos(ss, side * (world.barrier(ss, side) + 0.42)); return [p[0], p[1] + 1.23, p[2]]; }, A = q(s), B = q(Math.min(4400, s + 6)); if (Math.hypot(A[0] - B[0], A[2] - B[2]) > 11) continue; GR.g(A[0], A[2]).use(viejo ? (z === 1 ? c : a) : b).bar(A, B, 0.045, 4); if (Math.round(s / 6) % 2) tinte(A[0], A[2], 4.5, viejo ? (z === 1 ? '#ffb040' : '#ff2f8e') : '#27d8ff', 0.22); } }

  // ------------------------------------------------------------ arcos de luz del viaducto (9f19044)
  for (let s = ARCOS[0]; s <= ARCOS[1]; s += ARCOS[2]) { const w1 = world.barrier(s, 1) + 0.62, w2 = world.barrier(s, -1) + 0.62, p = T.pos(s, 0), G = GR.g(p[0], p[2]), n = 22, H = 9.4, i = T.idx(s), P = (t, k, u = 0) => { const a = Math.PI * t, c = Math.cos(a), x = Math.sign(c) * Math.pow(Math.abs(c), 0.62) * (c > 0 ? w1 : w2) * (1 + k * 0.02), y = Math.pow(Math.sin(a), 0.62) * (H + k), q = T.pos(s + u, x); return [q[0], q[1] - 0.2 + y, q[2]]; }; for (let k = 0; k < n; k++) { const t0 = k / n, t1 = (k + 1) / n; G.use(M('#2b3038', { r: 0.4, m: 0.6 })).bar(P(t0, 0.35), P(t1, 0.35), 0.17, 5); G.use(led('#27d8ff', 1)).bar(P(t0, 0, 0.14), P(t1, 0, 0.14), 0.07, 3).bar(P(t0, 0, -0.14), P(t1, 0, -0.14), 0.07, 3); G.use(led('#ff2f8e', 1)).bar(P(t0, 0.68), P(t1, 0.68), 0.07, 3); } world.overheads.push({ s, h0: 8, h1: 11, w: Math.max(w1, w2) + 0.5, len: 0.6 }); void i; tinte(p[0], p[2], 13, '#40a8ff', 0.0); }

  // ------------------------------------------------------------ puertas sobre la calle, pagoda, templo y noria
  for (const s of PUERTAS) { const w = Math.max(world.barrier(s, 1), world.barrier(s, -1)) + 0.9, p = T.pos(s, 0), i = T.idx(s); const g = PZ.puerta(w, 9.8), G = GR.g(p[0], p[2]); G.at(p[0], p[1] - 0.3, p[2], Math.atan2(T.tx[i], T.tz[i])); G.add(g); G.reset(); world.overheads.push({ s, h0: 7, h1: 17, w: w + 5, len: 1.8 }); tinte(p[0], p[2], 20, '#ff8a30', 0.55); luz(1, p[0], p[2], 22, 1); }
  const suelo = (x, z) => L.G(x, z); for (const [x, z, n, R] of [PAGODA, TEMPLO]) { const { G, alto } = PZ.pagoda(n, R, R > 8 ? 8.2 : 6.6), y = suelo(x, z) + 1; const m = new THREE.Mesh(G.build(), mat); m.position.set(x, y, z); m.rotation.y = R > 8 ? 0.12 : 0.05; m.castShadow = m.receiveShadow = true; m.layers.enable(REFL); m.userData.noOcclude = m.userData.dynamic = true; m.raycast = () => {}; m.updateMatrix(); m.matrixAutoUpdate = false; scene.add(m); world.addOccluder(x, z, R + 1, R + 1, 0, y - 2, y + alto); luz(1, x, z, R * 5, 1.25); tinte(x, z, R * 5, '#ff8a38', 0.6); for (let k = 0; k < 12; k++) { const a = k * 0.5236; luz(1, x + Math.cos(a) * R * 1.9, z + Math.sin(a) * R * 1.9, 10, .45); } }
  // plaza de la pagoda: losas, corona de faroles que bajan del segundo tejado, puestos y estanque de luz
  { const [x, z, , R] = PAGODA, y = suelo(x, z) + 0.25, G = GR.g(x, z), n = 18; G.use(M('#6d6a70', { l: 'pavers', r: 0.45 })); for (let k = 0; k < 36; k++) { const a = -k / 36 * 6.2832, b = -(k + 1) / 36 * 6.2832, Q = (t, q) => [x + Math.cos(t) * q, y, z + Math.sin(t) * q]; G.quad(Q(a, 0.1), Q(a, 45), Q(b, 45), Q(b, 0.1)); }
    for (let k = 0; k < n; k++) { const a = k / n * 6.2832, c = Math.cos(a), s = Math.sin(a);
      // Alcance de la pared cuadrada de la segunda planta, girada con la pagoda.
      const radio = (R * .925 - .9) / Math.max(Math.abs(Math.cos(a + .12)), Math.abs(Math.sin(a + .12)));
      const A = [x + c * radio, y + 14, z + s * radio], B = [x + c * 42, y + 6, z + s * 42], q = (t) => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t - 2.4 * 4 * t * (1 - t), A[2] + (B[2] - A[2]) * t]; G.use(M('#7a1a16', { r: 0.5 })).cyl(B[0], y - 0.5, B[2], 0.13, B[1] + 0.2, 0.09, 7); for (let j = 0; j < 9; j++) { const u = q(j / 9), v = q((j + 1) / 9); G.use(cable).bar(u, v, .04, 4); if (j) PZ.farolillo(G, u[0], u[1], u[2], 1.15, j % 3 ? undefined : led('#7c5022', 0)); } luz(1, B[0], B[2], 13, 1.1); plaza.push([x + c * 35, y, z + s * 35, -a - 1.57]); } }
  const Wn = noriaLed(38), [nx, nz] = NORIA, ny = suelo(nx, nz) + 43.4, gn = new THREE.Group(); gn.position.set(nx, ny, nz); gn.rotation.y = Math.PI / 2; const aro = new THREE.Mesh(Wn.ring.build(), mat), pat = new THREE.Mesh(Wn.legs.build(), mat); for (const m of [aro, pat]) { m.layers.enable(REFL); m.castShadow = false; m.receiveShadow = true; m.userData.noOcclude = m.userData.dynamic = true; m.raycast = () => {}; gn.add(m); } scene.add(gn); world.addOccluder(nx, nz, 6, 19, 0, ny - 45, ny - 20); tinte(nx - 10, nz, 60, '#ff7ad0', 0.35); luz(2, nx, nz, 50, 0.9); luz(1, nx, nz, 40, 0.8);

  // ------------------------------------------------------------ horizonte: rascacielos singulares y puente de la bahía (exactos de 9f19044)
  const pon = (g, x, z, yaw = 0) => { const y = suelo(x, z); for (const q of [].concat(g)) { const m = new THREE.Mesh(q.build(), mat); m.position.set(x, y, z); m.rotation.y = yaw; m.layers.enable(REFL); m.userData.noOcclude = m.userData.dynamic = true; m.raycast = () => {}; m.updateMatrix(); m.matrixAutoUpdate = false; scene.add(m); } };
  for (const [g, x, b, yaw] of [[PZ.espiralTorre(345, 27, 2.4, '#27d8ff'), ...SINGULARES[0], 0.3], [PZ.torresAro(255), ...SINGULARES[1], 0.05], [PZ.loto(225), ...SINGULARES[2], 0]]) { const z = orilla(x) - b; pon(g, x, z, yaw); luz(2, x, z + 20, 80, 1.2); }
  const luces = [], P = PZ.puente([1236, 850], [1330, orilla(1330) - 40], { luces }); for (const g of P.parts) { const m = new THREE.Mesh(g.build(), mat); m.layers.enable(REFL); m.userData.noOcclude = m.userData.dynamic = true; m.raycast = () => {}; m.matrixAutoUpdate = false; scene.add(m); } for (const [x, y, z, a, b, c] of luces) puntosLuz.push([x, y, z, a * 4, b * 4, c * 4]); { const eje = movers.path(P.eje); for (let k = 0; k < (low ? 20 : 64); k++) movers.add('luces', eje, (k % 2 ? 1 : -1) * (16 + (k % 4)), r() * eje.L, 0, { side: 3 + (k % 3) * 2 }); }
  // farolillos que flotan en el agua, delante del paseo (9f19044)
  for (let k = 0; k < (low ? 80 : 260); k++) { const x = -860 + r() * 1440, z = -96 - Math.pow(r(), 1.6) * 210; puntosLuz.push([x, MAR + 0.35, z, 4.2, 1.7 + r() * 0.8, 0.5, 0]); }
  GR.finish();

  // ------------------------------------------------------------ pantallas en las torres que miran a la pista, dragón y dirigible (exactos de 9f19044)
  const PA = new Pantallas(scene), G2 = new Geo().pal(0, 1); let nP = 0;
  for (const [l, best] of paneles) {
    const { w, m, nx: ax, nz: az } = best, W = w * 0.86, H = Math.min(l.h * 0.62, W * (0.9 + r() * 1.3)), y = l.top - 3 - H / 2;
    // El bastidor debe quedar por delante de miradores, toldos y tendederos.
    const fondo = vueloFachada(l, best.e) + 0.15;
    G2.at(m[0], y, m[1], Math.atan2(ax, az)); G2.use(M('#101116', { r: 0.5, m: 0.4 })).box(-W / 2 - 0.4, -H / 2 - 0.4, 0, W / 2 + 0.4, H / 2 + 0.4, fondo, 'FLRUD'); G2.reset();
    PA.pon(m[0] + ax * (fondo + 0.05), y, m[1] + az * (fondo + 0.05), W, H, ax, az, nP % 5 === 4 ? 3 : 8, r()); tinte(m[0] + ax * 16, m[1] + az * 16, 34, pick(['#5a8aff', '#ff5aa8', '#48e0d0', '#b070ff']), 0.42, ax, az); luz(2, m[0] + ax * 10, m[1] + az * 10, 26, 0.4); nP++;
  }
  // y en la otra orilla, seis fachadas enteras (exactas de 9f19044)
  for (const [x, w, h] of [[-560, 46, 96], [-240, 40, 120], [190, 54, 80], [470, 40, 130], [760, 60, 86], [1090, 44, 104]]) { const z = orilla(x) - 26, y = 5 + h / 2; G2.at(x, y, z, 0); G2.use(M('#0c0d12', { r: 0.5 })).box(-w / 2 - 1, -h / 2 - 2, -12, w / 2 + 1, h / 2 + 1, -0.4); G2.reset(); PA.pon(x, y, z, w, h, 0, 1, 8, r()); luz(2, x, z + 20, 60, 1); }
  // la del frente de la estación, para la curva del viaducto
  PA.pon(ESTACION[0], suelo(...ESTACION) + 21.2, ESTACION[1] - 3, 46, 5.6, 0, -1, 3, 0.4); G2.at(ESTACION[0], suelo(...ESTACION) + 18.3, ESTACION[1] - 2.6, 0); G2.use(M('#15161c', { r: 0.5, m: 0.4 })).box(-23.4, 0, -0.3, 23.4, 5.9, 0.1); G2.reset();
  PA.finish(); put(G2);
  const dr = new Dragon(scene, [150, 150, -360], { n: low ? 1300 : 2600 });   // siempre activo (como en 9f19044)
  const D = new THREE.Group(); D.userData.dynamic = true; const casco = new THREE.Mesh(PZ.dirigible().build(), cityMaterial('static')), PD = new Pantallas(scene); for (const s of [-1, 1]) PD.pon(0, -0.4, s * 8.5, 30, 6.4, 0, s, 3, 0.15); const pd = PD.malla(); casco.layers.enable(REFL); casco.userData.noOcclude = casco.userData.dynamic = true; casco.raycast = pd.raycast = () => {}; D.add(casco, pd); scene.add(D);
  // vuela por encima de la torre más alta que se cruza en su ruta (fix ed3707c)
  const RUTA = (a) => [260 + Math.cos(a) * 520, 330 + Math.sin(a) * 330]; let alt = 150; for (let a = 0; a < 6.283; a += 0.04) { const [x, z] = RUTA(a); for (const q of C.torres) if (Math.hypot(q.x - x, q.z - z) < 48 + q.w * 0.7) alt = Math.max(alt, q.top + 30); }
  let t = 0; return { plaza, alt, pantallas: PA.n, fiesta() {}, update(dt, h, cam) { t += dt; PA.u.uT.value += dt; PD.u.uT.value += dt; dr.update(dt, h); aro.rotation.z += dt * 0.055; const a = t * 0.011 + 1.1; const [x, z] = RUTA(a); D.position.set(x, alt + 5 * Math.sin(t * 0.13), z); D.userData.alt = alt; D.rotation.set(0, -a - Math.PI / 2, 0.03 * Math.sin(t * 0.2)); FI.update(cam, 1); } };
}
export const SINGULARES = [[70, 190], [-470, 150], [900, 120]];   // x, separación de la otra orilla
