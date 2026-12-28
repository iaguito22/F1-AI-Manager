import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// rubber.js importa three por nombre (mapa de importación del navegador): aquí solo interesa la lógica del plano.
const src = fs.readFileSync(new URL('../js/car/rubber.js', import.meta.url), 'utf8');
const { markFlats } = await import('data:text/javascript,' + encodeURIComponent(src.slice(src.indexOf('export function markFlats'))));
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

test('El plano se marca donde toca el suelo y crece en el mismo sitio', () => {
  const s = [0, 0, 0, 0];
  markFlats(s, 0.02, 1, true); markFlats(s, 0.05, 1.1, true);
  near(s[0], 1); near(s[1], 0.05); near(s[3], 0);
});
test('Otro bloqueo lejos marca un segundo plano, también al cruzar la vuelta', () => {
  const s = [0, 0, 0, 0];
  markFlats(s, 0.02, 0.05, true); markFlats(s, 0.03, Math.PI * 2 - 0.05, true);
  near(s[1], 0.03); near(s[3], 0);
  markFlats(s, 0.05, 3, true);
  near(s[2], 3); near(s[3], 0.02);
  markFlats(s, 0.06, 2 - Math.PI * 2 * 1 + Math.PI, true);
  near(s[1] + s[3], 0.06);
});
test('Al rebobinar encoge sin moverse y con gomas nuevas desaparece', () => {
  const s = [1, 0.04, 3, 0.02];
  markFlats(s, 0.03, 5, false);
  near(s[0], 1); near(s[1], 0.02); near(s[3], 0.01);
  markFlats(s, 0, 5, false);
  assert.deepEqual(s, [0, 0, 0, 0]);
});
