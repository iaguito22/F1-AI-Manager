// Viento y arena de Duna Brava, en números.
//   node tools/viento.mjs coste            lo que cuesta por vuelta cada nivel de arena en la trazada, y una racha
//   node tools/viento.mjs clasi Q1 11      una clasificación: cuándo sale cada uno, con cuánta arena y qué tiempo hace
import { buildTrack } from '../js/track.js';
import { Sim } from '../js/sim.js';
import { LANES, sandSummary } from '../js/physics/trackstate.js';

const [what = 'coste', a, b] = process.argv.slice(2), T = buildTrack('duna');
if (what === 'coste') {
  // los mismos pilotos, ya con vueltas dadas en limpio, repiten la tanda con cada nivel (la mediana de todas las vueltas)
  const E = () => T.aire.exp, codes = ['VER', 'LEC', 'NOR', 'HAM', 'RUS', 'ALO'];
  const run = (code, brain, laps, on, off, gust) => {
    const s = new Sim(T, { seed: 5, only: code, noShuffle: true, raceLaps: 28, brains: brain ? { [code]: structuredClone(brain) } : {} });
    s.weatherMode = 'dry'; s.noWind = true; s.startSession('FP');
    const c = s.cars[0], g = s.track; c.plan = { runs: [{ c: 'M', laps: laps + 1, fuel: 20, go: 1, kind: 'learn' }], idx: 0 };
    if (gust) { s.wind.ev = [{ t: 0, dur: 1e9, k: gust, ph: 0 }]; }
    while (c.laps.length < laps && s.t < 85 * (laps + 4)) {
      const k0 = c.cell < 0 ? 0 : c.cell;
      for (let q = -2; q < 4; q++) { const k = (k0 + q + g.n) % g.n; for (let l = 0; l < LANES; l++) g.sand[k * LANES + l] = gust ? 0 : E()[k] * (Math.abs(l - g.lineLane[k]) < 2 ? on : off); }
      if (s.t % 5 < 0.02) for (let k = 0; k < g.n; k++) for (let l = 0; l < LANES; l++) g.sand[k * LANES + l] = gust ? 0 : E()[k] * (Math.abs(l - g.lineLane[k]) < 2 ? on : off);
      c.fuel = 20; c.tyre.wear = Math.min(c.tyre.wear, 0.2); s.step();
    }
    sandSummary(g, E()); return { L: c.laps, brain: c.brain, cost: g.sandCost };
  };
  const base = codes.map((c) => run(c, null, 12, 0, 0, 0).brain);
  for (const [name, on, off, gust] of [['limpia', 0, 0, 0], ['0,25', 0.25, 0.6, 0], ['0,50', 0.5, 0.8, 0], ['0,78', 0.78, 1, 0], ['racha', 0, 0, 0.9]].filter((x) => !a || x[0] === a)) {
    const R = codes.map((c, i) => run(c, base[i], 10, on, off, gust)), med = R.map((r) => { const L = r.L.slice(1).sort((x, y) => x - y); return L[L.length >> 1]; });
    console.log(name.padEnd(7), med.map((x) => x.toFixed(2)).join('  '), ' media', (med.reduce((x, y) => x + y, 0) / med.length).toFixed(2), ' previsto +' + R[0].cost.toFixed(2));
  }
} else {
  const s = new Sim(T, { seed: +(b || 11), raceLaps: 28 }); s.weatherMode = 'dry'; s.noWind = !!process.env.CALMA;
  const out = []; let last = [];
  s.on((e) => {
    if (e.type === 'wind') console.log(`  ${Math.round(s.t)}s  ${e.what === 'gust' ? 'RACHA ' + e.k.toFixed(2) : 'calma'}  coste de la arena ${s.track.sandCost.toFixed(2)} s`);
    if (e.type === 'lap' && e.car.lapKind !== 'out') out.push({ c: e.car.code, t: s.t, lap: e.lap ?? e.car.lastLap, cost: s.track.sandCost });
  });
  s.startSession(a || 'Q1'); const was = new Map();
  while (!s.session.done) {
    s.step();
    for (const c of s.cars) { if (was.get(c) === 'garage' && c.state !== 'garage') console.log(`${String(Math.round(s.t)).padStart(5)}s ${c.code} sale, ${s.track.sandCost.toFixed(2)}`); was.set(c, c.state); }
  }
  console.log('final:', [...s.cars].sort((x, y) => x.best - y.best).map((c) => c.code + ' ' + c.best.toFixed(2)).join(' · '));
}
