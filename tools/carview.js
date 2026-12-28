// Visor sin conexión. Reutiliza el coche, las señales y las cámaras de carrera.
// ?d=3&view=side · ?v=4,2,4&t=0,0.4,0&fov=40 · ?mount=cockpit&hud=0
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildSafety } from '../js/car/safety.js';
import { buildCar, CAM_MOUNTS } from '../js/carModel.js';
import { DRIVERS, TEAMS, teamById } from '../js/teams.js';
import { carContactShadow } from '../js/textures.js';

const $ = id => document.getElementById(id);
const query = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.02, 250);
const controls = new OrbitControls(cam, renderer.domElement);
controls.minDistance = 0.12;
controls.maxDistance = 24;
controls.autoRotateSpeed = 1.3;

// Cajas de luz visibles por reflexión. La iluminación del juego la aporta scene.environment.
const room = new THREE.Scene();
room.background = new THREE.Color(0x687386);
function softbox(p, w, h, color, intensity) {
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity) }));
  panel.position.set(...p);
  panel.lookAt(0, 0.45, 0);
  room.add(panel);
}
softbox([2.9, 4, -0.5], 8, 1.2, 0xf3f6ff, 6);
softbox([-3, 2.7, -1.5], 9, 0.68, 0xe7eeff, 7);
softbox([0, 5, 0], 5, 7, 0xffffff, 1.1);
softbox([-0.5, 1.5, 6], 5, 2, 0xfff8ef, 2.4);
softbox([0, 1.8, -6], 4, 1.3, 0xffffff, 3.8);
softbox([0, -2, 0], 36, 36, 0x484c53, 1);
const pm = new THREE.PMREMGenerator(renderer);
scene.environment = pm.fromScene(room, 0.015).texture;
pm.dispose();
room.children.forEach(o => { o.geometry.dispose(); o.material.dispose(); });
const sun = new THREE.DirectionalLight(0xfff8ed, 2);
sun.position.set(3.2, 8, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -3.8, right: 3.8, top: 3.8, bottom: -3.8, near: 0.3, far: 18 });
sun.shadow.bias = -0.00013;
sun.shadow.normalBias = 0.004;
sun.shadow.radius = 3;
scene.add(sun);
const fill = new THREE.HemisphereLight(0xedf6ff, 0x9295a1, 0.6);
scene.add(fill);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ roughness: 0.69 }));
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.003;
floor.receiveShadow = true;
scene.add(floor);
const spot = new THREE.SpotLight(0xecf3ff, 75, 24, 0.98, 1, 2);
spot.position.set(-1.3, 4, -2);
scene.add(spot);
const contact = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 6.2), new THREE.MeshBasicMaterial({ map: carContactShadow(), transparent: true, opacity: 0.92, depthWrite: false }));
contact.rotation.x = -Math.PI / 2;
contact.position.set(0, 0.001, 0.1);
scene.add(contact);

const views = {
  hero: ['3/4', [5.1, 2.1, 5.85], [0, 0.36, 0.32], 30],
  side: ['Perfil', [8, 0.95, 0.23], [0, 0.48, 0.23], 27],
  front: ['Frente', [0, 0.87, 7.7], [0, 0.49, 0], 19],
  back: ['Zaga', [0, 0.99, -7.5], [0, 0.47, 0], 18],
  top: ['Planta', [0.001, 9.5, 0.2], [0, 0.46, 0.2], 24],
  cockpit: ['Cockpit'], tcam: ['T-Cam'],
  rear: ['Trasera'], nose: ['Morro'],
  quarter: ['', [4.1, 1.62, -5.7], [0, 0.44, -0.4], 32],
  wing: ['', [1.46, 0.54, 4.05], [0.24, 0.2, 2.64], 36],
  wheel: ['', [2.26, 0.47, 2.39], [0.78, 0.34, 1.8], 34],
  band: ['', [1.25, 0.62, 3.05], [0.8, 0.38, 1.95], 24],
  bandRear: ['', [1.3, 0.75, -3.4], [0.78, 0.4, -1.95], 26],
  helmet: ['', [1.11, 1.1, 0.78], [0, 0.78, 0.04], 25],
  pod: ['', [2.63, 1.1, 1.86], [0.55, 0.43, 0], 26],
  diffuser: ['', [1.12, 0.55, -4.25], [0, 0.5, -2.35], 34],
  floor: ['', [0.001, -9.5, 0.2], [0, 0.46, 0.2], 25],
};
for (const [k, [title]] of Object.entries(views)) {
  if (!title) continue;
  const btn = document.createElement('button');
  btn.textContent = title;
  btn.dataset.id = k;
  btn.onclick = () => setView(k);
  $('views').appendChild(btn);
}
for (const team of TEAMS) {
  const btn = document.createElement('button');
  btn.textContent = team.short;
  btn.title = team.name;
  btn.dataset.id = team.id;
  btn.style.cssText = `--a:${team.c1};--b:${team.c2};--c:${team.c3}`;
  btn.onclick = () => setDriver(DRIVERS.findIndex(d => d.team === team.id));
  $('teams').appendChild(btn);
}
function pick(parent, value) {
  for (const el of $(parent).children) el.setAttribute('aria-pressed', el.dataset.id === value);
}
let current = 0, car, preset, pending = 0, last = 0, elapsed = 0;
const cars = new Map();
function setDriver(i) {
  $('driver').disabled=false;
  current = (i + DRIVERS.length) % DRIVERS.length;
  const d = DRIVERS[current], team = teamById[d.team];
  if (car) scene.remove(car.root);
  if (!cars.has(d)) cars.set(d, buildCar(team, d));
  car = cars.get(d);
  scene.add(car.root);
  $('name').textContent = team.name;
  $('driver').textContent = `#${d.num}  ${d.last}`;
  pick('teams', team.id);
  schedule();
}
function setSafety() {
  if (car) scene.remove(car.root);
  if (!cars.has('sc')) cars.set('sc',buildSafety());
  car=cars.get('sc');
  scene.add(car.root);
  $('name').textContent='Dirección de carrera';
  $('driver').textContent='Coche de seguridad';
  $('driver').disabled=true;
  pick('teams','sc');
  schedule();
}
$('safety').onclick=setSafety;
function setView(id, v, t, fov) {
  preset = Object.hasOwn(views, id) ? id : 'hero';
  const m = CAM_MOUNTS[preset];
  const [, eye, target, f] = views[preset];
  cam.position.set(...(v || m?.pos || eye));
  controls.target.set(...(t || m?.look || target));
  cam.fov = +(fov || m?.fov || f || (preset === 'rear' ? 55 : preset === 'cockpit' ? 74 : 68));
  if (!m && !v && !fov && cam.aspect < 1.65) cam.fov = 360 / Math.PI * Math.atan(1.65 / cam.aspect * Math.tan(cam.fov * Math.PI / 360));
  cam.updateProjectionMatrix();
  controls.update();
  pick('views', preset);
  schedule();
}
function render(now = performance.now()) {
  pending = 0;
  const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
  last = now;
  const speed = +$('speed').value, steer = +$('steer').value, wear = +$('wear').value;
  const brake = +$('brake').value, damage = +$('damage').value, lod = +$('lod').value;
  const compound = $('compound').value, drs = $('drs').checked;
  controls.autoRotate = $('rotate').checked;
  if (controls.autoRotate) controls.update(dt);
  const dark = $('light').value === 'dark', flat = $('light').value === 'flat';
  scene.background = new THREE.Color(dark ? 0x161b23 : 0x9ca5b0);
  scene.fog = new THREE.FogExp2(scene.background, dark ? 0.015 : 0.021);
  scene.environmentIntensity = dark ? 0.74 : flat ? 0.4 : 0.83;
  renderer.toneMappingExposure = dark ? 0.95 : 1;
  fill.intensity = flat ? 2 : dark ? 0.22 : 0.65;
  sun.intensity = flat ? 1 : dark ? 1.7 : 2.1;
  spot.intensity = dark ? 75 : flat ? 0 : 44;
  floor.material.color.setHex(dark ? 0x333b47 : flat ? 0x85878a : 0x90959c);
  floor.visible = contact.visible = cam.position.y >= 0;
  elapsed += dt;
  const state = {
    v: speed / 3.6, steer, gear: speed ? Math.min(8, 1 + Math.floor(speed / 41)) : 0,
    rpm: speed ? 7600 + (speed % 41) * 112 : 4400, throttle: speed ? 1 - brake : 0, brake,
    drs, ers: 0.68, lap: 5, tyre: { c: compound, wear }, parts: { fw: damage, rw: damage, susp: damage },
  };
  const defects = { grain: +$('grain').value, blister: +$('blister').value, flat: +$('flat').value };
  if (defects.grain + defects.blister + defects.flat > 0) state.w = [0, 1, 2, 3].map(() => ({ wear, ...defects }));
  // En parado el plano quedaría contra el suelo: se enseña a media altura, hacia fuera.
  if (car.wheels) for (const w of car.wheels) if (w.spots && !w.spots[1]) w.spots.splice(0, 2, w.front ? 0.35 : 2.8, 1e-5);
  if(car===cars.get('sc'))car.update(speed/3.6,dt,steer,speed?elapsed:0.06,true,brake>0.15);
  else car.update(state, { dt, time: elapsed, steer, lod, camera: preset, dirt: +$('dirt').value, studio: true });
  renderer.render(scene, cam);
  const info = renderer.info.render;
  $('stats').textContent = `${info.triangles.toLocaleString('es-ES')} triángulos · ${info.calls} llamadas`;
  if (controls.autoRotate || speed) schedule();
}
function schedule() { if (!pending) pending = requestAnimationFrame(render); }
function configure(opts) {
  for (const [k, v] of Object.entries(opts)) {
    const input = $(k);
    if (!input || !input.matches('select,input')) continue;
    if (input.type === 'checkbox') input.checked = v === true || +v > 0;
    else input.value = v;
  }
  if (+opts.sc) setSafety();
  else if ('d' in opts || !car) setDriver(+opts.d || 0);
  if ('hud' in opts) document.body.classList.toggle('clean', !+opts.hud);
  if ('view' in opts || 'mount' in opts || 'v' in opts || !preset) {
    const vec = v => v == null ? null : String(v).split(',').map(Number);
    setView(opts.mount || opts.view, vec(opts.v), vec(opts.t), opts.fov);
  }
  if (opts.lo) $('lod').value = '2';
  if (pending) cancelAnimationFrame(pending);
  render();
  return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
}
for (const el of $('adjust').querySelectorAll('select,input')) el.oninput = schedule;
$('options').onclick = () => {
  $('adjust').hidden = !$('adjust').hidden;
  $('options').setAttribute('aria-expanded', !$('adjust').hidden);
};
$('driver').onclick = () => setDriver(DRIVERS.findIndex((d, i) => i !== current && d.team === DRIVERS[current].team));
window.addEventListener('keydown', e => {
  if (e.target.matches('input,select')) return;
  if (e.key.toLowerCase() === 'h') document.body.classList.toggle('clean');
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') setDriver(current + (e.key === 'ArrowRight' ? 1 : -1));
});
window.addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  cam.aspect = innerWidth / innerHeight;
  cam.updateProjectionMatrix();
  schedule();
});
controls.addEventListener('change', schedule);
configure(Object.fromEntries(query));
window.carview = { configure, scene, renderer, cam, controls, get car() { return car; } };
document.title = 'ok';
