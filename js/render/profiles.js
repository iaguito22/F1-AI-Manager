// Luz y color de cada circuito. El cielo es una foto HDR (assets/sky, CC0) de la que también sale el entorno (IBL), el color
// de la bruma y la proporción entre sol y cielo; aquí solo se decide desde dónde pega el sol y el carácter de la imagen.
//  sky      cielo despejado del circuito (assets/sky/<sky>.webp + .json)     k     brillo general de esa foto
//  az, el   sol: rumbo (como setFromSphericalCoords) y altura, en grados     sun   intensidad del sol sobre la medida en la foto
//  tint     filtro sobre el sol medido y, en air, sobre el cielo y la bruma   soft  penumbra de las sombras en téxeles      clouds sombras de nubes 0..1
//  veil     1 = el sol se ve a través de nube fina, sin disco
//  haze     bruma baja (1/m), alto de la bruma (m) y densidad del aire (1/m)
//  shaft    polvo y humedad cerca del suelo (1/m): lo que se ve en los haces de sol entre árboles, tejados y túneles
//  mist     niebla baja a jirones: densidad (1/m) y, en mistH, espesor (m); con lluvia la hay en todos
//  fog      color de la bruma mirando al sol y de espaldas (si no, el del horizonte de la foto)
//  azul     tinte del cielo visible (no de la luz que da), para un cielo más hondo que el de la foto
//  heat     calor sobre el asfalto con sol, 0..1: aire que tiembla en los planos de teleobjetivo y espejismo al fondo de las rectas
//  ground   color medio del suelo: es lo que rebota desde abajo
//  grade    ev, contraste, saturación, temperatura (+ cálido), tinte de sombras y de luces, bloom, viñeta
export const PROFILES = {
  gp: { sky: 'cumulos', k: 0.85, az: 215, el: 47.9, sun: 1.0, soft: 1.1, clouds: 0.4, haze: [2.2e-5, 260, 3.2e-5], shaft: 1.5e-4, heat: 0.7, ground: [0.14, 0.14, 0.12],
    grade: { ev: 0.5, contrast: 1.06, sat: 1.1, temp: 0.02, shadows: [0.99, 1.0, 1.03], lights: [1.02, 1.0, 0.98], bloom: 0.05, vig: 0.16 } },
  urban: { sky: 'cumulos', k: 0.95, az: 128, el: 36, sun: 1.15, soft: 1.1, clouds: 0.35, haze: [5e-5, 160, 4.0e-5], shaft: 3e-4, heat: 0.8, ground: [0.2, 0.19, 0.18],
    grade: { ev: 0.5, contrast: 1.06, sat: 1.08, temp: 0.03, shadows: [0.97, 1.0, 1.05], lights: [1.03, 1.0, 0.96], bloom: 0.05, vig: 0.16 } },
  coast: { sky: 'mediodia', k: 0.8, az: -25, el: 60, sun: 1.0, soft: 1.0, clouds: 0, haze: [1.2e-5, 200, 1.9e-5], shaft: 1.0e-4, heat: 1, ground: [0.16, 0.17, 0.13],
    fog: [[0.62, 0.76, 0.94], [0.2, 0.33, 0.54]], azul: [0.62, 0.9, 1.22],
    grade: { ev: 0.56, contrast: 1.13, sat: 1.18, temp: 0.0, shadows: [0.95, 1.0, 1.07], lights: [1.03, 1.0, 0.96], bloom: 0.05, vig: 0.15 } },
  mount: { sky: 'atardecer', k: 2.0, az: 225, el: 9, sun: 1.55, tint: [1.04, 0.86, 0.92], air: [1.04, 0.95, 1.03], soft: 1.5, clouds: 0, haze: [7e-5, 200, 3.6e-5], shaft: 4e-4, mist: 0.0008, mistH: 6, ground: [0.13, 0.125, 0.1],
    grade: { ev: 0.5, contrast: 1.12, sat: 1.1, temp: 0.03, shadows: [0.98, 1.0, 1.04], lights: [1.04, 1.0, 0.95], bloom: 0.08, vig: 0.2 } },
  forest: { sky: 'cubierto', k: 0.74, az: 200, el: 34, sun: 1, sunE: [2.9, 2.35, 1.65], air: [0.97, 1.02, 1.03], veil: 1, soft: 2.6, clouds: 0, haze: [1.7e-4, 90, 5.5e-5], shaft: 1.6e-3, mist: 0.0105, mistH: 4.5, ground: [0.12, 0.11, 0.08],
    grade: { ev: 0.5, contrast: 1.14, sat: 1.1, temp: 0.015, shadows: [0.97, 1.0, 1.04], lights: [1.03, 1.0, 0.97], bloom: 0.07, vig: 0.2 } },
  duna: { sky: 'cumulos', k: 1.0, az: 62, el: 21, sun: 1.3, tint: [1.05, 0.97, 0.84], air: [0.98, 1.0, 1.0], soft: 1.3, clouds: 0.2, haze: [7e-5, 80, 4.0e-5], shaft: 3.5e-4, mist: 0.0046, mistH: 3.4, ground: [0.2, 0.18, 0.13],
    grade: { ev: 0.66, contrast: 1.13, sat: 1.12, temp: 0.0, shadows: [0.97, 1.0, 1.05], lights: [1.03, 1.0, 0.96], bloom: 0.06, vig: 0.16 } },
  night: { sky: 'noche', night: true, k: 0.022, az: 150, el: 64, sun: 1, sunE: [3.1, 3.2, 3.35], soft: 2.0, clouds: 0, haze: [6e-5, 70, 1.5e-5], ground: [0.16, 0.14, 0.11],
    fog: [[0.062, 0.043, 0.03], [0.015, 0.018, 0.027]],
    grade: { ev: 0.5, contrast: 1.1, sat: 1.1, temp: -0.01, shadows: [0.96, 0.99, 1.06], lights: [1.01, 1.0, 1.0], bloom: 0.11, vig: 0.24 } },
  neon: { sky: 'noche', night: true, k: 0.02, az: 150, el: 64, sun: 1, sunE: [2.7, 2.95, 3.3], soft: 2.0, clouds: 0, haze: [1.1e-4, 110, 2.4e-5], ground: [0.12, 0.12, 0.13],
    fog: [[0.05, 0.034, 0.058], [0.018, 0.024, 0.044]],
    grade: { ev: 0.5, contrast: 1.12, sat: 1.18, temp: -0.02, shadows: [0.95, 0.98, 1.09], lights: [1.03, 0.99, 1.0], bloom: 0.13, vig: 0.24 } },
};
export const RAIN_SKY = 'lluvia';

PROFILES.cascade = {
  // Sol lateral sobre el puerto. El cielo aporta el azul en la sombra.
  sky: 'altocumulos', az: 205, el: 40, k: 0.51, sun: 1, sunE: [5.58, 5.25, 4.84],
  air: [0.92, 1.02, 1.1], soft: 0.85, clouds: 0.08, heat: 0,
  ground: [0.079, 0.098, 0.075], haze: [0.000073, 95, 0.000048],
  shaft: 0.0018, canopyLight: true, mist: 0.00036, mistH: 2.8,
  grade: { ev: 0.38, contrast: 1.21, sat: 1.035, temp: 0.002,
    shadows: [0.966, 1.0, 1.04], lights: [1.01, 1.0, 1.0], bloom: 0.06, vig: 0.19 },
};
