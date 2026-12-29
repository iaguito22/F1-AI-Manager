// Temporada: el enlace con la carrera. Antes, la partida que hay que montar; durante, lo que hay que anotar (contactos,
// adelantamientos, averías, órdenes) y al acabar, el informe que aplica state.processRace. No toca la pantalla.
import { failures, weatherOf, trackOf, lapsOf, rngFor, mine, rivalOf } from './state.js';
import { TIERS } from './data.js';

// lo que la portada entrega a main.js para correr el gran premio que toca
export function raceChoice(S, format = 'race') {
  const r = rngFor(S, 61);
  return {
    mode: 'mgr', season: true, team: S.team, track: trackOf(S), raceLaps: lapsOf(S), weather: weatherOf(S).kind,
    seed: Math.floor(r() * 4294967296) >>> 0, start: format === 'full' ? 'FP' : format === 'quali' ? 'Q1' : 'RACE', direct: format === 'race', fpMin: 15,
    trust: Object.fromEntries(mine(S).map((c) => [c, S.drivers[c].trust])),
    rivals: Object.fromEntries(mine(S).map((c) => [c, rivalOf(S, c)?.code]).filter(([, r]) => r)),
  };
}

export function watchRace(S, sim) {
  const myCodes = mine(S), fails = failures(S);
  const contacts = [], overtakes = [], yields = new Set(), practice = {}, dmg = {}, seenHit = new Map();
  const inRace = () => sim.session?.id === 'RACE';
  sim.on((e) => {
    const c = e.car;
    if (e.type === 'lap' || e.type === 'untimedLap') {
      if (!inRace()) { if (myCodes.includes(c.code) && sim.session.id.startsWith('FP')) practice[c.code] = (practice[c.code] || 0) + 1; return; }
      const f = fails.find((x) => x.code === c.code && x.lap === c.lap);
      if (f && !c.retired && !c.finished) { fails.splice(fails.indexOf(f), 1); sim.retire(c, 'avería'); }
      if (myCodes.includes(c.code)) { const y = sim.teamOrders?.[c.team.id]?.yield; if (y) yields.add(y.code); }
      return;
    }
    if (!inRace()) return;
    if (e.type === 'contact' && e.other) {
      const k = [c.code, e.other.code].sort().join('|');
      if ((seenHit.get(k) ?? -99) + 15 < sim.t) contacts.push([c.code, e.other.code]);
      seenHit.set(k, sim.t);
    } else if (e.type === 'overtake' && e.other) overtakes.push([c.code, e.other.code]);
    else if (e.type === 'debris' && e.broken) dmg[c.code] = (dmg[c.code] || 0) + 1;
  });
  return {
    // partida guardada: lo anotado hasta ahora
    save: () => ({ contacts, overtakes, yields: [...yields], practice, dmg }),
    load(d) { if (!d) return; contacts.push(...d.contacts); overtakes.push(...d.overtakes); d.yields.forEach((y) => yields.add(y)); Object.assign(practice, d.practice); Object.assign(dmg, d.dmg); },
    report(cls, manager) {
      const trust = {};
      for (const c of manager?.cars || []) trust[c.code] = c.mgr.trust;
      return {
        results: cls.map((c, i) => ({ code: c.code, pos: i + 1, grid: c.gridPos, retired: !!c.retired, dsq: !!c.dsq, dmg: dmg[c.code] || 0 })),
        fastest: sim.fastest?.car?.code || null, contacts, overtakes, yields: [...yields], practice, trust,
      };
    },
  };
}
export { TIERS };
