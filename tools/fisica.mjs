// Banco de maniobras del chasis: un solo coche, sin IA de carrera, en una explanada plana.
//   node tools/fisica.mjs            mide aceleración, frenada, curva constante, escalón de volante, piano y coste de CPU
import { newWheels, resetChassis, rollWheels } from '../js/physics/wheels.js';
import { mountTyre, updateTyres } from '../js/physics/tyres.js';
import { stepCar, newEnv, DRIVE, COAST } from '../js/physics/chassis.js';
import { MU, AERO, CD, ROLL, POWER, gearPower } from '../js/sim/const.js';

export const DT = 1 / 60, G = 9.81;
// explanada: sin baches, peralte ni pendiente
export function pad(bump = 0) {
  const N = 4000, z = () => new Float64Array(N), T = { N, ds: 2, L: N * 2, y: z(), bank: z(), hw: z().fill(500), k: z(), zones: [], corners: [], meta: {}, runoff: { M: 0, kS: [], STEP: 20 } };
  T.wrap = (s) => ((s % T.L) + T.L) % T.L; T.idx = (s) => Math.floor(T.wrap(s) / T.ds) % N; T.surface = () => 2; T.ahead = () => 0;
  T.meta.flat = !bump; return T;
}
export function newCar(v, o = {}) {
  const car = { code: 'TST', v, s: 0, d: 0, psi: 0, beta: 0, w: newWheels(), drv: { cons: 0.85 }, parts: { fw: 0, rw: 0, susp: 0 }, inPit: false, fuel: 20, drs: false, susp: 0, reactionLag: 0, biasTrim: 0, ...o };
  resetChassis(car, 818); mountTyre(car, 'M', 0, 86);
  for (const w of car.w) { w.brakeT = 450; w.surf = -1; } rollWheels(car); return car;
}
const E = newEnv();
export function step(T, car, ax, ay, o = {}) {
  E.mass = 798 + car.fuel; E.mu = MU * (o.mu ?? 1); E.aero = AERO; E.wake = o.wake || 0; E.drag = CD; E.roll = ROLL; E.ax = ax; E.ay = ay; E.feel = 0.6;
  E.power = 1.03 * 765000 * POWER * gearPower(car.v);
  stepCar(T, car, T.idx(car.s), E, o.mode ?? DRIVE, DT);
  car.s += car.v * DT; for (const w of car.w) w.heat = w.roll = 0;
}
export const settle = (T, c, n = 90) => { const v = c.v; for (let q = 0; q < n; q++) { c.v = v; step(T, c, 2, 0); } };
// como el piloto: pide hasta donde cree que agarra, y levanta si nota que patina o bloquea
const cap = (v) => MU * 0.98 * (G + AERO * 0.89 * v * v);
export function launch(T, to) { const c = newCar(3), out = []; let t = 0; const marks = [100, 200, 300]; while (c.v * 3.6 < to && t < 40) { step(T, c, 0.55 * cap(c.v) * (1 - c.throttleLift), 0); t += DT; while (marks.length && c.v * 3.6 >= marks[0]) out.push([marks.shift(), +t.toFixed(2)]); } return { out, t }; }
export function stopFrom(T, v0, k = 0.9) { const c = newCar(v0 / 3.6); let t = 0, peak = 0, lock = 0; const s0 = c.s; while (c.v > 2 && t < 15) { step(T, c, -k * cap(c.v) * (1 - c.brakeLift), 0); t += DT; peak = Math.max(peak, -c.ax / G); lock = Math.max(lock, c.lock); } return { dist: c.s - s0, t, peak, lock, pitch: c.pitch, car: c }; }
// mayor aceleración lateral que sostiene a velocidad constante
export function skid(T, v0, o = {}) {
  let best = 0, c, info;
  for (let k = 0.6; k < 1.3; k += 0.02) {
    c = newCar(v0 / 3.6, o.car); let sum = 0, n = 0;
    for (let q = 0; q < 240; q++) { c.v = v0 / 3.6; step(T, c, 1, Math.min(1, q / 40) * k * cap(c.v), o); if (q > 180) { sum += c.ay; n++; } }
    if (Math.abs(c.beta) > 0.3) break;
    if (sum / n > best) { best = sum / n; info = { steer: c.deltaSteer, beta: c.beta, roll: c.roll, loads: c.w.map((w) => Math.round(w.load)), us: c.understeer, os: c.oversteer }; }
  }
  return { g: best / G, ...info };
}

if (process.argv[1]?.endsWith('fisica.mjs')) {
  const T = pad();
  console.log('aceleración (km/h, s)', JSON.stringify(launch(T, 300).out));
  for (const v of [100, 200, 300]) { const r = stopFrom(T, v); console.log(`frenada desde ${v}: ${r.dist.toFixed(1)} m, ${r.t.toFixed(2)} s, pico ${r.peak.toFixed(2)} g, bloqueo ${r.lock.toFixed(2)}, disco ${r.car.w[0].brakeT | 0} °C`); }
  for (const v of [80, 150, 220, 280]) { const r = skid(T, v); console.log(`curva a ${v}: ${r.g.toFixed(2)} g (previsto ${(cap(v / 3.6) / G).toFixed(2)}), volante ${r.steer.toFixed(3)}, deriva ${r.beta.toFixed(3)}, balanceo ${r.roll.toFixed(4)}, cargas ${r.loads}, us ${r.us.toFixed(2)} os ${r.os.toFixed(2)}`); }
  for (const v of [80, 160, 240]) {
    const c = newCar(v / 3.6), ay = 0.6 * cap(c.v); settle(T, c); let t90 = 0, peak = 0; for (let q = 0; q < 120; q++) { step(T, c, 1.5, ay); if (!t90 && c.ay > 0.9 * ay) t90 = q * DT; peak = Math.max(peak, c.ay); }
    console.log(`escalón a ${v}: 90 % en ${t90.toFixed(2)} s, sobrepaso ${((peak / ay - 1) * 100).toFixed(0)} %, final ${(c.ay / ay).toFixed(2)}`);
  }
  for (const v of [100, 200, 300, 340]) { const c = newCar(v / 3.6); for (let q = 0; q < 180; q++) { c.v = v / 3.6; step(T, c, 3, 0); } const L = c.w.map((w) => w.load); console.log(`recta a ${v}: altura ${(c.rideHeight * 1000).toFixed(0)} mm, cabeceo ${(c.pitch * 1000).toFixed(1)} mrad, carga aero ${((L[0] + L[1] + L[2] + L[3]) / 818 - G).toFixed(1)} m/s² (ley simple ${(AERO * (v / 3.6) ** 2).toFixed(1)}), reparto del. ${((L[0] + L[1]) / (L[0] + L[1] + L[2] + L[3])).toFixed(3)}, marcha ${c.gearN} ${c.rpm | 0} rpm`); }
  const c = newCar(60), t0 = performance.now(); for (let q = 0; q < 60000; q++) { c.v = 60; step(T, c, 2, 15); } const us = (performance.now() - t0) / 60000 * 1000;
  console.log(`coste: ${us.toFixed(1)} µs por coche y paso; 22 coches a 60 Hz = ${(us * 22 * 60 / 1e4).toFixed(1)} % de un núcleo`);
}
