// Junta en pocas mallas todo lo que no se mueve: la CPU gasta por objeto, no por triángulo.
//   bakeStatic(scene, objetos, { cell })   (después de autoOccluders y antes de la precarga)
// Agrupa por zona (cell metros) y material; los materiales lisos que solo cambian de color comparten uno con el color en los
// vértices. No toca lo instanciado, lo transparente, lo oculto ni lo que lleve userData.dynamic (se mueve, se oculta o cambia).
// Si vas a cambiar el color o la emisión de un material en marcha: material.userData.live = true.
import * as THREE from 'three';

const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const plain = (m) => m.type === 'MeshStandardMaterial' && !m.map && !m.normalMap && !m.roughnessMap && !m.emissiveMap && !m.alphaMap && !m.aoMap && m.emissive.getHex() === 0 && !m.userData.live && !has(m, 'onBeforeCompile') && !m.alphaTest;
const shared = new Map();
function material(m) {
  if (!plain(m)) return [m, null];
  const k = [Math.round(m.roughness * 20), Math.round(m.metalness * 10), m.side, m.polygonOffset ? m.polygonOffsetFactor : '', m.flatShading, JSON.stringify(m.defines || {})].join();
  if (!shared.has(k)) { const c = m.clone(); c.color.set(0xffffff); c.vertexColors = true; c.name = 'liso'; shared.set(k, c); }
  return [shared.get(k), m.vertexColors ? 'v' : m.color];
}

export function bakeStatic(scene, roots, { cell = 640 } = {}) {
  roots = roots.filter((r) => r.parent);
  const groups = new Map(), drop = [], c = new THREE.Vector3(), v = new THREE.Vector3(), nm = new THREE.Matrix3();
  const walk = (o) => {
    if (o.userData.dynamic || !o.visible) return;
    if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !Array.isArray(o.material) && !o.material.transparent && !o.children.length && !has(o, 'onBeforeRender') && !o.customDepthMaterial && !o.geometry.isInstancedBufferGeometry) {
      const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
      const n = g.attributes.position.count, r = g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis();
      if (n < 30000 && r < cell * 0.8 && !Object.keys(g.morphAttributes).length) {
        c.copy(g.boundingSphere.center).applyMatrix4(o.matrixWorld);
        const [m, col] = material(o.material);
        if (col === 'v' && (!g.attributes.color || g.attributes.color.itemSize !== 3)) return;
        const at = Object.keys(g.attributes).filter((k) => !(col && k !== 'position' && k !== 'normal')).sort();
        const key = [m.uuid, Math.floor(c.x / cell), Math.floor(c.z / cell), o.castShadow, o.receiveShadow, o.renderOrder, o.layers.mask, at.map((k) => k + g.attributes[k].itemSize)].join('|');
        let G = groups.get(key); if (!G) groups.set(key, G = { m, col: !!col, at, list: [], o }); G.list.push([o, col]);
      }
    }
    for (const k of o.children) walk(k);
  };
  scene.updateMatrixWorld(true); for (const r of roots) walk(r);
  let before = 0, after = 0;
  for (const G of groups.values()) {
    if (G.list.length < 2) continue;
    let nv = 0, ni = 0; for (const [o] of G.list) { const g = o.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const geo = new THREE.BufferGeometry(), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), out = {};
    for (const k of G.at) out[k] = new Float32Array(nv * G.o.geometry.attributes[k].itemSize);
    if (G.col) out.color = new Float32Array(nv * 3);
    let b = 0, ii = 0;
    for (const [o, col] of G.list) {
      const g = o.geometry, n = g.attributes.position.count; nm.getNormalMatrix(o.matrixWorld);
      for (const k of G.at) {
        const a = g.attributes[k], S = a.itemSize, T = out[k];
        if (k === 'position') for (let i = 0; i < n; i++) v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld).toArray(T, (b + i) * 3);
        else if (k === 'normal') for (let i = 0; i < n; i++) v.fromBufferAttribute(a, i).applyMatrix3(nm).normalize().toArray(T, (b + i) * 3);
        else for (let i = 0; i < n; i++) for (let q = 0; q < S; q++) T[(b + i) * S + q] = a.getComponent(i, q);
      }
      if (G.col) {
        if (col === 'v') { const ca = g.attributes.color, mc = o.material.color; for (let i = 0; i < n; i++) { out.color[(b + i) * 3] = ca.getX(i) * mc.r; out.color[(b + i) * 3 + 1] = ca.getY(i) * mc.g; out.color[(b + i) * 3 + 2] = ca.getZ(i) * mc.b; } }
        else for (let i = 0; i < n; i++) col.toArray(out.color, (b + i) * 3);
      }
      const m = g.index ? g.index.count : n, flip = o.matrixWorld.determinant() < 0;
      for (let i = 0; i < m; i++) { const j = flip ? i - (i % 3) + [0, 2, 1][i % 3] : i; idx[ii++] = b + (g.index ? g.index.getX(j) : j); }
      b += n; drop.push(o); before++;
    }
    for (const k in out) geo.setAttribute(k, new THREE.BufferAttribute(out[k], k === 'color' ? 3 : G.o.geometry.attributes[k].itemSize));
    geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeBoundingSphere();
    const M = new THREE.Mesh(geo, G.m); M.name = 'fijo'; M.castShadow = G.o.castShadow; M.receiveShadow = G.o.receiveShadow; M.renderOrder = G.o.renderOrder; M.layers.mask = G.o.layers.mask; M.matrixAutoUpdate = false; scene.add(M); after++;
  }
  for (const o of drop) { let p = o.parent; o.removeFromParent(); while (p && p !== scene && !p.children.length && !p.isMesh) { const q = p.parent; p.removeFromParent(); p = q; } }
  // lo demás tampoco se mueve: sin recalcular su matriz en cada fotograma
  const still = (o) => { if (o.userData.dynamic) return false; o.matrixAutoUpdate = false; let ok = true; for (const ch of o.children) if (!still(ch)) ok = false; if (ok) o.userData.staticTree = true; return ok; };
  for (const r of roots) if (r.visible) still(r);
  return { before, after };
}

// Sombra barata de los coches en la cascada media: los 22 en una sola llamada (capa 3, que solo ve esa cascada)
export const PROXY_LAYER = 3;
export class CarShadows {
  constructor(scene) { this.scene = scene; this.cars = []; this.m = new THREE.Matrix4(); this.z = new THREE.Matrix4().makeScale(0, 0, 0); }
  add(root, lo) {
    if (!lo) return false;
    if (!this.mesh) {
      root.updateWorldMatrix(true, true); const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), pos = [], idx = [], v = new THREE.Vector3(), M = new THREE.Matrix4();
      lo.traverse((o) => {
        if (!o.isMesh || !o.castShadow || [].concat(o.material)[0].transparent) return;
        const p = o.geometry.attributes.position, b = pos.length / 3; M.multiplyMatrices(inv, o.matrixWorld);
        for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(M); pos.push(v.x, v.y, v.z); }
        const n = o.geometry.index ? o.geometry.index.count : p.count; for (let i = 0; i < n; i++) idx.push(b + (o.geometry.index ? o.geometry.index.getX(i) : i));
      });
      if (!pos.length) return false;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
      this.mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial(), 32); this.mesh.name = 'sombra coches'; this.mesh.castShadow = true; this.mesh.frustumCulled = false; this.mesh.layers.set(PROXY_LAYER); this.mesh.matrixAutoUpdate = false; this.mesh.count = 0; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.userData.dynamic = true; this.scene.add(this.mesh);
    }
    this.cars.push(root); this.mesh.count = this.cars.length; return true;
  }
  update() { const M = this.mesh; if (!M) return; this.cars.forEach((r, i) => { if (r.visible) { r.updateMatrix(); M.setMatrixAt(i, r.matrix); } else M.setMatrixAt(i, this.z); }); M.instanceMatrix.needsUpdate = true; }
}
