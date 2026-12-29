import assert from 'node:assert/strict';
import { Sim } from '../js/sim.js';
import { Manager } from '../js/manager.js';
import { buildTrack } from '../js/track.js';
import { SetupLab, progress } from '../js/hud/setupLab.js';

for (const track of ['gp','forest','night','mount','coast','urban','duna']) {
  const T = buildTrack(track), sim = new Sim(T, { seed: 7 });
  const m = new Manager(sim, null, 'tan', null, { headless: true });
  m.lab = new SetupLab();
  sim.startSession('FP');
  const [a,b] = m.cars;
  const html = () => { m.pv = 'map'; return m.perfHTML(); };
  assert.doesNotMatch(m.setupHTML(a), /labBody|labHead/);
  assert.doesNotMatch(html(), /labBody/);
  if (track === 'gp') {
    for (const [car,v] of [[a,1],[b,-1]]) {
      for (const key of ['trim','susp']) m.exec({ a:key, i:car.i, v });
      Object.assign(car.mgr.next, { kind:'long', laps:3 });
      m.goOut(car);
    }
    while (!sim.session.done && sim.t < 750 && m.cars.some(c => c.mgr.laps.length < 3)) sim.step();
    assert.deepEqual(progress(m.cars).trim, { '1':3, '-1':3 });
    console.log('Tandas completas', m.cars.map(c => c.mgr.laps.length));
    sim.startSession('Q1');
  } else {
    const lap = { s:'FP', trim:1, susp:0, ok:false, why:'tráfico' };
    a.mgr.laps.push(lap,lap,{ ...lap,s:'RACE' },{ ...lap,s:'Q1' });
    assert.equal(progress(m.cars).trim[1],2);
    b.mgr.laps.push({...lap,s:'FP2',susp:1});
    assert.equal(progress(m.cars).trim[1],3);
    for (let i=0;i<3;i++) b.mgr.laps.push({...lap,trim:-1});
    assert.doesNotMatch(html(), /data-a="labPick" data-v="0"/);
    m.lab.key = 'susp';
    assert.doesNotMatch(html(), /labBody/);
    b.mgr.laps.push({...lap,susp:1},{...lap,susp:1});
  }
  const original = a.vprof.slice();
  for (const key of ['trim','susp']) {
    m.lab.select(key,1);
    const out = html();
    assert.match(out,/labBody/);
    assert.doesNotMatch(out,/NaN|Infinity/);
    assert.match(out, /<strong>\d+:\d{2},\d{3}<\/strong>/);
    assert.equal(out.match(/<path /g).length, Math.ceil(T.L/25));
    assert.doesNotMatch(out, /undefined/);
    for (const view of ['A','B']) {
      m.lab.view = view;
      assert.match(html(), /Velocidad en km\/h/);
    }
    m.lab.view = 'diff';
    assert.equal(out.match(/<circle /g).length,T.corners.length);
    console.log(track,key,out.match(/<b style="color:[^>]+>([^<]+)/)[1]);
  }
  assert.deepEqual(a.vprof,original);
}
