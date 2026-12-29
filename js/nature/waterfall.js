// Salto del puerto. La pared, el arroyo y el agua que cae comparten el
// mismo borde en coordenadas locales (u, altura, v).
import * as THREE from 'three';
import { FALL, streamY, streamV } from './layout.js';
import { fbm, noise2, rng, sstep } from './noise.js';
import { SHARED, noiseTex } from './terrainMat.js';

const { lip, pool } = FALL;
const rim = v => -7.6 + 1.65 * noise2(v * .22, 3) + 1.4 * Math.sin(.36 * v);
// El cauce se estrecha entre dos repisas de diferente altura. El remanso,
// la coronación de la roca y todos los chorros comparten esta sección.
const crest = v => 5.1 * sstep(-10,-5,v) - 6.8 * sstep(.3,5.7,v)
  + 1.55 * noise2(v * .24, 81) + .47 * Math.sin(v * 1.5);
const travel = Math.sqrt((lip - pool + 2) / 4.905);

// Reunir los paños de cada material en una sola geometría.
function surface() {
  const pos = [], attr = [], ix = [];
  function grid(n, m, sample) {
    const start = pos.length / 3;
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
      const [x, y, z, ...params] = sample(i / n, j / m, j);
      pos.push(x, y, z);
      attr.push(...params);
      const q = start + j * (n + 1) + i;
      if (i && j) ix.push(q - n - 2, q - n - 1, q, q - n - 2, q, q - 1);
    }
  }
  function geometry(name) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute(name, new THREE.Float32BufferAttribute(attr, 4));
    g.setIndex(ix);
    return g;
  }
  return { grid, geometry };
}

function basalt(nat) {
  const wall = surface(), r = rng(337);
  // Estratos inclinados cortados por grietas verticales. Los extremos de
  // la malla vuelven al interior del terreno y la base se hunde en la poza.
  wall.grid(128, 124, (s, _, j) => {
    const v = 124 * (s - .5), d = Math.abs(v), bank = sstep(13.45, 28, d);
    const top = lip + (1 - bank) * crest(v) - .76 + bank * (10 + 13 * noise2(v * .073, 37));
    const drop = Math.max(0, j - 16) / 108;
    const y = top - (top + 9) * drop;
    const flutes = ridges(v, y);
    const joint = fbm((v + .14 * y) / 9, y / 3.8, 4, 51);
    const strength = bank + (1 - bank) * sstep(0, .32, drop) * .34;
    const x = rim(v) - .38 + drop * 9 + drop ** 6 * 11
      + strength * (6 + flutes * 6 + 4.1 * joint + 1.4 * Math.sin(.85*y+.2*v+2*joint) + 5.5 * Math.sin(v * .23))
      - 85 * sstep(34, 62, d);
    const back = Math.max(0, 1 - j / 16);
    const u = x - 43 * back, h = y - 22 * back * back + strength * joint;
    // Los arbustos crecen en la cornisa real, que sobresale del mapa de alturas.
    if (d > 14 && d < 45 && h > 10 && j >= 11 && joint > -.2 && r() < (j < 21 ? .27 : .103)) {
      const tree = j < 17 && d > 16 && r() < .22;
      nat.extraTrees.push([FALL.x + FALL.cos * u + FALL.sin * v, FALL.z - FALL.sin * u + FALL.cos * v,
        tree ? 'haya' : 'espino', tree ? .46 + .29 * r() : .52 + 1.14 * r(), h - .47]);
    }
    return [u, h, v,
      1, .63 + .23 * flutes + .13 * joint, 1 - sstep(12, 39, d), 0];
  });
  // Las piedras sobresalen en el borde y fragmentan la corriente.
  function block(x, y, z, w, h, l, wet = .84) {
    const seed = r() * 47;
    wall.grid(10, 7, (a, t) => {
      const angle = a * 2 * Math.PI, b = Math.cos(angle), c = Math.sin(angle);
      const k = Math.sin(t * Math.PI) ** .24 * (1 + .39 * noise2(1.7 * b + seed, 1.7 * c - t * 2.8));
      return [x + w * (k * b + t * .31), y + h * (1 - 2 * t + .21 * k * b - .22 * k * c),
        z + l * (k * c - .25*t), 1, .95 - .6 * t, wet, 0];
    });
  }
  for (const [v,w,h] of [[-15.5,4.7,6.1],[-13.6,2.1,2],[-8.75,1.97,3.8],[1.55,2.51,4.7],
      [3,1.88,2],[9.45,1.59,1.76],[13.7,2.71,5.4],[16.4,5.4,7.7]]) {
    block(rim(v)-1.4,lip+crest(v)-1.25,v,w*1.63,h,w);
    block(rim(v)-2.5,lip+crest(v)-h*2,v,w*1.91,h*2.7,w*1.1);
  }
  // Salientes bajo los dos brazos laterales. El agua cambia de dirección
  // y se abre al encontrar la segunda cornisa.
  for(const [x,y,z,w,h,l] of [[-4,69,-12,6,9,6],[-5,53,-15,6.5,16,5.2],
      [-5,44,12,7,12,6],[-4,29,15,7,9,8],[-6,93,3,4,12,2.3]]) block(x,y,z,w,h,l);
  // Buscar la cara visible del relieve a cada cota. Las grietas y las
  // plantas siguen la roca incluso cuando el talud es casi vertical.
  const at=(u,v)=>[FALL.x+FALL.cos*u+FALL.sin*v,FALL.z-FALL.sin*u+FALL.cos*v];
  const Y=(u,v)=>nat.terrain.meshY(...at(u,v));
  for (let j=0;j<320;j++){
    const v=(j%2?-1:1)*(18+91*r()), y=8+142*r();
    let a=-75,b=89;
    if(Y(a,v)<y || Y(b,v)>y)continue;
    for(let i=0;i<9;i++){
      const m=(a+b)*.5;
      if(Y(m,v)>y)a=m;else b=m;
    }
    const w=1.86+5.25*r(), h=w*(.31+.51*r());
    block(a-w*.48,y,v,w,h,w*1.44,.15+.34*r());
    if(r()<.73) {
      const [x,z]=at(a+.14*w,v);
      nat.extraTrees.push([x,z,'espino',.65+1.12*r(),y+h*.55]);
      const n=1+Math.floor(4*r());
      for(let i=1;i<=n;i++){
        const [u,t]=at(a+.37*w+.13*i,v+.41*Math.sin(i));
        nat.extraTrees.push([u,t,'espino',(.65+.38*r())*(1-.5*i/n),y+.54*h-1.6*i]);
      }
    }
  }
  for (let i = 0; i < 80; i++) {
    const z = (r() < .5 ? 1 : -1) * (12 + r() * 24), w = .95 + 5.7 * r();
    block(5 + r() * 22, pool - 1, z, w, w * (.62 + r()), w * .86);
  }
  for (let i = 0; i < 80; i++) {
    const x = -10 - 120 * r(), z = streamV(x) + (r() < .5 ? 1 : -1) * (8.5 + 6 * r());
    block(x, streamY(x), z, 1.4 + 3 * r(), 1 + 3 * r(), 1 + 2.6 * r());
  }
  const geo = wall.geometry('trk');
  geo.computeVertexNormals();
  const rock = new THREE.Mesh(geo, nat.mats.cliff);
  rock.receiveShadow = rock.castShadow = true;
  return rock;
}

function ridges(v, y) {
  const q = v + 1.6 * noise2(v / 9, y / 21) + y * .065;
  return .72 * fbm(q / 8, y / 26, 4, 31) + .28 * noise2(q / 2.4, y / 12);
}

const shader = (vertex, fragment) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: true,
  uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), clock: SHARED.uTime, grain: { value: noiseTex() } },
  vertexShader: `
    #include <common>
    #include <fog_pars_vertex>
    varying vec4 v;
    uniform float clock;
    attribute vec4 info;
    void main() {
      ${vertex}
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: `
    #include <common>
    #include <fog_pars_fragment>
    varying vec4 v;
    uniform float clock;
    uniform sampler2D grain;
    void main() {
      ${fragment}
      #ifdef USE_FOG
        gl_FragColor.rgb *= (.53 + .47 * uAtm[5].z) * (1. - .89 * uAtm[5].x);
      #endif
      #include <fog_fragment>
    }`
});

function river() {
  const water = surface();
  water.grid(28, 94, (s, t) => {
    const z = (s - .5) * (21 + 8*sstep(.76,1,t)), x = rim(z) - 174 * (1 - t);
    return [x, streamY(x) + crest(z)*sstep(.89,1,t) - 10 * sstep(.84, 1, 1 - t), z + streamV(x) * sstep(1, .88, t),
      s, (t - 1) * 174 / (travel * 5), z, 1];
  });
  // La coordenada vertical es tiempo de caída. La aceleración estira la espuma
  // de forma continua desde la cornisa hasta el agua.
  for (const [left, right, speed, drift, density] of [
    [-9.6,-7.2,3.51,-6,.76], [-5.64,.52,5.47,-2,.97],
    [2.41,6.18,4.41,4.6,.89], [7.59,9.52,3.88,6.8,.65],
    [-4.8,-1.7,6.24,-3.4,.51], [3.51,5.63,5.33,2.46,.37],
  ]) {
    water.grid(28, 52, (s, t) => {
      const z = 1.41 * (left + s * (right - left));
      const speedX = speed + .48 * noise2(.46 * z, speed) + .28 * Math.cos(z * 1.17);
      const shelf = z < -9 ? .55 : z > 7 ? .69 : 0;
      const slide = shelf ? sstep(shelf-.063,shelf+.037,t) : 0;
      const x = rim(z) + speedX * travel * t + 6.8*slide + .65*t*Math.sin(17*t + z*1.32);
      const y = lip + crest(z)*(1-t*t) - 4.905*(travel*t)**2 + (shelf ? 8*slide*(1-t) : 0);
      const spread = t * t * (drift + (s - .5) * (1.3 + 6 * t + 4 * slide) + .85 * Math.sin(16 * t + speed));
      return [x, y, z + spread, s, t, z + speed * 7, density];
    });
  }
  const mat = shader(`
    v = info;
    vec3 p = position;
    float t = max(v.y,0.);
    p.xz += t * vec2(.62 * sin(v.z * 1.75 + 29. * t - clock * 6.),
                     .91 * sin(v.z * .83 + 21. * t - clock * 4.41));
    vec4 mvPosition = modelViewMatrix * vec4(p,1.);`, `
    float drop = max(0.,v.y), phase = v.y - clock / ${travel};
    vec2 uv = vec2(v.z * .065, phase * 1.22);
    vec3 eddies = texture2D(grain, uv * .56).rga - .5;
    uv += eddies.xy * (.055 + .19 * drop);
    vec3 a = texture2D(grain,uv).rgb;
    float wisps = texture2D(grain,uv * vec2(3.2,.43)).g;
    float spray = .4*a.r + .24*a.g + .13*a.b + .23*wisps + .18*eddies.z;
    float breakup = smoothstep(.26,.65,spray);
    float edge = min(v.x,1.-v.x);
    float fade = smoothstep(.005,.135 + .22*drop,edge + (.11 + .49*drop) * (spray - .62));
    float alpha = v.w * fade * (.24+.76*breakup) * (1. - .32 * drop);
    float white = smoothstep(.19,.81,spray + .035*drop);
    vec3 color = mix(vec3(.096,.19,.23), vec3(1.18,1.31,1.38),white);
    if (v.y < 0.) {
      vec3 stream = mix(vec3(.019,.065,.060),vec3(.39,.50,.46),smoothstep(.42,.88,spray));
      color = mix(stream,color,smoothstep(-.56,0.,v.y));
      alpha = .97;
    }
    gl_FragColor = vec4(color,alpha);`);
  return new THREE.Mesh(water.geometry('info'), mat);
}

function spindrift() {
  const geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
  const r = rng(198), seeds = [];
  for (let i = 0; i < 254; i++) seeds.push(r(), r(), r(), i < 185 ? 1 : 0);
  geo.setAttribute('info', new THREE.InstancedBufferAttribute(new Float32Array(seeds), 4));
  geo.instanceCount = seeds.length / 4;
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(19, 51, -14), 112);
  // Dos poblaciones. La primera se desprende de la cortina y la segunda
  // remonta con el aire que sale de la poza y se dispersa sobre los árboles.
  const mat = shader(`
    float t = fract(info.x + clock * mix(.098 + .064 * info.y, 1. / ${travel}, info.w));
    float size;
    vec3 p;
    if (info.w > .5) {
      p = vec3(-8. + (19. + info.y * 11.) * t, ${lip}. - ${lip - pool}. * t * t,
               (info.z - .5) * (18. + 21. * t * t) - 2. * t);
      size = 3. + 22. * t * t;
    } else {
      p = vec3(14. + (18. + 26. * info.y) * t, ${pool}. + (18. + 51. * info.y) * t,
               (info.z - .5) * (45. + t * 85.) - 24. * t);
      size = 16. + 55. * t;
    }
    vec4 mvPosition = modelViewMatrix * vec4(p,1.);
    mvPosition.xy += position.xy * size;
    v = vec4(uv,t,info.x + info.w);`, `
    vec2 q = v.xy - .5;
    vec3 n = texture2D(grain,q * .62 + v.w * 5. + vec2(.021,-.08)*v.z).rgb;
    float d = length(q) + .21 * (n.r-.5) + .1 * (n.g-.5);
    float k = smoothstep(.0,.13,v.z) * (1.-smoothstep(.38,1.,v.z));
    float density = v.w > 1. ? .105 : .265;
    float alpha = (1.-smoothstep(.01,.46,d)) * k * (.05 + .41*n.g) * density;
    gl_FragColor = vec4(vec3(.84,.97,1.) * (.89+.58*n.r),alpha);`);
  return new THREE.Mesh(geo, mat);
}

function foam() {
  const geo = new THREE.PlaneGeometry(61, 69).rotateX(-Math.PI / 2);
  const mat = shader(`
    v = vec4(uv - .5,0.,0.);
    vec4 mvPosition = modelViewMatrix * vec4(position,1.);`, `
    float radius = length(v.xy);
    vec2 flow = v.xy / max(.05,radius);
    vec2 uv = v.xy * 1.42;
    float eddy = texture2D(grain, uv - .035 * clock).r;
    float ripple = sin(radius * 108. - clock * 4.5 + 13. * eddy);
    float n = texture2D(grain, uv * 1.83 + .035 * flow * ripple).g;
    float alpha = 1.-smoothstep(.09,.43,radius + .33*(n-.5) + .035*ripple);
    gl_FragColor = vec4(mix(vec3(.12,.44,.38),vec3(1.,1.16,1.18),eddy), alpha);`);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(17, pool + .075, -1.5);
  return m;
}

export function waterfall(nat) {
  const group = new THREE.Group();
  group.position.set(FALL.x, 0, FALL.z);
  group.rotation.y = Math.atan2(FALL.sin, FALL.cos);
  const plume = spindrift(), flow = river();
  flow.renderOrder = 1;
  plume.renderOrder = 2;
  group.add(basalt(nat), foam(), flow, plume);
  for (const mesh of group.children) mesh.userData.noOcclude = true;
  nat.group.add(group);
}
