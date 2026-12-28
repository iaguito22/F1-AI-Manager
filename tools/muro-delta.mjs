import assert from 'node:assert/strict';
import { Sim } from '../js/sim.js';
import { Manager } from '../js/manager.js';
import { buildTrack } from '../js/track.js';
import { Dock } from '../js/hud/dock.js';

const sim = new Sim(buildTrack('gp'), { seed: 7, raceLaps: 6 });
const m = new Manager(sim, null, 'tan', {}, { headless: true });
const dock = Object.assign(Object.create(Dock.prototype), { M: m });
for (const id of ['FP', 'Q1', 'RACE']) {
  sim.startSession(id);
  sim.gridHold = false;
  for (const c of m.cars) {
    assert.equal(c.deltaOwn, null);
    if (id === 'RACE') continue;
    Object.assign(c.mgr.next, { kind: 'long', laps: 4 });
    m.goOut(c);
  }
  const personal = new Set(), leader = new Set();
  while (!sim.session.done && sim.t < 650 && personal.size < 2) {
    sim.step();
    for (const c of m.cars) {
      if (Number.isFinite(c.deltaOwn) && !personal.has(c.code)) {
        assert.match(dock.lapDelta(c, id === 'RACE'), /Δ mejor/);
        personal.add(c.code);
      }
      if (Number.isFinite(c.delta)) leader.add(c.code);
    }
  }
  assert.equal(personal.size, 2);
  if (id !== 'RACE') assert.equal(leader.size, 2);
  console.log(id, 'Delta personal', ...personal, 'Delta P1', ...leader);
}
