// El realizador de la carrera. No elige coches: elige historias, y luego planifica los planos que la cuentan.
//   duelo (se cuece, ataca, en paralelo, resuelto) · remontada · problemas · parada y salida de boxes · apuesta con otra goma ·
//   incidente · coche de seguridad y relanzamiento · salida · últimas vueltas y meta · respiro (el líder, quien no ha salido, el circuito)
// Reglas: el plano de una frenada se corta ANTES de que lleguen; en paralelo nunca se corta a bordo ni se abandona; a un plano se le
// da un mínimo de tiempo y no se repite; entre dos cortes nunca pasan menos de 2,6 s (por la preferencia de duración), salvo por un accidente.
import { SHOW } from './signals.js';
import { camPrefs, minShot } from './prefs.js';

export const posW = (p) => (p === 1 ? 1 : p <= 3 ? 0.85 : p <= 6 ? 0.7 : p <= 10 ? 0.55 : p <= 15 ? 0.35 : 0.24);
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const BOARD = new Set(['cockpit', 'tcam', 'nose', 'rear']);
const RANK = { S: 2, M: 1, H: 0, I: 1, W: 1 };
//            mínimo, normal y máximo de cada plano (s reales)
const LEN = { track: [4, 7.5, 14], kerb: [3.2, 4.4, 6], tcam: [4.5, 6.5, 9], rear: [4, 5.5, 8], cockpit: [3.5, 5, 7], nose: [3, 4.5, 6], heli: [4.5, 7.5, 12], aerial: [4.5, 7, 11], wide: [5, 7, 9], chase: [3.6, 5, 7] };

export class RaceStories {
  constructor(d) { this.d = d; this.sim = d.sim; this.T = d.T; this.reset(); this.brakes = this.findBrakes(); }
  // edad del plano para el ritmo: la preferencia de duración la estira o la encoge
  get age() { return this.d.rig.age / camPrefs.hold; }
  // acaba de haber un adelantamiento en pantalla: se ve cómo queda antes de ir a otra cosa
  get justPassed() { const P = this.d.passed, f = this.d.focus; return !!P && (P.a === f || P.b === f) && this.d.clock - P.at < 2.2 * camPrefs.hold; }
  reset() { this.story = null; this.gaps = new Map(); this.air = new Float32Array(this.sim.cars.length); this.told = new Map(); this.hist = []; this.t0 = 0; this.stage = 0; this.sess = null; this.acc = 0; this.wasPit = []; this.outT = []; this.boxT = []; this.pitAir = 0; this.hurtAir = []; this.jit = 1; }
  // frenadas fuertes: curva con una recta decente delante
  findBrakes() {
    const T = this.T, C = T.corners, out = [];
    C.forEach((c, i) => { const p = C[(i - 1 + C.length) % C.length], run = T.ahead(p.sOut ?? p.apex, c.sIn); if (run > 170 && run < T.L * 0.6) out.push({ s: T.wrap(c.sIn - 25), run, c }); });
    return out;
  }
  // siguiente frenada: { s, segundos que faltan }
  nextBrake(car) { let best = null, m = 1e9; for (const b of this.brakes) { const a = this.T.ahead(car.s, b.s); if (a < m) { m = a; best = b; } } return best ? { ...best, m, t: m / Math.max(25, car.v) } : { m: 1e9, t: 1e9 }; }
  pace(c) { const L = c.laps?.slice(-2).filter((x) => x > 0) || []; return L.length ? L.reduce((a, b) => a + b) / L.length : null; }
  mine(c) { return window.__app?.manager?.cars?.includes(c) ? 3.5 : 0; }
  running(c) { return !c.out && !c.retired && !c.finished && c.state === 'track'; }

  // ---------------------------------------------------------------- qué está pasando
  list() {
    const { sim, T, d } = this, now = sim.t, out = [], fresh = new Set();
    const left = sim.raceLaps - (sim.raceOrder?.[0]?.lap ?? 0);
    for (const c of sim.cars) {
      if (!this.running(c)) continue;
      const ah = !c.inPit && sim.carAheadOnTrack(c);
      if (ah && this.running(ah) && !ah.inPit) {
        const rel = T.ahead(c.s, ah.s), gap = rel / Math.max(20, c.v), same = Math.round((ah.dist - c.dist - rel) / T.L) === 0;
        if (same && gap < 3) {
          const key = c.i * 32 + ah.i, g = this.gaps.get(key) || { g: gap, r: 0, t: now, born: now }; fresh.add(key);
          // ritmo al que se cierra (s por s), muy suavizado: en las curvas la distancia respira
          const dt = now - g.t; if (dt > 0) { const k = Math.min(1, dt / 9); g.r += ((g.g - gap) / dt - g.r) * k; g.g = gap; g.t = now; } this.gaps.set(key, g);
          if (gap < 1.7) {
            const pa = this.pace(c), pb = this.pace(ah), dp = pa && pb ? clamp(pb - pa, -1.5, 1.5) : 0, w = posW(ah.pos);
            let v = (3 + 9 * (1 - gap / 1.7)) * (0.3 + w) + 3 * dp * (0.4 + w) + 1.6 * ((RANK[c.tyre.c] ?? 1) - (RANK[ah.tyre.c] ?? 1)) + clamp((ah.tyre.age - c.tyre.age) / 10, -1, 1.5) + clamp(g.r * 60, -2, 3) + (c.drs ? 1.5 : 0) + (rel < 9 ? 5 * (0.4 + w) : 0) + (c.mode === 'attack' ? 1.2 : 0);
            if (left <= 3) v *= 1.25; if (dp < -0.7) v *= 0.6; if (sim.flag !== 'GREEN') v *= 0.25; if (now - g.born < 2) v *= 0.5;
            out.push({ kind: 'duel', id: 'd' + Math.min(c.i, ah.i) + '-' + Math.max(c.i, ah.i), a: c, b: ah, v: v + this.mine(c) + this.mine(ah), gap, rel, dp });
          } else if (g.r > 0.012 && ah.pos <= 8 && sim.flag === 'GREEN') out.push({ kind: 'hunt', id: 'h' + c.i, a: c, b: ah, v: 4 + 4 * posW(ah.pos) + Math.min(3, g.r * 60) + this.mine(c), gap, rel });
        }
      }
      const gain = (c.gridPos || c.pos) - c.pos;
      if (gain >= 5 && c.lap >= 1 && !c.inPit) out.push({ kind: 'climb', id: 'c' + c.i, a: c, v: 2.5 + gain * 0.45 + 3 * posW(c.pos) + this.mine(c), gain });
      const P = c.parts || {}, hurt = Math.max(P.fw || 0, P.rw || 0, P.susp || 0) >= 0.5 || c.w?.some((w) => w.puncture);
      const long = c.inPit ? now - (this.boxT[c.i] ?? now) : 0;       // (parado esperando turno o reparando: a los pocos segundos ya no hay nada que ver)
      if (hurt) out.push({ kind: 'trouble', id: 't' + c.i, a: c, v: (6 + 5 * posW(c.pos)) * (sim.flag === 'GREEN' ? 1 : 0.5) + this.mine(c) - Math.max(0, (this.hurtAir[c.i] || 0) - 9) * 0.4 - Math.max(0, long - 4) * 2.5 - (c.inPit ? Math.max(0, this.pitAir - 14) * 0.35 : 0) });
      if (c.inPit) {
        const near = sim.cars.find((o) => o !== c && this.running(o) && Math.abs(o.pos - c.pos) <= 2 && (o.inPit || o.stops !== c.stops)), exit = c.pitPhase === 'out';
        out.push({ kind: 'pit', id: 'p' + c.i + '-' + c.stops, a: c, b: near, v: 2.5 + 6 * posW(c.pos) + (near ? 2 : 0) + (exit ? -2 : 0) + this.mine(c) - Math.max(0, long - 4) * 2.5 - Math.max(0, this.pitAir - 14) * 0.35, phase: c.pitPhase });
      } else if (now - (this.outT[c.i] ?? -1e9) < 9) out.push({ kind: 'rejoin', id: 'p' + c.i, a: c, v: 5 + 4 * posW(c.pos) + this.mine(c) });
      const gb = d.gamble().get(c); if (gb) out.push({ kind: 'gamble', id: 'g' + c.i, a: c, v: gb * 0.8 + this.mine(c) });
      if (c.pos === 1) { const toLine = (sim.raceLaps - 1 - c.lap) * T.L + T.ahead(c.s, 0); out.push({ kind: 'leader', id: 'lead', a: c, v: 3 + (left <= 1 ? 6 : 0) + (toLine < 900 ? 40 : 0), finish: toLine < 900 }); }
      out.push({ kind: 'calm', id: 'r' + c.i, a: c, v: 1.6 - Math.min(1.6, this.air[c.i] * 0.03) + 0.7 * posW(c.pos) + this.mine(c) * 0.5 });
    }
    // coche de seguridad: sale, recoge al líder, agrupa a todos; y el relanzamiento, que se ve entero
    const sc = sim.sc, L0 = sc || now - sim.restartT < 9 ? sim.scLeader?.() : null;
    if (L0 && (sc ? sc.off || sc.phase === 'entra' && T.ahead(L0.s, 0) < 900 : true)) out.push({ kind: 'restart', id: 'sc' + Math.round((sc?.t0 ?? this.scT) || 0), a: L0, b: sim.raceOrder[1], v: 30 });
    else if (L0 && sc.phase !== 'espera') { const gap = T.ahead(L0.s, sc.s); out.push({ kind: 'safety', id: 'sf' + Math.round(sc.t0), a: L0, v: gap < 160 ? (now - (this.scMet ??= now) < 16 ? 15 : 7) : 3 }); }
    // acaba de salir: un plano para él solo
    if (L0 && sc?.phase === 'pista' && now - (this.scOut ??= now) < 9 && !d.lockFocus) out.push({ kind: 'safety', id: 'so' + Math.round(sc.t0), a: L0, v: 17, out: true });
    if (!sc) this.scOut = undefined;
    if (sc) this.scT = sc.t0; else this.scMet = undefined;
    for (const k of this.gaps.keys()) if (!fresh.has(k)) this.gaps.delete(k);
    for (const e of d.events) if (now < e.until && e.w >= 6 && !e.pit) out.push({ kind: 'incident', id: 'i' + e.car.i + '-' + Math.round(e.until), a: e.car, v: e.w + (e.big ? 6 : 0) + 3 * posW(e.car.pos) + this.mine(e.car), big: e.big });
    // llegadas: los tres primeros y, si nada mejor, los que van entrando
    for (const c of sim.cars) if (c.finished && now - c.finishT < (c.finishPos === 1 ? 6 : 3)) out.push({ kind: 'flag', id: 'f' + c.i, a: c, v: c.finishPos === 1 ? 45 : c.finishPos <= 3 ? 26 : 4 });
    else if (!c.finished && this.running(c) && !c.inPit && sim.session.phase === 'flag') { const tl = T.ahead(c.s, 0); if (tl < 335 && (tl > 130 || this.story?.id === 'f' + c.i)) out.push({ kind: 'line', id: 'f' + c.i, a: c, v: 8 + 16 * posW(c.pos) }); }
    // lo ya contado pierde interés un rato (mismo tren de coches una y otra vez)
    for (const s of out) { const t = this.told.get(s.id); if (t != null && s !== this.story && this.story?.id !== s.id && !['flag', 'line', 'incident'].includes(s.kind)) s.v -= Math.max(0, 5 - (now - t) / 14) * (s.kind === 'duel' ? 0.6 : 1); }
    if (d.lockFocus) return out.filter((s) => s.a === d.focus || s.b === d.focus);
    return out.sort((x, y) => y.v - x.v);
  }

  // en qué punto está un duelo
  phase(S) {
    if (!S.b || S.kind !== 'duel') return 'calm';
    const r = Math.abs(this.T.rel(S.a.s, S.b.s)); if (r < 7.5) return 'side';
    const br = this.nextBrake(S.a); if (S.gap < 0.9 && br.t < 3.8) return 'attack'; return S.gap < 0.9 ? 'close' : 'brew';
  }
  critical() { const S = this.story; if (!S) return false; if (S.kind === 'flag' || S.kind === 'line' || S.finish || S.kind === 'restart') return true; const p = this.phase(S); return p === 'side' || p === 'attack'; }
  // ¿es mal momento para meter la repetición de m?
  busy(m) { const S = this.story; if (!S || S.a === m?.car || S.b === m?.car) return this.critical() && S?.kind !== 'duel'; return this.critical() || S.v > 13; }

  // ---------------------------------------------------------------- decidir
  update(dt) {
    const d = this.d, sim = this.sim, ss = sim.session, now = sim.t;
    if (this.sess !== ss) { this.reset(); this.sess = ss; }
    if (d.focus) this.air[d.focus.i] += dt; for (let i = 0; i < this.air.length; i++) this.air[i] *= 1 - dt / 240;
    // cuando paran todos a la vez, la pista también existe: el tiempo seguido en boxes cansa y se olvida en un minuto
    this.pitAir = d.focus?.inPit ? this.pitAir + dt : Math.max(0, this.pitAir - dt * 0.5);
    // un alerón roto es noticia unos segundos, no una vuelta entera; al cabo de un rato vuelve a serlo
    for (const c of sim.cars) { const h = this.hurtAir[c.i] || 0; this.hurtAir[c.i] = this.story?.kind === 'trouble' && this.story.a === c ? h + dt : Math.max(0, h - dt * 0.12); }
    for (const c of sim.cars) { if (c.inPit && c.pitPhase === 'stop') this.boxT[c.i] ??= now; else this.boxT[c.i] = undefined; if (this.wasPit[c.i] && !c.inPit) this.outT[c.i] = now; this.wasPit[c.i] = !!c.inPit; }
    this.acc += dt; if (this.acc < 0.2) return; this.acc = 0;
    if (ss.phase === 'grid' || ss.phase === 'lights') { if (!d.lockFocus) this.grid(ss.phase); return; }
    const launch = now - (sim.raceStart ?? now);
    if (launch < 21 && !d.lockFocus && ss.phase === 'green') { if (this.opening(launch)) return; }

    const L = this.list(); if (!L.length) return;
    let S = this.story && L.find((x) => x.id === this.story.id); const held = d.clock - this.t0, top = L[0];
    // el duelo cambia de pareja sin dejar de ser la misma pelea (uno se mete en medio, o el tren sigue)
    if (!S && this.story?.kind === 'duel') S = L.find((x) => x.kind === 'duel' && [x.a, x.b].some((c) => c === this.story.a || c === this.story.b) && x.v > 4);
    let go = !S;
    if (go && this.story && (this.age < 2.6 || this.justPassed) && !d.focus.out && top.v < 26) return;      // la historia se ha acabado de golpe: no por eso se corta a los medio segundo
    if (S && top.id !== S.id) {
      const crit = this.criticalOf(S), inc = top.kind === 'incident' && top.big && S.kind !== 'incident', end = top.kind === 'flag' || top.finish || (top.kind === 'line' && top.v > 18) || top.kind === 'restart';
      const tired = Math.max(0, held - (S.kind === 'duel' ? 55 : S.kind === 'calm' ? 14 : S.kind === 'pit' ? 12 : 26)) / 8;
      if (inc || end) go = !(S.kind === 'flag' && S.v > top.v); else if (!crit) go = top.v > S.v - tired + (held < 8 ? 6 : held < 20 ? 3 : 1.2);
      if (go && !inc && !(top.kind === 'flag' && top.v >= 45) && (this.age < 2.6 || this.justPassed && !end)) go = false;
    }
    if (go) {
      if (this.story) this.told.set(this.story.id, now);
      // cruza la meta el mismo coche que ya se estaba viendo llegar: el plano sigue
      if (d.wantLine && top.a === d.focus && (top.kind === 'flag' || top.kind === 'line')) { this.story = top; this.t0 = d.clock; return; }
      S = top; this.story = S; this.t0 = d.clock; this.stage = 0; this.beat(S, true); d.storyChanged(S); return;
    }
    if (S) { const id = this.story.id; this.story = S; if (S.id !== id) { this.stage = 1; d.storyChanged(S); } this.beat(S, false); }
  }
  // ritmo de tele (ui.js): a qué velocidad merece verse lo que se está contando; null = sin opinión
  tempo() {
    const S = this.story; if (!S || !this.d.auto) return null;
    if (['incident', 'flag', 'line', 'rejoin', 'restart'].includes(S.kind) || S.finish || this.critical()) return 1;
    if (this.sim.flag === 'SC') return this.sim.t - (this.sim.sc?.t0 ?? 0) < 25 || S.kind === 'safety' && S.v > 10 ? 1 : 4;
    if (S.kind === 'pit') return S.phase === 'stop' ? 1 : 2;
    if (S.kind === 'duel') return S.gap < 0.6 || S.v > 11 ? 1 : 2;
    return S.kind === 'hunt' || S.kind === 'trouble' ? 2 : null;
  }
  criticalOf(S) { const was = this.story; this.story = S; const c = this.critical(); this.story = was; return c; }

  // parrilla: vista general, unos cuantos planos de coches y, con los semáforos, toda la parrilla de frente
  grid(phase) {
    const d = this.d, O = this.sim.raceOrder || this.sim.cars, own = d.mine()[0], n = this.gridN || 0, age = d.rig.age;
    if (phase === 'lights') { if (d.reason !== 'lights') this.shoot('track', O[0], 'lights'); return; }
    if (d.reason !== 'grid') { this.gridN = 1; this.shoot('heli', O[0], 'grid'); return; }
    if (age < (d.type === 'heli' ? 5 : 4)) return;
    this.gridN = n + 1; const car = n % 3 === 1 ? O[0] : n % 3 === 2 && own ? own : O[1 + Math.floor(Math.random() * 9)] || O[0];
    this.shoot(['heli', 'chase', 'nose', 'cockpit', 'rear', 'tcam'][n % 6], car, 'grid');
  }

  // salida: parrilla desde el aire, a bordo del que parte primero (o de quien remonta), primera curva desde fuera
  opening(t) {
    const d = this.d, sim = this.sim, lead = sim.raceOrder?.[0]; if (!lead) return false;
    if (d.events.some((e) => e.big && sim.t < e.until && e.car !== d.focus)) return false;
    const br = this.nextBrake(lead), step = this.open?.sess === this.sess ? this.open : (this.open = { sess: this.sess, n: 0 });
    if (d.reason === 'lights' && (t < 1.7 || t < 4 && this.T.rel(9, lead.s) < 0)) return true;                      // arrancan hacia la cámara y la rodean
    if (t < 5.4 || step.n === 0 && d.type === 'heli' && d.reason === 'start' && this.age < 2.6) { if (d.type !== 'heli' || d.reason !== 'start') this.shoot('heli', lead, 'start'); return true; }
    if (step.n === 0) { step.n = 1; const mid = sim.raceOrder[4 + Math.floor(Math.random() * 5)] || lead; if (br.t > 5) this.shoot('tcam', this.d.mine()[0] || mid, 'start'); return true; }
    if (step.n === 1 && (br.t < 2.8 || t > 11)) { step.n = 2; this.shoot('track', lead, 'start', { s: br.s }); return true; }
    if (step.n === 2 && d.rig.age > 5.5) { step.n = 3; const pack = sim.raceOrder[7] || lead; this.shoot(Math.random() < 0.5 ? 'aerial' : 'tcam', pack, 'start'); return true; }
    if (step.n === 3 && d.rig.age > 6) { step.n = 4; return false; }
    return step.n < 4;
  }

  // ---------------------------------------------------------------- contar la historia: siguiente plano
  beat(S, first) {
    const now = this.sim.t, d = this.d, age = this.age, L = LEN[d.type] || LEN.track, onb = BOARD.has(d.type), ph = this.phase(S);
    // la trasera sin nadie detrás no cuenta nada
    if (!first && d.type === 'rear' && age > 2.6 && !d.chaser(d.focus, 44)) return this.next(S, ph);
    if (!first && d.focus !== S.a && d.focus !== S.b && (age > 2.4 || d.focus.out)) return this.next(S, ph);
    if (first) return this.next(S, ph);
    if (age < 2.6) return;
    if (S.kind === 'duel') {
      if (this.justPassed) return;
      // con la frenada encima ya no se sale del coche: el corte llegaría a mitad de la maniobra
      const late = this.nextBrake(S.a).t < 1.3 || Math.abs(this.T.rel(S.a.s, S.b.s)) < 5;
      if (ph === 'side') { if (onb && !late) return this.next(S, ph); if (age < 14) return; }
      // se acerca la frenada: fuera del coche ya, con la cámara esperándoles
      if (ph === 'attack' && onb && !late) return this.next(S, ph);
      if (ph === 'attack' && age < L[2]) return;
    }
    // últimos metros: un solo plano con el ganador y, a 340 m, la cámara de la línea
    if (this.sprint(S)) { if (d.reason !== 'sprint') this.next(S, ph); return; }
    if ((S.kind === 'leader' && S.finish || S.kind === 'line') && !d.wantLine) return this.next(S, ph);
    if (S.kind === 'flag' || S.kind === 'safety' && S.out) return;
    // relanzamiento: el grupo entero de frente; al tirar el líder, a bordo de quien le persigue; y la primera frenada desde fuera
    if (S.kind === 'restart') { const br = this.nextBrake(S.a), go = !this.sim.sc || this.sim.sc.launched; if (this.stage < 2 ? go && age > 2.4 : this.stage === 2 ? br.t < 2.8 && age > 2.4 : age > 6) this.next(S, ph); return; }
    if (S.kind === 'pit' && S.phase !== this.pitPhase) { this.pitPhase = S.phase; if (age > 2.4 && (S.phase === 'stop' || S.phase === 'out')) return this.next(S, ph); }
    if (S.kind === 'pit' && S.phase === 'stop' && now - (this.boxT[S.a.i] ?? now) < 7) return;
    if (d.focus.mistake?.type === 'spin' && onb && age > 1.6) return this.next(S, ph);
    if (age < L[0]) return;
    const tense = S.kind === 'duel' ? clamp(S.v / 16, 0, 1) : 0.2, want = L[1] * (1.25 - 0.45 * tense) * this.jit;
    if (age > want) this.next(S, ph);
  }
  sprint(S) { if (S.kind !== 'leader' || !S.finish) return false; const m = this.T.ahead(S.a.s, 0); return m > (this.d.reason === 'sprint' ? 410 : 620); }
  // elige entre los planos posibles según el peso y lo que se acaba de ver
  pick(W) {
    const h = this.hist, last = h[h.length - 1], prev = h[h.length - 2], boards = h.slice(-2).filter((x) => BOARD.has(x)).length;
    let sum = 0; const L = [];
    for (const [k, w0] of Object.entries(W)) { let w = w0 * (k === 'heli' ? .05 : k === 'tcam' ? 2 : k === 'track' ? 1.65 : 1); if (this.noTower && (k === 'track' || k === 'kerb') || this.noKerb && k === 'kerb') continue; if (k === last) w *= k === 'track' ? 0.45 : 0.04; else if (k === prev) w *= 0.45; if (BOARD.has(k) && boards === 2) w *= 0.15; if (w > 0) { L.push([k, w]); sum += w; } }
    let r = Math.random() * sum; for (const [k, w] of L) if ((r -= w) <= 0) return k; return L[0]?.[0] || (this.noTower ? 'tcam' : 'track');
  }
  next(S, ph) {
    const d = this.d, a = S.a, b = S.b, br = this.nextBrake(a), aim = br.t < 5 ? { s: br.s } : null, behind = !!d.chaser(a, 24) && !(this.sim.wx?.wet > 0.3);
    switch (S.kind) {
      case 'duel': {
        const tail = S.rel < 24 && !(this.sim.wx?.wet > 0.3) && d.chaser(b, 26), far = S.rel > 48;
        if (ph === 'side') return this.shoot(this.pick({ track: 4, heli: 3, aerial: 2 }), a, 'battle', aim);
        if (ph === 'attack') return this.shoot(this.pick({ track: 6, kerb: 1.5, heli: 1.8, aerial: 1 }), Math.random() < 0.5 ? a : b, 'battle', aim);
        if (far) return this.shoot(this.pick({ track: 4, aerial: 1.4, tcam: 1.4, kerb: 1.3, heli: 1 }), Math.random() < 0.5 ? a : b, 'battle', aim);
        if (br.t > 4) { const t = this.pick(ph === 'close' ? { tcam: 4, rear: tail ? 3.4 : 0, heli: 2.2, chase: 0.6, cockpit: 0.6, nose: 0.6, track: 1.5 } : { tcam: 2.6, rear: tail ? 1.4 : 0, aerial: 1.5, track: 2.8, heli: 1.6 }); return this.shoot(t, t === 'rear' ? b : a, 'battle', aim); }
        { const t = this.pick({ track: 4.5, kerb: 1.3, aerial: 1.6, heli: 1.4, tcam: 1 }); return this.shoot(t, BOARD.has(t) ? a : Math.random() < 0.6 ? a : b, 'battle', aim); }
      }
      case 'hunt': return this.shoot(this.pick({ track: 3, tcam: 2.6, aerial: 2.4, heli: 1.4, kerb: 0.8 }), a, 'chase', aim);
      case 'climb': return this.shoot(this.pick({ tcam: 3, track: 3, heli: 1.8, cockpit: 0.8, kerb: 1, aerial: 1 }), a, 'fast', aim);
      case 'trouble': return this.shoot(this.pick({ track: 3, heli: 3, chase: 2.4, tcam: 1 }), a, 'mistake');
      case 'incident': return this.shoot(this.pick({ track: 4, tcam: 1, heli: 3 }), a, 'crash');
      case 'pit': this.pitPhase = S.phase; return this.shoot(S.phase === 'stop' ? 'track' : S.phase === 'out' ? this.pick({ tcam: 3, track: 2, heli: 1.5 }) : this.pick({ track: 2, tcam: 2, heli: 1 }), a, 'pit');
      case 'safety': if (S.out) return this.shoot('track', a, 'scOut'); return this.shoot(this.pick({ tcam: 3, heli: 2.4, aerial: 2.6, track: 2 }), a, 'sc');
      case 'restart': { const k = this.stage; if (k === 0) { this.shoot('heli', a, 'restart'); d.pack = true; return; } if (k === 1) return this.shoot('tcam', b || a, 'restart'); return this.shoot(k === 2 ? 'track' : 'aerial', a, 'restart', { s: br.s }); }
      case 'rejoin': return this.shoot(this.pick({ aerial: 3, tcam: 3, track: 1.5 }), a, 'pit');
      case 'gamble': return this.shoot(this.pick({ tcam: 3, track: 3, heli: 2, kerb: 1.5 }), a, 'lap', aim);
      case 'leader': if (this.sprint(S)) return this.shoot(this.pick({ heli: 3, tcam: 2, aerial: 1 }), a, 'sprint'); if (S.finish) { d.wantLine = true; return this.shoot('track', a, 'meta', null, true); } return this.shoot(this.pick({ track: 3, tcam: 2, aerial: 2.4, heli: 1.8, kerb: 1.4, nose: 0.7, wide: 0.6, rear: behind ? 1 : 0 }), a, '', aim);
      case 'line': case 'flag': return this.shoot('track', a, 'meta', null, true);
      default: return this.shoot(this.pick({ track: 3.4, tcam: 1.8, aerial: 2, heli: 1.8, kerb: 1.6, wide: 1.1, nose: 0.6, cockpit: 0.6, rear: behind ? 0.8 : 0, chase: 0.4 }), a, '', aim);
    }
  }
  shoot(type, car, reason, aim = null, line = false) {
    const d = this.d, S = this.story, wet = this.sim.wx?.wet > 0.25;
    // con sitio entre los dos, la cámara de frente sigue al de delante: el que persigue llena el fondo del plano
    if (S?.kind === 'duel' && car === S.a && (type === 'heli' && wet || (type === 'track' || type === 'kerb') && S.rel > 18 && Math.random() < 0.7)) car = S.b;
    // el dron detrás de otro coche en mojado solo ve agua: desde arriba o a bordo
    if (type === 'heli' && wet && !car.inPit) { const o = this.sim.carAheadOnTrack(car); if (o && this.T.ahead(car.s, o.s) < 65) type = Math.random() < 0.6 ? 'aerial' : 'tcam'; }
    if (type === 'chase' && wet) type = 'tcam';
    this.jit = 0.85 + Math.random() * 0.35; this.stage++; this.hist.push(type); if (this.hist.length > 6) this.hist.shift();
    d.aim = aim; d.focus = car; d.reason = reason; d.cutTo(type, LEN[type][1], line);
  }
  // la torre (o la del piano) pierde al coche y la siguiente solo lo vería left segundos. true: ya hay otro plano puesto
  stationLost(left) {
    const d = this.d, S = this.story, onlyShort = left < minShot();
    if (d.wantLine && S?.kind === 'flag' && S.a === d.focus) { this.shoot('tcam', S.a, 'meta'); return true; }      // vuelta de honor
    // salida: la torre de la primera curva los pierde; en vez de otra torre para un segundo, el plano aéreo que tocaba
    if (d.reason === 'start' && d.type === 'track' && this.open?.n === 2 && d.rig.age > 0) { this.open.n = 3; this.shoot('tcam', this.sim.raceOrder[7] || d.focus, 'start'); return true; }
    if (!S || this.sess !== this.sim.session || d.wantLine || this.sim.session.phase !== 'green' && this.sim.session.phase !== 'flag') return false;
    if (S.kind === 'pit' || S.kind === 'restart' || S.kind === 'incident' || S.kind === 'safety' && S.out || !onlyShort && d.rig.age < 3.2 && d.type === 'track') return false;
    const t = d.type; this.noTower = onlyShort || t === 'kerb' && left < 3; this.noKerb = true; this.next(S, this.phase(S)); this.noTower = this.noKerb = false; return true;
  }
}
