// Tiempo: lluvia, agua en pista, lo que el piloto cree que hay y cuándo cambiar de gomas.
import { COMPOUNDS } from '../teams.js';
import { gauss, ensureWet } from '../brain.js';
import { DT, SESSIONS, wetGrip } from './const.js';

export class Weather {
  // ---------------------------------------------------------------- tiempo: lluvia y agua en pista
  // mode: 'dry' | 'mixed' | 'wet' | 'random'. Guion de la sesión: momentos en que cambia la intensidad de la lluvia.
  initWeather(id) {
    const r = this.rng, mode = this.weatherMode || 'random';
    const dur = id === 'RACE' ? this.raceLaps * 95 : SESSIONS[id].dur;
    let kind = mode;
    if (mode === 'random') { const x = r(), dry = this.T.meta?.autumn ? 0.6 : this.T.meta?.coast ? 0.9 : 0.82; kind = x < dry ? 'dry' : x < dry + (1 - dry) * 0.72 ? 'mixed' : 'wet'; }
    // en el bosque el chubasco no cubre todo el circuito: un núcleo que se desplaza despacio a lo largo de la vuelta
    this.cell = this.T.meta?.autumn ? { s0: r() * this.T.L, v: (r() < 0.5 ? -1 : 1) * this.T.L / (1500 + r() * 1500) } : null;
    const ev = [];
    if (kind === 'wet') {
      ev.push({ t: 0, rain: 0.45 + r() * 0.5 });
      if (r() < 0.55) ev.push({ t: dur * (0.3 + r() * 0.4), rain: r() * 0.2 });
    } else if (kind === 'mixed') {
      const a = dur * (0.12 + r() * 0.4);
      ev.push({ t: 0, rain: 0 }, { t: a, rain: 0.3 + r() * 0.65 }, { t: a + dur * (0.18 + r() * 0.3), rain: r() < 0.6 ? 0 : 0.12 });
    } else ev.push({ t: 0, rain: 0 });
    const w0 = kind === 'wet' ? Math.min(1, ev[0].rain * 1.1) : 0;
    this.wx = { kind, ev, next: 1, rain: ev[0].rain, target: ev[0].rain, wet: w0, line: w0, noDRS: w0 > 0.3 };
  }

  updateWeather() {
    const W = this.wx;
    while (W.next < W.ev.length && this.t >= W.ev[W.next].t) {
      const prev = W.target; W.target = W.ev[W.next++].rain;
      this.emit({ type: 'weather', what: W.target > prev + 0.05 ? (prev < 0.05 ? 'rainStart' : 'rainMore') : W.target < 0.05 ? 'rainStop' : 'rainLess' });
    }
    W.rain += (W.target - W.rain) * DT / 45;
    // agua: la lluvia moja rápido; seca despacio, y la trazada antes (los coches la barren)
    const eq = Math.min(1, W.rain * 1.12);
    const traffic = this.session.id === 'RACE' ? 1.6 : 1;
    W.wet += (eq - W.wet) * DT / (eq > W.wet ? 70 : 440);
    W.line += (eq - W.line) * DT / (eq > W.line ? 70 : 330 / traffic);
    if (W.line > W.wet) W.line = W.wet;
    const nd = W.line > 0.3 || (W.noDRS && W.line > 0.2);
    if (nd !== W.noDRS) { W.noDRS = nd; this.emit({ type: 'weather', what: nd ? 'drsOff' : 'drsOn' }); }
  }
  // agua donde pisa el coche: por la trazada seca antes; fuera de ella, más charcos
  wetAt(car) {
    const W = this.wx; if (!W || W.wet < 1e-3) return 0;
    const off = Math.min(1, Math.max(0, (Math.abs(car.dev || 0) - 1.8) / 3));
    return Math.min(1, (W.line + (W.wet - W.line) * off) * this.puddle(car.s) * this.rainCell(car.s));
  }
  // cuánta agua hay en s respecto a la media de la vuelta (1 en todos los circuitos menos el bosque): entre 0,5 y 1,8,
  // con media ~1, así que el piloto (que estima por la media) llega al núcleo del chubasco con más agarre del que hay
  rainCell(s) {
    const C = this.cell; if (!C) return 1;
    const L = this.T.L, c = ((C.s0 + C.v * this.t) % L + L) % L;
    let d = Math.abs(s - c); d = Math.min(d, L - d);
    const w = 0.22 * L; return 0.5 + 1.3 * Math.exp(-(d / w) * (d / w));
  }
  // charcos y ríos: en unas pocas curvas (distintas cada sesión) se acumula más agua de la que el piloto espera
  // por lo que ve en el resto de la pista; ahí es donde se sale o hace un trompo
  puddle(s) {
    const T = this.T, z = T.zoneOf[T.idx(s)]; if (z < 0) return 1;
    if (this.pudSess !== this.session) {
      this.pudSess = this.session; let r = (this.seed || 1) * 7919 + (this.session?.id || '').length * 104729 + Math.floor(this.t);
      const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
      this.pud = T.zones.map(() => { const u = rnd(); return u < 0.2 ? 1.14 + 0.14 * rnd() : u < 0.45 ? 1.05 : 0.96; });
    }
    return this.pud[z];
  }
  // lo que el piloto cree que hay de agua (le llega con retraso; los agresivos la subestiman) y si cambia de gomas
  senseWet(car) {
    if (car.inPit) return;                                      // en el pit lane no se ve cómo está la pista
    // lo que hay en la trazada (fuera de ella lo ve: ver offWet)
    const real = this.wx.line;
    // (con lisos sobre agua lo nota enseguida: la goma no agarra)
    const lag = (4 + 14 * (1 - car.drv.cons)) * (!COMPOUNDS[car.tyre.c].wet && real > 0.2 ? 0.5 : 1);
    car.wetEst += (real * (1 - 0.16 * (car.drv.agg - 0.6)) - car.wetEst) * 0.1 / lag;
    if (this.pickKB(car)) return;
    if ((this.wx.wet > 0.005 || car.wetEst > 0.005) && Math.abs(this.plannedMu(car) - car.muPlan) > car.muPlan * 0.012) this.rebuildProfile(car);
  }
  // seco o mojado: cambia de «memoria» (trazada y compromiso por curva) cuando cree que ha cambiado la pista
  pickKB(car) {
    const wet = car.kb !== car.brain, est = car.wetEst || 0;
    if (wet ? est > 0.18 : est < 0.3) return false;
    car.kb = wet ? car.brain : ensureWet(car.brain, car.drv, this.rng);
    this.rebuildLine(car);
    return true;
  }
  // agarre que espera fuera de la trazada respecto a sobre ella (ve que hay más agua; se queda algo corto)
  offWet(car, dev) {
    const W = this.wx; if (W.wet - W.line < 0.02) return 1;
    const off = Math.min(1, Math.max(0, (Math.abs(dev) - 1.8) / 3)); if (off <= 0) return 1;
    const est = car.wetEst || 0;
    return wetGrip(car.tyre.c, est + (W.wet - W.line) * off * 0.95) / wetGrip(car.tyre.c, est);
  }
  // la otra memoria (para lo poco que pasa de una a otra)
  otherKB(car) { return car.kb === car.brain ? car.brain.wet : car.brain; }
  // ¿cambiar de neumático por el agua? null = no; 'I' / 'W' / 'slick'
  wxTyre(car) {
    const W = this.wx, c = car.tyre.c, wet = COMPOUNDS[c].wet;
    // cada piloto (y cada carrera) apuesta distinto: unos paran a la primera gota, otros aguantan con lisos
    // (y cada equipo tiene su tendencia: unos muro arriesgan siempre, otros van a lo seguro)
    if (car.wxBias == null) car.wxBias = gauss(this.rng) * 0.11 + (((car.team.id || '').charCodeAt(1) % 5) - 2) * 0.04;
    // y cada muro lee el radar a su manera: cuánto pesa lo que viene (más lluvia o que pare) frente a lo que hay ya
    if (car.wxRead == null) car.wxRead = 0.1 + 0.5 * this.rng();
    const est = car.wetEst + (W.target - W.rain) * car.wxRead;
    // (acotado: con un sesgo grande el umbral salía negativo y en seco pedía intermedios tras la vuelta de salida)
    const brave = Math.max(-1.2, Math.min(1.2, car.drv.agg - 0.7 + car.wxBias / 0.1));
    // a gomas de agua: con poca agua la decisión es dudosa y los umbrales se separan más (unos paran a la primera, otros
    // aguantan con lisos si creen que para); antes casi todos entraban en la misma vuelta
    const easing = W.target < W.rain - 0.05 ? 0.08 * Math.max(0, brave) : 0;
    if (!wet && est > Math.max(0.12, Math.min(0.5, 0.26 + 0.17 * brave + easing))) return est > 0.85 ? 'W' : 'I';
    // de intermedio a lluvia (y vuelta) cuesta una parada: solo si queda carrera para amortizarla, y muchos aguantan
    const left = this.session.id === 'RACE' ? this.raceLaps - car.lap : 99;
    if (c === 'I' && est > 0.9 + 0.1 * brave && left > 6) return 'W';
    if (c === 'W' && est < 0.6 - 0.08 * brave && left > 3) return 'I';
    if (wet && est < 0.15 + 0.07 * brave && W.target < 0.1) return 'slick';
    return null;
  }
}
