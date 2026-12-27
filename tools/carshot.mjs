// Captura en el estudio con el mismo turno de GPU que tools/shot.mjs.
// node tools/carshot.mjs d=0,3 view=hero,back,cockpit compound=M out=shots/estudio
// d=teams elige un piloto por equipo. Cualquier otro parámetro se pasa al visor.
import fs from 'node:fs';
import path from 'node:path';
import { acquireGPU, releaseGPU, serve, launch } from './lib/gpu.mjs';
import { TEAMS, DRIVERS } from '../js/teams.js';

const args = Object.fromEntries(process.argv.slice(2).map(s => {
  const pos = s.indexOf('=');
  return pos < 0 ? [s, '1'] : [s.slice(0, pos), s.slice(pos + 1)];
}));
const { d = '0', view = 'hero', out = 'shots/estudio', size = '1440x810', hud = '0', ...options } = args;
const drivers = d === 'teams' ? TEAMS.map(t => DRIVERS.findIndex(d => d.team === t.id)) : d.split(',').map(Number);
const [width, height] = size.split('x').map(Number);
fs.mkdirSync(out, { recursive: true });
await acquireGPU();
let server, browser;
try {
  server = await serve();
  browser = await launch();
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  page.on('pageerror', e => { errors.push(e.message); console.error(e); });
  page.on('console', m => { if (m.type() === 'error') { errors.push(m.text()); console.error(m.text()); } });
  await page.goto(server.url + 'tools/carview.html?d=' + drivers[0]);
  await page.waitForFunction(() => window.carview, null, { timeout: 30000 });
  for (const id of drivers) for (const angle of view.split(',')) {
    const stats = await page.evaluate(opts => window.carview.configure(opts), { ...options, d: id, view: angle, hud });
    const file = path.join(out, (+options.sc ? 'sc' : DRIVERS[id].team + '-' + id) + '-' + angle + '.png');
    await page.screenshot({ path: file });
    console.log(path.resolve(file), stats);
  }
  if (errors.length) process.exitCode = 1;
} finally {
  await browser?.close();
  server?.close();
  releaseGPU();
}
