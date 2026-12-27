// Resumen de una carrera vista con el director automático (json de show.mjs race=1): cortes, duración de plano, reparto,
// adelantamientos que se han visto en directo y si el plano estaba puesto antes. node tools/racestats.mjs shots/show/race/*.json
import fs from 'node:fs';
for (const f of process.argv.slice(2)) {
  const r = JSON.parse(fs.readFileSync(f)), C = r.cuts, n = {}, len = [], focus = {};
  C.forEach((c, i) => { const d = (C[i + 1]?.[0] ?? r.shots.at(-1).t) - c[0]; if (d < 0) return; len.push(d); n[c[1]] = (n[c[1]] || 0) + d; focus[c[2]] = (focus[c[2]] || 0) + d; });
  const tot = len.reduce((a, b) => a + b, 0), S = [...len].sort((a, b) => a - b), at = (t) => { let k = 0; while (k + 1 < C.length && C[k + 1][0] <= t) k++; return C[k]; };
  let seen = 0, miss = [], early = 0; const ov = r.events.filter((e) => e[1] === 'overtake');
  for (const e of ov) { const ok = C.find((c, i) => c[0] < e[0] && (C[i + 1]?.[0] ?? 1e9) > e[0] - 2.5 && (c[2] === e[2] || c[2] === e[3])); if (ok) { seen++; if (e[0] - ok[0] > 2.5) early++; } else miss.push(`${e[0].toFixed(0)}s P${e[4]} ${e[2]}>${e[3]}`); }
  const why = {}; let sc = 0; for (const s of r.shots) { sc += s.score; for (const w of (s.why || '').split(',')) if (w) why[w] = (why[w] || 0) + 1; }
  console.log(f.split(/[\\/]/).pop(), { min: +(tot / 60).toFixed(1), cortes: C.length, mediana: +S[S.length >> 1].toFixed(1), corto: S.slice(0, 4).map((x) => +x.toFixed(1)), 'menos de 2 s': S.filter((x) => x < 2).length, largo: +S.at(-1).toFixed(1), nota: +(sc / r.shots.length).toFixed(2), why, reparto: Object.fromEntries(Object.entries(n).map(([k, v]) => [k, Math.round(v / tot * 100) + '%'])), pilotos: Object.keys(focus).length, adelantamientos: ov.length, vistos: seen, antes: early, top10perdidos: miss.filter((m) => +m.match(/P(\d+)/)[1] <= 10) });
}
