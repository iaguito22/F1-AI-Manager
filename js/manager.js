// Modo mánager: eliges un equipo y llevas a sus dos pilotos desde el muro de boxes.
// Aquí están el estado, las órdenes (comandos) y el garaje. La pantalla del muro está en hud/dock.js, las tarjetas de
// decisión en wall/calls.js, el carácter de los pilotos en wall/pilots.js y las consecuencias en wall/outcomes.js.
// Garaje (botón o G): plan de paradas con el desgaste previsto (se cambia en directo), reglaje (solo con el coche en el
// garaje en libres y clasificación, o en la parrilla), rendimiento real por compuesto y desgaste, y radar de lluvia.
// La estrategia es siempre manual: el equipo no para por su cuenta (ni por lluvia ni por daños): te avisa y decides tú.
import { gameKey } from './hud/keys.js';
import { COMPOUNDS } from './teams.js';
import { MGR, idealTyre, isFP } from './sim.js';
import { WEAR_LAPS } from './sim/const.js';
import { CLIFF, CROSS, WARM, lapLoss, pitCost, siteWear, waterNext, wearPerLap } from './sim/goma.js';
import { TeamSim } from './teamsim.js';
import { Calls } from './wall/calls.js';
import { Outcomes } from './wall/outcomes.js';
import { SetupLab, progress } from './hud/setupLab.js';
import { Dock } from './hud/dock.js';
import { refusal, refuseLine, acceptLine, initiative, TRUST0 } from './wall/pilots.js';
import { forecast, rainWord, windInfo } from './wall/intel.js';
import { prefs } from './settings.js';

const DRY = ['S', 'M', 'H'], TYRES = ['S', 'M', 'H', 'I', 'W'];
const LEVERS = [
  ['pace', 'Ritmo', [['save', 'Cuidar'], ['normal', 'Normal'], ['push', 'Atacar']]],
  ['ers', 'Batería', [['charge', 'Recargar'], ['normal', 'Normal'], ['boost', 'Ataque']]],
  ['fight', 'Pelea', [['calm', 'Prudente'], ['normal', 'Normal'], ['hard', 'Agresivo']]],
];
// lo que cuesta cada opción (medido solo en pista y sin aprender, media de 4 circuitos): [en el botón, debajo al elegirla]
const COST = {
  pace: { save: ['+0,9 s/v', 'Gasta un 40 % menos de goma y casi no comete errores.'], normal: ['—', 'Ritmo de carrera normal.'], push: ['−0,6 s/v', 'Un 30 % más de goma y más errores: para unas vueltas, no para toda la carrera.'] },
  ers: { charge: ['+0,6 s/v', 'Menos potencia; recarga la batería (40 % por vuelta).'], normal: ['—', 'Batería estable.'], boost: ['−0,6 s/v', 'Más potencia en recta; vacía la batería en 2 vueltas.'] },
  fight: { calm: ['no defiende', 'Ni cierra la puerta ni se tira. En libres y clasificación se aparta en cuanto llega alguien lanzado.'], normal: ['—', 'Ataca y defiende según su carácter.'], hard: ['+riesgo', 'Ataca antes y se tira más en la frenada. En libres y clasificación no cede y se quita de encima a los lentos: aire libre.'] },
};
// programa de la salida: lanzadas (cada una con su vuelta para enfriar), tanda seguida o hasta que se le llame; con las vueltas
// que se quieran. La gasolina sale de las vueltas (1,7 kg por vuelta en libres y clasificación, más la de salida y la de entrada)
const PROG_N = { quali: 'Lanzadas', long: 'Tanda seguida', free: 'Hasta que diga' };
const prog = (n) => {
  const laps = n.kind === 'free' ? 0 : Math.max(1, n.laps || 1);
  const fuel = n.kind === 'free' ? 45 : Math.ceil(((n.kind === 'quali' ? laps * 2 : laps) + 2) * 1.7 + 2);
  const l = n.kind === 'free' ? 'hasta que diga' : n.kind === 'quali' ? `${laps} ${laps === 1 ? 'lanzada' : 'lanzadas'}` : `tanda de ${laps} vueltas`;
  return { kind: n.kind === 'free' ? 'long' : n.kind, laps, fuel, l };
};
const TRIMS = [[-1, 'Poca'], [-0.5, 'Media −'], [0, 'Media'], [0.5, 'Media +'], [1, 'Mucha']];
const SUSPS = [[-1, 'Blanda'], [0, 'Media'], [1, 'Dura']];
const TRIM_N = { '-1': 'Poca', '-0.5': 'Media−', 0: 'Media', 0.5: 'Media+', 1: 'Mucha' };
const SUSP_N = { '-1': 'Blanda', 0: 'Media', 1: 'Dura' };
const PACE_N = { save: 'Cuidar', normal: 'Normal', push: 'Atacar' }, ERS_N = { charge: 'Recargar', normal: 'Normal', boost: 'Ataque' };
const LEV_N = { pace: 'ritmo', ers: 'batería', fight: 'pelea' };
const VAL_N = { push: 'atacar', normal: 'normal', save: 'cuidar', boost: 'ataque', charge: 'recargar', calm: 'prudente', hard: 'agresiva' };
const WHY = { pelea: 'está en plena pelea', goma: 'no le quedan gomas', orden: 'no quiere ceder' };
// agua en la trazada en esa vuelta y condición: seco (< 20 %) o mojado; la vuelta vale si la goma era la de esa agua
// (lisos en seco, intermedios con pista húmeda, lluvia extrema empapada): las de mojado con la goma buena cuentan, aparte
const waterOf = (l) => l.water ?? (l.wet ? 0.3 : 0);
const condOf = (l) => (waterOf(l) < 0.2 ? 'dry' : 'wet');
const rightTyre = (l) => { const w = waterOf(l); return w < 0.2 ? !COMPOUNDS[l.c].wet : l.c === 'I' ? w < 0.85 : l.c === 'W' ? w > 0.65 : false; };
const usable = (l) => l.ok && rightTyre(l);
const PTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
export const FOCUS_N = { frenada: 'la frenada', paso: 'el paso por curva', gas: 'el gas a la salida', trazada: 'la trazada' };
const fmt = (t) => (isFinite(t) && t > 0 ? `${Math.floor(t / 60)}:${(t % 60).toFixed(3).padStart(6, '0')}` : '—');
const nf = (x, d = 1) => x.toFixed(d).replace('.', ',');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const tyre = (c, extra = '') => `<span class="ty" style="--tc:${COMPOUNDS[c].color}" title="${COMPOUNDS[c].name}">${c}</span>${extra}`;
const med = (v) => { if (!v.length) return NaN; v = v.slice().sort((a, b) => a - b); return v[v.length >> 1]; };

export class Manager {
  // opts.headless: muro de otro jugador (multijugador). Su lógica corre igual en todas las máquinas (para que la simulación
  // sea idéntica), pero sin panel, avisos ni radio: eso solo lo ve quien lleva el equipo
  constructor(sim, dir, teamId, app, opts = {}) {
    this.sim = sim; this.dir = dir; this.app = app; this.teamId = teamId; this.headless = !!opts.headless;
    this.cars = sim.cars.filter((c) => c.team.id === teamId);
    for (const c of this.cars) {
      c.mgr = { pace: 'normal', ers: 'normal', fight: 'normal', laps: [], stopsLog: [], stopNow: false, boxReq: false, go: null, wait: null, next: { c: 'M', fresh: true, kind: 'free', laps: 8, test: false, cool: true, repeat: true }, draft: null, owed: 0, simLaps: 0, trust: opts.trust?.[c.drv.code] ?? TRUST0, pend: null, startMode: null, lapSeen: -9 };
      c.trim = 0; c.susp = 0;
    }
    sim.managed = teamId; this.ord = { hold: false, yield: null };
    this.alerts = []; this.log = []; this.sel = 0; this.gOpen = false; this.gTab = 'setup'; this.stSel = null; this.pf = 'all'; this.pv = 'chart'; this.ps = 'all'; this.pg = 'setup'; this.po = 'order'; this.pt = 'all'; this.pw = 'dry';
    this.undo = null; this.t = 0; this.gt = 0; this.seq = 0; this.jobs = new Map();
    if (this.headless) { sim.on((e) => this.onEvent(e)); return; }
    this.lab = new SetupLab();
    this.calls = new Calls(this); this.outcomes = new Outcomes(this);
    // las repeticiones solas no interrumpen una decisión y, con muro, solo saltan por tus coches o algo gordo
    if (app) app.replayOk = (P) => !this.alerts.some((a) => a.tone !== 'start') && (this.cars.includes(P.car) || P.why === 'retire' || (P.why === 'overtake' && P.car.pos === 1));
    document.body.classList.add('mgr');
    const hud = document.getElementById('hud');
    this.dock = new Dock(this);
    this.gel = document.createElement('div'); this.gel.id = 'garage'; this.gel.className = 'hidden'; hud.appendChild(this.gel);
    // pointerdown (no click): el panel se redibuja 4 veces por segundo y un clic a medias se perdía
    this.gel.addEventListener('pointerdown', (e) => { if (e.button === 0) this.onAct(e); });
    window.addEventListener('keydown', (e) => {
      const k = gameKey(e);
      if (k === 'g') { this.toggleGarage(); e.stopImmediatePropagation(); }
      else if (k === 'escape' && this.gOpen && !document.querySelector('.modal')) { this.toggleGarage(false); e.stopImmediatePropagation(); }
    }, true);
    sim.on((e) => this.onEvent(e));
    this.render();
  }

  get car() { return this.cars[this.sel]; }
  // órdenes de equipo: una por equipo (en multijugador hay varios muros en la misma carrera)
  get ord() { return this.sim.teamOrders?.[this.teamId]; }
  set ord(v) { (this.sim.teamOrders ||= {})[this.teamId] = v; }
  race() { return this.sim.session?.id === 'RACE'; }
  onGrid() { const s = this.sim.session; return s?.id === 'RACE' && s.phase === 'grid' && this.sim.gridHold; }
  canSetup(c) { const s = this.sim.session; if (!s || s.done) return false; return s.id === 'RACE' ? this.onGrid() : c.state === 'garage' && !c.out; }
  say(car, lines, prio = 2) { if (!this.headless) this.app.radio?.say(car, lines, prio); }
  note(car, txt) { this.log.push({ s: this.sim.session?.id, lap: Math.max(0, car.lap), car, txt, pos: car.pos, t: this.sim.t }); }

  toggleGarage(open = !this.gOpen, tab) {
    if (this.headless) return;
    this.gOpen = open; if (tab) this.gTab = tab;
    this.gel.classList.toggle('hidden', !open); document.body.classList.toggle('garageOpen', open);
    this.gHTML = null; if (open) this.renderGarage(); this.render();
  }

  // ------------------------------------------------------------------ acciones
  // clic en el muro o el garaje: lo que solo cambia la vista se hace aquí; lo que toca la simulación es un comando
  // (en multijugador va al anfitrión, que lo reparte a todos en el mismo instante de la simulación)
  onAct(e) {
    const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
    e.preventDefault();
    const sim = this.sim, a = b.dataset.a, v = b.dataset.v;
    const car = b.dataset.i != null ? sim.cars[+b.dataset.i] : this.car;
    switch (a) {
      case 'sel': this.sel = +v; this.stSel = null; this.dir.setFocus(this.car); break;
      case 'focus': if (this.cars.includes(car)) this.sel = this.cars.indexOf(car); this.dir.setFocus(car); break;
      case 'garage': this.toggleGarage(); break;
      case 'garagec': this.sel = Math.max(0, this.cars.indexOf(car)); this.stSel = null; this.toggleGarage(true, this.race() ? 'strat' : 'setup'); break;
      case 'gclose': this.toggleGarage(false); break;
      case 'labTab': this.lab.key = v; break;
      case 'labView': this.lab.view = v; break;
      case 'labPick': this.lab.select(this.lab.key, +v); break;
      case 'trim': case 'susp':
        this.lab.key = a;
        if (progress(this.cars)[a][v] === 3) this.lab.select(a, +v);
        this.cmd({ a, v, i: car.i }); break;
      case 'gtab': this.gTab = v; break;
      case 'undo': this.undoLast(); return;
      case 'stuse': { const p = this.plans(car)[+v]; if (p) this.cmd({ a: 'stset', i: car.i, v: p.st.map(({ c, from, to }) => ({ c, from, to })) }); break; }
      case 'pt': this.pt = v; break;
      case 'pw': this.pw = v; break;
      case 'stsel': this.stSel = +v; break;
      case 'pf': this.pf = v; break;
      case 'pv': this.pv = v; break;
      case 'ps': this.ps = v; break;
      case 'pg': this.pg = v; break;
      case 'po': this.po = v; break;
      case 'stdrag': this.startDrag(e, car, +v); return;
      case 'al': {
        const al = this.alerts.find((x) => x.id === +v); if (!al) break;
        const act = al.acts[+b.dataset.k]; if (!act) break;
        this.alerts = this.alerts.filter((x) => x !== al);
        if (act.op) this.remember(al.car, `${al.car.code}: ${act.l}`, al);
        if (act.op && act.op[0] !== 'stopNow' && act.op[0] !== 'trust') this.outcomes?.call(al.car, act.l, { rival: al.rival });
        let op = act.op || null, reply = act.reply;
        if (op?.[0] === 'stopNow' && op[2] == null) {
          const comp = this.chosenComp(al.car, null);
          if (TYRES.includes(comp)) {
            op = [op[0], op[1], comp];
            reply = `Box, box. Ponemos el ${COMPOUNDS[comp].name.toLowerCase()}.`;
          }
        }
        this.cmd({ a: 'op', op, i: al.car.i, txt: `${al.title}: ${act.l}` });
        if (reply) this.say(al.car, [['e', reply]], 3);
        if (this.pausedBy === al.id && this.app.speed === 0) this.app.reqSpeed(this.app.lastSpeed || 1);
        break;
      }
      case 'stc': this.cmd({ a, v, x: +b.dataset.k, i: car.i }); break;
      case 'start': if (this.sim.gridReady?.has(this.teamId)) break; this.toggleGarage(false); this.cmd({ a }); break;
      default: this.cmd({ a, v, x: b.dataset.k, i: car?.i });
    }
    this.gHTML = null; this.render(); if (this.gOpen) this.renderGarage();
  }
  // ------------------------------------------------------------------ deshacer
  // antes de cada orden se guarda cómo estaba el piloto; deshacer es otra orden más (así vale igual en red)
  wallState(car) {
    const M = car.mgr, O = this.ord;
    return { pace: M.pace, ers: M.ers, fight: M.fight, stopNow: !!M.stopNow, boxReq: !!M.boxReq, nextLap: M.nextLap || null, focus: M.focus || null, start: M.startMode || null, restart: M.restart ?? null,
      temporary: { ...M.temporary },
      boxEdit: M.stopNow && M.boxEdit?.stint && M.boxEdit.stint === car.strategy?.stints[car.stint + 1]
        ? { previous: M.boxEdit.previous, addedAt: M.boxEdit.addedAt } : null,
      stint: car.stint, st: (this.race() ? car.strategy?.stints : M.draft)?.map(({ c, from, to }) => ({ c, from, to })) || null, trim: car.trim || 0, susp: car.susp || 0, next: { ...M.next }, ord: O?.yield ? 'swap' : O?.hold ? 'hold' : 'free' };
  }
  remember(car, txt, al = null) { this.undo = { car, txt, al, s: this.wallState(car), t: performance.now(), id: this.sim.session?.id }; }
  // qué se está pidiendo, dicho corto (null: no se deshace)
  undoText(c, car) {
    const v = c.v;
    switch (c.a) {
      case 'lev': return `${car.code}: ${LEV_N[c.x]} ${VAL_N[v]}`;
      case 'stop': return `${car.code}: ${car.mgr.stopNow ? 'parada cancelada' : 'box esta vuelta'}`;
      case 'box': return `${car.code}: ${car.mgr.boxReq ? 'sigue en pista' : 'box esta vuelta'}`;
      case 'order': return { free: 'Equipo: pilotos libres', hold: 'Equipo: mantener posiciones', swap: 'Equipo: cambio de posiciones' }[v];
      case 'stmove': case 'stadd': case 'stdel': case 'stsug': case 'stset': case 'stc': return `${car.code}: plan de paradas`;
      case 'trim': return `${car.code}: alerón`; case 'susp': return `${car.code}: suspensión`;
      case 'nextlap': return `${car.code}: siguiente vuelta ${v === 'cool' ? 'para enfriar' : 'lanzada'}`;
      case 'lfocus': return `${car.code}: qué practica`;
    }
    return null;
  }
  get canUndo() { const U = this.undo; return !!U && performance.now() - U.t < 15000 && U.id === this.sim.session?.id && !U.car.inPit && !U.car.retired && !U.car.finished && U.s.stint === U.car.stint; }
  undoLast() {
    const U = this.undo; if (!U) return;
    if (!this.canUndo) { this.undo = null; this.app.ui?.note('plain', 'Deshacer', 'Ya no se puede deshacer'); return this.render(); }
    this.undo = null;
    this.cmd({ a: 'undo', i: U.car.i, v: U.s });
    // la decisión vuelve a la mesa con el tiempo que le quedaba (al menos unos segundos)
    if (U.al && !this.alerts.includes(U.al)) { U.al.born = Math.max(U.al.born, performance.now() - U.al.ttl + 8000); this.alerts.unshift(U.al); }
    this.render(); if (this.gOpen) { this.gHTML = null; this.renderGarage(); }
  }
  putBack(car, s) {
    const M = car.mgr, sim = this.sim; if (!s || typeof s !== 'object') return;
    M.pend = null;
    for (const [k, , opts] of LEVERS) if (opts.some(([o]) => o === s[k])) this.setLever(car, k, s[k]);
    M.temporary = { ...s.temporary };
    M.startMode = s.start ?? null; M.restart = s.restart ?? null; M.nextLap = s.nextLap ?? null; M.focus = s.focus ?? null;
    const st = Array.isArray(s.st) ? s.st.filter((x) => TYRES.includes(x?.c)).map((x) => ({ c: x.c, from: +x.from | 0, to: +x.to | 0 })) : null;
    if (this.race()) {
      if (st?.length && car.strategy && s.stint === car.stint && !car.inPit) {
        car.strategy.stints.splice(0, Infinity, ...st);
        M.stopNow = !!s.stopNow; car.pitReq = M.stopNow;
        const stint = st[car.stint + 1];
        M.boxEdit = M.stopNow && stint && s.boxEdit ? { stint, addedAt: s.boxEdit.addedAt,
          previous: TYRES.includes(s.boxEdit.previous) ? s.boxEdit.previous : undefined } : null;
        this.afterEdit(car, 'Deshace la orden');
      }
      if (['free', 'hold'].includes(s.ord) && (this.ord?.yield || this.ord?.hold || s.ord === 'hold')) this.ord = { hold: s.ord === 'hold', yield: null, trail: null };
    } else {
      if (st?.length) M.draft = st;
      if (M.boxReq !== !!s.boxReq && car.state !== 'garage') { M.boxReq = !!s.boxReq; car.pitReq = M.boxReq; }
      if (s.next) Object.assign(M.next, { c: TYRES.includes(s.next.c) ? s.next.c : M.next.c });
    }
    if (this.canSetup(car) && (car.trim !== +s.trim || car.susp !== +s.susp)) { car.trim = +s.trim || 0; car.susp = +s.susp || 0; sim.rebuildProfile(car); }
    this.note(car, 'Deshace la última orden');
  }

  cmd(c) {
    if (c.i != null || c.a === 'order') { const car = c.i != null ? this.sim.cars[c.i] : this.car, txt = c.a !== 'undo' && car ? this.undoText(c, car) : null; if (txt) this.remember(car, txt); }
    this.send(c);
  }
  send(c) { if (this.app.mp) this.app.mp.cmd({ ...c, k: 'mgr', team: this.teamId }); else this.exec(c); }

  // aplica un comando del muro (en todas las máquinas a la vez en multijugador)
  exec(c) {
    const sim = this.sim, a = c.a, v = c.v;
    const car = c.i != null ? sim.cars[c.i] : this.car, M = car?.mgr;
    if (c.i != null && (!Number.isInteger(c.i) || !M || car.team.id !== this.teamId)) return;
    if ((a === 'ntyre' || (a === 'stop' && v != null)) && !TYRES.includes(v)) return;
    if (a === 'op' && c.op != null && !this.validOp(c.op)) return;
    this.execing = true;
    try {
    switch (a) {
      case 'lev': this.lever(car, c.x, v); break;
      case 'stop': this.stopToggle(car, v); break;
      case 'go': this.goOut(car); break;
      case 'box': {
        if (car.lapKind === 'in' && !M.boxReq) break;
        M.boxReq = !M.boxReq; car.pitReq = M.boxReq;
        this.note(car, M.boxReq ? 'Box esta vuelta' : 'Cancela la vuelta a boxes');
        if (M.boxReq) this.say(car, [['e', 'Box, box. Vuelve al garaje.']], 1);
        break;
      }
      case 'order': if (this.race()) this.setOrder(v); break;
      case 'start': {
        // la salida se da cuando todos los muros están listos (en solitario, al momento)
        if (!this.onGrid()) break;
        const ready = (sim.gridReady ||= new Set()); ready.add(this.teamId);
        const all = this.app.managers || [this];
        if (all.every((m) => ready.has(m.teamId) || sim.dropped?.has(m.teamId))) { sim.gridHold = false; for (const m of all) m.release(); }
        break;
      }
      case 'qstay': M.wait = null; break;
      case 'qwait': this.runOp(['qwait', car.i]); break;
      case 'op': this.runOp(c.op); if (car && c.txt) this.note(car, String(c.txt).slice(0, 80)); break;
      case 'stmove': {
        const P = this.plan(car), k = +c.x; if (!P.st[k] || !P.st[k + 1] || !Number.isFinite(+v)) break;
        const [lo, hi] = this.stopRange(car, P, k); P.st[k].to = Math.max(lo, Math.min(hi, Math.round(+v)));
        this.afterEdit(car, 'Mueve parada');
        break;
      }
      // garaje
      case 'trim': if (this.canSetup(car)) { car.trim = +v; sim.rebuildProfile(car); } break;
      case 'susp': if (this.canSetup(car)) { car.susp = +v; sim.rebuildProfile(car); } break;
      case 'ntyre': M.next.c = v; if (v !== car.tyre.c || !(car.tyre.wear > 0)) M.next.fresh = true; break;
      case 'nfresh': M.next.fresh = v === '1'; break;
      case 'nprog': M.next.kind = v; if (v === 'quali' && M.next.laps > 4) M.next.laps = 1; if (v === 'long' && M.next.laps < 3) M.next.laps = 8; break;
      case 'ncool': M.next.cool = v === '1'; break;
      case 'nrep': M.next.repeat = v === '1'; break;
      case 'nextlap': M.nextLap = v; this.note(car, v === 'cool' ? 'Siguiente vuelta: enfriar' : 'Siguiente vuelta: lanzada'); break;
      case 'simnow': this.applySim(car); break;
      case 'nlaps': M.next.laps = Math.max(1, Math.min(30, (M.next.laps || 1) + +v)); break;
      case 'ntest': M.next.test = v === '1'; break;
      case 'lfocus': M.focus = ['frenada', 'paso', 'gas', 'trazada'].includes(v) ? v : null; this.note(car, M.focus ? `Que trabaje ${FOCUS_N[M.focus]}` : 'Que aprenda de todo'); break;
      case 'stc': if (TYRES.includes(v)) this.setCompound(car, +c.x, v); break;
      case 'stset': {
        const P = this.plan(car), st = Array.isArray(v) ? v.filter((x) => TYRES.includes(x?.c)).map((x) => ({ c: x.c, from: +x.from | 0, to: +x.to | 0 })) : [];
        if (st.length && !car.inPit) { P.st.splice(P.k0, P.st.length - P.k0, ...st); this.stSel = null; this.afterEdit(car, 'Cambia de plan'); }
        break;
      }
      case 'undo': this.putBack(car, v); break;
      case 'stadd': this.addStop(car); break;
      case 'stdel': this.delStop(car, +v); break;
      case 'stsug': { const P = this.plan(car), s = this.suggest(car); if (s) { P.st.splice(P.k0, P.st.length - P.k0, ...s.st); this.afterEdit(car, 'Plan sugerido'); } break; }
    }
    } finally { this.execing = false; }
    if (!this.headless) { this.gHTML = null; this.render(); if (this.gOpen) this.renderGarage(); }
  }

  // salida dada: el plan con el que sale cada coche (para el resumen)
  release() {
    this.toggleGarage(false);
    for (const c of this.cars) c.mgr.plan0 = c.strategy.stints.map((x) => ({ ...x }));
    for (const c of this.cars) this.note(c, `Sale con el ${COMPOUNDS[c.tyre.c].name.toLowerCase()}, ${c.strategy.stints.map((x) => x.c).join('-')}`);
  }

  // respuestas de los avisos: operaciones con nombre (no funciones) para poder mandarlas por la red
  validOp(op) {
    if (!Array.isArray(op)) return false;
    const [name, i, x] = op;
    if (!Number.isInteger(i) || this.sim.cars[i]?.team.id !== this.teamId) return false;
    if (name === 'multi') return Array.isArray(x) && x.every((o) => this.validOp(o));
    return name !== 'stopNow' || x == null || TYRES.includes(x);
  }
  runOp(op) {
    if (!this.validOp(op)) return;
    const [name, i, x, y] = op, car = this.sim.cars[i];
    const M = car.mgr;
    switch (name) {
      case 'order': if (this.race() && ['free', 'hold', 'swap'].includes(x)) this.setOrder(x); break;
      case 'stopNow': this.sim.mgrStopNow(car, x || undefined); if (M.stopNow) car.pitReq = true; break;
      case 'set': if (x === 'nextLap') M[x] = y; else this.lever(car, x, y, true); break;
      case 'multi': for (const o of x || []) this.runOp(o); break;
      case 'trust': M.trust = Math.max(0.1, Math.min(1, M.trust + (+x || 0))); break;
      case 'stint': if (this.race()) this.stretch(car, +x || 0); break;
      case 'start':
      case 'restart':
        if (!this.race()) break;
        if (name === 'start') M.startMode = x;
        else M.restart = car.lap + 2;
        if (x === 'attack') {
          this.setLever(car, 'fight', 'hard', name);
          this.setLever(car, 'pace', 'push', name);
          if (name === 'restart') this.setLever(car, 'ers', 'boost', name);
        } else if (x === 'clean' || x === 'safe') this.setLever(car, 'fight', 'calm', name);
        break;
      case 'all': this.lever(car, 'pace', 'push', true); this.lever(car, 'ers', 'boost', true); this.lever(car, 'fight', 'hard', true); break;
      case 'bring': this.lever(car, 'pace', 'save', true); this.lever(car, 'ers', 'charge', true); this.lever(car, 'fight', 'calm', true); break;
      case 'next': Object.assign(M.next, x); break;
      case 'boxNow': M.boxReq = true; car.pitReq = true; break;
      case 'okLap': { const run = car.run || {}; car.pushN = (car.pushN || 0) + 1; if (run.laps && car.pushN >= run.laps && car.lapKind !== 'in') { car.lapKind = 'in'; car.pitReq = true; } break; }
      // espera en el garaje a que otros barran la arena; sale solo cuando está limpia o si se acaba el tiempo (sim/viento.js)
      case 'qwait': if (car.state === 'garage' && this.sim.wind) { this.goOut(car); if (M.go) { M.wait = M.go; M.go = null; this.note(car, 'Espera a que se limpie la pista'); } } break;
      case 'qout': Object.assign(M.next, { c: 'S', fresh: true, kind: 'quali', laps: 1, test: false }); this.goOut(car); break;
    }
  }

  // palanca pedida por el muro: el piloto puede no hacer caso según su carácter y la situación (ver wall/pilots.js).
  // Si no hace caso, obedece al acabar la vuelta; si insistes, obedece ya y confía un poco menos
  lever(car, k, v, quiet = false) {
    const M = car.mgr, sim = this.sim;
    if (!LEVERS.some(([x, , opts]) => x === k && opts.some(([o]) => o === v))) return;
    if (M.pend?.k === k) {
      const same = M.pend.v === v; M.pend = null;
      if (same) {
        M.trust = Math.max(0.1, M.trust - 0.05); this.setLever(car, k, v);
        this.say(car, [['d', pick(['…Vale, tú mandas.', 'Como quieras. Pero no me gusta.'])]], 3);
        return;
      }
    }
    if (M[k] === v) return this.setLever(car, k, v);
    if (this.race() && !this.onGrid() && !sim.autoMgr && sim.flag === 'GREEN' && !car.inPit && !car.finished && !car.retired) {
      const r = refusal(car, k, v, this.situation(car));
      if (r.p > 0 && sim.rng() < r.p) {
        M.pend = { k, v, lap: car.lap + 1, why: r.why };
        this.note(car, `${car.code} no hace caso (${WHY[r.why]}): pedías ${LEV_N[k]} ${VAL_N[v]}`);
        this.say(car, [['d', refuseLine(car, r.why)]], 3);
        return;
      }
    }
    this.setLever(car, k, v);
    if (this.race() && !quiet && k !== 'ers') this.say(car, [['d', acceptLine(car, v)]], 1);
  }
  expireLevers(car, order) {
    for (const [k] of LEVERS) if (car.mgr.temporary?.[k] === order) this.setLever(car, k, 'normal');
  }
  setLever(car, k, v, order = null) {
    // Una orden explícita sustituye a la anterior incluso si repite el valor.
    if (order) (car.mgr.temporary ||= {})[k] = order;
    else if (car.mgr.temporary) delete car.mgr.temporary[k];
    if (car.mgr[k] === v) return;
    car.mgr[k] = v; if (k === 'pace') this.sim.rebuildProfile(car);
    this.note(car, `${LEV_N[k][0].toUpperCase() + LEV_N[k].slice(1)}: ${VAL_N[v]}`);
  }
  situation(car) {
    const sim = this.sim, { ah, bh } = this.around(car);
    const gA = ah && !ah.inPit ? sim.gapTo(car, ah) : 99, gB = bh && !bh.inPit && !bh.retired ? sim.gapTo(bh, car) : 99;
    return { fighting: gA < 1.0 || gB < 0.8, wear: car.tyre.wear, gapAhead: gA < 99 ? gA : null };
  }
  // alarga (o acorta) la tanda actual
  stretch(car, d) {
    const sts = car.strategy?.stints, k = car.stint; if (!sts?.[k + 1]) return;
    sts[k].to = Math.max(car.lap + 2, Math.min(sts[k + 1].to - 1, sts[k].to + d));
    this.fixPlan(car, { st: sts });
    this.note(car, `Parada a la vuelta ${sts[k].to}`);
  }
  // de vez en cuando, con poca confianza en el muro, deciden por su cuenta (y lo dicen)
  ownWill(car) {
    const sim = this.sim, M = car.mgr;
    if (sim.autoMgr || sim.flag !== 'GREEN' || car.lap < 1 || car.inPit || car.retired || car.finished || M.pend || M.trust >= 0.62) return;
    const r = initiative(car, this.situation(car), sim.rng());
    if (!r) return;
    this.setLever(car, r.key, r.value);
    this.say(car, [['d', r.line]], 2);
    this.note(car, `${car.code} decide por su cuenta: ${LEV_N[r.key]} ${VAL_N[r.value]}`);
  }

  // carrera: «para en esta vuelta» (o cancelar la parada, sea la pedida o la del plan)
  stopToggle(car, comp) {
    const M = car.mgr, sts = car.strategy?.stints; if (!sts || car.inPit || car.finished || car.retired) return;
    const st = sts[car.stint], next = sts[car.stint + 1];
    // (la parada del plan ya no es automática: el botón la pide o la cancela, como cualquier otra)
    if (M.stopNow) {
      const edit = M.boxEdit;
      if (next && edit?.stint === next) {
        if (edit.addedAt === next.from) {
          st.to = next.to;
          sts.splice(car.stint + 1, 1);
        } else if (edit.previous) next.c = edit.previous;
      }
      M.boxEdit = null;
      M.stopNow = false;
      car.pitReq = false; this.note(car, 'Cancela la parada');
      this.say(car, [['e', 'Cancela, cancela. Quédate fuera.'], ['d', 'Entendido.']], 3);
    } else {
      this.sim.mgrStopNow(car, TYRES.includes(comp) ? comp : undefined); car.pitReq = true;
      const nx = sts[car.stint + 1]?.c || car.tyre.c;
      this.note(car, `Para en esta vuelta (${COMPOUNDS[nx].name.toLowerCase()})`);
      this.say(car, [['e', `Box, box. Ponemos el ${COMPOUNDS[nx].name.toLowerCase()}.`], ['d', 'Copiado.']], 3);
    }
  }
  // libres / clasificación: salir a pista con la goma, el juego y el programa elegidos en el garaje
  goOut(car) {
    const M = car.mgr, p = prog(M.next);
    if (car.state !== 'garage' || this.sim.session?.phase !== 'run') return;
    M.wait = null;
    if (!M.next.test) this.applySim(car); else this.endJob(car);
    M.go = { c: M.next.c, fresh: M.next.fresh, kind: p.kind, laps: p.laps, fuel: p.fuel + (p.kind === 'quali' && M.next.repeat ? 4 : 0), test: M.next.test && isFP(this.sim.session.id), cool: M.next.cool, repeat: M.next.repeat };
    M.nextLap = null;
    M.boxReq = false; this.toggleGarage(false);
    this.note(car, `Sale: ${COMPOUNDS[M.next.c].name.toLowerCase()} ${M.next.fresh ? 'nuevo' : 'usado'}, ${p.l.toLowerCase()}`);
  }
  setOrder(v) {
    const o = this.sim.raceOrder || [], [a, b] = this.cars, lead = o.indexOf(a) < o.indexOf(b) ? a : b, trail = lead === a ? b : a;
    this.ord = { hold: v !== 'free', yield: v === 'swap' ? lead : null, trail: v === 'swap' ? trail : null };
    if (v === 'swap') { this.say(lead, [['e', `${lead.drv.first}, deja pasar a ${trail.drv.last}. Es una orden de equipo.`], ['d', '…Entendido.']], 3); this.note(lead, `Orden: deja pasar a ${trail.code}`); }
    else if (v === 'hold') { for (const c of this.cars) this.say(c, [['e', 'Mantened posiciones. No hay que pelear entre vosotros.']], 2); this.note(lead, 'Orden: mantener posiciones'); }
    else this.note(lead, 'Orden: pilotos libres');
  }

  // ------------------------------------------------------------------ plan de paradas
  plan(car) {
    if (this.race() && car.strategy) return { st: car.strategy.stints, k0: this.onGrid() ? 0 : car.stint, live: true };
    const M = car.mgr;
    if (!M.draft || M.draft[M.draft.length - 1].to !== this.sim.raceLaps) {
      const d = this.suggest(car, true)?.st || [{ c: 'M', from: 0, to: this.sim.raceLaps }];
      // (en multijugador el borrador solo se guarda dentro de un comando: si no, cada máquina lo fijaría en un momento distinto)
      if (this.app.mp && !this.execing) return { st: d, k0: 0, live: false };
      M.draft = d;
    }
    return { st: M.draft, k0: 0, live: false };
  }
  // límites de una parada (entre la tanda k y la k+1)
  stopRange(car, P, k) {
    const st = P.st; let lo = st[k].from + 1; const hi = st[k + 1].to - 1;
    if (P.live && !this.onGrid() && k === car.stint) lo = Math.max(lo, car.lap + 1);
    return [lo, hi];
  }
  canComp(car, P, k) { return k > P.k0 || (k === P.k0 && (!P.live || this.onGrid())); }
  fixPlan(car, P = this.plan(car)) {
    const st = P.st, N = this.sim.raceLaps;
    for (let k = 1; k < st.length; k++) {
      const prev = st[k - 1];
      prev.to = Math.min(N, Math.max(prev.from, prev.to));
      st[k].from = prev.to;
    }
    st[st.length - 1].to = N;
  }
  afterEdit(car, what) {
    const P = this.plan(car); this.fixPlan(car, P);
    // en la parrilla, la goma de salida se monta ya
    if (P.live && this.onGrid() && car.tyre.c !== P.st[0].c) { car.tyre = { c: P.st[0].c, wear: 0, temp: 0.75, age: 0, used: new Set([P.st[0].c]) }; car.mgr.plan0Wear = car.tyre.wear; this.sim.rebuildProfile(car); }
    if (P.live && !this.onGrid()) this.note(car, `${what}, ${P.st.slice(car.stint).map((x, k) => (k ? `V${x.from} ` : '') + x.c).join(' → ')}`);
  }
  setCompound(car, k, c) {
    const P = this.plan(car);
    if (!P.st[k] || !this.canComp(car, P, k)) return;
    if (car.mgr.boxEdit?.stint === P.st[k]) car.mgr.boxEdit = null;
    P.st[k].c = c; this.afterEdit(car, 'Cambia goma');
  }
  addStop(car) {
    const P = this.plan(car), st = P.st;
    // parte en dos la tanda más larga que aún se pueda tocar
    let best = -1, len = 0;
    for (let k = P.k0; k < st.length; k++) {
      const from = P.live && !this.onGrid() && k === car.stint ? Math.max(st[k].from, car.lap + 1) : st[k].from, n = st[k].to - from;
      if (n > len) { len = n; best = k; }
    }
    if (best < 0 || len < 4) return;
    const s = st[best], from = P.live && !this.onGrid() && best === car.stint ? Math.max(s.from, car.lap + 1) : s.from, mid = Math.round(from + len / 2);
    const c = DRY.find((x) => x !== s.c && !st.some((y) => y.c === x)) || (s.c === 'H' ? 'M' : 'H');
    st.splice(best + 1, 0, { c, from: mid, to: s.to }); s.to = mid; this.stSel = best + 1;
    this.afterEdit(car, 'Añade parada');
  }
  delStop(car, k) {
    const P = this.plan(car), st = P.st; if (k < P.k0 || !st[k + 1]) return;
    st[k].to = st[k + 1].to; st.splice(k + 1, 1); this.stSel = null;
    this.afterEdit(car, 'Quita parada');
  }
  startDrag(e, car, k) {
    const svg = e.target.closest('svg'); if (!svg) return;
    const r = svg.getBoundingClientRect(), N = this.sim.raceLaps, vb = svg.viewBox.baseVal;
    this.dragging = true;
    // se arrastra una copia del plan; al soltar, la parada se mueve con un comando (igual en todas las máquinas)
    const P0 = this.plan(car), to0 = P0.st[k]?.to;
    this.drag = { car, P: { ...P0, st: P0.st.map((x) => ({ ...x })) } };
    const move = (ev) => {
      const P = this.drag.P; if (!P.st[k + 1]) return;
      const x = ((ev.clientX - r.left) / r.width) * vb.width, lap = Math.round(((x - 34) / (vb.width - 50)) * N);
      const [lo, hi] = this.stopRange(car, P, k), l = Math.max(lo, Math.min(hi, lap));
      if (l !== P.st[k].to) { P.st[k].to = l; this.fixPlan(car, P); this.gHTML = null; this.renderGarage(true); }
    };
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); this.dragging = false;
      const to = this.drag?.P.st[k]?.to; this.drag = null;
      if (to != null && to !== to0) this.cmd({ a: 'stmove', i: car.i, x: k, v: to });
      this.gHTML = null; this.renderGarage();
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  }

  // desgaste por vuelta de carrera con esa goma (del rendimiento real del equipo si ya hay vueltas; si no, el medio de la sim)
  wearK(c) {
    if (COMPOUNDS[c].wet) return siteWear(this.sim.T, c);
    const C = COMPOUNDS[c], ks = [];
    for (const car of this.cars) for (const l of car.mgr.laps) {
      if (l.c !== c || !usable(l) || condOf(l) !== 'dry') continue;
      const sc = WEAR_LAPS(this.sim.raceLaps, l.s === 'RACE'), f = MGR.pace[l.pace].wear * (1 + 0.1 * l.susp);
      ks.push(((l.w1 - l.w0) * sc) / (C.wear * f));
    }
    return ks.length >= 3 ? med(ks.slice(-14)) : siteWear(this.sim.T, c);
  }
  wpl(car, c, wat = this.sim.wx?.line ?? 0, k = this.wearK(c), pace = car.mgr.pace) { return wearPerLap(c, this.sim.raceLaps, k, wat) * MGR.pace[pace].wear * (1 + 0.1 * (car.susp || 0)); }
  // car.lap cuenta pasos por meta. El box puede estar justo antes de la línea.
  planState(car, racePlan) {
    const live = racePlan && !this.onGrid();
    const initial = racePlan ? car.mgr.plan0Wear ?? car.tyre.wear : 0;
    const from = live ? Math.max(0, car.lap, car.mgr.stopsLog.at(-1)?.lap ?? 0) : 0;
    const fraction = live && car.lap === from ? Math.max(0, Math.min(1, car.s / this.sim.T.L)) : 0;
    return { from, fraction, initial, wear: live ? car.tyre.wear : initial };
  }
  // desgaste al final de cada vuelta: lo real hasta ahora y lo previsto después
  project(car, P) {
    const N = this.sim.raceLaps, st = P.st, out = new Array(N + 1).fill(null), real = new Map();
    if (P.live) for (const l of car.mgr.laps) if (l.s === 'RACE') real.set(l.lap, l.w1);
    if (P.live) for (const stop of car.mgr.stopsLog) real.set(stop.lap, stop.wear);
    const { from: now, fraction, initial } = this.planState(car, P.live);
    const rates = this.rates(car, now, fraction);
    st.forEach((s, k) => {
      let w = k === 0 ? initial : 0;
      const rate = rates[s.c];
      for (let l = s.from + 1; l <= s.to; l++) {
        const r = rate[l];
        if (l <= now) { w = real.get(l) ?? w + r; out[l] = { w, c: s.c, k, real: true }; continue; }
        if (P.live && l === now + 1 && k === car.stint) w = car.tyre.wear;
        w += l === now + 1 ? r * rates.remaining : r;
        out[l] = { w, c: s.c, k, real: false };
      }
    });
    return out;
  }
  // tiempo que cuesta un plan (goma, desgaste, precipicio, paradas), relativo: sirve para comparar planes
  // (con agua, la que se espera en cada vuelta: si ha parado de llover se seca y si arrecia sube)
  rates(car, from = 0, fraction = 0) {
    const N = this.sim.raceLaps, W = this.sim.wx, wat = new Array(N + 2).fill(0), R = { wat, remaining: 1 - fraction };
    for (let l = from + 1, w = W?.line ?? 0; l <= N; l++) { wat[l] = w; w += (waterNext(w, W?.target ?? 0) - w) * (l === from + 1 ? R.remaining : 1); }
    const pace = this.race() && ['green', 'flag'].includes(this.sim.session.phase) ? car.mgr.pace : 'normal';
    for (const c of TYRES) { const k = this.wearK(c); R[c] = wat.map((w) => this.wpl(car, c, w, k, pace)); }
    return R;
  }
  cost(car, st, w0, from, R = this.rates(car, from)) {
    let t = 0;
    st.forEach((s, k) => {
      let w = k === 0 ? w0 : 0;
      for (let l = (k === 0 ? from : s.from) + 1; l <= s.to; l++) {
        const part = l === from + 1 ? R.remaining : 1;
        const r = R[s.c][l] * part;
        t += part * lapLoss(this.sim.T, s.c, w + r / 2, R.wat[l]);
        w += r;
      }
      if (k > 0) t += pitCost(this.sim.T) + WARM[s.c];
    });
    return t;
  }
  // el mejor plan de 0, 1 o 2 paradas desde aquí (con la regla de usar dos compuestos de seco si la carrera es en seco)
  suggest(car, draft = false) {
    const sim = this.sim, N = sim.raceLaps, wl = sim.wx?.line ?? 0;
    const racePlan = !draft && this.race() && !!car.strategy, live = racePlan && !this.onGrid();
    const { from, fraction, wear: w0 } = this.planState(car, racePlan);
    const R = this.rates(car, from, fraction), key = [car.code, live, from, fraction, w0, live ? car.tyre.c : '', Math.round(wl * 20), Math.round((sim.wx?.target ?? 0) * 10), ...DRY.map((c) => R[c][N].toFixed(4))].join('|');
    if (this.sugMemo?.key === key) return this.sugMemo.v && { t: this.sugMemo.v.t, st: this.sugMemo.v.st.map((x) => ({ ...x })) };
    const used = live ? car.tyre.used : new Set();
    const damp = R.wat.some((w) => w > CROSS), cands = damp ? TYRES : DRY, firsts = live ? [car.tyre.c] : cands;
    const legal = (cs) => cs.some((c) => COMPOUNDS[c].wet) || used.has('I') || used.has('W') || new Set([...used, ...cs].filter((c) => !COMPOUNDS[c].wet)).size >= 2;
    let best = null; const seqs = new Map();
    const tryP = (st) => {
      const cs = st.map((x) => x.c); if (!legal(cs)) return;
      const t = this.cost(car, st, w0, from, R), k = cs.join(''); if (!best || t < best.t) best = { t, st };
      const o = seqs.get(k); if (!o || t < o.t) seqs.set(k, { t, st });
    };
    for (const a of firsts) {
      tryP([{ c: a, from: 0, to: N }]);
      for (const b of cands) for (let p = from + 2; p <= N - 2; p++) {
        tryP([{ c: a, from: 0, to: p }, { c: b, from: p, to: N }]);
        for (const c of cands) for (let q = p + 3; q <= N - 2; q++) tryP([{ c: a, from: 0, to: p }, { c: b, from: p, to: q }, { c, from: q, to: N }]);
      }
    }
    if (best && live) { best.st[0].from = car.strategy.stints[car.stint].from; }
    this.sugMemo = { key, v: best, all: [...seqs.values()].sort((a, b) => a.t - b.t) };
    if (live) for (const p of this.sugMemo.all) p.st[0].from = car.strategy.stints[car.stint].from;
    return best && { t: best.t, st: best.st.map((x) => ({ ...x })) };
  }

  // los planes que merece la pena mirar: el mejor, el mejor con otro número de paradas y los siguientes, hasta cuatro
  plans(car) {
    if (!this.suggest(car)) return [];
    const all = this.sugMemo.all, out = [all[0]];
    const other = all.find((p) => p.st.length !== all[0].st.length); if (other) out.push(other);
    for (const p of all) { if (out.length >= 4) break; if (!out.includes(p)) out.push(p); }
    return out.sort((a, b) => a.t - b.t).map((p) => ({ t: p.t, st: p.st.map((x) => ({ ...x })) }));
  }

  // ------------------------------------------------------------------ avisos (decisiones que esperan respuesta)
  alert(car, key, title, text, acts, opts = {}) {
    // (simulando el resto de la sesión no hay nadie en el muro: decide la IA)
    if (this.headless || this.sim.autoMgr || this.alerts.some((a) => a.key === car.code + key)) return;
    // una sola tarjeta de boxes por coche: la última manda
    if (opts.tone === 'pit') this.alerts = this.alerts.filter((a) => !(a.car === car && a.tone === 'pit'));
    const al = { id: ++this.seq, car, key: car.code + key, title, text, acts, born: performance.now(), ttl: (opts.ttl || 16) * 1000, valid: opts.valid, urgent: !!opts.urgent, tone: opts.tone, rival: opts.rival };
    this.alerts.unshift(al); if (this.alerts.length > 4) this.alerts.length = 4;
    if (opts.voice) this.say(car, opts.voice, 3);
    const po = prefs().pauseOn;
    if ((po === 'all' || (po === 'urgent' && al.urgent)) && this.app.speed > 0 && al.tone !== 'start') { this.pausedBy = al.id; this.app.reqSpeed(0); }
    this.render();
  }
  chosenComp(car, c) { return c || this.dock?.comp?.[car.i] || car.strategy?.stints[car.stint + 1]?.c || car.tyre.c; }
  stopAct(car, c, l) { return { l, op: ['stopNow', car.i, c], reply: `Box, box. Ponemos el ${COMPOUNDS[this.chosenComp(car, c)].name.toLowerCase()}.` }; }
  around(c) { const o = this.sim.raceOrder || [], k = o.indexOf(c); return { ah: k > 0 ? o[k - 1] : null, bh: k >= 0 && k < o.length - 1 ? o[k + 1] : null }; }

  onEvent(e) {
    const sim = this.sim, c = e.car, mine = c && this.cars.includes(c);
    // modo consistente: cada vuelta lanzada en seco es una vuelta de aprendizaje que queda pendiente para el simulador
    if (e.type === 'lap' && mine && c.testRun && sim.wx.line < 0.15) c.mgr.owed++;
    // (lo pendiente no se aplica al volver al garaje: así todas las tandas consistentes seguidas se comparan con el mismo piloto;
    // se aplica al acabar la sesión, al salir en modo «Aprende» o con el botón del garaje)
    if (e.type === 'sessionEnd' && isFP(e.id)) for (const m of this.cars) this.applySim(m);
    if (e.type === 'session' && !isFP(e.id)) for (const m of this.cars) this.applySim(m);
    if (e.type === 'session') {
      this.alerts = []; this.ord = { hold: false, yield: null }; sim.gridReady = new Set();
      for (const m of this.cars) { Object.assign(m.mgr.next, isFP(e.id) ? { kind: 'free' } : { kind: 'quali', laps: 1 }); m.mgr.next.c = isFP(e.id) ? 'M' : 'S'; m.mgr.next.fresh = true; m.mgr.next.test = false; Object.assign(m.mgr, { pend: null, temporary: {}, startMode: null, restart: null, lapSeen: -9 }); }
      if (e.id === 'RACE') {
        sim.gridHold = true;
        for (const m of this.cars) m.mgr.plan0Wear = m.tyre.wear;
        this.toggleGarage(!this.app.choice?.direct, 'strat');
      } else this.toggleGarage(true, 'setup');
    }
    this.outcomes?.onEvent(e);
    this.calls?.onEvent(e);
  }

  // simulador del equipo: lo aprendido ya está en su cerebro; aquí se carga en el coche y se descuenta de lo pendiente
  endJob(car) {
    const j = this.jobs.get(car); if (!j) return;
    this.jobs.delete(car);
    car.mgr.owed = Math.max(0, car.mgr.owed - j.done); car.mgr.simLaps += j.done;
    this.sim.rebuildLine(car);
    if (j.done) this.note(car, `Simulador: ${j.done} vueltas de aprendizaje`);
  }

  // aplica ya las vueltas pendientes del simulador (de golpe: 1-3 s de cálculo)
  applySim(car) {
    if (!car.mgr.owed) return;
    const j = this.jobs.get(car) || new TeamSim(this.sim, car, car.mgr.owed);
    this.jobs.set(car, j); j.run(Infinity); this.endJob(car);
  }

  // tras cada paso de la simulación (no por fotograma: así pasa en el mismo instante en todas las máquinas)
  tickLogic() {
    // orden «deja pasar» cumplida: mantener posiciones
    const O = this.ord, sim = this.sim;
    if (O?.yield && sim.raceOrder) { const o = sim.raceOrder; if (o.indexOf(O.trail) < o.indexOf(O.yield)) { this.ord = { hold: true, yield: null }; this.say(O.yield, [['e', 'Gracias. Ahora mantened posiciones.']], 2); } }
    if (!this.race() || sim.session.done) return;
    for (const car of this.cars) {
      const M = car.mgr;
      // lo que no quiso hacer: al acabar la vuelta (o en boxes) obedece
      if (M.pend && (car.lap >= M.pend.lap || car.inPit || car.retired)) { const p = M.pend; M.pend = null; if (!car.retired && !car.finished) { this.setLever(car, p.k, p.v); this.say(car, [['d', 'Vale. Ahora sí.']], 1); } }
      // la salida ordenada dura una vuelta
      if (M.startMode && car.lap >= 1) { M.startMode = null; this.expireLevers(car, 'start'); }
      // lo pedido para el relanzamiento dura hasta completar la primera vuelta en verde
      if (M.restart != null && car.lap >= M.restart) { M.restart = null; this.expireLevers(car, 'restart'); }
      if (car.lap !== M.lapSeen) { M.lapSeen = car.lap; this.ownWill(car); }
    }
  }

  update(dt) {
    if (this.headless) return;
    const now = performance.now(), sim = this.sim;
    // (unos milisegundos por fotograma; si el coche sale del garaje se para y lo que falte queda pendiente)
    for (const [car, j] of this.jobs) { if (car.state !== 'garage') this.endJob(car); else if (j.run(3)) this.endJob(car); }
    // avisos caducados o que ya no tienen sentido
    const n0 = this.alerts.length;
    // (en una repetición las tarjetas no se ven: tampoco envejecen)
    if (this.app.replay?.active) for (const a of this.alerts) a.born += dt * 1000;
    this.alerts = this.alerts.filter((a) => (this.app.speed === 0 && this.pausedBy === a.id) || (now - a.born < a.ttl && (!a.valid || a.valid())));
    // parrilla: cómo sale cada uno
    if (this.onGrid() && !sim.gridReady?.has(this.teamId)) this.calls.gridCards();
    // clasificación: en el garaje y fuera del corte
    const ss = sim.session;
    if (ss && !ss.done && ss.id[0] === 'Q' && ss.phase === 'run' && sim.t > 60) {
      const cut = ss.cut, left = ss.dur - sim.t, cls = sim.classification();
      if (cut && left > 110 && left < 330) for (const m of this.cars) {
        const p = cls.indexOf(m) + 1;
        if (!m.out && m.state === 'garage' && (p > cut - 2 || !isFinite(m.best)) && !this.calls.seen.has('qcut' + m.code + ss.id)) {
          this.calls.seen.set('qcut' + m.code + ss.id, true);
          this.alert(m, 'qcut' + ss.id, 'Corte', `${m.code} va ${p}.º${p > cut ? ', fuera del corte' : ', al límite del corte'} (${cut}.º). Quedan ${Math.ceil(left / 60)} min.`,
            [{ l: 'Salir ya', s: 'blandos nuevos', op: ['qout', m.i], kind: 'go' }, { l: 'Quedarse', s: 'en el garaje' }], { ttl: 25, urgent: true, valid: () => m.state === 'garage' });
        }
      }
    }
    // consecuencias: a la cinta de avisos
    for (const r of this.outcomes.take()) this.app.ui?.note(r.delta > 0 ? 'green' : r.delta < 0 ? 'red' : 'blue', r.car.code, r.text, 9000);
    this.t -= dt; this.gt -= dt;
    if (this.t <= 0 || this.alerts.length !== n0) { this.t = 0.25; this.render(); }
    if (this.gOpen && this.gt <= 0 && !this.dragging) { this.gt = 0.5; this.renderGarage(); }
  }

  // ------------------------------------------------------------------ muro
  // posición: en carrera la de la carrera; en libres y clasificación, la de la tabla de tiempos
  posOf(c) { if (this.race()) return c.pos; const k = this.cls.indexOf(c); return k >= 0 && isFinite(c.best) ? k + 1 : 0; }
  render() {
    if (!this.sim.session || this.headless) return;
    this.dock.render(); this.dock.renderCalls();
  }
  renderAlerts() { if (!this.headless) this.dock.renderCalls(); }

  // en multijugador la salida espera a que todos los muros estén listos
  startBtn() {
    const n = this.app.managers?.length || 1, ready = this.sim.gridReady?.size || 0;
    if (this.sim.gridReady?.has(this.teamId)) return `<button class="startBtn" disabled>Esperando a los demás (${ready}/${n})</button>`;
    return `<button data-a="start" class="startBtn">${n > 1 ? `Listo para la salida (${ready}/${n})` : 'Dar la salida'}</button>`;
  }
  stopBtn(c) {
    const nx = this.chosenComp(c, null);
    const v = c.mgr.stopNow ? '' : ` data-v="${nx}"`;
    return `<div class="row"><button data-a="stop" data-i="${c.i}"${v} class="${c.mgr.stopNow ? 'on' : ''}">${c.mgr.stopNow ? 'Cancelar la parada' : 'Parar en esta vuelta'} ${tyre(nx)}</button></div>`;
  }

  // ------------------------------------------------------------------ garaje
  renderGarage(force) {
    if (!this.gOpen) return;
    const c = this.car, T = [['strat', 'Estrategia'], ['setup', 'Reglaje'], ['perf', 'Rendimiento'], ['radar', 'Radar']];
    const body = this.gTab === 'strat' ? this.stratHTML(c) : this.gTab === 'setup' ? this.setupHTML(c) : this.gTab === 'perf' ? this.perfHTML() : this.radar(true);
    const html = `<div class="gh"><b>Garaje</b><div class="gt">${T.map(([v, l]) => `<button data-a="gtab" data-v="${v}" class="${this.gTab === v ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="gd">${this.gTab === 'perf' ? '' : this.cars.map((x, k) => `<button data-a="sel" data-v="${k}" class="${k === this.sel ? 'on' : ''}"><span class="bar" style="background:${x.team.c1}"></span>${x.code}</button>`).join('')}</div>
      <button data-a="gclose" class="x" title="Cerrar (Esc)">Cerrar</button></div><div class="gb">${body}</div>`;
    if (force || html !== this.gHTML) { this.gHTML = html; this.gel.innerHTML = html; }
  }

  stratHTML(c) {
    const sim = this.sim, N = sim.raceLaps, P = this.drag?.car === c ? this.drag.P : this.plan(c), st = P.st, proj = this.project(c, P);
    const W = 720, H = 236, x0 = 34, xw = W - 50, X = (l) => x0 + (l / N) * xw, yT = 40, yH = 160, Y = (w) => yT + yH * (1 - Math.min(1.1, w) / 1.1);
    const { from, fraction, initial, wear } = this.planState(c, P.live);
    const now = P.live && !this.onGrid() ? from + fraction : null;
    let svg = `<svg viewBox="0 0 ${W} ${H}" class="stc">`;
    // precipicio y rejilla
    svg += `<rect x="${x0}" y="${Y(1.1)}" width="${xw}" height="${Y(CLIFF) - Y(1.1)}" class="cliff"/><text x="${x0 + 4}" y="${Y(CLIFF) - 4}" class="cl">caída de agarre (+${Math.round(CLIFF * 100)} %)</text>`;
    for (const w of [0, 0.25, 0.5, 0.75, 1]) svg += `<line x1="${x0}" x2="${x0 + xw}" y1="${Y(w)}" y2="${Y(w)}" class="gl"/><text x="${x0 - 6}" y="${Y(w) + 3}" class="ax" text-anchor="end">${w * 100}</text>`;
    const step = N > 20 ? 5 : 2;
    for (let l = 0; l <= N; l += step) svg += `<text x="${X(l)}" y="${H - 6}" class="ax" text-anchor="middle">${l}</text>`;
    // tandas
    st.forEach((s, k) => {
      const col = COMPOUNDS[s.c].color, past = P.live && !this.onGrid() && k < c.stint, sel = this.stSel === k;
      svg += `<rect data-a="stsel" data-v="${k}" x="${X(s.from) + 1}" y="6" width="${Math.max(2, X(s.to) - X(s.from) - 2)}" height="24" rx="6" fill="${col}" class="sb ${past ? 'past' : ''} ${sel ? 'sel' : ''}"/>`;
      svg += `<text x="${(X(s.from) + X(s.to)) / 2}" y="22" class="sl" text-anchor="middle" pointer-events="none">${COMPOUNDS[s.c].name}, ${s.to - s.from} v</text>`;
      // curva de desgaste
      let d = '', dr = '', prev = null;
      for (let l = s.from + 1; l <= s.to; l++) {
        const p = proj[l]; if (!p) continue;
        const pt = `${X(l).toFixed(1)},${Y(p.w).toFixed(1)}`;
        if (p.real) dr += (dr ? 'L' : `M${X(l - 1).toFixed(1)},${Y(prev ?? (k === 0 ? initial : 0)).toFixed(1)}L`) + pt;
        else if (now != null && l === from + 1 && k === c.stint) {
          const here = `${X(now).toFixed(1)},${Y(wear).toFixed(1)}`;
          if (fraction > 0) dr += (dr ? 'L' : `M${X(from)},${Y(k === 0 ? initial : 0)}L`) + here;
          d = `M${here}L${pt}`;
        } else d += (d ? 'L' : `M${X(l - 1).toFixed(1)},${Y(prev ?? (k === 0 ? initial : 0)).toFixed(1)}L`) + pt;
        prev = p.w;
      }
      if (dr) svg += `<path d="${dr}" stroke="${col}" class="wr"/>`;
      if (d) svg += `<path d="${d}" stroke="${col}" class="we"/>`;
      const end = proj[s.to]; if (end) svg += `<text x="${X(s.to) - 4}" y="${Y(end.w) - 6}" class="wl ${end.w > 0.85 ? 'bad' : end.w > CLIFF ? 'warn' : ''}" text-anchor="end">${Math.round(end.w * 100)}%</text>`;
    });
    // paradas (se arrastran)
    st.slice(0, -1).forEach((s, k) => {
      const ed = !(P.live && !this.onGrid() && k < c.stint), x = X(s.to);
      svg += `<line x1="${x}" x2="${x}" y1="32" y2="${yT + yH}" class="sp"/>`;
      if (ed) svg += `<g data-a="stdrag" data-v="${k}" class="hd"><rect x="${x - 14}" y="${yT + yH - 4}" width="28" height="22" rx="6"/><text x="${x}" y="${yT + yH + 11}" text-anchor="middle">V${s.to}</text></g>`;
      else svg += `<text x="${x}" y="${yT + yH + 11}" text-anchor="middle" class="ax">V${s.to}</text>`;
    });
    if (now != null) svg += `<line x1="${X(Math.max(0, now))}" x2="${X(Math.max(0, now))}" y1="2" y2="${yT + yH}" class="now"/><text x="${X(Math.max(0, now)) + 4}" y="${yT + 10}" class="nowt">Ahora</text>`;
    svg += '</svg>';
    // controles
    const k = this.stSel != null && st[this.stSel] ? this.stSel : null;
    const canC = k != null && this.canComp(c, P, k);
    const sug = this.suggest(c), cur = this.cost(c, now != null ? st.slice(c.stint) : st, wear, from, this.rates(c, from, fraction));
    const diff = sug ? cur - sug.t : 0;
    const maxW = Math.max(...proj.filter(Boolean).filter((p) => !p.real).map((p) => p.w), 0);
    const dryUsed = new Set(st.map((x) => x.c).filter((x) => !COMPOUNDS[x].wet)), wetRace = st.some((x) => COMPOUNDS[x.c].wet) || (sim.wx?.line ?? 0) > 0.2;
    const ctl = `<div class="sctl">
      <div class="sg"><span class="k">${k == null ? 'Toca una tanda para cambiar su goma' : `Tanda ${k + 1}${canC ? '' : ' (ya montada)'}`}</span>
        <div class="row tyres">${TYRES.map((t) => `<button data-a="stc" data-k="${k}" data-v="${t}" style="--tc:${COMPOUNDS[t].color}" class="${k != null && st[k].c === t ? 'on' : ''}" ${canC ? '' : 'disabled'}>${t}</button>`).join('')}</div></div>
      <div class="sg"><span class="k">Paradas</span><div class="row"><button data-a="stadd">Añadir</button><button data-a="stdel" data-v="${k != null && k > 0 ? k - 1 : st.length - 2}" ${st.length > 1 && st.length - 1 > P.k0 ? '' : 'disabled'}>Quitar</button><button data-a="stsug" title="El mejor plan según el desgaste medido">Sugerido</button></div></div>
      ${P.live && !this.onGrid() && !c.inPit && !c.retired && !c.finished ? `<div class="sg"><span class="k">Ahora</span>${this.stopBtn(c)}</div>` : ''}
    </div>`;
    const info = `<div class="sinfo">
      <span><b>${st.length - 1}</b> ${st.length === 2 ? 'parada' : 'paradas'}, ${st.map((x) => x.c).join(' → ')}</span>
      <span>Desgaste máx. previsto <b class="${maxW > 0.85 ? 'bad' : maxW > CLIFF ? 'warn' : ''}">${Math.round(maxW * 100)} %</b></span>
      <span>${sug ? (Math.abs(diff) < 0.3 ? '<b>Igual que el sugerido</b>' : `<b class="${diff > 3 ? 'warn' : ''}">≈ ${diff > 0 ? '+' : '−'}${nf(Math.abs(diff))} s</b> frente al sugerido (${sug.st.map((x) => x.c).join('-')})`) : ''}</span>
      ${!wetRace && dryUsed.size < 2 ? '<span class="bad">Con un solo compuesto en seco quedaría descalificado</span>' : ''}
    </div>`;
    const title = P.live ? (this.onGrid() ? `Plan de carrera de ${c.drv.last}, antes de la salida` : `Plan de carrera de ${c.drv.last}, vuelta ${Math.min(N, Math.max(1, c.lap + 1))}/${N}`) : `Borrador del plan de carrera de ${c.drv.last}, ${N} vueltas`;
    const note = P.live ? (this.onGrid() ? 'Arrastra una parada para moverla. Sale con la goma de la primera tanda.' : 'Arrastra una parada para moverla. El coche solo entra cuando se lo pides. Línea continua, desgaste real; discontinua, previsto.')
      : 'Se usará en la carrera. El desgaste sale de las vueltas que haga tu equipo.';
    return `<div class="gtitle"><b>${title}</b><span>${note}</span></div>${svg}${info}${ctl}${this.plansHTML(c, P, N, cur)}${this.aroundHTML(c, N)}${this.onGrid() ? this.startBtn() : ''}`;
  }
  // planes posibles uno debajo de otro, en la misma escala de vueltas y con la diferencia de tiempo
  plansHTML(c, P, N, cur) {
    if (c.retired || c.finished) return '';
    const list = this.plans(c); if (!list.length) return '';
    const rest = P.live && !this.onGrid() ? P.st.slice(c.stint) : P.st, best = Math.min(cur, list[0].t), same = (st) => st.length === rest.length && st.every((x, k) => x.c === rest[k].c && x.to === rest[k].to);
    const row = (st, t, k) => `<div class="pl ${k < 0 ? 'cur' : ''}"><span class="n">${k < 0 ? 'Tu plan' : `${st.length - 1} ${st.length === 2 ? 'parada' : 'paradas'}`}</span><span class="b">${st.map((x) => `<i style="left:${(x.from / N) * 100}%;width:${((x.to - x.from) / N) * 100}%;background:${COMPOUNDS[x.c].color}">${x.c}${x.to < N ? `<em>V${x.to}</em>` : ''}</i>`).join('')}</span>
      <span class="d">${t - best < 0.05 ? (k < 0 || k === 0 && cur - best >= 0.05 ? 'El más rápido' : 'Igual') : `+${nf(t - best)} s`}</span>${k < 0 ? '<span class="u"></span>' : same(st) ? '<span class="u">Es el tuyo</span>' : `<button data-a="stuse" data-v="${k}" data-i="${c.i}" ${c.inPit ? 'disabled' : ''}>Usar</button>`}</div>`;
    return `<div class="gtitle sub"><b>Comparar planes</b><span>Tiempo total previsto con la goma y las paradas, sin tráfico.</span></div><div class="plans">${row(rest, cur, -1)}${list.map((p, k) => row(p.st, p.t, k)).join('')}</div>`;
  }
  // lo que llevan los rivales más cercanos: goma, vueltas que tiene y paradas hechas
  aroundHTML(c, N) {
    if (!this.race() || this.onGrid() || c.retired) return '';
    const o = this.sim.raceOrder || [], k = o.indexOf(c), near = o.slice(Math.max(0, k - 3), k + 4).filter((x) => !x.retired); if (near.length < 2) return '';
    const rows = near.map((x) => {
      const st = x.strategy?.stints.slice(0, x.stint + 1) || [], g = x === c ? 0 : o.indexOf(x) < k ? this.sim.gapTo(c, x) : this.sim.gapTo(x, c);
      return `<div class="pl ${x === c ? 'cur' : ''}"><span class="n">${o.indexOf(x) + 1}. ${x.code}</span><span class="b">${st.map((s, j) => { const to = j === x.stint ? Math.max(s.from + 0.6, x.lap) : s.to; return `<i style="left:${(s.from / N) * 100}%;width:${(Math.max(0, to - s.from) / N) * 100}%;background:${COMPOUNDS[s.c].color}">${s.c}</i>`; }).join('')}</span><span class="d">${x === c ? '' : `${o.indexOf(x) < k ? '+' : '−'}${nf(g)} s`}</span><span class="u">${x.tyre.age === 1 ? '1 vuelta' : `${x.tyre.age} vueltas`}</span></div>`;
    }).join('');
    return `<div class="gtitle sub"><b>Los de alrededor</b><span>Lo que han hecho hasta ahora y las vueltas que lleva su goma. No se sabe cuándo pararán.</span></div><div class="plans">${rows}</div>`;
  }

  setupHTML(c) {
    const sim = this.sim, ok = this.canSetup(c), M = c.mgr, race = this.race();
    const lock = ok ? '' : `<p class="lock">${race ? 'Durante la carrera el reglaje no se toca: solo en la parrilla, antes de la salida.' : c.out ? 'Eliminado: el coche ya no sale.' : 'El reglaje solo se cambia con el coche en el garaje. Llámalo a boxes.'}</p>`;
    const count = progress(this.cars), showLab = isFP(sim.session?.id) || Object.keys(count.trim).length > 0;
    const seg = (a, opts, cur) => `<div class="row seg">${opts.map(([v, l]) => {
      const n = count[a][v] || 0;
      const badge = showLab ? `<small>${n === 3 ? 'Aprendido' : n + '/3'}</small>` : '';
      return `<button data-a="${a}" data-v="${v}" data-i="${c.i}" class="${cur === v ? 'on' : ''}" ${ok ? '' : 'disabled'}><b>${l}</b>${badge}</button>`;
    }).join('')}</div>`;
    const tr = c.trim || 0, su = c.susp || 0;
    let html = `<div class="gtitle"><b>Reglaje de ${esc(c.drv.last)}</b><span>${race ? 'Se fija en la parrilla.' : 'Las vueltas reales y los mapas de reglajes están en Rendimiento.'}</span></div>${lock}
      <div class="sset"><div class="sh"><b>Alerón</b><span>${tr > 0 ? `Más carga: +${nf(tr * 7, 1)} % de apoyo en curva, −${nf(tr * 18, 0)} km/h de punta (cuesta adelantar)` : tr < 0 ? `Menos carga: +${nf(-tr * 16, 0)} km/h de punta (adelanta y defiende mejor), −${nf(-tr * 7, 1)} % de apoyo en curva` : 'Equilibrado'}</span></div>${seg('trim', TRIMS, tr)}</div>
      <div class="sset"><div class="sh"><b>Suspensión</b><span>${su > 0 ? 'Dura: +5 % de carga en las rápidas y −1 % de agarre mecánico. Gasta un 10 % más de goma' : su < 0 ? 'Blanda: +1 % de agarre mecánico y −5 % de carga. Gasta un 10 % menos de goma' : 'Media'}</span></div>${seg('susp', SUSPS, su)}</div>`;
    if (!race) {
      const can = c.state === 'garage' && sim.session?.phase === 'run' && !c.out;
      const wi = !isFP(sim.session?.id) && windInfo(sim), A = wi && (wi.cost > 0.1 || M.wait) ? wi : null;   // arena en la pista: salir ya o esperar
      const used = c.tyre.c === M.next.c && c.tyre.wear > 0;
      html += `<div class="gtitle sub"><b>Próxima salida</b><span>Neumático, juego y programa de vueltas.</span></div>
        <div class="sset"><div class="sh"><b>Neumático</b><span>${COMPOUNDS[M.next.c].name}${M.next.fresh || !used ? ', juego nuevo' : `, usado (${Math.round((1 - c.tyre.wear) * 100)} % de goma)`}</span></div>
          <div class="row tyres">${TYRES.map((t) => `<button data-a="ntyre" data-v="${t}" data-i="${c.i}" style="--tc:${COMPOUNDS[t].color}" class="${M.next.c === t ? 'on' : ''}">${t}</button>`).join('')}
          <span class="sp2"></span><div class="row seg mini"><button data-a="nfresh" data-v="1" data-i="${c.i}" class="${M.next.fresh || !used ? 'on' : ''}"><b>Nuevo</b></button><button data-a="nfresh" data-v="0" data-i="${c.i}" class="${!M.next.fresh && used ? 'on' : ''}" ${used ? '' : 'disabled'}><b>Usado</b></button></div></div></div>
        <div class="sset"><div class="sh"><b>Programa</b><span>${{ quali: 'Vuelta de salida y cada lanzada con su vuelta para enfriar. Poca gasolina.', long: 'Vueltas seguidas a ritmo (sirve para medir el desgaste).', free: 'Vueltas seguidas hasta que le llames a boxes.' }[M.next.kind]}</span></div>
          <div class="row seg">${Object.entries(PROG_N).map(([v, l]) => `<button data-a="nprog" data-v="${v}" data-i="${c.i}" class="${M.next.kind === v ? 'on' : ''}"><b>${l}</b></button>`).join('')}</div>
          <div class="row laps">${M.next.kind === 'free' ? '<span class="k">Sin límite de vueltas</span>' : `<button data-a="nlaps" data-v="-1" data-i="${c.i}" ${M.next.laps <= 1 ? 'disabled' : ''}>−</button><b>${prog(M.next).laps}</b><button data-a="nlaps" data-v="1" data-i="${c.i}" ${M.next.laps >= 30 ? 'disabled' : ''}>+</button><span class="k">${M.next.kind === 'quali' ? (prog(M.next).laps === 1 ? 'lanzada' : 'lanzadas') : 'vueltas'}</span>`}
            <span class="k fu">${prog(M.next).fuel + (M.next.kind === 'quali' && M.next.repeat ? 4 : 0)} kg de gasolina${M.next.kind === 'free' ? '' : `, unos ${Math.round(((M.next.kind === 'quali' ? prog(M.next).laps * 2 : prog(M.next).laps) + 2) * (isFinite(c.best) ? c.best : 90) / 60)} min`}</span></div></div>
        ${M.next.kind === 'quali' ? `<div class="sset two"><div><div class="sh"><b>Vuelta de enfriamiento</b><span>${M.next.cool ? 'tras cada lanzada' : 'lanzadas seguidas'}</span></div>
            <div class="row seg mini"><button data-a="ncool" data-v="1" data-i="${c.i}" class="${M.next.cool ? 'on' : ''}"><b>Sí</b></button><button data-a="ncool" data-v="0" data-i="${c.i}" class="${M.next.cool ? '' : 'on'}"><b>No</b></button></div></div>
          <div><div class="sh"><b>Lanzada con error o tráfico</b><span>${M.next.repeat ? 'la repite (te avisa)' : 'cuenta igual'}</span></div>
            <div class="row seg mini"><button data-a="nrep" data-v="1" data-i="${c.i}" class="${M.next.repeat ? 'on' : ''}"><b>Repetir</b></button><button data-a="nrep" data-v="0" data-i="${c.i}" class="${M.next.repeat ? '' : 'on'}"><b>Contar</b></button></div></div></div>
          <p class="leg">En pista puedes elegir en el muro si la siguiente vuelta es lanzada o para enfriar.</p>` : ''}
        ${M.owed || M.simLaps ? `<div class="simrow"><p class="leg">Simulador del equipo: ${M.owed ? `<b>${M.owed} vueltas de aprendizaje pendientes</b> de las tandas en modo consistente. Se aplican al salir en modo «Aprende», al acabar la sesión o ahora. Mientras sigas en modo consistente, todas las tandas se comparan con el mismo piloto.` : 'al día.'} ${M.simLaps} vueltas hechas en total.</p>${M.owed ? `<button data-a="simnow" data-i="${c.i}" class="btn ghost">Aplicar ahora</button>` : ''}</div>` : ''}
        ${isFP(sim.session?.id) ? `<div class="sset"><div class="sh"><b>Piloto</b><span>${M.next.test ? 'Modo consistente: conduce igual todas las vueltas (no prueba nada en pista). Las vueltas con tráfico quedan marcadas y no cuentan. Lo que no aprende en pista lo recupera luego en el simulador del equipo. Con pelea agresiva no cede y se quita a los lentos.' : 'Aprende: prueba trazadas y frenadas en pista (mejora, pero sus vueltas varían).'}</span></div>
          <div class="row seg"><button data-a="ntest" data-v="0" data-i="${c.i}" class="${M.next.test ? '' : 'on'}"><b>Aprende</b><small>mejora cada vuelta</small></button><button data-a="ntest" data-v="1" data-i="${c.i}" class="${M.next.test ? 'on' : ''}"><b>Modo consistente</b><small>vueltas iguales</small></button></div></div>` : ''}
        <button data-a="go" data-i="${c.i}" class="startBtn" ${can ? '' : 'disabled'}>${c.state === 'garage' ? 'Salir a pista' : 'En pista'}${can && A ? ` (arena: ~+${nf(A.cost)} s)` : ''}</button>
        ${can && A ? `<div class="row seg waitSand"><button data-a="${M.wait ? 'qstay' : 'qwait'}" data-i="${c.i}" class="${M.wait ? 'on' : ''}"><b>Que limpien otros</b><small>${M.wait ? 'esperando: sale solo al limpiarse; pulsa para cancelar' : 'sale solo cuando la barran o si se acaba el tiempo'}</small></button></div>` : ''}`;
    } else if (this.onGrid()) html += this.startBtn();
    return html;
  }

  // rendimiento real: tiempo de vuelta (corregido por gasolina) frente al desgaste, por compuesto, y por reglaje
  // vueltas de los pilotos elegidos y de las sesiones elegidas (all = también las no válidas y en mojado)
  perfLaps(all = false) {
    const cars = this.pf === 'all' ? this.cars : this.cars.filter((c) => c.code === this.pf), out = [];
    const sOk = (s) => this.ps === 'all' || (this.ps === 'Q' ? s[0] === 'Q' : s === this.ps);
    for (const c of cars) c.mgr.laps.forEach((l, k) => { if (sOk(l.s) && (all || (usable(l) && condOf(l) === this.pw && (this.pt === 'all' || l.test)))) out.push({ ...l, car: c, k }); });
    return out;
  }
  perfHTML() {
    const seg = (a, cur, opts) => `<div class="row seg mini">${opts.map(([v, l]) => `<button data-a="${a}" data-v="${v}" class="${cur === v ? 'on' : ''}"><b>${l}</b></button>`).join('')}</div>`;
    // (antes cuatro filas de botones sin nombre: arriba la vista; debajo los filtros con su etiqueta, y solo las sesiones
    // que ya tienen vueltas y «Mojado» si las hay)
    const all = this.cars.flatMap((c) => c.mgr.laps), has = (f) => all.some(f);
    const sess = [['all', 'Todas'], ['FP', 'Libres 1'], ['FP2', 'Libres 2'], ['FP3', 'Libres 3'], ['Q', 'Clasif.'], ['RACE', 'Carrera']].filter(([v]) => v === 'all' || has((l) => (v === 'Q' ? l.s[0] === 'Q' : l.s === v)));
    if (!sess.some(([v]) => v === this.ps)) this.ps = 'all';
    const wetToo = has((l) => condOf(l) === 'wet'); if (!wetToo) this.pw = 'dry';
    const grp = (k, html) => `<div class="pgr"><span class="k">${k}</span>${html}</div>`;
    const filt = `<div class="pview">${seg('pv', this.pv, [['chart', 'Gráfica'], ['cmp', 'Comparar'], ['laps', 'Vueltas'], ['map', 'Mapas']])}</div>
      ${this.pv !== 'map' && all.length ? `<div class="pfil">${grp('Piloto', seg('pf', this.pf, [['all', 'Los dos'], ...this.cars.map((c) => [c.code, c.code])]))}${sess.length > 2 ? grp('Sesión', seg('ps', this.ps, sess)) : ''}${this.pv !== 'laps' && wetToo ? grp('Pista', seg('pw', this.pw, [['dry', 'Seco'], ['wet', 'Mojado']])) : ''}</div>` : ''}`;
    const sub = { chart: 'Tiempo de vuelta frente al desgaste, por goma.', cmp: 'Vueltas reales de cada piloto. Para comparar en las mismas condiciones, abre Mapas.', laps: 'Todas las vueltas hechas, también las que no cuentan (y por qué).', map: 'Comparación por tramo en las mismas condiciones (seco, medios, 20 kg).' }[this.pv];
    const head = `<div class="gtitle"><b>${this.pv === 'map' ? 'Mapas de reglajes' : 'Rendimiento real'}</b><span>${sub}${this.pv === 'map' ? '' : ' Tiempos corregidos por gasolina y por la goma que va dejando la pista.'}</span></div>${filt}`;
    if (this.pv === 'map') return head + this.lab.html(this.sim.T, this.car, progress(this.cars), this.lab.key === 'trim' ? TRIMS : SUSPS);
    if (this.pv === 'laps') return head + this.lapsTable();
    if (this.pv === 'cmp') return head + this.compareTable();
    const laps = this.perfLaps();
    if (laps.length < 2) return head + `<p class="lock">Aún no hay vueltas limpias ${this.pw === 'dry' ? 'en seco' : 'en mojado (con intermedios o lluvia)'} con este filtro. Sal a pista en libres (una tanda larga mide el desgaste de cada goma).</p>`;
    const W = 720, H = 220, x0 = 58, xw = W - 76, yT = 10, yH = H - 40;
    const ts = laps.map((l) => l.tf).sort((a, b) => a - b), tMin = ts[0] - 0.2, tMax = Math.min(ts[ts.length - 1], ts[Math.floor(ts.length * 0.92)] + 1) + 0.2;
    const wMax = Math.max(0.5, ...laps.map((l) => l.w0)) + 0.05;
    const X = (w) => x0 + (w / wMax) * xw, Y = (t) => yT + ((Math.min(tMax, t) - tMin) / (tMax - tMin)) * yH;
    let svg = `<svg viewBox="0 0 ${W} ${H}" class="pfc">`;
    for (let k = 0; k <= 4; k++) { const t = tMin + ((tMax - tMin) * k) / 4; svg += `<line x1="${x0}" x2="${x0 + xw}" y1="${Y(t)}" y2="${Y(t)}" class="gl"/><text x="${x0 - 6}" y="${Y(t) + 3}" class="ax" text-anchor="end">${fmt(t)}</text>`; }
    for (let w = 0; w <= wMax; w += 0.1) svg += `<text x="${X(w)}" y="${H - 14}" class="ax" text-anchor="middle">${Math.round(w * 100)}%</text>`;
    svg += `<text x="${x0 + xw}" y="${H - 2}" class="ax" text-anchor="end">desgaste al empezar la vuelta →</text>`;
    if (CLIFF < wMax) svg += `<rect x="${X(CLIFF)}" y="${yT}" width="${X(wMax) - X(CLIFF)}" height="${yH}" class="cliff"/>`;
    const rows = [];
    for (const c of TYRES) {
      const L = laps.filter((l) => l.c === c); if (!L.length) continue;
      const col = COMPOUNDS[c].color;
      for (const l of L) svg += `<circle cx="${X(l.w0).toFixed(1)}" cy="${Y(l.tf).toFixed(1)}" r="4" fill="${l.s === 'RACE' ? 'none' : col}" stroke="${col}" stroke-width="1.6" opacity="0.9"><title>${l.car.code} ${l.s} V${l.lap}, ${fmt(l.t)} (${fmt(l.tf)} corregido), ${Math.round(l.w0 * 100)} %</title></circle>`;
      // recta por mínimos cuadrados (tiempo frente a desgaste)
      let sl = NaN;
      if (L.length >= 3) {
        const n = L.length, sx = L.reduce((a, l) => a + l.w0, 0), sy = L.reduce((a, l) => a + l.tf, 0), sxx = L.reduce((a, l) => a + l.w0 * l.w0, 0), sxy = L.reduce((a, l) => a + l.w0 * l.tf, 0);
        const den = n * sxx - sx * sx;
        if (den > 1e-6 && Math.max(...L.map((l) => l.w0)) - Math.min(...L.map((l) => l.w0)) > 0.08) {
          sl = (n * sxy - sx * sy) / den; const b0 = (sy - sl * sx) / n, a0 = Math.min(...L.map((l) => l.w0)), a1 = Math.max(...L.map((l) => l.w0));
          svg += `<line x1="${X(a0)}" x2="${X(a1)}" y1="${Y(b0 + sl * a0)}" y2="${Y(b0 + sl * a1)}" stroke="${col}" class="fit"/>`;
        }
      }
      const wl = this.wpl(this.car, c), life = Math.floor(CLIFF / wl);
      const fresh = L.filter((l) => l.w0 < 0.2).map((l) => l.tf);
      rows.push(`<tr><td>${tyre(c)} ${COMPOUNDS[c].name}</td><td class="num">${L.length}</td><td class="num">${fmt(Math.min(...L.map((l) => l.tf)))}</td><td class="num">${fresh.length ? fmt(med(fresh)) : '—'}</td>
        <td class="num">${isFinite(sl) ? `${sl / 10 >= 0 ? '+' : '−'}${nf(Math.abs(sl / 10), 2)} s` : '—'}</td><td class="num">${COMPOUNDS[c].wet ? '—' : `${nf(wl * 100)} %`}</td><td class="num">${COMPOUNDS[c].wet ? '—' : `${life} v`}</td></tr>`);
    }
    svg += '</svg>';
    const tbl = `<table class="pt"><thead><tr><th>Goma</th><th class="num">Vueltas</th><th class="num">Mejor</th><th class="num">Media nueva</th><th class="num">Por cada 10 %</th><th class="num">Desgaste/v en carrera</th><th class="num">Hasta el ${Math.round(CLIFF * 100)} %</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
    return head + svg + `<p class="leg">Puntos rellenos: libres y clasificación. Huecos: carrera. En rojo, más del ${Math.round(CLIFF * 100)} % de desgaste.</p>` + tbl;
  }

  // desgaste de la vuelta pasado a «vuelta de carrera» (en libres y clasificación la goma se gasta a ritmo de 20 vueltas)
  wearRace(l) { return ((l.w1 - l.w0) * (l.s === 'RACE' ? this.sim.raceLaps : 20)) / this.sim.raceLaps; }

  // agrupa las vueltas válidas de cada piloto por reglaje, goma, ritmo o todo junto. Por piloto: la conclusión en una frase y
  // una fila por opción con cada vuelta como un punto en un eje de tiempo común (marca grande: media de sus 3 mejores)
  compareTable() {
    const laps = this.perfLaps();
    const DIM = { setup: 'Reglaje', c: 'Goma', pace: 'Ritmo', ers: 'Batería', all: 'Todo junto' };
    const ctl = `<div class="cmpctl"><span class="k">Comparar por</span><div class="row seg mini">${Object.entries(DIM).map(([v, l]) => `<button data-a="pg" data-v="${v}" class="${this.pg === v ? 'on' : ''}"><b>${l}</b></button>`).join('')}</div>
      <div class="row seg mini">${[['all', 'Todas las vueltas'], ['test', 'Solo consistentes']].map(([v, l]) => `<button data-a="pt" data-v="${v}" class="${this.pt === v ? 'on' : ''}"><b>${l}</b></button>`).join('')}</div></div>`;
    if (!laps.length) return ctl + `<p class="lock">Aún no hay vueltas limpias ${this.pw === 'dry' ? 'en seco' : 'en mojado (con intermedios o lluvia)'} con este filtro.</p>`;
    const key = (l) => ({ setup: `${l.trim}|${l.susp}`, c: l.c, pace: l.pace, ers: l.ers, all: `${l.c}|${l.trim}|${l.susp}|${l.pace}|${l.ers}` }[this.pg]);
    const name = (l) => ({ setup: `Alerón ${TRIM_N[l.trim].toLowerCase()}, susp. ${SUSP_N[l.susp].toLowerCase()}`, c: `${tyre(l.c)} ${COMPOUNDS[l.c].name}`, pace: PACE_N[l.pace], ers: ERS_N[l.ers], all: `${tyre(l.c)} ${TRIM_N[l.trim]}/${SUSP_N[l.susp]}, ${PACE_N[l.pace]}, ${ERS_N[l.ers]}` }[this.pg]);
    const plain = (l) => name(l).replace(/<[^>]+>/g, '').replace(/^\s*[SMHIW]\s+/, '').trim();
    let html = ctl;
    for (const car of this.cars) {
      const L = laps.filter((l) => l.car === car); if (!L.length) continue;
      const g = new Map(); for (const l of L) { const k = key(l); if (!g.has(k)) g.set(k, []); g.get(k).push(l); }
      const rows = [...g.values()].map((v) => {
        const t = v.map((l) => l.tf).sort((a, b) => a - b), top = t.slice(0, 3), ws = v.map((l) => this.wearRace(l)).filter((x) => x > 0);
        return { v, n: name(v[0]), p: plain(v[0]), cnt: v.length, best: t[0], top: top.reduce((a, x) => a + x, 0) / top.length, wear: ws.length ? med(ws) : NaN, few: v.length < 3 };
      }).sort((a, b) => a.top - b.top);
      const ref = rows[0].top, lo = Math.min(...L.map((l) => l.tf)) - 0.15, hi = Math.max(lo + 1.2, Math.min(Math.max(...rows.map((r) => r.top)) + 1.2, Math.max(...L.map((l) => l.tf)) + 0.15));
      const X = (t) => Math.max(0, Math.min(100, ((t - lo) / (hi - lo)) * 100));
      // ¿ha aprendido el piloto entre unas opciones y otras? (entonces parte de la diferencia es eso, no la opción)
      const kn = rows.map((r) => r.v.map((l) => l.know ?? 0)), learnt = rows.length > 1 && Math.max(...kn.flat()) - Math.min(...kn.flat()) >= 3 ? Math.max(...kn.flat()) - Math.min(...kn.flat()) : 0;
      const verdict = rows.length < 2 ? `Solo has probado <b>${rows[0].n}</b>: prueba otra opción para comparar.`
        : `Mejor ${DIM[this.pg].toLowerCase()}: <b>${rows[0].n}</b>, ${nf(rows[1].top - ref, 2)} s por vuelta más rápido que ${rows[1].p}${rows[0].few || rows[1].few ? ' <span class="few">(pocas vueltas: tómalo con cuidado)</span>' : ''}.${learnt ? `<br><span class="few">Ojo: entre estas tandas el piloto ha aprendido (${learnt} mejoras); parte de la diferencia es eso. Para comparar limpio, tandas seguidas en modo consistente.</span>` : ''}`;
      const step = hi - lo > 4 ? 1 : hi - lo > 2 ? 0.5 : 0.25, ticks = [];
      for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) ticks.push(`<i style="left:${X(t)}%"><span>${fmt(t)}</span></i>`);
      html += `<div class="cmp" style="--tcol:${car.team.c1}"><div class="cmph"><span class="bar" style="background:${car.team.c1}"></span><b>${esc(car.drv.last)}</b><span class="k">${L.length} vueltas válidas</span></div>
        <p class="verd">${verdict}</p>
        <div class="crow axis"><div class="cl"></div><div class="ct">${ticks.join('')}</div><div class="cd"></div></div>
        ${rows.map((r, i) => `<div class="crow ${i === 0 ? 'best' : ''}"><div class="cl"><b>${r.n}</b><small>${r.cnt} ${r.cnt === 1 ? 'vuelta' : 'vueltas'}${isFinite(r.wear) ? `, desgaste ${nf(r.wear * 100)} %/v` : ''}</small></div>
          <div class="ct">${r.v.map((l) => `<i class="dot" style="left:${X(l.tf)}%" title="${l.s} V${l.lap}, ${fmt(l.tf)}"></i>`).join('')}<i class="avg" style="left:${X(r.top)}%" title="Media de sus 3 mejores: ${fmt(r.top)}"></i></div>
          <div class="cd">${i === 0 ? '<b>Mejor</b>' : `+${nf(r.top - ref, 2)} s`}<small>${fmt(r.top)}</small></div></div>`).join('')}
      </div>`;
    }
    return html + '<p class="leg">Cada punto es una vuelta (corregida por gasolina y por la goma de la pista); la marca grande es la media de sus 3 mejores, que es lo que se compara. Si el piloto aprende entre tandas, mejora solo: para comparar de verdad, tandas en modo consistente.</p>';
  }

  // lista de todas las vueltas, con sectores, reglaje y por qué no cuenta si no cuenta; cada piloto en su bloque
  lapsTable() {
    const L = this.perfLaps(true);
    const seg = `<div class="row seg mini pg">${[['order', 'En orden'], ['fast', 'Más rápidas']].map(([v, l]) => `<button data-a="po" data-v="${v}" class="${this.po === v ? 'on' : ''}"><b>${l}</b></button>`).join('')}<span class="k">${L.length} vueltas</span></div>`;
    if (!L.length) return seg + '<p class="lock">Aún no hay vueltas con este filtro.</p>';
    const sesN = (s) => ({ FP: 'Libres 1', FP2: 'Libres 2', FP3: 'Libres 3', RACE: 'Carrera' }[s] || s);
    const block = (car) => {
      const CL = L.filter((l) => l.car === car); if (!CL.length) return '';
      let best = null; const b = [Infinity, Infinity, Infinity];
      for (const l of CL) if (usable(l)) { if (!best || l.tf < best.tf) best = l; l.sec?.forEach((x, k) => { if (x > 0 && x < b[k]) b[k] = x; }); }
      const rows = (this.po === 'fast' ? CL.slice().sort((a, b2) => usable(b2) - usable(a) || a.tf - b2.tf) : CL.slice().reverse()).slice(0, 120);
      let prevS = null;
      const body = rows.map((l) => {
        const ok = usable(l), isBest = best === l;
        const sec = [0, 1, 2].map((k) => { const x = l.sec?.[k]; return `<td class="num ${ok && x > 0 && x <= b[k] ? 'pb' : ''}">${x > 0 ? nf(x, 3) : '—'}</td>`; }).join('');
        const sep = this.po === 'order' && l.s !== prevS ? `<tr class="ses"><td colspan="16">${sesN(l.s)}</td></tr>` : ''; prevS = l.s;
        return sep + `<tr class="${ok ? '' : 'off'} ${isBest ? 'best' : ''}">${this.po === 'fast' ? `<td>${sesN(l.s)}</td>` : ''}<td class="num">${l.lap}</td><td>${tyre(l.c)} <small>${l.age} v</small></td>
          <td class="num ${condOf(l) === 'wet' ? 'wetc' : ''}">${Math.round(waterOf(l) * 100)} %</td><td class="num">${Math.round(l.w0 * 100)} %</td><td class="num">${l.fuel != null ? Math.round(l.fuel) : '—'}</td><td>${TRIM_N[l.trim]}</td><td>${SUSP_N[l.susp]}</td><td>${PACE_N[l.pace]}</td><td>${ERS_N[l.ers]}</td>${sec}
          <td class="num">${fmt(l.t)}</td><td class="num"><b>${fmt(l.tf)}</b></td><td class="why">${l.test ? '<small class="tst">consist.</small> ' : ''}${!l.ok ? l.why || 'no cuenta' : !rightTyre(l) ? 'goma equivocada' : isBest ? 'mejor' : ''}${condOf(l) === 'wet' && ok ? ' <small class="wetc">mojado</small>' : ''}</td></tr>`;
      }).join('');
      return `<div class="lblk" style="--tcol:${car.team.c1}"><div class="cmph"><span class="bar" style="background:${car.team.c1}"></span><b>${esc(car.drv.last)}</b><span class="k">${CL.length} vueltas, mejor ${best ? fmt(best.tf) : '—'}</span></div>
        <div class="ltw"><table class="pt lt"><thead><tr>${this.po === 'fast' ? '<th>Sesión</th>' : ''}<th class="num">V</th><th>Goma</th><th class="num">Agua</th><th class="num">Desg.</th><th class="num">Gas.</th><th>Alerón</th><th>Susp.</th><th>Ritmo</th><th>Batería</th><th class="num">S1</th><th class="num">S2</th><th class="num">S3</th><th class="num">Tiempo</th><th class="num">Corregido</th><th></th></tr></thead><tbody>${body}</tbody></table></div></div>`;
    };
    return seg + this.cars.map(block).join('') + '<p class="leg">Morado: su mejor sector. Verde: su mejor vuelta. En gris, las que no cuentan (error, tráfico, bandera, paso por boxes, salida o goma equivocada para el agua que había). Las de mojado con la goma buena cuentan, pero se comparan aparte (filtro Seco/Mojado).</p>';
  }

  // radar: agua ahora (en la trazada y fuera) y la lluvia que viene en los próximos minutos (del guion del tiempo)
  radar(big) {
    const W = this.sim.wx; if (!W) return '';
    const H = 15 * 60, cells = big ? 45 : 30, F = forecast(this.sim);
    // el radar no ve el futuro con exactitud: la barra de un cambio lejano es más tenue y puede fallar
    const bars = Array.from({ length: cells }, (_, k) => {
      const m = (k / cells) * (H / 60);
      const coming = F && m >= F.mins, r = k === 0 ? W.rain : coming ? (F.kind === 'stop' ? 0 : F.rain) : W.rain;
      const h = Math.round(Math.min(1, r) * 100), col = r < 0.05 ? 'rgba(255,255,255,0.08)' : r < 0.3 ? '#4FC3F7' : r < 0.6 ? '#2F7BFF' : '#7C4DFF';
      return `<i style="height:${Math.max(6, h)}%;background:${col};opacity:${coming ? 0.35 + F.prob / 160 : 1}"></i>`;
    }).join('');
    const txt = F ? (F.kind === 'stop' ? `Puede escampar en ~${F.mins} min (${F.prob} %)` : F.kind === 'less' ? `Aflojará en ~${F.mins} min (${F.prob} %)` : `Lluvia ${rainWord(F.rain)} en ~${F.mins} min (${F.prob} %)`) : W.rain > 0.05 ? 'Sigue lloviendo' : 'Sin lluvia a la vista';
    const rec = { I: 'intermedios', W: 'lluvia extrema' }[idealTyre(W.line)] || 'lisos';
    const A = windInfo(this.sim), sec = A && A.cost.toFixed(1).replace('.', ',');
    const wind = A ? `<div class="gtitle"><b>Viento y arena</b><span>${A.gust ? `Racha ${A.word}: ${A.kmh} km/h` : A.next ? `Racha ${A.word} ${A.when}` : `Brisa de ${A.kmh} km/h, sin rachas a la vista`}</span></div>
      <div class="rw"><span>Arena en la trazada <b>${Math.round(A.on * 100)} %</b></span><span>Fuera <b>${Math.round(A.off * 100)} %</b></span><span>Cuesta por vuelta <b>${A.wet ? 'nada, la fija el agua' : `~${sec} s`}</b></span></div>
      <p class="leg">Las rachas dejan algo de arena en las eses. Los coches limpian la trazada al pasar. Si esperas a que se limpie, deja margen para completar la vuelta de salida.</p>` : '';
    return wind + `<div class="gtitle"${wind ? ' style="margin-top:22px"' : ''}><b>Lluvia prevista en 15 minutos</b><span>${txt}</span></div><div class="rad big"><div class="rb">${bars}</div><div class="rx"><span>ahora</span><span>+5 min</span><span>+10 min</span><span>+15</span></div>
      <div class="rw"><span>Agua en la trazada <b>${Math.round(W.line * 100)} %</b></span><span>Fuera <b>${Math.round(W.wet * 100)} %</b></span><span>Goma ideal ahora <b>${rec}</b></span></div></div>`;
  }

  // ------------------------------------------------------------------ resumen al acabar la carrera
  summaryHTML(cls) {
    const sim = this.sim, N = sim.raceLaps, pts = (c) => { const p = cls.indexOf(c); return c.retired || c.dsq || p < 0 || p > 9 ? 0 : PTS[p]; };
    const teamPts = new Map(); cls.forEach((c, p) => { if (!c.retired && !c.dsq && p < 10) teamPts.set(c.team.id, (teamPts.get(c.team.id) || 0) + PTS[p]); });
    const ranking = [...new Set(sim.cars.map((c) => c.team.id))].map((id) => [id, teamPts.get(id) || 0]).sort((a, b) => b[1] - a[1]);
    const myPts = this.cars.reduce((a, c) => a + pts(c), 0), myRank = ranking.findIndex(([id]) => id === this.teamId) + 1;
    const bar = (st) => `<div class="sbar">${st.map((s) => `<i style="flex:${Math.max(1, s.to - s.from)};background:${COMPOUNDS[s.c].color}" title="${COMPOUNDS[s.c].name} V${s.from}–${s.to}">${s.c}</i>`).join('')}</div>`;
    const cards = this.cars.map((c) => {
      const p = cls.indexOf(c) + 1, M = c.mgr, real = c.strategy.stints.slice(0, c.stint + 1).map((s, k) => ({ ...s, to: k === c.stint ? Math.min(N, Math.max(s.from + 1, c.lap)) : s.to }));
      const L = M.laps.filter((l) => l.s === 'RACE'), pc = (v) => (L.length ? Math.round((L.filter((l) => l.pace === v).length / L.length) * 100) : 0);
      const dec = (this.outcomes?.done || []).filter((d) => d.car === c).sort((a, b) => a.lap - b.lap).map((d) =>
        `<li class="${d.delta > 0 ? 'up' : d.delta < 0 ? 'down' : ''}"><i>${d.delta > 0 ? '▲' : d.delta < 0 ? '▼' : '•'}</i>${esc(d.text)}</li>`).join('');
      const pitT = M.stopsLog.reduce((a, s) => a + s.time, 0);
      return `<div class="scard"><div class="sh"><span class="bar" style="background:${c.team.c1}"></span><b>${esc(c.drv.last)}</b><span class="res">${c.dsq ? 'Descalificado' : c.retired ? 'Abandono' : `${p}.º`}</span><span class="k">salía ${c.gridPos}.º, ${pts(c)} puntos</span></div>
        <div class="srow"><span class="k">Plan inicial</span>${bar(M.plan0 || [])}</div><div class="srow"><span class="k">Lo que hizo</span>${bar(real)}</div>
        <div class="sst"><span>Paradas <b>${M.stopsLog.length}</b>${M.stopsLog.length ? ` (${M.stopsLog.map((s) => `V${s.lap} ${s.from}→${s.c} ${nf(s.time)} s`).join(', ')})` : ''}</span><span>En boxes <b>${nf(pitT)} s</b></span>
          <span>Mejor vuelta <b>${fmt(c.best)}</b></span><span>Ritmo <b>${pc('push')} %</b> atacando, <b>${pc('normal')} %</b> normal, <b>${pc('save')} %</b> cuidando</span></div>
        <ul class="dec">${dec || '<li class="none">Ninguna decisión cambió su carrera.</li>'}</ul></div>`;
    }).join('');
    return `<div class="mgrSum"><div class="sumh"><b>${esc(this.cars[0].team.name)}</b><span><b>${myPts}</b> puntos, ${myRank}.º de ${ranking.length} equipos en esta carrera</span></div>
      <div class="scards">${cards}</div></div>`;
  }
}

const pick = (a) => a[Math.floor(Math.random() * a.length)];
