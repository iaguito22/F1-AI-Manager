// Variantes de trazado para el circuito urbano (trazados.json: vértices [x, z, radio], como en track.js): mide cada una
// (curvas, separación entre tramos, DRS) y deja los datos que dibuja el plano de shots/porto.
//   node tools/ciudad/trazados.mjs [A,B,C]   -> shots/porto/trazados.json
import fs from 'node:fs';
export const VAR = JSON.parse(fs.readFileSync(new URL('./trazados.json', import.meta.url)));
{
  const { buildTrack, CIRCUITS } = await import('../../js/track.js'); const out = {};
  for (const n of (process.argv[2] || Object.keys(VAR).join()).split(',')) {
    const v = VAR[n]; console.log(n, v.n);
    CIRCUITS.urban = { ...CIRCUITS.urban, poly: v.poly, yProf: null, narrow: [], walls: [], runoff: [], ...(v.meta || {}) }; const T = buildTrack('urban'); let sep = 1e9, at; for (let i = 0; i < T.N; i += 4) for (let j = 0; j < T.N; j += 4) { if (Math.abs(T.rel(i * T.ds, j * T.ds)) < 170) continue; const d = Math.hypot(T.x[i] - T.x[j], T.z[i] - T.z[j]); if (d < sep) { sep = d; at = [i, j]; } }
    { const V = [[0, 0], ...v.poly]; let cur = 0; V.forEach((P, k) => { if (!k) return; const A = V[k - 1], B = V[(k + 1) % V.length], u = Math.atan2(P[1] - A[1], P[0] - A[0]), w = Math.atan2(B[1] - P[1], B[0] - P[0]); let th = w - u; while (th > Math.PI) th -= 2 * Math.PI; while (th < -Math.PI) th += 2 * Math.PI; const t = P[2] * Math.tan(Math.abs(th) / 2), l = Math.hypot(P[0] - A[0], P[1] - A[1]) - cur - t; if (l < -0.5) console.log(`  ¡vértice ${k}: faltan ${(-l).toFixed(0)} m entre curvas!`); cur = t; }); }
    console.log(`  L ${T.L.toFixed(0)} · sep mín ${sep.toFixed(0)} en ${at} · DRS ${T.drs.map((q) => `${q.a | 0}-${q.b | 0}`).join(' ')}\n  ` + T.corners.map((c) => `${c.name} s${c.sIn | 0}-${c.sOut | 0} R${c.radius | 0} ${Math.round(-c.angle * 57.3)}°`).join(' · '));
    out[n] = { ...v, poly: v.poly, L: T.L, x: Array.from(T.x).filter((_, i) => i % 4 === 0), z: Array.from(T.z).filter((_, i) => i % 4 === 0), y: Array.from(T.y).filter((_, i) => i % 4 === 0), c: T.corners.map((c) => [c.apex, c.radius, T.x[T.idx(c.apex)], T.z[T.idx(c.apex)]]), drs: T.drs, pit: [T.pit.entryA, T.pit.exitB] };
  }
  fs.mkdirSync('shots/porto', { recursive: true }); fs.writeFileSync('shots/porto/trazados.json', JSON.stringify(out));
}
