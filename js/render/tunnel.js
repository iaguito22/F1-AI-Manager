// Luz de los túneles. bakeTunnel(T, { t0, t1, RH, row, step, lamp: [largo, ancho], phase, color, power, half }) antes de world.bake():
// cualquier material estándar que esté dentro deja de ver el cielo y recibe la de las lámparas; en los coches se ven correr.
import * as THREE from 'three';
import { TUNNEL, setTunnel } from './chunks.js';

let cpu = null;
export const tunnelInfo = () => cpu;
/** ¿Está dentro del túnel el punto (x, z)? Devuelve [d, metros hasta la boca más cercana, rumbo] o null. */
export function inTunnel(x, z) {
  if (!cpu) return null; const { x0, z0, w, h, nx, nz, f } = cpu, i = Math.floor((x - x0) / w * nx), j = Math.floor((z - z0) / h * nz); if (i < 0 || j < 0 || i >= nx || j >= nz) return null;
  const o = (j * nx + i) * 3, e = f[o]; return e > 0 ? [f[o + 1], e, f[o + 2]] : null;
}
export function bakeTunnel(T, { t0, t1, RH = 7.2, row = 2.9, step = 4.5, lamp = [2.8, 0.5], phase = 0, color = 0xffefd8, power = 4.4, half = null }) {
  const L = T.ahead(t0, t1), S = []; for (let s = -6; s <= L + 6; s += 1) { const i = T.idx(T.wrap(t0 + s)); S.push([T.x[i], T.z[i], T.tx[i], T.tz[i], T.y[i], i]); }
  let a0 = Math.atan2(S[0][2], S[0][3]); for (const p of S) { let a = Math.atan2(p[2], p[3]); while (a - a0 > Math.PI) a -= 2 * Math.PI; while (a - a0 < -Math.PI) a += 2 * Math.PI; p.push(a); a0 = a; }
  const xs = S.map((p) => p[0]), zs = S.map((p) => p[1]), pad = 26, x0 = Math.min(...xs) - pad, z0 = Math.min(...zs) - pad, w = Math.max(...xs) + pad - x0, h = Math.max(...zs) + pad - z0, nx = Math.min(512, Math.ceil(w)), nz = Math.min(512, Math.ceil(h));
  const f = new Float32Array(nx * nz * 3), px = new Uint16Array(nx * nz * 4), H = THREE.DataUtils.toHalfFloat, i0 = S[0][5];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + (i + 0.5) * w / nx, z = z0 + (j + 0.5) * h / nz, o = (j * nx + i) * 4; let b = -1, bd = 1e9;
    for (let k = 0; k < S.length; k += 9) { const d = (S[k][0] - x) ** 2 + (S[k][1] - z) ** 2; if (d < bd) { bd = d; b = k; } }
    if (bd > 1200) { px[o] = H(20000); continue; }
    for (let k = Math.max(0, b - 9), e = Math.min(S.length - 1, b + 9); k <= e; k++) { const d = (S[k][0] - x) ** 2 + (S[k][1] - z) ** 2; if (d < bd) { bd = d; b = k; } }
    const p = S[b], dx = x - p[0], dz = z - p[1], s = T.ahead(i0 * T.ds, p[5] * T.ds) - 6 + dx * p[2] + dz * p[3];
    px[o] = H(s - L / 2); px[o + 1] = H(dx * p[3] - dz * p[2]); px[o + 2] = H(p[6]); px[o + 3] = H(p[4] + RH);
    const q = (j * nx + i) * 3, d = dx * p[3] - dz * p[2]; f[q] = Math.abs(d) < 14 ? Math.min(s, L - s) : 0; f[q + 1] = d; f[q + 2] = p[6];
  }
  cpu = { x0, z0, w, h, nx, nz, f, row, RH };
  const t = new THREE.DataTexture(px, nx, nz, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; t.clone = () => t;
  const c = new THREE.Color(color).multiplyScalar(power); setTunnel(); TUNNEL.tTn.value = t;
  TUNNEL.uTn.value.set([x0, z0, 1 / w, 1 / h, L, RH, row, step, c.r, c.g, c.b, half ?? T.hwAt(t0) + 2, lamp[0] / 2, lamp[1] / 2, L / 2 - phase + step / 2, 0]);
}
