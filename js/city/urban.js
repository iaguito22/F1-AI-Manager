// Porto Cidade: punto de entrada desde scenery.js
import { surfaces } from './surf.js';
import { buildPorto } from './buildPorto.js';
import { dressPorto } from './dressPorto.js';

export function buildUrban(ctx) {
  const su = surfaces(); su.u.uNight.value = 0; su.u.uIn.value = 0.16;
  const C = buildPorto(ctx), D = dressPorto(ctx, C);
  return { ready: su.ready, C, D, update(dt, camera, focus) { su.u.uTime.value += dt; if (!camera) return; C.city.dyn.focus(focus.x, focus.z); C.city.update(camera, C.low ? 0.5 : 1); D.update(dt, camera, focus); } };
}
