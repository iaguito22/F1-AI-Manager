// Carga de recursos de los mapas naturales: relieve comprimido y texturas en capas (sampler2DArray)
import * as THREE from 'three';
import { parseRelief } from './relief.js';
const BASE = new URL('../../assets/nature/', import.meta.url).href;
export async function loadRelief(id) {
  const r = await fetch(BASE + id + '.bin.gz'); if (!r.ok) throw new Error('No se pudo cargar el relieve de ' + id);
  let b = await r.arrayBuffer(); const u = new Uint8Array(b, 0, 2);
  if (u[0] === 31 && u[1] === 139) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();   // (algún servidor ya lo descomprime)
  return parseRelief(b);
}
const bitmap = async (f) => { const r = await fetch(BASE + f); if (!r.ok) throw new Error('Falta ' + f); return createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); };
export async function loadTex(f, { srgb = true, repeat = false, aniso = 4, mip = true } = {}) {
  const b = await bitmap(f), t = new THREE.Texture(b); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso; t.generateMipmaps = mip; if (!mip) t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
// varias imágenes del mismo tamaño en una textura por capas; size: se reduce si hace falta (calidad baja)
export async function loadArray(files, { srgb = true, size = 1024, aniso = 4 } = {}) {
  const im = await Promise.all(files.map(bitmap)), data = new Uint8Array(size * size * 4 * files.length);
  const c = new OffscreenCanvas(size, size), g = c.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' });
  im.forEach((b, k) => { g.drawImage(b, 0, 0, size, size); data.set(g.getImageData(0, 0, size, size).data, k * size * size * 4); b.close(); });
  const t = new THREE.DataArrayTexture(data, size, size, files.length); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true;
  t.onUpdate = () => { t.image.data = null; t.onUpdate = null; };   // (ya está en la GPU: 4 MB por capa que no hace falta guardar)
  return t;
}
