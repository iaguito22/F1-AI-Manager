// Huellas: goma en el asfalto y surcos en hierba y grava, en una cinta de tramos con reserva fija (se borran las más viejas).
// Y el vapor que sueltan las puntas del alerón: dos cintas cortas por coche que siguen por donde ha pasado.
import * as THREE from 'three';
import { ATM } from '../render/index.js';

export function buildMarks(scene, soft, quality) {
  const N = { low: 3000, medium: 6000, high: 12000, ultra: 20000 }[quality] || 12000;
  const pos = new Float32Array(N * 12), inf = new Float32Array(N * 16);       // inf: lado, recorrido, opacidad, clase
  const g = new THREE.BufferGeometry(), aP = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage), aI = new THREE.BufferAttribute(inf, 4).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', aP); g.setAttribute('aI', aI);
  const ix = new Uint32Array(N * 6); for (let i = 0; i < N; i++) ix.set([0, 1, 2, 2, 1, 3].map((k) => i * 4 + k), i * 6);
  g.setIndex(new THREE.BufferAttribute(ix, 1)); g.setDrawRange(0, 0);
  const U = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uSun: soft.U.uSun, uAmb: soft.U.uAmb };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: U, fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `attribute vec4 aI; varying vec4 vI;
      #include <fog_pars_vertex>
      void main() { vI = aI; vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform vec3 uSun, uAmb; varying vec4 vI;
      #include <fog_pars_fragment>
      float h1( float x ) { return fract( sin( x * 127.1 ) * 43758.5 ); }
      void main() {
        float x = abs( vI.x ), kind = vI.w;
        // dibujo de la banda: carriles finos y entrecortados, hombros más cargados
        float lane = h1( floor( ( vI.x + 1.0 ) * 9.0 ) + 3.0 ), run = h1( floor( vI.y * 1.7 + lane * 9.0 ) + lane * 31.0 );
        float edge = 1.0 - smoothstep( 0.86, 1.0, x ), far = 1.0 / ( 1.0 + length( vFogW ) * 0.02 );
        float a = vI.z * edge * mix( 1.0, 0.55 + 0.55 * lane + 0.25 * run * lane + 0.2 * smoothstep( 0.5, 0.85, x ), far );
        vec3 L = uSun * max( 0.0, uAtm[2].y ) * 0.32 + uAmb * 0.9;
        vec3 c = kind < 0.5 ? vec3( 0.012, 0.012, 0.013 ) * L : kind < 1.5 ? vec3( 0.085, 0.056, 0.032 ) * L : vec3( 0.20, 0.17, 0.13 ) * L;
        a = clamp( a, 0.0, kind < 0.5 ? 0.82 : 0.75 );
        vec3 aT = atmT( vFogW ); c = c * aT + atmColor( vFogW ) * ( 1.0 - aT );
        gl_FragColor = vec4( c * a, a );
      }`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 1; scene.add(mesh);
  let head = 0, used = 0, from = -1, wrote = 0;
  const last = new Map();
  const flush = () => {
    if (from < 0) return;
    for (const [a, n] of [[aP, 12], [aI, 16]]) {
      if (wrote >= N) a.clearUpdateRanges(); else if (from + wrote <= N) a.addUpdateRange(from * n, wrote * n); else { a.addUpdateRange(from * n, (N - from) * n); a.addUpdateRange(0, (from + wrote - N) * n); }
      a.needsUpdate = true;
    }
    from = -1; wrote = 0; g.setDrawRange(0, used * 6);
  };
  // rueda «key» en (x,y,z), avanzando hacia (dx,dz): alfa 0 levanta el trazo
  function wheel(key, x, y, z, dx, dz, half, alpha, kind) {
    let L = last.get(key);
    if (alpha < 0.03) { if (L) L.on = false; return; }
    if (!L) last.set(key, L = { on: false, x: 0, y: 0, z: 0, ax: 0, az: 0, bx: 0, bz: 0, al: 0, u: 0 });
    const mx = x - L.x, mz = z - L.z, m = Math.hypot(mx, mz);
    if (L.on && m < 0.3) return;
    if (L.on && m > 9) L.on = false;
    // (el ancho de la huella es el de la goma visto en el sentido en que se arrastra)
    const ux = m > 0.05 && L.on ? mx / m : dx, uz = m > 0.05 && L.on ? mz / m : dz, sl = Math.abs(ux * dz - uz * dx), h = half * (1 + sl * 0.9);
    const ax = x + uz * h, az = z - ux * h, bx = x - uz * h, bz = z + ux * h;
    if (!L.on) { L.on = true; L.u = Math.random() * 50; L.al = 0; }
    else {
      const o = head * 12, q = head * 16, u1 = L.u + m;
      pos.set([L.ax, L.y, L.az, L.bx, L.y, L.bz, ax, y, az, bx, y, bz], o);
      inf.set([-1, L.u, L.al, kind, 1, L.u, L.al, kind, -1, u1, alpha, kind, 1, u1, alpha, kind], q);
      if (from < 0) from = head; head = (head + 1) % N; wrote++; if (used < N) used++;
      L.u = u1; L.al = alpha;
    }
    L.x = x; L.y = y; L.z = z; L.ax = ax; L.az = az; L.bx = bx; L.bz = bz;
  }

  // ------------------------------------------------------------------ vapor de las puntas del alerón
  const VC = 6, VP = 18, VN = VC * 2 * VP, vp = new Float32Array(VN * 6), vi = new Float32Array(VN * 6);   // por vértice: punto, y (dirección xz, opacidad·lado)
  const vg = new THREE.BufferGeometry(), vA = new THREE.BufferAttribute(vp, 3).setUsage(THREE.DynamicDrawUsage), vB = new THREE.BufferAttribute(vi, 3).setUsage(THREE.DynamicDrawUsage);
  vg.setAttribute('position', vA); vg.setAttribute('aD', vB);
  { const id = []; for (let r = 0; r < VC * 2; r++) for (let i = 0; i < VP - 1; i++) { const a = (r * VP + i) * 2; id.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } vg.setIndex(id); }
  const vapor = new THREE.Mesh(vg, new THREE.ShaderMaterial({
    uniforms: U, fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `attribute vec3 aD; varying float vS, vO, vN;
      #include <fog_pars_vertex>
      void main() { vS = sign( aD.z ); vO = abs( aD.z ) - 0.001; vec4 mvPosition = viewMatrix * vec4( position, 1.0 ); vN = smoothstep( 1.5, 7.0, - mvPosition.z ); vec3 d = normalize( mat3( viewMatrix ) * vec3( aD.x, 0.0, aD.y ) + 1e-5 ), n = normalize( cross( d, normalize( mvPosition.xyz ) ) );   // pegado a la cámara se deshace: si no, es una barra opaca
        mvPosition.xyz += n * vS * ( 0.012 + 0.035 * ( 1.0 - min( 1.0, vO * 2.0 ) ) ); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform vec3 uSun, uAmb; varying float vS, vO, vN;
      #include <fog_pars_fragment>
      void main() { float a = vO * pow( max( 0.0, 1.0 - vS * vS ), 1.6 ) * ( 0.04 + 0.32 * vN ); if ( a < 0.004 ) discard; gl_FragColor = vec4( ( uAmb * 0.9 + uSun * 0.12 ) * a, a ); }`,
  }));
  vapor.frustumCulled = false; vapor.renderOrder = 5; vapor.visible = false; scene.add(vapor);
  const trails = new Map(); let vt = 0;
  const v = new THREE.Vector3();
  // cars: [{ i, root, k }] con k 0..1 lo cargado que va el alerón
  function vapour(dt, cars, half, height, back) {
    vt += dt; let any = false, r = 0; const push = vt >= 1 / 50; if (push) vt = 0;
    for (let c = 0; c < VC; c++) for (const sd of [1, -1]) {
      const it = cars[c], base = r++ * VP;
      if (!it) { for (let i = 0; i < VP * 2; i++) vi[(base * 2 + i) * 3 + 2] = 0; continue; }
      const key = it.i * 2 + (sd > 0 ? 1 : 0); let H = trails.get(key); if (!H) trails.set(key, H = Array.from({ length: VP }, () => ({ x: 0, y: 0, z: 0, k: 0 })));
      v.set(half * sd, height, back).applyMatrix4(it.root.matrixWorld);
      if (Math.hypot(v.x - H[0].x, v.z - H[0].z) > 25) for (const p of H) p.k = 0;
      if (push) { const p = H.pop(); H.unshift(p); }
      H[0].x = v.x; H[0].y = v.y; H[0].z = v.z; H[0].k = it.k;
      for (let i = 0; i < VP; i++) {
        const p = H[i], n = H[Math.max(0, i - 1)], q = H[Math.min(VP - 1, i + 1)], dx = n.x - q.x, dz = n.z - q.z, l = Math.hypot(dx, dz) || 1, al = Math.min(p.k, q.k) * (1 - i / (VP - 1)) ** 1.4 * Math.min(1, 0.35 + i * 0.4) * 0.5;
        if (al > 0.01) any = true;
        for (let e = 0; e < 2; e++) { const o = ((base + i) * 2 + e) * 3; vp[o] = p.x; vp[o + 1] = p.y; vp[o + 2] = p.z; vi[o] = dx / l; vi[o + 1] = dz / l; vi[o + 2] = (al + 0.001) * (e ? 1 : -1); }
      }
    }
    vapor.visible = any; if (any) { vA.needsUpdate = true; vB.needsUpdate = true; }
  }
  return {
    wheel, flush, vapour, mesh,
    lift() { for (const L of last.values()) L.on = false; },
    clear() { last.clear(); trails.clear(); head = used = 0; from = -1; wrote = 0; g.setDrawRange(0, 0); vapor.visible = false; },
  };
}
