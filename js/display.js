// Ajustes gráficos que se cambian sin volver a cargar. Solo toca los parámetros públicos del render (R.Q, R.post, R.sun): la calidad
// elegida al cargar es el punto de partida y aquí se quita, se pone o se escala lo que pida el jugador.
import { prefs, onPref } from './settings.js';
import { taaOf } from './render/quality.js';
const LIVE = { ao: 'ao', mb: 'mb', ssr: 'ssr', rays: 'vol' };   // ajuste -> parámetro de la calidad
export class Display {
  constructor(renderer, R, base) {
    this.r = renderer; this.R = R; this.base = base; this.uG = R.post.mOut.uniforms.uG.value.clone(); this.bloom = R.post.mOut.uniforms.uBloom.value;
    this.apply(); onPref((k) => this.apply(k));
  }
  lacks(k) { return k in LIVE && !this.base[LIVE[k]]; }
  apply(k) {
    const P = prefs(), { R, r, base } = this, Q = R.Q, post = R.post, has = (...a) => !k || a.includes(k); let rebuild = false;
    if (has('res')) r.setPixelRatio(Math.min(window.devicePixelRatio, base.dpr) * +P.res);
    if (has(...Object.keys(LIVE))) for (const [o, x] of Object.entries(LIVE)) { const v = P[o] ? base[x] : 0; if (Q[x] !== v) { Q[x] = v; rebuild = true; } }
    if (has('ao') && base.ao) this.define(post.mRes, 'AO', P.ao);
    if (has('aa')) {
      const n = P.aa === 'auto' ? base.msaa : +P.aa || 0, t = taaOf(base, P.aa); if (Q.msaa !== n || Q.taa !== t) { Q.msaa = n; Q.taa = t; rebuild = true; }
      this.define(post.mEnd, 'FXAA', !Q.taa && (P.aa === 'auto' ? base.fxaa : P.aa !== 'off')); this.define(post.mEnd, 'NITIDO', Q.taa > 0);
    }
    if (has('shadows')) this.shadows(P.shadows === 'auto' ? base.shadow : [+P.shadows, +P.shadows, +P.shadows]);
    if (has('bloom')) post.mOut.uniforms.uBloom.value = this.bloom * P.bloom;
    if (has('vig', 'contrast', 'sat')) post.mOut.uniforms.uG.value.set(this.uG.x * P.contrast, this.uG.y * P.sat, this.uG.z, P.vig ? this.uG.w : 0);
    if (rebuild) post.w = 0;   // los búferes se rehacen en el siguiente fotograma
  }
  define(m, name, on) { if (on === (name in m.defines)) return; if (on) m.defines[name] = ''; else delete m.defines[name]; m.needsUpdate = true; }
  shadows(size) {
    const S = this.R.sun, max = this.r.capabilities.maxTextureSize;
    S.lights.forEach((l, i) => {
      const s = l.shadow, n = Math.min(size[i], max), rad = S.radii[i]; if (s.mapSize.x === n) return;
      s.mapSize.set(n, n); s.map?.dispose(); s.map = null; const tx = 2 * rad / n; s.normalBias = tx * 1.6; s.bias = -tx * .9 / (1400 + rad); s.needsUpdate = true;
    });
    S.age = 1e9;
  }
  // justo antes de dibujar: lo que el tiempo recalcula en cada fotograma
  frame() {
    const P = prefs(), R = this.R; if (!P.lens) R.post.lens = 0; R.post.exposure *= P.bright;
    if (P.noFlash) R.storm.next = Math.max(R.storm.next, 5);
  }
}
