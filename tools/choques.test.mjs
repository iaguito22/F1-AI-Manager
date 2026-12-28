import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../js/track.js';
import { Sim } from '../js/sim.js';
import { snapshot, restore } from '../js/snapshot.js';

const T = buildTrack('gp');
let recta = 0; for (let i = 0, n = 0, b = 0; i < T.N; i++) { n = Math.abs(T.k[i]) < 1e-3 ? n + 1 : 0; if (n > b) { b = n; recta = T.wrap((i - n * 0.8) * T.ds); } }
function crash(o, kick) {
  const sim = new Sim(T, { seed: 3, raceLaps: 5 }); sim.startSession('RACE'); sim.session.phase = 'green';
  for (const c of sim.cars.slice(1)) c.out = true;
  const c = sim.cars[0]; Object.assign(c, { state: 'track', inPit: false, s: recta, d: 2, psi: 0, beta: 0, yawRate: 0, ...o });
  sim.retire(c, 'accidente', kick); return { sim, c };
}
const run = (sim, c, max = 1800) => { let n = 0; while (!c.parked && n++ < max) sim.physics(c); return n; };

test('Un accidente no frena el coche de golpe y acaba parado dentro de las barreras', () => {
  for (const o of [{ v: 60, psi: 0.26 }, { v: 50, psi: 0.8 }, { v: 45, psi: 0.4, beta: 1.4, yawRate: 2 }, { v: 45, psi: -0.5, beta: 2.7 }, { v: 82, psi: 0.1 }]) {
    const { sim, c } = crash(o); let last = c.d;
    assert.ok(c.v === o.v);
    for (let n = 0; n < 1800 && !c.parked; n++) {
      const v = c.v; sim.physics(c);
      assert.ok(Number.isFinite(c.s + c.d + c.fly + c.qw)); assert.ok(v - c.v < 14, 'frenazo'); assert.ok(Math.abs(c.d - last) < 1.6, 'salto de lado'); last = c.d;
    }
    assert.ok(c.parked); assert.equal(c.v, 0); assert.ok(Math.abs(c.d) < T.wallIn(c.s, Math.sign(c.d)));
    assert.ok(c.fly < 1.5);
  }
});
test('El golpe fuerte arranca ruedas y abolla; frenar sin tocar nada, no', () => {
  const a = crash({ v: 50, psi: 0.8 }); run(a.sim, a.c); assert.ok(a.c.lost > 0); assert.ok(a.c.dentF > 0.5); assert.equal(a.c.parts.fw, 1);
  const b = crash({ v: 60 }); run(b.sim, b.c); assert.equal(b.c.lost, 0); assert.equal(b.c.dentF, 0); assert.ok(Math.abs(b.c.fly) < 0.01);
});
test('La copia del multijugador a mitad de accidente sigue igual', () => {
  const { sim, c } = crash({ v: 55, psi: 0.6 }, { wheel: 0, up: 2, roll: 2 }); for (let i = 0; i < 40; i++) sim.physics(c);
  const other = new Sim(T, { seed: 3, raceLaps: 5 }); restore(other, JSON.parse(JSON.stringify(snapshot(sim)))); const o = other.cars[0];
  run(sim, c); run(other, o); assert.deepEqual([o.s, o.d, o.fly, o.qx, o.lost], [c.s, c.d, c.fly, c.qx, c.lost]);
});
test('La grúa saca al que se queda en la pista, y el garaje lo deja nuevo', () => {
  const { sim, c } = crash({ v: 12, d: 1 }, { wheel: 0 }); run(sim, c); assert.ok(Math.abs(c.d) < T.hwAt(c.s) + 2.4);
  c.lift = true; for (let i = 0; i < 60 * 60; i++) sim.physics(c);
  assert.ok(Math.abs(c.d) > T.wallIn(c.s, Math.sign(c.d)) + 2.8); assert.ok(Math.abs(c.fly) < 0.01);
  sim.enterGarage(c); assert.deepEqual([c.wreck, c.lost, c.qw, c.dentF, c.fly], [null, 0, 0, 0, 0]);
});
test('La avería se aparta avanzando, sin deslizarse de lado en parado', () => {
  const { sim, c } = crash({ v: 0 }); Object.assign(c, { wreck: null, parked: false, retiredWhy: 'avería', qx: 0, qy: 0, qz: 0, qw: 0, v: 40 });
  while (!c.parked) { const d = c.d, v = c.v; sim.physics(c); assert.ok(Math.abs(c.d - d) <= 0.21 * v / 60 + 0.02); }
});
