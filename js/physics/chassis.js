// Chasis de 14 grados de libertad a 360 Hz (hasta 960 sobre pianos, hierba o grava):
//   3 en el plano (avance, deriva, guiñada) + 3 de la carrocería (altura, balanceo, cabeceo)
//   + 4 ruedas que suben y bajan + 4 que giran; y además motor con inercia, embrague, diferencial y discos.
// Nada se impone: volante y pedales mueven piezas, las piezas hacen fuerza en cuatro parches de goma y eso mueve el coche.
// Ejes: x hacia delante, y a la izquierda, z arriba. Ruedas DI, DD, TI, TD. beta = rumbo del chasis − dirección de la velocidad.
import { G, RADIUS, WHEELBASE, FRONT, A, B, H, TRACK, YAW_I, ROLL_I, PITCH_I, SUSP, TYRE, RATIO, ENGINE, BRAKE, AERO_MAP, powerAt, padMu } from './spec.js';
import { magic, loadMu } from './tyreModel.js';
import { roadData, wheelSurface, GRASS, GRAVEL, PAINT, PIT, KERB, ROAD } from './wheels.js';
import { steer, reflexes } from './driver.js';

export const DRIVE = 0, RAILS = 1, SPIN = 2, COAST = 3;
// En asfalto, 360 Hz dan lo mismo que 4.800 (0,3 % de diferencia); los dientes de un piano, a 60 m/s, piden casi mil.
export const HZ = 360, HZ_ROUGH = 960;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const RPM = 30 / Math.PI;

// Estado interno de cada coche (car.x), en un array para que el multijugador lo copie tal cual
export const X = { z: 0, vz: 1, roll: 2, vroll: 3, pitch: 4, vpitch: 5, floor: 6, eng: 7, shift: 8, since: 9, brF: 10, brR: 11, bite: 12, thr: 13, plank: 14, feelLock: 15, feelSpin: 16, N: 18 };
export const newState = () => { const x = new Float64Array(X.N); x[X.floor] = 0.6; x[X.eng] = 480; x[X.bite] = 1; return x; };

// el agua ya va en w.grip; aquí, lo que resbala de más cada superficie al mojarse
export function surfaceGrip(st, water) {
  if (st === GRASS) return 0.55 - 0.16 * water;
  if (st === GRAVEL) return 0.49 - 0.04 * water;
  if (st === PAINT) return 0.93 - 0.18 * water;
  if (st === KERB) return 0.965 - 0.2 * water;
  return 1;
}

// Aquaplaning: el agua que no cabe por el dibujo levanta la goma a partir de una velocidad que sube con la presión.
// wetGrip ya lleva lo que pierde de media; esto es lo que cambia con la velocidad.
const TREAD = { S: 1, M: 1, H: 1, I: 0.42, W: 0.16 };
export function aquaplane(c, water, v, psi) {
  if (water < 0.03) return 1;
  const film = water * TREAD[c], crit = 11.5 * Math.sqrt(psi) * (1.25 - 0.4 * Math.min(1, film));
  return 1 - Math.min(0.3, 0.32 * film * clamp((v - crit) / 28, 0, 1));
}

// por rueda, en arrays fijos: el bucle no crea objetos
const F64 = () => new Float64Array(4);
const zu = F64(), vu = F64(), om = F64(), ks = F64(), as = F64(), N = F64(), Fx = F64(), Fy = F64(), S = F64(), mu = F64(), hK = F64(), i0 = F64(), zp = F64(),
  lean = F64(), heat = F64(), roll = F64(), Tb = F64(), qb = F64(), rough = F64(), sat = F64(), kt = F64(), sag = F64(), Td = F64(), tooth = F64(), biteF = F64(), flat = F64();
const WX = Float64Array.of(A, A, -B, -B), WY = Float64Array.of(TRACK[0], -TRACK[0], TRACK[1], -TRACK[1]);
// de la ficha a constantes sueltas: el bucle no consulta objetos
const { unsprung: [MUF, MUR], corner: [KCF, KCR], heave: [KHF, KHR], bar: [KBF, KBR], heaveDamp: [HDF, HDR], heaveProg: PROG, travel: TRAVEL, stop: STOP, droop: DROOP,
  rollCentre: [RCF, RCR], anti: [ANF, ANR], camber: [CAF, CAR], camberGain: CAG, toe: [TOF, TOR], ackermann: ACK, bump: [BUF, BUR], rebound: [REF, RER], knee: KNEE, fast: FAST } = SUSP;
const { c: TC, slipX: SX, slipY: [SYF, SYR], relaxX: RLX, relaxY: RLY, J: [JF, JR] } = TYRE;
const { wing: [WF, WR], floor: FLOOR, best: BEST, norm: NORM, plank: PLANK } = AERO_MAP;
const LINK = Float64Array.of(RCF / WY[0], RCF / WY[1], RCR / WY[2], RCR / WY[3]);

// E: lo que el coche tiene alrededor en este paso. ax y ay son lo que pide la cabeza del piloto (m/s²).
export const newEnv = () => ({ mass: 800, mu: 1.8, aero: 0.0038, wake: 0, drag: 1, roll: 160, power: 7e5, ax: 0, ay: 0, feel: 0.5, limiter: 0, gf: 1, gr: 1, side: 0 });   // gf, gr y side: racha de viento (carga delante y detrás, empujón de lado en m/s²)

export function stepCar(T, car, i, E, mode, dt) {
  const R = roadData(T), W = car.w, x = car.x, P = car.parts, mass = E.mass, wet = car.tyre.c;
  const setup = car.susp || 0, kS = 1 + 0.2 * setup, cS = 1 + 0.1 * setup;
  if (mode === COAST && car.v < 0.05 && Math.abs(x[X.vz]) < 1e-3) return;   // aparcado y asentado
  const muF = MUF, muR = MUR, ms = mass - 2 * (muF + muR), Ix = ms * ROLL_I, Iy = ms * PITCH_I, Iz = mass * YAW_I;
  const NF = mass * G * FRONT * 0.5, NR = mass * G * (1 - FRONT) * 0.5;
  let v = car.v, beta = car.beta, r = car.yawRate, vx = v * Math.cos(beta), vy = -v * Math.sin(beta);
  const beta0 = beta, free = mode === DRIVE, slide = mode === SPIN, coast = mode === COAST;

  // --- suelo bajo cada rueda (tipo de superficie y altura del piano: una vez por paso; el perfil, en cada subpaso)
  const heading = car.psi + beta, near = !car.inPit && Math.abs(car.d) > T.hw[i] - 3, sh = Math.sin(heading), ch = Math.cos(heading);
  car.grade = car.inPit ? 0 : R.grade[i];
  // (en una curva peraltada de verdad, la pendiente donde está el coche: car.bank es su seno, eb su tangente y gz lo que
  // queda de gravedad contra el asfalto; en las demás, las cuentas de siempre para ángulos pequeños)
  let eb, gz = G, crest = R.crest[i];
  if (T.banked && T.banked[i] && !car.inPit) {
    const c = 1 / Math.sqrt(1 + (eb = T.slope(i, car.d)) * eb);
    car.bank = eb * c; gz = G * c; car.grade += R.gradeAt(i, car.d); crest += R.crestAt(i, car.d);
  } else eb = car.bank = car.inPit || Math.abs(car.d) > T.hw[i] + 0.5 ? 0 : T.bank[i];
  const gs = -G * car.grade, gd = G * car.bank, gx = gs * ch + gd * sh, gy = mode === RAILS ? 0 : -gs * sh + gd * ch;
  const bank = eb;
  let offDrag = 0, bumpy = false;
  for (let j = 0; j < 4; j++) {
    const w = W[j], q = car.s + WX[j] * ch - WY[j] * sh;
    if (near) w.surf = wheelSurface(T, R, T.idx(q), car.d + WY[j] * ch + WX[j] * sh, w); else { w.surf = car.inPit ? PIT : ROAD; w.kerb = 0; }
    const st = w.surf;
    i0[j] = T.wrap(q) / T.ds + (j & 1 ? 3.3 : 0); hK[j] = w.kerb; tooth[j] = st === KERB ? 0.0055 : st === GRAVEL ? 0.011 : st === GRASS ? 0.007 : 0;
    rough[j] = st === GRASS || st === GRAVEL ? 3 : 1; sag[j] = w.puncture ? -0.045 : 0;
    offDrag += st === GRAVEL ? (slide ? 2.6 : 2.25) : st === GRASS ? (slide ? 0.5 : 0.625) : 0;
    if (tooth[j] > 0) bumpy = true;
    if (w.puncture) offDrag += 0.45;
    zu[j] = w.zu; vu[j] = w.travelV; om[j] = w.omega; ks[j] = w.slipL; as[j] = w.slipA; zp[j] = w.step; sat[j] = w.sat; flat[j] = w.flat; heat[j] = roll[j] = qb[j] = 0;
    const dp = w.psi / TYRE.psi[j >> 1] - 1;
    kt[j] = TYRE.k[j >> 1] * (1 + 0.55 * dp) * (w.puncture ? 0.45 : 1);
    mu[j] = E.mu * (slide ? w.base : w.grip) * surfaceGrip(st, w.water) * (w.puncture ? 0.45 : 1) * (1 - Math.min(0.06, 0.8 * dp * dp)) * aquaplane(wet, w.water, v, w.psi);
  }
  const n = Math.max(3, Math.round(dt * (bumpy ? clamp(v * 16, HZ, HZ_ROUGH) : HZ))), h = dt / n;
  const dragG = mass * offDrag * Math.min(1, v / (slide ? 20 : 30));

  // --- el piloto: volante, pedales y marcha
  const brake = E.ax < 0, force = Math.abs(E.ax) * mass;
  let delta0 = car.deltaSteer, dDelta = 0, demF = 0, demR = 0, fRear = 0;
  if (free || mode === RAILS) {
    // el reparto base migra hacia atrás a medida que se suelta el freno
    car.brakeBias = clamp(0.536 + 0.056 * Math.min(1, -E.ax / 29) + (car.biasTrim || 0), 0.49, 0.63);
    if (free) dDelta = (steer(car, E.ax, E.ay, Math.max(0.1, (W[0].limit + W[1].limit) / mass), Math.max(0.1, (W[2].limit + W[3].limit) / mass), dt, E.feel) - delta0) / n;
    if (brake) { demF = 0.5 * car.brakeBias * force * RADIUS; demR = 0.5 * (1 - car.brakeBias) * force * RADIUS; } else fRear = force;
    gearbox(car, x, om, brake, dt);
  }
  const padF = padMu((W[0].brakeT + W[1].brakeT) / 2);
  if (brake) x[X.bite] += (padF - x[X.bite]) * Math.min(1, dt / 0.7);     // aprende por el pedal cuánto muerde hoy
  for (let j = 0; j < 4; j++) biteF[j] = padMu(W[j].brakeT) / x[X.bite];
  if (slide) { x[X.brF] = x[X.brR] = 0; }

  // --- aire: lo que no cambia dentro del paso
  const Q = 798 * E.aero, wake = E.wake, cb = Math.cos(beta), yawLoss = Math.max(0.15, cb * cb * (1 - 1.6 * Math.min(0.3, beta * beta)));
  const fwK = (1 - 1.4 * wake) * (1 - P.fw * 0.18) * (car.drs ? 0.86 : 1) * yawLoss * E.gf, rwK = (1 - 0.68 * wake) * (1 - P.rw * 0.14) * (car.drs ? 0.75 : 1) * yawLoss * E.gr;
  const hF0 = AERO_MAP.h0[0] - car.fuel * 0.00003, hR0 = AERO_MAP.h0[1] - car.fuel * 0.00004;

  const gear = car.gearN, ratio = RATIO[gear] || RATIO[1], eJ = ENGINE.J;
  let z = x[X.z], vz = x[X.vz], ph = x[X.roll], vph = x[X.vroll], th = x[X.pitch], vth = x[X.vpitch], fl = x[X.floor], we = x[X.eng], cut = x[X.shift];
  let brF = x[X.brF], brR = x[X.brR], plank = 0, dhead = 0, mzA = 0, sLock = 0, sSpin = 0, sSlip = 0, uF = 0, uR = 0, sFx = 0, sFy = 0, axM = 0, powerUse = 0, sN = 0;
  const kB = Math.min(1, h / BRAKE.lag), ii = v * h / T.ds * Math.cos(car.psi), pw = 2 * Math.PI / 0.62;
  const NS = T.N, dsT = T.ds, bu = R.bump, smF = 1 / RADIUS, SF = NF - muF * G, SR = NR - muR * G, rolling = !slide && !coast, drag = E.drag, eay = E.ay, pmax = E.power, h2 = h * 0.5;
  const railY = E.ay / (G * 1.6), idleW = ENGINE.idle * 1.35 / RPM, demand = fRear * RADIUS / ratio;

  for (let q = 0; q < n; q++) {
    const v2 = vx * vx + vy * vy; v = Math.sqrt(v2);
    // --- carga aerodinámica según la altura de cada eje. El suelo responde con retraso (el aire tarda en recorrerlo)
    const hF = hF0 + z - th * A, hR = hR0 + z + th * B, hm = Math.max(0.004, 0.45 * hF + 0.55 * hR), xh = hm / BEST;
    fl += (2 * xh / (1 + xh * xh) - fl) * Math.min(1, h * (4 + v / 1.6));
    const nearF = 1 + clamp((0.030 - hF) * 5, -0.12, 0.08), fk = FLOOR * fl * NORM * (1 - 1.5 * Math.min(0.06, Math.abs(ph)));
    // el centro de presión del suelo se adelanta al clavar el morro
    const cop = 0.434 + clamp((hR - hF - 0.022) * 0.55, -0.03, 0.03);
    const DF = Q * v2 * fwK * (WF * 0.855 * nearF + fk * cop), DR = Q * v2 * rwK * (WR + WF * 0.145 + fk * (1 - cop));
    // --- tabla contra el asfalto
    const pF = hF < 0 ? -hF * PLANK : 0, pR = hR < 0 ? -hR * PLANK : 0;
    if (pF + pR > plank) plank = pF + pR;
    const ge = gz + v2 * crest + eay * bank;

    // --- muelles, barras, amortiguadores y topes
    let mR = 0, mP = 0;
    for (let a = 0; a < 2; a++) {
      const f = a === 0, l = a * 2, m = l + 1, X0 = f ? A : -B, Y0 = f ? 0.8 : 0.78, st = f ? SF : SR, kc = kS * (f ? KCF : KCR), cam = f ? CAF : CAR;
      const zc = z - th * X0, vc = vz - vth * X0, py = ph * Y0, vy0 = vph * Y0, dl = zu[l] - zc - py, dr = zu[m] - zc + py, vl = vu[l] - vc - vy0, vr = vu[m] - vc + vy0;
      const mean = 0.5 * (dl + dr), hv = st + kS * (f ? KHF : KHR) * mean * (mean > 0 ? 1 + PROG * mean : 1) + (f ? HDF : HDR) * 0.5 * (vl + vr), bar = kS * (f ? KBF : KBR) * (dl - dr);
      const cb = cS * (f ? BUF : BUR), cr = cS * (f ? REF : RER);
      S[l] = kc * dl + hv + bar + damper(vl, cb, cr) + stop(dl);
      S[m] = kc * dr + hv - bar + damper(vr, cb, cr) + stop(dr);
      lean[l] = -(cam + CAG * dl + ph); lean[m] = cam + CAG * dr - ph;
    }

    // --- pedales: la presión del freno sube con retraso; el motor da par según sus vueltas
    brF += (demF - brF) * kB; brR += (demR - brR) * kB;
    const wm = 0.5 * (om[2] + om[3]);
    if (cut > 0) cut -= h;
    const locked = rolling && wm * ratio > idleW;
    if (locked) we = wm * ratio;
    const rpm = we * RPM, pk = powerAt(rpm), Tmax = pmax * pk / Math.max(300, we), fric = ENGINE.friction * Math.min(1, rpm / 9000);
    let wheelT = 0;
    if (slide || coast) we += (480 - we) * Math.min(1, h * 5);
    else if (!brake) {
      // pide la fuerza que quiere en el suelo y lo que cuesta acelerar motor y ruedas
      const need = demand, acc = locked ? eJ * ratio * Math.max(0, axM) / RADIUS : 0;
      const Te = cut > 0 ? 0 : Math.min(Tmax, need + acc);
      wheelT = Te * ratio; powerUse += Te * we;
      if (!locked) we += (Math.max(wm * ratio, fRear > 0 ? 980 : 480) - we) * Math.min(1, h * 9);   // embrague patinando: aguanta las vueltas
    } else if (locked) wheelT = -fric * ratio * (cut > 0 ? 0 : 1);
    else we += (480 - we) * Math.min(1, h * 5);
    // el freno trasero es electrónico: descuenta lo que ya retiene el motor
    const rb = brake ? Math.max(0, brR + wheelT * 0.5) : 0;
    Tb[0] = brF * biteF[0]; Tb[1] = brF * biteF[1]; Tb[2] = rb * biteF[2]; Tb[3] = rb * biteF[3];

    // --- cuatro parches de goma
    delta0 += dDelta;
    const tau = Math.min(1, h * (6 + v / 0.11)), iq = ii * q;
    let fx = 0, fy = 0, mz = 0, vert = 0;
    for (let j = 0; j < 4; j++) {
      const f = j < 2, X0 = WX[j], Y0 = WY[j];
      // perfil del asfalto: baches del circuito, rampa del piano y sus dientes, filtrados por la huella
      const u = i0[j] + iq, iu = u | 0, k0 = iu < NS ? iu : iu - NS, k1 = k0 + 1 === NS ? 0 : k0 + 1;
      let zr = (bu[k0] + (bu[k1] - bu[k0]) * (u - iu)) * rough[j] + sag[j] + hK[j];
      if (tooth[j] > 0 && v > 1) zr += tooth[j] * Math.sin(u * dsT * pw);
      if (flat[j] > 0.04) zr -= flat[j] * 0.0016 * Math.max(0, Math.cos(u * dsT * smF));   // un plano golpea en cada vuelta de la rueda
      zr = zp[j] + (zr - zp[j]) * tau;
      const vr = clamp((zr - zp[j]) / h, -3, 3); zp[j] = zr;
      let load = (f ? NF : NR) + kt[j] * (zr - zu[j]) + TC * (vr - vu[j]);
      if (load < 0) load = 0; N[j] = load; sN += load;
      const ux = vx - r * Y0, uy = vy + r * X0;
      let gx2 = 0, gy2 = 0;
      if (coast) { om[j] = Math.max(0, vx) / RADIUS; Fx[j] = Fy[j] = 0; }
      else if (slide) {
        // ruedas clavadas: cada parche roza en contra de su propia velocidad sobre el suelo
        const c = Math.sqrt(ux * ux + uy * uy), k = -0.76 * mu[j] * load * loadMu(load) / Math.max(1.5, c);
        Fx[j] = gx2 = ux * k; Fy[j] = gy2 = uy * k; om[j] = 0;
        heat[j] += -k * c * c * h * 0.35; roll[j] += load * c * h * 0.2; sat[j] = 5;
      } else {
        // dirección con Ackermann parcial y convergencia
        const sg = Y0 > 0 ? 1 : -1, tilt = f ? delta0 * (1 + ACK * delta0 * sg) - TOF * sg : -TOR * sg;
        const cd = 1 - tilt * tilt * 0.5, sd = tilt * (1 - tilt * tilt / 6);
        const lx = ux * cd + uy * sd, ly = -ux * sd + uy * cd, al = Math.abs(lx);
        const cap = mu[j] * load * loadMu(load);
        // la goma necesita rodar para deformarse: la fuerza llega con retraso (longitud de relajación)
        const hard = 1 / (1 + 0.35 * Math.min(3, sat[j])), Lx = RLX * hard, Ly = RLY * hard * (0.8 + load * 0.00004);
        const vs = om[j] * RADIUS - lx;
        ks[j] = clamp((ks[j] + h * vs / Lx) / (1 + h * al / Lx), -1.2, 2);
        let sy;
        if (free) { as[j] = clamp((as[j] - h * ly / Ly) / (1 + h * al / Ly), -3, 3); sy = as[j]; } else sy = 0;
        const slow = al < 8 ? 0.02 * (1 - al / 8) : 0;
        const peak = 1 + 0.000011 * (load - 4000);
        const nx = (ks[j] + slow * vs) / (SX * peak), ny = (sy - slow * (free ? ly : 0) + 0.10 * lean[j]) / ((f ? SYF : SYR) * peak);
        const s = Math.sqrt(nx * nx + ny * ny); sat[j] = s;
        let px = 0, py = 0;
        if (s > 1e-6) {
          // caída: rinde más cuanto mejor apoya la goma tumbada hacia dentro de la curva
          const cy = ny / s, off = lean[j] * (cy > 0 ? 1 : -1) - 0.035, k = cap * magic(s) * (1 - 5 * off * off * cy * cy) / s;
          // (deslizando deprisa la huella se quema y agarra todavía menos)
          const burn = s > 1 ? 1 - Math.min(0.14, 0.0025 * Math.abs(vs)) : 1;
          px = k * burn * nx; py = k * burn * ny;
        }
        if (!free) py = railY * load;
        Fx[j] = px; Fy[j] = py;
        gx2 = px * cd - py * sd; gy2 = px * sd + py * cd;
        // par autoalineante: el avance neumático desaparece al llegar al pico (la dirección se aligera)
        const trail = s < 1 ? 0.034 * (1 - s) * Math.sqrt(load * 0.00025) : 0; mz -= py * trail; if (f) mzA -= py * (trail + 0.012);
        heat[j] += (Math.abs(px * ks[j]) + Math.abs(py * sy)) * al * h; roll[j] += load * al * h;
        if (f) { const w0 = om[j]; om[j] = spin(w0, -px * RADIUS, Tb[j], JF, h); qb[j] += Tb[j] * h2 * (w0 + om[j]); } else Td[j] = -px * RADIUS;
        const over = Math.max(0, s - 1), sh2 = Math.abs(ny);
        sSlip += over * load; if (f) { if (sh2 > uF) uF = sh2; } else if (sh2 > uR) uR = sh2;
        if (ks[j] > sSpin) sSpin = ks[j];
      }
      fx += gx2; fy += gy2; mz += gy2 * X0 - gx2 * Y0;
      // --- la rueda sube y baja: goma por debajo, suspensión por arriba y lo que se va directo por los brazos
      const link = -gy2 * LINK[j] + (f ? -gx2 * ANF : gx2 * ANR), up = S[j] + link, m = f ? muF : muR;
      vert += up; mR += up * Y0; mP += up * X0;
      vu[j] += h * (load - up - m * ge) / m; zu[j] += h * vu[j];
    }
    // --- eje trasero: motor y ruedas giran juntos; el diferencial reparte y frena la que se escapa
    if (rolling) {
      const J = JR, Je = locked && cut <= 0 ? eJ * ratio * ratio : 0, sum = Td[2] + Td[3] + wheelT, inert = 2 * J + Je;
      const dif = 0.5 * (om[2] - om[3]), free2 = dif + h * (Td[2] - Td[3]) / (2 * J);
      const Tl = (ENGINE.preload + (wheelT > 0 ? ENGINE.ramp[0] : ENGINE.ramp[1]) * Math.abs(wheelT)) * (we > 0 ? 1 : 0), hold = Tl * h / (2 * J);
      const d2 = free2 > hold ? free2 - hold : free2 < -hold ? free2 + hold : 0, base = 0.5 * (om[2] + om[3]) + h * sum / inert;
      // (el freno actúa contra la inercia de rueda más la parte del motor)
      const JB = inert * 0.5;
      qb[2] += Tb[2] * h2 * (om[2] + (om[2] = spin(base + d2, 0, Tb[2], JB, h))); qb[3] += Tb[3] * h2 * (om[3] + (om[3] = spin(base - d2, 0, Tb[3], JB, h)));
    }

    // --- carrocería
    vz += h * ((vert - DF - DR + pF + pR) / ms - ge); z += h * vz;
    vph += h * (mR + fy * H) / Ix; ph += h * vph;
    vth += h * (-mP - fx * H + (DF - pF) * A - (DR - pR) * B) / Iy; th += h * vth;
    if (coast) continue;
    // --- plano
    const res = (drag * v2 * (slide ? 1 + 1.2 * Math.abs(vy) / Math.max(1, v) : 1) + E.roll + dragG + 0.22 * (pF + pR)) / Math.max(0.5, v);
    const ax = (fx - res * vx) / mass + gx, ay = (fy - res * vy) / mass + gy + E.side;
    axM = ax; sFx += fx; sFy += fy;
    if (mode === RAILS) { vx = Math.max(0, vx + h * ax); vy = r = 0; }
    else {
      const nx = vx + h * (ax + r * vy); vy += h * (ay - r * vx); vx = nx;
      if (!slide && vx < 0) vx = 0;
      r += h * mz / Iz; if (slide) r = clamp(r, -7, 7);
      dhead += h * r;
    }
  }

  // --- a los objetos que leen los demás
  x[X.z] = z; x[X.vz] = vz; x[X.roll] = ph; x[X.vroll] = vph; x[X.pitch] = th; x[X.vpitch] = vth; x[X.floor] = fl; x[X.eng] = we; x[X.shift] = cut; x[X.brF] = brF; x[X.brR] = brR;
  x[X.plank] = plank;
  if (!Number.isFinite(z + ph + th + vx + vy + r + we)) throw Error(`Física inestable: ${car.code} en ${car.s.toFixed(0)} m, modo ${mode}`);
  let total = 1, lock = 0;
  for (let j = 0; j < 4; j++) total += N[j];
  for (let j = 0; j < 4; j++) {
    const w = W[j], a = j >> 1, f = j < 2;
    w.zu = zu[j]; w.travelV = vu[j]; w.omega = om[j]; w.slipL = ks[j]; w.slipA = as[j]; w.step = zp[j]; w.sat = sat[j]; w.load = N[j]; w.fx = Fx[j]; w.fy = Fy[j];
    w.susp = clamp(zu[j] - (z + ph * WY[j] - th * WX[j]), -0.04, 0.06); w.lean = lean[j]; w.limit = mu[j] * N[j] * loadMu(N[j]);
    w.heat += heat[j]; w.roll += roll[j];
    if (slide) { w.slip = -1; w.lock = Math.min(1, v / 8); w.ang = Math.atan2(vy + r * WX[j], Math.abs(vx - r * WY[j]) + 0.01); w.flat = Math.min(1, w.flat + dt * 0.05 * Math.min(1, v / 40)); }
    else {
      w.slip = ks[j]; w.ang = Math.atan(as[j]);
      w.lock = v > 8 && !coast ? clamp((-ks[j] - 0.2) * 1.6, 0, 1) : 0;
      if (w.lock > 0.3) w.flat = Math.min(1, w.flat + w.lock * dt * 0.06 * (0.5 + v / 60));
      // (la rueda interior sin apenas carga puede bloquearse: ni frena ni echa humo como la apoyada)
      if (w.lock > 0) lock = Math.max(lock, w.lock * Math.min(1, 4.2 * w.load / total));
    }
    // disco de carbono: se calienta con lo que frena y se enfría con el aire (atrás, el híbrido se lleva parte)
    const Pb = qb[j] / dt, regen = f ? 0 : Math.min(Pb, BRAKE.regen * 0.5);
    w.brakeT = clamp(w.brakeT + dt * ((Pb - regen) - (w.brakeT - 30) * (BRAKE.air[a] + BRAKE.speed[a] * v)) / BRAKE.heatCap[a], 20, 1300);
  }
  car.rideHeight = 0.065 + z; car.plank = plank; car.pitch = th; car.roll = -ph;
  if (coast) return;
  v = Math.sqrt(vx * vx + vy * vy);
  let b1 = beta;
  if (mode === RAILS) { b1 = 0; r = 0; }
  else if (v > 0.3) { b1 = -Math.atan2(vy, vx); b1 += Math.round((beta0 - b1) / (2 * Math.PI)) * 2 * Math.PI; }
  let turn = dhead - (b1 - beta0);
  if (free && v < 4) {
    // a paso de persona la dirección de la velocidad deja de estar bien definida: fundir hacia rodadura sin deriva
    const k = 1 - v / 4, kin = car.deltaSteer * v / WHEELBASE;
    r += (kin - r) * k; b1 *= 1 - k; turn += (kin * dt - turn) * k;
  }
  car.ax = (v - car.v) / dt; car.ay = mode === RAILS ? E.ay : turn * v / dt; car.turn = turn;
  car.v = v; car.beta = b1; car.yawRate = r;
  car.lock = slide ? Math.min(1, v / 8) : lock; car.wheelspin = slide ? 0 : sSpin;
  car.understeer = Math.max(0, uF - 1); car.oversteer = Math.max(0, uR - 1); car.tyreSlip = slide ? 1 : sSlip / Math.max(1, sN);
  car.axLoad = sFx / n / mass; car.ayLoad = sFy / n / mass; car.steerTorque = mzA / n;
  car.diff = 0.5 + clamp((W[2].fx - W[3].fx) / Math.max(500, Math.abs(W[2].fx) + Math.abs(W[3].fx)) * 0.5, -0.5, 0.5);
  car.rpm = we * RPM; car.powerUse = powerUse / n;
  if (slide) {
    // mientras aún mira hacia delante intenta cazarlo: ruedas hacia donde va el coche. Pasado de largo, suelta el volante
    const cb1 = Math.cos(b1), goal = cb1 > 0.35 ? clamp(Math.atan2(vy + r * A, Math.max(4, vx)), -0.4, 0.4) : 0;
    car.deltaSteer += clamp((goal - car.deltaSteer) * Math.min(1, dt / 0.09), -dt * 1.6, dt * 1.6); car.axFeel = car.ax;
  } else reflexes(car, x, X, lock, sSpin, dt);
}

// amortiguador: distinto al comprimir que al extender, y más blando a partir de la rodilla (baches, pianos)
const damper = (v, up, down) => v > 0 ? up * (v < KNEE ? v : KNEE + (v - KNEE) * FAST) : down * (v > -KNEE ? v : -KNEE + (v + KNEE) * FAST);
const stop = (d) => (d > TRAVEL ? (d - TRAVEL) * STOP : d < -DROOP ? (d + DROOP) * STOP : 0);

// giro de una rueda: par exterior y freno. El freno nunca la hace girar al revés: la deja clavada
function spin(w, T, Tb, J, h) {
  const u = w + h * T / J, max = h * Tb / J, n = u > max ? u - max : u < -max ? u + max : 0;
  return n < 0 ? 0 : n;
}

// marchas: sube al llegar arriba y reduce frenando en cuanto la de abajo no se pasa de vueltas
function gearbox(car, x, om, brake, dt) {
  const w = 0.5 * (om[2] + om[3]), g = car.gearN, road = Math.max(w, car.v / RADIUS * 0.9);
  x[X.since] += dt;
  if (!brake && g < 8 && x[X.since] > 0.12 && w * RATIO[g] * RPM > ENGINE.up && car.v / RADIUS * 1.25 * RATIO[g] * RPM > ENGINE.up) { car.gearN++; x[X.shift] = ENGINE.cut; x[X.since] = 0; }
  else if (g > 1 && x[X.since] > (brake ? ENGINE.gap : 0.25) && road * RATIO[g - 1] * RPM < (brake ? 11500 : 10400)) { car.gearN--; x[X.shift] = ENGINE.cut; x[X.since] = 0; }
}
