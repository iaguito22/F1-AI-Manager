// ¿Hay alguna forma de llevar el muro que gane siempre? El equipo corre las mismas carreras (misma parrilla y
// semilla) con una palanca fija cada vez, parando según el plan, y se compara su puesto con «todo normal».
//   node tools/levers-balance.mjs [equipo=ble] [carreras=6] [vueltas=10] [planes=normal,atacar,...]
import { buildTrack, CIRCUITS } from '../js/track.js';
import { Sim } from '../js/sim.js';
import { Manager } from '../js/manager.js';

const team = process.argv[2] || 'ble', N = +(process.argv[3] || 6), laps = +(process.argv[4] || 10);
const ALL = {
  normal: {}, atacar: { pace: 'push' }, cuidar: { pace: 'save' }, agresivo: { fight: 'hard' }, prudente: { fight: 'calm' },
  tramos: { pace: (c, sim) => (c.tyre.wear < 0.3 || sim.raceLaps - c.lap <= 2 ? 'push' : 'normal') },   // aprieta con goma nueva y al final
  motor: { ers: 'boost' }, todo: { pace: 'push', fight: 'hard', ers: 'boost' },
};
const plans = (process.argv[5] || Object.keys(ALL).join(',')).split(',');
const tracks = Object.keys(CIRCUITS);

function play(k, levers) {
  const sim = new Sim(buildTrack(tracks[k % tracks.length]), { raceLaps: laps, seed: 1000 + k * 37, noShuffle: true });
  sim.weatherMode = 'dry';
  const app = { mp: null, speed: 1, managers: [] };
  const M = new Manager(sim, null, team, app, { headless: true }); app.managers.push(M);
  let end = null;
  sim.startSession('RACE'); sim.on((e) => { if (e.type === 'sessionEnd') end = e.cls; });
  M.exec({ a: 'start' });
  const set = () => { for (const c of M.cars) for (const [x, v] of Object.entries(levers)) M.setLever(c, x, typeof v === 'function' ? v(c, sim) : v); };
  for (let i = 0; i < 60 * 60 * 40 && !end; i++) {
    sim.step(); M.tickLogic();
    if (i % 120) continue;
    set();
    // para según el plan; y el cambio obligatorio de compuesto, como haría el ingeniero
    for (const c of M.cars) {
      const st = c.strategy.stints;
      if (c.stint < st.length - 1 && c.lap + 1 >= st[c.stint].to && !c.mgr.stopNow && !c.inPit && !c.retired) sim.mgrStopNow(c, st[c.stint + 1].c);
    }
  }
  const pos = M.cars.map((c) => end.indexOf(c) + 1), out = M.cars.filter((c) => c.retired).length;
  return { pos: (pos[0] + pos[1]) / 2, out };
}

const res = {};
for (const name of plans) {
  res[name] = [];
  for (let k = 0; k < N; k++) res[name].push(play(k, ALL[name]));
  const R = res[name], avg = R.reduce((a, r) => a + r.pos, 0) / N, base = res.normal;
  const vs = base && name !== 'normal' ? `  frente a normal: ${(avg - base.reduce((a, r) => a + r.pos, 0) / N).toFixed(1)} puestos · mejor en ${R.filter((r, i) => r.pos < base[i].pos).length}/${N}` : '';
  console.log(`${name.padEnd(9)} puesto medio ${avg.toFixed(1)}  abandonos ${R.reduce((a, r) => a + r.out, 0)}${vs}`);
}
