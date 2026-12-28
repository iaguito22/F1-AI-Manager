// En qué orden se pinta lo opaco. three agrupa por material: el terreno y el asfalto, los más caros por píxel, salían antes que lo que
// los tapa. Aquí va primero lo cercano y al final el suelo, así la tarjeta descarta lo tapado sin sombrearlo. La imagen es la misma.
// Dentro de cada banda de distancia se sigue agrupando por material, para no cambiar de programa en cada malla.
// Un material grande y casi siempre tapado: material.userData.suelo = true.
import * as THREE from 'three';

const v = new THREE.Vector3(), KEY = Symbol('orden');
export function ordenOpaco(renderer) {
  const O = { cam: v.clone(), n: 0 };
  // banda de distancia al punto más cercano de la malla (se calcula una vez por fotograma)
  const band = (it) => {
    const o = it.object, K = o[KEY] || (o[KEY] = { n: -1, b: 0 }); if (K.n === O.n) return K.b; K.n = O.n;
    const g = it.geometry, s = o.boundingSphere || g.boundingSphere; let d = 0;
    if (s && s.radius >= 0) d = Math.max(0, v.copy(s.center).applyMatrix4(o.matrixWorld).distanceTo(O.cam) - s.radius * o.matrixWorld.getMaxScaleOnAxis());
    return K.b = Math.floor(2 * Math.log2(1 + d / 8));
  };
  O.sort = (a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || (a.material.userData.suelo ? 1 : 0) - (b.material.userData.suelo ? 1 : 0)
    || band(a) - band(b) || a.material.id - b.material.id || a.materialVariant - b.materialVariant || a.z - b.z || a.id - b.id;
  O.frame = (camera) => { O.n++; O.cam.setFromMatrixPosition(camera.matrixWorld); };
  renderer.setOpaqueSort(O.sort); return O;
}
