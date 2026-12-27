// Suelo de la ciudad (asfalto y tierra sobre la malla de world.js), tierras lejanas y agua del puerto.
import * as THREE from 'three';
import { surfaces } from './surf.js';
import { LAYER } from './geo.js';
import { fbm, sstep } from './plan.js';

// mezcla por vértice: color.r = verde (0..1), color.g = tono, color.b = arena o roca de orilla
export function groundMaterial(world, L, { green }) {
  const g = world.terrainGeo, p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); c[i * 3] = Math.min(1, green(x, z)); c[i * 3 + 1] = fbm(x * 0.02, z * 0.02, 3); c[i * 3 + 2] = L.SEA == null ? 0 : 1 - sstep(L.SEA + 0.6, L.SEA + 2.6, p.getY(i)); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); world.terrain.material = groundMat();
}
export function groundMat() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  m.onBeforeCompile = (sh) => {
    const U = surfaces().u; Object.assign(sh.uniforms, { uSA: U.uSA, uSB: U.uSB });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vWP;').replace('#include <project_vertex>', '#include <project_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray; uniform sampler2DArray uSA, uSB; varying vec3 vWP; vec3 gN;
      float gh(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float gn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `{
        vec2 q = vWP.xz; float gr = smoothstep(0.35, 0.6, vColor.r + (gn(q * 0.09) - 0.5) * 0.5 + (gn(q * 0.6) - 0.5) * 0.15);
        vec4 a = texture(uSA, vec3(q / 5.0, ${LAYER.gravel}.0)), b = texture(uSB, vec3(q / 5.0, ${LAYER.gravel}.0));
        float n = gn(q * 0.05) * 0.5 + gn(q * 0.31) * 0.3 + gn(q * 1.7) * 0.2, patchy = step(0.72, gn(floor(q * vec2(0.09, 0.13)) * 7.3));
        vec3 asf = vec3(0.052, 0.053, 0.056) * (0.7 + 0.6 * n) * (0.6 + 1.2 * a.g) * mix(1.0, 0.72, patchy);
        vec3 grass = mix(vec3(0.075, 0.10, 0.03), vec3(0.17, 0.155, 0.065), n * 0.8 + vColor.g * 0.4) * (0.55 + 0.9 * gn(q * 2.3));
        vec3 orilla = mix(vec3(0.42, 0.34, 0.22), vec3(0.2, 0.17, 0.13), smoothstep(0.45, 0.6, gn(q * 0.12) * 0.6 + gn(q * 0.9) * 0.4)) * (0.7 + 0.8 * a.g);
        diffuseColor.rgb = mix(mix(asf, grass, gr), orilla, smoothstep(0.25, 0.7, vColor.b + (gn(q * 0.4) - 0.5) * 0.4)); gN = normalize(vec3((b.x - 0.5) * 0.6, 1.0, (b.y - 0.5) * -0.6));
      }`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(gN - vec3(0, 1, 0), 0.0)).xyz * 0.7);');
  };
  return m;
}

// tierras de alrededor hasta 7 km: rejilla polar que sigue la función de altura, por fuera de la malla del terreno
export function farLand(scene, world, L, { col = [[0.12, 0.13, 0.055], [0.20, 0.17, 0.09], [0.30, 0.27, 0.21]], R1 = 7200 } = {}) {
  const g = world.terrainGrid, cx = (g.x0 + g.x1) / 2, cz = (g.z0 + g.z1) / 2, hx = (g.x1 - g.x0) / 2 - 12, hz = (g.z1 - g.z0) / 2 - 12, NA = 240, NR = 34, pos = [], cl = [], ix = [];
  for (let j = 0; j <= NR; j++) for (let i = 0; i <= NA; i++) {
    const a = (i / NA) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), r0 = Math.min(hx / Math.max(1e-4, Math.abs(ca)), hz / Math.max(1e-4, Math.abs(sa))), t = Math.pow(j / NR, 1.7), R = r0 + (R1 - r0) * t, x = cx + ca * R, z = cz + sa * R;
    const y = L.G(x, z) - (j ? 0 : 3); pos.push(x, y, z); const n = fbm(x * 0.004, z * 0.004, 4), v = fbm(x * 0.03, z * 0.03, 2), k = n < 0.5 ? [0, 1, n * 2] : [1, 2, (n - 0.5) * 1.2]; for (let q = 0; q < 3; q++) cl.push((col[k[0]][q] * (1 - k[2]) + col[k[1]][q] * k[2]) * (0.7 + 0.6 * v));
    if (i && j) { const w = NA + 1, d = j * w + i; ix.push(d - 1 - w, d - w, d - 1, d - 1, d - w, d); }
  }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); G.setIndex(ix); G.computeVertexNormals();
  if (G.attributes.normal.getY(NA * 5) < 0) { for (let k = 0; k < ix.length; k += 3) [ix[k], ix[k + 1]] = [ix[k + 1], ix[k]]; G.setIndex(ix); G.computeVertexNormals(); }
  const m = new THREE.Mesh(G, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })); m.frustumCulled = false; m.raycast = () => {}; m.userData.noOcclude = true; scene.add(m); return m;
}
