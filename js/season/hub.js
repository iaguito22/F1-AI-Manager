// El paddock de la temporada: la pantalla entre grandes premios. Se pinta dentro de la portada (paddock.js).
import { TEAMS, DRIVERS, teamById } from '../teams.js';
import { CIRCUITS } from '../track.js';
import { trait, trustWord } from '../wall/pilots.js';
import { AREAS, FOCUS, STAT_NAME, MAX_LEVEL, RISK_GAIN, TIERS, TEAM_TIER, LENGTHS, LAPS, CALENDAR } from './data.js';
import * as G from './state.js';
import { raceChoice } from './race.js';
import { quickReport } from './quick.js';
import { loadSeason, saveSeason, dropSeason, openOnReload } from './store.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nf = (x, d = 1) => x.toFixed(d).replace('.', ',');
const money = (v) => `${v < 0 ? '−' : ''}${nf(Math.abs(v))} M`;
const drv = (code) => DRIVERS.find((d) => d.code === code);
const team = (id) => teamById[id];
const badge = (id) => `<i class="badge" style="--one:${team(id).c1};--two:${team(id).c2}"></i>`;
const bar = (v, cls = '') => `<span class="meter ${cls}"><i style="width:${Math.round(Math.max(0.04, Math.min(1, v)) * 100)}%"></i></span>`;
const moodWord = (m) => (m >= 0.82 ? 'Eufórico' : m >= 0.68 ? 'Contento' : m >= 0.5 ? 'Normal' : m >= 0.35 ? 'Molesto' : 'Hundido');
const ordinal = (n) => `${n}.º`;
const gp = (track) => `Gran Premio de ${CIRCUITS[track].name}`;
const seg = (name, opts, value) => `<div class="seg" data-seg="${name}">${opts.map(([v, l]) => `<button data-v="${v}" class="${String(v) === String(value) ? 'on' : ''}">${l}</button>`).join('')}</div>`;

export function seasonHub({ host, paint, leave, home, quality, showCar, circuitCard }) {
  let S = loadSeason(), tab = 'gp', format = 'race', draft = { team: 'tan', races: LENGTHS[0], laps: 12 }, confirmNew = false;

  const save = () => saveSeason(S);
  const head = (title, sub) => `<header class="sHead"><button class="backBtn" data-hub="home">Volver</button>
    <div class="sTitle"><h1>${title}</h1><p>${sub}</p></div>
    ${S ? `<div class="sWallet"><span>Caja <b class="${S.money < 0 ? 'bad' : ''}">${money(S.money)}</b></span><span class="conf" title="Confianza de la directiva">Directiva ${bar(S.confidence / 100, S.confidence < 30 ? 'bad' : '')}</span></div>
    <div class="sTeam">${badge(S.team)}<b>${team(S.team).name}</b><small>${S.teams[S.team].pts || S.round ? `${ordinal(G.teamPos(S))} en constructores` : 'Aún sin carreras'}</small></div>` : ''}</header>`;

  // ------------------------------------------------------------ elegir equipo
  function setup() {
    const rows = TEAMS.map((t) => {
      const tr = TIERS[TEAM_TIER[t.id]], pair = DRIVERS.filter((d) => d.team === t.id);
      return `<button class="club ${draft.team === t.id ? 'on' : ''}" data-team="${t.id}">${badge(t.id)}<span><b>${t.name}</b><small>${pair.map((d) => d.last).join(' y ')}</small></span><em class="t-${TEAM_TIER[t.id]}">${tr.label}</em></button>`;
    }).join('');
    const tr = TIERS[TEAM_TIER[draft.team]];
    paint(`<div class="sPage">${head('Nueva temporada', 'Cuanto más pequeño es el equipo, más cuesta subir.')}
      <div class="cols sSetup"><div class="clubs">${rows}</div>
        <aside class="brief"><h3>${team(draft.team).name}</h3>
          <p class="goalLine">${tr.goalText}.</p>
          <dl><dt>Presupuesto</dt><dd>${money(tr.money)}</dd><dt>Patrocinio por carrera</dt><dd>${money(tr.sponsor)}</dd><dt>Gasto de fábrica</dt><dd>${money(tr.running)}</dd></dl>
          <h4>Calendario</h4>${seg('races', LENGTHS.map((n) => [n, `${n} grandes premios`]), draft.races)}
          <h4>Vueltas por carrera</h4>${seg('laps', LAPS.map((n) => [n, `${n}`]), draft.laps)}
          <button class="btn go" data-hub="start">Empezar la temporada</button></aside></div></div>`);
    showCar?.(draft.team);
  }

  // ------------------------------------------------------------ pestañas
  const calendarStrip = () => `<ol class="cal">${Array.from({ length: S.races }, (_, i) => {
    const t = G.trackOf(S, i), h = S.history.find((x) => x.y === S.year && x.r === i), best = h ? Math.min(...h.my.map(([, p]) => p || 99)) : null;
    return `<li class="${i < S.round ? 'done' : i === S.round ? 'now' : ''}"><small>GP ${i + 1}</small><b>${CIRCUITS[t].name}</b>${h ? `<span>${best < 99 ? ordinal(best) : 'Abandono'}</span>` : ''}</li>`;
  }).join('')}</ol>`;

  function tabGp() {
    const t = G.trackOf(S), c = circuitCard(t), W = G.weatherOf(S), g = S.goals;
    const goals = Object.entries(g).map(([k, x]) => `<li><span><small>${k === 'board' ? 'La directiva' : 'El patrocinador'}</small><b>${G.GOALS[x.id].text}</b></span><em>+${money(x.reward)}</em></li>`).join('');
    const rain = W.p >= 50 ? 'Lluvia probable' : 'Puede llover';
    const mates = G.mine(S).map((code) => {
      const d = S.drivers[code], rv = G.rivalOf(S, code);
      return `<li><b>${drv(code).last}</b><span>${moodWord(d.morale)}, ${trustWord(d.trust).toLowerCase()}${rv ? `, <em class="rv">${rv.word} con ${rv.code}</em>` : ''}</span></li>`;
    }).join('');
    const nws = S.news.slice(0, 4).map((n) => `<li>${esc(n.text)}</li>`).join('');
    return `<div class="cols gpGrid">
      <section><div class="gpTop"><div><h2>${gp(t)}</h2><p>${CIRCUITS[t].place.replace(' · ', ', ')}</p></div>${c.svg}</div>
        <div class="gpFacts"><span><small>Vueltas</small><b>${G.lapsOf(S)}</b></span><span><small>Longitud</small><b>${c.length}</b></span><span><small>${rain}</small><b>${W.p} %</b></span></div>
        ${calendarStrip()}</section>
      <section><h3>Lo que te piden</h3><ul class="rows goals">${goals}</ul>
        <h3>Tus pilotos</h3><ul class="rows mates">${mates}</ul>
        ${nws ? `<h3>Noticias</h3><ul class="rows newsList">${nws}</ul>` : ''}</section></div>
      <footer class="sFoot"><div class="fmt"><small>Qué quieres correr</small>${seg('format', [['race', 'Solo la carrera'], ['quali', 'Clasificación y carrera'], ['full', 'Fin de semana entero']], format)}</div>
        <button class="btn ghost" data-hub="sim" title="Resultado al momento, sin correrla">Simular</button>
        <button class="btn go" data-hub="race">Ir al gran premio</button></footer>`;
  }

  function driverCard(code, inMarket = false) {
    const d = S.drivers[code], info = drv(code), t = trait(d), rv = G.rivalOf(S, code);
    const stats = Object.entries(STAT_NAME).map(([k, n]) => `<div class="stat"><span>${n}</span>${bar((d[k] - 0.6) / 0.4)}<b>${Math.round(d[k] * 100)}</b></div>`).join('');
    const extra = inMarket ? '' : `<div class="mood"><div class="stat"><span>Ánimo</span>${bar(d.morale, d.morale < 0.4 ? 'bad' : '')}<b>${moodWord(d.morale)}</b></div>
        <div class="stat"><span>Confianza</span>${bar(d.trust)}<b>${trustWord(d.trust)}</b></div></div>
      <h4>Qué practica</h4>${seg('focus-' + code, Object.entries(FOCUS).map(([k, f]) => [k, f.name]), d.focus)}<p class="hint">${FOCUS[d.focus].hint}. Mejora después de cada gran premio.</p>`;
    return `<article class="drvCard"><header><span class="num">${info.num}</span><div><h3>${info.first} ${info.last}</h3><small>${t.name}. ${t.hint}</small></div><span class="pts"><b>${d.pts}</b> puntos</span></header>
      ${stats}${extra}${rv && !inMarket ? `<p class="rivalLine">${rv.word} con <b>${rv.code}</b>. Ganarle sube su ánimo.</p>` : ''}</article>`;
  }
  const tabDrivers = () => `<div class="cols drvGrid">${G.mine(S).map((c) => driverCard(c)).join('')}</div>`;

  function tabFactory() {
    const C = S.cars[S.team];
    const cards = Object.entries(AREAS).map(([id, A]) => {
      const lv = C.lv[id], busy = G.devBusy(S, id);
      const rank = TEAMS.map((t) => S.cars[t.id][A.key] * (A.step < 0 ? -1 : 1)).sort((a, b) => b - a).indexOf(C[A.key] * (A.step < 0 ? -1 : 1)) + 1;
      const pips = Array.from({ length: MAX_LEVEL }, (_, i) => `<i class="${i < lv ? 'on' : busy && i === lv ? 'soon' : ''}"></i>`).join('');
      const k = G.frontier(S, S.team, id), step = A.step * k;
      const gain = (factor) => A.unit(G.devGain(C, id, step * factor));
      const btn = (risky) => `<button class="btn ${risky ? 'ghost' : ''}" data-hub="dev" data-area="${id}" data-risk="${risky ? 1 : 0}" ${G.canDevelop(S, id, risky) ? '' : 'disabled'}><b>${risky ? 'Apuesta' : 'Segura'}</b><small>${money(G.devCost(S, id, risky))}, ${risky ? `${gain(RISK_GAIN)} o casi nada` : gain(1)}</small></button>`;
      return `<article class="area"><div><h3>${A.name}</h3><p class="hint">${A.hint}.${k < 1 ? ' Vas delante: cada mejora rinde menos.' : k > 1 ? ' Vas detrás: copiar cunde más.' : ''}</p></div><div><span class="rank">${ordinal(rank)} de 11</span><div class="pips" title="Nivel ${lv} de ${MAX_LEVEL}">${pips}</div></div>
        ${G.reliabilityMax(C, id) ? '<p class="coming">Fiabilidad al máximo. Ya no hay riesgo de avería.</p>' : busy ? '<p class="coming">En el taller, llega para el siguiente gran premio.</p>' : lv >= MAX_LEVEL ? '<p class="coming">Al máximo este reglamento.</p>' : `<div class="devBtns">${btn(false)}${btn(true)}</div>`}</article>`;
    }).join('');
    return `<p class="factoryNote">Puedes tener <b>2 mejoras en el taller</b> a la vez (${S.dev.length} en marcha). La segura siempre llega; la apuesta da casi el doble, pero una de cada tres veces no funciona.</p><div class="areaGrid">${cards}</div>`;
  }

  function tabWorld() {
    const st = G.standings(S), myset = new Set(G.mine(S));
    const rows = st.drivers.map((d, i) => ({ ...d, i })).filter((d) => d.i < 10 || myset.has(d.code))
      .map((d) => `<tr class="${myset.has(d.code) ? 'mine' : ''}"><td>${d.i + 1}</td><td>${badge(d.team)}<b>${d.code}</b> ${drv(d.code).last}</td><td class="num">${d.wins || ''}</td><td class="num">${d.pts}</td></tr>`).join('');
    const tRows = st.teams.map((t, i) => `<tr class="${t.id === S.team ? 'mine' : ''}"><td>${i + 1}</td><td>${badge(t.id)}${team(t.id).name}</td><td class="num">${t.wins || ''}</td><td class="num">${t.pts}</td></tr>`).join('');
    const hist = S.champions.length ? `<p class="hint">Campeones anteriores: ${S.champions.map((c) => `${c.y}: ${c.driver} (${team(c.team).short})`).join(', ')}</p>` : '';
    return `<div class="cols worldGrid"><section><h3>Pilotos</h3><table><thead><tr><th></th><th>Nombre</th><th class="num">Victorias</th><th class="num">Puntos</th></tr></thead><tbody>${rows}</tbody></table></section>
      <section><h3>Constructores</h3><table><thead><tr><th></th><th>Nombre</th><th class="num">Victorias</th><th class="num">Puntos</th></tr></thead><tbody>${tRows}</tbody></table>${hist}</section></div>`;
  }

  function hubPage() {
    const tabs = [['gp', 'Gran premio'], ['drivers', 'Pilotos'], ['factory', 'Fábrica'], ['world', 'Mundial']];
    const body = { gp: tabGp, drivers: tabDrivers, factory: tabFactory, world: tabWorld }[tab]();
    paint(`<div class="sPage">${head(`Temporada ${S.year}, GP ${S.round + 1} de ${S.races}`, gp(G.trackOf(S)))}
      <nav class="sTabs">${tabs.map(([k, l]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${l}${k === 'factory' && S.dev.length ? `<i>${S.dev.length}</i>` : ''}</button>`).join('')}
        <button class="sNew" data-hub="abandon">${confirmNew ? 'Pulsa otra vez para borrar esta' : 'Empezar otra temporada'}</button></nav>
      <div class="sBody">${body}</div></div>`);
    showCar?.(S.team);
  }

  // el titular de la carrera: lo más gordo que ha pasado (con tu equipo), y cómo queda el mundial
  function headline(D, my) {
    const where = CIRCUITS[D.track].name, name = (c) => drv(c).last, t = team(S.team).name, pts = my.reduce((a, x) => a + x.pts, 0);
    const best = [...my].filter((x) => !x.retired && !x.dsq).sort((a, b) => a.pos - b.pos)[0], dsq = my.find((x) => x.dsq), won = D.results[0];
    let h;
    if (best?.pos === 1) h = `${name(best.code)} gana en ${where}`;
    else if (best && best.pos <= 3) h = `${name(best.code)} sube al podio en ${where}`;
    else if (dsq) h = `${name(dsq.code)}, descalificado en ${where}`;
    else if (my.every((x) => x.retired)) h = `${t} no termina en ${where}`;
    else if (pts && TEAM_TIER[S.team] === 'small') h = `${t} consigue ${pts} ${pts === 1 ? 'punto' : 'puntos'} en ${where}`;
    else if (pts) h = `${t} suma ${pts} ${pts === 1 ? 'punto' : 'puntos'} en ${where}`;
    else h = `${t} no puntúa en ${where}`;
    const sub = [won.team === S.team ? '' : `Gana ${name(won.code)} con ${team(won.team).name}.`];
    const table = G.standings(S), lead = table.drivers[0];
    if (lead?.pts) sub.push(`${name(lead.code)} manda en el mundial con ${lead.pts} puntos.`);
    if (S.round < S.races) sub.push(`Vas ${ordinal(G.teamPos(S))} en constructores; quedan ${S.races - S.round}.`);
    return `<div class="headline"><h2>${esc(h)}</h2><p>${sub.filter(Boolean).map(esc).join(' ')}</p></div>`;
  }

  // ------------------------------------------------------------ el parte después de cada carrera
  function debrief() {
    const D = S.debrief, my = D.results.filter((x) => x.team === S.team);
    const big = my.map((x) => `<div class="res ${x.retired || x.dsq ? 'dnf' : x.pos <= 3 ? 'pod' : ''}"><b>${x.dsq ? 'Descal.' : x.retired ? 'Aband.' : ordinal(x.pos)}</b><span>${drv(x.code).last}</span><small>${x.retired || x.dsq ? '' : `salía ${ordinal(x.grid)}, ${x.pts} ${x.pts === 1 ? 'punto' : 'puntos'}`}</small></div>`).join('');
    const total = D.money.reduce((a, m) => a + m.v, 0);
    const mon = D.money.map((m) => `<li><span>${m.label}</span><b class="${m.v < 0 ? 'neg' : ''}">${m.v > 0 ? '+' : ''}${money(m.v)}</b></li>`).join('');
    const goals = D.goals.map((g) => `<li class="${g.ok ? 'ok' : 'no'}"><i>${g.ok ? '✓' : '✗'}</i><span><b>${g.text}</b><small>${g.kind === 'board' ? 'La directiva' : 'El patrocinador'}</small></span></li>`).join('');
    const drivers = D.drivers.map((x) => `<li><b>${x.code}</b><span>${x.gains.length ? x.gains.join(', ') : 'sin cambios'}</span><em class="${x.mood < 0 ? 'neg' : ''}">ánimo ${x.mood >= 0 ? '+' : '−'}${Math.abs(x.mood)}</em></li>`).join('');
    const rivals = D.rivals.map((x) => `<li class="${x.won ? 'ok' : 'no'}">${x.won ? `<b>${x.code}</b> gana su duelo con <b>${x.rival}</b>.` : `<b>${x.rival}</b> queda por delante de <b>${x.code}</b>.`}</li>`).join('');
    const ups = D.upgrades.map((u) => `<li class="${u.ok ? 'ok' : 'no'}">${esc(u.text)}</li>`).join('');
    const winner = D.results[0];
    paint(`<div class="sPage">${head(`Después del ${gp(D.track)}`, `Gana ${winner.code} (${team(winner.team).name}).`)}
      ${headline(D, my)}
      <div class="cols dbGrid"><section><div class="bigRes">${big}</div>
          <h3>Objetivos</h3><ul class="rows chk">${goals}</ul>
          ${rivals ? `<h3>Rivalidades</h3><ul class="rows plain">${rivals}</ul>` : ''}</section>
        <section><h3>Caja</h3><ul class="rows ledger">${mon}<li class="total"><span>Balance</span><b class="${total < 0 ? 'neg' : ''}">${total >= 0 ? '+' : ''}${money(total)}</b></li></ul></section>
        <section><h3>Tus pilotos</h3><ul class="rows plain devDrv">${drivers}</ul>${ups ? `<h3>Fábrica</h3><ul class="rows plain">${ups}</ul>` : ''}</section></div>
      <footer class="sFoot end"><button class="btn go" data-hub="continue">Continuar</button></footer></div>`);
    showCar?.(S.team);
  }

  // lo vivido: cada gran premio con lo que hicieron los dos coches
  function recap() {
    const H = S.history.filter((h) => h.y === S.year); if (!H.length) return '';
    const all = H.flatMap((h) => h.my.map(([c, p]) => ({ c, p, h }))).filter((x) => x.p);
    const wins = all.filter((x) => x.p === 1).length, pods = all.filter((x) => x.p <= 3).length, top = all.sort((a, b) => a.p - b.p)[0];
    const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
    const resumen = [n(wins, 'victoria', 'victorias'), n(pods, 'podio', 'podios'), top ? `mejor resultado, ${drv(top.c).last} ${ordinal(top.p)} en ${CIRCUITS[top.h.track].name}` : 'sin terminar ninguna', n(H.reduce((a, h) => a + h.pts, 0), 'punto', 'puntos')].join(', ');
    return `<section class="recap"><h3>Tu temporada</h3><p class="hint">${resumen}</p><ol class="cal">${H.map((h) => `<li class="done ${h.my.some(([, p]) => p && p <= 3) ? 'pod' : ''}"><small>GP ${h.r + 1}</small><b>${CIRCUITS[h.track].name}</b><span>${h.my.map(([c, p]) => `${c} ${p ? ordinal(p) : 'abandona'}`).join(', ')}</span></li>`).join('')}</ol></section>`;
  }

  // ------------------------------------------------------------ fin de temporada / cese
  function ending() {
    const V = G.seasonVerdict(S), myCodes = G.mine(S);
    if (S.fired) {
      paint(`<div class="sPage">${head('Te han cesado', S.news[0]?.text || '')}<div class="endWrap"><p>${team(S.team).name} busca a alguien nuevo para su muro. Puedes empezar otra temporada con el equipo que quieras.</p><button class="btn go" data-hub="fresh">Nueva temporada</button></div></div>`);
      return;
    }
    // primero quienes pueden venir; después, los que se miran desde lejos, con el motivo
    const market = Object.keys(S.drivers).filter((c) => S.drivers[c].team !== S.team).sort((a, b) => G.canSign(S, b) - G.canSign(S, a) || G.overall(S.drivers[b]) - G.overall(S.drivers[a]))
      .slice(0, 12).map((c) => {
        const d = S.drivers[c], can = G.canSign(S, c);
        return `<tr class="${can ? '' : 'off'}"><td>${badge(d.team)}<b>${c}</b> ${drv(c).last}</td><td class="num">${Math.round(G.overall(d) * 100)}</td><td class="num">${money(G.fee(d))}</td>
          <td>${can ? myCodes.map((m) => `<button data-hub="sign" data-in="${c}" data-out="${m}">por ${m}</button>`).join('') : `<small>${G.fee(d) > S.money ? 'no hay caja' : 'no quiere venir'}</small>`}</td></tr>`;
      }).join('');
    paint(`<div class="sPage">${head(`Fin de la temporada ${S.year}`, `Campeón, ${V.champion}. Constructores, ${team(V.constructor).name}`)}
      ${recap()}<div class="cols endGrid"><section class="verdict ${V.ok ? 'ok' : 'no'}"><h2>${ordinal(V.pos)} de constructores</h2><p>${V.ok ? `Objetivo cumplido (${ordinal(V.goal)} o mejor). La directiva está contenta.` : `La directiva esperaba el ${ordinal(V.goal)} puesto o mejor.`}</p><p>Premio por el campeonato: <b>+${money(V.prize)}</b></p>
          <div class="myEnd">${myCodes.map((c) => driverCard(c, true)).join('')}</div></section>
        <section><h3>Mercado de fichajes</h3><p class="hint">Fichar cuesta un traspaso. Los equipos pequeños no atraen a las estrellas.</p><table class="market"><thead><tr><th>Piloto</th><th class="num">Nivel</th><th class="num">Traspaso</th><th>Sale</th></tr></thead><tbody>${market}</tbody></table></section></div>
      <footer class="sFoot end"><button class="btn go" data-hub="nextYear">Temporada ${S.year + 1}</button></footer></div>`);
  }

  function render() {
    if (!S) return setup();
    if (S.debrief) return debrief();
    if (G.over(S)) return ending();
    return hubPage();
  }

  const click = (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const d = b.dataset;
    if (d.hub !== 'abandon') confirmNew = false;
    const segName = b.closest('[data-seg]')?.dataset.seg;
    if (segName) {
      if (segName === 'format') format = d.v;
      else if (segName === 'races' || segName === 'laps') draft[segName] = +d.v;
      else if (segName.startsWith('focus-')) { S.drivers[segName.slice(6)].focus = d.v; save(); }
      return render();
    }
    if (d.team) { draft.team = d.team; return setup(); }
    if (d.tab) { tab = d.tab; return render(); }
    switch (d.hub) {
      case 'home': return home();
      case 'start': S = G.newSeason({ ...draft, seed: crypto.getRandomValues(new Uint32Array(1))[0] }); tab = 'gp'; save(); return render();
      case 'fresh': dropSeason(); S = null; return render();
      case 'abandon': if (!confirmNew) { confirmNew = true; return render(); } dropSeason(); S = null; confirmNew = false; return render();
      case 'dev': G.develop(S, d.area, d.risk === '1'); save(); return render();
      case 'continue': S.debrief = null; tab = 'gp'; save(); return render();
      case 'sim': G.processRace(S, quickReport(S)); save(); return render();
      case 'race': openOnReload(true); save(); return leave({ ...raceChoice(S, format), quality: quality() });
      case 'sign': G.sign(S, d.in, d.out); save(); return render();
      case 'nextYear': G.nextSeason(S); save(); tab = 'gp'; return render();
    }
  };

  return { render, click };
}

export const seasonSummary = () => {
  const S = loadSeason();
  if (!S) return null;
  return S.fired ? 'La última terminó en cese' : G.over(S) ? `Temporada ${S.year} terminada, ${team(S.team).short}` : `Continuar con ${team(S.team).short}, GP ${S.round + 1} de ${S.races}`;
};
export { CALENDAR, DRIVERS };
