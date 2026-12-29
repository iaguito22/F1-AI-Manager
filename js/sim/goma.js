// Lo que un muro sabe de sus gomas: desgaste por vuelta y segundos que cuesta. Mismos números que la física
// (js/physics/tyres.js); lo usan la estrategia de la IA, el plan del mánager y las tarjetas.
import { COMPOUNDS } from '../teams.js';
import { MGR, WEAR_LAPS, CROSS, wetGrip } from './const.js';
import { wearGrip, CLIFF } from '../physics/tyres.js';

export { CLIFF };
export const WARM = { S: 0.4, M: 0.8, H: 1.6, I: 0.6, W: 0.6 };   // calentar la goma en la vuelta de salida
const SEC = 45;                                       // s por vuelta que costaría perder todo el agarre (medido)
// de cada circuito (tools/gomas.mjs planes): cuánto gasta y lo que pierden medio y duro nuevos frente al blando.
// pit: segundos que cuesta una parada en verde, medidos en la simulación (entrada, box, salida y goma fría)
const SITE = {
  gp: { pit: 34, k: 1.05, M: 0.5, H: 0.85 }, mount: { pit: 37, k: 1.1, M: 0.35, H: 0.75 }, forest: { pit: 33, k: 0.98, M: 1, H: 1.4 },
  urban: { pit: 35, k: 1.12, S: 1.12, M: 0.1, H: 0.5 }, night: { pit: 39, k: 0.9, M: 0.75, H: 1.1 }, coast: { pit: 33, k: 1.03, M: 0.45, H: 1 },
  neon: { pit: 33, k: 0.95, M: 0.45, H: 0.95 },
  duna: { pit: 33, k: 1.07, M: 0.35, H: 0.65 },
};
const site = (T) => SITE[T?.meta?.id] || SITE.gp;
export const pitCost = (T) => site(T).pit;

export const siteWear = (T, c) => MGR.WEAR_K * site(T).k * (c === 'S' ? site(T).S || 1 : 1);
// desgaste por vuelta de carrera; con agua: lisos menos, y las de agua mucho más al quedarse sin ella
export function wearPerLap(c, laps, k, wat = 0) {
  const W = COMPOUNDS[c].wear * k, r = W / WEAR_LAPS(laps, true);
  if (!COMPOUNDS[c].wet) return r * (1 - 0.5 * wat);
  return r + W / 12 * (c === 'W' ? 6 : 4) * Math.max(0, Math.min(1, (0.22 - wat) / 0.2));
}
// segundos que pierde en una vuelta frente a un blando nuevo en seco
export function lapLoss(T, c, w, wat = 0) {
  const wet = COMPOUNDS[c].wet, base = wet ? 0 : site(T)[c === 'S' ? '' : c] || 0;
  return base + SEC * (1 - wearGrip(w, wet) * (wet || wat > 0 ? wetGrip(c, wat) : 1)) + (wet ? 5 * Math.min(1, w) * Math.max(0, (0.22 - wat) / 0.22) : 0);
}
// lo que se pierde por vuelta con esa goma y esa agua frente a la mejor posible
export const waterLoss = (c, wat) => SEC * (Math.max(wetGrip('S', wat), wetGrip('I', wat), wetGrip('W', wat)) - wetGrip(c, wat));
// agua que habrá en la trazada una vuelta después: con los coches encima baja deprisa cuando para, y sube más deprisa aún
export const waterNext = (wat, rain) => { const eq = Math.min(1, rain * 1.12); return eq > wat ? wat + (eq - wat) * 0.6 : Math.max(0, wat + (eq - wat) * 0.35 - 0.02); };
// liso para lo que queda tras la lluvia: el más blando que llega
export function slickFor(T, left, laps) {
  for (const c of 'SM') if (left * wearPerLap(c, laps, siteWear(T, c)) <= CLIFF + 0.04) return c;
  return 'H';
}
// tiempo acumulado de una tanda de 0, 1, 2… vueltas con goma nueva; deg: lo que ha notado el piloto (1 = lo esperado)
export function stintTable(T, c, laps, deg = 1) {
  const r = wearPerLap(c, laps, siteWear(T, c)) * deg, out = [0];
  for (let a = 0; a < laps; a++) out.push(out[a] + lapLoss(T, c, r * (a + 0.5)));
  out.wear = r; return out;
}
export { CROSS };
