// Energía: cada piloto reparte su batería. Empujar gasta, ir algo por debajo recarga, y a rebufo recargar casi no cuesta
// tiempo: por eso el que lleva rato atascado guarda vuelta y media y luego lanza el asalto con la batería llena.
import { MGR, isFP } from './const.js';

const BURN = -1.25;     // batería por vuelta de recta empujando (solo empuja donde renta)

export class Energy {
  // decide el modo (10 Hz): car.ersMode = boost | normal | charge, car.ersWhy = para qué, car.ersPlan = null | guarda | asalto
  energy(car, near, onStraight, toCorner) {
    const M = this.mgrHand(car) ? car.mgr : null, race = this.session.id === 'RACE';
    const manual = M && M.ers !== 'normal';
    if (manual) { car.ersMode = M.ers; car.ersWhy = 'muro'; car.ersPlan = null; if (!race) return; }
    const set = (m, why) => { car.ersMode = m; car.ersWhy = why; };
    if (!race) {
      const pushing = car.lapKind === 'push' || this.isQualiLaunch(car);
      const q = pushing && !isFP(this.session.id) && !M;
      return set(q ? (onStraight && toCorner > 120 && car.ers > 0.02 ? 'boost' : 'normal') : pushing ? 'normal' : 'charge', q ? 'vuelta' : '');
    }
    // rivales que cuentan: los que van en su misma vuelta (o casi), delante y detrás, en segundos
    let gA = 9, gB = 9, ahead = null;
    const v = Math.max(20, car.v);
    for (const { o, rel } of near) {
      if (o.inPit || o.retired || Math.abs(o.dist - car.dist) > this.T.L * 0.5) continue;
      const g = Math.abs(rel) / v;
      if (rel > 0) { if (g < gA) { gA = g; ahead = o; } } else if (g < gB) gB = g;
    }
    // presión: con uno pegado detrás vuelta tras vuelta se empieza a fallar (los fríos aguantan más)
    car.pressT = Math.max(0, Math.min(45, car.pressT + (gB < 0.75 ? 0.1 : -0.2)));
    car.stress = car.pressT / 45; car.nerve = 1 + car.stress * (2.4 - 1.9 * car.drv.cons);
    const left = this.raceLaps - car.lap, end = left <= 1 ? 1 : 0, bat = car.ers, D = car.drv;
    // rato pegado al mismo coche sin poder con él
    if (ahead && gA < 1.4) car.stuckT = ahead === car.stuckO ? car.stuckT + 0.1 : 0; else car.stuckT = Math.max(0, car.stuckT - 0.3);
    // (el hartazgo aparte: al acabar cada asalto stuckT vuelve a cero, pero sigue detrás del mismo)
    car.fedT = ahead && gA < 1.6 ? (ahead === car.stuckO ? car.fedT + 0.1 : 0) : Math.max(0, car.fedT - 0.3);
    car.stuckO = ahead && gA < 1.4 ? ahead : car.stuckO;
    if (manual) return;
    if (this.flag !== 'GREEN' || car.finished) return set('charge', 'neutral');
    if (!car.ersPlan && car.stuckT > 16 + 26 * D.agg && left > 1 && !(M && bat > 0.7)) this.ersPhase(car, bat > 0.72 ? 'asalto' : 'guarda');
    else if (car.ersPlan === 'guarda' && (bat > 0.8 || left <= 1)) this.ersPhase(car, gA < 1.8 ? 'asalto' : null);
    else if (car.ersPlan === 'asalto' && (bat < 0.2 || (gA > 2.2 && gB > 1) || (ahead !== car.stuckO && gA > 1.2))) { this.ersPhase(car, null); car.stuckT = 0; }
    // reserva: los calculadores guardan para defenderse; al final de carrera se gasta todo
    const keep = end ? 0 : (M ? 0.3 : 0.12 + 0.22 * D.cons * (1 - D.agg)) * (car.ersPlan === 'asalto' ? 0.4 : 1);
    if (onStraight && toCorner > 150 && car.throttle > 0.6) {
      if (gB < 0.75 && car.v > 40 && bat > keep * 0.5) return set('boost', 'defensa');
      if (bat > keep && (car.mode === 'attack' || car.ersPlan === 'asalto') && gA < 1.2 && car.ersPlan !== 'guarda') return set('boost', 'ataque');
      if (bat > keep && end && (gA < 2.5 || gB < 2)) return set('boost', 'final');
      if (bat > 0.93 && gA > 1.5 && gB > 1.5) return set('boost', 'ritmo');   // llena: lo que sobre se gasta en la recta
    }
    if (car.ersPlan === 'guarda' || (bat < keep + 0.08 && gB > 1.1)) return set('charge', 'guarda');
    set('normal', '');
  }
  ersPhase(car, plan) {
    if (car.ersPlan === plan) return;
    car.ersPlan = plan;
    if (plan) this.emit({ type: 'energy', car, plan, other: car.stuckO });
  }

  // potencia que saca ahora
  ersK(car) {
    if (car.inPit) return 1;
    const e = MGR.ers[car.ersMode];
    return e.pw > 1 && car.ers <= 0 ? 1 : e.pw;
  }
  ersStep(car, ds) {
    const own = !(car.mgr && car.mgr.ers !== 'normal'), m = car.ersMode;
    const r = m === 'boost' && own ? BURN : m === 'charge' && car.lapKind !== 'race' ? 1.1 : MGR.ers[m].ers;
    car.ers = Math.max(0, Math.min(1, car.ers + r * ds / this.T.L));
  }
}
