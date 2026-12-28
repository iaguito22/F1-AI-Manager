// Manos y pies del piloto. La cabeza (js/sim/driving.js) pide una aceleración; aquí se convierte en volante, gas,
// freno y marcha. Siente el agarre de cada eje, la guiñada y la mordiente del freno, con retraso y sin conocer el pico exacto.
import { G, A, B, FRONT, YAW_I, TYRE } from './spec.js';
import { inverse } from './tyreModel.js';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export function steer(car, ax, ay, limitF, limitR, dt, feel) {
  const v = Math.max(8, car.v), r0 = ay / v, turn = ay - G * car.bank;
  // (nota los pedales por el cuerpo: modulan a cada paso y las manos no van detrás de cada toque)
  ax = car.axFeel += (ax - car.axFeel) * Math.min(1, dt / 0.06);
  const usageF = ax < 0 ? ax * car.brakeBias / limitF : 0;
  const usageR = ax * (ax < 0 ? 1 - car.brakeBias : 1) / limitR;
  const lateralR = limitR * Math.sqrt(Math.max(0.1, 1 - usageR * usageR));
  const lateralF = limitF * Math.sqrt(Math.max(0.1, 1 - usageF * usageF));
  const rear = TYRE.slipY[1] * inverse(turn * (1 - FRONT) / lateralR) - B * r0 / v;
  const rec = (0.62 + 0.26 * car.drv.cons + 0.22 * feel) * (1 - 0.55 * (car.reactionLag || 0));
  const correction = (YAW_I / A) * (7.5 * (r0 - car.yawRate) + 32 * (rear - car.beta)) * rec;
  // con la trasera ya ida deja de pedir curva y se dedica a cazarla
  const gone = Math.abs(rear - car.beta) - 0.09, keep = gone > 0 ? Math.max(0, 1 - gone * 5) : 1;
  const desired = turn * FRONT * keep + correction;
  const alpha = TYRE.slipY[0] * inverse(desired / lateralF);
  const goal = clamp(alpha - car.beta + A * car.yawRate / v, -0.46, 0.46);
  const maxStep = dt * (1.45 + rec);
  // brazos y columna: el volante tiene inercia, no salta a donde lo pide la cabeza
  car.deltaSteer += clamp((goal - car.deltaSteer) * Math.min(1, dt / (0.035 + 0.085 * (car.reactionLag || 0))), -maxStep, maxStep);
  return car.deltaSteer;
}

// Reflejos de los pies: levantan al sentir que patina el eje, con memoria hasta que vuelve el agarre
// (y tardan: entre que bloquea y el pie se mueve pasan unas centésimas, más en los menos finos)
export function reflexes(car, x, X, lock, spin, dt) {
  const k = Math.min(1, dt / (0.07 + 0.22 * (1 - car.drv.cons)));
  lock = x[X.feelLock] += (lock - x[X.feelLock]) * k; spin = x[X.feelSpin] += (spin - x[X.feelSpin]) * k;
  car.brakeLift = Math.max(car.brakeLift - dt * 0.78, Math.min(0.6, lock * 0.8));
  car.throttleLift = Math.max(car.throttleLift - dt * 1.2, Math.min(0.66, Math.max(0, spin - 0.12) * 1.65 + Math.max(0, car.oversteer - 0.15) * 0.5));
}
