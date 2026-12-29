// Vapor de los puestos y de las rejillas de la calle: tarjetas blandas que suben, se abren y se deshacen. Todo en la GPU.
import * as THREE from 'three';

/** sitios: [x, y, z, tamaño, color] */
export function vapor(scene, sitios, n = 5) {
  const N = sitios.length * n, g = new THREE.InstancedBufferGeometry(), p = new Float32Array(N * 4), q = new Float32Array(N * 4), c = new THREE.Color();
  sitios.forEach(([x, y, z, s = 1, col = '#ffc890'], k) => { c.set(col); for (let i = 0; i < n; i++) { p.set([x, y, z, (i + ((k * 0.618) % 1)) / n], (k * n + i) * 4); q.set([c.r, c.g, c.b, s], (k * n + i) * 4); } });
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aP', new THREE.InstancedBufferAttribute(p, 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(q, 4)); g.instanceCount = N;
  const u = { uT: { value: 0 } }, m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 aP, aC; uniform float uT; varying vec2 vU; varying vec4 vC; varying float vS;
      void main() { float t = fract( uT * 0.19 + aP.w ), s = aC.w, r = ( 0.22 + 1.05 * t ) * s; vec3 o = aP.xyz + vec3( 0.55 * t * s + 0.12 * sin( uT * 0.9 + aP.w * 40.0 ) * t, 2.7 * s * t * ( 1.0 - 0.25 * t ), 0.25 * t * s * sin( aP.w * 91.0 ) );
        vec4 mv = viewMatrix * vec4( o, 1.0 ); float d = - mv.z, a = smoothstep( 0.0, 0.12, t ) * pow( 1.0 - t, 1.4 ) * smoothstep( 1.0, 4.0, d ) * ( 1.0 - smoothstep( 90.0, 150.0, d ) ); float w = aP.w * 50.0 + t * 1.3, cs = cos( w ), sn = sin( w );
        mv.xy += mat2( cs, sn, -sn, cs ) * position.xy * r; gl_Position = projectionMatrix * mv; if ( a < 0.004 ) gl_Position = vec4( 9.0, 9.0, 9.0, 1.0 ); vU = position.xy; vC = vec4( aC.rgb, a ); vS = aP.w * 17.0; }`,
    fragmentShader: `varying vec2 vU; varying vec4 vC; varying float vS; float h( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
      float n( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + vec2( 1, 1 ) ), f.x ), f.y ); }
      void main() { float d = 1.0 - dot( vU, vU ); if ( d <= 0.0 ) discard; float k = d * d * ( 0.3 + 0.9 * n( vU * 2.1 + vS ) ) * vC.a * 0.34; gl_FragColor = vec4( vC.rgb * 0.62, k ); }` }));
  m.frustumCulled = false; m.renderOrder = 5; m.raycast = () => {}; m.userData.dynamic = m.userData.noOcclude = true; scene.add(m); return { update(dt) { u.uT.value += dt; } };
}
