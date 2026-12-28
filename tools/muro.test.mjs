import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../js/track.js';
import { Sim } from '../js/sim.js';
import { Manager } from '../js/manager.js';

const track = buildTrack('gp');
function muro(id = 'RACE') {
  const sim = new Sim(track, { seed: 21, raceLaps: 8 });
  const M = new Manager(sim, null, 'tan', { speed: 1 }, { headless: true });
  sim.startSession(id);
  sim.autoMgr = true;
  const c = M.cars[0];
  return { sim, M, c, i: c.i };
}

test('descarta coches inexistentes y gomas desconocidas sin pedir box', () => {
  const { M, c, i } = muro();
  const antes = M.wallState(c);
  for (const j of [-1, 99, 'length']) M.exec({ a: 'stop', i: j });
  M.exec({ a: 'stop', i, v: 'X' });
  assert.deepEqual(M.wallState(c), antes);
  M.exec({ a: 'op', i, op: ['stopNow', i, 'X'] });
  M.exec({ a: 'op', i, op: ['multi', i, [['set', i, 'pace', 'push'], ['stopNow', i, 'X']]] });
  assert.deepEqual(M.wallState(c), antes);
  assert.ok(!c.pitReq);
});
