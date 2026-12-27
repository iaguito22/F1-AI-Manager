// El sol: una luz con tres cascadas de sombra anidadas (por dentro son tres DirectionalLight; chunks.js la evalúa una vez).
//  0  ~20 m alrededor del coche enfocado: contacto nítido    1  ~90 m de lo que mira la cámara    2  el decorado lejano
// Cada caja se mueve a saltos de un téxel, así las sombras no tiemblan. La última no lleva coches (capa 1) y se
// repinta solo cuando hace falta.
import * as THREE from 'three';

export const CAR_LAYER = 1;
const R = [20, 92], c = new THREE.Vector3(), f = new THREE.Vector3(), q = new THREE.Vector3(), M = new THREE.Matrix4(), Mi = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), O = new THREE.Vector3();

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
    this.light = this.lights[0]; this.lights[2].shadow.autoUpdate = false;
    scene.add(this.group); this.setDir(dir);
  }
  setDir(d) { this.dir.copy(d).normalize(); M.lookAt(this.dir, O, UP); this.rot = M.clone(); this.inv = M.clone().invert(); this.age = 1e9; }
  set(color, intensity) { for (const l of this.lights) { l.color.copy(color); l.intensity = intensity; } }
  place(i, p) {
    const r = this.radii[i], l = this.lights[i], tx = (2 * r) / l.shadow.mapSize.x;
    c.copy(p).applyMatrix4(this.inv); c.x = Math.round(c.x / tx) * tx; c.y = Math.round(c.y / tx) * tx; c.z = Math.round(c.z / 4) * 4; c.applyMatrix4(this.rot);
    l.target.position.copy(c); l.position.copy(c).addScaledVector(this.dir, 700 + r * 0.5);
    l.target.updateMatrixWorld(); l.updateMatrixWorld();
  }
  update(camera, focus) {
    camera.getWorldDirection(f); const cam = camera.position, D = focus ? cam.distanceTo(focus) : 1e9, zoom = Math.tan((camera.fov * Math.PI) / 360);
    // 0: el coche enfocado si está cerca del encuadre; si no, justo delante de la cámara
    const hero = focus && D < 900 && D * zoom < 80;
    this.place(0, hero ? q.copy(focus).addScaledVector(f, D < 12 ? 9 : 0) : q.copy(cam).addScaledVector(f, 14));
    // 1: con la cámara encima del coche, lo que tiene delante; de lejos, alrededor del coche
    this.place(1, D < 60 || !hero ? q.copy(cam).addScaledVector(f, 66) : q.copy(focus).addScaledVector(f, 25));
    q.copy(cam); f.y *= 0.4; q.addScaledVector(f, Math.min(this.radii[2] * 0.7, hero ? Math.max(D, this.radii[2] * 0.55) : 1e9));
    if (this.last.distanceTo(q) > this.radii[2] * 0.09 || ++this.age > 240) { this.last.copy(q); this.age = 0; this.place(2, q); this.lights[2].shadow.needsUpdate = true; }
  }
}
