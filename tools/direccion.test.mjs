// La dirección vista desde dentro y desde fuera: suave, a su tiempo y en la dirección que toca.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../js/track.js';
import { Sim, DT } from '../js/sim.js';
import { drive, spinForces } from '../js/physics/dynamics.js';
import { newWheels, resetChassis } from '../js/physics/wheels.js';

const deg = 180 / Math.PI;
const hash = (sim) => sim.cars.map((c) => [c.s, c.d, c.v, c.beta, c.deltaSteer, c.steer, c.I?.kFb ?? 0].join()).join('|') + sim.rng.s;

test('Curvas y rectas: sin serrar el volante, y dos simulaciones iguales', () => {
  const T = buildTrack('gp'), A = new Sim(T, { seed: 11 }), B = new Sim(T, { seed: 11 });
  A.startSession('FP'); B.startSession('FP');
  const last = A.cars.map(() => null); let n = 0, turns = 0, straight = 0, sum = 0, wrong = 0, corner = 0;
  for (let q = 0; q < 240 / DT; q++) {
    A.step(); B.step();
    for (const c of A.cars) {
      const p = last[c.i];
      if (c.inPit || c.state !== 'track' || c.mistake || c.v < 15 || q < 90 / DT) { last[c.i] = null; continue; }
      const w = p ? (c.deltaSteer - p.d) / DT : 0;
      if (p) { n++; if (p.w * w < 0 && Math.abs(w - p.w) > 0.1) turns++; }
      const k = Math.abs(c.kl[T.idx(c.s)]);
      if (k < 1 / 1500) { straight++; sum += w * w; }
      if (Math.abs(c.ay) > 15) { corner++; if (c.deltaSteer * c.ay < 0) wrong++; }
      last[c.i] = { d: c.deltaSteer, w };
    }
  }
  assert.equal(hash(A), hash(B));
  assert.ok(n > 20000 && straight > 5000 && corner > 5000, `${n} ${straight} ${corner}`);
  assert.ok(turns / n / DT < 2, `inversiones por segundo: ${turns / n / DT}`);
  assert.ok(Math.sqrt(sum / straight) * deg < 2, `°/s en recta: ${Math.sqrt(sum / straight) * deg}`);
  assert.ok(wrong / corner < 0.02, `contravolante sin derrape: ${wrong / corner}`);
});

const mass = 850;
const chassis = (v) => {
  const car = { v, w: newWheels(), drv: { cons: 0.8 }, inPit: false, bank: 0, grade: 0, beta: 0 };
  resetChassis(car, mass); for (const w of car.w) { w.load *= 1.8; w.surf = -1; }
  return car;
};
test('Contravolante: si se va la zaga, las ruedas giran al lado contrario y se caza', () => {
  for (const side of [1, -1]) {
    const car = chassis(45); car.beta = side * 0.17; car.yawRate = side * 0.35;
    let peak = 0, step = 0;
    for (let q = 0; q < 2 / DT; q++) {
      const was = car.deltaSteer; drive(car, mass, 1.7, 0, 0, 0.6, false, DT);
      peak = Math.min(peak, car.deltaSteer * side); step = Math.max(step, Math.abs(car.deltaSteer - was));
    }
    assert.ok(peak < -0.05, `giro ${peak}`);
    assert.ok(step / DT < 2.5, `volante a ${step / DT} rad/s`);
    assert.ok(Math.abs(car.beta) < 0.02 && Math.abs(car.yawRate) < 0.05, `deriva ${car.beta}, guiñada ${car.yawRate}`);
  }
});
test('Trompo: contravolante mientras mira hacia delante y volante suelto al pasarse', () => {
  const car = chassis(50); car.beta = 0.6; car.yawRate = 1; car.w.forEach((w) => { w.base = 1; });
  for (let q = 0; q < 12; q++) spinForces(car, mass, 1.7, DT);
  assert.ok(car.deltaSteer < -0.1, `giro ${car.deltaSteer}`);
  car.beta = Math.PI; car.yawRate = 0;
  for (let q = 0; q < 60; q++) { car.beta = Math.PI; spinForces(car, mass, 1.7, DT); }
  assert.ok(Math.abs(car.deltaSteer) < 0.02, `giro ${car.deltaSteer}`);
});
