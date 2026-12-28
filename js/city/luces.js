// Luz que vuela: fuegos artificiales, drones que dibujan figuras, láseres y reflectores. Todo se calcula en la GPU; se refleja en el agua.
import * as THREE from 'three';
import { REFL } from './water.js';

const rnd = (a) => () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
const punto = 'float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; float a = pow(1.0 - d, 2.2) + 0.9 * smoothstep(0.35, 0.0, d);';
const mk = (o, scene) => { o.frustumCulled = false; o.raycast = () => {}; o.userData.dynamic = o.userData.noOcclude = true; o.layers.enable(REFL); o.renderOrder = 6; scene.add(o); return o; };

// ---------------------------------------------------------------- fuegos: sitios = [[x, y, z]…] desde donde suben
export class Fuegos {
  constructor(scene, sitios, { alto = [130, 260], n = 640 } = {}) {
    const p = new Float32Array(n * 3), s = new Float32Array(n * 4), r = rnd(9); this.r = r; this.sitios = sitios; this.alto = alto; this.t = 0; this.fin = -1; this.next = 0;
    for (let k = 0; k < n; k++) { const y = 1 - 2 * (k + 0.5) / n, a = k * 2.39996, q = Math.sqrt(1 - y * y); p.set([Math.cos(a) * q, y, Math.sin(a) * q], k * 3); s.set([r(), r(), r(), r()], k * 4); }
    this.g = new THREE.BufferGeometry(); this.g.setAttribute('position', new THREE.BufferAttribute(p, 3)); this.g.setAttribute('aS', new THREE.BufferAttribute(s, 4));
    this.shells = Array.from({ length: 16 }, () => {
      const u = { uO: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uT: { value: -9 }, uA: { value: new THREE.Color() }, uC: { value: new THREE.Color() }, uK: { value: new THREE.Vector4() }, uH: { value: 900 } };
      const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: `attribute vec4 aS; uniform vec3 uO, uB, uA, uC; uniform float uT, uH; uniform vec4 uK; varying vec3 vC;
          void main(){ vec3 p; float e = 0.0, tam = 2.3; vec3 c;
            if (uT < 0.0) { float t = clamp(1.0 + uT / 1.5 - aS.x * 0.13, 0.0, 1.0); p = mix(uB, uO, 1.0 - (1.0 - t) * (1.0 - t)) + (aS.yzw - 0.5) * vec3(1.0, 0.0, 1.0) * aS.x * 3.0; e = step(aS.w, 0.22) * (1.0 - aS.x) * 1.4; c = vec3(1.0, 0.66, 0.3); tam = 1.7; }
            else { float t = uT, cola = uK.y > 0.5 ? aS.x * 0.42 : aS.x * 0.10, tt = max(0.0, t - cola), v = uK.x * (uK.z > 0.5 ? 0.92 + 0.08 * aS.y : 0.45 + 0.55 * pow(aS.y, 0.4)); vec3 dir = position; if (uK.w > 0.5) { dir.y *= 0.12; dir = normalize(dir); }
              float s = (1.0 - exp(-1.9 * tt)) / 1.9; p = uO + dir * v * s; p.y -= (uK.y > 0.5 ? 9.0 : 5.0) * tt * tt * (1.0 - 0.45 * exp(-tt)); float vida = uK.y > 0.5 ? 3.8 : 2.7; e = pow(max(0.0, 1.0 - t / (vida * (0.7 + 0.3 * aS.z))), 1.5) * (1.0 - cola * 1.6);
              e *= mix(1.0, step(0.45, fract(aS.w * 17.0 + t * (6.0 + aS.z * 9.0))) * 1.7, smoothstep(0.9, 1.7, t) * step(0.4, aS.w)); c = mix(mix(uA, uC, smoothstep(0.45, 1.25, t + aS.z * 0.3)), vec3(1.0, 0.95, 0.85), exp(-t * 7.0)); }
            vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; float px = tam * uH * projectionMatrix[1][1] / max(1.0, -mv.z); gl_PointSize = clamp(px, 2.0, 30.0); vC = c * e * 26.0 * min(1.0, px * px / 2.6 + 0.35); if (e <= 0.002) gl_Position = vec4(9.0, 9.0, 9.0, 1.0); }`,
        fragmentShader: `varying vec3 vC; void main(){ ${punto} gl_FragColor = vec4(vC * a, 1.0); }` });
      const o = mk(new THREE.Points(this.g, m), scene); o.visible = false; return { o, u, t: 99, dur: 0 };
    });
    // el destello alumbra: main() lee this.luz (color por intensidad) si quiere
    this.luz = new THREE.Color(0, 0, 0);
  }
  // seg: lo que dura el espectáculo
  lanza(seg = 26) { this.fin = Math.max(this.fin, this.t + seg); }
  uno(dy = 0) {
    const s = this.shells.find((q) => q.t > q.dur); if (!s) return; const r = this.r, b = this.sitios[Math.floor(r() * this.sitios.length)], C = [[0xffc25a, 0xff7a2a], [0x7fe0ff, 0x2f7bff], [0xff6fb5, 0x8a4dff], [0x9dffb0, 0x24c77a], [0xfff0d0, 0xffb640], [0xff5a4a, 0xffd27a]][Math.floor(r() * 6)];
    s.u.uB.value.set(b[0] + (r() - 0.5) * 60, b[1], b[2] + (r() - 0.5) * 30); s.u.uO.value.set(b[0] + (r() - 0.5) * 150, b[1] + this.alto[0] + r() * (this.alto[1] - this.alto[0]) + dy, b[2] + (r() - 0.5) * 60); s.u.uA.value.set(C[0]); s.u.uC.value.set(C[1]);
    const sauce = r() < 0.3; s.u.uK.value.set(sauce ? 84 : 105 + r() * 85, sauce ? 1 : 0, r() < 0.45 ? 1 : 0, r() < 0.16 ? 1 : 0); s.t = -1.5; s.dur = sauce ? 4.4 : 3.0; s.o.visible = true;
  }
  update(dt, h = 900) {
    this.t += dt; if (this.t < this.fin) { this.next -= dt; if (this.next <= 0) { const f = this.fin - this.t < 5; this.uno(); if (f || this.r() < 0.35) this.uno(20); this.next = f ? 0.16 : 0.3 + this.r() * 0.65; } }
    this.luz.setRGB(0, 0, 0); for (const s of this.shells) { if (!s.o.visible) continue; s.t += dt; s.u.uT.value = s.t; s.u.uH.value = h * 0.5; if (s.t > s.dur) s.o.visible = false; else if (s.t > 0) this.luz.addScaledVector ? 0 : this.luz.add(s.u.uA.value.clone().multiplyScalar(Math.exp(-s.t * 3))); }
  }
}

// ---------------------------------------------------------------- drones: de una figura a otra, cada una muestreada de un dibujo
const FIG = {
  halcon: (g) => { g.beginPath(); g.moveTo(256, 60); g.bezierCurveTo(276, 60, 290, 78, 286, 98); g.bezierCurveTo(330, 84, 410, 60, 500, 96); g.bezierCurveTo(470, 104, 452, 112, 446, 122); g.lineTo(478, 132); g.bezierCurveTo(440, 134, 424, 142, 416, 152); g.lineTo(440, 166); g.bezierCurveTo(380, 160, 330, 172, 296, 190); g.lineTo(300, 236); g.lineTo(256, 216); g.lineTo(212, 236); g.lineTo(216, 190); g.bezierCurveTo(182, 172, 132, 160, 72, 166); g.lineTo(96, 152); g.bezierCurveTo(88, 142, 72, 134, 34, 132); g.lineTo(66, 122); g.bezierCurveTo(60, 112, 42, 104, 12, 96); g.bezierCurveTo(102, 60, 182, 84, 226, 98); g.bezierCurveTo(222, 78, 236, 60, 256, 60); g.fill(); },
  coche: (g) => { g.beginPath(); g.moveTo(20, 168); g.lineTo(26, 116); g.lineTo(70, 116); g.lineTo(80, 142); g.bezierCurveTo(130, 128, 180, 96, 222, 92); g.lineTo(236, 108); g.lineTo(282, 118); g.bezierCurveTo(350, 126, 420, 144, 486, 166); g.lineTo(500, 178); g.lineTo(20, 178); g.fill(); g.fillStyle = '#000'; for (const x of [112, 402]) { g.beginPath(); g.arc(x, 168, 46, 0, 7); g.fill(); } g.fillStyle = '#fff'; for (const x of [112, 402]) { g.beginPath(); g.arc(x, 168, 38, 0, 7); g.arc(x, 168, 17, 0, 7, true); g.fill('evenodd'); } g.beginPath(); g.arc(258, 98, 13, 0, 7); g.fill(); },
  palmera: (g) => { g.lineWidth = 13; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(236, 250); g.quadraticCurveTo(244, 170, 262, 100); g.stroke(); g.lineWidth = 10; for (const [x, y, a, b] of [[120, 120, 180, 40], [150, 176, 190, 80], [404, 120, 344, 40], [372, 176, 336, 80], [206, 36, 236, 40], [320, 36, 290, 40]]) { g.beginPath(); g.moveTo(262, 98); g.quadraticCurveTo(a, b, x, y); g.stroke(); } g.beginPath(); g.ellipse(250, 250, 90, 8, 0, 0, 7); g.fill(); },
  texto: (g) => { g.font = '900 118px "Titillium Web", Arial'; g.textAlign = 'center'; g.fillText('AL NOOR', 256, 168, 500); },
  luna: (g) => { g.beginPath(); g.arc(240, 130, 108, 0, 7); g.fill(); g.fillStyle = '#000'; g.beginPath(); g.arc(282, 104, 90, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(306, 112, 26, 0, 7); g.fill(); },
};
export class Drones {
  constructor(scene, [x, y, z], { n = 900, ancho = 300, giro = 0 } = {}) {
    const r = rnd(5), c = document.createElement('canvas'); c.width = 512; c.height = 264; const g = c.getContext('2d', { willReadFrequently: true }); this.n = n;
    this.fig = Object.values(FIG).map((f) => { g.fillStyle = '#000'; g.fillRect(0, 0, 512, 264); g.fillStyle = '#fff'; f(g); const D = g.getImageData(0, 0, 512, 264).data, on = (i, j) => i >= 0 && j >= 0 && i < 512 && j < 264 && D[(j * 512 + i) * 4] > 128, B = [], I = []; for (let j = 0; j < 264; j += 2) for (let i = 0; i < 512; i += 2) if (on(i, j)) (on(i - 3, j) && on(i + 3, j) && on(i, j - 3) && on(i, j + 3) ? I : B).push([i, j]);
      // mitad en el contorno y mitad repartida por dentro, sin que se junten
      const P = [], pon = (L, m) => { for (let k = 0; k < m; k++) { let best = null, bd = -1; for (let q = 0; q < 7; q++) { const e = L[Math.floor(r() * L.length)]; let d = 1e9; for (let w = Math.max(0, P.length - 260); w < P.length; w++) d = Math.min(d, (P[w][0] - e[0]) ** 2 + (P[w][1] - e[1]) ** 2); if (d > bd) { bd = d; best = e; } } P.push(best); } }; pon(B, Math.round(n * 0.55)); pon(I.length ? I : B, n - P.length);
      const o = new Float32Array(n * 3); P.sort((a, b) => a[0] - b[0]).forEach(([i, j], k) => { o[k * 3] = (i - 256) / 512 * ancho; o[k * 3 + 1] = (132 - j) / 512 * ancho; o[k * 3 + 2] = (r() - 0.5) * 6; }); return o; });
    this.g = new THREE.BufferGeometry(); this.a = new THREE.BufferAttribute(this.fig[0].slice(), 3); this.b = new THREE.BufferAttribute(this.fig[1].slice(), 3); const s = new Float32Array(n); for (let k = 0; k < n; k++) s[k] = r(); this.g.setAttribute('position', this.a); this.g.setAttribute('aB', this.b); this.g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
    this.u = { uK: { value: 0 }, uT: { value: 0 }, uH: { value: 900 }, uA: { value: new THREE.Color(0xffc66a) }, uC: { value: new THREE.Color(0x4fc4ff) } };
    this.o = mk(new THREE.Points(this.g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec3 aB; attribute float aS; uniform float uK, uT, uH; uniform vec3 uA, uC; varying vec3 vC; void main(){ float k = smoothstep(aS * 0.35, 0.65 + aS * 0.35, uK), h = sin(k * 3.1416); vec3 p = mix(position, aB, k) + vec3(sin(aS * 40.0 + uT * 0.5) * 0.7, cos(aS * 60.0 + uT * 0.6) * 0.7 + h * (aS - 0.5) * 50.0, h * (fract(aS * 7.0) - 0.5) * 70.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; float px = 1.9 * uH * projectionMatrix[1][1] / max(1.0, -mv.z); gl_PointSize = clamp(px, 2.0, 14.0); float w = 0.5 + 0.5 * sin(p.x * 0.02 + p.y * 0.03 - uT * 0.9); vC = mix(uA, uC, w) * (7.0 + 3.0 * sin(uT * 3.0 + aS * 60.0)) * min(1.0, px * px * 0.3 + 0.25); }`,
      fragmentShader: `varying vec3 vC; void main(){ ${punto} gl_FragColor = vec4(vC * a, 1.0); }` })), scene);
    this.o.position.set(x, y, z); this.giro = giro; this.k = 0; this.t = 0;
  }
  update(dt, h = 900) {
    this.t = Math.max(0, this.t + dt); const u = this.u; u.uT.value = this.t; u.uH.value = h * 0.5; const c = this.t % 17; u.uK.value = Math.max(0, Math.min(1, (c - 12) / 5)); const i = Math.floor(this.t / 17);
    if (i !== this.k) { this.k = i; const n = this.fig.length; this.a.array.set(this.fig[i % n]); this.b.array.set(this.fig[(i + 1) % n]); this.a.needsUpdate = this.b.needsUpdate = true; } this.o.rotation.y = this.giro + Math.sin(this.t * 0.11) * 0.35;
  }
}

// ---------------------------------------------------------------- haces: láser (fino) y reflectores (se abren). list: [{ p, az, el, l, w0, w1, c, k, v, d }]
export class Haces {
  constructor(scene, list) {
    const n = list.length, g = new THREE.InstancedBufferGeometry(), a = [new Float32Array(n * 4), new Float32Array(n * 4), new Float32Array(n * 4), new Float32Array(n * 4)];
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n; const c = new THREE.Color();
    list.forEach((h, k) => { a[0].set([...h.p, h.l], k * 4); a[1].set([h.az, h.el, h.w0, h.w1], k * 4); c.set(h.c); a[2].set([c.r * h.k, c.g * h.k, c.b * h.k, h.f || 0], k * 4); a[3].set([h.v || 0.2, h.d ?? 0.5, h.e ?? 0.15, k * 1.7], k * 4); });
    ['aP', 'aD', 'aC', 'aM'].forEach((q, i) => g.setAttribute(q, new THREE.InstancedBufferAttribute(a[i], 4)));
    this.u = { uT: { value: 0 }, uF: { value: 1 } };
    this.o = mk(new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec4 aP, aD, aC, aM; uniform float uT; varying vec3 vC; varying vec2 vQ; varying float vD;
        void main(){ float az = aD.x + aM.y * sin(uT * aM.x + aM.w), el = aD.y + aM.z * sin(uT * aM.x * 1.31 + aM.w * 2.3); vec3 d = vec3(cos(az) * cos(el), sin(el), sin(az) * cos(el)), p = aP.xyz + d * position.y * aP.w, v = normalize(cameraPosition - p), s = normalize(cross(d, v)); float px = length(cameraPosition - p) * 0.0011, w = mix(aD.z, aD.w, position.y), W = max(w, px); p += s * position.x * W;
          vQ = vec2(position.x, position.y); vC = aC.rgb * min(1.0, w / px) * (aC.a > 0.5 ? step(0.0, sin(uT * 0.37 + aM.w * 3.0)) : 1.0); vD = smoothstep(0.0, 0.25, length(cross(d, v))); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: 'uniform float uF; varying vec3 vC; varying vec2 vQ; varying float vD; void main(){ float a = 1.0 - abs(vQ.x); gl_FragColor = vec4(vC * uF * a * a * (3.0 - 2.0 * a) * pow(1.0 - vQ.y, 1.4) * vD, 1.0); }' })), scene);
  }
  update(dt) { this.u.uT.value += dt; }
}

// ---------------------------------------------------------------- fuentes que bailan: surtidores en línea, en arco y en corro
// chorros: [{ p: [x, y, z], h, fase, c }]
export class Fuentes {
  constructor(scene, chorros, { gotas = 46 } = {}) {
    const n = chorros.length * gotas, a = new Float32Array(n * 4), b = new Float32Array(n * 4), p = new Float32Array(n * 3), r = rnd(21), c = new THREE.Color();
    chorros.forEach((q, i) => { c.set(q.c || '#fff0d8'); for (let k = 0; k < gotas; k++) { const o = i * gotas + k; p.set(q.p, o * 3); a.set([(k + r()) / gotas, q.h, q.fase || 0, r()], o * 4); b.set([c.r, c.g, c.b, r() * 6.283], o * 4); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aA', new THREE.BufferAttribute(a, 4)); g.setAttribute('aB', new THREE.BufferAttribute(b, 4)); this.u = { uT: { value: 0 }, uH: { value: 900 } };
    this.o = mk(new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec4 aA, aB; uniform float uT, uH; varying vec3 vC;
        void main(){ float act = floor(uT / 14.0), m = mod(act, 4.0), f = aA.z, e = 0.5 + 0.5 * sin(uT * (m < 1.0 ? 1.1 : m < 2.0 ? 2.3 : m < 3.0 ? 0.7 : 3.1) - f * (m < 2.0 ? 7.0 : 16.0)); e = mix(0.22, 1.0, pow(e, m > 2.5 ? 5.0 : 1.6)); float H = aA.y * e, T = 2.0 * sqrt(2.0 * H / 9.8), t = fract(aA.x + uT / max(T, 0.6)) * T, v = sqrt(2.0 * 9.8 * H);
          float sw = m > 0.5 && m < 1.5 ? sin(uT * 1.4 + f * 6.0) * 0.16 : 0.0, sp = 0.05 + 0.05 * aA.w; vec3 q = position + vec3((cos(aB.w) * sp + sw) * v * t * 0.5, max(0.0, v * t - 4.9 * t * t), sin(aB.w) * sp * v * t * 0.5);
          vec4 mv = viewMatrix * vec4(q, 1.0); gl_Position = projectionMatrix * mv; float px = (0.55 + 1.3 * t / T) * uH * projectionMatrix[1][1] / max(1.0, -mv.z); gl_PointSize = clamp(px, 1.5, 30.0); vC = aB.rgb * (0.5 + 1.3 * exp(-q.y * 0.09)) * min(1.0, px * px * 0.18 + 0.12) * (0.55 + 0.45 * aA.w); }`,
      fragmentShader: 'varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; gl_FragColor = vec4(vC * pow(1.0 - d, 1.5) * 0.55, 1.0); }' })), scene);
  }
  update(dt, h = 900) { this.u.uT.value += dt; this.u.uH.value = h * 0.5; }
}
// luces sueltas a lo lejos (pueblos, carreteras, balizas): puntos con tamaño mínimo en pantalla. list: [x, y, z, r, g, b, parpadeo]
export function puntos(scene, list, tam = 2.6) {
  const g = new THREE.BufferGeometry(), p = [], c = [], u = { uT: { value: 0 }, uH: { value: 900 } }; for (const q of list) { p.push(q[0], q[1], q[2]); c.push(q[3], q[4], q[5], q[6] || 0); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(c, 4));
  const o = mk(new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 aC; uniform float uT, uH; varying vec3 vC; void main(){ vec4 mv = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; float px = ${tam.toFixed(1)} * uH * projectionMatrix[1][1] / max(1.0, -mv.z); gl_PointSize = clamp(px, 2.2, 18.0); vC = aC.rgb * min(1.0, px * px * 0.2 + 0.25) * (aC.a > 0.0 ? smoothstep(0.2, 0.6, sin(uT * aC.a + position.x)) : 0.85 + 0.15 * sin(uT * 2.0 + position.x * 3.0)); }`,
    fragmentShader: `varying vec3 vC; void main(){ ${punto} gl_FragColor = vec4(vC * a, 1.0); }` })), scene);
  return { o, update(dt, h = 900) { u.uT.value += dt; u.uH.value = h * 0.5; } };
}
// resplandor de la ciudad en la calima, detrás de las torres
export function resplandor(scene, [x, y, z], w, h, c, k) {
  const g = new THREE.PlaneGeometry(w, h, 1, 1); g.translate(0, h / 2, 0); const o = mk(new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color(c).multiplyScalar(k) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 vQ; void main(){ vQ = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform vec3 uC; varying vec2 vQ; void main(){ float x = (vQ.x - 0.5) * 2.0, a = pow(max(0.0, 1.0 - x * x), 1.6) * exp(-vQ.y * 4.5) * (1.0 - smoothstep(0.7, 1.0, vQ.y)); gl_FragColor = vec4(uC * a, 1.0); }' })), scene); o.position.set(x, y, z); o.renderOrder = -1; return o;
}
