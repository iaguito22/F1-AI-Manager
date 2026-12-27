// Preferencias de cámara del jugador, leídas en vivo de window.f1CameraPrefs (las escribe la interfaz):
//   shake 0..2 (1)      vibración a bordo sobre la ya reducida
//   wide  0..20 (0)     grados que se abren los planos exteriores
//   hold  0.75..2 (1)   duración de los planos
const read = (k, a, b, def) => { const x = globalThis.f1CameraPrefs?.[k], n = x == null || x === '' ? NaN : +x; return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : def; };
export const camPrefs = {
  get shake() { return read('shake', 0, 2, 1); },
  get wide() { return read('wide', 0, 20, 0); },
  get hold() { return read('hold', .75, 2, 1); },
};
// ningún plano dura menos que esto, salvo por un accidente o la meta (s reales)
export const minShot = () => 2.6 * camPrefs.hold;
// Un gran angular se abre los grados pedidos. A un teleobjetivo, tal cual, 20° le dejarían el coche en un punto:
// se abre en proporción, hasta 2,2 veces.
export const widen = (fov, wide = camPrefs.wide) => Math.min(100, fov + wide * Math.min(1, fov * .06));
