// Con tráfico no se frena sin motivo: al entrar en la zona de una curva, con hueco de lado, cediendo o en clasificación.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../js/track.js';
import { Sim } from '../js/sim.js';

const T = buildTrack('cascade');
// Dos coches llegando a T12, 100 m antes de su frenada (la zona de la curva ya ha empezado)
function follow({ phase = 'RACE', s = T.zones[11].a + 3, rel = 14, lateral = 0, v = 92, vo = 88, give = false, same = true } = {}) {
  const sim = new Sim(T, { seed: 7, raceLaps: 10, noShuffle: true });
  sim.weatherMode = 'dry'; sim.startSession(phase); sim.gridHold = false; sim.session.phase = phase === 'RACE' ? 'green' : 'run'; sim.flag = 'GREEN'; sim.t = 125; sim.raceStart = 0;
  const [c, o] = sim.cars, d = c.line[T.idx(s)];
  for (const [car, x, y, w] of [[c, s, d, v], [o, s + rel, d + lateral, vo]]) Object.assign(car, { s: x, d: y, v: w, dist: T.L + x, lap: 1, lapKind: phase === 'RACE' ? 'race' : 'push', lapClean: true,
    state: 'track', inPit: false, psi: 0, dev: 0, devTarget: 0, throttle: 1, brake: 0, targetAbs: same ? d : y, nb: [] });
  c.nb.push({ o, rel }); if (give) c.giveWay = o;
  assert.ok(c.vprof[T.idx(s)] > v + 2, 'su plan aún va a fondo');
  sim.physics(c); return c;
}

test('detrás de otro no frena antes de llegar a la frenada', () => {
  for (const phase of ['RACE', 'Q1']) assert.equal(follow({ phase }).brake, 0, phase);
});
test('un coche ya lento en el vértice, a 85 m, no le hace frenar todavía', () => {
  assert.equal(follow({ rel: 85, vo: 45 }).brake, 0);
});
test('con hueco de lado pasa en vez de frenar, aunque los dos vayan a la misma trazada', () => {
  assert.equal(follow({ rel: 9, lateral: 3.2, vo: 82 }).brake, 0);
});
test('ceder la curva con el otro separado de lado no es clavar el freno', () => {
  assert.equal(follow({ rel: 3, lateral: 4, vo: 91, give: true, same: false }).brake, 0);
});
test('sigue frenando si de verdad se lo va a comer', () => {
  assert.ok(follow({ rel: 9, vo: 70 }).brake > 0.3);
  assert.ok(follow({ phase: 'Q1', rel: 9, vo: 70 }).brake > 0.3);
});
