// Flujo de entrada. Las preferencias de pantalla y la partida van por separado.
// El modo directo de las herramientas no construye el plató ni cambia ajustes guardados.
import { buildTrack, CIRCUITS } from './track.js';
import { TEAMS, DRIVERS, teamById } from './teams.js';
import { lobby, pendingRejoin } from './net.js';
import { studio } from './studio.js';
import { seasonHub, seasonSummary } from './season/hub.js';
import { loadSeason, wantsOpen, openOnReload } from './season/store.js';
import { applyToGame } from './season/state.js';
import { CHALLENGES, challengeById, gridFor, weatherModeFor } from './challenges.js';
import { coached } from './hud/coach.js';

const SETTINGS = 'ngp-settings-v1';
const WX = [['random', 'Sorpresa'], ['dry', 'Seco'], ['mixed', 'Chubascos'], ['wet', 'Lluvia']];
const LAPS = [6, 10, 15, 20, 30], PRACTICE = [15, 30, 60];
const sessions = ['FP', 'FP2', 'Q1', 'Q2', 'Q3', 'RACE'];
const MODES = {
  season: ['Temporada', 'Un equipo, un presupuesto y seis grandes premios.', 'M8 21h8m-4-4v4M7 4h10v5a5 5 0 0 1-10 0ZM7 6H4q0 5 4 5m9-5h3q0 5-4 5'],
  challenges: ['Retos', 'Situaciones ya montadas, de una a tres estrellas.', 'm12 3 2.6 5.6 6 .7-4.5 4.1 1.3 6L12 16.4 6.600 19.4l1.300-6-4.500-4.100 6-.700Z'],
  quick: ['Carrera rápida', 'Dos pilotos a tu cargo. Directo a parrilla.', 'M3 21V4m0 1 4-2 5 2 5-2 4 2v10l-4-2-5 2-5-2-4 2M8 4v9m8-9v9M4 10l3-1 5 1 5-1 4 1'],
  weekend: ['Fin de semana', 'Libres, clasificación y carrera.', 'M3 18h18M4 14V8h4v6m2 0V4h4v10m2 0v-4h4v4'],
  watch: ['Espectador', 'Sigue a las 22 IA con realización automática.', 'M5 5h14q2 0 2 2v10q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M10 9l5 3-5 3Z'],
  mp: ['Multijugador', 'Un equipo por persona en la misma pista.', 'M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2 20v-2q0-5 7-5t7 5v2m0-16q5 3 0 6m2 3q4 1 4 6'],
};
const icon = d => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${d}" stroke-linejoin="round" stroke-linecap="round" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>`;
const arrow = icon('M4 12h16m-7-7 7 7-7 7');
const settings = () => { try { return JSON.parse(localStorage.getItem(SETTINGS)) || {}; } catch { return {}; } };
function save(data) {
  try { localStorage.setItem(SETTINGS, JSON.stringify({ ...settings(), ...data })); } catch { /* En modo privado se puede jugar igualmente. */ }
}
const STARS = 'ngp-challenges-v1';
export const starsOf = () => { try { return JSON.parse(localStorage.getItem(STARS)) || {}; } catch { return {}; } };
export function saveStars(id, n) { try { const s = starsOf(); if (n > (s[id] || 0)) localStorage.setItem(STARS, JSON.stringify({ ...s, [id]: n })); } catch { /* sin almacenamiento */ } }
// al recargar: volver a la lista de retos o repetir uno
export function reopenAt(what) { try { sessionStorage.setItem('ngp-reopen', what); } catch { /* sin almacenamiento */ } }
const takeReopen = () => { try { const v = sessionStorage.getItem('ngp-reopen'); sessionStorage.removeItem('ngp-reopen'); return v; } catch { return null; } };
export const starRow = (n) => `<span class="stars" aria-label="${n} de 3 estrellas">${[0, 1, 2].map((i) => `<i class="${i < n ? 'on' : ''}">★</i>`).join('')}</span>`;
const pick = (list, ...args) => args.find(v => list.includes(v)) ?? list[0];
const nonce = () => crypto.getRandomValues(new Uint32Array(1))[0];
const segment = (id, opts, value) => `<div class="seg" data-for="${id}">${opts.map(([v, l]) =>
  `<button data-v="${v}" aria-pressed="${v === value}" class="${v === value ? 'on' : ''}">${l}</button>`).join('')}</div>`;
const emblem = `<div class="brand">F1 AI <span>Manager</span></div>`;
const lineup = t => DRIVERS.filter(d => d.team === t.id);

const maps = new Map();
// Se conserva el trazado en SVG, no la pista completa ni su escena 3D.
export function circuitCard(id) {
  if (maps.has(id)) return maps.get(id);
  const T = buildTrack(id);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < T.N; i += 5) {
    minX = Math.min(minX, T.x[i]); minZ = Math.min(minZ, T.z[i]);
    maxX = Math.max(maxX, T.x[i]); maxZ = Math.max(maxZ, T.z[i]);
  }
  const scale = Math.min(163 / (maxX - minX), 84 / (maxZ - minZ));
  const xy = i => [(88 + (T.x[i] - (maxX + minX) / 2) * scale).toFixed(1), (48 + (T.z[i] - (maxZ + minZ) / 2) * scale).toFixed(1)];
  let path = '';
  for (let i = 0; i < T.N; i += 8) path += (i ? 'L' : 'M') + xy(i).join(',');
  const [x, z] = xy(0);
  const c = { svg: `<svg viewBox="0 0 176 96" aria-hidden="true" class="layout"><path d="${path}Z"/><circle cx="${x}" cy="${z}" r="5"/></svg>`,
    length: (T.L / 1000).toFixed(2).replace('.', ',') + ' km', corners: T.corners.length };
  maps.set(id, c);
  return c;
}

function trackButtons(track) {
  return `<div class="tcards">${Object.values(CIRCUITS).map(c => {
    const m = circuitCard(c.id);
    return `<button data-track="${c.id}" class="tcard ${c.id === track ? 'on' : ''}" aria-pressed="${c.id === track}">
      ${m.svg}<span><b>${c.name}</b>${m.length} · ${m.corners} curvas</span></button>`;
  }).join('')}</div><p class="trackHint">${CIRCUITS[track].place}</p>`;
}

function teamButtons(team) {
  return `<div class="teams clubGrid">${TEAMS.map(t => `<button data-team="${t.id}" aria-pressed="${t.id === team}" class="${t.id === team ? 'on' : ''}">
    <i style="--one:${t.c1};--two:${t.c2}"></i>${t.short}</button>`).join('')}</div><div class="lineup">${driverPair(team)}</div>`;
}
function driverPair(id) {
  return lineup(teamById[id]).map(d => `<span><b>${d.num}</b> ${d.first} ${d.last}</span>`).join('');
}
function tagPressed(node, value) {
  node.classList.toggle('on', value);
  node.setAttribute('aria-pressed', value);
}

function defaults(params, cfg) {
  const raceLaps = Number(params.get('laps'));
  return {
    track: pick(Object.keys(CIRCUITS), params.get('track'), cfg.track),
    raceLaps: Number.isInteger(raceLaps) && raceLaps >= 3 && raceLaps <= 100 ? raceLaps : pick(LAPS, +cfg.raceLaps, 10),
    weather: pick(WX.map(([x]) => x), params.get('wx'), cfg.weather),
    quality: pick(['high', 'low'], params.get('q'), cfg.quality),
    team: pick(TEAMS.map(t => t.id), params.get('team'), cfg.team, 'tan'),
    fpMin: pick(PRACTICE, +cfg.fpMin),
  };
}

export function configureGame(Sim, T, choice) {
  // temporada: coches y pilotos como estén en la partida guardada
  if (choice.season) { const S = loadSeason(); if (S) applyToGame(S); }
  const sim = new Sim(T, { raceLaps: choice.raceLaps, seed: choice.mp?.seed ?? choice.seed, noShuffle: choice.mode === 'mgr' });
  const ch = choice.challenge && challengeById(choice.challenge);
  if (ch) gridFor(sim, ch);
  else if (choice.direct && !choice.mp) {
    // Clasificación breve y reproducible para no colocar a compañeros en fila por orden del fichero.
    const scores = sim.cars.map(car => {
      const { team, drv } = car;
      const lap = (team.power - 760) * .052 + (team.aero - 1) * 20 + (team.grip - 1) * 38 - (team.drag - 1) * 12
        + (drv.pace - .8) * 7 + (drv.cons - .8) * 3 + (sim.rng() + sim.rng() - 1) * 1.65;
      return { car, lap };
    });
    sim.qualiOrder = scores.sort((a, b) => b.lap - a.lap).map(s => s.car);
  }
  return sim;
}

export async function startScreen(params) {
  const cfg = settings(), opt = defaults(params, cfg);
  const start = pick(sessions, params.get('start'));
  const load = document.getElementById('loading');
  const label = c => { document.getElementById('loadTrack').textContent = CIRCUITS[c.track].name; };
  if (params.get('autostart')) {
    label(opt);
    return { ...opt, start: params.get('autostart'), mode: params.get('mode') === 'mgr' ? 'mgr' : 'watch',
      seed: params.has('seed') ? +params.get('seed') >>> 0 : nonce() };
  }
  const retry = pendingRejoin();
  let active = 'home', viewing = 'RACE', showCar = null, inLobby = false, hub = null;
  const root = document.createElement('main');
  root.id = 'paddock';
  root.innerHTML = `<canvas id="studio" aria-hidden="true"></canvas><div class="dimmer"></div>
    <div class="page"></div>`;
  const $ = sel => root.querySelector(sel);
  const page = $('.page');
  load.style.display = 'none';
  document.body.classList.add('menu');
  document.body.appendChild(root);
  function paint(where, html) {
    active = root.dataset.page = where;
    page.innerHTML = html;
    page.scrollTop = 0;
  }
  const challengeChoice = (id) => {
    const c = challengeById(id);
    return { mode: 'mgr', challenge: c.id, team: c.team, track: c.track, raceLaps: c.laps, weather: weatherModeFor(c), seed: c.seed, start: 'RACE', direct: true, quality: opt.quality };
  };
  function challenges() {
    const got = starsOf(), total = Object.values(got).reduce((a, b) => a + b, 0);
    paint('challenges', `<div class="pSheet">${head('Retos')}
      <p class="chIntro">Cada reto empieza igual siempre: prueba otra estrategia y mira qué cambia. <b>${total} de ${CHALLENGES.length * 3}</b> estrellas.</p>
      <div class="chGrid">${CHALLENGES.map((c) => `<button class="chCard" data-ch="${c.id}" style="--one:${teamById[c.team].c1};--two:${teamById[c.team].c2}">
        <span class="chTop"><small><i></i>${teamById[c.team].short} · ${CIRCUITS[c.track].name} · ${c.laps} vueltas</small>${starRow(got[c.id] || 0)}</span>
        <b>${c.title}</b><p>${c.text}</p><ol>${c.goal.map((g, i) => `<li class="${(got[c.id] || 0) > i ? 'on' : ''}">${g}</li>`).join('')}</ol></button>`).join('')}</div></div>`);
    showCar?.select(opt.team);
  }
  function carLabel() {
    const t = teamById[opt.team], d = lineup(t)[0];
    return `<span class="raceNum" style="--one:${t.c1};--two:${t.c2}">${d.num}</span><div><b>${t.name}</b><small>${d.first} ${d.last}</small></div>`;
  }
  function home() {
    // quien no ha jugado nunca: por dónde empezar (la primera carrera enseña jugando)
    const newbie = !coached() && !seasonSummary() && !Object.keys(starsOf()).length;
    paint('home', `<div class="homeWrap">
      <div class="hqTitle">${emblem}<p>22 pilotos que aprenden en pista.<br>Tú decides desde el muro.</p></div>
      <nav class="modes" aria-label="Modos de juego">${Object.entries(MODES).map(([id, [name, desc, glyph]]) =>
        `<button data-mode="${id}" class="${newbie && id === 'quick' ? 'first' : ''}">${icon(glyph)}<span><b>${name}${newbie && id === 'quick' ? '<em>Empieza aquí</em>' : ''}</b><small>${id === 'season' ? seasonSummary() || desc : newbie && id === 'quick' ? 'Tu primera carrera, con el muro explicado sobre la marcha.' : desc}</small></span>${arrow}</button>`).join('')}</nav>
      <div class="homeQuality"><span>Gráficos</span>${segment('quality', [['high', 'Alta'], ['low', 'Baja']], opt.quality)}</div>
      <div class="carSelector"><button data-spin="-1" aria-label="Equipo anterior">${arrow}</button><div class="carLabel" aria-live="polite">${carLabel()}</div>
        <button data-spin="1" aria-label="Equipo siguiente">${arrow}</button></div>
    </div>`);
    showCar?.select(opt.team);
  }
  const head = name => `<header class="pHead"><button data-back aria-label="Volver al inicio">${arrow}</button><h1>${name}</h1>${emblem}</header>`;
  function multiplayer() {
    return `<div class="mpbox"><h3>Tu nombre</h3><input id="mpName" maxlength="20" autocomplete="off" aria-label="Tu nombre" placeholder="Piloto">
      <button class="btn go" id="mpHost">Crear sala ${arrow}</button>
      <h3>Dirección del anfitrión</h3><input id="mpAddr" autocomplete="off" aria-label="Dirección del anfitrión" placeholder="192.168.1.20:8765">
      <button class="btn ghost" id="mpJoin">Unirse a una sala</button><p class="hint mpErr" role="status"></p></div>`;
  }
  function configure(mode) {
    const multi = mode === 'mp', watch = mode === 'watch', quick = mode === 'quick';
    if (multi && ![10, 15, 20, 30].includes(opt.raceLaps)) opt.raceLaps = 10;
    const lens = [...new Set([...LAPS, opt.raceLaps])].sort((a,b) => a-b);
    paint(mode, `<div class="pSheet">${head(MODES[mode][0])}
      <div class="start">
        <section class="st-l"><h3>Circuito</h3>${trackButtons(opt.track)}
          ${multi ? '<p class="hint">El anfitrión elige circuito, vueltas y tiempo. Cada persona lleva un equipo o sigue la carrera como espectador.</p>' : ''}
        </section>
        <section class="st-r">${multi ? multiplayer() : `
          ${watch ? `<h3>Empezar en</h3>${segment('viewing', [['FP','Libres'],['Q1','Clasificación'],['RACE','Carrera']], viewing)}
            <p class="hint">La IA lleva todos los coches. Puedes cambiar de piloto y de cámara en directo.</p>`
            : `<h3>Tu equipo</h3>${teamButtons(opt.team)}`}
          <h3>Tiempo</h3>${segment('weather', WX, opt.weather)}
          <h3>Vueltas de carrera</h3>${segment('raceLaps', lens.map(l => [l, l]), opt.raceLaps)}
          ${quick ? '' : `<div class="fpLength" ${watch && viewing !== 'FP' ? 'hidden' : ''}><h3>Duración de cada sesión de libres</h3>${segment('fpMin', PRACTICE.map(v => [v, v + ' min']), opt.fpMin)}</div>`}
          <h3>Calidad gráfica</h3>${segment('quality', [['high', 'Alta'], ['low', 'Baja']], opt.quality)}
        `}</section>
      </div>
      ${multi ? '' : `<footer><div id="programme"></div><button class="btn go" id="iGo">${quick ? 'Ir a parrilla' : watch ? 'Ver en directo' : 'Empezar el fin de semana'} ${arrow}</button></footer>`}
    </div>`);
    if (multi) {
      $('#mpName').value = retry?.name || cfg.mpName || '';
      $('#mpAddr').value = retry?.role === 'join' ? retry.addr : cfg.mpAddr || (location.hostname && !['localhost', '127.0.0.1'].includes(location.hostname) ? location.host : '');
    } else refresh();
  }
  function refresh() {
    if (!$('#programme')) return;
    if ($('.fpLength')) $('.fpLength').hidden = active === 'watch' && viewing !== 'FP';
    const id = session();
    $('#programme').innerHTML = `<b>${CIRCUITS[opt.track].name}</b>
      <span>${id === 'FP' ? '2 libres · ' : ''}${id === 'RACE' ? 'Salida directa' : 'Clasificación'} · ${opt.raceLaps} vueltas</span>`;
  }
  function track(id) {
    if (!Object.hasOwn(CIRCUITS, id)) return;
    opt.track = id;
    for (const b of root.querySelectorAll('[data-track]')) tagPressed(b, b.dataset.track === id);
    $('.trackHint').textContent = CIRCUITS[id].place;
    refresh();
  }
  const session = () => active === 'quick' ? 'RACE' : active === 'watch' ? viewing : start;
  return new Promise(resolve => {
    const leave = choice => {
      window.removeEventListener('keydown', onKey);
      showCar?.dispose();
      root.remove();
      label(choice);
      load.style.display = '';
      document.body.classList.remove('menu');
      resolve(choice);
    };
    function connect(role, rejoin = false) {
      const name = $('#mpName').value.trim() || 'Piloto', addr = $('#mpAddr').value.trim();
      if (location.protocol === 'file:' || (role === 'join' && !addr)) {
        $('.mpErr').textContent = location.protocol === 'file:' ? 'Abre el juego con el servidor local para jugar en red.' : 'Escribe la dirección de la sala.';
        return;
      }
      save({ mpName: name, mpAddr: role === 'join' ? addr : cfg.mpAddr });
      inLobby = true;
      lobby({
        root: $('.st-r'), getSettings: () => ({ ...opt }),
        setSettings: s => { if (s.track) track(s.track); Object.assign(opt, s); },
        lockLeft: on => { $('.st-l').inert = on; $('.st-l').classList.toggle('locked', on); },
      }, { role, name, addr, retry: rejoin }).then(leave, () => location.reload());
    }
    const back = () => { if (inLobby) $('.mpBack')?.click(); else toHome(); };
    const toHome = () => { page.onclick = null; home(); };
    function season() {
      hub ||= seasonHub({ host: page, paint: (html) => paint('season', html), leave, home: toHome, quality: () => opt.quality,
        showCar: (t) => showCar?.select(t), circuitCard });
      page.onclick = hub.click;
      hub.render();
    }
    function onKey(e) { if (e.key === 'Escape' && active !== 'home') back(); }
    window.addEventListener('keydown', onKey);
    root.onclick = e => {
      const b = e.target.closest('button');
      if (!b || b.disabled || active === 'season') return;   // (la temporada atiende sus propios botones)
      const d = b.dataset, k = b.closest('[data-for]')?.dataset.for;
      if (b.hasAttribute('data-back')) back();
      else if (d.mode === 'season') season();
      else if (d.mode === 'challenges') challenges();
      else if (d.ch) { leave(challengeChoice(d.ch)); }
      else if (d.mode) configure(d.mode);
      else if (d.spin) {
        const i = TEAMS.indexOf(teamById[opt.team]);
        opt.team = TEAMS[(i + +d.spin + TEAMS.length) % TEAMS.length].id;
        showCar?.select(opt.team, +d.spin);
        $('.carLabel').innerHTML = carLabel();
      } else if (d.track) track(d.track);
      else if (inLobby) return;
      else if (d.team) {
        opt.team = d.team;
        for (const team of root.querySelectorAll('[data-team]')) tagPressed(team, team === b);
        $('.lineup').innerHTML = driverPair(opt.team);
      } else if (k) {
        if (k === 'viewing') viewing = d.v;
        else opt[k] = ['raceLaps', 'fpMin'].includes(k) ? +d.v : d.v;
        if (k === 'quality') save({ quality: opt.quality });
        for (const s of b.parentElement.children) tagPressed(s, s === b);
        refresh();
      } else if (b.id === 'iGo') {
        save(opt);
        leave({ ...opt, mode: active === 'watch' ? 'watch' : 'mgr', direct: session() === 'RACE', start: session(), seed: nonce() });
      } else if (b.id === 'mpHost') connect('host');
      else if (b.id === 'mpJoin') connect('join');
    };
    if (retry) { configure('mp'); connect(retry.role, true); return; }
    // al volver de un gran premio de la temporada se abre su paddock
    const reopen = wantsOpen() && loadSeason(), again = takeReopen();
    openOnReload(false);
    if (again?.startsWith('retry:')) { leave(challengeChoice(again.slice(6))); return; }
    if (again === 'challenges') challenges();
    else if (reopen) { opt.team = reopen.team; season(); } else home();
    requestAnimationFrame(() => {
      if (!root.isConnected) return;
      try { showCar = studio($('#studio'), opt.team); }
      catch (error) { console.warn('Plató 3D no disponible', error); }
    });
  });
}
