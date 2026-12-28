// Auditoría sin gráficos: corre un fin de semana y comprueba en cada paso cosas que nunca deberían pasar.
//   node tools/auditoria.mjs track=gp seed=3 laps=8 wx=mixed ses=RACE mgr=tan copia=1
// Cada fallo sale una vez por tipo, con cuántas veces y el primer caso. Termina con código 1 si hay alguno.
import { buildTrack, between } from '../js/track.js';
import { Sim, DT } from '../js/sim.js';
import { Manager } from '../js/manager.js';
import { snapshot, restore } from '../js/snapshot.js';
import { owesCompound } from '../js/sim/timing.js';

const a = Object.fromEntries(process.argv.slice(2).map((x) => x.split('=')));
const { track = 'gp', wx = 'dry', mgr = '' } = a, seed = +(a.seed || 1), laps = +(a.laps || 8), ids = (a.ses || 'RACE').split(',');
const T = buildTrack(track), sim = new Sim(T, { seed, raceLaps: laps });
sim.weatherMode = wx; sim.fpDur = +(a.fp || 600);
const app = { speed: 1, managers: [] };
if (mgr) app.managers = mgr.split(',').map((t) => new Manager(sim, null, t, app, { headless: true }));
const bad = new Map();
const fail = (k, txt) => { const b = bad.get(k); if (b) b.n++; else bad.set(k, { n: 1, txt: `${sim.session?.id} t=${sim.t.toFixed(1)} ${txt}` }); };
const who = (c) => `${c.code} v${c.lap} s=${c.s.toFixed(0)} d=${c.d.toFixed(1)} ${(c.v * 3.6).toFixed(0)}km/h ${c.state}/${c.pitPhase}${c.inPit ? '(box)' : ''}`;
const NUM = ['s', 'd', 'v', 'dist', 'fuel', 'ers', 'psi', 'beta', 'yawRate', 'wetEst', 'gripReal', 'gripEst', 'deltaSteer', 'stress', 'muPlan'];
const still = new Map(), prev = new Map();
let ev = {}, done = null, greenAt = -99, flagAt = -99, wasFlag = '';
sim.on((e) => {
  ev[e.type] = (ev[e.type] || 0) + 1;
  if (e.type === 'flag') { if (e.flag === 'GREEN') greenAt = sim.t; else if (wasFlag === 'GREEN' || !wasFlag) flagAt = sim.t; wasFlag = e.flag; }
  if (e.type === 'pitin' && sim.session.id === 'RACE') {
    const c = e.car;
    if (c.mgr && !sim.autoMgr && !c.mgr.stopNow) fail('coche del muro para sin orden', who(c));
    if (c.lap >= laps - 1 && !c.finished && !owesCompound(c)) fail('para en la última vuelta', `${who(c)} dmg=${c.dmg.toFixed(2)} pinchazo=${c.puncture} wear=${c.tyre.wear.toFixed(2)} wx=${c.wxC}`);
    if (c.finished) fail('entra a boxes acabada la carrera', who(c));
  }
  if (e.type === 'lap' && !(e.time > 30)) fail('vuelta imposible', `${who(e.car)} ${e.time}`);
  if (e.type === 'sector' && !(e.time > 3)) fail('sector imposible', `${who(e.car)} ${e.time}`);
  // log=1: lo que decide la carrera, con paradas, banderas, abandonos y estrategia de cada parada
  if (a.log && /^(pitin|pitdone|flag|retire|puncture|scOut|scEnding|finish)$/.test(e.type)) console.log(`${sim.t.toFixed(0)} ${e.type} ${e.flag || ''} ${e.car ? who(e.car) : ''} ${e.c || e.why || ''} ${/pit/.test(e.type) ? `dmg=${e.car.dmg.toFixed(2)} wear=${e.car.tyre.wear.toFixed(2)} wx=${e.car.wxC} usadas=${[...e.car.tyre.used]} plan=${e.car.strategy.stints.map((x) => x.c + x.to)}@${e.car.stint} agua=${sim.wx.line.toFixed(2)}` : ''}`);
  if (e.type === 'sessionEnd') done = e.cls.slice();
});
function step() {
  const ss = sim.session, race = ss.id === 'RACE';
  const pos = new Set();
  for (const c of sim.cars) {
    for (const k of NUM) if (!Number.isFinite(c[k])) fail(`${k} no finito`, who(c));
    if (c.s < 0 || c.s >= T.L) fail('s fuera de la vuelta', who(c));
    if (c.out) continue;
    if (race && ss.phase !== 'grid') { if (pos.has(c.pos)) fail('posición repetida', who(c)); pos.add(c.pos); }
    const p = prev.get(c) || {};
    if (p.lap != null && p.id === ss.id && (c.lap < p.lap || c.lap > p.lap + 1)) fail('salto de vuelta', `${who(c)} desde ${p.lap}`);
    if (p.s != null && p.id === ss.id && p.st === c.state && c.state === 'track' && Math.abs(T.rel(p.s, c.s)) > c.v * DT + 7) fail('teletransporte', `${who(c)} desde ${p.s.toFixed(0)}`);
    prev.set(c, { lap: c.lap, s: c.s, id: ss.id, st: c.state });
    if (c.fuel < 0 || c.ers < 0 || c.ers > 1) fail('gasolina o batería fuera de rango', who(c));
    if (c.state !== 'track') { still.delete(c); continue; }
    if (c.inPit && c.pitPhase !== 'stop' && !c.retired && between(T, c.s, T.wrap(T.pit.limitA + 5), T.pit.limitB) && c.v > T.pit.speed * 1.04) fail('exceso de velocidad en boxes', who(c));
    if (c.drs && (sim.flag !== 'GREEN' || sim.wx.noDRS || c.inPit || (race && c.lap < 2))) fail('DRS prohibido', `${sim.flag} ${who(c)}`);
    if (Math.abs(c.d) > T.wallIn(c.s, Math.sign(c.d)) + 0.5 && !c.inPit && !c.lift && !c.retired) fail('al otro lado del muro', who(c));
    if (!c.retired && c.v < 0.5 && !(race && ss.phase !== 'green' && ss.phase !== 'flag')) { const t = (still.get(c) || 0) + DT; still.set(c, t); if (t > 25 && t - DT <= 25) fail(c.pitPhase === 'stop' && c.inPit ? 'retenido 25 s en su box' : 'coche parado 25 s', `${who(c)} modo=${c.mode} error=${c.mistake?.type} bandera=${sim.flag}`); } else still.delete(c);
  }
}
// Con la carrera neutralizada se mira el cruce real (el evento de adelantamiento llega hasta 2,5 s después de pasar)
const side = new Map(), okN = (c) => !c.inPit && !c.retired && !c.finished && !c.out && !c.mistake && !c.puncture && !c.excursion && c.v > 6;
function crosses() {
  if (sim.flag === 'GREEN' || sim.t - flagAt < 6) { side.clear(); return; }
  const L = sim.cars.filter(okN); for (const k of side.keys()) { const [x, y] = k.split('-'); if (!okN(sim.cars[x]) || !okN(sim.cars[y])) side.delete(k); }
  for (const x of L) for (const y of L) {
    if (x.i >= y.i) continue; const r = T.rel(x.s, y.s), k = `${x.i}-${y.i}`; if (Math.abs(r) > 40) { side.delete(k); continue; }
    const s = r > 3 ? 1 : r < -3 ? -1 : 0; if (!s) continue; const was = side.get(k); side.set(k, s);
    if (was && was !== s) { const [f, b] = s > 0 ? [y, x] : [x, y]; fail('adelantamiento neutralizado', `${sim.flag}${sim.sc?.phase || ''} +${(sim.t - flagAt).toFixed(0)}s ${who(f)} a ${who(b)} modo=${f.mode}/${b.mode} box=${f.pitReq}/${b.pitReq}`); }
  }
}
// traza=SAI de=60 a=90 [cada=0.5]: cómo va un coche entre dos instantes
let lastT = -9;
function traza() {
  if (sim.t < +a.de || sim.t > +a.a || sim.t - lastT < +(a.cada || 0.5)) return; lastT = sim.t;
  const c = sim.cars.find((x) => x.code === a.traza);
  console.log(`${sim.t.toFixed(1)} ${sim.flag} ${who(c)} obj=${(c.I?.target ?? 0).toFixed(1)} gas=${c.throttle?.toFixed(2)} freno=${c.brake?.toFixed(2)} psi=${c.psi.toFixed(2)} beta=${c.beta.toFixed(2)} modo=${c.mode} error=${c.mistake?.type}/${c.mistake?.phase || ''} dev=${c.dev.toFixed(1)} cerca=${c.nb.filter((n) => Math.abs(n.rel) < 12).map((n) => `${n.o.code}:${n.rel.toFixed(1)}/${n.o.d.toFixed(1)}/${n.o.v.toFixed(0)}`)}`);
}
const hash = (S) => S.cars.map((c) => `${c.code}${c.s}${c.d}${c.v}${c.tyre?.wear}${c.ers}${c.lap}`).join() + S.rng.s;
for (const id of ids) {
  ev = {}; done = null; const t0 = Date.now(); let n = 0;
  sim.startSession(id); if (mgr) sim.gridHold = false;
  const at = Math.round((id === 'RACE' ? laps * 40 : 250) / DT);
  while (!sim.session.done && n < 9000 / DT) {
    sim.step(); for (const m of app.managers) m.tickLogic(); step(); n++; if (id === 'RACE' && n % 6 === 0) crosses(); if (a.traza) traza();
    if (mgr && n % 1200 === 0) for (const m of app.managers) for (const c of m.cars) {
      if (id !== 'RACE') { if (c.state === 'garage' && !c.out && sim.session.phase === 'run') m.exec({ a: 'go', i: c.i }); continue; }
      if (c.stint < c.strategy.stints.length - 1 && c.lap + 1 >= c.strategy.stints[c.stint].to && !c.mgr.stopNow && !c.inPit) m.exec({ a: 'stop', i: c.i });
    }
    if (a.copia && n === at) {
      // copia y carga en otra simulación: han de seguir idénticas
      const snap = JSON.parse(JSON.stringify(snapshot(sim))), other = new Sim(T, { seed: 999, raceLaps: laps, noShuffle: true });
      restore(other, snap); const back = JSON.parse(JSON.stringify(snapshot(sim)));
      for (let k = 0; k < 900; k++) { sim.step(); other.step(); n++; }
      if (hash(sim) !== hash(other)) fail('la copia no sigue igual', '');
      for (const c of sim.cars) prev.delete(c); void back;
    }
  }
  if (!sim.session.done) fail('la sesión no acaba', `${sim.session.phase} ${sim.cars.filter((c) => !c.finished && !c.retired).map(who).join('; ')}`);
  const cls = sim.classification();
  if (id === 'RACE') {
    const key = cls.map((c) => c.code).join(); if (done && done.map((c) => c.code).join() !== key) fail('clasificación cambia tras el final', `${done.map((c) => c.code)} -> ${key}`);
    if (new Set(cls).size !== 22) fail('clasificación incompleta', String(cls.length));
    const fin = cls.filter((c) => c.finished && !c.dsq && !c.retired);
    for (let k = 1; k < fin.length; k++) if (fin[k].lap > fin[k - 1].lap || (fin[k].lap === fin[k - 1].lap && fin[k].finishT < fin[k - 1].finishT)) fail('orden de meta incorrecto', `${fin[k - 1].code} ${fin[k - 1].lap}/${fin[k - 1].finishT.toFixed(1)} antes de ${fin[k].code} ${fin[k].lap}/${fin[k].finishT.toFixed(1)}`);
    for (const c of cls) { if (c.dsq && !c.mgr) fail('IA descalificada', `${c.code} ${[...c.tyre.used]}`); if (c.finished && !c.finishT) fail('acaba sin cruzar la meta', c.code); }
    if (cls.some((c) => c.stops > 5)) fail('demasiadas paradas', cls.filter((c) => c.stops > 5).map((c) => `${c.code} ${c.stops}`).join());
  }
  console.log(`${track} ${id} seed=${seed} ${wx} laps=${laps} ${mgr} simT=${sim.t.toFixed(0)} real=${((Date.now() - t0) / 1000).toFixed(0)}s abandonos=${sim.cars.filter((c) => c.retired).length} adel=${ev.overtake || 0} paradas=${ev.pitdone || 0} SC=${ev.scOut || 0} toques=${ev.contact || 0}`);
}
for (const [k, b] of bad) console.log(`  FALLO ${k} x${b.n}: ${b.txt}`);
process.exitCode = bad.size ? 1 : 0;
