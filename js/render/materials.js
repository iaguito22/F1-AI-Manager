// Biblioteca de materiales PBR (assets/surf, CC0: docs/CREDITOS.md). Una sola textura de cada por partida, compartida por
// todos los hilos. Cada juego son dos imágenes: color y normal + rugosidad.
//   surface('hormigon', { size: 3, color: 0xd8d4cc, macro: 0.15 })
import * as THREE from 'three';
import './chunks.js';

const BASE = new URL('../../assets/surf/', import.meta.url).href;
// nombre: color medio (lineal), rugosidad media, metros que mide la imagen
export const SURF = {
  asfalto: { mean: [0.2, 0.2, 0.199], rough: 0.52, size: 2.6 },
  asfalto_viejo: { mean: [0.055, 0.043, 0.034], rough: 0.83, size: 2.4 },
  cesped: { mean: [0.136, 0.241, 0.023], rough: 0.7, size: 1.6 },
  hierba: { mean: [0.128, 0.164, 0.031], rough: 0.9, size: 1.8 },
  grava: { mean: [0.288, 0.278, 0.196], rough: 0.47, size: 1.1 },
  arena: { mean: [0.34, 0.264, 0.158], rough: 0.67, size: 2.5 },
  tierra: { mean: [0.39, 0.313, 0.164], rough: 0.99, size: 4 },
  hormigon: { mean: [0.49, 0.49, 0.49], rough: 0.52, size: 3 },
  hormigon_panel: { mean: [0.271, 0.241, 0.163], rough: 0.74, size: 5 },
  suelo_hormigon: { mean: [0.203, 0.171, 0.114], rough: 0.52, size: 3 },
  losa: { mean: [0.22, 0.18, 0.137], rough: 0.86, size: 1.8 },
  yeso: { mean: [0.264, 0.251, 0.225], rough: 0.91, size: 3 },
  chapa: { mean: [0.095, 0.095, 0.088], rough: 0.52, size: 2.4 },
  panel_metal: { mean: [0.036, 0.036, 0.036], rough: 0.45, size: 3 },
  goma: { mean: [0.01, 0.011, 0.014], rough: 0.75, size: 2 },
  roca: { mean: [0.237, 0.146, 0.082], rough: 0.82, size: 5 },
};
const manager = new THREE.LoadingManager(), loader = new THREE.TextureLoader(manager), cache = new Map(); let aniso = 8, pending = 0, wait = [];
manager.onStart = () => { pending = 1; }; manager.onLoad = () => { pending = 0; for (const f of wait) f(); wait = []; };
export const setAnisotropy = (n) => { aniso = n; };
/** Promesa: todo lo pedido hasta ahora está cargado (main.js la espera antes de compilar). */
export const surfacesReady = () => (pending ? new Promise((ok) => wait.push(ok)) : Promise.resolve());

/** Las dos texturas de un juego: { map, nr } (nr: normal en rojo y verde, rugosidad en azul). */
export function surf(name) {
  if (!SURF[name]) throw new Error('No existe el material ' + name);
  let t = cache.get(name);
  if (!t) {
    const mk = (f, cs) => { const x = loader.load(BASE + f); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.colorSpace = cs; x.anisotropy = aniso; return x; };
    cache.set(name, t = { map: mk(name + '.webp', THREE.SRGBColorSpace), nr: mk(name + '_n.webp', THREE.NoColorSpace) });
  }
  return t;
}

/**
 * Material estándar con un juego de la biblioteca.
 *  size    metros que mide la imagen (por defecto, los suyos)       uv: true  usa las coordenadas de la malla en vez de las de mundo
 *  color   color medio que se quiere ver (hexadecimal sRGB): se tiñe la foto para que dé ese; sin él, el de la foto
 *  macro   0..0.5 manchas grandes que rompen la repetición         normal  fuerza del relieve        rough  multiplica la rugosidad
 *  physical: true  MeshPhysicalMaterial; lo demás pasa tal cual (side, transparent, envMapIntensity…)
 * Las coordenadas de mundo son para cosas quietas; en lo que se mueve o va instanciado con giro, uv: true.
 */
export function surface(name, { size, color, macro = 0.12, normal = 1, rough = 1, uv = false, physical = false, defines = {}, ...rest } = {}) {
  const S = SURF[name], t = surf(name), M = physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const m = new M({ map: t.map, normalMap: t.nr, normalScale: new THREE.Vector2(normal, normal), roughness: rough, ...rest });
  if (color != null) { const c = new THREE.Color(color); m.color.setRGB(c.r / S.mean[0], c.g / S.mean[1], c.b / S.mean[2]); }
  // WUV y MACRO como defines booleanos + uniform uSurf: evita compilar ~15-20 programas FXC duplicados en el arranque
  const uSurf = new THREE.Vector2(1 / (size || S.size), macro || 0);
  m.defines = { ...m.defines, PACK: '', USE_PACKED_NORMALMAP: '', ...(macro ? { MACRO: '' } : {}), ...(uv ? {} : { WUV: '' }), ...defines };
  m.onBeforeCompile = (sh) => { sh.uniforms.uSurf = { value: uSurf }; };
  m.customProgramCacheKey = () => 'surf';
  return m;
}
