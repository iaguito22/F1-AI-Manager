// Humo, polvo, vapor y agua levantada: nubes blandas con luz.
// El procesador solo escribe cada partícula al nacer (posición, velocidad, vida…); el movimiento entero (rozamiento con el
// aire, caída, viento y remolino) es una fórmula del tiempo que resuelve la tarjeta. Reserva fija en anillo: la más vieja
// deja su hueco, nunca se pide memoria en carrera.
// Se dibujan a media resolución en una pasada aparte (post.soft, ver render/post.js) con la profundidad de la escena: no hay
// cortes contra el suelo ni los coches y llenar la pantalla de spray cuesta la cuarta parte.
import * as THREE from 'three';
import { ATM } from '../render/index.js';

const STRIDE = 20, LIGHTS = 8, TILE = 128, GRID = 4;
// filas del atlas: 0-1 bocanadas de humo, 2 jirones de agua, 3 gotas sueltas
export const PUFF = 0, WISP = 8, DROPS = 12;

// Atlas: R densidad, G y B normal, A grano para deshilachar el borde. Se calcula una vez (unos 60 ms).
function atlas() {
  const S = TILE * GRID, data = new Uint8Array(S * S * 4);
  const R = new Float32Array(65536); { let s = 9176; for (let i = 0; i < R.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; R[i] = s / 4294967296; } }
  const lat = (x, y, o) => R[((x & 63) + (y & 63) * 64 + o * 4099) & 65535];
  const noise = (x, y, o) => { const a = Math.floor(x), b = Math.floor(y); let u = x - a, v = y - b; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (lat(a, b, o) * (1 - u) + lat(a + 1, b, o) * u) * (1 - v) + (lat(a, b + 1, o) * (1 - u) + lat(a + 1, b + 1, o) * u) * v; };
  const fbm = (x, y, o) => noise(x, y, o) * 0.5 + noise(x * 2.03, y * 2.03, o + 1) * 0.25 + noise(x * 4.1, y * 4.1, o + 2) * 0.15 + noise(x * 8.3, y * 8.3, o + 3) * 0.1;
  const H = new Float32Array(TILE * TILE), G = new Float32Array(TILE * TILE);
  for (let k = 0; k < GRID * GRID; k++) {
    H.fill(0);
    let q = k * 131 + 7; const rnd = () => R[(q = (q + 7919) & 65535)];
    const blobs = [];
    if (k < DROPS) for (let i = 0; i < 15; i++) { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 0.3; blobs.push([0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r, 0.09 + rnd() * 0.13]); }
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      const u = x / TILE, v = y / TILE, i = y * TILE + x, dx = u - 0.5, dy = v - 0.5, rr = Math.hypot(dx, dy) * 2;
      // el contorno se retuerce con ruido antes de medir cada bulto: sale una coliflor y no una suma de bolas
      const wx = u + (fbm(u * 5, v * 5, k) - 0.5) * 0.2, wy = v + (fbm(u * 5 + 31, v * 5 + 17, k + 3) - 0.5) * 0.2;
      let h = 0;
      for (const b of blobs) { const d = ((wx - b[0]) ** 2 + (wy - b[1]) ** 2) / (b[2] * b[2]); if (d < 1) h += (1 - d) * (1 - d) * b[2] * 5; }
      const f = fbm(u * 9, v * 9, k + 20);
      if (k >= WISP) h = h * (0.35 + 1.1 * f) + 0.06 * Math.max(0, 1 - rr);
      else h *= 0.65 + 0.7 * f;
      H[i] = h * Math.min(1, Math.max(0, (1 - rr) * 4)); G[i] = f;
    }
    if (k >= DROPS) for (let n = 0; n < 190; n++) {   // gotas: rayitas finas y algún goterón
      const a = rnd() * 6.283, r = Math.pow(rnd(), 0.7) * 0.46, cx = (0.5 + Math.cos(a) * r) * TILE, cy = (0.5 + Math.sin(a) * r) * TILE, z = 0.55 + rnd() ** 4 * 1.5, e = 1.6 + rnd() * 5;
      for (let y = -9; y <= 9; y++) for (let x = -3; x <= 3; x++) { const px = Math.round(cx + x), py = Math.round(cy + y); if (px < 1 || py < 1 || px > TILE - 2 || py > TILE - 2) continue; const d = (x * x + (y * y) / (e * e)) / (z * z); if (d < 1) H[py * TILE + px] = Math.min(1.4, H[py * TILE + px] + (1 - d) * 0.62); }
    }
    const ox = (k % GRID) * TILE, oy = Math.floor(k / GRID) * TILE;
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      const i = y * TILE + x, o = ((oy + y) * S + ox + x) * 4, at = (a, b) => H[Math.min(TILE - 1, Math.max(0, b)) * TILE + Math.min(TILE - 1, Math.max(0, a))];
      const gx = (at(x - 2, y) - at(x + 2, y)) * 3.2, gy = (at(x, y - 2) - at(x, y + 2)) * 3.2, l = Math.hypot(gx, gy, 1);
      data[o] = 255 * (1 - Math.exp(-H[i] * 1.9)); data[o + 1] = 127.5 + 127 * gx / l; data[o + 2] = 127.5 + 127 * gy / l; data[o + 3] = 255 * G[i];
    }
  }
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

const MOVE = `
  float t = uT - iA.w, life = iB.w, a = t / life;
  if ( t < 0.0 || a >= 1.0 ) { gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 ); return; }
  float k = iC.w, f = ( 1.0 - exp( - k * t ) ) / k;                       // recorrido con rozamiento
  vec3 p = iA.xyz + iB.xyz * f + uWind * iE.w * ( t - f ) + vec3( 0.0, iD.w * ( t - f ) / k, 0.0 );`;

export function buildSoft(post, scene, quality) {
  const N = { low: 5000, medium: 9000, high: 16000, ultra: 24000 }[quality] || 16000;
  const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(N * STRIDE), STRIDE).setUsage(THREE.DynamicDrawUsage), A = buf.array;
  for (let i = 0; i < N; i++) { A[i * STRIDE + 3] = -1e6; A[i * STRIDE + 7] = 0.01; A[i * STRIDE + 11] = 1; }
  const g = new THREE.InstancedBufferGeometry(); g.instanceCount = 0;
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  'iA iB iC iD iE'.split(' ').forEach((n, j) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(buf, 4, j * 4)));
  const U = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uAtm: { value: ATM },
    uT: { value: 0 }, uWind: { value: new THREE.Vector3(1.3, 0, 0.7) }, uTex: { value: atlas() }, tZ: { value: null }, uPx: { value: new THREE.Vector2() },
    uSun: { value: new THREE.Vector3() }, uAmb: { value: new THREE.Vector3() }, uGnd: { value: new THREE.Vector3() }, uSunV: { value: new THREE.Vector3() }, uUpV: { value: new THREE.Vector3() },
    uL: { value: Array.from({ length: LIGHTS }, () => new THREE.Vector4()) }, uLC: { value: Array.from({ length: LIGHTS }, () => new THREE.Vector3()) }, uNL: { value: 0 },
    uDens: { value: 1 }, uMaxPx: { value: 1.2 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthTest: false, depthWrite: false, fog: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    // iA origen y hora de nacer · iB velocidad y vida · iC tamaño inicial, final, opacidad, rozamiento
    // iD color y empuje vertical (m/s²) · iE estampa, semilla, estirado, parte del viento que coge
    vertexShader: `uniform float uT, uMaxPx; uniform vec3 uWind; uniform vec4 uAtm[6]; uniform vec4 uL[ ${LIGHTS} ]; uniform vec3 uLC[ ${LIGHTS} ]; uniform int uNL;
      attribute vec4 iA, iB, iC, iD, iE;
      varying vec2 vUv, vRot; varying vec4 vC; varying vec3 vGlow, vAtmT, vAtmC; varying float vAge, vZ, vSize, vFw;
      void main() {
        ${MOVE}
        float seed = iE.y, grow = 1.0 - exp( - 2.6 * a ), size = mix( iC.x, iC.y, grow );
        // remolino: cada bocanada se desvía según dónde nació; crece con el tiempo
        vec3 w = vec3( iA.xz * 0.45, uT * 0.55 + seed * 6.0 );
        p += vec3( sin( w.y * 1.7 + w.z ), 0.45 * sin( w.x + w.y + w.z * 1.3 ), cos( w.x * 1.5 - w.z ) ) * 0.16 * iC.y * grow;
        p.y = max( p.y, iA.y - 0.1 + size * 0.25 * step( iE.z, 0.01 ) );
        vec4 mvPosition = viewMatrix * vec4( p, 1.0 );
        float z = - mvPosition.z;
        // las que pasan rozando o detrás de la cámara se descartan antes del bucle de luces y proyección
        float al = iC.z * smoothstep( 0.0, 0.07, a ) * pow( 1.0 - a, 1.25 ) * smoothstep( 0.25 + size * 0.15, 0.8 + size * 0.75, z );
        if ( z < 0.2 || al < 0.002 ) { gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 ); return; }
        vZ = z; vSize = size;
        vec2 q = position.xy, r;
        if ( iE.z > 0.01 ) {                                                   // gotas estiradas en el sentido en que van
          vec3 v = iB.xyz * exp( - k * t ) + vec3( 0.0, iD.w * f, 0.0 ), vv = mat3( viewMatrix ) * v;
          vec2 d = vv.xy + 1e-4; float sp = length( d ); d /= sp;
          mvPosition.xy += ( vec2( d.y, - d.x ) * q.x + d * q.y * ( 1.0 + min( iE.z * sp, 7.0 ) ) ) * size; r = vec2( d.y, d.x );
        } else {
          float an = seed * 6.2832 + ( fract( seed * 7.13 ) - 0.5 ) * 1.6 * grow * 2.0; r = vec2( cos( an ), sin( an ) );
          mvPosition.xy += vec2( q.x * r.x - q.y * r.y, q.x * r.y + q.y * r.x ) * size;
        }
        vRot = r; vUv = ( vec2( mod( iE.x, 4.0 ), floor( iE.x / 4.0 ) ) + 0.5 + q * 0.485 ) / 4.0;
        vC = vec4( iD.rgb, al ); vAge = a;
        vGlow = vec3( 0.0 );
        for ( int i = 0; i < ${LIGHTS}; i ++ ) { if ( i >= uNL ) break; vec3 e = uL[ i ].xyz - p; float d2 = dot( e, e ); vGlow += uLC[ i ] * exp( - d2 * uL[ i ].w ) / ( 1.3 + d2 ); }
        // dispersión atmosférica y contraluz por vértice (constante en el tamaño de una bocanada)
        vec3 fwW = mvPosition.xyz * mat3( viewMatrix );
        float fL = length( fwW ), fF = uAtm[2].w, fK = fwW.y * fF;
        float fH = exp( - clamp( ( cameraPosition.y - uAtm[3].x ) * fF, -2.0, 30.0 ) ) * ( abs( fK ) > 1e-3 ? ( 1.0 - exp( - clamp( fK, -8.0, 30.0 ) ) ) / fK : 1.0 );
        vAtmT = exp( - ( fL * uAtm[1].w * vec3( 0.55, 0.85, 1.35 ) + fL * fH * uAtm[0].w ) );
        float aC = 0.5 + 0.5 * dot( normalize( vec3( fwW.x, 0.0, fwW.z ) + 1e-5 ), normalize( vec3( uAtm[2].x, 0.0, uAtm[2].z ) + 1e-5 ) );
        vAtmC = mix( uAtm[1].rgb, uAtm[0].rgb, aC * aC * aC ) * ( 1.0 - vAtmT );
        float mu = max( 0.0, dot( fwW / max( fL, 1e-4 ), uAtm[2].xyz ) ), mu2 = mu * mu, mu3 = mu2 * mu, mu6 = mu3 * mu3, mu12 = mu6 * mu6;
        vFw = 0.35 * mu3 + 2.2 * ( mu12 * mu12 );
        gl_Position = projectionMatrix * mvPosition;
      }`,
    fragmentShader: `uniform sampler2D uTex; uniform highp sampler2D tZ; uniform vec2 uPx; uniform vec3 uSun, uAmb, uGnd, uSunV, uUpV; uniform float uDens;
      varying vec2 vUv, vRot; varying vec4 vC; varying vec3 vGlow, vAtmT, vAtmC; varying float vAge, vZ, vSize, vFw;
      void main() {
        float z = texture2D( tZ, gl_FragCoord.xy * uPx ).r, near = ( z - vZ ) / ( 0.12 + vSize * 0.55 );
        if ( near <= -0.35 ) discard;
        vec4 T = texture2D( uTex, vUv );
        float er = vAge * vAge * 0.62, d = T.r * smoothstep( er - 0.12, er + 0.3, T.r * 0.55 + T.a * 0.6 );
        float al = vC.a * d * clamp( near + 0.35, 0.0, 1.0 ) * uDens;
        if ( al < 0.003 ) discard;
        vec2 n = T.gb * 2.0 - 1.0; vec3 N = vec3( n.x * vRot.x - n.y * vRot.y, n.x * vRot.y + n.y * vRot.x, sqrt( max( 0.05, 1.0 - dot( n, n ) ) ) );
        float wrap = clamp( 0.45 + 0.55 * dot( N, uSunV ), 0.0, 1.0 ), up = 0.5 + 0.5 * dot( N, uUpV );
        vec3 lit = uSun * ( wrap * wrap * 0.75 + vFw * ( 1.0 - 0.75 * d ) ) + mix( uGnd, uAmb, up );
        vec3 c = vC.rgb * ( lit + vGlow );
        c = c * vAtmT + vAtmC;
        gl_FragColor = vec4( c * al, al );
      }`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false;
  const S = new THREE.Scene(); S.fog = scene.fog; S.add(mesh); S.matrixWorldAutoUpdate = false;

  // luz trasera vista a través del agua: un resplandor que la niebla abre en vez de taparlo
  const LG = new THREE.InstancedBufferGeometry(); LG.setAttribute('position', g.attributes.position); LG.setIndex([0, 1, 2, 0, 2, 3]); LG.setAttribute('iI', new THREE.InstancedBufferAttribute(new Float32Array(LIGHTS).map((_, i) => i), 1)); LG.instanceCount = 0;
  const lamp = new THREE.Mesh(LG, new THREE.ShaderMaterial({
    uniforms: { uL: U.uL, uLC: U.uLC, tZ: U.tZ, uPx: U.uPx, uWet: { value: 0 } }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `uniform vec4 uL[ ${LIGHTS} ]; uniform vec3 uLC[ ${LIGHTS} ]; attribute float iI; varying vec2 q; varying vec3 vC; varying float vZ;
      void main() { int i = int( iI ); vec4 p = viewMatrix * vec4( uL[ i ].xyz, 1.0 ); vZ = - p.z; q = position.xy; float r = 0.07 + min( 0.8, vZ * 0.006 ); p.xy += q * r; vC = uLC[ i ] * 6.0 * smoothstep( 1.0, 4.0, vZ ); gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform highp sampler2D tZ; uniform vec2 uPx; uniform float uWet; varying vec2 q; varying vec3 vC; varying float vZ;
      void main() { float d = dot( q, q ); if ( d > 1.0 ) discard; float z = texture2D( tZ, gl_FragCoord.xy * uPx ).r; float a = ( 1.0 - d ) * ( 1.0 - d ); gl_FragColor = vec4( vC * a * a * uWet * clamp( ( z - vZ ) * 1.4 + 1.0, 0.0, 1.0 ), 0.0 ); }`,
  }));
  lamp.frustumCulled = false; lamp.renderOrder = 2; S.add(lamp);

  // composición sobre la escena: sube de resolución mirando la profundidad y añade la bruma de agua en la que va metida la cámara
  const TRI = new THREE.BufferGeometry(); TRI.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const CU = { tS: { value: null }, tZ: { value: null }, tD: { value: null }, uProj: post.U.uProj, uRev: post.U.uRev, uTx: { value: new THREE.Vector2() }, uHaze: { value: 0 }, uHC: { value: new THREE.Vector3() }, uOn: { value: 1 } };
  const comp = new THREE.ShaderMaterial({
    uniforms: CU, depthTest: false, depthWrite: false, fog: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
    fragmentShader: `uniform sampler2D tS; uniform highp sampler2D tZ, tD; uniform vec4 uProj; uniform float uRev, uHaze, uOn; uniform vec2 uTx; uniform vec3 uHC; varying vec2 vUv;
      void main() {
        float n = texelFetch( tD, ivec2( gl_FragCoord.xy ), 0 ).r; n = uRev > 0.5 ? n : n * 2.0 - 1.0; float z = min( uProj.w / ( n + uProj.z ), 60000.0 );
        vec4 s = vec4( 0.0 );
        if ( uOn > 0.5 ) { float W = 1e-4; vec2 q = vUv / uTx - 0.5, f = fract( q ), b = ( floor( q ) + 0.5 ) * uTx;
          for ( int i = 0; i < 4; i ++ ) { vec2 o = vec2( float( i & 1 ), float( i >> 1 ) ), k2 = mix( 1.0 - f, f, o ), u = b + o * uTx;
            float k = k2.x * k2.y / ( 0.02 + abs( texture2D( tZ, u ).r - z ) / z ) + 1e-4; s += textureLod( tS, u, 0.0 ) * k; W += k; }
          s /= W; }
        float h = 1.0 - exp( - uHaze * min( z, 260.0 ) );
        s = vec4( s.rgb + uHC * h * ( 1.0 - s.a ), s.a + h * ( 1.0 - s.a ) );   // la bruma envuelve también lo que hay detrás de cada bocanada
        if ( s.a < 0.002 ) discard;
        gl_FragColor = s;
      }`,
  });
  const quad = new THREE.Mesh(TRI, comp); quad.frustumCulled = false;
  const CS = new THREE.Scene(); CS.add(quad); CS.matrixWorldAutoUpdate = false; const OC = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  let rt = null, head = 0, used = 0, from = -1, wrote = 0, lastBorn = -1e6, busy = 0;
  const clear = new THREE.Color(), pc = new THREE.Color();

  const api = {
    N, U, array: A, time: 0, haze: 0, lights: [], get alive() { return busy; },
    // x y z · velocidad · vida, tamaño inicial y final, opacidad, rozamiento, empuje, color lineal, estampa, estirado, viento
    emit(x, y, z, vx, vy, vz, life, s0, s1, al, drag, lift, r, gg, b, tile, stretch = 0, wind = 1) {
      const o = head * STRIDE;
      A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = api.time - Math.random() * api.step;   // repartidas dentro del fotograma: sin ristras
      A[o + 4] = vx; A[o + 5] = vy; A[o + 6] = vz; A[o + 7] = life;
      A[o + 8] = s0; A[o + 9] = s1; A[o + 10] = al; A[o + 11] = drag;
      A[o + 12] = r; A[o + 13] = gg; A[o + 14] = b; A[o + 15] = lift;
      A[o + 16] = tile; A[o + 17] = Math.random(); A[o + 18] = stretch; A[o + 19] = wind;
      if (from < 0) from = head;
      head = (head + 1) % N; wrote++; if (used < N) used++;
      if (api.time + life > lastBorn) lastBorn = api.time + life;
    },
    step: 0,
    update(simDt) {
      api.time += simDt; api.step = simDt; U.uT.value = api.time;
      busy = api.time < lastBorn ? 1 : 0;
      if (!busy && used && from < 0) { used = 0; head = 0; }
    },
    clear() { for (let i = 0; i < used; i++) A[i * STRIDE + 3] = -1e6; if (used) { buf.clearUpdateRanges(); buf.needsUpdate = true; } used = head = 0; from = -1; wrote = 0; lastBorn = -1e6; busy = 0; api.haze = 0; },
    // la llama el posprocesado con la escena ya resuelta en P.col
    draw(P, camera) {
      const on = busy > 0 || P.precarga, hz = api.haze > 1e-5; api.shown = null; if (!on && !hz) return;
      const r = P.r;
      if (from >= 0) {
        if (wrote >= N) buf.clearUpdateRanges();
        else if (from + wrote <= N) buf.addUpdateRange(from * STRIDE, wrote * STRIDE);
        else { buf.addUpdateRange(from * STRIDE, (N - from) * STRIDE); buf.addUpdateRange(0, (from + wrote - N) * STRIDE); }
        buf.needsUpdate = true; from = -1; wrote = 0;
      }
      if (!rt || rt.width !== P.z.width || rt.height !== P.z.height) { rt?.dispose(); rt = new THREE.WebGLRenderTarget(P.z.width, P.z.height, { depthBuffer: false, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); }
      g.instanceCount = P.precarga ? Math.max(1, used) : used;
      U.tZ.value = P.z.texture; U.uPx.value.set(1 / rt.width, 1 / rt.height);
      U.uSunV.value.set(ATM[8], ATM[9], ATM[10]).transformDirection(camera.matrixWorldInverse); U.uUpV.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
      if (on) {
        r.getClearColor(clear); const ca = r.getClearAlpha(); r.setClearColor(pc.setRGB(0, 0, 0), 0);
        r.setRenderTarget(rt); r.clear(true, false, false); r.render(S, camera); r.setClearColor(clear, ca);
      }
      if (on) api.shown = rt.texture; CU.tS.value = rt.texture; CU.tZ.value = P.z.texture; CU.tD.value = P.hdr.depthTexture; CU.uTx.value.set(1 / rt.width, 1 / rt.height); CU.uHaze.value = api.haze; CU.uHC.value.copy(U.uAmb.value).multiplyScalar(0.62); CU.uOn.value = on ? 1 : 0;
      r.setRenderTarget(P.col); r.render(CS, OC);
    },
    setLights(list) { const n = Math.min(LIGHTS, list.length); for (let i = 0; i < n; i++) { const l = list[i]; U.uL.value[i].set(l.x, l.y, l.z, l.k); U.uLC.value[i].set(l.r, l.g, l.b); } U.uNL.value = n; LG.instanceCount = n; lamp.material.uniforms.uWet.value = Math.min(1, ATM[16] * 2); },
  };
  post.soft = api;
  return api;
}
