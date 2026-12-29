// Bahía Neón: punto de entrada desde scenery.js
import * as THREE from 'three';
import { surfaces, cityMaterial } from './surf.js';
import { Water, REFL } from './water.js';
import { MAR } from './neonMap.js';
import { viaducto } from './neonVia.js';
import { buildNeon as ciudad } from './buildNeon.js';
import { dressNeon } from './dressNeon.js';

export function buildNeon(ctx) {
  const su = surfaces(), { world, scene, T } = ctx, low = ctx.quality === 'low', bb = world.bb; su.u.uNight.value = 1; su.u.uIn.value = 0.02; su.u.uUrbe.value = 0.62; su.u.uVano.value = 0.42;
  const mat = cityMaterial('static'), V = viaducto(T, world, world.alba);
  for (const g of V.parts) { const m = new THREE.Mesh(g.build(), mat); m.castShadow = m.receiveShadow = true; m.userData.noOcclude = m.userData.dynamic = true; m.matrixAutoUpdate = false; m.layers.enable(REFL); scene.add(m); }
  const C = ciudad(ctx), D = dressNeon(ctx, C, V); world.render.sky.dome.layers.enable(REFL);
  const W = new Water(scene, world.renderer, { y: MAR, ground: world.alba.G, box: [bb.x0 - 1000, -1100, bb.x1 + 1200, 1500], res: low ? 512 : 1024, amp: 0.12, chop: 0.7, deep: '#02080f', mid: '#07202c', shallow: '#14414a', sky: ['#2a221e', '#0a0d14'], reflect: low ? 0 : 0.5, clar: 3, shore: 0.3, lum: 0.35 });
  world.camOff = 1.4; for (const k of ['lots', 'calles', 'occ', 'trk', 'LM']) C[k] = null;
  return {
    ready: su.ready, cams: D.cams, C, W, D,
    event(e, sim) { D.event?.(e, sim); },
    update(dt, camera) { su.u.uTime.value += dt; if (!camera) return; C.city.dyn.focus(world.render.sun); C.city.update(camera, low ? 0.5 : 1); D.update(dt, camera); W.update(dt, camera); },
  };
}
