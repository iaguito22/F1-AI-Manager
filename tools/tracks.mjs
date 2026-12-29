// Comprueba los circuitos: longitud, curvas, separación mínima entre tramos, rectas de DRS y zona de boxes
import { buildTrack, CIRCUITS, HALF_W } from '../js/track.js';
const DECK = 1.7, GAL_MIN = 6;   // canto del tablero de un paso elevado y altura libre mínima debajo
for (const id of Object.keys(CIRCUITS)) {
  const T = buildTrack(id);
  let minSep = 1e9, at = null, gal = 1e9, atG = null;
  for (let i = 0; i < T.N; i += 3) for (let j = 0; j < T.N; j += 3) {
    if (Math.abs(T.rel(i * T.ds, j * T.ds)) < 150) continue;
    const d = Math.hypot(T.x[i] - T.x[j], T.z[i] - T.z[j]);
    // a distinto nivel (un paso elevado) no cuenta la separación en planta: ahí lo que importa es el gálibo
    if (T.over[i] !== T.over[j]) {
      const up = T.over[i] ? i : j, lo = up === i ? j : i;
      if (d < T.barrier(up * T.ds, 1) + T.barrier(lo * T.ds, 1) + 4) { const h = T.y[up] - T.y[lo] - DECK; if (h < gal) { gal = h; atG = [lo, up]; } if (h > GAL_MIN) continue; }
    }
    if (d < minSep) { minSep = d; at = [i, j]; }
  }
  let kmax = 0; for (let i = 0; i < T.N; i++) kmax = Math.max(kmax, Math.abs(T.k[i]));
  // recta de boxes: curvatura máxima en [-560, 730]
  const K = T.meta.pitK || 1; let kp = 0; for (let s = -560 * K; s < 730 * K; s += 2) kp = Math.max(kp, Math.abs(T.k[T.idx(s)]));
  console.log(id, 'L', T.L.toFixed(0), 'curvas', T.corners.length, 'Rmin', (1 / kmax).toFixed(0), 'sep mín', minSep.toFixed(0), at?.map(q => (q * T.ds).toFixed(0)).join('/'), 'Rmin recta boxes', (1 / kp).toFixed(0),
    'DRS', T.drs.map(z => T.ahead(z.a, z.b).toFixed(0)).join('+'), 'radios', T.corners.map(c => c.radius.toFixed(0)).join(' '), ...(atG ? ['cruce', atG.map((q) => (q * T.ds).toFixed(0)).join('/'), 'gálibo', gal.toFixed(1), gal > GAL_MIN ? 'ok' : 'BAJO'] : []));
}
