// Puerto Alba: punto de entrada desde scenery.js
import { surfaces } from './surf.js';
import { buildAlba } from './buildAlba.js';
import { Water, REFL } from './water.js';
import { SEA } from './alba.js';
import { dressAlba } from './dressAlba.js';
import { ATM } from '../render/chunks.js';

export function buildUrban(ctx) {
  const su = surfaces(), { world, scene } = ctx, bb = world.bb; su.u.uNight.value = 0; su.u.uIn.value = 0.16;
  const C = buildAlba(ctx), low = ctx.quality === 'low'; world.render.sky.dome.layers.enable(REFL);
  const W = new Water(scene, world.renderer, { y: SEA, ground: world.alba.G, box: [bb.x0 - 800, -1100, bb.x1 + 1300, 1900], res: low ? 512 : 1024, amp: 0.3, deep: '#05303f', mid: '#0f6a78', shallow: '#5fc0b0', sky: ['#b4c6d6', '#4f7fb8'], reflect: low ? 0 : 0.5, clar: 4, shore: 1 });
  const D = dressAlba(ctx, C);
  for (const k of ['lots', 'blocks', 'parks', 'courts', 'calles', 'occ']) C[k] = null;   // solo hacían falta para vestir la ciudad
  world.camOff = 1.4;                                  // cámaras de TV pegadas a la valla: detrás hay fachadas
  return { ready: su.ready, cams: D.cams, C, W, D, update(dt, camera, focus) { su.u.uTime.value += dt; su.u.uIn.value = 0.16 + 0.9 * ATM[18]; if (!camera) return; C.city.dyn.focus(world.render.sun); C.city.update(camera, C.low ? 0.5 : 1); D.update(dt, camera); W.update(dt, camera); } };
}
