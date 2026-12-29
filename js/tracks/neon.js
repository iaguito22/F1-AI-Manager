// Bahía Neón: ciudad asiática de noche, junto al mar. Trazado propio en ocho: paseo marítimo, barrio viejo y una
// autopista elevada que pasa por encima de la calle por la que se ha venido. El más lento y ratonero del juego.
import { NEON_IDEAL } from './neonIdeal.js';

// Polígono de vértices [x, z, radio], como los demás circuitos (track.js). El mar, al norte (−z) y al este.
const POLY = [
  [642, 0, 21], [668, 68, 20], [872, 72, 30],                              // 1-3: chicane del embarcadero y vuelta al puerto
  [866, 230, 17], [714, 224, 17], [718, 366, 17],                          // 4-6: mercado, en escuadra
  [1006, 330, 17], [598, 462, 18],                                        // 7: horquilla del templo; 8
  [590, 592, 17], [434, 588, 17], [430, 466, 18],                          // 9-11: callejones
  [-70, 460, 32], [-66, 700, 46],                                          // 12-13: plaza y subida a la autopista
  [250, 706, 60], [150, 372, 110],                                         // 14-15: viaducto (cruza sobre la recta 11-12)
  [-190, 318, 170], [-330, 196, 170],                                      // 16-17: a fondo cuesta abajo
  [-604, 160, 79], [-592, 0, 79],                                          // 18: última curva, larga
];
export const NEON = {
  id: 'neon', name: 'Bahía Neón', place: 'Ciudad junto al mar · de noche', neon: true, urban: true, night: true, poly: POLY, pitK: 0.72,
  ideal: NEON_IDEAL, nodeStep: 10, kerbLine: true,
  // paseo a 4 m sobre el mar, el barrio viejo algo más alto, la calle que pasa por debajo a 4 m y el tablero a 14
  yProf: [[0, 4], [900, 4], [1080, 5], [1440, 7], [1840, 6.4], [2170, 4], [2840, 4], [3240, 14], [3560, 14], [4130, 4.4], [4450, 4]],
  over: [2930, 4060],                                       // tramo elevado (s): por debajo hay calle
  sectors: [0, 1498, 2840],                                 // paseo y horquilla · callejones y plaza · viaducto y vuelta rápida
  narrow: [[945, 1385, 7.2], [1555, 2180, 7.2], [2870, 4140, 7.8]],   // calles del barrio (la horquilla, a todo lo ancho) y viaducto
  // muros pegados (metros desde el borde: izquierda, derecha)
  walls: [[765, 855, 2.4, 2.2], [955, 1010, 1.8, 1.8], [1095, 1150, 1.8, 1.8], [1240, 1285, 1.8, 1.8], [1372, 1400, 2, 2], [1545, 1690, 2, 2],
    [1772, 1820, 1.8, 1.8], [1900, 1965, 1.8, 1.8], [2050, 2085, 1.8, 1.8], [2180, 2540, 2.2, 2.2], [2900, 4120, 2.2, 2.2]],
  // escapatoria en las frenadas fuertes: la chicane, la horquilla, la plaza y la última
  runoff: [[1, 15], [2, 4], [3, 5], [4, 4], [7, 10], [8, 5], [9, 3], [12, 6]],
  inner: 5.2,                                               // muro de dentro en las curvas lentas (m desde el borde)
  bridge: 800,                                              // puente publicitario
  stands: [[-300, 560, 1, 14, true]],
};
