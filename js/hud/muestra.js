// La imagen de Ajustes: vídeos del propio juego con cada opción (assets/ajustes, los graba tools/clips.mjs). Los de una misma toma
// coinciden fotograma a fotograma: al cambiar una opción se sigue en el mismo instante y solo cambia lo que hace ella.
const W = 2560, H = 1440;
const CLIP = {
  quality: (v) => `q-${v}`, aa: (v) => (v === 'auto' ? 'q-high' : `aa-${v}`), shadows: (v) => (v === '1024' || v === '3072' ? `sombras-${v}` : 'q-high'),
  ao: (v) => (v ? 'q-high' : 'ao-no'), mb: (v) => (v ? 'recta' : 'mb-no'), rays: (v) => (v ? 'recta' : 'rays-no'), ssr: (v) => (v ? 'agua' : 'ssr-no'), lens: (v) => (v ? 'agua' : 'lens-no'), bloom: () => 'brillo',
};
export const hasClip = (k) => k in CLIP;
export class Muestra {
  constructor() { const c = this.canvas = document.createElement('canvas'); c.width = W; c.height = H; this.g = c.getContext('2d'); this.name = ''; this.res = 1; this.cap = 0; this.bloom = 1; this.still = false; this.last = 0; }
  show(k, value) {
    const name = CLIP[k](value);
    if (this.name === name && this.wasStill === this.still) return;
    this.wasStill = this.still;
    this.name = name;
    // Descargar solo la toma elegida y cancelar la anterior si se cambia deprisa.
    if (this.pending) {
      this.pending.removeAttribute('src');
      this.pending.load?.();
    }
    if (this.still) {
      this.v?.pause();
      const img = this.pending = new Image();
      img.onload = () => {
        if (this.pending !== img) return;
        this.pending = null;
        this.photo = img;
        this.sucio = true;
        this.canvas.dataset.clip = name;
        if (!this.raf) this.tick();
      };
      img.onerror = () => { if (this.pending === img) { this.name = ''; this.pending = null; } };
      img.src = `assets/ajustes/${name}.webp`;
      return;
    }
    const v = this.pending = document.createElement('video');
    v.muted = v.loop = v.playsInline = true;
    v.preload = 'auto';
    const ready = () => {
      if (this.pending !== v) return;
      this.pending = null;
      this.v?.pause();
      this.v = v;
      this.sucio = true;
      this.canvas.dataset.clip = name;
      if (!this.still && this.canvas.isConnected) v.play().catch(() => {});
      if (!this.raf) this.tick();
    };
    v.onloadeddata = () => {
      if (this.pending !== v) return;
      const t = this.v?.currentTime || 0;
      if (t && v.duration > 0 && v.seekable.length) {
        v.onseeked = ready;
        v.currentTime = t % v.duration;
      } else ready();
    };
    v.onerror = () => { if (this.pending === v) { this.name = ''; this.pending = null; } };
    v.src = `assets/ajustes/${name}.webm?v=1440p`;
  }
  set(o) { Object.assign(this, o); this.sucio = true; if (this.v) { if (this.still) this.v.pause(); else if (this.v.paused) this.v.play().catch(() => {}); } }
  tick = (t = 0) => {
    if (!this.canvas.isConnected) { this.raf = 0; this.v?.pause(); return; }
    this.raf = requestAnimationFrame(this.tick); const v = this.still ? this.photo : this.v, c = this.canvas, g = this.g; if (!v || (!this.still && v.readyState < 2) || (this.still && !this.sucio)) return;
    if (this.cap && t - this.last < 1000 / this.cap - 3) return; this.last = t; this.sucio = false;
    const k = Math.min(1, this.res), w = Math.round(W * k), h = Math.round(H * k); if (c.width !== w) { c.width = w; c.height = h; }
    const sw = v.videoWidth || v.naturalWidth, sh = v.videoHeight || v.naturalHeight;
    if (sh > sw) {   // resplandor: arriba sin él y abajo al 150 %; lo de en medio es mezcla de los dos
      const half = sh / 2;
      g.drawImage(v, 0, 0, sw, half, 0, 0, w, h); g.globalAlpha = this.bloom / 1.5; g.drawImage(v, 0, half, sw, half, 0, 0, w, h); g.globalAlpha = 1;
    } else g.drawImage(v, 0, 0, w, h);
  };
  resume() { if (!this.raf && (this.v || this.photo)) { if (!this.still) this.v?.play().catch(() => {}); this.sucio = true; this.tick(); } }
}
