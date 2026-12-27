// Sombras de los coches donde no manda el sol: de noche y en los túneles.
// De noche cada torre de focos hace su sombra: alrededor de cada coche, cuatro sombras suaves que giran y se cruzan al pasar
// entre torres. Una sola llamada para los 22 (un rectángulo pegado al asfalto por coche; la silueta se calcula en el shader).
import * as THREE from 'three';
import { ATM } from './chunks.js';
import { floodList } from './floods.js';
import { inTunnel, tunnelInfo } from './tunnel.js';

const NL = 4, HX = 4.6, HZ = 6.6;
const VS = `attribute vec4 aL0, aL1, aL2, aL3; varying vec2 vP; flat varying vec4 vL0, vL1, vL2, vL3;
void main() { vP = position.xz; vL0 = aL0; vL1 = aL1; vL2 = aL2; vL3 = aL3; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4( position, 1.0 ); }`;
const FS = `varying vec2 vP; flat varying vec4 vL0, vL1, vL2, vL3; uniform vec4 uAtm[6];
float bx( vec2 p, vec2 h, float s ) { vec2 q = smoothstep( vec2( - s ), vec2( s ), h - abs( p ) ); return q.x * q.y; }
// silueta del coche por capas: suelo, dos ejes, tapa motor, alerones; cada una se corre según su altura
float sh( vec4 L ) {
  if ( L.w < 0.004 ) return 0.0; vec2 d = L.xy; float s = 0.0, k;
  for ( int i = 0; i < 2; i ++ ) { k = float( i ) * 0.5 + 0.5;
    s = max( s, bx( vP - d * 0.38 * k - vec2( 0.0, - 0.1 ), vec2( 0.74, 1.75 ), 0.06 + 0.10 * k ) );
    s = max( s, bx( vP - d * 0.70 * k - vec2( 0.0, 1.8 ), vec2( 0.98, 0.33 ), 0.06 + 0.16 * k ) );
    s = max( s, bx( vP - d * 0.72 * k - vec2( 0.0, - 1.8 ), vec2( 0.98, 0.35 ), 0.06 + 0.16 * k ) );
    s = max( s, bx( vP - d * 0.92 * k - vec2( 0.0, - 0.5 ), vec2( 0.2, 0.95 ), 0.08 + 0.2 * k ) * 0.95 );
    s = max( s, bx( vP - d * 0.95 * k - vec2( 0.0, - 2.5 ), vec2( 0.5, 0.18 ), 0.08 + 0.2 * k ) * 0.9 );
    s = max( s, bx( vP - d * 0.22 * k - vec2( 0.0, 2.6 ), vec2( 0.9, 0.24 ), 0.05 + 0.08 * k ) * 0.9 ); }
  return s * L.w;
}
void main() { float a = clamp( 1.0 - ( 1.0 - sh( vL0 ) ) * ( 1.0 - sh( vL1 ) ) * ( 1.0 - sh( vL2 ) ) * ( 1.0 - sh( vL3 ) ) * ( 1.0 - sh( vec4( 0.0, 0.0, 0.0, 0.45 ) ) ), 0.0, 0.9 ); a *= 1.0 - 0.6 * uAtm[4].x; if ( a < 0.004 ) discard; gl_FragColor = vec4( vec3( 1.0 - a ), 1.0 ); }`;

export class NightCars {
  constructor(scene, cars) {
    const N = 32, g = new THREE.PlaneGeometry(HX * 2, HZ * 2); g.rotateX(-Math.PI / 2); g.translate(0, 0.03, 0);
    this.at = Array.from({ length: NL }, (_, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aL' + k, a); return a; });
    const m = new THREE.ShaderMaterial({ uniforms: { uAtm: { value: ATM } }, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    this.mesh = new THREE.InstancedMesh(g, m, N); this.mesh.name = 'sombras de los focos'; this.mesh.frustumCulled = false; this.mesh.renderOrder = -5; this.mesh.matrixAutoUpdate = false; this.mesh.count = 0; this.mesh.userData.noOcclude = true;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.cars = cars; scene.add(this.mesh);
  }
  update(camera) {
    const L = floodList(); let n = 0, tn = null; const tun = tunnelInfo(); if (!L.length && !tun) return;
    for (const r of this.cars) {
      if (!r.visible || n >= 32) continue; const p = r.position; if (camera.position.distanceToSquared(p) > 9e4) continue;
      if (tun && (tn = inTunnel(p.x, p.z))) {   // bajo las lámparas: contacto oscuro y una sombra a cada lado
        const a = r.rotation.y - tn[2], c = Math.cos(a), s = Math.sin(a), k = Math.min(1, tn[1] / 12), o = n * 4, put = (q, dl, w) => { const A = this.at[q].array; A[o] = c * dl; A[o + 1] = s * dl; A[o + 3] = w * k; };
        put(0, 0, 0.3); put(1, (tn[0] - tun.row) / tun.RH * 1.3, 0.34); put(2, (tn[0] + tun.row) / tun.RH * 1.3, 0.34); put(3, 0, 0); r.updateMatrix(); this.mesh.setMatrixAt(n++, r.matrix); continue;
      }
      if (!L.length) continue;
      // las cuatro torres que más luz le dan, con peso continuo para que ninguna aparezca de golpe
      const best = this.best ||= Array.from({ length: NL + 1 }, () => [0, null]); for (const b of best) { b[0] = 0; b[1] = null; }
      for (const l of L) {
        const dx = p.x - l.x, dz = p.z - l.z, r2 = dx * dx + dz * dz; if (r2 > 25600) continue;
        const H = Math.max(4, l.y - p.y), d = Math.sqrt(r2 + H * H), c = (dx * l.dx - H * l.dy + dz * l.dz) / d, e = Math.max(0, c) * H / d / (d * d + 2200);
        if (e > best[NL][0]) { best[NL][0] = e; best[NL][1] = l; for (let k = NL; k > 0 && best[k][0] > best[k - 1][0]; k--) { const t = best[k]; best[k] = best[k - 1]; best[k - 1] = t; } }
      }
      const cut = best[NL][0]; let sum = 1e-9; for (let k = 0; k < NL; k++) sum += Math.max(0, best[k][0] - cut);
      const c = Math.cos(r.rotation.y), s = Math.sin(r.rotation.y);
      for (let k = 0; k < NL; k++) {
        const l = best[k][1], a = this.at[k].array, o = n * 4; if (!l) { a[o + 3] = 0; continue; }
        const H = Math.max(4, l.y - p.y); let dx = (p.x - l.x) / H, dz = (p.z - l.z) / H; const q = Math.hypot(dx, dz), m = q > 3 ? 3 / q : 1; dx *= m; dz *= m;
        a[o] = dx * c - dz * s; a[o + 1] = dx * s + dz * c; a[o + 3] = Math.min(0.62, 1.7 * Math.max(0, best[k][0] - cut) / sum);
      }
      r.updateMatrix(); this.mesh.setMatrixAt(n++, r.matrix);
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true; for (const a of this.at) a.needsUpdate = true;
  }
}
