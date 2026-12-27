// Acumulador de geometría de la ciudad: cada vértice lleva color, capa de superficie (surf.js), ranura de paleta y tipo.
// Todo lo construido (módulos de fachada, cubiertas, mobiliario, monumentos) comparte así un solo material.
import * as THREE from 'three';

export const SLOT = { none: 0, wall: 1, trim: 2, acc: 3 };
export const KIND = { solid: 0, glass: 1, glow: 2, leaf: 3, led: 4 };
export const LAYER = {};                               // nombre -> índice (lo rellena surf.js)

const lin = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const cache = new Map();
// (p: dibujo de la tira de LED, con k: 'led')
// material de un trozo: color (hex o blanco), l: capa, s: ranura de paleta, k: tipo, r: rugosidad, m: metal
export function M(c = '#ffffff', o = {}) {
  const key = c + JSON.stringify(o); let m = cache.get(key); if (m) return m;
  const L = lin(c); m = { c: L.map((x) => Math.round(Math.sqrt(x) * 255)), l: o.p ?? (o.l == null ? 255 : LAYER[o.l]), sk: SLOT[o.s || 'none'] + 8 * KIND[o.k || 'solid'], r: Math.round((o.r ?? 0.8) * 255), m: Math.round((o.m ?? 0) * 255) };
  if (o.l != null && m.l == null) throw new Error('capa ' + o.l);
  cache.set(key, m); return m;
}

export class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.i = []; this.v = 0; this.inst = null; this.a = []; this.mt = M(); this.X = null; this.ao = 255; }
  use(m) { this.mt = m; return this; }
  // transformación de lo que se añada: posición, giro en Y, escala
  at(x = 0, y = 0, z = 0, yaw = 0, s = 1) { this.X = [x, y, z, Math.cos(yaw), Math.sin(yaw), s]; return this; }
  reset() { this.X = null; return this; }
  pal(row, seed = 0, a = 0, b = 0) { this.inst = [row, seed, a, b]; return this; }
  vert(x, y, z, nx, ny, nz) {
    const T = this.X;
    if (T) { const [X, Y, Z, c, s, k] = T; const x1 = x * k, z1 = z * k; x = X + x1 * c + z1 * s; z = Z - x1 * s + z1 * c; y = Y + y * k; const a = nx * c + nz * s; nz = -nx * s + nz * c; nx = a; }
    this.p.push(x, y, z); this.n.push(nx, ny, nz); const m = this.mt;
    this.c.push(m.c[0], m.c[1], m.c[2], this.ao); this.m.push(m.l, m.sk, m.r, m.m);
    if (this.inst) this.a.push(...this.inst);
    return this.v++;
  }
  // polígono plano convexo (abanico), normal por el sentido antihorario
  poly(pts, nrm = null) {
    let n = nrm;
    if (!n) {
      let x = 0, y = 0, z = 0; const L = pts.length;
      for (let k = 0; k < L; k++) { const a = pts[k], b = pts[(k + 1) % L]; x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]); }
      const l = Math.hypot(x, y, z) || 1; n = [x / l, y / l, z / l];
    }
    const b = this.v; for (const q of pts) this.vert(q[0], q[1], q[2], n[0], n[1], n[2]);
    for (let k = 1; k < pts.length - 1; k++) this.i.push(b, b + k, b + k + 1);
    return this;
  }
  quad(a, b, c, d, n) { return this.poly([a, b, c, d], n); }
  // cuadrilátero con normales por vértice (superficies curvas)
  quadN(a, b, c, d, na, nb, nc, nd) { const k = this.v; this.vert(...a, ...na); this.vert(...b, ...nb); this.vert(...c, ...nc); this.vert(...d, ...nd); this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); return this; }
  // caja entre dos esquinas; faces: letras de las caras que se ponen (F delante +z, B detrás, L −x, R +x, U arriba, D abajo)
  box(x0, y0, z0, x1, y1, z1, faces = 'FBLRUD') {
    for (const f of faces) {
      if (f === 'F') this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
      else if (f === 'B') this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]);
      else if (f === 'L') this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]);
      else if (f === 'R') this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]);
      else if (f === 'U') this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]);
      else if (f === 'D') this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]);
    }
    return this;
  }
  cbox(x, y, z, w, h, d, faces) { return this.box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, faces); }
  // perfil [z, y] extruido a lo largo de x (cornisas, impostas): de abajo arriba, cara hacia +z
  profile(pts, x0, x1, caps = false) {
    for (let k = 0; k < pts.length - 1; k++) { const [za, ya] = pts[k], [zb, yb] = pts[k + 1]; this.quad([x0, ya, za], [x1, ya, za], [x1, yb, zb], [x0, yb, zb]); }
    if (caps) { this.poly(pts.map(([z, y]) => [x1, y, z])); this.poly(pts.map(([z, y]) => [x0, y, z]).reverse()); }
    return this;
  }
  // tronco de cono vertical
  cyl(x, y0, z, r0, y1, r1, n = 8, top = true) {
    const sl = (r0 - r1) / (y1 - y0 || 1e-6), l = Math.hypot(1, sl);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.2832, b = ((k + 1) / n) * 6.2832, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      const na = [ca / l, sl / l, sa / l], nb = [cb / l, sl / l, sb / l];
      this.quadN([x + cb * r0, y0, z + sb * r0], [x + ca * r0, y0, z + sa * r0], [x + ca * r1, y1, z + sa * r1], [x + cb * r1, y1, z + sb * r1], nb, na, na, nb);
    }
    if (top && r1 > 0.001) { const q = []; for (let k = n - 1; k >= 0; k--) { const a = (k / n) * 6.2832; q.push([x + Math.cos(a) * r1, y1, z + Math.sin(a) * r1]); } this.poly(q, [0, 1, 0]); }
    return this;
  }
  // barra de sección cuadrada (o de n lados) entre dos puntos
  bar(a, b, r = 0.05, n = 4, r2 = r) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d) || 1, t = d.map((x) => x / L);
    const up = Math.abs(t[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0];
    let u = [t[1] * up[2] - t[2] * up[1], t[2] * up[0] - t[0] * up[2], t[0] * up[1] - t[1] * up[0]]; const lu = Math.hypot(...u); u = u.map((x) => x / lu);
    const w = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]];
    const ring = (k) => { const g = (k / n) * 6.2832 + (n === 4 ? 0.7854 : 0), c = Math.cos(g), s = Math.sin(g); return [u[0] * c + w[0] * s, u[1] * c + w[1] * s, u[2] * c + w[2] * s]; };
    for (let k = 0; k < n; k++) {
      const p = ring(k), q = ring(k + 1), P = (o, v, rr) => [o[0] + v[0] * rr, o[1] + v[1] * rr, o[2] + v[2] * rr];
      if (n > 4) this.quadN(P(a, p, r), P(a, q, r), P(b, q, r2), P(b, p, r2), p, q, q, p); else this.quad(P(a, p, r), P(a, q, r), P(b, q, r2), P(b, p, r2));
    }
    return this;
  }
  // superficie de revolución: perfil [r, y] de abajo arriba
  lathe(x, z, pts, n = 12) { for (let k = 0; k < pts.length - 1; k++) this.cyl(x, pts[k][1], z, pts[k][0], pts[k + 1][1] + (pts[k + 1][1] === pts[k][1] ? 1e-4 : 0), pts[k + 1][0], n, false); return this; }
  // pared z = z0 con huecos (contornos [[x,y]…] antihorarios), con el derrame hasta z0 − depth
  wall(x0, y0, x1, y1, holes, depth, reveal = null, z0 = 0) {
    const C = [new THREE.Vector2(x0, y0), new THREE.Vector2(x1, y0), new THREE.Vector2(x1, y1), new THREE.Vector2(x0, y1)];
    const H = holes.map((h) => h.map(([x, y]) => new THREE.Vector2(x, y)).reverse());
    const tr = THREE.ShapeUtils.triangulateShape(C, H), all = C.concat(...H), b = this.v;
    for (const p of all) this.vert(p.x, p.y, z0, 0, 0, 1);
    for (const [i, j, k] of tr) { const A = all[i], B = all[j], D = all[k]; if ((B.x - A.x) * (D.y - A.y) - (B.y - A.y) * (D.x - A.x) > 0) this.i.push(b + i, b + j, b + k); else this.i.push(b + i, b + k, b + j); }
    const keep = this.mt; if (reveal) this.mt = reveal;
    for (const h of holes) for (let k = 0; k < h.length; k++) { const [ax, ay] = h[k], [bx, by] = h[(k + 1) % h.length]; this.quad([ax, ay, z0], [bx, by, z0], [bx, by, z0 - depth], [ax, ay, z0 - depth]); }
    this.mt = keep; return this;
  }
  // polígono en un plano z (contorno antihorario, puede ser cóncavo)
  face(pts, z) {
    const V = pts.map(([x, y]) => new THREE.Vector2(x, y)), tr = THREE.ShapeUtils.triangulateShape(V, []), b = this.v;
    for (const p of V) this.vert(p.x, p.y, z, 0, 0, 1); for (const [i, j, k] of tr) this.i.push(b + i, b + j, b + k); return this;
  }
  // añade otra geometría con la transformación actual
  add(g) {
    const b = this.v, keep = this.mt, ka = this.ao;
    for (let k = 0; k < g.v; k++) {
      this.mt = { c: [g.c[k * 4], g.c[k * 4 + 1], g.c[k * 4 + 2]], l: g.m[k * 4], sk: g.m[k * 4 + 1], r: g.m[k * 4 + 2], m: g.m[k * 4 + 3] }; this.ao = g.c[k * 4 + 3];
      this.vert(g.p[k * 3], g.p[k * 3 + 1], g.p[k * 3 + 2], g.n[k * 3], g.n[k * 3 + 1], g.n[k * 3 + 2]);
    }
    for (const i of g.i) this.i.push(b + i); this.mt = keep; this.ao = ka; return this;
  }
  // piel entre anillos de puntos (carrocerías, cascos): normales suaves salvo en aristas de más de `crease` grados
  loft(R, { closed = true, crease = 38, mats = null, capA = false, capB = false } = {}) {
    const n = R.length, m = R[0].length, mm = closed ? m : m - 1, F = [], cs = Math.cos(crease * Math.PI / 180);
    const nrm = (a, b, c, d) => { const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]], x = u[1] * v[2] - u[2] * v[1], y = u[2] * v[0] - u[0] * v[2], z = u[0] * v[1] - u[1] * v[0], l = Math.hypot(x, y, z); return l > 1e-9 ? [x / l, y / l, z / l] : null; };
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < mm; j++) F.push(nrm(R[i][j], R[i][(j + 1) % m], R[i + 1][(j + 1) % m], R[i + 1][j]));
    const f = (i, j) => (i < 0 || i >= n - 1 ? null : closed ? F[i * mm + ((j % m) + m) % m] : j < 0 || j >= mm ? null : F[i * mm + j]);
    const at = (i, j, N) => { let x = 0, y = 0, z = 0; for (const [a, b] of [[i - 1, j - 1], [i - 1, j], [i, j - 1], [i, j]]) { const q = f(a, b); if (q && q[0] * N[0] + q[1] * N[1] + q[2] * N[2] > cs) { x += q[0]; y += q[1]; z += q[2]; } } const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < mm; j++) { const N = f(i, j); if (!N) continue; if (mats) { const q = mats(i, j); if (!q) continue; this.mt = q; } this.quadN(R[i][j], R[i][(j + 1) % m], R[i + 1][(j + 1) % m], R[i + 1][j], at(i, j, N), at(i, j + 1, N), at(i + 1, j + 1, N), at(i + 1, j, N)); }
    if (capA) this.poly(R[0].slice().reverse()); if (capB) this.poly(R[n - 1]); return this;
  }
  // hoja recortada (material hoja): cuadrado de lado a×b centrado en c con ejes u, v; tile: dibujo del atlas; N: normal suave
  card(c, u, v, a, b, tile, N) {
    const k = this.v, m0 = this.mt; for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { this.mt = { ...m0, l: s > 0 ? 255 : 0, m: t > 0 ? 255 : 0, r: tile, sk: (m0.sk & 7) + 8 * KIND.leaf }; this.vert(c[0] + u[0] * s * a / 2 + v[0] * t * b / 2, c[1] + u[1] * s * a / 2 + v[1] * t * b / 2, c[2] + u[2] * s * a / 2 + v[2] * t * b / 2, ...N); }
    this.mt = m0; this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); return this;
  }
  // al construir se sueltan las listas: una ciudad entera en números sueltos de JS ocupa más de medio giga
  build() {
    if (this.done) return this.done; const g = this.done = new THREE.BufferGeometry(), n8 = new Int8Array(this.v * 4);
    for (let k = 0; k < this.v; k++) for (let j = 0; j < 3; j++) n8[k * 4 + j] = Math.round(this.n[k * 3 + j] * 127);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(n8, 4, true));
    g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(this.c), 4, true));
    g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(this.m), 4));
    if (this.a.length) g.setAttribute('aInst', new THREE.BufferAttribute(new Float32Array(this.a), 4));
    g.setIndex(this.v > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1));
    this.tri = this.i.length / 3; this.p = this.n = this.c = this.m = this.a = this.i = null; return g;
  }
}

// ---- contornos de huecos (antihorarios vistos de frente)
export const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
// arco de medio punto (k = 1), rebajado (k < 1) o apuntado (pt > 0)
export const arch = (x0, y0, x1, y1, k = 1, n = 8, pt = 0) => {
  const r = (x1 - x0) / 2, cx = (x0 + x1) / 2, h = r * k, ys = y1 - h, q = [[x0, y0], [x1, y0]];
  for (let j = 0; j <= n; j++) {
    const a = (j / n) * Math.PI;
    if (pt) { const t = Math.abs(1 - (2 * j) / n), sg = j < n / 2 ? 1 : j > n / 2 ? -1 : 0; q.push([cx + sg * r * Math.pow(t, 0.62), ys + h * (1 - Math.pow(t, 1.7))]); } else q.push([cx + Math.cos(a) * r, ys + Math.sin(a) * h]);
  }
  return q;
};
export const inset = (pts, d) => {   // mete el contorno d metros hacia dentro (contornos convexos)
  const n = pts.length, out = [];
  for (let k = 0; k < n; k++) {
    const a = pts[(k + n - 1) % n], b = pts[k], c = pts[(k + 1) % n];
    const e1 = [b[0] - a[0], b[1] - a[1]], e2 = [c[0] - b[0], c[1] - b[1]], l1 = Math.hypot(...e1) || 1, l2 = Math.hypot(...e2) || 1;
    const n1 = [-e1[1] / l1, e1[0] / l1], n2 = [-e2[1] / l2, e2[0] / l2]; let m = [n1[0] + n2[0], n1[1] + n2[1]]; const s = 1 + n1[0] * n2[0] + n1[1] * n2[1];
    out.push([b[0] + (m[0] / s) * d, b[1] + (m[1] / s) * d]);
  }
  return out;
};
export { lin };
