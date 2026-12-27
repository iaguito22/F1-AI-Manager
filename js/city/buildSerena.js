// Punta Serena: monta el sitio sobre el relieve (js/nature): mar, acantilados, túnel con arcos, pueblo, puerto, playa y vida.
import * as THREE from 'three';
import { surfaces, cityMaterial } from './surf.js';
import { Water, REFL } from './water.js';
import { City } from './blocks.js';
import { rng } from './plan.js';
import { MAR } from './serena.js';
import { acantilados } from './costaMalla.js';
import { tunelMar } from './tunelMar.js';
import { buildPueblo } from './pueblo.js';
import { dressSerena } from './dressSerena.js';
import { ATM } from '../render/chunks.js';

export function buildSerena(ctx) {
  const su = surfaces(), { world, scene } = ctx, nat = world.nature, low = ctx.quality === 'low', r = rng(3303); su.u.uNight.value = 0; su.u.uIn.value = 0.16; world.render.sky.dome.layers.enable(REFL);
  const t0 = performance.now(), lap = [], marca = (n) => lap.push(n + ' ' + Math.round(performance.now() - t0));
  const stat = cityMaterial('static'), add = (G, { sombra = false, refl = true, m = stat } = {}) => { if (!G.v) return null; const o = new THREE.Mesh(G.build(), m); o.castShadow = sombra; o.receiveShadow = true; o.userData.noOcclude = o.userData.dynamic = true; o.matrixAutoUpdate = false; o.raycast = () => {}; if (refl) o.layers.enable(REFL); scene.add(o); return o; };
  const roca = acantilados(nat, ctx); marca('roca'); const tunel = tunelMar(ctx, { stat }); marca('túnel');
  const city = new City(scene, world.renderer, { near: low ? 45 : 90 }), pueblo = buildPueblo(ctx, nat.sitio.pueblo, city, { add, r, low }); marca('pueblo');
  const D = dressSerena(ctx, { r, low, add, stat, city, pueblo, tunel, roca, plan: nat.sitio, mar: nat.mar }); city.finish(); marca('vida');
  const W = new Water(scene, world.renderer, { y: MAR, ground: roca.fondo, box: [-1750, -620, 1950, 1750], res: low ? 512 : 1024, amp: 0.42, chop: 1.05, deep: '#04324e', mid: '#0a7d98', shallow: '#74d6c6', sky: ['#b4cfe4', '#3f7fc4'], reflect: low ? 0 : 0.5, clar: 5.5, shore: 1.1, far: 97 }); marca('mar');
  world.camOff = null; console.info('serena (ms):', lap.join(' · '), '· roca', Math.round(roca.tris), 'tri');
  return {
    ready: su.ready, cams: D.cams, W, D, city, roca,
    update(dt, camera, focus) { su.u.uTime.value += dt; su.u.uIn.value = 0.16 + 0.9 * ATM[18]; if (!camera) return; const zoom = 0.577 / Math.tan(camera.fov * Math.PI / 360); city.dyn.focus(world.render.sun); city.update(camera, low ? 0.5 : 1); roca.update(camera, zoom); D.update(dt, camera, focus); tunel.update(dt, camera); W.update(dt, camera); },
  };
}
