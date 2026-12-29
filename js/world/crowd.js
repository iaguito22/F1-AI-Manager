// Público: cada persona es un recorte con volumen (color, normal y máscara de ropa hechos en Blender: tools/render/crowdSprites.py)
// que mira a su sitio, recibe el sol, la sombra del tejado y la bruma, y se mueve un poco. Una llamada de dibujo por grupo.
//   addCrowd(scene, [{ p: [x, y, z], yaw, sit }], { colors })      p: donde pisa · yaw: hacia dónde mira (0 = +z)
import * as THREE from 'three';
import '../render/chunks.js';
import { TEAMS } from '../teams.js';

const BASE = new URL('../../assets/crowd/', import.meta.url).href, SIT = 7, COLS = 16; let mat = null;
const NEUTRAL = [0xe8e6e0, 0xe8e6e0, 0x17181b, 0x17181b, 0x23304a, 0x5b5f66, 0x9aa0a6, 0x7a1f22, 0xc7b79a, 0x3d4a35, 0x9fb9cf, 0xd8a13a, 0x6d2f45, 0x2e6f8a];
const PANTS = [0x1d2433, 0x2c3a52, 0x15161a, 0x8d7f66, 0x3f4247, 0x5b6b80];

function material() {
  if (mat) return mat;
  const L = new THREE.TextureLoader(), map = L.load(BASE + 'publico.webp'), nm = L.load(BASE + 'publico_n.webp'); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = nm.anisotropy = 4;
  mat = new THREE.MeshStandardMaterial({ map, roughness: 0.85, alphaTest: 0.5, side: THREE.DoubleSide });
  mat.defines = { ...mat.defines, NO_WET: '' };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.tNm = { value: nm };
    sh.vertexShader = `attribute vec4 aP, aK; attribute vec3 aC, aD; varying vec3 vC, vD, vR3, vU3, vF3; varying float vFl;\n` + sh.vertexShader
      .replace('#include <uv_vertex>', `vec3 cTo = cameraPosition - aP.xyz; float cL = length( cTo.xz ); vec3 cF = vec3( cTo.x, 0.0, cTo.z ) / max( cL, 0.01 ), cR = vec3( cF.z, 0.0, - cF.x );
        float cA = atan( cF.x, cF.z ) - aP.w; cA = atan( sin( cA ), cos( cA ) ); float row = abs( cA ) < 0.38 ? 0.0 : cA > 0.0 ? 2.0 : 1.0;   // de frente o girada
        vMapUv = vec2( ( aK.x + uv.x * 0.98 + 0.01 ) / ${COLS}.0, 1.0 - ( row + 1.0 - uv.y * 0.985 - 0.005 ) / 3.0 ); vC = aC; vD = aD; vFl = aK.y;
        { float pq = fract( aK.y * 17.3 ), w = aK.w * smoothstep( 0.0, 0.12, uAtm[4].x - pq * 0.25 ); if ( pq < 0.62 ) { vec3 pc = pq < 0.2 ? vec3( 0.75, 0.55, 0.05 ) : pq < 0.34 ? vec3( 0.06, 0.2, 0.55 ) : pq < 0.44 ? vec3( 0.5, 0.05, 0.05 ) : vec3( 0.62, 0.66, 0.68 ); vC = mix( vC, pc, w ); vD = mix( vD, pc * 0.7, w * step( pq, 0.4 ) ); } }   // chubasqueros`)
      .replace('#include <beginnormal_vertex>', `float cE = clamp( cTo.y / max( cL, 0.1 ), -0.4, 1.2 ); vec3 cU = normalize( vec3( 0.0, 1.0, 0.0 ) - cF * cE * 0.4 ); vec3 objectNormal = normalize( cF + vec3( 0.0, cE * 0.4, 0.0 ) );`)
      .replace('#include <begin_vertex>', `float cT = uAtm[4].w * ( 0.8 + aK.y ) + aK.y * 40.0, cJ = step( 6.5, aK.x ) * step( 0.6, aK.y );
        vec3 transformed = aP.xyz + ( cR * ( ( uv.x - 0.5 ) * 1.4 + sin( cT ) * 0.025 * uv.y ) + cU * ( uv.y * 2.1 - 0.04 + cJ * 0.07 * abs( sin( cT * 2.6 ) ) ) ) * aK.z;
        vR3 = mat3( viewMatrix ) * cR; vU3 = mat3( viewMatrix ) * cU; vF3 = mat3( viewMatrix ) * cF;`);
    sh.fragmentShader = `uniform sampler2D tNm; varying vec3 vC, vD, vR3, vU3, vF3; varying float vFl;\n` + sh.fragmentShader
      .replace('#include <map_fragment>', `vec4 cT = texture2D( map, vMapUv ), cN = texture2D( tNm, vMapUv ); vec2 cW = fwidth( vMapUv ) * vec2( 2048.0, 576.0 ); cT.a *= 1.0 + max( 0.0, log2( max( cW.x, cW.y ) ) ) * 0.3;
        vec3 cB = cT.rgb; float cM = cN.b; cB = cM > 0.83 ? cB / 0.72 * vC : cM > 0.5 ? cB / 0.72 * mix( vC, vec3( 0.75 ), step( 0.5, vFl ) ) : cM > 0.17 ? cB / 0.5 * vD : cB; diffuseColor *= vec4( cB, cT.a );`)
      .replace('#include <normal_fragment_begin>', `float faceDirection = 1.0; vec2 cQ = cN.xy * 2.0 - 1.0; vec3 normal = normalize( vR3 * cQ.x + vU3 * cQ.y + vF3 * sqrt( max( 0.05, 1.0 - dot( cQ, cQ ) ) ) ); vec3 nonPerturbedNormal = normal;`);
  };
  return mat;
}

const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };

export function addCrowd(scene, items, { seed = 1, fans = 0.45, colors = null } = {}) {
  if (!items.length) return null;
  const n = items.length, aP = new Float32Array(n * 4), aK = new Float32Array(n * 4), aC = new Float32Array(n * 3), aD = new Float32Array(n * 3), c = new THREE.Color(), box = new THREE.Box3(), v = new THREE.Vector3();
  let a = seed * 9973 + 7; const r = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
  const cl = (x, z) => { const h = Math.sin(Math.floor(x / 9) * 12.9 + Math.floor(z / 9) * 78.2 + seed) * 43758.5; return h - Math.floor(h); };   // peñas: en cada zona manda un equipo
  items.forEach((it, i) => {
    const [x, y, z] = it.p; aP.set([x, y, z, it.yaw || 0], i * 4); box.expandByPoint(v.set(x, y, z));
    aK.set([it.cell ?? (it.sit ? Math.floor(r() * SIT) : SIT + Math.floor(r() * (COLS - SIT))), r(), 0.93 + r() * 0.13, it.out ? 1 : 0], i * 4);
    const team = TEAMS[Math.floor(cl(x, z) * TEAMS.length)], own = it.color ?? (colors ? colors[Math.floor(r() * colors.length)] : r() < fans ? (r() < 0.75 ? team.c1 : team.c2) : NEUTRAL[Math.floor(r() * NEUTRAL.length)]);
    c.set(own); const k = 0.66 + r() * 0.2, w = 0.14 + r() * 0.2, gr = (c.r * 0.3 + c.g * 0.6 + c.b * 0.1) * w + 0.012; aC.set([(c.r * (1 - w) + gr) * k, (c.g * (1 - w) + gr) * k, (c.b * (1 - w) + gr) * k], i * 3);   // tela lavada: ningún color de camiseta es puro
    c.set(PANTS[Math.floor(r() * PANTS.length)]); aD.set([c.r, c.g, c.b], i * 3);
  });
  const g = quad(); g.instanceCount = n;
  for (const [k, arr, s] of [['aP', aP, 4], ['aK', aK, 4], ['aC', aC, 3], ['aD', aD, 3]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(arr, s));
  g.boundingSphere = box.expandByScalar(2.2).getBoundingSphere(new THREE.Sphere()); g.boundingBox = box;
  const m = new THREE.Mesh(g, material()); m.receiveShadow = true; m.userData.noOcclude = true; m.matrixAutoUpdate = false; m.name = 'publico'; scene.add(m); return m;
}

/** Banderas que ondean: items { p, yaw, w, h, c1, c2, pole } (p: pie del mástil). */
let flagMat = null, poleMat = null, poleGeo = null;
export function addFlags(scene, items) {
  if (!items.length) return;
  const g = new THREE.InstancedBufferGeometry(), pl = new THREE.PlaneGeometry(1, 1, 10, 3); pl.translate(0.5, -0.5, 0); for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, pl.attributes[k]); g.setIndex(pl.index); g.instanceCount = items.length;
  if (!poleGeo) poleGeo = new THREE.CylinderGeometry(0.02, 0.03, 1, 5).translate(0, 0.5, 0);
  if (!poleMat) poleMat = new THREE.MeshStandardMaterial({ color: 0xb9bdc1, metalness: 0.6, roughness: 0.4 });
  if (!flagMat) {
    flagMat = new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide }); flagMat.defines = { ...flagMat.defines, SSS: '1.0', NO_WET: '' };
    flagMat.onBeforeCompile = (sh) => {
      sh.vertexShader = 'attribute vec4 aA, aB; attribute vec3 aC1, aC2; varying vec3 vC1, vC2; varying vec2 vQ;\n' + sh.vertexShader
        .replace('#include <beginnormal_vertex>', `float fT = uAtm[4].w * ( 3.4 + aB.w ) + aB.w * 50.0, fA = aA.w + 0.25 * sin( fT * 0.21 ), fx = position.x, fP = fx * 5.2 - fT + position.y * 0.9; vec3 fD = vec3( cos( fA ), 0.0, - sin( fA ) ), fN = vec3( - fD.z, 0.0, fD.x ); vQ = vec2( fx, - position.y ); vC1 = aC1; vC2 = aC2;
        vec3 objectNormal = normalize( fN - fD * cos( fP ) * 0.85 * smoothstep( 0.0, 0.35, fx ) );`)
        .replace('#include <begin_vertex>', `vec3 transformed = aA.xyz + vec3( 0.0, aB.z, 0.0 ) + fD * fx * aB.x * 0.94 + fN * sin( fP ) * 0.13 * aB.x * smoothstep( 0.0, 0.5, fx ) + vec3( 0.0, position.y * aB.y - 0.12 * aB.x * fx * fx, 0.0 );`);
      sh.fragmentShader = 'varying vec3 vC1, vC2; varying vec2 vQ;\n' + sh.fragmentShader.replace('#include <color_fragment>', `diffuseColor.rgb *= mix( vC1, vC2, smoothstep( 0.62, 0.64, vQ.y ) + smoothstep( 0.02, 0.0, abs( vQ.y - 0.3 ) - 0.05 ) ) * 0.85;`);
    };
    flagMat.customProgramCacheKey = () => 'crowd-flags';
  }
  const A = [], B = [], C1 = [], C2 = [], c = new THREE.Color(), box = new THREE.Box3(), v = new THREE.Vector3(), pm = new THREE.Matrix4(), poles = new THREE.InstancedMesh(poleGeo, poleMat, items.length);
  items.forEach((f, i) => { A.push(...f.p, f.yaw || 0); B.push(f.w, f.h, f.pole, (i * 0.618) % 1); c.set(f.c1); C1.push(c.r, c.g, c.b); c.set(f.c2); C2.push(c.r, c.g, c.b); box.expandByPoint(v.set(...f.p)); poles.setMatrixAt(i, pm.makeScale(f.pole > 4 ? 2 : 1, f.pole, f.pole > 4 ? 2 : 1).setPosition(...f.p)); });
  g.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(B), 4)); g.setAttribute('aC1', new THREE.InstancedBufferAttribute(new Float32Array(C1), 3)); g.setAttribute('aC2', new THREE.InstancedBufferAttribute(new Float32Array(C2), 3));
  g.boundingSphere = box.expandByScalar(9).getBoundingSphere(new THREE.Sphere()); g.boundingBox = box;
  const f = new THREE.Mesh(g, flagMat); f.receiveShadow = true; poles.castShadow = true; for (const o of [f, poles]) { o.userData.noOcclude = true; scene.add(o); } poles.computeBoundingSphere();
}

/** Paraguas: solo existen cuando llueve (crecen con la lluvia). items = [{ p: [x, y, z] }], donde pisa quien lo lleva. */
export const UMBRELLAS = [];
let umbMat = null, umbGeo = null;
export function addUmbrellas(scene, items, { seed = 1 } = {}) {
  if (!items.length) return null;
  if (!umbGeo) {
    const P = [], N = [], C = [], I = [], n = 8, prof = [[0, 0.3], [0.24, 0.26], [0.42, 0.15], [0.54, 0]];
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const q = P.length / 3, a = (i / n) * 6.28319, b = ((i + 1) / n) * 6.28319; for (const [t, k] of [[a, j], [b, j], [b, j + 1], [a, j + 1]]) { const [R, h] = prof[k]; P.push(Math.cos(t) * R, h, Math.sin(t) * R); const m = (a + b) / 2, v = new THREE.Vector3(Math.cos(m) * 0.6, 1, Math.sin(m) * 0.6).normalize(); N.push(v.x, v.y, v.z); C.push(i % 2); } I.push(q, q + 2, q + 1, q, q + 3, q + 2); }
    { const q = P.length / 3; for (const [x, z] of [[-0.012, 0], [0.012, 0], [0, -0.012], [0, 0.012]]) for (const y of [-0.75, 0.32]) { P.push(x, y, z); N.push(0, 0, 1); C.push(2); } I.push(q, q + 2, q + 1, q + 1, q + 2, q + 3, q + 4, q + 6, q + 5, q + 5, q + 6, q + 7); }
    umbGeo = new THREE.BufferGeometry(); umbGeo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); umbGeo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); umbGeo.setAttribute('aC2', new THREE.Float32BufferAttribute(C, 1)); umbGeo.setIndex(I);
    umbMat = new THREE.MeshStandardMaterial({ roughness: 0.45, side: THREE.DoubleSide }); umbMat.defines = { ...umbMat.defines, SSS: '0.5' };
    umbMat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aC2; varying float vC2;').replace('#include <begin_vertex>', 'vC2 = aC2; vec3 transformed = position * smoothstep( 0.03, 0.18, uAtm[4].z + 0.4 * uAtm[4].x * step( 0.02, uAtm[4].z ) );');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vC2;').replace('#include <color_fragment>', '#include <color_fragment>\nif ( vC2 > 1.5 ) diffuseColor.rgb = vec3( 0.05 ); else if ( vC2 > 0.5 ) diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.75 ), step( 0.25, fract( dot( vColor.rgb, vec3( 71.0, 37.0, 53.0 ) ) ) ) );'); };
    umbMat.customProgramCacheKey = () => 'paraguas';
  }
  let a = seed * 977 + 3; const r = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }, im = new THREE.InstancedMesh(umbGeo, umbMat, items.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color(), pal = [0x15171a, 0x15171a, 0x1d3557, 0x8c1f24, 0x1f5c42, 0xc28a12, 0x6a2c70, 0x1b7a8c, 0xb7bbbd];
  items.forEach((it, i) => { q.setFromEuler(e.set((r() - 0.5) * 0.3, r() * 6.28, (r() - 0.5) * 0.3)); const k = 0.95 + r() * 0.25; im.setMatrixAt(i, m.compose(new THREE.Vector3(it.p[0], it.p[1] + (it.sit ? 1.45 : 1.95) + r() * 0.12, it.p[2]), q, new THREE.Vector3(k, k, k))); im.setColorAt(i, c.set(pal[Math.floor(r() * pal.length)])); });
  im.castShadow = false; im.receiveShadow = true; im.userData.noOcclude = true; im.name = 'paraguas'; im.matrixAutoUpdate = false; im.visible = false; UMBRELLAS.push(im); scene.add(im); return im;
}
