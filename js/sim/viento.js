// Viento y arena (solo en los circuitos con meta.viento). Las rachas entran en las eses y hacen dos cosas: mueven el
// equilibrio del coche mientras duran y dejan arena en la pista, sobre todo fuera de la trazada. Los coches la barren al
// pasar, así que el primero que sale paga por los demás; el que espera se arriesga a la racha siguiente o a la bandera.
// Tiene su propio azar: no gasta el de la simulación.
import { DT, isFP } from './const.js';
import { LANES, SAND, hash, sandSummary } from '../physics/trackstate.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const RISE = 4, FALL = 5;        // segundos que tarda en levantarse y en caer
const BREEZE = 3, PEAK = 6;      // m/s: la brisa de siempre y lo que suma la racha más fuerte
const PUSH = 1.4;                // m/s que de verdad le llegan al coche, a ras de suelo, con la racha a tope

// la próxima racha, como se ve desde el muro: cuanto más lejos, menos exacto. null = nada a la vista
export function windCast(sim, horizon = 240) {
  const W = sim.wind; if (!W) return null;
  const e = W.ev[W.next];
  if (W.on) return { now: true, secs: 0, left: Math.max(0, W.on.t + W.on.dur - sim.t), k: W.on.k };
  if (!e || e.t - sim.t > horizon) return null;
  const lead = Math.max(0, e.t - sim.t), blur = Math.min(1, lead / 200);
  return { now: false, secs: Math.max(5, lead * (1 + (hash(sim.seed, W.next * 31 + 5) - 0.5) * 0.5 * blur)), k: clamp(e.k + (hash(sim.seed, W.next * 17 + 3) - 0.5) * 0.4 * blur, 0.3, 1), left: 0 };
}

export class Viento {
  // guion de rachas de la sesión; entre sesiones se barre la pista, pero siempre queda arena
  initWind(id) {
    const g = this.track; if (!g.sand) return;
    const r0 = Math.floor(hash(this.seed, id.length * 131 + id.charCodeAt(id.length - 1) * 7) * 1e9);
    let n = 0; const r = () => hash(r0, ++n);
    const ev = [], dur = id === 'RACE' ? this.raceLaps * 120 : 4000;
    if (!this.noWind) for (let t = 40 + r() * 190; t < dur; t += 150 + r() * 170) ev.push({ t, dur: 13 + r() * 12, k: 0.35 + 0.65 * r(), ph: r() * 6.28 });
    this.wind = { ev, next: 0, on: null, k: 0, v: BREEZE, cur: 0 };
    const off = this.noWind ? 0 : 0.45, on = this.noWind ? 0 : id === 'RACE' ? 0.1 : 0.25, E = this.T.aire.exp;
    for (let c = 0; c < g.n; c++) for (let l = 0; l < LANES; l++) g.sand[c * LANES + l] = E[c] * (Math.abs(l - g.lineLane[c]) < 2 ? on : off);
    sandSummary(g, E);
  }

  updateWind() {
    const W = this.wind, g = this.track, t = this.t; if (!W) return;
    const A = this.T.aire;
    if (!W.on && W.next < W.ev.length && t >= W.ev[W.next].t) { W.on = W.ev[W.next]; this.emit({ type: 'wind', what: 'gust', k: W.on.k }); }
    if (W.on) {
      const e = W.on, u = t - e.t;
      if (u >= e.dur) { W.on = null; W.next++; W.k = 0; sandSummary(g, A.exp); this.emit({ type: 'wind', what: 'calm', cost: g.sandCost }); }
      else W.k = e.k * Math.min(1, u / RISE, (e.dur - u) / FALL) * (0.86 + 0.14 * Math.sin(u * 1.3 + e.ph));
    }
    W.v = BREEZE + PEAK * W.k;
    // unas celdas por paso: la racha cubre (fuera de la trazada, donde nadie barre, más); la lluvia la lava
    const dt = DT * g.n / 5, sand = g.sand;
    for (let q = 0; q < 5; q++) {
      const c = W.cur, e = A.exp[c], line = g.lineLane[c];
      for (let l = 0; l < LANES; l++) {
        const k = c * LANES + l, wet = g.wat[k], x = sand[k];
        if (wet > 0.12) { if (x > 0) sand[k] = x * (1 - Math.min(0.5, dt * 0.012 * wet)); continue; }
        const near = Math.abs(l - line) < 2, cap = e * (near ? 0.78 : 1);
        if (W.k > 0.05) { if (x < cap) sand[k] = x + (cap - x) * Math.min(1, dt * 0.085 * W.k); }
        else if (!near && !this.noWind && x < 0.5 * e) sand[k] = x + (0.5 * e - x) * Math.min(1, dt / 260);
      }
      if (++W.cur >= g.n) { W.cur = 0; sandSummary(g, A.exp); }
    }
    // con la racha encima o la trazada sucia, lo que tarde en esa curva no dice nada de cómo la ha tomado
    if (W.cur < 5 && (W.k > 0.5 || g.sandCost > 0.15)) for (const car of this.cars) if (car.zoneIn >= 0 && A.exp[Math.min(g.n - 1, Math.floor(car.s / g.step))] > 0.4) car.zoneClean = false;
  }

  // por tramos, lo que cree que agarra la trazada con la arena que ve (la calcula a ojo; los que tienen oficio, mejor)
  sandPlan(car) {
    const g = this.track;
    if (!car.sandK) { car.sandK = new Float32Array(g.n).fill(1); car.sandT = -9; }
    if (this.t - car.sandT > 3 || this.t < car.sandT) {
      car.sandT = this.t; const see = 0.62 + 0.36 * car.drv.craft; let most = 0;
      for (let c = 0; c < g.n; c++) { const x = 1 - SAND.total * g.sandLine[c] * see, d = Math.abs(x - car.sandK[c]); if (d > most) most = d; car.sandK[c] = x; }
      if (most > SAND.total * .13) car.sandNew = true;
    }
    return car.sandK;
  }

  // la racha en este coche: carga (de cara o de cola), reparto entre ejes y empujón de lado. Devuelve lo que levanta el piloto
  gustOn(car, E, v) {
    const W = this.wind, A = this.T.aire, c = Math.min(this.track.n - 1, Math.floor(car.s / this.track.step)), k = W.k * A.exp[c];
    if (k < 0.02) return 1;
    // a ras de suelo no llega limpia: viene a golpes entre duna y duna
    const t = this.t, g1 = 0.6 + 0.4 * Math.sin(t * 2.3 + car.s * 0.031), g2 = Math.sin(t * 3.1 + car.s * 0.047 + 1.7);
    const u = PUSH * k * g1, q = 1 - u * A.along[c] / Math.max(28, v), q2 = clamp(q * q, 0.8, 1.2);
    E.aero *= q2; E.drag *= q2;
    E.gf = 1 + 0.017 * k * g2; E.gr = 1 - 0.01 * k * g2;
    E.side = 0.0016 * u * A.cross[c] * v;
    return 1 - k * (0.0024 + 0.006 * (1 - car.drv.agg));
  }

  // cuánto barrerá otro antes de que él pase lanzado por las eses: el que va muy pegado, poco
  trackAhead(car, o) { return Math.min(1, this.T.ahead(this.T.pit.exitB || 0, o.s) / 900); }

  // clasificación: ¿se queda en el garaje? Mira la arena que hay, la que barrerán los que ya están fuera, la racha que
  // viene y el tiempo que queda. Con programa (run) no todos valen para esperar: alguno tiene que abrir pista. 1 = espera · -1 = sale ya, antes de la racha · 0 = le da igual
  sandCall(car, left, run = null) {
    const W = this.wind, g = this.track, ss = this.session;
    if (!W || isFP(ss.id) || ss.id === 'RACE' || this.wx.wet > 0.05) return 0;
    const lap = isFinite(car.best) ? car.best : this.T.L / 56, out = lap * 1.2 + 12;      // hasta que empieza la lanzada
    const u = hash(car.i * 7 + ss.id.charCodeAt(1), (car.plan?.idx || 0) + 11), nerve = clamp(0.65 * u + 0.35 * (1 - car.drv.agg) * 2, 0, 1);
    const spare = left - out - 14 - 60 * nerve;       // a unos les sobra con llegar justos; otros quieren margen
    if (spare <= 0) return 0;
    if (run && (u < 0.3 || this.t - run.go > 20 + 190 * nerve)) return 0;   // prefiere la pista vacía, o ya ha esperado bastante
    if ((this.t + car.i * 2.9) % 11 > DT * 1.5) return 1;      // lo hablan cada pocos segundos, cada uno a su tiempo (así no salen todos a la vez)
    // (los que acaban de salir aún no han barrido nada cuando él pase: cuentan menos)
    let ahead = 0; for (const o of this.cars) if (o !== car && !o.retired && !o.inPit && o.state !== 'garage' && o.lapKind !== 'in') ahead += this.trackAhead(car, o);
    const cost = g.sandCost * Math.pow(0.95, ahead), F = windCast(this);
    if (F) F.secs *= 0.8 + 0.4 * hash(car.i, W.next + 40);     // y cada muro lee el viento a su manera
    if (F && !F.now && F.secs > out + 0.75 * lap && F.secs < out + 1.6 * lap && cost < 0.1) return -1;     // cabe justo antes
    if (F && !F.now && F.secs > 0.55 * out && F.secs < out + 0.7 * lap && spare > F.secs - out + 45) return 1;   // le pillaría en la buena
    return cost > (run ? 0.07 + 0.15 * (1 - nerve) : 0.1) ? 1 : 0;
  }
}
