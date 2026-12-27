import { clamp, smooth } from './surface.js';
import { COMPOUNDS } from '../teams.js';

// La animación lee la parada. En una parada lenta se prolonga la fase de apriete.
export function service(car) {
  const duration=car.stopTime||2.5;
  const time=car.pitPhase==='stop'?car.pitT||0:0;
  const p=clamp(Math.min(time/Math.min(duration,3),0.74)+0.26*smooth(duration*0.74,duration,time));
  return {p,lift:0.083*smooth(0.035,0.16,p)*(1-smooth(0.81,0.94,p))};
}
export function nextCompound(car) {
  const planned=car.strategy?.stints?.[(car.stint??0)+1]?.c;
  if(COMPOUNDS[car.wxC])return car.wxC;
  return planned||(car.tyre.c==='H'?'M':'H');
}

export function changePhase(p,i) {
  return clamp(p-(i>=2?0.022:0)-(i%2)*0.009);
}
