// Parches globales a los shaders de three: TODOS los materiales (los de este juego y los que haga cada hilo) pasan por aquí
// sin tener que llamar a nada. Hay que importarlo antes de crear ningún material (lo hace js/render/index.js).
//   · niebla -> perspectiva aérea con bruma por altura, del color del cielo real en esa dirección
//   · sol    -> una sola luz con 3 cascadas de sombra anidadas (light.js) y sombras de nubes que se mueven
//   · mojado -> con lluvia, toda superficie que mira hacia arriba se oscurece y brilla (defines: { NO_WET: '' } para excluirse)
//   · alfa   -> los opacos guardan en alfa qué parte de su luz es directa: la oclusión ambiental solo apaga la indirecta
import * as THREE from 'three';
import { alongK, STEP } from './light.js';

// datos comunes a todos los shaders, compartidos por referencia (three copia los uniformes de cada material, pero una
// Float32Array la deja tal cual: se escribe aquí una vez por fotograma y llega a todos)
//  0 color de la bruma hacia el sol, densidad de bruma (1/m)      3 altura base, sombra de nubes 0..1, viento x, z
//  1 color de la bruma al lado contrario, densidad del aire (1/m)  4 mojado, agua en la trazada, lluvia ahora, tiempo (s)
//  2 dirección del sol, 1/altura de la bruma                       5 noche 0/1, luz dentro del túnel, brillo del sol, relámpago 0..1
export const ATM = new Float32Array(24);

// textura de ruido fBM repetible de 256×256 para nubes y manchas MACRO (1 lectura en vez de 12 sin() o 8 hashes por píxel)
const CLOUD_TEX = (() => {
  const N = 256, d = new Uint8Array(N * N);
  const h = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const n2 = (x, y, p) => {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const x0 = ((ix % p) + p) % p, x1 = (x0 + 1) % p, y0 = ((iy % p) + p) % p, y1 = (y0 + 1) % p;
    return (h(x0, y0) * (1 - ux) + h(x1, y0) * ux) * (1 - uy) + (h(x0, y1) * (1 - ux) + h(x1, y1) * ux) * uy;
  };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / N, v = j / N;
    const val = n2(u * 8, v * 8, 8) * 0.6 + n2(u * 16 + 7.1, v * 16 + 7.1, 16) * 0.28 + n2(u * 32 + 3.7, v * 32 + 3.7, 32) * 0.12;
    d[j * N + i] = Math.min(255, Math.max(0, Math.round(val * 255)));
  }
  const t = new THREE.DataTexture(d, N, N, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  t.clone = () => t;
  return t;
})();
export const CLOUD = { tCloud: { value: CLOUD_TEX } };

const DECL = `#ifndef U_ATM
#define U_ATM
uniform vec4 uAtm[6];
uniform sampler2D tCloud;
#endif
`;
const C = THREE.ShaderChunk;
// de los mapas de sombra solo se lee la profundidad: sin escribir también el color
THREE.Object3D.prototype.onBeforeShadow = (_r, _o, _c, _s, _g, m) => { m.colorWrite = false; };

// ---------------------------------------------------------------- niebla
C.fog_pars_vertex = `#ifdef USE_FOG
varying vec3 vFogW;
#endif
`;
C.fog_vertex = `#ifdef USE_FOG
vFogW = mvPosition.xyz * mat3( viewMatrix );
#endif
`;
C.fog_pars_fragment = `#ifdef USE_FOG
${DECL}
uniform vec3 fogColor; uniform float fogNear, fogFar;
varying vec3 vFogW;
vec3 atmColor( vec3 dir ) {
  float c = 0.5 + 0.5 * dot( normalize( vec3( dir.x, 0.0, dir.z ) + 1e-5 ), normalize( vec3( uAtm[2].x, 0.0, uAtm[2].z ) + 1e-5 ) );
  return mix( uAtm[1].rgb, uAtm[0].rgb, c * c * c );
}
// cuánta luz deja pasar el aire hasta un punto (w: vector desde la cámara, en metros)
vec3 atmT( vec3 w ) {
  float L = length( w ), f = uAtm[2].w, k = w.y * f;
  float h = exp( - clamp( ( cameraPosition.y - uAtm[3].x ) * f, -2.0, 30.0 ) ) * ( abs( k ) > 1e-3 ? ( 1.0 - exp( - clamp( k, -8.0, 30.0 ) ) ) / k : 1.0 );
  return exp( - ( L * uAtm[1].w * vec3( 0.55, 0.85, 1.35 ) + L * h * uAtm[0].w ) );
}
#endif
`;
C.fog_fragment = `#ifdef USE_FOG
{ vec3 aT = atmT( vFogW ); gl_FragColor.rgb = gl_FragColor.rgb * aT + atmColor( vFogW ) * ( 1.0 - aT ); }
#endif
`;

// ---------------------------------------------------------------- sol: cascadas anidadas (0 la más fina, dentro de 1, dentro de 2)
C.shadowmap_pars_fragment += `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 3 && defined( SHADOWMAP_TYPE_PCF )
${DECL}
float csmTap( sampler2DShadow m, vec3 c, float o ) {
  float h = o * 0.55;
  return ( texture( m, c + vec3( -h, -h, 0.0 ) ) + texture( m, c + vec3( h, -h, 0.0 ) ) + texture( m, c + vec3( -h, h, 0.0 ) ) + texture( m, c + vec3( h, h, 0.0 ) ) ) * 0.25;
}
// peso de una cascada: 1 dentro, 0 antes de su borde. a: dónde empieza a irse; k: lo mismo a lo largo del rayo de sol (alongK)
float csmIn( vec3 c, float a, float k ) { vec3 e = abs( c - 0.5 ); return 1.0 - smoothstep( a, 0.485, max( max( e.x, e.y ), e.z * k ) ); }
// la lejana se pinta a saltos, pero su borde sigue al centro de ahora (light.js lo deja en shadowIntensity): repintarla no se ve
float csmFar( vec3 c ) { vec2 e = abs( c.xy - 0.5 - vec2( directionalLightShadows[ 1 ].shadowIntensity, directionalLightShadows[ 2 ].shadowIntensity ) );
  return ( c.z <= 0.0 || c.z >= 1.0 ) ? 0.0 : 1.0 - smoothstep( 0.34, ${ ( 0.49 - STEP / 2 ).toFixed( 3 ) }, max( e.x, e.y ) ); }
vec3 csmC( vec4 c, float b ) {
  #ifdef USE_REVERSED_DEPTH_BUFFER
  return vec3( c.xy, c.z - b );
  #else
  return vec3( c.xy, c.z + b );
  #endif
}
// 0 a la sombra, 1 al sol (vp: posición en el espacio de la cámara)
float sunShadow( vec3 vp ) {
  float s = 1.0, w, left = 1.0, acc = 0.0; vec3 c;
  // En bosque denso, repartir el cambio de resolución cercano en 7 m.
  float blend = directionalLightShadows[ 0 ].shadowIntensity;
  c = csmC( vDirectionalShadowCoord[ 0 ], directionalLightShadows[ 0 ].shadowBias ); w = csmIn( c, mix( 0.31, 0.455, blend ), ${ alongK( 0 ) } );
  if ( w > 0.0 ) { acc += w * csmTap( directionalShadowMap[ 0 ], c, directionalLightShadows[ 0 ].shadowRadius / directionalLightShadows[ 0 ].shadowMapSize.x ); left -= w; }
  if ( left > 0.001 ) {
    c = csmC( vDirectionalShadowCoord[ 1 ], directionalLightShadows[ 1 ].shadowBias ); w = csmIn( c, 0.435, ${ alongK( 1 ) } ) * left;
    if ( w > 0.0 ) { acc += w * csmTap( directionalShadowMap[ 1 ], c, directionalLightShadows[ 1 ].shadowRadius / directionalLightShadows[ 1 ].shadowMapSize.x ); left -= w; }
    if ( left > 0.001 ) {
      c = csmC( vDirectionalShadowCoord[ 2 ], directionalLightShadows[ 2 ].shadowBias ); w = csmFar( c ) * left;
      if ( w > 0.0 ) { acc += w * csmTap( directionalShadowMap[ 2 ], c, directionalLightShadows[ 2 ].shadowRadius / directionalLightShadows[ 2 ].shadowMapSize.x ); left -= w; }
    }
  }
  s = acc + left;
  if ( uAtm[3].y > 0.0 && s > 0.0 ) {   // nubes que pasan por encima
    vec3 wp = cameraPosition + vp * mat3( viewMatrix ); vec2 q = ( wp.xz - uAtm[2].xz / max( 0.15, uAtm[2].y ) * wp.y + uAtm[3].zw ) / 3360.0;
    float n = textureLod( tCloud, q, 0.0 ).r;
    s *= 1.0 - uAtm[3].y * smoothstep( 0.5, 0.68, n );
  }
  return s;
}
#endif
`;
{
  const src = C.lights_fragment_begin, a = src.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'), b = src.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
  if (a < 0 || b < 0) throw new Error('three ha cambiado lights_fragment_begin: revisa js/render/chunks.js');
  C.lights_fragment_begin = src.slice(0, a) + `
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct ) && defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 3 && defined( SHADOWMAP_TYPE_PCF )
  DirectionalLight directionalLight = directionalLights[ 0 ];
  getDirectionalLightInfo( directionalLight, directLight );
  // de espaldas al sol no llega nada: ni se miran las sombras (salvo lo que se ilumina por otra normal o a través)
  #if defined( SUN_WRAP ) || defined( SSS ) || defined( USE_SHEEN )
  #define SUN_LIT receiveShadow
  #elif defined( USE_CLEARCOAT )
  #define SUN_LIT ( receiveShadow && ( dot( geometryNormal, directLight.direction ) > 0.0 || dot( geometryClearcoatNormal, directLight.direction ) > 0.0 ) )
  #else
  #define SUN_LIT ( receiveShadow && dot( geometryNormal, directLight.direction ) > 0.0 )
  #endif
  #ifdef NIGHT_MAP   // la luz llega de varias torres: ninguna sombra es negra (las de los coches, en nightcars.js)
  if ( SUN_LIT ) directLight.color *= mix( 0.3, 1.0, sunShadow( geometryPosition ) );
  #else
  if ( SUN_LIT ) directLight.color *= sunShadow( geometryPosition );
  #endif
  #ifdef NIGHT_MAP
  vec2 nLit = nightLit( cameraPosition + geometryPosition * mat3( viewMatrix ) ); directLight.color *= nLit.x;
  #endif
  #ifdef NIGHT_MAP
  #define NIGHT_ON
  #endif
  vec3 dSpc = reflectedLight.directSpecular;
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  reflectedLight.directSpecular = mix( dSpc, reflectedLight.directSpecular, smoothstep( 0.05, 0.45, uAtm[5].z ) );   // (con el cielo cerrado no hay disco que se refleje en el agua)
  #ifdef SSS   // hojas, hierba, telas: el sol las atraviesa y a contraluz brillan (defines: { SSS: '0.8' })
  { float sB = saturate( - dot( geometryNormal, directLight.direction ) ), sV = pow( saturate( - dot( geometryViewDir, directLight.direction ) ), 5.0 );
    reflectedLight.directDiffuse += directLight.color * pow( diffuseColor.rgb, vec3( 0.75 ) ) * ( sB * 0.55 + sV * 0.5 ) * float( SSS ) * RECIPROCAL_PI; }
  #endif
#else
` + src.slice(a, b) + '#endif\n' + src.slice(b);
}

// ---------------------------------------------------------------- suelo y objetos mojados
C.lights_physical_fragment = `
#if defined( STANDARD ) && ! defined( NO_WET )
if ( uAtm[4].x > 0.0 ) {
  float wUp = ( vec4( normal, 0.0 ) * viewMatrix ).y, wK = uAtm[4].x * smoothstep( -0.3, 0.55, wUp );
  diffuseColor.rgb *= 1.0 - 0.52 * wK * smoothstep( 0.25, 0.8, roughnessFactor ) * ( 1.0 - metalnessFactor );
  roughnessFactor = mix( roughnessFactor, min( roughnessFactor, 0.12 + 0.35 * roughnessFactor ), wK );
  #ifdef USE_NORMALMAP   // relieve más fino que el píxel (chapas, gradas): a mate, o el agua dibuja aguas
  { vec3 nX = dFdx( normal ), nY = dFdy( normal ); roughnessFactor = sqrt( sqrt( pow( roughnessFactor, 4.0 ) + min( 0.35, 1.6 * ( dot( nX, nX ) + dot( nY, nY ) ) ) ) ); roughnessFactor = min( roughnessFactor, 1.0 ); }
  #endif
}
#endif
` + C.lights_physical_fragment;

// ---------------------------------------------------------------- gotas de lluvia en la pintura de los coches (de cerca)
// Necesita vPoint: el punto en metros del propio coche (js/car/materials.js). Gotas quietas y regueros que el aire empuja hacia atrás.
C.clearcoat_normal_fragment_maps += `
#ifdef CAR_BEADS
if ( uAtm[4].x > 0.02 && uAtm[5].y > 0.5 ) {
  float bD = length( vViewPosition ), bF = min( 1.0, uAtm[4].x * 1.6 ) * ( 1.0 - smoothstep( 4.5, 10.0, bD ) );
  if ( bF > 0.0 ) {
    vec3 bN = abs( cross( dFdx( vPoint ), dFdy( vPoint ) ) ); vec2 bP = bN.y > 0.8 * max( bN.x, bN.z ) ? vPoint.xz : bN.x > bN.z ? vPoint.yz : vPoint.xy, bG = vec2( 0.0 ); float bw = length( fwidth( bP ) ), bM = 0.0;
    for ( int k = 0; k < 3; k ++ ) {
      vec2 S = k == 0 ? vec2( 0.024 ) : k == 1 ? vec2( 0.0125 ) : vec2( 0.03, 0.14 ), q = bP; float al = 1.0 - smoothstep( 0.35, 0.9, bw / S.x ); if ( al <= 0.0 ) continue;
      if ( k == 2 ) { float c = floor( q.x / S.x ); q.y += uAtm[4].w * ( 0.25 + 0.6 * sfHash( ivec2( int( c ), 7 ) ) ); q.x += 0.004 * sin( q.y * 34.0 + c ); }
      ivec2 c = ivec2( floor( q / S ) ); float h = sfHash( c + k * 57 ); if ( h > ( k == 2 ? 0.5 : 0.8 ) * bF ) continue;
      vec2 o = ( vec2( 0.3 ) + 0.4 * vec2( sfHash( c + 11 ), sfHash( c + 23 ) ) ) * S, v = ( fract( q / S ) * S - o ); float r = S.x * ( 0.14 + 0.2 * sfHash( c + 31 ) );
      if ( k == 2 ) { v.y = v.y > 0.0 ? v.y * 0.5 : v.y; v.y *= v.y > 0.0 ? 0.16 : 1.0; }   // cabeza redonda y cola que se afina
      float e = dot( v, v ) / ( r * r ); if ( e < 1.0 ) { bG = v / r * ( 1.15 - 0.35 * e ) * al; bM = max( bM, al ); }
    }
    if ( bM > 0.0 ) {
      vec3 px = - dFdx( vViewPosition ), py = - dFdy( vViewPosition ); vec2 qx = dFdx( bP ), qy = dFdy( bP ); float dt = qx.x * qy.y - qy.x * qx.y; dt = dt < 0.0 ? min( dt, -1e-12 ) : max( dt, 1e-12 );
      vec3 tU = normalize( ( px * qy.y - py * qx.y ) / dt + 1e-9 ), tV = normalize( ( py * qx.x - px * qy.x ) / dt + 1e-9 );
      clearcoatNormal = normalize( clearcoatNormal + ( tU * bG.x + tV * bG.y ) * bF ); normal = normalize( mix( normal, clearcoatNormal, 0.35 ) );
    }
  }
}
#endif
`;

// ---------------------------------------------------------------- materiales de la biblioteca (materials.js)
//   PACK      la textura de normales lleva la rugosidad en el azul       WUV m  coordenadas de mundo: la textura mide m metros,
//   SSS k     luz a través (hojas, telas)
//   MACRO k   manchas grandes y segunda escala: rompe la repetición             proyectada por el eje que más mira la cara
C.uv_pars_fragment += `
#if defined( WUV ) || defined( MACRO )
uniform vec2 uSurf;
#endif
#ifdef WUV
vec2 sfUv = vec2( 0.0 );
#define vMapUv sfUv
#define vNormalMapUv sfUv
#endif
`;
C.clipping_planes_fragment += `
#ifdef WUV
{ vec3 sfP = cameraPosition + vFogW, sfN = abs( vec4( normalize( vNormal ), 0.0 ) * viewMatrix ).xyz;
  sfUv = ( sfN.y > max( sfN.x, sfN.z ) ? sfP.xz : sfN.x > sfN.z ? sfP.zy : sfP.xy ) * uSurf.x; }
#endif
`;
C.map_fragment += `
#if defined( MACRO ) && defined( USE_MAP )
{ vec2 mU = vMapUv; vec3 mB = texture2D( map, mU.yx * 0.23 + 0.37 ).rgb / max( vec3( 0.02 ), textureLod( map, vec2( 0.5 ), 12.0 ).rgb );
  float mN = textureLod( tCloud, mU * 0.0089, 0.0 ).r;
  diffuseColor.rgb *= mix( vec3( 1.0 ), mB, 0.45 ) * ( 1.0 + uSurf.y * ( mN - 0.5 ) * 2.0 ); }
#endif
`;
C.roughnessmap_fragment += `
#if defined( PACK ) && defined( USE_NORMALMAP )
roughnessFactor *= texture2D( normalMap, vNormalMapUv ).b;
#endif
`;

// ---------------------------------------------------------------- reflejos de pantalla para suelos mojados (defines: { SSR: '' })
// Sigue el rayo reflejado por la profundidad del fotograma anterior; donde no hay dato, queda el reflejo del cielo.
export const SHOT = { tShot: { value: null }, uShot: { value: 0 } };   // el fotograma anterior: lo que sale en las pantallas gigantes
export const SSR = { tSsrC: { value: null }, tSsrB: { value: null }, tSsrZ: { value: null }, uSsrV: { value: new THREE.Matrix4() }, uSsrP: { value: new THREE.Vector4() }, uSsrOn: { value: 0 } };
C.lights_physical_pars_fragment += `
#ifdef SSR
uniform sampler2D tSsrC, tSsrB; uniform highp sampler2D tSsrZ; uniform mat4 uSsrV; uniform vec4 uSsrP; uniform float uSsrOn;
// P y R en el mundo. Pasos iguales en la pantalla (1/z es lineal en ella); devuelve color y cuánto fiarse
vec4 ssr( vec3 P, vec3 R, float rough ) {
  if ( uSsrOn < 0.5 || rough > 0.55 ) return vec4( 0.0 );
  vec3 o = ( uSsrV * vec4( P, 1.0 ) ).xyz, r = mat3( uSsrV ) * R; float D = length( o ); o += r * ( 0.04 + 0.003 * D );
  float T = 40.0 + D * 1.5; if ( o.z + r.z * T > -0.3 ) T = ( -0.3 - o.z ) / r.z; if ( T <= 0.0 ) return vec4( 0.0 );
  vec3 e = o + r * T; vec2 a = o.xy * uSsrP.xy / - o.z * 0.5 + 0.5, d = e.xy * uSsrP.xy / - e.z * 0.5 + 0.5 - a; float ia = 1.0 / - o.z, ib = 1.0 / - e.z;
  vec2 dd = vec2( abs( d.x ) < 1e-5 ? 1e-5 : d.x, abs( d.y ) < 1e-5 ? 1e-5 : d.y ), q = ( step( vec2( 0.0 ), dd ) - a ) / dd; float S = min( min( 1.0, 0.7 / length( d ) ), min( q.x, q.y ) );
  float j = fract( 52.9829189 * fract( dot( gl_FragCoord.xy + 5.588238 * mod( floor( uAtm[4].w * 60.0 ), 64.0 ), vec2( 0.06711056, 0.00583715 ) ) ) ), pf = 0.0, pz = - o.z;
  for ( int i = 0; i < SSR_N; i ++ ) {
    float f = ( float( i ) + 0.5 + 0.5 * j ) / float( SSR_N ); f = S * f * ( 0.35 + 0.65 * f ); float z = 1.0 / mix( ia, ib, f ), h = textureLod( tSsrZ, a + d * f, 0.0 ).r, dz = z - h;
    if ( dz > 0.0 && dz < 0.5 + 0.02 * z + abs( z - pz ) * 1.2 ) {
      float lo = pf, hi = f; for ( int k = 0; k < 5; k ++ ) { float m = 0.5 * ( lo + hi ); if ( 1.0 / mix( ia, ib, m ) > textureLod( tSsrZ, a + d * m, 0.0 ).r ) hi = m; else lo = m; }
      vec2 u = a + d * hi; float hz = textureLod( tSsrZ, u, 0.0 ).r; vec3 H = vec3( ( u * 2.0 - 1.0 ) / uSsrP.xy * hz, - hz ) - uSsrV[ 3 ].xyz; float hy = dot( uSsrV[ 1 ].xyz, H ), rs = abs( 1.0 / mix( ia, ib, hi ) - hz ) / ( 0.5 + 0.06 * hz );   // rs: lo lejos que se quedó del objeto (si pasa por detrás, no es un choque)
      if ( rs < 1.0 && hy > P.y + 0.06 + 0.0025 * D ) {   // (si no, es el propio suelo)
        vec2 ed = smoothstep( vec2( 0.0 ), vec2( 0.07 ), u ) * smoothstep( vec2( 0.0 ), vec2( 0.07 ), 1.0 - u ); float Lh = length( H - P ), bl = clamp( rough * 2.6 * ( 0.35 + 0.13 * Lh ), 0.0, 1.0 ), sy = 0.006 + 0.034 * bl;
        vec3 sharp = textureLod( tSsrC, u, 0.0 ).rgb, soft = ( textureLod( tSsrB, u, 0.0 ).rgb * 2.0 + textureLod( tSsrB, u + vec2( 0.0, sy ), 0.0 ).rgb * 1.4 + textureLod( tSsrB, u - vec2( 0.0, sy ), 0.0 ).rgb * 1.4 + textureLod( tSsrB, u + vec2( 0.0, sy * 2.0 ), 0.0 ).rgb * 0.6 + textureLod( tSsrB, u - vec2( 0.0, sy * 2.0 ), 0.0 ).rgb * 0.6 ) / 6.0;
        return vec4( mix( sharp, soft, smoothstep( 0.0, 0.35, bl ) ), ed.x * ed.y * ( 1.0 - smoothstep( 0.5, 1.0, rs ) ) * ( 1.0 - smoothstep( 0.38, 0.55, rough ) ) * smoothstep( 0.06, 0.2 + 0.004 * D, hy - P.y ) );
      }
    }
    pf = f; pz = z;
  }
  return vec4( 0.0 );
}
#endif
`;
C.lights_fragment_maps = C.lights_fragment_maps.replace('radiance += iblRadiance;', `
  #ifdef NIGHT_ON
  iblRadiance *= nLit.y;
  #endif
  #ifdef TUNNEL_MAP
  vec3 tnP = cameraPosition + geometryPosition * mat3( viewMatrix ); Tn tn = tnAt( tnP );
  if ( tn.k > 0.0 ) iblRadiance = mix( iblRadiance, tnRad( tn, ( vec4( reflect( - geometryViewDir, geometryNormal ), 0.0 ) * viewMatrix ).xyz, material.roughness ), tn.k );
  #endif
  #ifdef SSR
  vec4 sC = vec4( 0.0 ); if ( ssrWet > 0.01 ) {
    #ifdef SSR_NRM
    vec3 sR = reflect( normalize( vFogW ), ssrNrm );
    #else
    vec3 sR = ( vec4( reflect( - geometryViewDir, geometryNormal ), 0.0 ) * viewMatrix ).xyz;
    #endif
    sR.y = max( sR.y, 0.015 ); sC = ssr( cameraPosition + vFogW, normalize( sR ), material.roughness ); sC.rgb *= sC.a; }
  { vec2 qf = 0.5 - mod( floor( gl_FragCoord.xy ), 2.0 ); sC += dFdx( sC ) * qf.x; sC += dFdy( sC ) * qf.y; sC = max( sC, 0.0 ); }   // media de cada bloque de 2x2 píxeles: el tramado de los rayos no se ve
  iblRadiance = iblRadiance * ( 1.0 - min( 1.0, sC.a ) * ssrWet ) + sC.rgb * ssrWet;
  #endif
  radiance += iblRadiance;`).replace('clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );', `vec3 ccR = getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );
    #ifdef NIGHT_ON
    ccR *= nLit.y;
    #endif
    #ifdef TUNNEL_MAP
    if ( tn.k > 0.0 ) ccR = mix( ccR, tnRad( tn, ( vec4( reflect( - geometryViewDir, geometryClearcoatNormal ), 0.0 ) * viewMatrix ).xyz, material.clearcoatRoughness ), tn.k );
    #endif
    clearcoatRadiance += ccR;`) + `
#if defined( TUNNEL_MAP ) && defined( RE_IndirectDiffuse )
{ Tn tk = tnAt( cameraPosition + geometryPosition * mat3( viewMatrix ) ); if ( tk.k > 0.0 ) irradiance = mix( irradiance, tnE( tk, ( vec4( geometryNormal, 0.0 ) * viewMatrix ).xyz ), tk.k ); }
#endif
#if defined( NIGHT_ON ) && defined( RE_IndirectDiffuse )
  irradiance *= nLit.y;
#endif
`;

// ---------------------------------------------------------------- noche: mapa de la luz de los focos (floods.js lo calcula)
// De noche la luz direccional hace de focos; este mapa dice cuánta llega a cada sitio: charcos bajo las torres, oscuridad fuera.
export const NIGHT = { tNl: { value: null }, uNl: { value: new Float32Array(8) } };   // x0, z0, 1/ancho, 1/fondo · y0, 1/alto, mínimo del ambiente, -
let nightOn = false;
export function setNight(on) {   // antes de compilar nada
  if (on === nightOn) return; nightOn = on;
  C.common = on ? '#define NIGHT_MAP\n' + C.common : C.common.replace('#define NIGHT_MAP\n', '');
}

// ---------------------------------------------------------------- alfa = fracción de luz directa (post.js: oclusión ambiental)
C.opaque_fragment = `
#ifdef OPAQUE
  #ifdef STANDARD
  { vec3 kD = reflectedLight.directDiffuse + reflectedLight.directSpecular + totalEmissiveRadiance, kI = reflectedLight.indirectDiffuse + reflectedLight.indirectSpecular * 0.5;
    diffuseColor.a = clamp( ( kD.r + kD.g + kD.b ) / max( 1e-4, kD.r + kD.g + kD.b + kI.r + kI.g + kI.b ), 0.0, 1.0 ); }
  #else
  diffuseColor.a = 1.0;
  #endif
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
#ifdef PANTALLA
diffuseColor.a = 1.8;   // imagen que cambia sola: la reconstrucción temporal la renueva antes (temporal.js)
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );
`;
C.common = C.common + '\n' + DECL + `
#ifndef SF_NOISE
#define SF_NOISE
float sfHash( ivec2 p ) { uvec2 v = uvec2( p ) * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; return float( ( v.x ^ ( v.x >> 16u ) ) & 0xffffu ) / 65535.0; }
float sfNoise( vec2 p ) { ivec2 i = ivec2( floor( p ) ); vec2 f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( sfHash( i ), sfHash( i + ivec2( 1, 0 ) ), f.x ), mix( sfHash( i + ivec2( 0, 1 ) ), sfHash( i + ivec2( 1, 1 ) ), f.x ), f.y ); }
#endif
`;

// ---------------------------------------------------------------- túneles: dentro no hay cielo; alumbran sus dos filas de lámparas
// La textura guarda el marco del túnel en cada punto: s (desde el centro), d, rumbo y altura del techo (tunnel.js)
export const TUNNEL = { tTn: { value: null }, uTn: { value: new Float32Array(16) } };   // x0, z0, 1/ancho, 1/fondo · largo, alto, separación de filas, paso · color y fuerza, medio ancho · largo y medio ancho de cada lámpara
export function setTunnel() { if (!C.common.includes('#define TUNNEL_MAP\n')) C.common = '#define TUNNEL_MAP\n' + C.common; }

C.lights_pars_begin = `
#ifdef TUNNEL_MAP
uniform highp sampler2D tTn; uniform vec4 uTn[4];
struct Tn { vec3 q; vec2 h; float k; };   // q: d, metros hasta el techo, s; h: rumbo; k: 0 fuera (o en la boca) .. 1 dentro
Tn tnAt( vec3 p ) {
  vec4 t = textureLod( tTn, ( p.xz - uTn[0].xy ) * uTn[0].zw, 0.0 ); float e = uTn[1].x * 0.5 - abs( t.r ); Tn o; o.q = vec3( t.g, t.a - p.y, t.r ); o.h = vec2( cos( t.b ), sin( t.b ) );
  o.k = e > 0.0 && o.q.y > -0.4 && o.q.y < uTn[1].y + 2.5 && abs( t.g ) < uTn[2].w + 0.8 ? 1.0 - exp( - e / 9.0 ) : 0.0; return o;
}
vec3 tnLoc( Tn t, vec3 v ) { return vec3( v.x * t.h.x - v.z * t.h.y, v.y, v.x * t.h.y + v.z * t.h.x ); }   // a lo ancho, arriba, a lo largo
// luz que llega a una cara (irradiancia): dos líneas de lámparas y el rebote de las paredes
vec3 tnE( Tn t, vec3 n ) {
  vec3 l = tnLoc( t, n ); float s = 0.0;
  for ( int i = 0; i < 2; i ++ ) { vec2 v = vec2( ( i == 0 ? - uTn[1].z : uTn[1].z ) - t.q.x, max( t.q.y, 0.15 ) ); float r = length( v ), c = dot( l.xy, v ) / r; s += ( max( c, 0.0 ) * 0.85 + 0.09 * ( 1.0 + c ) ) * max( 0.0, v.y / r + 0.12 ) / ( r + 0.6 ); }
  return uTn[2].rgb * ( s * ( 1.0 + 0.12 * cos( t.q.z / uTn[1].w * 6.2831853 ) ) + 0.05 + 0.03 * l.y );
}
// lo que se ve en el reflejo: techo oscuro con las lámparas pasando, y paredes claras
vec3 tnRad( Tn t, vec3 r, float rough ) {
  vec3 l = tnLoc( t, r ), q = t.q; float up = max( l.y, 1e-3 ), tc = max( q.y, 0.05 ) / up, tw = max( 0.0, uTn[2].w - sign( l.x ) * q.x ) / max( abs( l.x ), 1e-3 ), wall = smoothstep( -0.15, 0.15, ( tc - tw ) / ( tc + tw ) ), d = min( tc, tw );
  float a = rough * rough, bl = 0.04 + a * d * 0.9, hy = q.y - l.y * tw; vec3 c = uTn[2].rgb * mix( 0.035, mix( 0.2, 0.11, smoothstep( 2.0, 6.0, hy ) ), wall );
  if ( l.y > 0.0 ) {
    float x = abs( abs( q.x + l.x * tc ) - uTn[1].z ), z = ( fract( ( q.z + l.z * tc + uTn[3].z ) / uTn[1].w ) - 0.5 ) * uTn[1].w; float bz = bl;
    float m = smoothstep( uTn[3].y + bl, uTn[3].y - bl * 0.5, x ) * mix( smoothstep( uTn[3].x + bz, uTn[3].x - bz * 0.5, abs( z ) ), 2.0 * uTn[3].x / uTn[1].w, smoothstep( 0.5, 2.0, bz ) );
    m *= uTn[3].y / ( uTn[3].y + bl * 0.8 ); c += uTn[2].rgb * 3.4 * m * ( 1.0 - wall ) * exp( - tc * 0.012 );
  }
  return c;
}
#endif
#ifdef NIGHT_MAP
uniform sampler2D tNl; uniform vec4 uNl[2];
// x: luz directa de los focos (1 = en la pista)   y: luz ambiente
vec2 nightLit( vec3 p ) {
  vec4 t = textureLod( tNl, ( p.xz - uNl[0].xy ) * uNl[0].zw, 0.0 ); float top = uNl[1].x + t.g / uNl[1].y, up = 1.0 - smoothstep( -5.0, 9.0, p.y - top );
  return vec2( max( t.r * 2.0 * up, 0.012 ), mix( uNl[1].z, 1.0, min( 1.0, t.b * 2.0 * mix( 0.35, 1.0, up ) ) ) );
}
#endif
` + C.lights_pars_begin;

THREE.UniformsLib.fog.uAtm = { value: ATM };
THREE.UniformsLib.fog.tCloud = CLOUD.tCloud;
for (const k in THREE.ShaderLib) if (THREE.ShaderLib[k].uniforms) THREE.ShaderLib[k].uniforms.uAtm = { value: ATM }, Object.assign(THREE.ShaderLib[k].uniforms, CLOUD, NIGHT, TUNNEL);
