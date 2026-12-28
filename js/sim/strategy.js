// Estrategia y decisiones de parada.
import { owesCompound } from './timing.js';
import { COMPOUNDS, TEAMS } from '../teams.js';
import { gauss, degSlope } from '../brain.js';
import { pitCost, WARM, stintTable, slickFor, siteWear, wearPerLap, lapLoss } from './goma.js';

export class Strategy {
  // lo que cuesta una tanda con cada compuesto: lo que sabe el equipo, algo corregido por la caída que ha medido el piloto
  stintTables(car) {
    const tab = {}, prior = { S: 0.22, M: 0.15, H: 0.1 };
    for (const c of 'SMH') tab[c] = stintTable(this.T, c, this.raceLaps, Math.max(0.92, Math.min(1.08, 0.85 + 0.15 * degSlope(car.brain, c, prior[c]) / prior[c])));
    return tab;
  }
  // Estrategia: combina degradación que ha medido el piloto con la previa del equipo
  chooseStrategy(car) {
    const laps = this.raceLaps, r = this.rng;
    const tab = this.stintTables(car), pitLoss = pitCost(this.T);
    const cands = [];
    const HARD = { S: 0, M: 1, H: 2 };
    const add = (stints) => {
      let t = 0, ok = true;
      for (const st of stints) {
        const n = st.to - st.from;
        if (n * tab[st.c].wear > 0.84) ok = false;      // nadie planifica rodar con la goma hundida
        t += (st.from > 0 ? WARM[st.c] : 0) + tab[st.c][n];
      }
      // con criterio: la goma más dura nunca para la tanda más corta (nada de duros 6 vueltas y luego blandos 7)
      for (const x of stints) for (const y of stints) if (HARD[x.c] > HARD[y.c] && x.to - x.from < y.to - y.from + 1) ok = false;
      t += (stints.length - 1) * pitLoss;
      if (ok && new Set(stints.map((s) => s.c)).size >= 2) cands.push({ stints, t: t + gauss(r) * 3 * (1.2 - car.drv.cons) });
    };
    for (const a of 'SMH') for (const b of 'SMH') {
      for (let p = Math.round(laps * 0.3); p <= Math.round(laps * 0.72); p++) add([{ c: a, from: 0, to: p }, { c: b, from: p, to: laps }]);
    }
    for (const a of 'SM') for (const b of 'SMH') for (const c of 'SMH')
      for (let p1 = Math.round(laps * 0.25); p1 <= Math.round(laps * 0.4); p1++) for (let p2 = p1 + Math.round(laps * 0.25); p2 <= laps - Math.round(laps * 0.22); p2++)
        add([{ c: a, from: 0, to: p1 }, { c: b, from: p1, to: p2 }, { c: c, from: p2, to: laps }]);
    // variedad: se agrupan por tipo (compuestos y número de paradas) y cada piloto elige tipo según su carácter
    // (los agresivos tiran a blandos y dos paradas; los constantes, a duros y una), no solo el más rápido
    const types = new Map();
    for (const c of cands) {
      const k = c.stints.map((x) => x.c).join('-');
      if (!types.has(k)) types.set(k, []);
      types.get(k).push(c);
    }
    const agg = car.drv.agg - 0.6, cons = car.drv.cons - 0.8, teamB = ((car.team.id || '').charCodeAt(0) % 5 - 2) * 0.6;
    let tBest = Infinity; for (const c of cands) tBest = Math.min(tBest, c.t);
    const opts = [];
    for (const [k, list] of types) {
      list.sort((x, y) => x.t - y.t);
      // dentro del tipo, una de las buenas (la vuelta de parada varía)
      const c = list[Math.min(list.length - 1, Math.floor(r() * Math.min(5, list.length)))];
      const nS = (k.match(/S/g) || []).length, nH = (k.match(/H/g) || []).length, stops = c.stints.length - 1;
      const taste = (nS * 1.5 + (stops - 1) * 0.8) * agg * 6 + nH * cons * 20 + (stops - 1) * teamB * 0.5 - (c.t - tBest) / 2;
      opts.push({ c, w: Math.exp(taste + gauss(r) * 0.7) });
    }
    let sum = 0; for (const o of opts) sum += o.w;
    let x = r() * sum, pick = null;
    for (const o of opts) { x -= o.w; if (x <= 0) { pick = o.c; break; } }
    pick = pick || opts[0]?.c || { stints: [{ c: 'M', from: 0, to: Math.round(laps / 2) }, { c: 'H', from: Math.round(laps / 2), to: laps }] };
    return { stints: pick.stints.map((s) => ({ ...s })), est: pick.t };
  }

  // lo que queda de carrera tras una parada fuera de plan (daños, pinchazo): antes seguía con el compuesto previsto para
  // más tarde (duros cambiados por blandos en la vuelta 5 y blandos hasta el final)
  replan(car) {
    const laps = this.raceLaps, left = laps - car.lap, used = car.tyre.used;
    const tab = this.stintTables(car);
    const cost = (c, n) => (n * tab[c].wear > 1 ? Infinity : tab[c][n] + WARM[c]);
    const legal = (cs) => used.has('I') || used.has('W') || used.size >= 2 || cs.some((c) => !used.has(c));
    let best = null;
    for (const a of 'SMH') {
      if (legal([a])) { const t = cost(a, left); if (!best || t < best.t) best = { t, st: [{ c: a, from: car.lap, to: laps }] }; }
      for (const b of 'SMH') {
        if (!legal([a, b])) continue;
        for (let p = car.lap + Math.max(3, Math.round(left * 0.3)); p <= laps - Math.max(3, Math.round(left * 0.3)); p++) {
          const t = cost(a, p - car.lap) + cost(b, laps - p) + pitCost(this.T);
          if (!best || t < best.t) best = { t, st: [{ c: a, from: car.lap, to: p }, { c: b, from: p, to: laps }] };
        }
      }
    }
    if (best && isFinite(best.t)) car.strategy.stints = car.strategy.stints.slice(0, car.stint).concat(best.st);
  }

  // mánager: la estrategia es suya. Para cuando lo pide el plan o cuando le dice «para en esta vuelta»; nada más
  // (ni lluvia, ni daños, ni rivales: eso le llega como aviso)
  mgrPit(car) {
    const M = car.mgr; if (car.inPit || car.finished || car.retired) return;
    const left = this.raceLaps - car.lap, sts = car.strategy.stints, st = sts[car.stint];
    // solo para cuando lo pide el mánager: la parada del plan es un aviso, no una orden (le molestaba que sus coches
    // entrasen solos con el plan sugerido o con las gomas gastadas)
    car.pitReq = left > 0 && !!M.stopNow && !!st;
  }
  // «para en esta vuelta»: la tanda actual acaba aquí y la siguiente empieza ya (con su goma, o con la que se pida)
  mgrStopNow(car, c) {
    const M = car.mgr, sts = car.strategy?.stints; if (!M || !sts) return;
    const current = sts[car.stint], next = sts[car.stint + 1];
    if (!current || car.inPit || car.finished || car.retired) return;
    if (!M.stopNow) M.boxEdit = null;
    M.stopNow = true;
    // La referencia distingue la tanda modificada de un plan nuevo que la sustituya.
    if (!next) {
      const from = Math.min(this.raceLaps, Math.max(current.from, car.lap + 1));
      // Si el box queda antes de meta, la última goma cuenta aunque no complete ninguna vuelta.
      current.to = from;
      const stint = { c: c || car.tyre.c, from, to: this.raceLaps };
      sts.push(stint);
      M.boxEdit = { stint, addedAt: from };
    } else if (c) {
      if (M.boxEdit?.stint !== next) M.boxEdit = { stint: next, previous: next.c };
      next.c = c;
    }
  }
  // ajusta el plan a la vuelta real de la parada (la tanda que empieza conserva su final; las de después se empujan si hace falta)
  mgrFixPlan(car, L) {
    const sts = car.strategy.stints;
    if (sts[car.stint - 1]) sts[car.stint - 1].to = L;
    if (sts[car.stint]) sts[car.stint].from = L;
    for (let k = car.stint; k < sts.length; k++) {
      if (k > car.stint) sts[k].from = sts[k - 1].to;
      if (sts[k].to <= sts[k].from) sts[k].to = Math.min(this.raceLaps, sts[k].from + 1);
    }
    while (sts.length > car.stint + 1 && sts[sts.length - 1].from >= this.raceLaps) sts.pop();
    sts[sts.length - 1].to = this.raceLaps;
  }

  // segundos que se ganan de aquí a meta con goma nueva (sin contar la parada)
  freshGain(car, left) {
    const T = this.T, N = this.raceLaps, c = car.tyre.c, wat = this.wx.line, n = slickFor(T, left, N), a = COMPOUNDS[c].wet ? c : n;
    const rc = wearPerLap(c, N, siteWear(T, c), wat), ra = wearPerLap(a, N, siteWear(T, a), wat); let g = 0;
    for (let k = 0; k < left; k++) g += lapLoss(T, c, Math.min(1.2, car.tyre.wear + rc * (k + 0.5)), wat) - lapLoss(T, a, ra * (k + 0.5), wat);
    return g - WARM[a];
  }

  // ¿parar esta vuelta? plan + desgaste real + reacción al rival + VSC barato

  pitDecision(car) {
    const T = this.T;
    if (car.finished || car.retired) return;
    const lapsLeft = this.raceLaps - car.lap;
    const st = car.strategy.stints[car.stint];
    if (!st) return;
    const needNew = owesCompound(car);
    if (this.mgrHand(car)) return this.mgrPit(car);
    // Puede quedar una orden por pinchazo o golpe tras pasar la entrada en la vuelta anterior.
    if (lapsLeft <= 1) {
      if (car.inPit && car.pitPhase === 'in') return;
      car.pitReq = false;
      car.wxC = null;
      const p = T.pit, box = p.boxes[TEAMS.indexOf(car.team)];
      if (lapsLeft < 1 || !needNew || T.ahead(p.decide, box.s) >= T.ahead(p.decide, 0)) return;
    }
    let want = false;
    if (car.stint < car.strategy.stints.length - 1 && car.lap + 1 >= st.to) want = true;
    // Entra al final de esta vuelta. Solo recupera el coste en las vueltas posteriores.
    const afterStop = lapsLeft - 1;
    if (car.tyre.wear > 0.72 && afterStop > 0 && this.freshGain(car, afterStop) > pitCost(T)) want = true;
    if ((car.dmg > 0.42 || car.puncture) && lapsLeft > 1) want = true;
    // undercut / cubrir: el de delante ha parado y estamos en ventana
    // (la ventana, según lo larga que sea la carrera: con 3 vueltas fijas, en una de 10 paraban en la primera)
    const inWindow = car.stint < car.strategy.stints.length - 1 && car.lap + Math.max(1, Math.min(3, Math.round(this.raceLaps * 0.12))) >= st.to;
    if (inWindow && car.tyre.age >= 2 && this.rng() < 0.4 * car.drv.craft) want = true;
    // neutralizada: parar sale a mitad de precio. Adelanta la parada si no es una locura; y si solo queda llegar, pone
    // goma nueva el que tenga poco que perder (gomas gastadas, va atrás o es de los que arriesgan)
    if (this.flag !== 'GREEN' && lapsLeft > 1) {
      const more = car.stint < car.strategy.stints.length - 1, sc = this.flag === 'SC';
      if (inWindow || (more && car.tyre.age >= 2 && car.lap >= this.raceLaps * 0.22 && this.rng() < (sc ? 0.8 : 0.55))) want = true;
      else if (sc && !more && lapsLeft > 2 && car.tyre.wear > 0.22 + 0.2 * (1 - car.pos / 22) && this.rng() < 0.25 + 0.5 * car.drv.agg) want = true;
    }
    if (lapsLeft <= 1 && !needNew && car.tyre.wear < 0.9) want = false;
    if (needNew && lapsLeft <= 3) want = true;
    const wx = this.wxTyre(car);
    if (wx && lapsLeft > 0) { car.pitReq = true; car.wxC = wx; return; }
    // empieza a llover y va con lisos: la parada prevista se aguanta hasta la de gomas de agua (salvo si debe compuesto o lleva las gomas muertas)
    const W = this.wx;
    if (want && !needNew && !COMPOUNDS[car.tyre.c].wet && (W.rain > 0.08 || W.target > 0.25) && car.tyre.wear < 0.85 && car.dmg <= 0.42 && !car.puncture) want = false;
    if (want && lapsLeft > 0) {
      car.pitReq = true;
      if (!car.strategy.stints[car.stint + 1]) {
        // la más blanda que llega; si aún debe un compuesto, la siguiente
        let c = slickFor(T, afterStop, this.raceLaps);
        if (needNew && car.tyre.used.has(c)) c = c === 'S' ? 'M' : c === 'M' ? 'H' : 'M';
        car.strategy.stints.push({ c, from: car.lap, to: this.raceLaps });
      }
    }
  }
}
