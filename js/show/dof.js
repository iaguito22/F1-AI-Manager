// Profundidad de campo: el círculo de confusión sale de la óptica (focal, apertura y distancia de enfoque), así que un gran angular
// lo tiene todo nítido y un teleobjetivo separa el coche del fondo. Se desenfoca a media resolución y se mezcla con la nitidez de origen.
// Va detrás del humo (post.soft) y antes del desenfoque de movimiento. post.dof = { on, n (número f), focus (m), draw }.
import * as THREE from 'three';

const VS = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
const COC = `uniform vec4 uProj; uniform float uRev; uniform vec4 uLens;   // k, enfoque, máximo, alto
float lin( float d ) { float n = uRev > 0.5 ? d : d * 2.0 - 1.0; return uProj.w / ( n + uProj.z ); }
float coc( float d ) { return clamp( uLens.x * ( d - uLens.y ) / max( d, 0.05 ) * uLens.w, - uLens.z, uLens.z ); }`;

export function buildDof(post) {
  const mk = (u, fs, defines = {}) => new THREE.ShaderMaterial({ uniforms: { ...post.U, uLens: L, ...u }, vertexShader: VS, fragmentShader: `varying vec2 vUv;\n${COC}\n${fs}`, defines, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
  const L = { value: new THREE.Vector4() }, v = (x = null) => ({ value: x });
  const pre = mk({ tC: v(), tZ: v() }, `uniform sampler2D tC; uniform highp sampler2D tZ;
    void main() { gl_FragColor = vec4( min( texture2D( tC, vUv ).rgb, vec3( 30.0 ) ), coc( texture2D( tZ, vUv ).r ) ); }`);
  // reparto por recogida: cada muestra solo cuenta si su propio círculo llega hasta aquí
  const gather = (n) => mk({ tC: v(), uPx: v(new THREE.Vector2()) }, `uniform sampler2D tC; uniform vec2 uPx;
    void main() {
      vec4 c = texture2D( tC, vUv ); float cc = c.a, R = uLens.z; vec3 s = c.rgb; float w = 1.0, fg = 0.0;
      float a = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) * 6.2831853;
      for ( int i = 0; i < NS; i ++ ) {
        float r = sqrt( ( float( i ) + 0.6 ) / float( NS ) ) * R; a += 2.39996323; vec4 q = texture2D( tC, vUv + vec2( cos( a ), sin( a ) ) * r * uPx );
        float e = q.a > cc ? min( q.a, abs( cc ) ) : abs( q.a ), k = smoothstep( r - 1.0, r + 1.0, e + 0.5 );
        if ( q.a < -0.5 ) fg += k;
        s += q.rgb * k; w += k;
      }
      gl_FragColor = vec4( s / w, clamp( fg / float( NS ) * 2.6, 0.0, 1.0 ) );
    }`, { NS: n });
  const gLow = gather(30), gHigh = gather(110);
  // suaviza el grano del giro aleatorio
  const tent = mk({ tC: v(), uPx: v(new THREE.Vector2()) }, `uniform sampler2D tC; uniform vec2 uPx;
    void main() { vec4 s = texture2D( tC, vUv ) * 4.0; for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) if ( x != 0 || y != 0 ) s += texture2D( tC, vUv + vec2( float( x ), float( y ) ) * uPx ) * ( x == 0 || y == 0 ? 2.0 : 1.0 ); gl_FragColor = s / 16.0; }`);
  const mix = mk({ tC: v(), tB: v(), tD: v() }, `uniform sampler2D tC, tB; uniform highp sampler2D tD;
    void main() { vec4 c = texture2D( tC, vUv ), b = texture2D( tB, vUv ); float k = max( smoothstep( 0.35, 1.5, abs( coc( min( lin( texture2D( tD, vUv ).r ), 60000.0 ) ) ) ), b.a ); gl_FragColor = vec4( mix( c.rgb, b.rgb, k ), 1.0 ); }`);
  let A = null, B = null, full = null;
  const D = {
    on: false, n: 4, focus: 20, high: false, max: 9,
    draw(post, camera) {
      if (!this.on) return;
      const f = 0.012 / Math.tan(camera.fov * Math.PI / 360), s = Math.max(this.focus, f * 2), hw = post.z.width, hh = post.z.height, max = this.high ? hh * 0.032 : this.max * hh / 450;
      const k = f * f / this.n / (s - f) / 0.024;                     // círculo en el infinito, en altos de imagen
      if (k * hh < 0.5 && s > 4) return;                              // todo nítido: no se gasta nada
      if (!A || A.width !== hw || A.height !== hh || full.width !== post.w) {
        for (const t of [A, B, full]) t?.dispose(); const o = { depthBuffer: false, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
        A = new THREE.WebGLRenderTarget(hw, hh, o); B = new THREE.WebGLRenderTarget(hw, hh, o); full = new THREE.WebGLRenderTarget(post.w, post.h, o);
      }
      L.value.set(k, s, Math.min(max, Math.max(2, k * hh * 1.6)), hh);
      pre.uniforms.tC.value = post.col.texture; pre.uniforms.tZ.value = post.z.texture; post.pass(pre, A);
      const g = this.high ? gHigh : gLow; g.uniforms.tC.value = A.texture; g.uniforms.uPx.value.set(1 / hw, 1 / hh); post.pass(g, B);
      tent.uniforms.tC.value = B.texture; tent.uniforms.uPx.value.set(1 / hw, 1 / hh); post.pass(tent, A);
      const u = mix.uniforms; u.tC.value = post.col.texture; u.tB.value = A.texture; u.tD.value = post.hdr.depthTexture; post.pass(mix, full);
      const t = post.col; post.col = full; full = t;
    },
  };
  return post.dof = D;
}
