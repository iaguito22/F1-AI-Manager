// Recorridos del juego real. Cada ejecución adquiere una sola plaza de GPU y deja todo cerrado.
// node tools/e2e.mjs mode=quick size=1366x768 out=shots/rapida
// mode=home|watch|mgr|quick  ·  track=gp  ·  team=tan  ·  q=low  ·  out=0 desactiva capturas
import fs from 'node:fs';
import path from 'node:path';
import { acquireGPU, releaseGPU, launch, serve } from './lib/gpu.mjs';

const a = Object.fromEntries(process.argv.slice(2).map(x => x.split('=')));
const { mode = 'quick', out = 'shots/e2e', track = 'gp', team = 'tan' } = a;
const [width, height] = (a.size || '1366x768').split('x').map(Number);
const errs = new Set(), ok = [], bad = [];
const check = (name, cond, extra = '') => { (cond ? ok : bad).push(name + (extra ? ` (${extra})` : '')); };
const capture = out !== '0';
if (capture) fs.mkdirSync(out, { recursive: true });

await acquireGPU();
let server, browser, p;
try {
  server = await serve();
  browser = await launch(a.chrome ? { executablePath: a.chrome } : {});
  p = await browser.newPage({ viewport: { width, height }, hasTouch: width < 1000 });
  p.setDefaultTimeout(28000);
  p.on('pageerror', e => errs.add(e.stack || e.message));
  p.on('console', m => { if (m.type() === 'error') errs.add(m.text()); });
  p.on('response', r => { if (!r.ok() && r.status() >= 400) errs.add(`HTTP ${r.status()} ${r.url()}`); });
  await p.route('https://**', r => { errs.add('Petición externa ' + r.request().url()); return r.abort(); });
  await run();
} catch (e) {
  errs.add(e.stack || e.message);
  if (capture) await p?.screenshot({ path: path.join(out, 'fallo.png'), timeout: 5000 }).catch(() => {});
} finally {
  try { await browser?.close(); } finally { server?.close(); releaseGPU(); }
}
console.log(`\nOK ${ok.length}   FALLOS ${bad.length}   ERRORES ${errs.size}`);
if (bad.length) console.log('FALLOS:\n  ' + bad.join('\n  '));
if (errs.size) console.log('ERRORES:\n  ' + [...errs].slice(0, 10).join('\n  '));
process.exitCode = bad.length || errs.size ? 1 : 0;

async function run() {
  const ev = (fn, arg) => p.evaluate(fn, arg);
  const click = async sel => { await p.locator(sel).first().click(); await p.waitForTimeout(140); if (sel === '#bSkip') { await p.locator('#skipYes').click(); await p.waitForTimeout(140); } };
  const set = (key, value) => click(`[data-for="${key}"] [data-v="${value}"]`);
  const waitSim = () => p.waitForFunction(() => window.__sim?.session, null, { timeout: 240000 });
  const shot = async name => {
    if (!capture) return;
    await p.waitForTimeout(420);
    const file = path.join(out, name + '.png');
    await p.screenshot({ path: file, animations: 'disabled' });
    console.log(path.resolve(file));
  };
  const yard = async () => {
    await p.waitForSelector('#studio.ready');
    check('portada sin arrancar la simulación', !await ev(() => window.__sim));
    await shot('01-portada');
    const before = await p.textContent('.carLabel');
    await click('[data-spin="1"]');
    check('cambiar de equipo en el plató', before !== await p.textContent('.carLabel'));
    await click('[data-spin="-1"]');
  };
  const grid = async () => {
    check('parrilla retenida', await ev(() => __sim.session.phase === 'grid' && __sim.gridHold));
    await click('[data-a="start"]:visible');
    check('se libera la parrilla', await ev(() => !__sim.gridHold));
  };
  const advance = async seconds => {
    // Conserva la física de 60 Hz. Evita esperar minutos de reloj en planos que no se evalúan.
    await ev(s => {
      const r = __app.replay;
      if (r.active) r.end();
      r.pending = null;
      for (let i = 0; i < s * 60 && !__sim.session.done; i++) __app.stepOnce();
    }, seconds);
    await p.waitForTimeout(380);
  };
  const results = () => p.waitForSelector('.modal #mNext', { timeout: 600000 });
  const finish = async () => {
    await click('#bSkip');
    await results();
    check('sesión terminada', await ev(() => __sim.session.done));
  };
  await p.goto(server.url + '?q=' + (a.q || 'high'));
  await yard();
  if (mode === 'home') {
    for (const id of ['quick', 'weekend', 'watch', 'mp']) {
      await click(`[data-mode="${id}"]`);
      check(id + ' · siete circuitos', await p.locator('.tcard').count() === 7);
      if (id === 'mp') {
        await click('#mpJoin');
        check('multijugador exige dirección', (await p.textContent('.mpErr')).length > 0);
      }
      await shot('02-' + id);
      await click('[data-back]');
    }
    return;
  }
  if (mode === 'season') return season();
  if (!['mgr','watch','quick'].includes(mode)) throw new Error('Modo de prueba desconocido: ' + mode);
  await click(`[data-mode="${mode === 'mgr' ? 'weekend' : mode}"]`);
  check('siete circuitos', await p.locator('.tcard').count() === 7);
  await click(`[data-track="${track}"]`);
  if (mode === 'watch') await set('viewing','FP');
  else await click(`[data-team="${team}"]`);
  await set('raceLaps', mode === 'quick' ? '6' : '10');
  await set('weather', mode === 'quick' ? (a.wx || 'dry') : 'mixed');
  await shot('02-previa');
  await click('#iGo');
  await waitSim();
  await p.waitForTimeout(850);
  check('plató cerrado', !await p.$('#studio'));
  check('elige circuito', await ev(id => __app.choice.track === id, track));
  if (mode === 'quick') {
    check('carrera rápida', await ev(id => __sim.raceLaps === Math.round(6 * (__app.T.meta.lapK || 1)) && __sim.session.id === 'RACE' && __app.manager.teamId === id, team));
    check('parrilla sin tapar la pista', !await ev(() => __app.manager.gOpen));
    check('parrilla: tarjeta de salida de cada piloto', await p.locator('#calls .call.tone-start').count() === 2);
    await shot('03-parrilla');
    await click('#calls .call.tone-start button[data-k="0"]');
    check('salida a saco', await ev(() => __app.manager.cars.some((c) => c.mgr.startMode === 'attack' && c.mgr.pace === 'push')));
    await grid();
    await advance(27);
    check('parrilla: las tarjetas de salida se van', await p.locator('#calls .call.tone-start').count() === 0);
    await shot('04-carrera');
    const mine = '#dock .dc[data-k="0"] ';
    await ev(() => { const c = __app.manager.cars[0]; c.mgr.pace = 'normal'; c.mgr.pend = null; });
    await click(mine + '[data-a="lev"][data-k="pace"][data-v="push"]');
    check('ritmo de ataque', await ev(() => __app.manager.cars[0].mgr.pace === 'push'));
    await click(mine + '[data-comp="H"]');
    await click(mine + '[data-a="stopc"]');
    check('box esta vuelta con la goma elegida', await ev(() => { const c = __app.manager.cars[0]; return c.pitReq && c.mgr.stopNow && c.strategy.stints[c.stint + 1]?.c === 'H'; }));
    await click(mine + '[data-a="stopc"]');
    check('cancelar parada', !await ev(() => __app.manager.cars[0].mgr.stopNow));
    // vueltas enteras respondiendo lo que salga: las tarjetas aparecen y responderlas las quita
    let answered = 0;
    for (let i = 0; i < 24 && !await ev(() => __sim.session.done); i++) {
      await ev(() => { const r = __app.replay; r.auto = false; if (r.active) r.end(); r.pending = null; });
      await advance(8);
      const card = p.locator('#calls .call:not(.out) button[data-k="0"]').first();
      if (await card.count()) { const n = await ev(() => __app.manager.alerts.length); await card.dispatchEvent('pointerdown', { button: 0 }); if (await ev((k) => __app.manager.alerts.length < k, n)) answered++; }
    }
    check('el muro pide decisiones durante la carrera', answered >= 2, String(answered));
    await finish();
    check('resumen del muro en el resultado', !!(await p.$('.mgrSum')));
    await shot('05-resultado');
    await click('#mNext');
    await p.waitForSelector('#studio.ready');
    check('regreso al inicio', !!await p.$('[data-mode="quick"]'));
    return;
  }
  check('empieza en libres', await ev(() => window.__sim.session?.id === 'FP'));
  check('10 vueltas de carrera', await ev(() => window.__sim.raceLaps === Math.round(10 * (__app.T.meta.lapK || 1))));
  check('tiempo variable', await ev(() => window.__sim.weatherMode === 'mixed'));
  if (mode === 'mgr') {
    check('panel mánager', !!(await p.$('#dock')));
    check('mánager: garaje abierto al empezar', await ev(() => !document.getElementById('garage').classList.contains('hidden')));
    await shot('03-garaje');
    await click('#garage [data-a="ntyre"][data-v="S"]'); await click('#garage [data-a="nprog"][data-v="quali"]');
    await click('#garage [data-a="nlaps"][data-v="1"]');
    check('mánager: elegir número de lanzadas', await ev(() => window.__app.manager.cars[0].mgr.next.laps === 2));
    await click('#garage [data-a="go"]');
    await p.waitForTimeout(800);
    check('mánager: sale a pista con blandos', await ev(() => window.__app.manager.cars[0].state === 'track' && window.__app.manager.cars[0].tyre.c === 'S'));
    check('mánager: el garaje se cierra al salir', await ev(() => document.getElementById('garage').classList.contains('hidden')));
    await p.keyboard.press('g'); check('G abre el garaje', await ev(() => !document.getElementById('garage').classList.contains('hidden')));
    await p.keyboard.press('Escape'); check('Esc cierra el garaje', await ev(() => document.getElementById('garage').classList.contains('hidden') && !document.querySelector('.modal')));
  }

  // --- cámaras y controles
  await click('#bCam'); check('menú de cámaras', await ev(() => !document.getElementById('camMenu').classList.contains('hidden')));
  for (const t of ['chase', 'cockpit', 'tcam', 'nose', 'rear', 'heli', 'track', 'wide', 'free']) {
    await click(`[data-cam="${t}"]`); await p.waitForTimeout(400);
    check(`cámara ${t}`, await ev((x) => window.__dir.type === x, t));
  }
  await click('#bAuto'); check('AUTO', await ev(() => window.__dir.auto));
  await click('#bNext'); const f1 = await ev(() => window.__dir.focus.code); await click('#bNext');
  check('piloto siguiente', f1 !== (await ev(() => window.__dir.focus.code)));
  for (const s of [2, 4, 1]) { await click(`[data-speed="${s}"]`); check(`velocidad ${s}×`, await ev((x) => window.__app.speed === x, s)); }
  const t0 = await ev(() => window.__sim.t); await p.keyboard.press(' '); await p.waitForTimeout(600);
  check('espacio pausa', Math.abs((await ev(() => window.__sim.t)) - t0) < 0.2 || (await ev(() => window.__app.speed === 0)));
  await p.keyboard.press(' ');
  // (sin repeticiones automáticas mientras tanto: si saltaba una, iba cambiando de plano y el 7 «fallaba» de vez en cuando)
  await ev(() => { const R = window.__app.replay; R.auto = false; R.pending = null; if (R.active) R.end(); });
  for (const k of ['1', '5', '7']) { await p.keyboard.press(k); await p.waitForTimeout(200); }
  check('tecla 7 = pista', await ev(() => window.__dir.type === 'track'));
  await ev(() => { window.__app.replay.auto = true; });
  await p.keyboard.press('a'); await p.keyboard.press('+'); check('tecla + dobla', await ev(() => window.__app.speed === 2)); await p.keyboard.press('-');
  await p.keyboard.press('h'); check('H oculta HUD', await ev(() => document.getElementById('hud').classList.contains('hidden'))); await p.keyboard.press('h');
  await p.keyboard.press('m'); const snd = await ev(() => window.__app.audio.on); await p.keyboard.press('m');
  check('M alterna sonido', snd !== (await ev(() => window.__app.audio.on)));
  await p.click('#rows li:nth-child(5)'); await p.waitForTimeout(300);
  check('clic en la torre enfoca', await ev(() => document.querySelector('#rows li:nth-child(5)').dataset.i == window.__dir.focus.i));

  // --- pausa
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  check('Esc abre pausa', !!(await p.$('.pauseSheet')));
  await click('#pGo'); check('seguir cierra pausa', !(await p.$('.modal')));

  // --- aprendizaje
  await advance(210);
  await p.keyboard.press('l'); await p.waitForTimeout(500);
  check('L abre aprendizaje', !!(await p.$('#lchart')));
  await click('#lCond button[data-c="w"]'); check('aprendizaje: mojado', await ev(() => document.querySelector('#lCond .on')?.dataset.c === 'w'));
  await click('#lCond button[data-c="d"]');
  await p.click('.cls tbody tr:nth-child(3)'); await p.waitForTimeout(300);
  check('aprendizaje: clic en piloto enfoca', !!(await p.$('#lcommit')));
  await shot('04-aprendizaje'); await click('#mClose');

  // --- repetición
  await p.keyboard.press('r'); await p.waitForTimeout(800);
  check('R abre repetición', await ev(() => window.__app.replay.active));
  const rt = await ev(() => window.__sim.t); await p.waitForTimeout(800);
  check('repetición congela la sim', Math.abs((await ev(() => window.__sim.t)) - rt) < 0.05);
  await click('#replayBar button[data-a="slow"]'); check('cámara lenta', await ev(() => window.__app.replay.rate < 1));
  await click('#replayBar button[data-a="live"]'); await p.waitForTimeout(800); check('volver al directo', await ev(() => !window.__app.replay.active));

  // --- fin de semana entero con «Saltar»
  for (const want of ['FP', 'FP2', 'FP3', 'Q1', 'Q2', 'Q3', 'RACE']) {
    const cur = await ev(() => window.__sim.session?.id);
    check(`sesión ${want}`, cur === want, cur);
    if (mode === 'mgr' && want === 'RACE') {
      await p.waitForTimeout(2000);
      check('mánager: parrilla retenida', await ev(() => window.__sim.session.phase === 'grid' && window.__sim.gridHold));
      await click('[data-a="start"]:visible');
      check('mánager: dar la salida', await ev(() => !window.__sim.gridHold));
      await p.waitForTimeout(8000);
      const i = await ev(() => window.__app.manager.cars[0].i);
      await p.click(`#dock button[data-a="stopc"][data-i="${i}"]`); await p.waitForTimeout(200);
      check('mánager: parar en esta vuelta', await ev((k) => window.__sim.cars[k].mgr.stopNow && window.__sim.cars[k].pitReq, i));
    }
    await click('#bSkip');
    await p.waitForSelector('.modal #mNext', { timeout: 400000 });
    await shot('05-' + want); check(`resultados ${want}`, true);
    // saltando, el equipo del mánager lo lleva la IA: sale a pista y marca vueltas como los demás
    if (mode === 'mgr' && want !== 'RACE') {
      const n = await ev((s) => window.__app.manager.cars.filter((c) => !c.out).map((c) => c.mgr.laps.filter((l) => l.s === s).length), want);
      check(`mánager: al saltar ${want} su equipo da vueltas`, n.every((x) => x > 0), n.join('/') + ' ' + JSON.stringify(await ev(() => window.__app.manager.cars.map((c) => ({ out: c.out, st: c.state, ret: c.retired, best: c.best, plan: c.plan?.idx, runs: c.plan?.runs.length, auto: window.__sim.autoMgr, wx: window.__sim.wx.line })))));
    }
    await click('#mLearn'); check(`aprendizaje desde resultados ${want}`, !!(await p.$('#mBack'))); await click('#mBack');
    if (want === 'RACE') break;
    if (want === 'FP') {
      // cerrar los resultados tocando fuera: tiene que quedar un botón para seguir
      await p.mouse.click(4, 4); await p.waitForTimeout(600);
      check('resultados cerrados: botón para seguir', !!(await p.$('#nextBar')));
      await click('#nextBar [data-k="next"]'); await p.waitForTimeout(1500);
      continue;
    }
    await click('#mNext'); await p.waitForTimeout(1500);
  }
  check('carrera terminada', await ev(() => window.__sim.session?.done));
  const winner = await ev(() => window.__sim.raceOrder?.[0]?.code);
  check('hay ganador', !!winner, winner);
  // nuevo fin de semana
  await click('#mNext'); await p.waitForSelector('#studio.ready');
  check('nuevo fin de semana vuelve a la portada', !!(await p.$('[data-mode=quick]')));
}

// temporada: paddock -> gran premio de verdad -> parte de la carrera -> guardado
async function season() {
  const ev = (fn, arg) => p.evaluate(fn, arg);
  const click = async sel => { await p.locator(sel).first().click(); await p.waitForTimeout(200); };
  const shot = async name => { if (!capture) return; await p.waitForTimeout(500); await p.screenshot({ path: path.join(out, name + '.png'), animations: 'disabled' }); };
  const save = () => ev(() => JSON.parse(localStorage.getItem('ngp-season-v1')));
  await click('[data-mode="season"]');
  await click(`.club[data-team="${team}"]`);
  await click('[data-seg="laps"] [data-v="8"]');
  await click('[data-hub="start"]');
  check('temporada creada y guardada', (await save())?.team === team && (await save()).laps === 8);
  await click('[data-tab="factory"]'); await click('[data-hub="dev"][data-area="aero"]');
  check('mejora en el taller', (await save()).dev.length === 1);
  await click('[data-tab="drivers"]'); await click('.drvCard [data-v="gomas"]');
  check('práctica elegida', Object.values((await save()).drivers).some(d => d.focus === 'gomas'));
  await click('[data-tab="gp"]'); await shot('01-paddock');
  await click('[data-hub="race"]');
  await p.waitForFunction(() => window.__sim?.session, null, { timeout: 240000 });
  await p.waitForTimeout(900);
  check('gran premio de la temporada', await ev(t => __app.choice.season && __sim.raceLaps === 8 && __app.manager.teamId === t, team));
  check('la mejora aún no está montada', await ev(() => __sim.cars.length === 22));
  await click('#dock [data-a="start"]');
  await ev(() => { const r = __app.replay; r.auto = false; });
  await click('#bSkip'); await click('#skipYes');
  await p.waitForSelector('.modal #mNext', { timeout: 600000 });
  check('botón para volver al paddock', (await p.textContent('.modal #mNext')).includes('paddock'));
  check('carrera guardada', (await save()).round === 1);
  await shot('02-resultado');
  await click('#mNext');
  await p.waitForSelector('#paddock .dbGrid', { timeout: 60000 });
  check('parte de la carrera al volver', true);
  await shot('03-parte');
  await click('[data-hub="continue"]');
  check('siguiente gran premio', (await p.textContent('.sTitle h1')).includes('GP 2 de 6'));
  check('la mejora ha llegado', (await save()).cars[team].lv.aero === 1);
  await click('[data-hub="home"]');
  check('la portada ofrece continuar', (await p.textContent('[data-mode="season"] small')).includes('Continuar'));
}
