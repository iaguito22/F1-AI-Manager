import assert from 'node:assert/strict';
import { Sim } from '../js/sim.js';
import { Manager } from '../js/manager.js';
import { buildTrack } from '../js/track.js';

const T = buildTrack('gp');
function duel({ rel = 5, lateral = 2.9, psi = 0, own = 0, speed = 67, exit = false } = {}) {
  const sim = new Sim(T, { seed: 7, raceLaps: 10 });
  const m = new Manager(sim, null, 'tan', {}, { headless: true });
  sim.weatherMode = 'dry';
  sim.startSession('RACE');
  sim.gridHold = false;
  sim.session.phase = 'green';
  sim.flag = 'GREEN';
  sim.t = 125;
  sim.raceStart = 0;
  const c = m.car, o = sim.cars.find(other => !other.mgr);
  const s = 140, d = c.line[T.idx(s)];
  assert.equal(T.zoneOf[T.idx(s)], -1);
  for (const [car, x, y, v] of [[c, s, d, 68], [o, s + rel, d + lateral, speed]]) {
    Object.assign(car, { s: x, d: y, v, dist: T.L + x, lap: 1, state: 'track', inPit: false,
      psi: 0, dev: 0, devTarget: 0, throttle: 1, brake: 0, targetAbs: d, nb: [] });
  }
  o.psi = psi; c.psi = own;
  c.nb.push({ o, rel });
  m.exec({ a: 'lev', i: c.i, x: 'fight', v: 'hard' });
  assert.equal(c.mgr.fight, 'hard');
  sim.think(c);
  // Reproducir la decisión de volver a la misma trazada con dos coches aún en paralelo.
  c.targetAbs = o.targetAbs;
  c.passOut = null;
  if (exit) { c.target = o; c.followGap = c.v * 0.32; }
  sim.physics(c);
  return c;
}

assert.equal(duel().brake, 0, 'Dos carriles libres');
assert.equal(duel({ psi: 0.04 }).brake, 0, 'El rival se está alejando de lado');
assert.ok(duel({ psi: -0.05 }).brake > 0, 'El rival se cruza');
assert.equal(duel({ lateral: 3.2, own: 0.05, speed: 64 }).brake, 0, 'Ya abierto y a su altura: no frena para volver detrás');
assert.equal(duel({ lateral: 3.2, own: 0.02, psi: -0.018, speed: 64 }).brake, 0, 'Los dos derivan un poco hacia el mismo carril');
assert.equal(duel({ rel: 11, lateral: 1.95, own: -0.06, speed: 58 }).brake, 0, 'Sale de detrás con hueco al llegar');
assert.ok(duel({ lateral: 0, rel: 12, speed: 40 }).brake > 0, 'Rival frenando delante');
const exit = duel({ lateral: 0, rel: 18, exit: true });
assert.equal(exit.brake, 0, 'Preparar la salida no exige un frenazo');
assert.ok(exit.throttle < 1, 'Levanta para dejar espacio');
console.log('OK: paralelo, separación, cruce, alcance y preparación de ataque');
