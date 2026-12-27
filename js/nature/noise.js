// Ruido determinista y utilidades numéricas de los mapas naturales (sin three.js: también lo usan las herramientas de node)
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const hash1 = (x) => { const s = Math.sin(x * 127.1) * 43758.5453; return s - Math.floor(s); };
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const GX = new Float32Array(256), GZ = new Float32Array(256);
for (let i = 0; i < 256; i++) { const a = (i / 256) * 6.2831853; GX[i] = Math.cos(a); GZ[i] = Math.sin(a); }
const h2i = (ix, iz, s) => { let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 24) & 255; };
// ruido de gradiente 2D, ~[-1, 1]
export function noise2(x, z, seed = 0) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, fx1 = fx - 1, fz1 = fz - 1;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), w = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const k00 = h2i(ix, iz, seed), k10 = h2i(ix + 1, iz, seed), k01 = h2i(ix, iz + 1, seed), k11 = h2i(ix + 1, iz + 1, seed);
  const a = GX[k00] * fx + GZ[k00] * fz, b = GX[k10] * fx1 + GZ[k10] * fz;
  const c = GX[k01] * fx + GZ[k01] * fz1, d = GX[k11] * fx1 + GZ[k11] * fz1;
  return (a + (b - a) * u + (c - a + (a - b - c + d) * u) * w) * 1.5;
}
export function fbm(x, z, oct = 5, seed = 0, gain = 0.5, lac = 2.03) { let s = 0, a = 1, n = 0; for (let o = 0; o < oct; o++) { s += a * noise2(x, z, seed + o * 17); n += a; a *= gain; const t = x * lac * 0.8 - z * lac * 0.6; z = x * lac * 0.6 + z * lac * 0.8; x = t; } return s / n; }
export function ridged(x, z, oct = 5, seed = 0, gain = 0.5, lac = 2.03) { let s = 0, a = 1, n = 0, w = 1; for (let o = 0; o < oct; o++) { let v = 1 - Math.abs(noise2(x, z, seed + o * 31)); v *= v; s += a * v * w; n += a; w = clamp(v * 1.6); a *= gain; const t = x * lac * 0.8 - z * lac * 0.6; z = x * lac * 0.6 + z * lac * 0.8; x = t; } return s / n; }
// distancia con signo aproximada a una polilínea: { d, t (0..1 a lo largo), side }
export function polyDist(P, x, z) {
  let best = 1e18, bt = 0, side = 1, acc = 0, tot = 0; const L = []; for (let i = 1; i < P.length; i++) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); L.push(l); tot += l; }
  for (let i = 1; i < P.length; i++) {
    const ax = P[i - 1][0], az = P[i - 1][1], dx = P[i][0] - ax, dz = P[i][1] - az, u = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    const ex = x - ax - dx * u, ez = z - az - dz * u, d = ex * ex + ez * ez;
    if (d < best) { best = d; bt = (acc + u * L[i - 1]) / tot; side = dx * ez - dz * ex >= 0 ? 1 : -1; } acc += L[i - 1];
  }
  return { d: Math.sqrt(best), t: bt, side };
}
// interpolación lineal por tramos sobre pares [t, valor]
export function curve(P, t) { if (t <= P[0][0]) return P[0][1]; for (let i = 1; i < P.length; i++) if (t <= P[i][0]) { const f = (t - P[i - 1][0]) / (P[i][0] - P[i - 1][0]); return P[i - 1][1] + (P[i][1] - P[i - 1][1]) * f * f * (3 - 2 * f); } return P[P.length - 1][1]; }
