// Acantilados de Punta Serena: una malla de roca que sigue la línea de costa (estratos, repisas, grietas, socave a ras de agua),
// farallones y bloques caídos. El relieve de debajo es una rejilla de 4 m; esto le pone la pared de verdad.
import * as THREE from 'three';
import { clamp, sstep, lerp, noise2, fbm, rng } from '../nature/noise.js';
import { MAR, FARALLONES, playa } from './serena.js';
import { REFL } from './water.js';

// saliente de la pared (m, hacia el mar) y oclusión en un punto de coordenada u a lo largo, altura y
function roca(u, y, H, k = 0) {
  const bend = 5 * noise2(u / 70, k, 11) + 0.02 * u, ly = (y + bend) / 3.1, f = ly - Math.floor(ly), cap = Math.floor(ly), dur = 0.5 + 0.5 * noise2(cap * 3.7, u / 34, 12);
  const rep = (sstep(0, 0.16, f) * (1 - sstep(0.78, 1, f)) - 0.5) * (0.5 + 1.7 * dur);                      // estrato duro que sobresale
  const contra = 4.2 * fbm(u / 26, y / 60 + k, 3, 13) + 1.5 * noise2(u / 8.5, y / 13, 14), g = Math.abs(noise2(u / 15 + 0.35 * noise2(u / 9, y / 9, 16), y / 95 + k, 15)), gr = Math.pow(1 - Math.min(1, g * 3.4), 2.5);
  const fino = 0.55 * noise2(u / 3.1, y / 2.3, 17), ras = -1.3 * Math.exp(-(((y - MAR - 0.5) / 1.1) ** 2)), w = sstep(0.5, 7, H);
  return { o: (rep + contra - 3.6 * gr + fino) * w + ras * w, ao: clamp(1 - 0.62 * gr * w - 0.34 * (1 - sstep(0, 0.2, f)) * dur * w - 0.25 * Math.max(0, -contra / 4)) };
}

class Trozo {
  constructor() { this.p = []; this.a = []; this.i = []; this.i2 = []; this.v = 0; }
  // rejilla de columnas × filas; P[c][r] = [x, y, z, ao]; cerrada: une la última columna con la primera
  rejilla(P, cerrada = false) {
    const nc = P.length, nr = P[0].length, b = this.v; for (const c of P) for (const q of c) { this.p.push(q[0], q[1], q[2]); this.a.push(q[3]); this.v++; }
    const quad = (I, c0, c1, r0, r1) => { const a = b + c0 * nr + r0, d = b + c1 * nr + r0, e = b + c1 * nr + r1, f = b + c0 * nr + r1; if ((c0 + r0) & 1) I.push(a, d, f, d, e, f); else I.push(a, d, e, a, e, f); };
    const L = cerrada ? nc : nc - 1; for (let c = 0; c < L; c++) for (let r = 0; r < nr - 1; r++) quad(this.i, c, (c + 1) % nc, r, r + 1);
    for (let c = 0; c < L; c += 2) for (let r = 0; r < nr - 1; r += 2) quad(this.i2, c, cerrada ? (c + 2) % nc : Math.min(nc - 1, c + 2), r, Math.min(nr - 1, r + 2));
  }
  bloque(x, y, z, R, r, grande) {
    const g = ICO, b = this.v, s = [0.8 + r() * 0.7, 0.6 + r() * 0.5, 0.8 + r() * 0.7], a = r() * 6.28, c = Math.cos(a), q = Math.sin(a), sd = r() * 50; for (let k = 0; k < g.p.length; k += 3) { const X = g.p[k], Y = g.p[k + 1], Z = g.p[k + 2], n = 1 + 0.42 * noise2(X * 1.3 + sd, Z * 1.3 + Y * 1.7, 31), u = X * s[0] * n * R, w = Z * s[2] * n * R; this.p.push(x + u * c - w * q, y + Y * s[1] * n * R, z + u * q + w * c); this.a.push(clamp(0.62 + 0.45 * Y)); this.v++; }
    for (const k of g.i) { this.i.push(b + k); if (grande) this.i2.push(b + k); }
  }
  malla(mat) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setIndex(this.i); g.computeVertexNormals(); const n = g.attributes.normal, n8 = new Int8Array(this.v * 4), t = new Uint8Array(this.v * 4);
    for (let k = 0; k < this.v; k++) { n8[k * 4] = n.getX(k) * 127; n8[k * 4 + 1] = n.getY(k) * 127; n8[k * 4 + 2] = n.getZ(k) * 127; t[k * 4] = 255; t[k * 4 + 1] = this.a[k] * 255; }
    g.setAttribute('normal', new THREE.BufferAttribute(n8, 4, true)); g.setAttribute('trk', new THREE.BufferAttribute(t, 4, true)); g.computeBoundingSphere(); g.computeBoundingBox();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.userData.noOcclude = m.userData.dynamic = true; m.matrixAutoUpdate = false; m.raycast = () => {}; m.layers.enable(REFL); m.userData.i = [g.index, new THREE.BufferAttribute(new Uint32Array(this.i2), 1)]; m.userData.l = 0; return m;
  }
}
const ICO = (() => { const g = new THREE.IcosahedronGeometry(1, 2), P = g.attributes.position, M = new Map(), p = [], i = []; for (let k = 0; k < P.count; k++) { const q = [P.getX(k), P.getY(k), P.getZ(k)], h = q.map((v) => Math.round(v * 1e4)).join(); let j = M.get(h); if (j == null) { M.set(h, j = p.length / 3); p.push(...q); } i.push(j); } return { p, i }; })();

export function acantilados(nat, ctx) {
  const { world, scene } = ctx, MR = nat.mar, Y = world.meshY, mat = nat.mats.cliff, hi = nat.hi, L = MR.linea, n = L.length, mallas = [], r = rng(8181), bloques = [], repisas = [], paso = hi ? 2.6 : 4.4;
  // tramos de costa de roca que se ven de cerca, remuestreados
  const tr = []; let cur = null; const cierra = () => { if (cur && cur.length > 6) tr.push(cur); cur = null; };
  for (let k = 0; k < n; k++) { const [x, z] = L[k]; if (MR.tipo[k] !== 'roca' || Math.abs(x) > 3300 || world.trackDist(x, z) > (hi ? 1250 : 700) || playa(x, z) > 0.62) { cierra(); continue; } (cur ||= []).push([x, z]); } cierra();
  for (const P of tr) {
    const S = [0]; for (let k = 1; k < P.length; k++) S.push(S[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1])); const tot = S[S.length - 1], N = Math.max(4, Math.round(tot / paso)), at = (s) => { s = clamp(s, 0, tot); let a = 0, b = S.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (S[m] <= s) a = m; else b = m; } const t = (s - S[a]) / (S[b] - S[a] || 1); return [lerp(P[a][0], P[b][0], t), lerp(P[a][1], P[b][1], t)]; };
    const col = []; for (let c = 0; c <= N; c++) {
      const s = tot * c / N, m0 = at(s), m1 = at(Math.max(0, s - 5)), m2 = at(Math.min(tot, s + 5)), x = (2 * m0[0] + m1[0] + m2[0]) / 4, z = (2 * m0[1] + m1[1] + m2[1]) / 4, A = at(s - 14), B = at(s + 14), l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, nx = -(B[1] - A[1]) / l, nz = (B[0] - A[0]) / l, h = [], top = Math.max(MAR + 0.8, Y(x + nx * 13.6, z + nz * 13.6), Y(x + nx * 15, z + nz * 15) - 0.4), be = playa(x, z); for (let d = 0; d <= 17; d++) h.push(MAR + 0.4 + (top - MAR - 0.4) * Math.pow(sstep(-1, 13, d), 0.7));
      col.push({ lib: world.trackDist(x + nx * 23, z + nz * 23) > 34, x, z, nx, nz, h, H: top - MAR, top, s, be });
    }
    for (let a = 0; a < N; a += 48) {
      const b = Math.min(N, a + 48), G = new Trozo(), Hm = Math.max(...col.slice(a, b + 1).map((c) => c.H)), R = clamp(Math.round(Hm / (hi ? 1.55 : 3)), 5, hi ? 28 : 14) & ~1, rej = [];
      for (let k = a; k <= b; k++) {
        const c = col[k], fila = []; for (let j = 0; j <= R; j++) {
          const v = j / R, y = lerp(MAR - 5.5, c.top + 0.2, Math.pow(v, 0.92)); let d = 0; while (d < 16 && c.h[d + 1] < y) d++; const h0 = c.h[d], h1 = c.h[Math.min(17, d + 1)]; let s = d >= 16 ? 14 : d + clamp((y - h0) / (h1 - h0 || 1)); if (y < c.h[0]) s = (y - c.h[0]) * 0.32;
          const q = roca(c.s + c.x * 0.13, y, c.H), fin = 1 - sstep(0.86, 1, v), sal = (1.9 + q.o * (0.35 + 0.65 * fin)) * lerp(0.25, 1, fin) * (1 - 0.7 * c.be); s = Math.min(s, 12.5) - Math.max(0.5, sal + 1.2 * fin);
          fila.push([c.x + c.nx * s, y, c.z + c.nz * s, q.ao * lerp(0.75, 1, sstep(MAR, MAR + 6, y))]);
        }
        for (const [d, dy] of c.lib ? [[13.8, 0.16], [18, 0.12], [23, -0.8], [24, -3]] : [[13.8, 0.16], [15, 0.1], [16.4, -0.5], [17, -2]]) fila.push([c.x + c.nx * d, Y(c.x + c.nx * d, c.z + c.nz * d) + dy, c.z + c.nz * d, 1]);
        // repisas: donde la pared se echa atrás, sitio para una mata
        for (let j = 2; j < R; j++) { const A = fila[j - 1], B = fila[j], dy = B[1] - A[1], ds = (B[0] - A[0]) * c.nx + (B[2] - A[2]) * c.nz; if (B[1] > MAR + 6 && ds > dy * 0.55 && r() < (B[1] > c.top - 5 ? 0.3 : 0.18)) repisas.push([B[0], B[1] - 0.3, B[2], c.H]); }
        rej.push(fila);
      }
      G.rejilla(rej.reverse());   // (la costa va dejando la tierra a la izquierda: así la cara mira al mar)
      // bloques desprendidos al pie
      for (let k = a; k < b; k++) { const c = col[k], cl = 0.5 + 0.5 * noise2(c.s / 38, c.z / 90, 21); if (c.be > 0.3 || r() > cl * 0.95) continue; const m = 1 + (r() * 2 | 0); for (let q = 0; q < m; q++) { const R0 = 0.5 + 3.1 * Math.pow(r(), 2.6) * (0.5 + cl), d = -0.5 - r() * (4 + 10 * cl * r()), x = c.x + c.nx * d + (r() - 0.5) * 3, z = c.z + c.nz * d + (r() - 0.5) * 3, y = Math.max(Y(x, z), MAR - 1.2 - R0 * 0.2) + R0 * 0.25; G.bloque(x, y, z, R0, r, R0 > 1.6); bloques.push([x, z, R0, y + R0 * 0.7]); } }
      mallas.push(G.malla(mat));
    }
  }
  // escollera natural al pie de la galería del túnel
  { const G = new Trozo(); for (let k = 0; k < n - 1; k++) if (MR.tipo[k] === 'galeria') { const [x, z] = L[k], b = L[k + 1], l = Math.hypot(b[0] - x, b[1] - z) || 1, nx = -(b[1] - z) / l, nz = (b[0] - x) / l; for (let q = 0; q < 7; q++) { const d = -0.6 - r() * r() * 11, R0 = 0.7 + 2.6 * r() * r(), t = r() * l, X = x + (b[0] - x) / l * t + nx * d, Z = z + (b[1] - z) / l * t + nz * d; G.bloque(X, MAR - 0.5 + R0 * 0.15 + 0.9 * Math.exp(d / 3), Z, R0, r, R0 > 1.6); bloques.push([X, Z, R0, MAR + R0 * 0.6]); } } if (G.v) mallas.push(G.malla(mat)); }
  // farallones: misma roca en anillo, con la cima redondeada
  FARALLONES.forEach(([fx, fz, R0, H0], f) => {
    const G = new Trozo(), N = hi ? 72 : 40, R = hi ? 30 : 16, rej = [];
    for (let c = 0; c < N; c++) {
      const a = -c / N * 6.28319, ca = Math.cos(a), sa = Math.sin(a), rr = R0 * (1 + 0.28 * noise2(ca * 1.7 + fx, sa * 1.7, 91)), H = H0 * (0.92 + 0.2 * noise2(ca * 1.2 + f * 5, sa * 1.2, 92)), fila = [];
      for (let j = 0; j <= R; j++) { const v = j / R, y = lerp(MAR - 8, MAR + H, v), t = clamp((y - MAR) / H), rad = rr * (t <= 0 ? 1 + 0.05 * (MAR - y) : Math.pow(Math.max(0, 1 - Math.pow(t, 1.9)), 0.42) * (1 - 0.18 * t)), q = roca(c / N * 6.283 * R0, y, H, f + 1); const d = Math.max(0.2, rad + q.o * Math.min(1, rad / 9)); const wob = 0.12 * R0 * t; fila.push([fx + ca * d + wob * Math.sin(f * 2 + 1), y + (j === R ? 0 : 0), fz + sa * d + wob * Math.cos(f * 3), q.ao * lerp(0.75, 1, sstep(MAR, MAR + 6, y))]); }
      rej.push(fila);
    }
    G.rejilla(rej, true);
    for (let k = 0; k < 34; k++) { const a = r() * 6.28, R1 = 0.7 + 3.4 * r() * r(), d = R0 * 1.12 + r() * 11, x = fx + Math.cos(a) * d, z = fz + Math.sin(a) * d; G.bloque(x, MAR - 0.6 + R1 * 0.2, z, R1, r, R1 > 1.6); bloques.push([x, z, R1, MAR + R1 * 0.7]); }
    mallas.push(G.malla(mat));
  });
  for (const m of mallas) scene.add(m);
  // fondo para la profundidad del agua: terreno, farallones y bloques
  const C = 8, gr = new Map(); for (const b of bloques) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = (Math.floor(b[0] / C) + i) * 100003 + Math.floor(b[1] / C) + j; let l = gr.get(k); if (!l) gr.set(k, l = []); l.push(b); }
  const fondo = (x, z) => { let y = Math.max(Y(x, z), MR.farallon(x, z)); if (y < MAR - 0.35 && MR.sd(x, z) > 0) y = MAR - 0.35; const l = gr.get(Math.floor(x / C) * 100003 + Math.floor(z / C)); if (l) for (const b of l) { const d = Math.hypot(b[0] - x, b[1] - z) / b[2]; if (d < 1.5) y = Math.max(y, b[3] - 1.5 * d * d * b[2]); } return y; };
  const v = new THREE.Vector3(); return {
    mallas, fondo, repisas, tris: mallas.reduce((s, m) => s + m.geometry.index.count / 3, 0),
    update(cam, zoom) { for (const m of mallas) { const b = m.geometry.boundingSphere, d = (v.copy(b.center).distanceTo(cam.position) - b.radius) / zoom, l = m.userData.l, w = d > (l ? 300 : 360) ? 1 : 0; if (w !== l) { m.userData.l = w; m.geometry.setIndex(m.userData.i[w]); } } },
  };
}
