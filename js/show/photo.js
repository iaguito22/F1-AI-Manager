// Modo foto (tecla F). Congela el instante que se está viendo, deja retroceder por lo grabado (hasta 40 s) y da una cámara de verdad:
// focal, apertura y enfoque, obturación, giro, exposición y revelado. No toca la simulación: usa la grabación de replay.js, así que en
// multijugador la carrera sigue por debajo.
import * as THREE from 'three';
import { SHOW } from './signals.js';
import { buildDof } from './dof.js';
import { ATM } from '../render/index.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), RAD = Math.PI / 180;
const mm = (fov) => 12 / Math.tan(fov * RAD / 2), fovOf = (f) => 2 * Math.atan(12 / f) / RAD;
const LOOKS = { Natural: [1, 1, 0, 1], Cine: [1.1, 0.86, 0.035, 1.6], Vivo: [1.05, 1.22, 0.01, 1], Frío: [1.04, 0.86, -0.045, 1.2], 'Blanco y negro': [1.14, 0, 0, 1.6] };
const STOPS = [1.4, 2, 2.8, 4, 5.6, 8, 11, 16, 0], SPEEDS = [0, 2000, 1000, 500, 250, 125, 60, 30];

export class Photo {
  constructor(app, { sim, director, replay, camera, renderer, render, place }) {
    Object.assign(this, { app, sim, dir: director, replay, camera, renderer, R3: render, place });
    this.on = false; this.keys = new Set(); this.dof = buildDof(render.post); this.fwd = new THREE.Vector3(); this.side = new THREE.Vector3(); this.move = new THREE.Vector3(); this.ray = new THREE.Raycaster();
    // las teclas del modo foto no llegan al resto de la interfaz
    window.addEventListener('keydown', (e) => this.key(e, true), true); window.addEventListener('keyup', (e) => this.key(e, false), true);
    const cv = renderer.domElement; cv.addEventListener('pointerdown', (e) => { this.down = [e.clientX, e.clientY]; });
    cv.addEventListener('pointerup', (e) => { if (this.on && this.down && Math.hypot(e.clientX - this.down[0], e.clientY - this.down[1]) < 5) this.aim(e); });
  }
  key(e, down) {
    if (!this.on || (down && document.querySelector('.modal'))) return;
    if (e.target.tagName === 'INPUT' && e.target.type !== 'range') return;
    const k = e.key.toLowerCase(); if (e.ctrlKey || e.metaKey || k === 'f5' || k === 'f11' || k === 'f12') return;
    if (k === 'tab') return; e.stopImmediatePropagation(); if ('wasdqe'.includes(k) || k === 'shift') { if (down) this.keys.add(k); else this.keys.delete(k); return; }
    if (k.startsWith('arrow') && e.target.type === 'range') return; if (!down) return;
    if (k === 'f' || k === 'escape') this.close(); else if (k === 'h') document.body.classList.toggle('photoClean'); else if (k === 'enter') this.save();
    else if (k === 'arrowleft' || k === 'arrowright') { e.preventDefault(); this.seek(this.t + (k === 'arrowleft' ? -1 : 1) * (e.shiftKey ? 0.5 : 0.04)); }
  }
  toggle() { if (this.on) this.close(); else this.open(); }
  open() {
    const { dir: D, replay: R, camera: C } = this;
    if (this.on || R.wiping || this.app.skipping || document.querySelector('.modal') || (!R.active && R.count < 20)) return false;
    // copia de lo grabado: en red la grabación sigue avanzando por debajo
    const from = R.active ? R.seg.src || R.ring : R.ring; this.t1 = R.newest(from); this.t = R.active ? R.t : this.t1; this.t0 = Math.max(R.oldest(from), this.t1 - 40); this.src = R.copy(from, this.t0, this.t1);
    this.was = { auto: D.auto, type: D.type, focus: D.focus, lock: D.lockFocus, fight: D.fight, clockT: D.clockT, en: D.controls.enabled, exp: 1, min: D.controls.minDistance, hold: D.holdCam, damp: D.controls.enableDamping, shutter: this.R3.post.shutter };
    this.pos0 = C.position.clone(); const fov = C.fov, board = D.onboard, u = this.R3.post.mOut.uniforms; this.g0 = u.uG.value.clone();
    this.S = { f: +mm(fov).toFixed(0), roll: 0, n: 4, sp: 500, ev: 0, look: 'Natural' };
    this.on = true; SHOW.now.photo = true; D.auto = false; D.clockT = this.t;
    // se parte del encuadre que había en pantalla
    const c = D.vis[D.focus.i].root.position, dist = board ? 9 : Math.max(3, C.position.distanceTo(c)), t = D.controls.target.copy(C.position).addScaledVector(C.getWorldDirection(this.fwd), dist);
    const keep = t.clone(); D.type = 'free'; D.first = true; D.controls.enabled = true; D.controls.minDistance = 0.6; D.controls.enableDamping = false; keep.y = Math.max(keep.y, c.y + 0.1); t.copy(keep); D.photoFov = fov; D.freeAnchor = c.clone();
    document.body.classList.add('photo'); this.panel(); this.apply(); this.dirty = 2; SHOW.emit('photo', { on: true }); return true;
  }
  close() {
    if (!this.on) return; const D = this.dir, W = this.was, P = this.R3.post;
    this.on = false; SHOW.now.photo = false; this.keys.clear(); document.body.classList.remove('photo', 'photoClean'); this.el.remove();
    D.auto = W.auto; D.type = W.type; D.focus = W.focus; D.lockFocus = W.lock; D.fight = W.fight; D.clockT = W.clockT; D.holdCam = W.hold; D.controls.enabled = W.en; D.controls.minDistance = W.min; D.controls.enableDamping = W.damp; D.photoFov = D.freeAnchor = null; D.photoRoll = 0; D.first = true; D.trackCam = null;
    if (W.type === 'free') this.camera.position.copy(this.pos0);
    P.mOut.uniforms.uG.value.copy(this.g0); P.shutter = W.shutter; this.dof.on = this.dof.high = false; this.k = 1; this.src = null;
    for (const v of D.vis) v.teleport = true; this.app.fx.fresh(); D.changed(); SHOW.emit('photo', { on: false });
  }
  seek(t) { this.t = clamp(t, this.t0 + 0.05, this.t1); this.dirty = 2; this.sync(); }
  // enfocar a un coche pinchando sobre él
  aim(e) {
    const b = this.renderer.domElement.getBoundingClientRect(); this.ray.setFromCamera({ x: (e.clientX - b.left) / b.width * 2 - 1, y: 1 - (e.clientY - b.top) / b.height * 2 }, this.camera);
    let best = null, m = 1; for (const car of this.sim.cars) { const p = this.dir.vis[car.i].root.position, d = this.ray.ray.distanceToPoint(p), z = p.distanceTo(this.camera.position); if (d / (1.6 + z * 0.015) < m && z < 400) { m = d / (1.6 + z * 0.015); best = car; } }
    if (best && best !== this.dir.focus) this.pick(best);
  }
  pick(car) { const D = this.dir, a = D.vis[D.focus.i].root.position, b = D.vis[car.i].root.position, dx = this.fwd.copy(b).sub(a); D.focus = car; D.controls.target.add(dx); this.camera.position.add(dx); D.freeAnchor.copy(b); this.sync(); }
  apply() {
    const S = this.S, P = this.R3.post, u = P.mOut.uniforms, L = LOOKS[S.look], G = this.g0;
    this.dir.photoFov = fovOf(S.f); this.dir.photoRoll = S.roll * RAD; this.dof.on = S.n > 0; this.dof.high = true; this.dof.n = S.n || 16; this.k = 2 ** S.ev;
    u.uG.value.set(G.x * L[0], G.y * L[1], G.z + L[2], Math.min(1, G.w * L[3])); this.sync();
  }

  // en cada fotograma, antes de colocar los coches
  update(dt) {
    if (!this.on) return false;
    const D = this.dir, C = this.camera, c = D.controls;
    if (this.dirty && --this.dirty === 0) { this.app.roll(this.src, Math.max(this.t0, this.t - 3.2), this.t); this.dirty = 0; }        // el humo y el agua de los segundos anteriores
    D.clockT = this.t; this.replay.apply(this.t, this.src); for (const v of D.vis) v.teleport = true;
    if (this.keys.size) {
      const K = (k) => (this.keys.has(k) ? 1 : 0), v = (this.keys.has('shift') ? 14 : 3.5) * dt; C.getWorldDirection(this.fwd); this.side.crossVectors(this.fwd, C.up).normalize();
      this.move.set(0, (K('e') - K('q')) * v, 0).addScaledVector(this.fwd, (K('w') - K('s')) * v).addScaledVector(this.side, (K('d') - K('a')) * v); c.target.add(this.move); C.position.add(this.move);
    }
    return true;
  }
  // aire caliente: el del asfalto depende del sol y del agua; el de los escapes, de los cuatro coches más cercanos
  air(dt, visuals) {
    const F = this.dof, C = this.camera, v = this.move; F.time = (F.time + (this.on ? 0 : dt * SHOW.now.rate)) % 500; F.ex.length = 0; if (!this.R3.Q.mb) { F.heat = 0; return; }
    F.heat = Math.max(0, 1 - ATM[16] * 4) * (ATM[20] > 0.5 ? 0.3 : 0.35 + 0.65 * ATM[22]); F.air = ATM[20] < -0.01 && this.R3.Q.ao ? 0 : 1;      // (con sol, el aire que tiembla a lo lejos ya lo pone post.js: aquí, solo el escape)
    if (ATM[21] < 0.9) F.heat = 0;
    C.updateMatrixWorld(); const L = [];
    for (const c of this.sim.cars) { if (c.out || c.state === 'garage') continue; const r = visuals[c.i].root, d = r.position.distanceTo(C.position) * Math.tan(C.fov * RAD / 2); if (d < 26) L.push([d, c, r]); }
    L.sort((a, b) => a[0] - b[0]);
    for (const [, c, r] of L.slice(0, 4)) { r.updateMatrixWorld(); v.set(0, 0.62, -3.1 - Math.min(1.2, c.v * 0.02)).applyMatrix4(r.matrixWorld); const z = -this.side.copy(v).applyMatrix4(C.matrixWorldInverse).z; if (z < 0.6) continue; v.project(C); if (Math.abs(v.x) > 1.3 || Math.abs(v.y) > 1.3) continue; F.ex.push([v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, 0.42 / (z * Math.tan(C.fov * RAD / 2)), z - 0.4]); }
  }
  // tras mover la cámara: suelo, foco y arrastre del obturador
  frame(dt, visuals) {
    this.air(dt, visuals);
    if (!this.on) {   // en directo: los teleobjetivos de pista y el dron separan el coche del fondo, sin exagerar
      const t = this.dir.actualType, F = this.dof; F.on = !!this.R3.Q.mb && (t === 'track' || t === 'kerb' || t === 'heli'); F.n = 3.2; F.focus = this.camera.focus; return;
    }
    const D = this.dir, C = this.camera, P = this.R3.post, p = visuals[D.focus.i].root.position, gy = D.world.groundY(C.position.x, C.position.z);
    if (C.position.y < gy + 0.12) C.position.y = gy + 0.12;
    if (C.position.distanceTo(p) < 1.4) C.position.y = Math.max(C.position.y, p.y + 1.35);
    C.updateMatrixWorld(); this.fwd.copy(p).setY(p.y + 0.5).sub(C.position); this.dof.focus = Math.max(0.5, this.fwd.dot(C.getWorldDirection(this.side)));
    // desenfoque de movimiento: la cámara acompaña al coche elegido, el resto pasa
    const sp = this.S.sp; if (!this.R3.Q.mb) return; const h = sp ? 1 / sp : 0; P.shutter = h ? dt : 0;
    const f = D.focus, car = visuals[f.i].root; this.m ||= new THREE.Matrix4(); this.d ||= new THREE.Vector3(0, 0, 1);
    const V = (c, r) => this.d.set(0, 0, 1).applyQuaternion(r.quaternion).multiplyScalar(c.v * h);
    for (const c of this.sim.cars) { const r = visuals[c.i].root; r.updateMatrixWorld(); const m = P.carPrev.get(r) || new THREE.Matrix4(); m.copy(r.matrixWorld); V(c, r); m.elements[12] -= this.d.x; m.elements[13] -= this.d.y; m.elements[14] -= this.d.z; P.carPrev.set(r, m); }
    V(f, car); this.m.copy(C.matrixWorld); this.m.elements[12] -= this.d.x; this.m.elements[13] -= this.d.y; this.m.elements[14] -= this.d.z; P.prevVP.copy(this.m).invert();
  }

  // ---------------------------------------------------------------- guardar
  save() { this.shot = true; }
  // justo después de dibujar (el lienzo no se conserva); big: vuelve a dibujar a 4K para el archivo
  after(draw) {
    if (!this.on || !this.shot) return; this.shot = false;
    const r = this.renderer, cv = r.domElement, w = cv.width, h = cv.height, pr = r.getPixelRatio(), max = r.capabilities.maxTextureSize, k = clamp(3840 / w, 1, max / w); let big = false;
    const f = this.dir.focus, name = `F1-${this.app.T.meta?.name || this.app.T.id}-${f.code}-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.png`.replace(/\s+/g, '-');
    const Q = this.R3.Q, taa = Q.taa;   // la foto grande no tiene fotogramas anteriores de los que tirar: se dibuja entera, con MSAA
    try { if (k > 1.05) { r.setPixelRatio(pr * k); big = true; Q.taa = 0; draw(); draw(); } } catch { /* sin memoria para 4K: al tamaño de la ventana */ }
    this.lastSize = [cv.width, cv.height];
    cv.toBlob((b) => { if (!b) return this.note('No se ha podido guardar'); this.blob = b; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); this.note(`Guardada: ${this.lastSize.join(' × ')}`); }, 'image/png');
    if (big) { r.setPixelRatio(pr); Q.taa = taa; draw(); draw(); }
    const fl = document.createElement('div'); fl.className = 'photoFlash'; document.body.append(fl); setTimeout(() => fl.remove(), 420); SHOW.emit('shutter', {});
  }
  note(t) { const n = this.el.querySelector('.msg'); n.textContent = t; clearTimeout(this.nt); this.nt = setTimeout(() => { n.textContent = ''; }, 3500); }

  // ---------------------------------------------------------------- panel
  panel() {
    const el = this.el = document.createElement('div'); el.id = 'photoBar'; const S = this.S;
    const row = (k, label, min, max, step) => `<label><span>${label}</span><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}"><output data-o="${k}"></output></label>`;
    el.innerHTML = `<div class="top"><b>Modo foto</b><button data-a="prev" title="Piloto anterior">‹</button><span class="who"></span><button data-a="next" title="Piloto siguiente">›</button><span class="msg"></span><button data-a="save" class="go">Guardar en 4K</button><button data-a="close">Volver</button></div>
      <div class="time"><button data-a="b1" title="Un fotograma atrás (←)">‹</button><input type="range" data-k="t" min="${this.t0}" max="${this.t1}" step="0.02"><button data-a="f1" title="Un fotograma adelante (→)">›</button><output data-o="t"></output></div>
      <div class="set">${row('f', 'Focal', 0, 1, 0.001)}${row('n', 'Apertura', 0, STOPS.length - 1, 1)}${row('sp', 'Obturación', 0, SPEEDS.length - 1, 1)}${row('ev', 'Exposición', -2, 2, 0.1)}${row('roll', 'Inclinación', -45, 45, 0.5)}</div>
      <div class="looks">${Object.keys(LOOKS).map((k) => `<button data-l="${k}">${k}</button>`).join('')}<small>Arrastra para girar, botón derecho para desplazar, WASD, Q y E para volar, H para ocultar el panel</small></div>`;
    document.body.append(el);
    el.addEventListener('input', (e) => {
      const k = e.target.dataset.k, v = +e.target.value; if (!k) return; if (k === 't') return this.seek(v);
      S[k] = k === 'f' ? Math.round(12 * (50 ** v)) : k === 'n' ? STOPS[v] : k === 'sp' ? SPEEDS[v] : v; this.apply();
    });
    el.addEventListener('dblclick', (e) => { const k = e.target.dataset.k; if (k === 'roll' || k === 'ev') { S[k] = 0; this.apply(); } });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; b.blur(); if (b.dataset.l) { S.look = b.dataset.l; return this.apply(); }
      const a = b.dataset.a, near = () => this.sim.cars.filter((c) => c.state !== 'garage' && !c.out).sort((x, y) => (x.pos || 99) - (y.pos || 99)), cyc = (d) => { const L = near(), i = L.indexOf(this.dir.focus); if (L.length) this.pick(L[(i + d + L.length) % L.length]); };
      if (a === 'save') this.save(); else if (a === 'close') this.close(); else if (a === 'prev') cyc(-1); else if (a === 'next') cyc(1); else if (a === 'b1') this.seek(this.t - 0.04); else if (a === 'f1') this.seek(this.t + 0.04);
    });
  }
  sync() {
    const S = this.S, el = this.el, q = (k, v, txt) => { const i = el.querySelector(`[data-k="${k}"]`); if (document.activeElement !== i || k === 't') i.value = v; el.querySelector(`[data-o="${k}"]`).textContent = txt; }, n = (x, d = 1) => x.toFixed(d).replace('.', ',');
    q('t', this.t, `${n(this.t - this.t1)} s`); q('f', Math.log(S.f / 12) / Math.log(50), `${S.f} mm`); q('n', STOPS.indexOf(S.n), S.n ? `f/${String(S.n).replace('.', ',')}` : 'Todo nítido'); q('sp', SPEEDS.indexOf(S.sp), S.sp ? `1/${S.sp}` : 'Congelado'); q('ev', S.ev, `${S.ev > 0 ? '+' : ''}${n(S.ev)}`); q('roll', S.roll, `${n(S.roll, 0)}°`);
    el.querySelector('.who').textContent = this.dir.focus.drv.last; for (const b of el.querySelectorAll('[data-l]')) b.classList.toggle('on', b.dataset.l === S.look);
  }
}
