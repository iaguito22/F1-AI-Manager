// Lo que el muro sabe (con margen de error) antes de decidir: dónde saldría tras parar, cuánto aguanta la goma y qué
// dice el radar. Solo lee la simulación; no toca nada ni consume su azar.

import { CLIFF } from '../physics/tyres.js';

export const PIT_LOSS = 22;                                  // segundos que cuesta pasar por boxes, a ojo
export const pitLoss = (sim) => (sim.flag !== 'GREEN' ? PIT_LOSS * 0.5 : PIT_LOSS);

// si parase ahora: posición prevista y con quién saldría
export function rejoin(sim, car) {
  const order = sim.raceOrder || [], i = order.indexOf(car);
  if (i < 0 || car.retired || car.finished) return null;
  const loss = pitLoss(sim);
  let pos = i + 1, ahead = null, behind = null;
  for (let k = i + 1; k < order.length; k++) {
    const o = order[k]; if (o.retired) continue;
    const g = sim.gapTo(o, car);
    if (g < loss) { pos++; ahead = { car: o, gap: loss - g }; } else { behind = { car: o, gap: g - loss }; break; }
  }
  if (!ahead && i > 0) { const a = order[i - 1]; ahead = { car: a, gap: sim.gapTo(car, a) + loss }; }
  return { pos, ahead, behind, loss, traffic: !!ahead && ahead.gap < 1.5 };
}

// vueltas que le quedan de goma antes del precipicio
export const tyreLaps = (car, perLap) => Math.max(0, (CLIFF - car.tyre.wear) / Math.max(0.004, perLap));

const hash = (a, b) => {
  let h = (a ^ (b * 2654435761)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0; h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export const rainWord = (r) => (r > 0.6 ? 'fuerte' : r > 0.3 ? 'moderada' : 'débil');

// parte meteorológico: acierta más cuanto menos falta. A veces anuncia un chubasco que no llega.
export function forecast(sim, horizon = 15 * 60) {
  const W = sim.wx; if (!W?.ev) return null;
  const t = sim.t, k = W.ev.findIndex((e) => e.t > t);
  const e = k >= 0 ? W.ev[k] : null;
  if (e && e.t - t <= horizon) {
    const prev = k > 0 ? W.ev[k - 1].rain : W.target, lead = e.t - t, blur = Math.min(1, lead / 600);
    const u = hash(sim.seed, k), v = hash(sim.seed + 17, k);
    const mins = Math.max(1, Math.round((lead * (1 + (u - 0.5) * 0.45 * blur)) / 60));
    const rain = Math.max(0, Math.min(1, e.rain + (v - 0.5) * 0.35 * blur));
    const kind = e.rain > prev + 0.05 ? (prev < 0.05 ? 'rain' : 'more') : e.rain < 0.05 ? 'stop' : 'less';
    const prob = Math.round((0.96 - blur * (0.2 + u * 0.18)) * 20) * 5;
    return { kind, mins, rain, prob, real: true };
  }
  // falsa alarma: en algunas franjas de 6 minutos el radar ve una nube que luego no descarga
  if (W.target < 0.05 && W.line < 0.05 && W.kind !== 'dry' || (W.kind === 'dry' && W.target < 0.05)) {
    const slot = Math.floor(t / 360), u = hash(sim.seed + 101, slot);
    if (u < (W.kind === 'dry' ? 0.12 : 0.22)) {
      const eta = (slot + 1) * 360 - t + 60;
      return { kind: 'rain', mins: Math.max(1, Math.round(eta / 60)), rain: 0.2 + hash(sim.seed + 5, slot) * 0.4, prob: Math.round((0.25 + u) * 20) * 5, real: false };
    }
  }
  return null;
}
