// Posprocesado: la escena se dibuja en HDR con MSAA y aquí se le pone oclusión ambiental, desenfoque de movimiento (de cámara y
// de cada coche), bloom, exposición automática contenida, tonemapping AgX, gradación del circuito, FXAA y grano.
import * as THREE from 'three';
import { alongK } from './light.js';
import { FLOODS, FLOOD_GLSL } from './floods.js';
import { ATM } from './chunks.js';
import { MIST, MIST_GLSL } from './mist.js';
import { Temporal } from './temporal.js';

const VS = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
const TRI = new THREE.BufferGeometry(); TRI.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
const SV = new THREE.Vector3(), MAXC = 8;   // coches con desenfoque propio (los más cercanos)
// de la profundidad guardada a la distancia por delante de la cámara (vale con profundidad normal e invertida)
const DEPTH = `uniform vec4 uProj;   // P00, P11, P22, P32
uniform float uRev;
float lin( float d ) { float n = uRev > 0.5 ? d : d * 2.0 - 1.0; return uProj.w / ( n + uProj.z ); }   // = -z
vec3 vpos( vec2 uv, float z ) { return vec3( ( uv * 2.0 - 1.0 ) / uProj.xy * z, -z ); }`;
const HASH = 'float hash( uvec3 v ) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; return float( v.x & 0xffffu ) / 65535.0; }';
const IGN = 'float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }';

export class Post {
  constructor(renderer, Q, grade) {
    this.r = renderer; this.Q = Q; this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(TRI, null); this.quad.frustumCulled = false; this.scene.add(this.quad); this.scene.matrixWorldAutoUpdate = false;
    this.w = this.h = 0; this.exposure = 1; this.rev = renderer.capabilities.reversedDepthBuffer ? 1 : 0; this.prevVP = new THREE.Matrix4(); this.hasPrev = false; this.shutter = 1 / 110; this.time = 0; this.lens = 0; this.lensAir = 0; this.lensTime = 0; this.mood = 0; this.rain = 0;
    this.U = { uProj: { value: new THREE.Vector4() }, uRev: { value: this.rev } };
    const T = (v = null) => ({ value: v }), V2 = () => ({ value: new THREE.Vector2() });
    const mk = (uniforms, fs, defines = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader: '#undef texture2D\n#define texture2D( t, u ) textureLod( t, u, 0.0 )\nvarying vec2 vUv;\n' + fs, defines, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false, fog: false });

    // profundidad lineal a media resolución
    this.mZ = mk({ ...this.U, tD: T() }, `uniform highp sampler2D tD; ${DEPTH}
      void main() { gl_FragColor = vec4( min( lin( texelFetch( tD, ivec2( gl_FragCoord.xy ) * 2, 0 ).r ), 60000.0 ), 0.0, 0.0, 1.0 ); }`);
    // oclusión ambiental: puntos en espiral alrededor, contando lo que sobresale del plano
    if (Q.ao) {
      this.mAO = mk({ ...this.U, tZ: T(), uTx: V2() }, `uniform highp sampler2D tZ; uniform vec2 uTx; ${DEPTH} ${IGN}
        vec3 P( vec2 uv ) { return vpos( uv, texture2D( tZ, uv ).r ); }
        void main() {
          float z = texture2D( tZ, vUv ).r; if ( z > 900.0 ) { gl_FragColor = vec4( 1.0, z, 0.0, 1.0 ); return; }
          vec3 p = vpos( vUv, z ), r = P( vUv + vec2( uTx.x, 0.0 ) ) - p, l = p - P( vUv - vec2( uTx.x, 0.0 ) ), t = P( vUv + vec2( 0.0, uTx.y ) ) - p, b = p - P( vUv - vec2( 0.0, uTx.y ) );
          vec3 n = normalize( cross( abs( r.z ) < abs( l.z ) ? r : l, abs( t.z ) < abs( b.z ) ? t : b ) );
          float R = clamp( z * 0.035, 0.7, 7.0 ), invR2 = 1.0 / ( R * R ), sr = clamp( R * uProj.y * 0.5 / z, uTx.y * 3.0, 0.16 ), phi = ign( gl_FragCoord.xy ) * 6.2831853, sum = 0.0, asp = uTx.x / uTx.y;
          for ( int i = 0; i < AO_N; i ++ ) {
            float a = ( float( i ) + 0.5 ) / float( AO_N ), th = phi + a * 6.2831853 * 3.0; vec2 o = vec2( cos( th ) * asp, sin( th ) ) * sr * a;
            vec3 v = P( vUv + o ) - p; float vv = dot( v, v ), vn = dot( v, n ) - 0.012 - 0.0025 * z;
            float f = max( 0.0, 1.0 - vv * invR2 ); sum += f * f * max( 0.0, vn ) * inversesqrt( vv + 0.0004 );
          }
          gl_FragColor = vec4( clamp( 1.0 - sum * 2.6 / float( AO_N ), 0.0, 1.0 ), z, 0.0, 1.0 );
        }`, { AO_N: Q.ao });
      this.mBlur = mk({ tA: T(), uD: V2() }, `uniform highp sampler2D tA; uniform vec2 uD;
        void main() { vec2 c = texture2D( tA, vUv ).rg; float s = c.r, w = 1.0, invD = -1.442695 / ( 0.04 + c.g * 0.012 );
          for ( int i = -3; i <= 3; i ++ ) { if ( i == 0 ) continue; vec2 q = texture2D( tA, vUv + uD * float( i ) ).rg; float k = exp2( abs( q.g - c.g ) * invD ) * ( 1.0 - 0.18 * abs( float( i ) ) ); s += q.r * k; w += k; }
          gl_FragColor = vec4( s / w, c.g, 0.0, 1.0 ); }`);
    }
    // luz volumétrica: cuánto aire iluminado por el sol hay hasta cada punto, mirando las cascadas 1 y 2
    if (Q.vol) this.mVol = mk({ ...this.U, ...MIST, uBeam: V2(), uMOn: T(0), uVOn: T(0), tZ: T(), uCW: T(new THREE.Matrix4()), tS1: T(), tS2: T(), uM1: T(new THREE.Matrix4()), uM2: T(new THREE.Matrix4()), uHz: T(new THREE.Vector3()), uFr: T(0) }, `uniform highp sampler2D tZ; uniform highp sampler2DShadow tS1, tS2; uniform mat4 uCW, uM1, uM2; uniform vec3 uHz; uniform vec2 uBeam; uniform float uMOn, uVOn; ${DEPTH} ${IGN} ${MIST_GLSL}
      void main() { float z = texture2D( tZ, vUv ).r; vec3 v = vpos( vUv, 1.0 ); float k = length( v ), L = min( z * k, 170.0 ), j = ign( gl_FragCoord.xy ), s = 0.0, pt = 0.0, invN = 1.0 / float( VOL_N ); vec3 d = mat3( uCW ) * ( v / k ), o = uCW[ 3 ].xyz;
        if ( uVOn > 0.0 ) { vec3 o1 = ( uM1 * vec4( o, 1.0 ) ).xyz, d1 = mat3( uM1 ) * d, o2 = ( uM2 * vec4( o, 1.0 ) ).xyz, d2 = mat3( uM2 ) * d;
          for ( int i = 0; i < VOL_N; i ++ ) { float fi = float( i ), f1 = ( fi + 1.0 ) * invN, f = ( fi + j ) * invN, t1 = L * f1 * sqrt( f1 ), t = L * f * sqrt( f ); float py = o.y + d.y * t, vis = 1.0;
            vec3 c = o1 + d1 * t; vec2 e = abs( c.xy - 0.5 );
            if ( max( max( e.x, e.y ), abs( c.z - 0.5 ) * ${ alongK( Q.canopyLight ? 0 : 1 ) } ) < 0.48 ) vis = texture( tS1, c ); else { c = o2 + d2 * t; e = abs( c.xy - 0.5 ); if ( max( e.x, e.y ) < 0.49 && c.z > 0.0 && c.z < 1.0 ) vis = texture( tS2, c ); }
            ${Q.canopyLight ? `
            // Proyección paralela al sol. La sombra real recorta la luz y el
            // ruido rompe los haces en filamentos estables al mover la cámara.
            vec3 p = o + d*t;
            vec2 uv = (p.xz - p.y * uBeam) * .043;
            vec3 strands = textureLod(tMn,uv*.86,0.).rgb;
            float streak = dot(strands,vec3(.57,.32,.11));
            float height = py - textureLod(tMh, (p.xz-uMb.xy)*uMb.zw, 0.).r;
            float air = (1.-smoothstep(8.,30.,height))*(1.-smoothstep(22.,88.,t));
            float shaft = 0.;
            for (int k = 0; k < 4; k++) {
              vec3 delta = p - uOpenings[k];
              vec2 q = delta.xz - delta.y * uBeam;
              float radius = length(q);
              // Huecos entre ramas que proyectan haces paralelos y desiguales.
              vec2 pair = vec2(length(q-vec2(-2.8,.9)),length(q-vec2(2.6,-1.7)));
              float rays = 1.-smoothstep(.47,2.1,radius);
              rays += dot(1.-smoothstep(vec2(.26),vec2(1.9,1.5),pair),vec2(.83,.64));
              shaft += (rays+.11*(1.-smoothstep(.5,6.6,radius))) * (1.-smoothstep(14.,26.,delta.y))
                     * smoothstep(-1.,3.,delta.y);
            }
            float breakup = smoothstep(.39,.61,streak);
            // Una pequeña componente difusa para los claros. La luz directa
            // se recorta con las dos primeras cascadas de sombra del sol.
            float transmitted = .31 + .69 * vis;
            vis *= .25 + air * (.27 + 3.2 * breakup);
            // Al atravesar el claro no llenar la vista con un velo blanco.
            float range = smoothstep(1.,12.,t) * (1.-smoothstep(72.,110.,t));
            vis += transmitted * shaft * (5.4 + 30.*breakup) * range;` : ''}
            s += vis * ( t1 - pt ) * exp2( - max( 0.0, py - uHz.x ) * uHz.y * 1.442695 ); pt = t1; } }
        gl_FragColor = vec4( s / 170.0, z, uMOn > 0.0 ? mistTo( o, d, min( z * k, 520.0 ), j ) : 0.0, 1.0 ); }`, { VOL_N: Q.vol });
    if (Q.canopyLight) {
      this.openings = Array.from({ length: 4 }, () => new THREE.Vector3(1e5, 0, 1e5));
      this.mVol.uniforms.uOpenings = T(this.openings);
      this.mVol.fragmentShader = 'uniform vec3 uOpenings[4];\n' + this.mVol.fragmentShader;
    }
    if (Q.vol) this.mBlurV = mk({ tA: T(), uD: V2() }, `uniform highp sampler2D tA; uniform vec2 uD;
      void main() { vec3 c = texture2D( tA, vUv ).rgb; vec2 s = c.rb; float w = 1.0, invD = -1.442695 / ( 0.04 + c.g * 0.03 );
        for ( int i = -3; i <= 3; i ++ ) { if ( i == 0 ) continue; vec3 q = texture2D( tA, vUv + uD * float( i ) ).rgb; float k = exp2( abs( q.g - c.g ) * invD ) * ( 1.0 - 0.18 * abs( float( i ) ) ); s += q.rb * k; w += k; }
        s /= w; gl_FragColor = vec4( s.x, c.g, s.y, 1.0 ); }`);
    // aplica la oclusión (solo a la luz indirecta: alfa = parte directa) y limita los brillos sueltos
    this.mRes = mk({ ...this.U, ...FLOODS, uAtm: { value: ATM }, tC: T(), tD: T(), tA: T(), uTx: V2(), uVTx: V2(), uCW: T(new THREE.Matrix4()), uAir: T(0), tV: T(), uVol: T(new THREE.Vector4()), uSunD: T(new THREE.Vector3()), uMOn: T(0), uMc: T(new THREE.Vector3()), uHot: V2() }, `uniform vec2 uHot; uniform float uMOn; uniform vec3 uMc; uniform highp sampler2D tV; uniform vec4 uVol; uniform vec3 uSunD; uniform vec2 uVTx; uniform vec4 uAtm[ 6 ]; uniform mat4 uCW; uniform float uAir; ${FLOOD_GLSL}
      vec3 airGlow( vec3 v, float len ) { vec3 o = uCW[ 3 ].xyz; float s = 0.0;
        for ( int i = 0; i < 8; i ++ ) { float I = uFlP[ i ].w; if ( I <= 0.0 ) continue; vec3 q = uFlP[ i ].xyz - o; float b = dot( q, v ), h2 = max( 0.0, dot( q, q ) - b * b ), h = sqrt( h2 + 0.9 );
          float a = ( atan( ( len - b ) / h ) + atan( b / h ) ) / h; vec3 n = ( o + v * clamp( b, 0.0, len ) - uFlP[ i ].xyz ); float c = dot( n / ( length( n ) + 1e-3 ), uFlD[ i ].xyz ), f = 0.12 + 0.88 * smoothstep( -0.1, 0.75, c + 0.9 * exp( - h2 * 0.35 ) ); s += I * a * f; }
        return uFlC * s; }
      uniform sampler2D tC; uniform highp sampler2D tD; uniform highp sampler2D tA; uniform vec2 uTx; ${DEPTH}
      void main() { vec4 c = texelFetch( tC, ivec2( gl_FragCoord.xy ), 0 ); vec3 col = min( max( c.rgb, vec3( 0.0 ) ), vec3( 60.0 ) );
        float z = lin( texelFetch( tD, ivec2( gl_FragCoord.xy ), 0 ).r );
        if ( uHot.x > 0.0 && z > 70.0 ) {   // el aire caliente dobla la luz: ondas que suben despacio, solo a ras de suelo y de lejos
          vec3 hd = normalize( mat3( uCW ) * vpos( vUv, 1.0 ) ); float hk = uHot.x * smoothstep( 70.0, 420.0, z ) * exp( - max( 0.0, abs( hd.y + 0.004 ) - 0.006 ) * 60.0 ) * uProj.y * 0.5 / uTx.y * 2.0;   // píxeles por radián
          if ( hk > 1.0 ) { vec2 hq = vec2( hd.x / ( abs( hd.z ) + 1e-3 ), hd.y ) * 420.0; float ht = uHot.y; vec2 ho = vec2( sin( hq.y * 2.3 - ht * 7.0 + sin( hq.x * 1.7 + ht * 1.3 ) * 1.6 ) + 0.6 * sin( hq.y * 5.1 - ht * 11.0 + hq.x * 2.9 ), 0.7 * sin( hq.x * 2.1 + hq.y * 1.1 - ht * 5.0 ) ) * hk * 0.00022;
            vec2 hp = gl_FragCoord.xy + ho - 0.5, hf = fract( hp ); ivec2 hi = ivec2( floor( hp ) ), hm = textureSize( tC, 0 ) - 1;
            #define HC( a, b ) min( texelFetch( tC, clamp( hi + ivec2( a, b ), ivec2( 0 ), hm ), 0 ).rgb, vec3( 60.0 ) )
            col = max( mix( mix( HC( 0, 0 ), HC( 1, 0 ), hf.x ), mix( HC( 0, 1 ), HC( 1, 1 ), hf.x ), hf.y ), vec3( 0.0 ) ); } }
        #ifdef AO
        vec2 q = vUv / uTx - 0.5, f = fract( q ), b = ( floor( q ) + 0.5 ) * uTx; float s = 0.0, w = 1e-4, invZa = -1.442695 / ( 0.03 + z * 0.02 );
        for ( int i = 0; i < 4; i ++ ) { vec2 o = vec2( float( i & 1 ), float( i >> 1 ) ), k2 = mix( 1.0 - f, f, o ); vec2 a = texture2D( tA, b + o * uTx ).rg; float k = k2.x * k2.y * exp2( abs( a.g - z ) * invZa ) + 1e-5; s += a.r * k; w += k; }
        col *= mix( ${Q.canopyLight ? '(s + 1e-4) / w' : 's / w'}, 1.0, clamp( c.a, 0.0, 1.0 ) * 0.85 );
        #endif
        #ifdef VOL
        if ( uVol.w > 0.0 || uMOn > 0.0 ) { vec2 q = vUv / uVTx - 0.5, f = fract( q ), b = ( floor( q ) + 0.5 ) * uVTx; vec2 s = vec2( 0.0 ); float w = 1e-4, invZv = -1.442695 / ( 0.05 + z * 0.05 );
          for ( int i = 0; i < 4; i ++ ) { vec2 o = vec2( float( i & 1 ), float( i >> 1 ) ), k2 = mix( 1.0 - f, f, o ); vec3 a = texture2D( tV, b + o * uVTx ).rgb; float k = k2.x * k2.y * exp2( abs( a.g - z ) * invZv ) + 1e-5; s += a.rb * k; w += k; } s /= ${Q.canopyLight ? 'max(4e-5,w - 1e-4)' : 'w'};
          vec3 vd = normalize( mat3( uCW ) * vpos( vUv, 1.0 ) ); float m = dot( vd, uSunD ), g = ${Q.canopyLight ? '0.61' : '0.72'}, dp = 1.0 + g * g - 2.0 * g * m, ph = 0.0796 * ( ( 1.0 - g * g ) / ( dp * sqrt( dp ) ) * 0.75 + 0.25 ); col += uVol.rgb * uVol.w * ph * ${Q.canopyLight ? 'vec3(1.13,1.015,.82) * (s.x/(1.+.16*s.x))' : 's.x'};
          if ( uMOn > 0.0 ) { float c = 0.5 + 0.5 * dot( normalize( vd.xz + 1e-5 ), normalize( uAtm[ 2 ].xz + 1e-5 ) ); col = mix( mix( uAtm[ 1 ].rgb, uAtm[ 0 ].rgb, c * c * c ) + uMc * ( 0.3 + 0.6 * ph ), col, exp( - s.y ) ); } }
        #endif
        if ( uAir > 0.0 ) { vec3 q = vpos( vUv, min( z, 900.0 ) ); float L = length( q ); col += airGlow( mat3( uCW ) * ( q / L ), L ) * uAir; }
        gl_FragColor = vec4( col, max( c.a - 1.0, 0.0 ) ); }`, { ...(Q.ao ? { AO: '' } : {}), ...(Q.vol ? { VOL: '' } : {}) });
    // velocidad en pantalla: el mundo se mueve con la cámara y cada coche, además, con lo suyo
    if (Q.mb) {
      const mats = () => ({ value: Array.from({ length: MAXC }, () => new THREE.Matrix4()) });
      this.mVel = mk({ ...this.U, tZ: T(), uInv: T(new THREE.Matrix4()), uPrev: T(new THREE.Matrix4()), uCI: mats(), uCP: mats(), uN: T(0), uK: T(1), uHero: T(1) }, `uniform highp sampler2D tZ; uniform mat4 uInv, uPrev, uCI[ ${MAXC} ], uCP[ ${MAXC} ]; uniform int uN; uniform float uK, uHero; ${DEPTH}
        void main() { float z = texture2D( tZ, vUv ).r; vec4 w = uInv * vec4( vpos( vUv, z ), 1.0 ), pw = w; float hk = 1.0;
          for ( int i = 0; i < ${MAXC}; i ++ ) { if ( i >= uN ) break; vec3 l = ( uCI[ i ] * w ).xyz; if ( abs( l.x ) < 1.15 && l.y > 0.03 && l.y < 1.35 && abs( l.z ) < 3.9 ) { pw = uCP[ i ] * vec4( l, 1.0 ); if ( i == 0 ) hk = uHero; break; } }
          vec3 a = vpos( vUv, z ), q = mix( a, ( uPrev * pw ).xyz, uK ); q.z = min( q.z, -0.25 ); vec2 v = vUv - ( q.xy * uProj.xy / - q.z * 0.5 + 0.5 ); v *= hk; float m = length( v ); v *= min( 1.0, 0.045 / max( m, 1e-5 ) );
          gl_FragColor = vec4( v, z, 1.0 ); }`);
      this.mMB = mk({ tC: T(), tV: T(), uPx: V2(), uKv: T(0) }, `uniform sampler2D tC; uniform highp sampler2D tV; uniform vec2 uPx; uniform float uKv; ${IGN}
        vec3 vel( vec2 u ) { vec4 t = texture2D( tV, u ); if ( uKv <= 0.0 ) return t.xyz; vec2 v = t.xy * uKv * min( t.w, 1.0 ); return vec3( v * min( 1.0, 0.045 / max( length( v ), 1e-5 ) ), t.z ); }   // uKv: la velocidad viene de la reconstrucción
        void main() { vec3 v = vel( vUv ); vec3 c = texture2D( tC, vUv ).rgb; if ( length( v.xy * uPx ) < 0.8 ) { gl_FragColor = vec4( c, 1.0 ); return; }
          float j = ign( gl_FragCoord.xy ) - 0.5, W = 1.0; vec3 s = c; float sp = length( v.xy );
          for ( int i = 0; i < MB_N; i ++ ) { float t = ( float( i ) + 0.5 + j ) / float( MB_N ) - 0.5; vec2 u = vUv + v.xy * t; vec3 q = vel( u );
            float k = q.z > v.z * 0.97 - 0.3 ? 1.0 : clamp( 1.0 - length( q.xy - v.xy ) / ( sp * 0.6 ), 0.0, 1.0 ); s += texture2D( tC, clamp( u, vec2( 0.0 ), vec2( 1.0 ) ) ).rgb * k; W += k; }
          gl_FragColor = vec4( s / W, 1.0 ); }`, { MB_N: Q.mb });
      this.carPrev = new Map();
    }
    // bloom: bajar con 13 tomas y subir con filtro de tienda
    this.mDown = mk({ tC: T(), uTx: V2(), uFirst: T(0) }, `uniform sampler2D tC; uniform vec2 uTx; uniform float uFirst;
      vec3 s( float x, float y ) { vec3 c = texture2D( tC, vUv + vec2( x, y ) * uTx ).rgb; return uFirst > 0.5 ? c / ( 1.0 + max( c.r, max( c.g, c.b ) ) * 0.12 ) : c; }
      void main() { vec3 c = s( 0.0, 0.0 ) * 0.125 + ( s( -1.0, -1.0 ) + s( 1.0, -1.0 ) + s( -1.0, 1.0 ) + s( 1.0, 1.0 ) ) * 0.125 + ( s( -2.0, -2.0 ) + s( 2.0, -2.0 ) + s( -2.0, 2.0 ) + s( 2.0, 2.0 ) ) * 0.03125 + ( s( -2.0, 0.0 ) + s( 2.0, 0.0 ) + s( 0.0, -2.0 ) + s( 0.0, 2.0 ) ) * 0.0625;
        gl_FragColor = vec4( c, 1.0 ); }`);
    this.mUp = mk({ tC: T(), tB: T(), uTx: V2(), uK: T(0.6) }, `uniform sampler2D tC, tB; uniform vec2 uTx; uniform float uK;
      vec3 s( float x, float y ) { return texture2D( tC, vUv + vec2( x, y ) * uTx ).rgb; }
      void main() { vec3 c = ( s( 0.0, 0.0 ) * 4.0 + ( s( -1.0, 0.0 ) + s( 1.0, 0.0 ) + s( 0.0, -1.0 ) + s( 0.0, 1.0 ) ) * 2.0 + s( -1.0, -1.0 ) + s( 1.0, -1.0 ) + s( -1.0, 1.0 ) + s( 1.0, 1.0 ) ) / 16.0; gl_FragColor = vec4( mix( texture2D( tB, vUv ).rgb, c, uK ), 1.0 ); }`);
    // exposición: media logarítmica de la escena (pesa más el centro), suavizada en el tiempo
    this.mLum = mk({ tC: T(), tP: T(), uK: T(1) }, `uniform sampler2D tC; uniform highp sampler2D tP; uniform float uK;
      void main() { float s = 0.0, w = 0.0; for ( int y = 0; y < 10; y ++ ) for ( int x = 0; x < 12; x ++ ) { vec2 u = ( vec2( float( x ), float( y ) ) + 0.5 ) / vec2( 12.0, 10.0 ); float k = 0.35 + exp( - dot( u - vec2( 0.5, 0.42 ), u - vec2( 0.5, 0.42 ) ) * 7.0 ); s += log2( max( dot( texture2D( tC, u ).rgb, vec3( 0.2126, 0.7152, 0.0722 ) ), 1e-3 ) ) * k; w += k; }
        gl_FragColor = vec4( mix( texture2D( tP, vec2( 0.5 ) ).r, s / w, uK ), 0.0, 0.0, 1.0 ); }`);
    const g = grade; this.grade = g;
    this.mOut = mk({ tC: T(), tB: T(), tL: T(), uExp: T(1), uAuto: T(new THREE.Vector4(-2.35, 0.55, -1.1, 1.1)), uG: T(new THREE.Vector4(g.contrast, g.sat, g.temp, g.vig)), uSh: T(new THREE.Vector3(...g.shadows)), uLi: T(new THREE.Vector3(...g.lights)), uBloom: T(g.bloom), uFlash: T(0), uLens: T(new THREE.Vector4()), uMood: T(0) }, `uniform sampler2D tC, tB; uniform highp sampler2D tL; uniform float uExp, uBloom, uFlash, uMood; uniform vec4 uLens;   // agua, aire, tiempo, proporción
      vec4 h4( vec2 p ) { vec4 q = fract( vec4( p.xyxy ) * vec4( 0.1031, 0.1030, 0.0973, 0.1099 ) ); q += dot( q, q.wzxy + 33.33 ); return fract( ( q.xxyz + q.yzzw ) * q.zywx ); }
      // gotas en la lente: xy desvío de la imagen (como una lupa del revés), z cuánta gota hay
      vec3 lens( vec2 uv ) { vec2 p = ( uv - 0.5 ) * vec2( uLens.w, 1.0 ); vec3 o = vec3( 0.0 );
        for ( int k = 0; k < 3; k ++ ) { float S = k == 0 ? 5.5 : k == 1 ? 12.0 : 27.0; vec2 g = p * S + float( k ) * 7.7, c = floor( g ); vec4 h = h4( c + float( k ) * 31.0 ); float cy = uLens.z * ( 0.1 + 0.16 * h.w ) + h.z * 9.0, t = fract( cy ); h = h4( c + floor( cy ) * 3.7 + float( k ) * 31.0 );
          if ( h.x > uLens.x * ( k == 2 ? 0.6 : k == 1 ? 0.38 : 0.22 ) || ( k == 0 && uLens.x < 0.3 ) ) continue; vec2 m = 0.5 + ( h.yz - 0.5 ) * 0.5, dir = normalize( p + vec2( 0.0, 0.25 ) + 1e-3 ); m += dir * uLens.y * t * t * 0.45;   // con velocidad, el aire las empuja hacia fuera
          float r = ( 0.09 + 0.17 * h.w ) * smoothstep( 0.0, 0.06, t ) * ( 1.0 - smoothstep( 0.55, 1.0, t ) * 0.8 ), mg = r * 1.5 + 0.03; m = clamp( m, mg, 1.0 - mg );
          vec2 q = fract( g ) - m; q -= dir * dot( q, dir ) * uLens.y * 0.35; q.x *= 1.0 + 0.25 * sin( q.y * 14.0 + h.w * 30.0 ); float d = length( q ) / max( r, 1e-3 );
          if ( d < 1.0 ) { float e = 1.0 - smoothstep( 0.82, 1.0, d ); o.xy = mix( o.xy, - q / max( r, 1e-3 ) * d * ( 0.16 / S * 2.4 + 0.03 ), e ); o.z = max( o.z, e ); } }
        return o; }
       uniform vec4 uAuto, uG; uniform vec3 uSh, uLi;
      vec3 agx( vec3 c ) {   // AgX (ajuste polinómico de Benjamin Wrensch), entrada lineal sRGB
        c = mat3( 0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104 ) * c;
        c = clamp( ( log2( max( c, 1e-10 ) ) + 12.47393 ) / 16.5, 0.0, 1.0 ); vec3 x2 = c * c, x4 = x2 * x2;
        return 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + 0.4298 * x2 + 0.1191 * c - 0.00232; }
      vec3 agxEnd( vec3 c ) { return mat3( 1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116 ) * c; }
      void main() {
        vec2 uv = vUv; float dr = 0.0; if ( uLens.x > 0.004 ) { vec3 L = lens( vUv ); dr = L.z; uv = clamp( vUv + L.xy, 0.002, 0.998 ); }
        vec3 c = mix( texture2D( tC, uv ).rgb, texture2D( tB, uv ).rgb, uBloom ); if ( uLens.x > 0.004 ) { vec3 fb = texture2D( tB, vUv ).rgb; c = mix( c, fb, 0.12 * uLens.x * ( 1.0 - dr ) ) * ( 1.0 + 0.1 * dr ); }
        if ( vSun > 0.002 ) {   // el sol de cara: velo de luz en la óptica, estrella del diafragma y unos reflejos tenues
          vec2 a = vec2( uLens.w, 1.0 ), p = ( vUv - 0.5 ) * a, s = ( uSunP.xy - 0.5 ) * a, dd = p - s; float r = length( dd ), an = atan( dd.y, dd.x );
          vec3 f = uSunC * ( 0.045 * exp( - r * 2.6 ) + 0.22 * exp( - r * 15.0 ) + 0.16 * exp( - r * 9.0 ) * pow( abs( cos( an * 4.0 + 0.6 ) ), 60.0 ) );
          for ( int i = 0; i < 5; i ++ ) { float fi = float( i ), k = i == 0 ? 0.42 : i == 1 ? -0.35 : i == 2 ? -0.62 : i == 3 ? -1.05 : -1.5, R = i == 0 ? 0.05 : i == 1 ? 0.028 : i == 2 ? 0.075 : i == 3 ? 0.04 : 0.15; float q = length( p - s * k ) / R;
            f += uSunC * vec3( 0.7 + 0.3 * sin( fi * 2.1 ), 0.85, 0.7 + 0.3 * cos( fi * 1.7 ) ) * 0.0095 * smoothstep( 1.0, 0.9, q ) * ( 0.35 + 0.65 * q * q ); }
          c += f * vSun * ( 1.0 + 2.0 * dr ); }
        float ev = clamp( ( uAuto.x - texture2D( tL, vec2( 0.5 ) ).r ) * uAuto.y, uAuto.z, uAuto.w );
        c *= uExp * exp2( ev + 0.42 * uMood ) * vec3( 1.0 + uG.z * ( 1.0 - 0.8 * uMood ) - 0.02 * uMood, 1.0, 1.0 - uG.z * ( 1.0 - 0.8 * uMood ) + 0.015 * uMood );
        vec2 q = vUv - 0.5; c *= 1.0 - uG.w * smoothstep( 0.12, 0.62, dot( q, q ) * 1.3 );
        c = agx( c );
        float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); c *= mix( uSh, mix( uLi, vec3( 1.0 ), 0.7 * uMood ), smoothstep( 0.1, 0.75, l ) );
        c = pow( max( c, 0.0 ), vec3( ( 1.34 + 0.32 * uMood ) * uG.x ) ); l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); c = l + ( c - l ) * 1.28 * uG.y;   // «punchy»: AgX pelado sale lavado
        c = clamp( agxEnd( c ) * 1.085 - 0.022, 0.0, 1.0 );   // (ya en curva de pantalla)
        c = mix( c, vec3( 1.0 ), uFlash );
        gl_FragColor = vec4( c, dot( c, vec3( 0.299, 0.587, 0.114 ) ) ); }`);
    this.mOut.vertexShader = `varying vec2 vUv; varying float vSun; uniform highp sampler2D tZ; uniform vec4 uSunP; uniform float uFarS;   // cuánto disco se ve: se mira la profundidad alrededor
      void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 0.0, 1.0 ); vSun = 0.0; if ( uSunP.z <= 0.0 ) return;
        for ( int i = 0; i < 24; i ++ ) { float a = float( i ) * 2.39996, r = 0.011 * sqrt( ( float( i ) + 0.5 ) / 24.0 ); vec2 u = uSunP.xy + vec2( cos( a ) / uSunP.w, sin( a ) ) * r; if ( min( u.x, u.y ) > 0.0 && max( u.x, u.y ) < 1.0 ) vSun += step( uFarS, textureLod( tZ, u, 0.0 ).r ) / 24.0; }
        vSun *= uSunP.z; }`;
    this.mOut.fragmentShader = 'varying float vSun; uniform vec4 uSunP; uniform vec3 uSunC;\n' + this.mOut.fragmentShader; Object.assign(this.mOut.uniforms, { tZ: T(), uFarS: T(1e4), uSunP: T(new THREE.Vector4()), uSunC: T(new THREE.Vector3()) });
    this.mEnd = mk({ tC: T(), uTx: V2(), uT: T(0) }, `uniform sampler2D tC; uniform vec2 uTx; uniform float uT; ${HASH}
      void main() {
        vec4 M = texture2D( tC, vUv ); vec3 c = M.rgb;
        #ifdef FXAA
        float nw = texture2D( tC, vUv + vec2( -0.5, 0.5 ) * uTx * 1.0 ).a, ne = texture2D( tC, vUv + vec2( 0.5, 0.5 ) * uTx ).a, sw = texture2D( tC, vUv + vec2( -0.5, -0.5 ) * uTx ).a, se = texture2D( tC, vUv + vec2( 0.5, -0.5 ) * uTx ).a;
        float mx = max( M.a, max( max( nw, ne ), max( sw, se ) ) ), mn = min( M.a, min( min( nw, ne ), min( sw, se ) ) );
        if ( mx - mn > max( 0.07, mx * 0.16 ) ) {
          vec2 d = vec2( - ( nw + ne - sw - se ), nw + sw - ne - se ); float rd = 1.0 / ( min( abs( d.x ), abs( d.y ) ) + max( ( nw + ne + sw + se ) * 0.03, 0.0078 ) ); d = clamp( d * rd, -6.0, 6.0 ) * uTx;
          vec3 a = 0.5 * ( texture2D( tC, vUv + d * ( 1.0 / 3.0 - 0.5 ) ).rgb + texture2D( tC, vUv + d * ( 2.0 / 3.0 - 0.5 ) ).rgb ), b = a * 0.5 + 0.25 * ( texture2D( tC, vUv - d * 0.5 ).rgb + texture2D( tC, vUv + d * 0.5 ).rgb );
          float lb = dot( b, vec3( 0.299, 0.587, 0.114 ) ); c = lb < mn || lb > mx ? a : b;
        }
        #endif
        #ifdef NITIDO
        { vec3 a = texelFetch( tC, ivec2( gl_FragCoord.xy ) + ivec2( 0, 1 ), 0 ).rgb, b = texelFetch( tC, ivec2( gl_FragCoord.xy ) - ivec2( 0, 1 ), 0 ).rgb, d = texelFetch( tC, ivec2( gl_FragCoord.xy ) + ivec2( 1, 0 ), 0 ).rgb, e = texelFetch( tC, ivec2( gl_FragCoord.xy ) - ivec2( 1, 0 ), 0 ).rgb;
          vec3 mn = min( min( min( a, b ), min( d, e ) ), c ), mx = max( max( max( a, b ), max( d, e ) ), c ), k = - 0.16 * sqrt( clamp( min( mn, 1.0 - mx ) / max( mx, 1e-3 ), 0.0, 1.0 ) ); c = clamp( ( c + ( a + b + d + e ) * k ) / ( 1.0 + 4.0 * k ), mn, mx ); }
        #endif
        uvec3 hs = uvec3( gl_FragCoord.xy, uint( uT * 60.0 ) ); float n = hash( hs ) + hash( hs + 77u ) - 1.0;
        c += n * ( 0.006 + 0.012 * ( 1.0 - M.a ) * M.a );
        gl_FragColor = vec4( c, 1.0 ); }`, Q.taa ? { NITIDO: '' } : Q.fxaa ? { FXAA: '' } : {});
    this.temporal = new Temporal(this, mk, DEPTH);
  }
  setSize(w, h) {
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h; this.dispose(); const Q = this.Q, H = THREE.HalfFloatType, W = w, L = h; if (Q.taa) { w = Math.round(w * Q.taa); h = Math.round(h * Q.taa); } this.lw = w; this.lh = h;   // (W, L: la imagen; w, h: la escena)
    const rt = (a, b, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, a), Math.max(1, b), { depthBuffer: false, type: H, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
    const N = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    this.hdr = rt(w, h, { depthBuffer: true, samples: Q.taa ? 0 : Q.msaa, ...N }); this.hdr.depthTexture = new THREE.DepthTexture(w, h, this.rev ? THREE.FloatType : THREE.UnsignedIntType);
    const hw = w >> 1, hh = h >> 1, qw = w >> 2, qh = h >> 2;
    this.z = rt(hw, hh, { type: THREE.FloatType, format: THREE.RedFormat, ...N });
    if (Q.ao) this.ao = [0, 1].map(() => rt(hw, hh, { format: THREE.RGFormat, ...N }));
    if (Q.vol) this.vol = [0, 1].map(() => rt(qw, qh, { ...N }));
    this.col = rt(W, L); if (Q.mb) { this.vel = rt(hw, hh, N); this.mbt = rt(W, L); }
    this.low = this.lows = this.move = this.moves = this.hist = null; if (Q.taa) { this.lows = [0, 1, 2].map(() => rt(w, h, N)); this.low = this.lows[0]; this.moves = [0, 1, 2].map(() => rt(w, h)); this.move = this.moves[0]; this.hist = [0, 1].map(() => rt(W, L)); }
    this.ldr = rt(W, L, { type: THREE.UnsignedByteType });
    this.mips = []; let a = W >> 1, b = L >> 1; for (let i = 0; i < Q.bloom; i++) { this.mips.push([rt(a, b, { type: H }), i < Q.bloom - 1 ? rt(a, b, { type: H }) : null]); a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); }
    if (!this.lum) { this.lum = [0, 1].map(() => rt(1, 1, { type: THREE.FloatType, format: THREE.RedFormat, ...N })); this.lumNew = true; }
    this.hasPrev = false;
  }
  heroBlur(root, camera, dt) {   // el coche que va con la cámara (persecución, a bordo) sale nítido; el que pasa por delante, con su barrido
    const p = this.carPrev0; if (!p || p.root !== root) return 1; const v = p.a.setFromMatrixPosition(root.matrixWorld).applyMatrix4(camera.matrixWorldInverse).distanceTo(p.v) / dt;
    return Math.min(1, Math.max(0, (v - 9) / 16)); }
  dispose() { for (const t of [this.hdr, this.z, ...(this.ao || []), ...(this.vol || []), this.col, ...(this.lows || []), ...(this.moves || []), ...(this.hist || []), this.vel, this.mbt, this.ldr, ...(this.mips || []).flat()]) { t?.depthTexture?.dispose(); t?.dispose(); } }
  pass(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  // la escena ya está dibujada en this.hdr
  run(camera, dt, cars, cut) {
    const r = this.r, P = camera.projectionMatrix.elements, ac = r.autoClear, sm = r.shadowMap.autoUpdate; r.autoClear = false; r.shadowMap.autoUpdate = false; this.time = (this.time + dt) % 1000;
    this.U.uProj.value.set(P[0], P[5], P[10], P[14]);   // (n = (P22·z + P32) / -z  ->  -z = P32 / (n + P22))
    const set = (m, o) => { for (const k in o) { const u = m.uniforms[k]; if (u.value?.isVector2) u.value.set(o[k][0], o[k][1]); else u.value = o[k]; } return m; };
    const tx = [1 / this.z.width, 1 / this.z.height], D = this.hdr.depthTexture;
    if (this.Q.ao || this.Q.mb || this.Q.ssr || this.Q.taa || this.Q.vol || this.soft) this.pass(set(this.mZ, { tD: D }), this.z);
    if (this.Q.ao) {
      this.pass(set(this.mAO, { tZ: this.z.texture, uTx: tx }), this.ao[0]);
      this.pass(set(this.mBlur, { tA: this.ao[0].texture, uD: [tx[0], 0] }), this.ao[1]); this.pass(set(this.mBlur, { tA: this.ao[1].texture, uD: [0, tx[1]] }), this.ao[0]);
    }
    this.mRes.uniforms.uCW.value.copy(camera.matrixWorld); const S = this.sun, vk = this.Q.vol && S && this.shaft > 0 && S.lights[2].shadow.map ? this.shaft : 0, mk = this.Q.vol && S && S.lights[2].shadow.map && MIST.tMh.value && this.mist > 2e-5 ? this.mist : 0; this.mRes.uniforms.uVol.value.w = 0; this.mRes.uniforms.uMOn.value = mk ? 1 : 0;
    if (vk || mk) {
      this.mVol.uniforms.uMOn.value = mk ? 1 : 0; this.mVol.uniforms.uVOn.value = vk ? 1 : 0; MIST.uMk.value.set(mk, this.mistH || 5, ATM[19] * 1.1, ATM[19] * 0.5);
      const first = this.Q.canopyLight ? 0 : 1;
      const u = this.mVol.uniforms, a = S.lights[first], b = S.lights[first + 1], vtx = [1 / this.vol[0].width, 1 / this.vol[0].height];
      if (this.Q.canopyLight) u.uBeam.value.set(S.dir.x / S.dir.y, S.dir.z / S.dir.y);
      u.uCW.value.copy(camera.matrixWorld); u.uM1.value.copy(a.shadow.matrix); u.uM2.value.copy(b.shadow.matrix); u.uHz.value.set(this.Q.canopyLight ? 100 : ATM[12], 1 / 30, 0); u.tS1.value = a.shadow.map.depthTexture; u.tS2.value = b.shadow.map.depthTexture;
      this.pass(set(this.mVol, { tZ: this.z.texture }), this.vol[0]); this.pass(set(this.mBlurV, { tA: this.vol[0].texture, uD: [vtx[0], 0] }), this.vol[1]); this.pass(set(this.mBlurV, { tA: this.vol[1].texture, uD: [0, vtx[1]] }), this.vol[0]);
      const c = a.color, I = a.intensity; this.mRes.uniforms.uVol.value.set(c.r * I, c.g * I, c.b * I, vk * 170); this.mRes.uniforms.uMc.value.set(c.r, c.g, c.b).multiplyScalar(I * 0.2); this.mRes.uniforms.uSunD.value.copy(S.dir); this.mRes.uniforms.tV.value = this.vol[0].texture; this.mRes.uniforms.uVTx.value.set(vtx[0], vtx[1]);
    }
    const full = this.col; if (this.low) this.col = this.low;   // hasta la reconstrucción, todo va al tamaño de la escena
    this.pass(set(this.mRes, { uHot: [this.Q.ao ? Math.max(0, -ATM[20]) : 0, this.time], tC: this.hdr.texture, tD: D, tA: this.ao ? this.ao[0].texture : null, uTx: tx, uAir: ATM[20] > 0.5 ? 2.2e-5 + 1.1e-4 * this.rain : 0 }), this.col);
    this.soft?.draw(this, camera);   // humo, polvo y agua levantada, a media resolución (js/show/soft.js)
    if (this.low) { this.col = full; this.temporal.run(camera, cars, cut, dt); }
    this.dof?.draw(this, camera);    // enfoque de la cámara (js/show/dof.js)
    let col = this.col;
    if (this.Q.mb) {
      const vp = camera.matrixWorldInverse, u = this.mVel.uniforms, near = [];
      for (const root of cars || []) { const d = root.position.distanceToSquared(camera.position); if (d < 160000) near.push([d, root]); }
      near.sort((a, b) => a[0] - b[0]); let n = 0;
      for (const [, root] of near.slice(0, MAXC)) { const pv = this.carPrev.get(root); u.uCI.value[n].copy(root.matrixWorld).invert(); u.uCP.value[n].copy(pv && !cut ? pv : root.matrixWorld); n++; }
      for (const root of cars || []) { const m = this.carPrev.get(root); if (m) m.copy(root.matrixWorld); else this.carPrev.set(root, root.matrixWorld.clone()); }
      if (this.hasPrev && !cut && dt > 1e-4) {
        const kv = Math.min(1, this.shutter / dt); if (!this.low) set(this.mVel, { tZ: this.z.texture, uN: n, uK: Math.min(1, this.shutter / dt), uHero: near.length ? this.heroBlur(near[0][1], camera, dt) : 1 });
        u.uInv.value.copy(camera.matrixWorld); u.uPrev.value.copy(this.prevVP);
        if (!this.low) this.pass(this.mVel, this.vel); this.pass(set(this.mMB, { tC: this.col.texture, uKv: this.low ? kv : 0, tV: this.low ? this.move.texture : this.vel.texture, uPx: [this.w, this.h] }), this.mbt); col = this.mbt;
      }
      if (near.length) { const p = this.carPrev0 || (this.carPrev0 = { a: new THREE.Vector3(), v: new THREE.Vector3() }); p.root = near[0][1]; p.v.setFromMatrixPosition(p.root.matrixWorld).applyMatrix4(vp); }
      this.prevVP.copy(vp);
    }
    this.hasPrev = true;
    let src = col;
    for (let i = 0; i < this.mips.length; i++) { const d = this.mips[i][0]; this.pass(set(this.mDown, { tC: src.texture, uTx: [1 / src.width, 1 / src.height], uFirst: i ? 0 : 1 }), d); src = d; }
    const last = this.mips.length - 1; let up = this.mips[last][0];
    this.pass(set(this.mLum, { tC: this.mips[Math.min(3, last)][0].texture, tP: this.lum[0].texture, uK: this.lumNew || cut ? 1 : 1 - Math.exp(-dt * 1.8) }), this.lum[1]); this.lum.reverse(); this.lumNew = false;
    for (let i = last - 1; i >= 0; i--) { this.pass(set(this.mUp, { tC: up.texture, tB: this.mips[i][0].texture, uTx: [1 / up.width, 1 / up.height] }), this.mips[i][1]); up = this.mips[i][1]; }
    { const u = this.mOut.uniforms, p = u.uSunP.value; p.z = 0;
      if (S && this.z && (this.Q.ao || this.Q.mb || this.Q.ssr) && ATM[20] < 0.5 && this.mood < 0.6) {
        const v = SV.copy(S.dir).transformDirection(camera.matrixWorldInverse), l = S.lights[0];
        if (v.z < -0.05) { p.set(0.5 + 0.5 * P[0] * v.x / -v.z, 0.5 + 0.5 * P[5] * v.y / -v.z, Math.max(0, 1 - this.mood * 1.7), this.w / this.h); u.uSunC.value.set(l.color.r, l.color.g, l.color.b).multiplyScalar(l.intensity); u.tZ.value = this.z.texture; u.uFarS.value = Math.min(59000, camera.far * 0.96); }
      } }
    // Integrar el flujo de aire evita que al frenar las gotas recorran su vida al revés.
    this.lensTime += dt * (1 + 2.5 * this.lensAir);
    this.mOut.uniforms.uLens.value.set(this.lens, this.lensAir, this.lensTime, this.w / this.h);
    this.pass(set(this.mOut, { tC: col.texture, tB: up.texture, tL: this.lum[0].texture, uExp: this.exposure * 2 ** this.grade.ev, uMood: ATM[20] > 0.5 ? this.mood * 0.3 : this.mood }), this.ldr);
    this.pass(set(this.mEnd, { tC: this.ldr.texture, uTx: [1 / this.w, 1 / this.h], uT: this.time }), null);
    r.autoClear = ac; r.shadowMap.autoUpdate = sm;
  }
}
