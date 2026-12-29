// Arranque: pista, mundo 3D, coches, simulación, director de cámaras, HUD y flujo del fin de semana.
import { createRenderer, createRender, sunDirOf } from './render/index.js';   // (el primero: parchea los shaders antes de crear materiales)
import * as THREE from 'three';
import { buildTrack, HALF_W, CIRCUITS } from './track.js';
import { Sim, DT } from './sim.js';
import { buildWorld } from './world.js';
import { buildScenery } from './scenery.js';
import { installMirrors } from './car/mirrors.js';
import { buildCar, createCarPool } from './carModel.js';
import { Director } from './director.js';
import { UI, NEXT } from './ui.js';
import * as TX from './textures.js';
import { EngineAudio } from './audio.js';
import { presence } from './focus.js';
import { Radio } from './radio.js';
import { Manager } from './manager.js';
import { SafetyCar } from './safetycar.js';
import { Replay } from './replay.js';
import { Photo } from './show/photo.js';
import { SHOW } from './show/signals.js';
import { StoryTitle } from './show/graphics.js';
import { Ghost } from './show/ghost.js';
import { TEAMS } from './teams.js';
import { buildWeather } from './weather.js';
import { buildFx } from './fx.js';
import { loadNature } from './nature/index.js';
import { MP } from './net.js';
import { CG } from './physics/rigid.js';
import { startScreen, configureGame, saveStars, reopenAt } from './paddock.js';
import { challengeById, applyChallenge, judge } from './challenges.js';
import { loadSeason, saveSeason, openOnReload } from './season/store.js';
import { processRace } from './season/state.js';
import { watchRace } from './season/race.js';
import { Coach, coached } from './hud/coach.js';
import { Advance } from './hud/advance.js';
import { Saver, loadResume, dropResume } from './save.js';
import { prefs, applyPrefs, paintTeam, onPref } from './settings.js';
import { saveQuality } from './paddock.js';
import { Display } from './display.js';
import { Fps } from './hud/fps.js';

const msg = (t) => { const el = document.getElementById('loadMsg'); if (el) el.textContent = t; };
// (con la ventana en segundo plano no hay requestAnimationFrame: el temporizador hace que la carga siga igual)
const frame = () => new Promise((r) => { requestAnimationFrame(() => r()); setTimeout(r, 100); });

const params = new URLSearchParams(location.search);
const DEFAULT_SPEED = { FP: 1, FP2: 1, FP3: 1, Q1: 1, Q2: 1, Q3: 1, RACE: 1 };

// vertical (móvil de pie o pantalla dividida): el 3D arriba y la interfaz debajo, en pestañas (ver body.portrait en el CSS)
{
  const mq = matchMedia('(max-aspect-ratio: 1/1)');
  const set = () => { document.body.classList.toggle('portrait', mq.matches); window.dispatchEvent(new Event('portrait')); };
  set(); mq.addEventListener('change', set);
}

async function main(choice) {
  const quality = choice.quality, trackId = choice.track;
  paintTeam(choice.mode === 'watch' ? null : TEAMS.find((t) => t.id === (choice.mode === 'mp' ? choice.mp.players.find((p) => p.id === choice.mp.myId)?.team : choice.team)));
  try { for (const k of Object.keys(localStorage)) if (k.startsWith('ngp-brains')) localStorage.removeItem(k); } catch { /* sin almacenamiento */ }
  const canvas = document.getElementById('view');
  const RR = createRenderer(canvas, quality, trackId), renderer = RR.renderer, base = RR.Q; RR.Q = { ...base };
  // (el tamaño sale del propio lienzo: en vertical solo ocupa la parte de arriba, ver body.portrait)
  renderer.setSize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight, false);
  TX.setAnisotropy(Math.min(RR.Q.aniso, renderer.capabilities.getMaxAnisotropy()));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, (canvas.clientWidth || window.innerWidth) / (canvas.clientHeight || window.innerHeight), 0.08, 14000);

  const lp = {}, _lt0 = performance.now(); let _lt = _lt0;
  const lmark = (k) => { const n = performance.now(); lp[k] = +(n - _lt).toFixed(0); _lt = n; };
  // empieza a descargar/decodificar el cielo en paralelo mientras se traza el circuito
  const R3p = createRender(RR, scene, camera, trackId);
  const natP = loadNature(trackId, quality);   // (mapas naturales: relieve y texturas; null en los demás)
  msg('Trazando el circuito…'); await frame(); lmark('frame0');
  const T = buildTrack(trackId); lmark('buildTrack');
  msg('Levantando gradas, boxes y escapatorias…');
  const R3 = await R3p; lmark('createRender');
  const nature = await natP; lmark('loadNature');
  const world = buildWorld(T, scene, renderer, quality, R3, nature); lmark('buildWorld');
  msg('Plantando árboles y montando el paddock…');
  world.camera = camera;
  const scenery = buildScenery(T, scene, world, quality, world.sunDir); await scenery.city?.ready; lmark('buildScenery');
  msg('Preparando los 22 monoplazas…');
  const weatherFx = buildWeather(scene, world, scenery, renderer, camera, quality); lmark('buildWeather');
  world.autoOccluders(scene); lmark('autoOccluders');
  world.bake(); lmark('worldBake');   // (lo que no se mueve, en pocas mallas)
  // (multijugador: la misma semilla en todas las máquinas -> el mismo fin de semana)
  const sim = configureGame(Sim, T, choice); lmark('configureGame');
  sim.weatherMode = choice.weather;
  // libres más cortas (portada): menos espera; los pilotos aprenden menos vueltas
  if (choice.fpMin && choice.fpMin !== 60) sim.fpDur = choice.fpMin * 60;
  const visuals = sim.cars.map((car) => { const v = buildCar(car.team, car.drv, quality); scene.add(v.root); R3.addCar(v.root, v.lo); return v; }); lmark('buildCars');
  const previous = sim.cars.map(() => ({}));
  const mix = THREE.MathUtils.lerp;
  const angleMix = (a, b, u) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * u;
  let poseSession = null;
  const carPool = createCarPool(scene, visuals); lmark('carPool');
  const fx = buildFx(scene, T, sim, visuals, world, quality); lmark('buildFx');

  const director = new Director(camera, renderer.domElement, T, sim, world, visuals); lmark('director');
  installMirrors(R3, director, visuals, carPool, quality);
  scenery.addCameraTowers(director.trackCams); lmark('camTowers');

  // precarga en la GPU: todo (geometrías, texturas, shaders, las dos versiones de cada coche) se sube ahora, en la
  // pantalla de carga; si no, cada plano nuevo que descubría otra zona del circuito daba un tirón de 50-180 ms
  const safety = new SafetyCar(scene, T), ghost = new Ghost(scene, T, sim, director, visuals);   // (antes de la precarga, para que entren en ella)
  R3.post.temporal.mas.push(safety.root, ghost.mesh);
  msg('Cargando en la tarjeta gráfica…'); await frame(); lmark('frame4');
  {
    const culled = [], hidden = [], hiddenPool = [], POOL_MASK = (1 << 31) >>> 0;
    scene.traverse((o) => {
      if (o.layers.mask === POOL_MASK) { if (o.visible) { hiddenPool.push(o); o.visible = false; } return; }
      if (o.isMesh || o.isPoints || o.isLine || o.isSprite) { if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } }
      if (!o.visible) { hidden.push(o); o.visible = true; }
    });
    camera.position.set(0, 300, 0); camera.lookAt(0, 0, 0);
    await R3.warm();
    {   // y los retrovisores, que solo se pintan con cámara a bordo
      const f = director.focus, c = sim.cars[0]; director.focus = Object.create(c, { state: { value: 'track' }, out: { value: false } }); director.actualType = 'cockpit';
      R3.warmPost(visuals[0].root.position); director.focus = f; director.actualType = undefined;
    } lmark('warm');
    for (const o of culled) o.frustumCulled = true;
    for (const o of hidden) o.visible = false;
    for (const o of hiddenPool) o.visible = true;
  }
  const display = new Display(renderer, R3, base), fps = new Fps();
  lp.totalMs = +(performance.now() - _lt0).toFixed(0);
  window.__loadProf = lp;
  const app = {
    sim, T, choice, director, speed: 1, lastSpeed: 1, skipping: false, audio: new EngineAudio(),
    setSpeed(s) { if (s > 0) this.lastSpeed = s; this.speed = s; ui.syncButtons(); this.mp?.renderPlayers(); },
    // lo que pide el jugador: en solitario se hace; en multijugador pausar es inmediato y lo demás se vota
    reqSpeed(s) {
      if (!this.mp) { this.setSpeed(s); return; }
      if (s === 0) this.mp.cmd({ k: 'pause' }); else this.mp.propose('speed', s);
    },
    skip() { if (this.mp) this.mp.propose('skip'); else this.doSkip(); },
    nextSession() { if (this.mp) this.mp.propose(sim.session?.id === 'RACE' ? 'lobby' : 'next'); else this.doNext(); },
    leaveTo(where) { reopenAt(where); location.reload(); },
    restart() { if (choice.challenge) return this.leaveTo('retry:' + choice.challenge); if (this.mp) this.mp.propose('lobby'); else { if (choice.season) openOnReload(true); location.reload(); } },   // fin de semana nuevo: pilotos sin nada aprendido
    // un paso de simulación (y lo que los muros revisan en cada paso)
    stepOnce() {
      poseSession = sim.session;
      safety.capture(sim.sc);
      for (const car of sim.cars) {
        const p = previous[car.i];
        p.s = car.s; p.d = car.d; p.v = car.v;
        p.yaw = car.yaw; p.steer = car.steer; p.slide = car.slide; p.roll = car.roll;
        p.fly = car.fly; p.qx = car.qx; p.qy = car.qy; p.qz = car.qz; p.qw = car.qw; p.jump = car.jumpD; p.hidden = car.state === 'garage' || car.out;
      }
      sim.step();
      // golpes y toques cambian el rumbo de golpe (ningún giro normal pasa de ~1,5 rad/s): se reparte en ~0,1 s al dibujar
      for (const car of sim.cars) {
        const p = previous[car.i], jump = car.yaw - p.yaw;
        if (car.wreck || Math.abs(jump) <= 2.5 * DT) continue;
        // un golpe desvía la marcha, no el morro: lo que se dibuja es la suma, y solo se suaviza lo que salte ella
        const turn = car.yawRate * DT, both = jump + car.slide - p.slide, extra = Math.abs(both - turn) > 0.02 ? both - turn : 0;
        p.yaw = car.yaw; p.slide = car.slide - (both - extra); visuals[car.i].offYaw = (visuals[car.i].offYaw || 0) - extra;
      }
      for (const m of this.managers) m.tickLogic();
    },
    // (multijugador) se ha cargado la copia del estado del anfitrión: coches y paneles, a lo nuevo
    afterResync() {
      poseSession = null;
      for (const v of visuals) v.teleport = true;
      for (const m of this.managers) if (!m.headless) { m.html = null; m.gHTML = null; m.render(); if (m.gOpen) m.renderGarage(); }
      if (!sim.session?.done) document.getElementById('nextBar')?.remove();
      ui.syncButtons();
    },
    managers: [],
    doSkip() {
      if (sim.session?.done) return;
      // hasta el final de la sesión los muros no deciden: sus coches salen, paran y cambian gomas como los de la IA
      sim.gridHold = false; sim.autoMgr = true; this.skipping = true;
      for (const m of this.managers) m.alerts = [];
      document.getElementById('skipBar')?.remove(); const d = document.createElement('div'); d.id = 'skipBar';
      const stop = !this.mp && sim.session?.id === 'RACE' && !challenge;
      d.innerHTML = `<b>Simulando hasta el final</b>${this.managers.length ? '<small>Tus pilotos deciden solos.</small>' : ''}<div class="track"><i></i></div>${stop ? '<button class="btn ghost" id="skipStop">Parar aquí</button>' : ''}`;
      document.getElementById('hud').appendChild(d);
      // parar a mitad: el muro vuelve a ser tuyo con la carrera como esté
      if (stop) d.querySelector('#skipStop').onpointerdown = () => { this.skipping = false; sim.autoMgr = false; d.remove(); for (const v of visuals) v.teleport = true; for (const m of this.managers) m.render(); this.setSpeed(1); ui.tvT = -4; };
    },
    doNext() {
      const cur = sim.session?.id;
      let nx = cur ? NEXT[cur] : 'FP';
      if (cur === 'RACE' || !nx) { if (this.mp) this.mp.backToLobby(); else location.reload(); return; }
      document.querySelectorAll('.modal').forEach((m) => m.remove()); document.getElementById('nextBar')?.remove();
      startSession(nx);
    },
  };
  app.prefHost = { quality, setQuality: (v) => { app.prefHost.quality = v; saveQuality(v); }, note: 'Se aplica al volver a entrar en un circuito', lacks: (k) => display.lacks(k) };
  const ui = app.ui = new UI(app);
  const radio = app.radio = new Radio(sim, director, app);
  const replay = app.replay = new Replay(app, sim, director);
  app.fx = fx;
  app.adv = new Advance(app); app.saver = new Saver(app);
  replay.auto = prefs().replays;
  const freeCam = () => { director.controls.rotateSpeed = prefs().rot; director.controls.zoomSpeed = prefs().zoom; }; freeCam();
  onPref((k, v) => { if (k === 'rot' || k === 'zoom') freeCam(); else if (k === 'replays') replay.auto = v; else if (k === 'towerMode') { ui.mode = v; ui.acc = 1; } else if (k === 'sound' && app.audio.on !== v) { app.audio.toggle(); ui.syncButtons(); } });

  const challenge = choice.challenge && challengeById(choice.challenge);
  function startSession(id) {
    poseSession = null;
    acc = 0;
    sim.startSession(id);
    if (challenge && id === 'RACE') applyChallenge(sim, challenge);
    app.setSpeed(DEFAULT_SPEED[id]);
    director.setAuto(true);
    // (con muro, el primer plano es el de tu piloto)
    if (id === 'RACE') { director.focus = app.manager?.car || sim.raceOrder[0]; director.type = 'heli'; director.first = true; }
    else { director.focus = app.manager?.car || sim.cars[0]; director.type = 'track'; }
    const cs = prefs().camStart; if (cs === 'mine') director.setAutoDriver(true); else if (cs !== 'auto') director.setType(cs);
  }

  sim.on((e) => {
    scenery.city?.event?.(e, sim);   // (fuegos de Al Noor al ganar)
    if (e.type === 'sessionEnd') {
      app.skipping = false; document.getElementById('skipBar')?.remove(); document.getElementById('skipAsk')?.remove();
      setTimeout(() => app.saver.save(), 50);
      // tras la carrera, resumen con los mejores momentos (se puede saltar) y luego la clasificación
      const show = () => ui.results(e.id, e.cls), fast = app.speed > 4;
      setTimeout(() => { if (e.id !== 'RACE' || fast || !replay.auto || !replay.reel(show)) show(); }, fast ? 300 : 3500);
    }
  });

  // --- colocación de los coches cada frame
  const P = [0, 0, 0], P2 = [0, 0, 0];
  const camWorld = new THREE.Vector3(), up = new THREE.Vector3(), tilt = new THREE.Quaternion();
  function dress(car, V, dt, steer) {
    // detalle según tamaño en pantalla (distancia corregida por el zoom), con histéresis
    const eff = camera.position.distanceTo(V.root.position) * Math.max(0.25, Math.tan((camera.fov * Math.PI) / 360) / Math.tan(Math.PI / 6));
    V.update(car, { dt, sim, time: replay.active ? replay.t : sim.t, steer, distance: eff,
      camera: director.focus === car ? director.actualType || director.type : '', wet: sim.wx?.wet ?? 0, vsc: sim.flag !== 'GREEN' });
  }
  function place(car, V, dt, realDt, alpha = 1) {
    const root = V.root, updateCar = (steer) => dress(car, V, dt, steer);
    const inGarage = car.state === 'garage' || car.out;
    if (inGarage) {
      const box = T.pit.boxes[TEAMS.indexOf(car.team)];
      const first = sim.cars.find((c) => c.team === car.team) === car;
      const s = box.s + (first ? 4.5 : -4.5);
      T.pos(s, T.pit.d - 16, P);
      const i = T.idx(s);
      root.position.set(P[0], P[1] + 0.02, P[2]);
      root.rotation.set(0, Math.atan2(T.lx[i], T.lz[i]), 0, 'YXZ');
      V.trackS = car.s; V.trackD = car.d; V.speed = car.v; V.slide = car.slide; V.roll = car.roll;
      updateCar(0); V.teleport = true;
      return;
    }
    // Un paso de retraso permite interpolar entre dos posiciones ya resueltas por la física.
    const p = previous[car.i];
    const interpolate = alpha < 1 && !p.hidden;
    const sv = interpolate ? p.s + T.rel(p.s, car.s) * alpha : car.s;
    const dv = interpolate ? mix(p.d, car.d, alpha) : car.d;
    const yaw = interpolate ? angleMix(p.yaw, car.yaw, alpha) : car.yaw;
    const slide = interpolate ? angleMix(p.slide, car.slide, alpha) : car.slide;
    V.trackS = sv; V.trackD = dv; V.slide = slide;
    V.speed = interpolate ? mix(p.v, car.v, alpha) : car.v;
    V.roll = interpolate ? mix(p.roll, car.roll, alpha) : car.roll;
    // saltos de lado de la física (al apartarse de otro coche que ya estaba encima: hasta 2 m en un paso): se dibujan como
    // un deslizamiento de ~0,15 s en vez de un teletransporte
    const jump = interpolate ? mix(p.jump || 0, car.jumpD || 0, alpha) : car.jumpD || 0;
    if (V.teleport || jump !== V.lastJump) { V.offD = V.teleport ? 0 : (V.offD || 0) - jump + (V.lastJump || 0); V.lastJump = jump; }
    if (V.offD) { V.offD *= Math.exp(-realDt * 14); if (Math.abs(V.offD) < 0.01) V.offD = 0; }
    V.trackD += V.offD || 0;
    T.pos(sv, V.trackD, P);
    const trackYaw = Math.atan2(T.lerp(T.tx, sv), T.lerp(T.tz, sv));
    // Rumbo y volante, en el mismo instante que la posición. Filtrarlos aquí los dejaba ~0,1 s por detrás de la
    // trayectoria: el coche entraba en la curva de lado y las manos giraban cuando ya había girado.
    if (V.teleport || !V.offYaw || Math.abs(V.offYaw) < 0.0005) V.offYaw = 0; else V.offYaw *= Math.exp(-realDt * 14);
    V.teleport = false;
    V.visSteer = interpolate ? mix(p.steer, car.steer, alpha) : car.steer;
    T.pos(sv + 2, V.trackD, P2); const yA = P2[1]; T.pos(sv - 2, V.trackD, P2);
    const grade = (yA - P2[1]) / 4;
    const bank = Math.abs(V.trackD) <= T.hwAt(sv) + 0.5 ? T.lerp(T.bank, sv) : 0;
    root.position.set(P[0], P[1], P[2]);
    // accidentado o colgando de la grúa: postura completa en 3D (sim/crash.js)
    const lerp = (k) => (interpolate ? mix(p[k] || 0, car[k] || 0, alpha) : car[k] || 0), fly = lerp('fly');
    if (car.qw || car.qz) {
      root.rotation.set(-Math.atan(grade), trackYaw, -bank, 'YXZ'); up.set(0, 1, 0).applyQuaternion(root.quaternion);
      root.quaternion.multiply(tilt.set(lerp('qy'), lerp('qz'), lerp('qx'), lerp('qw')).normalize());
      root.position.addScaledVector(up, fly + CG).addScaledVector(up.set(0, 1, 0).applyQuaternion(root.quaternion), -CG);
    } else { root.position.y += fly; root.rotation.set(-Math.atan(grade), trackYaw + yaw + V.offYaw + slide, -bank, 'YXZ'); }
    updateCar(V.visSteer);
  }

  const title = new StoryTitle(app, sim, director);
  const photo = app.photo = new Photo(app, { sim, director, replay, camera, renderer, render: R3, place });
  R3.warmPost();   // (el enfoque de la cámara nace con el modo foto)
  // vuelve a pasar unos segundos grabados sin dibujarlos: así un instante congelado, o un ángulo nuevo, tiene ya su humo y su agua
  app.roll = (src, a, b) => {
    fx.fresh(); SHOW.now.roll = true; const h = 1 / 25;
    try { for (let t = a; t <= b; t += h) { replay.apply(t, src); for (const car of sim.cars) place(car, visuals[car.i], h, h); fx.update(h, camera, false, false); replay.restore(); } } finally { SHOW.now.roll = false; replay.restore(); }
    for (const v of visuals) v.teleport = true;
  };

  // --- bucle
  const fit = () => { const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  let resized = false;
  for (const type of ['resize', 'portrait']) window.addEventListener(type, () => { fit(); resized = true; });
  let last = performance.now(), acc = 0, skipFrame = 0;
  presence.onChange(away => { if (!away && !app.mp) last = performance.now(); });
  const focusPos = new THREE.Vector3();
  let lastFrame = performance.now(), lastCut = null, due = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    lastFrame = performance.now();
    if (R3.busy()) return;   // la tarjeta va por detrás: se espera a que acabe en vez de llenar la cola (ver render/index.js)
    // límite elegido: se salta el fotograma si aún no toca (el margen absorbe el baile del reloj de la pantalla)
    const cap = app.skipping ? 0 : prefs().cap; if (cap) { if (now < due - 2) return; due = Math.max(due + 1000 / cap, now - 1000 / cap); }
    try { tick(now); if (!app.skipping || skipFrame === 0) { R3.sent(); fps.frame(now); } } catch (e) { console.error(e); } finally { replay.restore(); }   // (lo grabado solo dura lo que se tarda en dibujar)
  }
  function tick(now) {
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now;
    // en solitario, sin foco no avanza nada (ni reloj, ni repetición, ni avisos); app.speed no cambia, así que una pausa
    // manual sigue siéndolo al volver. Cambiar el tamaño borra el lienzo: solo entonces se redibuja
    if (presence.away && !app.mp) { if (resized) R3.render(1 / 60, focusPos); resized = false; return; }
    resized = false;
    if (app.mp) {
      // multijugador: el ritmo lo marca el anfitrión (ver net.js)
      acc = app.mp.drive(dt);
      if (app.skipping) {
        skipFrame = (skipFrame + 1) % 4;
        const ss = sim.session, prog = !ss ? 0 : ss.id === 'RACE' ? (sim.raceOrder?.[0]?.lap ?? 0) / sim.raceLaps : sim.t / (ss.dur + 60);
        const bar = document.querySelector('#skipBar i'); if (bar) bar.style.width = `${Math.min(100, prog * 100)}%`;
      }
    } else if (app.skipping && sim.session && !sim.session.done) {
      // misma simulación que viéndola (paso de 1/60 s), pero casi todo el tiempo para simular: tandas de 150 ms y solo se
      // dibuja 1 de cada 3 (~2 imágenes por segundo; con 70 ms y 1 de 4 se iba un 12 % en dibujar)
      const t0 = performance.now();
      while (performance.now() - t0 < 150 && !sim.session.done) for (let k = 0; k < 30; k++) app.stepOnce();
      skipFrame = (skipFrame + 1) % 3;
      const ss = sim.session;
      const prog = ss.id === 'RACE' ? (sim.raceOrder?.[0]?.lap ?? 0) / sim.raceLaps : sim.t / (ss.dur + 60);
      const bar = document.querySelector('#skipBar i'); if (bar) bar.style.width = `${Math.min(100, prog * 100)}%`;
    } else if (replay.active || photo.on) {
      acc = 0;                                             // repetición: la carrera se congela
    } else if (sim.session && !sim.session.done) {
      acc += dt * app.speed;
      let n = 0; const maxSteps = 60 * 40;
      while (acc >= DT && n < maxSteps) { app.stepOnce(); acc -= DT; n++; if (app.adv.step()) { acc = 0; break; } }
      if (n >= maxSteps) acc = 0;
    }
    if (!app.skipping && !replay.active && !photo.on) replay.record(); else if ((replay.active || photo.on) && app.mp) replay.record();   // (en red la carrera sigue por debajo)
    const replaying = photo.update(dt) || replay.update(dt);
    if (app.skipping && skipFrame !== 0) { replay.restore(); ui.update(dt); return; }
    const interpolate = !replaying && !app.skipping && !!poseSession && poseSession === sim.session && !sim.session.done;
    const alpha = interpolate ? Math.max(0, Math.min(1, acc / DT)) : 1;
    director.renderTime = sim.t - (1 - alpha) * DT;
    sim.cars.forEach((car, k) => place(car, visuals[k], dt * (photo.on ? 0 : replaying ? replay.rate : app.speed || 0), dt, alpha));
    director.scPose = safety.update(dt * (photo.on ? 0 : replaying ? replay.rate : app.speed || 0), sim, alpha);
    director.update(dt);
    photo.frame(dt, visuals); title.update(); ghost.update(dt);
    // en un corte el detalle se vuelve a elegir con la cámara nueva: con la anterior, el primer fotograma sacaba el coche lejano
    if (camera.userData.cut !== lastCut) { lastCut = camera.userData.cut; for (const car of sim.cars) dress(car, visuals[car.i], 0, car.state === 'garage' || car.out ? 0 : visuals[car.i].visSteer || 0); }
    R3.planos.begin(); carPool.update(); R3.planos.end();   // (matrices de los coches: ver render/planos.js)
    weatherFx.update(replay.active && !photo.on ? dt * replay.rate : dt, sim, director.type, visuals);
    fx.update(dt, camera, director.onboard, director.rig.snap);
    focusPos.copy(visuals[director.focus.i].root.position);
    R3.sun.update(camera, focusPos);                         // antes que el decorado: elige quién da sombra con las cascadas de este fotograma
    world.update(dt, sim, focusPos, camera.position);
    scenery.update(dt, focusPos, camera.position);
    nature?.update(dt, camera, focusPos, sim);
    R3.post.exposure = world.exposureK ? Math.sqrt(world.exposureK) : 1; if (photo.on) R3.post.exposure *= photo.k; R3.tunnel = world.tunnelDim ?? 1; display.frame();   // (túnel: ver coast.js)
    app.audio.tunnel = world.tunnelK || 0;
    app.audio.update(director.focus, director.type, camera, focusPos, app.skipping ? 99 : replaying ? 1 : app.speed, sim, visuals);
    radio.update(dt, app.skipping ? 99 : app.speed);
    app.manager?.update(dt);
    app.adv.update(); ui.update(dt);
    R3.render(dt, focusPos);
    photo.after(() => { photo.frame(dt, visuals); R3.render(dt, focusPos); });
  }

  // --- empieza
  document.getElementById('loading').remove();
  if (choice.mode === 'mgr') { app.manager = new Manager(sim, director, choice.team, app, { trust: choice.trust }); app.managers = [app.manager]; director.setFocus(app.manager.cars[0]); }
  if (challenge) sim.on((e) => {
    if (e.type !== 'sessionEnd' || e.id !== 'RACE') return;
    const v = judge(challenge, e.cls, choice.team);
    app.verdict = { ...v, challenge }; saveStars(challenge.id, v.stars);
  });
  // la primera vez que se corre desde el muro, con ayuda paso a paso
  if (choice.mode === 'mgr' && !params.get('autostart') && !coached()) app.coach = new Coach(app);
  // temporada: se anota lo que pasa en la carrera y, al acabar, se guarda (aunque se cierre la ventana)
  if (choice.season) {
    const S = loadSeason(), watch = S && watchRace(S, sim);
    app.watch = watch; if (watch) sim.on((e) => { if (e.type === 'sessionEnd' && e.id === 'RACE') { processRace(S, watch.report(e.cls, app.manager)); saveSeason(S); } });
  }
  if (choice.mode === 'mp') {
    // un muro por jugador con equipo, en el mismo orden en todas las máquinas; solo el tuyo tiene panel
    const info = choice.mp;
    app.mp = new MP(app, info);
    for (const p of info.players) {
      if (!p.team) continue;
      const m = new Manager(sim, director, p.team, app, { headless: p.id !== info.myId });
      app.managers.push(m);
      if (p.id === info.myId) app.manager = m;
    }
    if (app.manager) director.setFocus(app.manager.cars[0]);
    app.audio.start(); if (!prefs().sound && app.audio.on) app.audio.toggle(); ui.syncButtons();
    startSession('FP');
    // el invitado no avanza hasta que el anfitrión lo diga; el anfitrión, hasta que todos hayan cargado
    requestAnimationFrame(loop);
    // con la ventana minimizada o en otra pestaña no hay requestAnimationFrame: un reloj en un worker (que el navegador no
    // frena) sigue avanzando la simulación, para no congelar la partida de los demás
    try {
      const wk = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 50)'], { type: 'text/javascript' })));
      let lastBg = performance.now();
      wk.onmessage = () => {
        const now = performance.now();
        if (now - lastFrame < 250) { lastBg = now; return; }   // hay fotogramas: avanza el bucle normal
        const dt = Math.min(0.25, (now - lastBg) / 1000); lastBg = now; last = now;
        try { app.mp.drive(dt); } catch (e) { console.error(e); }
      };
    } catch { /* sin workers: solo avanza con la ventana a la vista */ }
    window.__app = app; window.__sim = sim;
    return;
  }
  app.audio.start(); if (!prefs().sound && app.audio.on) app.audio.toggle(); ui.syncButtons();
  if (choice.resume) {
    // partida a medias: se abre en pausa donde se dejó
    try {
      app.saver.load(JSON.parse(await loadResume()));
      director.setAuto(true); director.focus = app.manager?.car || sim.raceOrder?.[0] || sim.cars[0]; director.type = 'track';
      app.afterResync(); app.setSpeed(0); ui.note('plain', 'Partida recuperada', 'Pulsa espacio para seguir', 9000);
      if (sim.session.done) ui.results(sim.session.id, sim.classification());
    } catch (e) { console.warn('No se ha podido recuperar la partida', e); dropResume(); startSession(choice.start || 'FP'); }
  } else if (!params.get('autostart')) startSession(choice.start || 'FP');
  if (params.get('autostart')) { ui.closeModal(); startSession(params.get('autostart')); }
  requestAnimationFrame(loop);
  window.__app = app; window.__vis = visuals; window.__world = world; window.__sim = sim; window.__dir = director; window.__ghost = ghost; window.__scene = scene; window.__THREE = THREE; window.__renderer = renderer; window.__render = R3; window.__fx = fx; window.__fps = fps; window.__display = display;
}

applyPrefs();
startScreen(params).then(main).catch((e) => { console.error(e); const el = document.getElementById('loadMsg'); if (el) el.textContent = 'Error: ' + e.message; });
