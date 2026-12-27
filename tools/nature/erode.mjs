// Erosión de mapas de altura: fluvial (potencia de corriente implícita, Braun-Willett), térmica y suavizado de fondos.
// Rejilla cuadrada n×n con celda c (m). h: Float32Array. Todo determinista.
export class Heap { constructor(n) { this.k = new Float32Array(n); this.v = new Int32Array(n); this.n = 0; }
  push(k, v) { let i = this.n++; while (i) { const p = (i - 1) >> 1; if (this.k[p] <= k) break; this.k[i] = this.k[p]; this.v[i] = this.v[p]; i = p; } this.k[i] = k; this.v[i] = v; }
  pop() { const r = this.v[0], k = this.k[--this.n], v = this.v[this.n]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= this.n) break; if (c + 1 < this.n && this.k[c + 1] < this.k[c]) c++; if (this.k[c] >= k) break; this.k[i] = this.k[c]; this.v[i] = this.v[c]; i = c; } this.k[i] = k; this.v[i] = v; return r; } }
// rellena depresiones y devuelve orden (aguas abajo primero) y receptor de cada celda. fixed: 1 = nivel de base
// (el azar en el receptor evita que valles y crestas sigan los ejes de la rejilla)
let sd = 12345; const rnd = () => { sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0; return sd / 4294967296; };
export function flood(h, n, fixed) {
  const N = n * n, f = new Float32Array(N), rec = new Int32Array(N).fill(-1), order = new Int32Array(N), seen = new Uint8Array(N), H = new Heap(N); let q = 0;
  for (let i = 0; i < N; i++) { const x = i % n, z = (i / n) | 0; if (fixed[i] || !x || !z || x === n - 1 || z === n - 1) { f[i] = h[i]; seen[i] = 1; rec[i] = i; H.push(h[i], i); } }
  const D = [1, -1, n, -n, n + 1, n - 1, -n + 1, -n - 1];
  while (H.n) { const i = H.pop(); order[q++] = i; const x = i % n, z = (i / n) | 0; if (!x || !z || x === n - 1 || z === n - 1) { // borde: solo hacia dentro
      for (const d of D) { const j = i + d; if (j < 0 || j >= N || seen[j] || Math.abs((j % n) - x) > 1) continue; seen[j] = 1; rec[j] = i; f[j] = Math.max(h[j], f[i] + 1e-3); H.push(f[j], j); } continue; }
    for (const d of D) { const j = i + d; if (seen[j]) continue; seen[j] = 1; rec[j] = i; f[j] = Math.max(h[j], f[i] + 1e-3); H.push(f[j], j); } }
  // receptor = vecino más empinado sobre la superficie rellenada
  for (let i = 0; i < N; i++) { if (rec[i] === i) continue; const x = i % n, z = (i / n) | 0; if (!x || !z || x === n - 1 || z === n - 1) continue; let b = 0, bj = rec[i]; for (let k = 0; k < 8; k++) { const j = i + D[k], s = (f[i] - f[j]) * (k < 4 ? 1 : 0.70711) * (0.55 + 0.9 * rnd()); if (s > b) { b = s; bj = j; } } rec[i] = bj; }
  return { f, rec, order };
}
export function area(rec, order, c) { const A = new Float32Array(rec.length).fill(c * c); for (let q = order.length - 1; q >= 0; q--) { const i = order[q]; if (rec[i] !== i) A[rec[i]] += A[i]; } return A; }
// it pasos de incisión: K erosionabilidad (número o mapa), m exponente; U: Float32Array de levantamiento por paso (o null)
export function fluvial(h, n, c, { it = 20, K = 0.02, m = 0.45, U = null, fixed = new Uint8Array(n * n), mask = null, talus = 1.2, diff = 0 } = {}) {
  let A; for (let t = 0; t < it; t++) {
    if (U) for (let i = 0; i < h.length; i++) if (!fixed[i]) h[i] += U[i];
    const { f, rec, order } = flood(h, n, fixed); A = area(rec, order, c);
    for (let q = 0; q < order.length; q++) { const i = order[q], r = rec[i]; if (r === i) continue; const dx = (Math.abs(i - r) === 1 || Math.abs(i - r) === n) ? c : c * 1.41421, k = K * (mask ? mask[i] : 1) * Math.pow(A[i], m) / dx; const nh = (h[i] + k * h[r]) / (1 + k); if (nh < h[i]) h[i] = nh; }
    thermal(h, n, c, talus, 2, fixed); if (diff) smooth(h, n, diff);
  }
  return A;
}
// desprendimientos: el material por encima de la pendiente talus baja; dep acumula lo depositado (pedreras)
export function thermal(h, n, c, talus, it = 10, fixed = null, dep = null) {
  const D = [1, -1, n, -n, n + 1, n - 1, -n + 1, -n - 1], dh = new Float32Array(h.length), T1 = talus * c, T2 = T1 * 1.41421;
  for (let t = 0; t < it; t++) { dh.fill(0);
    for (let z = 1; z < n - 1; z++) for (let x = 1; x < n - 1; x++) { const i = z * n + x; let tot = 0, mx = 0; for (let k = 0; k < 8; k++) { const e = h[i] - h[i + D[k]] - (k < 4 ? T1 : T2); if (e > 0) { tot += e; if (e > mx) mx = e; } }
      if (mx <= 0 || (fixed && fixed[i])) continue; const mv = mx * 0.45; dh[i] -= mv; for (let k = 0; k < 8; k++) { const e = h[i] - h[i + D[k]] - (k < 4 ? T1 : T2); if (e > 0) { const q = mv * e / tot; dh[i + D[k]] += q; if (dep) dep[i + D[k]] += q; } } }
    for (let i = 0; i < h.length; i++) if (!fixed || !fixed[i]) h[i] += dh[i]; }
}
export function smooth(h, n, k = 0.2, it = 1, w = null) { const o = new Float32Array(h.length); for (let t = 0; t < it; t++) { o.set(h); for (let z = 1; z < n - 1; z++) for (let x = 1; x < n - 1; x++) { const i = z * n + x; h[i] += (w ? w[i] : 1) * k * ((o[i - 1] + o[i + 1] + o[i - n] + o[i + n]) * 0.25 - o[i]); } } }
export function resample(h, n, n2, x0 = 0, z0 = 0, sc = (n - 1) / (n2 - 1)) { const o = new Float32Array(n2 * n2), cub = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); const at = (x, z) => h[Math.min(n - 1, Math.max(0, z)) * n + Math.min(n - 1, Math.max(0, x))];
  for (let z = 0; z < n2; z++) for (let x = 0; x < n2; x++) { const u = x0 + x * sc, w = z0 + z * sc, iu = Math.floor(u), iw = Math.floor(w), fu = u - iu, fw = w - iw, r = []; for (let k = -1; k < 3; k++) r.push(cub(at(iu - 1, iw + k), at(iu, iw + k), at(iu + 1, iw + k), at(iu + 2, iw + k), fu)); o[z * n2 + x] = cub(r[0], r[1], r[2], r[3], fw); } return o; }

export function bicubic(H, n, u, w) { const cub = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); const iu = Math.min(n - 3, Math.max(1, Math.floor(u))), iw = Math.min(n - 3, Math.max(1, Math.floor(w))), fu = u - iu, fw = w - iw, r = (k) => { const o = (iw + k) * n + iu; return cub(H[o - 1], H[o], H[o + 1], H[o + 2], fu); }; return cub(r(-1), r(0), r(1), r(2), fw); }
// paredes de roca con bancos: en lo empinado, la altura se escalona siguiendo los estratos (con buzamiento) y se rompe con aristas
export function strata(h, n, cell, X, Z, { P = [44, 15], amp = 0.85, s0 = 0.55, s1 = 1.0, rough = 16, scale = 110, dip = [0.05, -0.03], mask = null }, { noise2, fbm, ridged, sstep }) {
  const o = h.slice();
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const k = j * n + i, s = Math.hypot(o[k + 1] - o[k - 1], o[k + n] - o[k - n]) / (2 * cell), w = sstep(s0, s1, s) * (mask ? mask[k] : 1); if (w <= 0) continue; const x = X(i), z = Z(j);
    let y = o[k] + w * rough * (ridged(x / scale, z / scale, 4, 61) - 0.55) * 1.6; const b = 26 * fbm(x / 420, z / 420, 3, 62) + dip[0] * x + dip[1] * z;
    for (let q = 0; q < P.length; q++) { const p = P[q], t = (y + b) / p, f = Math.floor(t), r = t - f, v = 0.5 + 0.5 * noise2(x / 160 + q * 9, z / 160 + f * 0.7, 63 + q); y += w * amp * v * p * (sstep(0.32, 0.72, r) - r); }
    h[k] = y;
  }
}
