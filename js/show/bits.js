// Lo que salta y rebota: chispas de titanio, piedras, terrones, virutas de goma y hojas.
// Igual que el humo (soft.js): el procesador escribe el lanzamiento y la tarjeta calcula la parábola con sus rebotes.
import * as THREE from 'three';
import { despues } from '../render/temporal.js';

const G = 9.81;
// tiempo hasta el primer bote (se guarda con la partícula: la tarjeta no tiene que resolver la ecuación)
const land = (y, vy, gy, g) => (vy + Math.sqrt(Math.max(0, vy * vy + 2 * g * Math.max(0, y - gy)))) / g;

function ring(N, stride) {
  const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(N * stride), stride).setUsage(THREE.DynamicDrawUsage), A = buf.array;
  let head = 0, used = 0, from = -1, wrote = 0;
  return {
    buf, A, get used() { return used; },
    next() { const o = head * stride; if (from < 0) from = head; head = (head + 1) % N; wrote++; if (used < N) used++; return o; },
    flush() {
      if (from < 0) return;
      if (wrote >= N) buf.clearUpdateRanges(); else if (from + wrote <= N) buf.addUpdateRange(from * stride, wrote * stride);
      else { buf.addUpdateRange(from * stride, (N - from) * stride); buf.addUpdateRange(0, (from + wrote - N) * stride); }
      buf.needsUpdate = true; from = -1; wrote = 0;
    },
    clear() { used = head = 0; from = -1; wrote = 0; },
  };
}

const PATH = `
  // iA origen y hora · iB velocidad y vida · iC suelo, tamaño, primer bote, semilla · iD rozamiento, gravedad, rebote, aleteo
  vec3 pathAt( float t ) {
    float k = iD.x, f = ( 1.0 - exp( - k * t ) ) / k; vec3 p = iA.xyz; p.xz += iB.xz * f;
    float t1 = iC.z, g = iD.y;
    if ( iD.w > 0.0 ) p.y = max( iC.x, iA.y + iB.y * f - g / k * ( t - f ) );
    else if ( t < t1 ) p.y = iA.y + iB.y * t - 0.5 * g * t * t;
    else { float v1 = iD.z * ( g * t1 - iB.y ), t2 = 2.0 * v1 / g, u = t - t1;
      if ( u < t2 ) p.y = iC.x + v1 * u - 0.5 * g * u * u;
      else { float v2 = v1 * iD.z, w = u - t2; p.y = iC.x + max( 0.0, v2 * w - 0.5 * g * w * w ); } }
    return p;
  }`;
const ATTR = 'attribute vec4 iA, iB, iC, iD;';
const names = ['iA', 'iB', 'iC', 'iD', 'iE'];

export function buildBits(scene, quality) {
  const K = { low: 0.35, medium: 0.6, high: 1, ultra: 1.5 }[quality] || 1;
  let time = 0, step = 0;
  const uT = { value: 0 };

  // ------------------------------------------------------------------ chispas: rayas de luz que siguen su trayectoria
  const NS = Math.round(5000 * K), sR = ring(NS, 16), sg = new THREE.InstancedBufferGeometry(); sg.instanceCount = 0;
  sg.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); sg.setIndex([0, 1, 2, 0, 2, 3]);
  for (let j = 0; j < 4; j++) sg.setAttribute(names[j], new THREE.InterleavedBufferAttribute(sR.buf, 4, j * 4));
  const sU = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uT, uPix: { value: new THREE.Vector2(1600, 900) }, uK: { value: 1 } };
  const sparks = new THREE.Mesh(sg, new THREE.ShaderMaterial({
    uniforms: sU, fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `uniform float uT; uniform vec2 uPix; ${ATTR} varying vec2 vQ; varying float vH, vI;
      #include <fog_pars_vertex>
      ${PATH}
      void main() {
        float t = uT - iA.w, a = t / iB.w; vQ = position.xy; vH = 0.0; vI = 0.0;
        if ( t < 0.0 || a >= 1.0 ) { gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 ); return; }
        float s = fract( iC.w * 5.3 ), len = 0.010 + 0.014 * s;
        vec4 A = viewMatrix * vec4( pathAt( max( 0.0, t - len ) ), 1.0 ), B = viewMatrix * vec4( pathAt( t ), 1.0 );
        A.z = min( A.z, -0.06 ); B.z = min( B.z, -0.06 );
        vec4 a4 = projectionMatrix * A, b4 = projectionMatrix * B;
        vec2 d = ( b4.xy / b4.w - a4.xy / a4.w ) * uPix; float l = length( d ); d = l > 1e-3 ? d / l : vec2( 0.0, 1.0 );
        vec4 c = mix( a4, b4, position.y ); vec4 mvPosition = mix( A, B, position.y );
        // nunca más fina que un píxel: de lejos se apaga en vez de parpadear
        float px = iC.y * projectionMatrix[1][1] * uPix.y * 0.5 / c.w, w = max( px, 0.75 );
        c.xy += ( vec2( - d.y, d.x ) * position.x * w + d * ( position.y - 0.5 ) * 2.0 * w ) * 2.0 / uPix * c.w;
        gl_Position = c; vH = 1.0 - a; vI = min( 1.0, px / w * 1.5 ) * ( 0.75 + 0.5 * s ) * ( 0.7 + 0.3 * sin( uT * 90.0 + iC.w * 40.0 ) );
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uK; varying vec2 vQ; varying float vH, vI;
      #include <fog_pars_fragment>
      void main() {
        float w = 1.0 - vQ.x * vQ.x, tail = 0.25 + 0.75 * vQ.y;
        vec3 hot = mix( vec3( 1.0, 0.16, 0.015 ), mix( vec3( 1.0, 0.45, 0.10 ), vec3( 1.0, 0.86, 0.62 ), smoothstep( 0.55, 1.0, vH ) ), smoothstep( 0.0, 0.55, vH ) );
        gl_FragColor = vec4( hot * w * w * tail * vI * uK * ( 2.0 + 30.0 * vH * vH ) * atmT( vFogW ), 0.0 );
      }`,
  }));
  sparks.frustumCulled = false; sparks.renderOrder = 6; scene.add(despues(sparks));
  function spark(x, y, z, vx, vy, vz, life, size, gy) {
    const o = sR.next(), A = sR.A, g = G * 1.15;
    A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = time - Math.random() * step; A[o + 4] = vx; A[o + 5] = vy; A[o + 6] = vz; A[o + 7] = life;
    A[o + 8] = gy; A[o + 9] = size; A[o + 10] = land(y, vy, gy, g); A[o + 11] = Math.random(); A[o + 12] = 0.9; A[o + 13] = g; A[o + 14] = 0.42 + Math.random() * 0.2; A[o + 15] = 0;
  }

  // ------------------------------------------------------------------ piezas sólidas con la luz del juego
  function solid(geo, N, mat, flutter) {
    const R = ring(N, 20), g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const k of ['position', 'normal', 'uv']) if (geo.attributes[k]) g.setAttribute(k, geo.attributes[k]);
    g.instanceCount = 0; for (let j = 0; j < 5; j++) g.setAttribute(names[j], new THREE.InterleavedBufferAttribute(R.buf, 4, j * 4));
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uT = uT;
      sh.vertexShader = `uniform float uT; ${ATTR} attribute vec4 iE; varying vec3 vTint; ${PATH}
        mat3 turn( vec3 e ) { vec3 s = sin( e ), c = cos( e ); return mat3( c.y * c.z, c.y * s.z, - s.y, s.x * s.y * c.z - c.x * s.z, s.x * s.y * s.z + c.x * c.z, s.x * c.y, c.x * s.y * c.z + s.x * s.z, c.x * s.y * s.z - s.x * c.z, c.x * c.y ); }
        mat3 bitR; vec3 bitP; float bitS;
        void bit() { float t = uT - iA.w, a = t / iB.w; bitS = t < 0.0 || a >= 1.0 ? 0.0 : iC.y * ( 1.0 - smoothstep( 0.9, 1.0, a ) ); t = max( t, 0.0 );
          float roll = ( 1.0 - exp( - iD.x * t ) ) / iD.x; ${flutter
    ? 'bitP = pathAt( t ); float air = step( iC.x + 0.02, bitP.y ); bitP.xz += vec2( sin( t * 3.1 + iC.w * 20.0 ), cos( t * 2.3 + iC.w * 31.0 ) ) * iD.w * min( 1.0, t ) * air; bitR = turn( mix( vec3( 1.571, iC.w * 6.0, 0.0 ), vec3( t * 5.0 + iC.w * 9.0, t * 3.0, sin( t * 4.0 + iC.w * 7.0 ) ), air ) );'
    : 'bitP = pathAt( t ); bitR = turn( ( vec3( 9.0, 4.0, 13.0 ) * ( iC.w - 0.4 ) + iC.w * 3.0 ) * roll * 2.4 + iC.w * 40.0 );'}
          vTint = iE.rgb; }
        ` + sh.vertexShader.replace('#include <beginnormal_vertex>', 'bit();\n#include <beginnormal_vertex>\nobjectNormal = bitR * objectNormal;').replace('#include <begin_vertex>', 'vec3 transformed = bitP + bitR * position * bitS;');
      sh.fragmentShader = 'varying vec3 vTint;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vTint;');
    };
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; scene.add(m);
    return {
      R, g, m,
      throw(x, y, z, vx, vy, vz, life, size, gy, drag, bounce, grav, flut, r, gg, b) {
        const o = R.next(), A = R.A;
        A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = time - Math.random() * step; A[o + 4] = vx; A[o + 5] = vy; A[o + 6] = vz; A[o + 7] = life;
        A[o + 8] = gy; A[o + 9] = size; A[o + 10] = land(y, vy, gy, grav); A[o + 11] = Math.random(); A[o + 12] = drag; A[o + 13] = grav; A[o + 14] = bounce; A[o + 15] = flut;
        A[o + 16] = r; A[o + 17] = gg; A[o + 18] = b;
      },
    };
  }
  // piedra: icosaedro abollado
  const rock = new THREE.IcosahedronGeometry(1, 0); { const p = rock.attributes.position, seen = new Map(); let s = 5; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`; if (!seen.has(k)) seen.set(k, 0.65 + rnd() * 0.6); const m = seen.get(k); p.setXYZ(i, p.getX(i) * m, p.getY(i) * m * 0.75, p.getZ(i) * m); } rock.computeVertexNormals(); }
  const stones = solid(rock, Math.round(2400 * K), new THREE.MeshStandardMaterial({ roughness: 0.95 }), false);
  const leafG = new THREE.BufferGeometry(); leafG.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 0.62, -0.1, 0.12, 0, 1, 0, -0.62, -0.1, 0.12, 0, -0.1, -0.05], 3)); leafG.setIndex([0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4]); leafG.computeVertexNormals();
  const leaves = solid(leafG, Math.round(700 * K), new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide }), true);

  return {
    spark, stone: stones.throw, leaf: leaves.throw, sU,
    update(simDt, w, h) {
      time += simDt; step = simDt; uT.value = time; sU.uPix.value.set(w, h);
      sR.flush(); sg.instanceCount = sR.used; sparks.visible = sR.used > 0;
      for (const s of [stones, leaves]) { s.R.flush(); s.g.instanceCount = s.R.used; s.m.visible = s.R.used > 0; }
    },
    clear() { sR.clear(); stones.R.clear(); leaves.R.clear(); },
  };
}
