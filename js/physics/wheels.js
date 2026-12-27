// DI, DD, TI, TD. Ejes del chasis: x hacia delante, y a la izquierda, z arriba.
// La superficie usa la numeración de T.surface más -1 (pista) y 4 (piano).
export const ROAD = -1, GRASS = 0, GRAVEL = 1, PAINT = 2, PIT = 3, KERB = 4;
export const RADIUS = 0.36, WHEELBASE = 3.6;
const FRONT = 0.46;

export function newWheels() {
  return Array.from({ length: 4 }, (_, j) => ({
    x: j < 2 ? (1 - FRONT) * WHEELBASE : -FRONT * WHEELBASE,
    y: (j & 1 ? -1 : 1) * (j < 2 ? 0.8 : 0.78),
    load: 0, slip: 0, ang: 0, omega: 0, temp: 0, core: 0, wear: 0, lock: 0, susp: 0, surf: ROAD,
    flat: 0, grain: 0, blister: 0, puncture: false,
  }));
}

export function wheelSurface(T, s, d, pit) {
  if (pit) return PIT;
  const edge = Math.abs(d) - T.hwAt(s);
  if (edge < -0.3) return ROAD;
  const side = d > 0 ? 1 : -1;
  if (edge > 3) return T.surface(s, side);
  const { kS, STEP, M } = T.runoff;
  if (edge < 1.5 && Math.abs(kS[Math.floor(T.wrap(s) / STEP) % M]) > 1 / 160 && T.surface(s, side) !== PIT) return KERB;
  return edge < 0 ? ROAD : PAINT;
}

// Lectura provisional para el modelo anterior. No modifica la trayectoria ni consume azar.
export function readWheels(T, car, mass, aero, ay) {
  const v = car.v, tyres = car.tyre, down = mass * (9.81 + aero * v * v);
  const front = down * FRONT - mass * car.a * 0.31 / WHEELBASE;
  const roll = mass * ay * 0.31 / 1.58;
  const spin = car.mistake?.type === 'spin';
  const yaw = car.yaw + car.slide, cos = Math.cos(yaw), sin = Math.sin(yaw);
  const inside = Math.abs(car.d) < T.hw[T.idx(car.s)] - 3;
  for (let j = 0; j < 4; j++) {
    const w = car.w[j], f = j < 2, scale = f ? FRONT : 1 - FRONT;
    w.load = Math.max(0, (f ? front : down - front) * 0.5 + (j & 1 ? 1 : -1) * roll * scale);
    w.lock = spin ? Math.min(1, v / 8) : f ? car.lock : 0;
    w.slip = v < 0.2 ? 0 : -w.lock - 0.07 * (1 - w.lock) * car.brake + (f ? 0 : 0.055 * car.throttle);
    w.ang = v < 0.2 ? 0 : car.beta + (f ? car.steer * 0.35 : 0);
    w.omega = Math.max(0, (v - w.y * ay / Math.max(5, v)) * (1 + w.slip) / RADIUS);
    w.temp = w.core = 30 + 68 * tyres.temp;
    w.wear = tyres.wear; w.flat = f ? tyres.flat || 0 : 0;
    w.surf = car.inPit ? PIT : inside ? ROAD : wheelSurface(T, car.s + w.x * cos - w.y * sin, car.d + w.y * cos + w.x * sin, false);
    w.susp = Math.min(0.055, (w.load - mass * 9.81 * scale * 0.5) / 330000 + (w.surf === KERB ? 0.022 : 0));
  }
}
