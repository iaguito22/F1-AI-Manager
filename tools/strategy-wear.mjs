// Compara la previsión en pista con la medición al cruzar la meta.
import assert from 'node:assert/strict';
import { Sim } from '../js/sim.js';
import { Manager } from '../js/manager.js';
import { buildTrack } from '../js/track.js';
import { CLIFF, lapLoss } from '../js/sim/goma.js';

const sim = new Sim(buildTrack('gp'), { seed: 7, raceLaps: 10 });
sim.weatherMode = 'dry';
const m = new Manager(sim, null, 'tan', {}, { headless: true }), c = m.car;
c.mgr.draft = [{ c: 'M', from: 0, to: 5 }, { c: 'H', from: 5, to: 10 }];
sim.startSession('RACE');
const project = () => m.project(c, m.plan(c));
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-8, `${x} frente a ${y}`);
close(project()[1].w, c.tyre.wear + m.wpl(c, 'M'));
assert.ok(m.stratHTML(c).includes(Math.round(CLIFF * 100) + ' %'));
const normal = project()[1].w;
for (const pace of ['push', 'save']) {
  c.mgr.pace = pace;
  close(project()[1].w, normal);
  assert.equal(c.mgr.pace, pace);
}
sim.gridHold = false;
while (sim.session.phase !== 'green' && sim.t < 20) sim.step();
assert.equal(sim.session.phase, 'green');
for (const pace of ['push', 'save', 'normal']) {
  c.mgr.pace = pace;
  close(m.rates(c).M[1], m.wpl(c, 'M'));
}
const forecast = new Map();
while (!sim.session.done && sim.t < 1400 && !c.finished && !c.retired) {
  sim.step();
  if (c.lap === 4 && !c.inPit && !c.mgr.stopNow && !c.stint) m.exec({ a: 'stop', i: c.i, v: 'H' });
  if (c.lap < 0 || c.inPit || c.lap >= 10) continue;
  const f = c.s / sim.T.L, lap = c.lap + 1;
  if (f < 0.9 || forecast.has(lap)) continue;
  const expected = project()[lap].w, rate = m.wpl(c, c.tyre.c);
  close(expected, c.tyre.wear + (1 - f) * rate);
  const R = m.rates(c, c.lap, f);
  close(m.cost(c, [{ c: c.tyre.c, to: lap }], c.tyre.wear, c.lap, R),
    (1 - f) * lapLoss(sim.T, c.tyre.c, (expected + c.tyre.wear) / 2, sim.wx.line));
  assert.doesNotMatch(m.stratHTML(c), /NaN|Infinity/);
  forecast.set(lap, expected);
}
assert.ok(c.finished && forecast.has(4) && forecast.has(10));
assert.equal(c.mgr.stopsLog[0].lap, 5);
close(project()[5].w, c.mgr.stopsLog[0].wear);
for (const [lap, estimate] of forecast) {
  const actual = project()[lap].w;
  console.log(lap, (estimate * 100).toFixed(1), (actual * 100).toFixed(1));
  assert.ok(Math.abs(estimate - actual) < 0.015);
}
