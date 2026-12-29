// Lo que el muro sabe (con margen de error) antes de decidir: dónde saldría tras parar, cuánto aguanta la goma y qué
// dice el radar. Solo lee la simulación; no toca nada ni consume su azar.

import { windCast } from '../sim/viento.js';
import { CLIFF, pitCost } from '../sim/goma.js';

export const pitLoss = (sim) => (sim.flag !== 'GREEN' ? 0.5 : 1) * pitCost(sim.T);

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

// viento y arena (circuitos con meta.viento), dicho para el muro: qué pasa ahora, qué viene y lo que cuesta. null = sin viento
export function windInfo(sim) {
  const W = sim.wind, g = sim.track; if (!W || !g.sand) return null;
  const F = windCast(sim), kmh = Math.round(W.v * 3.6 / 5) * 5, wet = (sim.wx?.wet || 0) > 0.05;
  const word = (k) => (k > 0.8 ? 'muy fuerte' : k > 0.6 ? 'fuerte' : 'moderada');
  return { kmh, gust: !!W.on, cost: wet ? 0 : g.sandCost, on: g.sandOn, off: g.sandOff, wet, next: F && !F.now ? F : null, word: F ? word(F.k) : '',
    when: F && !F.now ? (F.secs < 45 ? 'en menos de 1 min' : `en ~${Math.round(F.secs / 60) || 1} min`) : '' };
}

// parte meteorológico: acierta más cuanto menos falta.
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
  return null;
}
