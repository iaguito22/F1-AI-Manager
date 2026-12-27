// Las 11 decoraciones. Un color manda, el carbono cierra los bajos y el acento aparece en una sola idea por coche.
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
const GLOSS = [0.24, 0.12, 0.85, 0], METALLIC = [0.27, 0.5, 0.8, 0], SATIN = [0.44, 0.2, 0.26, 0], MATTE = [0.58, 0.12, 0.08, 0];

export const SCHEMES = {
  // Azul noche con una lanza roja que nace en el morro y se abre hacia la zaga.
  aur: {
    a: '#0d1a45', b: '#cf1230', c: '#e2a92c', finish: SATIN, flaps: ['#0d1a45', '#cf1230'],
    wing: '#0d1a45', plate: '#0d1a45', fin: '#0d1a45', number: WHITE, noseInk: WHITE, podInk: WHITE, coverInk: WHITE,
    type: { face: 'bold', slant: 0.16 }, slant: 0.16, small: ['KAIROS', 'GRIDLINE', 'APEX OIL'],
    paint(k) {
      const top = c([2.9, 0.2], [1.8, 0.3], [0.9, 0.31], [0.2, 0.3], [-0.6, 0.36], [-1.3, 0.55], [-2.3, 0.6]);
      const low = c([2.9, 0.18], [1.8, 0.265], [0.9, 0.245], [0.2, 0.21], [-0.6, 0.2], [-1.3, 0.26], [-2.3, 0.3]);
      k.ribbon(low, top, this.b); k.below(low, CARBON); k.pin(shift(top, 0.014), 0.007, this.c);
    },
  },
  // Rojo profundo casi entero, corte negro en los bajos y dos filetes cortos.
  ros: {
    a: '#ad0812', b: '#ad0812', c: '#f0c414', finish: GLOSS, flaps: ['#ad0812', CARBON],
    wing: '#ad0812', plate: '#ad0812', fin: '#ad0812', number: WHITE, noseInk: WHITE, podInk: WHITE, coverInk: WHITE,
    type: { face: 'serif', track: 0.02 }, slant: 0, small: ['SYNAPSE', 'TORQUE', 'KAIROS'],
    paint(k) {
      const low = c([2.9, 0.19], [1.8, 0.27], [0.8, 0.22], [0, 0.24], [-0.7, 0.24], [-1.3, 0.36], [-2.3, 0.45]);
      k.slash(-1.13, -1.155, 0.55, WHITE); k.slash(-1.185, -1.235, 0.55, this.c);
      k.below(low, CARBON); k.pin(low, 0.007, WHITE);
    },
  },
  // Plata que se disuelve en negro por lamas, con un único filete turquesa.
  ste: {
    a: '#a3abb2', b: '#00a896', c: '#00a896', finish: METALLIC, flaps: ['#a3abb2', CARBON],
    wing: CARBON, plate: CARBON, fin: CARBON, number: WHITE, noseInk: INK, sideInk: INK, podInk: INK, coverInk: INK, tailInk: null,
    type: { face: 'light', track: 0.14, h: 92 }, slant: 0, small: ['HELIX', 'NEURAL', 'SYNAPSE'],
    paint(k) {
      k.slats(-0.55, -1.12, 0.6, 7, CARBON);
      const low = c([2.9, 0.2], [1.8, 0.28], [0.8, 0.26], [0, 0.25], [-0.8, 0.2], [-2.3, 0.2]);
      k.below(low, CARBON); k.pin(low, 0.01, this.b);
    },
  },
  // Papaya delante, antracita detrás, con un corte limpio inclinado.
  tan: {
    a: '#ee6204', b: '#ee6204', c: '#39b4e6', finish: SATIN, flaps: ['#ee6204', '#1b1f27'],
    wing: '#1b1f27', plate: '#ee6204', fin: '#1b1f27', number: INK, finInk: '#ee6204', noseInk: INK, podInk: INK, coverInk: INK, tailInk: WHITE, wingInk: '#ee6204',
    type: { face: 'sans', slant: 0.12 }, slant: 0.12, small: ['GRADIENT', 'APEX OIL', 'NEURAL'],
    paint(k) {
      k.aft(-0.12, 0.95, '#1b1f27'); k.slash(-0.085, -0.1, 0.95, this.c);
      k.below(c([2.9, 0.17], [1.8, 0.25], [0.8, 0.27], [0.1, 0.24], [-0.6, 0.17], [-2.3, 0.1]), '#1b1f27');
    },
  },
  // Verde de competición metalizado con una línea lima que recorre todo el coche.
  eme: {
    a: '#04402f', b: '#04402f', c: '#b5cf1f', finish: METALLIC, flaps: ['#04402f', '#04402f'],
    wing: '#04402f', plate: '#04402f', fin: '#04402f', number: WHITE, noseInk: WHITE, podInk: WHITE, coverInk: WHITE,
    type: { face: 'serif', track: 0.08, h: 90 }, slant: 0, small: ['TORQUE', 'KAIROS', 'GRIDLINE'],
    paint(k) {
      const flow = c([2.9, 0.21], [1.8, 0.33], [0.8, 0.29], [0.1, 0.27], [-0.6, 0.29], [-1.2, 0.46], [-2.3, 0.52]);
      k.below(shift(flow, -0.035), '#0c1613'); k.pin(flow, 0.013, this.c);
    },
  },
  // Azul francés, marino en los bajos y el rosa reservado a dos trazos y la punta.
  ble: {
    a: '#0a52bd', b: '#f07fb2', c: '#f07fb2', finish: GLOSS, flaps: ['#0a52bd', '#0a1734'],
    wing: '#0a1734', plate: '#0a1734', fin: '#0a1734', number: WHITE, noseInk: WHITE, podInk: WHITE, coverInk: WHITE,
    type: { face: 'sans', track: 0.05 }, slant: 0, small: ['GRADIENT', 'HELIX', 'TORQUE'],
    paint(k) {
      k.aft(-0.72, 0.72, '#0a1734'); k.slash(-0.6, -0.635, 0.72, this.b); k.slash(-0.665, -0.69, 0.72, this.b);
      k.below(c([2.9, 0.19], [1.8, 0.3], [0.8, 0.25], [0, 0.23], [-0.8, 0.22], [-2.3, 0.3]), '#0a1734');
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
    a: '#dfe1e3', b: '#c80f24', c: '#c80f24', finish: SATIN, flaps: ['#dfe1e3', '#c80f24'],
    wing: CARBON, plate: CARBON, fin: CARBON, number: INK, finInk: WHITE, noseInk: INK, sideInk: WHITE, podInk: INK, coverInk: INK, tailInk: null,
    type: { face: 'bold', track: -0.01 }, slant: 0, small: ['TORQUE', 'GRIDLINE', 'GRADIENT'],
    paint(k) {
      k.aft(-0.5, 0.85, CARBON); k.slash(-0.36, -0.5, 0.85, this.b);
      k.below(c([2.9, 0.23], [1.8, 0.4], [1.0, 0.45], [0.8, 0.33], [0, 0.25], [-0.8, 0.2], [-2.3, 0.2]), CARBON);
    },
  },
  // Cobalto satinado con una franja blanca continua del morro a la aleta.
  nov: {
    a: '#2444b8', b: '#e9ecf0', c: '#e9ecf0', finish: SATIN, flaps: ['#2444b8', '#e9ecf0'],
    wing: '#e9ecf0', plate: '#2444b8', fin: '#e9ecf0', number: INK, wingInk: '#2444b8', finInk: '#1a3390', noseInk: '#1a3390', sideInk: WHITE, podInk: WHITE, coverInk: '#1a3390',
    type: { face: 'light', track: 0.2, h: 88 }, slant: 0, small: ['SYNAPSE', 'HELIX', 'APEX OIL'],
    paint(k, part) {
      if (part === 'nose') k.above(c([2.9, 0.23], [2.3, 0.4], [1.8, 0.51], [1.32, 0.605], [0.7, 0.665], [0, 0.69], [-0.5, 0.75]), this.b);
      if (part === 'engine') k.above(c([0, 0.74], [-0.6, 0.72], [-1.2, 0.63], [-2.3, 0.42]), this.b);
      k.below(c([2.9, 0.18], [1.8, 0.25], [0.8, 0.22], [0, 0.22], [-0.8, 0.2], [-2.3, 0.24]), '#0a1230');
    },
  },
  // Negro mate y tres filamentos verdes que se separan hacia atrás.
  kin: {
    a: '#121417', b: '#2fd146', c: '#2fd146', finish: MATTE, flaps: ['#121417', '#121417'],
    wing: '#121417', plate: '#121417', fin: '#121417', number: '#2fd146', wingInk: '#2fd146', noseInk: WHITE, podInk: WHITE, coverInk: WHITE,
    type: { face: 'sans', track: 0.1, h: 94 }, slant: 0.1, small: ['NEURAL', 'SYNAPSE', 'HELIX'],
    paint(k) {
      const f = c([2.9, 0.2], [1.8, 0.29], [0.8, 0.25], [0.1, 0.24], [-0.6, 0.27], [-1.2, 0.42], [-2.3, 0.5]);
      const open = c([2.9, 0], [0.8, 0.012], [0, 0.028], [-1.2, 0.07], [-2.3, 0.09]);
      k.below(z => f(z) - open(z) - 0.012, '#08090b');
      for (const [j, w] of [[1, 0.006], [0, 0.012], [-1, 0.006]]) k.pin(z => f(z) + j * open(z), w, this.b);
    },
  },
  // Marfil sobre marino con doble filete dorado. Reparto clásico, sin diagonales.
  lib: {
    a: '#e4dfd2', b: '#0d1b36', c: '#b28b35', finish: GLOSS, flaps: ['#e4dfd2', '#0d1b36'],
    wing: '#0d1b36', plate: '#0d1b36', fin: '#0d1b36', number: '#0d1b36', finInk: '#d8b765', wingInk: '#e4dfd2', noseInk: '#0d1b36', sideInk: '#e4dfd2', podInk: '#0d1b36', coverInk: '#0d1b36', tailInk: '#e4dfd2',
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
