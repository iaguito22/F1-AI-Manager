// Cielo fotográfico HDR y todo lo que sale de él: entorno (IBL), sol, colores de la bruma. Con lluvia se funde con un cielo
// cubierto y el entorno se vuelve a calcular a escalones, así reflejos, luz y fondo cuentan siempre lo mismo.
import * as THREE from 'three';
import { ATM } from './chunks.js';
import { BOLT } from './storm.js';
import { PROFILES, RAIN_SKY } from './profiles.js';

const BASE = new URL('../../assets/sky/', import.meta.url).href;
const loader = new THREE.TextureLoader();
async function loadSkyTex(name) {
  const tex = await loader.loadAsync(BASE + name + '.webp');
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping; tex.generateMipmaps = false; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.colorSpace = THREE.NoColorSpace;
  return tex;
}
async function loadSky(name) {
  const [info, tex] = await Promise.all([fetch(BASE + name + '.json').then((r) => r.json()), loadSkyTex(name)]);
  return { info, tex };
}
const v3 = (a, k = 1) => new THREE.Vector3(a[0] * k, a[1] * k, a[2] * k);

const VS = `varying vec3 vDir;
void main() { vDir = position; vec4 p = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1.0 );
  #ifdef USE_REVERSED_DEPTH_BUFFER
  p.z = 0.0;
  #else
  p.z = p.w * 0.9999999;
  #endif
  gl_Position = p; }`;
const FS = `varying vec3 vDir;
uniform sampler2D uA, uB; uniform vec4 uPA, uPB; uniform vec3 uTA, uTB, uSunC, uGround, uAzul; uniform float uCloud, uEnv, uNight;
uniform vec4 uAtm[6]; uniform vec4 uBolt; uniform float uBow, uVeil; uniform vec2 uEl;
float sh2( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1030 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x ); }
float sn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( sh2( i ), sh2( i + vec2( 1.0, 0.0 ) ), f.x ), mix( sh2( i + vec2( 0.0, 1.0 ) ), sh2( i + 1.0 ), f.x ), f.y ); }
vec4 cub( float v ) { vec4 n = vec4( 1.0, 2.0, 3.0, 4.0 ) - v, s = n * n * n; float x = s.x, y = s.y - 4.0 * s.x, z = s.z - 4.0 * s.y + 6.0 * s.x; return vec4( x, y, z, 6.0 - x - y - z ) / 6.0; }
// foto en curva logarítmica: P = giro, k, tope, brillo; E = altura del sol en la foto y en el circuito (la foto se estira para que haya un solo sol)
vec3 sky( sampler2D t, vec4 P, vec3 d, vec2 E ) {
  float el = asin( clamp( d.y, -0.034, 1.0 ) ); el = el < E.y ? el * E.x / E.y : E.x + ( el - E.y ) * ( 1.5707963 - E.x ) / ( 1.5707963 - E.y );
  vec2 uv = vec2( fract( ( atan( d.z, d.x ) + P.x ) / 6.2831853 ), 1.0 - ( 1.5707963 - el ) / 1.6057029 );
  vec2 sz = vec2( textureSize( t, 0 ) ), q = uv * sz - 0.5, f = fract( q ); q -= f;   // bicúbico: ampliada no se ven los píxeles
  vec4 X = cub( f.x ), Y = cub( f.y ), c = q.xxyy + vec2( -0.5, 1.5 ).xyxy, s = vec4( X.xz + X.yw, Y.xz + Y.yw ), o = ( c + vec4( X.yw, Y.yw ) / s ) / sz.xxyy;
  float sx = s.x / ( s.x + s.y ), sy = s.z / ( s.z + s.w );
  vec3 g = mix( mix( textureLod( t, o.yw, 0.0 ).rgb, textureLod( t, o.xw, 0.0 ).rgb, sx ), mix( textureLod( t, o.yz, 0.0 ).rgb, textureLod( t, o.xz, 0.0 ).rgb, sx ), sy );
  return ( exp2( g * log2( 1.0 + P.z * P.y ) ) - 1.0 ) / P.y * P.w;
}
void main() {
  vec3 d = normalize( vDir ), c = vec3( 0.0 ); float cs = dot( d, uAtm[2].xyz );
  if ( uCloud < 0.999 ) c = sky( uA, uPA, d, uEl ) * uTA;
  if ( uNight > 0.5 && uEnv < 0.5 ) {   // noche: fuera el gris de la exposición larga; azul profundo arriba, estrellas y Vía Láctea limpias, y el resplandor de la ciudad
    float y = max( d.y, 0.0 ), ci = 0.5 + 0.5 * dot( normalize( vec3( d.x, 1e-4, d.z ) ), normalize( vec3( uAtm[2].x, 0.0, uAtm[2].z ) + 1e-5 ) );
    c = max( vec3( 0.0 ), c - vec3( 0.0112, 0.0105, 0.0108 ) ) * vec3( 1.5, 1.6, 1.85 ) * smoothstep( 0.06, 0.4, y ) + mix( vec3( 0.0095, 0.0145, 0.028 ), vec3( 0.0022, 0.0038, 0.0095 ), sqrt( y ) )
      + vec3( 0.052, 0.03, 0.015 ) * exp( - y * 7.0 ) * ( 0.25 + 0.75 * ci * ci );
  }
  if ( uCloud < 0.999 && uEnv < 0.5 && uNight < 0.5 ) { float an = acos( clamp( cs, -1.0, 1.0 ) );   // con velo de nube el sol es un resplandor sin borde
    c += mix( uSunC * smoothstep( 0.99994, 0.99998, cs ), uSunC * ( 0.16 * exp( - an * an * 9000.0 ) + 0.035 * exp( - an * 26.0 ) + 0.009 * exp( - an * 6.0 ) ) * ( 0.7 + 0.6 * dot( c, vec3( 0.33 ) ) ), uVeil ) * ( 1.0 - uCloud ); }
  if ( uCloud > 0.001 ) c = mix( c, sky( uB, uPB, d, vec2( 0.7 ) ) * uTB, smoothstep( 0.0, 1.0, uCloud ) );
  if ( uCloud > 0.05 && uEnv < 0.5 && d.y > -0.05 ) {   // nubes bajas que corren y chubascos descolgándose a lo lejos
    vec2 q = d.xz / ( abs( d.y ) + 0.16 ) + uAtm[3].zw * 0.0016; float n = sn( q * 0.9 ) * 0.5 + sn( q * 2.1 + 4.0 ) * 0.3 + sn( q * 4.7 + 9.0 ) * 0.2; n = smoothstep( 0.2, 0.85, n ); c *= mix( 1.0, 0.5 + 0.95 * n, uCloud );
    float az = atan( d.z, d.x ), sh = sn( vec2( az * 9.0 + uAtm[4].w * 0.004, d.y * 1.5 ) ) * 0.65 + sn( vec2( az * 31.0, d.y * 3.0 + 7.0 ) ) * 0.35; c *= 1.0 - 0.42 * uCloud * uAtm[4].z * smoothstep( 0.5, 0.72, sh ) * smoothstep( 0.42, 0.06, d.y );
  }
  if ( uBolt.w > 0.0 && uEnv < 0.5 ) {   // relámpago: las nubes se encienden por dentro alrededor de donde cae
    float g = max( 0.0, dot( d, uBolt.xyz ) ), tx = dot( c, vec3( 0.33 ) ); tx = 0.35 + 1.1 * smoothstep( 0.2, 1.4, tx / ( tx + ( uNight > 0.5 ? 0.02 : 0.45 ) ) * 1.6 ); c += uBolt.w * vec3( 0.72, 0.8, 1.0 ) * ( uNight > 0.5 ? 0.55 : 1.5 ) * tx * ( 0.09 + 0.45 * pow( g, 7.0 ) + 0.9 * pow( g, 60.0 ) ); }
  if ( uEnv < 0.5 && uNight < 0.5 ) c *= 1.32 * mix( uAzul, vec3( 1.0 ), max( uCloud, smoothstep( 0.9, 1.0, cs ) ) );   // el fondo, un punto más claro que la luz que da: como lo ve una cámara de televisión
  float a = 0.5 + 0.5 * dot( normalize( vec3( d.x, 1e-4, d.z ) ), normalize( vec3( uAtm[2].x, 0.0, uAtm[2].z ) + 1e-5 ) ); vec3 fogC = mix( uAtm[1].rgb, uAtm[0].rgb, a * a * a );
  float hz = clamp( ( uAtm[0].w / max( 1e-6, uAtm[2].w ) ) / max( d.y, 0.012 ) + 9000.0 * uAtm[1].w * exp( - d.y * 14.0 ), 0.0, 12.0 );   // bruma acumulada mirando al horizonte
  c = mix( fogC * ( 1.0 + uBolt.w * ( uNight > 0.5 ? 1.6 : 0.5 ) ), c, exp( - hz ) );
  if ( uBow > 0.01 && uEnv < 0.5 ) {   // arcoíris: 42 grados alrededor de la sombra de la cabeza; dentro, el cielo clarea; por fuera, el segundo arco, al revés y flojo
    float g = degrees( acos( clamp( - cs, -1.0, 1.0 ) ) ); vec3 t = vec3( 42.2, 41.4, 40.6 ), e = ( g - t ) / vec3( 0.55, 0.5, 0.6 ), e2 = ( g - vec3( 50.6, 51.9, 53.2 ) ) / vec3( 0.95, 0.9, 1.05 );
    float k = uBow * ( 0.55 + 0.45 * sn( d.xz * 3.0 + uAtm[4].w * 0.01 ) ) * smoothstep( -0.02, 0.03, d.y ), Y = dot( c, vec3( 0.33 ) ); c += ( exp( - e * e ) * vec3( 0.34, 0.25, 0.36 ) + exp( - e2 * e2 ) * vec3( 0.08, 0.06, 0.09 ) + 0.06 * smoothstep( 41.5, 38.0, g ) ) * k * ( 0.35 + Y * 0.65 ); }
  if ( uEnv > 0.5 ) c = mix( vec3( dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ) ), c, 0.72 );   // (la sombra pura del cielo sale demasiado azul en pantalla)
  if ( uEnv > 0.5 ) c = mix( c, uGround, smoothstep( 0.0, -0.06, d.y ) );
  gl_FragColor = vec4( c, 1.0 );
}`;

export async function createSky(id, renderer, scene, Q) {
  const P = PROFILES[id] || PROFILES.gp;
  // carga el cielo de lluvia en segundo plano mientras se construye el circuito (en seco no se muestrea en el frame 0)
  const rainTexP = loadSkyTex(RAIN_SKY);
  const [A, rainInfo] = await Promise.all([loadSky(P.sky), fetch(BASE + RAIN_SKY + '.json').then((r) => r.json())]);
  const B = { info: rainInfo, tex: A.tex };
  const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - P.el), THREE.MathUtils.degToRad(P.az));
  const azOf = (s) => Math.atan2(s[2], s[0]), azW = Math.atan2(sunDir.z, sunDir.x);
  // la luz que da la foto, a escala: sol (perpendicular) y cielo (sobre el suelo)
  const TA = v3(P.air || [1, 1, 1]), sunE = P.sunE ? v3(P.sunE) : v3(A.info.sunE, P.k * P.sun).multiply(v3(P.tint || [1, 1, 1])), skyE = v3(A.info.skyE, P.k).multiply(TA), lum = (v) => v.x * 0.2126 + v.y * 0.7152 + v.z * 0.0722;
  // lluvia: el cielo cubierto se ajusta para que llegue al suelo una parte de la luz de antes, con el tono del momento
  const clearE = lum(sunE) * sunDir.y + lum(skyE), rainK = (P.night ? 0.06 : 0.33 * clearE) / lum(v3(B.info.skyE));
  const tint = P.night ? new THREE.Vector3(1.05, 0.95, 0.9) : id === 'mount' ? new THREE.Vector3(0.9, 0.97, 1.09) : new THREE.Vector3(0.88, 0.99, 1.13);
  const U = { uA: { value: A.tex }, uB: { value: B.tex }, uAtm: { value: ATM }, uTA: { value: TA }, uTB: { value: tint }, uCloud: { value: 0 }, uBolt: BOLT, uBow: { value: 0 }, uVeil: { value: P.veil || 0 }, uEl: { value: new THREE.Vector2(P.night ? 45 : A.info.elev, P.night ? 45 : P.el).multiplyScalar(Math.PI / 180) }, uEnv: { value: 0 }, uNight: { value: P.night ? 1 : 0 },
    uPA: { value: new THREE.Vector4(azOf(A.info.sun) - azW, A.info.k, A.info.cap, P.k) }, uPB: { value: new THREE.Vector4(1.3, B.info.k, B.info.cap, rainK) },
    uSunC: { value: sunE.clone().multiplyScalar(P.el < 15 ? 14 : 30) }, uGround: { value: new THREE.Vector3() }, uAzul: { value: v3(P.azul || [1, 1, 1]) } };
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VS, fragmentShader: FS, side: THREE.BackSide, depthWrite: false, fog: false });
  const geo = new THREE.SphereGeometry(10, 48, 24), dome = new THREE.Mesh(geo, mat);
  dome.frustumCulled = false; dome.renderOrder = 900; dome.name = 'cielo'; dome.userData.noOcclude = true; dome.matrixAutoUpdate = false; scene.add(dome);
  // ---- entorno: el mismo cielo con el suelo iluminado por debajo (y, de noche, los focos: ver envExtra)
  const envScene = new THREE.Scene(), envMat = mat.clone(); envMat.uniforms = { ...U, uEnv: { value: 1 } };
  const envDome = new THREE.Mesh(geo, envMat); envDome.frustumCulled = false; envScene.add(envDome);
  if (P.night) {
    const lampM = new THREE.MeshBasicMaterial({ color: new THREE.Color(19, 20, 22) });
    for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2, b = new THREE.Mesh(new THREE.BoxGeometry(9, 3, 0.5), lampM); b.position.set(Math.cos(a) * 80, 30 + (k % 3) * 9, Math.sin(a) * 80); b.lookAt(0, 0, 0); envScene.add(b); }
  }
  const pm = new THREE.PMREMGenerator(renderer); let rt = null;
  const fogA = [v3(A.info.horSun, P.k), v3(A.info.horAnti, P.k).lerp(v3(A.info.horSide, P.k), 0.5)]; for (const f of fogA) f.multiply(TA);
  if (P.fog) { fogA[0].fromArray(P.fog[0]); fogA[1].fromArray(P.fog[1]); }
  const fogB = P.night ? v3([0.06, 0.055, 0.052]) : v3(B.info.horSide, rainK * 1.15).multiply(tint);
  const S = { profile: P, dome, sunDir, sunE, cloud: -1, envCloud: -9, envT: 0, fogA, fogB };
  S.rainReady = rainTexP.then((tex) => { B.tex = U.uB.value = envMat.uniforms.uB.value = tex; if (S.cloud > 0.001) S.buildEnv(); });
  if (!P.night) { for (const f of fogA) f.multiplyScalar(1.32); fogB.multiplyScalar(1.32); }
  const f0 = new THREE.Vector3(), f1 = new THREE.Vector3();
  S.buildEnv = () => {
    const c = S.cloud, E = (lum(sunE) * sunDir.y * (1 - c) + lum(skyE) * (1 - c) + lum(v3(B.info.skyE, rainK)) * c), g = P.ground;
    U.uGround.value.set(g[0], g[1], g[2]).multiplyScalar(E / Math.PI);
    const old = rt, at = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
    rt = pm.fromScene(envScene, 0, 0.1, 200, { size: Q.env }); renderer.shadowMap.autoUpdate = at;
    scene.environment = rt.texture; old?.dispose(); S.envCloud = c; S.envT = 0;
  };
  // cloud 0..1: cuánto se ha cubierto; haze y rain: aire más denso cuando llueve
  S.update = (dt, cloud, rain, wet) => {
    S.cloud = U.uCloud.value = cloud; U.uBow.value = P.night || P.el > 40 ? 0 : Math.min(1, wet * 1.6) * Math.min(1, Math.max(0, (1 - cloud) * 1.5 - 0.25));   // (sale el sol con todo aún mojado)
    S.envT += dt;
    f0.copy(fogA[0]).lerp(fogB, cloud); f1.copy(fogA[1]).lerp(fogB, cloud);
    ATM[0] = f0.x; ATM[1] = f0.y; ATM[2] = f0.z; ATM[3] = P.haze[0] + cloud * 1.2e-4 + rain * rain * (P.canopyLight ? .48e-3 : .9e-3) + rain * 2e-4 + wet * 1.5e-4;
    ATM[4] = f1.x; ATM[5] = f1.y; ATM[6] = f1.z; ATM[7] = P.haze[2] * (1 + 0.6 * cloud);
    ATM[8] = sunDir.x; ATM[9] = sunDir.y; ATM[10] = sunDir.z; ATM[11] = 1 / (P.haze[1] * (1 - 0.35 * rain));
    if (Math.abs(cloud - S.envCloud) > 0.12 || (Math.abs(cloud - S.envCloud) > 0.012 && S.envT > 1.5) || S.envCloud < 0) S.buildEnv();
  };
  return S;
}
