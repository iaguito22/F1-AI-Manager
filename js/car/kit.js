// Construcción de piezas. Solo se conserva una malla por conjunto rígido.
// La textura de equipo y los acabados por vértice permiten mezclar metal, pintura y carbono en la misma llamada.
import * as THREE from 'three';
import { clamp, surface } from './surface.js';

export const TAU = Math.PI * 2;
export const v3 = p => new THREE.Vector3(...p);
export const vec = (a, b) => v3(b).sub(v3(a));
export const finish = {
  // rugosidad, metal, barniz, trama
  paint: [0.26, 0.26, 0.82, 0], satin: [0.39, 0.3, 0.34, 0], carbon: [0.39, 0.29, 0.31, 1],
  gloss: [0.28, 0.36, 0.49, 1], rubber: [0.84, 0, 0, 0], cloth: [0.81, 0, 0, 0.24],
  metal: [0.32, 0.8, 0.08, 0], chrome: [0.16, 0.94, 0.3, 0], glass: [0.11, 0.72, 0.86, 0],
  void: [0.99, 0, 0, 0], bare: [0.62, 0.08, 0.03, 0],
};
export const CF = 0x262930, DARK = 0x111217, BLACK = 0x08090c, STEEL = 0x919ca5, TI = 0xc3ac84;
const whiteUV = [2000 / 2048, 16 / 1024];

export class Batch {
  constructor(paint = finish.paint) {
    this.paint = paint;
    this.parts = [];
    this.vertices = this.indices = 0;
  }
  add(geo, color = CF, kind = 'carbon', mapped = false, ao = null) {
    this.parts.push({ geo, rgb: new THREE.Color(color), mat: kind === 'paint' ? this.paint : finish[kind] ?? kind, mapped, ao });
    this.vertices += geo.attributes.position.count;
    this.indices += geo.index ? geo.index.count : geo.attributes.position.count;
    return geo;
  }
  bake() {
    const n = this.vertices, geo = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3), normal = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    const color = new Uint16Array(n * 3), props = new Uint8Array(n * 4);
    const index = n < 65536 ? new Uint16Array(this.indices) : new Uint32Array(this.indices);
    let offset = 0, ix = 0;
    for (const { geo: piece, rgb, mat, mapped, ao } of this.parts) {
      const { position: p, normal: normals, uv: coords } = piece.attributes;
      pos.set(p.array, offset * 3);
      normal.set(normals.array, offset * 3);
      if (mapped) uv.set(coords.array, offset * 2);
      const packed = mat.map(x => Math.round(x * 255));
      for (let i = 0; i < p.count; i++) {
        const j = offset + i;
        if (!mapped) { uv[j * 2] = whiteUV[0]; uv[j * 2 + 1] = whiteUV[1]; }
        const k = 65535 * (ao ? clamp(ao(p.getX(i), p.getY(i), p.getZ(i), i)) : 1);
        color[j * 3] = rgb.r * k;
        color[j * 3 + 1] = rgb.g * k;
        color[j * 3 + 2] = rgb.b * k;
        props.set(packed, j * 4);
      }
      const ix0 = piece.index;
      if (ix0) for (let i = 0; i < ix0.count; i++) index[ix++] = offset + ix0.array[i];
      else for (let i = 0; i < p.count; i++) index[ix++] = offset + i;
      offset += p.count;
    }
    this.parts.length = 0;
    this.vertices = this.indices = 0;
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(color, 3, true));
    geo.setAttribute('finish', new THREE.BufferAttribute(props, 4, true));
    geo.computeBoundingSphere();
    return geo;
  }
}

export function mesh(parent, geo, material, cast = true, receive = true) {
  const part = new THREE.Mesh(geo, material);
  part.castShadow = cast;
  part.receiveShadow = receive;
  parent.add(part);
  return part;
}
export function group(parent, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

// Con radio distinto de cero se redondean los 12 cantos conservando las dimensiones exteriores.
export function box(w, h, d, radius = 0, steps = 1) {
  if (!radius) return new THREE.BoxGeometry(w, h, d);
  const r = Math.min(radius, w * 0.499, h * 0.499, d * 0.499), div = 2 * steps + 1;
  const g = new THREE.BoxGeometry(1, 1, 1, div, div, div);
  const p = g.attributes.position, n = g.attributes.normal;
  const v = new THREE.Vector3(), a = new THREE.Vector3();
  const edge = 0.5 / div;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    a.set(Math.sign(v.x) * (w / 2 - r), Math.sign(v.y) * (h / 2 - r), Math.sign(v.z) * (d / 2 - r));
    for (const c of ['x', 'y', 'z']) v[c] = Math.sign(v[c]) * Math.max(Math.abs(v[c]) - edge, 0);
    v.normalize();
    n.setXYZ(i, v.x, v.y, v.z);
    a.addScaledVector(v, r);
    p.setXYZ(i, a.x, a.y, a.z);
  }
  return g;
}

export function ball(rx, ry, rz, n = 12, m = 8) {
  return new THREE.SphereGeometry(1, n, m).scale(rx, ry, rz);
}

const axisY = new THREE.Vector3(0, 1, 0);
export function link(g, a, b) {
  const dir = vec(a, b), center = v3(a).lerp(v3(b), 0.5);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(axisY, dir.normalize()));
  return g.translate(center.x, center.y, center.z);
}
export function rod(a, b, r = 0.012, n = 8, endR = r, open = false) {
  return link(new THREE.CylinderGeometry(endR, r, vec(a, b).length(), n, 1, open), a, b);
}

// Varilla o brazo de suspensión de sección lenticular con la cuerda alineada con el flujo.
export function arm(a, b, height, chord, n = 8) {
  const dir = vec(a, b).normalize();
  const up = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 0, 1), dir).normalize();
  const along = new THREE.Vector3().crossVectors(dir, up);
  return surface(n, 1, (u, v) => v3(a).lerp(v3(b), v)
    .addScaledVector(up, height * Math.cos(u * TAU))
    .addScaledVector(along, chord * Math.sin(u * TAU)).toArray(), { wrapU: true });
}

export function tube(path, radius, lengthSteps = 16, around = 8, closed = false) {
  const curve = new THREE.CatmullRomCurve3(path.map(v3), closed);
  return new THREE.TubeGeometry(curve, lengthSteps, radius, around, closed);
}

// Placa en el plano XY, centrada en z. Girar ±90° en Y da las derivas verticales.
export function plate(points, depth, bevel = 0) {
  const outline = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(outline, { depth, steps: 1, bevelEnabled: bevel > 0,
    bevelSegments: 1, bevelThickness: bevel, bevelSize: bevel });
  return g.translate(0, 0, -depth / 2);
}

export function remap(geo, project) {
  const { position, uv } = geo.attributes;
  for (let i = 0; i < position.count; i++) uv.setXY(i, ...project(position.getX(i), position.getY(i), position.getZ(i), i));
  return geo;
}
