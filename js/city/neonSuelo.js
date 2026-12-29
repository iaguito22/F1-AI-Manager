// Bahía Neón: el color de los carteles sobre el suelo. Un mapa en planta (RGB + cota) guarda cuánta luz de neón cae en cada
// sitio; lo leen el asfalto de la pista (world/road.js) y el de la ciudad: tiñe el suelo seco y, mojado, da estelas de color.
import * as THREE from 'three';
import { surfaces, LIT_F } from './surf.js';
import { LAYER } from './geo.js';
import { fbm } from './plan.js';

const vacio = new THREE.DataTexture(new Uint8Array(4), 1, 1); vacio.needsUpdate = true;
export const NEON = { tNeon: { value: vacio }, uNeon: { value: new THREE.Vector4(0, 0, 0, 0) } };
export const NEON_GLSL = /* glsl */`
uniform sampler2D tNeon; uniform vec4 uNeon;
vec3 neonAt( vec3 p, float lod ) { vec4 m = textureLod( tNeon, ( p.xz - uNeon.xy ) * uNeon.zw, lod ); float h = max( 0.0, p.y - ( m.a * 63.75 - 4.0 ) ); return m.rgb * m.rgb * 4.0 * exp( - h / 8.0 ); }
// lo que devuelve un suelo mojado: el cartel que hay hacia donde sale el rayo, a unos seis metros de altura, alargado hacia la cámara
vec3 neonRef( vec3 p, vec3 V, vec3 N, float rough ) {
  vec3 R = reflect( - V, N ); float c = 1.0 - max( 0.0, dot( N, V ) ), f = 0.03 + 0.97 * c * c * c * c * c, y = max( R.y, 0.1 ); vec2 d = R.xz / y; float l = length( d ); if ( l > 9.0 ) d *= 9.0 / l;
  vec3 s = neonAt( p + vec3( d.x, 0.0, d.y ) * 2.6, 1.0 + 3.0 * rough ) * 0.4 + neonAt( p + vec3( d.x, 0.0, d.y ) * 5.5, 1.5 + 3.0 * rough ) * 0.6; return s * f; }
`;
export class NeonMap {
  constructor(box, N) { this.box = box; this.N = N; this.L = new Float32Array(N * N * 3); this.sx = N / (box[2] - box[0]); this.sz = N / (box[3] - box[1]); this.c = new THREE.Color(); }
  /** mancha de color en el suelo; dx, dz: hacia dónde mira el cartel (solo alumbra por delante) */
  add(x, z, r, hex, k, dx = 0, dz = 0) {
    const { N, box, sx, sz, L } = this, c = this.c.set(hex), cx = (x - box[0]) * sx - 0.5, cz = (z - box[1]) * sz - 0.5, rx = r * sx, rz = r * sz;
    for (let j = Math.max(0, Math.ceil(cz - rz)); j <= Math.min(N - 1, cz + rz); j++) for (let i = Math.max(0, Math.ceil(cx - rx)); i <= Math.min(N - 1, cx + rx); i++) { const u = (i - cx) / rx, v = (j - cz) / rz, d = u * u + v * v; if (d >= 1) continue; const q = (1 - d) * (1 - d) * k * (dx || dz ? Math.min(1, Math.max(0, 0.35 + (u * dx + v * dz) * 2)) : 1), o = (j * N + i) * 3; L[o] += c.r * q; L[o + 1] += c.g * q; L[o + 2] += c.b * q; }
  }
  bake(G) {
    const { N, box, sx, sz, L } = this, d = new Uint8Array(N * N * 4), q = 8, M = N / q + 2, H = new Float32Array(M * M); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) H[j * M + i] = G(box[0] + i * q / sx, box[1] + j * q / sz);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, u = i / q, v = j / q, a = u | 0, b = v | 0, f = u - a, g = v - b, m = b * M + a, h = (H[m] * (1 - f) + H[m + 1] * f) * (1 - g) + (H[m + M] * (1 - f) + H[m + M + 1] * f) * g; for (let c = 0; c < 3; c++) d[k * 4 + c] = Math.min(255, 255 * Math.sqrt(L[k * 3 + c] / 4)); d[k * 4 + 3] = Math.max(0, Math.min(255, (h + 4) * 4)); }
    const t = new THREE.DataTexture(d, N, N); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; NEON.tNeon.value = t; NEON.uNeon.value.set(box[0], box[1], 1 / (box[2] - box[0]), 1 / (box[3] - box[1])); this.L = null;
  }
}

/** Suelo de la ciudad: asfalto con parches y charcos que nunca se secan del todo; oscuro(x, z) 0..1: monte sin luz */
export function neonGround(world, L, oscuro) {
  const g = world.terrainGeo, p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); c[i * 3] = oscuro(x, z); c[i * 3 + 1] = fbm(x * 0.02, z * 0.02, 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const m = world.terrain.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }); m.userData.suelo = true;
  m.onBeforeCompile = (sh) => {
    const U = surfaces().u; for (const k of ['uSA', 'uSB', 'uLit', 'uLitB', 'uLitF', 'uUrbe', 'uTime']) sh.uniforms[k] = U[k]; Object.assign(sh.uniforms, NEON);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vWP;').replace('#include <project_vertex>', '#include <project_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray; uniform sampler2DArray uSA, uSB; varying vec3 vWP; vec3 gN, gE; float gR; ${LIT_F} ${NEON_GLSL}
      float gh(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float gn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `{
        vec2 q = vWP.xz; vec4 a = texture(uSA, vec3(q / 5.0, ${LAYER.gravel}.0)), b = texture(uSB, vec3(q / 5.0, ${LAYER.gravel}.0));
        float n = gn(q * 0.05) * 0.5 + gn(q * 0.31) * 0.3 + gn(q * 1.7) * 0.2, parche = step(0.72, gn(floor(q * vec2(0.09, 0.13)) * 7.3)), ch = smoothstep(0.6, 0.66, gn(q * 0.11 + 9.0) * 0.7 + gn(q * 0.4) * 0.3) * (1.0 - vColor.r);
        vec3 asf = vec3(0.05, 0.051, 0.055) * (0.7 + 0.6 * n) * (0.6 + 1.2 * a.g) * mix(1.0, 0.72, parche);
        diffuseColor.rgb = mix(asf, vec3(0.016, 0.022, 0.014) * (0.5 + gn(q * 0.07)), smoothstep(0.3, 0.7, vColor.r)) * (1.0 - 0.45 * ch); gN = vec3((b.x - 0.5) * 0.6, 0.0, (b.y - 0.5) * -0.6) * (1.0 - ch);
        gR = mix(mix(0.62, 0.95, vColor.r), 0.05, ch); vec3 V = normalize(cameraPosition - vWP), ad; float li = litAt(vWP, 1.0, ad);
        gE = diffuseColor.rgb * (ad + neonAt(vWP, 0.0)) + neonRef(vWP, V, normalize(vec3(0.0, 1.0, 0.0) + gN * 0.12), gR) * mix(0.25, 1.0, ch) * (1.0 - vColor.r); diffuseColor.rgb *= li;
      }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(gN, 0.0)).xyz * 0.7);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gE;');
  };
}
