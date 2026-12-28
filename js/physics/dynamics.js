// Chasis plano con guiñada y cuatro parches de contacto. psi es la dirección de la
// velocidad respecto a la pista. beta = rumbo del chasis − dirección de la velocidad.
// No se suma un error al ángulo. Solo el momento en el centro de masas gira el chasis.
import { A, B, FRONT, RADIUS, WHEELBASE, ROAD, GRASS, GRAVEL, PAINT, PIT, KERB } from './wheels.js';

const G = 9.81, INERTIA = 1.7;  // Izz / masa, m²
const PEAK_X = 0.105, PEAK_F = 0.077, PEAK_R = 0.083;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

// Aproximación racional sin tablas. Pendiente finita en origen, pico horizontal
// a |x|=1 y caída continua hasta el rozamiento en deslizamiento completo.
export function forceCurve(x) {
  const u = Math.abs(x);
  if (u <= 1) return 2 * x / (1 + x * x);
  const a = u - 1;
  return Math.sign(x) * (1 - 0.27 * a * a / (0.62 + a * a));
}

function inverse(y) {
  return Math.abs(y) < 1 ? y / (1 + Math.sqrt(1 - y * y)) : Math.sign(y) * Math.min(1.38, 1 + (Math.abs(y) - 1) * 1.5);
}

// J·dΩ = par en el buje − Fx·R. La rama creciente es rígida a poca velocidad:
// resolvemos alrededor del equilibrio estable con la inversa de la curva. Si el par
// desborda el pico queda par neto y la rueda acelera o se bloquea por su inercia.
function longitudinal(w, u, hub, cap, dt, rear) {
  const speed = Math.max(8, u), prev = (w.omega * RADIUS - u) / speed;
  const p = hub / Math.max(10, cap);
  const gain = dt / ((rear ? 13 : 10.5) * speed);  // masas equivalentes J/R²
  const impulse = cap * gain, abs = Math.abs(p);
  let k;
  if (Math.abs(prev) > PEAK_X) {
    const residual = hub - cap * forceCurve(prev / PEAK_X);
    const eq = PEAK_X * inverse(clamp(p, -1, 1));
    k = prev + residual * gain;
    // Si recupera adherencia, no saltar al bloqueo del sentido opuesto en un solo paso.
    k = prev > 0 ? Math.max(eq, k) : Math.min(eq, k);
  } else {
    const eq = PEAK_X * inverse(clamp(p, -1, 1));
    k = prev + (eq - prev) * impulse / (impulse + PEAK_X * (0.49 + 0.42 * Math.min(1, abs)));
    if (abs > 1) k += Math.sign(p) * Math.min(0.65, (Math.abs(hub) - cap) * gain);
  }
  w.slip = k = clamp(k, -u / speed, 1.5);
  w.omega = Math.max(0, u + k * speed) / RADIUS;
  w.contactV = u;
  w.lock = u > 8 ? clamp((-k - 0.2) * 1.6, 0, 1) : 0;
  return cap * forceCurve(k / PEAK_X);
}

// el agua ya va en w.grip; aquí, lo que resbala de más cada superficie al mojarse
function surfaceGrip(st, water) {
  if (st === GRASS) return 0.55 - 0.16 * water;
  if (st === GRAVEL) return 0.49 - 0.04 * water;
  if (st === PAINT) return 0.93 - 0.18 * water;
  if (st === KERB) return 0.965 - 0.2 * water;
  return 1;
}

// El piloto solicita un giro con el volante. Anticipa la deriva necesaria del eje
// trasero y corrige el exceso de guiñada. Siente el agarre de cada eje, no su pico exacto.
function steer(car, ax, ay, limitF, limitR, mass, dt, feel) {
  const v = Math.max(8, car.v), r0 = ay / v, turn = ay - G * car.bank;
  // (nota los pedales por el cuerpo: modulan a cada paso y las manos no van detrás de cada toque)
  ax = car.axFeel += (ax - car.axFeel) * Math.min(1, dt / 0.06);
  const usageF = ax < 0 ? ax * car.brakeBias / limitF : 0;
  const usageR = ax * (ax < 0 ? 1 - car.brakeBias : 1) / limitR;
  const lateralR = limitR * Math.sqrt(Math.max(0.1, 1 - usageR * usageR));
  const lateralF = limitF * Math.sqrt(Math.max(0.1, 1 - usageF * usageF));
  const rear = PEAK_R * inverse(turn * (1 - FRONT) / lateralR) - B * r0 / v;
  const rec = (0.62 + 0.26 * car.drv.cons + 0.22 * feel) * (1 - 0.55 * (car.reactionLag || 0));
  const correction = (INERTIA / A) * (7.5 * (r0 - car.yawRate) + 32 * (rear - car.beta)) * rec;
  // con la trasera ya ida deja de pedir curva y se dedica a cazarla
  const gone = Math.abs(rear - car.beta) - 0.09, keep = gone > 0 ? Math.max(0, 1 - gone * 5) : 1;
  const desired = turn * FRONT * keep + correction;
  const alpha = PEAK_F * inverse(desired / lateralF);
  const goal = clamp(alpha - car.beta + A * car.yawRate / v, -0.46, 0.46);
  const maxStep = dt * (1.45 + rec);
  // brazos y columna: el volante tiene inercia, no salta a donde lo pide la cabeza
  car.deltaSteer += clamp((goal - car.deltaSteer) * Math.min(1, dt / (0.035 + 0.085 * (car.reactionLag || 0))), -maxStep, maxStep);
  return car.deltaSteer;
}

// ax y ay son consignas de los pedales y de la dirección, en m/s². Las aceleraciones
// que mueven el coche salen exclusivamente de sumar fuerzas, nunca de estas consignas.
// Despacio, la guiñada es rígida: dos subpasos.
export function drive(car, mass, mu, ax, ay, feel, pit, dt) {
  if (car.v < 20 && !pit) { substep(car, mass, mu, ax, ay, feel, pit, dt * 0.5); substep(car, mass, mu, ax, ay, feel, pit, dt * 0.5); }
  else substep(car, mass, mu, ax, ay, feel, pit, dt);
}

const LOADK = (load) => clamp(1.035 - 0.000007 * load, 0.89, 1.04);   // doblar la carga da menos del doble de fuerza

function substep(car, mass, mu, ax, ay, feel, pit, dt) {
  const W = car.w, v = car.v, r = car.yawRate, beta = car.beta;
  const cos = Math.cos(beta), sin = Math.sin(beta), vx = v * cos, vy = -v * sin, brake = ax < 0;
  // el reparto base migra hacia atrás a medida que se suelta el freno
  car.brakeBias = clamp(0.512 + 0.061 * Math.min(1, -ax / 29) + (car.biasTrim || 0), 0.49, 0.62);
  let limF = 0, limR = 0, total = 0;
  for (let j = 0; j < 4; j++) {
    const w = W[j];
    w.limit = mu * w.load * w.grip * LOADK(w.load) * (w.surf === ROAD || w.surf === PIT ? 1 : surfaceGrip(w.surf, w.water)) * (w.puncture ? 0.45 : 1);
    if (j < 2) limF += w.limit; else limR += w.limit;
    total += w.load;
  }
  const delta = pit ? 0 : steer(car, ax, ay, Math.max(0.1, limF / mass), Math.max(0.1, limR / mass), mass, dt, feel);
  const cd = Math.cos(delta), sd = Math.sin(delta);
  const force = ax * mass, frontBrake = brake ? 0.5 * car.brakeBias * force : 0, rearBrake = brake ? 0.5 * (1 - car.brakeBias) * force : 0;
  // diferencial autoblocante: reparte hacia el lado con apoyo y frena la rueda que gira más
  const skew = (W[2].load - W[3].load) / Math.max(1, W[2].load + W[3].load);
  const diff = car.diff = 0.5 + clamp(0.32 * skew + (W[3].omega - W[2].omega) * 0.0025, -0.26, 0.26);
  let fx = 0, fy = 0, mz = 0, lock = 0, spin = 0, usedF = 0, usedR = 0, drag = 0, slip = 0;
  for (let j = 0; j < 4; j++) {
    const w = W[j], f = j < 2, u = vx - r * w.y, lat = vy + r * w.x;
    const along = Math.max(0, f ? u * cd + lat * sd : u);
    const ang = w.ang = (f ? delta : 0) - Math.atan2(lat, Math.max(7, u));
    const a = ang / (f ? PEAK_F : PEAK_R), lateral = forceCurve(a), cap = w.limit;
    const hub = f ? frontBrake : brake ? rearBrake : force * (j === 2 ? diff : 1 - diff);
    // deslizamiento combinado: el esfuerzo lateral reduce el pico longitudinal y una rueda bloqueada apenas guía
    const x = w.fx = longitudinal(w, along, hub, cap * Math.sqrt(1 - 0.64 * lateral * lateral), dt, !f);
    const beyond = Math.max(0, Math.abs(w.slip) - PEAK_X);
    const y = w.fy = lateral * Math.sqrt(Math.max(0, cap * cap - x * x)) / (1 + 6 * beyond);
    const xx = f ? x * cd - y * sd : x;
    const yy = f ? x * sd + y * cd : y;
    fx += xx;
    fy += yy; mz += yy * w.x - xx * w.y;
    if (w.surf === GRAVEL) drag += 2.25; else if (w.surf === GRASS) drag += 0.625;
    if (w.puncture) drag += 0.45;
    // (la rueda interior sin apenas carga puede bloquearse: ni frena ni echa humo como la apoyada)
    if (w.lock > 0) { const share = Math.min(1, 4.2 * w.load / total), l = w.lock * share; if (l > lock) lock = l; }
    if (w.slip > spin) spin = w.slip;
    const aa = a < 0 ? -a : a, over = Math.max(0, aa - 1) + 4 * beyond;
    slip += over * w.load;
    if (f) { if (aa > usedF) usedF = aa; } else if (aa > usedR) usedR = aa;
    // calor y trabajo de deslizamiento (W·s) para las gomas; un bloqueo largo hace un plano
    w.heat += (Math.abs(x * w.slip) + Math.abs(y * ang)) * along * dt;
    w.roll += w.load * along * dt;
    if (w.lock > 0.3) w.flat = Math.min(1, w.flat + w.lock * dt * 0.06 * (0.5 + v / 60));
  }
  car.lock = lock; car.wheelspin = spin;
  car.understeer = Math.max(0, usedF - 1); car.oversteer = Math.max(0, usedR - 1);
  car.tyreSlip = slip / Math.max(1, total);
  // los pedales se levantan al sentir patinar el eje, con memoria hasta que vuelve el agarre
  car.brakeLift = Math.max(car.brakeLift - dt * 0.78, Math.min(0.6, lock * 0.8));
  car.throttleLift = Math.max(car.throttleLift - dt * 1.2, Math.min(0.66, Math.max(0, spin - 0.12) * 1.65 + Math.max(0, car.oversteer - 0.15) * 0.5));
  const axReal = (fx * cos - fy * sin) / mass, ayReal = (fy * cos + fx * sin) / mass;
  car.ax = axReal - G * car.grade - drag * Math.min(1, v / 30);
  car.ay = ayReal + G * car.bank;
  car.axLoad += (fx / mass - car.axLoad) * Math.min(1, dt * 16);
  car.ayLoad += (fy / mass - car.ayLoad) * Math.min(1, dt * 20);
  if (pit) { car.yawRate = car.beta = 0; car.ay = ay; return; }
  const r1 = r + dt * mz / (mass * INERTIA);
  car.yawRate = r1;
  car.beta += dt * ((r + r1) * 0.5 - car.ay / Math.max(v, 7));
  if (v < 7) {
    // a paso de persona la dirección de la velocidad deja de estar bien definida: fundir hacia rodadura sin deriva
    const k = 1 - v / 7, kinematic = delta * v / WHEELBASE;
    car.yawRate += (kinematic - car.yawRate) * k;
    car.beta *= 1 - k; car.ay += (kinematic * v - car.ay) * k;
  }
}

// Trompo: ruedas bloqueadas. Cada parche roza en contra de su velocidad sobre el suelo.
export function spinForces(car, mass, mu, dt) {
  const W = car.w, v = car.v, r = car.yawRate, cos = Math.cos(car.beta), sin = Math.sin(car.beta), vx = v * cos, vy = -v * sin;
  let fx = 0, fy = 0, mz = 0, drag = 0;
  for (let j = 0; j < 4; j++) {
    const w = W[j], u = vx - r * w.y, l = vy + r * w.x, c = Math.sqrt(u * u + l * l), st = w.surf;
    const N = 0.76 * mu * w.base * w.load * surfaceGrip(st, w.water || 0), k = -N / Math.max(1.5, c);
    const x = u * k, y = l * k;
    fx += x; fy += y; mz += y * w.x - x * w.y;
    if (st === GRAVEL) drag += 2.6; else if (st === GRASS) drag += 0.5;
    w.fx = x; w.fy = y; w.slip = -1; w.lock = Math.min(1, v / 8); w.omega = 0; w.ang = Math.atan2(l, Math.abs(u) + 0.01);
    w.heat += N * c * dt * 0.35; w.roll += w.load * c * dt * 0.2; w.flat = Math.min(1, w.flat + dt * 0.05 * Math.min(1, v / 40));
  }
  car.ax = (fx * cos - fy * sin) / mass - G * car.grade - drag * Math.min(1, v / 20);
  car.ay = (fy * cos + fx * sin) / mass + G * car.bank;
  car.axLoad += (fx / mass - car.axLoad) * Math.min(1, dt * 12); car.ayLoad += (fy / mass - car.ayLoad) * Math.min(1, dt * 12);
  const r1 = clamp(r + dt * mz / (mass * INERTIA), -7, 7);
  car.yawRate = r1;
  car.beta += dt * ((r + r1) * 0.5 - car.ay / Math.max(v, 6));
  // mientras aún mira hacia delante intenta cazarlo: ruedas hacia donde va el coche. Pasado de largo, suelta el volante.
  // (con las ruedas bloqueadas no cambia el trompo, pero sí cómo sale de él)
  const goal = cos > 0.35 ? clamp(Math.atan2(vy + r * A, Math.max(4, vx)), -0.4, 0.4) : 0;
  car.deltaSteer += clamp((goal - car.deltaSteer) * Math.min(1, dt / 0.09), -dt * 1.6, dt * 1.6);
  car.axFeel = car.ax; car.tyreSlip = 1; car.wheelspin = 0;
}
