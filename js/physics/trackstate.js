// Pista viva: rejilla de 20 m × 11 carriles con goma pegada, restos sueltos (marbles) y agua.
// Los coches la cambian al pasar (engoman, barren, secan) y el tiempo la moja o la seca por tramos.
import { wetGrip } from '../sim/const.js';

export const LANES = 11, CELL = 20, LW = 1.8, HALF = LANES * LW / 2;
export const laneOf = (d) => { const l = Math.floor((d + HALF) / LW); return l < 0 ? 0 : l >= LANES ? LANES - 1 : l; };

// Arena (solo donde hay viento: g.sand es null en los demás): agarre que quita pisarla, y con la que se pega a la goma
export const SAND = { lane: 0.008, dirt: 0.10, total: 0.0135, cost: 0.00017 };

export const hash = (a, b) => {
  let h = (a ^ (b * 2654435761)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0; h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// lo que no cambia: cuánto se asoma cada celda al viento y cómo le da (a favor, en contra, de lado)
function airOf(T, g) {
  const V = T.meta.viento, n = g.n, exp = new Float32Array(n), along = new Float32Array(n), cross = new Float32Array(n);
  const [wx, wz] = V.dir, q = Math.hypot(wx, wz), a = [0, 0, 0], b = [0, 0, 0];
  for (let c = 0; c < n; c++) {
    const s = (c + 0.5) * g.step; let e = V.base;
    for (const [s0, s1, k] of V.zonas) {
      const len = T.ahead(s0, s1), u = T.ahead(s0, s); if (u > len) continue;
      e = Math.max(e, k * Math.min(1, (u + 30) / 90, (len - u + 30) / 90) * (0.72 + 0.28 * hash(c >> 1, 77)));   // unas dunas tapan más que otras
    }
    exp[c] = e;
    T.pos(s - 5, 0, a); T.pos(s + 5, 0, b);
    const tx = b[0] - a[0], tz = b[2] - a[2], tl = Math.hypot(tx, tz);
    T.pos(s, 0, a); T.pos(s, 1, b); const nx = b[0] - a[0], nz = b[2] - a[2], nl = Math.hypot(nx, nz);
    along[c] = (wx * tx + wz * tz) / (q * tl); cross[c] = (wx * nx + wz * nz) / (q * nl);   // + = hacia la izquierda
  }
  return { exp, along, cross };
}

export function newTrackState(T) {
  const n = Math.round(T.L / CELL), step = T.L / n;
  const g = { n, step, rub: new Float32Array(n * LANES), marb: new Float32Array(n * LANES), wat: new Float32Array(n * LANES),
    lineLane: new Uint8Array(n), lineWat: new Float32Array(n), cur: 0, lineGrip: 0.985, meanLine: 0, meanOff: 0,
    sand: T.meta?.viento ? new Float32Array(n * LANES) : null, sandLine: null, sandOn: 0, sandOff: 0, sandCost: 0 };
  if (g.sand) { g.sandLine = new Float32Array(n); T.aire ||= airOf(T, g); }
  for (let c = 0; c < n; c++) {
    g.lineLane[c] = laneOf(T.ideal[T.idx((c + 0.5) * step)]);
    // el circuito no parte de cero: queda algo de goma vieja en la trazada
    for (let l = 0; l < LANES; l++) g.rub[c * LANES + l] = 0.22 * Math.exp(-0.5 * ((l - g.lineLane[c]) / 1.1) ** 2);
  }
  return g;
}

// agarre relativo de una celda sin contar el agua ni los restos (0,975 verde … 1,002 engomada)
export const rubberGrip = (g, k, wat) => { const r = g.rub[k]; return 0.975 + 0.027 * r - (wat > 0.05 ? Math.min(0.06, wat * 0.14) * r : 0); };
export const cellAt = (T, g, s) => { const c = Math.floor(T.wrap(s) / g.step); return c >= g.n ? 0 : c; };
export const waterAt = (T, g, s, d) => g.wat[cellAt(T, g, s) * LANES + laneOf(d)];

// agarre en un carril para ese compuesto (lo que un piloto ve: brillo del agua, restos y color del asfalto)
export function laneGrip(T, g, s, d, c) {
  const k = cellAt(T, g, s) * LANES + laneOf(d), w = g.wat[k];
  return rubberGrip(g, k, w) * (1 - 0.05 * g.marb[k]) * wetGrip(c, w) * (g.sand ? 1 - SAND.total * g.sand[k] : 1);
}

// un coche recorre la celda c por el carril de sus ruedas izquierdas (a) y derechas (b)
export function layRubber(g, c, a, b, work, drying) {
  const base = c * LANES, rub = g.rub, marb = g.marb, wat = g.wat;
  const kA = base + a, wA = wat[kA];
  if (wA < 0.08) rub[kA] += (1 - rub[kA]) * 0.0011 * work;
  marb[kA] *= 0.86;
  if (wA > 0) wat[kA] = wA * (1 - drying);
  if (b !== a) {
    const kB = base + b, wB = wat[kB];
    if (wB < 0.08) rub[kB] += (1 - rub[kB]) * 0.0011 * work;
    marb[kB] *= 0.86;
    if (wB > 0) wat[kB] = wB * (1 - drying);
  }
  if (g.sand) sweep(g.sand, base, a, b);
  // los restos salen hacia fuera de donde se pisa (desenrollado sin arrays temporales)
  const lo = a < b ? a - 1 : b - 1, hi = a > b ? a + 1 : b + 1;
  const m06 = 0.0035 * 0.6 * work, m10 = 0.0035 * work;
  if (lo >= 0 && lo < LANES) { const k = base + lo; const v = marb[k] + m06; marb[k] = v < 1 ? v : 1; }
  if (lo - 1 >= 0 && lo - 1 < LANES) { const k = base + lo - 1; const v = marb[k] + m10; marb[k] = v < 1 ? v : 1; }
  if (hi >= 0 && hi < LANES) { const k = base + hi; const v = marb[k] + m06; marb[k] = v < 1 ? v : 1; }
  if (hi + 1 >= 0 && hi + 1 < LANES) { const k = base + hi + 1; const v = marb[k] + m10; marb[k] = v < 1 ? v : 1; }
}

// el coche barre la arena que pisa y echa parte a los lados. Despacio: con 22 coches, un par de vueltas (medido: con más,
// en clasificación bastaba la vuelta de salida para dejarla limpia y daba igual salir ya que esperar)
function sweep(sand, base, a, b) {
  const lo = a < b ? a : b, hi = a > b ? a : b; let out = 0;
  for (let l = lo; l <= hi; l++) { const x = sand[base + l]; out += x * 0.06; sand[base + l] = x * 0.94; }
  if (out < 1e-4) return;
  if (lo > 0) { const k = base + lo - 1, v = sand[k] + out * 0.1; sand[k] = v < 1 ? v : 1; }
  if (hi < LANES - 1) { const k = base + hi + 1, v = sand[k] + out * 0.1; sand[k] = v < 1 ? v : 1; }
}

// arena en la trazada y fuera, y lo que cuesta por vuelta (s) rodar ahora por la trazada
export function sandSummary(g, exp) {
  let on = 0, off = 0, w = 0, cost = 0;
  for (let c = 0; c < g.n; c++) {
    const k = c * LANES, l = g.lineLane[c], S = g.sand, x = 0.7 * S[k + l] + 0.15 * (S[k + Math.max(0, l - 1)] + S[k + Math.min(LANES - 1, l + 1)]);
    g.sandLine[c] = x; cost += x;
    if (exp[c] > 0.4) { w += exp[c]; on += x; off += (S[k + (l + 4) % LANES] + S[k + (l + 7) % LANES]) / 2; }
  }
  g.sandOn = w ? on / w : 0; g.sandOff = w ? off / w : 0; g.sandCost = cost * g.step * SAND.cost;
}

// un trozo de rejilla por paso: el agua tiende a lo que llueve y se evapora; el chaparrón se lleva la goma
export function weatherSlice(T, g, dt, steps, rain, dryRate, rainAt, pudAt) {
  for (let q = 0; q < steps; q++) {
    const c = g.cur, s = (c + 0.5) * g.step, eq = Math.min(1, rain * 1.12 * rainAt(s) * pudAt(s)), DTc = dt * g.n / steps, seca = typeof dryRate === 'function' ? dryRate(s) : dryRate;
    for (let l = 0; l < LANES; l++) {
      const k = c * LANES + l, w = g.wat[k];
      if (eq > w) g.wat[k] = w + (eq - w) * Math.min(1, DTc / 70);
      else if (w > 0) { const x = w + (eq - w) * Math.min(1, DTc * seca) - DTc * 0.00025; g.wat[k] = x < 0.002 ? 0 : x; }
      if (w > 0.25) { g.rub[k] *= 1 - Math.min(0.5, DTc * 0.0005 * w); g.marb[k] *= 1 - Math.min(0.5, DTc * 0.01 * w); }
    }
    g.lineWat[c] = g.wat[c * LANES + g.lineLane[c]];
    if (++g.cur >= g.n) { g.cur = 0; summarize(g); }
  }
}

export function summarize(g) {
  let on = 0, off = 0, gr = 0;
  for (let c = 0; c < g.n; c++) {
    const k = c * LANES, l = g.lineLane[c];
    on += g.wat[k + l]; gr += 0.975 + 0.027 * g.rub[k + l];
    off += (g.wat[k + (l + 4) % LANES] + g.wat[k + (l + 7) % LANES]) / 2;
  }
  g.meanLine = on / g.n; g.meanOff = Math.max(off / g.n, g.meanLine); g.lineGrip = gr / g.n;
}

export function setWater(g, w) { g.wat.fill(w); g.lineWat.fill(w); summarize(g); }
