// Señales del espectáculo: lo que pasa en pantalla, para que el sonido (u otro) se enganche sin mirar dentro.
//   import { SHOW } from './show/signals.js';  SHOW.on((tipo, datos) => …)   y el estado continuo en SHOW.now
// Lista completa en docs/v2/show.md. Quien escucha no debe modificar los datos: se reutilizan.
const fns = new Set();
export const SHOW = {
  on(f) { fns.add(f); return () => fns.delete(f); },
  emit(type, data = {}) { for (const f of fns) { try { f(type, data); } catch (e) { console.error(e); } } },
  // se actualiza en cada fotograma
  now: { rate: 1, replay: false, photo: false, spray: 0, cam: 'track', cut: 0, focus: null },
};
