// «El Aéreo»: tren elevado sobre viaducto de hierro. Cruza la pista en la bajada del castillo y detrás de la plaza de la torre.
import { Geo, M } from './geo.js';

const RUTA = [[-2150, 470], [-1650, 500], [-1200, 545], [-850, 530], [-512, 500], [-270, 415], [60, 372], [440, 372], [760, 440], [965, 610], [1005, 810], [925, 1000], [830, 1130], [795, 1300], [780, 1500], [770, 1700]];
const fe = M('#2f6f68', { r: 0.5, m: 0.35 }), fe2 = M('#285d58', { r: 0.55, m: 0.35 }), st = M('#8f9599', { r: 0.35, m: 0.8 }), wd = M('#6b4d35', { l: 'wood', r: 0.9 }), con = M('#bdb5a4', { l: 'ashlar', r: 0.9 });

// trazado suavizado (Catmull-Rom) cada 6 m con la altura del tablero: 7,5 m sobre las calles, 7,6 sobre la pista, 4 % de rampa
export function trazaAereo(T, world, L) {
  const R = RUTA, P = []; let last = null;
  for (let k = 0; k < R.length - 1; k++) { const a = R[Math.max(0, k - 1)], b = R[k], c = R[k + 1], d = R[Math.min(R.length - 1, k + 2)], n = 120; for (let j = 0; j < n; j++) { const t = j / n, q = (i) => 0.5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t * t * t), p = [q(0), q(1)]; if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= 6) { P.push(p); last = p; } } }
  const need = P.map(([x, z]) => { const q = T.nearest(x, z, 3); return Math.max(x < -930 || z > 1330 ? -99 : L.G(x, z) + 7.5, q.i >= 0 && q.d < 26 ? T.y[q.i] + 7.6 : -99); }), y = need.slice();
  for (let k = 1; k < y.length; k++) y[k] = Math.max(y[k], y[k - 1] - 0.24); for (let k = y.length - 2; k >= 0; k--) y[k] = Math.max(y[k], y[k + 1] - 0.24);
  const ys = y.map((_, k) => { let s = 0, n = 0; for (let j = -9; j <= 9; j++) { s += y[Math.min(y.length - 1, Math.max(0, k + j))]; n++; } return Math.max(s / n, need[k]); });
  // en las laderas del oeste y del sur no se sigue el suelo: la montaña acaba tapando el tren (túnel)
  return P.map(([x, z], k) => { const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { x, z, y: ys[k], tx: (b[0] - a[0]) / l, tz: (b[1] - a[1]) / l }; });
}
export const pasilloAereo = (occ, V, w = 6.5) => { for (let k = 0; k < V.length - 1; k++) { const a = V[k], b = V[k + 1], q = (p, s) => [p.x - p.tz * s, p.z + p.tx * s]; const Q = [q(a, -w), q(b, -w), q(b, w), q(a, w)]; occ.fill(Q, 3); } };
export function viaducto(V, T, world, L) {
  const parts = []; let G = new Geo().pal(0, 1), acc = 0, side = 1;
  const at = (p, o, h) => [p.x - p.tz * o, p.y + h, p.z + p.tx * o];
  for (let k = 0; k < V.length - 1; k++) {
    const a = V[k], b = V[k + 1], m = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, y: (a.y + b.y) / 2, tx: a.tx, tz: a.tz };
    G.use(wd).quad(at(a, 4.1, 0), at(b, 4.1, 0), at(b, -4.1, 0), at(a, -4.1, 0)); G.use(fe2).quad(at(a, -4.1, -0.35), at(b, -4.1, -0.35), at(b, 4.1, -0.35), at(a, 4.1, -0.35));
    for (const s of [-1, 1]) {
      const o = s * 4.1; G.use(fe).bar(at(a, o, -0.15), at(b, o, -0.15), 0.26, 4).bar(at(a, o, -1.45), at(b, o, -1.45), 0.2, 4); G.use(fe2).bar(at(a, o, -1.45), at(m, o, -0.15), 0.09, 4).bar(at(m, o, -0.15), at(b, o, -1.45), 0.09, 4).bar(at(a, o, -1.45), at(a, o, 1.1), 0.09, 4);
      G.use(fe).bar(at(a, o, 1.1), at(b, o, 1.1), 0.05, 4).bar(at(a, o, 0.6), at(b, o, 0.6), 0.03, 3);
      for (const g of [-0.72, 0.72]) G.use(st).bar(at(a, s * 2 + g, 0.1), at(b, s * 2 + g, 0.1), 0.055, 4);
    }
    // apoyos cada 24 m: dos columnas de fundición con arco, fuera de la pista
    acc += Math.hypot(b.x - a.x, b.z - a.z); if (acc >= 24) {
      const ok = [-1, 1].every((s) => { const p = at(a, s * 3.4, 0), q = world.nearest(p[0], p[2], 4); return q.i < 0 || q.d > world.barrier(q.i * T.ds, 1) + 1.4 && q.d > world.barrier(q.i * T.ds, -1) + 1.4; });
      if (ok) { acc = 0; for (const s of [-1, 1]) { const p = at(a, s * 3.4, 0), g = L.G(p[0], p[2]), h = a.y - 1.6; if (h - g < 1.5) continue; G.use(con).cyl(p[0], g - 1, p[2], 0.85, g + 1.1, 0.7, 8); G.use(fe).lathe(p[0], p[2], [[0.42, g + 1.1], [0.3, g + 1.8], [0.26, h - 1.4], [0.5, h - 0.7], [0.55, h]], 10); const c = at(a, s * 1.6, -1.6); G.bar([p[0], h - 1.6, p[2]], [c[0], h, c[2]], 0.12, 5); } G.use(fe).bar(at(a, -4.3, -1.75), at(a, 4.3, -1.75), 0.3, 4); }
    }
    if (G.v > 26000) { parts.push(G); G = new Geo().pal(0, 1); }
  }
  void side; parts.push(G); return parts;
}
