import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../js/track.js';

const duna = buildTrack('duna');

for (const [n, d] of [[3, 0], [12, -6.7]]) {
  test('Duna Brava T' + n + ' mantiene la cota y cambia el peralte de forma progresiva', () => {
    const { sIn, sOut } = duna.corners[n - 1];
    const alturas = [];
    let cambio = 0;
    for (let s = sIn - 130; s <= sOut + 140; s++) {
      alturas.push(duna.pos(s, d)[1]);
      cambio = Math.max(cambio, Math.abs(duna.tilt(s + 1, d) - duna.tilt(s, d)));
    }
    assert.ok(Math.max(...alturas) - Math.min(...alturas) < 0.1);
    assert.ok(cambio * 180 / Math.PI < 0.2);
    assert.ok(Math.abs(duna.tilt((sIn + sOut) / 2, d)) * 180 / Math.PI > 13);
  });
}
