import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../js/track.js';
import { Sim } from '../js/sim.js';

const T = buildTrack('gp');
function entrada(c, sim, agua) {
  Object.assign(sim.wx, { line: agua, wet: agua, rain: agua, target: agua });
  Object.assign(c, { wetEst: agua, s: T.wrap(T.pit.decide - 79), wxBias: 0, wxRead: 0.3 });
  c.idx = T.idx(c.s);
  sim.timing(c, T.wrap(c.s - 2), c.dist - 2, c.idx);
  return c.wxC;
}

test('revisa el agua antes de la entrada, en ambos sentidos, sin dar órdenes al muro', () => {
  const sim = new Sim(T, { seed: 1, raceLaps: 8 });
  sim.weatherMode = 'dry';
  sim.startSession('RACE'); sim.session.phase = 'green';
  const [a, b, muro, fin, reciente] = sim.cars;
  for (const c of sim.cars) Object.assign(c, { lap: 2, pitReq: false, tyre: { ...c.tyre, c: 'M' } });
  b.tyre.c = reciente.tyre.c = 'I';
  reciente.stops = 1;
  reciente.tyre.age = 0;
  muro.mgr = {};
  fin.lap = 7;
  assert.equal(entrada(a, sim, 0.65), 'I');
  assert.equal(a.pitReq, true);
  assert.equal(entrada(b, sim, 0), 'slick');
  for (const c of [muro, fin]) assert.equal(entrada(c, sim, 0.7), null);
  assert.equal(entrada(reciente, sim, 0.12), null);
});
