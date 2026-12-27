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
// rocas, troncos y tocones (tools/nature/props.py): [{ n, size, g: [detalle, ligero] }]
export async function loadProps(leafNames) {
  let b = await (await fetch(BASE + 'props.bin.gz')).arrayBuffer(); if (new Uint8Array(b, 0, 1)[0] === 31) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const L = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, L))); let o = 4 + L; const out = [];
  for (const h of head) { const lay = leafNames.indexOf(h.tex), g = h.lod.map(([v, i]) => { const f = (k) => { const a = new Float32Array(b, o, v * k).slice(); o += v * k * 4; return a; }, P = f(3), N = f(3), U = f(2), I = new Uint32Array(b, o, i).slice(); o += i * 4; const q = new THREE.BufferGeometry(), t = new Float32Array(v * 4); for (let k = 0; k < v; k++) { t[k * 4] = lay; t[k * 4 + 1] = 1; } q.setAttribute('position', new THREE.BufferAttribute(P, 3)); q.setAttribute('normal', new THREE.BufferAttribute(N, 3)); q.setAttribute('uv', new THREE.BufferAttribute(U, 2)); q.setAttribute('aT', new THREE.BufferAttribute(t, 4)); q.setIndex(new THREE.BufferAttribute(v < 65536 ? new Uint16Array(I) : I, 1)); return q; }); if (lay >= 0) out.push({ n: h.n, size: h.size, g }); }
  return out;
}
