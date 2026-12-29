// Sólido rígido en 3D para lo que ya no conduce nadie: coches accidentados y piezas grandes sueltas.
// Marco de la pista: x avance, y izquierda, z arriba. El suelo es z = 0 y las barreras, y = ±T.wallIn(s).
// Se apoya en puntos y en discos (ruedas). Cada apoyo es un muelle que al devolver da poco: la chapa se arruga, no rebota.
// Se integra el momento angular (no la velocidad de giro): una rueda a 150 rad/s se comporta como el giróscopo que es.
const G = 9.81;
export const HZ = 960;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// shape: { m, I: [x,y,z], points: [{ p, id, k, c, mu }], discs: [{ p, r, w, id, k, c, mu }], wall: k, cd }
// Un body solo lleva números y listas: el multijugador lo copia tal cual.
export function newBody({ s, d, z = 0, v = [0, 0, 0], yaw = 0, spin = [0, 0, 0], q = null }, shape) {
  const b = { s, d, z, vx: v[0], vy: v[1], vz: v[2], qx: q ? q[0] : 0, qy: q ? q[1] : 0, qz: q ? q[2] : Math.sin(yaw / 2), qw: q ? q[3] : Math.cos(yaw / 2),
    Lx: 0, Ly: 0, Lz: 0, wx: spin[0], wy: spin[1], wz: spin[2], onG: 0, onW: 0, grind: 0, ds: 0, still: 0, t: 0, off: 0 };
  axes(b); const I = shape.I, a = dotX(spin) * I[0], c = dotY(spin) * I[1], e = dotZ(spin) * I[2];
  b.Lx = R[0] * a + R[1] * c + R[2] * e; b.Ly = R[3] * a + R[4] * c + R[5] * e; b.Lz = R[6] * a + R[7] * c + R[8] * e;
  return b;
}
const R = new Float64Array(9);
const dotX = (v) => R[0] * v[0] + R[3] * v[1] + R[6] * v[2], dotY = (v) => R[1] * v[0] + R[4] * v[1] + R[7] * v[2], dotZ = (v) => R[2] * v[0] + R[5] * v[1] + R[8] * v[2];
function axes(b) {
  const { qx: x, qy: y, qz: z, qw: w } = b;
  R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y - z * w); R[2] = 2 * (x * z + y * w);
  R[3] = 2 * (x * y + z * w); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z - x * w);
  R[6] = 2 * (x * z - y * w); R[7] = 2 * (y * z + x * w); R[8] = 1 - 2 * (x * x + y * y);
}
export const upOf = (b) => 1 - 2 * (b.qx * b.qx + b.qy * b.qy);
export const yawOf = (b) => Math.atan2(2 * (b.qx * b.qy + b.qz * b.qw), 1 - 2 * (b.qy * b.qy + b.qz * b.qz));
// giro en ejes del mundo a mano (para empujones desde fuera)
export function twist(b, shape, dx, dy, dz) {
  axes(b); const v = [dx, dy, dz], I = shape.I, a = dotX(v) * I[0], c = dotY(v) * I[1], e = dotZ(v) * I[2];
  b.Lx += R[0] * a + R[1] * c + R[2] * e; b.Ly += R[3] * a + R[4] * c + R[5] * e; b.Lz += R[6] * a + R[7] * c + R[8] * e;
}

let fx = 0, fy = 0, fz = 0, tx = 0, ty = 0, tz = 0;
const push = (x, y, z, X, Y, Z) => { fx += X; fy += Y; fz += Z; tx += y * Z - z * Y; ty += z * X - x * Z; tz += x * Y - y * X; };

// Avanza dt. ground(s, d) -> [agarre, arrastre] del suelo ahí. hit(apoyo, velocidad de choque, 'w'|'g', lado) en cada golpe nuevo.
export function stepBody(T, b, shape, dt, ground, hit) {
  const n = Math.max(1, Math.ceil(dt * HZ - 1e-6)), h = dt / n, { m, I, points, discs = [] } = shape, kc = T.k[T.idx(b.s)];
  let grind = 0; b.ds = 0;
  // curva peraltada: el peso tira hacia abajo del peralte y la propia curva lo aprieta contra él
  const bi = T.banked ? T.idx(b.s) : 0, bt = T.banked && T.banked[bi] ? T.slope(bi, b.d) : 0, bc = 1 / Math.sqrt(1 + bt * bt);
  for (let q = 0; q < n; q++) {
    axes(b);
    // velocidad de giro a partir del momento
    const a = (R[0] * b.Lx + R[3] * b.Ly + R[6] * b.Lz) / I[0], c = (R[1] * b.Lx + R[4] * b.Ly + R[7] * b.Lz) / I[1], e = (R[2] * b.Lx + R[5] * b.Ly + R[8] * b.Lz) / I[2];
    const wx = R[0] * a + R[1] * c + R[2] * e, wy = R[3] * a + R[4] * c + R[5] * e, wz = R[6] * a + R[7] * c + R[8] * e;
    fx = fy = fz = tx = ty = tz = 0;
    const speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz), air = -(shape.cd ?? 0) * speed;
    fx += air * b.vx; fy += air * b.vy; fz += air * b.vz - m * G;
    if (bt) { fy += m * G * bt * bc; fz += m * G * (1 - bc) - m * b.vx * b.vx * kc * bt * bc; }
    const side = b.d >= 0 ? 1 : -1, W = T.wallIn(b.s, side);
    const total = points.length + discs.length * 2;
    for (let i = 0; i < total; i++) {
      const disc = i >= points.length, o = disc ? discs[(i - points.length) >> 1] : points[i];
      if (b.off >> o.id & 1) continue;
      const p = o.p; let rx = R[0] * p[0] + R[1] * p[1] + R[2] * p[2], ry = R[3] * p[0] + R[4] * p[1] + R[5] * p[2], rz = R[6] * p[0] + R[7] * p[1] + R[8] * p[2];
      const reach = disc ? o.r + o.w : 0, shoulder = disc ? ((i - points.length) & 1 ? 1 : -1) * o.w : 0;
      // --- suelo
      if (b.z + rz - reach < 0) {
        let x = rx, y = ry, z = rz;
        if (disc) {
          // punto más bajo del borde: se baja por el plano de la rueda
          const ax = R[1], ay = R[4], az = R[7], l = Math.sqrt(Math.max(1e-6, 1 - az * az)), k = o.r / l;
          x += ax * az * k + ax * shoulder; y += ay * az * k + ay * shoulder; z += (az * az - 1) * k + az * shoulder;
        }
        const pen = -(b.z + z), bit = 1 << o.id;
        if (pen > 0) {
          const vx = b.vx + wy * z - wz * y, vy = b.vy + wz * x - wx * z, vz = b.vz + wx * y - wy * x;
          if (!(b.onG & bit)) { b.onG |= bit; if (hit && -vz > 1) hit(o, -vz, 'g', 0); }
          const share = disc ? 0.5 : 1, N = Math.max(0, share * (o.k * Math.min(pen, 0.25) - o.c * vz) * (vz > 0 && !disc ? 0.35 : 1));
          const g = ground(b.s + x, b.d + y), mu = o.mu * g[0] + g[1];
          let sl = vx, st = vy;
          if (o.roll != null && Math.abs(R[7]) < 0.8) {
            // rueda que aún gira: agarra de lado, rueda de largo
            const k = 1 / Math.sqrt(R[1] * R[1] + R[4] * R[4]), gx = R[4] * k, gy = -R[1] * k, al = (vx * gx + vy * gy) * (1 - o.roll);
            sl -= al * gx; st -= al * gy;
          }
          const vt = Math.sqrt(vx * vx + vy * vy), F = mu * N / Math.max(vt, 0.25, mu * N * h / (m * 0.12));
          push(x, y, z, -F * sl, -F * st, N);
          if (!disc && vt > 3) grind += N * vt;
        } else if (pen < -0.03) b.onG &= ~bit;
      } else b.onG &= ~(1 << o.id);
      // --- barrera
      if (Math.abs(b.d + ry) + reach > W - 0.3) {
        let x = rx, y = ry, z = rz;
        if (disc) {
          const ax = R[1], ay = R[4], az = R[7], u = side * ay, l = Math.sqrt(Math.max(1e-6, 1 - u * u)), k = o.r / l;
          x += -ax * u * k + ax * shoulder; y += (side - ay * u) * k + ay * shoulder; z += -az * u * k + az * shoulder;
        }
        const pen = side * (b.d + y) - (reach || Math.abs(x) > 0.5 ? T.wallIn(b.s + x, side) : W), bit = 1 << o.id;
        if (pen > 0) {
          const vx = b.vx + wy * z - wz * y, vy = b.vy + wz * x - wx * z, vz = b.vz + wx * y - wy * x, vn = side * vy;
          if (!(b.onW & bit)) { b.onW |= bit; if (hit && vn > 1) hit(o, vn, 'w', side); }
          const N = (disc ? 0.5 : 1) * shape.wall * Math.min(pen, 0.5) * (vn > 0 ? 1 : 0.12) + (vn > 0 ? shape.wall * 0.008 * vn : 0);
          const vt = Math.sqrt(vx * vx + vz * vz), F = 0.32 * N / Math.max(vt, 0.3, 0.32 * N * h / (m * 0.12));
          push(x, y, z, -F * vx, -side * N, -F * vz);
          if (vt > 3) grind += N * vt;
        } else if (pen < -0.05) b.onW &= ~bit;
      } else b.onW &= ~(1 << o.id);
    }
    b.vx += fx / m * h; b.vy += fy / m * h; b.vz += fz / m * h;
    const damp = 1 - (shape.spinDrag ?? 0.05) * h; b.Lx = b.Lx * damp + tx * h; b.Ly = b.Ly * damp + ty * h; b.Lz = b.Lz * damp + tz * h;
    // avanza; la pista gira bajo el coche en las curvas
    const ds = b.vx * h / Math.max(0.3, 1 - kc * b.d), turn = -kc * ds;
    b.s += ds; b.ds += ds; b.d += b.vy * h; b.z += b.vz * h;
    { const x = b.vx, l = b.Lx; b.vx -= turn * b.vy; b.vy += turn * x; b.Lx -= turn * b.Ly; b.Ly += turn * l; }
    const ox = wx * h / 2, oy = wy * h / 2, oz = (wz * h + turn) / 2, { qx: x, qy: y, qz: z, qw: w } = b;
    b.qx += ox * w + oy * z - oz * y; b.qy += oy * w + oz * x - ox * z; b.qz += oz * w + ox * y - oy * x; b.qw -= ox * x + oy * y + oz * z;
    const l = 1 / Math.sqrt(b.qx * b.qx + b.qy * b.qy + b.qz * b.qz + b.qw * b.qw); b.qx *= l; b.qy *= l; b.qz *= l; b.qw *= l;
    b.wx = wx; b.wy = wy; b.wz = wz;
  }
  b.s = T.wrap(b.s); b.t += dt; b.grind = clamp(grind / n / (m * 150), 0, 1);
  const calm = Math.abs(b.vx) + Math.abs(b.vy) + Math.abs(b.vz) < 0.25 && Math.abs(b.wx) + Math.abs(b.wy) + Math.abs(b.wz) < 0.3;
  b.still = calm ? b.still + dt : 0;
}

// suelo bajo cada apoyo: [agarre, arrastre]. La grava se come el coche; la hierba, mojada, casi nada
const out = [0, 0];
export const groundOf = (T, wet) => (s, d) => {
  const type = Math.abs(d) <= T.hwAt(s) + 1.2 ? 2 : T.surface(s, d >= 0 ? 1 : -1);
  if (type === 0) { out[0] = 0.5 - 0.15 * wet; out[1] = 0.08; } else if (type === 1) { out[0] = 0.4; out[1] = 0.42; } else { out[0] = 1 - 0.42 * wet; out[1] = 0.004; }
  return out;
};

// ---------------------------------------------------------------- formas
export const CG = 0.3;   // altura del centro de masas del coche
const TK = 90000, SAG = 850 * G / 4 / TK;
const P = (id, x, y, z, k = 260000, mu = 0.42) => ({ id, p: [x, y, z - CG], k, c: 7000, mu });
// apoyos 0-3: ruedas (DI, DD, TI, TD) · 4-5 puntas del alerón delantero · 6 morro · 7-8 alerón trasero · el resto, bañera, suelo y arco
export const CAR = {
  m: 850, I: [190, 1000, 1480], wall: 420000, cd: 0.9,
  discs: [[1.8, 0.8, 0.15], [1.8, -0.8, 0.15], [-1.8, 0.78, 0.19], [-1.8, -0.78, 0.19]].map(([x, y, w], id) => ({ id, p: [x, y, 0.36 - SAG - CG], r: 0.36, w, k: TK, c: 4200, mu: 1.15, roll: 0.75 })),
  points: [P(4, 2.8, 0.94, 0.1, 60000), P(5, 2.8, -0.94, 0.1, 60000), P(6, 2.88, 0, 0.17), P(7, -2.5, 0.52, 0.95, 70000), P(8, -2.5, -0.52, 0.95, 70000),
    P(9, 1.15, 0.5, 0.075), P(10, 1.15, -0.5, 0.075), P(11, -1.5, 0.62, 0.085), P(12, -1.5, -0.62, 0.085), P(13, -2.45, 0, 0.3),
    P(14, 0.1, 0.74, 0.52), P(15, 0.1, -0.74, 0.52), P(16, 0.45, 0.2, 0.92), P(17, 0.45, -0.2, 0.92), P(18, -0.35, 0, 1.0), P(19, 2.0, 0, 0.17)],
};
export const wheelShape = (w) => ({ m: 22, I: [0.95, 1.6, 0.95], wall: 30000, cd: 0.02, spinDrag: 0.4, points: [], discs: [{ id: 0, p: [0, 0, 0], r: 0.36, w, k: 26000, c: 130, mu: 0.8 }] });
// ala suelta: placa de carbono de punta a punta (medias medidas), con mucho aire
export const wingShape = (x, y, z) => ({ m: 9, I: [2.2, 0.7, 2.4], wall: 9000, cd: 0.16, spinDrag: 1.1,
  points: [-1, 1].flatMap((i, a) => [-1, 1].flatMap((j, b) => [-1, 1].map((k, c) => ({ id: a * 4 + b * 2 + c, p: [i * x, j * y, k * z], k: 7000, c: 45, mu: 0.45 })))) });
