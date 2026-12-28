// Túnel de Punta Serena: bóveda con zócalo de azulejo, bocas de sillería y una galería de arcos abierta al mar en su segunda mitad.
import * as THREE from 'three';
import { between } from '../track.js';
import { Geo, M } from './geo.js';
import { REFL } from './water.js';
import { bakeTunnel } from '../render/tunnel.js';
import { MAR, GALERIA } from './serena.js';
import { clamp } from '../nature/noise.js';

export const RH = 7.2, TECHO = 9.4;                    // gálibo que usan las cámaras y altura del suelo de encima
const caliza = () => M('#eadfc6', { l: 'ashlar', r: 0.88 }), clara = () => M('#f3ecdc', { l: 'smooth', r: 0.8 }), zocalo = () => M('#cfc0a2', { l: 'rustic', r: 0.95 });

export function tunelMar(ctx, { stat }) {
  const { T, world, scene } = ctx, [t0, t1] = T.meta.tunnel, len = T.ahead(t0, t1), low = ctx.quality === 'low', dentro = stat, mallas = [];
  const B = (s, sd) => world.barrier(T.wrap(s), sd) + 0.05, P = (s, d, h) => { const i = T.idx(T.wrap(s)), p = T.pos(T.wrap(s), d); return [p[0], T.y[i] + h, p[2]]; };
  const add = (G, mat, { sombra = false, refl = false } = {}) => { if (!G.v) return null; const m = new THREE.Mesh(G.build(), mat); m.castShadow = sombra; m.receiveShadow = true; m.userData.noOcclude = m.userData.dynamic = true; m.raycast = () => {}; m.matrixAutoUpdate = false; if (refl) m.layers.enable(REFL); scene.add(m); mallas.push(m); return m; };
  // cara orientada hacia un punto
  const cara = (G, a, b, c, d, q) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (n[0] * (q[0] - a[0]) + n[1] * (q[1] - a[1]) + n[2] * (q[2] - a[2]) > 0) G.quad(a, b, c, d); else G.quad(d, c, b, a); };
  const SE = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.625), HS = 4.6, VR = 3.05,   // bóveda rebajada: medio óvalo de exponente 3,2 (deja sitio a las cámaras del techo)
     nA = low ? 8 : 16, azul = M('#dfe9ec', { l: 'azulejo', r: 0.25 }), cen = M('#2f6f9a', { r: 0.3 }), rev = M('#f3e9e0', { l: 'plaster', r: 0.92 }), bov = M('#ece6da', { l: 'plaster', r: 0.92 }), nervio = M('#d8cdb6', { l: 'ashlar', r: 0.9 });
  const perfil = (s) => { const bl = B(s, 1), br = B(s, -1), q = []; for (let k = 0; k <= nA; k++) { const a = Math.PI * k / nA, c = SE(Math.cos(a)); q.push([c >= 0 ? c * bl : c * br, HS + VR * SE(Math.sin(a))]); } return q; };   // de izquierda (+) a derecha (−)
  const enGal = (s) => s >= GALERIA[0] && s < Math.min(GALERIA[1], t1) - 3;
  const VANO = 6.4, PILA = 1.5, arco = (f) => 2.55 + 1.55 * Math.sqrt(Math.max(0, 1 - (2 * f - 1) ** 2));   // f: 0..1 a lo ancho del hueco
  const g0 = GALERIA[0] + 2, nV = Math.floor((t1 - 5 - g0) / VANO), g1 = g0 + nV * VANO, D = 1.15;       // grueso del muro de los arcos
  for (let a = t0; a < t1; a += 60) {
    const G = new Geo().pal(0, 1), b = Math.min(t1, a + 60);
    for (let s = a; s < b - 0.01; s += 4) {
      const e = Math.min(b, s + 4), mid = P((s + e) / 2, 0, 3), p = perfil(s), q = perfil(e), gal = s < g1 && e > g0;
      for (let k = 0; k < nA; k++) { G.use(bov); cara(G, P(s, p[k][0], p[k][1]), P(e, q[k][0], q[k][1]), P(e, q[k + 1][0], q[k + 1][1]), P(s, p[k + 1][0], p[k + 1][1]), mid); }
      for (const sd of [1, -1]) { if (sd > 0 && gal) continue; const x = (z, k) => sd * B(z, sd) * k; for (const [h0, h1, m, o] of [[-0.4, 3.0, azul, 1], [3.0, 3.22, cen, 0.997], [3.22, HS, rev, 1]]) { G.use(m); cara(G, P(s, x(s, o), h0), P(e, x(e, o), h0), P(e, x(e, o), h1), P(s, x(s, o), h1), mid); } }
    }
    for (let s = a; s < b - 0.01; s += 4) { const e = Math.min(b, s + 4), q = P(s, 0, 20); for (const sd of [1, -1]) { const w0 = T.hwAt(s) + 0.35, w1 = T.hwAt(e) + 0.35, h = 0.1; G.use(M('#b9b6ae', { l: 'concrete', r: 0.85 })); cara(G, P(s, sd * w0, h), P(e, sd * w1, h), P(e, sd * (B(e, sd) + 0.1), h), P(s, sd * (B(s, sd) + 0.1), h), q); cara(G, P(s, sd * w0, -0.3), P(e, sd * w1, -0.3), P(e, sd * w1, h), P(s, sd * w0, h), P(s, 0, 0)); } }
    for (let s = Math.ceil(a / 12) * 12; s < b; s += 12) { const p = perfil(s), m = P(s, 0, 3); G.use(nervio); for (let k = 0; k < nA; k++) { const u = [p[k][0] * 0.972, p[k][1] - 0.2], v = [p[k + 1][0] * 0.972, p[k + 1][1] - 0.2]; cara(G, P(s - 0.35, ...u), P(s + 0.35, ...u), P(s + 0.35, ...v), P(s - 0.35, ...v), m); for (const e of [-0.35, 0.35]) cara(G, P(s + e, ...p[k]), P(s + e, ...u), P(s + e, ...v), P(s + e, ...p[k + 1]), P(s + e * 9, 0, 3)); } }
    add(G, dentro);
  }
  // arcos al mar: cara de dentro, derrames, cara de fuera con pilastras, imposta, cornisa y balaustrada
  {
    const G = new Geo().pal(0, 1), Gi = new Geo().pal(0, 1), nK = low ? 6 : 12, din = (s) => B(s, 1), dex = (s) => B(s, 1) + D, fuera = (s, h) => P(s, 40, h), adent = (s, h) => P(s, 0, h);
    const band = (Q, s, e, d, h0, h1, h2, h3, q) => cara(Q, P(s, d(s), h0), P(e, d(e), h1), P(e, d(e), h2), P(s, d(s), h3), q);
    for (let v = 0; v < nV; v++) {
      const a = g0 + v * VANO, b = a + VANO, u0 = a + PILA / 2, u1 = b - PILA / 2, w = u1 - u0; Gi.use(rev);
      for (const [s, e] of [[a, u0], [u1, b]]) { band(Gi, s, e, din, -0.4, -0.4, HS, HS, adent(s, 2)); G.use(caliza()); band(G, s, e, dex, -5, -5, TECHO, TECHO, fuera(s, 2)); }
      for (let k = 0; k < nK; k++) {
        const s = u0 + w * k / nK, e = u0 + w * (k + 1) / nK, h0 = arco(k / nK), h1 = arco((k + 1) / nK); Gi.use(rev); band(Gi, s, e, din, -0.4, -0.4, 1.05, 1.05, adent(s, 2)); band(Gi, s, e, din, h0, h1, HS, HS, adent(s, 2)); G.use(caliza()); band(G, s, e, dex, -5, -5, 0.95, 0.95, fuera(s, 2)); band(G, s, e, dex, h0, h1, TECHO, TECHO, fuera(s, 2));
        G.use(clara()); cara(G, P(s, din(s), h0), P(e, din(e), h1), P(e, dex(e), h1), P(s, dex(s), h0), P(s, din(s), -3)); cara(G, P(s, din(s) - 0.05, 1.05), P(e, din(e) - 0.05, 1.05), P(e, dex(e) + 0.12, 0.95), P(s, dex(s) + 0.12, 0.95), P(s, din(s), 9));
        G.bar(P(s, dex(s) + 0.04, h0 + 0.2), P(e, dex(e) + 0.04, h1 + 0.2), 0.24, 4);        // arquivolta
      }
      G.use(clara()); for (const [s, q] of [[u0, u1], [u1, u0]]) cara(G, P(s, din(s), 1.05), P(s, dex(s), 0.95), P(s, dex(s), arco(0)), P(s, din(s), arco(0)), P(q, din(s), 2));
      { const s = (a + b) / 2, C = P(s, dex(s) + 0.05, 6.75), i = T.idx(s), tx = T.tx[i], tz = T.tz[i], ox = T.lx[i], oz = T.lz[i], disco = (R, o) => Array.from({ length: 18 }, (_, k) => { const g = k / 18 * 6.2832; return [C[0] - tx * Math.cos(g) * R + ox * o, C[1] + Math.sin(g) * R, C[2] - tz * Math.cos(g) * R + oz * o]; }); const az = disco(0.95, 0.06), q = fuera(s, 6.75), n0 = az.slice(); G.use(M('#2f6f9a', { l: 'azulejo', r: 0.25 })); const w0 = (n0[1][0] - n0[0][0]) * 1; void w0; G.poly(n0, [ox, 0, oz]).poly(n0.slice().reverse(), [ox, 0, oz]); void q; G.use(clara()); const an = disco(1.08, 0.08); for (let k = 0; k < 18; k++) G.bar(an[k], an[(k + 1) % 18], 0.17, 4); }
      { const s = a, d = dex(s) + 0.16; G.use(clara()); for (const [r0, y0, y1] of [[0.62, -5, 0.6], [0.42, 0.6, 8.7], [0.55, 4.9, 5.3]]) { const A = P(s - r0, d, 0), Z = P(s + r0, d, 0), A2 = P(s - r0, d - 0.4, 0), Z2 = P(s + r0, d - 0.4, 0), y = T.y[T.idx(s)], f = (p, h) => [p[0], y + h, p[2]]; cara(G, f(A, y0), f(Z, y0), f(Z, y1), f(A, y1), fuera(s, 2)); cara(G, f(A2, y0), f(A, y0), f(A, y1), f(A2, y1), P(s - 20, d, 2)); cara(G, f(Z2, y0), f(Z, y0), f(Z, y1), f(Z2, y1), P(s + 20, d, 2)); cara(G, f(A2, y1), f(Z2, y1), f(Z, y1), f(A, y1), P(s, d, 40)); } }
    }
    // remates del muro hasta las bocas, cornisas y paseo de encima
    for (const [a, b] of [[GALERIA[0] - 5, g0], [g1, t1 + 0.5]]) for (let s = a; s < b - 0.01; s += 3) { const e = Math.min(b, s + 3); G.use(caliza()); band(G, s, e, dex, -5, -5, TECHO, TECHO, fuera(s, 2)); Gi.use(rev); if (s >= g1) { band(Gi, s, e, din, -0.4, -0.4, HS, HS, adent(s, 2)); } }
    { const s = t0 + Math.floor((g0 - t0) / 4) * 4; if (s < g0) { Gi.use(rev); band(Gi, s, g0, din, -0.4, -0.4, HS, HS, adent(s, 2)); } }
    // estribo donde la galería sale del acantilado: muro que sube con la ladera y garita en la esquina
    { const s = GALERIA[0] - 3.4, w = 1.3, d1 = dex(s) + 2.6, y0 = T.y[T.idx(s)], hA = Math.min(TECHO + 13, Math.max(TECHO + 1, ...[-6, -3].map((k) => { const p = P(s + k, -1, 0); return world.meshY(p[0], p[2]) - y0 + 0.3; }))), alto = (d) => TECHO + 1 + (hA - TECHO - 1) * Math.pow(clamp((d1 - 1.5 - d) / (d1 + 0.5)), 0.4), n = 14; G.use(caliza());
      for (let k = 0; k < n; k++) { const a = -2 + (d1 + 2) * k / n, b = -2 + (d1 + 2) * (k + 1) / n, h = alto(a), g = alto(b), lo = b < dex(s) ? TECHO - 0.5 : -5; cara(G, P(s + w, a, lo), P(s + w, b, lo), P(s + w, b, g), P(s + w, a, h), P(s + 30, a, 5)); cara(G, P(s, a, lo), P(s, b, lo), P(s, b, g), P(s, a, h), P(s - 30, a, 5)); G.bar(P(s + w / 2, a, h), P(s + w / 2, b, g), 0.85, 4); }
      const c = P(s + w / 2, d1, 0), q = alto(d1 - 1); G.lathe(c[0], c[2], [[1.9, y0 - 5], [1.55, y0 + 4], [1.45, y0 + q + 0.2], [1.8, y0 + q + 0.5], [1.8, y0 + q + 0.9], [1.35, y0 + q + 0.9], [1.35, y0 + q + 3.1], [1.6, y0 + q + 3.3], [1.5, y0 + q + 3.55], [1.25, y0 + q + 4.2], [0.7, y0 + q + 4.85], [0.12, y0 + q + 5.1], [0.1, y0 + q + 5.9]], 14); }
    const s0 = GALERIA[0] - 5, S1 = t1 + 0.5, losa = M('#cdbf9f', { l: 'pavers', r: 0.88 });
    for (let s = s0; s < S1 - 0.01; s += 3.2) {
      const e = Math.min(S1, s + 3.2), o = (z) => dex(z) + 0.7, q = P(s, 0, 60); G.use(clara()); for (const [h, w, r] of [[4.65, 0.1, 0.2], [8.75, 0.12, 0.26], [9.15, 0.4, 0.3]]) G.bar(P(s, dex(s) + w, h), P(e, dex(e) + w, h), r, 4);
      G.use(losa); cara(G, P(s, -5, TECHO + 0.08), P(e, -5, TECHO + 0.08), P(e, o(e), TECHO + 0.08), P(s, o(s), TECHO + 0.08), q); G.use(clara()); cara(G, P(s, o(s), TECHO + 0.08), P(e, o(e), TECHO + 0.08), P(e, dex(e), TECHO - 0.3), P(s, dex(s), TECHO - 0.3), fuera(s, 2));
      G.bar(P(s, o(s) - 0.35, TECHO + 1.05), P(e, o(e) - 0.35, TECHO + 1.05), 0.13, 4).bar(P(s, o(s) - 0.35, TECHO + 0.16), P(e, o(e) - 0.35, TECHO + 0.16), 0.13, 4); for (let k = 0; k < (low ? 2 : 6); k++) { const c = P(s + 3.2 * k / 6, o(s) - 0.35, TECHO + 0.1), r = k ? 0.07 : 0.2; if (k) G.lathe(c[0], c[2], [[0.05, c[1]], [0.1, c[1] + 0.3], [0.045, c[1] + 0.6], [0.07, c[1] + 0.9]], 5); else G.cbox(c[0], c[1], c[2], 0.42, 1.12, 0.42); }
      // escollera al pie del muro
    }
    add(G, stat, { sombra: true, refl: true }); add(Gi, dentro);
  }
  // techo macizo que da sombra dentro (lo de arriba es el terreno, que no la proyecta)
  { const G = new Geo().pal(0, 1).use(caliza()); for (let s = t0; s < t1; s += 6) { const e = Math.min(t1, s + 6); for (const [a, b] of [[-11, B(s, 1) + D]]) { cara(G, P(s, a, TECHO - 0.5), P(e, a, TECHO - 0.5), P(e, b, TECHO - 0.5), P(s, b, TECHO - 0.5), P(s, 0, 60)); cara(G, P(s, a, TECHO - 0.7), P(e, a, TECHO - 0.7), P(e, b, TECHO - 0.7), P(s, b, TECHO - 0.7), P(s, 0, 0)); } cara(G, P(s, -11, -2), P(e, -11, -2), P(e, -11, TECHO), P(s, -11, TECHO), P(s, -60, 2)); if (e <= g0) cara(G, P(s, 11, -2), P(e, 11, -2), P(e, 11, TECHO), P(s, 11, TECHO), P(s, 60, 2)); } const m = add(G, stat, { sombra: true }); m.material = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); }
  // bocas: fachada de sillería con pilastras, clave, cornisa, rótulo y balaustrada
  const publico = [];
  for (const [sp, dir, wi, wd] of [[t0, -1, 26, 27], [t1, 1, 11.4, 27]]) {
    const i = T.idx(sp), o = [T.tx[i] * dir, T.tz[i] * dir], yaw = Math.atan2(o[0], o[1]), c = P(sp, 0, 0), x0 = dir < 0 ? -wd : -wd, izq = dir < 0 ? 1 : -1; void x0; void izq;
    // en local, +x es la derecha de quien la mira por fuera: en la entrada, la derecha de la pista; en la salida, su izquierda
    const X0 = dir < 0 ? -wi : -wd, X1 = dir < 0 ? wd : wi, H = 12.4, E = 2.6, G = new Geo().pal(0, 1).at(c[0], c[1], c[2], yaw), bl = B(sp, 1), br = B(sp, -1), hueco = []; const a0 = dir < 0 ? bl : br, a1 = dir < 0 ? br : bl;
    hueco.push([-a0, -0.4], [a1, -0.4]); for (let k = 0; k <= 16; k++) { const a = Math.PI * k / 16, q = SE(Math.cos(a)); hueco.push([q >= 0 ? q * a1 : q * a0, HS + VR * SE(Math.sin(a))]); }
    G.use(caliza()).wall(X0, -5, X1, H, [hueco.map(([x, y]) => [x, y < 0 ? -0.4 : y])], E + 0.3, clara(), E); G.quad([X0, H, E], [X1, H, E], [X1, H, -9], [X0, H, -9]); G.use(M('#cdbf9f', { l: 'pavers' })).quad([X0, H + 0.01, E - 0.2], [X1, H + 0.01, E - 0.2], [X1, H + 0.01, -9], [X0, H + 0.01, -9]);
    G.use(caliza()).quad([X0, -5, -9], [X0, -5, E], [X0, H, E], [X0, H, -9]).quad([X1, -5, E], [X1, -5, -9], [X1, H, -9], [X1, H, E]).quad([X1, 4, -9], [X0, 4, -9], [X0, H, -9], [X1, H, -9]);
    // arquivolta de dovelas y clave
    for (let k = 2; k < hueco.length - 1; k++) { const A = hueco[k], Z = hueco[k + 1], mx = (A[0] + Z[0]) / 2, my = (A[1] + Z[1]) / 2, l = Math.hypot(mx / 9, (my - HS) / VR) || 1, nx = mx / 9 / l, ny = (my - HS) / VR / l, e = k % 2 ? 0.22 : 0.3, W = 1.15, q = (p, t, z) => [p[0] + nx * t, p[1] + ny * t, z]; G.use(clara()).quad(q(Z, 0, E + e), q(A, 0, E + e), q(A, W, E + e), q(Z, W, E + e)); G.quad(q(A, 0, E - 0.1), q(A, 0, E + e), q(Z, 0, E + e), q(Z, 0, E - 0.1)); G.quad(q(A, W, E + e), q(A, W, E), q(Z, W, E), q(Z, W, E + e)); }
    G.use(clara()).cbox(0, HS + VR - 0.1, E, 1.5, 1.9, 1.1); G.use(M('#2f6f9a', { l: 'azulejo', r: 0.25 })).cbox(0, HS + VR + 0.35, E + 0.5, 0.9, 0.9, 0.2, 'F');
    for (const x of [-a0 - 1.9, a1 + 1.9, X0 + 1, X1 - 1, (X0 - a0 - 1.9) / 2, (X1 + a1 + 1.9) / 2]) { if (x < X0 + 0.5 || x > X1 - 0.5) continue; G.use(zocalo()).cbox(x, -5, E, 2.0, 6.1, 1.0); G.use(clara()).cbox(x, 1.1, E, 1.5, H - 2.2, 0.7).cbox(x, H - 1.5, E, 1.9, 0.5, 1.0); }
    G.use(clara()).box(X0 - 0.3, H - 1.0, E - 0.4, X1 + 0.3, H - 0.6, E + 0.75).box(X0 - 0.5, H - 0.6, E - 0.4, X1 + 0.5, H - 0.15, E + 1.05).box(X0 - 0.3, H - 0.15, E - 0.4, X1 + 0.3, H + 0.1, E + 0.7); G.use(zocalo()).box(X0 - 0.1, -5, E, -a0 - 0.6, 0.9, E + 0.3).box(a1 + 0.6, -5, E, X1 + 0.1, 0.9, E + 0.3);
    G.use(clara()).box(X0, H + 0.95, E - 0.1, X1, H + 1.15, E + 0.35); for (let x = X0 + 0.3; x < X1; x += low ? 1.6 : 0.55) G.lathe(x, E + 0.12, [[0.06, H + 0.1], [0.12, H + 0.4], [0.05, H + 0.7], [0.08, H + 0.95]], 5); for (let x = X0; x <= X1 + 0.1; x += (X1 - X0) / 8) G.cbox(x, H + 0.1, E + 0.12, 0.6, 1.25, 0.6);
    add(G, stat, { sombra: true, refl: true });
    const [cv, g] = lienzo(1024, 128); g.fillStyle = '#f1e8d2'; g.fillRect(0, 0, 1024, 128); g.strokeStyle = '#2f6f9a'; g.lineWidth = 8; g.strokeRect(10, 10, 1004, 108); g.fillStyle = '#27577a'; g.font = '600 74px Georgia, serif'; g.textAlign = 'center'; g.fillText('PUNTA SERENA', 512, 90); const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; const ro = new THREE.Mesh(new THREE.PlaneGeometry(13, 1.62), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.35 })); ro.position.set(c[0] + o[0] * (E + 0.34), c[1] + 10.25, c[2] + o[1] * (E + 0.34)); ro.rotation.y = yaw; ro.receiveShadow = true; ro.userData.dynamic = true; scene.add(ro);
    const cs = Math.cos(yaw), sn = Math.sin(yaw); for (let x = X0 + 1; x < X1 - 1; x += 0.95) publico.push([c[0] + x * cs + (E - 0.6) * sn, c[1] + H + 0.02, c[2] - x * sn + (E - 0.6) * cs, yaw]);
  }
  // lámparas, ventiladores y salidas de emergencia
  const inst = (g, m, L) => { const q = new THREE.InstancedMesh(g, m, L.length), t = new THREE.Matrix4(); L.forEach(([p, y], k) => q.setMatrixAt(k, t.makeRotationY(y).setPosition(...p))); q.computeBoundingSphere(); q.receiveShadow = true; q.userData.noOcclude = q.userData.dynamic = true; q.raycast = () => {}; scene.add(q); return q; }, yw = (s) => Math.atan2(T.tx[T.idx(s)], T.tz[T.idx(s)]), La = [], Lc = [], Ve = [], Sa = [];
  const alto = (d) => HS + VR * Math.pow(1 - Math.pow(Math.abs(d) / 9, 3.2), 1 / 3.2);
  for (let s = t0 + 3; s < t1 - 2; s += 4.5) for (const d of [-2.9, 2.9]) { La.push([P(s, d, alto(d) - 0.24), yw(s)]); Lc.push([P(s, d, alto(d) - 0.17), yw(s)]); }
  for (let s = t0 + 54; s < t1 - 20; s += 72) for (const d of [-1.3, 1.3]) Ve.push([P(s, d, 6.72), yw(s)]); for (let s = t0 + 40; s < t1 - 20; s += 60) Sa.push([P(s, -B(s, -1) + 0.1, 3.5), yw(s)]);
  inst(new THREE.BoxGeometry(0.42, 0.06, 2.7), new THREE.MeshStandardMaterial({ color: 0xfff4e2, emissive: 0xffefd8, emissiveIntensity: 8 }), La); inst(new THREE.BoxGeometry(0.62, 0.14, 2.95), new THREE.MeshStandardMaterial({ color: 0x8f8f8a, roughness: 0.6 }), Lc);
  { const g = new THREE.LatheGeometry([[0.3, -1.55], [0.4, -1.75], [0.43, -1.7], [0.43, -0.62], [0.47, -0.6], [0.47, 0.6], [0.43, 0.62], [0.43, 1.7], [0.4, 1.75], [0.3, 1.55]].map(([a, b]) => new THREE.Vector2(a, b)), 14); g.rotateX(Math.PI / 2); inst(g, new THREE.MeshStandardMaterial({ color: 0x5e6467, roughness: 0.5, metalness: 0.5, side: THREE.DoubleSide }), Ve); }
  inst(new THREE.BoxGeometry(0.12, 0.42, 0.95), new THREE.MeshStandardMaterial({ color: 0x1f8f50, emissive: 0x18b860, emissiveIntensity: 1.6 }), Sa);

  // lo que tapa a las cámaras: dentro solo se ve el túnel; por los arcos entra la vista del mar
  world.solidAt = (x, y, z, nr, d, h) => {
    const s = nr.i * T.ds, ad = Math.abs(d), b = world.barrier(s, d >= 0 ? 1 : -1);
    if ((between(T, s, T.wrap(t0 - 2.8), t0) || between(T, s, t1, T.wrap(t1 + 2.8))) && ad < 26 && h < 12.4) return !(ad < b && h < RH);
    if (!between(T, s, T.wrap(t0 - 1), T.wrap(t1 + 1))) return false; if (ad < b && h < RH) return false;
    if (d > 0 && s > g0 && s < g1) { if (d > b + D) return false; const f = ((s - g0) % VANO - PILA / 2) / (VANO - PILA); if (f > 0 && f < 1 && h > 1.05 && h < arco(f)) return false; return h < TECHO; }
    return h < TECHO + 0.2 || y < world.meshY(x, z);
  };
  world.tunnel = { t0, t1, RH }; bakeTunnel(T, { t0, t1, RH: alto(2.9), row: 2.9, step: 4.5, lamp: [2.7, 0.42], phase: 3, half: B((t0 + t1) / 2, 1) });   // luz de dentro: js/render/tunnel.js
  let k0 = 0, e0 = 1;
  return {
    publico, mallas,
    update(dt, cam) {   // dentro no llega el sol; el ojo se adapta en medio segundo
      if (!cam) return; const p = cam.position, q = world.nearest(p.x, p.z, 2); let en = 0; if (q.i >= 0) { const s = q.i * T.ds, d = (p.x - T.x[q.i]) * T.lx[q.i] + (p.z - T.z[q.i]) * T.lz[q.i]; if (T.inTunnel(s) && Math.abs(d) < world.barrier(s, d >= 0 ? 1 : -1) + 0.3 && p.y < T.y[q.i] + RH + 0.5) en = s > g0 && s < g1 ? 0.62 : 1; }
      k0 += (en - k0) * Math.min(1, dt * 12); const eT = 1 + 0.5 * en; e0 += (eT - e0) * Math.min(1, dt * (eT > e0 ? 1.6 : 1.1)); world.tunnelK = k0; world.exposureK = e0;
    },
  };
}
const lienzo = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
