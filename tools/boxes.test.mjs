import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../js/track.js';
import { Sim } from '../js/sim.js';
import { TEAMS } from '../js/teams.js';

const T = buildTrack('gp');
function carrera() {
  const sim = new Sim(T, { seed: 13, raceLaps: 8 });
  sim.weatherMode = 'dry';
  sim.startSession('RACE');
  sim.rng = () => 0.5;
  return sim;
}

test('solo espera a quien va a pasar por delante del box, incluso al cruzar la meta', () => {
  const sim = carrera();
  const coche = (i) => sim.cars.find(c => c.team === TEAMS[i]);
  const c = coche(5), otro = coche(4);
  Object.assign(c, { inPit: true, pitPhase: 'stop', s: T.pit.boxes[5].s, pitT: 5, stopTime: 3 });
  Object.assign(otro, { inPit: true, v: T.pit.speed });
  let sale = false;
  sim.endStop = () => { sale = true; };
  for (const [fase, equipo, distancia, esperado] of [
    ['out', 4, 15, true], ['out', 4, 50, false], ['out', 3, 95, true], ['in', 4, 65, true],
    ['in', 6, 95, true], ['in', 6, 70, true], ['in', 6, 68, false], ['in', 6, 15, false],
  ]) {
    sale = false;
    otro.s = T.wrap(c.s - distancia);
    otro.pitPhase = fase;
    otro.team = TEAMS[equipo];
    sim.pitTarget(c, 0);
    assert.equal(sale, esperado);
  }
});

test('un golpe no da la orden de entrada por el muro', () => {
  const sim = carrera(), [c, otro] = sim.cars;
  c.mgr = {};
  sim.rebuildProfile = () => {};
  sim.contact(c, otro, 9);
  assert.ok(c.dmg > 0.42);
  assert.equal(c.pitReq, false);
});

for (const causa of ['pinchazo', 'golpe']) test('la última vuelta cancela la entrada por ' + causa, () => {
  const sim = carrera(), [c, otro] = sim.cars;
  c.lap = 6;
  c.tyre.used.add('I');
  if (causa === 'pinchazo') sim.cutTyre(c, 0);
  else sim.contact(c, otro, 9);
  assert.equal(c.pitReq, true);
  c.lap++;
  sim.pitDecision(c);
  assert.equal(c.pitReq, false);
  sim.t += 3;
  sim.contact(c, otro, 9);
  assert.equal(c.pitReq, false);
});

test('la llovizna respeta las distintas vueltas del plan si falta compuesto', () => {
  const sim = carrera();
  sim.wx.rain = 0.1;
  for (const vuelta of [4, 5]) {
    const c = sim.cars[vuelta];
    c.lap = vuelta - 1;
    c.strategy.stints = [{ c: c.tyre.c, to: vuelta }, { c: 'S', to: 8 }];
    sim.pitDecision(c);
    assert.equal(c.pitReq, true);
  }
});

test('en la última solo puede cumplir el reglamento si su box queda antes de meta', () => {
  const sim = carrera();
  for (const i of [0, 10]) {
    const c = sim.cars.find(c => c.team === TEAMS[i]);
    c.lap = 7;
    sim.pitDecision(c);
    assert.equal(c.pitReq, i === 0);
  }
});

test('al cruzar la meta dentro de boxes conserva la goma de agua solicitada', () => {
  const sim = carrera(), c = sim.cars.find(c => c.team === TEAMS[10]);
  Object.assign(c, { lap: 7, inPit: true, pitPhase: 'in', pitReq: true, wxC: 'I' });
  sim.pitDecision(c);
  sim.endStop(c);
  assert.equal(c.tyre.c, 'I');
});

test('en una parada obligatoria con pista mojada cambia los lisos del plan', () => {
  const sim = carrera(), c = sim.cars[0];
  c.lap = 6;
  sim.wx.line = 0.4;
  sim.wx.rain = 0.1;
  sim.pitDecision(c);
  assert.equal(c.pitReq, true);
  sim.endStop(c);
  assert.equal(c.tyre.c, 'I');
});

test('si se detiene justo antes de la marca no salta al carril rápido al arrancar', () => {
  const sim = carrera(), c = sim.cars.find(c => c.team === TEAMS[5]);
  Object.assign(c, { inPit: true, pitPhase: 'out', s: T.pit.boxes[5].s - 0.5, d: T.pit.d - 3.5 });
  const antes = c.d;
  sim.pitLateral(c);
  assert.equal(c.d, antes);
});
