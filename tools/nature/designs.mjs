// Diseño del relieve de cada circuito (lo que luego talla la erosión)
import { clamp, sstep, lerp, fbm, ridged, noise2, polyDist, curve } from '../../js/nature/noise.js';
import { RIVERS, PARK, FUJI, FALL, streamV, streamY } from '../../js/nature/layout.js';
import { serena, playa, MAR, PUEBLO, PICO, TEMPLO, FARO, CABO, ISLAS } from '../../js/city/serena.js';
import * as DB from '../../js/nature/dunaMap.js';

const NZ = { noise2, fbm, ridged, sstep };
export const DESIGNS = {
  cascade(T, c, track) {
    // Sierras concéntricas erosionadas. El circo rocoso y las dos cubetas se
    // tallan después de la erosión para conservar el labio del salto.
    const make = (n, cell, X, Z, up, E) => {
      const h = new Float32Array(n * n), fixed = new Uint8Array(n * n);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const x = X(i), z = Z(j), k = j * n + i, r = Math.hypot(x - c[0], z - c[1]);
        const ridge = ridged(x / 1750, z / 1750, 6, 51);
        if (!up) {
          const dx = x - FUJI[0], dz = z - FUJI[1], d = Math.hypot(dx, dz);
          // Borde del cráter y barrancos que se abren en abanico al descender.
          const a = Math.atan2(dz, dx), rim = 235 + 27 * Math.sin(4 * a) + 13 * Math.cos(7 * a);
          const fan = a + .032 * noise2(x / 420, z / 420, 238);
          const ravines = ridged(Math.cos(fan) * 12, Math.sin(fan) * 12, 4, 17) - .55;
          const cone = 2050 * Math.pow(clamp(1 - Math.max(0, d - rim) / 4700), 1.67)
            - 98 * sstep(rim, 75, d) + 36 * fbm(x / 240, z / 240, 4, 63)
            + ravines * 112 * sstep(190, 810, d) * sstep(3550, 2000, d);
          const ranges = (260 * sstep(750, 2200, r) + 720 * sstep(2100, 8000, r)) * (0.22 + ridge);
          h[k] = 60 + lerp(ranges, cone + 75 * ridge, 1 - sstep(FUJI[2], FUJI[3], d));
          continue;
        }
        const { y, d } = track(x, z);
        const hills = 80 + 115 * fbm(x / 380, z / 380, 5, 23) + 48 * ridged(x / 110, z / 110, 4, 18);
        const flank = sstep(180, 500, z) * sstep(-480, 200, x);
        h[k] = lerp(y + hills * sstep(24, 200, d) + flank * 46 * sstep(28, 94, d), up.at(x, z), sstep(320, 940, d));
        if (d < 40) fixed[k] = 1;
      }
      const area = E.fluvial(h, n, cell, { it: 6, K: 0.1, m: 0.42, fixed, talus: 1.15 });
      if (up) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const x = X(i), z = Z(j), k = j * n + i;
        // Coordenadas locales del barranco: u sigue la corriente, v cruza el cauce.
        const u = (x - FALL.x) * FALL.cos - (z - FALL.z) * FALL.sin;
        const v = (x - FALL.x) * FALL.sin + (z - FALL.z) * FALL.cos;
        const b = fbm(x / 51, z / 51, 5, 39), dist = Math.abs(v - streamV(Math.min(0, u)));
        const bank = sstep(11, 64, dist), lip = bank * (25 * b + 0.27 * v + 10 * Math.sin(v / 22));
        const high = streamY(u) - 2.4 + sstep(7, 18, dist + b * 3) * 6 + bank * (33 + 56 * b);
        const low = lerp(-12, 12 + 19 * b, sstep(37, 91, Math.hypot(u - 46, v * .72)));
        const cliff = sstep(lip + 10 + 39 * bank, lip - 12 - 25 * bank, u);
        const gorge = lerp(low, high, cliff) + bank * 13 * Math.sin(17 * cliff) * cliff * (1 - cliff);
        const mask = (1 - sstep(104, 173, u)) * sstep(-320, -130, u) * (1 - sstep(128, 285, Math.abs(v)));
        h[k] = lerp(h[k], gorge, mask);
        const creek = Math.hypot((x + 240 + 9 * Math.sin((z - 1236) / 36)) / 29, (z - 1236) / 134);
        h[k] = lerp(h[k], 18 + 4 * b, 1 - sstep(0.5, 1.45, creek));
      }
      return { h, area };
    };
    return { far: { n: 600, cell: 38, make }, near: { n: 1024, cell: 5, make } };
  },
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
  // Val d'Ambre: colinas viejas y redondas de hayedo alrededor de un valle ancho; el río entra por una garganta de pizarra
  forest(T, c, track) {
    const RV = RIVERS.forest, HILL = [-565, 470], G = (d, s) => Math.exp(-(d * d) / (2 * s * s));
    const ridge = (x, z) => 0.62 * ridged(x / 1500 + 3, z / 1500, 4, 7) + 0.38 * (0.5 + 0.5 * fbm(x / 620, z / 620, 4, 9));
    // valle: línea del río prolongada fuera del cuadro
    const VAL = [[9000, -3600], [5200, -2300], [3400, -1350], ...RV.pts, [-1700, 3300], [-2300, 4800], [-3800, 9000]];
    const macro = (x, z) => {
      const r = Math.hypot(x - c[0], (z - c[1]) * 1.1), v = polyDist(VAL, x + 160 * noise2(x / 700, z / 700, 61), z + 160 * noise2(x / 700, z / 700, 62)), up = 260 * sstep(1000, 6500, r) + 220 * sstep(6000, 11500, r);
      let h = -10 + (90 + up) * ridge(x, z) * sstep(100, 1500, v.d) + 95 * G(Math.hypot(x - 1900, z - 900), 620) + 80 * G(Math.hypot(x - 300, z + 1150), 700) + 90 * G(Math.hypot(x + 2000, z + 100), 800) + 60 * G(Math.hypot(x - 900, z - 2100), 700);
      return h;
    };
    return {
      far: { n: 600, cell: 38, make(n, cell, X, Z, up, E, log) {
        const N = n * n, h = new Float32Array(N), K = new Float32Array(N), fixed = new Uint8Array(N); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = X(i), z = Z(j), k = j * n + i; h[k] = macro(x, z) + 14 * fbm(x / 420, z / 420, 4, 31); K[k] = 0.6 + 0.7 * (0.5 + 0.5 * fbm(x / 900, z / 900, 3, 40)); }
        log('lejos: base'); const t = new Float32Array(N); E.fluvial(h, n, cell, { it: 12, K: 0.42, m: 0.42, fixed, mask: K, talus: 0.8 }); E.smooth(h, n, 0.6, 3); const A = E.fluvial(h, n, cell, { it: 1, K: 0.08, m: 0.42, fixed, mask: K, talus: 0.8 }); return { h, area: A, talus: t, ice: new Float32Array(N) };
      } },
      near: { n: 1024, cell: 5, make(n, cell, X, Z, up, E, log) {
        const N = n * n, h = new Float32Array(N), K = new Float32Array(N), fixed = new Uint8Array(N), dT = new Float32Array(N), gorge = new Float32Array(N);
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
          const x = X(i), z = Z(j), k = j * n + i, t = track(x, z); dT[k] = t.d; const inside = sstep(-1000, -850, x) * sstep(1020, 900, x) * sstep(-40, 60, z) * sstep(980, 800, z), dn = t.d + 90 * fbm(x / 300, z / 300, 3, 55) * sstep(40, 180, t.d);
          const F = up.at(x, z), roll = 7 * fbm(x / 240, z / 240, 4, 21) + 1.8 * fbm(x / 55, z / 55, 3, 22); let y = lerp(t.y - 1 + roll * sstep(15, 170, t.d), F + roll + 10 * fbm(x / 130, z / 130, 4, 33) * sstep(20, 90, F), sstep(60, lerp(620, 2400, inside), dn));
          // laderas que arrancan detrás de las vallas, por fuera del circuito
          y += (1 - inside) * 46 * sstep(45, 420, dn) * (0.35 + 0.9 * (0.5 + 0.5 * fbm(x / 340, z / 340, 3, 57))) * sstep(1500, 600, dn);
          // loma del château con el viñedo, y otra menor al norte del pueblo
          y += 44 * G(Math.hypot((x - HILL[0]) * 0.92, z - HILL[1]), 165) * sstep(25, 190, t.d) + 16 * G(Math.hypot(x - 520, (z - 660) * 1.3), 150) * sstep(25, 150, t.d);
          // vega del río: llana junto al agua; al este, garganta de pizarra
          const p = polyDist(RV.pts, x + 10 * noise2(x / 60, z / 60, 61), z + 10 * noise2(x / 60, z / 60, 62)), bed = curve(RV.bed, p.t), wid = curve(RV.wid, p.t), gor = sstep(1130, 1330, x), dd = Math.max(0, p.d - wid);
          const vega = 3.2 + 0.4 * noise2(x / 40, z / 40, 5), flat = lerp(150, 6, gor), wall = dd < 9 ? vega * sstep(0, 9, dd) : vega + (dd - 9) * lerp(0.012, 0.0, gor) + Math.max(0, dd - flat) * lerp(0.13, 1.25 + 0.5 * noise2(x / 40, z / 40, 63), gor);
          const m = 5, g = bed + wall, q = clamp((y - g) / m * 0.5 + 0.5), nb = lerp(y, g, q) - m * q * (1 - q); if (dd < 700) { gorge[k] = clamp(1 - dd / 60); y = Math.min(y, nb); if (dd < 40) y = Math.max(y, lerp(g, y, sstep(12, 40, dd))); }
          h[k] = y; K[k] = (0.3 + 0.7 * sstep(60, 400, t.d)) * (0.7 + 0.6 * (0.5 + 0.5 * fbm(x / 180, z / 180, 3, 41)));
        }
        log('cerca: base'); const t = new Float32Array(N), h0 = h.slice(); E.fluvial(h, n, cell, { it: 6, K: 0.07, m: 0.42, fixed, mask: K, talus: 1.0 }); E.thermal(h, n, cell, 0.9, 4, fixed, t);
        for (let k = 0; k < N; k++) { const w = Math.max(sstep(130, 40, dT[k]), gorge[k]); h[k] = lerp(h[k], h0[k], w); }
        E.strata(h, n, cell, X, Z, { P: [17, 6], rough: 8, scale: 90, s0: 0.62, s1: 1.0, mask: K.map((_, k) => sstep(50, 140, dT[k])) }, NZ); const A = E.area(...(() => { const r = E.flood(h, n, fixed); return [r.rec, r.order, cell]; })()); return { h, area: A, talus: t, ice: new Float32Array(N) };
      } },
    };
  },
  // Neural Park: campiña de lomas suaves; dentro, lago con isla; al este, la meseta del campus; colinas con aerogeneradores y antenas
  gp(T, c, track) {
    const G = (d, s) => Math.exp(-(d * d) / (2 * s * s)), wavy = (x, z) => 0.5 + 0.5 * fbm(x / 900 + 5, z / 900, 4, 9), [tx, tz, ts, th] = PARK.turbines, [dx, dz, ds, dh] = PARK.dishes;
    const poly = []; for (let i = 0; i < T.N; i += 25) poly.push([T.x[i], T.z[i]]); const pip = (x, z) => { let q = 0; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) q ^= 1; } return q; };
    const macro = (x, z) => { const r = Math.hypot(x - c[0], (z - c[1]) * 1.1), up = 170 * sstep(1500, 6500, r) + 330 * sstep(6500, 11500, r); return 6 + (46 + up) * Math.pow(wavy(x, z), 1.35) * sstep(500, 1700, r) + up * 0.35 * ridged(x / 2300, z / 2300, 4, 7) + th * G(Math.hypot(x - tx, (z - tz) * 1.35), ts * 0.62) + dh * G(Math.hypot(x - dx, z - dz), ds * 0.75) + 34 * G(Math.hypot(x - 500, z + 900), 420); };
    return {
      far: { n: 520, cell: 44, make(n, cell, X, Z, up, E, log) {
        const N = n * n, h = new Float32Array(N), K = new Float32Array(N), fixed = new Uint8Array(N); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = X(i), z = Z(j), k = j * n + i; h[k] = macro(x, z) + 9 * fbm(x / 420, z / 420, 4, 31); K[k] = 0.6 + 0.6 * (0.5 + 0.5 * fbm(x / 900, z / 900, 3, 40)); }
        log('lejos: base'); const t = new Float32Array(N); E.fluvial(h, n, cell, { it: 9, K: 0.3, m: 0.42, fixed, mask: K, talus: 0.6 }); E.smooth(h, n, 0.8, 6); const A = E.fluvial(h, n, cell, { it: 1, K: 0.05, m: 0.42, fixed, mask: K, talus: 0.6 }); return { h, area: A, talus: t, ice: new Float32Array(N) };
      } },
      near: { n: 1024, cell: 5, make(n, cell, X, Z, up, E, log) {
        const N = n * n, h = new Float32Array(N), K = new Float32Array(N), fixed = new Uint8Array(N), dT = new Float32Array(N), keep = new Float32Array(N);
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
          const x = X(i), z = Z(j), k = j * n + i, t = track(x, z); dT[k] = t.d; const inside = pip(x, z), bay = sstep(1560, 1400, x) * sstep(700, 800, x) * sstep(-60, 130, z) * sstep(580, 520, z), dn = t.d + 70 * fbm(x / 300, z / 300, 3, 55) * sstep(40, 180, t.d);
          const F = up.at(x, z), roll = 4.5 * fbm(x / 230, z / 230, 4, 21) + 1.0 * fbm(x / 60, z / 60, 3, 22); let y = lerp(t.y - 1 + roll * sstep(15, 170, t.d), F + roll + 5 * fbm(x / 140, z / 140, 3, 33) * sstep(20, 90, F), sstep(60, lerp(560, 2600, inside), dn));
          // lomas de afición: arrancan detrás de las vallas por fuera; al norte, tras las gradas, más suaves
          const cam = PARK.flat(x, z), hill = 30 * sstep(38, 300, dn) * (0.25 + 1.0 * (0.5 + 0.5 * fbm(x / 270, z / 270, 3, 57))) * sstep(1300, 480, dn) * lerp(1, 0.5, sstep(60, -120, z)); y += (1 - inside) * (1 - Math.max(cam, bay * 0.8)) * hill; y = lerp(y, 5.5, cam * sstep(28, 80, t.d));
          // lago: orilla tendida, fondo a 5 m, isla que asoma
          const d = PARK.shore(x, z) + 3 * noise2(x / 34, z / 34, 61); if (d < 140 && t.d > 20) { const y00 = y; const q = d < 0 ? Math.max(-5, d * 0.16) : 0.5 * sstep(0, 5, d) + Math.max(0, d - 3) * 0.07 + 0.0009 * d * d, isle = Math.hypot(x - PARK.isle[0], z - PARK.isle[1]) < PARK.isle[2] + 4; const g = PARK.level + (isle ? Math.min(2.2, q * 2.2) : q); y = isle || d < 0 ? g : Math.min(y, lerp(g, y, sstep(25, 140, d))); keep[k] = sstep(150, 90, d); if (d > 0 && y < PARK.level + 0.6) y = PARK.level + 0.6 * sstep(0, 5, d); y = lerp(y00, y, sstep(20, 58, t.d)); }
          else y = Math.max(y, PARK.level + 2.4);
          h[k] = y; keep[k] = Math.max(keep[k], cam); K[k] = (0.3 + 0.7 * sstep(60, 400, t.d)) * (0.7 + 0.6 * (0.5 + 0.5 * fbm(x / 180, z / 180, 3, 41)));
        }
        log('cerca: base'); const t = new Float32Array(N), h0 = h.slice(); E.fluvial(h, n, cell, { it: 4, K: 0.05, m: 0.42, fixed, mask: K, talus: 0.7 }); E.smooth(h, n, 0.6, 2);
        for (let k = 0; k < N; k++) { const w = Math.max(sstep(130, 40, dT[k]), keep[k]); h[k] = lerp(h[k], h0[k], w); if (keep[k] < 0.01) h[k] = Math.max(h[k], PARK.level + 2.2); }
        const A = E.area(...(() => { const r = E.flood(h, n, fixed); return [r.rec, r.order, cell]; })()); return { h, area: A, talus: t, ice: new Float32Array(N) };
      } },
    };
  },
  // Duna Brava: cordones de dunas paralelos a la orilla, con hoyas de viento y valles de hierba; detrás, llanura baja
  duna(T, c, track) {
    // cordones: crestas alargadas a lo largo de la orilla, con la cara de sotavento más empinada; 0..1
    const cordon = (x, z, s, P) => { const u = s + 46 * fbm(x / 210, z / 210, 3, 91) + 12 * noise2(x / 60, z / 60, 92), f = u / P - Math.floor(u / P), id = Math.floor(u / P), w = f < 0.62 ? sstep(0, 0.62, f) : sstep(1, 0.62, f); return w * (0.45 + 0.75 * (0.5 + 0.5 * noise2(x / 150 + id * 7.3, z / 150, 93))); };
    const dunas = (x, z, s) => { const lejos = sstep(420, 900, s); return lerp(7.5 * cordon(x, z, s, 92) + 2.6 * cordon(z, x, s * 0.7 + x * 0.3, 41), 9 * Math.pow(1 - Math.abs(fbm(x / 165, z / 165, 3, 86)), 3), lejos) + 1.1 * fbm(x / 26, z / 26, 3, 94); };
    const macro = (x, z, s) => (s <= 0 ? DB.playa(s) : Math.min(DB.playa(s), 3 + dunas(x, z, s) * lerp(1.25, 0.55, sstep(500, 1700, s)) + 5 * (0.5 + 0.5 * fbm(x / 700, z / 700, 3, 95)) + 70 * sstep(2600, 9500, s) * (0.45 + 0.8 * (0.5 + 0.5 * fbm(x / 1900, z / 1900, 4, 96)))));
    const arena = (x, z, s, d) => { const hoya = sstep(0.24, 0.5, fbm(x / 120, z / 120, 3, 97) + 0.35 * noise2(x / 34, z / 34, 98)), es = DB.eses(x, z); return Math.max(sstep(96, 58, s + 16 * noise2(x / 30, z / 30, 99)), hoya * lerp(0.95, 0.5, sstep(400, 1500, s)), es * sstep(90, 40, d + 26 * noise2(x / 38, z / 38, 90)) * 0.95 * sstep(-0.3, 0.12, noise2(x / 58, z / 58, 89))); };
    return {
      far: { n: 520, cell: 44, make(n, cell, X, Z, up, E, log) {
        const N = n * n, h = new Float32Array(N), ice = new Float32Array(N); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = X(i), z = Z(j), k = j * n + i, s = DB.costa(x, z); h[k] = macro(x, z, s); ice[k] = arena(x, z, s, 1e3); }
        log('lejos: base'); return { h, area: null, talus: null, ice };
      } },
      near: { n: 1024, cell: 5, make(n, cell, X, Z, up, E, log) {
        const N = n * n, h = new Float32Array(N), ice = new Float32Array(N), t2 = new Float32Array(N), fixed = new Uint8Array(N), h0 = new Float32Array(N), cerca = new Float32Array(N);
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
          const x = X(i), z = Z(j), k = j * n + i, t = track(x, z), s = DB.costa(x, z), es = DB.eses(x, z), dn = t.d + 60 * fbm(x / 300, z / 300, 3, 55) * sstep(40, 180, t.d);
          let y; if (s <= 0) { y = DB.playa(s); fixed[k] = 1; } else {
            // hacia la playa y el faro, dunas bajas: se ven desde la horquilla
            const vista = sstep(-150, -250, x) * sstep(-720, -640, x) * sstep(660, 720, z), D = dunas(x, z, s) * (1 - 0.9 * vista), b = macro(x, z, s), a = t.y - 1.2 + D * sstep(14, 60, t.d) * lerp(0.62, 1.05, es) + es * 6 * sstep(15, 36, t.d) * (0.3 + 0.7 * sstep(-0.3, 0.4, noise2(x / 55, z / 55, 88)));
            y = Math.min(DB.playa(s), lerp(a, b, sstep(70, 620, dn)));
            const f = Math.hypot(x - DB.FARO[0], z - DB.FARO[1]); y = lerp(y, 7.5 + 0.7 * noise2(x / 14, z / 14, 87), sstep(60, 30, f) * sstep(0, 9, s));   // cabo del faro
          }
          h[k] = h0[k] = y; cerca[k] = t.d; ice[k] = arena(x, z, s, t.d) * (1 - 0.9 * sstep(48, 26, Math.hypot(x - DB.FARO[0], z - DB.FARO[1])));
        }
        log('cerca: base'); E.thermal(h, n, cell, 0.62, 10, fixed, t2);   // la arena no se sostiene por encima de unos 32°
        for (let k = 0; k < N; k++) h[k] = lerp(h[k], h0[k], sstep(40, 20, cerca[k])); return { h, area: null, talus: null, ice };
      } },
    };
  },
  // Punta Serena: lengua de caliza con acantilados, colina del pueblo sobre el puerto, cabos, cala y montes por el oeste
  coast(T, c, track) {
    const C = serena(T), G = (d, s) => Math.exp(-(d * d) / (2 * s * s));
    const macro = (x, z, s) => {
      if (s > 0) { const e = sstep(-1000, -2700, x), rd = ridged(x / 1500 + 2, z / 1500, 5, 7); return 34 + e * (260 + 620 * rd) * sstep(0, 1500, s) * (0.75 + 0.5 * (0.5 + 0.5 * fbm(x / 2600, z / 2600, 3, 15))) + 210 * G(Math.hypot((x + 2050) / 1.2, z - 160), 420) * sstep(0, 420, s) + 90 * G(Math.hypot(x + 1560, z - 60), 210); }
      let h = MAR - Math.min(41, 6 + -s * 0.05);
      for (const [a, b, R, H, k] of ISLAS) { const an = Math.atan2(z - b, x - a), d = Math.hypot((x - a) / k, z - b) / (R * (1 + 0.34 * fbm(Math.cos(an) * 1.4 + a, Math.sin(an) * 1.4 + b, 3, 21))); if (d < 1.3) h = Math.max(h, d < 1 ? MAR + H * (0.24 * sstep(1, 0.93, d) + 0.76 * Math.pow(1 - d, 0.8)) * (0.6 + 0.75 * ridged(x / 760, z / 760, 5, 23)) : MAR - (d - 1) * 130); }
      // costa de enfrente, al otro lado del golfo
      const g = z - 7600 + 1300 * fbm(x / 3800, 3.1, 4, 25) + 0.12 * x; if (g > -700) h = Math.max(h, g < 0 ? MAR + g * 0.05 : MAR + sstep(0, 260, g) * 50 + sstep(0, 2600, g) * (330 + 760 * ridged(x / 2300, z / 2300, 5, 27)));
      return h;
    };
    return {
      far: { n: 540, cell: 44, make(n, cell, X, Z, up, E, log) {
        const N = n * n, h = new Float32Array(N), K = new Float32Array(N), fixed = new Uint8Array(N); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = X(i), z = Z(j), k = j * n + i, s = C.sd(x, z); h[k] = macro(x, z, s); if (h[k] > 20) h[k] += 26 * fbm(x / 420, z / 420, 4, 31) * sstep(20, 90, h[k]); if (h[k] <= MAR + 0.5) fixed[k] = 1; K[k] = 0.7 + 0.7 * (0.5 + 0.5 * fbm(x / 900, z / 900, 3, 40)); }
        log('lejos: base'); const t = new Float32Array(N), h0 = h.slice(); E.fluvial(h, n, cell, { it: 22, K: 0.7, m: 0.42, fixed, mask: K, talus: 0.95 }); E.thermal(h, n, cell, 0.85, 4, fixed, t); const A = E.fluvial(h, n, cell, { it: 2, K: 0.1, m: 0.42, fixed, mask: K, talus: 1.0 });
        for (let k = 0; k < N; k++) if (fixed[k]) h[k] = h0[k]; E.strata(h, n, cell, X, Z, { P: [120], rough: 60, scale: 420, s0: 0.5, s1: 0.85 }, NZ); return { h, area: A, talus: t, ice: new Float32Array(N) };
      } },
      near: { n: 1024, cell: 5, make(n, cell, X, Z, up, E, log) {
        const N = n * n, h = new Float32Array(N), K = new Float32Array(N), fixed = new Uint8Array(N), dT = new Float32Array(N), S = new Float32Array(N), PL = new Float32Array(N), keep = new Float32Array(N);
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
          const x = X(i), z = Z(j), k = j * n + i, t = track(x, z), s = S[k] = C.sd(x, z), p = PL[k] = playa(x, z); dT[k] = t.d; let y;
          if (s <= 0) { y = Math.max(C.fondo(x, z, s), C.farallon(x, z)); if (Math.hypot(x - c[0], z - c[1]) > 1700) y = Math.max(y, lerp(-60, up.at(x, z), sstep(1700, 2500, Math.hypot(x - c[0], z - c[1])))); fixed[k] = 1; }
          else {
            const dn = t.d + 90 * fbm(x / 300, z / 300, 3, 55) * sstep(40, 180, t.d), F = up.at(x, z), roll = 7 * fbm(x / 230, z / 230, 4, 21) + 1.7 * fbm(x / 52, z / 52, 3, 22);
            y = lerp(t.y - 1 + roll * sstep(15, 160, t.d), Math.max(F, 30) + roll, sstep(-1000, -1700, x) * sstep(120, 700, dn));
            // colina del pueblo, cabo sobre el túnel, loma del templo, cabo del faro y lomas del interior
            const pu = Math.exp(-(((x - PUEBLO[0]) / 165) ** 2) - (((z - PUEBLO[1]) / 185) ** 2)); y = lerp(y, PICO + roll * 0.7, pu * 0.97); keep[k] = pu * 0.8;
            y += 26 * G(Math.hypot(x - CABO[0], z - CABO[1]), 60) + TEMPLO[2] * Math.pow(G(Math.hypot((x - TEMPLO[0]) * 0.8, z - TEMPLO[1]), 88), 0.8) * sstep(20, 120, t.d) + 9 * G(Math.hypot(x - FARO[0], z - FARO[1]), 70) + 16 * G(Math.hypot(x + 330, (z - 640) * 1.2), 70) * sstep(20, 90, t.d) + 14 * G(Math.hypot(x - 640, z - 190), 90) * sstep(20, 100, t.d);
            // bancales del olivar: rellanos de 3 m
            const te = sstep(60, 110, t.d) * sstep(0.3, 0.7, 0.5 + 0.9 * noise2(x / 210, z / 210, 44)) * (x > -400 && x < 640 && z > 60 && z < 780 ? 1 : 0) * (1 - pu), q = y / 3, f = Math.floor(q); y = lerp(y, 3 * (f + sstep(0.55, 0.95, q - f)), te * 0.85);
            // orilla: cortado de caliza o arena
            const cl = MAR + 0.4 + Math.max(0, y - MAR - 0.4) * Math.pow(sstep(-1, 13, s), 0.7), w = 44 + 8 * noise2(x / 60, z / 60, 45), be = Math.min(y, MAR - 0.15 + 0.05 * Math.min(s, w) + 0.42 * Math.max(0, s - w)); y = lerp(cl, be, sstep(0.25, 0.75, p)); if (p > 0.1) keep[k] = Math.max(keep[k], sstep(0.1, 0.5, p) * sstep(130, 60, s)); if (s < 12) keep[k] = 1;
          }
          h[k] = y; K[k] = (0.3 + 0.7 * sstep(60, 400, t.d)) * (0.7 + 0.6 * (0.5 + 0.5 * fbm(x / 180, z / 180, 3, 41)));
        }
        log('cerca: base'); const t = new Float32Array(N), h0 = h.slice(); E.fluvial(h, n, cell, { it: 7, K: 0.085, m: 0.42, fixed, mask: K, talus: 1.1 }); E.thermal(h, n, cell, 0.9, 3, fixed, t);
        for (let k = 0; k < N; k++) { const w = Math.max(sstep(130, 40, dT[k]), keep[k], fixed[k]); h[k] = lerp(h[k], h0[k], w); if (S[k] > 0) h[k] = Math.max(h[k], MAR + Math.min(0.3 + S[k] * 0.03, 3)); }
        E.strata(h, n, cell, X, Z, { P: [17, 6], rough: 8, scale: 90, s0: 0.62, s1: 1.0, mask: K.map((_, k) => (S[k] > 12 ? sstep(50, 140, dT[k]) * (1 - keep[k]) : 0)) }, NZ);
        const A = E.area(...(() => { const r = E.flood(h, n, fixed); return [r.rec, r.order, cell]; })());
        // la máscara de «hielo» es aquí la arena: playas y fondo claro de las calas
        const ice = new Float32Array(N); for (let k = 0; k < N; k++) ice[k] = sstep(0.3, 0.6, PL[k]) * sstep(64, 48, S[k]); return { h, area: A, talus: t, ice };
      } },
    };
  },
};
