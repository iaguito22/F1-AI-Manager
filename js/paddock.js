// Flujo de entrada. Las preferencias de pantalla y la partida van por separado.
// El modo directo de las herramientas no construye el plató ni cambia ajustes guardados.
import { circuitCard } from './circuitCard.js';
import { CIRCUITS, lapsAt } from './track.js';
import { TEAMS, DRIVERS, teamById } from './teams.js';
import { lobby, pendingRejoin } from './net.js';
import { studio } from './studio.js';
import { seasonHub, seasonSummary } from './season/hub.js';
import { loadSeason, wantsOpen, openOnReload } from './season/store.js';
import { applyToGame } from './season/state.js';
import { CHALLENGES, challengeById, gridFor, weatherModeFor } from './challenges.js';
import { coached } from './hud/coach.js';
import { resumeInfo, seasonAt, loadResume, dropResume } from './save.js';
import { paintTeam } from './settings.js';
import { openPrefs } from './hud/prefs.js';
import { keysHTML } from './hud/keys.js';
import { SESSIONS } from './sim.js';

const SETTINGS = 'ngp-settings-v1';
const WX = [['random', 'Al azar'], ['dry', 'Seco'], ['mixed', 'Chubascos'], ['wet', 'Lluvia']];
const LAPS = [6, 10, 15, 20, 30], PRACTICE = [15, 30, 60];
const sessions = ['FP', 'FP2', 'FP3', 'Q1', 'Q2', 'Q3', 'RACE'];
const MODES = {
  season: ['Temporada', 'Dirige un equipo durante varios grandes premios', 'M8 21h8m-4-4v4M7 4h10v5a5 5 0 0 1-10 0ZM7 6H4q0 5 4 5m9-5h3q0 5-4 5'],
  quick: ['Carrera rápida', 'Directo a la parrilla', 'M3 21V4m0 1 4-2 5 2 5-2 4 2v10l-4-2-5 2-5-2-4 2M8 4v9m8-9v9M4 10l3-1 5 1 5-1 4 1'],
  weekend: ['Fin de semana', 'Libres, clasificación y carrera', 'M3 18h18M4 14V8h4v6m2 0V4h4v10m2 0v-4h4v4'],
  challenges: ['Retos', 'Situaciones de carrera ya empezadas', 'm12 3 2.6 5.6 6 .7-4.5 4.1 1.3 6L12 16.4 6.600 19.4l1.300-6-4.500-4.100 6-.700Z'],
  watch: ['Ver una carrera', 'Sin equipo, solo como espectador', 'M5 5h14q2 0 2 2v10q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M10 9l5 3-5 3Z'],
  mp: ['Multijugador', 'En casa o por internet, un equipo por persona', 'M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2 20v-2q0-5 7-5t7 5v2m0-16q5 3 0 6m2 3q4 1 4 6'],
};
const icon = d => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${d}" stroke-linejoin="round" stroke-linecap="round" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>`;
const arrow = icon('M4 12h16m-7-7 7 7-7 7');
const scenes = { quick: 'gp', season: 'mount', weekend: 'urban', challenges: 'night', watch: 'coast', mp: 'forest' };
const photo = id => `<img class="racePhoto" src="assets/menu/${id}.webp" alt="" width="320" height="180">`;
const settings = () => { try { return JSON.parse(localStorage.getItem(SETTINGS)) || {}; } catch { return {}; } };
function save(data) {
  try { localStorage.setItem(SETTINGS, JSON.stringify({ ...settings(), ...data })); } catch { /* En modo privado se puede jugar igualmente. */ }
}
export const saveQuality = (quality) => save({ quality });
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
// Una comprobación por carga. Un controlador oculto no implica renderizado por CPU.
let graphicsNotice;
function checkGraphics() {
  let gl;
  try {
    gl = document.createElement('canvas').getContext('webgl2');
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const renderer = gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
      if (!/swiftshader|llvmpipe|softpipe|swrast|software rasterizer|microsoft basic render driver|software renderer/i.test(renderer)) return '';
    }
  } catch { return ''; }
  finally { gl?.getExtension('WEBGL_lose_context')?.loseContext(); }
  const ua = navigator.userAgent;
  const guide = /Android|iPhone|iPad/.test(ua) ? 'Actualiza el navegador o prueba otro compatible con WebGL 2.'
    : /Firefox/.test(ua) ? 'En Ajustes → General → Rendimiento, desmarca los ajustes recomendados, activa la aceleración de hardware y reinicia Firefox.'
    : /Edg\//.test(ua) ? 'En Edge, abre Configuración → Sistema y rendimiento, activa la aceleración de gráficos y reinicia el navegador.'
    : /Chrome/.test(ua) ? 'En Configuración → Sistema, activa «Usar aceleración de gráficos cuando está disponible» y reinicia el navegador.'
    : 'Comprueba la aceleración de hardware en los ajustes del navegador o prueba otro compatible con WebGL 2.';
  return `<aside class="gpuNotice" role="status"><strong>${gl ? 'El juego usa la CPU para los gráficos y puede ir lento.' : 'WebGL 2 no está disponible. El juego necesita WebGL 2 para arrancar.'}</strong> ${guide}</aside>`;
}

const emblem = `<div class="brand">F1 AI Manager</div>`;
const lineup = t => DRIVERS.filter(d => d.team === t.id);

export { circuitCard } from './circuitCard.js';

function trackButtons(track) {
  return `<div class="tcards">${Object.values(CIRCUITS).map(c => {
    const m = circuitCard(c.id);
    return `<button data-track="${c.id}" class="tcard ${c.id === track ? 'on' : ''}" aria-pressed="${c.id === track}">
      <div class="trackPhoto">${photo(c.id)}${m.svg}</div><span><b>${c.name}</b>${m.length}<br>${m.corners} curvas</span></button>`;
  }).join('')}</div><p class="trackHint">${CIRCUITS[track].place.replace(' · ', ', ')}</p>`;
}

function teamButtons(team) {
  return `<div class="teams">${TEAMS.map(t => `<button data-team="${t.id}" aria-pressed="${t.id === team}" class="${t.id === team ? 'on' : ''}">
    <i class="sw" style="--one:${t.c1};--two:${t.c2}"></i><span>${t.short}</span></button>`).join('')}</div><div class="lineup">${driverPair(team)}</div>`;
}
function driverPair(id) {
  return lineup(teamById[id]).map(d => `<span>${d.first} ${d.last}</span>`).join('');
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
    quality: pick(['high', 'low', 'medium', 'ultra'], params.get('q'), cfg.quality),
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
  // (las de la dirección, ?laps=, son exactas; las que se eligen se ajustan al largo del circuito)
  const lapsIn = (id, n) => (params.has('laps') ? n : lapsAt(id, n));
  const load = document.getElementById('loading');
  const label = c => { document.getElementById('loadTrack').textContent = CIRCUITS[c.track].name; };
  if (params.get('autostart')) {
    label(opt);
    return { ...opt, raceLaps: lapsIn(opt.track, opt.raceLaps), start: params.get('autostart'), mode: params.get('mode') === 'mgr' ? 'mgr' : 'watch',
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
  document.body.classList.add('menu'); paintTeam(teamById[opt.team]);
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
      <p class="chIntro">Cada reto empieza siempre igual, así que puedes repetirlo con otra estrategia. Llevas ${total} de ${CHALLENGES.length * 3} estrellas.</p>
      <div class="chGrid">${CHALLENGES.map((c) => { const t = teamById[c.team], n = got[c.id] || 0; return `<button class="chCard" data-ch="${c.id}">
        <div><b>${c.title}</b><small><i class="sw" style="--one:${t.c1};--two:${t.c2}"></i>${t.short}, ${CIRCUITS[c.track].name}, ${c.laps} vueltas</small><p>${c.text}</p></div>
        <ol>${c.goal.map((g, i) => `<li class="${n > i ? 'on' : ''}"><i>${'★'.repeat(i + 1)}</i>${g}</li>`).join('')}</ol>${starRow(n)}</button>`; }).join('')}</div></div>`);
  }
  function carLabel() {
    const t = teamById[opt.team], d = lineup(t)[0];
    return `<b>${t.name}</b><small>${d.first} ${d.last}</small>`;
  }
  // lo que se puede retomar: el fin de semana guardado (si sigue valiendo para la temporada) o la temporada misma
  function resumable() {
    const r = resumeInfo(); if (!r || !CIRCUITS[r.track] || (r.season && r.season !== seasonAt())) return null;
    return { ...r, where: `${CIRCUITS[r.track].name}, ${r.id === 'RACE' ? `vuelta ${Math.min(r.lap, r.laps)} de ${r.laps}` : SESSIONS[r.id]?.label.toLowerCase() || ''}` };
  }
  function home() {
    // quien no ha jugado nunca: por dónde empezar (la primera carrera enseña jugando)
    const ss = seasonSummary(), stars = Object.values(starsOf()).reduce((a, b) => a + b, 0), r = resumable();
    const newbie = !coached() && !ss && !stars && !r, last = settings().lastRace;
    const text = { season: ss, challenges: stars ? `${stars} de ${CHALLENGES.length * 3} estrellas` : '', quick: newbie ? 'Empieza por aquí: te explica el muro mientras corres' : '' };
    const again = last && CIRCUITS[last.track] && teamById[last.team];
    const order = newbie ? ['quick', ...Object.keys(MODES).filter((k) => k !== 'quick')] : Object.keys(MODES);
    paint('home', `<div class="homeWrap">${emblem}
      ${graphicsNotice ??= checkGraphics()}
      <nav class="modes" aria-label="Modos de juego">
        ${r ? `<div class="row cont"><button data-resume><b>Seguir donde lo dejaste</b><small>${r.where}${r.team ? `, con ${teamById[r.team].short}` : ''}</small></button></div>` : ''}
        ${order.map((id) => `<div class="row ${newbie && id === 'quick' ? 'cont' : ''}"><button data-mode="${id}">${icon(MODES[id][2])}<span><b>${MODES[id][0]}</b><small>${text[id] || MODES[id][1]}</small></span>${photo(scenes[id])}${arrow}</button>${id === 'quick' && again ? `<button class="again" data-again title="${CIRCUITS[last.track].name}, ${last.raceLaps} vueltas, con ${teamById[last.team].short}">Repetir la última</button>` : ''}</div>`).join('')}</nav>
      <div class="homeTools"><button data-keys>Teclas</button><button data-prefs>Ajustes</button></div>
      <div class="carSelector"><button data-spin="-1" aria-label="Equipo anterior">‹</button><div class="carLabel" aria-live="polite">${carLabel()}</div>
        <button data-spin="1" aria-label="Equipo siguiente">›</button></div>
    </div>`);
    showCar?.select(opt.team);
  }
  function sheet(where, title, html) { paint(where, `<div class="pSheet">${head(title)}${html}</div>`); }
  function prefsPage() {
    const host = { quality: opt.quality, setQuality: (v) => { opt.quality = v; saveQuality(v); } };
    sheet('prefs', 'Ajustes', '<div id="prefHost"></div>'); openPrefs($('#prefHost'), host);
  }
  const head = name => `<header class="pHead"><button data-back class="backBtn">Volver</button><h1>${name}</h1>${emblem}</header>`;
  function multiplayer() {
    return `<div class="mpbox"><h3><label for="mpName">Tu nombre</label></h3><input id="mpName" maxlength="20" autocomplete="off" placeholder="Piloto">
      <h3>Crear una sala</h3><button class="btn go" id="mpHost">Crear sala</button><p class="hint">Eliges circuito, vueltas y tiempo, y los demás entran con tu dirección.</p>
      <h3><label for="mpAddr">Entrar en la sala de otra persona</label></h3><input id="mpAddr" autocomplete="off" placeholder="Dirección, por ejemplo 192.168.1.20:8765">
      <button class="btn ghost" id="mpJoin">Entrar</button><p class="hint mpErr" role="status"></p></div>`;
  }
  function configure(mode) {
    const multi = mode === 'mp', watch = mode === 'watch', quick = mode === 'quick';
    if (multi && ![10, 15, 20, 30].includes(opt.raceLaps)) opt.raceLaps = 10;
    const lens = [...new Set([...LAPS, opt.raceLaps])].sort((a,b) => a-b);
    paint(mode, `<div class="pSheet">${head(MODES[mode][0])}
      <div class="start">
        <section class="st-l"><h3>Circuito</h3>${trackButtons(opt.track)}
        </section>
        <section class="st-r">${multi ? multiplayer() : `
          ${watch ? `<h3>Empezar en</h3>${segment('viewing', [['FP','Libres'],['Q1','Clasificación'],['RACE','Carrera']], viewing)}`
            : `<h3>Tu equipo</h3>${teamButtons(opt.team)}`}
          <h3>Tiempo</h3>${segment('weather', WX, opt.weather)}
          <h3>Vueltas de carrera</h3>${segment('raceLaps', lens.map(l => [l, lapsIn(opt.track, l)]), opt.raceLaps)}
          ${quick ? '' : `<div class="fpLength" ${watch && viewing !== 'FP' ? 'hidden' : ''}><h3>Duración de cada sesión de libres</h3>${segment('fpMin', PRACTICE.map(v => [v, v + ' min']), opt.fpMin)}</div>`}
        `}</section>
      </div>
      ${multi ? '' : `<footer><div id="programme"></div><button class="btn go" id="iGo">${quick ? 'Ir a la parrilla' : watch ? 'Empezar a ver' : 'Empezar el fin de semana'}</button></footer>`}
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
      <span>${id === 'FP' ? 'Tres sesiones de libres, clasificación y carrera' : id === 'RACE' ? 'Solo la carrera' : 'Clasificación y carrera'}, ${lapsIn(opt.track, opt.raceLaps)} vueltas</span>`;
  }
  function track(id) {
    if (!Object.hasOwn(CIRCUITS, id)) return;
    opt.track = id;
    for (const b of root.querySelectorAll('[data-track]')) tagPressed(b, b.dataset.track === id);
    for (const b of root.querySelectorAll('[data-for="raceLaps"] button')) b.textContent = lapsIn(id, +b.dataset.v);
    $('.trackHint').textContent = CIRCUITS[id].place.replace(' · ', ', ');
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
    const toHome = () => { page.onclick = null; paintTeam(teamById[opt.team]); home(); };
    function season() {
      hub ||= seasonHub({ host: page, paint: (html) => paint('season', html), leave, home: toHome, quality: () => opt.quality,
        showCar: (t) => { paintTeam(teamById[t]); showCar?.select(t); }, circuitCard });
      page.onclick = hub.click;
      hub.render();
    }
    function onKey(e) {
      if (document.querySelector('.modal')) return;
      if (e.key === 'Escape' && active !== 'home') back();
      // en la portada, flechas para cambiar de equipo
      else if (active === 'home' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) $(`[data-spin="${e.key === 'ArrowLeft' ? -1 : 1}"]`).click();
    }
    const quickChoice = (o) => ({ ...opt, ...o, raceLaps: lapsIn(o.track, o.raceLaps), mode: 'mgr', direct: true, start: 'RACE', seed: nonce() });
    window.addEventListener('keydown', onKey);
    root.onclick = e => {
      const b = e.target.closest('button');
      if (!b || b.disabled || active === 'season') return;   // (la temporada atiende sus propios botones)
      const d = b.dataset, k = b.closest('[data-for]')?.dataset.for;
      if (b.hasAttribute('data-back')) back();
      else if ('resume' in d) { b.disabled = true; loadResume().then((x) => { const c = x && JSON.parse(x).choice; if (c) leave({ ...c, quality: opt.quality, resume: true }); else { dropResume(); home(); } }); }
      else if ('again' in d) { const { track, team, raceLaps, weather } = settings().lastRace; leave(quickChoice({ track, team, raceLaps, weather })); }
      else if ('prefs' in d) prefsPage();
      else if ('keys' in d) sheet('keys', 'Teclas', keysHTML(true));
      else if (d.mode === 'season') season();
      else if (d.mode === 'challenges') challenges();
      else if (d.ch) { leave(challengeChoice(d.ch)); }
      else if (d.mode) configure(d.mode);
      else if (d.spin) {
        const i = TEAMS.indexOf(teamById[opt.team]);
        opt.team = TEAMS[(i + +d.spin + TEAMS.length) % TEAMS.length].id;
        showCar?.select(opt.team, +d.spin); paintTeam(teamById[opt.team]); save({ team: opt.team });
        $('.carLabel').innerHTML = carLabel();
      } else if (d.track) track(d.track);
      else if (inLobby) return;
      else if (d.team) {
        opt.team = d.team; paintTeam(teamById[opt.team]);
        for (const team of root.querySelectorAll('[data-team]')) tagPressed(team, team === b);
        $('.lineup').innerHTML = driverPair(opt.team);
      } else if (k) {
        if (k === 'viewing') viewing = d.v;
        else opt[k] = ['raceLaps', 'fpMin'].includes(k) ? +d.v : d.v;
        for (const s of b.parentElement.children) tagPressed(s, s === b);
        refresh();
      } else if (b.id === 'iGo') {
        save(active === 'quick' ? { ...opt, lastRace: { track: opt.track, team: opt.team, raceLaps: opt.raceLaps, weather: opt.weather } } : opt);
        leave({ ...opt, raceLaps: lapsIn(opt.track, opt.raceLaps), mode: active === 'watch' ? 'watch' : 'mgr', direct: session() === 'RACE', start: session(), seed: nonce() });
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
