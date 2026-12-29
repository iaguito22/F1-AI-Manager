// Las decisiones del muro: tarjetas que aparecen cuando la carrera pide una respuesta, con lo que se sabe y lo que no.
// Responderlas manda un comando (igual en multijugador); no responder deja las cosas como están. Aquí no se toca la
// simulación: cada máquina genera solo las tarjetas de su propio equipo.
import { COMPOUNDS } from '../teams.js';
import { rejoin, forecast, windInfo, tyreLaps, rainWord, pitLoss } from './intel.js';
import { owesCompound } from '../sim/timing.js';
import { CROSS, slickFor, waterLoss, waterNext, lapLoss, pitCost } from '../sim/goma.js';
import { RUBBER } from '../physics/tyres.js';

const nf = (x, d = 1) => x.toFixed(d).replace('.', ',');
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const nm = (c) => COMPOUNDS[c].name.toLowerCase();
const pct = (w) => Math.round(Math.max(0, 1 - w) * 100);
const closing = (r) => (r > 2 ? 'se ha echado encima en una vuelta' : `recortando ${nf(r)} s por vuelta`);
const DMG = { fw: 'alerón delantero', rw: 'alerón trasero', susp: 'suspensión' };

export class Calls {
  constructor(M) { this.M = M; this.seen = new Map(); this.quiet = new Map(); this.radar = null; }
  reset() { this.seen.clear(); this.quiet.clear(); this.radar = null; }

  get sim() { return this.M.sim; }
  // temporada: el piloto con el que hay rivalidad
  rival(c, o) { return this.M.app.choice?.rivals?.[c.code] === o?.code; }
  once(car, key) { const k = car.code + key; if (this.seen.has(k)) return false; this.seen.set(k, true); return true; }
  // una sola tarjeta «de criterio» por coche y vuelta: las urgentes (lluvia, VSC, daños) no cuentan
  free(c) { return (this.quiet.get(c.code) ?? -1) < c.lap && !this.M.alerts.some((a) => a.car === c && !a.urgent); }
  card(c, key, title, text, acts, opts = {}) {
    if (!opts.urgent) this.quiet.set(c.code, c.lap);
    this.M.alert(c, key, title, text, acts, opts);
  }
  stop(c, comp, l, s) { return { ...this.M.stopAct(c, comp, l), s, kind: 'box' }; }
  set(c, k, v, l, s, reply) { return { l, s, op: ['set', c.i, k, v], reply, kind: v === 'save' || v === 'calm' || v === 'charge' ? 'calm' : 'go' }; }

  onEvent(e) {
    const M = this.M, sim = this.sim, race = M.race(), c = e.car, mine = c && M.cars.includes(c);
    if (e.type === 'session') { this.reset(); return; }
    if (e.type === 'puncture' && mine) {
      const valid = () => c.state === 'track' && c.puncture && !c.inPit && !c.retired && !c.finished;
      if (!valid()) return;
      const box = race ? this.stop(c, null, 'Box ya', 'cambiar neumáticos')
        : { l: 'Box ya', op: ['boxNow', c.i], reply: 'Vuelve a boxes con cuidado.' };
      return this.card(c, 'puncture', 'Pinchazo', `${c.code} ha pinchado. Tiene que volver despacio a boxes.`,
        [box, { l: 'Seguir', s: 'con cuidado', reply: 'Seguimos. Con mucho cuidado.' }],
        { urgent: true, tone: 'damage', ttl: Infinity, valid });
    }
    if (e.type === 'start') { M.alerts = M.alerts.filter((a) => !a.key.endsWith('salida')); return; }
    if (e.type === 'flag' && race && e.flag !== 'GREEN') {
      for (const m of M.cars) {
        if (m.inPit || m.retired || m.finished || sim.raceLaps - m.lap <= 1) continue;
        const R = rejoin(sim, m);
        this.card(m, 'vsc' + m.lap, e.flag === 'SC' ? 'Coche de seguridad' : 'Coche virtual', `Parar ahora cuesta ~${Math.round(pitLoss(sim))} s en vez de ${Math.round(pitCost(sim.T))}${R ? `. Saldrías ${R.pos}.º` : ''}. Goma al ${pct(m.tyre.wear)} %.`,
          [this.stop(m, null, 'Box ahora', R ? `sale ${R.pos}.º` : ''), { l: 'Seguir fuera', s: 'sin parar', reply: 'Nos quedamos fuera. Respeta el delta.' }], { urgent: true, ttl: 18, tone: 'vsc', valid: () => sim.flag !== 'GREEN' && !m.inPit });
      }
      return;
    }
    // el coche de seguridad se va: cómo quieres la vuelta del relanzamiento (con todos pegados es donde más se gana y se pierde)
    if (e.type === 'scEnding' && race) {
      for (const m of M.cars) {
        if (m.inPit || m.retired || m.finished || sim.raceLaps - m.lap < 1) continue;
        const { ah, bh } = M.around(m);
        this.card(m, 'restart' + m.lap, 'Relanzamiento', `El coche de seguridad entra. ${m.code} reanuda ${M.posOf(m)}.º${ah ? `, detrás de ${ah.code}` : ', en cabeza'}${bh && !bh.retired ? ` y con ${bh.code} pegado` : ''}. Goma al ${pct(m.tyre.wear)} %.`,
          [{ l: 'A por ellos', s: 'motor, goma y riesgo', op: ['restart', m.i, 'attack'], reply: 'Relanzamiento a fondo. Aprovecha el rebufo.', kind: 'go' },
            { l: 'Sin riesgos', s: 'no perder lo ganado', op: ['restart', m.i, 'safe'], reply: 'Sin líos en el relanzamiento.', kind: 'calm' },
            { l: 'Como él vea', s: 'sin órdenes' }], { urgent: true, ttl: 20, tone: 'vsc', valid: () => sim.flag === 'SC' && !m.inPit });
      }
      return;
    }
    if (e.type === 'weather' && (e.what === 'rainStart' || e.what === 'rainMore')) {
      const W = sim.wx;
      for (const m of M.cars) {
        if (m.retired || m.finished || COMPOUNDS[m.tyre.c].wet) continue;
        const txt = `${e.what === 'rainStart' ? 'Empieza a llover' : 'Llueve más'} (${rainWord(W.target)}). ¿Aguantas con lisos o paras ya?`;
        if (m.state === 'garage') this.card(m, 'rainG' + Math.floor(sim.t / 60), 'Lluvia', txt, [{ l: 'Intermedios', s: 'para salir', op: ['next', m.i, { c: 'I', fresh: true }] }, { l: 'Lluvia extrema', s: 'para salir', op: ['next', m.i, { c: 'W', fresh: true }] }, { l: 'Esperar', s: 'en el garaje' }], { urgent: true, tone: 'rain' });
        else if (race) { const R = rejoin(sim, m); this.card(m, 'rain' + e.what + m.lap, 'Lluvia', txt, [this.stop(m, 'I', 'Intermedios', R ? `sale ${R.pos}.º` : 'box ya'), this.stop(m, 'W', 'Lluvia', 'box ya'), { l: 'Aguantar', s: 'con lisos', reply: 'Seguimos con lisos. Dinos cómo está.' }], { urgent: true, ttl: 24, tone: 'rain', voice: [['d', 'Está empezando a llover.']] }); }
        else this.card(m, 'rain' + Math.floor(sim.t / 60), 'Lluvia', txt, [{ l: 'Box ya', op: ['boxNow', m.i], reply: 'Box, box.' }, { l: 'Seguir', s: 'en pista' }], { urgent: true, tone: 'rain' });
      }
      return;
    }
    if (e.type === 'wind') return this.wind(e, race);
    if (e.type === 'badlap' && mine) {
      const run = c.run || {};
      this.card(c, 'bad' + c.lap, e.why === 'tráfico' ? 'Tráfico' : 'Vuelta mala', `${c.code} perdió la lanzada ${e.why === 'tráfico' ? 'por el tráfico' : 'con un error'} y la repetirá (${c.pushN || 0}/${run.laps} hechas).`,
        [{ l: 'Repetir', s: 'otra vuelta', reply: 'No vale, otra vuelta.' }, { l: 'Vale así', s: 'contar', op: ['okLap', c.i], reply: 'Nos vale. Seguimos con el programa.' },
          { l: 'Enfriar antes', op: ['set', c.i, 'nextLap', 'cool'], reply: 'Vuelta tranquila y lo intentamos otra vez.' }], { urgent: true, ttl: 20, valid: () => c.state !== 'garage' });
      return;
    }
    if (!race) {
      if (e.type === 'debris' && mine && e.broken && !c.retired && c.state !== 'garage') this.card(c, 'dmg' + e.part, 'Daños', `${c.code}: ${DMG[e.part]} roto.`, [{ l: 'Box ya', op: ['boxNow', c.i], reply: 'Vuelve a boxes con cuidado.' }, { l: 'Seguir' }], { urgent: true, tone: 'damage' });
      return;
    }
    // carrera
    if (e.type === 'pitin' && c && !mine) {
      for (const m of M.cars) {
        if (m.inPit || m.retired || m.finished || sim.raceLaps - m.lap < 3) continue;
        const { ah, bh } = M.around(m);
        if (!((c === ah && sim.gapTo(m, c) < 3) || (c === bh && sim.gapTo(c, m) < 3))) continue;
        const behind = c === bh, R = rejoin(sim, m), sm = `sale ${R?.pos ?? m.pos}.º`;
        this.card(m, 'rival' + c.code + m.lap, behind ? 'Undercut en marcha' : 'Rival en boxes',
          behind ? `${c.code} para detrás de ${m.code} y saldrá con goma nueva. Puede pasarte si no cubres.` : `${c.code} para delante de ${m.code}. Con goma nueva rueda fuerte: o entras ya, o le sacas tiempo fuera.`,
          [this.stop(m, null, behind ? 'Cubrir: box' : 'Undercut: box', sm), this.set(m, 'pace', 'push', 'Overcut', 'apretar y alargar', 'Nos quedamos fuera. Vueltas de clasificación: empuja.'), { l: 'Ignorar', s: 'sin cambios' }],
          { tone: 'pit', rival: c, ttl: 16, valid: () => !m.inPit && !m.mgr.stopNow });
      }
      return;
    }
    if (!mine) return;
    if (e.type === 'debris' && e.broken && !c.inPit && !c.retired) {
      this.card(c, 'dmg' + e.part, 'Daños', `${DMG[e.part][0].toUpperCase() + DMG[e.part].slice(1)} roto en ${c.code}. La reparación se hace durante el cambio de neumáticos sin alargar la parada.`,
        [this.stop(c, null, 'Reparar', 'box ya'), { l: 'Seguir así', s: 'con cuidado', reply: 'Seguimos. Cuidado en las rápidas.' }], { urgent: true, ttl: 22, tone: 'damage', valid: () => !c.inPit });
      return;
    }
    if (e.type === 'lap' && !c.finished && !c.inPit) this.lap(c);
  }

  // viento: tras la racha, la pista queda con arena. En clasificación, ¿sales ya o esperas a que la barran otros?
  // En carrera, si toca parar pronto, parar con la racha encima sale más barato: mientras, limpian los demás
  wind(e, race) {
    const M = this.M, sim = this.sim, ss = sim.session, A = windInfo(sim); if (!A || A.wet || ss.id.startsWith('FP')) return;
    if (!race) {
      const left = ss.dur - sim.t; if (e.what !== 'calm' || ss.phase !== 'run' || A.cost < 0.3 || left < 150) return;
      const out = sim.cars.filter((o) => o.state === 'track' && !o.retired && !o.inPit && o.lapKind !== 'in').length;
      for (const m of M.cars) {
        if (m.state !== 'garage' || m.out || m.retired || m.mgr.wait) continue;
        const t = `Ha pasado la racha y las eses tienen arena: ahora cuesta ~${nf(A.cost)} s por vuelta. ${out > 3 ? `Hay ${out} coches limpiándola.` : 'Casi nadie en pista para limpiarla.'}${A.next ? ` Puede venir otra racha ${A.when}.` : ''} Quedan ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}.`;
        this.card(m, 'arena' + Math.floor(sim.t / 60), 'Arena en la pista', t, [
          { l: 'Salir ya', s: 'pista libre, pero sucia', op: ['qout', m.i], reply: 'Salimos ya. Con cuidado en las eses, hay arena.', kind: 'go' },
          { l: 'Que limpien otros', s: 'sale solo al limpiarse', op: ['qwait', m.i], reply: 'Esperamos a que la barran. Preparado.', kind: 'calm' },
          { l: 'Lo decido luego', s: 'en el garaje' }], { urgent: true, ttl: 40, tone: 'rain', valid: () => m.state === 'garage' && !m.mgr.wait });
      }
      return;
    }
    if (e.what !== 'gust' || sim.flag !== 'GREEN') return;
    for (const m of M.cars) {
      const sts = m.strategy?.stints, left = sim.raceLaps - m.lap; if (!sts || m.inPit || m.retired || m.finished || m.lap < 3 || left < 3 || m.mgr.stopNow || !this.free(m)) continue;
      const toStop = m.stint < sts.length - 1 ? sts[m.stint].to - m.lap : null, R = rejoin(sim, m);
      const acts = [this.set(m, 'pace', 'save', 'Pasar con cuidado', 'menos goma y menos sustos', 'Racha en las eses. Levanta un poco y no te salgas de la trazada.'), { l: 'Mantener ritmo', s: 'es buen momento para atacar', reply: 'Hay viento en las eses. Sigue a tu ritmo.' }];
      if (toStop != null && toStop <= 4 && this.once(m, 'gustbox' + m.stint)) this.card(m, 'gust', 'Racha y parada cerca', `Racha ${A.word} en las eses: dejará arena un par de vueltas. El plan para en la V${sts[m.stint].to}. Si para ahora, la limpian los demás mientras está en boxes.`,
        [this.stop(m, null, 'Box ya', R ? `sale ${R.pos}.º` : ''), ...acts], { tone: 'pit', ttl: 18, valid: () => !m.inPit && !m.mgr.stopNow });
      else if (e.k > 0.75 && this.once(m, 'gust' + Math.floor(sim.t / 600))) this.card(m, 'gust', 'Racha en las eses', `Viento de ${Math.round((6 + 13 * e.k) * 3.6 / 5) * 5} km/h: se mueve el coche y deja arena, sobre todo fuera de la trazada. Goma al ${pct(m.tyre.wear)} %.`, acts, { ttl: 14, valid: () => !m.inPit });
    }
  }

  // en la parrilla: cómo quieres la salida de cada uno
  gridCards() {
    const M = this.M;
    for (const c of M.cars) {
      if (!this.once(c, 'salida')) continue;
      this.card(c, 'salida', 'La salida', `${c.drv.first} sale ${c.gridPos}.º con el ${nm(c.tyre.c)}. ¿Cómo lo quieres en las primeras curvas?`, [
        { l: 'A saco', s: 'gana sitios, más riesgo', op: ['start', c.i, 'attack'], reply: 'Salida a por todas.', kind: 'go' },
        { l: 'Limpia', s: 'sin toques', op: ['start', c.i, 'clean'], reply: 'Cabeza fría hasta la segunda vuelta.', kind: 'calm' },
        { l: 'Como él vea', s: 'sin órdenes' }], { urgent: true, ttl: 1e5, tone: 'start', valid: () => M.onGrid() });
    }
  }

  // lo que se mira al acabar cada vuelta de carrera: como mucho una tarjeta por coche
  lap(c) {
    const M = this.M, sim = this.sim, m = c.mgr, left = sim.raceLaps - c.lap, { ah, bh } = M.around(c), W = sim.wx;
    const gA = ah ? sim.gapTo(c, ah) : null, gB = bh && !bh.retired ? sim.gapTo(bh, c) : null;
    // el recorte solo se mide contra el mismo coche de la vuelta anterior (tras un adelantamiento o una parada es otro)
    const pA = c.mgAcar === ah ? c.mgA : null, pB = c.mgBcar === bh ? c.mgB : null; c.mgA = gA; c.mgB = gB; c.mgAcar = ah; c.mgBcar = bh;
    const sts = c.strategy.stints, st = sts[c.stint], slick = !COMPOUNDS[c.tyre.c].wet;
    const toStop = c.stint < sts.length - 1 ? st.to - c.lap : null, R = rejoin(sim, c);
    const salida = R ? (R.traffic ? `sale ${R.pos}.º en tráfico` : `sale ${R.pos}.º`) : '';
    // reglamento: en seco, dos compuestos o descalificado. Se avisa con margen y, en la última oportunidad, el ingeniero
    // lo mete en boxes por su cuenta (nadie pierde una carrera por despiste; cancelarlo es cosa suya)
    if (owesCompound(c) && !m.stopNow && !sim.autoMgr && (left === 3 || left === 2) && this.once(c, 'regla' + left)) {
      // (con la pista mojada, goma de agua: es lo que toca y además libra de la regla)
      const u = c.tyre.used, best = slickFor(sim.T, left, sim.raceLaps), pref = [best, ...['M', 'S', 'H'].filter((x) => x !== best)];
      const others = W.line > 0.75 ? ['W', 'I'] : W.line > CROSS + 0.04 ? ['I', 'W'] : pref.filter((x) => !u.has(x));
      if (left === 2) {
        M.cmd({ a: 'op', op: ['stopNow', c.i, others[0]], i: c.i, txt: 'Parada obligatoria' });
        M.say(c, [['e', `Box, box. Hay que usar dos compuestos: entras ahora al ${nm(others[0])}.`], ['d', 'Copiado.']], 4);
        return;
      }
      return this.card(c, 'regla', 'Regla de gomas', `${c.code} solo ha usado el ${nm(c.tyre.c)}. Tiene que cambiar de compuesto: si no lo pides tú, el ingeniero lo mete en la próxima vuelta.`,
        [this.stop(c, others[0], `Box: ${COMPOUNDS[others[0]].name}`, salida), this.stop(c, others[1], `Box: ${COMPOUNDS[others[1]].name}`, salida), { l: 'Aún no', s: 'entra en la siguiente' }], { urgent: true, ttl: 24, tone: 'pit', valid: () => !c.inPit && !m.stopNow });
    }
    // parada del plan: la tarjeta (no entra si no se pide)
    if (toStop != null && toStop <= 1 && !m.stopNow && left > 0 && this.once(c, 'due' + c.stint + '-' + st.to)) {
      const nx = sts[c.stint + 1].c;
      return this.card(c, 'due' + c.stint, 'Toca parar', `El plan pide el ${nm(nx)} en esta vuelta. Goma al ${pct(c.tyre.wear)} %${R ? `. Si entra, ${salida}` : ''}.`,
        [this.stop(c, null, 'Box ya', salida), { l: 'Alargar 2', s: 'vueltas más fuera', op: ['stint', c.i, 2], reply: 'Alargamos. Gestiona la goma.', kind: 'calm' }, { l: 'Seguir', s: 'te avisamos', reply: 'Nos quedamos fuera.' }],
        { urgent: true, ttl: 22, tone: 'pit', valid: () => !c.inPit && !m.stopNow });
    }
    // ventana de parada: con aire por delante, se puede elegir cuándo
    if (toStop != null && toStop >= 2 && toStop <= 3 && c.lap >= 2 && left > 2 && !m.stopNow && this.once(c, 'win' + c.stint)) {
      const under = ah && !ah.inPit && gA != null && gA < 2.8 && ah.stops <= c.stops && R && R.pos - c.pos < 9;
      const acts = [this.stop(c, null, under ? 'Undercut ya' : 'Parar ya', salida), { l: 'Alargar 2', s: 'vueltas más fuera', op: ['stint', c.i, 2], reply: 'Alargamos la tanda.', kind: 'calm' }, { l: 'Como el plan', s: `vuelta ${st.to}`, reply: `Copiado. Box en la vuelta ${st.to}.` }];
      return this.card(c, 'win' + c.stint, 'Ventana abierta', `${under ? `${ah.code} está a ${nf(gA)} s: si paras antes puedes pasarle en boxes (undercut). ` : ''}${R ? `Entrando ya, ${salida}${R.ahead ? `, con ${R.ahead.car.code} a ${nf(R.ahead.gap)} s` : ''}.` : ''} Goma al ${pct(c.tyre.wear)} %.`, acts, { ttl: 20, tone: 'pit', rival: under ? ah : null, valid: () => !c.inPit && !m.stopNow });
    }
    if (m.ers === 'boost' && c.ers <= 0.02 && this.once(c, 'bat' + c.lap)) return this.card(c, 'bat', 'Batería', `${c.code} sin batería: el modo ataque ya no da nada.`, [this.set(c, 'ers', 'charge', 'Recargar', '40 % por vuelta'), this.set(c, 'ers', 'normal', 'Normal', 'estable')], { tone: 'motor', ttl: 14 });
    if (slick && W.line > CROSS + 0.05 && left > 1 && waterLoss(c.tyre.c, Math.max(W.line, waterNext(W.line, W.target))) * left > pitLoss(sim) && this.free(c)) return this.card(c, 'wet' + c.lap, 'Sin agarre', `Con lisos sobre agua (${Math.round(W.line * 100)} % en la trazada) se pierden ~${Math.max(1, Math.round(waterLoss(c.tyre.c, W.line)))} s por vuelta frente a la goma buena.`, [this.stop(c, W.line > 0.75 ? 'W' : 'I', W.line > 0.75 ? 'Lluvia' : 'Intermedios', 'box ya'), { l: 'Aguantar', s: 'una vuelta más', reply: 'Aguanta una vuelta más.' }], { urgent: true, tone: 'rain', voice: [['d', pick(['No hay agarre, es una pista de hielo.', '¡No puedo con los lisos!'])]], valid: () => !c.inPit });
    if (!slick && W.target < 0.1 && left > 2) {
      // el cruce: con el agua que habrá al acabar la vuelta que viene, que es cuando pisaría la pista con lisos
      const next = waterNext(W.line, W.target), hot = c.tyre.temp * 68 + 30 > RUBBER[c.tyre.c].cook - 6 || c.tyre.wear > 0.55;
      const d = slickFor(sim.T, left, sim.raceLaps), alt = d === 'H' ? 'M' : d === 'M' ? 'H' : 'M', acts = [this.stop(c, d, COMPOUNDS[d].name, salida || 'box ya'), this.stop(c, alt, COMPOUNDS[alt].name, 'box ya')];
      if (hot && W.line < CROSS && this.once(c, 'cocida' + c.stint)) {
        const cost = lapLoss(sim.T, c.tyre.c, Math.min(1, c.tyre.wear + 0.2), next) - lapLoss(sim.T, d, 0.05, next);
        return this.card(c, 'dry' + c.stint, 'Goma recalentada', `${nm(c.tyre.c)[0].toUpperCase() + nm(c.tyre.c).slice(1)} al ${pct(c.tyre.wear)} % y sin agua que la enfríe: ~${Math.max(1, Math.round(cost))} s por vuelta más lento que con lisos, y va a más.`, [...acts, { l: 'Aguantar', s: 'cada vuelta peor' }], { urgent: true, tone: 'rain', voice: [['d', 'Se deshacen, no me queda goma.']], valid: () => !c.inPit && !m.stopNow });
      }
      if (next < CROSS && this.once(c, 'dry' + c.stint)) {
        return this.card(c, 'dry' + c.stint, 'Se seca: el cruce', `Agua en la trazada: ${Math.round(W.line * 100)} %. Por debajo del ${Math.round(CROSS * 100)} % ya corren más los lisos. Pronto es resbaladizo; tarde, las de agua se cuecen en dos o tres vueltas.`, [...acts, { l: 'Aguantar', s: 'una vuelta más, a ver' }], { urgent: true, tone: 'rain', voice: [['d', 'Se está abriendo un carril seco.']], valid: () => !c.inPit && !m.stopNow });
      }
    }
    // el cambio de gomas de agua: cuándo pasar de lluvia a intermedios (se seca) o al revés (arrecia)
    if (c.tyre.c === 'W' && W.line < 0.7 && W.line >= 0.14 && W.target < W.line && left > 2 && this.once(c, 'cruce' + c.stint + (W.line < 0.45 ? 'b' : 'a'))) {
      return this.card(c, 'cross' + c.stint, 'Hora de intermedios', `La trazada ya no pide lluvia extrema (agua ${Math.round(W.line * 100)} %). Con intermedios se rueda bastante más rápido${salida ? `; entrando ya, ${salida}` : ''}.`,
        [this.stop(c, 'I', 'Intermedios', 'box ya'), { l: 'Aguantar', s: 'en lluvia', reply: 'Seguimos con las de lluvia.' }], { urgent: true, ttl: 24, tone: 'rain', voice: [['d', 'Las de lluvia se están calentando demasiado.']], valid: () => !c.inPit && !m.stopNow });
    }
    if (c.tyre.c === 'I' && W.line > 0.82 && W.target >= W.line - 0.05 && left > 2 && this.once(c, 'mas' + c.stint)) {
      return this.card(c, 'deluge', 'Demasiada agua', `Los intermedios ya no evacuan (agua ${Math.round(W.line * 100)} %). Las de lluvia extrema agarran más.`,
        [this.stop(c, 'W', 'Lluvia', 'box ya'), { l: 'Aguantar', s: 'en intermedios', reply: 'Aguanta un poco más.' }], { urgent: true, ttl: 22, tone: 'rain', voice: [['d', 'Hago aquaplaning.']], valid: () => !c.inPit && !m.stopNow });
    }
    // radar: viene agua (puede que sí, puede que no)
    const F = forecast(sim);
    if (slick && F && (F.kind === 'rain' || F.kind === 'more') && F.rain > 0.2 && F.mins <= 7 && F.prob >= 40 && left > 3 && this.once(c, 'radar' + Math.floor(sim.t / 420))) {
      return this.card(c, 'radar', 'Radar', `Posible lluvia ${rainWord(F.rain)} en ~${F.mins} min (${F.prob} %). ${toStop != null ? `El plan paraba en la V${st.to}.` : 'No hay más paradas en el plan.'}`,
        [{ l: 'Esperar la lluvia', s: 'retrasar la parada', op: ['stint', c.i, 3], reply: 'Alargamos hasta ver qué cae.', kind: 'calm' }, this.stop(c, null, 'Parar ya', salida), { l: 'Ignorar', s: 'que siga' }], { tone: 'rain', ttl: 20 });
    }
    if (c.tyre.wear > 0.62 && left > 2 && !(toStop != null && toStop <= 2) && !m.stopNow && this.once(c, 'deg' + c.stint)) {
      const wl = M.wpl(c, c.tyre.c);
      return this.card(c, 'deg' + c.stint, 'Gomas', `Goma al ${pct(c.tyre.wear)} %: ~${Math.round(tyreLaps(c, wl))} vueltas antes de que caiga el agarre (quedan ${left}).`,
        [this.stop(c, null, 'Box ya', salida), this.set(c, 'pace', 'save', 'Cuidar', '+0,9 s/v, 40 % menos goma', 'Gestiona: levanta y deja correr.'), { l: 'Aguantar', s: 'a ver', reply: 'Aguanta, lo necesitamos.' }],
        { tone: 'tyre', ttl: 20, voice: [['d', pick(['Las gomas se acaban.', 'Pierdo mucho detrás.'])]], valid: () => !c.inPit });
    }
    // el compañero, más rápido, detrás
    const mate = M.cars.find((x) => x !== c);
    if (mate && bh === mate && gB != null && gB < 1.1 && !M.ord?.hold && !M.ord?.yield && mate.lastLap && c.lastLap && c.lastLap - mate.lastLap > 0.3 && left > 2 && this.once(c, 'mate' + Math.floor(c.lap / 3))) {
      return this.card(c, 'mate', 'Equipo', `${mate.code} va ${nf(c.lastLap - mate.lastLap)} s por vuelta más rápido que ${c.code} y lo tiene a ${nf(gB)} s.`,
        [{ l: `Pasa ${mate.code}`, s: 'orden de equipo', op: ['order', c.i, 'swap'] }, { l: 'Mantener', s: 'no se atacan', op: ['order', c.i, 'hold'] }, { l: 'Que peleen', s: 'con cuidado' }], { tone: 'team', ttl: 18 });
    }
    const last = left >= 2 && left <= 4;
    if (last && c.pos <= 14 && ((gA != null && gA < 3) || (gB != null && gB < 3)) && this.once(c, 'end')) {
      return this.card(c, 'end', 'Recta final', `Quedan ${left} vueltas y va ${c.pos}.º${gA != null && gA < 3 ? `, ${ah.code} a ${nf(gA)} s` : ''}${gB != null && gB < 3 ? `, ${bh.code} a ${nf(gB)} s detrás` : ''}.`,
        [{ l: 'Todo o nada', s: 'ataque, batería, agresivo', op: ['all', c.i], reply: 'Sin guardar nada. ¡A por todas!', kind: 'go' }, { l: 'Traer el coche', s: 'cuidar y no arriesgar', op: ['bring', c.i], reply: 'Trae el coche a casa.', kind: 'calm' }, { l: 'Como vas', s: 'sin cambios' }], { tone: 'end', ttl: 22 });
    }
    if (!this.free(c)) return;
    // ataque: tiene al de delante a tiro
    if (gA != null && pA != null && gA < 1.6 && gA > 0.3 && pA - gA > 0.1 && left > 1 && ah.team !== c.team && !ah.inPit && this.once(c, 'att' + ah.code)) {
      const ask = c.drv.agg >= 0.84 && m.pace !== 'push' && (m.trust ?? 0.7) >= 0.4;
      return this.card(c, 'att', this.rival(c, ah) ? 'Tu rival delante' : ask ? 'Pide atacar' : 'A tiro', `${ah.code} a ${nf(gA)} s y ${closing(pA - gA)}. Batería al ${Math.round(c.ers * 100)} %.`,
        [{ ...this.set(c, 'ers', 'boost', 'Motor a ataque', `${Math.round(c.ers * 100)} % batería`, 'Modo ataque: a por él.') }, this.set(c, 'fight', 'hard', 'Atacar en la frenada', 'más riesgo de toque', 'Ve a por él en la frenada.'), ask ? { l: 'Todavía no', s: 'paciencia', op: ['trust', c.i, -0.03], reply: 'Aguanta, aún no.' } : { l: 'Paciencia', s: 'cuida la goma' }],
        { tone: 'attack', rival: ah, ttl: 15, voice: ask ? [['d', pick([`Voy más rápido que ${ah.code}. ¿Voy a por él?`, 'Déjame atacar ahora.'])]] : null });
    }
    // defensa
    if (gB != null && pB != null && gB < 1.6 && pB - gB > 0.1 && left > 1 && bh.team !== c.team && this.once(c, 'def' + bh.code)) {
      return this.card(c, 'def', this.rival(c, bh) ? 'Tu rival detrás' : 'Te atacan', `${bh.code} a ${nf(gB)} s y ${closing(pB - gB)}.`,
        [this.set(c, 'fight', 'hard', 'Cerrar la puerta', 'agresivo', 'Cierra la puerta, no le dejes nada.'), this.set(c, 'ers', 'boost', 'Motor a ataque', `${Math.round(c.ers * 100)} % batería`, 'Modo ataque en el motor.'), this.set(c, 'fight', 'calm', 'Dejarle ir', 'sin arriesgar', 'No merece la pena: déjale.')],
        { tone: 'defend', rival: bh, ttl: 15 });
    }
  }
}
