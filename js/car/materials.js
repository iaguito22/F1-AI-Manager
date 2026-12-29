import * as THREE from 'three';
import { driverUV, livery } from './livery.js';

// Tres escalas en la misma textura lineal. R: sarga 2:2, G: escamas de laca, B: goma proyectada.
let detail;
export function microstructure() {
  if (detail) return detail;
  let seed = 8943;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const n = 512, data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (x + y * n) * 4, u = x + y, v = x - y;
    const warp = ((Math.floor(u / 8) - Math.floor(v / 8)) & 3) < 2;
    const a = warp ? v : u, b = warp ? u : v;
    data[i] = 123 + (warp ? 40 : -40) - 48 * Math.cos(a * Math.PI / 4) + 19 * Math.sin(b * Math.PI / 8) + (a & 1) * 13;
    data[i + 1] = rand() * 255;
    data[i + 3] = 255;
  }
  for (let j = 0; j < 4200; j++) {
    const x = rand() * n | 0, y = rand() * n | 0, r = 1 + rand() ** 7 * 4;
    for (let k = 0; k < r * 2; k++) for (let h = 0; h < r; h++) {
      data[4 * (((x + k) & 511) + ((y + h) & 511) * n) + 2] = 255 * (1 - 0.4 * k / r) * (0.55 + rand() * 0.45);
    }
  }
  detail = new THREE.DataTexture(data, n, n);
  detail.generateMipmaps = true;
  detail.wrapS = detail.wrapT = THREE.RepeatWrapping;
  detail.magFilter = THREE.LinearFilter; detail.minFilter = THREE.LinearMipmapLinearFilter;
  detail.needsUpdate = true;
  return detail;
}

// ruido suave en 3D: manchas irregulares, sin costuras entre piezas
const SPLAT = `
float speck(vec3 p) { return fract(sin(dot(p,vec3(12.99,78.23,37.72)))*43758.55); }
float splat(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(speck(i),speck(i+vec3(1,0,0)),f.x),mix(speck(i+vec3(0,1,0)),speck(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(speck(i+vec3(0,0,1)),speck(i+vec3(1,0,1)),f.x),mix(speck(i+vec3(0,1,1)),speck(i+vec3(1,1,1)),f.x),f.y),f.z);
}
`;

// Una sola definición de pintura para el visor, la portada y los lotes de carrera.
export function paint(d, signals, close, array = null, map = null) {
  const params = { map: array ? null : (map ?? livery(d)), side: THREE.DoubleSide, vertexColors: true, roughness: 0.34, metalness: 0.24 };
  const m = close ? new THREE.MeshPhysicalMaterial({ ...params, clearcoat: 0.84, clearcoatRoughness: 0.16 }) :
    new THREE.MeshStandardMaterial(params);
  if (!array && !map) m.userData.carPaint = { close, signals };
  m.customProgramCacheKey = () => 'monoplaza-golpes-' + close + '-' + !!array;
  m.onBeforeCompile = shader => {
    if (array) shader.uniforms.tArr = { value: array };
    else { shader.uniforms.aSignals = { value: signals }; shader.uniforms.aDent = { value: signals.dent ??= new THREE.Vector4(0, 0, 0, 0) }; }
    shader.uniforms.uFibre = { value: microstructure() };
    const shared = 'varying vec4 vFinish; varying vec3 vPoint; varying float vDirt; varying float vCrush;\n';
    shader.vertexShader = shared + 'attribute vec4 finish;\n' +
      (array ? 'attribute vec3 aSignals; attribute vec4 aDent; attribute float aLayer; varying vec3 vTex;\n' : 'uniform vec3 aSignals; uniform vec4 aDent;\n') +
      shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vFinish = finish; vPoint = position; vDirt = aSignals.x;
        vec2 uvCar = uv;
        vec2 atlas = vec2(uv.x,1.0-uv.y) * vec2(2048.0,1024.0);
        float slot = aSignals.z;
        ${driverUV}
        ${array ? 'vTex = vec3(uvCar.x,1.0-uvCar.y,aLayer);' : 'vMapUv = uvCar;'}
        // El ala delantera cede hacia los extremos. La unión al morro queda fija.
        float span = max(0.0,abs(position.x)-0.145);
        transformed.y -= step(2.31,position.z) * aSignals.y * span * span * 0.026;
        // Chapa arrugada (delante, detrás, izquierda, derecha): cede hacia dentro en pliegues y se queda así.
        vCrush = 0.0;
        if (aDent.x + aDent.y + aDent.z + aDent.w > 0.001) {
          vec3 p = position;
          float fold = sin(p.z*23.0 + p.x*9.0 + sin(p.y*17.0)*1.7), tear = sin(p.x*31.0 - p.z*13.0 + p.y*27.0);
          float f = aDent.x*smoothstep(1.25,2.9,p.z), r = aDent.y*smoothstep(1.35,2.6,-p.z);
          float mid = 1.0-smoothstep(1.05,1.6,abs(p.z));
          float l = aDent.z*mid*smoothstep(0.24,0.7,p.x), s = aDent.w*mid*smoothstep(0.24,0.7,-p.x);
          transformed.z += -f*f*0.62 - f*0.045*fold + r*r*0.4 + r*0.04*fold;
          transformed.x += f*(0.1*aDent.x + 0.05*tear) + r*0.04*tear - (l-s)*(0.17 + 0.05*fold);
          transformed.y += f*(0.045*fold + 0.09*f) - r*(0.1*r + 0.03*tear) + (l+s)*0.028*tear;
          vCrush = clamp(max(max(f,r),max(l,s))*1.25,0.0,1.0);
        }
      `);
    if (array) shader.fragmentShader = 'uniform sampler2DArray tArr; varying vec3 vTex;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', 'diffuseColor *= texture(tArr,vTex);');
    shader.fragmentShader = shared + 'uniform sampler2D uFibre;\n' + SPLAT +
      shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 coord = vec2(vPoint.x + vPoint.z*0.68, vPoint.y + vPoint.z*0.81 - vPoint.x*0.37);
      float grime = 0.0, grain = 0.0;
      ${close ? `
      vec2 fibre = texture2D(uFibre, coord*4.4).rg - 0.5;
      float dust = texture2D(uFibre,coord*0.91).b;
      grime = vDirt * (0.29 + 0.71 * (1.0-smoothstep(0.08,0.65,vPoint.y))) * min(1.0, 0.17 + dust*2.7);
      grain = fibre.g*0.09 + fibre.x*vFinish.a*0.38;
      diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 + grain*1.95),vec3(0.038,0.03,0.024),grime);
      ` : ''}
      // pintura saltada en los pliegues: asoma el carbono, mate
      float worn = 0.0;
      if (vCrush > 0.02) {
        float chip = splat(vPoint*vec3(9.0,11.0,6.0))*0.62 + splat(vPoint*vec3(31.0,37.0,17.0))*0.38;
        worn = smoothstep(0.98-vCrush*0.6,1.04-vCrush*0.6,chip+0.1);
        diffuseColor.rgb = mix(diffuseColor.rgb*(1.0-0.3*vCrush),vec3(0.021,0.022,0.025),worn*0.92);
      }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (vCrush > 0.02) normal = normalize(mix(normal, normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition))), min(0.85,vCrush*1.3)));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vFinish.r + grime*0.48 - grain*0.45 + worn*0.35 + vCrush*0.12,0.09,1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.g*(1.0-grime);')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      #ifdef USE_CLEARCOAT
        material.clearcoat *= vFinish.b * (1.0-grime) * (1.0-worn);
      #endif`);
  };
  return m;
}
