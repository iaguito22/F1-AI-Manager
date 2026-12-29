// Pelea en pista: atacar, defender, ceder y trazadas alternativas.
import { HALF_W, CAR_HALF } from '../track.js';
import { LEN, SEP, MGR } from './const.js';

export class Tactics {
  // --------------------------------------------------------------------- IA táctica
  think(car) {
    const T = this.T, ss = this.session;
    car.lunge = 0;
    if (car.retired || car.state === 'grid') return;
    this.senseWet(car);
    const race = ss.id === 'RACE';
    const i = T.idx(car.s);
    if (race && this.mgrHand(car) && car.strategy) this.mgrPit(car);
    if (car.inPit) return;
    const P = Math.max(15, Math.min(55, car.v * 0.8));
    const sP = car.s + P; const lineP = car.line[T.idx(sP)];
    const nc = T.corners[T.nextCorner[i]];
    const toCorner = T.ahead(car.s, nc.sIn);
    const brakeDist = Math.max(40, (car.v * car.v - 900) / (2 * 38));
    const inside = nc.dir;
    const onStraight = T.zoneOf[i] < 0 || toCorner > brakeDist + 80;
    // neutralizada o con amarilla en este sector: no se adelanta
    const vsc = this.flag !== 'GREEN' || (race && !!this.yellowAt(car.s));

    // vecinos
    const near = [];
    for (const { o, rel } of car.nb) {
      if (o.inPit && Math.abs(o.d) > HALF_W + 1) continue;
      if (rel > -60 && rel < 160) near.push({ o, rel });
    }
    // ceder: doblados y vueltas lentas frente a vueltas rápidas
    let yieldTo = null;
    for (const { o, rel } of near) {
      if (rel > -5 || rel < -140) continue;
      const lapping = race && o.dist - car.dist > T.L * 0.5;
      // libres/clasificación: cede el que no va en vuelta rápida, el que ya la ha estropeado o el que la lleva bastante peor
      const worse = car.lapKind === 'push' && (!car.lapClean || (o.lapClean && car.delta != null && o.delta != null && car.delta > o.delta + 0.8));
      const fightM = car.mgr?.fight;
      // (mánager: con pelea agresiva no cede en libres ni en clasificación; prudente se aparta ante cualquiera que llegue lanzado)
      const slowLap = !race && fightM !== 'hard' && o.lapKind === 'push' && (car.lapKind !== 'push' || worse || (fightM === 'calm' && o.v > car.v + 2));
      // órdenes de equipo (mánager): deja pasar al compañero que viene detrás
      // (una orden por equipo: en multijugador hay varios muros)
      const swap = race && this.teamOrders?.[car.team.id]?.yield === car && o.team === car.team && rel > -60;
      // libres: se apartan para el coche del mánager que viene lanzado en modo consistente (si no, ~45 % de sus vueltas con tráfico)
      const courtesy = !race && !car.mgr && o.testRun && o.lapKind === 'push' && rel > -110;
      if (courtesy && o.v > car.v - 8) { yieldTo = o; break; }
      if ((lapping || slowLap || swap) && o.v > car.v - 4) { yieldTo = o; break; }
    }
    // atacar
    let tgt = null;
    // órdenes de equipo «mantener posiciones»: no ataca al compañero
    const hold = race && car.mgr && this.teamOrders?.[car.team.id]?.hold;
    for (const { o, rel } of near) {
      if (rel <= 0 || rel > 110) continue;
      if (hold && o.team === car.team) continue;
      if (!tgt || rel < tgt.rel) tgt = { o, rel };
    }
    const fight = car.mgr ? MGR.fight[car.mgr.fight] : MGR.fight.normal;
    car.mode = 'free'; car.target = null; car.dive = 0; car.squeeze = 0; car.gripAdv = 1;
    if (yieldTo && !vsc) car.mode = 'yield';   // con VSC no se adelanta, tampoco para doblar
    else if (tgt && !vsc && car.mistake == null) {
      const o = tgt.o; const gapT = tgt.rel / Math.max(20, car.v);
      const faster = car.v - o.v;
      const lap1 = race && car.lap < 1 && this.t - this.raceStart < 35;
      // al que le acaba de pasar no le ataca enseguida salvo que sea claramente más rápido (nada de devolvérsela en la recta)
      const just = race && o === car.passedBy && this.t - car.passedT < 14 && faster < 4;
      // (libres/clasificación: con pelea agresiva del mánager se quita de encima a cualquiera algo más lento)
      // en cola no se gana nada: si al rival le tapa otro coche y no hay hueco donde meterse, espera su momento
      const room = race ? this.roomAhead(o) : 99, queue = room < LEN + 5 + o.v * 0.12;
      const want = just || (queue && !(faster > 6 && room > LEN * 2.2)) ? false : race ? (lap1 ? gapT < 0.4 && faster > 1.5 : gapT < 1.0 && (faster > -1 || gapT < 0.5)) : (car.lapKind === 'push' && o.lapKind !== 'push') || (gapT < 0.6 && faster > 2) || (car.mgr?.fight === 'hard' && gapT < 1.2 && faster > 0.3);
      const zone = T.zones[nc.id];
      const ot = car.brain.ot[zone.id];
      const belief = (ot.w + 1) / (ot.t + 2);
      // ventaja clara de agarre (sobre todo en mojado: intermedios contra lisos): en curva va mucho más rápido y lo sabe
      const adv = race ? this.tyreGrip(car, true) / Math.max(0.3, this.tyreGrip(o, true)) : 1;
      car.gripAdv = adv;
      const willing = car.drv.agg * 0.55 + belief * 0.6 + (o.dmg > 0 ? 0.3 : 0) + (race && o.tyre.wear - car.tyre.wear) * 0.8 + Math.max(0, adv - 1) * 4 + fight.will + (car.ersPlan === 'asalto' ? 0.25 : 0) + (race && car.stuckO === o ? Math.min(0.3, car.stuckT * 0.006) * (0.4 + car.drv.agg) : 0);   // cuanto más rato detrás, más ganas
      // en plena recta, con margen hasta la frenada y más velocidad que él: lo intenta ahí mismo aunque no se fíe de la curva
      // (las ganas dependían solo de cómo le había ido adelantando en la curva siguiente: se quedaba detrás toda la recta)
      const straightPass = race && !lap1 && !just && !queue && onStraight && toCorner > brakeDist + 180 && faster > 0.3 && gapT < 0.8;
      if ((want || (race && !lap1 && !just && !queue && adv > 1.06 && gapT < 1.2)) && (willing > 0.55 || !race || straightPass)) { car.mode = 'attack'; car.target = o; }
    }
    // plan de ataque para la próxima curva (se mantiene mientras se está en ella)
    const zNow = T.zoneOf[i];
    if (car.mode === 'attack') {
      const keep = car.atk && car.atk.o === car.target && (car.atk.z === nc.id || car.atk.z === zNow);
      if (!keep) car.atk = race ? this.choosePlan(car, nc) : { type: 'inside', z: nc.id, o: car.target };
      car.atk.o = car.target;
    } else if (!(car.atk && zNow === car.atk.z)) car.atk = null;
    car.exitBoost = 0; car.brakeEarly = 1; car.followGap = 0;
    if (race) this.mindGames(car, onStraight, toCorner, brakeDist);
    const plan = car.atk?.type;
    // a cuántos metros llegará a la frenada: solo se compromete con una trazada de ataque si puede meter el coche
    const reach = car.target ? T.rel(car.s, car.target.s) - Math.max(0, car.v - car.target.v) * (onStraight ? Math.max(0, toCorner - brakeDist) / Math.max(20, car.v) : 0) : 99;
    const inReach = reach < this.reachMax(car, plan || 'inside');
    if (car.atk && race) {
      const ac = T.corners[car.atk.z], az = T.zones[car.atk.z];
      const inAtk = zNow === car.atk.z;
      const pastApex = inAtk && T.ahead(ac.apex, car.s) < T.ahead(ac.apex, az.b);
      const approaching = !inAtk && T.ahead(car.s, ac.sIn) < brakeDist + 60;
      // por dentro / por fuera / cruce: cambia a la trazada alternativa que ha ido aprendiendo para esa curva
      if ((plan === 'inside' || plan === 'outside' || plan === 'cutback') && (!inAtk || !car.alt) && !car.atk.late && car.target &&
        (inAtk || T.ahead(car.s, az.a) < 260) && !pastApex && reach < this.reachMax(car, plan)) this.setAlt(car, car.atk.z, plan);
      if (plan === 'cutback') { if (!car.alt && (approaching || (inAtk && !pastApex))) car.brakeEarly = 0.985; if (pastApex) car.exitBoost = 0.015; }
      if (plan === 'exit') { if (approaching || (inAtk && !pastApex)) car.followGap = Math.min(9, car.v * 0.32); if (pastApex) car.exitBoost = 0.014; }
      car.atkPhase = pastApex ? 'exit' : inAtk || approaching ? 'corner' : 'setup';
    }
    // por dentro y a tiro apura la frenada unos metros (2-5 según carácter y pelea): con la trazada cerrada y frenando donde
    // el otro no se emparejaba casi nunca. Lo paga a la salida, y si se pasa, con el morro
    if (race && car.alt?.type === 'inside' && car.mode === 'attack' && car.target && car.atk?.z === car.alt.z && !car.giveWay && T.rel(car.s, T.corners[car.alt.z].apex) > 0) {
      const g = T.rel(car.s, car.target.s);
      if (g > -LEN && g < LEN + 9) car.lunge = 3 * (0.5 + car.drv.agg) * (fight.dive + 1) / 2;
    }
    // La maniobra ya no llega (se le fue, le han dejado o no hay hueco): vuelve a su trazada antes del vértice si le da tiempo
    if (race && car.alt && !(car.atk && car.target && car.atk.z === car.alt.z && reach < this.reachMax(car, car.alt.type) + 6)) {
      const c = T.corners[car.alt.z], beside = near.some(({ o, rel }) => Math.abs(rel) < LEN + 3 && Math.abs(o.d - car.d) < 6);
      if (!beside && T.rel(car.s, c.apex) > 0) this.dropAlt(car);
    }
    // (si deja el ataque ya encima de la curva, la hace por donde iba)
    if (car.alt && zNow !== car.alt.z && !(car.atk && car.atk.z === car.alt.z) && T.ahead(car.s, T.zones[car.alt.z].a) > 90) this.clearAlt(car);
    // defender
    if (race && car.mode !== 'yield' && !vsc && fight.def && !car.puncture) {   // (pinchado vuelve a boxes: no pelea)
      for (const { o, rel } of near) {
        if (rel < -45 || rel > -4) continue;
        if (o.mode === 'attack' && o.target === car && o.v >= car.v - 2) {
          // con mucha menos goma (lisos contra intermedios en mojado) no hay defensa posible: no cierra la puerta
          if (o.gripAdv > 1.12) continue;
          if (car.mode !== 'attack') car.mode = 'defend';
          car.attacker = o; break;
        }
      }
    }
    if (T.zoneOf[i] >= 0 && toCorner > 400) { car.defMoved = false; car.cover = 0; }
    if (car.mode === 'defend' && !car.cover && toCorner < 380 && toCorner > brakeDist) this.readAttack(car, inside);

    // --- elección de carril
    const hwC = Math.min(T.hwAt(car.s), T.hwAt(car.s + 25)), lim = hwC - CAR_HALF - 0.15;
    const yMove = T.zoneOf[i] < 0 && toCorner > brakeDist + 40;   // ceder apartándose: solo en recta
    // el que cede levanta en la recta, donde le pasan; frenar antes en la curva solo estorbaba a los dos
    car.yieldLift = yMove || (!race && car.lapKind !== 'push');
    const wl = car.alt ? 0.1 : car.mode === 'attack' ? 0.03 : car.mode === 'defend' ? 0.05 : car.mode === 'yield' && yMove ? 0.015 : 0.12;
    // primera vuelta: el pelotón se ordena en fila en vez de ir tres en paralelo por toda la pista
    const lap1 = race && car.lap < 1 && this.raceStart != null && this.t - this.raceStart < 60;
    const wlx = lap1 && !car.alt ? Math.max(wl, 0.09) : wl;
    let best = 0, bestC = Infinity, bestK = 0, nK = 0;
    const LC = this.laneC || (this.laneC = new Float64Array(64));
    const curAbs = car.targetAbs;
    const rejoin = car.off > 0.2;
    // lado al que se aparta al ceder: se decide al empezar a ceder y se mantiene (la trazada cruza la pista por debajo)
    if (car.mode === 'yield') { if (!car.ySide || this.t - car.ySideT > 1) car.ySide = Math.sign(car.d - lineP) || 1; car.ySideT = this.t; }
    const ySide = car.ySide || 1;
    const zc = T.zoneOf[i] >= 0 ? T.corners[T.zoneOf[i]] : null;
    const fastC = race && !car.alt && zc && car.vprof[T.idx(zc.apex)] > 45;
    const startK = race && this.raceStart != null && car.gridD != null ? Math.max(0, 1 - (this.t - this.raceStart) / 4.5) : 0;
    // precalcular propiedades invariantes en dc para cada vecino (evita repetirlo ~32 veces)
    const nNear = near.length;
    const nKind = this._nKind || (this._nKind = new Int8Array(32));
    const nDj = this._nDj || (this._nDj = new Float64Array(32));
    const nOd = this._nOd || (this._nOd = new Float64Array(32));
    const nRad = this._nRad || (this._nRad = new Float64Array(32));
    const nPen = this._nPen || (this._nPen = new Float64Array(32));
    const nPull = this._nPull || (this._nPull = new Int8Array(32));
    let atkCoef = 0;
    if (car.feint && this.t < car.feint.t1) atkCoef = -0.5 * car.feint.side;      // amago: se enseña por el otro lado
    else if (car.mode === 'attack' && car.target && !car.alt) {
      const k = (1 + car.drv.craft) / hwC;
      const tgtSide = Math.sign(car.target.d - car.d) || 1;
      if (!inReach) atkCoef = 0;                               // desde lejos no regala la trazada buena
      else if ((plan === 'inside' || !plan) && toCorner < 320 && toCorner > 0) atkCoef = -0.35 * inside * k;
      else if (plan === 'outside' && (toCorner < 320 || car.atkPhase !== 'setup')) atkCoef = 0.35 * inside * k;
      else if (plan === 'cutback') {
        if (car.atkPhase === 'exit') atkCoef = 0.45 * tgtSide * k;
        else if (toCorner < 320) atkCoef = 0.2 * inside * k;
      }
    }
    const defOk = car.mode === 'defend' && !car.defMoved && toCorner < 380 && toCorner > brakeDist;
    const defPen = car.cover > 0 ? 1.5 : 0, defX = inside * 3.5;
    const yieldMove = car.mode === 'yield' && yMove;
    const carD = car.d, edgeLim = hwC - 1.6;
    for (let q = 0; q < nNear; q++) {
      const e = near[q], o = e.o, rel = e.rel;
      nDj[q] = 0.5 * o.d + 0.5 * o.targetAbs;
      nOd[q] = o.d;
      nPull[q] = 0;
      if (Math.abs(rel) < LEN + 1.2) {
        nKind[q] = 1;
      } else if (rel > 0) {
        nKind[q] = 2;
        const isTgt = car.mode === 'attack' && car.target === o;
        const clearAdv = isTgt && car.gripAdv > 1.06;
        const closing = car.v - o.v;
        const wide = isTgt && onStraight && (car.passOut === o || rel < 12 + Math.max(0, closing) * 3);
        nRad[q] = SEP + (wide ? 1.3 : clearAdv && !onStraight ? 1.4 : 0.4);
        if (fastC && !clearAdv) nPen[q] = 0.25 * (1 - Math.min(rel, 110) / 130);
        else if (isTgt) {
          const pullOut = onStraight && toCorner > brakeDist * 0.6 && (car.passOut === o || rel < 12 + Math.max(0, closing) * 3);
          if (pullOut) { nPull[q] = 1; nPen[q] = 9 * (1 - Math.min(rel, 110) / 130); }
          else if (onStraight && toCorner > brakeDist + (clearAdv ? 260 : 110) && rel < 60) nPen[q] = -(clearAdv ? 0.3 : 1.2);
          else if ((plan === 'exit' || plan === 'cutback') && car.atkPhase !== 'exit' && !clearAdv) nPen[q] = 0.3;
          else if (!inReach && !clearAdv) nPen[q] = 0.3;        // sin llegar a tiro, abrirse en la curva solo le costaba tiempo
          else nPen[q] = 7 * (1 - Math.min(rel, 110) / 130);
        } else {
          const need = closing > 0 ? closing * closing / (2 * Math.max(0.5, rel - LEN - 1)) : 0;
          nPen[q] = (!race ? (closing > 1.5 ? 4 : 0.4) : need > 16 ? 4 : need > 9 ? 1.2 : 0.12) * (1 - Math.min(rel, 130) / 140);
        }
      } else if (rel < 0 && rel > -45) {
        nKind[q] = (defOk && o === car.attacker ? 4 : 0) | (car.mode === 'yield' && o === yieldTo ? 8 : 0);
      } else {
        nKind[q] = 0;
      }
    }
    for (let dc = -lim; dc <= lim + 1e-6; dc += 0.5) {
      const dlp = dc - lineP, dca = dc - curAbs;
      let c = wlx * dlp * dlp + 0.03 * dca * dca;
      const adc = Math.abs(dc);
      if (adc > edgeLim) c += 1.2 * (adc - edgeLim);
      if (atkCoef !== 0) c += atkCoef * dc;
      if (yieldMove) { const yd = ySide * dlp; if (yd > 0) c -= 0.35 * yd; }
      if (startK > 0) { const dg = dc - car.gridD; c += 0.6 * startK * dg * dg; }
      for (let q = 0; q < nNear; q++) {
        const kd = nKind[q];
        if (kd === 2) {
          if (Math.abs(dc - nDj[q]) < nRad[q]) {
            if (nPull[q]) car.passOutNext = near[q].o;
            c += nPen[q];
          }
        } else if (kd === 1) {
          const od = nOd[q];
          if (Math.abs(dc - od) < SEP + 0.25) c += 400;
          const d0 = od - carD;
          if (d0 * (od - dc) < 0 && Math.abs(d0) > 0.3) c += 400;
        } else if (kd > 0) {
          if ((kd & 4) && Math.abs(dc - defX) < 1.2 && dc * inside > 0) c -= defPen;
          if ((kd & 8) && Math.abs(dc - nDj[q]) < 3) c += 3;
        }
      }
      if (rejoin) c += 0.4 * Math.abs(dc - carD);
      LC[nK] = c;
      if (c < bestC) { bestC = c; best = dc; bestK = nK; }
      nK++;
    }
    // afinar entre carriles de 0,5 m (parábola por los tres mejores): si no, el objetivo saltaba 0,5 m de una décima a otra
    if (bestK > 0 && bestK < nK - 1) {
      const cm = LC[bestK - 1], cp = LC[bestK + 1], den = cm - 2 * bestC + cp;
      if (den > 1e-9 && cp - bestC < 5 && cm - bestC < 5) best += 0.5 * Math.max(-0.5, Math.min(0.5, 0.5 * (cm - cp) / den));
    }
    if (car.mode === 'defend' && Math.abs(best - curAbs) > 1.5 && toCorner < 380) car.defMoved = true;
    // detrás del coche de seguridad, en recta, zigzaguean para que no se enfríen las gomas
    if (this.flag === 'SC' && !this.sc?.launched && T.zoneOf[i] < 0 && toCorner > 60 && car.v > 18) best = Math.max(-lim, Math.min(lim, best + 1.7 * Math.sin(this.t * 2.1 + car.i)));
    car.passOut = car.passOutNext || null; car.passOutNext = null;
    car.targetAbs = best;
    car.devTarget = Math.max(-2 * HALF_W, Math.min(2 * HALF_W, best - lineP));
    // Con pista libre, reducir a la mitad la corrección hacia el centro al
    // apuntar al piano. Conservar el carril táctico para el siguiente cálculo.
    if (T.meta.kerbLine && car.mode === 'free' && !car.alt && car.state === 'track' &&
        (race ? car.lap >= 1 : car.lapKind === 'push') && !vsc && !this.yellowAt(sP) &&
        !rejoin && !car.mistake && !car.puncture && !this.obst.length &&
        car.devTarget * lineP < 0 && T.hwAt(sP) - Math.abs(lineP) < 1.6 &&
        T.lineLim(sP, Math.sign(lineP)) > T.hwAt(sP) &&
        !car.nb.some(({ rel }) => rel > -25 && rel < 60)) {
      car.devTarget *= 0.5;
    }

    this.rightOfWay(car, near, i, nc, toCorner, brakeDist, fight, race && !vsc);
    this.energy(car, near, onStraight, toCorner);
    if (race) this.nameMove(car, zNow, onStraight);
    // La maniobra puede cambiar antes de la frenada.
    if (car.otTry && car.atk && car.otTry.o === car.target && car.otTry.zone === car.atk.z) {
      car.otTry.plan = car.atk.type;
      if (car.target.attacker === car && car.target.defMoved && car.target.cover > 0) car.otTry.closed = true;
    }
    if (car.mode === 'attack' && car.target && !car.otTry) {
      car.otTry = { o: car.target, zone: car.atk?.z ?? nc.id, plan: car.atk?.type || 'inside', t: this.t, gap: T.rel(car.s, car.target.s) };
    }
  }

  // De quién es la curva cuando llegan en paralelo: del de dentro si ha metido al menos medio coche; si no, del que va
  // delante. El otro levanta y se pone detrás, salvo que se juegue pasar por fuera o sea de los que aguantan un rato.
  rightOfWay(car, near, i, nc, toCorner, brakeDist, fight, race) {
    const T = this.T, z = T.zoneOf[i], c = z >= 0 ? T.corners[z] : nc, inside = c.dir;
    const past = z >= 0 && T.ahead(c.apex, car.s) < T.ahead(c.apex, T.zones[z].b);
    const old = car.giveWay; let give = null;
    // Las zonas de aprendizaje se prolongan hasta 120 m después de la curva.
    // Una vez fuera, no obligar a quien acaba de ser adelantado a descolgarse.
    const exited = past && T.ahead(c.sOut, car.s) < 120 && Math.abs(T.k[i]) < 0.0015;
    if ((z < 0 || exited) && toCorner > brakeDist + 40 || car.v < 9) { car.giveWay = null; car.duelT = 0; return; }
    for (const { o, rel } of near) {
      if (Math.abs(rel) > LEN + 0.8 || o.inPit || o.retired || o.mistake || o.v < 9) continue;   // en un atasco no se cede: se sale
      const lat = o.d - car.d, inner = Math.sign(-lat) === inside;             // voy por dentro
      if (!race) { if (!inner && rel > 1) car.squeeze = 0.035 * (1.2 - car.drv.agg * 0.4); else if (inner && rel > 2.5) car.squeeze = 0.02; continue; }
      const mine = past ? rel < 0 : inner ? rel < 2.4 : rel < -2.4;
      if (mine) { if (inner && car.mode === 'attack' && car.target === o) car.dive = (0.006 + 0.012 * car.drv.agg) * fight.dive; continue; }
      if (o.giveWay === car) continue;
      // aguanta por fuera (o rueda con rueda): los que saben y se atreven, y no eternamente
      const out = !inner && car.mode === 'attack' && car.target === o && (car.atk?.type === 'outside' || car.gripAdv > 1.06);
      car.duelT = (car.duelT || 0) + 0.1;
      const nerve = 0.8 + 5 * Math.max(0, car.drv.craft * 0.5 + car.drv.agg * 0.5 - 0.72) + (out ? 2.2 : 0);
      if (Math.abs(rel) < (out ? 3.6 : 1.6) && car.duelT < nerve) { car.squeeze = 0.01; continue; }
      if (!give || Math.abs(rel) < Math.abs(give.rel)) give = { o, rel };
    }
    if (give) { car.giveWay = give.o; car.giveT = this.t; if (car.atk && car.atk.o === give.o) car.atk = null; }
    else if (old && this.t - car.giveT > 0.6) car.giveWay = null;
  }

  // El que ataca puede amagar por un lado y tirarse por el otro; y si le cierran la puerta, cambia de idea
  mindGames(car, onStraight, toCorner, brakeDist) {
    const A = car.atk, o = car.target;
    if (car.feint && (car.feint.o !== o || this.t >= car.feint.t1 || !onStraight)) car.feint = null;
    if (!A || car.mode !== 'attack' || !o || !onStraight) return;
    const rel = this.T.rel(car.s, o.s), D = car.drv, inside = this.T.corners[A.z].dir;
    if (!A.mind && this.t - car.feintT > 45 && rel > LEN && rel < 16 && toCorner < brakeDist + 300 && toCorner > brakeDist + Math.max(80, car.v * 1.2)) {
      A.mind = true; car.feintT = this.t;
      if (this.rng() < 1.5 * (D.craft - 0.62) + (A.adapted ? 0.22 : 0)) {
        const side = A.type === 'inside' ? -inside : inside;
        car.feint = { side, t1: this.t + 0.7 + 0.4 * this.rng(), o };
        this.emit({ type: 'feint', car, other: o, corner: this.T.corners[A.z].name });
      }
    }
    if (!car.feint && !A.sw && A.type === 'inside' && o.defMoved && o.cover > 0 && toCorner < brakeDist + 160) {
      A.sw = true;
      if (this.rng() < D.craft) {
        const type = this.T.corners[A.z].radius > 60 ? 'outside' : 'cutback';
        // Casi siempre lleva ya puesta la trazada por dentro: la cambia si aún cabe y, si no, sigue con la suya
        if (car.alt) { const late = A.late; this.setAlt(car, A.z, type); if (car.alt?.type !== type) { A.late = late; return; } }
        A.type = type;
        this.emit({ type: 'rethink', car, other: o, plan: type, reason: 'cover' });
      }
    }
  }
  // El que defiende lee por dónde viene: los buenos cierran el interior aunque les amaguen
  readAttack(car, inside) {
    const a = car.attacker, f = a?.feint, D = car.drv;
    let p = 0.25 + 0.65 * D.craft;
    if (f && f.o === car && this.t < f.t1) p += f.side === inside ? 0.3 : -0.75 * (1.15 - D.craft) - 0.15;
    car.cover = this.rng() < p ? 1 : -1;
  }
  // lo que está haciendo, para el muro, la radio y la cámara
  nameMove(car, zNow, onStraight) {
    const A = car.atk;
    const m = car.giveWay ? 'cede' : car.feint && this.t < car.feint.t1 ? 'amago' : car.mode === 'attack' && A
      ? (onStraight && car.passOut ? 'rebufo' : { inside: 'interior', outside: 'exterior', cutback: 'cruce', exit: 'salida' }[A.type])
      : car.mode === 'defend' ? (car.cover > 0 && zNow < 0 ? 'cierra' : 'defiende') : car.duelT > 0.3 && zNow >= 0 ? 'aguanta' : car.ersPlan === 'guarda' ? 'guarda' : null;
    if (m !== car.move) { car.move = m; car.moveT = this.t; }
  }

  // metros libres por delante de un coche (hasta el siguiente que lleva delante)
  roomAhead(o) {
    let r = 99;
    for (const { o: q, rel } of o.nb) if (rel > 0 && rel < r && !q.inPit && !q.retired && Math.abs(q.d - o.d) < 4.5) r = rel;
    return r;
  }

  // ------------------------------------------------------------ planes de adelantamiento
  // inside: tirarse por dentro · outside: por fuera en curva rápida/larga · cutback: entrar abierto y cruzar a la salida
  // exit: dejar hueco en curva lenta para salir mejor y pasar con rebufo en la recta
  choosePlan(car, nc) {
    const ot = car.brain.ot[nc.id];
    if (!ot.p) ot.p = { inside: { t: 0, w: 0 }, outside: { t: 0, w: 0 }, cutback: { t: 0, w: 0 }, exit: { t: 0, w: 0 } };
    const R = nc.radius, T = this.T;
    const next = T.corners[(nc.id + 1) % T.corners.length];
    const straightAfter = T.ahead(nc.sOut, next.sIn);
    const prior = {
      inside: R < 60 ? 0.6 : 0.45,
      outside: R > 70 ? 0.5 : R > 40 ? 0.28 : 0.12,
      cutback: R < 60 ? 0.42 : 0.2,
      exit: R < 55 && straightAfter > 500 ? 0.55 : straightAfter > 350 ? 0.3 : 0.1,
    };
    const tgt = car.target;
    if (tgt && tgt.mode === 'defend' && tgt.defMoved) { prior.cutback += 0.2; prior.outside += 0.12; prior.inside -= 0.2; }
    // Memoria de esta carrera. Una defensa en otra curva no borra lo aprendido aquí.
    const note = car.duelNotes.get(tgt)?.get(nc.id);
    const recent = note && car.lap - note.lap <= 3 ? note : null;
    let best = 'exit', bs = -9;
    for (const k of Object.keys(prior)) {
      const st = ot.p[k];
      const learned = (st.w + prior[k] * 2) / (st.t + 2);
      const sc = learned + (this.rng() - 0.5) * 0.25 * (1.2 - car.drv.craft) + (k === 'inside' ? car.drv.agg * 0.08 : 0) + (k === 'cutback' || k === 'exit' ? car.drv.craft * 0.06 : 0);
      // sabe lo que pierde por cada trazada: donde cuesta medio segundo largo no se mete, espera a la siguiente
      let cost = 0;
      if (k !== 'exit') { const e = this.altEntry(car, nc.id, k); if (!e.n) this.practiseAlt(car, nc.id, k, 2); cost = Math.max(0, e.cost ?? 0) * 0.45 * (1 - 0.6 * this.fedUp(car)); }
      // lo que no le salió contra este rival en esta curva no lo repite tal cual (los listos, menos)
      const fp = car.failP, again = fp && fp.o === tgt && fp.type === k ? (fp.z === nc.id ? 0.2 : 0.07) * (0.5 + car.drv.craft) : 0;
      const penalty = recent ? Math.min(0.65, (recent.failed[k] || 0) * 0.32) * car.drv.craft : 0;
      const open = recent?.closed && (k === 'cutback' || k === 'outside') ? 0.16 * car.drv.craft : 0;
      const score = sc - Math.max(again, penalty) - cost + open;
      if (score > bs) { bs = score; best = k; }
    }
    const adapted = !!recent && recent.last !== best;
    if (adapted && recent.reported !== car.lap) {
      recent.reported = car.lap;
      this.emit({ type: 'rethink', car, other: tgt, plan: best, reason: 'retry', corner: nc.name || nc.id + 1 });
    }
    return { type: best, z: nc.id, o: tgt, adapted };
  }

  planResult(car, tr, win) {
    if (this.session.id === 'RACE' && tr.o) {
      const notes = car.duelNotes;
      if (win) notes.delete(tr.o);
      else if (this.flag === 'GREEN' && tr.gap < 35 && !tr.o.inPit && !tr.o.retired && Math.abs(tr.o.dist - car.dist) < this.T.L / 2) {
        if (!notes.has(tr.o)) notes.set(tr.o, new Map());
        const zones = notes.get(tr.o), old = zones.get(tr.zone);
        const note = old && car.lap - old.lap <= 3 ? old : { failed: {} };
        note.lap = car.lap;
        note.last = tr.plan;
        note.closed = !!tr.closed;
        note.failed[tr.plan] = (note.failed[tr.plan] || 0) + 1;
        zones.set(tr.zone, note);
      }
    }
    car.failP = win ? null : { o: tr.o, z: tr.zone, type: tr.plan };
    const ot = car.brain.ot[tr.zone]; if (!ot) return;
    ot.t++; if (win) ot.w++;
    if (!ot.p) ot.p = { inside: { t: 0, w: 0 }, outside: { t: 0, w: 0 }, cutback: { t: 0, w: 0 }, exit: { t: 0, w: 0 } };
    const st = ot.p[tr.plan || 'inside']; st.t++; if (win) st.w++;
  }

  // Trazadas alternativas para adelantar (por dentro, por fuera, cruce): obligan a ir a un lado de la
  // trazada buena en un tramo de la curva; el resto lo optimiza el piloto con su modelo.
  altCons(car, z, type) {
    const T = this.T, c = T.corners[z], inside = c.dir, n = car.kb.nodes.length, step = T.L / n;
    const apexU = T.rel(c.sIn, c.apex), outU = T.rel(c.sIn, c.sOut);
    // El desplazamiento entra y sale en rampa: con un escalón de 3 m de un nodo al siguiente la alternativa hacía una ese,
    // frenaba dos veces y costaba de 1 a 5 s por curva. Dentro de la zona, para que en sus bordes empalme con la buena.
    const m = 2.8, zn = T.zones[z], a0 = T.rel(c.sIn, zn.a) + 8, b0 = a0 + zn.len - 16;
    const [u0, u1, side, ra, rb] = type === 'inside' ? [-45, apexU * 0.5, inside, 95, 70]
      : type === 'outside' ? [-15, apexU + 8, -inside, 80, 70]
      : [apexU, outU + 15, inside, 60, 70];
    const s0 = Math.max(a0, u0 - ra), s1 = Math.min(b0, u1 + rb), uA = Math.max(u0, s0 + 42), uB = Math.min(u1, s1 - 42);   // (zonas cortas: rampa de 42 m como poco)
    const ease = (f) => (f <= 0 ? 0 : f >= 1 ? 1 : f * f * (3 - 2 * f));
    return (j, v) => {
      const u = T.rel(c.sIn, T.wrap(j * step)), off = m * ease((u - s0) / (uA - s0)) * ease((s1 - u) / (s1 - uB));
      if (off < 0.05) return v;
      const r = car.kb.nodes[j % n];
      return this.clampN(j, n, side * (v - r) < off ? r + side * off : v);
    };
  }

  altEntry(car, z, type) {
    const b = car.brain; if (!b.alt) b.alt = [];
    if (!b.alt[z]) b.alt[z] = {};
    let e = b.alt[z][type];
    const [lo, hi] = this.zRange[z], n = b.nodes.length;
    // se guarda como desplazamiento respecto a la trazada buena: si esta mejora, la alternativa la sigue
    if (!e || e.v !== 2 || e.dv.length !== hi - lo + 1) {   // (v 2: desplazamiento en rampa; las viejas se rehacen)
      const cons = this.altCons(car, z, type);
      e = b.alt[z][type] = { v: 2, dv: [], h: 1.5, n: 0 };
      for (let j = lo; j <= hi; j++) e.dv.push(cons(j, b.nodes[j % n]) - b.nodes[j % n]);
    }
    return e;
  }

  altNodes(car, z, type, e) {
    const [lo, hi] = this.zRange[z], n = car.kb.nodes.length, cons = this.altCons(car, z, type), out = [];
    for (let j = lo; j <= hi; j++) out.push(cons(j, this.clampN(j, n, car.kb.nodes[j % n] + e.dv[j - lo])));
    return out;
  }

  // ensayo mental de una alternativa (sin tocar la pista)
  practiseAlt(car, z, type, sweeps) {
    const e = this.altEntry(car, z, type), [lo, hi] = this.zRange[z], n = car.work.length;
    const x = Float64Array.from(car.kb.nodes), cons = this.altCons(car, z, type);
    const v0 = this.altNodes(car, z, type, e);
    for (let j = lo; j <= hi; j++) x[j % n] = v0[j - lo];
    const base = this.modelTime(car, car.kb.nodes, z);
    let t = this.modelTime(car, x, z);
    for (let k = 0; k < sweeps; k++) {
      const r = this.refine(car, z, x, lo, hi, e.h, 0.5 + 0.45 * car.drv.learn, cons, t); t = r.t;
      if (!r.improved) e.h = Math.max(0.1, e.h * 0.6);
    }
    for (let j = lo; j <= hi; j++) e.dv[j - lo] = x[j % n] - car.kb.nodes[j % n];
    e.n++; e.cost = t - base;                                // lo que cree que le cuesta ir por ahí
  }

  setAlt(car, z, type) {
    if (car.alt && car.alt.z === z && car.alt.type === type) return;
    if (car.cand && car.cand.z === z) return;               // ya está en la curva probando otra cosa
    const was = car.alt, i = this.T.idx(car.s), v0 = car.vprof[i];
    this.clearAlt(car);
    if (car.candNext && car.candNext.z === z) { this.revertCand(car, car.candNext); car.candNext = null; }
    const e = this.altEntry(car, z, type), [lo, hi] = this.zRange[z];
    this.writeNodes(car, lo, hi, this.altNodes(car, z, type, e));
    car.alt = { z, type };
    this.rebuildProfile(car, this.T.zones[z]);
    // ¿aún da tiempo? Si por ahí habría que haber frenado ya, sigue por donde iba
    if (car.vprof[i] < Math.min(car.v, v0) - 1) {
      if (car.atk) car.atk.late = true;
      this.clearAlt(car);
      if (was && was.z === z) { this.writeNodes(car, lo, hi, this.altNodes(car, z, was.type, this.altEntry(car, z, was.type))); car.alt = was; this.rebuildProfile(car, this.T.zones[z]); }
    }
  }

  // metros de retraso al frenar desde los que cada maniobra tiene sentido: por dentro se gana algún coche frenando tarde;
  // por fuera hay que llegar casi emparejado; el cruce y la salida se preparan pegado, sin meter el morro
  reachMax(car, type) {
    const bold = car.drv.agg * 5 + (car.mgr?.fight === 'hard' ? 2.5 : car.mgr?.fight === 'calm' ? -2.5 : 0) + (car.gripAdv > 1.06 ? 6 : 0) + this.fedUp(car) * 4;
    return LEN + (type === 'outside' ? 2 : type === 'inside' ? 5 : 9) + bold;
  }

  // 0-1: lo harto que está de ir detrás del mismo (a la vuelta y media ya acepta perder algo por intentarlo)
  fedUp(car) { return car.target && car.stuckO === car.target ? Math.min(1, car.fedT / 150) : 0; }

  // vuelve a la trazada buena a mitad de aproximación, solo si a esta velocidad aún cabe
  dropAlt(car) {
    const was = car.alt, i = this.T.idx(car.s), v0 = car.vprof[i];
    this.clearAlt(car);
    if (car.vprof[i] >= Math.min(car.v, v0) - 1) return;
    const [lo, hi] = this.zRange[was.z];
    this.writeNodes(car, lo, hi, this.altNodes(car, was.z, was.type, this.altEntry(car, was.z, was.type)));
    car.alt = was; this.rebuildProfile(car, this.T.zones[was.z]);
  }

  clearAlt(car) {
    if (!car.alt) return;
    const [lo, hi] = this.zRange[car.alt.z];
    this.writeNodes(car, lo, hi, null);
    this.rebuildProfile(car, this.T.zones[car.alt.z]);
    car.alt = null;
  }
}
