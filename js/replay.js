// Repeticiones. Se graba lo que hace falta para dibujar los coches (anillo de 90 s de simulación, 40 fotos por segundo).
// Al reproducir, esos campos se ponen SOLO mientras se dibuja el fotograma y se devuelven justo después: la simulación nunca
// los ve, así que en multijugador la carrera puede seguir por debajo.
//   · Automáticas: adelantamientos, trompos, choques. Cada una se cuenta desde dos o tres ángulos con cámara lenta en el instante clave.
//   · Los mejores momentos se guardan enteros y salen en el resumen del final de la carrera.
//   · Con R (o el botón) se repite lo último del coche enfocado, y el modo foto (show/photo.js) usa esta misma grabación.
import { SHOW } from './show/signals.js';

const NUM = ['s', 'd', 'dPrev', 'vs', 'v', 'yaw', 'steer', 'slide', 'pitch', 'roll', 'lock', 'beta', 'gear', 'rpm', 'throttle', 'brake', 'a', 'alat', 'dev', 'pitT', 'stopTime', 'stint',
  'lost', 'fly', 'qx', 'qy', 'qz', 'qw', 'grind', 'dentF', 'dentB', 'dentL', 'dentR'];   // accidente (sim/crash.js)
const STEP = new Set(['gear', 'stopTime', 'stint', 'lost']);                                    // no se interpolan
const STATES = ['track', 'grid', 'garage'], PHASES = ['', 'in', 'stop', 'out', 'box'], TYRES = ['S', 'M', 'H', 'I', 'W'];
const WNUM = ['load', 'slip', 'ang', 'lock', 'susp', 'surf', 'omega', 'wear', 'grain', 'blister', 'flat'];
const F = NUM.length + 10 + WNUM.length * 4;                              // + drs, estado, boxes, fase, trompo, fuera, goma, tres piezas y las ruedas
const HZ = 40, KEEP = 90, MAXCLIPS = 14;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const SHOT = { track: 'Pista', kerb: 'A ras de piano', tcam: 'A bordo', rear: 'Cámara trasera', heli: 'Dron', aerial: 'Helicóptero', chase: 'Exterior', nose: 'Morro', cockpit: 'A bordo' };
const surname = (c) => c?.drv?.last || c?.code || '';

export class Replay {
  constructor(app, sim, dir) {
    this.app = app; this.sim = sim; this.dir = dir; this.n = sim.cars.length; this.cap = HZ * KEEP;
    this.buf = new Float32Array(this.cap * this.n * F); this.ts = new Float64Array(this.cap); this.sc = new Float32Array(this.cap * 5);      // sc: coche de seguridad (0 no está, 1 apagado, 2 con luces; s, d, v, giro)
    this.head = 0; this.count = 0; this.sess = null; this.evs = [];
    this.active = false; this.auto = true; this.pending = null; this.lastAuto = -1e9; this.rate = 1; this.userRate = 0;
    this.moments = []; this.clips = []; this.saved = null;
    const bar = this.bar = document.createElement('div'); bar.id = 'replayBar'; document.getElementById('hud').appendChild(bar);
    bar.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'live') this.stop(); else if (a === 'slow') { this.userRate = this.userRate === 0 ? 0.25 : this.userRate === 0.25 ? 1 : 0; this.drawBar(); } else if (a === 'next') this.nextSeg();
    });
    sim.on((e) => this.onEvent(e));
    const w = this.wipeEl = document.createElement('div'); w.id = 'wipe'; w.innerHTML = '<i class="a"></i><i class="b"><span><em>F1 AI</em><b></b></span></i>'; document.body.appendChild(w);
  }

  // cortinilla de TV: el cambio (fn) ocurre cuando la banda tapa la pantalla
  wipe(label, fn) {
    if (this.app.skipping || document.hidden) { fn(); return; }
    this.wiping = true; SHOW.emit('wipe', { label });
    const w = this.wipeEl; w.querySelector('b').textContent = label; w.classList.remove('go'); void w.offsetWidth; w.classList.add('go');
    setTimeout(fn, 400); setTimeout(() => { w.classList.remove('go'); this.wiping = false; }, 1000);
  }

  // ---------------------------------------------------------------- grabación
  record() {
    const sim = this.sim, ss = sim.session; if (!ss) return;
    if (ss !== this.sess) { this.sess = ss; this.count = 0; this.pending = null; this.evs = []; this.moments = []; this.clips = []; this.lastAuto = -1e9; }
    const t = sim.t; if (ss.done && this.count && t <= this.newest()) return;
    if (this.count && t - this.ts[(this.head - 1 + this.cap) % this.cap] < 1 / HZ - 1e-6) return;
    const k = this.head, B = this.buf, vis = this.dir.vis; let o = k * this.n * F;
    for (let i = 0; i < this.n; i++) {
      const c = sim.cars[i], P = c.parts;
      for (const f of NUM) B[o++] = c[f] ?? 0;
      B[o - NUM.length + 1] += vis?.[i]?.offD || 0;                        // con el salto lateral ya suavizado: a cámara lenta se veía el tirón
      B[o++] = c.drs ? 1 : 0; B[o++] = Math.max(0, STATES.indexOf(c.state)); B[o++] = c.inPit ? 1 : 0; B[o++] = Math.max(0, PHASES.indexOf(c.pitPhase || ''));
      B[o++] = c.mistake?.type === 'spin' ? 1 : 0; B[o++] = c.out || c.retired ? 1 : 0; B[o++] = Math.max(0, TYRES.indexOf(c.tyre.c)); B[o++] = P?.fw || 0; B[o++] = P?.rw || 0; B[o++] = P?.susp || 0;
      for (let w = 0; w < 4; w++) for (const f of WNUM) B[o++] = c.w?.[w]?.[f] ?? (f === 'load' ? 2500 : f === 'surf' ? -1 : 0);
    }
    const S = sim.sc; this.sc.set(S && !S.off ? [S.lights ? 2 : 1, S.s, S.d, S.v, S.yaw] : [0, 0, 0, 0, 0], k * 5);
    this.ts[k] = t; this.head = (k + 1) % this.cap; this.count = Math.min(this.cap, this.count + 1);
    for (const m of this.moments) if (!m.clip && t >= m.t1) this.keep(m);
  }
  // copia independiente de un tramo
  copy(R, t0, t1) {
    const j0 = this.find(t0, R), n = this.find(t1, R) - j0 + 1, Z = this.n * F, buf = new Float32Array(n * Z), ts = new Float64Array(n), sc = new Float32Array(n * 5);
    for (let j = 0; j < n; j++) { const k = (R.head - R.count + j0 + j + R.cap) % R.cap; buf.set(R.buf.subarray(k * Z, (k + 1) * Z), j * Z); sc.set(R.sc.subarray(k * 5, k * 5 + 5), j * 5); ts[j] = R.ts[k]; }
    return { buf, ts, sc, cap: n, head: 0, count: n, evs: R.evs.filter((e) => e.t >= t0 && e.t <= t1) };
  }
  get ring() { return { ts: this.ts, buf: this.buf, sc: this.sc, cap: this.cap, head: this.head, count: this.count, evs: this.evs }; }
  oldest(R = this.ring) { return R.count ? R.ts[(R.head - R.count + R.cap) % R.cap] : 0; }
  newest(R = this.ring) { return R.count ? R.ts[(R.head - 1 + R.cap) % R.cap] : 0; }
  // índice del último fotograma con tiempo <= t
  find(t, R = this.ring) {
    let lo = 0, hi = R.count - 1; const at = (j) => R.ts[(R.head - R.count + j + R.cap) % R.cap];
    if (hi < 0 || t <= at(0)) return 0; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (at(m) <= t) lo = m; else hi = m - 1; } return lo;
  }
  value(car, field, t, R = this.ring) { return R.buf[((R.head - R.count + this.find(t, R) + R.cap) % R.cap) * this.n * F + car.i * F + NUM.indexOf(field)]; }
  // instante en que a pasó a b, buscando hacia atrás desde t (la simulación lo anuncia hasta 2,5 s más tarde)
  crossing(a, b, t) {
    const R = this.ring, T = this.sim.T, j1 = this.find(t), sa = NUM.indexOf('s');
    for (let j = j1; j > Math.max(1, j1 - HZ * 14); j--) { const k = ((R.head - R.count + j + R.cap) % R.cap) * this.n * F; if (T.rel(R.buf[k + b.i * F + sa], R.buf[k + a.i * F + sa]) < 0) return R.ts[(R.head - R.count + j + R.cap) % R.cap]; }
    return t - 2.5;
  }

  // ---------------------------------------------------------------- qué merece la pena
  onEvent(e) {
    const sim = this.sim, race = sim.session?.id === 'RACE';
    if (!this.app.skipping && (e.type === 'debris' || e.type === 'contact' || e.type === 'barrier' || e.type === 'wheelOff')) {
      this.evs.push({ ...e, t: sim.t }); while (this.evs.length && this.evs[0].t < sim.t - KEEP) this.evs.shift();
    }
    if (this.app.skipping) return;
    const t = sim.t, up = (p) => (p === 1 ? 5 : p <= 3 ? 4 : p <= 6 ? 3 : p <= 10 ? 2 : 1), mine = (c) => (this.app.manager?.cars?.includes(c) ? 3 : 0);
    let m = null;
    if (e.type === 'start') m = { kind: 'start', car: sim.raceOrder?.[0], mid: sim.raceOrder?.[6], key: t + 3.5, t0: t - 1.5, t1: t + 11, v: 7, text: 'La salida' };
    else if (e.type === 'overtake' && race && e.how !== 'cede') {
      const key = this.crossing(e.car, e.other, t), corner = typeof e.corner === 'string' ? e.corner : '';
      const side = this.sideBySide(e.car, e.other, key);
      m = { kind: 'overtake', car: e.car, other: e.other, key, t0: key - 6, t1: Math.max(t, key + 3.5), v: up(e.pos) + Math.min(3, side) - (side < 0.2 ? 4 : 0) + (e.where === 'curva' ? 1 : 0) + mine(e.car) + mine(e.other) - (t - sim.raceStart < 25 ? 2.5 : 0) - (e.how === 'error' ? 1 : 0), text: `${surname(e.car)} pasa a ${surname(e.other)} por P${e.pos}`, sub: corner };
    } else if (e.type === 'mistake' && e.kind === 'spin') m = { kind: 'spin', car: e.car, key: t + 0.6, t0: t - 4, t1: t + 5, v: 4 + up(e.car.pos) * 0.6 + mine(e.car), text: `Trompo de ${surname(e.car)}` };
    else if (e.type === 'slideSave') m = { kind: 'save', car: e.car, key: t - 0.4, t0: t - 3.5, t1: t + 2, v: 3.8 + up(e.car.pos) * 0.6 + mine(e.car), text: `${surname(e.car)} recupera el control` };
    else if (e.type === 'retire') m = { kind: 'crash', car: e.car, key: t, t0: t - 6, t1: t + 4, v: e.why === 'accidente' ? 8 + mine(e.car) : 2, text: e.why === 'accidente' ? `Accidente de ${surname(e.car)}` : `Abandona ${surname(e.car)}` };
    else if (e.type === 'contact' && e.sev > (e.wall ? 9 : 7)) m = { kind: 'crash', car: e.car, other: e.other, key: t, t0: t - 5, t1: t + 4, v: 4 + Math.min(3, e.sev / 6) + mine(e.car), text: e.other ? `Toque entre ${surname(e.car)} y ${surname(e.other)}` : `${surname(e.car)} contra el muro` };
    else if (e.type === 'finish' && race && e.pos === 1) m = { kind: 'finish', car: e.car, key: t, t0: t - 6.5, t1: t + 4, v: 10, text: `Victoria de ${surname(e.car)}` };
    if (!m) return;
    m.at = t;
    // el mismo suceso contado dos veces (toque, trompo y abandono seguidos): se queda el que más vale
    const dup = this.moments.find((o) => Math.abs(o.key - m.key) < 5 && (o.car === m.car || o.other === m.car || (m.other && o.car === m.other)));
    if (dup) { if (dup.v >= m.v || dup.clip) { dup.t1 = Math.max(dup.t1, dup.clip ? dup.t1 : m.t1); m = null; } else this.moments.splice(this.moments.indexOf(dup), 1); }
    if (!m) return;
    this.moments.push(m);
    if (!this.auto || this.active) return;
    const need = race ? 6.5 : 5; if (m.kind === 'start' || m.kind === 'finish' || m.v < need || t - this.lastAuto < 35) return;
    if (this.pending && this.pending.m.v >= m.v) return;
    this.pending = { m, at: Math.max(m.t1 + 0.5, t + 1.5) };
  }
  sideBySide(a, b, key) { let n = 0; for (let t = key - 5; t < key + 3; t += 0.1) if (Math.abs(this.sim.T.rel(this.value(a, 's', t), this.value(b, 's', t))) < 5.5) n++; return n * 0.1; }
  // guarda aparte el trozo de anillo del momento, si está entre los mejores
  keep(m) {
    m.clip = true;
    const j0 = this.find(m.t0), j1 = this.find(m.t1), n = j1 - j0 + 1; if (n < HZ * 2) return;
    if (this.clips.length >= MAXCLIPS) { let w = 0; for (let i = 1; i < this.clips.length; i++) if (this.clips[i].v < this.clips[w].v) w = i; if (this.clips[w].v >= m.v) return; this.clips.splice(w, 1); }
    this.clips.push({ ...m, src: this.copy(this.ring, m.t0, m.t1) });
  }

  // ---------------------------------------------------------------- montaje: de un momento, varios planos
  // r0 ritmo lejos del instante clave, r1 en él
  segments(m, src, short = false) {
    const k = m.key, S = (type, a, b, r0, r1, car = m.car, other = m.other) => ({ type, car, other, t0: Math.max(m.t0, k + a), t1: Math.min(m.t1, k + b), r0, r1, key: k, m, src });
    let L;
    switch (m.kind) {
      case 'overtake': L = [S('track', -4.2, 1.6, 1, 0.7), Math.random() < 0.5 ? S('rear', -3.4, 0.35, 0.8, 0.4) : S('tcam', -3, 0.55, 0.8, 0.4), S('track', -2.0, 2.2, 0.8, 0.35)];
        // a bordo: del que ataca hacia delante, o del que se defiende mirando hacia atrás
        L[1].car = L[1].type === 'rear' ? m.other : m.car; L[1].other = L[1].type === 'rear' ? m.car : m.other;
        { const t = this.reach(m.car, m.other, k, L[1].type === 'rear' ? 4.4 : -0.5, src || this.ring); L[1].t1 = Math.min(L[1].t1, t + 0.12); L[1].t0 = Math.max(m.t0, L[1].t1 - 2.7); L[1].key = t - 0.5; if (k - t > 4) L.splice(1, 1); }
        break;
      case 'save': L = [S('track', -2.7, 2, 1, 0.5), S('tcam', -2, 1.8, 0.8, 0.45)]; break;
      case 'spin': L = [S('track', -3, 3.6, 1, 0.6), S('aerial', -1, 3.2, 0.6, 0.35), S('tcam', -1.6, 2.2, 0.7, 0.45)]; break;
      case 'crash': {
        // la cámara se queda con el que sale peor parado; a bordo, con el otro, que lo ve de cerca
        const R = src || this.ring, v = (c) => this.value(c, 'v', Math.min(k + 1.6, this.newest(R)), R), [A, B] = m.other && v(m.other) < v(m.car) ? [m.other, m.car] : [m.car, m.other];
        L = [S('track', -3.4, 2.4, 1, 0.55, A, B), S('aerial', -1.6, 2.4, 0.6, 0.28, A, B), S('tcam', -2.4, 1, 0.8, 0.4, B || A, B ? A : null)]; break;
      }
      case 'start': L = [S('heli', -3.6, 1.6, 1, 1), S('tcam', -1.2, 3.6, 1, 1, m.mid || m.car), S('track', 3, 7.5, 1, 0.8)]; break;
      case 'finish': L = [S('track', -3.9, 1.2, 1, 0.45), S('tcam', -1.5, 3, 0.8, 0.5)]; break;
      default: L = [S('track', -8, -3, 1, 1), S('heli', -4, 3, 0.7, 0.45)];
    }
    if (short) L = L.slice(0, m.kind === 'start' ? 2 : m.v >= 7 ? 2 : 1).map((x, i) => (i ? x : { ...x, r1: Math.min(x.r1, 0.5) }));
    return L.filter((x) => x.car && x.t1 - x.t0 > 0.8);
  }

  // último instante antes de k en el que a aún llevaba a b más de d metros por delante (después, b ya no cabe en el cuadro)
  reach(a, b, k, d, R) { const T = this.sim.T; for (let t = k + 0.5; t > k - 8; t -= 0.05) if (T.rel(this.value(a, 's', t, R), this.value(b, 's', t, R)) > d) return t; return k; }
  // una sola torre para todo el plano: la que ve el instante clave y lo que pasa antes y después
  tower(g) {
    const D = this.dir, R = g.src || this.ring; let best = null, top = 0;
    for (const c of D.trackCams) {
      if (c.tag === 'boxes' || !D.covers(c, this.value(g.car, 's', g.key, R))) continue;
      const edge = (dir, max) => { let t = 0; while (t < max && D.covers(c, this.value(g.car, 's', g.key + dir * (t + 0.1), R))) t += 0.1; return t; };
      const before = edge(-1, Math.min(4.2, g.key - g.t0)), after = edge(1, Math.min(3, g.t1 - g.key)); if (before < 1 || after < 0.5) continue;
      const v = Math.min(before, 3.4) + 1.5 * Math.min(after, 1.6) + (g.m.kind === 'finish' && c.tag === 'meta' ? 5 : 0) - Math.abs(this.sim.T.rel(this.value(g.car, 's', g.key, R), c.s) - 32) / 70;
      if (v > top) { top = v; best = { c, before, after }; }
    }
    if (!best) return null; g.t0 = Math.max(g.t0, g.key - best.before); g.t1 = Math.min(g.t1, g.key + best.after); return best.c;
  }

  // ---------------------------------------------------------------- reproducir
  start(m, label = 'REPETICIÓN') { if (this.active || this.wiping || this.count < 10) return false; const L = this.segments(m, null); if (!L.length) return false; this.wipe(label, () => this.begin(L, m.text)); return true; }
  replayLast(car = this.dir.focus) {
    const now = this.newest(), near = this.moments.filter((x) => (x.car === car || x.other === car) && now - x.key < 25 && x.key - x.t0 > 1 && x.t0 > this.oldest()).pop();
    if (near) return this.start({ ...near, t1: Math.min(now, near.t1) });
    return this.start({ kind: 'last', car, key: now - 3.5, t0: now - 11, t1: now, text: `Lo último de ${surname(car)}` });
  }
  // resumen de la carrera; done se llama al acabar o al saltarlo
  reel(done) {
    const best = [...this.clips].sort((a, b) => b.v - a.v).slice(0, 7).sort((a, b) => a.t0 - b.t0);
    if (this.active || this.wiping || best.length < 2) return false;
    const L = best.flatMap((m) => this.segments(m, m.src, true)); if (!L.length) return false;
    this.wipe('RESUMEN', () => { this.isReel = true; this.done = done; this.begin(L, ''); }); return true;
  }
  begin(list, text) {
    if (this.active) return; const D = this.dir;
    this.savedDir = { auto: D.auto, type: D.type, focus: D.focus, fight: D.fight, lock: D.lockFocus, want: D.wantLine, free: D.controls.enabled }; D.controls.enabled = false;
    this.active = true; this.list = list; this.i = -1; this.text = text; this.userRate = 0; D.auto = false; SHOW.now.replay = true;
    this.bar.classList.add('on'); document.body.classList.add('replay'); this.nextSeg(); SHOW.emit('replay', { on: true, reel: !!this.isReel });
  }
  nextSeg() {
    const L = this.list, was = L[this.i]; this.i++; const g = this.seg = L[this.i]; if (!g) { this.i--; this.seg = L[this.i]; this.stop(); return; }
    const go = () => { const D = this.dir; D.holdCam = g.type === 'track' && g.m.kind !== 'finish' ? this.tower(g) : null; this.t = g.t0; D.clockT = this.t; D.fight = g.other ? { a: g.car, b: g.other, key: -1, t0: 0, v: 9 } : null; D.wantLine = g.m.kind === 'finish'; D.pack = g.m.kind === 'start'; D.aim = { s: this.value(g.car, 's', g.key, g.src || this.ring) }; D.focus = g.car; D.type = g.type; D.first = true; D.trackCam = null; for (const v of D.vis) v.teleport = true; D.changed(); this.car = g.car; { const R = g.src || this.ring; if (this.app.roll) this.app.roll(R, Math.max(this.oldest(R), g.t0 - 1.6), g.t0); else this.app.fx?.fresh?.(); } this.drawBar(); SHOW.emit('cut', { type: g.type, car: g.car, replay: true }); };
    if (was && was.m !== g.m && this.isReel) this.wipe('', go); else go();
  }
  stop() { if (!this.active || this.wiping) { if (this.active) this.endSoon = true; return; } this.wipe(this.isReel ? 'FINAL' : 'EN DIRECTO', () => this.end()); }
  end() {
    if (!this.active) return; this.restore();
    const D = this.dir, S = this.savedDir; D.clockT = null; D.aim = D.holdCam = null; D.pack = false; D.fight = S.fight; D.wantLine = S.want;
    // (setFocus sin «manual»: con él se apagaba el auto y la realización no volvía tras la repetición)
    D.setFocus(S.focus, false); D.auto = S.auto; D.lockFocus = S.lock; D.type = S.type; D.controls.enabled = S.free; D.first = true; D.trackCam = null; D.shotT = 0; for (const v of D.vis) v.teleport = true; D.changed();
    this.active = false; this.endSoon = false; this.rate = 1; this.bar.classList.remove('on'); document.body.classList.remove('replay'); this.lastAuto = this.sim.t; SHOW.now.replay = false; SHOW.now.rate = 1;
    SHOW.emit('replay', { on: false }); const f = this.done; this.done = null; this.isReel = false; f?.();
  }
  drawBar() {
    const g = this.seg, c = g.car, m = g.m, n = this.isReel ? '' : `<em>${this.i + 1}/${this.list.length}</em>`;
    this.bar.innerHTML = `<span class="tag">${this.isReel ? 'Resumen' : 'Repetición'}</span><span class="who"><i style="background:${c.team.c1}"></i><span class="tx"><b>${m.text}</b><small>${[m.sub, SHOT[g.type]].filter(Boolean).join(', ')} ${n}</small></span></span>
      <span class="prog"><i></i></span><button data-a="slow">${this.userRate === 0 ? 'Ritmo automático' : this.userRate === 1 ? 'Normal' : 'Muy lento'}</button><button data-a="next">Otro ángulo</button><button data-a="live">${this.isReel ? 'Saltar' : 'Volver al directo'}</button>`;
    this.prog = this.bar.querySelector('.prog i');
  }

  // pone en los coches la foto del instante t; restore() la quita. Solo entre medias se dibuja.
  apply(t, R = this.ring) {
    const sim = this.sim, T = sim.T; if (this.saved || !R.count) return;
    this.saved = sim.cars.map((c) => { const o = { w: c.w?.map((w) => WNUM.map((f) => w[f])) }; for (const f of NUM) o[f] = c[f]; return Object.assign(o, { drs: c.drs, state: c.state, inPit: c.inPit, pitPhase: c.pitPhase, mistake: c.mistake, out: c.out, tc: c.tyre.c, parts: c.parts, retired: c.retired, finished: c.finished, parked: c.parked }); });
    const j = this.find(t, R), i0 = (R.head - R.count + j + R.cap) % R.cap, last = j + 1 >= R.count, i1 = last ? i0 : (i0 + 1) % R.cap, ta = R.ts[i0], tb = R.ts[i1], u = tb > ta ? clamp((t - ta) / (tb - ta)) : 0, B = R.buf;
    const p = i0 * 5, q = i1 * 5, C = R.sc; this.savedSC = sim.sc;
    sim.sc = C[p] ? { s: C[q] ? T.wrap(C[p + 1] + T.rel(C[p + 1], C[q + 1]) * u) : C[p + 1], d: C[q] ? C[p + 2] + (C[q + 2] - C[p + 2]) * u : C[p + 2], v: C[q] ? C[p + 3] + (C[q + 3] - C[p + 3]) * u : C[p + 3], yaw: C[q] ? C[p + 4] + (C[q + 4] - C[p + 4]) * u : C[p + 4], lights: C[p] > 1.5 } : null;
    for (let i = 0; i < this.n; i++) {
      const c = sim.cars[i]; let a = i0 * this.n * F + i * F, b = i1 * this.n * F + i * F;
      for (const f of NUM) { const A = B[a++], Z = B[b++]; c[f] = STEP.has(f) || Math.abs(Z - A) > 3 && f !== 's' && f !== 'v' && f !== 'vs' && f !== 'rpm' ? A : f === 's' ? T.wrap(A + T.rel(A, Z) * u) : A + (Z - A) * u; }
      c.drs = B[a++] > 0.5; c.state = STATES[B[a++]]; c.inPit = B[a++] > 0.5; c.pitPhase = PHASES[B[a++]] || null; c.mistake = B[a++] > 0.5 ? { type: 'spin', t: 0, slow: 1 } : null; c.out = c.state === 'garage'; c.retired = B[a++] > 0.5; c.finished = false; c.parked = false; c.tyre.c = TYRES[B[a++]] || c.tyre.c; c.parts = { fw: B[a++], rw: B[a++], susp: B[a++] };
      b += 10; if (c.w) for (let w = 0; w < 4; w++) for (const f of WNUM) { const A = B[a++], Z = B[b++]; c.w[w][f] = f === 'surf' ? A : A + (Z - A) * u; } else a += WNUM.length * 4;
    }
  }
  restore() {
    const S = this.saved; if (!S) return; this.saved = null; this.sim.sc = this.savedSC; this.savedSC = null;
    this.sim.cars.forEach((c, i) => {
      const o = S[i]; for (const f of NUM) c[f] = o[f]; o.w?.forEach((w, k) => WNUM.forEach((f, q) => (c.w[k][f] = w[q])));
      c.drs = o.drs; c.state = o.state; c.inPit = o.inPit; c.pitPhase = o.pitPhase; c.mistake = o.mistake; c.out = o.out; c.tyre.c = o.tc; c.parts = o.parts; c.retired = o.retired; c.finished = o.finished; c.parked = o.parked;
    });
  }

  // devuelve true si está reproduciendo; el bucle llama a restore() al acabar de dibujar
  update(dt) {
    const sim = this.sim;
    if (!this.active) {
      const P = this.pending;
      if (P && sim.t >= P.at) {
        // no se corta una pelea al rojo vivo para repetir otra cosa: espera hasta 12 s y, si no, se deja para el resumen
        const hot = this.dir.auto && this.dir.busy?.(P.m), ok = this.app.speed > 0 && (this.app.speed <= 2 || this.app.ui?.tv) && !this.app.skipping && !sim.session?.done && !SHOW.now.photo && !document.querySelector('.modal') && (this.app.replayOk?.({ car: P.m.car, why: P.m.kind === 'crash' ? 'retire' : P.m.kind }) ?? true);
        if (hot && sim.t < P.at + 12) return false;
        this.pending = null; if (ok && !hot) { this.lastAuto = sim.t; this.start(P.m); }
      }
      return false;
    }
    if (this.endSoon && !this.wiping) this.stop();
    const g = this.seg, tPrev = this.t, near = 1 - smooth((Math.abs(this.t - g.key) - 0.35) / 1.1);
    this.rate = this.userRate || g.r0 + (g.r1 - g.r0) * near; SHOW.now.rate = this.rate;
    this.t += dt * this.rate; this.dir.clockT = this.t;
    const R = g.src || this.ring; for (const e of R.evs) if (e.t > tPrev && e.t <= this.t) this.app.fx?.replayEvent(e);
    if (this.t >= g.t1) { if (this.i >= this.list.length - 1) { this.t = Math.min(this.t, this.newest(R)); this.stop(); if (!this.active) return false; } else if (!this.wiping) { this.nextSeg(); } }
    this.apply(this.t, (this.seg.src || this.ring));
    if (this.prog) { const s = this.seg; this.prog.style.width = `${clamp((this.i + (this.t - s.t0) / (s.t1 - s.t0)) / this.list.length) * 100}%`; }
    return true;
  }
}
