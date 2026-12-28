// Plató de la portada. El modelo es el del juego, pero no se arranca una segunda simulación.
// Luz de estudio en el entorno PBR, reflejo en el suelo y sombras de contacto bajo las ruedas.
import * as THREE from 'three';
import { buildCar } from './carModel.js';
import { DRIVERS, teamById } from './teams.js';

function entorno(renderer) {
  const box = new THREE.Scene();
  box.background = new THREE.Color(0x40516a);
  const panel = (x, y, z, w, h, color, ev) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(ev), side: THREE.DoubleSide }));
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    box.add(mesh);
  };
  panel(0, 4, 0, 2, 14, 0xd9f4ff, 4);
  panel(5, 2, 1, 14, 1, 0xd4eaff, 3.2);
  panel(-6, 3, 0, 16, 1.8, 0xe6fcff, 6);
  panel(0, 1, 6, 6, 1, 0xfff0ce, 2);
  panel(0, -4, 0, 30, 30, 0x111921, 1);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const map = pmrem.fromScene(box, 0.02, 0.1, 40);
  pmrem.dispose();
  for (const p of box.children) { p.geometry.dispose(); p.material.dispose(); }
  return map;
}

// La imagen reflejada solo contiene el coche. La rugosidad difumina más lejos del punto de contacto.
function suelo(reflection) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { mirror: { value: reflection.texture }, pixels: { value: new THREE.Vector2() } },
    vertexShader: `
      varying vec3 world;
      void main() {
        vec4 p = modelMatrix * vec4(position,1.);
        world = p.xyz;
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: `
      uniform sampler2D mirror;
      uniform vec2 pixels;
      varying vec3 world;
      float rand(vec2 p) { return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      float spot(vec2 d) { return exp(-dot(d,d)); }
      void main() {
        vec2 st = gl_FragCoord.xy / pixels;
        vec2 p = world.xz;
        float g = rand(floor(p*800.))-.5;
        float h = rand(floor(p*260.))-.5;
        float k = rand(floor(p*26.))-.5;
        float shadow = spot((p-vec2(0.,-.1))*vec2(.77,.37));
        vec2 tire = vec2(abs(p.x)-.81,min(abs(p.y-1.83),abs(p.y+1.79)));
        float ao = spot(tire*vec2(4.,4.));
        float lines = 1.-smoothstep(.006,.013,abs(fract(p.y*.27+.15)-.5));
        float diffuse = .18*spot((p-vec2(-3.,-1.))*.22) + .09*spot((p-vec2(1.6,3.))*.5);
        vec3 col = vec3(.51,.68,.86)*(.036+diffuse)*(.98+g*.2+h*.14+k*.02-lines*.12);
        col *= (1.-.94*shadow) * (1.-.96*ao);
        vec2 uv = vec2(1.-st.x,st.y);
        float blur = .001+.008*(1.-shadow);
        uv += vec2(h,g)*blur*.8;
        vec4 r = texture2D(mirror,uv)*.32;
        r += texture2D(mirror,uv+vec2(.6,1.)*blur)*.17;
        r += texture2D(mirror,uv-vec2(.6,1.)*blur)*.17;
        r += texture2D(mirror,uv+vec2(-.3,1.8)*blur)*.17;
        r += texture2D(mirror,uv-vec2(-.3,1.8)*blur)*.17;
        col = col*(1.-.66*r.a)+r.rgb*vec3(.15,.16,.17);
        float back = smoothstep(5.,15.,length(p));
        col = mix(col,vec3(.053,.081,.109),back);
        gl_FragColor = vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), mat);
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

// Una pared curva con lamas, dos tubos de luz y el color del equipo en la línea de boxes.
function ciclorama() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { accent: { value: new THREE.Color() } },
    side: THREE.BackSide,
    vertexShader: `
      varying vec3 world;
      void main() {
        vec4 p = modelMatrix*vec4(position,1.);
        world = p.xyz;
        gl_Position = projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader: `
      uniform vec3 accent;
      varying vec3 world;
      void main(){
        float x = atan(world.x,world.z)*9.;
        float y = world.y;
        float d = x+y*.56;
        float ribs = smoothstep(.27,.49,abs(fract(d*2.)-.5));
        float pool = .11*exp(-abs(y-1.8)*.65);
        vec3 c = vec3(.53,.73,1.)*(pool+.013)*(1.-.32*ribs);
        float light = abs(abs(mod(d+5.,10.)-5.)-.48);
        c += vec3(.6,.81,1.)*(.09*exp(-light*2.)+1.2*exp(-light*40.));
        c += accent*(.25*exp(-abs(y-.32)*2.)+2.*exp(-abs(y-.32)*41.));
        c += vec3(.12,.17,.22)*exp(-abs(y-.05)*2.);
        gl_FragColor = vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 24, 96, 1, true), mat);
  return mesh;
}

export function studio(canvas, initial) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.08;
  r.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, .05, 80);
  const twin = new THREE.PerspectiveCamera(), reflection = new THREE.WebGLRenderTarget(1, 1);
  const env = entorno(r);
  scene.environment = env.texture;
  const floor = suelo(reflection), wall = ciclorama();
  scene.add(floor, wall, new THREE.HemisphereLight(0xe0f3ff, 0x465065, .42));
  for (const [x, y, z, c, e] of [[5, 7, 3, 0xffffff, 2.3], [-5, 4, -6, 0x89caff, 4.5], [0, 3, 6, 0xffefd7, 1.4]]) {
    const l = new THREE.DirectionalLight(c, e);
    l.position.set(x, y, z);
    scene.add(l);
  }
  let car, selected, running = true, request, last = -Infinity, dirty = true, w, h, angle = 0, spin = 0;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  function select(id) {
    if (selected === id || !teamById[id]) return;
    if (car) scene.remove(car.root);
    selected = id;
    const team = teamById[id];
    car = buildCar(team, DRIVERS.find(d => d.team === id));
    car.setCompound('S');
    wall.material.uniforms.accent.value.set(team.c2);
    scene.add(car.root);
    dirty = true;
  }
  function draw(now) {
    if (!running) return;
    request = requestAnimationFrame(draw);
    const paused = document.hidden || !canvas.isConnected || canvas.closest('[data-page]')?.dataset.page !== 'home';
    if (paused || (!dirty && (still.matches || now - last < 1000 / 30))) return;
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (!W || !H) return;
    if (W !== w || H !== h) {
      w = W; h = H;
      const scale = Math.min(1.4, devicePixelRatio, 2200 / W);
      r.setSize(Math.round(w * scale), Math.round(h * scale), false);
      r.getDrawingBufferSize(floor.material.uniforms.pixels.value);
      reflection.setSize(Math.round(canvas.width * .45), Math.round(canvas.height * .45));
    }
    const dt = Math.min(.1, (now - last) / 1000);
    last = now;
    dirty = false;
    const narrow = matchMedia('(max-aspect-ratio: 1.13/1)').matches;
    if (!still.matches) angle += dt * .16;
    spin += (0 - spin) * dt * 2.8;
    const a = .76 + .2 * Math.sin(angle) + spin;
    const distance = Math.max(7.5, (narrow ? 14.8 : 21.3) / (w / h));
    camera.position.set(distance * Math.sin(a), distance * (.19 + Math.cos(angle) * .033), distance * Math.cos(a));
    camera.lookAt(0, .51, .27);
    camera.setViewOffset(w, h, w * (narrow ? 0 : -.194), h * (narrow ? .08 : -.016), w, h);
    twin.copy(camera);
    twin.position.y *= -1;
    twin.up.set(0, -1, 0);
    twin.lookAt(0, -.51, .27);
    twin.setViewOffset(w, h, -camera.view.offsetX, camera.view.offsetY, w, h);
    floor.visible = wall.visible = false;
    r.setRenderTarget(reflection);
    r.render(scene, twin);
    floor.visible = wall.visible = true;
    r.setRenderTarget(null);
    r.render(scene, camera);
    canvas.classList.add('ready');
  }
  const invalidate = () => { dirty = true; };
  window.addEventListener('resize', invalidate);
  const observer = new MutationObserver(invalidate);
  observer.observe(canvas.parentElement, { attributes: true, attributeFilter: ['data-page'] });
  select(initial);
  draw(performance.now());
  return {
    select(id, dir = 1) { select(id); if (!still.matches) spin = .16 * dir; },
    dispose() {
      running = false;
      cancelAnimationFrame(request);
      observer.disconnect();
      window.removeEventListener('resize', invalidate);
      for (const o of [floor, wall]) { o.geometry.dispose(); o.material.dispose(); }
      // Las geometrías del coche se comparten con el juego. Solo se destruye este contexto.
      reflection.dispose();
      env.dispose();
      r.dispose();
      r.forceContextLoss();
    },
  };
}
