// Lo que un muro sabe de sus gomas: desgaste por vuelta y segundos que cuesta. Mismos números que la física
// (js/physics/tyres.js); lo usan la estrategia de la IA, el plan del mánager, las tarjetas y la radio.
import { COMPOUNDS } from '../teams.js';
import { MGR, WEAR_LAPS, wetGrip } from './const.js';
import { wearGrip, CLIFF } from '../physics/tyres.js';

export const SEC = 45;                                // segundos por vuelta que cuesta perder todo el agarre (medido, ~85 s de vuelta)
export const WARM = { S: 0.4, M: 0.8, H: 1.6, I: 0.6, W: 0.6 };   // calentar la goma en la vuelta de salida
export const PACE = { S: 0, M: 0.65, H: 1.2 };        // goma nueva y a su temperatura, frente al blando
export { CLIFF };

// desgaste previsto por vuelta de carrera; tyre: lo fino que es el piloto con la goma (1 = media)
export const wearPerLap = (c, laps, k = MGR.WEAR_K) => COMPOUNDS[c].wear * k / WEAR_LAPS(laps, true);
// vueltas de carrera que aguanta antes de que se hunda
export const tyreLife = (c, laps, k) => CLIFF / wearPerLap(c, laps, k);
// segundos por vuelta que se pierden con ese desgaste
export const wearLoss = (w) => SEC * (1 - wearGrip(w));
// tiempo de una tanda de n vueltas (empezando con desgaste w0) frente a un blando siempre nuevo
export function stintTime(c, n, laps, { w0 = 0, k, pace = PACE[c] } = {}) {
  const r = wearPerLap(c, laps, k); let t = 0;
  for (let a = 0; a < n; a++) t += pace + wearLoss(w0 + r * (a + 0.5));
  return t;
}
// lo que se pierde por vuelta con esa goma y esa agua frente a la mejor posible (para tarjetas y planes con lluvia)
export const waterLoss = (c, w) => {
  const g = (x) => (COMPOUNDS[x].wet ? 1 : 0.985) * wetGrip(x, w);
  return SEC * (Math.max(g('S'), g('I'), g('W')) - g(c));
};
// liso para lo que queda tras la lluvia: el más blando que llega
export function slickFor(left, laps) {
  for (const c of 'SM') if (left <= tyreLife(c, laps) * 1.02) return c;
  return 'H';
}
