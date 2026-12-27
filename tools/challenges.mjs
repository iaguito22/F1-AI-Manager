// Juega cada reto sin gráficos: sin tocar nada, contestando siempre la primera opción y la segunda.
// Sirve para ver que siguen montando tras cambios de circuito o de física, y que las tres estrellas no salen solas.
//   node tools/challenges.mjs [reto] [semillas] [azar=N] [planes=nada,segunda] [prueba='{"grid":{"RUS":5},"stars":[25,30,40]}']
import { buildTrack } from '../js/track.js';
import { Sim } from '../js/sim.js';
import { Manager } from '../js/manager.js';
import { teamById } from '../js/teams.js';
import { Calls } from '../js/wall/calls.js';
import { CHALLENGES, gridFor, weatherModeFor, applyChallenge, judge } from '../js/challenges.js';

const only = process.argv[2], seeds = +(process.argv[3] || 1);
const opt = Object.fromEntries(process.argv.slice(4).map((a) => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)]));
// «azar»: N jugadores que contestan cada tarjeta a voleo, para ver qué se puede llegar a sacar
// «plan»: no contesta tarjetas, pero para cuando lo pide el plan
const PLANS = { nada: null, plan: 'plan', primera: 0, segunda: 1, cuida: { pace: 'save' }, ataca: { pace: 'push', fight: 'hard' }, defiende: { fight: 'hard', ers: 'boost' }, gestiona: { pace: 'save', fight: 'hard' }, aguanta: { pace: 'save', fight: 'hard', ers: 'boost' }, listo: 'listo' };
for (let n = 1; n <= +(opt.azar || 0); n++) PLANS['azar' + n] = -n;
if (opt.planes) for (const k of Object.keys(PLANS)) if (!opt.planes.split(',').includes(k)) delete PLANS[k];
const patch = JSON.parse(opt.prueba || '{}');

function play(ch, seed, pick) {
  const sim = new Sim(buildTrack(ch.track), { raceLaps: ch.laps, seed, noShuffle: true });
  sim.weatherMode = weatherModeFor(ch);
  gridFor(sim, ch);
  const app = { mp: null, speed: 1, managers: [] };
  const M = new Manager(sim, null, ch.team, app, { headless: true });
  app.managers.push(M); app.manager = M;
  // las mismas tarjetas que vería el jugador, sin pantalla
  M.headless = false; M.render = M.toggleGarage = () => {}; M.calls = new Calls(M);
  let end = null, answered = 0, r = (-pick * 2654435761) >>> 0;
  const rnd = () => { r = (Math.imul(r, 1664525) + 1013904223) >>> 0; return r / 4294967296; };
  sim.startSession('RACE');
  applyChallenge(sim, ch);
  sim.on((e) => { if (e.type === 'sessionEnd') end = e.cls; });
  M.calls.gridCards();
  const answer = (a) => {
    const act = a.acts[pick < 0 ? Math.floor(rnd() * a.acts.length) : Math.min(pick, a.acts.length - 1)]; if (!act) return;
    M.alerts = M.alerts.filter((x) => x !== a);
    if (act.op) M.exec({ a: 'op', op: act.op, i: a.car.i });
    answered++;
  };
  if (typeof pick === 'number') for (const a of [...M.alerts]) answer(a);
  M.alerts = [];
  M.exec({ a: 'start' });
  for (let i = 0; i < 60 * 60 * 30 && !end; i++) {
    sim.step(); M.tickLogic();
    if (i % 120) continue;
    M.alerts = M.alerts.filter((a) => !a.valid || a.valid());
    if (pick && typeof pick === 'object') for (const c of M.cars) for (const [x, v] of Object.entries(pick)) M.setLever(c, x, v);
    // «listo»: cuida la goma, y solo defiende o ataca cuando hay alguien a tiro (lo que haría un jugador atento)
    if (pick === 'listo') for (const c of M.cars) {
      const { ah, bh } = M.around(c), gB = bh && !bh.retired ? sim.gapTo(bh, c) : 9, gA = ah && !ah.retired ? sim.gapTo(c, ah) : 9;
      const pelea = gB < 1.2, caza = gA < 1.5 && c.tyre.wear < 0.6, fin = sim.raceLaps - c.lap <= 1;
      M.setLever(c, 'pace', caza || fin ? 'normal' : 'save'); M.setLever(c, 'fight', pelea || caza ? 'hard' : 'normal'); M.setLever(c, 'ers', pelea || caza || fin ? 'boost' : 'charge');
    }
    if (pick === 'plan' || pick === 'listo' || (pick && typeof pick === 'object')) for (const c of M.cars) {
      const st = c.strategy.stints;
      if (c.stint < st.length - 1 && c.lap + 1 >= st[c.stint].to && !c.mgr.stopNow && !c.inPit && !c.retired) M.exec({ a: 'op', op: ['stopNow', c.i, st[c.stint + 1].c], i: c.i });
    }
    if (typeof pick === 'number') for (const a of [...M.alerts]) answer(a); else M.alerts = [];
  }
  return { v: end ? judge(ch, end, ch.team) : { stars: -1, what: 'no terminó' }, answered };
}

for (const base of CHALLENGES) {
  if (only && only !== 'todos' && base.id !== only) continue;
  const ch = { ...base, ...patch };
  for (const [name, pick] of Object.entries(PLANS)) {
    const got = [];
    for (let k = 0; k < seeds; k++) got.push(play(ch, ch.seed + k * 101, pick));
    console.log(`${ch.id.padEnd(10)} ${teamById[ch.team].short.padEnd(12)} ${name.padEnd(8)} ${got.map((g) => `${g.v.stars}★ ${g.v.what}`).join(' · ')}  (decisiones ${got[0].answered})`);
  }
}
