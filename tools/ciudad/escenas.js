// Escenas del visor de piezas (ver.html): cada función monta algo y devuelve su actualización por fotograma
import { City, hu } from '../../js/city/blocks.js';
import { MODS, STYLES } from '../../js/city/modules.js';
import { palette } from '../../js/city/surf.js';
const PAL = () => [palette('#e9c9a0', 'plaster', '#d9d2c4', '#2f5d3a'), palette('#dfe6ea', 'azulejo', '#d6cfc0', '#1f3f6b'), palette('#d98f6a', 'plaster', '#e6dfd0', '#7b2d26'), palette('#efe9dc', 'smooth', '#cfc8ba', '#b5382c'), palette('#b8674a', 'brick', '#d8d0c2', '#26413a'), palette('#e7d58f', 'plaster', '#e9e4d8', '#2d5f73')];
export function mods({ scene, renderer }) {            // un edificio de cada estilo en fila
  const c = new City(scene, renderer), P = PAL(); let x = 0;
  Object.keys(STYLES).forEach((st, k) => { const S = STYLES[st], w = S.bay * 5; c.add({ poly: [[x, 0], [x + w, 0], [x + w, -14], [x, -14]], y: 0, floors: 5, style: st, pal: P[k % P.length], seed: k * 91 + 5, roof: k % 2 ? 'flat' : 'hip' }); x += w + 3; });
  c.finish(); window.ciudad = c; return (cam) => c.update(cam, window.LOD ?? 1);
}
export { hu, MODS };
