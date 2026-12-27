// Pista viva: rejilla de 20 m × 11 carriles con goma pegada, restos sueltos (marbles) y agua.
// Los coches la cambian al pasar (engoman, barren, secan) y el tiempo la moja o la seca por tramos.
import { wetGrip } from '../sim/const.js';

export const LANES = 11, CELL = 20, LW = 1.8, HALF = LANES * LW / 2;
export const laneOf = (d) => { const l = Math.floor((d + HALF) / LW); return l < 0 ? 0 : l >= LANES ? LANES - 1 : l; };

export function newTrackState(T) {
  const n = Math.round(T.L / CELL), step = T.L / n;
  const g = { n, step, rub: new Float32Array(n * LANES), marb: new Float32Array(n * LANES), wat: new Float32Array(n * LANES),
    lineLane: new Uint8Array(n), lineWat: new Float32Array(n), cur: 0, lineGrip: 0.985, meanLine: 0, meanOff: 0 };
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
  return rubberGrip(g, k, w) * (1 - 0.05 * g.marb[k]) * wetGrip(c, w);
}

// un coche recorre la celda c por el carril de sus ruedas izquierdas (a) y derechas (b)
export function layRubber(g, c, a, b, work, drying) {
  for (const l of a === b ? [a] : [a, b]) {
    const k = c * LANES + l, w = g.wat[k];
    if (w < 0.08) g.rub[k] += (1 - g.rub[k]) * 0.0011 * work;
    g.marb[k] *= 0.86;
    if (w > 0) g.wat[k] = w * (1 - drying);
  }
  // los restos salen hacia fuera de donde se pisa
  const lo = Math.min(a, b) - 1, hi = Math.max(a, b) + 1;
  for (const [l, q] of [[lo, 0.6], [lo - 1, 1], [hi, 0.6], [hi + 1, 1]]) if (l >= 0 && l < LANES) {
    const k = c * LANES + l; g.marb[k] = Math.min(1, g.marb[k] + 0.0035 * q * work);
  }
}

// un trozo de rejilla por paso: el agua tiende a lo que llueve y se evapora; el chaparrón se lleva la goma
export function weatherSlice(T, g, dt, steps, rain, dryRate, rainAt, pudAt) {
  for (let q = 0; q < steps; q++) {
    const c = g.cur, s = (c + 0.5) * g.step, eq = Math.min(1, rain * 1.12 * rainAt(s) * pudAt(s)), DTc = dt * g.n / steps;
    for (let l = 0; l < LANES; l++) {
      const k = c * LANES + l, w = g.wat[k];
      if (eq > w) g.wat[k] = w + (eq - w) * Math.min(1, DTc / 70);
      else if (w > 0) { const x = w + (eq - w) * Math.min(1, DTc * dryRate) - DTc * 0.00025; g.wat[k] = x < 0.002 ? 0 : x; }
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
