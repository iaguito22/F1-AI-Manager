import { test } from 'node:test';
import assert from 'node:assert/strict';
import { acquireGPU, releaseGPU, serve, launch } from './lib/gpu.mjs';

test('El audio se suspende al perder el foco y conserva la pausa y el mute', async t => {
  await acquireGPU();
  t.after(releaseGPU);
  const srv = await serve();
  t.after(srv.close);
  const browser = await launch({ args: ['--mute-audio', '--autoplay-policy=user-gesture-required'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(10000);
  await page.goto(srv.url + '?track=mount&autostart=RACE&q=low');
  await page.waitForFunction(() => window.__app?.audio.ctx, null, { timeout: 120000 });
  await page.keyboard.press('Shift');
  await page.evaluate(() => {
    window.audio = __app.audio;
    window.original = audio.ctx;
    let focused = true, hidden = false;
    document.hasFocus = () => focused;
    Object.defineProperty(document, 'hidden', { get: () => hidden });
    window.change = (f, h) => {
      focused = f;
      hidden = h;
      window.dispatchEvent(new Event(f ? 'focus' : 'blur'));
      document.dispatchEvent(new Event('visibilitychange'));
    };
    __app.setSpeed(1);
  });
  const running = () => page.waitForFunction(() => original.state === 'running' && audio.gate.gain.value === 1);
  const suspended = async () => {
    await page.waitForFunction(() => original.state === 'suspended', null, { polling: 50 });
    assert.equal(await page.evaluate(() => audio.gate.gain.value), 0);
  };
  await running();
  await page.evaluate(() => {
    audio.master.gain.cancelScheduledValues(0);
    audio.master.gain.value = .375;
    window.cancelled = 0;
    speechSynthesis.cancel = () => cancelled++;
    speechSynthesis.speak = utterance => { window.message = utterance; };
    __app.radio.speak({ lines: [['d', 'Prueba']] });
    cancelled = 0;
  });
  for (const [focus, hidden] of [[false,false], [true,true], [false,true]]) {
    const time = await page.evaluate(([f,h]) => { change(f,h); return __sim.t; }, [focus,hidden]);
    await suspended();
    await page.evaluate(() => change(false,false));
    await page.waitForTimeout(120);
    assert.deepEqual(await page.evaluate(() => [__sim.t, original.state, audio.ctx === original]), [time,'suspended',true]);
    await page.evaluate(() => change(true,false));
    await running();
  }
  assert.deepEqual(await page.evaluate(() => {
    message.onend();
    return [cancelled, audio.radioOpen, audio.master.gain.value];
  }), [1, false, .375]);
  await page.evaluate(() => {
    __app.setSpeed(0);
    audio.stop();
    change(false,true);
    original.resume = () => Promise.reject(new DOMException('Gesture required', 'NotAllowedError'));
  });
  await suspended();
  await page.evaluate(() => change(true,false));
  await page.waitForTimeout(100);
  assert.deepEqual(await page.evaluate(() => [__app.speed,audio.on,original.state]), [0,false,'suspended']);
  await page.evaluate(() => { audio.start(); delete original.resume; });
  await page.keyboard.press('Shift');
  await running();
  assert.equal(await page.evaluate(() => __app.speed), 0);
  assert.deepEqual(errors, []);
});
