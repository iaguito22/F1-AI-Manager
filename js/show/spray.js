import { waterAt } from '../physics/trackstate.js';
import { clamp } from './tyres.js';

// La rejilla ya recoge los chaparrones, los charcos y el secado por carril.
// Muestrear las dos rodadas como en tyreStep, sin aplicar la lluvia dos veces.
export function sprayWater(sim, car) {
  if (!sim.wx || sim.wx.wet < .001) return 0;
  if (car.inPit) return sim.wx.wet * .5;
  const { T, track } = sim;
  return clamp((waterAt(T, track, car.s, car.d + .8) + waterAt(T, track, car.s, car.d - .8)) * .5);
}

// Las gotas salen en proporción al agua pisada. Con una película fina
// queda poca niebla suspendida, sobre todo cuando deja de llover.
export function mistFraction(sim, car, water) {
  if (!water) return 0;
  const rain = clamp(sim.wx.rain * sim.rainCell(car.s));
  return .55 * water + .45 * rain;
}
