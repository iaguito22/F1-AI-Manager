// Consecuencias: qué pasó de verdad después de cada decisión («paraste en la 14 y ganaste 2 puestos»). Solo observa.
import { pitCost } from '../sim/goma.js';

// (con muchos nombres no se entiende nada: tres y el resto contados)
const list = (a) => (a.length > 4 ? `${a.length} coches (${a.slice(0, 3).join(', ')}…)` : a.length > 1 ? `${a.slice(0, -1).join(', ')} y ${a[a.length - 1]}` : a[0] || '');

export class Outcomes {
  constructor(M) { this.M = M; this.reset(); }
  reset() { this.done = []; this.stops = []; this.calls = []; this.fresh = []; this.snap = new Map(); }

  get sim() { return this.M.sim; }
  // una tarjeta respondida con algo que cambia la carrera
  call(car, label, opts = {}) {
    if (!this.M.race() || this.M.onGrid()) return;
    this.calls.push({ car, label, lap: Math.min(this.sim.raceLaps, car.lap + 1), from: car.lap, pos: car.pos, rival: opts.rival || null, ahead: opts.rival ? this.sim.raceOrder.indexOf(opts.rival) < this.sim.raceOrder.indexOf(car) : false });
  }

  onEvent(e) {
    const M = this.M, sim = this.sim, c = e.car;
    if (e.type === 'session') { this.reset(); return; }
    if (!M.race() || !c) return;
    const mine = M.cars.includes(c);
    if (e.type === 'pitin' && mine) {
      // quién estaba cerca antes de entrar: ahí se juega la parada
      const near = sim.cars.filter((o) => o !== c && !o.retired && !o.finished && o.team !== c.team && Math.abs(o.dist - c.dist) < sim.T.L * 0.55);
      const order = sim.raceOrder, me = order.indexOf(c);
      const gap = (o) => (order.indexOf(o) < me ? sim.gapTo(c, o) : sim.gapTo(o, c));
      this.snap.set(c, { pos: c.pos, ahead: near.filter((o) => order.indexOf(o) < me && gap(o) < pitCost(sim.T) + 4).map((o) => ({ o, stops: o.stops })), behind: near.filter((o) => order.indexOf(o) > me && gap(o) < pitCost(sim.T) + 4).map((o) => ({ o, stops: o.stops })) });
      return;
    }
    if (e.type === 'pitdone' && mine) {
      const s = this.snap.get(c);
      if (s) this.stops.push({ car: c, lap: c.mgr?.stopsLog?.at(-1)?.lap ?? c.lap + 1, vsc: sim.flag !== 'GREEN', ...s, comp: e.c });
      return;
    }
    if (e.type === 'lap' && mine) this.check(c, false);
    if (e.type === 'finish' && mine) this.check(c, true);
  }

  check(c, end) {
    const sim = this.sim, order = sim.raceOrder, ahead = (o) => order.indexOf(o) < order.indexOf(c);
    for (const s of [...this.stops]) {
      if (s.car !== c) continue;
      const rivals = [...s.ahead, ...s.behind].filter((r) => !r.o.retired);
      // se juzga cuando los rivales de la zona también han parado (o a las 8 vueltas, o al final)
      const all = rivals.every((r) => r.o.stops > r.stops || r.o.finished);
      if (!end && !(c.lap >= s.lap + 2 && all) && c.lap < s.lap + 8) continue;
      this.stops.splice(this.stops.indexOf(s), 1);
      const gained = s.ahead.filter((r) => !r.o.retired && !ahead(r.o)).map((r) => r.o.code);
      const lost = s.behind.filter((r) => !r.o.retired && ahead(r.o)).map((r) => r.o.code);
      const delta = gained.length - lost.length;
      const what = gained.length && lost.length ? `pasas a ${list(gained)} pero te adelanta ${list(lost)}` : gained.length ? `has pasado a ${list(gained)} en boxes` : lost.length ? `${list(lost)} ${lost.length > 1 ? 'te han' : 'te ha'} pasado en las paradas` : rivals.length ? 'sin cambios con los rivales de alrededor' : 'sin rivales cerca';
      this.add({ car: c, lap: s.lap, delta, text: `Parada en la vuelta ${s.lap}${s.vsc ? ' (con VSC)' : ''}: ${what}.` });
    }
    for (const d of [...this.calls]) {
      if (d.car !== c || (!end && c.lap < d.from + 3)) continue;
      this.calls.splice(this.calls.indexOf(d), 1);
      const delta = d.pos - c.pos;
      let text = `«${d.label}» en la vuelta ${d.lap}: `;
      if (d.rival && !d.rival.retired) {
        const now = ahead(d.rival);
        if (d.ahead && !now) text += `adelantaste a ${d.rival.code}.`;
        else if (!d.ahead && now) text += `${d.rival.code} te adelantó de todas formas.`;
        else if (d.ahead) text += `${d.rival.code} sigue delante.`;
        else text += `${d.rival.code} sigue detrás.`;
      } else text += delta > 0 ? `ganaste ${delta} ${delta === 1 ? 'puesto' : 'puestos'}.` : delta < 0 ? `perdiste ${-delta} ${delta === -1 ? 'puesto' : 'puestos'}.` : 'misma posición tres vueltas después.';
      const score = d.rival ? (d.ahead ? (ahead(d.rival) ? 0 : 1) : ahead(d.rival) ? -1 : 1) : delta;
      this.add({ car: c, lap: d.lap, delta: score, text });
    }
  }

  add(r) { this.done.push(r); this.fresh.push(r); }
  // partida guardada
  save() { return this.done.map(({ car, lap, delta, text }) => ({ i: car.i, lap, delta, text })); }
  load(L) { this.done = (L || []).map((d) => ({ car: this.sim.cars[d.i], lap: d.lap, delta: d.delta, text: d.text })); }
  // lo nuevo, para contarlo en pantalla
  take() { const f = this.fresh; this.fresh = []; return f; }
}
