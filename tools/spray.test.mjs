import test from 'node:test';
import assert from 'node:assert/strict';
import { LANES, laneOf } from '../js/physics/trackstate.js';
import { sprayWater, mistFraction } from '../js/show/spray.js';

test('el spray sigue el agua de las dos rodadas incluso en un tramo seco de un circuito mojado', () => {
  const car = { s: 7, d: 1 };
  const wat = new Float32Array(LANES * 2);
  const sim = { T: { wrap: s => s }, track: { wat, n: 2, step: 20 }, wx: { wet: .8 } };
  wat[laneOf(car.d + .8)] = .25;
  wat[laneOf(car.d - .8)] = .75;
  assert.equal(sprayWater(sim, car), .5);
  car.s += 20;
  assert.equal(sprayWater(sim, car), 0);
  car.inPit = true;
  assert.equal(sprayWater(sim, car), .4);
});

test('la bruma sube con la lluvia local y disminuye al parar, hasta desaparecer en seco', () => {
  const sim = { wx: { rain: 1 }, rainCell: s => s < 20 ? .1 : 1 };
  const car = { s: 0 };
  assert.equal(mistFraction(sim, car, 0), 0);
  assert.ok(Math.abs(mistFraction(sim, car, .1) - .1) < 1e-6);
  const light = mistFraction(sim, car, .8);
  car.s = 25;
  assert.equal(mistFraction(sim, car, 1), 1);
  assert.ok(mistFraction(sim, car, .8) > light);
  sim.wx.rain = 0;
  assert.ok(mistFraction(sim, car, .8) > 0 && mistFraction(sim, car, .8) < light);
});
