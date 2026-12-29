// Superficie del circuito: asfalto (árido, juntas, parches, goma, frenadas, bordes sucios), líneas pintadas, pianos,
// escapatorias de hierba, grava y asfalto pintado. Un solo sombreador con variantes; todo se calcula en metros sobre el
// trazado (s, d), así que no se repite ni se estira. Con lluvia: película de agua, charcos con ondas y carril que se seca.
import * as THREE from 'three';
import { FLOODS, FLOOD_GLSL } from '../render/floods.js';
import { surf, SURF } from '../render/materials.js';
import { SSR } from '../render/chunks.js';
import { approaches } from '../nature/byways.js';
import { NEON, NEON_GLSL } from '../city/neonSuelo.js';

// carácter del asfalto de cada circuito: tono (lineal), edad 0..1 (grietas selladas y parches), polvo de los bordes
export const ROAD = {
  cascade: { tone: [0.087, 0.091, 0.097], age: 0.3, dust: [0.19, 0.17, 0.105], grass: [0.056, 0.132, 0.045], stone: [0.32, 0.31, 0.275] },
  gp: { tone: [0.098, 0.098, 0.101], age: 0.35, dust: [0.27, 0.235, 0.165], grass: [0.078, 0.122, 0.031], stone: [0.42, 0.37, 0.28] },
  urban: { tone: [0.086, 0.087, 0.091], age: 0.75, dust: [0.22, 0.21, 0.19], grass: [0.08, 0.108, 0.036], stone: [0.4, 0.38, 0.34] },
  coast: { tone: [0.108, 0.107, 0.107], age: 0.5, dust: [0.36, 0.315, 0.23], grass: [0.092, 0.122, 0.036], stone: [0.47, 0.42, 0.335] },
  mount: { tone: [0.095, 0.095, 0.1], age: 0.6, dust: [0.22, 0.2, 0.16], grass: [0.07, 0.098, 0.034], stone: [0.34, 0.33, 0.31] },
  forest: { tone: [0.09, 0.091, 0.094], age: 0.55, dust: [0.18, 0.15, 0.1], grass: [0.075, 0.094, 0.034], stone: [0.36, 0.32, 0.26] },
  neon: { tone: [0.07, 0.071, 0.076], age: 0.6, dust: [0.2, 0.19, 0.18], grass: [0.06, 0.09, 0.034], stone: [0.36, 0.35, 0.34] },
  duna: { tone: [0.112, 0.110, 0.106], age: 0.45, dust: [0.60, 0.53, 0.40], grass: [0.150, 0.160, 0.070], stone: [0.74, 0.665, 0.52] },
  night: { tone: [0.082, 0.083, 0.088], age: 0.1, dust: [0.46, 0.305, 0.175], grass: [0.45, 0.285, 0.155], stone: [0.47, 0.36, 0.25] },
};

// pista viva: agua, goma pegada y restos sueltos de la simulación (rejilla de 11 carriles × 20 m, sim.track) en una textura
export const TRK = { tTrk: { value: null }, uTrk: { value: new THREE.Vector2(0, 0) } };   // uTrk: 1/longitud, encendida
let trkA = null, trkT = 0;
/** Copia el estado de la pista a la textura, diez veces por segundo y suavizado. */
export function updateTrackState(sim, dt) {
  const g = sim.track; if (!g || (trkT -= dt) > 0) return; trkT = 0.1; const W = g.wat.length / g.n, N = g.wat.length;
  if (!trkA || trkA.g !== g) { trkA = { g, f: new Float32Array(N * 3), n: 0 }; TRK.tTrk.value?.dispose(); const t = TRK.tTrk.value = new THREE.DataTexture(new Uint8Array(N * 4), W, g.n); t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapT = THREE.RepeatWrapping; TRK.uTrk.value.set(1 / sim.T.L, 1); }
  const f = trkA.f, o = TRK.tTrk.value.image.data, k = trkA.n++ ? 0.3 : 1;
  for (let i = 0; i < N; i++) { const a = i * 3, b = i * 4; f[a] += (Math.min(1, g.wat[i] * 1.4) - f[a]) * k; f[a + 1] += (g.rub[i] - f[a + 1]) * k; f[a + 2] += (g.marb[i] - f[a + 2]) * k; o[b] = f[a] * 255; o[b + 1] = f[a + 1] * 255; o[b + 2] = f[a + 2] * 255; if (g.sand) o[b + 3] += (g.sand[i] * 255 - o[b + 3]) * (k === 1 ? 1 : 0.4); }
  TRK.tTrk.value.needsUpdate = true;
}

const PARS = `
varying vec4 vR, vQ;
uniform sampler2D tDet, tDetN; uniform vec3 uTone, uMean, uDust, uColA, uColB; uniform float uAge, uSize; uniform vec4 uR0, uR1; uniform sampler2D tTrk; uniform vec2 uTrk; float ssrWet = 0.0; vec3 ssrNrm = vec3( 0.0, 1.0, 0.0 );
float rLine( float x, float w ) { float a = fwidth( x ) * 0.75 + 1e-5; return ( 1.0 - smoothstep( w - a, w + a, abs( x ) ) ) * min( 1.0, w / a ); }
vec3 det( vec2 u ) { return texture2D( tDet, u ).rgb / uMean; }
// ondas de las gotas en el agua: anillos que se abren en celdas al azar
vec2 rings( vec2 p, float t ) { vec2 g = vec2( 0.0 ); for ( int k = 0; k < 2; k ++ ) { vec2 q = p * ( k == 0 ? 3.1 : 4.7 ) + float( k ) * 17.3; ivec2 c = ivec2( floor( q ) ); float h = sfHash( c + k * 91 ), ph = fract( t * ( 0.9 + h * 0.7 ) + h * 7.0 ); vec2 o = vec2( 0.3 + 0.4 * sfHash( c + 13 ), 0.3 + 0.4 * sfHash( c + 29 ) ), v = fract( q ) - o; float r = length( v ), x = ( r - ph * 0.42 ) * 26.0; g += v / max( r, 0.02 ) * sin( x ) * exp( - x * x * 0.22 ) * ( 1.0 - ph ) * step( h, 0.8 ); } return g; }
`;
// variables de trabajo que comparten color, rugosidad y normal
const SHADE = `
vec3 rW = cameraPosition + vFogW; vec2 rP = rW.xz; float rS = vR.x, rD = vR.y, rLo = vR.z, rBr = vR.w, rHw = vQ.x, rK = vQ.y, rE = rHw - abs( rD );
float rDist = length( vFogW ), rNear = 1.0 - smoothstep( 25.0, 90.0, rDist );
vec2 rU = rP / uSize; vec3 rN = texture2D( tDetN, rU ).rgb; float rRough = 0.9, rBump = 1.0; vec3 rAlb; vec2 rG = vec2( 0.0 );   // rG: pendiente extra (s, d)
vec3 rT = uTrk.y > 0.5 ? texture2D( tTrk, vec2( clamp( ( rD + 9.9 ) / 19.8, 0.0, 1.0 ), rS * uTrk.x ) ).rgb : vec3( mix( uAtm[4].x, uAtm[4].y, exp( - rLo * rLo / 7.5 ) ), 0.22, 0.0 );   // agua, goma, restos
float rN1 = sfNoise( rP * 0.031 ), rN2 = sfNoise( rP * 0.19 + 5.0 ), rN3 = sfNoise( rP * 1.3 + 9.0 );
`;
const ASPHALT = `
{ vec3 a = det( rU ), b = det( rU.yx * 0.31 + 0.4 );
  rAlb = uTone * mix( vec3( 1.0 ), a, 0.8 ) * mix( vec3( 1.0 ), b, 0.45 );
  rAlb *= 0.84 + 0.2 * rN1 + 0.12 * rN2;
  rAlb *= 0.94 + 0.12 * sfNoise( vec2( rD * 1.9, rS * 0.021 ) );                       // bandas de la extendedora
  float sec = rS / 173.0 + 0.35 * sfHash( ivec2( int( floor( rS / 173.0 ) ), 5 ) ); int si = int( floor( sec ) );   // tramos reasfaltados
  rAlb *= 0.9 + 0.2 * sfHash( ivec2( si, 11 ) ); float seam = fract( sec ); seam = min( seam, 1.0 - seam ) * 173.0;
  float jt = max( rLine( seam, 0.02 ), max( rLine( abs( rD ) - rHw * 0.34, 0.012 ), rLine( rD - rHw * 0.02, 0.008 ) * 0.5 ) * smoothstep( 0.25, 0.5, sfNoise( vec2( rS * 0.05, rD * 0.2 ) ) + 0.2 ) );
  rAlb *= 1.0 - 0.55 * jt;
  // parches: rectángulos con el borde sellado
  { vec2 g = vec2( rS / 19.0, rD / 5.5 + 7.0 ); ivec2 c = ivec2( floor( g ) ); float h = sfHash( c + 41 ); if ( h < uAge * 0.09 ) { vec2 f = abs( fract( g ) - 0.5 ) * vec2( 19.0, 5.5 ), hs = vec2( 2.0 + 6.5 * sfHash( c + 3 ), 0.8 + 1.7 * sfHash( c + 8 ) ), q = hs - f; float in_ = min( q.x, q.y );
      if ( in_ > -0.1 ) { float k = smoothstep( -0.02, 0.02, in_ ); rAlb = mix( rAlb, rAlb * ( h < uAge * 0.05 ? 0.72 : 1.22 ), k ); rAlb *= 1.0 - 0.55 * rLine( in_, 0.035 ); rRough -= 0.06 * k; } } }
  // grietas selladas con betún
  if ( rDist < 85.0 ) { float m = smoothstep( 0.62 - 0.22 * uAge, 0.75, sfNoise( rP * 0.017 + 31.0 ) ) * uAge * smoothstep( 85.0, 70.0, rDist ); if ( m > 0.0 ) { float c = sfNoise( rP * 0.33 ) + 0.35 * sfNoise( rP * 1.1 ) + 0.12 * sfNoise( rP * 4.0 ) - 0.73; float l = rLine( c, 0.01 ) * m; rAlb *= 1.0 - 0.6 * l; rRough -= 0.35 * l; } }
  // goma: banda ancha de la trazada, las dos huellas y vetas a lo largo
  float along_ = sfNoise( vec2( rLo * 5.0, rS * 0.04 ) ) * 0.5 + sfNoise( vec2( rLo * 13.0, rS * 0.11 + 4.0 ) ) * 0.5;
  float w = 2.1 + 1.2 * rBr, band = exp( - rLo * rLo / ( w * w ) ), tr = abs( abs( rLo ) - 0.78 ), foot = exp( - tr * tr / 0.09 );
  float rub = clamp( ( ( band * ( 0.5 + 0.3 * rK + 0.3 * rBr ) + foot * 0.32 ) * ( 0.8 + 0.7 * rT.g ) + max( 0.0, rT.g - 0.2 ) * 0.3 ) * ( 0.5 + 0.8 * along_ ), 0.0, 0.86 ) * uR0.x;
  // frenadas: rayas de neumático que nacen y mueren
  float sk = 0.0; for ( int k = 0; k < 2; k ++ ) { float cl = k == 0 ? 37.0 : 53.0, wd = 0.86; vec2 g = vec2( rS / cl + float( k ) * 0.37, ( rD + rS * ( k == 0 ? 0.0035 : -0.002 ) ) / wd + 40.0 ); ivec2 c = ivec2( floor( g ) ); float h = sfHash( c + 71 * ( k + 1 ) );
    if ( h < ( rBr * 0.55 + rK * 0.16 + 0.015 ) * exp( - rLo * rLo * 0.035 ) * uR0.x ) { vec2 f = fract( g ); float x = abs( f.y - 0.3 - 0.4 * sfHash( c + 5 ) ) * wd, a = smoothstep( 0.0, 0.25, f.x ) * ( 1.0 - smoothstep( 0.55, 0.98, f.x ) ); sk = max( sk, a * ( 1.0 - smoothstep( 0.1, 0.16, x ) ) * ( 0.65 + 0.35 * sfNoise( vec2( x * 60.0, rS * 0.6 ) ) ) ); } }
  rub = max( rub, sk * 0.72 );
  rAlb = mix( rAlb, vec3( 0.021, 0.021, 0.023 ) * ( 0.6 + 0.4 * a.r ), rub ); rRough = mix( rRough, 0.62, rub ); rBump = 1.0 - 0.45 * rub;
  // fuera de la trazada: bolitas de goma, polvo y suciedad que entra desde el borde
  float off = smoothstep( 2.6, 4.5, abs( rLo ) ) * ( 0.4 + 0.6 * rK );
  if ( rDist < 14.0 && off > 0.001 ) { float mb = smoothstep( 0.86 - 0.2 * rT.b, 0.94 - 0.16 * rT.b, sfNoise( rP * 38.0 ) * ( 0.75 + 0.3 * rN2 ) + 0.05 ) * off * rNear * smoothstep( 14.0, 4.0, rDist ); rAlb *= 1.0 - 0.55 * mb; }
  float dirt = smoothstep( 1.3, -0.4, rE + 1.6 * ( rN2 - 0.5 ) + 0.9 * ( rN3 - 0.5 ) ) * uR0.y + 0.1 * off * rN2; rAlb = mix( rAlb, uDust * ( 0.7 + 0.5 * a.g ), dirt * 0.42 );
  rRough *= 0.84 + 0.3 * rN.b;
}
`;
const PAINT = `   // pintura gastada: por los huecos del árido asoma el asfalto y encima, goma
{ vec3 a = det( rU ); float wear = 0.12 + 0.35 * rN2 + 0.25 * exp( - rLo * rLo * 0.12 ), hole = smoothstep( 1.28 - wear * 0.45, 1.42 - wear * 0.45, a.g * ( 0.75 + 0.5 * rN3 ) );
  vec3 base = uTone * a; rAlb = mix( uColA * ( 0.86 + 0.14 * a ) * ( 0.88 + 0.16 * rN3 ), base, hole * 0.85 );
  float along_ = sfNoise( vec2( rLo * 5.0, rS * 0.08 ) ), rub = clamp( exp( - rLo * rLo / 5.0 ) * ( 0.35 + 0.5 * along_ ), 0.0, 0.8 ); rAlb = mix( rAlb, vec3( 0.03 ), rub * 0.75 );
  rAlb = mix( rAlb, uDust, 0.12 * rN2 ); rRough = 0.55 + 0.25 * hole; rBump = 0.5; }
`;
const KERB = `   // vQ: x ancho útil, y alto 0..1, z a lo ancho 0 (pista) .. 1 (fuera); vR.x: s
{ vec3 a = det( rU ); float sx = rS / 1.5, seg = floor( sx ), f = fract( sx ), t = vQ.z; float alt = mod( seg, 2.0 );
  vec3 col = alt < 0.5 ? uColA : uColB; float aw = fwidth( sx ); col = mix( mix( uColA, uColB, 0.5 ), mix( col, alt < 0.5 ? uColB : uColA, 0.5 * ( 1.0 - smoothstep( 0.0, aw + 1e-4, min( f, 1.0 - f ) ) ) ), 1.0 - smoothstep( 0.5, 1.6, aw ) );
  float wear = sfNoise( vec2( rS * 1.7, t * 5.0 ) ) * 0.45 + sfNoise( vec2( rS, t ) * vec2( 9.0, 14.0 ) ) * 0.35 + sfNoise( vec2( rS, t ) * vec2( 31.0, 50.0 ) ) * 0.2, chip = smoothstep( 0.62, 0.7, wear * ( 0.72 + 0.36 * a.g ) ) * 0.8;
  rAlb = col * ( 0.85 + 0.15 * a ) * ( 0.8 + 0.25 * rN2 ); rAlb = mix( rAlb, vec3( 0.3, 0.29, 0.27 ) * a, chip );
  float ph = rS / 0.32, tw = abs( fract( ph ) - 0.5 ) * 2.0, fade = 1.0 - smoothstep( 0.25, 0.8, fwidth( ph ) );   // dientes
  float bed = smoothstep( 0.04, 0.12, t ) * ( 1.0 - smoothstep( 0.86, 0.95, t ) ); rG.x += ( fract( ph ) < 0.5 ? 1.0 : -1.0 ) * 0.34 * bed * fade * smoothstep( 0.0, 0.2, tw ) ; rAlb *= mix( 1.0, 0.72 + 0.36 * tw, bed * fade );
  rAlb *= 1.0 - 0.5 * rLine( min( f, 1.0 - f ) * 1.5, 0.012 ) * fade;                                                // junta entre piezas
  float scuff = smoothstep( 0.42, 0.75, sfNoise( vec2( t * 9.0 + rS * 0.05, rS * 0.16 ) ) ) * ( 1.0 - 0.6 * t ) * ( 0.5 + 0.5 * tw ); rAlb = mix( rAlb, vec3( 0.03 ), scuff * 0.62 );
  rAlb = mix( rAlb, uDust * a, smoothstep( 0.75, 1.0, t + 0.3 * ( rN3 - 0.5 ) ) * 0.55 ); rRough = 0.58 + 0.2 * chip - 0.1 * scuff; rBump = 0.55; }
`;
const PAINTED = `   // escapatoria asfaltada con bandas de color que se van perdiendo
{ float e = abs( rD ) - rHw, b = 0.0; vec3 c = uColA; float x = e - 3.6; if ( x > 0.0 ) { float g = x / 5.2, k = fract( g ) * 5.2; c = mod( floor( g ), 2.0 ) < 0.5 ? uColA : uColB; b = smoothstep( 0.0, 0.03 + fwidth( x ), k ) * ( 1.0 - smoothstep( 3.6, 3.63 + fwidth( x ), k ) ); }
  vec3 a = det( rU ); b *= 1.0 - 0.75 * smoothstep( 0.45, 0.8, a.g * 0.35 + rN2 * 0.5 + rN3 * 0.25 ); rAlb = mix( rAlb, c * ( 0.8 + 0.2 * a ), b * 0.92 ); rRough -= 0.12 * b; }
`;
const GRASS = `
{ vec3 a = det( rU ), b = det( rU.yx * 0.37 + 0.2 ); float e = abs( rD ) - rHw;
  float mow = sin( rD * 1.05 ) * ( 1.0 - smoothstep( 1.0, 3.0, fwidth( rD ) * 2.0 ) ); mow = smoothstep( -0.25, 0.25, mow ) - 0.5;   // pasadas de la segadora
  rAlb = uTone * mix( vec3( 1.0 ), a, 0.85 ) * mix( vec3( 1.0 ), b, 0.5 ) * ( 1.0 + 0.16 * mow ) * ( 0.72 + 0.3 * rN1 + 0.26 * rN2 );
  float dry = smoothstep( 0.5, 0.8, rN1 * 0.6 + rN2 * 0.3 + rN3 * 0.2 ); rAlb = mix( rAlb, dot( rAlb, vec3( 0.3, 0.6, 0.1 ) ) * vec3( 1.75, 1.35, 0.55 ), dry * 0.55 );
  float bare = smoothstep( 1.6, 0.0, e - 3.0 + 1.6 * ( rN3 - 0.5 ) + 1.2 * ( rN2 - 0.5 ) ); rAlb = mix( rAlb, uDust * 0.75 * ( 0.7 + 0.3 * a ), bare * 0.75 );   // tierra pegada al arcén
  rRough = 0.92; rBump = 1.0; }
`;
const GRAVEL = `
{ vec3 a = det( rU ), b = det( rU.yx * 0.43 + 0.6 ); rAlb = uColA * mix( vec3( 1.0 ), a, 0.9 ) * mix( vec3( 1.0 ), b, 0.35 ) * ( 0.78 + 0.24 * rN1 + 0.2 * rN2 );
  float ph = ( rD + 0.35 * ( sfNoise( vec2( rS * 0.09, rD * 0.12 ) ) - 0.5 ) ) / 0.3, fade = 1.0 - smoothstep( 0.12, 0.45, fwidth( ph ) );   // surcos del rastrillo
  float dist = smoothstep( 0.35, 0.65, sfNoise( rP * 0.12 + 60.0 ) ); rG.y += cos( ph * 6.2831853 ) * 0.2 * fade * dist; rAlb *= ( 1.0 + 0.09 * sin( ph * 6.2831853 ) * dist * fade ) * ( 0.95 + 0.1 * dist );
  if ( rNear > 0.001 ) { vec2 l1 = mat2( 0.8, 0.6, -0.6, 0.8 ) * rP * 1.35 + 0.9 * vec2( rN1, rN2 ), l2 = mat2( 0.39, 0.92, -0.92, 0.39 ) * rP * 3.7; vec2 e1 = vec2( 0.16, 0.12 ), e2 = vec2( -0.12, 0.16 );   // hoyos y montones, en dos tamaños girados para que no se vea la cuadrícula
    rG += ( vec2( sfNoise( l1 + e1 ), sfNoise( l1 + e2 ) ) - sfNoise( l1 ) + 0.6 * ( vec2( sfNoise( l2 + vec2( 0.08, 0.18 ) ), sfNoise( l2 + vec2( -0.18, 0.08 ) ) ) - sfNoise( l2 ) ) ) * 0.36 * rNear; }
  rAlb = mix( rAlb, uTone, smoothstep( 1.2, 0.0, abs( rD ) - rHw - 3.0 + 1.4 * ( rN3 - 0.5 ) ) * 0.4 ); rRough = 0.93; rBump = 1.6; }
`;
// arena que deja el viento (canal alfa del estado de la pista): lenguas que cruzan el asfalto y un velo entre ellas
const SANDY = `
#ifdef ARENA
{ float sa = uTrk.y > 0.5 ? texture2D( tTrk, vec2( clamp( ( rD + 9.9 ) / 19.8, 0.0, 1.0 ), rS * uTrk.x ) ).a : 0.0;
  if ( sa > 0.02 ) { const vec2 w = ARENA; vec2 q = vec2( dot( rP, w ), dot( rP, vec2( - w.y, w.x ) ) );
    float n = sfNoise( q * vec2( 0.05, 0.42 ) + 3.0 ) * 0.5 + sfNoise( q * vec2( 0.21, 1.25 ) + 11.0 ) * 0.32 + rN3 * 0.18, t = mix( 0.76, 0.4, sa ), cv = smoothstep( t, t + 0.26, n );
    float gr = sfNoise( rP * 31.0 ), th = clamp( cv * 0.72 + sa * 0.12 * ( 0.5 + rN2 ), 0.0, 0.8 );
    rAlb = mix( rAlb, uDust * ( 0.78 + 0.2 * gr + 0.16 * rN3 ), th ); rRough = mix( rRough, 0.95, th ); rBump *= 1.0 - 0.6 * cv;
    if ( rNear > 0.001 ) { float ph = q.x * 21.0 + 5.0 * sfNoise( q * 1.7 ); rG += vec2( cos( ph ) * 0.10 * cv * rNear, 0.0 ); } } }
#endif
`;
// agua: película que oscurece y alisa, charcos en las zonas bajas y en los bordes, ondas de lluvia, carril que se seca
const WET = `
float rLw = rT.r, rPud = 0.0; { float t = abs( abs( rLo ) - 0.8 ); rLw = max( 0.0, rLw - 0.3 * exp( - t * t * 9.0 ) * uR0.z * smoothstep( 0.02, 0.2, uAtm[4].x - uAtm[4].y ) ); }   // las ruedas secan primero sus dos huellas
if ( rLw > 0.001 ) {
  float low = rN1 * 0.5 + sfNoise( rP * 0.085 + 77.0 ) * 0.35 + rN2 * 0.18 + 0.16 * smoothstep( 3.5, 0.3, rE ) + 0.05 * exp( - pow( abs( rLo ) - 0.8, 2.0 ) * 5.0 );
  float th = mix( 1.05, 0.6, smoothstep( 0.1, 1.0, rLw ) ); rPud = smoothstep( th, th + 0.07, low ) * uR0.w;
  float film = smoothstep( 0.0, 0.5, rLw + 0.25 * ( rN2 - 0.5 ) * step( rLw, 0.95 ) );
  rAlb *= 1.0 - ( 0.5 * film + 0.12 * rPud ) * uR1.x; rRough = mix( rRough, mix( 0.36, 0.17, rLw ) + 0.5 * ( 1.0 - uR1.y ), film ); rRough = mix( rRough, 0.03, rPud );
  rBump = mix( rBump, rBump * 0.45, film ) * ( 1.0 - 0.97 * rPud ); rG *= 1.0 - 0.9 * rPud;
  if ( uAtm[4].z > 0.02 && rDist < 45.0 ) { vec2 g = rings( rP, uAtm[4].w ) * uAtm[4].z * ( 1.0 - smoothstep( 25.0, 45.0, rDist ) ); rG += g * mix( 0.05, 0.2, rPud ) * film; }
  // aguacero: láminas de agua que bajan por el asfalto hacia el borde, en ondas cortas que empuja el viento
  if ( rLw > 0.45 && rNear > 0.0 && uAtm[4].z > 0.25 && uR1.x > 0.6 ) { float fl = smoothstep( 0.45, 0.85, rLw ) * smoothstep( 0.25, 0.7, uAtm[4].z ) * rNear * ( 1.0 - rPud ), sd = rD < 0.0 ? -1.0 : 1.0; vec2 q = vec2( rS * 0.55, rD * 2.6 - sd * uAtm[4].w * 1.9 + 0.7 * sfNoise( rP * 0.5 ) );
    float a0 = sfNoise( q ), a1 = sfNoise( q + vec2( 0.0, 0.25 ) ), b0 = sfNoise( q * vec2( 2.3, 2.1 ) + 9.0 ), b1 = sfNoise( q * vec2( 2.3, 2.1 ) + vec2( 9.0, 9.25 ) ), run = smoothstep( 0.38, 0.62, sfNoise( vec2( rS * 0.35 + 40.0, rD * 0.12 ) ) ); rG.y += ( ( a1 - a0 ) + 0.6 * ( b1 - b0 ) ) * 0.34 * fl * run; }
  // primeras gotas: manchas oscuras sueltas hasta que se juntan
  if ( rLw < 0.4 && uAtm[4].z > 0.01 && rNear > 0.0 ) { float sp = 0.0; for ( int k = 0; k < 2; k ++ ) { vec2 q = rP * ( k == 0 ? 9.0 : 16.0 ) + float( k ) * 5.3; ivec2 c = ivec2( floor( q ) ); vec2 f = fract( q ) - 0.3 - 0.4 * vec2( sfHash( c + 3 ), sfHash( c + 17 ) ); sp = max( sp, step( sfHash( c + 55 * k ), 0.2 + rLw * 2.4 ) * ( 1.0 - smoothstep( 0.16, 0.24, length( f ) ) ) ); } rAlb *= 1.0 - 0.38 * sp * rNear * ( 1.0 - film ); }
  // con lluvia fuerte, el rebote de las gotas blanquea el agua a ras de vista
  if ( uAtm[4].z > 0.05 ) { float mist = uAtm[4].z * uAtm[4].z * smoothstep( 12.0, 90.0, rDist ) * film; rAlb += mist * 0.075 * ( 0.5 + sfNoise( rP * vec2( 0.7 ) + uAtm[4].w * vec2( 3.1, 1.7 ) ) ); rRough += mist * 0.14; }
  ssrWet = max( film * 0.9, rPud );
}
if ( uAtm[5].x < -0.01 && rDist > 60.0 ) {   // espejismo: con sol fuerte, muy de refilón, el aire caliente refleja el cielo y parece agua
  float gz = dot( normalize( vNormal ), normalize( vViewPosition ) ), mw = 0.0065 * ( 0.75 + 0.5 * sfNoise( vec2( rS * 0.02, uAtm[4].w * 0.35 ) ) + 0.35 * sfNoise( vec2( rS * 0.09 + uAtm[4].w * 0.8, rD * 0.1 ) ) );
  float mg = - uAtm[5].x * smoothstep( mw * 1.5, mw * 0.75, abs( gz ) ) * smoothstep( 80.0, 180.0, rDist ); rAlb *= 1.0 - 0.6 * mg; rRough = mix( rRough, 0.05, mg ); rBump *= 1.0 - mg; rG *= 1.0 - mg; ssrWet = max( ssrWet, mg ); }
`;
// noche: el brillo de cada torre de focos en el suelo; con agua, estelas largas hacia la cámara (los reflejos de pantalla no ven las torres de fuera del encuadre)
const LAMPS = `
{ vec3 lV = normalize( - vFogW ), lN = normalize( mix( ( vec4( normal, 0.0 ) * viewMatrix ).xyz, ssrNrm, ssrWet ) ), lS = vec3( 0.0 ); float nv = max( dot( lN, lV ), 0.02 ), al = material.roughness; al = al * al + 0.035; al *= al;
  for ( int i = 0; i < 8; i ++ ) { if ( uFlP[ i ].w <= 0.0 ) continue; vec3 l = uFlP[ i ].xyz - rW; float d2 = dot( l, l ); l /= sqrt( d2 ); float nl = dot( lN, l ), bm = smoothstep( -0.05, 0.6, - dot( l, uFlD[ i ].xyz ) ); if ( nl <= 0.0 || bm <= 0.0 ) continue;
    vec3 h = normalize( l + lV ); float nh = dot( lN, h ), q = nh * nh * ( al - 1.0 ) + 1.0, vh = 1.0 - max( dot( lV, h ), 0.0 ), f = vh * vh; f = 0.025 + 0.975 * f * f * vh;
    lS += uFlC * ( uFlP[ i ].w * bm / ( d2 + 30.0 ) * nl * f * al / ( 3.1416 * q * q ) * 0.5 / ( nl * sqrt( nv * nv * ( 1.0 - al ) + al ) + nv * sqrt( nl * nl * ( 1.0 - al ) + al ) ) ); }
  reflectedLight.directSpecular += min( lS * ( 0.62 + 0.5 * rN3 ), vec3( 9.0 ) ); }
`;
// Bahía Neón: el color de los carteles, en seco apenas un tinte y en mojado estelas (mapa en planta de city/neonSuelo.js)
const NEON_ROAD = `
{ vec3 nV = normalize( - vFogW ), nN = normalize( mix( ( vec4( normal, 0.0 ) * viewMatrix ).xyz, ssrNrm, ssrWet ) ); reflectedLight.directDiffuse += rAlb * neonAt( rW, 0.0 ) * 0.9;
  reflectedLight.directSpecular += neonRef( rW, nV, nN, material.roughness ) * mix( 0.12, 1.5, ssrWet ) * ( 0.7 + 0.45 * rN3 ); }
`;
// track/pit/verge comparten exactamente el mismo cuerpo ASPHALT (los parámetros van por uniform uR0/uR1, sin hinchar el CFG de FXC)
const ASPHALT_RAGGED = `if ( uR1.z > 0.5 && vQ.z > 0.5 && vQ.w < ( rN3 * 0.35 + rN2 * 0.3 + 0.3 * sfNoise( rP * 5.3 ) + 0.12 * sfNoise( rP * 19.0 ) ) * 0.75 ) discard;\n` + ASPHALT;
const KINDS = {
  track:   { tex: 'asfalto',  body: ASPHALT_RAGGED, grp: 'asph',    ssr: true,  r0: [1.0,  1.0,  1.0, 1.0], r1: [1.0,  1.0, 0, 0] },
  verge:   { tex: 'asfalto',  body: ASPHALT_RAGGED, grp: 'asph',    ssr: true,  r0: [0.35, 0.22, 0.0, 1.0], r1: [1.0,  0.95, 1, 0] },
  painted: { tex: 'asfalto',  body: ASPHALT + PAINTED, grp: 'painted', ssr: true, r0: [0.25, 0.3,  0.0, 1.0], r1: [0.8,  0.97, 0, 0] },
  pit:     { tex: 'asfalto',  body: ASPHALT_RAGGED, grp: 'asph',    ssr: true,  r0: [0.7,  0.0,  0.6, 0.8], r1: [1.0,  1.0, 0, 0] },
  line:    { tex: 'asfalto',  body: PAINT,          grp: 'line',    ssr: true,  r0: [0.0,  0.0,  1.0, 0.7], r1: [0.35, 1.0, 0, 0] },
  kerb:    { tex: 'hormigon', body: KERB,           grp: 'kerb',    ssr: true,  r0: [0.0,  0.0,  0.0, 0.0], r1: [0.4,  1.0, 0, 0] },
  grass:   { tex: 'cesped',   body: GRASS,          grp: 'grass',   ssr: false, r0: [0.0,  0.0,  0.0, 0.0], r1: [0.95, 0.0, 0, 0] },
  gravel:  { tex: 'grava',    body: GRAVEL,         grp: 'gravel',  ssr: false, r0: [0.0,  0.0,  0.0, 0.0], r1: [1.05, 0.0, 0, 0] },
};

// Las marcas de la carretera del puerto quedan debajo de la goma y el agua.
// rS y rD son distancias en metros a lo largo y a lo ancho de la pista.
const PASS = /* glsl */`
{
  float section = max(max(step(1442.,rS)-step(2271.,rS),step(2660.,rS)-step(3730.,rS)),
                      step(4560.,rS)-step(4995.,rS));
  float lateral = abs(rD);
  float repair = 0.;
  float abrasion = sfNoise(vec2(rS*1.6,rD*6.));
  if (section>.5 && rDist < 127.) {
    // Recortes rectangulares de fresadora, junta de alquitrán y fisuras selladas.
    float station=floor((rS+7.)/18.);
    float seed=sfHash(ivec2(int(station),43));
    vec2 uv=vec2(mod(rS+7.,18.)-9.,rD-.31*sin(station*18.));
    vec2 patchEdge=abs(uv)-vec2(.65+seed*3.2,1.1+seed*2.7);
    float cut=length(max(patchEdge,0.)) + min(max(patchEdge.x,patchEdge.y),0.) - .15 + .18*(abrasion-.5) + .17*(rN3-.5);
    float near=1.-smoothstep(68.,126.,rDist);
    repair=(1.-smoothstep(-.02,.024,cut))*step(.69,seed)*near;
    float tar = rLine(cut,.048)*step(.69,seed);
    float crack = rLine(rD - 5.3*sin(station*38.) + .42*rN2 + .27*rN3 + .058*abrasion,.018);
    tar=max(tar,crack*smoothstep(.48,.62,rN2));
    float grain=sfNoise(rP*103.)-.5;
    rAlb *= mix(vec3(1.),vec3(1.05,1.,.89),near);
    rAlb *= (1.-(.34+grain*.32)*repair) * (1.-.58*tar*near) * (1.+near*(grain*.43 + .19*(rN2-.5)));
    rRough *= 1.-.23*repair-.28*tar*near;
  }
  float wear = clamp(.79 + .65 * (rN3-.5) - .6 * rT.y - .3 * exp(-.28*rLo*rLo),.13,.91);
  wear *= (1.-.93*repair)*smoothstep(.21,.49,abrasion+.12*rN2);
  float chips = clamp(1.45 * rN.r + .22 + (rN2-.5)*.49, .25, 1.);
  float grit = clamp(dot(rAlb,vec3(3.,6.,2.)),.24,1.56);
  float paint = wear * chips * section;
  if (uR0.x > .9) {
    // Los dos accesos al puerto tienen bandas de aproximación cada vez más juntas.
    float stop = min(abs(1600.-rS),abs(2900.-rS));
    float t = clamp(1.-stop/96.,0.,1.);
    float bar = rLine(fract(t * (6. + t * 5.) + .5) - .5,.106) * step(.025,t)
              * (1.-step(1600.,rS)+step(2690.,rS)-step(2900.,rS));
    float brick = (step(2002.,rS)-step(2158.,rS)) * smoothstep(.47,.53,rD)
                + (step(4602.,rS)-step(4704.,rS)) * smoothstep(1.5,1.6,-rD);
    float red = max(brick,bar) * smoothstep(.32,.43,lateral) * smoothstep(.26,.36,rE);
    rAlb = mix(rAlb,vec3(.23,.038,.019)*grit,red * mix(paint,section*(1.-repair),.34));
    float white = step(2660.,rS)-step(2791.,rS) + step(3180.,rS)-step(3270.,rS);
    float dash = 1.-smoothstep(4.5,4.6,mod(rS,10.));
    float amber = rLine(lateral - .155,.07);
    float marking = mix(amber,dash * rLine(rD,.086),white);
    vec3 color = mix(vec3(.86,.34,.026),vec3(.76,.78,.74),white);
    rAlb = mix(rAlb,color * grit,marking * paint);
    // Cebreado de los arcenes en las bocas de la carretera.
    float island = max(1.-abs(rS-1519.)/27.,1.-abs(rS-3696.)/34.);
    float border = 1.94 * max(0.,island);
    float stripe = rLine(mod(rS + lateral,2.1)-1.05,.24);
    float hatch = smoothstep(.08,.15,rE) * (1.-smoothstep(border,border+.055,rE));
    rAlb = mix(rAlb,vec3(.61,.62,.56)*grit,hatch*paint*max(stripe,rLine(rE-border,.09)));
    rRough = mix(rRough,.72,paint*max(red,marking));
  } else {
    float edge = smoothstep(.55,2.87,-rE + .78*(rN2-.5) + .32*(rN3-.5));
    rAlb = mix(rAlb, mix(vec3(.067,.056,.031),vec3(.049,.061,.022),rN1)*grit,edge*section);
    rAlb *= 1.-.19*section;
  }
}`;

const JUNCTIONS = /* glsl */`
{
  float distRoad = 1e4;
  ${approaches.map(({curvature,start,side}) => `
    if (rD * ${side}. > 0. && rS > ${start}. && rS < ${start+85}.) {
      float t = rS - ${start}.;
      float arc = ${curvature.toFixed(7)} * t;
      distRoad = min(distRoad,abs(t * arc - abs(rD)) * inversesqrt(1.+4.*arc*arc));
    }`).join('')}
  float width = smoothstep(.19,1.65,abs(rD));
  float inside = width * (1.-smoothstep(4.21,4.35,distRoad));
  float age = .64 + .25 * rN2 + .26 * rN3;
  rAlb = mix(rAlb, vec3(.065,.067,.067)*age,inside * smoothstep(4.,6.,abs(rD)));
  float sideLine = rLine(distRoad-3.77,.112);
  float taper = smoothstep(.5,2.4,abs(rD)) * (1.-smoothstep(3.2,6.6,abs(rD)));
  float triangle = smoothstep(4.4,4.5,distRoad)*(1.-smoothstep(7.5,7.6,distRoad));
  float island = triangle*taper*rLine(mod(rS+rD*.5,1.4)-.7,.19);
  rAlb = mix(rAlb,vec3(.62,.63,.54),island*.57);
  vec3 tint = mix(vec3(.58,.58,.52),vec3(.76,.32,.034),1.-step(.3,distRoad));
  rAlb = mix(rAlb, tint * age, inside * max(sideLine,rLine(distRoad,.116)) * (.83-.31*rT.y)*smoothstep(.21,.49,sfNoise(rP*6.)+.09*rN2));
}`;

const DRAINAGE = /* glsl */`
{
  // Paseo de mantenimiento del viaducto y canal prefabricado con rejillas.
  if(rS>=3400. && rS<3508.) {
    float offset = -rE;
    float joint = max(rLine(mod(rS,3.)-1.5,.018),rLine(mod(offset,1.8)-.9,.012));
    float aggregate = .73+.34*rN3+.27*(sfNoise(rP*44.)-.5);
    float lip = rLine(offset-1.19,.056);
    float grill = rLine(offset-1.48,.24)*step(6.7,mod(rS,8.));
    float seam = rLine(mod(rS,12.)-6.,.047);
    float stains = smoothstep(.5,.8,rN1*.44+rN3*.21+rN2*.35);
    float slots = step(.034,mod(rS,.096));
    rAlb = vec3(.175,.17,.149) * aggregate * max(.11,1.-.49*joint-.52*lip-.32*stains-.55*seam);
    rAlb = mix(rAlb,vec3(.023+.067*slots),grill);
    rAlb *= .8 + .29 * rN2;
    rRough = .81 - .39 * grill;
  } else if ((rS>1450. && rS<2360.) || (rS>2610. && rS<3720.) || (rS>4520. && rS<5130.)) {
    float grain = sfNoise(rP*58.);
    float edge = smoothstep(-1.9,-.7,rE);
    rAlb *= 1. + edge*((grain-.5)*.81 + .31*(rN3-.5));
    if(rE < -2. && uR0.x == 0. && uR0.z==0. && rAlb.r>.115) {
      rAlb *= vec3(.74,.705,.57) * (.79 + rN2*.4 + .46*(grain-.5));
      rAlb *= 1.-.36*smoothstep(.57,.74,rN1*.4+rN2*.5+.15*rN3);
    }
    float drain = rLine(-rE-.72,.11);
    rAlb = mix(rAlb,vec3(.061,.055,.042)*(.46+.76*grain),drain*.7);
  }
}`;
const cache = new Map();
/** Material de suelo de circuito. Necesita los atributos aR (s, d, distancia a la trazada, frenada) y aQ (medio ancho, curva, a lo ancho, –). */
export function roadMaterial(kind, id, Q, { a = null, b = null, offset = 0, ...rest } = {}) {
  const K = KINDS[kind], R = ROAD[id] || ROAD.gp, name = kind === 'grass' && id === 'night' ? 'arena' : K.tex, t = surf(name), key = kind + id + a + b + offset;
  if (cache.has(key)) return cache.get(key);
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, ...(offset ? { polygonOffset: true, polygonOffsetFactor: -offset, polygonOffsetUnits: -offset } : {}), ...rest });
  const col = (c, d) => { const x = new THREE.Color(c ?? d); return new THREE.Vector3(x.r, x.g, x.b); }, v = (x) => new THREE.Vector3(...x);
  const U = { tDet: { value: t.map }, tDetN: { value: t.nr }, uTone: { value: v(kind === 'grass' ? R.grass : R.tone) }, uMean: { value: v(SURF[name].mean) }, uDust: { value: v(R.dust) }, uAge: { value: R.age }, uSize: { value: SURF[name].size },
    uColA: { value: kind === 'gravel' ? v(R.stone) : col(a, 0xffffff) }, uColB: { value: col(b, 0xffffff) },
    uR0: { value: new THREE.Vector4(...K.r0) }, uR1: { value: new THREE.Vector4(...K.r1) } };
  const lamps = (id === 'night' || id === 'neon') && kind !== 'grass' && kind !== 'gravel';
  const neon = id === 'neon' && lamps;
  // Brillo irregular del árido pulido, especialmente en los márgenes fríos.
  const drainage = id === 'cascade' && ['grass','painted','gravel','verge'].includes(kind) ? DRAINAGE : '';
  const sheen = id === 'cascade' && K.grp === 'asph' ? PASS + JUNCTIONS + `
    float dew = .25 + .75 * smoothstep(.3,.72,rN2*.68 + rN3*.32 + .15*smoothstep(.55,1.,abs(rD)/rHw));
    rRough *= 1. - .39*dew;
    rAlb *= (1. - .17*dew)*vec3(1.065,1.005,.9);
  ` : id === 'cascade' && kind === 'grass' ? `
    if (rS < 3400. || rS >= 3508.) rAlb *= mix(vec3(.52,.46,.39), vec3(.95,.92,.75),smoothstep(.31,.75,rN2*.64+rN3*.36));
    if (rS < 3400. || rS >= 3508.) rAlb = mix(rAlb, vec3(.077,.047,.021)*(.65+.4*rN3),.65*smoothstep(.58,.74,rN1*.44+rN3*.56));
  ` + JUNCTIONS : id === 'cascade' && (kind === 'gravel' || kind === 'painted') ? JUNCTIONS : '';
  m.userData.suelo = true; m.defines = { ...m.defines, NO_WET: '', ROAD: '', ...(id === 'duna' && kind !== 'grass' && kind !== 'gravel' ? { ARENA: 'vec2( 0.841, - 0.541 )' } : {}), ...(K.ssr && Q.ssr ? { SSR: '', SSR_N: Q.ssr, SSR_NRM: '' } : {}) };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, SSR, TRK, lamps ? FLOODS : null, neon ? NEON : null);
    sh.vertexShader = 'attribute vec4 aR, aQ; varying vec4 vR, vQ;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = aR; vQ = aQ;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + (lamps ? FLOOD_GLSL : '') + (neon ? NEON_GLSL : '') + PARS)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + (lamps ? LAMPS : '') + (neon ? NEON_ROAD : ''))
      .replace('#include <map_fragment>', SHADE + K.body + drainage + sheen + SANDY + WET + 'diffuseColor.rgb = max( rAlb, vec3( 0.0 ) );')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( rRough, 0.03, 1.0 );')
      .replace('#include <normal_fragment_maps>', `{ vec3 nW = normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz ); vec2 h = ( rN.xy * 2.0 - 1.0 ) * rBump * 0.9;
        vec3 px = dFdx( vFogW ), py = dFdy( vFogW ); vec2 qx = vec2( dFdx( rS ), dFdx( rD ) ), qy = vec2( dFdy( rS ), dFdy( rD ) ); float dt = qx.x * qy.y - qy.x * qx.y; dt = dt < 0.0 ? min( dt, -1e-12 ) : max( dt, 1e-12 );
        vec3 dS = normalize( ( px * qy.y - py * qx.y ) / dt + 1e-9 ), dD = normalize( ( py * qx.x - px * qy.x ) / dt + 1e-9 );   // hacia dónde crecen s y d
        ssrNrm = normalize( nW + 0.035 * vec3( h.x, 0.0, h.y ) - ( dS * rG.x + dD * rG.y ) * 0.35 ); nW = normalize( nW + vec3( h.x, 0.0, h.y ) - dS * rG.x - dD * rG.y ); normal = normalize( ( viewMatrix * vec4( nW, 0.0 ) ).xyz ); }`);
  };
  m.customProgramCacheKey = () => 'road-' + K.grp + (K.ssr && Q.ssr ? Q.ssr : '') + (lamps ? 'F' : '') + (neon ? 'N' : '') + (sheen ? '-dew' : '') + (drainage ? '-drain' : '') + (m.defines.ARENA ? '-arena' : '');
  cache.set(key, m); return m;
}

/** Perfil de frenada (0..1) y de curva (0..1) por muestra, para saber dónde se deja la goma. Aproximado: solo es aspecto. */
export function paceProfile(T) {
  const { N, ds } = T, v = new Float32Array(N), br = new Float32Array(N), kk = new Float32Array(N); let ks = 0;
  for (let i = -20; i < N; i++) { ks += (Math.abs(T.k[(i + N) % N]) - ks) * 0.2; if (i >= 0) v[i] = Math.min(88, Math.sqrt(34 / Math.max(1e-4, ks)) * (1 + 0.0009 / Math.max(ks, 1e-3))); }
  for (let p = 0; p < 2; p++) for (let i = N - 1; i >= 0; i--) { const n = v[(i + 1) % N]; v[i] = Math.min(v[i], Math.sqrt(n * n + 2 * 42 * ds)); }
  for (let p = 0; p < 2; p++) for (let i = 0; i < N; i++) { const q = v[(i - 1 + N) % N]; v[i] = Math.min(v[i], Math.sqrt(q * q + 2 * Math.max(2, 14 - q * 0.13) * ds)); }
  for (let i = 0; i < N; i++) { const a = (v[(i + 1) % N] ** 2 - v[i] ** 2) / (2 * ds); br[i] = Math.max(0, Math.min(1, -a / 38)); kk[i] = Math.min(1, Math.abs(T.k[i]) * 70); }
  const sm = (a, r) => { const o = new Float32Array(N); let s = 0; for (let j = -r; j <= r; j++) s += a[(j + N) % N]; for (let i = 0; i < N; i++) { o[i] = s / (2 * r + 1); s += a[(i + r + 1) % N] - a[(i - r + N) % N]; } return o; };
  return { v, brake: sm(br, Math.round(12 / ds)), curve: sm(kk, Math.round(10 / ds)) };
}

/** Cintas sobre el trazado con los atributos del sombreador: add() suma tramos y mesh() los convierte en una sola malla.
 *  profile(s) => [[d, dy, t, borde], …]; t y borde llegan a vQ.z y vQ.w. */
export class RoadBatch {
  constructor(T, pace) { this.T = T; this.pace = pace; this.pos = []; this.aR = []; this.aQ = []; this.idx = []; this.n = 0; }
  add(s0, len, profile, step = 2) {
    const { T, pace, pos, aR, aQ, idx } = this, n = Math.max(1, Math.ceil(len / step - 1e-6)), P = [0, 0, 0], base = this.n; let m = 0;
    if (profile.across) { let w = 0; for (let k = 0; k <= n; k++) w = Math.max(w, Math.abs(profile.b(s0 + (len * k) / n) - profile.a(s0 + (len * k) / n))); profile = profile.across(Math.max(1, Math.ceil(w / profile.w))); }
    for (let k = 0; k <= n; k++) {
      const s = s0 + (len * k) / n, i = T.idx(s), row = profile(s), id = T.lerp(T.ideal, s), hw = T.lerp(T.hw, s); m = row.length;
      for (const [d, dy = 0, t = 0, e = 0] of row) { T.pos(s, d, P); pos.push(P[0], P[1] + dy, P[2]); aR.push(s, d, d - id, pace.brake[i]); aQ.push(hw, pace.curve[i], t, e); this.n++; }
    }
    for (let k = 0; k < n; k++) for (let c = 0; c < m - 1; c++) { const a = base + k * m + c, b = a + m; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    return this;
  }
  mesh(material, scene) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(this.aR, 4)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(this.aQ, 4));
    g.setIndex(this.idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, material); m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); return m;
  }
}
/** Perfil plano de a(s) a b(s) (números o funciones) en columnas de como mucho w metros: las mismas en todo el tramo. */
export function spread(a, b, w = 3, dy = 0) {
  const A = typeof a === 'function' ? a : () => a, B = typeof b === 'function' ? b : () => b;
  return { a: A, b: B, w, across: (n) => (s) => { const x = A(s), y = B(s); return Array.from({ length: n + 1 }, (_, k) => [x + ((y - x) * k) / n, dy, k / n]); } };
}
