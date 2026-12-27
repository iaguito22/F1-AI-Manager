// Focos del circuito (de noche): los 8 que mandan en lo que mira la cámara, como uniformes para lluvia, humo, espuma y aire.
//   import { FLOODS, FLOOD_GLSL, setFloods } from './render/floods.js'
//   uniforms: { ...FLOODS, … }  y en el shader  ${FLOOD_GLSL}  ->  vec3 floodAt( vec3 puntoDelMundo ) · vec3 floodRain( punto, haciaElPunto )
import * as THREE from 'three';

const N = 8, P = Array.from({ length: N }, () => new THREE.Vector4()), D = Array.from({ length: N }, () => new THREE.Vector4(0, -1, 0, 0));
export const FLOODS = { uFlP: { value: P }, uFlD: { value: D }, uFlC: { value: new THREE.Color(1, 1, 1) } };
export const FLOOD_GLSL = `
uniform vec4 uFlP[ ${N} ], uFlD[ ${N} ]; uniform vec3 uFlC;   // posición e intensidad; hacia dónde apunta
// luz de los focos que llega a un punto (irradiancia, sin orientación)
vec3 floodAt( vec3 p ) { float s = 0.0; for ( int i = 0; i < ${N}; i ++ ) { if ( uFlP[ i ].w <= 0.0 ) continue; vec3 l = p - uFlP[ i ].xyz; float d2 = dot( l, l ), c = dot( l, uFlD[ i ].xyz ) / sqrt( d2 ); s += uFlP[ i ].w * smoothstep( -0.05, 0.6, c ) / ( d2 + 30.0 ); } return uFlC * s; }
// lo mismo para gotas y niebla: a contraluz brillan mucho más (v: de la cámara al punto, normalizado)
vec3 floodRain( vec3 p, vec3 v ) { float s = 0.0; for ( int i = 0; i < ${N}; i ++ ) { if ( uFlP[ i ].w <= 0.0 ) continue; vec3 l = p - uFlP[ i ].xyz; float d2 = dot( l, l ), d = sqrt( d2 ), c = dot( l, uFlD[ i ].xyz ) / d, f = max( 0.0, - dot( v, l ) / d ); s += uFlP[ i ].w * smoothstep( -0.05, 0.6, c ) * ( 0.35 + 3.0 * f * f * f * f ) / ( d2 + 30.0 ); } return uFlC * s; }
`;
let list = [];
/** list: [{ x, y, z, dx, dy, dz, k }] (k: intensidad, ~1000 un foco de torre) */
export function setFloods(l) { list = l || []; }
const f = new THREE.Vector3(), near = [];
export function updateFloods(camera) {
  if (!list.length) return;
  camera.getWorldDirection(f); const x = camera.position.x + f.x * 45, y = camera.position.y, z = camera.position.z + f.z * 45;
  near.length = 0; for (const L of list) { const d = (L.x - x) ** 2 + (L.z - z) ** 2 + ((L.y - y) * 0.3) ** 2; if (d < 90000) near.push([Math.sqrt(d), L]); }
  near.sort((a, b) => a[0] - b[0]); const R = near[N] ? near[N][0] : 300;
  for (let i = 0; i < N; i++) { const q = near[i]; if (!q) { P[i].w = 0; continue; } const L = q[1], w = Math.min(1, Math.max(0, (R - q[0]) / (R * 0.25)));   // (el que sale de la lista se va apagando)
    P[i].set(L.x, L.y, L.z, L.k * w); D[i].set(L.dx, L.dy, L.dz, 0); }
}
