import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Replay } from '../js/replay.js';

test('La repetición de boxes interpola el reloj y restaura la carrera', t => {
  // La barra de reproducción se construye incluso al probar sólo el búfer.
  const dom = { appendChild() {}, addEventListener() {} };
  globalThis.document = { createElement: () => ({ addEventListener() {} }), getElementById: () => dom, body: dom };
  t.after(() => { delete globalThis.document; });
  const car = {
    i: 0, s: 120, pitT: 1, stopTime: 2.5, stint: 1, tyre: { c: 'S' }, inPit: true,
    pitPhase: 'stop', state: 'track', w: Array.from({ length: 4 }, () => ({ wear: .5, omega: 0 })),
  };
  const sim = { cars: [car], session: {}, t: 0, on() {}, T: { wrap: s => s, rel: (x, y) => y - x } };
  const replay = new Replay({}, sim, {});
  replay.record();
  sim.t = .05;
  car.pitT = 1.05;
  replay.record();

  Object.assign(car, { pitT: 0, stopTime: 0, stint: 2, inPit: false });
  Object.assign(car.w[0], { wear: .1, omega: 85 });
  replay.apply(.025);
  assert.ok(Math.abs(car.pitT - 1.025) < .001);
  assert.deepEqual([car.stopTime, car.stint, car.w[0].omega, car.w[0].wear], [2.5, 1, 0, .5]);
  replay.restore();
  assert.deepEqual([car.pitT, car.stopTime, car.stint, car.w[0].omega, car.w[0].wear], [0, 0, 2, 85, .1]);
});
