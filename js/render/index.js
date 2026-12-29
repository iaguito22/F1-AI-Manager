// Montaje del render: motor, sol con cascadas, cielo + entorno y posprocesado. API corta y ejemplos en docs/v2/luz.md.
import * as THREE from 'three';
import { ATM, SSR, SHOT, setNight } from './chunks.js';
import { QUALITY, taaOf } from './quality.js';
import { Sun, CAR_LAYER } from './light.js';
import { PROFILES } from './profiles.js';
import { createSky } from './sky.js';
export function sunDirOf(id) { const P = PROFILES[id] || PROFILES.gp; return new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - P.el), THREE.MathUtils.degToRad(P.az)); }
import { Post } from './post.js';
import { updateFloods } from './floods.js';
import { Storm } from './storm.js';
import { NightCars } from './nightcars.js';
import { tunnelInfo } from './tunnel.js';
import { setAnisotropy, surfacesReady } from './materials.js';
import { Planos } from './planos.js';
import { finePixels } from './temporal.js';
import { prefs } from '../settings.js';
import { Trozos } from './trozos.js';
import { ordenOpaco } from './orden.js';
import { PRECARGA } from './precarga.js';
import { CarShadows, PROXY_LAYER } from './static.js';
import { UMBRELLAS } from '../world/crowd.js';
export { bakeStatic } from './static.js';
export { surface, surf, SURF, surfacesReady } from './materials.js';

export { ATM, CAR_LAYER };

export function createRenderer(canvas, quality, id) {
  const Q = { ...(QUALITY[quality] || QUALITY.high) };
  // Mantener el presupuesto de muestras también al cambiar los ajustes en vivo.
  if (PROFILES[id]?.canopyLight) {
    Q.canopyLight = true;
    Q.vol = Q.vol ? Q.vol + 6 : Q.ao ? 12 : 8;
  }
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', reversedDepthBuffer: true, stencil: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, Q.dpr));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = false;
  // En Windows, Chrome y Edge dibujan sobre Direct3D, que toma los valores «flat» del primer vértice del triángulo; WebGL, del último, y para
  // imitarlo mete un paso de geometría que en City costaba más que toda la escena. Los nuestros valen lo mismo en los tres vértices.
  { const gl = renderer.getContext(), pv = gl.getExtension('WEBGL_provoking_vertex'); if (pv) pv.provokingVertexWEBGL(pv.FIRST_VERTEX_CONVENTION_WEBGL); }
  { const t = taaOf(Q, prefs().aa); if (t) finePixels(renderer, t); }
  setAnisotropy(Math.min(Q.aniso, renderer.capabilities.getMaxAnisotropy()));
  return { renderer, Q };
}

export async function createRender({ renderer, Q }, scene, camera, id) {
  scene.fog = new THREE.Fog(0xffffff, 1, 10000);                    // solo enciende la niebla: el color y la densidad salen de chunks.js
  setNight(!!PROFILES[id]?.night);
  const sky = await createSky(id, renderer, scene, Q), P = sky.profile;
  const sun = new Sun(scene, Q, sky.sunDir, P.soft); sun.byView = id !== 'urban' && id !== 'coast' && id !== 'neon';   // (allí el espejo del agua ve sombras de fuera del encuadre)
  const E = sky.sunE, I = Math.max(E.x, E.y, E.z), col = new THREE.Color(E.x / I, E.y / I, E.z / I), grey = new THREE.Color(1, 1, 1);
  const post = new Post(renderer, Q, P.grade), sz = new THREE.Vector2(); post.sceneRef = scene; const prev = new THREE.Vector3(), prevQ = new THREE.Quaternion(), tmp = new THREE.Color(), pv = new THREE.Matrix4(), pp = new THREE.Matrix4();
  camera.layers.enable(CAR_LAYER); const storm = new Storm(scene); const blobs = new CarShadows(scene);
  const planos = new Planos(scene), orden = ordenOpaco(renderer), trozos = new Trozos(renderer, sun); const air = [ATM[3], ATM[7], 0, 0];
  const R = {
    planos, orden, trozos, renderer, Q, scene, sky, sun, post, storm, profile: P, sunDir: sky.sunDir, cars: [], tunnel: 1, onBefore: [],   // onBefore: f(cámara, foco, corte) justo antes de dibujar
    // tiempo: nublado, lluvia ahora, agua en el suelo y en la trazada (0..1). weather.js lo llama en cada fotograma
    setWeather(dt, { cloud = 0, rain = 0, wet = 0, line = 0 }) {
      sky.update(dt, cloud, rain, wet);
      const k = P.night ? 1 - 0.12 * cloud : 1 - 0.93 * Math.min(1, cloud * 1.15);
      sun.set(tmp.copy(col).lerp(grey, cloud * (P.night ? 0 : 0.8)), I * k);
      const pen = P.night ? 1 : 1 + 2.2 * cloud; sun.lights[0].shadow.radius = P.soft * 1.6 * pen; sun.lights[1].shadow.radius = P.soft * pen;
      ATM[13] = P.clouds * (1 - cloud); ATM[14] += dt * 7; ATM[15] += dt * 4;
      ATM[16] = wet; ATM[17] = line; ATM[18] = rain; ATM[19] = (ATM[19] + dt) % 3600; ATM[20] = P.night ? 1 : -(P.heat || 0) * Math.max(0, 1 - cloud * 1.6) * Math.max(0, 1 - wet * 3); ATM[22] = k; const umbOn = rain > 0.01; for (let i = 0; i < UMBRELLAS.length; i++) if (UMBRELLAS[i].visible !== umbOn) UMBRELLAS[i].visible = umbOn; storm.update(dt, rain * (1 - (R.dry || 0)), camera); post.mood = cloud; post.rain = rain; post.sun = sun; post.mist = ((P.mist || 0) * (1 + 0.5 * cloud) + (P.night ? 0.002 : P.canopyLight ? .00225 : 0.0045) * rain + (P.canopyLight ? .00078 : .0015) * wet * cloud) * (R.tunnel > 0.7 ? 1 : 0); post.mistH = P.mistH || 5; post.shaft = P.night ? 0 : (P.shaft || 0) * (1 + 5 * (1 - R.tunnel)) * (1 - 0.6 * cloud);
      air[0] = ATM[3]; air[1] = ATM[7]; air[2] = post.mist; air[3] = post.shaft;
    },
    // lo: el modelo lejano del coche; con él, la cascada media dibuja los 22 en una llamada
    addCar(root, lo) {
      if (blobs.add(root, lo)) { const L = sun.lights[1].shadow.camera.layers; L.disable(CAR_LAYER); L.enable(PROXY_LAYER); }
      root.traverse((o) => { if (!o.isMesh) return; o.layers.set(CAR_LAYER); const m = o.material; if (Q.ssr && m.userData?.carPaint?.close) m.defines = { ...m.defines, CAR_BEADS: '' }; });   // (gotas en la pintura: chunks.js)
      R.cars.push(root);
      planos.add(root);
    },
    resize() { renderer.getDrawingBufferSize(sz); post.setSize(sz.x, sz.y); },
    render(dt, focus) {
      R.resize(); renderer.info.reset();
      ATM[21] = R.tunnel; scene.environmentIntensity = R.tunnel * (1 + storm.flash * (P.night ? 1.1 : 0.9));
      // corte de plano: sin desenfoque ni exposición arrastrada
      const cut = R.wasCut = camera.position.distanceTo(prev) > 25 || Math.abs(camera.quaternion.dot(prevQ)) < 0.93 || camera.userData.cut !== R._cut; R._cut = camera.userData.cut; prev.copy(camera.position); prevQ.copy(camera.quaternion);
      camera.updateMatrixWorld(); for (const f of R.onBefore) f(camera, focus, cut); blobs.update(); updateFloods(camera);
      // con teleobjetivo se mira a través de mucho más aire: la realización corrige el velo, como en la tele
      { const k = Math.min(1, Math.max(0.3, camera.fov / 42)); ATM[3] = air[0] * k; ATM[7] = air[1] * k; post.mist = air[2] * k; post.shaft = air[3] * (0.3 + 0.7 * k); }
      sun.update(camera, focus);
      // reflejos de pantalla: con la imagen y la profundidad del fotograma anterior
      SSR.uSsrOn.value = Q.ssr && !cut && post.hasPrev && (ATM[16] > 0 || ATM[20] < -0.01) ? 1 : 0; if (SSR.uSsrOn.value) { SSR.tSsrC.value = post.col.texture; SSR.tSsrB.value = post.mips[Math.min(2, post.mips.length - 1)][0].texture; SSR.tSsrZ.value = post.z.texture; SSR.uSsrV.value.copy(pv); const e = pp.elements; SSR.uSsrP.value.set(e[0], e[5], 0, 0); }
      SHOT.uShot.value = post.hasPrev ? 1 : 0; SHOT.tShot.value = post.hasPrev ? post.col.texture : null;
      if (!R._skip) { planos.matrices(); planos.draw(() => { orden.frame(camera); const f = () => { renderer.setRenderTarget(post.hdr); renderer.clear(); renderer.render(scene, camera); }; if (Q.taa) post.temporal.jitter(camera, f); else f(); }); } pv.copy(camera.matrixWorldInverse); pp.copy(camera.projectionMatrix);
      post.run(camera, dt, R.cars, cut);
    },
    // los pasos del posprocesado que no salen en el primer fotograma (desenfoque, bruma, haces, partículas, calima, enfoque): sin dibujar la escena
    warmPost(f = null) {
      const s = post.soft, d = post.dof, k = [air[2], air[3], s?.haze, d && { on: d.on, heat: d.heat, air: d.air, focus: d.focus }];
      R._skip = post.precarga = true; air[2] = 1e-3; air[3] = 1; if (s) s.haze = 1e-3; if (d) { d.on = true; d.heat = d.air = 1; d.focus = 0.6; }
      try { R.render(1 / 60, f); R.render(1 / 60, f); } finally {
        R._skip = post.precarga = false; [air[2], air[3]] = k; if (s) s.haze = k[2]; if (d) Object.assign(d, k[3]); post.hasPrev = false; post.lumNew = true; if (post.carPrev) { post.carPrev.clear(); post.carPrev0 = null; } }
    },
    // cola de la tarjeta: sin vsync se amontonan decenas de fotogramas y el navegador acaba parando la página de golpe (40 a 150 ms).
    // Con vsync casi nunca pasa de cuatro: el límite no debe actuar (con 3 empeora el p99).
    // busy() dice si conviene esperar a la siguiente llamada; sent(), que se ha mandado uno
    busy() {
      const gl = renderer.getContext(), F = R.fences; while (F.length && (gl.isContextLost() || gl.getSyncParameter(F[0][0], gl.SYNC_STATUS) === gl.SIGNALED || performance.now() - F[0][1] > 500)) gl.deleteSync(F.shift()[0]);
      return F.length >= R.cola;
    },
    sent() { const gl = renderer.getContext(), f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (f) { R.fences.push([f, performance.now()]); gl.flush(); } R.frames++; },
    fences: [], cola: 6, frames: 0,
    // compila todo en paralelo (compileAsync / KHR_parallel_shader_compile) contra el destino de verdad
    async warm() {
      const wp = {}, t0 = performance.now(); let t = t0;
      const m = (k) => { const n = performance.now(); wp[k] = +(n - t).toFixed(0); t = n; };
      await Promise.all([surfacesReady(), sky.rainReady]); m('surfacesReady');
      R.resize(); m('resize');
      if (!R.nc && (P.night || tunnelInfo())) { R.nc = new NightCars(scene, R.cars); R.onBefore.push((cam) => R.nc.update(cam)); }
      const muestras = PRECARGA.splice(0).flatMap((f) => f()); for (const o of muestras) { o.visible = true; scene.add(o); }
      trozos.prepare(scene); const seen = new Set(), POOL_MASK = (1 << 31) >>> 0;
      scene.traverse((o) => {
        if (o.layers.mask === POOL_MASK) return;
        for (const mt of [].concat(o.material || [])) for (const k in mt) { const tx = mt[k]; if (tx?.isTexture && !seen.has(tx)) { seen.add(tx); renderer.initTexture(tx); } }
      }); m('initTex');
      renderer.setRenderTarget(post.hdr);
      if (renderer.compileAsync) await renderer.compileAsync(scene, camera);
      else renderer.compile(scene, camera); m('compile');
      R.render(1 / 60, null); m('firstRender');
      for (const o of muestras) { scene.remove(o); o.dispose?.(); o.visible = o.isInstancedMesh === true; }
      R.warmPost(); m('post');
      // three deja para el primer uso leer las variables de cada programa, y esa lectura espera a toda la cola de la tarjeta (24 ms en carrera)
      for (const p of renderer.info.programs || []) { p.getUniforms(); p.getAttributes(); } m('estrenar');
      wp.programs = renderer.info.programs?.length;
      wp.textures = seen.size;
      window.__warmProf = wp;
    },
  };
  R.setWeather(0, {});
  return R;
}
