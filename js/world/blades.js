// Césped de los márgenes: briznas de verdad cerca de la cámara y alrededor del coche enfocado (con teleobjetivo también se
// ven). Se generan por tramos de 8 m según se avanza, siempre las mismas en el mismo sitio, y crecen al entrar en alcance.
import * as THREE from 'three';
import { ROAD } from './road.js';
import { approaches, mountainRoad } from '../nature/byways.js';

const LEN = 8, DENS = { low: 0, medium: 7, high: 13, ultra: 20 };

// mata: varias briznas arqueadas; aB = altura relativa 0..1 (la punta), el desplazamiento sale del sombreador
function tuft(n, mountain) {
  const P = [], B = [], N = [], I = []; let a = 5; const r = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
  for (let k = 0; k < n; k++) {
    const an = r() * 6.283, R = 0.015 + 0.15 * Math.sqrt(r()), x = Math.cos(an) * R, z = Math.sin(an) * R, y = r() * 6.283, w = (0.0045 + 0.004 * r()) * (mountain ? .58 : 1), h = mountain ? .26 + r()*.82 : 0.6 + 0.4 * r(), L = 0.25 + 0.55 * r(), dx = Math.cos(y), dz = Math.sin(y), b = P.length / 3;
    for (const [t, s] of [[0, 1], [0.55, 0.8]]) for (const e of [-1, 1]) { P.push(x - dz * w * s * e + dx * L * t * t * 0.1, h * t, z + dx * w * s * e + dz * L * t * t * 0.1); B.push(t); N.push(dx * 0.4 - dz * e * 0.45, 1, dz * 0.4 + dx * e * 0.45); }
    P.push(x + dx * L * 0.1, h * (1 - 0.25 * L), z + dz * L * 0.1); B.push(1); N.push(dx * 0.4, 1, dz * 0.4); I.push(b, b + 1, b + 2, b + 2, b + 1, b + 3, b + 2, b + 3, b + 4);
  }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 1)); g.setIndex(I); return g;
}

export function buildBlades({ T, scene, world, quality, night, urban, nearest }) {
  const mountain = T.id === 'cascade';
  const D = mountain ? ({ low: 3, medium: 9, high: 18, ultra: 24 }[quality] ?? 18) : DENS[quality] ?? 13;
  if (!D || night || urban || !T.runoff) return { update() {} };
  // El tablero de hormigón corta la vegetación del arcén.
  const deck = T.id === 'cascade' && world.nature?.plan.viaducts[0];
  const { BL, BR, typeL, typeR } = T.runoff, M = BL.length, STEP = T.L / M, R = ROAD[T.id] || ROAD.gp, CH = Math.floor(T.L / LEN), SL = 28, MAX = Math.round(LEN * 11 * D), N = SL * MAX;
  const g = tuft(mountain ? 10 : 7, mountain), aP = new Float32Array(N * 4), aS = new Float32Array(N * 4);
  // En la montaña hay muchos huecos (cruces, muros y puente). Conservar los
  // tramos en CPU y enviar a la GPU únicamente las matas que sí han nacido.
  const counts = mountain ? new Uint16Array(SL) : null;
  let dirtySlot = SL;
  const bP = new THREE.InstancedBufferAttribute(mountain ? new Float32Array(N*4) : aP, 4);
  const bS = new THREE.InstancedBufferAttribute(mountain ? new Float32Array(N*4) : aS, 4); bP.setUsage(THREE.DynamicDrawUsage); bS.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', bP); g.setAttribute('aS', bS); g.instanceCount = 0;
  const U = { uC0: { value: new THREE.Vector4(0, 0, 0, 1) }, uC1: { value: new THREE.Vector4(0, 0, 0, 1) }, uTone: { value: new THREE.Vector3(...R.grass) }, uDust: { value: new THREE.Vector3(...R.dust) }, uH: { value: T.id === 'coast' ? 0.13 : T.id === 'duna' ? 0.16 : 0.085 } };
  const m = new THREE.MeshStandardMaterial({ roughness: 0.62, side: THREE.DoubleSide }); m.defines = { ...m.defines, NO_WET: '', SSS: '0.7' };
  if (mountain) {
    U.uH.value = .235;
    m.defines.SSS = '0.94';
    m.defines.MEADOW = 1;
  }
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aB; attribute vec4 aP, aS; uniform vec4 uC0, uC1; uniform vec3 uTone, uDust; uniform float uH; varying vec3 vG; varying float vW;')
      .replace('#include <beginnormal_vertex>', 'if ( aP.w <= 0.0 ) { gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 ); return; }\nfloat bA = aS.x * 6.2831853, bc = cos( bA ), bs = sin( bA ); mat2 bM = mat2( bc, bs, - bs, bc ); vec3 objectNormal = normalize( normal ); objectNormal.xz = bM * objectNormal.xz;')
      .replace('#include <begin_vertex>', `if ( aP.w <= 0.0 ) { gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 ); return; }   // hueco sin mata (más de la mitad)
        vec2 rP = aP.xz; float rN1 = sfNoise( rP * 0.031 ), rN2 = sfNoise( rP * 0.19 + 5.0 ), rN3 = sfNoise( rP * 1.3 + 9.0 );
        float f = max( 1.0 - smoothstep( 0.62, 1.0, distance( aP.xyz, uC0.xyz ) / uC0.w + 0.12 * ( aS.y - 0.5 ) ), 1.0 - smoothstep( 0.6, 1.0, distance( aP.xyz, uC1.xyz ) / uC1.w + 0.12 * ( aS.y - 0.5 ) ) ) * step( 0.001, aP.w );
        float hh = uH * aP.w * ( 0.65 + 0.7 * rN3 ) * f; vec3 transformed = position; transformed.xz = bM * transformed.xz * ( 0.8 + 0.5 * aS.y ) * step( 0.001, f ); transformed.y *= hh;
        #ifdef MEADOW
          float clump = smoothstep(.19,.7,rN2*.59+rN3*.41);
          transformed.y *= .45+1.19*clump;
          transformed.xz *= (1.23+.46*clump) * (.77+.56*aS.w);
        #endif
        vec2 wd = uAtm[3].zw; float wt = uAtm[4].w; vec2 sway = ( vec2( sin( wt * 2.3 + rP.x * 0.6 + rP.y * 0.35 ), cos( wt * 1.9 + rP.x * 0.4 - rP.y * 0.5 ) ) * 0.35 + 0.35 ) * ( 0.1 + 0.25 * uAtm[4].z ); transformed.xz += sway * hh * aB * aB; transformed += aP.xyz;
        float mow = smoothstep( -0.25, 0.25, sin( aS.z * 1.05 ) ) - 0.5; vG = uTone * ( 1.0 + 0.16 * mow ) * ( 0.72 + 0.3 * rN1 + 0.26 * rN2 ); float dry = smoothstep( 0.5, 0.8, rN1 * 0.6 + rN2 * 0.3 + rN3 * 0.2 );
        #ifdef MEADOW
          vG = uTone * mix(vec3(.58,.68,.39),vec3(1.43,1.31,.72),clump) * (.67+.62*aS.y);
          vG *= mix(.37,1.17,aB);
          dry = .37 * dry + smoothstep(.67,1.,aB)*aS.w*.65;
        #endif
        vG = mix( vG, dot( vG, vec3( 0.3, 0.6, 0.1 ) ) * vec3( 1.75, 1.35, 0.55 ), clamp( dry * 0.55 + 0.75 * step( 0.86, aS.w ), 0.0, 1.0 ) ); vG *= ( 0.8 + 0.45 * aS.w ) * mix( 0.42, 1.5, aB ) * vec3( 1.0, 1.04, 0.9 ); vW = uAtm[4].x; vG *= 1.0 - 0.4 * vW;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vG; varying float vW;').replace('#include <color_fragment>', 'diffuseColor.rgb = clamp( vG, 0.0, 1.0 );').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( roughness, 0.28, vW );')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal ), nonPerturbedNormal = normal;');
  };
  m.customProgramCacheKey = () => 'cesped';
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = false; mesh.name = 'césped'; mesh.userData.dynamic = mesh.userData.noOcclude = true; mesh.matrixAutoUpdate = false; scene.add(mesh);

  const slot = new Array(SL).fill(-1), where = new Map(), P = [0, 0, 0], V = new THREE.Vector3();
  const has = new Uint8Array(CH); for (let c = 0; c < CH; c++) for (let q = 0; q < LEN; q += 2) { const i = Math.floor(((c * LEN + q) % T.L) / STEP) % M; if (typeL[i] === 0 || typeR[i] === 0) has[c] = 1; }
  const fill = (k, c) => {
    let a = (c * 7919 + 13) >>> 0, n = 0, o = k * MAX; const r = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
    for (const side of [1, -1]) {
      const i0 = Math.floor((c * LEN) / STEP) % M, W = (side > 0 ? BL : BR)[i0] - 0.45, w0 = T.hwAt(c * LEN) + (mountain && mountainRoad(c * LEN) ? .64 : 2.4), w1 = Math.min(W, w0 + 9), cnt = Math.min(MAX - n, Math.max(0, Math.round((w1 - w0) * LEN * D * 0.62)));
      for (let j = 0; j < cnt; j++) {
        const s = c * LEN + r() * LEN, i = Math.floor(s / STEP) % M, h = r(), h2 = r(), h3 = r(), q = r() ** 1.25, d = w0 + (w1 - w0) * q; if ((side > 0 ? typeL : typeR)[i] !== 0 || d > (side > 0 ? BL : BR)[i] - 0.4) continue;
        if (mountain && d < T.hwAt(s) + .42) continue;
        if (deck && s >= deck[0] && s <= deck[1]) continue;
        if (mountain && approaches.some(a => a.side === side && s > a.start && Math.abs((s-a.start)**2 * a.curvature-d) < 6.1)) continue;
        const e = d - w0, k2 = Math.min(1, e / 1.3), wall = d > (side > 0 ? BL : BR)[i] - 1.1; if (h3 > (mountain ? .47 : .12) + k2) continue; T.pos(s, side * d, P); const p = (o + n) * 4; n++;
        aP[p] = P[0]; aP[p + 1] = P[1] - 0.025; aP[p + 2] = P[2]; aP[p + 3] = (0.55 + 0.45 * k2) * (0.8 + 0.4 * h) * (wall ? 2.1 : h3 < 0.03 ? 1.9 : 1); aS[p] = h; aS[p + 1] = h2; aS[p + 2] = side * d; aS[p + 3] = r();
      }
    }
    if (mountain) { counts[k] = n; if (k < dirtySlot) dirtySlot = k; return; }
    for (let j = n; j < MAX; j++) aP[(o + j) * 4 + 3] = 0;
    bP.addUpdateRange(o * 4, MAX * 4); bS.addUpdateRange(o * 4, MAX * 4); bP.needsUpdate = bS.needsUpdate = true;
  };
  return { mesh, update(camera, focus, cut) {
    bP.clearUpdateRanges(); bS.clearUpdateRanges();
    const z = Math.tan((camera.fov * Math.PI) / 360) / 0.466, R0 = Math.min(90, 42 / z), F = focus, far = F ? F.distanceTo(camera.position) * z : 1e9, want = [];
    U.uC0.value.set(camera.position.x, camera.position.y, camera.position.z, Math.min(R0, 46)); if (F && far < 60) U.uC1.value.set(F.x, F.y, F.z, 34 * (1 - Math.max(0, far - 35) / 26)); else U.uC1.value.w = 0.001;
    const near = (x, zc, rad) => { const nr = nearest(x, zc, 5); if (nr.i < 0) return; const c0 = Math.round((nr.i * T.ds) / LEN), k = Math.ceil(rad / LEN); for (let j = 0; j <= k; j++) for (const e of j ? [1, -1] : [1]) { const c = (c0 + e * j + CH * 2) % CH; if (has[c] && !want.includes(c)) want.push(c); } };
    mesh.visible = far < 60 || camera.position.y - (world.groundY(camera.position.x, camera.position.z)) < 40; if (!mesh.visible) return;
    if (F && far < 60) near(F.x, F.z, 26); camera.getWorldDirection(V); near(camera.position.x + V.x * 14, camera.position.z + V.z * 14, 40); want.length = Math.min(want.length, SL);
    let left = cut ? SL : 3; const need = new Set(want);
    for (let k = 0; k < SL; k++) if (slot[k] >= 0 && !need.has(slot[k])) { where.delete(slot[k]); slot[k] = -1; if (k < dirtySlot) dirtySlot = k; }
    for (const c of want) { if (where.has(c)) continue; if (left-- <= 0) break; let k = slot.findIndex((q) => q < 0); if (k < 0) break; slot[k] = c; where.set(c, k); fill(k, c); }
    let hiSlot = 0; for (let k = SL - 1; k >= 0; k--) if (slot[k] >= 0) { hiSlot = k + 1; break; }
    if (!mountain) { g.instanceCount = hiSlot * MAX; return; }
    if (dirtySlot >= SL) return;
    let used = 0, upStart = -1;
    for (let k = 0; k < hiSlot; k++) {
      if (slot[k] < 0 || !counts[k]) continue;
      if (k >= dirtySlot) {
        if (upStart < 0) upStart = used;
        const start = k * MAX * 4, end = start + counts[k] * 4;
        bP.array.set(aP.subarray(start, end), 4 * used);
        bS.array.set(aS.subarray(start, end), 4 * used);
      }
      used += counts[k];
    }
    if (upStart >= 0 && used > upStart) for (const b of [bP, bS]) { b.addUpdateRange(4 * upStart, 4 * (used - upStart)); b.needsUpdate = true; }
    g.instanceCount = used;
    dirtySlot = SL;
  } };
}
