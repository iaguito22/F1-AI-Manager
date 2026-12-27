// Lectura del relieve generado por tools/nature/terrain.mjs (sin three.js)
export function parseRelief(buf) {
  const dv = new DataView(buf), L = dv.getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, L))); let o = 4 + L; const grids = [];
  for (const g of head.grids) {
    const N = g.n * g.n, q = new Uint8Array(buf, o, N * 2); o += N * 2; const h = new Float32Array(N), k = (g.hi - g.lo) / 65535; let p = 0;
    for (let i = 0; i < N; i++) { if (i % g.n === 0) p = 0; p = (p + ((q[i] << 8) | q[N + i])) & 65535; h[i] = g.lo + p * k; }
    const flow = new Uint8Array(buf, o, N), talus = new Uint8Array(buf, o + N, N), ice = new Uint8Array(buf, o + 2 * N, N); o += 3 * N;
    grids.push({ ...g, half: (g.n - 1) * g.cell / 2, h, flow, talus, ice });
  }
  limar(grids[0]);
  return { id: head.id, c: head.c, near: grids[0], far: grids[1] };
}
// agujas y pozos sueltos que deja la erosión en los bordes de los cañones: nadie sobresale más de 1.5 m del tercero más alto
// de su corro (radio 2 y 3); crestas y cornisas no se tocan, porque siempre tienen vecinos a su altura
const RING = [2, 3].map((r) => { const l = []; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (Math.max(Math.abs(i), Math.abs(j)) === r) l.push([i, j]); return l; });
function limar(g) {
  const { n, h } = g, o = new Float32Array(h);
  for (const ring of RING) { const off = ring.map(([i, j]) => j * n + i); o.set(h);
    for (let j = 3; j < n - 3; j++) for (let i = 3; i < n - 3; i++) { const k = j * n + i, v = o[k], q = o[k + 3] + o[k - 3] + o[k + 3 * n] + o[k - 3 * n] - 4 * v; if (q < 8 && q > -8) continue;
      const s = q < 0 ? 1 : -1; let a = -1e9, b = -1e9, c = -1e9; for (const d of off) { const w = o[k + d] * s; if (w > a) { c = b; b = a; a = w; } else if (w > b) { c = b; b = w; } else if (w > c) c = w; } if (v * s > c + 1.5) h[k] = (c + 1.5) * s; } }
}
const cub = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
export function bicubic(H, n, u, w) {
  const iu = u < 1 ? 1 : u > n - 3 ? n - 3 : Math.floor(u), iw = w < 1 ? 1 : w > n - 3 ? n - 3 : Math.floor(w), fu = Math.min(1, Math.max(0, u - iu)), fw = Math.min(1, Math.max(0, w - iw)); let o = (iw - 1) * n + iu;
  const a = cub(H[o - 1], H[o], H[o + 1], H[o + 2], fu); o += n; const b = cub(H[o - 1], H[o], H[o + 1], H[o + 2], fu); o += n; const c = cub(H[o - 1], H[o], H[o + 1], H[o + 2], fu); o += n; const d = cub(H[o - 1], H[o], H[o + 1], H[o + 2], fu);
  return cub(a, b, c, d, fw);
}
export function bilinear(H, n, u, w) { const i = Math.min(n - 2, Math.max(0, Math.floor(u))), j = Math.min(n - 2, Math.max(0, Math.floor(w))), a = Math.min(1, Math.max(0, u - i)), b = Math.min(1, Math.max(0, w - j)), k = j * n + i; return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + n] * (1 - a) + H[k + n + 1] * a) * b; }
// altura natural (sin la pista): rejilla de cerca fundida con la de lejos en los últimos 250 m
export function reliefSampler(R) {
  const { near: a, far: b, c } = R;
  return (x, z) => {
    const dx = x - c[0], dz = z - c[1], m = a.half - Math.max(Math.abs(dx), Math.abs(dz));
    if (m <= 5) return bilinear(b.h, b.n, (dx + b.half) / b.cell, (dz + b.half) / b.cell);
    const hn = bicubic(a.h, a.n, (dx + a.half) / a.cell, (dz + a.half) / a.cell); if (m >= 250) return hn;
    const t = (m - 5) / 245, e = t * t * (3 - 2 * t); return hn * e + bilinear(b.h, b.n, (dx + b.half) / b.cell, (dz + b.half) / b.cell) * (1 - e);
  };
}
