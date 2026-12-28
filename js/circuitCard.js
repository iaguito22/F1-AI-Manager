import { buildTrack } from './track.js';
const maps = new Map();
// Se conserva el trazado en SVG, no la pista completa ni su escena 3D.
export function circuitCard(id) {
  if (maps.has(id)) return maps.get(id);
  const T = buildTrack(id);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < T.N; i += 5) {
    minX = Math.min(minX, T.x[i]); minZ = Math.min(minZ, T.z[i]);
    maxX = Math.max(maxX, T.x[i]); maxZ = Math.max(maxZ, T.z[i]);
  }
  const scale = Math.min(163 / (maxX - minX), 84 / (maxZ - minZ));
  const xy = i => [(88 + (T.x[i] - (maxX + minX) / 2) * scale).toFixed(1), (48 + (T.z[i] - (maxZ + minZ) / 2) * scale).toFixed(1)];
  let path = '';
  for (let i = 0; i < T.N; i += 8) path += (i ? 'L' : 'M') + xy(i).join(',');
  // tramo elevado (cruce a dos niveles): el que pasa por arriba, con borde
  let over = ''; if (T.meta.over) { const [a, b] = T.meta.over.map((s) => T.idx(s)); for (let i = a; i <= b; i += 8) over += (i > a ? 'L' : 'M') + xy(i).join(','); over = `<path d="${over}" style="stroke:#12151a;stroke-width:9;stroke-linecap:butt"/><path d="${over}"/>`; }
  const [x, z] = xy(0);
  const c = { turns: T.corners.map(c => xy(T.idx(c.apex))), svg: `<svg viewBox="0 0 176 96" aria-hidden="true" class="layout"><path d="${path}Z"/>${over}<circle cx="${x}" cy="${z}" r="5"/></svg>`,
    length: (T.L / 1000).toFixed(2).replace('.', ',') + ' km', corners: T.corners.length };
  maps.set(id, c);
  return c;
}
