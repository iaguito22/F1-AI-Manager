// Suelo de la ciudad (asfalto y tierra sobre la malla de world.js), tierras lejanas y agua del puerto.
import * as THREE from 'three';
import { surfaces, LIT_F } from './surf.js';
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
  m.userData.suelo = true;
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
export function farLand(scene, world, L, { mat = null, paint = null, col = [[0.12, 0.13, 0.055], [0.20, 0.17, 0.09], [0.30, 0.27, 0.21]], R1 = 7200 } = {}) {
  const g = world.terrainGrid, cx = (g.x0 + g.x1) / 2, cz = (g.z0 + g.z1) / 2, hx = (g.x1 - g.x0) / 2 - 12, hz = (g.z1 - g.z0) / 2 - 12, NA = 240, NR = 34, pos = [], cl = [], ix = [];
  for (let j = 0; j <= NR; j++) for (let i = 0; i <= NA; i++) {
    const a = (i / NA) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), r0 = Math.min(hx / Math.max(1e-4, Math.abs(ca)), hz / Math.max(1e-4, Math.abs(sa))), t = Math.pow(j / NR, 1.7), R = r0 + (R1 - r0) * t, x = cx + ca * R, z = cz + sa * R;
    const y = L.G(x, z) - (j ? 0 : 3); pos.push(x, y, z); const n = fbm(x * 0.004, z * 0.004, 4), v = fbm(x * 0.03, z * 0.03, 2), k = n < 0.5 ? [0, 1, n * 2] : [1, 2, (n - 0.5) * 1.2]; for (let q = 0; q < 3; q++) cl.push((col[k[0]][q] * (1 - k[2]) + col[k[1]][q] * k[2]) * (0.7 + 0.6 * v));
    if (i && j) { const w = NA + 1, d = j * w + i; ix.push(d - 1 - w, d - w, d - 1, d - 1, d - w, d); }
  }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); G.setIndex(ix); G.computeVertexNormals();
  if (G.attributes.normal.getY(NA * 5) < 0) { for (let k = 0; k < ix.length; k += 3) [ix[k], ix[k + 1]] = [ix[k + 1], ix[k]]; G.setIndex(ix); G.computeVertexNormals(); }
  const m = new THREE.Mesh(G, mat || farMat()); m.frustumCulled = false; m.raycast = () => {}; m.userData.noOcclude = true; scene.add(m); return m;
}

// monte visto de lejos: pinar en manchas con copas, matorral seco, bancales y roca donde la pendiente aprieta
function farMat() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  m.userData.suelo = true;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vWP, vWN;').replace('#include <project_vertex>', '#include <project_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWP, vWN; vec2 fG;
      float fh(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float fn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fh(i), fh(i + vec2(1, 0)), f.x), mix(fh(i + vec2(0, 1)), fh(i + vec2(1, 1)), f.x), f.y); }
      // copas redondas repartidas en una rejilla: altura en x, derivada en yz
      vec3 copas(vec2 p){ vec2 c = floor(p); vec3 b = vec3(0.0); for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 k = c + vec2(i, j), o = k + vec2(fh(k), fh(k + 17.3)) * 0.8 + 0.1, d = p - o; float r = 0.55 + 0.35 * fh(k + 5.1), h = 1.0 - dot(d, d) / (r * r); if (h > b.x) b = vec3(h, d / r); } return b; }`)
      .replace('#include <color_fragment>', `{ vec2 q = vWP.xz; float D = length(cameraPosition - vWP), sl = 1.0 - normalize(vWN).y, px = fwidth(q.x) + fwidth(q.y);
        float w = fn(q * 0.0021) * 0.5 + fn(q * 0.0067 + 4.0) * 0.32 + fn(q * 0.021) * 0.18, bosque = smoothstep(0.47, 0.53, w + 0.08 * sl), det = 1.0 - smoothstep(3.0, 14.0, px);
        vec3 k = bosque > 0.01 && det > 0.01 ? copas(q / 9.0) : vec3(0.55, 0.0, 0.0); vec3 pino = vec3(0.036, 0.056, 0.024) * (0.55 + 0.75 * mix(0.55, k.x, det)) * (0.8 + 0.5 * fn(q * 0.013)); 
        float mata = smoothstep(0.5, 0.72, fn(q * 0.11) * 0.6 + fn(q * 0.037) * 0.4); vec3 seco = mix(vec3(0.23, 0.185, 0.095), vec3(0.15, 0.145, 0.07), fn(q * 0.009)); seco = mix(seco, vec3(0.07, 0.085, 0.035), mata * 0.75);
        float ba = smoothstep(0.62, 0.68, fn(q * 0.0031 + 30.0)) * (1.0 - smoothstep(0.1, 0.22, sl)), yb = fract(vWP.y / 7.0); seco = mix(seco, mix(vec3(0.15, 0.16, 0.06), vec3(0.24, 0.19, 0.11), step(0.5, fh(floor(vec2(vWP.y / 7.0, q.x * 0.008))))) * (0.72 + 0.4 * smoothstep(0.0, 0.16, yb)), ba);
        float ro = smoothstep(0.2, 0.34, sl + (fn(q * 0.03) - 0.5) * 0.16); vec3 roca = vec3(0.25, 0.22, 0.18) * (0.65 + 0.6 * fn(vec2(q.x * 0.05 + q.y * 0.05, vWP.y * 0.16)));
        diffuseColor.rgb = mix(mix(seco, pino, bosque), roca, ro * (1.0 - 0.6 * bosque)); fG = bosque * det * (1.0 - ro) * k.yz * step(0.0, k.x); }`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(fG.x, 0.0, fG.y, 0.0)).xyz * 0.8);');
  };
  return m;
}

// Al Noor: arena con rizos de viento, ribera húmeda, césped regado (color.r) y suelo pisado (color.g); la luz sale del mapa de la noche
export function sandMat() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96 });
  m.userData.suelo = true;
  m.onBeforeCompile = (sh) => {
    const U = surfaces().u; for (const k of ['uSA', 'uSB', 'uLit', 'uLitB', 'uLitF', 'uUrbe', 'uTime']) sh.uniforms[k] = U[k];
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vWP, vWN;').replace('#include <project_vertex>', '#include <project_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray; uniform sampler2DArray uSA, uSB; varying vec3 vWP, vWN; vec3 gN, gE; ${LIT_F}
      float gh(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float gn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y); }
      // rizo de arena: cresta afilada, con bifurcaciones; devuelve altura y derivada
      vec2 rizo(vec2 q, float L){ float a = dot(q, vec2(0.83, 0.56)), b = dot(q, vec2(-0.56, 0.83)), p = a * 6.2832 / L + 2.6 * gn(q / (L * 9.0)) * 2.0 + 1.3 * sin(b * 0.9 / L); return vec2(0.5 + 0.5 * sin(p) + 0.16 * sin(2.0 * p), cos(p) + 0.32 * cos(2.0 * p)); }`)
      .replace('#include <color_fragment>', `{
        vec2 q = vWP.xz; vec3 N = normalize(vWN); float D = length(cameraPosition - vWP), px = length(fwidth(q)), n = gn(q * 0.013) * 0.5 + gn(q * 0.07) * 0.3 + gn(q * 0.6) * 0.2, g = gn(q * 23.0);
        float k1 = 1.0 - smoothstep(0.05, 0.16, px), k2 = 1.0 - smoothstep(0.5, 1.6, px), pis = vColor.g;
        vec2 r1 = k1 > 0.005 ? rizo(q, 0.34) : vec2(0.5, 0.0), r2 = k2 > 0.005 ? rizo(q + 7.0, 3.1) : vec2(0.5, 0.0);
        vec3 sand = mix(vec3(0.42, 0.245, 0.118), vec3(0.56, 0.37, 0.205), n) * (0.86 + 0.2 * g) * (1.0 - 0.2 * k1 * (1.0 - r1.x)) * (1.0 - 0.12 * k2 * (1.0 - r2.x));
        vec4 a = texture(uSA, vec3(q / 4.0, ${LAYER.gravel}.0)); vec3 suelo = vec3(0.34, 0.235, 0.15) * (0.55 + 1.3 * a.g) * (0.8 + 0.4 * n);
        vec3 lawn = mix(vec3(0.055, 0.1, 0.022), vec3(0.1, 0.15, 0.04), n) * (0.6 + 0.8 * gn(q * 5.0)) * (0.85 + 0.3 * step(0.5, fract(q.x / 9.0)));
        diffuseColor.rgb = mix(mix(sand, suelo, smoothstep(0.35, 0.65, pis + (gn(q * 0.3) - 0.5) * 0.4)), lawn, smoothstep(0.4, 0.6, vColor.r + (gn(q * 0.5) - 0.5) * 0.25));
        diffuseColor.rgb *= mix(1.0, 0.42, vColor.b); float seco = (1.0 - pis) * (1.0 - vColor.r) * (1.0 - vColor.b); vec2 dn = (r1.y * k1 * 0.24 + r2.y * k2 * 0.17) * seco * vec2(0.83, 0.56); gN = vec3(-dn.x, 0.0, -dn.y);
        vec3 ad; float li = litAt(vWP, 1.0, ad); vec3 M = normalize(N + gN); float luna = max(0.0, dot(M, normalize(vec3(-0.62, 0.42, -0.66)))); gE = diffuseColor.rgb * (ad * (0.75 + 0.5 * dot(M, vec3(0.3, 0.9, 0.2))) + vec3(0.10, 0.125, 0.19) * (0.12 + pow(luna, 1.5) * 1.5)); diffuseColor.rgb *= li;
      }`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(gN, 0.0)).xyz);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gE;');
  };
  return m;
}
