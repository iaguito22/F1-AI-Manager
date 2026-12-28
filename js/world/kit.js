// Construcción de edificios y mobiliario en pocas mallas: Kit junta piezas sueltas (con color por vértice) y Sweep barre un
// perfil a lo largo de la pista. Todo lo de un mismo material acaba en una sola malla.
import * as THREE from 'three';
import { roundBox } from './barriers.js';

const cache = new Map(), V = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), M = new THREE.Matrix4(), S = new THREE.Vector3(), Nm = new THREE.Matrix3(), col = new THREE.Color();
const unit = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };

export class Kit {
  /** T: circuito; pos(s, d, y) punto del mundo. Las piezas van a [s, d, y] = centro; x local a lo largo de la pista, z hacia fuera. */
  constructor(T, pos) { this.T = T; this.pos = pos; this.parts = new Map(); }
  part(k) { let p = this.parts.get(k); if (!p) this.parts.set(k, p = { P: [], N: [], C: [], U: [], I: [], n: 0 }); return p; }
  yaw(s) { const i = this.T.idx(s); return Math.atan2(this.T.tx[i], this.T.tz[i]); }
  add(k, g, s, d, y, [sx, sy, sz], color, { ry = 0, rx = 0, rz = 0, at } = {}) {
    const p = this.part(k); V.set(...(at || this.pos(s, d, y))); Q.setFromEuler(E.set(rx, this.yaw(s) + Math.PI / 2 + ry, rz, 'YXZ')); M.compose(V, Q, S.set(sx, sy, sz)); return this.put(p, g, M, color);
  }
  put(p, g, m, color) {
    const a = g.attributes, n = a.position.count; Nm.getNormalMatrix(m); col.set(color ?? 0xffffff);
    for (let i = 0; i < n; i++) { V.fromBufferAttribute(a.position, i).applyMatrix4(m); p.P.push(V.x, V.y, V.z); V.fromBufferAttribute(a.normal, i).applyMatrix3(Nm).normalize(); p.N.push(V.x, V.y, V.z); p.C.push(col.r, col.g, col.b); if (a.uv) p.U.push(a.uv.getX(i), a.uv.getY(i)); else p.U.push(0, 0); }
    if (g.index) for (let i = 0; i < g.index.count; i++) p.I.push(p.n + g.index.getX(i)); else for (let i = 0; i < n; i++) p.I.push(p.n + i); p.n += n; return this;
  }
  /** caja L (a lo largo) × H × D (fondo); r: canto redondeado en metros */
  box(k, s, d, y, L, H, D, color, o = {}) {
    if (o.r) return this.add(k, unit(`r${L},${H},${D},${o.r}`, () => roundBox(L, H, D, Math.min(o.r, L * 0.49, H * 0.49, D * 0.49))), s, d, y, [1, 1, 1], color, o);
    return this.add(k, unit('b', () => new THREE.BoxGeometry(1, 1, 1)), s, d, y, [L, H, D], color, o);
  }
  cyl(k, s, d, y, r, h, color, o = {}) { const n = o.n || 12; return this.add(k, unit('c' + n, () => new THREE.CylinderGeometry(1, 1, 1, n)), s, d, y, [r, h, r], color, o); }
  /** tubo entre dos puntos del mundo */
  bar(k, a, b, r, color, n = 6) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B); Q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); M.compose(A.add(B).multiplyScalar(0.5), Q, S.set(r, L, r)); return this.put(this.part(k), unit('c' + n, () => new THREE.CylinderGeometry(1, 1, 1, n)), M, color); }
  /** cuadrilátero con textura: esquinas abajo-izda, abajo-dcha, arriba-dcha, arriba-izda; uv [u0, v0, u1, v1] */
  quad(k, a, b, c, d, [u0, v0, u1, v1] = [0, 0, 1, 1], color = 0xffffff) {
    const p = this.part(k), A = new THREE.Vector3(...a), n = new THREE.Vector3(...b).sub(A).cross(new THREE.Vector3(...d).sub(A)).normalize(); col.set(color);
    for (const [q, u, v] of [[a, u0, v0], [b, u1, v0], [c, u1, v1], [d, u0, v1]]) { p.P.push(...q); p.N.push(n.x, n.y, n.z); p.C.push(col.r, col.g, col.b); p.U.push(u, v); }
    p.I.push(p.n, p.n + 1, p.n + 2, p.n, p.n + 2, p.n + 3); p.n += 4; return this;
  }
  /** mats: { clave: material }; sin sombra las claves de noCast */
  build(scene, mats, { noCast = [], name = 'boxes' } = {}) {
    const out = [];
    for (const [k, p] of this.parts) {
      if (!mats[k]) throw new Error('Kit sin material ' + k); const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(p.U, 2)); if (mats[k].vertexColors) g.setAttribute('color', new THREE.Float32BufferAttribute(p.C, 3)); g.setIndex(p.I);
      const m = new THREE.Mesh(g, mats[k]); m.castShadow = !noCast.includes(k); m.receiveShadow = true; m.matrixAutoUpdate = false; m.userData.noOcclude = true; m.name = name; scene.add(m); out.push(m);
    }
    return out;
  }
}

/** Barrido de tramos rectos de perfil a lo largo de la pista: cada tramo con sus propias esquinas (cantos vivos). */
export class Sweep {
  constructor(pos, step = 3) { this.pos = pos; this.step = step; this.parts = new Map(); }
  /** a, b: [d, y]; uv en metros: x a lo largo, y a lo alto del tramo. Con glass guarda además la dirección de la pista (aT). */
  strip(k, s0, len, a, b) {
    let p = this.parts.get(k); if (!p) this.parts.set(k, p = { P: [], U: [], A: [], I: [], n: 0 }); const n = Math.max(1, Math.ceil(len / this.step)), h = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let i = 0; i <= n; i++) { const s = s0 + (len * i) / n, A = this.pos(s, a[0], a[1]), B = this.pos(s, b[0], b[1]), C = this.pos(s + 1, a[0], a[1]), l = Math.hypot(C[0] - A[0], C[2] - A[2]) || 1, tx = (C[0] - A[0]) / l, tz = (C[2] - A[2]) / l; p.P.push(...A, ...B); { const u = s - s0 + (Math.round(a[1]) % 9) * 64; p.U.push(u, 0, u, h); }   // (el salto: que dos plantas no repitan despachos)
      p.A.push(tx, tz, tx, tz); }
    for (let i = 0; i < n; i++) { const q = p.n + i * 2; p.I.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); } p.n += (n + 1) * 2; return this;
  }
  /** cuadrilátero suelto con las mismas convenciones (a-b abajo, c-d arriba) */
  face(k, a, b, c, d) {
    let p = this.parts.get(k); if (!p) this.parts.set(k, p = { P: [], U: [], A: [], I: [], n: 0 }); const w = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, h = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]), tx = (b[0] - a[0]) / w, tz = (b[2] - a[2]) / w;
    p.P.push(...a, ...d, ...b, ...c); p.U.push(0, 0, 0, h, w, 0, w, h); for (let i = 0; i < 4; i++) p.A.push(tx, tz); const q = p.n; p.I.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); p.n += 4; return this;
  }
  build(scene, mats, { noCast = [], name = 'boxes' } = {}) {
    for (const [k, p] of this.parts) { if (!mats[k]) throw new Error('Sweep sin material ' + k); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p.P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(p.U, 2)); g.setAttribute('aT', new THREE.Float32BufferAttribute(p.A, 2)); g.setIndex(p.I); g.computeVertexNormals();
      const m = new THREE.Mesh(g, mats[k]); m.castShadow = !noCast.includes(k); m.receiveShadow = true; m.matrixAutoUpdate = false; m.userData.noOcclude = true; m.name = name; scene.add(m); }
  }
}

/** Muro cortina: vidrio que refleja el cielo, con despachos y gente detrás (interior calculado, sin geometría).
 *  Necesita uv en metros y el atributo aT (dirección horizontal de la fachada): lo que da Sweep. */
export function glassMaterial({ night = false, room = [6.4, 3.75, 7], bay = 1.6, lit = 0.75, frame = 0x5b6166 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0x8a979c, roughness: 0.05, metalness: 1, side: THREE.DoubleSide }), f = new THREE.Color(frame); m.defines = { ...m.defines, NO_WET: '' };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uRoom: { value: new THREE.Vector4(...room, bay) }, uLit: { value: new THREE.Vector2(lit, night ? 1.5 : 0.42) }, uFr: { value: new THREE.Vector3(f.r, f.g, f.b) } });
    sh.vertexShader = 'attribute vec2 aT; varying vec2 vGT, vGU;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGT = aT; vGU = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec4 uRoom; uniform vec2 uLit; uniform vec3 uFr; varying vec2 vGT, vGU; float glF = 0.0;
      vec3 glassRoom( vec3 V, vec3 N ) { vec3 T = normalize( vec3( vGT.x, 0.0, vGT.y ) ), O = cross( T, vec3( 0.0, 1.0, 0.0 ) ); O *= dot( V, O ) < 0.0 ? -1.0 : 1.0;
        vec3 d = vec3( dot( V, T ), V.y, max( 0.05, dot( V, O ) ) ), R = uRoom.xyz; ivec2 id = ivec2( floor( vGU / R.xy ) ); vec3 p = vec3( mod( vGU, R.xy ), 0.0 ); float h = sfHash( id + 7 ), h2 = sfHash( id + 31 );
        vec3 q = mix( - p, R - p, step( 0.0, d ) ) / ( abs( d ) + 1e-4 ) * sign( d + 1e-6 ); float t = min( min( q.x, q.y ), q.z ); vec3 x = p + d * t, c; float on = step( h, uLit.x );
        vec3 wall = mix( vec3( 0.62, 0.58, 0.52 ), mix( vec3( 0.5, 0.52, 0.55 ), vec3( 0.42, 0.3, 0.2 ), step( 0.7, h2 ) ), h2 );
        if ( t == q.y ) { if ( d.y > 0.0 ) { vec2 l = abs( fract( x.xz / vec2( 1.6, 2.4 ) ) - 0.5 ); c = vec3( 0.5 ) + vec3( 5.0, 4.6, 4.0 ) * step( l.x, 0.38 ) * step( l.y, 0.06 ); } else c = vec3( 0.16, 0.155, 0.15 ); }
        else if ( t == q.z ) { c = wall * 0.75; vec2 l = abs( vec2( fract( x.x / 3.2 ) - 0.5, ( x.y - 1.9 ) / 3.2 ) ); if ( l.x < 0.3 && l.y < 0.22 && h2 > 0.35 ) c = mix( vec3( 0.12, 0.25, 0.5 ), vec3( 0.6, 0.12, 0.1 ), sfHash( id + 53 ) ) * 1.5; }
        else c = wall * 0.55;
        c *= 1.0 - 0.45 * x.z / R.z;
        float tp = 1.5 / d.z; vec3 y = p + d * tp; if ( tp < t ) { float k = floor( y.x / 0.9 ), hp = sfHash( ivec2( int( k ) + id.x * 13, id.y + 3 ) ); vec2 b = vec2( ( fract( y.x / 0.9 ) - 0.5 ) * 0.9, y.y - 0.2 * hp + 0.1 ); float body = step( abs( b.x ), 0.2 - 0.07 * smoothstep( 1.0, 1.45, b.y ) ) * step( b.y, 1.42 ), head = step( length( ( b - vec2( 0.0, 1.6 ) ) * vec2( 1.2, 1.0 ) ), 0.13 ); if ( hp < 0.4 && body + head > 0.5 ) c = mix( vec3( 0.05, 0.06, 0.09 ), vec3( 0.45, 0.42, 0.38 ), step( 0.24, hp ) ) * 0.8; }
        return c * mix( 0.18, 1.0, on ) * uLit.y; }
      `).replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        { vec2 g = vec2( abs( fract( vGU.x / uRoom.w + 0.5 ) - 0.5 ) * uRoom.w, min( mod( vGU.y, uRoom.y ), uRoom.y - mod( vGU.y, uRoom.y ) ) ), w = fwidth( vGU ) * 0.7 + 1e-4;
          glF = max( ( 1.0 - smoothstep( 0.035, 0.035 + w.x, g.x ) ) * min( 1.0, 0.06 / w.x ), ( 1.0 - smoothstep( 0.05, 0.05 + w.y, g.y ) ) * min( 1.0, 0.08 / w.y ) ); metalnessFactor = mix( 1.0, 0.6, glF ); roughnessFactor = mix( 0.05, 0.4, glF ); diffuseColor.rgb = mix( diffuseColor.rgb * 0.55, uFr, glF ); }`)
      .replace('#include <emissivemap_fragment>', `{ vec3 gV = normalize( vFogW ); float fr = pow( 1.0 - abs( dot( normalize( normal ), normalize( vViewPosition ) ) ), 5.0 ); totalEmissiveRadiance += glassRoom( gV, normal ) * ( 1.0 - glF ) * ( 1.0 - fr ) * 0.8; }`);
  };
  m.customProgramCacheKey = () => 'vidrio'; return m;
}
