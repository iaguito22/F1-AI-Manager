// Contactos, daños y abandonos.
import { DT, LEN, live } from './const.js';

export class Contacts {
  // daños por piezas: alerón delantero (fw), trasero (rw) y suspensión (susp), 0-1. dmg = el peor (lo que ya usaban
  // ritmo, paradas y abandonos). Cada pieza que se rompe suelta trozos (evento 'debris' para lo visual).
  damage(car, part, amt) {
    if (amt <= 0 || car.out) return;
    const P = car.parts, before = P[part];
    P[part] = Math.min(1, P[part] + amt);
    car.dmg = Math.max(car.dmg, P.fw * 0.7, P.rw * 0.8, P.susp);
    const broken = before < 0.5 && P[part] >= 0.5;
    if (car.work) this.rebuildProfile(car);
    this.emit({ type: 'debris', car, part, sev: P[part] - before, broken, gone: before < 0.92 && P[part] >= 0.92, s: car.s, d: car.d });
    // trozos grandes en mitad de la pista: a veces hay que neutralizar para recogerlos
    if (broken && part !== 'susp' && this.session.id === 'RACE' && this.flag === 'GREEN' && !car.inPit && Math.abs(car.d) < this.T.hwAt(car.s) && this.rng() < 0.16) this.neutralize(car, 'restos');
    // libres y clasificación: con una pieza rota vuelve al garaje a cambiarla (el del mánager, si se lo dice: aviso)
    if (broken && this.session.id !== 'RACE' && !this.mgrHand(car) && !car.inPit && !car.retired) { car.lapKind = 'in'; car.pitReq = true; }
  }

  // golpe contra la barrera: se apunta para que las barreras (TecPro, neumáticos) se vean movidas
  barrierHit(car, side, sev) {
    const h = { s: car.s, d: car.d, side, sev, t: this.t, car };
    this.barrierHits.push(h); if (this.barrierHits.length > 60) this.barrierHits.shift();
    this.emit({ type: 'barrier', ...h });
  }

  // kick: cómo sale despedido si es un accidente (ver startWreck)
  retire(car, why, kick) {
    if (car.retired || car.finished) return;
    car.retired = true; car.retiredWhy = why; car.retiredT = this.t; car.drs = false;
    if (why === 'accidente' || why === 'daños') this.startWreck(car, kick); else { car.vs = car.v; car.beta = 0; }
    this.emit({ type: 'retire', car, why });
    if (this.session.id === 'RACE' && !car.inPit) this.neutralize(car, why);
  }

  // averías: raras (más o menos una cada tres carreras, dure lo que dure), y más probables con el coche tocado o apretando
  reliability(car) {
    if (car.finished || car.retired || car.lap < 1 || car.lap >= this.raceLaps - 0.5) return;
    const k = (1 + 3 * car.dmg) * (car.mgr?.pace === 'push' || car.ersPlan === 'asalto' ? 1.5 : 1);
    if (this.rng() < 0.014 * k / this.raceLaps) this.retire(car, 'avería');
  }

  // ---------------------------------------------------------------- contactos
  // Roce entre dos que van en paralelo. Se reparten la velocidad de lado; el golpe entra por el morro del de detrás y por
  // la zaga del de delante, y los hace girar. Rueda contra rueda puede acabar en pinchazo o en un alerón roto.
  touch(car, o, rel, sgn) {
    const va = car.v * Math.sin(car.psi), vb = o.v * Math.sin(o.psi), hit = -sgn * (va - vb);
    if (hit < 1.6 || car.v < 8 || o.inPit || o.retired) return;
    const vm = (va + vb) / 2, away = hit * 0.12;
    const set = (c, v) => { c.psi = Math.asin(Math.max(-0.6, Math.min(0.6, v / Math.max(8, c.v)))); };
    set(car, vm + sgn * away); set(o, vm - sgn * away);
    const back = rel > 0 ? car : o, front = back === car ? o : car, n = Math.sign(front.d - back.d) || 1, off = Math.min(1, Math.abs(rel) / LEN);
    // (d y guiñada, + a la izquierda) al de delante le empujan la zaga hacia n: el morro se va al lado contrario
    front.yawRate -= n * hit * 0.085 * off; back.yawRate -= n * hit * 0.05 * off;
    if (this.t - (car.lastContact ?? -9) < 1.2 && this.t - (o.lastContact ?? -9) < 1.2) return;
    car.lastContact = o.lastContact = this.t;
    this.emit({ type: 'contact', car: back, other: front, sev: hit, side: true, s: back.s, d: (back.d + front.d) / 2 });
    if (hit < 3.4) return;
    const wheels = Math.abs(rel) > 1.8 && Math.abs(rel) < 5.2;              // ruedas a la altura de las del otro
    if (Math.abs(rel) > 2.5) this.damage(back, 'fw', (hit - 3) * 0.06);
    if (wheels && hit > 5.5) { this.damage(back, 'susp', (hit - 5) * 0.05); this.damage(front, 'susp', (hit - 5) * 0.04); }
    if (wheels && this.session.id === 'RACE' && this.rng() < (hit - 5) * 0.06) {
      // rueda contra rueda: la del que llega trepa por la otra, y lo levanta por ese lado
      const v = this.rng() < 0.5 ? back : front, left = v === front ? n < 0 : n > 0;
      this.retire(v, 'daños', { wheel: (v === back ? 0 : 2) + (left ? 0 : 1), up: Math.min(3.5, hit * 0.24), roll: (left ? 1 : -1) * Math.min(2.6, hit * 0.2) }); return;
    }
    if (wheels && this.rng() < (hit - 3) * 0.05) { const v = this.rng() < 0.6 ? front : back; this.cutTyre(v, v === front ? (n > 0 ? 3 : 2) : (n > 0 ? 0 : 1)); }
  }
  // pinchazo: la rueda pierde casi todo el agarre y vuelve a boxes a rastras (o hasta la meta si ya no queda carrera)
  cutTyre(car, j) {
    if (car.puncture || car.retired || car.inPit || car.finished) return;
    car.puncture = true; car.w[j].puncture = true;
    this.emit({ type: 'puncture', car, wheel: j });
    if (this.session.id === 'RACE' ? !this.mgrHand(car) && car.lap < this.raceLaps - 1 : true) { car.pitReq = true; if (this.session.id !== 'RACE') car.lapKind = 'in'; }
  }

  collide() {
    const T = this.T, L = T.L, halfL = L * 0.5, cars = this.cars;
    const racing = this.session.id !== 'RACE' || this.session.phase === 'green' || this.session.phase === 'flag';
    if (!racing) return;
    const act = this._colAct || (this._colAct = []);
    act.length = 0;
    for (let a = 0; a < cars.length; a++) {
      const A = cars[a]; if (live(A) && A.state !== 'grid') act.push(A);
    }
    const nAct = act.length;
    for (let a = 0; a < nAct; a++) {
      const A = act[a], aPit = A.inPit, aS = A.s, aD = A.d;
      for (let b = a + 1; b < nAct; b++) {
        const B = act[b];
        if (aPit !== B.inPit) continue;
        let rel = B.s - aS; if (rel > halfL) rel -= L; else if (rel < -halfL) rel += L;
        const absRel = rel < 0 ? -rel : rel;
        if (absRel > LEN) continue;
        const lat = Math.abs(aD - B.d);
        if (lat >= 2.0) continue;
        const front = rel > 0 ? B : A, back = rel > 0 ? A : B;
        if (lat > 1.0 && absRel < LEN * 0.8) {
          // roce lateral: se separan
          const push = (2.0 - lat) / 2 + 0.02; const sgn = Math.sign(A.d - B.d) || 1;
          // (solo si se acercan: al separarse también hay velocidad de lado y contaba como choque)
          // (y con la velocidad de cada uno: los empujones de otra pareja en el mismo paso no son un golpe)
          const latClose = sgn * (B.v * Math.sin(B.psi) - A.v * Math.sin(A.psi));
          if (!A.inPit) { A.dev += sgn * push; A.d += sgn * push; A.devV = 0; A.jumpD = (A.jumpD || 0) + sgn * push; }
          if (!B.inPit) { B.dev -= sgn * push; B.d -= sgn * push; B.devV = 0; B.jumpD = (B.jumpD || 0) - sgn * push; }
          if (latClose > 2.5 && !A.inPit) this.contact(back, front, latClose * 1.6);
        } else {
          const closing = back.v - front.v;
          // alcance: el de delante sale empujado y el de detrás rebota un poco (antes se pegaba a su velocidad sin más y
          // no parecía que hubiera choque)
          if (closing > 1 && !front.inPit && !back.inPit) front.v += Math.min(4, closing * 0.35);
          back.v = Math.max(0, Math.min(back.v, front.v - 0.3 - (back.inPit ? 0 : Math.min(3, Math.max(0, closing) * 0.2))));
          // en el pit lane también se hace cola (antes se atravesaban); el que está parado en su box no se mueve
          const still = back.pitPhase === 'stop' || back.pitPhase === 'box';
          // (en el pit lane poco a poco: un salto de s movía de golpe su trazado lateral en la rampa)
          if (!back.inPit || !still) { const shift = Math.min(back.inPit ? 0.05 : 1e9, LEN + 0.05 - absRel); back.s = T.wrap(back.s - shift); back.dist -= shift; }
          if (closing > 3 && !back.inPit) this.contact(back, front, closing);
        }
      }
    }
    this.collideParked();
  }

  // coches abandonados aparcados en la escapatoria: obstáculos fijos (antes los que se salían allí los atravesaban)
  collideParked() {
    const T = this.T, cars = this.cars;
    for (const P of cars) {
      if (!P.parked || P.inPit || P.out || P.state !== 'track') continue;
      for (const C of cars) {
        if (C === P || !live(C) || C.inPit || C.state !== 'track') continue;
        const rel = T.rel(P.s, C.s), lat = Math.abs(C.d - P.d);
        if (Math.abs(rel) > LEN || lat >= 2.0) continue;
        if (lat > 1.0 && Math.abs(rel) < LEN * 0.8) {
          const sgn = Math.sign(C.d - P.d) || -Math.sign(P.d) || 1, push = 2.02 - lat;
          C.d += sgn * push; C.dev += sgn * push; C.devV = 0;
        } else {
          // de frente contra el coche parado: se queda detrás (o delante si ya lo había pasado)
          const sgn = rel > 0 ? 1 : -1, shift = LEN + 0.05 - Math.abs(rel);
          C.s = T.wrap(C.s + sgn * shift); C.dist += sgn * shift;
          if (C.v > 6 && this.t - (C.lastContact || -9) > 2) {
            C.lastContact = this.t; this.emit({ type: 'contact', car: C, other: P, sev: C.v * 0.4 });
            this.damage(C, 'fw', Math.min(1, C.v * 0.03));
          }
          C.v = Math.min(C.v, 2);
        }
      }
    }
  }

  contact(back, front, sev) {
    if (back.retired || this.t - (back.lastContact || -9) < 2) return;
    back.lastContact = this.t; front.lastContact = this.t;
    const r = this.rng();
    this.emit({ type: 'contact', car: back, other: front, sev });
    if (sev > 3) { this.damage(back, 'fw', sev > 7 ? 0.5 + sev * 0.02 : sev * 0.04); this.damage(front, 'rw', sev > 9 ? sev * 0.03 : 0); }
    // empuja la zaga del de delante hacia el lado contrario del golpe: si es fuerte, lo cruza
    const offset = back.d - front.d;
    // Un alcance centrado apenas hace girar el coche. En la esquina trasera
    // el mismo impulso tiene más brazo y puede superar el contravolante.
    front.yawRate += Math.sign(offset) * Math.min(2.2, sev * 0.17 * Math.min(1, Math.abs(offset)));
    if (sev > 5 && r < sev * 0.02) this.cutTyre(front, back.d > front.d ? 2 : 3);
    // un golpe serio puede partir una suspensión: normalmente se rompe el que llega por detrás
    if (this.session.id === 'RACE' ? r > 1 - (sev - 5) * 0.07 : sev > 16 && r < 0.25) {
      const v = this.rng() < 0.7 ? back : front, left = (v === back ? front.d - back.d : back.d - front.d) > 0, k = Math.min(1, sev / 22);
      this.retire(v, 'daños', { wheel: (v === back ? 0 : 2) + (left ? 0 : 1), up: k * 3.4, roll: (left ? 1 : -1) * k * 2.4 });
    }
    if (back.dmg > 0.42 && this.session.id === 'RACE' && !this.mgrHand(back) && back.lap < this.raceLaps - 1) back.pitReq = true;
  }
}
