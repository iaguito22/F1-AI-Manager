// Tiempo: lluvia, agua en pista, lo que el piloto cree que hay y cuándo cambiar de gomas.
import { COMPOUNDS } from '../teams.js';
import { gauss, ensureWet } from '../brain.js';
import { waterLoss, pitCost } from './goma.js';
import { DT, SESSIONS, wetGrip, CROSS } from './const.js';
import { RUBBER } from '../physics/tyres.js';
import { zonasChaparron, guionChaparron } from './chaparron.js';
import { LANES, newTrackState, weatherSlice, summarize, waterAt } from '../physics/trackstate.js';

// aire y asfalto (°C) de cada circuito a su hora
const CLIMA = { cascade: [13, 21], gp: [25, 38], urban: [27, 41], night: [23, 26], mount: [18, 27], forest: [14, 19], coast: [30, 47], neon: [29, 34], duna: [19, 29] };

export class Weather {
  // ---------------------------------------------------------------- tiempo: lluvia y agua en pista
  // mode: 'dry' | 'mixed' | 'wet' | 'random'. Guion de la sesión: momentos en que cambia la intensidad de la lluvia.
  initWeather(id) {
    const r = this.rng, mode = this.weatherMode || 'random';
    const dur = id === 'RACE' ? this.raceLaps * (this.T.meta?.lapK ? 82 : 95) : SESSIONS[id].dur;
    let kind = mode;
    if (mode === 'random') { const x = r(), dry = this.T.meta?.autumn ? 0.6 : this.T.meta?.neon ? 0.55 : this.T.meta?.coast ? 0.9 : 0.82; kind = x < dry ? 'dry' : x < dry + (1 - dry) * 0.72 ? 'mixed' : 'wet'; }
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
    // Bahía Neón: chaparrón corto e intenso sobre una parte de la ciudad (sim/chaparron.js)
    this.zonas = this.T.meta?.neon ? zonasChaparron(this.T, r, kind) : null;
    if (this.zonas && kind === 'mixed') ev.splice(0, ev.length, ...guionChaparron(r, dur));
    const w0 = kind === 'wet' ? Math.min(1, ev[0].rain * 1.1) : 0;
    // temperatura del aire y del asfalto: la del sitio y la hora, algo distinta cada sesión; al llover baja
    const base = CLIMA[this.T.meta?.id] || [24, 36], dT = (r() - 0.5) * 8;
    this.wx = { kind, ev, next: 1, rain: ev[0].rain, target: ev[0].rain, wet: w0, line: w0, noDRS: w0 > 0.3,
      air: base[0] + dT * 0.5 - 5 * w0, road: base[1] + dT * 1.3 - 14 * w0, air0: base[0] + dT * 0.5, road0: base[1] + dT * 1.3 };
    this.pudSess = null;
    const g = this.track ||= newTrackState(this.T);
    if (w0 > 0.05) for (let k = 0; k < g.rub.length; k++) { g.rub[k] *= 0.55; g.marb[k] = 0; }
    for (let k = 0; k < g.marb.length; k++) g.marb[k] *= 0.25;      // barren la pista entre sesiones
    for (let c = 0; c < g.n; c++) { const s = (c + 0.5) * g.step, w = Math.min(1, w0 * this.puddle(s) * this.rainCell(s)); for (let l = 0; l < LANES; l++) g.wat[c * LANES + l] = w; g.lineWat[c] = w; }
    summarize(g); this.wx.wet = g.meanOff; this.wx.line = g.meanLine; this.watN = 0;
    this.initWind(id);
  }

  updateWeather() {
    const W = this.wx, g = this.track;
    while (W.next < W.ev.length && this.t >= W.ev[W.next].t) {
      const prev = W.target; W.target = W.ev[W.next++].rain;
      this.emit({ type: 'weather', what: W.target > prev + 0.05 ? (prev < 0.05 ? 'rainStart' : 'rainMore') : W.target < 0.05 ? 'rainStop' : 'rainLess' });
    }
    W.rain += (W.target - W.rain) * DT / 45;
    const cloud = Math.min(1, W.rain * 2 + W.wet);
    W.road += (W.road0 - 14 * cloud - W.road) * DT / 260; W.air += (W.air0 - 5 * cloud - W.air) * DT / 500;
    // agua: llueve por tramos; se seca despacio y donde pisan los coches antes (la barren al pasar: ver tyreEnv)
    if (W.rain > 0.004 || g.meanOff > 0) {
      const rFn = this._rainCellFn || (this._rainCellFn = (s) => this.rainCell(s));
      const pFn = this._puddleFn || (this._puddleFn = (s) => this.puddle(s));
      weatherSlice(this.T, g, DT, 5, W.rain, this.zonas ? this.zonas.rateAt : 1 / 420, rFn, pFn);
    }
    else if ((g.cur = (g.cur + 1) % g.n) === 0) summarize(g);
    W.wet = g.meanOff; W.line = g.meanLine;
    if (g.sand) this.updateWind();
    const nd = W.line > 0.3 || (W.noDRS && W.line > 0.2);
    if (nd !== W.noDRS) { W.noDRS = nd; this.emit({ type: 'weather', what: nd ? 'drsOff' : 'drsOn' }); }
  }
  // agua donde pisa el coche
  wetAt(car) { return this.wx && this.wx.wet > 1e-3 ? waterAt(this.T, this.track, car.s, car.d) : 0; }
  // por tramos, lo que agarra la trazada respecto a la media que calcula: ve los charcos y las zonas secas, no del todo.
  // Se rehace cada pocos segundos; la comparten su plan de velocidad y lo que pide en cada curva
  waterPlan(car) {
    const g = this.track;
    if (!car.watK || car.watK.length !== g.n) { car.watK = new Float32Array(g.n); car.watT = -9; }
    if (this.t - car.watT > 3 || this.t < car.watT || car.watC !== car.tyre.c) {
      car.watT = this.t; car.watC = car.tyre.c;
      const est = car.wetEst || 0, see = 0.55 + 0.35 * car.drv.craft, g0 = wetGrip(car.tyre.c, est);
      for (let c = 0; c < g.n; c++) car.watK[c] = wetGrip(car.tyre.c, Math.max(0, est + (g.lineWat[c] - est) * see)) / g0;
    }
    return car.watK;
  }
  // cuánta agua hay en s respecto a la media de la vuelta (1 en todos los circuitos menos el bosque): entre 0,5 y 1,8,
  // con media ~1, así que el piloto (que estima por la media) llega al núcleo del chubasco con más agarre del que hay
  rainCell(s) {
    if (this.zonas) return this.zonas.rainAt(s);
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
    // lo que hay en la trazada (fuera de ella lo ve: ver offLineK)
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
    const race = this.session.id === 'RACE', left = race ? this.raceLaps - car.lap : 99;
    // Con la trazada ya inundada no basta que el radar anuncie una tregua.
    const flooded = race && !wet && car.wetEst >= 0.38 && W.line >= 0.38;
    const forecast = (W.target - W.rain) * car.wxRead;
    const est = car.wetEst + (flooded ? Math.max(0, forecast) : forecast);
    // Tras parar, no deshacer el cambio por una oscilación cerca del cruce.
    if (race && car.stops && car.tyre.age <= 1 && !flooded && !(wet && W.line < 0.07 && W.target < 0.1)) return null;
    // (acotado: con un sesgo grande el umbral salía negativo y en seco pedía intermedios tras la vuelta de salida)
    const brave = Math.max(-1.2, Math.min(1.2, car.drv.agg - 0.7 + car.wxBias / 0.1));
    // a gomas de agua: con poca agua la decisión es dudosa y los umbrales se separan más (unos paran a la primera, otros
    // aguantan con lisos si creen que para); antes casi todos entraban en la misma vuelta
    const easing = W.target < W.rain - 0.05 ? 0.08 * Math.max(0, brave) : 0;
    // (una parada son más de treinta segundos: con la bandera cerca solo si de verdad se recuperan)
    const pays = (loss) => !race || loss * left > pitCost(this.T);
    if (!wet && (flooded || est > Math.max(0.12, Math.min(0.5, 0.26 + 0.17 * brave + easing))) && pays(waterLoss(c, Math.max(est, Math.min(0.9, W.target * 0.8))))) return est > 0.85 ? 'W' : 'I';
    // de intermedio a lluvia (y vuelta) cuesta una parada: solo si queda carrera para amortizarla, y muchos aguantan
    if (c === 'I' && est > 0.9 + 0.1 * brave && left > 6) return 'W';
    if (c === 'W' && est < 0.6 - 0.08 * brave && left > 3 && (!race || W.line >= CROSS || W.target >= 0.1)) return 'I';
    // a lisos: en el cruce, antes o después según lo valiente. Con la goma de agua cocida o acabada ya no se espera
    const cooked = Math.max(0, Math.min(1, car.tyre.temp * 68 + 30 - RUBBER[c].cook + 8) / 16) + Math.max(0, car.tyre.wear - 0.5);
    if (wet && est < CROSS + 0.05 * brave + 0.03 * cooked && W.target < 0.1 && pays(waterLoss(c, est * 0.4) + 1)) return 'slick';
    return null;
  }
}
