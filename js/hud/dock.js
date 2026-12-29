// El muro en pantalla: una franja por piloto abajo (con todo lo que se le puede pedir a un clic o una tecla), las órdenes
// de equipo en medio y las decisiones a la derecha. Lee el estado del Manager y le manda los clics (data-a).
import { COMPOUNDS } from '../teams.js';
import { CLIFF } from '../sim/goma.js';
import { isFP } from '../sim.js';
import { trait, trustWord } from '../wall/pilots.js';
import { rejoin, tyreLaps } from '../wall/intel.js';
import { prefs } from '../settings.js';
import { kbd } from './keys.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nf = (x, d = 1) => x.toFixed(d).replace('.', ',');
const fmt = (t) => (isFinite(t) && t > 0 ? `${Math.floor(t / 60)}:${(t % 60).toFixed(3).padStart(6, '0')}` : '—');
export const tyre = (c) => `<span class="ty" style="--tc:${COMPOUNDS[c].color}" title="${COMPOUNDS[c].name}">${c}</span>`;
const LEVERS = [
  ['pace', 'Ritmo', [['save', 'Cuidar', '0,9 s más lento por vuelta y un 40 % menos de desgaste'], ['normal', 'Normal', 'Ritmo normal'], ['push', 'Atacar', '0,6 s más rápido por vuelta y un 30 % más de desgaste']]],
  ['ers', 'Batería', [['charge', 'Recargar', '0,6 s más lento por vuelta; recarga la batería'], ['normal', 'Normal', 'Batería estable'], ['boost', 'Ataque', '0,6 s más rápido por vuelta; vacía la batería en dos vueltas']]],
  ['fight', 'Pelea', [['calm', 'Prudente', 'No arriesga ni defiende'], ['normal', 'Normal', 'Según su carácter'], ['hard', 'Agresivo', 'Ataca y defiende más, con más riesgo de toque']]],
];
// tecla de cada opción (la pelea va con una sola, que pasa a la siguiente)
const KEY = { pace: ['Q', 'W', 'E'], ers: ['T', 'Y', 'U'], fight: ['V', '', ''] };
// en libres: en qué se fija cada uno (lo demás lo sigue probando, menos a menudo)
const FOCUS = [['', 'Todo', 'Aprende de todo'], ['frenada', 'Frenar', 'Insiste en apurar la frenada'], ['paso', 'Curva', 'Insiste en entrar más deprisa en las curvas'], ['gas', 'Gas', 'Insiste en abrir gas antes a la salida'], ['trazada', 'Línea', 'Busca una trazada mejor']];
// lo que está probando el piloto, dicho como lo diría un ingeniero
export function trialText(r) {
  const up = r.delta > 0;
  return { frenada: up ? 'frenar más tarde' : 'frenar antes', paso: up ? 'entrar más deprisa' : 'entrar más despacio', gas: up ? 'dar gas antes' : 'dar gas más suave' }[r.kind] || 'otra trazada';
}
// dónde gana y dónde pierde frente a otro piloto (mejor paso limpio de cada curva, en segundos; + es perder)
export function cornerGaps(sim, c, o) {
  // misma condición para los dos (la memoria de seco o la de mojado de cada uno)
  const a = c.kb, b = c.kb === c.brain ? o.brain : o.brain.wet, out = [];
  if (!a || !b?.zoneN) return out;
  for (let z = 0; z < a.zoneN.length; z++) if (a.zoneN[z] > 0 && b.zoneN[z] > 0) out.push({ z, name: sim.T.corners[z]?.name || `T${z + 1}`, d: a.zoneBase[z] - b.zoneBase[z] });
  return out;
}

export class Dock {
  constructor(M) {
    this.M = M; this.comp = {}; this.said = {}; this.trend = {}; this.cache = ['', '', ''];
    const hud = document.getElementById('hud');
    this.el = document.createElement('div'); this.el.id = 'dock';
    this.el.innerHTML = '<section class="dc" data-k="0"></section><nav class="dm"></nav><section class="dc" data-k="1"></section>';
    this.cols = [...this.el.children];
    this.calls = document.createElement('div'); this.calls.id = 'calls';
    hud.append(this.el, this.calls);
    new ResizeObserver(() => { if (this.el.offsetHeight) hud.style.setProperty('--dockh', this.el.offsetHeight + 'px'); }).observe(this.el);
    const down = (e) => { if (e.button === 0) this.down(e); };
    this.el.addEventListener('pointerdown', down); this.calls.addEventListener('pointerdown', down);
    this.undoEl = document.createElement('div'); this.undoEl.id = 'undo'; this.undoEl.className = 'hidden'; hud.append(this.undoEl);
    this.undoEl.addEventListener('pointerdown', down);
    window.addEventListener('keydown', (e) => this.key(e));
  }

  key(e) {
    const M = this.M, k = e.key.toLowerCase(), B = document.body.classList;
    if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName) || document.querySelector('.modal') || B.contains('photo') || B.contains('replay')) return;
    if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); if (!e.repeat) M.undoLast(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (k === 'tab') { e.preventDefault(); M.onAct({ target: this.fake({ a: 'sel', v: 1 - M.sel }), preventDefault() {} }); return; }
    if (M.gOpen) return;
    const press = (root, sel) => root?.querySelector(sel)?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
    const card = this.cols[M.sel * 2], c = M.car;
    if ('zxc'.includes(k)) press(this.calls, `.call:not(.out) button[data-k="${'zxc'.indexOf(k)}"]`);
    else if (k === 'b') press(card, '.box:not([disabled]):not(.plan)');
    else if (k === 'v') { const o = LEVERS[2][2].map(([v]) => v); press(card, `[data-a="lev"][data-k="fight"][data-v="${o[(o.indexOf(c.mgr.fight) + 1) % 3]}"]:not([disabled])`); }
    else for (const [key, , opts] of LEVERS) { const i = KEY[key].indexOf(e.key.toUpperCase()); if (i >= 0) press(card, `[data-a="lev"][data-k="${key}"][data-v="${opts[i][0]}"]:not([disabled])`); }
  }
  fake(d) { const b = document.createElement('button'); Object.assign(b.dataset, d); return b; }

  down(e) {
    const chip = e.target.closest('[data-comp]');
    if (chip) {
      e.preventDefault();
      const car = this.M.sim.cars[+chip.dataset.i];
      this.comp[car.i] = chip.dataset.comp;
      if (car.mgr.stopNow) this.M.cmd({ a: 'stc', i: car.i, x: car.stint + 1, v: chip.dataset.comp });
      this.render(true);
      return;
    }
    const b = e.target.closest('[data-a="stopc"]');
    if (b) {
      e.preventDefault();
      const car = this.M.sim.cars[+b.dataset.i];
      this.M.cmd({ a: 'stop', i: car.i, v: this.nextComp(car) });
      this.render(true);
      return;
    }
    this.M.onAct(e);
  }

  radio(car, lines) {
    this.said[car.i] = { lines, t: performance.now() };
    this.render(true);
  }

  // goma que se pondrá si se pulsa box: la elegida en la tarjeta o la del plan
  nextComp(c) { return this.comp[c.i] || c.strategy?.stints[c.stint + 1]?.c || c.tyre.c; }

  render(force) {
    const M = this.M, sim = M.sim; if (!sim.session) return;
    M.cls = M.race() ? null : sim.classification();
    const html = [this.card(M.cars[0], 0), this.middle(), this.card(M.cars[1], 1)];
    for (let k = 0; k < 3; k++) if (force || html[k] !== this.cache[k]) { this.cache[k] = html[k]; this.cols[k].innerHTML = html[k]; }
    this.cols[0].style.setProperty('--team', M.cars[0].team.c1); this.cols[2].style.setProperty('--team', M.cars[1].team.c1);
    for (let k = 0; k < 2; k++) { this.cols[k * 2].classList.toggle('on', M.dir.focus === M.cars[k]); this.cols[k * 2].classList.toggle('sel', M.sel === k); }
    const U = prefs().undo && M.canUndo ? M.undo : null, uh = U ? `<span>${esc(U.txt)}</span><button data-a="undo">Deshacer ${'<kbd>Ctrl+Z</kbd>'}</button>` : '';
    if (uh !== this.uh) { this.uh = uh; this.undoEl.innerHTML = uh; this.undoEl.classList.toggle('hidden', !uh); }
  }

  card(c, k) {
    const M = this.M, sim = M.sim, m = c.mgr, race = M.race(), ss = sim.session;
    const wear = c.tyre.wear, left = Math.max(0, Math.round((1 - wear) * 100)), col = wear > CLIFF ? 'bad' : wear > 0.55 ? 'warn' : '';
    const pos = M.posOf(c), tr = trait(c.drv), trust = m.trust ?? 0.7;
    const laps = race && !c.retired && !c.finished ? Math.round(tyreLaps(c, M.wpl(c, c.tyre.c))) : null;
    const job = M.jobs.get(c);
    const state = c.retired ? 'Abandono' : c.out ? 'Eliminado' : c.finished ? 'Bandera a cuadros'
      : c.state === 'garage' ? (job ? `Simulador ${job.done}/${job.target}` : 'En el garaje') : c.inPit ? (c.pitPhase === 'stop' ? 'Parada' : c.pitPhase === 'in' ? 'Entrando' : 'Saliendo')
      : race ? '' : { push: 'Vuelta lanzada', out: 'Vuelta de salida', outFast: 'Vuelta de salida', in: 'Vuelta de entrada', cool: 'Enfriando' }[c.lapKind] || '';
    const off = c.retired || c.out || c.finished || ss.done;
    const bat = Math.round(c.ers * 100);
    const head = `<header data-a="focus" data-i="${c.i}" title="Ver su coche">
        <span class="pos">${pos || '–'}</span><b class="nm">${esc(c.drv.last)}</b>
        ${state ? `<span class="st">${state}</span>` : `<small class="tr" title="${tr.hint}">${tr.name}, <em class="${trust < 0.48 ? 'bad' : ''}">${trustWord(trust).toLowerCase()}</em></small>`}
        <span class="tw" title="Goma que queda${laps != null ? ` y vueltas antes de que caiga el agarre` : ''}">${tyre(c.tyre.c)}<b class="${col}">${left} %</b>${laps != null ? `<small>${laps} v</small>` : ''}</span>
        <span class="bt ${c.ers < 0.2 ? 'low' : ''}" title="Batería"><i><u style="width:${bat}%"></u></i><b>${bat} %</b></span>
      </header>`;
    const lever = ([key, label, opts]) => `<div class="lv l-${key}"><span>${label}${KEY[key].filter(Boolean).map((k) => kbd(k.toLowerCase())).join('')}</span><div class="seg">${opts.map(([v, l, cost]) => {
      const pend = m.pend?.k === key && m.pend.v === v;
      return `<button data-a="lev" data-k="${key}" data-v="${v}" data-i="${c.i}" class="${v} ${m[key] === v ? 'on' : ''} ${pend ? 'pend' : ''}" ${off ? 'disabled' : ''} title="${pend ? 'Aún no hace caso. Pulsa otra vez para insistir' : cost}">${l}</button>`;
    }).join('')}</div></div>`;
    const fp = isFP(ss.id), focus = fp ? `<div class="lv fc"><span>Practica</span><div class="seg">${FOCUS.map(([v, l, t]) => `<button data-a="lfocus" data-v="${v}" data-i="${c.i}" class="${(m.focus || '') === v ? 'on' : ''}" ${off ? 'disabled' : ''} title="${t}">${l}</button>`).join('')}</div></div>` : '';
    return head + this.gaps(c) + `<div class="levers">${focus}${LEVERS.map(lever).join('')}</div>`
      + `<div class="foot">${this.action(c)}${race ? this.sayLine(c) : this.learnLine(c)}</div>`;
  }

  // libres y clasificación: qué está probando, cómo le ha salido y dónde pierde frente al compañero
  learnLine(c) {
    const M = this.M, sim = M.sim, r = c.trial, mate = M.cars.find((x) => x !== c);
    let now = '<span class="muted">En pista verás aquí qué prueba en cada curva.</span>';
    if (c.testRun) now = '<span class="muted">Modo consistente: no prueba nada.</span>';
    else if (r) {
      const what = trialText(r), where = esc(r.corner);
      now = r.state === 'va' ? `<i class="dot"></i><span>Probando <b>${what}</b> en ${where}${r.imit ? `, como ${r.imit}` : ''}</span>`
        : r.state === 'mejor' ? `<i class="ok">✓</i><span>${where}: ${what} ${r.gain > 0.005 ? `le da <b class="good">${nf(r.gain, 2)} s</b>` : 'le convence'}</span>`
        : r.state === 'error' ? `<i class="bad">!</i><span>${where}: se pasa y vuelve atrás</span>`
        : r.state === 'tráfico' ? `<i class="muted">–</i><span class="muted">${where}: tráfico, no cuenta</span>`
        : `<i class="muted">✗</i><span class="muted">${where}: ${what} no le da nada</span>`;
    }
    const g = mate ? cornerGaps(sim, c, mate).sort((a, b) => b.d - a.d) : [];
    const lose = g[0]?.d > 0.02 ? g[0] : null, win = g.length && g[g.length - 1].d < -0.02 ? g[g.length - 1] : null;
    const cmp = lose || win ? `<span class="cmp">Con ${mate.code}: ${[lose ? `pierde <b class="bad">${nf(lose.d, 2)}</b> en ${esc(lose.name)}` : '', win ? `gana <b class="good">${nf(-win.d, 2)}</b> en ${esc(win.name)}` : ''].filter(Boolean).join(', ')}</span>` : '';
    const talk = this.said[c.i] && performance.now() - this.said[c.i].t < 9000;
    return talk ? this.sayLine(c) : `<div class="lrn"><p>${now}</p>${cmp}</div>`;
  }

  lapDelta(c, race) {
    if (c.state === 'garage' || c.inPit || c.retired || c.finished || c.out || (!race && c.lapKind !== 'push')) return '';
    if (!race && !c.lapClean) return '<span class="lapDelta">Vuelta anulada</span>';
    const diff = (d, label, title) => `<span class="lapDelta" title="${title}">${label} <b class="${d == null ? '' : d < 0 ? 'gain' : 'loss'}">${d == null ? '—' : (d < 0 ? '−' : '+') + nf(Math.abs(d), 3)}</b></span>`;
    return diff(c.deltaOwn, 'Δ mejor', 'Diferencia con su mejor vuelta en este punto') +
      (race ? '' : diff(c.delta, 'Δ P1', 'Diferencia con la mejor vuelta de la sesión en este punto'));
  }

  gaps(c) {
    const M = this.M, sim = M.sim;
    if (!M.race()) {
      const last = c.laps?.length ? c.laps[c.laps.length - 1] : NaN;
      return `<div class="gaps practiceGaps">${this.lapDelta(c, false)}<span>Mejor <b>${fmt(c.best)}</b></span><span class="lastLap">Última <b>${fmt(last)}</b></span><span class="lapCount">${c.laps.length} ${c.laps.length === 1 ? 'vuelta' : 'vueltas'}</span></div>`;
    }
    if (M.onGrid()) return `<div class="gaps"><span>Sale <b>${c.gridPos}.º</b></span><span>${c.strategy.stints.map((s) => s.c).join(' → ')}</span><span class="pl">${c.strategy.stints.length - 1} ${c.strategy.stints.length === 2 ? 'parada' : 'paradas'}</span></div>`;
    const { ah, bh } = M.around(c);
    const gA = ah && !c.retired ? sim.gapTo(c, ah) : null, gB = bh && !bh.retired && !c.retired ? sim.gapTo(bh, c) : null;
    const t = this.trend[c.i] || (this.trend[c.i] = { lap: c.lap, a: gA, b: gB, ha: null, hb: null });
    if (c.lap !== t.lap) { t.ha = gA != null && t.a != null && t.ah === ah ? gA - t.a : null; t.hb = gB != null && t.b != null && t.bh === bh ? gB - t.b : null; t.lap = c.lap; t.a = gA; t.b = gB; t.ah = ah; t.bh = bh; }
    // «se acerca» en verde si eres tú quien recorta; en rojo si te recortan
    const arrow = (d, good) => (d == null || Math.abs(d) < 0.1 ? '' : `<i class="${d < 0 === good ? 'good' : 'bad'}">${d < 0 ? '↓' : '↑'}${nf(Math.abs(d))}</i>`);
    const sts = c.strategy.stints, st = sts[c.stint], next = c.stint < sts.length - 1 ? (c.lap + 1 > st.to ? `<b class="warn">Toca parar</b> ${tyre(sts[c.stint + 1].c)}` : `Parada en la ${st.to} ${tyre(sts[c.stint + 1].c)}`) : 'Sin más paradas';
    const rub = (o) => `<em title="${COMPOUNDS[o.tyre.c].name}, ${o.tyre.age} vueltas">${tyre(o.tyre.c)}${o.tyre.age}</em>`;
    return `<div class="gaps raceGaps">${this.lapDelta(c, true)}<span>${ah ? `${ah.code} <b>+${nf(gA ?? 0)}</b>${arrow(t.ha, true)}${rub(ah)}` : '<b>Líder</b>'}</span><span>${bh && !bh.retired ? `${bh.code} <b>−${nf(gB ?? 0)}</b>${arrow(t.hb, false)}${rub(bh)}` : 'Nadie detrás'}</span><span class="pl">${c.retired ? '' : next}</span></div>`;
  }

  action(c) {
    const M = this.M, sim = M.sim, m = c.mgr, ss = sim.session;
    if (c.retired || c.out || c.finished || ss.done) return '';
    if (M.race()) {
      if (M.onGrid()) return `<div class="action"><button class="box plan" data-a="garagec" data-i="${c.i}"><b>Plan de carrera</b><small>${c.strategy.stints.map((s) => COMPOUNDS[s.c].name.toLowerCase()).join(', ')}</small></button></div>`;
      if (c.inPit) return '<div class="action"><button class="box on" disabled><b>En boxes</b></button></div>';
      const sts = c.strategy.stints, st = sts[c.stint], due = c.stint < sts.length - 1 && c.lap + 1 >= st.to, comp = this.nextComp(c);
      const R = rejoin(sim, c), wet = (sim.wx?.line ?? 0) > 0.08 || (sim.wx?.target ?? 0) > 0.1;
      const chips = ['S', 'M', 'H', ...(wet || COMPOUNDS[c.tyre.c].wet ? ['I', 'W'] : [])].map((x) => `<button class="ch ${x === comp ? 'on' : ''}" style="--tc:${COMPOUNDS[x].color}" data-comp="${x}" data-i="${c.i}" title="Poner el ${COMPOUNDS[x].name.toLowerCase()} en la próxima parada">${x}</button>`).join('');
      const sub = m.stopNow ? 'pulsa para cancelar' : R ? `saldría ${R.pos}.º${R.traffic ? ', con tráfico' : R.ahead ? `, ${R.ahead.car.code} a ${nf(R.ahead.gap)}` : ''}` : '';
      return `<div class="action"><button data-a="stopc" data-i="${c.i}" class="box ${m.stopNow ? 'on' : due ? 'due' : ''}"><b>${m.stopNow ? 'Entra esta vuelta' : 'Box'} ${tyre(comp)}</b><small>${sub}</small>${kbd('b')}</button><div class="chips">${chips}</div></div>`;
    }
    if (ss.phase !== 'run' && c.state === 'garage') return '';
    if (c.state === 'garage') {
      // esperando a que otros barran la arena: se puede salir ya, y el aviso dice cuánto cuesta ahora
      if (m.wait) return `<div class="action"><button data-a="go" data-i="${c.i}" class="box on"><b>Espera pista limpia</b><small>arena: ~${nf(M.sim.track.sandCost)} s por vuelta. Pulsa para salir ya</small>${kbd('b')}</button><button data-a="qstay" data-i="${c.i}" class="mini">No salir solo</button></div>`;
      const n = m.next, prog = n.kind === 'free' ? 'hasta que le llames' : n.kind === 'quali' ? `${Math.max(1, n.laps || 1)} ${(n.laps || 1) === 1 ? 'lanzada' : 'lanzadas'}` : `tanda de ${n.laps}`;
      return `<div class="action"><button data-a="go" data-i="${c.i}" class="box go"><b>Salir a pista ${tyre(n.c)}</b><small>${prog}${n.test && isFP(ss.id) ? ', consistente' : ''}</small>${kbd('b')}</button><button data-a="garagec" data-i="${c.i}" class="mini">Programa y reglaje</button></div>`;
    }
    if (c.inPit) return '';
    const back = m.boxReq || c.lapKind === 'in';
    const nextK = m.nextLap || (c.lapKind === 'push' && c.run?.kind === 'quali' && c.run?.cool !== false ? 'cool' : 'push');
    const prog = c.run?.laps ? `lanzadas ${c.pushN || 0}/${c.run.laps}` : `${c.pushN || 0} ${c.pushN === 1 ? 'vuelta' : 'vueltas'}`;
    return `<div class="action"><button data-a="box" data-i="${c.i}" class="box ${back ? 'on' : ''}"><b>${back ? 'Vuelve a boxes' : 'Box esta vuelta'}</b><small>${back ? (m.boxReq ? 'pulsa para cancelar' : 'fin del programa') : prog}</small>${kbd('b')}</button>
      ${back ? '' : `<div class="seg nl">${[['push', 'Lanzada'], ['cool', 'Enfriar']].map(([v, l]) => `<button data-a="nextlap" data-v="${v}" data-i="${c.i}" class="${nextK === v ? 'on' : ''}">${l}</button>`).join('')}</div>`}</div>`;
  }

  sayLine(c) {
    const s = this.said[c.i];
    if (!s || performance.now() - s.t > 11000) return '<p class="say empty"></p>';
    const d = s.lines.find(([w]) => w === 'd'), e = s.lines.find(([w]) => w === 'e');
    return `<p class="say" title="Radio">${e && !d ? `<span class="e">«${esc(e[1])}»</span>` : `${e ? `<span class="e">${esc(e[1])}</span> ` : ''}<span class="d">«${esc(d[1])}»</span>`}</p>`;
  }

  middle() {
    const M = this.M, sim = M.sim, race = M.race(), [a, b] = M.cars;
    const n = M.app.managers?.length || 1, ready = sim.gridReady?.size || 0, mine = sim.gridReady?.has(M.teamId);
    let orders = '';
    if (race && !M.onGrid() && !a.retired && !b.retired && !a.finished && !b.finished) {
      const o = sim.raceOrder || [], lead = o.indexOf(a) < o.indexOf(b) ? a : b, trail = lead === a ? b : a, O = M.ord || {};
      const cur = O.yield ? 'swap' : O.hold ? 'hold' : 'free';
      orders = `<div class="ord">${[['free', 'Pueden pelear', 'Tus pilotos pueden atacarse entre ellos'], ['hold', 'Mantener orden', 'No se atacan entre ellos'], ['swap', `Pasa ${trail.code}`, `${lead.code} deja pasar a ${trail.code}`]].map(([v, l, t]) => `<button data-a="order" data-v="${v}" class="${cur === v ? 'on' : ''}" title="${t}" ${v === 'swap' && cur === 'swap' ? 'disabled' : ''}>${l}</button>`).join('')}</div>`;
    }
    const start = M.onGrid() ? (mine ? `<button class="start" disabled>Listo ${ready}/${n}</button>` : `<button data-a="start" class="start">${n > 1 ? `Listo ${ready}/${n}` : 'Dar la salida'}</button>`) : '';
    return `<button data-a="garage" class="garage ${M.gOpen ? 'on' : ''}" title="Estrategia, reglaje, rendimiento y radar">Garaje${kbd('g')}</button>${orders}${start}${isFP(sim.session.id) ? this.fpPlan() : ''}`;
  }

  // plan de libres: tres cosas que sirven para luego, con lo que llevas de cada una
  fpPlan() {
    const [a, b] = this.M.cars, laps = [...a.mgr.laps, ...b.mgr.laps].filter((l) => l.s[0] === 'F');
    const byRun = new Map(); for (const c of [a, b]) for (const l of c.mgr.laps) if (l.s[0] === 'F' && l.ok) byRun.set(c.code + l.c, (byRun.get(c.code + l.c) || 0) + 1);
    const run = Math.max(0, ...byRun.values()), wings = new Set(laps.map((l) => l.trim)).size, got = Math.min(a.trials?.ok || 0, b.trials?.ok || 0);
    const items = [
      ['Medir la goma', `${Math.min(run, 5)}/5`, run >= 5, 'Cinco vueltas limpias con el mismo compuesto: el plan de paradas saldrá de vuestros datos.'],
      ['Dos alerones', `${Math.min(wings, 2)}/2`, wings >= 2, 'Rodar con dos cargas de alerón y compararlas en el garaje, en Rendimiento.'],
      ['Los dos aprenden', `${Math.min(got, 5)}/5`, got >= 5, 'Cinco pruebas que ganen tiempo cada uno (se conservan para clasificación y carrera).'],
    ];
    return `<div class="fpp ${items.every((i) => i[2]) ? 'all' : ''}"><span>Para aprovechar los libres</span>${items.map(([l, n, ok, t]) => `<p class="${ok ? 'ok' : ''}" title="${t}"><i>${ok ? '✓' : '○'}</i>${l}<em>${n}</em></p>`).join('')}</div>`;
  }

  // tarjetas de decisión: cada una se crea una vez (la barra de tiempo es una animación CSS)
  renderCalls() {
    const M = this.M, now = performance.now(), box = this.calls;
    const list = M.alerts.slice(0, 3);
    const ids = new Set(list.map((a) => String(a.id)));
    for (const n of [...box.children]) if (!ids.has(n.dataset.id) && !n.classList.contains('out')) { n.classList.add('out'); setTimeout(() => n.remove(), 220); }
    let prev = null;
    list.forEach((a, i) => {
      let n = box.querySelector(`.call[data-id="${a.id}"]:not(.out)`);
      if (!n) {
        n = document.createElement('article'); n.className = `call tone-${a.tone || 'info'} ${a.urgent ? 'urgent' : ''}`; n.dataset.id = a.id;
        n.style.setProperty('--team', a.car.team.c1);
        n.innerHTML = `<header data-a="focus" data-i="${a.car.i}"><i></i><b>${a.car.drv.last}</b><span>${a.title}</span>${a.ttl < 1e7 ? `<u class="tm"><u style="animation-duration:${a.ttl}ms;animation-delay:-${Math.round(now - a.born)}ms"></u></u>` : ''}</header>
          <p>${a.text}</p><div class="acts">${a.acts.map((x, k) => `<button data-a="al" data-v="${a.id}" data-k="${k}" class="${x.kind || ''}"><b>${x.l}</b>${x.s ? `<small>${x.s}</small>` : ''}${'zxc'[k] ? kbd('zxc'[k]) : ''}</button>`).join('')}</div>`;
        if (prev) prev.after(n); else box.prepend(n);
      }
      prev = n;
      n.classList.toggle('first', i === 0);
      const bar = n.querySelector('.tm u'); if (bar) bar.style.animationPlayState = M.app.speed === 0 && M.pausedBy === a.id ? 'paused' : 'running';
    });
  }
}
