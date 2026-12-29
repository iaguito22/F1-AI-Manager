// Temporada: el estado y sus reglas (puntos, dinero, mejoras, pilotos, rivalidades, objetivos y fichajes).
// Todo puro y sembrado: lo mismo en el navegador que en node (tools/season.mjs). Ni Math.random ni reloj.
import { TEAMS, DRIVERS } from '../teams.js';
import { lapsAt } from '../track.js';
import { CALENDAR, CAL6, PTS, RAIN_P, TIERS, TEAM_TIER, AREAS, MAX_LEVEL, FAIL_P, RISK_GAIN, FOCUS, STAT_NAME } from './data.js';

const CAR_KEYS = ['power', 'aero', 'grip', 'drag', 'crew', 'rel'];
const DRV_KEYS = ['pace', 'craft', 'agg', 'cons', 'tyre', 'learn', 'know'];
// valores de fábrica (antes de que ningún fin de semana los toque)
const BASE_CARS = Object.fromEntries(TEAMS.map((t) => [t.id, Object.fromEntries(CAR_KEYS.map((k) => [k, t[k]]))]));
const BASE_DRV = Object.fromEntries(DRIVERS.map((d) => [d.code, { team: d.team, ...Object.fromEntries(DRV_KEYS.map((k) => [k, d[k]])) }]));

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const r2 = (x) => Math.round(x * 100) / 100;

// azar con semilla: el mismo para la misma partida, vuelta a vuelta
export function rngFor(S, salt) {
  let h = (S.seed ^ Math.imul(S.year * 977 + S.round * 131 + salt, 2654435761)) >>> 0;
  return () => {
    h = (h + 0x6d2b79f5) >>> 0;
    let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const driversOf = (S, team) => Object.keys(S.drivers).filter((c) => S.drivers[c].team === team);
export const mine = (S) => driversOf(S, S.team);
export const tier = (S, team = S.team) => TIERS[TEAM_TIER[team]];
export const trackOf = (S, round = S.round) => { const C = S.cal || CAL6; return C[round % C.length]; };
export const lapsOf = (S) => lapsAt(trackOf(S), S.laps);
export const over = (S) => S.round >= S.races || S.fired;

// ---------------------------------------------------------------- nueva temporada
export function newSeason({ team, seed = 1, races = CALENDAR.length, laps = 12 }) {
  const S = {
    v: 1, seed: seed >>> 0, year: 1, round: 0, races, laps, team, cal: CALENDAR.slice(),
    money: TIERS[TEAM_TIER[team]].money, confidence: 60, fired: false,
    cars: {}, drivers: {}, teams: {}, dev: [], rivals: {}, history: [], news: [], goals: null, debrief: null, champions: [],
  };
  for (const t of TEAMS) { S.cars[t.id] = { ...BASE_CARS[t.id], lv: { motor: 0, aero: 0, chasis: 0, fiab: 0, boxes: 0 } }; S.teams[t.id] = { pts: 0, wins: 0 }; }
  for (const d of DRIVERS) S.drivers[d.code] = { ...BASE_DRV[d.code], morale: 0.65, trust: 0.7, pts: 0, wins: 0, podiums: 0, focus: 'ritmo' };
  S.goals = goalsFor(S);
  news(S, `Bienvenido a ${teamName(S.team)}. Objetivo de la temporada: ${tier(S).goalText.toLowerCase()}.`);
  return S;
}
const teamName = (id) => TEAMS.find((t) => t.id === id)?.name || id;
export function news(S, text) { S.news.unshift({ y: S.year, r: S.round, text }); if (S.news.length > 40) S.news.pop(); }

// ---------------------------------------------------------------- fuerza de cada coche y piloto
export const carScore = (c) => (c.power - 760) * 0.052 + (c.aero - 1) * 20 + (c.grip - 1) * 38 - (c.drag - 1) * 12;
export const drvScore = (d) => (d.pace - 0.8) * 7 + (d.cons - 0.8) * 2.5 + (d.craft - 0.8) * 1.2 + (d.tyre - 0.8) * 1.2 + (d.morale - 0.65) * 0.5;
export const strength = (S, code) => carScore(S.cars[S.drivers[code].team]) + drvScore(S.drivers[code]);
export function expectedOrder(S) { return Object.keys(S.drivers).sort((a, b) => strength(S, b) - strength(S, a)); }
export const overall = (d) => d.pace * 0.45 + d.craft * 0.2 + d.cons * 0.2 + d.tyre * 0.15;

// valores que usa la simulación: la moral pesa un poco
export function effective(d) {
  const m = d.morale - 0.65;
  return { pace: clamp(d.pace + m * 0.025, 0.6, 0.995), craft: d.craft, agg: d.agg, cons: clamp(d.cons + m * 0.06, 0.5, 0.99), tyre: d.tyre, learn: d.learn, know: d.know };
}
// deja TEAMS y DRIVERS como dice la temporada (antes de crear la simulación)
export function applyToGame(S) {
  for (const t of TEAMS) Object.assign(t, Object.fromEntries(CAR_KEYS.map((k) => [k, S.cars[t.id][k]])));
  for (const d of DRIVERS) Object.assign(d, { team: S.drivers[d.code].team, ...effective(S.drivers[d.code]) });
}

// ---------------------------------------------------------------- tiempo y averías del gran premio
export function weatherOf(S, round = S.round) {
  const r = rngFor(S, 11), p = clamp(RAIN_P[trackOf(S, round)] + (r() - 0.5) * 0.3, 0.05, 0.8);
  const roll = r(), kind = roll < p * 0.3 ? 'wet' : roll < p ? 'mixed' : 'dry';
  return { p: Math.round(p * 20) * 5, kind };
}
// quién romperá y en qué vuelta (lo decide la fiabilidad)
export function failures(S) {
  const r = rngFor(S, 23), out = [];
  for (const code of Object.keys(S.drivers)) {
    const p = clamp((1 - S.cars[S.drivers[code].team].rel) * 30, 0, 0.3), roll = r(), lap = 1 + Math.floor(r() * Math.max(1, lapsOf(S) - 1));
    if (roll < p) out.push({ code, lap });
  }
  return out;
}

// ---------------------------------------------------------------- objetivos del gran premio
const classified = (x) => !x.retired && !x.dsq;
export const GOALS = {
  win: { text: 'Ganar la carrera', check: (R, my) => my.some((x) => x.pos === 1) },
  podium: { text: 'Un coche en el podio', check: (R, my) => my.some((x) => classified(x) && x.pos <= 3) },
  both10: { text: 'Los dos coches en los puntos', check: (R, my) => my.every((x) => classified(x) && x.pos <= 10) },
  top8: { text: 'Un coche entre los 8 primeros', check: (R, my) => my.some((x) => classified(x) && x.pos <= 8) },
  points: { text: 'Puntuar con un coche', check: (R, my) => my.some((x) => classified(x) && x.pos <= 10) },
  top13: { text: 'Un coche entre los 13 primeros', check: (R, my) => my.some((x) => classified(x) && x.pos <= 13) },
  both: { text: 'Los dos coches en la meta', check: (R, my) => my.every((x) => classified(x)) },
  gain3: { text: 'Ganar 3 puestos con un piloto', check: (R, my) => my.some((x) => classified(x) && x.grid - x.pos >= 3) },
  gain5: { text: 'Ganar 5 puestos con un piloto', check: (R, my) => my.some((x) => classified(x) && x.grid - x.pos >= 5) },
  fast: { text: 'Marcar la vuelta rápida', check: (R, my) => my.some((x) => x.code === R.fastest) },
};
const POOL = {
  top: { board: ['win', 'podium', 'both10'], sponsor: ['podium', 'both10', 'fast', 'gain3'] },
  mid: { board: ['top8', 'points', 'both'], sponsor: ['gain3', 'top8', 'both', 'points'] },
  small: { board: ['top13', 'both', 'gain3'], sponsor: ['points', 'gain3', 'gain5', 'both'] },
};
export function goalsFor(S) {
  const r = rngFor(S, 31), pool = POOL[TEAM_TIER[S.team]], pick = (a) => a[Math.floor(r() * a.length)];
  // el patrocinador pide algo de otra clase: dos encargos casi iguales no dan nada que decidir
  const family = (g) => (g.startsWith('gain') ? 'gain' : g.startsWith('both') ? 'both' : 'place');
  const board = pick(pool.board), sponsor = pick(pool.sponsor.filter((g) => family(g) !== family(board)));
  const reward = { win: 9, podium: 6, both10: 5, top8: 5, points: 4, top13: 3, both: 2.5, gain3: 3, gain5: 5, fast: 2.5 };
  return { board: { id: board, reward: reward[board] * 0.6 }, sponsor: { id: sponsor, reward: reward[sponsor] } };
}

// ---------------------------------------------------------------- mejoras
// rendimientos decrecientes en cabeza y ventaja al que copia: el que manda en un área saca menos de cada mejora
export function frontier(S, team, area) {
  const A = AREAS[area], sign = A.step < 0 ? -1 : 1, mine = S.cars[team][A.key] * sign;
  const ahead = TEAMS.filter((t) => t.id !== team && S.cars[t.id][A.key] * sign > mine).length;
  return ahead === 0 ? 0.55 : ahead <= 2 ? 0.8 : ahead >= 7 ? 1.3 : 1;
}
export const reliabilityMax = (C, area) => area === 'fiab' && C.rel >= 1;
export const devGain = (C, area, gain) => area === 'fiab' ? Math.min(gain, Math.max(0, 1 - C.rel)) : gain;
export const devBusy = (S, area) => S.dev.some((d) => d.area === area);
export function canDevelop(S, area, risky) {
  const A = AREAS[area], lv = S.cars[S.team].lv[area];
  return !!A && !reliabilityMax(S.cars[S.team], area) && lv < MAX_LEVEL && !devBusy(S, area) && S.dev.length < 2 && S.money >= devCost(S, area, risky);
}
export const devCost = (S, area, risky) => r2(AREAS[area].cost * (1 + S.cars[S.team].lv[area] * 0.25) * (risky ? 1.1 : 1));
export function develop(S, area, risky) {
  if (!canDevelop(S, area, risky)) return false;
  const cost = devCost(S, area, risky); S.money = r2(S.money - cost);
  S.dev.push({ area, risky: !!risky, cost, ready: S.round + 1 });
  return true;
}
// llegan las mejoras pedidas antes de este gran premio
function deliver(S, lines) {
  const r = rngFor(S, 41);
  for (const d of [...S.dev]) {
    if (d.ready > S.round) continue;
    S.dev.splice(S.dev.indexOf(d), 1);
    const A = AREAS[d.area], C = S.cars[S.team];
    const ok = !d.risky || r() > FAIL_P;
    const gain = devGain(C, d.area, A.step * frontier(S, S.team, d.area) * (d.risky ? (ok ? RISK_GAIN : 0.15) : 1));
    C[A.key] += gain; C.lv[d.area]++;
    const t = `${A.name}: ${ok ? (d.risky ? '¡la apuesta sale bien!' : 'llega la mejora') : 'la pieza no funciona como prometía'} (${A.unit(gain)}).`;
    lines.push({ ok, text: t }); news(S, t);
  }
}
function aiDevelop(S) {
  // si vas delante, los grandes aprietan
  const r = rngFor(S, 43), chased = S.teams[S.team].pts > 0 && teamPos(S) <= 2;
  for (const t of TEAMS) {
    if (t.id === S.team) continue;
    // los grandes llegan con algo cada gran premio (y a veces con dos cosas)
    const tr = TEAM_TIER[t.id], n = tr === 'top' ? (r() < (chased ? 0.8 : 0.35) ? 2 : 1) : r() < (tr === 'mid' ? 0.65 : 0.4) ? 1 : 0;
    for (let k = 0; k < n; k++) {
      const areas = Object.keys(AREAS).filter((a) => S.cars[t.id].lv[a] < MAX_LEVEL && !reliabilityMax(S.cars[t.id], a)); if (!areas.length) break;
      // primero donde más flojo van
      const w = areas.map((a) => (frontier(S, t.id, a) > 0.9 ? 2 : 1)), tot = w.reduce((x, y) => x + y, 0);
      let pick = r() * tot, i = 0; while ((pick -= w[i]) > 0) i++;
      const a = areas[i], A = AREAS[a];
      S.cars[t.id][A.key] += devGain(S.cars[t.id], a, A.step * frontier(S, t.id, a) * (0.8 + r() * 0.5)); S.cars[t.id].lv[a]++;
    }
  }
}

// ---------------------------------------------------------------- pilotos
export const rivalKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
export const rivalHeat = (S, a, b) => S.rivals[rivalKey(a, b)] || 0;
export function rivalOf(S, code) {
  let best = null, heat = 30;
  for (const [k, v] of Object.entries(S.rivals)) { const [a, b] = k.split('|'); if ((a === code || b === code) && v >= heat) { heat = v; best = a === code ? b : a; } }
  return best ? { code: best, heat, word: heat >= 60 ? 'Enemistad' : 'Rivalidad' } : null;
}
export const salary = (d) => r2(clamp((overall(d) - 0.78) * 14, 0.3, 3));
export const fee = (d) => r2(clamp((overall(d) - 0.76) * 110, 3, 28));

function evolve(S, R, lines) {
  const r = rngFor(S, 53), order = expectedOrder(S), pos = Object.fromEntries(R.results.map((x) => [x.code, x]));
  for (const code of Object.keys(S.drivers)) {
    const d = S.drivers[code], x = pos[code]; if (!x) continue;
    const own = d.team === S.team, before = { pace: d.pace, craft: d.craft, cons: d.cons, tyre: d.tyre, morale: d.morale };
    if (own) {
      // lo que le has mandado practicar; si además ha rodado en libres, más
      const stat = FOCUS[d.focus].stat, laps = R.practice?.[code] || 0;
      d[stat] = clamp(d[stat] + 0.004 * (0.5 + d.learn) * (0.6 + r() * 0.8) * (1 + clamp(laps / 12, 0, 1) * 0.8), 0.5, 0.99);
      if (R.trust?.[code] != null) d.trust = clamp(R.trust[code], 0.15, 1);
    } else d.pace = clamp(d.pace + (r() - 0.46) * 0.004 + (d.learn > 0.88 ? 0.0012 : 0), 0.6, 0.99);
    // ánimo: comparado con lo que se esperaba de su coche y de él
    const exp = order.indexOf(code) + 1;
    let dm = !classified(x) ? -0.07 : clamp((exp - x.pos) * 0.012, -0.08, 0.09);
    const mate = driversOf(S, d.team).find((c) => c !== code);
    if (mate && pos[mate] && classified(x)) dm += x.pos < pos[mate].pos ? 0.015 : -0.015;
    if (R.yields?.includes(code)) dm -= 0.06;
    d.morale = clamp(d.morale + dm + (0.65 - d.morale) * 0.05, 0.15, 1);
    if (own) {
      const ch = [];
      for (const k of Object.keys(STAT_NAME)) if (Math.round(d[k] * 100) !== Math.round(before[k] * 100)) ch.push(`${STAT_NAME[k]} ${d[k] > before[k] ? '+' : '−'}${Math.abs(Math.round(d[k] * 100) - Math.round(before[k] * 100))}`);
      const mood = Math.round((d.morale - before.morale) * 100);
      lines.push({ code, gains: ch, mood });
    }
  }
}
function rivalries(S, R, lines) {
  const mineNow = mine(S), heat = (a, b, v) => { if (a === b) return; const k = rivalKey(a, b); S.rivals[k] = clamp((S.rivals[k] || 0) + v, 0, 100); };
  const was = Object.fromEntries(mineNow.map((c) => [c, rivalOf(S, c)?.code]));
  for (const k of Object.keys(S.rivals)) { S.rivals[k] = Math.max(0, S.rivals[k] - 4); if (!S.rivals[k]) delete S.rivals[k]; }
  for (const [a, b] of R.contacts || []) if (mineNow.includes(a) || mineNow.includes(b)) heat(a, b, 22);
  for (const [a, b] of R.overtakes || []) if (mineNow.includes(a) || mineNow.includes(b)) heat(a, b, 7);
  const by = [...R.results].sort((a, b) => a.pos - b.pos);
  for (const c of mineNow) { const i = by.findIndex((x) => x.code === c); for (const j of [i - 1, i + 1]) if (by[j] && classified(by[i]) && classified(by[j]) && S.drivers[by[j].code].team !== S.team) heat(c, by[j].code, 4); }
  for (const c of mineNow) {
    const rv = rivalOf(S, c); if (!rv) continue;
    const me = R.results.find((x) => x.code === c), him = R.results.find((x) => x.code === rv.code);
    if (me && him && classified(me)) {
      const won = !classified(him) || me.pos < him.pos;
      S.drivers[c].morale = clamp(S.drivers[c].morale + (won ? 0.04 : -0.03), 0.15, 1);
      lines.push({ code: c, rival: rv.code, won, heat: rv.heat });
    }
    if (rv.code !== was[c]) news(S, `${c} y ${rv.code}: ${rv.word.toLowerCase()} en marcha.`);
  }
}

// ---------------------------------------------------------------- después de la carrera
// R = { results:[{code,pos,grid,retired,dmg}], fastest, contacts:[[a,b]], overtakes:[[a,b]], yields:[code], practice:{code:vueltas}, trust:{code:n} }
export function processRace(S, R) {
  if (over(S)) return null;
  const track = trackOf(S), D = { round: S.round, track, money: [], goals: [], upgrades: [], drivers: [], rivals: [], results: null };
  const results = [...R.results].sort((a, b) => a.pos - b.pos);
  for (const x of results) {
    const pts = !classified(x) ? 0 : PTS[x.pos - 1] || 0;
    x.pts = pts;
    const d = S.drivers[x.code]; d.pts += pts; if (x.pos === 1 && classified(x)) d.wins++; if (x.pos <= 3 && classified(x)) d.podiums++;
    S.teams[d.team].pts += pts; if (x.pos === 1 && classified(x)) S.teams[d.team].wins++;
  }
  D.results = results.map((x) => ({ code: x.code, pos: x.pos, grid: x.grid, retired: !!x.retired, dsq: !!x.dsq, pts: x.pts, team: S.drivers[x.code].team }));
  const my = results.filter((x) => S.drivers[x.code].team === S.team);
  const T = tier(S), pts = my.reduce((a, x) => a + x.pts, 0);
  const money = (label, v) => { if (!v) return; D.money.push({ label, v: r2(v) }); S.money = r2(S.money + v); };
  money('Patrocinio', T.sponsor);
  money(`Premio (${pts} pts)`, pts * 0.28);
  const G = S.goals, rep = { ...R, results };
  for (const [k, g] of Object.entries(G)) {
    const ok = GOALS[g.id].check(rep, my);
    D.goals.push({ kind: k, id: g.id, ok, text: GOALS[g.id].text, reward: g.reward });
    if (ok) money(k === 'board' ? 'Bonus de la directiva' : 'Bonus del patrocinador', g.reward);
    if (k === 'board') S.confidence = clamp(S.confidence + (ok ? 9 : -6), 0, 100);
    else S.confidence = clamp(S.confidence + (ok ? 2 : 0), 0, 100);
  }
  money('Gastos de la fábrica', -T.running);
  money('Sueldos', -mine(S).reduce((a, c) => a + salary(S.drivers[c]), 0));
  const rep2 = my.reduce((a, x) => a + (x.retired ? 2 : x.dmg || 0), 0);
  money('Reparaciones', -rep2 * 1.1);

  rivalries(S, R, D.rivals);
  evolve(S, R, D.drivers);
  S.history.push({ y: S.year, r: S.round, track, my: my.map((x) => [x.code, !classified(x) ? 0 : x.pos]), pts, winner: results[0].code });
  S.round++;
  deliver(S, D.upgrades);
  aiDevelop(S);
  if (S.money < -8 || S.confidence <= 0) { S.fired = true; news(S, S.money < -8 ? 'La directiva te ha cesado: el equipo está en números rojos.' : 'La directiva ha perdido la confianza y te ha cesado.'); }
  if (S.round < S.races) S.goals = goalsFor(S);
  S.debrief = D;
  return D;
}

// ---------------------------------------------------------------- clasificaciones
export function standings(S) {
  const drivers = Object.entries(S.drivers).map(([code, d]) => ({ code, team: d.team, pts: d.pts, wins: d.wins })).sort((a, b) => b.pts - a.pts || b.wins - a.wins);
  const teams = Object.entries(S.teams).map(([id, t]) => ({ id, pts: t.pts, wins: t.wins })).sort((a, b) => b.pts - a.pts || b.wins - a.wins);
  return { drivers, teams };
}
export const teamPos = (S) => standings(S).teams.findIndex((t) => t.id === S.team) + 1;

// ---------------------------------------------------------------- fin de temporada y la siguiente
export function seasonVerdict(S) {
  const st = standings(S), pos = teamPos(S), goal = tier(S).goal;
  return { champion: st.drivers[0].code, constructor: st.teams[0].id, pos, goal, ok: pos <= goal && !S.fired, prize: r2(Math.max(4, 34 - (pos - 1) * 3)) };
}
export function canSign(S, code) {
  const d = S.drivers[code];
  if (!d || d.team === S.team) return false;
  const cap = { top: 2, mid: 0.9, small: 0.865 }[TEAM_TIER[S.team]];
  return overall(d) <= cap && S.money >= fee(d);
}
// fichaje: entra `code` y el tuyo `out` ocupa su sitio
export function sign(S, code, out) {
  if (!canSign(S, code) || S.drivers[out]?.team !== S.team) return false;
  const a = S.drivers[code], b = S.drivers[out], from = a.team;
  S.money = r2(S.money - fee(a)); a.team = S.team; b.team = from; a.morale = 0.7; a.trust = 0.65; b.morale = clamp(b.morale - 0.15, 0.15, 1);
  news(S, `${code} firma por ${teamName(S.team)}; ${out} se va a ${teamName(from)}.`);
  return true;
}
export function nextSeason(S) {
  const V = seasonVerdict(S);
  S.champions.push({ y: S.year, driver: V.champion, team: V.constructor, pos: V.pos });
  S.money = r2(S.money + V.prize);
  S.confidence = clamp(S.confidence + (V.ok ? 25 : -20), 10, 100);
  news(S, `Campeonato ${S.year}: ${V.champion} campeón. Tu equipo acaba ${V.pos}.º y cobra ${V.prize} M.`);
  if (!S.cal) { S.cal = CALENDAR.slice(); S.races = S.races > 6 ? CALENDAR.length * 2 : CALENDAR.length; }
  S.year++; S.round = 0; S.debrief = null; S.dev = [];
  // reglamento nuevo: cada coche conserva el 60 % de lo que mejoró
  for (const t of TEAMS) {
    const C = S.cars[t.id], B = BASE_CARS[t.id];
    for (const k of ['power', 'aero', 'grip', 'rel', 'crew']) C[k] = B[k] + (C[k] - B[k]) * 0.6;
    for (const a of Object.keys(C.lv)) C.lv[a] = Math.floor(C.lv[a] * 0.6);
  }
  for (const d of Object.values(S.drivers)) { d.pts = 0; d.wins = 0; d.podiums = 0; d.morale = clamp(d.morale + (0.65 - d.morale) * 0.5, 0.15, 1); }
  for (const t of Object.values(S.teams)) { t.pts = 0; t.wins = 0; }
  S.goals = goalsFor(S);
  return S;
}
