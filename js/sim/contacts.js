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
    this.emit({ type: 'debris', car, part, sev: P[part] - before, broken, s: car.s, d: car.d });
    // libres y clasificación: con una pieza rota vuelve al garaje a cambiarla (el del mánager, si se lo dice: aviso)
    if (broken && this.session.id !== 'RACE' && !this.mgrHand(car) && !car.inPit && !car.retired) { car.lapKind = 'in'; car.pitReq = true; }
  }

  // golpe contra la barrera: se apunta para que las barreras (TecPro, neumáticos) se vean movidas
  barrierHit(car, side, sev) {
    const h = { s: car.s, d: car.d, side, sev, t: this.t, car };
    this.barrierHits.push(h); if (this.barrierHits.length > 60) this.barrierHits.shift();
    this.emit({ type: 'barrier', ...h });
  }

  retire(car, why) {
    car.retired = true; car.retiredWhy = why; car.retiredT = this.t; car.v *= 0.3; car.drs = false; car.vs = car.v; car.beta = 0;
    this.emit({ type: 'retire', car, why });
    if (this.session.id === 'RACE' && !car.inPit) {
      // (con otro VSC en marcha se alarga para retirar también este; antes acababa a su hora con el segundo coche en pista)
      const dur = 70 + this.rng() * 30;
      if (this.flag === 'GREEN') { this.flag = 'VSC'; this.vscT = dur; this.vscEnd = false; this.emit({ type: 'flag', flag: 'VSC' }); }
      else { this.vscT = Math.max(this.vscT, dur); this.vscEnd = false; }
    }
  }

  // ---------------------------------------------------------------- contactos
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
          const latClose = sgn * ((B.d - B.dPrev) - (A.d - A.dPrev)) / DT;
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
    if (this.t - (back.lastContact || -9) < 2) return;
    back.lastContact = this.t; front.lastContact = this.t;
    const r = this.rng();
    this.emit({ type: 'contact', car: back, other: front, sev });
    if (sev > 3) { this.damage(back, 'fw', sev > 7 ? 0.5 + sev * 0.02 : sev * 0.04); this.damage(front, 'rw', sev > 9 ? sev * 0.03 : 0); }
    if (sev > 11 && r < 0.3) { front.beta = (this.rng() < 0.5 ? 1 : -1) * 0.5; this.startSpin(front, 2.5 * Math.sign(front.beta)); }
    if (sev > 16 && r < 0.25) this.retire(back, 'daños');
    if (back.dmg > 0.3 && this.session.id === 'RACE') back.pitReq = true;
  }
}
