import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../js/season/state.js';
import { quickReport } from '../js/season/quick.js';
import { loadSeason, saveSeason, dropSeason } from '../js/season/store.js';
import { MAX_LEVEL } from '../js/season/data.js';

const partida = () => G.newSeason({ team: 'tan', seed: 21, races: 6, laps: 12 });

test('la última mejora solo cubre la fiabilidad restante y después no se cobra', () => {
  const S = partida(), C = S.cars[S.team];
  C.rel = 0.9998;
  assert.ok(G.develop(S, 'fiab', false));
  G.processRace(S, quickReport(S));
  assert.equal(C.rel, 1);
  const saldo = S.money;
  for (const risky of [true, false]) {
    assert.equal(G.canDevelop(S, 'fiab', risky), false);
    assert.equal(G.develop(S, 'fiab', risky), false);
  }
  assert.equal(S.money, saldo);
  assert.equal(S.dev.length, 0);
});

test('la IA descarta la fiabilidad al máximo aunque no queden otras mejoras', () => {
  const S = partida(), C = S.cars.aur;
  for (const a of Object.keys(C.lv)) if (a !== 'fiab') C.lv[a] = MAX_LEVEL;
  C.rel = 0.99999;
  for (let i = 0; i < 2; i++) G.processRace(S, quickReport(S));
  assert.equal(C.lv.fiab, 1);
  assert.equal(C.rel, 1);
});

test('una partida antigua conserva el progreso y limita la fiabilidad al cargar', () => {
  const S = partida();
  S.cars.aur.rel = 1.002;
  S.cars.tan.rel = 1.001;
  saveSeason(S);
  const copia = loadSeason();
  dropSeason();
  assert.equal(copia.cars.aur.rel, 1);
  assert.equal(copia.cars.tan.rel, 1);
  assert.equal(copia.money, S.money);
  assert.equal(G.develop(copia, 'fiab', false), false);
});
