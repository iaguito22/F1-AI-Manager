import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack, CIRCUITS } from '../js/track.js';
import { Sim } from '../js/sim.js';

function session(id, phase) {
  const sim = new Sim(buildTrack(id), { only: 'VER', seed: 5, noShuffle: true });
  sim.weatherMode = 'dry';
  sim.noWind = true;
  sim.startSession(phase);
  return sim;
}

test('clasificación sin tráfico: llega a meta a fondo desde el primer intento en cada circuito', () => {
  for (const id of Object.keys(CIRCUITS)) {
    const sim = session(id, 'Q1'), c = sim.cars[0], speeds = [];
    while (sim.t < 400 && speeds.length < 2) {
      const prev = c.s, kind = c.lapKind;
      sim.step();
      if (c.inPit || c.state !== 'track' || prev < sim.T.L - 5 || c.s > 5) continue;
      if (!speeds.length) {
        assert.equal(kind, 'out', id);
        assert.equal(c.lapKind, 'push', id);
        assert.equal(c.laps.length, 0, id);
        assert.equal(c.ersMode, 'boost', id);
        assert.ok(c.throttle > .98, id);
      }
      speeds.push(c.v * 3.6);
    }
    assert.equal(speeds.length, 2, id);
    assert.ok(speeds[0] >= speeds[1] - 5, id + ' km/h: ' + speeds.join(' / '));
  }
});

test('prepara la última curva solo si viene una lanzada y respeta las órdenes del muro', () => {
  const sim = session('duna', 'Q3'), c = sim.cars[0];
  Object.assign(c, { state: 'track', lapKind: 'out', inPit: false, s: sim.T.zones.at(-1).a - 1 });
  assert.equal(sim.isQualiLaunch(c), false);
  c.s = sim.T.L - 100;
  for (const kind of ['out', 'outFast', 'cool']) {
    c.lapKind = kind;
    assert.equal(sim.isQualiLaunch(c), true);
  }
  c.mgr = { nextLap: 'cool', ers: 'charge' };
  assert.equal(sim.isQualiLaunch(c), false);
  c.mgr.nextLap = 'push';
  assert.equal(sim.isQualiLaunch(c), true);
  sim.energy(c, [], true, 400);
  assert.equal(c.ersMode, 'charge');
  c.pitReq = true;
  assert.equal(sim.isQualiLaunch(c), false);
  c.pitReq = false;
  sim.session.phase = 'flag';
  assert.equal(sim.isQualiLaunch(c), false);
  sim.session.phase = 'run';
  sim.session.id = 'FP';
  assert.equal(sim.isQualiLaunch(c), false);
});
