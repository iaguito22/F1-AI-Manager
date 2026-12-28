// Pruebas de pelea: node tools/duelos.test.mjs (≈20 s). Las de recta en paralelo están en duelo-recta.mjs.
import assert from 'node:assert/strict';
import { Sim } from '../js/sim.js'; import { Manager } from '../js/manager.js'; import { buildTrack } from '../js/track.js';

const tracks = Object.fromEntries(['night', 'gp', 'mount'].map((t) => [t, buildTrack(t)]));
const race = (t, seed, laps = 4) => { const s = new Sim(tracks[t], { seed, raceLaps: laps }); s.weatherMode = 'dry'; s.startSession('RACE'); return s; };

// 1. Las trazadas de ataque entran en rampa: ningún nodo salta más que la rampa y el modelo no las ve ruinosas
for (const t of Object.keys(tracks)) {
  const sim = race(t, 5), T = sim.T, c = sim.cars[0], costs = [];
  T.zones.forEach((_, z) => { for (const type of ['inside', 'outside', 'cutback']) {
    const e = sim.altEntry(c, z, type);
    for (let j = 1; j < e.dv.length; j++) assert.ok(Math.abs(e.dv[j] - e.dv[j - 1]) < 2.2, `${t} ${z} ${type}: escalón en la trazada`);
    const x = Float64Array.from(c.kb.nodes), base = sim.modelTime(c, x, z), [lo, hi] = sim.zRange[z], v = sim.altNodes(c, z, type, e);
    for (let j = lo; j <= hi; j++) x[j % x.length] = v[j - lo];
    costs.push(sim.modelTime(c, x, z) - base);
  } });
  costs.sort((a, b) => a - b);
  assert.ok(costs[costs.length >> 1] < 1.2, `${t}: coste mediano ${costs[costs.length >> 1].toFixed(2)} s`);
}

// 2. Desde lejos nadie se compromete con una trazada de ataque; cerca, sí
{
  const T = tracks.night, z = T.zones.findIndex((q, k) => T.zoneOf[T.idx(q.a - 150)] < 0 && T.corners[k].radius < 80);
  const at = (rel) => {
    const sim = race('night', 5); sim.gridHold = false; sim.session.phase = 'green'; sim.flag = 'GREEN'; sim.t = 125; sim.raceStart = 0;
    const [c, o] = sim.cars, s = T.wrap(T.zones[z].a - 60);
    for (const [car, x] of [[c, s], [o, s + rel]]) Object.assign(car, { s: T.wrap(x), d: car.line[T.idx(x)], v: 70, dist: T.L + x, lap: 1, state: 'track', inPit: false, psi: 0, dev: 0, devTarget: 0, throttle: 1, brake: 0, nb: [] });
    c.v = 72; c.nb.push({ o, rel }); c.atk = { type: 'inside', z, o };
    for (const type of ['inside', 'outside', 'cutback']) sim.practiseAlt(c, z, type, 1);
    c.drv = { ...c.drv, agg: 0.9 }; sim.think(c); return c;
  };
  assert.equal(at(45).alt, null, 'a 45 m no se tira'); assert.equal(at(9).mode, 'attack'); assert.ok(at(9).alt, 'a 9 m, sí');
  assert.ok(at(9).lunge > 0 && at(9).lunge < 6, 'por dentro y a tiro apura unos metros'); assert.equal(at(45).lunge, 0);
}

// 3. Activar Agresivo en plena recta no hace frenar (muchas situaciones reales, dos circuitos)
for (const t of ['night', 'gp']) {
  const sim = new Sim(tracks[t], { seed: 11, raceLaps: 4 }), m = new Manager(sim, null, 'tan', {}, { headless: true }), T = sim.T; let tried = 0, on = -9, held = 0;
  sim.weatherMode = 'dry'; sim.startSession('RACE'); sim.gridHold = false; sim.autoMgr = true;
  const c = m.car, straight = () => { const i = T.idx(c.s), z = T.zoneOf[i]; return z < 0 && Math.abs(T.k[i]) < 0.0015 && T.ahead(c.s, T.corners[T.nextCorner[i]].sIn) > c.v * c.v / 60 + 110 && c.vprof[T.idx(c.s + 5)] > c.v + 1; };
  while (!sim.session.done && !c.finished && sim.t < 420) {
    const near = c.nb.some((e) => e.rel > 0 && e.rel < 45);
    if (sim.flag === 'GREEN' && sim.t > sim.raceStart + 30 && straight() && near && sim.t - on > 3) { c.mgr.fight = 'normal'; m.exec({ a: 'lev', i: c.i, x: 'fight', v: 'hard' }); assert.equal(c.mgr.fight, 'hard'); on = sim.t; tried++; held = 0; }
    sim.step();
    if (sim.t - on < 1 && straight() && sim.flag === 'GREEN' && !c.mistake && !c.finished && !c.inPit && !c.pitReq && !sim.yellowAt(c.s) && c.brake > 0.1) { held++; assert.ok(held < 6, `${t}: frena en recta al activar Agresivo t=${sim.t.toFixed(1)} s=${c.s | 0}`); }
  }
  assert.ok(tried > 5, `${t}: solo ${tried} activaciones`); console.log(t, 'activaciones de Agresivo en recta:', tried);
}

// 4. Acabar un asalto de batería no borra el rato que lleva detrás del mismo
{
  const sim = race('gp', 5), [c, o] = sim.cars; sim.flag = 'GREEN'; Object.assign(c, { v: 60, dist: 5000, ers: 0.1, ersPlan: 'asalto', stuckO: o, stuckT: 80, fedT: 80, target: o }); o.dist = 5020;
  sim.energy(c, [{ o, rel: 20 }], true, 500);
  assert.equal(c.ersPlan, null); assert.equal(c.stuckT, 0); assert.ok(c.fedT > 80 && sim.fedUp(c) > 0.5, 'el hartazgo sobrevive al asalto');
}

// 5. Misma semilla, misma carrera
const run = () => { const s = race('mount', 21, 3); let n = 0; s.on((e) => { if (e.type === 'overtake') n++; }); while (!s.session.done) s.step(); return JSON.stringify([n, s.t, s.rng.s, s.cars.map((c) => [c.dist, c.d, c.v, c.tyre.wear, c.ers])]); };
assert.equal(run(), run(), 'determinismo');
// 6. Le cierran el interior con la trazada de ataque ya puesta: cambia si cabe y, si no cabe, sigue con la suya
for (const fits of [true, false]) {
  const sim = race('gp', 5), [c, o] = sim.cars, z = 0, T = sim.T; sim.rng = () => 0;
  Object.assign(c, { mode: 'attack', target: o, s: T.wrap(T.corners[z].sIn - 200), v: 80, feint: null, feintT: sim.t, alt: { z, type: 'inside' }, atk: { type: 'inside', z, o } });
  Object.assign(o, { s: T.wrap(c.s + 9), defMoved: true, cover: 1 }); let said = 0; sim.on((e) => { if (e.type === 'rethink') said++; });
  sim.setAlt = (q, zz, type) => { if (fits) q.alt = { z: zz, type }; else q.atk.late = true; };
  sim.mindGames(c, true, 200, 100);
  assert.equal(c.atk.type !== 'inside', fits); assert.equal(c.alt.type, c.atk.type); assert.equal(said, fits ? 1 : 0); assert.ok(!c.atk.late);
}

// 7. Con una rueda pinchada vuelve a boxes a buen paso (llegó a quedarse a 43 km/h) y sin dar por bloqueo cada vuelta de rueda
{
  const sim = race('gp', 5); let n = 0, low = 99, locks = 0; while (sim.raceStart == null || sim.t < sim.raceStart + 60 || sim.flag !== 'GREEN') sim.step();
  const c = sim.cars.find((q) => !q.retired && !q.inPit); sim.cutTyre(c, 1); sim.on((e) => { if (e.type === 'lockup' && e.car === c) locks++; });
  while (n++ < 60 * 40 && !c.inPit && !c.retired) { sim.step(); if (n > 600 && c.vprof[sim.T.idx(c.s)] > 60) low = Math.min(low, c.v); }
  assert.ok(low > 22 && low < 99, `pinchado va a ${low.toFixed(1)} m/s en recta`); assert.ok(locks <= 1, `${locks} bloqueos`);
}
console.log('OK: trazadas de ataque, distancia para comprometerse, activación de Agresivo y determinismo');
