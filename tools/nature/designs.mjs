// Diseño del relieve de cada circuito (lo que luego talla la erosión)
import { clamp, sstep, lerp, fbm, ridged, noise2, polyDist, curve } from '../../js/nature/noise.js';
import { RIVERS } from '../../js/nature/layout.js';

const NZ = { noise2, fbm, ridged, sstep };
export const DESIGNS = {
  // Monte Alto: rellano alpino entre un macizo con glaciar (+x+z, de cara al sol) y un valle con lago hacia el sol (−x−z)
  mount(T, c, track) {
    const ax = 0.75, az = 0.661;
    const uv = (x, z) => [(x - c[0]) * ax + (z - c[1]) * az, -(x - c[0]) * az + (z - c[1]) * ax];
    const G = (d, s) => Math.exp(-(d * d) / (2 * s * s));
    const macro = (x, z) => {
      const [u, v] = uv(x, z), wu = u + 260 * noise2(x / 1700, z / 1700, 5), wv = v + 320 * noise2(x / 1500, z / 1500, 9);
      // macizo principal y flancos
      let h = 1750 * sstep(1050, 4700, wu + 0.12 * Math.abs(wv)) + 1250 * sstep(1700, 4600, Math.abs(wv) - 0.10 * wu) * sstep(-9000, -1500, wu);
      // picos con nombre propio
      for (const [pu, pv, ph, ps] of [[4600, -1500, 700, 620], [4300, 1450, 620, 560], [6200, 250, 900, 900], [2900, 2700, 420, 620], [3300, -3000, 520, 700], [900, 3900, 480, 800], [600, -4100, 520, 800]]) h += ph * G(Math.hypot(wu - pu, wv - pv), ps);
      // al otro lado del valle, cordillera baja a contraluz
      h += 700 * sstep(-6200, -9500, wu);
      // artesa del glaciar: corta el macizo por el centro
      const bed = curve([[900, 30], [1500, 95], [2300, 260], [3300, 560], [4400, 900], [5400, 1300], [7000, 1900]], wu), wd = 330 + 0.05 * Math.max(0, wu - 1500);
      if (wu > 700) h = Math.min(h, bed + Math.pow(Math.max(0, Math.abs(wv) - wd * 0.7) / 420, 1.9) * 260);
      // valle principal hacia el lago
      const vb = curve([[-9000, -190], [-3600, -232], [-2300, -228], [-1500, -120], [-700, -20], [0, 0]], wu);
      const shelf = sstep(-200, -2200, wu); h = lerp(h, vb + Math.pow(Math.max(0, Math.abs(wv) - 850) / 700, 1.6) * 330, shelf * sstep(2600, 1500, Math.abs(wv)));
      return h + (wu < -300 ? 0 : 0);
    };
    const RV = RIVERS.mount;
    return {
      far: { n: 700, cell: 34, make(n, cell, X, Z, up, E, log) {
        const N = n * n, h = new Float32Array(N), U = new Float32Array(N), fixed = new Uint8Array(N), K = new Float32Array(N);
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
          const x = X(i), z = Z(j), k = j * n + i, m = macro(x, z), a = sstep(60, 900, m);
          h[k] = m * (0.55 + 0.6 * ridged(x / 3100, z / 3100, 6, 3)) + a * 120 * fbm(x / 700, z / 700, 5, 77);
          U[k] = Math.max(0, m) * 0.02; K[k] = 0.7 + 0.6 * (0.5 + 0.5 * fbm(x / 900, z / 900, 3, 40));
          const [u, v] = uv(x, z), rr = Math.hypot((x - c[0]) / 1.25, z - c[1]) + 220 * noise2(x / 800, z / 800, 71), sh = sstep(2500, 1150, rr); K[k] *= lerp(1, 0.02, Math.max(sh, sstep(-300, -900, u) * sstep(1900, 1100, Math.abs(v)) * sstep(-3300, -2500, u)));
          h[k] = lerp(h[k], m + 40 * fbm(x / 600, z / 600, 4, 72) * sstep(700, 1500, rr), sh); U[k] *= 1 - sh; if (rr < 900) fixed[k] = 1;
          if (h[k] < -215 && u < -2100) { h[k] = -238; fixed[k] = 1; }
        }
        log('lejos: base'); const t = new Float32Array(N);
        E.fluvial(h, n, cell, { it: 30, K: 0.85, m: 0.42, U, fixed, mask: K, talus: 1.0 });
        E.thermal(h, n, cell, 0.78, 6, fixed, t);
        const A = E.fluvial(h, n, cell, { it: 2, K: 0.12, m: 0.42, fixed, mask: K, talus: 1.1 });
        // hielo: donde se acumula en la artesa y los circos altos poco empinados
        const ice = new Float32Array(N); for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i, [u, v] = uv(X(i), Z(j)); const s = Math.hypot(h[k + 1] - h[k - 1], h[k + n] - h[k - n]) / (2 * cell); ice[k] = Math.max(sstep(1450, 1650, u) * sstep(420, 300, Math.abs(v + 320 * noise2(X(i) / 1500, Z(j) / 1500, 9)) - 0.045 * (u - 1500)), sstep(780, 1000, h[k]) * sstep(0.62, 0.4, s)); }
        E.strata(h, n, cell, X, Z, { P: [150], rough: 95, scale: 420, s0: 0.45, s1: 0.8, mask: ice.map((v, k) => fixed[k] ? 0 : 1 - v) }, NZ); E.smooth(h, n, 0.8, 14, ice.map((v) => v * 0.9)); return { h, area: A, talus: t, ice };
      } },
      near: { n: 1024, cell: 5, make(n, cell, X, Z, up, E, log) {
        const N = n * n, h = new Float32Array(N), K = new Float32Array(N), fixed = new Uint8Array(N), dT = new Float32Array(N), ice = new Float32Array(N), gorge = new Float32Array(N);
        const ter = (x) => { const s = x * 5, f = Math.floor(s); return (f + sstep(0.15, 0.85, s - f)) / 5; };
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
          const x = X(i), z = Z(j), k = j * n + i, t = track(x, z), [u, v] = uv(x, z); dT[k] = t.d;
          const inside = sstep(-760, -300, x) * sstep(1500, 1050, x) * sstep(-250, 160, z) * sstep(1330, 820, z), dn = t.d + 130 * fbm(x / 420, z / 420, 3, 55) * sstep(40, 200, t.d);
          const F = up.at(x, z), e = sstep(50, lerp(720, 1900, inside), dn);
          const roll = 9 * fbm(x / 260, z / 260, 4, 21) + 2.6 * fbm(x / 60, z / 60, 3, 22);
          const big = F + 26 * fbm(x / 230, z / 230, 5, 33) * sstep(40, 260, F) + 14 * (ridged(x / 150, z / 150, 4, 12) - 0.5) * sstep(100, 400, F);
          let y = lerp(t.y - 1 + roll * sstep(15, 160, t.d), big + roll * 0.6, e);
          // laderas que arrancan ya detrás de las vallas por el lado de la montaña, y caída hacia el lago por el otro
          y += (1 - inside) * (120 * sstep(55, 520, dn) * sstep(-150, 420, u) * (0.65 + 0.9 * (0.5 + 0.5 * fbm(x / 330, z / 330, 4, 57))) * sstep(1500, 700, dn) - 42 * sstep(45, 380, dn) * sstep(-120, -520, u));
          // garganta del río: atraviesa el circuito por debajo de los dos viaductos
          const p = polyDist(RV.pts, x + 14 * noise2(x / 70, z / 70, 61), z + 14 * noise2(x / 70, z / 70, 62)), bed = curve(RV.bed, p.t), wid = curve(RV.wid, p.t);
          const dd = Math.max(0, p.d - wid); let wall = dd * (0.9 + 0.5 * noise2(x / 45, z / 45, 63)); wall = lerp(wall, ter(wall / 60) * 60, 0.55);
          if (bed + wall < y + 14) { const g = bed + wall, m = 7, q = clamp((y - g) / m * 0.5 + 0.5); const nb = lerp(y, g, q) - m * q * (1 - q); gorge[k] = clamp((y - nb) / 8); y = nb; }
          h[k] = y; K[k] = (0.35 + 0.65 * sstep(60, 500, t.d)) * (0.7 + 0.6 * (0.5 + 0.5 * fbm(x / 180, z / 180, 3, 41)));
          ice[k] = sstep(1430, 1500, u) * sstep(60, 0, Math.abs(v + 320 * noise2(x / 1500, z / 1500, 9)) - 215 - 0.045 * (u - 1500));
          if (y < -232) fixed[k] = 1;
        }
        log('cerca: base'); const t = new Float32Array(N), h0 = h.slice();
        E.fluvial(h, n, cell, { it: 8, K: 0.12, m: 0.42, fixed, mask: K, talus: 1.15 });
        E.thermal(h, n, cell, 0.8, 5, fixed, t);
        // cerca de la pista manda el diseño; la garganta conserva sus paredes
        for (let k = 0; k < N; k++) { const w = Math.max(sstep(130, 40, dT[k]), gorge[k] * 0.75); h[k] = lerp(h[k], h0[k], w); }
        E.strata(h, n, cell, X, Z, { P: [46, 15], rough: 26, scale: 130, s0: 0.5, s1: 0.95, mask: ice.map((v, k) => (1 - v) * sstep(70, 200, dT[k])) }, NZ);
        E.smooth(h, n, 0.7, 6, ice);
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; if (ice[k] > 0.05) { const x = X(i), z = Z(j); h[k] += ice[k] * (6 + 5 * ridged(x / 55 + z / 160, z / 55 - x / 160, 3, 91) - 9 * Math.pow(Math.abs(noise2(x / 38, z / 38, 92)), 0.35)); } }
        const A = E.area(...(() => { const r = E.flood(h, n, fixed); return [r.rec, r.order, cell]; })()); return { h, area: A, talus: t, ice };
      } },
    };
  },
};
