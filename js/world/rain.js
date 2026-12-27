// Lluvia: gotas en tres capas de profundidad (cada una es la estela que deja durante la exposición, así que se inclinan y se
// alargan con la velocidad de la cámara), cortinas que cruzan a lo lejos con el viento y salpicaduras en el asfalto y los coches.
import * as THREE from 'three';
import { FLOODS, FLOOD_GLSL } from '../render/floods.js';
import { ATM } from '../render/chunks.js';

const FOG = () => THREE.UniformsUtils.clone(THREE.UniformsLib.fog);
const share = (u) => { u.uAtm = { value: ATM }; return u; };   // (el clonado copia el array: se vuelve a compartir)
const HEAD = `uniform vec4 uAtm[6];\n${FLOOD_GLSL}`;

// ---------------------------------------------------------------- gotas
const LAYERS = [
  // caja (m)      gotas          ancho (m)  opacidad   desvanece cerca y lejos
  { box: [16, 12], n: [3200, 1200], w: 0.0019, op: 0.6, near: [0.5, 1.4], far: [5.5, 8] },
  { box: [52, 30], n: [17000, 5000], w: 0.0055, op: 0.8, near: [4, 8], far: [18, 26] },
  { box: [150, 60], n: [22000, 6000], w: 0.02, op: 0.5, near: [16, 26], far: [50, 74] },
];
function drops(L, U, hi) {
  const n = L.n[hi ? 0 : 1], g = new THREE.InstancedBufferGeometry(), a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) a.set([Math.random() * L.box[0], Math.random() * L.box[1], Math.random() * L.box[0], Math.random()], i * 4);
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aP', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({
    uniforms: { ...U, ...FLOODS, uBox: { value: new THREE.Vector3(L.box[0], L.box[1], L.box[0]) }, uW: { value: L.w }, uOp: { value: L.op }, uFade: { value: new THREE.Vector4(...L.near, ...L.far) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `${HEAD}
      uniform float uT, uAmt, uW, uOp, uPx, uExpo; uniform vec3 uBox, uCam, uCamV, uWind, uAmb; uniform vec4 uFade; attribute vec4 aP; varying vec2 vU; varying vec4 vC;
      void main() {
        float r = aP.w, sp = 7.0 + 3.5 * r; vec3 vel = vec3( uWind.x, - sp, uWind.z ); vec3 gust = 0.9 * vec3( sin( uT * 0.7 + aP.y * 0.2 + r * 2.0 ), 0.0, cos( uT * 0.9 + aP.x * 0.13 ) );
        vec3 p = aP.xyz + vec3( uWind.x * uT, - sp * uT, uWind.z * uT ); p = mod( p - uCam + 0.5 * uBox, uBox ) - 0.5 * uBox;   // respecto a la cámara
        vec3 st = ( vel + gust - uCamV ) * uExpo * ( 0.7 + 0.6 * r );                      // lo que se mueve mientras el obturador está abierto
        vec3 a = ( viewMatrix * vec4( p, 0.0 ) ).xyz, b = ( viewMatrix * vec4( p + st, 0.0 ) ).xyz; a.z = min( a.z, -0.12 ); b.z = min( b.z, -0.12 );
        vec3 q = mix( a, b, position.y ); vec2 d = b.xy / - b.z - a.xy / - a.z; float dl = length( d ); vec2 nrm = dl > 1e-5 ? vec2( - d.y, d.x ) / dl : vec2( 1.0, 0.0 );
        float w = uW * ( 0.6 + 0.8 * r * r ), px = - q.z * uPx, ww = max( w, px * 0.75 ); q.xy += nrm * position.x * ww;
        float D = - 0.5 * ( a.z + b.z ), L = length( st ), zm = max( 1.0, projectionMatrix[1][1] / 2.3 ), k = step( fract( r * 97.31 ), uAmt );
        float al = uOp * k * ( w / ww ) * smoothstep( uFade.x * zm, uFade.y * zm, D ) * ( 1.0 - smoothstep( uFade.z, uFade.w, D ) ) * clamp( 0.34 / max( 0.1, L ), 0.3, 1.0 );   // más larga, más tenue
        vec3 W = uCam + p; float up = W.y; vec3 col = uAmb * ( 0.8 + 0.7 * r );
        if ( uAtm[5].x > 0.5 ) { col += floodRain( W, normalize( p ) ) * 0.55 * mix( 0.3, 1.0, smoothstep( -0.62, -0.18, - viewMatrix[1][2] ) ); }
        vC = vec4( col * al, al * 0.75 ); vU = position.xy; if ( al < 0.004 ) { gl_Position = vec4( 0.0, 0.0, -9.0, 1.0 ); return; }
        gl_Position = projectionMatrix * vec4( q, 1.0 );
      }`,
    fragmentShader: `varying vec2 vU; varying vec4 vC; void main() { float a = max( 0.0, 1.0 - vU.x * vU.x ) * smoothstep( 0.0, 0.18, vU.y ) * ( 1.0 - smoothstep( 0.7, 1.0, vU.y ) ); gl_FragColor = vC * a; }`,
  });
  const M = new THREE.Mesh(g, m); M.frustumCulled = false; M.renderOrder = 30; M.name = 'lluvia'; M.userData.noOcclude = true; return M;
}

// ---------------------------------------------------------------- cortinas: paños de lluvia de 40-90 m que pasan con el viento
function curtains(U, n) {
  const g = new THREE.InstancedBufferGeometry(), a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) a.set([Math.random() * 420, Math.random(), Math.random() * 420, Math.random()], i * 4);
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aP', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({
    uniforms: share({ ...FOG(), ...U, ...FLOODS }), transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `${HEAD.replace('uniform vec4 uAtm[6];', '')}
      #include <common>
      #include <fog_pars_vertex>
      uniform float uT, uAmt; uniform vec3 uCam, uWind, uAmb; attribute vec4 aP; varying vec4 vS; varying vec4 vC;
      void main() {
        vec3 B = vec3( 420.0 ), p = vec3( aP.x + uWind.x * 2.6 * uT, 0.0, aP.z + uWind.z * 2.6 * uT ); p = mod( p - uCam + 0.5 * B, B ) - 0.5 * B; p.y = 0.0;
        float D = length( p.xz ), w = 22.0 + 30.0 * aP.y, h = 34.0 + 30.0 * aP.w; vec2 f = p.xz / max( D, 0.1 ), r = vec2( - f.y, f.x );
        vec3 lean = vec3( uWind.x, 0.0, uWind.z ) * -0.11; vec3 q = p + vec3( r.x, 0.0, r.y ) * position.x * w; float y0 = min( 0.0, -uCam.y + uAtm[3].x - 12.0 ); q.y = mix( y0, h, position.y ); q += lean * q.y;
        vec4 mvPosition = viewMatrix * vec4( q, 0.0 ); mvPosition.w = 1.0; vS = vec4( position.x * w, q.y, position.x, position.y ); 
        vec3 col = uAmb * 1.02; if ( uAtm[5].x > 0.5 ) col += floodRain( uCam + p + vec3( 0.0, 8.0, 0.0 ), normalize( p + 1e-3 ) ) * 0.4;
        vC = vec4( col, smoothstep( 0.25, 0.9, uAmt ) * smoothstep( 34.0, 75.0, D ) * ( 1.0 - smoothstep( 160.0, 208.0, D ) ) * ( 0.35 + 0.65 * fract( aP.w * 7.7 ) ) * mix( 0.12, 1.0, smoothstep( -0.62, -0.18, - viewMatrix[1][2] ) ) * ( 1.0 - smoothstep( 2.3, 4.6, projectionMatrix[1][1] ) ) );   // con teleobjetivo se vería el borde del paño contra el suelo; mirando hacia abajo (helicóptero) no se ven de canto
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <fog_pars_fragment>
      uniform float uT; varying vec4 vS, vC;
      void main() { float x = vS.x, y = vS.y + uT * 10.0; float s = sfNoise( vec2( x * 5.0, y * 0.35 ) ) * 0.6 + sfNoise( vec2( x * 11.0 + 7.0, y * 0.6 + uT * 3.0 ) ) * 0.4, v = sfNoise( vec2( x * 0.12 + vC.a * 9.0, y * 0.03 ) );
        float a = vC.a * 0.2 * ( 0.35 + 0.9 * smoothstep( 0.35, 0.8, s ) ) * smoothstep( 0.2, 0.75, v ) * max( 0.0, 1.0 - vS.z * vS.z ) * smoothstep( 0.0, 0.2, vS.w ) * ( 1.0 - smoothstep( 0.55, 1.0, vS.w ) ); if ( a < 0.003 ) discard;
        gl_FragColor = vec4( vC.rgb, a );
        #include <fog_fragment>
        gl_FragColor.rgb *= a; }`,
  });
  const M = new THREE.Mesh(g, m); M.frustumCulled = false; M.renderOrder = 28; M.name = 'cortinas'; M.userData.noOcclude = true; return M;
}

// ---------------------------------------------------------------- salpicaduras: corona de gotitas que sale y cae en ~0,2 s
function splashes(U, n) {
  const g = new THREE.InstancedBufferGeometry(), a = new Float32Array(n * 4).fill(-99), b = new Float32Array(n * 4);
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const A = new THREE.InstancedBufferAttribute(a, 4).setUsage(THREE.DynamicDrawUsage), B = new THREE.InstancedBufferAttribute(b, 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', A); g.setAttribute('aV', B); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({
    uniforms: { ...U, ...FLOODS }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `${HEAD}
      uniform float uT, uPx; uniform vec3 uCam, uAmb; attribute vec4 aP, aV; varying vec2 vU; varying vec4 vC; varying float vA, vH;
      void main() { float t = uT - aP.w, life = 0.2 + 0.1 * fract( aV.w * 31.0 ), k = t / life; if ( t < 0.0 || k > 1.0 ) { gl_Position = vec4( 0.0, 0.0, -9.0, 1.0 ); return; }
        vec3 p = aP.xyz + aV.xyz * t; vec4 mv = viewMatrix * vec4( p, 1.0 ); float s = 0.03 + 0.035 * aV.w, px = - mv.z * uPx, ss = max( s, px * 1.2 ); mv.xy += vec2( position.x * ss, ( position.y * 1.5 - 0.12 ) * ss );
        vec3 W = p; vec3 col = uAmb * 1.25; if ( uAtm[5].x > 0.5 ) col += floodRain( W, normalize( W - uCam ) ) * 0.6; float D = - mv.z;
        vC = vec4( col, 0.55 * min( 1.0, s / ss ) * smoothstep( 0.3, 1.0, D ) * ( 1.0 - smoothstep( 26.0, 40.0, D ) ) ); vU = vec2( position.x, position.y ); vA = k; vH = aV.w; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec2 vU; varying vec4 vC; varying float vA, vH;
      void main() { float a = 0.0, t = vA; for ( int i = 0; i < 6; i ++ ) { float h = fract( sin( float( i ) * 12.9 + vH * 78.2 ) * 437.5 ), an = ( float( i ) + 0.5 ) / 6.0 * 2.0 - 1.0; vec2 c = vec2( an * ( 0.25 + 0.75 * t ) * ( 0.6 + 0.5 * h ), ( 0.5 + 0.9 * h ) * ( t * 2.7 - t * t * 2.75 ) + 0.06 ); vec2 q = ( vU - c ) * vec2( 1.0, 1.5 ); a += exp( - dot( q, q ) / ( 0.004 + 0.009 * ( 1.0 - t ) ) ); }
        vec2 r = ( vU - vec2( 0.0, 0.08 ) ) * vec2( 1.0, 4.0 ); float rr = length( r ) - t * 0.8; a = a * 0.8 + 0.5 * exp( - rr * rr * 60.0 ) * ( 1.0 - t ); a = min( 1.0, a ) * vC.a * ( 1.0 - t * t ); if ( a < 0.01 ) discard; gl_FragColor = vec4( vC.rgb * a, a * 0.8 ); }`,
  });
  const M = new THREE.Mesh(g, m); M.frustumCulled = false; M.renderOrder = 27; M.name = 'salpicaduras'; M.userData.noOcclude = true;
  let k = 0;
  return { mesh: M, spawn(x, y, z, vx, vy, vz, t) { a.set([x, y, z, t], k * 4); b.set([vx, vy, vz, Math.random()], k * 4); k = (k + 1) % n; }, flush() { A.needsUpdate = B.needsUpdate = true; } };
}

// ---------------------------------------------------------------- goteras: el agua que chorrea del borde de los tejados (gradas y boxes)
// Cada hilo suelta gotas a su ritmo; a la altura q pasa la que salió hace raíz(2q/g), así que se estiran solas al caer.
function eaves(U, list) {
  const P = [], V = [], I = []; let n = 0;
  for (const E of list) { let u = 0; E.forEach((p, i) => { if (i) { const a = E[i - 1]; u += Math.hypot(p[0] - a[0], p[2] - a[2]); I.push(n - 2, n - 1, n, n, n - 1, n + 1); } const h = p[1] - p[3]; P.push(p[0], p[1], p[2], p[0], p[3], p[2]); V.push(u, 0, u, h); n += 2; }); u += 50; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(V, 2)); g.setIndex(I);
  const m = new THREE.ShaderMaterial({
    uniforms: { ...U, ...FLOODS }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `${HEAD}
      uniform vec3 uCam, uAmb; varying vec2 vU; varying float vD; varying vec3 vC;
      void main() { vec4 mv = viewMatrix * vec4( position, 1.0 ); vU = uv; vD = - mv.z; vC = uAmb * 1.3; if ( uAtm[5].x > 0.5 ) vC += floodRain( position, normalize( position - uCam ) ) * 0.5; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uT, uPx, uAmt; varying vec2 vU; varying float vD; varying vec3 vC;
      float hs( float x ) { return fract( sin( x * 91.345 ) * 47453.5453 ); }
      void main() { float px = max( 0.0, vD ) * uPx * 2.0, far = 1.0 - smoothstep( 0.05, 0.16, px ); if ( far <= 0.0 ) discard; float a = 0.0, q = max( 0.0, vU.y ), tq = sqrt( q / 4.905 );
        for ( int k = 0; k < 2; k ++ ) { float w = k == 0 ? 0.13 : 0.37, c = floor( vU.x / w ), h = hs( c + float( k ) * 57.0 ); if ( h > ( k == 0 ? 0.62 : 0.5 ) * uAmt ) continue;
          float x = ( fract( vU.x / w ) - 0.3 - 0.4 * hs( c + 9.0 ) ) * w + 0.012 * sin( q * 1.7 + h * 40.0 ) * min( 1.0, q ), P = 0.07 + 0.3 * hs( c + 3.0 ), ph = fract( ( uT - tq ) / P + h * 7.0 ) * P, r = k == 0 ? 0.005 : 0.009, s = max( r, px * 0.75 );
          float d = ( 1.0 - smoothstep( 0.006, 0.017, ph ) ), hilo = k == 1 ? exp( - q * 0.55 ) * 0.7 : exp( - q * 2.5 ) * 0.5; a += max( d, hilo ) * ( 1.0 - smoothstep( s * 0.5, s * 1.3, abs( x ) ) ) * min( 1.0, r / s * 1.6 ); }
        a = min( 1.0, a ) * far * 0.62; if ( a < 0.01 ) discard; gl_FragColor = vec4( vC * a, a * 0.7 ); }`,
  });
  const M = new THREE.Mesh(g, m); M.frustumCulled = false; M.renderOrder = 26; M.name = 'goteras'; M.userData.noOcclude = true; return M;
}

// puntos altos de un coche, donde rebota el agua (x lado, y alto, z hacia el morro)
const CAR = [[0, 0.4, 2.3], [0.3, 0.42, 1.9], [-0.3, 0.42, 1.9], [0, 0.9, -0.4], [0, 0.8, -1.2], [0.6, 0.55, -0.2], [-0.6, 0.55, -0.2], [0.35, 0.88, -2.3], [-0.35, 0.88, -2.3], [0.8, 0.72, 1.7], [-0.8, 0.72, 1.7], [0.78, 0.72, -1.7], [-0.78, 0.72, -1.7], [0, 0.95, 0.5]];

export function buildRain(scene, world, quality) {
  const hi = quality !== 'low', mid = quality === 'medium';
  const U = { uAtm: { value: ATM }, uT: { value: 0 }, uAmt: { value: 0 }, uPx: { value: 0.001 }, uExpo: { value: 0.02 }, uCam: { value: new THREE.Vector3() }, uCamV: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector3(2.4, 0, 1.3) }, uAmb: { value: new THREE.Color() } };
  const T = world.T, grp = new THREE.Group(); grp.name = 'agua del cielo'; grp.visible = false; grp.userData.dynamic = true; scene.add(grp);
  LAYERS.forEach((L) => grp.add(drops(L, U, hi && !mid))); grp.add(curtains(U, hi ? 54 : 22)); const S = splashes(U, hi ? 1600 : 400); grp.add(S.mesh);
  { const E = [...(world.stands || []).map((s) => s.eave).filter(Boolean), ...(world.eaves || [])]; if (E.length && hi) grp.add(eaves(U, E)); }
  const P = [0, 0, 0], v = new THREE.Vector3(); let acc = 0, accC = 0;
  return {
    U, group: grp,
    /** amount 0..1 en la cámara; camVel en m/s */
    update(dt, amount, camera, camVel, cars, visuals, h) {
      grp.visible = amount > 0.015; if (!grp.visible) return;
      U.uT.value = (U.uT.value + dt) % 900; U.uAmt.value = Math.min(1, 0.12 + amount * 1.05); U.uCam.value.copy(camera.position); U.uCamV.value.copy(camVel);
      U.uPx.value = Math.tan((camera.fov * Math.PI) / 360) / h; const g = 1 + 0.5 * Math.sin(U.uT.value * 0.23) + 0.3 * Math.sin(U.uT.value * 0.61); U.uWind.value.set(2.4 * g, 0, 1.3 * g).multiplyScalar(0.6 + 0.9 * amount);
      // luz media del cielo: la gota la refracta entera, por eso clarea sobre lo oscuro y casi desaparece contra el cielo
      U.uAmb.value.setRGB((ATM[0] + ATM[4]) * 0.62, (ATM[1] + ATM[5]) * 0.62, (ATM[2] + ATM[6]) * 0.62);
      if (dt <= 0) return;
      const cam = camera.position, t = U.uT.value, n = world.nearest(cam.x, cam.z, 6), dc = n.i >= 0 ? n.d : 1e9;
      if (dc < 60) {
        camera.getWorldDirection(v); const s0 = n.i * T.ds, fwd = v.x * T.tx[n.i] + v.z * T.tz[n.i], lead = Math.max(0, Math.min(0.25, camVel.length() * 0.0035)) * camVel.length();
        acc += dt * amount * (hi ? 6500 : 1500); let k = Math.min(400, Math.floor(acc)); acc -= Math.floor(acc);
        while (k-- > 0) { const q = Math.random(), s = s0 + (fwd >= 0 ? 1 : -1) * (q * q * 34 * (0.4 + Math.abs(fwd)) - 5 + lead), w = T.hwAt(s) + 2, d = (Math.random() * 2 - 1) * w; T.pos(s, d, P); S.spawn(P[0], P[1] + 0.005, P[2], 0, 0, 0, t); }
      }
      accC += dt * amount * 260; let m = Math.min(60, Math.floor(accC)); accC -= Math.floor(accC);
      if (m) for (const car of cars) { const V = visuals[car.i]; if (!V || !V.root.visible || V.root.position.distanceToSquared(cam) > 900) continue; const M = V.root.matrixWorld;
        for (let i = 0; i < m; i++) { const c = CAR[(Math.random() * CAR.length) | 0]; v.set(c[0] + (Math.random() - 0.5) * 0.3, c[1], c[2] + (Math.random() - 0.5) * 0.4).applyMatrix4(M); const e = M.elements, sp = car.v * 0.75; S.spawn(v.x, v.y, v.z, e[8] * sp, 0.2, e[10] * sp, t); } }
      S.flush();
    },
  };
}
