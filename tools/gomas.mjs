// Banco de gomas, sin tráfico: un piloto solo, sin aprender y con gasolina fija, para medir la goma y nada más.
//   node tools/gomas.mjs planes [track=gp,coast] [laps=6,10,20,30]   curva de cada compuesto y lo que cuesta cada estrategia
//   node tools/gomas.mjs agua [track=gp] [laps=10]                   vuelta de S/I/W con el agua fija: dónde se cruzan
//   node tools/gomas.mjs seca|moja [track=gp] [laps=10]              pista que se seca (o se moja) en carrera: cuándo conviene parar
import { pitCost, WARM } from '../js/sim/goma.js';
import { buildTrack } from '../js/track.js';
import { Sim } from '../js/sim.js';
import { mountTyre } from '../js/physics/tyres.js';
import { setWater } from '../js/physics/trackstate.js';
import { MGR } from '../js/sim/const.js';

const [mode = 'planes', ...rest] = process.argv.slice(2);
const a = Object.fromEntries(rest.map((x) => x.split('=')));
const tracks = (a.track || 'gp,mount,forest,urban,night,coast,duna').split(','), Ns = (a.laps || (mode === 'planes' ? '6,10,20,30' : '10')).split(',').map(Number);
const drivers = (a.piloto || 'SAI,GAS').split(',');
const stopCost = (T) => a.pit == null ? pitCost(T) : +a.pit;
const f2 = (x) => (Number.isFinite(x) ? x.toFixed(2) : '—'), mean = (v) => v.reduce((x, y) => x + y, 0) / v.length;

// rueda `run` vueltas con el compuesto c; water: número fijo o función(t) · stops: [[vuelta, compuesto]] sin pasar por boxes
export function solo(T, code, N, c, run, { water = 0, stops = [], seed = 5, pace } = {}) {
  const sim = new Sim(T, { seed, raceLaps: N, only: code, noShuffle: true }); sim.weatherMode = 'dry';
  sim.canLearn = () => false; sim.reliability = () => {}; sim.pitDecision = () => {}; sim.wxTyre = () => null;
  const car = sim.cars[0], out = [];
  const w0 = typeof water === 'function' ? water(0) : water;
  const fixWater = (w) => { sim.wx.rain = sim.wx.target = w > 0.02 ? w / 1.12 : 0; if (typeof water !== 'function') { setWater(sim.track, w); sim.wx.wet = sim.wx.line = w; } };
  sim.startSession('RACE');
  const upd = sim.updateWeather;
  sim.updateWeather = function () { if (typeof water === 'function') { const w = water(this.t); setWater(this.track, w); this.wx.wet = this.wx.line = w; this.wx.rain = w * 0.5; this.wx.target = water(this.t + 60) > w ? 0.8 : 0; } else { fixWater(water); if (water) this.wx.road = this.wx.road0 - 14 * Math.min(1, water * 3); } };
  void upd; car.wetEst = w0; mountTyre(car, c); car.wetEst = w0; sim.pickKB(car); sim.rebuildProfile(car);
  if (pace) sim.paceG = () => MGR.pace[pace].g;
  let t0 = null, w1 = 0;
  sim.on((e) => {
    if (e.type !== 'lap') return;
    out.push({ t: e.time, w0: w1, w: car.tyre.wear, core: mean(car.w.map((w) => w.core)), temp: mean(car.w.map((w) => w.temp)), grip: car.gripReal, bl: mean(car.w.map((w) => w.blister)), gr: mean(car.w.map((w) => w.grain)), water: sim.wx.line });
    w1 = car.tyre.wear;
    const s = stops.find((x) => x[0] === out.length); if (s) { mountTyre(car, s[1]); w1 = 0; }
  });
  for (let i = 0; i < 60 * 200 * (run + 2) && out.length < run && !sim.session.done; i++) { car.fuel = 50; sim.step(); }
  void t0; return out;
}
const avgRuns = (T, N, c, run, o) => { const R = drivers.flatMap((d) => [5, 11].map((seed) => solo(T, d, N, c, run, { ...o, seed }))); return R[0].map((_, k) => { const x = {}; for (const f of Object.keys(R[0][0])) x[f] = mean(R.map((r) => r[k]?.[f] ?? NaN)); return x; }); };

if (mode === 'planes') for (const tr of tracks) {
  const T = buildTrack(tr);
  for (const N of Ns) {
    const C = {}; let ref = Infinity;
    for (const c of 'SMH') { C[c] = avgRuns(T, N, c, N); ref = Math.min(ref, ...C[c].slice(1).map((x) => x.t)); }
    // la primera vuelta sale parada: la goma nueva en plena carrera se toma de la segunda (con su calentamiento aparte)
    const at = (c, age) => C[c][Math.max(1, age)].t - ref;
    const cost = (st) => st.reduce((s, [c, n], k) => { let t = k ? stopCost(T) + WARM[c] : 0; for (let x = 0; x < n; x++) t += at(c, x); return s + t; }, 0);
    const best = {}; const put = (st) => { const k = st.map((x) => x[0]).join('-'), t = cost(st); if (!best[k] || t < best[k].t) best[k] = { t, st }; };
    for (const x of 'SMH') { put([[x, N]]); for (const y of 'SMH') for (let p = 1; p < N; p++) { put([[x, p], [y, N - p]]); for (const z of 'SMH') for (let q = p + 1; q < N; q++) put([[x, p], [y, q - p], [z, N - q]]); } }
    const list = Object.entries(best).sort((x, y) => x[1].t - y[1].t), legal = list.filter(([k]) => new Set(k.split('-')).size > 1), L0 = legal[0][1].t;
    console.log(`\n${tr} ${N} v · ref ${f2(ref)}`);
    for (const c of 'SMH') { const L = C[c], s = [1, Math.round(N * 0.3), Math.round(N * 0.45), Math.round(N * 0.6), Math.round(N * 0.8), N - 1]; console.log(`  ${c} ${s.map((k) => `v${k + 1}:+${f2(L[k].t - ref)}(${Math.round(L[k].w * 100)}%)`).join(' ')} carcasa ${Math.round(L[N - 1].core)}`); }
    console.log('  legales:', legal.slice(0, 9).map(([k, v]) => `${v.st.map((x) => x[0] + x[1]).join('-')} +${f2(v.t - L0)}`).join(' | '));
    const two = legal.find(([k]) => k.length > 3), one = legal.find(([k]) => k.length === 3);
    console.log(`  una parada vs dos: ${f2(two[1].t - one[1].t)} s · sin parar (ilegal): ${'SMH'.split('').map((c) => `${c} ${f2(best[c].t - L0)}`).join(' ')}`);
  }
}
if (mode === 'agua') for (const tr of tracks) {
  const T = buildTrack(tr), N = Ns[0];
  console.log(`\n${tr}: vuelta media 3-6 · desgaste por vuelta · carcasa`);
  for (const w of (a.w || '0,0.05,0.1,0.15,0.2,0.3,0.45,0.6,0.75,0.9').split(',').map(Number)) {
    console.log(`  agua ${w.toFixed(2)} `, 'SIW'.split('').map((c) => { const L = avgRuns(T, N, c, 6, { water: w }), x = L.slice(2); return `${c} ${f2(mean(x.map((l) => l.t)))} (v6 ${f2(L[5].t)}) ${(100 * (L[5].w - L[1].w) / 4).toFixed(1)}% ${Math.round(L[5].core)}°`; }).join('  |  '));
  }
}
if (mode === 'seca' || mode === 'moja') for (const tr of tracks) {
  // el agua cambia de 0,55 a 0 (o al revés) en `dur` segundos; se compara el tiempo total según la vuelta del cambio
  const T = buildTrack(tr), N = Ns[0], dur = +(a.dur || 420), from = +(a.agua || 0.55), sec = mode === 'seca';
  const water = (t) => { const f = Math.max(0, Math.min(1, (t - 60) / dur)); return from * (sec ? 1 - f : f); };
  const [x, y] = sec ? ['I', N > 14 ? 'M' : 'S'] : ['S', 'I'], res = []; let ag = [];
  for (let p = 1; p <= N; p++) { const L = avgRuns(T, N, x, N, { water, stops: p < N ? [[p, y]] : [] }); res.push(L.reduce((s, l) => s + l.t, 0) + (p < N ? stopCost(T) : 0)); if (p === N) ag = L; }
  const m = Math.min(...res);
  console.log(`${tr} ${mode} ${x}→${y}: ` + res.map((t, k) => `${k + 1 < N ? 'v' + (k + 1) : 'nunca'} +${(t - m).toFixed(1)}`).join('  '));
  console.log(`   sin parar, agua/desgaste/carcasa: ${ag.map((l) => `${l.water.toFixed(2)}/${Math.round(l.w * 100)}%/${Math.round(l.core)}°/${l.t.toFixed(1)}`).join(' ')}`);
}
