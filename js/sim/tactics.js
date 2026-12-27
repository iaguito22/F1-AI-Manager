// Pelea en pista: atacar, defender, ceder y trazadas alternativas.
import { HALF_W, CAR_HALF } from '../track.js';
import { LEN, SEP, MGR } from './const.js';

export class Tactics {
  // --------------------------------------------------------------------- IA táctica
  think(car) {
    const T = this.T, ss = this.session;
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
    if (car.atk && race) {
      const ac = T.corners[car.atk.z], az = T.zones[car.atk.z];
      const inAtk = zNow === car.atk.z;
      const pastApex = inAtk && T.ahead(ac.apex, car.s) < T.ahead(ac.apex, az.b);
      const approaching = !inAtk && T.ahead(car.s, ac.sIn) < brakeDist + 60;
      // por dentro / por fuera / cruce: cambia a la trazada alternativa que ha ido aprendiendo para esa curva
      if ((plan === 'inside' || plan === 'outside' || plan === 'cutback') && (!inAtk || !car.alt) && !car.atk.late && car.target &&
        (inAtk || T.ahead(car.s, az.a) < 260) && T.rel(car.s, car.target.s) < Math.max(25, car.v * 0.9)) this.setAlt(car, car.atk.z, plan);
      if (plan === 'cutback') { if (!car.alt && (approaching || (inAtk && !pastApex))) car.brakeEarly = 0.985; if (pastApex) car.exitBoost = 0.015; }
      if (plan === 'exit') { if (approaching || inAtk) car.followGap = car.v * 0.32; if (pastApex) car.exitBoost = 0.014; }
      car.atkPhase = pastApex ? 'exit' : inAtk || approaching ? 'corner' : 'setup';
    }
    // (si deja el ataque ya encima de la curva, la hace por donde iba)
    if (car.alt && zNow !== car.alt.z && !(car.atk && car.atk.z === car.alt.z) && T.ahead(car.s, T.zones[car.alt.z].a) > 90) this.clearAlt(car);
    // defender
    if (race && car.mode !== 'yield' && !vsc && fight.def) {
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
    for (let dc = -lim; dc <= lim + 1e-6; dc += 0.5) {
      let c = wlx * (dc - lineP) * (dc - lineP) + 0.03 * (dc - curAbs) * (dc - curAbs);
      if (Math.abs(dc) > hwC - 1.6) c += 1.2 * (Math.abs(dc) - (hwC - 1.6));
      if (car.feint && this.t < car.feint.t1) c -= 0.5 * car.feint.side * dc;      // amago: se enseña por el otro lado
      else if (car.mode === 'attack' && car.target && !car.alt) {
        const k = (1 + car.drv.craft) / hwC;
        const tgtSide = Math.sign(car.target.d - car.d) || 1;
        if ((plan === 'inside' || !plan) && toCorner < 320 && toCorner > 0) c -= 0.35 * inside * dc * k;
        else if (plan === 'outside' && (toCorner < 320 || car.atkPhase !== 'setup')) c += 0.35 * inside * dc * k;
        else if (plan === 'cutback') {
          if (car.atkPhase === 'exit') c -= 0.45 * -tgtSide * dc * k;            // cruzar por el lado contrario al rival
          else if (toCorner < 320) c += 0.2 * inside * dc * k;                   // entrar abierto, sin tirarse
        }
      }
      // ceder: apartarse de la trazada por el lado en el que ya va (no cruzar la pista entera delante del que llega)
      // (en la curva no: ahí sigue su trazada levantando el pie; apartarse al límite en plena curva lo sacaba de la pista)
      if (car.mode === 'yield' && yMove) c -= 0.35 * Math.max(0, ySide * (dc - lineP));
      // arrancada: cada uno sigue por su fila los primeros segundos y luego se va juntando
      if (startK > 0) c += 0.6 * startK * (dc - car.gridD) * (dc - car.gridD);
      for (const { o, rel } of near) {
        const dj = 0.5 * o.d + 0.5 * o.targetAbs;
        const g = Math.abs(dc - dj);
        if (Math.abs(rel) < LEN + 1.2) {
          if (Math.abs(dc - o.d) < SEP + 0.25) c += 400;
          if ((o.d - car.d) * (o.d - dc) < 0 && Math.abs(o.d - car.d) > 0.3) c += 400;
        } else if (rel > 0) {
          // con mucha más goma que él (intermedios contra lisos en mojado) no espera detrás: se pone al lado en la curva,
          // en un carril limpio (con solo SEP + 0,4 se quedaba medio solapado y el tope de seguir le frenaba igual)
          const clearAdv = car.mode === 'attack' && car.target === o && car.gripAdv > 1.06;
          // (pasando en recta: con un carril bien separado; medio solapado le seguía frenando el «no comérselo»)
          const wide = car.mode === 'attack' && car.target === o && onStraight && (car.passOut === o || rel < 12 + Math.max(0, car.v - o.v) * 3);
          if (g < SEP + (wide ? 1.3 : clearAdv && !onStraight ? 1.4 : 0.4)) {
            const closing = car.v - o.v;
            // en curva rápida, detrás y por su trazada (fuera de ella tenía que levantar: frenaba mucho siguiendo a otro)
            if (fastC && !clearAdv) c += 0.25 * (1 - Math.min(rel, 110) / 130);
            else if (car.mode === 'attack' && car.target === o) {
              // (con ventaja clara no se esconde al rebufo: en mojado no hay DRS y en recta los lisos corren igual; se abre antes)
              // en recta: al rebufo mientras está lejos; cuando ya se le echa encima (tendría que levantar), sale a pasarle en la
              // misma recta (antes se quedaba detrás hasta la frenada y lo intentaba todo con un «dive bomb» en la curva)
              // (una vez fuera, sigue fuera hasta la frenada: si no, al perder el rebufo volvía detrás y repetía toda la recta)
              const pullOut = onStraight && toCorner > brakeDist * 0.6 && (car.passOut === o || rel < 12 + Math.max(0, closing) * 3);
              if (pullOut) { car.passOutNext = o; c += 9 * (1 - Math.min(rel, 110) / 130); }
              else if (onStraight && toCorner > brakeDist + (clearAdv ? 260 : 110) && rel < 60) c -= clearAdv ? 0.3 : 1.2;
              else if ((plan === 'exit' || plan === 'cutback') && car.atkPhase !== 'exit' && !clearAdv) c += 0.3; // paciencia: detrás hasta la salida
              else c += 7 * (1 - Math.min(rel, 110) / 130);
            } else {
              // (se queda en la fila y frena; solo se echa a un lado si ya no le da para frenar detrás)
              const need = closing > 0 ? closing * closing / (2 * Math.max(0.5, rel - LEN - 1)) : 0;
              c += (!race ? (closing > 1.5 ? 4 : 0.4) : need > 16 ? 4 : need > 9 ? 1.2 : 0.12) * (1 - Math.min(rel, 130) / 140);
            }
          }
        } else if (rel < 0 && rel > -45) {
          if (car.mode === 'defend' && o === car.attacker && !car.defMoved && toCorner < 380 && toCorner > brakeDist) {
            // un solo movimiento: tapar el interior antes de la frenada
            if (car.cover > 0 && Math.abs(dc - inside * 3.5) < 1.2 && dc * inside > 0) c -= 1.5;
          }
          if (car.mode === 'yield' && o === yieldTo && g < 3) c += 3;
        }
      }
      if (rejoin) c += 0.4 * Math.abs(dc - car.d);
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

    this.rightOfWay(car, near, i, nc, toCorner, brakeDist, fight, race && !vsc);
    this.energy(car, near, onStraight, toCorner);
    if (race) this.nameMove(car, zNow, onStraight);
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
    if (z < 0 && toCorner > brakeDist + 40 || car.v < 9) { car.giveWay = null; car.duelT = 0; return; }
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
    if (!A || car.mode !== 'attack' || !o || !onStraight) { if (car.feint && this.t > car.feint.t1) car.feint = null; return; }
    const rel = this.T.rel(car.s, o.s), D = car.drv, inside = this.T.corners[A.z].dir;
    if (!A.mind && this.t - car.feintT > 45 && rel < 16 && toCorner < brakeDist + 240 && toCorner > brakeDist + 70) {
      A.mind = true; car.feintT = this.t;
      if (this.rng() < 1.5 * (D.craft - 0.62)) {
        const side = A.type === 'inside' ? -inside : inside;
        car.feint = { side, t1: this.t + 0.7 + 0.4 * this.rng(), o };
        this.emit({ type: 'feint', car, other: o, corner: this.T.corners[A.z].name });
      }
    }
    if (!A.sw && A.type === 'inside' && o.defMoved && o.cover > 0 && toCorner < brakeDist + 160) {
      A.sw = true;
      if (this.rng() < D.craft) { A.type = this.T.corners[A.z].radius > 60 ? 'outside' : 'cutback'; }
    }
  }
  // El que defiende lee por dónde viene: los buenos cierran el interior aunque les amaguen
  readAttack(car, inside) {
    const a = car.attacker, f = a?.feint, D = car.drv;
    let p = 0.25 + 0.65 * D.craft;
    if (f && this.t < f.t1 + 0.5) p += f.side === inside ? 0.3 : -0.75 * (1.15 - D.craft) - 0.15;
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
    let best = 'inside', bs = -1;
    for (const k of Object.keys(prior)) {
      const st = ot.p[k];
      const learned = (st.w + prior[k] * 2) / (st.t + 2);
      const sc = learned + (this.rng() - 0.5) * 0.25 * (1.2 - car.drv.craft) + (k === 'inside' ? car.drv.agg * 0.08 : 0) + (k === 'cutback' || k === 'exit' ? car.drv.craft * 0.06 : 0);
      // lo que no le salió contra este rival en esta curva no lo repite tal cual (los listos, menos)
      const fp = car.failP, again = fp && fp.o === tgt && fp.type === k ? (fp.z === nc.id ? 0.2 : 0.07) * (0.5 + car.drv.craft) : 0;
      if (sc - again > bs) { bs = sc - again; best = k; }
    }
    return { type: best, z: nc.id, o: tgt };
  }

  planResult(car, tr, win) {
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
    const [u0, u1, side, m] = type === 'inside' ? [-60, apexU * 0.6, inside, 3.2]
      : type === 'outside' ? [-25, apexU + 12, -inside, 3.2]
      : [apexU - 5, outU + 35, inside, 3.0];
    return (j, v) => {
      const u = T.rel(c.sIn, T.wrap(j * step));
      if (u < u0 || u > u1) return v;
      const r = car.kb.nodes[j % n];
      return this.clampN(j, n, side * (v - r) < m ? r + side * m : v);
    };
  }

  altEntry(car, z, type) {
    const b = car.brain; if (!b.alt) b.alt = [];
    if (!b.alt[z]) b.alt[z] = {};
    let e = b.alt[z][type];
    const [lo, hi] = this.zRange[z], n = b.nodes.length;
    // se guarda como desplazamiento respecto a la trazada buena: si esta mejora, la alternativa la sigue
    if (!e || !e.dv || e.dv.length !== hi - lo + 1) {
      const cons = this.altCons(car, z, type);
      e = b.alt[z][type] = { dv: [], h: 1.5, n: 0 };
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
    let t = this.modelTime(car, x, z);
    for (let k = 0; k < sweeps; k++) {
      const r = this.refine(car, z, x, lo, hi, e.h, 0.5 + 0.45 * car.drv.learn, cons, t); t = r.t;
      if (!r.improved) e.h = Math.max(0.1, e.h * 0.6);
    }
    for (let j = lo; j <= hi; j++) e.dv[j - lo] = x[j % n] - car.kb.nodes[j % n];
    e.n++;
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

  clearAlt(car) {
    if (!car.alt) return;
    const [lo, hi] = this.zRange[car.alt.z];
    this.writeNodes(car, lo, hi, null);
    this.rebuildProfile(car, this.T.zones[car.alt.z]);
    car.alt = null;
  }
}
