// Genera el relieve de los mapas naturales: node tools/nature/terrain.mjs mount [vista]
// Sale assets/nature/<id>.bin.gz: dos rejillas (cerca, lejos) con altura u16 y tres máscaras u8 (caudal, pedrera, hielo/agua).
// El encaje fino con la pista (taludes, cunetas, viaductos) se hace al cargar: js/nature/terrain.js
import fs from 'node:fs'; import zlib from 'node:zlib'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { buildTrack } from '../../js/track.js';
import * as E from './erode.mjs';
import { DESIGNS } from './designs.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const id = process.argv[2] || 'mount', T = buildTrack(id), t0 = Date.now(), log = (m) => console.log(((Date.now() - t0) / 1000).toFixed(1) + ' s', m);
let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < T.N; i += 10) { x0 = Math.min(x0, T.x[i]); x1 = Math.max(x1, T.x[i]); z0 = Math.min(z0, T.z[i]); z1 = Math.max(z1, T.z[i]); }
const c = [Math.round((x0 + x1) / 2), Math.round((z0 + z1) / 2)];
// cota del terreno que «pide» la pista en cada punto (media ponderada por distancia) y distancia a ella
const S = []; for (let i = 0; i < T.N; i += 12) S.push([T.x[i], T.z[i], T.y[i]]);
const track = (x, z) => { let w = 0, y = 0, b = 1e18; for (const p of S) { const d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < b) b = d; const k = 1 / (d * d + 1e4); w += k; y += k * p[2]; } return { y: y / w, d: Math.sqrt(b) }; };
const D = DESIGNS[id](T, c, track), out = { id, c, grids: [] }, bufs = [];
const run = (g, up) => { const { n, cell } = g, half = (n - 1) * cell / 2, X = (i) => c[0] - half + i * cell, Z = (j) => c[1] - half + j * cell; const r = g.make(n, cell, X, Z, up, E, log); log(g.name + ' hecho'); return { n, cell, half, ...r }; };
const far = run({ name: 'lejos', ...D.far }), upF = (x, z) => E.bicubic(far.h, far.n, (x - c[0] + far.half) / far.cell, (z - c[1] + far.half) / far.cell);
const near = run({ name: 'cerca', ...D.near }, { at: upF, far });
for (const g of [near, far]) {
  const N = g.n * g.n; let lo = 1e9, hi = -1e9; for (let i = 0; i < N; i++) { lo = Math.min(lo, g.h[i]); hi = Math.max(hi, g.h[i]); }
  // altura u16 en diferencias por fila (comprime mucho mejor), byte alto y bajo separados
  const q = new Uint8Array(N * 2); let p = 0; for (let i = 0; i < N; i++) { if (i % g.n === 0) p = 0; const v = Math.round((g.h[i] - lo) / (hi - lo) * 65535), dlt = (v - p) & 65535; p = v; q[i] = dlt >> 8; q[N + i] = dlt & 255; }
  const A = g.area || new Float32Array(N), fl = new Uint8Array(N), ta = new Uint8Array(N), ic = new Uint8Array(N);
  for (let i = 0; i < N; i++) { fl[i] = Math.max(0, Math.min(255, (Math.log2(1 + A[i] / (g.cell * g.cell)) - 2) * 18)); ta[i] = Math.min(255, (g.talus?.[i] || 0) * 40); ic[i] = Math.round(255 * Math.min(1, Math.max(0, g.ice?.[i] || 0))); }
  bufs.push(q, fl, ta, ic); out.grids.push({ n: g.n, cell: g.cell, lo, hi });
}
const head = Buffer.from(JSON.stringify(out)), len = Buffer.alloc(4); len.writeUInt32LE(head.length);
const f = path.join(ROOT, 'assets/nature', id + '.bin.gz'); fs.mkdirSync(path.dirname(f), { recursive: true });
fs.writeFileSync(f, zlib.gzipSync(Buffer.concat([len, head, ...bufs.map((b) => Buffer.from(b.buffer))]), { level: 9 })); log(f + ' ' + (fs.statSync(f).size / 1e6).toFixed(2) + ' MB');
if (process.argv[3]) for (const [nm, g] of [['cerca', near], ['lejos', far]]) { // sombreado para revisar (PPM)
  const o = Buffer.alloc(g.n * g.n * 3), { h, n, cell } = g; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), e = Math.max(0, j - 1), d = Math.min(n - 1, j + 1); const gx = (h[j * n + b] - h[j * n + a]) / ((b - a) * cell), gz = (h[d * n + i] - h[e * n + i]) / ((d - e) * cell), l = 1 / Math.hypot(gx, gz, 1), s = Math.max(0, (gx * 0.55 + gz * 0.55 + 0.63) * l) * 235 + 10; const hh = (h[k] - out.grids[g === near ? 0 : 1].lo) / (out.grids[g === near ? 0 : 1].hi - out.grids[g === near ? 0 : 1].lo); o[k * 3] = s * (0.7 + 0.3 * hh); o[k * 3 + 1] = s * (0.85 + 0.1 * hh); o[k * 3 + 2] = s * (0.7 + 0.3 * hh) + (g.ice?.[k] > 0.4 ? 60 : 0); }
  if (nm === 'cerca') for (let i = 0; i < T.N; i += 3) { const a = Math.round((T.x[i] - c[0] + g.half) / cell), b = Math.round((T.z[i] - c[1] + g.half) / cell), k = (b * n + a) * 3; if (k > 0 && k < o.length - 3) { o[k] = 255; o[k + 1] = 40; o[k + 2] = 40; } }
  fs.writeFileSync(process.argv[3] + '-' + nm + '.ppm', Buffer.concat([Buffer.from(`P6 ${n} ${n} 255\n`), o]));
}
