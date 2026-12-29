// El tiempo en pantalla: nublado, agua en la pista, lluvia, salpicaduras y gotas en la lente.
// Lo que manda es la simulación (sim.wx: lluvia, agua en pista); aquí solo se dibuja. La espuma de los coches la hace fx.js.
import * as THREE from 'three';
import { buildRain } from './world/rain.js';
import { updateTrackState } from './world/road.js';

const LENS = { cockpit: 1, tcam: 1, nose: 1, rear: 1, heli: 0.07, track: 0.06 };   // cuánta agua coge la lente en cada plano

export function buildWeather(scene, world, scenery, renderer, camera, quality) {
  const R = world.render, rain = buildRain(scene, world, quality);
  let cloud = 0, lens = 0, first = true;
  const camPrev = new THREE.Vector3(), camVel = new THREE.Vector3(), tmp = new THREE.Vector3();

  function update(dt, sim, camType, visuals) {
    const wx = sim.wx; if (!wx) return;
    let amt = wx.rain;
    // el cielo se cierra antes de que empiece a llover y se abre despacio
    const cTarget = Math.max(0, Math.min(1, amt * 1.7 + (wx.target > 0.05 ? 0.35 : 0) + wx.wet * 0.25));
    cloud = first ? cTarget : cloud + (cTarget - cloud) * Math.min(1, dt / 6);
    R.setWeather(dt, { cloud, rain: amt, wet: Math.min(1, wx.wet * 1.4), line: Math.min(1, wx.line * 1.4) });
    updateTrackState(sim, dt); const cam = camera.position; if (first) camPrev.copy(cam);
    tmp.copy(cam).sub(camPrev).divideScalar(Math.max(1e-3, dt)); if (tmp.length() > 120) tmp.set(0, 0, 0);   // (corte de plano)
    if (first || R.wasCut) camVel.set(0, 0, 0); else camVel.lerp(tmp, Math.min(1, dt * 8));
    camPrev.copy(cam);
    // chubasco que solo cae en una parte del circuito (sim.rainCell): donde está la cámara llueve más o menos; en el túnel, nada
    if (sim.rainCell && amt > 0) { const n = world.nearest(cam.x, cam.z, 6, cam.y); if (n.i >= 0) amt = Math.min(1, amt * sim.rainCell(n.i * sim.T.ds)); }
    amt *= 1 - Math.min(1, (world.tunnelK || 0) * 1.5);
    rain.update(dt, amt, camera, camVel, sim.cars, visuals, renderer.domElement.height);
    const lt = Math.min(1, amt * 1.6) * (LENS[camType] || 0); lens = R.wasCut ? lt : lens + (lt - lens) * Math.min(1, dt * (lt > lens ? 1.5 : 0.5));
    R.post.lens = lens; R.post.lensAir = Math.min(1, camVel.length() / 75) * ((LENS[camType] || 0) === 1 ? 1 : 0);
    first = false;
  }
  return { update, reset() { first = true; } };
}
