import { clamp, smooth } from './surface.js';
import { idealTyre } from '../sim/const.js';
import { COMPOUNDS } from '../teams.js';

// La animación lee la parada. En una parada lenta se prolonga la fase de apriete.
export function service(car) {
  const duration=car.stopTime||2.5;
  const time=car.pitPhase==='stop'?car.pitT||0:0;
  const p=clamp(Math.min(time/Math.min(duration,3),0.74)+0.26*smooth(duration*0.74,duration,time));
  return {p,lift:0.083*smooth(0.035,0.16,p)*(1-smooth(0.81,0.94,p))};
}

// Predicción puramente visual. Un cambio de estrategia de última hora se
// confirma al montar las gomas en sim/pit.js y siempre tiene la última palabra.
export function nextCompound(car,sim) {
  const planned=car.strategy?.stints?.[(car.stint??0)+1]?.c;
  if(car.mgr&&!sim?.autoMgr)return planned||car.tyre.c;
  if(COMPOUNDS[car.wxC])return car.wxC;
  if(car.wxC==='slick'&&sim?.raceLaps){
    const box=car.mgr?sim.T.pit.boxes[Math.floor(car.i/2)]:null;
    const lap=car.lap+(box?.s>sim.T.L*0.5?1:0);
    const left=(sim.raceLaps-lap)/sim.raceLaps;
    return left<0.42?'S':left<0.7?'M':'H';
  }
  const wet=idealTyre(Math.max(car.wetEst||0,sim?.wx?.line||0));
  if(wet&&!COMPOUNDS[planned]?.wet)return wet;
  return planned||(car.tyre.c==='H'?'M':'H');
}

export function changePhase(p,i) {
  return clamp(p-(i>=2?0.022:0)-(i%2)*0.009);
}
