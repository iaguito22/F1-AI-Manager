// Simulador del equipo (mánager). En modo consistente el piloto no prueba nada en pista (vueltas iguales para comparar
// reglajes), así que esas vueltas no le sirven para aprender. Al volver al garaje las recupera aquí: él solo, sin tráfico,
// con su mismo cerebro (lo que aprende se queda), en una simulación aparte que avanza por bloques de pasos.
// Así acaba el día con las mismas vueltas de aprendizaje que si no hubiera usado el modo consistente.
import { Sim } from './sim.js';
import { COMPOUNDS } from './teams.js';

export class TeamSim {
  constructor(sim, car, laps) {
    this.car = car; this.target = laps; this.done = 0;
    const g = this.g = new Sim(sim.T, { seed: ((sim.t * 1000) | 0) ^ (car.i * 7919), raceLaps: sim.raceLaps, brains: { [car.code]: car.brain }, noShuffle: true, only: car.code, weekend: sim.weekend });
    g.weatherMode = 'dry'; g.noWind = true;
    g.startSession('FP');
    g.track.rub.set(sim.track.rub); g.track.marb.set(sim.track.marb);
    const me = this.me = g.cars[0];
    me.trim = car.trim || 0; me.susp = car.susp || 0;
    const c = COMPOUNDS[car.tyre.c]?.wet ? 'M' : car.tyre.c;
    me.plan = { runs: [{ c, laps: laps + 1, fuel: 30, go: 1, kind: 'learn' }], idx: 0 };
    g.on((e) => { if (e.type === 'lap' && e.car === me) this.done++; });
  }
  get finished() { return this.done >= this.target || this.g.session.done || (this.g.t > 20 && this.me.state === 'garage'); }
  // El muro pide tres bloques por fotograma o Infinity al aplicar ya. El resultado
  // de cada bloque depende de la semilla y el número de pasos, nunca del reloj.
  run(blocks) {
    for (let n = 0; n < blocks * 60 && !this.finished; n++) this.g.step();
    return this.finished;
  }
}
