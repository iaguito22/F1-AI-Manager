// Al Noor: punto de entrada desde scenery.js
import { surfaces } from './surf.js';
import { buildNoor } from './buildNoor.js';
import { dressNoor } from './dressNoor.js';
import { Water, REFL } from './water.js';
import { AGUA } from './noor.js';

export function buildNight(ctx) {
  const su = surfaces(), { world, scene } = ctx, low = ctx.quality === 'low'; su.u.uNight.value = 1; su.u.uIn.value = 0.02;
  const C = buildNoor(ctx), D = dressNoor(ctx, C); world.render.sky.dome.layers.enable(REFL);
  const W = new Water(scene, world.renderer, { y: AGUA, ground: world.alba.G, box: [-1800, -760, 2300, 640], res: low ? 512 : 1024, amp: 0.06, chop: 0.55, deep: '#020a12', mid: '#06202c', shallow: '#1b4a4c', sky: ['#1a2230', '#070b14'], reflect: low ? 0 : 0.5, clar: 3, shore: 0.25, lum: 0.35 });
  world.camOff = 2;                                    // cámaras de TV pegadas a la valla: más atrás, el techo de las gradas tapa media imagen
  for (const k of ['lots', 'calle', 'occ', 'trk', 'LM']) C[k] = null;
  return {
    ready: su.ready, cams: D.cams, C, W, D,
    // fuegos artificiales cuando gana alguien
    event(e, sim) { if (sim.session && sim.session.id !== 'RACE') return; if (e.type === 'finish' && e.pos === 1) D.fuegos.lanza(45); },
    update(dt, camera) { su.u.uTime.value += dt; if (!camera) return; C.city.dyn.focus(world.render.sun); C.city.update(camera, low ? 0.5 : 1); D.update(dt, camera); W.update(dt, camera); },
  };
}
