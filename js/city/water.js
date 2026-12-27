// Agua: rejilla polar que sigue a la cámara, oleaje, reflejo plano de lo que está en la capa REFL, color por profundidad,
// espuma en orillas y crestas, y brillo del sol o de las luces. Común a Porto Cidade y Punta Serena.
import * as THREE from 'three';
import { surfaces } from './surf.js';

export const REFL = 5;                                 // capa de cámara de lo que se refleja en el agua
export const reflects = (o) => { o.traverse((m) => m.layers.enable(REFL)); return o; };

// normales de oleaje que casan en los bordes: suma de ondas de frecuencia entera (rizo en xy, altura en z, cresta en w)
let waveTex = null;
function waves(N = 256) {
  if (waveTex) return waveTex; const h = new Float32Array(N * N), dx = new Float32Array(N * N), dz = new Float32Array(N * N); let sd = 7; const r = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  for (let k = 0; k < 70; k++) {
    const f = 2 + Math.pow(r(), 1.6) * 26, a = (r() - 0.5) * 2.6 + 0.5, i = Math.round(Math.cos(a) * f), j = Math.round(Math.sin(a) * f); if (!i && !j) continue;
    const K = Math.hypot(i, j), amp = 1 / Math.pow(K, 1.35), ph = r() * 6.28, si = new Float32Array(N), ci = new Float32Array(N), sj = new Float32Array(N), cj = new Float32Array(N);
    for (let q = 0; q < N; q++) { const u = (q / N) * 6.28318; si[q] = Math.sin(u * i + ph); ci[q] = Math.cos(u * i + ph); sj[q] = Math.sin(u * j); cj[q] = Math.cos(u * j); }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const o = y * N + x, s = si[x] * cj[y] + ci[x] * sj[y], c = ci[x] * cj[y] - si[x] * sj[y]; h[o] += amp * s; dx[o] += amp * i * c; dz[o] += amp * j * c; }
  }
  let mh = 0, md = 0; for (let k = 0; k < N * N; k++) { mh = Math.max(mh, Math.abs(h[k])); md = Math.max(md, Math.abs(dx[k]), Math.abs(dz[k])); }
  const d = new Uint8Array(N * N * 4); for (let k = 0; k < N * N; k++) { d[k * 4] = 127.5 + 127.5 * dx[k] / md; d[k * 4 + 1] = 127.5 + 127.5 * dz[k] / md; d[k * 4 + 2] = 127.5 + 127.5 * h[k] / mh; d[k * 4 + 3] = 255; }
  const t = waveTex = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

export class Water {
  // ground(x, z): altura del fondo; box: [x0, z0, x1, z1] donde se conoce; amp: altura de ola (m); shore: fuerza de la espuma de orilla
  constructor(scene, renderer, { y = 0, ground, box, res = 512, amp = 0.05, chop = 1, shore = 1, deep = '#03202b', mid = '#0c4a55', shallow = '#3fa39a', sun, sunCol = '#fff1d8', sky = ['#a9c4dc', '#3f6fae'], reflect = 0.5, clar = 5, active = null, lum = 2 }) {
    const g = new THREE.BufferGeometry(), NA = 128, NR = 90, p = new Float32Array((NA + 1) * (NR + 1) * 3), ix = [];
    for (let j = 0; j <= NR; j++) { const r = j ? 0.8 * Math.pow(1.107, j) : 0; for (let i = 0; i <= NA; i++) { const a = (i / NA) * 6.283185, o = (j * (NA + 1) + i) * 3; p[o] = Math.cos(a) * r; p[o + 2] = Math.sin(a) * r; if (i && j) { const k = j * (NA + 1) + i; ix.push(k - 1, k - NA - 2, k, k, k - NA - 2, k - NA - 1); } } }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(ix);
    // profundidad: primero una rejilla cuatro veces más gruesa y solo se afina cerca de la orilla
    const D = new Float32Array(res * res), q = 4, nq = res / q + 1, at = (i, j) => y - ground(box[0] + (box[2] - box[0]) * (i + 0.5) / res, box[1] + (box[3] - box[1]) * (j + 0.5) / res);
    if (ground) {
      const Q = new Float32Array(nq * nq); for (let j = 0; j < nq; j++) for (let i = 0; i < nq; i++) Q[j * nq + i] = at(i * q, j * q);
      for (let J = 0; J < nq - 1; J++) for (let I = 0; I < nq - 1; I++) { const a = Q[J * nq + I], b = Q[J * nq + I + 1], c = Q[(J + 1) * nq + I], d = Q[(J + 1) * nq + I + 1], fino = Math.max(a, b, c, d) > -4 && Math.min(a, b, c, d) < 6; for (let j = 0; j < q; j++) for (let i = 0; i < q; i++) { const u = i / q, v = j / q; D[(J * q + j) * res + I * q + i] = fino ? at(I * q + i, J * q + j) : (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v; } }
    }
    const half = new Uint16Array(res * res); for (let k = 0; k < half.length; k++) half[k] = THREE.DataUtils.toHalfFloat(Math.max(-20, Math.min(60, D[k])));
    const dt = new THREE.DataTexture(half, res, res, THREE.RedFormat, THREE.HalfFloatType); dt.magFilter = dt.minFilter = THREE.LinearFilter; dt.needsUpdate = true;
    const C = (c) => ({ value: new THREE.Color(c) }), u = this.u = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]);
    Object.assign(u, { tW: { value: waves() }, tD: { value: dt }, uBox: { value: new THREE.Vector4(...(box || [0, 0, 1, 1])) }, uT: { value: 0 }, uAmp: { value: amp }, uChop: { value: chop }, uShore: { value: shore }, uDeep: C(deep), uMid: C(mid), uShal: C(shallow), uSun: { value: (sun || new THREE.Vector3(0.4, 0.7, 0.3)).clone().normalize() }, uSunC: C(sunCol), uSk0: C(sky[0]), uSk1: C(sky[1]), uClar: { value: clar }, tR: { value: null }, uRM: { value: new THREE.Matrix4() }, uRef: { value: 0 }, uC: { value: new THREE.Vector2() }, uLum: { value: lum } });
    const mat = this.mat = new THREE.ShaderMaterial({
      uniforms: u, fog: true, transparent: true, defines: ground ? { HAS_D: 1 } : {},
      vertexShader: `uniform float uT, uAmp; uniform vec2 uC; uniform mat4 uRM; uniform sampler2D tW; varying vec3 vW; varying vec4 vR; varying float vH;
        #include <common>
        #include <fog_pars_vertex>
        void main(){ vec3 p = position; p.xz += uC; float d = length(position.xz), f = 1.0 - smoothstep(150.0, 900.0, d);
          float h = (textureLod(tW, p.xz / 90.0 + uT * vec2(0.018, 0.011), 1.0).b + textureLod(tW, p.zx / 47.0 - uT * vec2(0.021, 0.027), 1.0).b - 1.0) * uAmp * f; p.y += h; vH = h; vW = p + vec3(0.0, modelMatrix[3].y, 0.0);
          vR = uRM * vec4(vW.x, modelMatrix[3].y, vW.z, 1.0); vec4 mvPosition = viewMatrix * vec4(vW, 1.0); gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform sampler2D tW, tD, tR; uniform vec4 uBox; uniform float uT, uAmp, uChop, uShore, uClar, uRef, uLum; uniform vec3 uDeep, uMid, uShal, uSunC, uSk0, uSk1; varying vec3 vW; varying vec4 vR; varying float vH;
        #include <common>
        #include <fog_pars_fragment>
        void main(){ vec3 uSun = uAtm[2].xyz; float day = mix(0.3, 1.0, uAtm[5].z), sol = uAtm[5].z, lm = uLum * day;
          vec3 V = cameraPosition - vW; float dist = length(V); V /= dist; vec2 q = vW.xz;
          vec4 a = texture2D(tW, q / 7.0 + uT * vec2(0.035, 0.022)), b = texture2D(tW, q.yx / 17.0 - uT * vec2(0.017, 0.024)), c = texture2D(tW, q / 61.0 + uT * vec2(0.006, -0.009)), e = texture2D(tW, q.yx / 233.0 + uT * 0.0016);
          vec2 s = ((a.xy - 0.5) * 0.55 * smoothstep(420.0, 20.0, dist) + (b.yx - 0.5) * 0.6 * smoothstep(1500.0, 90.0, dist) + (c.xy - 0.5) * 0.55) * uChop; s *= 0.55 + 0.9 * e.b;
          vec3 N = normalize(vec3(-s.x, 1.7, -s.y));
          float nv = max(dot(N, V), 0.02), F = 0.02 + 0.98 * pow(1.0 - nv, 5.0); F = min(F, 0.82);
          float dep = 40.0;
          #ifdef HAS_D
            vec2 du = (q - uBox.xy) / (uBox.zw - uBox.xy); if (du.x > 0.0 && du.y > 0.0 && du.x < 1.0 && du.y < 1.0) { dep = texture2D(tD, du).r + vH; }
          #endif
          vec3 R = reflect(-V, N); R.y = abs(R.y); vec3 sky = mix(atmColor(R), uSk1 * lm, pow(clamp(R.y, 0.0, 1.0), 0.5)) , rf = sky;
          if (uRef > 0.5) { vec2 ru = vR.xy / vR.w + s * vec2(0.075, 0.16) * clamp(28.0 / dist + 0.25, 0.25, 1.0); rf = mix(sky, texture2D(tR, clamp(ru, 0.003, 0.997)).rgb, 0.93); }
          float path = max(dep, 0.0) / max(0.35, nv * 0.7 + 0.3), k = 1.0 - exp(-path / uClar);
          vec3 body = mix(uShal, mix(uMid, uDeep, smoothstep(0.35, 1.0, k)), smoothstep(0.0, 0.7, k)); body *= 0.82 + 0.5 * e.b;
          body = mix(vec3(0.92, 1.02, 1.04) * dot(body, vec3(0.2126, 0.7152, 0.0722)), body, max(0.38 + 0.62 * sol, step(0.5, uAtm[5].x)));   // sin sol, el mar se vuelve gris
          body += uMid * 1.3 * max(0.0, dot(normalize(vec3(uSun.x, 0.0, uSun.z)), -V) * 0.5 + 0.5) * max(0.0, vH / max(uAmp, 0.05)) * 0.5;   // luz que atraviesa la cresta
          vec3 col = mix(body * lm, rf, F);
          vec3 Hv = normalize(uSun + V); float nh = max(dot(N, Hv), 0.0), gl = pow(nh, 520.0) * 9.0 + pow(nh, 90.0) * 0.35; col += uSunC * gl * step(0.0, uSun.y) * uLum * sol;
          #ifdef HAS_D
          // espuma: orlas que avanzan hacia la orilla y restos deshilachados
          float fn = a.b * 0.55 + b.b * 0.45, sh = 1.0 - smoothstep(0.0, 1.15, dep), run = 0.5 + 0.5 * sin(dep * 7.0 + uT * 0.8 + (e.b + c.b) * 9.0);
          float fo = smoothstep(0.6, 0.78, fn + sh * 0.36 - 0.1 + 0.1 * run) * sh * (0.25 + 0.85 * run) + smoothstep(0.16, 0.04, dep) * 0.7 * smoothstep(0.42, 0.6, fn);
          col = mix(col, vec3(0.74, 0.78, 0.8) * lm, clamp(fo * uShore, 0.0, 0.92));
          #endif
          float cr = smoothstep(0.80, 0.95, b.b * 0.5 + c.b * 0.35 + a.b * 0.15 + (uAmp - 0.25) * 0.12) * smoothstep(0.12, 0.5, uAmp); col = mix(col, vec3(0.76) * lm, cr * 0.7);
          float al = 1.0;
          #ifdef HAS_D
          al = max(smoothstep(-0.02, 0.5, dep), clamp(fo * uShore, 0.0, 0.9) * step(0.0, dep));
          #endif
          gl_FragColor = vec4(col, al);
          #include <fog_fragment>
        }`,
    });
    const m = this.mesh = new THREE.Mesh(g, mat); m.position.y = y; m.frustumCulled = false; m.raycast = () => {}; m.userData.noOcclude = true; m.renderOrder = 1; scene.add(m);
    this.y = y; this.k = reflect; this.scene = scene; this.active = active; this.cam = new THREE.PerspectiveCamera(); this.busy = false; this._rf = 0; this.blank = new THREE.DataTexture(new Uint8Array(128 * 128), 128, 128, THREE.RedFormat); this.blank.needsUpdate = true; this.before = []; this.after = [];
    if (reflect) { const sz = renderer.getDrawingBufferSize(new THREE.Vector2()); this.rt = new THREE.WebGLRenderTarget(Math.max(64, sz.x * reflect | 0), Math.max(64, sz.y * reflect | 0), { type: THREE.HalfFloatType, samples: 0 }); u.tR.value = this.rt.texture; }
    // el reflejo solo se pinta si el agua se vio en los últimos fotogramas (consulta de oclusión) o acaba de cambiar el plano
    const gl = renderer.getContext(), Q = this.qs = []; let open = null; this.seen = 0; this.lp = new THREE.Vector3(1e9, 0, 0);
    m.onBeforeRender = (rn, sc, cam) => {
      if (!reflect || this.busy || !cam.isPerspectiveCamera) return;
      while (Q.length && gl.getQueryParameter(Q[0], gl.QUERY_RESULT_AVAILABLE)) { const q = Q.shift(); if (gl.getQueryParameter(q, gl.QUERY_RESULT)) this.seen = 12; else this.seen--; gl.deleteQuery(q); }
      if (this.lp.distanceTo(cam.position) > 20) this.seen = 12; this.lp.copy(cam.position);
      if (this.seen > 0) this.mirror(rn, sc, cam); else this.u.uRef.value = 0;
      if (Q.length < 6) { open = gl.createQuery(); gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, open); }
    };
    m.onAfterRender = () => { if (open && !this.busy) { gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE); Q.push(open); open = null; } };
  }
  mirror(rn, sc, cam) {
    const on = cam.position.y > this.y + 0.1 && (!this.active || this.active(cam)); this.u.uRef.value = on ? 1 : 0; if (!on) return;
    // el espejo se pinta un fotograma sí y otro no (uRM lo reproyecta sobre el plano), salvo si la cámara cambia de plano o gira deprisa
    const cm = cam.matrixWorld.elements, L = this._cm, giro = L ? 1 - (cm[8] * L[8] + cm[9] * L[9] + cm[10] * L[10]) : 1, salto = L ? Math.hypot(cm[12] - L[12], cm[13] - L[13], cm[14] - L[14]) : 1e9;
    if (++this._rf % 2 && giro < 4e-4 && salto < 6) return; this._cm = cm.slice();
    const c = this.cam, sz = rn.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(64, sz.x * this.k | 0), h = Math.max(64, sz.y * this.k | 0); if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    // cámara al otro lado del espejo y plano cercano inclinado para recortar lo que hay bajo el agua
    const e = cam.matrixWorld.elements, pos = new THREE.Vector3(e[12], 2 * this.y - e[13], e[14]), fw = new THREE.Vector3(-e[8], e[9], -e[10]), up = new THREE.Vector3(e[4], -e[5], e[6]);
    c.position.copy(pos); c.up.copy(up); c.lookAt(pos.clone().add(fw)); c.far = cam.far; c.near = cam.near; c._reversedDepth = cam.reversedDepth; c.updateMatrixWorld(); c.projectionMatrix.copy(cam.projectionMatrix); c.matrixWorldInverse.copy(c.matrixWorld).invert();
    this.u.uRM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.y + 0.05).applyMatrix4(c.matrixWorldInverse), cp = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), P = c.projectionMatrix.elements;
    // el plano del agua pasa a ser el plano cercano (z = w con profundidad invertida, z = -w sin ella)
    const rv = cam.reversedDepth, q = new THREE.Vector4((Math.sign(cp.x) + P[8]) / P[0], (Math.sign(cp.y) + P[9]) / P[5], -1, rv ? 1 / cam.far : (1 + P[10]) / P[14]), k = (rv ? 1 : 2) / cp.dot(q), sg = rv ? -k : k;
    P[2] = sg * cp.x; P[6] = sg * cp.y; P[10] = sg * cp.z + (rv ? -1 : 1); P[14] = sg * cp.w; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    c.layers.set(REFL); this.busy = true; const U = surfaces().u, fl = U.uFlag.value, au = rn.shadowMap.autoUpdate, keep = rn.getRenderTarget(), info = rn.info.autoReset; U.uFlag.value = this.blank; rn.shadowMap.autoUpdate = false; this.mesh.visible = false; for (const f of this.before) f(); if (!this.lit) { sc.traverse((o) => { if (o.isLight) o.layers.enable(REFL); }); this.lit = true; }
    rn.info.autoReset = false; rn.setRenderTarget(this.rt); if (rn.autoClear === false) rn.clear(); rn.render(sc, c); rn.setRenderTarget(keep); rn.info.autoReset = info;
    this.mesh.visible = true; U.uFlag.value = fl; rn.shadowMap.autoUpdate = au; for (const f of this.after) f(); this.busy = false;
  }
  update(dt, camera) { this.u.uT.value += dt; if (camera) this.u.uC.value.set(camera.position.x, camera.position.z); }
}
