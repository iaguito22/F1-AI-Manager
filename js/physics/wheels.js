// DI, DD, TI, TD. Ejes del chasis: x hacia delante, y a la izquierda, z arriba.
// La superficie usa la numeración de T.surface más -1 (pista) y 4 (piano).
export const ROAD = -1, GRASS = 0, GRAVEL = 1, PAINT = 2, PIT = 3, KERB = 4;
export const RADIUS = 0.36, WHEELBASE = 3.6, FRONT = 0.46;
export const A = (1 - FRONT) * WHEELBASE, B = FRONT * WHEELBASE;
const G = 9.81, H = 0.295;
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
  const rough = T.meta.urban ? 0.0025 : T.meta.autumn ? 0.002 : 0.0014;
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
  surfaces.set(T, r);
  return r;
}

export function newWheels() {
  return Array.from({ length: 4 }, (_, j) => ({
    x: j < 2 ? A : -B, y: (j & 1 ? -1 : 1) * (j < 2 ? 0.8 : 0.78),
    load: 0, slip: 0, ang: 0, omega: 0, temp: 0, core: 0, wear: 0, lock: 0, susp: 0, surf: ROAD,
    flat: 0, grain: 0, blister: 0, puncture: false,
    travelV: 0, step: 0, fx: 0, fy: 0, limit: 0, grip: 1, base: 1, water: 0, dirt: 0, heat: 0, roll: 0, contactV: 0,
  }));
}

// chasis en reposo (salida del garaje, parrilla): nada se mueve y la carga es la estática
export function resetChassis(car, mass) {
  car.yawRate = car.deltaSteer = car.axFeel = car.axLoad = car.ayLoad = car.ay = car.ax = 0;
  car.lock = car.brakeLift = car.throttleLift = 0;
  car.slideOn = car.lockOn = false;
  car.rideHeight = 0.065; car.brakeBias = 0.55; car.diff = 0.5; car.grade = car.bank = 0;
  car.understeer = car.oversteer = car.wheelspin = car.tyreSlip = 0;
  for (let j = 0; j < 4; j++) {
    const w = car.w[j];
    w.load = mass * G * (j < 2 ? FRONT : 1 - FRONT) * 0.5;
    w.slip = w.ang = w.lock = w.susp = w.travelV = w.step = w.fx = w.fy = 0;
    w.omega = car.v / RADIUS; w.surf = car.inPit ? PIT : ROAD;
  }
}

function surface(T, r, i, d) {
  const edge = Math.abs(d) - T.hw[i];
  if (edge < -0.3) return ROAD;
  const st = T.surface(i * T.ds, d > 0 ? 1 : -1);
  if (st === PIT || edge > 3) return st;
  if (edge < 1.5 && (r.kerb[i] & (d > 0 ? 1 : 2))) return KERB;
  return edge < 0 ? ROAD : PAINT;
}

// Equilibrio de fuerzas normales con transferencia filtrada del paso anterior.
// La carga aerodinámica tiene su propio centro de presión. En una rasante cambia
// el peso aparente, no la carga de las alas. Los muelles se integran implícitamente.
export function loadWheels(T, car, i, mass, aero, wake, dt) {
  const r = roadData(T), W = car.w, v2 = car.v * car.v;
  const heave = (W[0].susp + W[1].susp + W[2].susp + W[3].susp) * 0.25;
  const height = car.rideHeight = 0.065 - heave;
  const floor = 1 + Math.min(0.028, heave * 1.5) - Math.min(0.22, Math.max(0, 0.038 - height) * 18);
  const dynamic = mass * aero * v2 * floor * (1 - 0.00055 * car.fuel);
  const weight = mass * (G + v2 * r.crest[i]);
  const dragFront = dynamic * 0.447 * (1 - 1.4 * wake) * (1 - car.parts.fw * 0.18) * (car.drs ? 0.86 : 1);
  const dragRear = dynamic * 0.553 * (1 - 0.68 * wake) * (1 - car.parts.rw * 0.14) * (car.drs ? 0.75 : 1);
  const front = weight * FRONT + dragFront - mass * car.axLoad * H / WHEELBASE;
  const rear = weight + dragFront + dragRear - front;
  const roll = mass * car.ayLoad * H / 1.58;
  const setup = car.susp || 0;
  const rollF = roll * (0.505 + 0.024 * setup);
  const stiffness = 315000 * (1 + 0.18 * setup);
  const freq2 = 1800 * (1 + 0.18 * setup), damping = 58;
  const integration = 1 / (1 + damping * dt + freq2 * dt * dt);
  const heading = car.yaw + car.slide;
  const near = !car.inPit && Math.abs(car.d) > T.hw[i] - 3;
  const sin = near ? Math.sin(heading) : 0, cos = near ? Math.cos(heading) : 1;
  let load = 0;
  for (let j = 0; j < 4; j++) {
    const w = W[j], f = j < 2;
    const idx = near ? T.idx(car.s + w.x * cos - w.y * sin) : (i + (f ? 2 : -2) + T.N) % T.N;
    const st = w.surf = car.inPit ? PIT : near ? surface(T, r, idx, car.d + w.y * cos + w.x * sin) : ROAD;
    const bump = r.bump[idx] * (j & 1 ? 0.85 : 1) + (st === KERB ? 0.027 + ((idx & 3) < 2 ? 0.005 : -0.005) : 0);
    const excitation = Math.max(-1800, Math.min(2200, (bump - w.step) * 115000)) * Math.min(1, car.v * 0.05);
    w.step = bump;
    const base = (f ? front : rear) * 0.5 + (j & 1 ? 1 : -1) * (f ? rollF : roll - rollF);
    load += w.load = Math.max(0, base + excitation);
    const neutral = mass * G * (f ? FRONT : 1 - FRONT) * 0.5;
    const travel = (base - neutral) / stiffness + bump;
    w.travelV = (w.travelV + dt * freq2 * (travel - w.susp)) * integration;
    w.susp = Math.min(0.055, Math.max(-0.02, w.susp + dt * w.travelV));
  }
  car.pitch = (W[0].susp + W[1].susp - W[2].susp - W[3].susp) / (2 * WHEELBASE);
  car.roll = (W[0].susp - W[1].susp + W[2].susp - W[3].susp) / 3.16;
  car.grade = car.inPit ? 0 : r.grade[i];
  car.bank = car.inPit || Math.abs(car.d) > T.hw[i] + 0.5 ? 0 : T.bank[i];
  return load / mass;
}

// Coche abandonado que se aparta rodando.
export function coastWheels(T, car, mass, aero, dt) {
  loadWheels(T, car, T.idx(car.s), mass, aero, 0, dt);
  for (const w of car.w) { w.lock = w.slip = w.ang = w.fx = w.fy = 0; w.omega = car.v / RADIUS; }
}
