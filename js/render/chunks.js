// Parches globales a los shaders de three: TODOS los materiales (los de este juego y los que haga cada hilo) pasan por aquí
// sin tener que llamar a nada. Hay que importarlo antes de crear ningún material (lo hace js/render/index.js).
//   · niebla -> perspectiva aérea con bruma por altura, del color del cielo real en esa dirección
//   · sol    -> una sola luz con 3 cascadas de sombra anidadas (light.js) y sombras de nubes que se mueven
//   · mojado -> con lluvia, toda superficie que mira hacia arriba se oscurece y brilla (defines: { NO_WET: '' } para excluirse)
//   · alfa   -> los opacos guardan en alfa qué parte de su luz es directa: la oclusión ambiental solo apaga la indirecta
import * as THREE from 'three';

// datos comunes a todos los shaders, compartidos por referencia (three copia los uniformes de cada material, pero una
// Float32Array la deja tal cual: se escribe aquí una vez por fotograma y llega a todos)
//  0 color de la bruma hacia el sol, densidad de bruma (1/m)      3 altura base, sombra de nubes 0..1, viento x, z
//  1 color de la bruma al lado contrario, densidad del aire (1/m)  4 mojado, agua en la trazada, lluvia ahora, tiempo (s)
//  2 dirección del sol, 1/altura de la bruma                       5 noche 0/1, luz dentro del túnel, brillo del sol, humedad del aire
export const ATM = new Float32Array(24);

const DECL = `#ifndef U_ATM
#define U_ATM
uniform vec4 uAtm[6];
#endif
`;
const C = THREE.ShaderChunk;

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
  float s = texture( m, c ) * 4.0;
  s += ( texture( m, c + vec3( o, 0.0, 0.0 ) ) + texture( m, c - vec3( o, 0.0, 0.0 ) ) + texture( m, c + vec3( 0.0, o, 0.0 ) ) + texture( m, c - vec3( 0.0, o, 0.0 ) ) ) * 2.0;
  s += texture( m, c + vec3( o, o, 0.0 ) ) + texture( m, c + vec3( -o, o, 0.0 ) ) + texture( m, c + vec3( o, -o, 0.0 ) ) + texture( m, c + vec3( -o, -o, 0.0 ) );
  return s / 16.0;
}
float csmIn( vec3 c ) { vec2 e = abs( c.xy - 0.5 ); return ( c.z <= 0.0 || c.z >= 1.0 ) ? 0.0 : 1.0 - smoothstep( 0.42, 0.485, max( e.x, e.y ) ); }
vec3 csmC( vec4 c, float b ) {
  #ifdef USE_REVERSED_DEPTH_BUFFER
  return vec3( c.xy, c.z - b );
  #else
  return vec3( c.xy, c.z + b );
  #endif
}
float csmNoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  vec4 h = fract( sin( vec4( dot( i, vec2( 127.1, 311.7 ) ), dot( i + vec2( 1.0, 0.0 ), vec2( 127.1, 311.7 ) ), dot( i + vec2( 0.0, 1.0 ), vec2( 127.1, 311.7 ) ), dot( i + 1.0, vec2( 127.1, 311.7 ) ) ) ) * 43758.5453 );
  return mix( mix( h.x, h.y, f.x ), mix( h.z, h.w, f.x ), f.y ); }
// 0 a la sombra, 1 al sol (vp: posición en el espacio de la cámara)
float sunShadow( vec3 vp ) {
  float s = 1.0, w, left = 1.0, acc = 0.0; vec3 c;
  c = csmC( vDirectionalShadowCoord[ 0 ], directionalLightShadows[ 0 ].shadowBias ); w = csmIn( c );
  if ( w > 0.0 ) { acc += w * csmTap( directionalShadowMap[ 0 ], c, directionalLightShadows[ 0 ].shadowRadius / directionalLightShadows[ 0 ].shadowMapSize.x ); left -= w; }
  if ( left > 0.001 ) {
    c = csmC( vDirectionalShadowCoord[ 1 ], directionalLightShadows[ 1 ].shadowBias ); w = csmIn( c ) * left;
    if ( w > 0.0 ) { acc += w * csmTap( directionalShadowMap[ 1 ], c, directionalLightShadows[ 1 ].shadowRadius / directionalLightShadows[ 1 ].shadowMapSize.x ); left -= w; }
    if ( left > 0.001 ) {
      c = csmC( vDirectionalShadowCoord[ 2 ], directionalLightShadows[ 2 ].shadowBias ); w = csmIn( c ) * left;
      if ( w > 0.0 ) { acc += w * csmTap( directionalShadowMap[ 2 ], c, directionalLightShadows[ 2 ].shadowRadius / directionalLightShadows[ 2 ].shadowMapSize.x ); left -= w; }
    }
  }
  s = acc + left;
  if ( uAtm[3].y > 0.0 ) {   // nubes que pasan por encima
    vec3 wp = cameraPosition + vp * mat3( viewMatrix ); vec2 q = ( wp.xz - uAtm[2].xz / max( 0.15, uAtm[2].y ) * wp.y + uAtm[3].zw ) / 420.0;
    float n = csmNoise( q ) * 0.6 + csmNoise( q * 2.3 + 7.1 ) * 0.28 + csmNoise( q * 5.1 + 3.7 ) * 0.12;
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
  if ( receiveShadow ) directLight.color *= sunShadow( geometryPosition );
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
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
}
#endif
` + C.lights_physical_fragment;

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
  float mN = sfNoise( mU * 0.071 ) * 0.6 + sfNoise( mU * 0.29 + 3.1 ) * 0.4;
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
  float j = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ), pf = 0.0, pz = - o.z;
  for ( int i = 0; i < SSR_N; i ++ ) {
    float f = ( float( i ) + 0.4 + 0.6 * j ) / float( SSR_N ); f = S * f * ( 0.35 + 0.65 * f ); float z = 1.0 / mix( ia, ib, f ), h = textureLod( tSsrZ, a + d * f, 0.0 ).r, dz = z - h;
    if ( dz > 0.0 && dz < 0.5 + 0.02 * z + abs( z - pz ) * 1.2 ) {
      float lo = pf, hi = f; for ( int k = 0; k < 5; k ++ ) { float m = 0.5 * ( lo + hi ); if ( 1.0 / mix( ia, ib, m ) > textureLod( tSsrZ, a + d * m, 0.0 ).r ) hi = m; else lo = m; }
      vec2 u = a + d * hi; float hz = textureLod( tSsrZ, u, 0.0 ).r; vec3 H = vec3( ( u * 2.0 - 1.0 ) / uSsrP.xy * hz, - hz ) - uSsrV[ 3 ].xyz; float hy = dot( uSsrV[ 1 ].xyz, H );
      if ( hy > P.y + 0.06 + 0.0025 * D ) {   // (si no, es el propio suelo)
        vec2 ed = smoothstep( vec2( 0.0 ), vec2( 0.07 ), u ) * smoothstep( vec2( 0.0 ), vec2( 0.07 ), 1.0 - u ); float Lh = length( H - P ), bl = clamp( rough * 2.6 * ( 0.35 + 0.13 * Lh ), 0.0, 1.0 ), sy = 0.006 + 0.034 * bl;
        vec3 sharp = textureLod( tSsrC, u, 0.0 ).rgb, soft = ( textureLod( tSsrB, u, 0.0 ).rgb * 2.0 + textureLod( tSsrB, u + vec2( 0.0, sy ), 0.0 ).rgb * 1.4 + textureLod( tSsrB, u - vec2( 0.0, sy ), 0.0 ).rgb * 1.4 + textureLod( tSsrB, u + vec2( 0.0, sy * 2.0 ), 0.0 ).rgb * 0.6 + textureLod( tSsrB, u - vec2( 0.0, sy * 2.0 ), 0.0 ).rgb * 0.6 ) / 6.0;
        return vec4( mix( sharp, soft, smoothstep( 0.0, 0.35, bl ) ), ed.x * ed.y * ( 1.0 - smoothstep( 0.38, 0.55, rough ) ) );
      }
    }
    pf = f; pz = z;
  }
  return vec4( 0.0 );
}
#endif
`;
C.lights_fragment_maps = C.lights_fragment_maps.replace('radiance += iblRadiance;', `#ifdef SSR
  if ( ssrWet > 0.01 ) {
    #ifdef SSR_NRM
    vec3 sR = reflect( normalize( vFogW ), ssrNrm );
    #else
    vec3 sR = ( vec4( reflect( - geometryViewDir, geometryNormal ), 0.0 ) * viewMatrix ).xyz;
    #endif
    sR.y = max( sR.y, 0.015 ); vec4 sC = ssr( cameraPosition + vFogW, normalize( sR ), material.roughness ); iblRadiance = mix( iblRadiance, sC.rgb, sC.a * ssrWet ); }
  #endif
  radiance += iblRadiance;`);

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

THREE.UniformsLib.fog.uAtm = { value: ATM };
for (const k in THREE.ShaderLib) if (THREE.ShaderLib[k].uniforms) THREE.ShaderLib[k].uniforms.uAtm = { value: ATM };
