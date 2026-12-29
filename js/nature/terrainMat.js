// Material del terreno: hasta 8 capas PBR mezcladas por pendiente, altura, mapas de control y ruido, con la escala de cada
// textura ligada a la distancia (detalle de cerca, sin repetición visible de lejos). Parte de MeshStandardMaterial: niebla,
// sombras y luces son las comunes.
import * as THREE from 'three';
import { noise2 } from './noise.js';

export const SHARED = { uTime: { value: 0 }, uWind: { value: new THREE.Vector4(0.8, 0.6, 1, 0) } };   // viento: dirección xz, fuerza
let noiseT = null;
export function noiseTex() {   // 256² repetible: R fbm suave, G fbm medio, B grano, A manchas
  if (noiseT) return noiseT; const n = 256, d = new Uint8Array(n * n * 4);
  const per = (x, y, p, s) => { const t = (a, b) => noise2(a * p, b * p, s); const w = 1; const u = x, v = y; return t(u, v) * (1 - u) * (1 - v) + t(u - w, v) * u * (1 - v) + t(u, v - w) * (1 - u) * v + t(u - w, v - w) * u * v; };
  const oct = (x, y, p, s, k) => { let r = 0, a = 1, t = 0; for (let i = 0; i < k; i++) { r += a * per(x, y, p, s + i * 7); t += a * 0.75; a *= 0.55; p *= 2; } return Math.max(0, Math.min(255, 128 + 190 * r / t)); };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i / n, y = j / n, k = (j * n + i) * 4; d[k] = oct(x, y, 3, 1, 4); d[k + 1] = oct(x, y, 6, 40, 4); d[k + 2] = oct(x, y, 24, 80, 3); d[k + 3] = oct(x, y, 4, 120, 2); }
  noiseT = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); noiseT.wrapS = noiseT.wrapT = THREE.RepeatWrapping; noiseT.magFilter = THREE.LinearFilter; noiseT.minFilter = THREE.LinearMipmapLinearFilter; noiseT.generateMipmaps = true; noiseT.anisotropy = 4; noiseT.needsUpdate = true; return noiseT;
}
export const dataTex = (d, n) => { const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };

// papeles de las capas: 0 hierba, 1 hierba alta/seca, 2 suelo de bosque, 3 tierra, 4 roca, 5 pedrera, 6 nieve, 7 peñas con hierba
const COMMON = /* glsl */`
varying vec3 vWP; varying vec3 vWN; varying vec4 vTrk; varying vec2 vUvT;
uniform sampler2DArray tA, tN; uniform sampler2D tNoise, tC1, tC2; uniform vec4 uRect; uniform vec4 uLay[8]; uniform vec3 uTint[8];
uniform vec4 uRock, uSnow, uAlt; uniform vec3 uFloorTint; uniform float uGlobalScale;
#ifdef VOLCANO
uniform vec4 uCone;
#endif
vec3 gAlb; vec3 gNrm; float gRough, gAO, gSun; vec3 gDx, gDy; float gLod, gDist;
struct Smp { vec3 c; vec2 n; float h; };
vec4 tg(sampler2DArray t, vec2 uv, float l, vec2 dx, vec2 dy) { return textureGrad(t, vec3(uv, l), dx, dy); }
Smp one(float L, vec2 uv, vec2 dx, vec2 dy) {
  Smp s; s.c = tg(tA, uv, L, dx, dy).rgb;
  #ifdef FARM
    s.n = vec2(0.0); s.h = 0.5;
  #else
    #if defined(GORGE) || defined(RAVINE)
    bool showRelief = gDist < 180. || (L == 4. && gDist < 580.);
    #else
    bool showRelief = gDist < 180.;
    #endif
    if (showRelief) { vec3 n = tg(tN, uv, L, dx, dy).xyz; s.n = n.xy * 2.0 - 1.0; s.h = n.z; }
    else { s.n = vec2(0.0); s.h = 0.5; }
  #endif
  return s;
}
// dos escalas separadas ×3 en la capa base; capas secundarias (ya enmascaradas por ruido) en 1 escala para reducir ancho de banda
Smp smp(int i, vec2 p, vec2 dx, vec2 dy) {
  float sc = 1.0 / uLay[i].x, f = floor(gLod); float L = float(i);
  float s0 = sc * exp2(-1.585 * f);
  #if defined(GORGE) || defined(RAVINE)
    // Estratos de tamaño constante incluso desde la cabecera del puente.
    if(i==4 && gDist<580.) return one(L,p*sc,dx*sc,dy*sc);
  #endif
  #ifdef FARM
    return one(L, p * s0, dx * s0, dy * s0);
  #else
    if (i > 0) return one(L, p * s0, dx * s0, dy * s0);
    float t = smoothstep(0.32, 0.68, fract(gLod)), s1 = s0 * 0.3333; Smp a, b; bool A = t < 0.99, B = t > 0.01;
    mat2 R = mat2(0.8, 0.6, -0.6, 0.8); mat2 Ra = mod(f, 2.0) < 0.5 ? mat2(1.0) : R, Rb = mod(f, 2.0) < 0.5 ? R : mat2(1.0);
    if (A) { a = one(L, Ra * p * s0, Ra * dx * s0, Ra * dy * s0); a.n = a.n * Ra; } if (B) { b = one(L, Rb * p * s1 + 0.37, Rb * dx * s1, Rb * dy * s1); b.n = b.n * Rb; }
    if (!B) return a; if (!A) return b; a.c = mix(a.c, b.c, t); a.n = mix(a.n, b.n, t); a.h = mix(a.h, b.h, t); return a;
  #endif
}
void put(Smp s, float w, int i, vec3 tint, vec3 dn, inout float H) {   // encima de lo que hay, comido por la altura de cada capa
  float k = clamp((w * 1.7 - 0.35 + (s.h - H) * 0.55) * 2.2 , 0.0, 1.0) * step(0.004, w); k = mix(k, w, 0.25);
  gAlb = mix(gAlb, s.c * tint, k); gNrm = mix(gNrm, dn * uLay[i].y, k); gRough = mix(gRough, uLay[i].z, k); H = mix(H, s.h, k);
}
vec3 gn(vec2 n) { return vec3(n.x, 0.0, -n.y); }
`;
const BODY = /* glsl */`
{
  vec3 P = vWP, N = normalize(vWN); gDx = dFdx(P); gDy = dFdy(P); gDist = length(cameraPosition - P);
  float px = max(length(gDx), length(gDy)); gLod = max(0.0, log2(max(px, 1e-4) / 0.028) / 1.585);
  vec4 n1 = texture2D(tNoise, P.xz / 610.0), n2 = texture2D(tNoise, P.zx / 97.0 + 0.3), n3 = texture2D(tNoise, P.xz / 17.0);
  vec2 cu = (P.xz - uRect.xy) * uRect.zw; vec4 c1 = texture2D(tC1, cu), c2 = texture2D(tC2, cu); gAO = c1.a; gSun = c1.b;
  #ifdef CORTADO   // acantilado (malla propia): oclusión en el vértice, sin el mapa de sol
  gAO = vTrk.y; gSun = 1.0; c1.r = c1.g = 0.0; c2 = vec4(0.0);
  #endif
  float slope = 1.0 - N.y, alt = P.y; vec2 dx = gDx.xz, dy = gDy.xz; float H = 0.5;
  float e = vTrk.x * 64.0;
  // hierba: dos tonos por manchas anchas y por altura
  float dry = clamp(smoothstep(0.38, 0.66, n1.r * 0.6 + n2.g * 0.4) * uAlt.z + smoothstep(uAlt.x, uAlt.y, alt + (n1.g - 0.5) * 160.0), 0.0, 1.0);
  #ifndef FARM
    dry *= smoothstep(2.0, 14.0, e);
  #endif
  #ifdef LAWN
    dry = 0.0; slope = 0.0; c1.r = 0.0; c1.g = 0.0; c2 = vec4(0.0);
  #endif
  vec3 var = vec3(1.0) + (vec3(n1.g, n2.r, n1.b) - 0.5) * vec3(0.34, 0.26, 0.22) + (n2.a - 0.5) * 0.22;
  { Smp s = smp(0, P.xz, dx, dy); gAlb = s.c * uTint[0] * var; gNrm = gn(s.n) * uLay[0].y; gRough = uLay[0].z; H = s.h; }
  if (dry > 0.04) { Smp s = smp(1, P.xz, dx, dy); put(s, dry, 1, uTint[1] * var, gn(s.n), H); }
  #ifdef FIELDS   // parcelas de cultivo (la misma rejilla que fieldEdge en layout.js)
  float fm = 1.0 - c2.a; if (fm > 0.02) {
    float fa = P.x + 38.0 * sin(P.z / 173.0) + 14.0 * sin(P.z / 61.0 + 1.3), fb = P.z + 34.0 * sin(P.x / 191.0 + 0.7) + 12.0 * sin(P.x / 73.0), fv = (-0.39 * fa + 0.92 * fb) / 128.0, fr = floor(fv), fu = (0.92 * fa + 0.39 * fb) / 182.0 + fract(fr * 0.618034), fc = floor(fu);
    vec2 fq = vec2(fract(fu), fract(fv)); float ed = min(min(fq.x, 1.0 - fq.x) * 182.0, min(fq.y, 1.0 - fq.y) * 128.0), id = fract(fc * 0.7548777 + fr * 0.5698403 + 0.37 * fract(fc * fr * 0.318)), id2 = fract(id * 17.31);
    float al = id2 < 0.5 ? fq.x * 182.0 : fq.y * 128.0, tl = clamp(px * 0.6, 0.0, 1.0), rw = mix(0.5 + 0.5 * sin(al * 8.4), 0.5, clamp(px * 5.0, 0.0, 1.0)), tr = smoothstep(0.55 + px, 0.2, abs(abs(fract(al / 21.0) - 0.5) * 21.0 - 0.9)) * (1.0 - clamp(px * 0.35, 0.0, 1.0));
    float lum = dot(gAlb, vec3(0.3, 0.6, 0.1)) * 9.0; lum = mix(1.0, clamp(lum, 0.5, 1.6), 0.55) * (0.86 + 0.28 * n2.r); vec3 fcol; float amt = 1.0, sw = 0.0;
    if (id < 0.24) { fcol = vec3(0.105, 0.155, 0.038); amt = 0.55; sw = 0.12 * step(0.5, id2); } else if (id < 0.44) { fcol = vec3(0.40, 0.285, 0.10); sw = 0.18; } else if (id < 0.60) { fcol = vec3(0.075, 0.135, 0.032); sw = 0.35; } else if (id < 0.69) { fcol = vec3(0.50, 0.40, 0.03); sw = 0.12; } else if (id < 0.80) { fcol = vec3(0.155, 0.10, 0.062); sw = 0.5; } else { fcol = vec3(0.19, 0.215, 0.07); sw = 0.1; fcol *= 0.9 + 0.22 * step(0.5, fract(al / 13.0)); }
    fcol *= lum * (1.0 - sw * (0.7 - rw)); fcol = mix(fcol, vec3(0.16, 0.115, 0.07), tr * 0.55 * step(0.24, id)); float fw = fm * amt * smoothstep(3.0, 6.0, ed); gAlb = mix(gAlb, fcol, fw); gRough = mix(gRough, 0.95, fw);
    #ifdef FARM
      gAlb = mix(gAlb, vec3(0.035, 0.055, 0.018), fm * smoothstep(9.0, 3.0, ed) * 0.8);   // setos de las lindes, de lejos
    #endif
  }
  #endif
  float rock = smoothstep(uRock.x, uRock.y, slope + (n2.g - 0.5) * 0.10 + (n3.r - 0.5) * 0.05), crag = smoothstep(uRock.z, uRock.w, slope + (n2.r - 0.5) * 0.16) * (1.0 - rock);
  float fl = smoothstep(0.25, 0.75, c1.r + (n2.b - 0.5) * 0.5 * step(0.01, c1.r));
  if (fl > 0.04) { Smp s = smp(2, P.xz, dx, dy); put(s, fl, 2, uTint[2] * var, gn(s.n), H); }
  float dirt = smoothstep(0.2, 0.8, c1.g + (n3.g - 0.5) * 0.7 * step(0.01, c1.g));
  #ifndef FARM
  #ifndef LAWN
    dirt = max(dirt, smoothstep(1.5, 0.5, e + (n3.r - 0.5) * 2.0) * 0.85);
  #endif
  #endif
  if (dirt > 0.04) { Smp s = smp(3, P.xz, dx, dy); put(s, dirt, 3, uTint[3], gn(s.n), H); }
  float scree = clamp(smoothstep(0.15, 0.6, c2.g + (n2.g - 0.5) * 0.5 * step(0.01, c2.g)) * smoothstep(0.03, 0.12, slope), 0.0, 1.0);
  if (scree > 0.04) { Smp s = smp(5, P.xz, dx, dy); put(s, scree, 5, uTint[5], gn(s.n), H); }
  if (crag > 0.04) { Smp s = smp(7, P.xz, dx, dy); put(s, crag, 7, uTint[7] * var, gn(s.n), H); }
  if (rock > 0.04) {   // roca: proyectada de lado (los estratos quedan horizontales) en los dos planos verticales
    vec2 w2 = pow(abs(N.xz), vec2(3.0)); w2 /= w2.x + w2.y + 1e-4; Smp s; s.c = vec3(0.0); s.n = vec2(0.0); s.h = 0.0; vec3 dn = vec3(0.0);
    float bend = (n1.r - 0.5) * 26.0;
    if (w2.x > 0.04) { Smp a = smp(4, vec2(P.z, -P.y + bend), vec2(gDx.z, -gDx.y), vec2(gDy.z, -gDy.y)); s.c += a.c * w2.x; s.h += a.h * w2.x; dn += vec3(0.0, a.n.y, a.n.x) * w2.x; }
    if (w2.y > 0.04) { Smp a = smp(4, vec2(P.x, -P.y + bend), vec2(gDx.x, -gDx.y), vec2(gDy.x, -gDy.y)); s.c += a.c * w2.y; s.h += a.h * w2.y; dn += vec3(a.n.x, a.n.y, 0.0) * w2.y; }
    float band = texture2D(tNoise, vec2(P.y / 90.0 + bend * 0.01, 0.31)).g; put(s, rock, 4, uTint[4] * (0.72 + 0.56 * band) * (0.85 + 0.3 * n1.g), dn, H);
  }
  float ice = c2.r, snow = uSnow.w * smoothstep(uSnow.x, uSnow.y, alt + (n1.r - 0.5) * 380.0 + (n2.g - 0.5) * 130.0 + (n3.g - 0.5) * 30.0 - slope * uSnow.z) * smoothstep(0.52, 0.36, slope + (n2.b - 0.5) * 0.2); snow = max(snow, smoothstep(0.3, 0.7, ice));
  #ifdef VOLCANO
    // Las laderas suaves del cono son ceniza y lava. La nieve baja por los
    // barrancos y deja al descubierto las aristas hasta cerca de la cumbre.
    vec2 radial = P.xz - uCone.xy;
    float r = length(radial);
    vec2 flow = radial / max(1., r) * (4.7 + r * .00017) + .043 * (n1.rg - .5);
    vec3 grooves = texture2D(tNoise, flow).rgb;
    float ash = texture(tA, vec3(P.xz / 640., 4.)).g;
    float cone = 1. - smoothstep(uCone.z, uCone.w, r);
    float rib = dot(grooves - .5, vec3(.76,.43,.22));
    gAlb = mix(gAlb, vec3(.083,.086,.102) * (.58 + 2. * ash + .65 * rib), cone);
    float line = alt + 950. * rib + (n1.a-.5)*215. - 690. * slope;
    snow = mix(snow, smoothstep(uSnow.x,uSnow.y,line), cone);
  #endif
  #ifdef ARENA   // playa y fondo de las calas: arena, mojada donde lame el agua
  #ifdef DUNAS   // arena suelta a cualquier altura, con los bordes deshilachados por la hierba
  snow = smoothstep(0.30, 0.62, ice + (n3.r - 0.5) * 0.45 * step(0.02, ice) + (n2.b - 0.5) * 0.35 * step(0.02, ice));
  #else
  snow *= smoothstep(9.0, 5.5, alt) * smoothstep(0.5, 0.3, slope);
  #endif
  if (snow > 0.04) { Smp s = smp(6, P.xz, dx, dy); float mj = smoothstep(uAlt.w + 0.75, uAlt.w + 0.2, alt + (n3.r - 0.5) * 0.35); put(s, snow, 6, uTint[6] * mix(1.0, 0.5, mj) * (0.9 + 0.2 * n2.r), gn(s.n) * (1.0 - 0.7 * mj), H); gRough = mix(gRough, 0.35, mj * snow); }
  #else
  if (snow > 0.04) { Smp s = smp(6, P.xz, dx, dy); vec3 t = uTint[6]; if (ice > 0.3) { float dk = smoothstep(0.62, 0.35, gAO); t = mix(t, t * vec3(0.42, 0.66, 0.82), clamp(dk + slope * 1.3 * step(alt, 700.0), 0.0, 1.0)); t *= mix(1.0, 0.62 + 0.5 * n3.r, step(alt, 420.0) * 0.8); } put(s, snow, 6, t, gn(s.n), H); }
  #endif
  #ifdef LAWN
    gAlb *= 1.0 + 0.10 * (smoothstep(-0.12, 0.12, sin(vUvT.y * 3.14159 * 0.75)) - 0.5) * smoothstep(260.0, 60.0, gDist);
  #endif
  #ifdef CORTADO   // franja mojada y algas a ras de agua, chorreras oscuras y manchas ocres
  { float w = P.y - uAlt.w + (n3.g - 0.5) * 1.2; gAlb *= mix(vec3(0.30, 0.31, 0.26), vec3(1.0), smoothstep(0.2, 1.5, w)); gRough = mix(0.35, gRough, smoothstep(0.1, 1.2, w)); float ch = texture2D(tNoise, vec2((P.x + P.z) / 31.0, P.y / 210.0)).b; gAlb *= mix(vec3(1.0), vec3(0.62, 0.60, 0.60), smoothstep(0.54, 0.72, ch) * rock); gAlb *= mix(vec3(1.0), vec3(1.16, 0.97, 0.74), smoothstep(0.5, 0.72, n1.b) * rock); }
  #endif
  #ifdef RAVINE
    vec2 fromFalls = P.xz - vec2(-535.,1290.);
    float cliffSide = (1.-smoothstep(122.,178.,length(fromFalls))) * smoothstep(.16,.44,slope);
    if(cliffSide>.001) {
      vec2 scarp = vec2(dot(fromFalls,vec2(.6,.8)), P.y + dot(fromFalls,vec2(.08,.14)));
      vec3 cracks = texture2D(tNoise, scarp*vec2(.041,.15) + n3.rg*.075).rgb;
      float fissure = smoothstep(.027,.11,abs(cracks.g-.54));
      float streak = texture2D(tNoise, scarp*vec2(.061,.007)).g;
      float lichen = smoothstep(.49,.69,streak*.56+cracks.r*.44+N.y*.29);
      vec3 basalt = gAlb*vec3(.26,.32,.34)*(.54+.67*cracks.b)*(.41+.59*fissure);
      gAlb = mix(gAlb,mix(basalt,vec3(.024,.060,.014)*(.55+.84*cracks.g),lichen),cliffSide);
      gRough = mix(gRough,.42+.45*lichen,cliffSide);
    }
    // El sotobosque recibe algo de luz reflejada del cielo en los claros.
    gAO = max(gAO, .36);
  #endif
  #ifdef GORGE
    // Basalto en sombra, mojado junto a la cortina y con musgo en las repisas.
    float wet = clamp(vTrk.z + (n3.r-.5) * .63, 0., 1.);
    float layers = sin(P.y*1.72 + dot(P.xz,vec2(.22,-.13)) + n2.r*5.);
    float seep = texture2D(tNoise,vec2((P.x*.6+P.z*.8)*.075,P.y*.006)).r;
    float moss = smoothstep(.19,.62,N.y + (n3.g-.5) * .89 + .4*seep) * (1.-.78*wet);
    wet = max(wet,.68*smoothstep(.57,.76,seep));
    gAlb *= .78 + .15*layers + .21*n3.b;
    gAlb *= mix(vec3(.69,.75,.73), vec3(.24,.33,.36),wet);
    gAlb = mix(gAlb,vec3(.033,.068,.015)*(.31 + n3.g),moss);
    gAlb *= .93 + .22 * texture2D(tNoise,vec2(P.x*.6+P.z*.8,P.y*3.)*.168).b;
    gRough = mix(gRough, .435, wet);
    gSun *= .45 + .55 * vTrk.y;
  #endif
  gNrm = normalize(N + gNrm * (1.0 - 0.45 * smoothstep(150.0, 1500.0, gDist)));
  diffuseColor.rgb *= gAlb;
}
`;
export function terrainMaterial({ tA, tN, c1, c2, rect, layers, rock, snow, alt, fields, mar, dunas, volcano, gorge }, kind = 'near') {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  const u = { tA: { value: tA }, tN: { value: tN }, tNoise: { value: noiseTex() }, tC1: { value: c1 }, tC2: { value: c2 }, uRect: { value: rect }, uLay: { value: layers.map((l) => new THREE.Vector4(l.scale, l.nrm ?? 1, l.rough ?? 0.95, 0)) }, uTint: { value: layers.map((l) => new THREE.Vector3(...(l.tint || [1, 1, 1]))) }, uRock: { value: new THREE.Vector4(...rock) }, uSnow: { value: new THREE.Vector4(...snow) }, uAlt: { value: new THREE.Vector4(...alt) } };
  m.userData.u = u; m.defines = { ...(kind === 'far' ? { FARM: 1 } : {}), ...(kind === 'lawn' ? { LAWN: 1 } : {}), ...(kind === 'cliff' ? { CORTADO: 1 } : {}), ...(fields ? { FIELDS: 1 } : {}), ...(mar || dunas ? { ARENA: 1 } : {}), ...(dunas ? { DUNAS: 1 } : {}) };
  if (volcano && (kind === 'near' || kind === 'far')) m.defines.RAVINE = 1;
  if (volcano && kind === 'far') {
    m.defines.VOLCANO = 1;
    u.uCone = { value: new THREE.Vector4(...volcano) };
  }
  if (gorge) m.defines.GORGE = 1;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying vec3 vWN; varying vec4 vTrk; varying vec2 vUvT;${kind === 'near' || kind === 'cliff' ? ' attribute vec4 trk;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vWP = (modelMatrix * vec4(position, 1.0)).xyz; vWN = mat3(modelMatrix) * normal; vTrk = ${kind === 'near' || kind === 'cliff' ? 'trk' : 'vec4(1.0)'}; vUvT = ${kind === 'lawn' ? 'uv' : 'vec2(0.0)'};`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + COMMON).replace('#include <map_fragment>', BODY)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * gRough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gNrm, 0.0)).xyz);')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directDiffuse *= gSun; reflectedLight.directSpecular *= gSun;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= gAO; reflectedLight.indirectSpecular *= gAO;');
  };
  m.userData.suelo = true; m.customProgramCacheKey = () => 'nat-terreno-' + kind + (fields ? 'c' : '') + (mar ? 'm' : '') + (dunas ? 'd' : '');
  return m;
}
