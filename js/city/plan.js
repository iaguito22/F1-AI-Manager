// Planta de una ciudad: línea de costa, ocupación del suelo en una rejilla y reparto en barrios, manzanas y solares.
import { between } from '../track.js';

export const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export const noise2 = (() => { const h = (i, j) => { let k = Math.imul(i, 374761393) + Math.imul(j, 668265263); k = Math.imul(k ^ (k >>> 13), 1274126177); return ((k ^ (k >>> 16)) >>> 0) / 4294967296; }; return (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, w = z - j, a = u * u * (3 - 2 * u), b = w * w * (3 - 2 * w); return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b; }; })();
export const fbm = (x, z, o = 4) => { let s = 0, a = 0.5, t = 0; for (let k = 0; k < o; k++) { s += a * noise2(x, z); t += a; x = x * 2.03 + 17.1; z = z * 2.03 + 9.7; a *= 0.5; } return s / t; };

// distancia con signo a un polígono (+ dentro)
export function polySD(P) {
  const E = P.map((a, k) => [a, P[(k + 1) % P.length]]);
  return (x, z) => {
    let c = false, m = 1e18;
    for (const [a, b] of E) {
      if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
      const ex = b[0] - a[0], ez = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez))), dx = x - a[0] - ex * t, dz = z - a[1] - ez * t; m = Math.min(m, dx * dx + dz * dz);
    }
    return (c ? 1 : -1) * Math.sqrt(m);
  };
}
// altura media de la ciudad: la de la pista, muy suavizada (rejilla de 40 m)
export function cityPlane(T, x0, z0, x1, z1, C = 40) {
  const nx = Math.ceil((x1 - x0) / C) + 1, nz = Math.ceil((z1 - z0) / C) + 1, g = new Float32Array(nx * nz), S = [];
  for (let i = 0; i < T.N; i += 20) S.push([T.x[i], T.z[i], T.y[i]]);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { let w = 0, s = 0; const x = x0 + i * C, z = z0 + j * C; for (const [a, b, y] of S) { const d = (a - x) ** 2 + (b - z) ** 2, k = 1 / (d * d * 1e-6 + d + 900); w += k; s += k * y; } g[j * nx + i] = s / w; }
  return (x, z) => { const u = Math.min(nx - 1.001, Math.max(0, (x - x0) / C)), w = Math.min(nz - 1.001, Math.max(0, (z - z0) / C)), i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j, k = j * nx + i; return (g[k] * (1 - a) + g[k + 1] * a) * (1 - b) + (g[k + nx] * (1 - a) + g[k + nx + 1] * a) * b; };
}

// ocupación del suelo: rejilla de C metros
export class Occ {
  constructor(x0, z0, x1, z1, C = 3) { this.x0 = x0; this.z0 = z0; this.C = C; this.nx = Math.ceil((x1 - x0) / C); this.nz = Math.ceil((z1 - z0) / C); this.g = new Uint8Array(this.nx * this.nz); }
  at(x, z) { const i = Math.floor((x - this.x0) / this.C), j = Math.floor((z - this.z0) / this.C); return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? 255 : this.g[j * this.nx + i]; }
  each(P, fn) {                                       // celdas cuyo centro cae en un polígono convexo o cóncavo
    let a = 1e9, b = -1e9; for (const [, z] of P) { a = Math.min(a, z); b = Math.max(b, z); }
    const C = this.C, n = P.length; let hit = 0;
    for (let j = Math.max(0, Math.floor((a - this.z0) / C)); j <= Math.min(this.nz - 1, Math.floor((b - this.z0) / C)); j++) {
      const z = this.z0 + (j + 0.5) * C, X = []; for (let k = 0; k < n; k++) { const [ax, az] = P[k], [bx, bz] = P[(k + 1) % n]; if ((az > z) !== (bz > z)) X.push(ax + (bx - ax) * (z - az) / (bz - az)); }
      X.sort((p, q) => p - q); for (let k = 0; k + 1 < X.length; k += 2) for (let i = Math.max(0, Math.ceil((X[k] - this.x0) / C - 0.5)); i < Math.min(this.nx, (X[k + 1] - this.x0) / C - 0.5); i++) { hit++; if (fn(j * this.nx + i) === false) return false; }
    }
    return hit > 0;
  }
  fill(P, v = 1) { this.each(P, (k) => { this.g[k] = Math.max(this.g[k], v); }); }
  // libre: ninguna celda del polígono ocupada (y tampoco sus vértices ni los puntos medios de los lados)
  free(P) { for (let k = 0; k < P.length; k++) { const a = P[k], b = P[(k + 1) % P.length]; if (this.at(a[0], a[1]) || this.at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) return false; } return this.each(P, (k) => !this.g[k]); }
  disc(x, z, r, v = 1) { this.fill(Array.from({ length: 12 }, (_, k) => [x + Math.cos(k * 0.5236) * r, z + Math.sin(k * 0.5236) * r]), v); }
  freeDisc(x, z, r) { for (let k = 0; k < 8; k++) if (this.at(x + Math.cos(k * 0.785) * r, z + Math.sin(k * 0.785) * r)) return false; return !this.at(x, z); }
}
// ocupa la pista con sus muros, gradas, boxes y paddock (margen: acera libre detrás del muro)
export function occupyTrack(occ, T, world, margin = 1.5, pad = 158) {
  const S = 4, P = (s, d) => { const p = T.pos(T.wrap(s), d); return [p[0], p[2]]; }, pA = T.wrap(T.pit.entryA - 40), pB = T.wrap(T.pit.exitB + 40);
  const bA = T.wrap(T.pit.boxes[0].s - 80), bB = T.wrap(T.pit.boxes[10].s + 100);
  for (const side of [1, -1]) for (let s = 0; s < T.L; s += S) {
    let w0 = world.barrier(s, side), w1 = world.barrier(s + S, side); const m = margin;
    if (side < 0 && between(T, s, pA, pB)) w0 = w1 = Math.max(w0, between(T, s, bA, bB) ? pad : 42);
    for (const st of world.stands || []) if (st.side === side && between(T, s, T.wrap(st.s0 - 8), T.wrap(st.s0 + st.len + 8))) { w0 = Math.max(w0, world.barrier(s, side) + st.depth + 9); w1 = Math.max(w1, w0); }
    occ.fill([P(s, 0), P(s + S + 1, 0), P(s + S + 1, side * (w1 + m)), P(s, side * (w0 + m))], 1);
  }
  for (const o of world.screenSpots || []) occ.disc(o.x, o.z, o.r + 1);
}
