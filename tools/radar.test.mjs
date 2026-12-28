import assert from 'node:assert/strict';
import { forecast } from '../js/wall/intel.js';
for (let seed=0; seed<100; seed++) {
  for (const step of [1, 10, 40]) {
    const sim = { seed, t: 0, wx: { kind:'dry', target:0, line:0, ev:[{t:0,rain:0}] } };
    for (; sim.t<=1800; sim.t+=step) assert.equal(forecast(sim), null);
    sim.wx.kind='mixed';
    sim.wx.ev.push({t:300,rain:0.6},{t:600,rain:0});
    for (sim.t=0; sim.t<300; sim.t+=step) {
      const f=forecast(sim);
      assert.equal(f.kind,'rain');
      assert.deepEqual(forecast(sim),f);
    }
    sim.t=300; sim.wx.target=0.6;
    assert.equal(forecast(sim).kind,'stop');
    sim.t=600; sim.wx.target=0;
    assert.equal(forecast(sim),null);
  }
}
