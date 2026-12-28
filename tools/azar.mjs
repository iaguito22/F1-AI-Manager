// Muro al azar y coherencia interna: manda órdenes válidas y absurdas a los dos coches y comprueba que nada se rompe.
//   node tools/azar.mjs [track=gp] [seed=1] [laps=8] [wx=mixed] [ses=FP,Q1,Q2,Q3,RACE] [team=tan] [cada=4] [malas=1]
// Por defecto solo manda lo que permite la interfaz; malas=1 añade coches, gomas y vueltas que no existen (lo que podría llegar por la red).
import { buildTrack } from '../js/track.js';
import { Sim } from '../js/sim.js';
import { Manager } from '../js/manager.js';
import { COMPOUNDS } from '../js/teams.js';
import { idealTyre } from '../js/sim.js';

const a = Object.fromEntries(process.argv.slice(2).map((x) => x.split('=')));
const T = buildTrack(a.track || 'gp'), seed = +(a.seed || 1), laps = +(a.laps || 8), every = +(a.cada || 4), bad = a.malas === '1';
const sim = new Sim(T, { seed, raceLaps: laps }); sim.weatherMode = a.wx || 'mixed';
const app = { mp: null, speed: 1, managers: [] }, M = new Manager(sim, null, a.team || 'tan', app, { headless: true });
app.managers.push(M); app.manager = M;
let r = (seed * 2654435761) >>> 0; const rnd = () => { r = (Math.imul(r, 1664525) + 1013904223) >>> 0; return r / 4294967296; }, pick = (l) => l[Math.floor(rnd() * l.length)];
const fails = new Map(), fail = (k, x) => { const f = fails.get(k); if (f) f.n++; else fails.set(k, { n: 1, x: `${sim.session?.id} t=${sim.t.toFixed(0)} ${x}` }); };
const C = ['S', 'M', 'H', 'I', 'W', ...(bad ? ['X', undefined] : [])], V = bad ? [0, 1, -1, 2, 5, 99, NaN, null, 'x', '1'] : [1, 2, 3, 4, 5, 6];
const lev = [['pace', ['save', 'normal', 'push']], ['ers', ['charge', 'normal', 'boost']], ['fight', ['calm', 'normal', 'hard']]];
let last = '';
function order() {
  const car = pick(M.cars), i = bad && rnd() < 0.05 ? pick([99, -1, 3]) : car.i, [k, vs] = pick(lev), n = Math.floor(rnd() * 5), grid = M.onGrid();
  const c = pick([
    { a: 'op', op: ['set', i, k, pick(vs)], i }, { a: 'lev', i, x: k, v: pick(vs) }, { a: grid ? 'stsug' : 'stop', i, v: pick(C) }, grid ? { a: 'stsug', i } : { a: 'op', op: ['stopNow', i, pick(C)], i }, { a: 'stadd', i }, { a: 'stdel', i, v: n },
    { a: 'stc', i, x: n, v: pick(C) }, { a: 'stmove', i, x: n, v: pick(V) }, { a: 'stsug', i }, { a: 'op', op: ['stint', i, pick(bad ? [-3, 2, 50, -50] : [-3, 2])], i }, { a: 'op', op: ['order', i, pick(['free', 'hold', 'swap'])], i },
    bad ? { a: 'stset', i, v: [{ c: pick(C), from: 0, to: n }, { c: pick(C), from: n, to: laps }] } : { a: 'stsug', i }, { a: 'trim', i, v: pick([-2, -1, 0, 1, 2]) }, { a: 'susp', i, v: pick([-1, 0, 1]) }, { a: 'undo', i },
    { a: 'go', i }, { a: 'out', i }, { a: 'box', i }, { a: 'ntyre', i, v: pick(['S', 'M', 'H', 'I', 'W']) }, { a: 'nprog', i, v: pick(['free', 'quali', 'long']) }, { a: 'nlaps', i, v: pick([1, -1]) }, { a: 'nextlap', i, v: pick(['cool', 'push']) },
    { a: 'op', op: ['restart', i, 'attack'], i }, { a: 'op', op: ['boxNow', i], i }, { a: 'op', op: ['qout', i], i }, grid ? { a: 'stadd', i } : { a: 'op', op: ['multi', i, [['set', i, 'pace', 'push'], ['stopNow', i, 'H']]], i },
  ]);
  last = JSON.stringify(c);
  try { M.exec(c); } catch (e) { fail('orden rota ' + c.a + (c.op ? ':' + c.op[0] : ''), last + ' ' + (e.stack || e).split('\n').slice(0, 3).join(' ')); }
}
const wrong = new Map(), prevLap = new Map();
function look() {
  const race = sim.session.id === 'RACE', wat = sim.wx.line, pos = new Set();
  for (const c of sim.cars) {
    if (c.out) continue;
    for (const k of ['s', 'd', 'v', 'psi', 'beta', 'fuel', 'ers', 'dist', 'yawRate']) if (!Number.isFinite(c[k])) fail('número roto ' + k, `${c.code} ${c[k]} tras ${last}`);
    if (!(c.tyre.wear >= 0 && c.tyre.wear < 2.5)) fail('desgaste imposible', `${c.code} ${c.tyre.wear}`);
    if (c.fuel < 0) fail('gasolina negativa', `${c.code} ${c.fuel}`);
    if (c.ers < -0.001 || c.ers > 1.001) fail('batería fuera de rango', `${c.code} ${c.ers}`);
    if (c.v > 108) fail('más de 390 km/h', `${c.code} ${(c.v * 3.6).toFixed(0)}`);
    if (c.state === 'track' && !c.inPit && !c.parked) { const w = T.wall(c.s, Math.sign(c.d) || 1); if (Math.abs(c.d) > w + 1.2 && !(Math.sign(c.d) === Math.sign(T.pit.d) && (T.ahead(T.pit.decide ?? 0, c.s) < 900))) fail('fuera del muro', `${c.code} s=${c.s.toFixed(0)} d=${c.d.toFixed(1)} muro=${w.toFixed(1)}`); }
    if (!race || sim.session.phase !== 'green' || c.retired) continue;
    if (pos.has(c.pos)) fail('posición repetida', `${c.code} ${c.pos}`); pos.add(c.pos);
    if (!COMPOUNDS[c.tyre.c]) fail('goma desconocida', `${c.code} ${c.tyre.c} tras ${last}`);
    if (c.fuel <= 0 && c.lap < laps - 1) fail('sin gasolina', `${c.code} v${c.lap}`);
    if (!M.cars.includes(c) && !c.inPit) {   // la IA con la goma equivocada mucho rato
      const best = idealTyre(wat), bad = wat > 0.45 && !COMPOUNDS[c.tyre.c].wet ? 'lisos con mucha agua' : wat < 0.02 && sim.wx.target < 0.1 && COMPOUNDS[c.tyre.c].wet ? 'goma de agua en seco' : '';
      const w = bad ? (wrong.get(c) || 0) + 0.5 : 0; wrong.set(c, w); if (w === 170) fail('IA ' + bad + ' 170 s', `${c.code} ${c.tyre.c} v${c.lap} agua=${wat.toFixed(2)} ideal=${best}`);
    }
  }
}
let end = null;
sim.on((e) => {
  if (e.type === 'sessionEnd') end = e.cls;
  if (e.type === 'lap' && (!(e.time > 40) || e.time > 1500)) fail('vuelta imposible', `${e.car.code} ${e.time}`);
});
for (const id of (a.ses || 'Q1,RACE').split(',')) {
  end = null; sim.startSession(id); if (id === 'RACE') { for (let k = 0; k < 6; k++) order(); M.exec({ a: 'start' }); sim.gridHold = false; }
  for (let i = 0; !sim.session.done && i < 60 * 9000; i++) {
    sim.step(); M.tickLogic(); if (i % 30 === 0) look(); if (i % Math.round(every * 60) === 0) order();
    if (i % 1200 === 0) for (const c of M.cars) try { M.suggest(c); M.project(c, M.plan(c)); M.stratHTML(c); } catch (e) { fail('garaje roto', last + ' ' + (e.stack || e).split('\n').slice(0, 3).join(' ')); }
    if (id === 'RACE') for (const c of M.cars) { const st = c.strategy?.stints; if (i % 60 === 0 && st) for (let k = 0; k < st.length; k++) if (!COMPOUNDS[st[k].c] || !(st[k].to >= st[k].from) || (k && st[k].from !== st[k - 1].to)) fail('plan incoherente', `${c.code} ${JSON.stringify(st)} tras ${last}`); }
  }
  if (!sim.session.done) { fail('no termina', ''); break; }
  if (!end || new Set(end).size !== end.length) fail('clasificación incompleta', String(end?.length));
  if (id === 'RACE' && end) {
    const run = end.filter((c) => !c.retired && !c.dsq && !c.timedOut); for (let k = 1; k < run.length; k++) if (run[k].lap === run[k - 1].lap && run[k].finishT < run[k - 1].finishT) fail('llega antes y queda detrás', `${run[k].code} ${run[k - 1].code}`);
    for (const c of end) if (!c.retired && !c.dsq && c.lap === laps && !c.finished) fail('completa y no figura', c.code);
    try { M.summaryHTML(end); } catch (e) { fail('resumen roto', String(e.stack).split('\n').slice(0, 3).join(' ')); }
  }
}
console.log(`${a.track || 'gp'} s${seed} ${a.wx || 'mixed'}: ${fails.size ? '' : 'sin fallos'}`);
for (const [k, f] of fails) console.log(`  FALLO ${k} x${f.n}: ${f.x.slice(0, 420)}`);
