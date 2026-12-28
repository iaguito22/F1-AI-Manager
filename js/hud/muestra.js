// La imagen de Ajustes: vídeos del propio juego con cada opción (assets/ajustes, los graba tools/clips.mjs). Los de una misma toma
// coinciden fotograma a fotograma: al cambiar una opción se sigue en el mismo instante y solo cambia lo que hace ella.
const cache = new Map(), W = 1920, H = 1080;
const get = (n) => { if (!cache.has(n)) cache.set(n, fetch(`assets/ajustes/${n}.webm`).then((r) => (r.ok ? r.blob() : Promise.reject(r.status))).then((b) => URL.createObjectURL(new Blob([b], { type: 'video/webm' }))).catch(() => (cache.delete(n), null))); return cache.get(n); };
const CLIP = {
  quality: (v) => `q-${v}`, aa: (v) => (v === 'auto' ? 'q-high' : `aa-${v}`), shadows: (v) => (v === '1024' || v === '3072' ? `sombras-${v}` : 'q-high'),
  ao: (v) => (v ? 'q-high' : 'ao-no'), mb: (v) => (v ? 'recta' : 'mb-no'), rays: (v) => (v ? 'recta' : 'rays-no'), ssr: (v) => (v ? 'agua' : 'ssr-no'), lens: (v) => (v ? 'agua' : 'lens-no'), bloom: () => 'brillo',
};
export const hasClip = (k) => k in CLIP;
export class Muestra {
  constructor() { const c = this.canvas = document.createElement('canvas'); c.width = W; c.height = H; this.g = c.getContext('2d'); this.name = ''; this.res = 1; this.cap = 0; this.bloom = 1; this.still = false; this.last = 0; }
  // k: opción que se está tocando; v: su valor; otros: los demás valores, que se van bajando para que el cambio sea inmediato
  show(k, v, otros = []) {
    const n = CLIP[k](v); if (n !== this.name) { this.name = n; this.load(n); }
    this.v?.readyState > 1 && this.next(k, otros); this.todo = [k, otros];
  }
  next(k, otros) { for (const o of otros) get(CLIP[k](o)); }
  async load(n) {
    const url = await get(n); if (!url || n !== this.name) return;
    const v = document.createElement('video'); v.muted = v.loop = v.playsInline = true; v.src = url; this.canvas.dataset.clip = '';
    await new Promise((ok) => { v.onloadeddata = v.onerror = ok; }); if (v.error || n !== this.name) return;
    // mismo instante que el que se ve (o un punto cualquiera, si es otra toma)
    v.currentTime = this.v ? this.v.currentTime % v.duration : 1; await new Promise((ok) => { v.onseeked = ok; }); if (n !== this.name) return;
    if (!this.still) await v.play().catch(() => {}); this.v?.pause(); this.v = v; this.sucio = true; this.canvas.dataset.clip = n; if (this.todo) this.next(...this.todo);
    if (!this.raf) this.tick();
  }
  set(o) { Object.assign(this, o); this.sucio = true; if (this.v) { if (this.still) this.v.pause(); else if (this.v.paused) this.v.play().catch(() => {}); } }
  tick = (t = 0) => {
    if (!this.canvas.isConnected) { this.raf = 0; this.v?.pause(); return; }
    this.raf = requestAnimationFrame(this.tick); const v = this.v, c = this.canvas, g = this.g; if (!v || v.readyState < 2 || (this.still && !this.sucio)) return;
    if (this.cap && t - this.last < 1000 / this.cap - 3) return; this.last = t; this.sucio = false;
    const k = Math.min(1, this.res), w = Math.round(W * k), h = Math.round(H * k); if (c.width !== w) { c.width = w; c.height = h; }
    if (v.videoHeight > v.videoWidth) {   // resplandor: arriba sin él y abajo al 150 %; lo de en medio es mezcla de los dos
      g.drawImage(v, 0, 0, W, H, 0, 0, w, h); g.globalAlpha = this.bloom / 1.5; g.drawImage(v, 0, H, W, H, 0, 0, w, h); g.globalAlpha = 1;
    } else g.drawImage(v, 0, 0, w, h);
  };
  resume() { if (!this.raf && this.v) { if (!this.still) this.v.play().catch(() => {}); this.sucio = true; this.tick(); } }
}
