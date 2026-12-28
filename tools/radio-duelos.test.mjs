import assert from 'node:assert/strict';
import { Sim } from '../js/sim.js';
import { buildTrack } from '../js/track.js';
import { Radio } from '../js/radio.js';

const sim = new Sim(buildTrack('mount'), { seed: 21, raceLaps: 5 });
sim.weatherMode = 'dry';
sim.startSession('RACE');
const radio = Object.assign(Object.create(Radio.prototype), {
  sim, dir: {}, app: {}, last: new Map(), q: []
});
const counts = {};
sim.on(e => {
  if (!['rethink', 'energy', 'feint', 'overtake'].includes(e.type)) return;
  const key = e.reason || e.type;
  counts[key] = (counts[key] || 0) + 1;
  if (key === 'retry') {
    const notes = e.car.duelNotes.get(e.other);
    assert.ok([...notes.values()].some(n => n.last !== e.plan && n.reported === e.car.lap));
  }
  radio.dir.focus = e.car;
  radio.q = [];
  radio.onEvent(e);
  for (const msg of radio.q) {
    assert.equal(msg.car, e.car);
    assert.equal(msg.prio, 0);
    assert.doesNotMatch(JSON.stringify(msg.lines), /undefined/);
    counts.radios = (counts.radios || 0) + 1;
  }
});
while (!sim.session.done) sim.step();
console.log(counts);
assert.ok(counts.retry && counts.radios);
sim.startSession('RACE');
assert.ok(sim.cars.every(c => c.duelNotes.size === 0));

const [car, other, spectator] = sim.cars;
sim.flag = 'GREEN';
Object.assign(radio, { gap: 0, q: [], last: new Map() });
radio.dir.focus = spectator;
const pass = { type: 'overtake', car, other, how: 'pista', where: 'frenada' };
radio.onEvent(pass);
assert.equal(radio.q.length, 0);
radio.dir.focus = other;
radio.onEvent(pass);
assert.match(radio.q[0].lines[0][1], /frenada/);
radio.dir.focus = car;
radio.update(0.1, 1);
assert.equal(radio.q.length, 0);
radio.onEvent(pass);
radio.say(car, [['e', 'Box']], 3);
assert.equal(radio.q.shift().prio, 3);
car.brake = 1;
radio.update(0.1, 1);
assert.equal(radio.q.length, 1);
sim.t += 8;
radio.update(0.1, 1);
assert.equal(radio.q.length, 0);
