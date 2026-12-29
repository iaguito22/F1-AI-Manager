// Plano de un circuito en SVG: node tools/neon/plano.mjs [id] [salida.svg]. El tramo elevado (meta.over), encima y en color.
import fs from 'fs';
import { buildTrack } from '../../js/track.js';
const id = process.argv[2] || 'neon', out = process.argv[3] || `shots/plano-${id}.svg`, T = buildTrack(id), P = [0, 0, 0];
let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < T.N; i++) { x0 = Math.min(x0, T.x[i]); x1 = Math.max(x1, T.x[i]); z0 = Math.min(z0, T.z[i]); z1 = Math.max(z1, T.z[i]); }
const pad = 70, W = x1 - x0 + 2 * pad, H = z1 - z0 + 2 * pad, X = (x) => (x - x0 + pad).toFixed(1), Z = (z) => (z - z0 + pad).toFixed(1);
const edge = (a, b, f) => { const l = [], r = []; for (let s = a; s <= b; s += 4) { T.pos(s, f(s, 1), P); l.push(X(P[0]) + ',' + Z(P[2])); T.pos(s, -f(s, -1), P); r.push(X(P[0]) + ',' + Z(P[2])); } return l.concat(r.reverse()).join(' '); };
const cinta = (a, b, col, st = '') => `<polygon points="${edge(a, b, (s) => T.hwAt(s))}" fill="${col}" ${st}/>`, muro = (a, b) => `<polygon points="${edge(a, b, (s, d) => T.barrier(s, d))}" fill="#26324a"/>`;
const O = T.meta.over, marks = []; for (let s = 0; s < T.L; s += 500) { T.pos(s, 22, P); marks.push(`<text x="${X(P[0])}" y="${Z(P[2])}" class="m">${s} · ${T.y[T.idx(s)].toFixed(0)} m</text>`); }
const cs = T.corners.map((c, n) => { T.pos(c.apex, -c.dir * 34, P); return `<text x="${X(P[0])}" y="${Z(P[2])}" class="c">${n + 1}</text>`; });
const drs = T.drs.map((z) => { const p = []; for (let s = z.a; s < z.a + T.ahead(z.a, z.b); s += 6) { T.pos(s, 0, P); p.push(X(P[0]) + ',' + Z(P[2])); } return `<polyline points="${p.join(' ')}" fill="none" stroke="#38e08a" stroke-width="4"/>`; });
fs.mkdirSync(out.replace(/[^/\\]*$/, '') || '.', { recursive: true });
fs.writeFileSync(out, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" width="100%"><style>text{font:600 20px Arial;text-anchor:middle;dominant-baseline:middle}.m{fill:#7f8fae;font-size:13px}.c{fill:#ff5fb0;font-size:26px}</style><rect width="100%" height="100%" fill="#0c1220"/>
${muro(0, T.L)}${cinta(0, T.L, '#9aa7c2')}${O ? muro(O[0], O[1]) + cinta(O[0], O[1], '#4fd4ff') : ''}${drs.join('')}${marks.join('')}${cs.join('')}<circle cx="${X(T.x[0])}" cy="${Z(T.z[0])}" r="9" fill="#ffd23f"/></svg>`);
console.log(id, 'L', T.L.toFixed(0), 'curvas', T.corners.length, T.corners.map((c, n) => `${n + 1}${c.dir > 0 ? 'I' : 'D'}@${c.apex.toFixed(0)} R${c.radius.toFixed(0)} ${(c.angle * 57.3).toFixed(0)}°`).join(' · '));
