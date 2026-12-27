// Verifica las tres distancias y una parada de carrera desde el propio juego.
// node tools/carcheck.mjs [shots/revision]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { acquireGPU, releaseGPU, serve, launch } from './lib/gpu.mjs';

const out = process.argv[2] || 'shots/revision';
fs.mkdirSync(out, { recursive: true });
await acquireGPU();
let server, browser;
try {
  server = await serve();
  browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1120, height: 630 } });
  const errors = [];
  page.on('pageerror', e => { errors.push(e.message); console.error(e); });
  page.on('console', m => {
    if (m.type() === 'error' && !m.location().url.includes('favicon')) { errors.push(m.text()); console.error(m.text()); }
  });
  await page.goto(server.url);
  await page.waitForTimeout(3600);
  await page.screenshot({ path: out + '/inicio.png' });
  await page.goto(server.url + '?track=gp&autostart=RACE&laps=10&q=high');
  await page.waitForFunction(() => window.__app && window.__sim?.session, null, { timeout: 120000 });
  await page.addStyleTag({ content: '#hud,.modal,#mgr{display:none!important}' });
  const report = await page.evaluate(() => {
    __app.setSpeed(0);
    __dir.setAuto(false);
    const checked = new Set(), buffers = new Set();
    let bytes = 0;
    for (const v of __vis) {
      v.root.traverse(m => {
        if (!m.geometry || checked.has(m.geometry)) return;
        const g = m.geometry;
        checked.add(g);
        for (const a of Object.values(g.attributes)) {
          if (buffers.has(a)) continue;
          if (!a.array.every(Number.isFinite)) throw Error('Atributo no finito');
          buffers.add(a);
          bytes += a.array.byteLength;
        }
        if (g.index && !buffers.has(g.index)) {
          buffers.add(g.index);
          bytes += g.index.array.byteLength;
          if (!g.index.array.every(i => i < g.attributes.position.count)) throw Error('Índice fuera de rango');
        }
      });
      for (const lod of [2,1,0]) {
        v.update({v:70,drs:true,tyre:{c:'W'},parts:{fw:1,rw:1},w:[{load:5000,susp:0.02}]},
          {dt:0.1,time:1,steer:0.1,lod,studio:true});
        if (v.levels[lod].front.visible || v.levels[lod].flap.visible || !v.levels[lod].parent.visible)
          throw Error('Daños o visibilidad incorrectos');
        if (lod !== 2 && !(v.wheels[0].steer.position.y > 0.36)) throw Error('Suspensión inmóvil');
      }
    }
    const car = __sim.cars[6], box = __app.T.pit.boxes[3];
    __dir.focus = car; __dir.type = 'heli'; __dir.first = true;
    Object.assign(car,{s:box.s-0.65,d:box.d,dPrev:box.d,v:0,vs:0,yaw:0,slide:0,state:'track',inPit:true,
      pitPhase:'stop',stopTime:2.5,pitT:0,steer:0});
    return { cars: __vis.length, geometries: checked.size, MiB: +(bytes/1048576).toFixed(2) };
  });
  console.log(report);
  assert.equal(report.cars, 22);
  for (const [phase, expected] of [[0,4],[0.2,4],[0.27,2],[0.4,0],[0.6,2],[0.7,4],[1,4]]) {
    await page.evaluate(p => { __dir.focus.pitT = p * 2.5; }, phase);
    await page.waitForTimeout(phase ? 240 : 1300);
    const state = await page.evaluate(() => {
      const v = __vis[6];
      __scene.traverseVisible(m => {
        if (m.isInstancedMesh && m.count > m.instanceMatrix.count) throw Error('Faltan instancias');
      });
      return { wheels: v.wheels.filter(w => w.spin.visible).length, height: v.body.position.y };
    });
    console.log(phase, state);
    assert.equal(state.wheels, expected);
    if (phase === 0.4) assert.ok(state.height > 0.06);
    if ([0.2,0.4,1].includes(phase)) await page.screenshot({ path: out + '/parada-' + phase + '.png' });
  }
  assert.deepEqual([...new Set(errors)], []);
} finally {
  await browser?.close();
  server?.close();
  releaseGPU();
}
