// El sol: una luz con tres cascadas de sombra anidadas (por dentro son tres DirectionalLight; chunks.js la evalúa una vez).
//  0  ~20 m alrededor del coche enfocado: contacto nítido    1  ~90 m de lo que mira la cámara    2  el decorado lejano
// Cada caja se mueve a saltos de un téxel, así las sombras no tiemblan. La última no lleva coches (capa 1) y se
// repinta solo cuando hace falta: su borde lo lleva el sombreador, seguido, para que el repintado no se note.
// Quién da sombra en cada cascada lo decide `hits`, nunca lo que ve la cámara (docs/v2/luz.md, «Quién da sombra»).
import * as THREE from 'three';

export const CAR_LAYER = 1;
// Hasta dónde vale cada cascada a lo largo del rayo de sol, en radios: con el sol bajo, su caja barrería cientos de metros de suelo.
export const RADII = [20, 92], ALONG = [2.5, 1.25], STEP = 0.09;
// lo mismo para los sombreadores: por cuánto se multiplica |z - 0,5| de la cascada i para que llegue a 0,485 en ese límite
export const alongK = (i) => ((0.485 * (1399 + RADII[i])) / (ALONG[i] * RADII[i])).toFixed(3);
const R = RADII, clamp = THREE.MathUtils.clamp, soft01 = THREE.MathUtils.smoothstep, g = new THREE.Vector3(), c = new THREE.Vector3(), f = new THREE.Vector3(), q = new THREE.Vector3(), M = new THREE.Matrix4(), Mi = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), O = new THREE.Vector3();

export class Sun {
  constructor(scene, Q, dir, soft) {
    this.dir = dir.clone().normalize(); this.radii = [R[0], R[1], Q.far]; this.lights = []; this.soft = soft; this.last = new THREE.Vector3(1e9, 0, 0); this.age = 1e9;
    this.group = new THREE.Group(); this.group.name = 'sol';
    for (let i = 0; i < 3; i++) {
      const l = new THREE.DirectionalLight(0xffffff, 1), s = l.shadow, r = this.radii[i];
      l.castShadow = true; s.mapSize.set(Q.shadow[i], Q.shadow[i]);
      Object.assign(s.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 1400 + r }); s.camera.updateProjectionMatrix();
      s.camera.layers.enable(2); if (i < 2) s.camera.layers.enable(CAR_LAYER);
      const tx = (2 * r) / Q.shadow[i]; s.normalBias = tx * 1.6; s.bias = -tx * 0.9 / (1400 + r); s.radius = i === 0 ? soft * 1.6 : i === 1 ? soft : Math.min(soft, 1.4);
      this.lights.push(l); this.group.add(l, l.target);
    }
    // chunks.js usa este canal para ensanchar el fundido bajo las copas.
    this.lights[0].shadow.intensity = Q.canopyLight ? 0 : 1;
    this.lights.forEach((l, i) => this.cull(i, l.shadow)); this.byView = false;
    this.light = this.lights[0]; this.lights[2].shadow.autoUpdate = false;
    scene.add(this.group); this.setDir(dir);
  }
  // Qué se dibuja en el mapa: three solo descarta lo que sale de la caja, que mide casi 3 km a lo largo del rayo. Lo que queda por detrás
  // del último punto donde vale la cascada no puede darle sombra a nada, y (byView) lo que solo sombrea fuera del encuadre no se ve.
  cull(i, s) {
    const F = s._frustum, base = F.intersectsSphere, view = new THREE.Frustum(), up = s.updateMatrices, pv = new THREE.Matrix4(); let on = false, back = 0;
    s.updateMatrices = (light, camera) => { up.call(s, light); if (on = this.byView && !!camera && i < 2) view.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth); back = i < 2 ? this.radii[i] * ALONG[i] + 4 : 1e9; };
    F.intersectsSphere = (b) => {
      if (!base.call(F, b)) return false; if (i > 1) return true;
      const d = this.dir, p = b.center, t = this.lights[i].target.position, a = d.x * (p.x - t.x) + d.y * (p.y - t.y) + d.z * (p.z - t.z) + b.radius; if (a < -back) return false; if (!on) return true;
      // la esfera, estirada a lo largo del rayo hasta donde vale la cascada, contra los planos de la cámara (1 m por la penumbra)
      const len = a + back; for (const q of view.planes) { const n = q.normal, k = -(n.x * d.x + n.y * d.y + n.z * d.z) * len; if (q.distanceToPoint(p) + Math.max(0, k) < -b.radius - 1) return false; } return true;
    };
  }
  setDir(d) { this.dir.copy(d).normalize(); M.lookAt(this.dir, O, UP); this.rot = M.clone(); this.inv = M.clone().invert(); this.age = 1e9; for (const l of this.lights) l.target.position.set(1e9, 0, 0); }
  set(color, intensity) { for (const l of this.lights) { l.color.copy(color); l.intensity = intensity; } }
  place(i, p) {
    const r = this.radii[i], l = this.lights[i], tx = (2 * r) / l.shadow.mapSize.x;
    c.copy(p).applyMatrix4(this.inv); c.x = Math.round(c.x / tx) * tx; c.y = Math.round(c.y / tx) * tx; c.z = Math.round(c.z); c.applyMatrix4(this.rot);
    if (l.target.position.distanceToSquared(c) < 1e-6) return;
    l.target.position.copy(c); l.position.copy(c).addScaledVector(this.dir, 700 + r * 0.5);
    l.target.updateMatrixWorld(); l.updateMatrixWorld();
  }
  // ¿puede una esfera dar sombra en lo que cubre la cascada i? (m: margen, para no rehacer la lista a cada paso)
  hits(i, x, y, z, r, m = 0, uphill = false) {
    const t = this.lights[i].target.position, e = this.inv.elements, dx = x - t.x, dy = y - t.y, dz = z - t.z, k = this.radii[i] + r + m;
    if (Math.abs(e[0] * dx + e[4] * dy + e[8] * dz) > k || Math.abs(e[1] * dx + e[5] * dy + e[9] * dz) > k) return false;
    if (i > 1) return true; const a = this.dir.x * dx + this.dir.y * dy + this.dir.z * dz, l = this.radii[i] * ALONG[i] + m;
    // En laderas empinadas el terreno sube con el rayo. Una copa lejana
    // puede tapar el sol hasta en el mapa fino, por delante de su zona útil.
    return a > -l - r && (uphill || a < l + r + (2 * r + 6) / Math.max(0.1, this.dir.y));
  }
  // a qué distancia del centro de la cascada, en planta, puede haber algo que le dé sombra (sin contar el tamaño de ese algo)
  reach(i) { const h = Math.hypot(this.dir.x, this.dir.z); return Math.min(this.radii[i] * 1.5 / Math.max(0.1, this.dir.y), this.radii[i] * (1.5 + ALONG[i])) + 60 * h / Math.max(0.3, this.dir.y); }
  // Se puede llamar más de una vez por fotograma: main.js la llama antes de que el decorado elija sus sombras, y el render, al dibujar.
  update(camera, focus) {
    camera.getWorldDirection(f); const cam = camera.position, D = focus ? cam.distanceTo(focus) : 1e9, zoom = Math.tan((camera.fov * Math.PI) / 360);
    // cuánto manda el coche enfocado (1) o lo que hay delante de la cámara (0); sin saltos al cruzar los límites
    const hero = focus ? (1 - soft01(D * zoom, 65, 90)) * (1 - soft01(D, 800, 950)) : 0;
    q.copy(cam).addScaledVector(f, 14); if (hero) q.lerp(g.copy(focus).addScaledVector(f, 9 * (1 - soft01(D, 8, 18))), hero); this.place(0, q);
    // 1: con la cámara encima del coche, lo que tiene delante; de lejos, alrededor del coche
    q.copy(cam).addScaledVector(f, 66); if (hero) q.lerp(g.copy(focus).addScaledVector(f, 25), hero * soft01(D, 40, 85)); this.place(1, q);
    const r = this.radii[2], far = r * 0.7; f.y *= 0.4; q.copy(cam).addScaledVector(f, far + (Math.min(far, Math.max(D, r * 0.55)) - far) * hero);
    if (this.last.distanceTo(q) > r * STEP || ++this.age > 480) { this.last.copy(q); this.age = 0; this.version++; this.place(2, q); this.lights[2].shadow.needsUpdate = true; }
    // dónde estaría ahora su centro, respecto al mapa pintado: chunks.js funde el borde con esto (`intensity` no se usa para otra cosa)
    g.copy(q).sub(this.lights[2].target.position).applyMatrix4(this.inv); this.lights[1].shadow.intensity = clamp(g.x / (2 * r), -STEP, STEP); this.lights[2].shadow.intensity = clamp(g.y / (2 * r), -STEP, STEP);
  }
}
