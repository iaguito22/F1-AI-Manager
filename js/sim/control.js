// Dirección de carrera: amarillas por sector, coche de seguridad virtual (VSC) y coche de seguridad en pista (SC).
// El SC sale por el final del pit lane (o por un acceso de servicio si el líder acaba de pasar por allí), recoge al líder, agrupa al pelotón y se va; el líder manda hasta la meta.
import { DT, LEN, live } from './const.js';

export const SECTOR = 220;       // largo de cada sector de banderas (m)

export class Control {
  resetControl() {
    this.flag = 'GREEN'; this.vscT = 0; this.vscEnd = false; this.sc = null; this.drsLap = 0; this.obst = [];
    this.yellow = new Uint8Array(Math.ceil(this.T.L / SECTOR)); this.yelT = 0;
  }
  // ¿amarilla aquí o justo delante?
  yellowAt(s) {
    const Y = this.yellow, n = Y.length, k = Math.min(n - 1, (this.T.wrap(s) / SECTOR) | 0);
    return Y[k] || Y[(k + 1) % n];
  }

  // coche parado: ¿virtual o coche de seguridad? Según dónde y cómo se ha quedado y lo que falta de carrera
  neutralize(car, why) {
    // El incidente también puede ocurrir después de actualizar el DRS de otros coches.
    for (const c of this.cars) c.drs = false;
    const left = this.raceLaps - Math.max(0, this.raceOrder?.[0]?.lap ?? 0), dur = (why === 'restos' ? 35 : 55) + this.rng() * 25;
    if (this.flag === 'SC' && this.sc) {
      const S = this.sc, T = this.T, p = T.pit;
      S.crane = Math.max(S.crane, this.t + 45);
      if (S.phase === 'entra' && this.session.phase === 'green') {
        // Si ya tomó el carril de entrada, vuelve a salir sin cruzar la pista.
        if (S.off || T.ahead(p.decide, S.s) < T.ahead(p.decide, p.exitB)) return this.callSC(S.crane - this.t);
        S.phase = 'pista'; S.lights = true; S.lineLap = null; S.go = 0;
        this.emit({ type: 'flag', flag: 'SC' });
      }
      return;
    }
    const bad = why === 'accidente' || why === 'daños';
    if (left > 2.5 && this.session.phase === 'green' && this.rng() < (bad ? 0.75 : why === 'restos' ? 0.3 : 0.4)) return this.callSC(dur);
    if (this.flag === 'GREEN') { this.flag = 'VSC'; this.vscT = dur; this.vscEnd = false; this.emit({ type: 'flag', flag: 'VSC' }); this.cheapStops(); }
    else { this.vscT = Math.max(this.vscT, dur); this.vscEnd = false; }     // (con otro VSC en marcha se alarga)
  }
  callSC(dur) {
    const T = this.T, p = T.pit, L = this.scLeader();
    this.flag = 'SC'; this.vscT = 0; this.vscEnd = false;
    this.sc = { phase: 'espera', s: p.exitA, d: p.fastD, v: 0, yaw: 0, lights: true, crane: this.t + dur, t0: this.t, dist: 0, go: 0, launched: false };
    if (L && T.ahead(L.s, p.exitB) > 2600) this.scService(L);
    this.emit({ type: 'flag', flag: 'SC' }); this.cheapStops();
  }
  // el líder acaba de pasar por la salida de boxes: entra por un acceso de servicio más adelante
  scService(L) { const T = this.T, s = T.wrap(L.s + 750); Object.assign(this.sc, { phase: 'pista', s, d: -T.hwAt(s) - 3, v: 8 }); this.emit({ type: 'scOut' }); }
  // con la carrera neutralizada parar cuesta la mitad: cada muro lo mira en el momento, no al pasar por meta
  cheapStops() { for (const c of this.cars) if (live(c) && !c.inPit && !c.retired && !c.finished && !this.mgrHand(c)) this.pitDecision(c); }

  flags() {
    if (this.vscT > 0) {
      this.vscT -= DT;
      // aviso de «VSC terminando» y verde unos segundos después (sigue prohibido adelantar hasta la verde)
      if (this.vscT <= 10 && !this.vscEnd) { this.vscEnd = true; this.emit({ type: 'vscEnding' }); }
      if (this.vscT <= 0) { this.flag = 'GREEN'; this.emit({ type: 'flag', flag: 'GREEN' }); }
    }
    if (this.sc) this.safetyCar();
    if ((this.yelT -= DT) <= 0) { this.yelT = 0.5; this.obstacles(); this.yellows(); }
  }

  // coches averiados que se han quedado donde estorban (no hay escapatoria): los comisarios los sacan con la grúa, y la
  // carrera sigue neutralizada hasta que terminan
  obstacles() {
    const T = this.T, O = this.obst; O.length = 0;
    for (const c of this.cars) {
      if (!c.retired || c.out || c.inPit || c.state !== 'track' || Math.abs(c.d) > T.hwAt(c.s) + 2.4) continue;
      O.push(c);
      if (c.parked && this.t - c.retiredT > 22) c.lift = true;
    }
    if (!O.length || this.session.id !== 'RACE') return;
    if (this.sc) this.sc.crane = Math.max(this.sc.crane, this.t + 3); else if (this.vscT > 0 && !this.vscEnd) this.vscT = Math.max(this.vscT, 13);
  }

  yellows() {
    const Y = this.yellow, n = Y.length, T = this.T, Z = this.yelNext ||= new Uint8Array(n);
    Z.fill(0);
    if (this.flag === 'GREEN') for (const c of this.cars) {
      if (c.out || c.inPit || c.state !== 'track') continue;
      const danger = c.retired ? !c.parked || this.t - c.retiredT < 25 : (c.mistake?.type === 'spin' || c.excursion) && c.v < 22;
      if (!danger) continue;
      const k = Math.min(n - 1, (c.s / SECTOR) | 0); Z[k] = 1; Z[(k + n - 1) % n] = 1;
    }
    for (let k = 0; k < n; k++) if (Z[k] !== Y[k]) {
      if (Z[k] && !Y[(k + n - 1) % n] && !Y[(k + 1) % n]) this.emit({ type: 'yellow', k, s: k * SECTOR, corner: this.cornerAt(k * SECTOR) });
      Y[k] = Z[k];
    }
  }

  // el que manda en la fila: el primero que sigue en carrera y en pista
  scLeader() { for (const c of this.raceOrder || []) if (!c.retired && !c.finished && !c.inPit && !c.out) return c; return null; }

  safetyCar() {
    const T = this.T, S = this.sc, p = T.pit, L = this.scLeader();
    // Tras la bandera a cuadros se conserva la fila hasta el último clasificado.
    if (this.session.phase === 'flag' || this.session.done) { S.off = true; S.launched = false; return; }
    if (this.session.phase !== 'green') { this.scGone(); return; }
    if (!L) return;
    const gap = T.ahead(L.s, S.s);                       // metros del líder al SC
    if (S.phase === 'espera') {
      // rueda despacio hasta el final del pit lane y sale justo por delante del líder
      const toExit = T.ahead(S.s, p.exitB), lead = T.ahead(L.s, p.exitB);
      S.v += Math.max(-8 * DT, Math.min(5 * DT, (toExit > 40 && toExit < T.L / 2 ? 14 : 0) - S.v));
      if (toExit < 45 || toExit > T.L / 2) { S.v = Math.min(S.v, 4); if (lead > 2600) this.scService(L); else if (lead > 90) { S.phase = 'pista'; S.from = L.lap; this.emit({ type: 'scOut' }); } else if (toExit > T.L / 2) S.v = 0; }
      this.scMove(S.v, p.laneD(S.s)); return;
    }
    const prof = T.lerp(L.vprof, S.s), line = T.lerp(L.line, S.s);
    if (S.phase === 'pista') {
      // si el líder está lejos, le espera; con la fila ya hecha, más ligero
      if ((S.n = (S.n || 0) + 1) % 30 === 0) S.row = gap < 130 && this.bunched(L);
      const pace = (S.row ? Math.min(62, 12 + prof * 0.6) : Math.min(50, 10 + prof * 0.44)) * (gap > 130 ? 0.55 : gap < 25 ? 1.1 : 1);
      this.scMove(S.v + Math.max(-14 * DT, Math.min(6 * DT, pace - S.v)), line);
      // agrupados, pista limpia y al menos una vuelta: se avisa y se va al llegar a boxes
      if (L.lap < this.raceLaps - 1 && this.t > S.crane && gap < 130 && T.ahead(S.s, p.decide) > 500 && T.ahead(S.s, p.decide) < T.L * 0.7 && (S.row || this.t - S.t0 > 170)) {
        S.phase = 'entra'; S.lights = false;
        // dónde lanza la carrera: los lanzados, pronto; los finos esperan a la última recta para no dar rebufo
        S.go = 170 + 420 * L.drv.agg * (0.5 + 0.5 * this.rng());
        this.emit({ type: 'scEnding', car: L });
      }
      return;
    }
    // se va por la entrada de boxes; el líder lleva al grupo a su ritmo y tira cuando quiere
    const inLane = T.ahead(p.decide, S.s) < T.ahead(p.decide, p.exitB);
    if (!S.off) {
      const d = inLane ? p.laneD(S.s) * Math.min(1, T.ahead(p.decide, S.s) / Math.max(1, T.ahead(p.decide, p.entryA))) + line * Math.max(0, 1 - T.ahead(p.decide, S.s) / Math.max(1, T.ahead(p.decide, p.entryA))) : line;
      const past = inLane && T.ahead(p.decide, S.s) > T.ahead(p.decide, p.limitA);
      const pace = past ? 21 : Math.min(66, 14 + prof * 0.6);
      this.scMove(S.v + Math.max(-14 * DT, Math.min(7 * DT, pace - S.v)), d);
      if (inLane && T.ahead(p.decide, S.s) > T.ahead(p.decide, T.wrap(p.limitA + 60))) S.off = true;
    }
    const toLine = T.L - L.s;
    if (!S.launched && toLine < S.go && S.off) { S.launched = true; S.goT = this.t; this.emit({ type: 'relaunch', car: L }); }
    if (S.lineLap == null) S.lineLap = L.lap;
    if (L.lap > S.lineLap && (S.launched || S.off)) { this.drsLap = L.lap + 1; this.scGone(); }
  }
  scMove(v, d) {
    const S = this.sc, T = this.T;
    S.v = Math.max(0, v);
    // Limita el ángulo de incorporación y la aceleración lateral, también al salir de boxes.
    const limit = Math.min(4, S.v * .22), lateral = S.lateral || 0;
    const demand = Math.max(-limit, Math.min(limit, (d - S.d) * 4));
    S.lateral = Math.max(-limit, Math.min(limit, lateral + Math.max(-6 * DT, Math.min(6 * DT, (demand - lateral) * 10 * DT))));
    const ds = S.v * DT / Math.max(0.3, 1 - T.lerp(T.k, S.s) * S.d);
    S.s = T.wrap(S.s + ds); S.dist += ds; S.d += S.lateral * DT;
    S.yaw += (Math.atan2(S.lateral, Math.max(1, S.v)) - S.yaw) * (1 - Math.exp(-12 * DT));
  }
  scGone() {
    this.sc = null; if (this.flag !== 'SC') return;
    this.flag = 'GREEN'; this.restartT = this.t; this.emit({ type: 'flag', flag: 'GREEN', restart: true });
  }
  // ¿van ya todos en fila detrás del líder?
  bunched(L) {
    const g = [];
    for (const c of this.cars) if (live(c) && !c.inPit && !c.retired && !c.finished) g.push(this.T.ahead(c.s, L.s));
    g.sort((a, b) => a - b);
    let far = 0; for (let k = 1; k < g.length; k++) if (g[k] - g[k - 1] > 70) far++;
    return far <= 1;
  }

  // velocidad con la carrera neutralizada
  neutralSpeed(car, i) {
    const v = car.vprof[i];
    if (this.flag !== 'SC' || this.session.phase === 'flag') return Math.min(v * 0.55, 18 + v * 0.3);
    const S = this.sc, T = this.T, L = this.scLeader();
    if (car === L) {
      if (S.phase === 'espera' || (S.phase === 'pista' && T.ahead(car.s, S.s) > 400)) return Math.min(v * 0.55, 18 + v * 0.3);
      if (S.phase === 'pista' || !S.off) {
        // pegado al coche de seguridad (o alcanzándolo)
        const gap = T.ahead(car.s, S.s); if (gap > T.L / 2) return v * 0.5;
        return Math.max(0, Math.min(v * 0.72, S.v + (gap - 16 - car.v * 0.25) * 0.5));
      }
      return S.launched ? 999 : Math.min(v * 0.55, 30);          // sin SC delante: marca él el paso
    }
    if (S.launched) return 999;                                    // los demás salen cuando sale el de delante
    return Math.min(v * 0.92, 80);                                 // alcanzando la fila; en ella les frena el de delante
  }
}
