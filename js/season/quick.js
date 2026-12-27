// Carrera resuelta con reglas rápidas (sin simulación): para «Simular» un gran premio y para tools/season.mjs, que juega
// cientos de temporadas. Calibrada a ojo contra la simulación: el coche pesa lo que dos o tres décimas por vuelta y
// el ruido da sorpresas de cuatro o cinco puestos.
import { carScore, drvScore, expectedOrder, failures, rngFor, mine } from './state.js';

// lo que en la simulación rinde de más o de menos cada piloto frente a sus cifras (24 carreras sin gráficos, 27/12:
// puesto medio en meta frente al esperado; VER, HAM y ALO se dejan puestos; BOR, BOT y PER ganan)
const FORM = { RUS: 0.2, ANT: -0.17, PIA: -0.05, NOR: -0.01, HAM: -0.68, LEC: -0.34, VER: -0.83, HAD: 0.11, ALB: 0.13, SAI: -0.17, GAS: 0.3, ALO: -0.64, STR: 0.42, BOT: 0.71, HUL: 0.16, BEA: 0.38, LAW: -0.22, BOR: 0.85, LIN: -0.42, PER: 0.52, OCO: -0.46, COL: -0.01 };
const gauss = (r) => Math.sqrt(-2 * Math.log(Math.max(1e-9, r()))) * Math.cos(2 * Math.PI * r());

export function quickReport(S, opts = {}) {
  const r = rngFor(S, 71), W = opts.wet ?? false, codes = Object.keys(S.drivers), fails = new Set(failures(S).map((f) => f.code));
  const perf = (c, sd) => { const d = S.drivers[c]; return carScore(S.cars[d.team]) + drvScore(d) + (FORM[c] || 0) + gauss(r) * (sd + (1 - d.cons) * 1.4) * (W ? 1.5 : 1); };
  const quali = codes.map((c) => ({ c, p: perf(c, 0.5) })).sort((a, b) => b.p - a.p);
  const grid = Object.fromEntries(quali.map((q, i) => [q.c, i + 1]));
  // en carrera la parrilla pesa: adelantar cuesta
  const race = codes.map((c) => ({ c, p: perf(c, 0.85) - grid[c] * 0.045 - (S.cars[S.drivers[c].team].crew - 2.4) * 0.6, out: fails.has(c) || r() < 0.02 + (S.drivers[c].agg - 0.75) * 0.08 }))
    .sort((a, b) => (a.out !== b.out ? a.out - b.out : b.p - a.p));
  const results = race.map((x, i) => ({ code: x.c, pos: i + 1, grid: grid[x.c], retired: x.out, dmg: r() < 0.06 ? 1 : 0 }));
  const contacts = [], overtakes = [];
  for (const c of mine(S)) {
    const i = results.findIndex((x) => x.code === c);
    if (r() < 0.12 && results[i + 1]) contacts.push([c, results[i + 1].code]);
    for (let k = results[i].grid - 1; k > results[i].pos - 1 && k > 0; k--) if (results[k] && r() < 0.3) overtakes.push([c, results[k].code]);
  }
  return { results, fastest: results[Math.floor(r() * 6)].code, contacts, overtakes, yields: [], practice: {}, trust: {} };
}
export { expectedOrder };
