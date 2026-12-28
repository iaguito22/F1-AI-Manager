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
  // la mezcla lleva también la calima: el aire caliente del asfalto (crece con la distancia y con el teleobjetivo) y el de los escapes
  const mix = mk({ tC: v(), tB: v(), tD: v(), uHeat: v(new THREE.Vector4()), uEx: v(Array.from({ length: 4 }, () => new THREE.Vector4())), uBlur: v(1) }, `uniform sampler2D tC, tB; uniform highp sampler2D tD; uniform vec4 uHeat, uEx[ 4 ]; uniform float uBlur;   // uHeat: fuerza del suelo, fuerza de escapes, tiempo, proporción
    float h( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1030 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x ); }
    float ns( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h( i ), h( i + vec2( 1.0, 0.0 ) ), f.x ), mix( h( i + vec2( 0.0, 1.0 ) ), h( i + 1.0 ), f.x ), f.y ) - 0.5; }
    void main() {
      vec2 uv = vUv; float z = lin( texture2D( tD, uv ).r ), e = 0.0;
      if ( uHeat.x + uHeat.y > 0.0 ) {
        for ( int i = 0; i < 4; i ++ ) if ( uEx[ i ].z > 0.0 ) { vec2 q = ( uv - uEx[ i ].xy ) * vec2( uHeat.w, 1.0 ) / uEx[ i ].z; e += exp( - dot( q, q ) * 1.6 ) * smoothstep( 0.0, 1.5, z - uEx[ i ].w ); }
        float g = uHeat.x * smoothstep( 60.0, 420.0, z ) * step( z, 5000.0 ) + uHeat.y * min( e, 1.0 );
        vec2 p = uv * vec2( uHeat.w, 1.0 ) * 58.0; p.y -= uHeat.z * 5.0; vec2 o = vec2( ns( p ), ns( p + 41.7 ) ) + 0.6 * vec2( ns( p * 2.3 + 9.1 ), ns( p * 2.3 + 77.0 ) );
        uv += o * g * vec2( 0.6 / uHeat.w, 1.0 );
      }
      vec4 c = texture2D( tC, uv ), b = uBlur > 0.5 ? texture2D( tB, uv ) : c; b.a *= uBlur; float k = uBlur * max( smoothstep( 0.35, 1.5, abs( coc( min( lin( texture2D( tD, vUv ).r ), 60000.0 ) ) ) ), b.a ); gl_FragColor = vec4( mix( c.rgb, b.rgb, k ), 1.0 ); }`);
  const copy = mk({ tC: v() }, 'uniform sampler2D tC; void main() { gl_FragColor = texelFetch( tC, ivec2( gl_FragCoord.xy ), 0 ); }');
  let A = null, B = null, full = null;
  const D = {
    on: false, n: 4, focus: 20, high: false, max: 9,
    heat: 0, air: 1, ex: [], time: 0,
    draw(post, camera) {
      const zoom = 1 / Math.tan(camera.fov * Math.PI / 360), u = mix.uniforms, hot = Math.min(0.0016, 0.000085 * zoom) * this.heat * this.air, exh = this.ex.length ? 0.0034 * Math.min(1, this.heat + 0.35) : 0, warm = (hot > 0.0002 ? hot : 0) + exh > 0;
      if (!this.on && !warm) return;
      u.uHeat.value.set(hot > 0.0002 ? hot : 0, exh, this.time, camera.aspect); for (let i = 0; i < 4; i++) { const e = this.ex[i]; u.uEx.value[i].set(e?.[0] ?? 0, e?.[1] ?? 0, e?.[2] ?? 0, e?.[3] ?? 0); }
      const f = 0.012 / Math.tan(camera.fov * Math.PI / 360), s = Math.max(this.focus, f * 2), hw = post.z.width, hh = post.z.height, max = this.high ? hh * 0.032 : this.max * hh / 450;
      const k = f * f / this.n / (s - f) / 0.024;                     // círculo en el infinito, en altos de imagen
      const blur = this.on && !(k * hh < 0.5 && s > 4); if (!blur && !warm) return;   // todo nítido: no se gasta nada
      if (!A || A.width !== hw || A.height !== hh || full.width !== post.w) {
        for (const t of [A, B, full]) t?.dispose(); const o = { depthBuffer: false, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
        A = new THREE.WebGLRenderTarget(hw, hh, o); B = new THREE.WebGLRenderTarget(hw, hh, o); full = new THREE.WebGLRenderTarget(post.w, post.h, o);
      }
      u.uBlur.value = blur ? 1 : 0; L.value.set(k, s, Math.min(max, Math.max(2, k * hh * 1.6)), hh);
      if (blur) {
      pre.uniforms.tC.value = post.col.texture; pre.uniforms.tZ.value = post.z.texture; post.pass(pre, A);
      const g = this.high ? gHigh : gLow; g.uniforms.tC.value = A.texture; g.uniforms.uPx.value.set(1 / hw, 1 / hh); post.pass(g, B);
      tent.uniforms.tC.value = B.texture; tent.uniforms.uPx.value.set(1 / hw, 1 / hh); post.pass(tent, A);
      }
      u.tC.value = post.col.texture; u.tB.value = A.texture; u.tD.value = post.hdr.depthTexture;
      // solo con el aire de los escapes la imagen cambia alrededor de ellos: se copia ese recuadro y se deforma ahí, no en toda la pantalla
      if (!blur && !u.uHeat.value.x) {
        const a = camera.aspect; let x0 = 1, y0 = 1, x1 = 0, y1 = 0; for (const e of this.ex.slice(0, 4)) { const r = e[2] * 2.2; if (!(r > 0)) continue; x0 = Math.min(x0, e[0] - r / a); x1 = Math.max(x1, e[0] + r / a); y0 = Math.min(y0, e[1] - r); y1 = Math.max(y1, e[1] + r); }
        const col = post.col, rect = (t, m) => { const l = Math.max(0, Math.floor(x0 * post.w) - m), b = Math.max(0, Math.floor(y0 * post.h) - m); t.scissor.set(l, b, Math.max(0, Math.min(post.w, Math.ceil(x1 * post.w) + m) - l), Math.max(0, Math.min(post.h, Math.ceil(y1 * post.h) + m) - b)); t.scissorTest = true; return t.scissor.z > 0 && t.scissor.w > 0; };
        if (rect(full, 12) && rect(col, 0)) { copy.uniforms.tC.value = col.texture; post.pass(copy, full); u.tC.value = full.texture; post.pass(mix, col); }
        full.scissorTest = col.scissorTest = false; return;
      }
      if (post.precarga) { copy.uniforms.tC.value = post.col.texture; post.pass(copy, full); }
      post.pass(mix, full);
      const t = post.col; post.col = full; full = t;
    },
  };
  return post.dof = D;
}
