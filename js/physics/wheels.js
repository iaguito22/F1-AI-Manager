// Suelo bajo las ruedas y estado de cada una. DI, DD, TI, TD. Ejes del chasis: x hacia delante, y a la izquierda, z arriba.
// La superficie usa la numeración de T.surface más -1 (pista) y 4 (piano).
import { G, RADIUS, WHEELBASE, FRONT, A, B, TYRE, RATIO } from './spec.js';
import { newState, X } from './chassis.js';
export { RADIUS, WHEELBASE, FRONT, A, B };
export const ROAD = -1, GRASS = 0, GRAVEL = 1, PAINT = 2, PIT = 3, KERB = 4;
const surfaces = new WeakMap();

// Solo lecturas de la geometría. Derivadas espaciales y excitación vertical precalculadas
// una vez por circuito. El ruido corto actúa en el neumático, nunca en la altura de pista.
export function roadData(T) {
  let r = surfaces.get(T);
  if (r) return r;
  const { N, ds, y, runoff } = T;
  const grade = new Float32Array(N), crest = new Float32Array(N), bump = new Float32Array(N);
  const kerb = new Uint8Array(N);
  const h = Math.round(12 / ds), d = h * ds;
  const rough = T.meta.flat ? 0 : T.meta.urban ? 0.0025 : T.meta.autumn ? 0.002 : 0.0014;
  for (let i = 0; i < N; i++) {
    const yp = y[(i + h) % N], ym = y[(i + N - h) % N];
    grade[i] = (yp - ym) / (2 * d);
    crest[i] = (yp + ym - 2 * y[i]) / (d * d);
    const phase = i * 2 * Math.PI / N;
    bump[i] = rough * (0.56 * Math.sin(phase * 397) + 0.32 * Math.sin(phase * 671) + 0.12 * Math.sin(phase * 1087));
  }
  // Mismo umbral y margen longitudinal que los pianos del escenario.
  const mark = (s0, len, mask) => {
    const idx = T.idx(s0);
    for (let j = 0; j * ds < len; j++) kerb[(idx + j) % N] |= mask;
  };
  for (let j = 0; j < runoff.M; j++) if (Math.abs(runoff.kS[j]) > 1 / 160) mark(j * runoff.STEP - 12, 24 + runoff.STEP, 3);
  if (T.meta.cornerKerbs) for (const c of T.corners) {
    mark(c.sIn - 8, T.ahead(c.sIn, c.sOut) + 20, c.dir > 0 ? 1 : 2);
    mark(c.apex - 20, T.ahead(c.apex, c.sOut) + 46, c.dir > 0 ? 2 : 1);
  }
  r = { grade, crest, bump, kerb };
  if (T.banked) {
    // al entrar y salir de un peralte la pista también sube o baja según por dónde se vaya: pendiente y rasante de más a d m del eje
    const dif = (a) => { const g = new Float32Array(N), c = new Float32Array(N); for (let i = 0; i < N; i++) { const p = a[(i + h) % N], m = a[(i + N - h) % N]; g[i] = (p - m) / (2 * d); c[i] = (p + m - 2 * a[i]) / (d * d); } return [g, c]; };
    const [g0, c0] = dif(T.bank), [g1, c1] = dif(T.bank1);
    r.gradeAt = (i, x) => -(g0[i] + g1[i] * x * 0.5) * x; r.crestAt = (i, x) => -(c0[i] + c1[i] * x * 0.5) * x;
  }
  surfaces.set(T, r);
  return r;
}

export function newWheels() {
  return Array.from({ length: 4 }, (_, j) => ({
    x: j < 2 ? A : -B, y: (j & 1 ? -1 : 1) * (j < 2 ? 0.8 : 0.78),
    load: 0, slip: 0, ang: 0, slipL: 0.1, slipA: 0.1, sat: 0.1, zu: 0.1, lean: 0.1, kerb: 0.1, psi: 22.5, brakeT: 200.5, tIn: 40.5, tMid: 40.5, tOut: 40.5, omega: 0, temp: 0, core: 0, wear: 0, lock: 0, susp: 0, surf: ROAD,
    flat: 0, grain: 0, blister: 0, puncture: false,
    travelV: 0, step: 0, fx: 0, fy: 0, limit: 0, grip: 1, base: 1, water: 0, dirt: 0, heat: 0, roll: 0,
  }));
}

// chasis en reposo (salida del garaje, parrilla): nada se mueve y la carga es la estática
export function resetChassis(car, mass) {
  car.yawRate = car.deltaSteer = car.axFeel = car.axLoad = car.ayLoad = car.ay = car.ax = car.turn = 0;
  car.lock = car.brakeLift = car.throttleLift = car.plank = car.steerTorque = car.powerUse = 0;
  car.slideOn = car.lockOn = false;
  car.rideHeight = 0.065; car.brakeBias = 0.55; car.diff = 0.5; car.grade = car.bank = 0; car.gearN = 1;
  car.understeer = car.oversteer = car.wheelspin = car.tyreSlip = 0;
  car.x = newState();
  for (let j = 0; j < 4; j++) {
    const w = car.w[j];
    w.load = mass * G * (j < 2 ? FRONT : 1 - FRONT) * 0.5; w.limit = 1.7 * w.load;
    w.slip = w.ang = w.slipL = w.slipA = w.sat = w.lock = w.susp = w.zu = w.lean = w.kerb = w.travelV = w.step = w.fx = w.fy = 0;
    w.omega = car.v / RADIUS; w.surf = car.inPit ? PIT : ROAD; w.brakeT = 260; w.psi = w.psi || TYRE.psi[j >> 1];
  }
}

// las ruedas vuelven a rodar con el coche (al salir de un trompo, al recolocarlo)
export function rollWheels(car) {
  for (const w of car.w) { w.lock = w.slip = w.slipL = w.slipA = w.sat = w.ang = 0; w.omega = car.v / RADIUS; }
  car.gearN = 1; while (car.gearN < 8 && car.v / RADIUS * RATIO[car.gearN] * 30 / Math.PI > 10800) car.gearN++;
  car.x[X.eng] = Math.max(480, car.v / RADIUS * RATIO[car.gearN]);
}

// Qué pisa una rueda; de paso deja en w.kerb la altura del piano (rampa de 25 cm hasta 2,5 cm)
export function wheelSurface(T, r, i, d, w) {
  const edge = Math.abs(d) - T.hw[i]; w.kerb = 0;
  if (edge < -0.3) return ROAD;
  const st = T.surface(i * T.ds, d > 0 ? 1 : -1);
  if (st === PIT || edge > 3) return st;
  if (edge < 1.5 && (r.kerb[i] & (d > 0 ? 1 : 2))) { w.kerb = 0.025 * Math.min(1, (edge + 0.3) * 4, (1.5 - edge) * 4); return KERB; }
  return edge < 0 ? ROAD : PAINT;
}
