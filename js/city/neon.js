// Bahía Neón: punto de entrada desde scenery.js
import * as THREE from 'three';
import { surfaces, cityMaterial } from './surf.js';
import { Water, REFL } from './water.js';
import { MAR } from './neonMap.js';
import { viaducto } from './neonVia.js';

export function buildNeon(ctx) {
  const su = surfaces(), { world, scene, T } = ctx, low = ctx.quality === 'low', bb = world.bb; su.u.uNight.value = 1; su.u.uIn.value = 0.02;
  const mat = cityMaterial('static'), V = viaducto(T, world, world.alba);
  for (const g of V.parts) { const m = new THREE.Mesh(g.build(), mat); m.castShadow = m.receiveShadow = true; m.userData.noOcclude = m.userData.dynamic = true; m.matrixAutoUpdate = false; m.layers.enable(REFL); scene.add(m); }
  world.render.sky.dome.layers.enable(REFL);
  const W = new Water(scene, world.renderer, { y: MAR, ground: world.alba.G, box: [bb.x0 - 1000, -1100, bb.x1 + 1200, 1500], res: low ? 512 : 1024, amp: 0.12, chop: 0.7, deep: '#02080f', mid: '#07202c', shallow: '#14414a', sky: ['#241c34', '#080b16'], reflect: low ? 0 : 0.5, clar: 3, shore: 0.3, lum: 0.35 });
  world.camOff = 1.4;
  return { ready: su.ready, W, V, update(dt, camera) { su.u.uTime.value += dt; if (camera) W.update(dt, camera); } };
}
