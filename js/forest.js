// Ayudas comunes de geometría (instancias, trozos, fusión, colores y banderas) que usan la costa y otros decorados.
import * as THREE from 'three';

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), v = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
const hash = (x) => { const s = Math.sin(x * 127.1) * 43758.5453; return s - Math.floor(s); };
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// lista de transformaciones -> InstancedMesh
export function inst(scene, geo, mat, list, { shadow = false, colors = null } = {}) {
  if (!list.length) return null;
  const im = new THREE.InstancedMesh(geo, mat, list.length);
  const col = new THREE.Color();
  list.forEach((p, k) => {
    q.setFromAxisAngle(Y, p.yaw || 0); if (p.tilt) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), p.tilt));
    m4.compose(v.set(p.x, p.y, p.z), q, sc.set(p.sx ?? p.s ?? 1, p.sy ?? p.s ?? 1, p.sz ?? p.s ?? 1)); im.setMatrixAt(k, m4);
    if (colors || p.c !== undefined) im.setColorAt(k, col.setHex(p.c ?? 0xffffff));
  });
  im.castShadow = shadow; im.receiveShadow = false; scene.add(im); return im;
}

// lo mismo, repartido en bloques por zona: cada bloque se descarta solo si queda fuera de cámara (o de la sombra).
// Con una sola malla de 30 000 árboles la GPU los dibujaba todos en cada fotograma: 31 FPS frente a 73 en Monte Alto
export function chunked(scene, geo, mat, list, { cell = 360, shadow = false } = {}) {
  const groups = new Map();
  for (const p of list) { const k = Math.floor(p.x / cell) * 4096 + Math.floor(p.z / cell); let g = groups.get(k); if (!g) groups.set(k, (g = [])); g.push(p); }
  for (const g of groups.values()) inst(scene, geo, mat, g, { shadow });
}

// varias piezas en una sola geometría (una sola llamada de dibujo por bloque): color por vértice y «tint» (1 = la pieza
// toma el color de la instancia: copa, ropa; 0 = color propio: tronco, piernas, cara)
export function merged(parts) {
  const pos = [], nor = [], col = [], tin = [];
  for (const { g, c = [1, 1, 1], tint = 1 } of parts) {
    const ng = g.index ? g.toNonIndexed() : g; if (!ng.attributes.normal) ng.computeVertexNormals();
    const P = ng.attributes.position, N = ng.attributes.normal;
    // (c puede ser una función de la posición: degradados, sombra bajo las copas)
    for (let i = 0; i < P.count; i++) { const cc = typeof c === 'function' ? c(P.getX(i), P.getY(i), P.getZ(i)) : c; pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); col.push(cc[0], cc[1], cc[2]); tin.push(tint); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('tint', new THREE.Float32BufferAttribute(tin, 1));
  return g;
}
export const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
export function tintMat(opts) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...opts });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float tint;').replace('#include <color_vertex>', `
      vColor = vec4(1.0);
      #ifdef USE_COLOR
        vColor.rgb *= color.rgb;
      #endif
      #ifdef USE_INSTANCING_COLOR
        vColor.rgb *= mix(vec3(1.0), instanceColor.rgb, tint);
      #endif`);
  };
  return m;
}

// textura de banderas: 8 diseños en una rejilla 4x2 (tricolores, bandas, cuadros, colores de equipo)
export function flagAtlas() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 192; const g = c.getContext('2d');
  const W = 128, H = 96;
  const designs = [
    (x, y) => { ['#111', '#f9d71c', '#e1251b'].forEach((k, i) => { g.fillStyle = k; g.fillRect(x + i * W / 3, y, W / 3 + 1, H); }); },   // negro-amarillo-rojo
    (x, y) => { ['#ae1c28', '#fff', '#21468b'].forEach((k, i) => { g.fillStyle = k; g.fillRect(x, y + i * H / 3, W, H / 3 + 1); }); },   // rojo-blanco-azul
    (x, y) => { ['#000', '#dd0000', '#ffce00'].forEach((k, i) => { g.fillStyle = k; g.fillRect(x, y + i * H / 3, W, H / 3 + 1); }); },
    (x, y) => { ['#ff8000', '#fff', '#ff8000'].forEach((k, i) => { g.fillStyle = k; g.fillRect(x, y + i * H / 3, W, H / 3 + 1); }); },
    (x, y) => { for (let a = 0; a < 8; a++) for (let b = 0; b < 6; b++) { g.fillStyle = (a + b) % 2 ? '#fff' : '#111'; g.fillRect(x + a * 16, y + b * 16, 16, 16); } },   // a cuadros
    (x, y) => { g.fillStyle = '#c8102e'; g.fillRect(x, y, W, H); g.fillStyle = '#fff'; g.font = 'bold 54px sans-serif'; g.textAlign = 'center'; g.fillText('GO!', x + W / 2, y + 68); },
    (x, y) => { g.fillStyle = '#0a2e6e'; g.fillRect(x, y, W, H); g.fillStyle = '#f5c400'; g.beginPath(); g.moveTo(x, y + H); g.lineTo(x + W, y); g.lineTo(x + W, y + 30); g.lineTo(x + 30, y + H); g.fill(); },
    (x, y) => { g.fillStyle = '#00a19b'; g.fillRect(x, y, W, H); g.fillStyle = '#111'; g.fillRect(x, y + 36, W, 24); },
  ];
  designs.forEach((d, i) => d((i % 4) * W, Math.floor(i / 4) * H));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
