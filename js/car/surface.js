// Superficies paramétricas en metros. Las UV pueden seguir la pieza o una proyección sobre su gálibo.
import * as THREE from 'three';

export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const mix = (a, b, t) => a + (b - a) * t;
export function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

// Cuadrícula indexada. Las costuras de las UV no deben partir la reflexión del barniz.
export function surface(nu, nv, point, { flip = false, uv, wrapU = false, wrapV = false } = {}) {
  const row = nu + 1, count = row * (nv + 1);
  const pos = new Float32Array(count * 3), tex = new Float32Array(count * 2);
  const index = new Uint16Array(nu * nv * 6);
  for (let j = 0, k = 0, f = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, k++) {
    const u = i / nu, v = j / nv, p = point(u, v, i, j);
    pos.set(p, k * 3);
    tex.set(uv ? uv(p, u, v, i, j) : [u, v], k * 2);
    if (i === nu || j === nv) continue;
    const a = k, b = flip ? k + row : k + 1, c = flip ? k + 1 : k + row, d = k + row + 1;
    index[f++] = a; index[f++] = b; index[f++] = c;
    index[f++] = c; index[f++] = b; index[f++] = d;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(tex, 2));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.computeVertexNormals();
  const normals = geo.attributes.normal, n = new THREE.Vector3();
  function join(a, b) {
    n.set(normals.getX(a) + normals.getX(b), normals.getY(a) + normals.getY(b), normals.getZ(a) + normals.getZ(b)).normalize();
    normals.setXYZ(a, n.x, n.y, n.z);
    normals.setXYZ(b, n.x, n.y, n.z);
  }
  if (wrapU) for (let j = 0; j <= nv; j++) join(j * row, j * row + nu);
  if (wrapV) for (let i = 0; i <= nu; i++) join(i, i + nv * row);
  return geo;
}

// B-spline cúbica uniforme. Prolongar las tangentes fija los dos bordes abiertos en la jaula de control.
// Una misma red de puntos basta para los tres LOD sin eliminar estaciones completas al alejar la cámara.
export function spline(points, t, loop = false) {
  const n = points.length, s = clamp(t) * (loop ? n : n - 1);
  const i = Math.min(Math.floor(s), n - (loop ? 1 : 2)), f = s - i, h = 1 - f;
  const a = points[i - 1] || (loop ? points[n - 1] : null);
  const b = points[i], c = points[(i + 1) % n], d = points[i + 2] || (loop ? points[(i + 2) % n] : null);
  const wa = h ** 3 / 6, wb = (4 - 6 * f * f + 3 * f ** 3) / 6;
  const wd = f ** 3 / 6, wc = 1 - wa - wb - wd;
  const out = [];
  for (let k = 0; k < b.length; k++) out.push(wa * (a ? a[k] : 2 * b[k] - c[k]) + wb * b[k] +
    wc * c[k] + wd * (d ? d[k] : 2 * c[k] - b[k]));
  return out;
}

export function skin(rows, nu, nv, options = {}) {
  const columns = Array.from({ length: nu + 1 }, (_, i) => rows.map(r => spline(r, i / nu, options.wrapU)));
  return surface(nu, nv, (u, v, i) => spline(columns[i], v, options.wrapV), options);
}
