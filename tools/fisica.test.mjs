// El chasis obedece a la física y se queda en los márgenes de un Fórmula 1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pad, newCar, step, settle, launch, stopFrom, skid, DT, G } from './fisica.mjs';
import { aquaplane } from '../js/physics/chassis.js';
import { magic, magicExact, inverse } from '../js/physics/tyreModel.js';
import { padMu, powerAt } from '../js/physics/spec.js';

const T = pad(), near = (x, a, b, what) => assert.ok(x >= a && x <= b, `${what}: ${x} fuera de ${a}…${b}`);
const sum = (c) => c.w.reduce((a, w) => a + w.load, 0);

test('La curva de la goma: pico en 1, cae deslizando y la tabla es fiel', () => {
  near(magic(1), 0.998, 1.0001, 'pico'); near(magic(9), 0.7, 0.8, 'deslizando');
  for (let x = 0; x < 10; x += 0.0137) assert.ok(Math.abs(magic(x) - magicExact(x)) < 2e-4);
  for (let y = 0; y < 0.98; y += 0.05) assert.ok(Math.abs(magic(inverse(y)) - y) < 0.02);
});
test('Peso y transferencia: lo que dicen los apoyos es lo que dicta la estática', () => {
  const c = newCar(12); settle(T, c, 180); near(sum(c) / (818 * G), 0.98, 1.08, 'peso');
  const k = newCar(40); settle(T, k); for (let q = 0; q < 240; q++) { k.v = 40; step(T, k, 1.5, 20); }
  // ΣF·altura = Σ(carga·brazo)
  const m = k.w.reduce((a, w) => a - w.load * w.y, 0), f = k.ayLoad * 818 * 0.295;
  near(m / f, 0.93, 1.07, 'momento de balanceo');
  assert.ok(k.w[1].load > 2 * k.w[0].load && k.roll < 0, 'se apoya fuera y se inclina hacia fuera');
});
test('Suspensión y suelo: a más velocidad más bajo, al frenar clava el morro', () => {
  const h = [30, 60, 90].map((v) => { const c = newCar(v); settle(T, c, 180); return c.rideHeight; });
  assert.ok(h[0] > h[1] && h[1] > h[2] && h[2] > 0, h.join());
  const c = newCar(70); settle(T, c); const p = c.pitch, f = c.w[0].load + c.w[1].load; for (let q = 0; q < 18; q++) step(T, c, -40, 0);
  assert.ok(c.pitch > p + 0.002 && c.w[0].load + c.w[1].load > f, `cabeceo ${p} → ${c.pitch}`);
});
test('Prestaciones de un Fórmula 1', () => {
  const a = Object.fromEntries(launch(T, 300).out); near(a[100], 2.2, 3, '0-100'); near(a[200], 4.5, 6, '0-200'); near(a[300], 10, 14.5, '0-300');
  const b = stopFrom(T, 300); near(b.dist, 95, 145, 'frenada desde 300 (m)'); near(b.peak, 4.6, 6.8, 'pico de frenada (g)');
  near(skid(T, 80).g, 1.6, 2.4, 'g a 80'); near(skid(T, 280).g, 4.5, 6, 'g a 280');
});
test('Pasarse de freno bloquea y alarga la frenada; pasarse de gas patina', () => {
  const ok = stopFrom(T, 200, 1), c = newCar(200 / 3.6), s0 = c.s; let lock = 0;
  for (let q = 0; q < 900 && c.v > 2; q++) { c.brakeLift = 0; step(T, c, -70, 0); lock = Math.max(lock, c.lock); }
  assert.ok(lock > 0.7, `bloqueo ${lock}`); assert.ok(c.s - s0 > ok.dist * 1.1, `${c.s - s0} frente a ${ok.dist}`);
  assert.ok(c.w[0].flat > 0.02, 'plano en la goma');
  const g = newCar(15); let spin = 0; for (let q = 0; q < 60; q++) { step(T, g, 26, 0); spin = Math.max(spin, g.wheelspin); } assert.ok(spin > 0.15, `patinazo ${spin}`);
});
test('Frenos, motor y agua', () => {
  assert.ok(padMu(100) < 0.85 && padMu(550) === 1 && padMu(1100) < 0.85); assert.ok(powerAt(11500) === 1 && powerAt(8000) < 0.9 && powerAt(13000) === 0);
  const b = stopFrom(T, 320); near(b.car.w[0].brakeT, 650, 1150, 'disco (°C)'); assert.ok(b.car.w[0].brakeT > b.car.w[2].brakeT);
  assert.ok(aquaplane('M', 0.5, 80, 22) < aquaplane('I', 0.5, 80, 22) && aquaplane('I', 0.5, 80, 22) < aquaplane('W', 0.5, 80, 22) && aquaplane('M', 0.5, 25, 22) === 1);
});
test('Estable en todo el rango y sin que un coche afecte a otro', () => {
  const run = (mix) => { const c = newCar(50), o = newCar(80); for (let q = 0; q < 600; q++) { const a = 25 * Math.sin(q / 25); step(T, c, a > 0 ? 6 : -10, a); if (mix) step(T, o, -45, 20); } return [c.v, c.beta, c.yawRate, ...c.x].join(); };
  assert.equal(run(false), run(true));
  for (let v = 1; v < 100; v += 9) { const c = newCar(v); for (let q = 0; q < 300; q++) { c.v = v; step(T, c, 2, 0); } assert.ok(Math.abs(c.beta) < 0.01 && Math.abs(c.x[1]) < 0.02, `a ${v} m/s bota ${c.x[1]}`); }
  const c = newCar(3); for (let q = 0; q < 300; q++) step(T, c, -8, 0); assert.ok(c.v < 0.3, `no se para: ${c.v}`);
});
