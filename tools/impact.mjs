import { acquireGPU, releaseGPU, serve, launch } from './lib/gpu.mjs';
import fs from 'node:fs';

// Una escena fija por clima. Alternar el orden reduce el sesgo por temperatura.
await acquireGPU({ exclusive: true });
const server = await serve(), browser = await launch({args:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist','--disable-gpu-vsync','--disable-frame-rate-limit','--mute-audio']});
const results = {};
try {
  for (const [q, wx] of [['high','dry'],['low','dry'],['medium','dry'],['ultra','dry'],['high','wet']]) {
    const p = await browser.newPage({viewport:{width:1920,height:1080}});
    p.on('pageerror', e => console.error(e.message));
    await p.goto(server.url + '?autostart=RACE&seed=5&track=coast&wx=' + wx + '&q=' + q);
    await p.waitForFunction(() => window.__app && window.__sim?.session, null, {timeout:90000});
    console.log(q,wx,await p.evaluate(() => {
      __app.setSpeed(0);
      while (__sim.t < 28 && !__sim.session.done) __app.stepOnce();
      __dir.setAuto(false); __dir.focus = __sim.raceOrder[2]; __dir.type = 'tcam'; __dir.first = true;
      const gl = __renderer.getContext();
      return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
    }));
    await p.waitForTimeout(2200);
    const groups = wx === 'wet' ? { ssr:[true,false], lens:[true,false] } : q === 'high' ? {
      res:['1','0.5','0.65','0.8','1.25'], aa:['auto','off','taa','fxaa','2','4'], shadows:['auto','1024','2048','3072'],
      ao:[true,false], mb:[true,false], rays:[true,false], fps:['no','fps','full'], bloom:[1,0,1.5], vig:[true,false],
      bright:[1,0.6,1.5], contrast:[1,0.8,1.2], sat:[1,0,2], cap:[0,30,60,90,120],
    } : {};
    if (wx === 'dry') groups.quality = [q];
    for (const [k,values] of Object.entries(groups)) {
      const row = results[k] ||= {};
      for (let pass=0; pass<3; pass++) {
        for (const v of pass===1 ? [...values].reverse() : values) {
          const fps = await p.evaluate(async ([k,v]) => {
            const {setPref} = await import('./js/settings.js');
            if (k !== 'quality') setPref(k,v);
            await new Promise(ok=>setTimeout(ok,550));
            const start = performance.now(), before = __render.frames;
            await new Promise(ok=>setTimeout(ok,1200));
            return +((__render.frames-before)*1000/(performance.now()-start)).toFixed(1);
          }, [k,v]);
          (row[v] ||= []).push(fps);
        }
      }
      if (k !== 'quality') await p.evaluate(async ([k,v]) => (await import('./js/settings.js')).setPref(k,v),[k,values[0]]);
      console.log(k,JSON.stringify(row));
      fs.writeFileSync('shots/impact.json',JSON.stringify(results,null,2));
    }
    await p.close();
  }
} finally { await browser.close(); server.close(); releaseGPU(); }
