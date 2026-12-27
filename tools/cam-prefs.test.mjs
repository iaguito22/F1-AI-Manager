// node --test tools/cam-prefs.test.mjs   (sin GPU)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { camPrefs, minShot, widen } from '../js/show/prefs.js';

test('Las preferencias de cámara se leen en vivo, con límites y valores por defecto', () => {
  delete globalThis.f1CameraPrefs;
  assert.deepEqual([camPrefs.shake, camPrefs.wide, camPrefs.hold], [1, 0, 1]);
  globalThis.f1CameraPrefs = { shake: 0, wide: 12, hold: 1.5 };
  assert.deepEqual([camPrefs.shake, camPrefs.wide, camPrefs.hold], [0, 12, 1.5]);
  globalThis.f1CameraPrefs.shake = 9; globalThis.f1CameraPrefs.wide = -4; globalThis.f1CameraPrefs.hold = .1;
  assert.deepEqual([camPrefs.shake, camPrefs.wide, camPrefs.hold], [2, 0, .75]);
  globalThis.f1CameraPrefs = { shake: 'x', wide: null, hold: undefined };
  assert.deepEqual([camPrefs.shake, camPrefs.wide, camPrefs.hold], [1, 0, 1]);
  delete globalThis.f1CameraPrefs;
});

test('La duración escala el mínimo de plano', () => {
  globalThis.f1CameraPrefs = { hold: 2 };
  const long = minShot(); delete globalThis.f1CameraPrefs;
  assert.equal(long, 2 * minShot());
});

test('Abrir el plano: sin cambio a 0, creciente, grados enteros en gran angular y legible en teleobjetivo', () => {
  for (const fov of [2.65, 6, 12, 35, 60, 78]) {
    assert.equal(widen(fov, 0), fov);
    let last = fov;
    for (let w = 1; w <= 20; w++) { const f = widen(fov, w); assert.ok(f > last || f === 100); last = f; }
    assert.ok(last <= 100 && last <= fov * 2.2 + 1e-9);
  }
  assert.equal(widen(35, 20), 55);
});
