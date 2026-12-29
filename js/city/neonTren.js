// Tren elevado de Bahía Neón: pasa al sur del circuito, a la altura del viaducto, y no cruza la pista en ningún punto.
import { Geo, M } from './geo.js';
import { led } from './landNoor.js';

const RUTA = [[-2600, 1080], [-1700, 960], [-1050, 850], [-520, 772], [-200, 762], [120, 764], [420, 764], [700, 776], [960, 850], [1180, 1010], [1330, 1260], [1420, 1600], [1480, 2100]];
export const ESTACION = [96, 763];
const con = M('#8b8e94', { l: 'concrete', r: 0.9 }), con2 = M('#6f737a', { l: 'concrete', r: 0.9 }), carril = M('#9aa0a6', { r: 0.35, m: 0.8 }), vid = M('#ffe2b0', { k: 'glow' });
export function trazaTren(L) {
  const R = RUTA, P = []; let last = null;
  for (let k = 0; k < R.length - 1; k++) { const a = R[Math.max(0, k - 1)], b = R[k], c = R[k + 1], d = R[Math.min(R.length - 1, k + 2)]; for (let j = 0; j < 120; j++) { const t = j / 120, q = (i) => 0.5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t * t * t), p = [q(0), q(1)]; if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= 8) { P.push(p); last = p; } } }
  const y = P.map(([x, z]) => Math.min(30, L.G(x, z) + 12.5)), ys = y.map((_, k) => { let s = 0, n = 0; for (let j = -14; j <= 14; j++) { s += y[Math.min(y.length - 1, Math.max(0, k + j))]; n++; } return s / n; });
  return P.map(([x, z], k) => { const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { x, z, y: ys[k], tx: (b[0] - a[0]) / l, tz: (b[1] - a[1]) / l }; });
}
export const pasilloTren = (occ, V, w = 8) => { for (let k = 0; k < V.length - 1; k++) { const a = V[k], b = V[k + 1], q = (p, s) => [p.x - p.tz * s, p.z + p.tx * s]; occ.fill([q(a, -w), q(b, -w), q(b, w), q(a, w)], 3); } occ.fill([[ESTACION[0] - 62, 748], [ESTACION[0] + 62, 748], [ESTACION[0] + 62, 779], [ESTACION[0] - 62, 779]], 3); };
export function viaTren(V, L, world) {
  const parts = []; let G = new Geo().pal(0, 1), acc = 0; const at = (p, o, h) => [p.x - p.tz * o, p.y + h, p.z + p.tx * o], W = 4.6, tira = led('#8a5bff', 0);
  for (let k = 0; k < V.length - 1; k++) {
    const a = V[k], b = V[k + 1], q = (o0, h0, o1, h1) => G.quad(at(a, o0, h0), at(b, o0, h0), at(b, o1, h1), at(a, o1, h1));
    G.use(con2); q(W, 0, -W, 0); G.use(con); q(W + 0.3, -1, W + 0.3, 0.95); q(W, 0.95, W, 0); q(W + 0.3, 0.95, W, 0.95); q(-W - 0.3, 0.95, -W - 0.3, -1); q(-W, 0, -W, 0.95); q(-W, 0.95, -W - 0.3, 0.95); G.use(con2); q(-W - 0.3, -1, -2, -2.1); q(-2, -2.1, 2, -2.1); q(2, -2.1, W + 0.3, -1);
    for (const s of [-1, 1]) { G.use(tira).bar(at(a, s * (W + 0.36), -0.75), at(b, s * (W + 0.36), -0.75), 0.07, 3); for (const g of [-0.75, 0.75]) G.use(carril).bar(at(a, s * 2.2 + g, 0.09), at(b, s * 2.2 + g, 0.09), 0.055, 4); }
    acc += Math.hypot(b.x - a.x, b.z - a.z); if (acc >= 30) { acc = 0; const g = L.G(a.x, a.z), yaw = Math.atan2(-a.tz, a.tx); if (a.y - g > 5) { G.at(a.x, 0, a.z, yaw); G.use(con2).box(-1.1, g - 1, -1.3, 1.1, a.y - 3.6, 1.3, 'FBLR'); G.use(con).box(-1.2, a.y - 3.6, -3.6, 1.2, a.y - 2.1, 3.6, 'FBLRD'); G.reset(); world.addOccluder(a.x, a.z, 1.2, 1.4, yaw, g, a.y); } }
    if (G.v > 26000) { parts.push(G); G = new Geo().pal(0, 1); }
  }
  // estación: andenes, marquesina y cartela de luz
  { const [x, z] = ESTACION, p = V.reduce((m, q) => (Math.hypot(q.x - x, q.z - z) < Math.hypot(m.x - x, m.z - z) ? q : m)), y = p.y; G.at(x, 0, z, 0); for (const s of [-1, 1]) { G.use(con).box(-56, y - 0.9, s > 0 ? 5 : -12, 56, y + 1.05, s > 0 ? 12 : -5); G.use(led('#ffd27a', 0)).box(-56, y + 0.9, s > 0 ? 4.92 : -5, 56, y + 1.02, s > 0 ? 5 : -4.92, 'FB'); G.use(con2); for (let u = -48; u <= 48; u += 24) { const g = L.G(x + u, z + s * 9) - 1; G.box(u - 0.7, g, s * 9 - 0.7, u + 0.7, y - 0.9, s * 9 + 0.7, 'FBLR'); } for (let u = -52; u <= 52; u += 8) G.use(carril).bar([u, y + 1, s * 10.6], [u, y + 6, s * 10.6], 0.14, 5).bar([u, y + 6, s * 10.6], [u, y + 7.2, s * 2], 0.12, 5); G.use(vid).box(-55, y + 5.55, s * 8 - 0.18, 55, y + 5.65, s * 8 + 0.18, 'D'); G.use(con).box(-56, y + 1.05, s > 0 ? 11.7 : -12, 56, y + 2.2, s > 0 ? 12 : -11.7); }
    G.use(M('#1c2430', { r: 0.3, m: 0.4 })); G.quad([-57, y + 6, 12.4], [57, y + 6, 12.4], [57, y + 7.6, 0], [-57, y + 7.6, 0]).quad([57, y + 6, -12.4], [-57, y + 6, -12.4], [-57, y + 7.6, 0], [57, y + 7.6, 0]).quad([57, y + 5.98, 12.4], [-57, y + 5.98, 12.4], [-57, y + 7.5, 0], [57, y + 7.5, 0]).quad([-57, y + 5.98, -12.4], [57, y + 5.98, -12.4], [57, y + 7.5, 0], [-57, y + 7.5, 0]); G.use(led('#27d8ff', 0)); for (const s of [-1, 1]) G.bar([-57, y + 6, s * 12.45], [57, y + 6, s * 12.45], 0.1, 4); G.reset(); world.addOccluder(x, z, 57, 12.5, 0, y - 1, y + 8); }
  parts.push(G); return parts;
}
// vagón con las ventanas encendidas; cab: con morro
export function vagon(cab) {
  const G = new Geo(), L = 17.4, w = 1.42, cl = M('#cdd3da', { r: 0.3, m: 0.4 }), osc = M('#1a2230', { r: 0.25, m: 0.3 }), x1 = cab ? L / 2 - 1.8 : L / 2, S = [[0.35, 1.5, cl], [1.5, 2.75, osc], [2.75, 3.5, cl]];
  for (const [a, b, m] of S) { G.use(m).box(-L / 2, a, -w, x1, b, w, 'FB'); G.box(-L / 2, a, -w, x1, b, w, cab ? 'L' : 'LR'); if (cab) { const k = 0.72, e = x1, f = L / 2 + (a < 1.5 ? 0.3 : a < 2.7 ? -0.25 : -0.9), f1 = L / 2 + (b < 1.6 ? 0 : b < 2.8 ? -0.7 : -1.3); G.quad([e, a, w], [f, a, w * k], [f1, b, w * k], [e, b, w]).quad([f, a, -w * k], [e, a, -w], [e, b, -w], [f1, b, -w * k]).quad([f, a, w * k], [f, a, -w * k], [f1, b, -w * k], [f1, b, w * k]); } }
  G.use(cl).quad([-L / 2, 3.5, w], [x1, 3.5, w], [x1, 3.75, 0], [-L / 2, 3.75, 0]).quad([x1, 3.5, -w], [-L / 2, 3.5, -w], [-L / 2, 3.75, 0], [x1, 3.75, 0]); if (cab) G.quad([x1, 3.5, w], [L / 2 - 1.3, 3.5, w * 0.72], [L / 2 - 1.3, 3.5, -w * 0.72], [x1, 3.5, -w]);
  G.use(vid); for (let x = -L / 2 + 0.7; x < x1 - 1.2; x += 2.05) for (const s of [-1, 1]) { const z = s * (w + 0.015), q = [[x, 1.62, z], [x + 1.6, 1.62, z], [x + 1.6, 2.62, z], [x, 2.62, z]]; G.quad(...(s > 0 ? q : q.reverse())); }
  G.use(led('#ff2f8e', 0)); for (const s of [-1, 1]) G.bar([-L / 2, 1.2, s * (w + 0.02)], [x1, 1.2, s * (w + 0.02)], 0.05, 4); if (cab) { G.use(led('#fff2d8', 0)); for (const s of [-1, 1]) G.cbox(L / 2 + 0.05, 0.9, s * 0.7, 0.3, 0.18, 0.4); } return G;
}
