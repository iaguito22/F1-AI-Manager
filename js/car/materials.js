import * as THREE from 'three';
import { livery } from './livery.js';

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

export function paint(d, dirt, close) {
  const params = { map: livery(d), side: THREE.DoubleSide, vertexColors: true, roughness: 0.34, metalness: 0.24 };
  const m = close ? new THREE.MeshPhysicalMaterial({ ...params, clearcoat: 0.84, clearcoatRoughness: 0.16 }) :
    new THREE.MeshStandardMaterial(params);
  m.userData.carPaint = { close, dirt };
  m.customProgramCacheKey = () => 'monoplaza-' + close;
  m.onBeforeCompile = shader => {
    shader.uniforms.uDirt = dirt;
    shader.uniforms.uFibre = { value: microstructure() };
    shader.vertexShader = 'attribute vec4 finish; varying vec4 vFinish; varying vec3 vPoint;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vFinish = finish; vPoint = position;');
    shader.fragmentShader = 'uniform sampler2D uFibre; uniform float uDirt; varying vec4 vFinish; varying vec3 vPoint;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 coord = vec2(vPoint.x + vPoint.z*0.68, vPoint.y + vPoint.z*0.81 - vPoint.x*0.37);
      float grime = 0.0, grain = 0.0;
      ${close ? `
      vec2 fibre = texture2D(uFibre, coord*4.4).rg - 0.5;
      float dust = texture2D(uFibre,coord*0.91).b;
      grime = uDirt * (0.29 + 0.71 * (1.0-smoothstep(0.08,0.65,vPoint.y))) * min(1.0, 0.17 + dust*2.7);
      grain = fibre.g*0.09 + fibre.x*vFinish.a*0.38;
      diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 + grain*1.95),vec3(0.038,0.03,0.024),grime);
      ` : ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vFinish.r + grime*0.48 - grain*0.45,0.09,1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.g*(1.0-grime);')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      #ifdef USE_CLEARCOAT
        material.clearcoat *= vFinish.b * (1.0-grime);
      #endif`);
  };
  return m;
}
