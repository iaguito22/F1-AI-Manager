// Decoraciones proyectadas sobre el perfil. Un color manda, el carbono cierra los bajos y el acento aparece en una sola idea por coche.
// Las curvas y diagonales van en metros sobre el perfil: z adelante, y arriba.
const c = (...points) => {
  let f; return z => (f ??= spline(points))(z);
};
// Hermite sobre puntos no uniformes, sin rebasar demasiado entre estaciones.
function spline(points) {
  return z => {
    let i = 1;
    while (i < points.length - 1 && z < points[i][0]) i++;
    const a = points[i - 1], b = points[i], p = points[i - 2] || a, q = points[i + 1] || b;
    const span = b[0] - a[0], t = Math.max(0, Math.min(1, (z - a[0]) / span)), t2 = t * t, t3 = t2 * t;
    const ma = (b[1] - p[1]) / (b[0] - p[0]) * span, mb = (q[1] - a[1]) / (q[0] - a[0]) * span;
    return (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * ma + (3 * t2 - 2 * t3) * b[1] + (t3 - t2) * mb;
  };
}
const shift = (f, k) => z => f(z) + k;
const CARBON = '#14161a', WHITE = '#f3f4f5', INK = '#101318';
// rugosidad, metal, barniz, trama
const GLOSS = [0.24, 0.12, 0.85, 0], SATIN = [0.44, 0.2, 0.26, 0];

export const SCHEMES = {
  // Azul noche con una lanza roja que nace en el morro y se abre hacia la zaga.
  aur: {
    a: '#101d32', b: '#c21c34', c: '#c6ab7a', finish: SATIN, flaps: ['#101d32', '#c21c34'],
    wing: '#101d32', plate: '#101d32', fin: '#101d32', number: WHITE, noseInk: WHITE, podInk: WHITE, coverInk: WHITE,
    type: { face: 'bold', slant: 0.16 }, slant: 0.16, small: ['KAIROS', 'GRIDLINE', 'APEX OIL'],
    paint(k) {
      const top = c([2.9, 0.2], [1.8, 0.3], [0.9, 0.31], [0.2, 0.3], [-0.6, 0.36], [-1.3, 0.55], [-2.3, 0.6]);
      const low = c([2.9, 0.18], [1.8, 0.265], [0.9, 0.245], [0.2, 0.21], [-0.6, 0.2], [-1.3, 0.26], [-2.3, 0.3]);
      k.ribbon(low, top, this.b); k.below(low, CARBON); k.pin(shift(top, 0.014), 0.007, this.c);
    },
  },
  // Marino con lamas celestes sobre la zaga y filete blanco.
  oxf: {
    a: '#0b1f47', b: '#2f9fd6', c: '#dfe6ec', finish: GLOSS, flaps: ['#0b1f47', '#2f9fd6'],
    wing: '#2f9fd6', plate: '#0b1f47', fin: '#2f9fd6', number: WHITE, noseInk: WHITE, podInk: WHITE, coverInk: WHITE,
    type: { face: 'bold', track: 0.03 }, slant: 0.1, small: ['NEURAL', 'KAIROS', 'SYNAPSE'], tailInk: WHITE,
    paint(k) {
      k.slats(-0.95, -1.5, -0.5, 6, this.b);
      const low = c([2.9, 0.18], [1.8, 0.26], [0.8, 0.23], [0, 0.22], [-0.8, 0.18], [-2.3, 0.2]);
      k.below(low, '#070d1b'); k.pin(low, 0.006, this.c);
    },
  },
  // Blanco sobre negro con un solo tajo rojo.
  stl: {
    a: '#d2d3d1', b: '#a12b35', c: '#a12b35', finish: SATIN, flaps: ['#d2d3d1', '#a12b35'],
    wing: CARBON, plate: CARBON, fin: CARBON, number: INK, finInk: WHITE, noseInk: INK, sideInk: WHITE, podInk: INK, coverInk: INK, tailInk: null,
    type: { face: 'bold', track: -0.01 }, slant: 0, small: ['TORQUE', 'GRIDLINE', 'GRADIENT'],
    paint(k) {
      k.aft(-0.5, 0.85, CARBON); k.slash(-0.36, -0.5, 0.85, this.b);
      k.below(c([2.9, 0.23], [1.8, 0.4], [1.0, 0.45], [0.8, 0.33], [0, 0.25], [-0.8, 0.2], [-2.3, 0.2]), CARBON);
    },
  },
  // Marfil sobre marino con doble filete dorado. Reparto clásico, sin diagonales.
  lib: {
    a: '#dbd5c6', b: '#0d1b36', c: '#aa8753', finish: GLOSS, flaps: ['#dbd5c6', '#0d1b36'],
    wing: '#0d1b36', plate: '#0d1b36', fin: '#0d1b36', number: '#0d1b36', finInk: '#d8b765', wingInk: '#dbd5c6', noseInk: '#0d1b36', sideInk: '#dbd5c6', podInk: '#0d1b36', coverInk: '#0d1b36', tailInk: '#dbd5c6',
    type: { face: 'serif', track: 0.12, h: 86 }, slant: 0, small: ['KAIROS', 'APEX OIL', 'GRIDLINE'],
    paint(k) {
      const line = c([2.9, 0.24], [1.8, 0.42], [1.0, 0.46], [0.75, 0.33], [0, 0.28], [-0.5, 0.36], [-1.1, 0.62], [-2.3, 0.7]);
      k.below(line, this.b); k.pin(shift(line, 0.012), 0.011, this.c); k.pin(shift(line, 0.032), 0.004, this.c);
    },
  },
};

export function paintScheme(k, d, part) {
  k.base(d.a);
  SCHEMES[d.id].paint(k, part);
}
