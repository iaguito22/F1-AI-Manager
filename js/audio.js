import { makeV6 } from './engineDSP.js';
import { presence } from './focus.js';
import { prefs, onPref } from './settings.js';

// Las muestras llevan 100 ms de audio circular a cada extremo. El fundido se hace
// después de decodificar, también si el dispositivo trabaja a 44,1 kHz.
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ramp = (x, a, b) => clamp((x - a) / (b - a));
const set = (p, value, t, tau = .035) => p.setTargetAtTime(value, t, tau);
const live = c => c && !c.retired && !c.out && c.state !== 'garage';
const params = new URLSearchParams(globalThis.location?.search);
const variant = params.get('motor') || 'real';
const real = variant === 'real';        // V8 grabado; si la muestra no carga, suena la síntesis de 2012
const classic = real || variant === '2012';
const grave = classic || variant === 'grave';
const v8 = variant === 'v8';
const racing = v8 || variant === 'v6';
const options = grave ? { org: 1, low: 1, grave, v8: classic, classic } : racing ? { org: .65, low: .18, racing, v8 } : { org: +(variant === 'b' || variant === 'd'), low: +(variant === 'c' || variant === 'd') };

function gain(ctx, bus, value = 0) {
  const g = ctx.createGain();
  g.gain.value = value;
  g.connect(bus);
  return g;
}

function filter(ctx, bus, type, hz, q = .65) {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = hz;
  f.Q.value = q;
  f.connect(bus);
  return f;
}

function stereo(ctx, bus) {
  if (!ctx.createStereoPanner) return gain(ctx, bus, 1);
  const p = ctx.createStereoPanner();
  p.connect(bus);
  return p;
}

async function sample(ctx, name, loop = true) {
  const res = await fetch(new URL('../assets/audio/' + name + '.opus', import.meta.url));
  if (!res.ok) throw Error(name + ' ' + res.status);
  const buf = await ctx.decodeAudioData(await res.arrayBuffer());
  if (!loop) return buf;
  const pad = Math.round(buf.sampleRate / 10), n = buf.length - 2 * pad;
  const out = ctx.createBuffer(buf.numberOfChannels, n, buf.sampleRate);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const x = buf.getChannelData(c), y = out.getChannelData(c);
    y.set(x.subarray(pad, pad + n));
    for (let i = 0; i < pad / 2; i++) {
      const w = .5 - .5 * Math.cos(2 * Math.PI * i / pad);
      y[i] = w * y[i] + (1 - w) * x[i + pad + n];
    }
  }
  return out;
}

function loop(ctx, bus, buffer, offset = 0) {
  const src = ctx.createBufferSource(), level = gain(ctx, bus);
  src.buffer = buffer;
  src.loop = true;
  src.connect(level);
  src.start(0, offset);
  return { src, level: level.gain, rate: src.playbackRate };
}

function noise(ctx, brown) {
  const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const x = b.getChannelData(0);
  let z = 0;
  for (let i = 0; i < x.length; i++) {
    const r = Math.random() * 2 - 1;
    z += .063 * (r - z);
    x[i] = brown ? z * 2.4 : r;
  }
  const end = x[x.length - 1];
  for (let i = 0; i < 128; i++) x[i] += (end - x[i]) * (1 - i / 128);
  return b;
}

function space(car, root, camera, pos = root?.position, listener = null) {
  const eye = camera?.position;
  if (!pos || !eye) return { dist: typeof camera === 'number' ? camera : 12, pan: 0, doppler: 1 };
  const x = eye.x - pos.x, y = eye.y - pos.y, z = eye.z - pos.z;
  const dist = Math.max(.5, Math.hypot(x, y, z)), e = camera.matrixWorld?.elements;
  const yaw = root?.rotation?.y ?? 0;
  const radial = (car.v || 0) * (x * Math.sin(yaw) + z * Math.cos(yaw)) / dist;
  const pan = e ? -(x * e[0] + y * e[1] + z * e[2]) / Math.max(6, dist) : 0;
  // En un duelo a la misma velocidad no hay desplazamiento Doppler entre coches.
  const moving = listener ? (x * listener.x + z * listener.z) / dist : 0;
  const doppler = (343 - clamp(moving, -105, 105)) / (343 - clamp(radial, -105, 105));
  return { dist, pan: clamp(pan, -.96, .96), doppler };
}

// La simulación normaliza cada marcha a 7000–12200. Recuperar la menor caída
// de vueltas entre marchas largas antes de afinar tanto el V6 como las muestras.
function revs(c, lights, t, launch = 0) {
  if (c.state === 'grid') return 4600 + lights * 950 + (220 + lights * 54) * Math.sin(10 * t + (c.i || 0));
  // El piloto sostiene el gas con el embrague abierto. Las rpm caen al morder el embrague.
  if (launch > 0 && c.v < 5) return 9300 - 1650 * ramp(c.v, 0, 5);
  if (c.pitPhase === 'stop' || (c.v < .5 && !c.throttle)) return 4000;
  const rpm = clamp(c.rpm || 4800, 3600, 12800);
  // vueltas de verdad del cigüeñal (js/physics/chassis.js): ya caen al subir marcha y se disparan si patina
  return rpm * 1.08;
}

// El primer gesto en el paddock desbloquea el contexto que luego usa la carrera.
// No se carga Web Audio al importar el módulo ni cuando se arranca sin portada.
let menu, current;
const wake = ctx => ctx.resume()?.catch?.(() => { /* sin permiso todavía: se reintenta con el próximo gesto */ });

// Portada y carrera comparten contexto y tienen una compuerta a la salida, aparte del mute y de los volúmenes.
// Al ausentarse el jugador se cierra y se suspende el contexto entero: bucles, colas y transitorios se quedan donde
// estaban y siguen desde ahí al volver, sin crear ni relanzar ninguna fuente.
function follow(away) {
  if (away) current?.closeRadio();
  const ctx = current?.ctx || menu?.ctx, gate = current?.gate || menu?.gate;
  if (!ctx) return;
  gate.gain.value = away ? 0 : 1;
  if (away) ctx.suspend().catch(() => {}); // aunque falle, la salida ya está cerrada
  else wake(ctx);
}
presence.onChange(follow);

// Si el navegador no dejó reanudar al recuperar el foco, vale el siguiente gesto, sea cual sea.
function gesture(e) {
  const ctx = current ? current.on && current.ctx : menu?.ctx;
  if (e.isTrusted && ctx && !presence.away && ctx.state !== 'running') wake(ctx);
}
function button(ctx, bus) {
  const t = ctx.currentTime, g = gain(ctx, bus), osc = ctx.createOscillator();
  osc.frequency.setValueAtTime(1160, t);
  osc.frequency.exponentialRampToValueAtTime(480, t + .045);
  g.gain.linearRampToValueAtTime(.055, t + .002);
  g.gain.exponentialRampToValueAtTime(.0001, t + .055);
  osc.connect(g);
  osc.start(t);
  osc.stop(t + .06);
}

if (typeof document !== 'undefined') for (const type of ['click', 'keydown']) document.addEventListener(type, gesture, true);
if (typeof document !== 'undefined') document.addEventListener('click', e => {
  if (presence.away || !e.isTrusted || !e.target.closest?.('button:not(:disabled), [role="button"]')) return;
  if (current) {
    if (current.on) button(current.ctx, current.master);
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC || !e.target.closest('#paddock')) return;
  if (!menu) {
    const ctx = new AC(), gate = gain(ctx, ctx.destination, 1), bus = gain(ctx, gate, menuLevel());
    menu = { ctx, bus, gate };
    sample(ctx, 'portada').then(buffer => {
      if (menu?.ctx !== ctx) return;
      menu.music = loop(ctx, bus, buffer);
      set(menu.music.level, .51, ctx.currentTime, .35);
    }).catch(() => { /* el menú sigue disponible sin Opus */ });
  }
  button(menu.ctx, menu.bus);
}, true);

const menuLevel = () => { const P = prefs(); return !P.sound || P.bgMute && document.hidden ? 0 : P.vol * P.volMus; };
const remix = () => { if (menu) set(menu.bus.gain, menuLevel(), menu.ctx.currentTime); current?.mix(); };
onPref(remix);
globalThis.document?.addEventListener?.('visibilitychange', remix);

export class EngineAudio {
  constructor() {
    this.on = false;
    this.ctx = null;
    this.layers = {};
    this.buffers = {};
    this.transients = new Set();
    this.cut = this.blip = 0;
  }

  start() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (menu) {
        const { ctx, bus, music, gate } = menu;
        menu = null;
        set(bus.gain, 0, ctx.currentTime, .085);
        music?.src.stop(ctx.currentTime + .55);
        this.init(ctx, gate);
      } else this.init(new AC());
      current = this;
    }
    this.on = true;
    if (presence.away) follow(true);       // la carga ha terminado sin nadie delante: sonará al volver
    else if (this.ctx.state !== 'running' && !this.ctx.startRendering) wake(this.ctx);
    set(this.master.gain, .64, this.ctx.currentTime);
  }

  stop() {
    this.on = false;
    this.prevCar = null;
    this.closeRadio();
    if (this.ctx) {
      this.fadeEvents(this.ctx.currentTime);
      set(this.master.gain, 0, this.ctx.currentTime, .015);
    }
  }

  // La voz va fuera del grafo y no se puede congelar con él: se corta, y con ella su pitido de cierre.
  closeRadio() {
    const speech = globalThis.speechSynthesis;
    if (this.radioOpen || speech?.speaking || speech?.pending) speech?.cancel();
    this.radioToken = null;
    if (!this.radioOpen) return;
    this.radioOpen = false;
    set(this.static.level, 0, this.ctx.currentTime);
  }

  toggle() {
    if (this.on) this.stop();
    else this.start();
    return this.on;
  }

  init(ctx, gate) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -9;
    comp.ratio.value = 5;
    comp.knee.value = 6;
    comp.attack.value = .002;
    comp.release.value = .11;
    // Varias ruedas, un choque y piezas rotas pueden coincidir durante el ataque
    // del compresor. Dejar la mezcla lineal hasta .68 y redondear solo esos picos.
    const limiter = ctx.createWaveShaper();
    limiter.curve = Float32Array.from({ length: 2049 }, (_, i) => {
      const x = i / 1024 - 1;
      return Math.abs(x) <= .68 ? x : Math.sign(x) * (.68 + .27 * Math.tanh((Math.abs(x) - .68) / .27));
    });
    this.gate = gate || gain(ctx, ctx.destination, presence.away ? 0 : 1);
    this.out = gain(ctx, this.gate, 1);
    comp.connect(limiter).connect(this.out);
    this.master = gain(ctx, comp);
    this.scene = gain(ctx, this.master);
    // volúmenes del jugador (Ajustes, Sonido): cada familia pasa por el suyo y el general va después del limitador
    this.cars = gain(ctx, this.scene, 1);
    this.amb = gain(ctx, this.scene, 1);
    this.music = gain(ctx, this.master, 1);
    this.voice = gain(ctx, this.master, 1);
    this.track = gain(ctx, this.cars, 1);
    this.pan = stereo(ctx, this.track);
    this.car = gain(ctx, this.pan);
    this.air = filter(ctx, this.car, 'lowpass', 8500);
    this.ignition = gain(ctx, this.air, 1);
    this.exhaustBus = grave && !real ? filter(ctx, this.ignition, 'lowpass', 1250) : this.ignition;
    this.motor = gain(ctx, this.exhaustBus, 1);
    // El escape grabado aporta el timbre. Reservar la sintesis para el pulso del bloque.
    const block = classic ? filter(ctx, this.motor, 'lowpass', 285) : this.motor;
    this.dsp = gain(ctx, filter(ctx, block, 'highpass', 32), classic ? .61 : grave ? .78 : .55);
    if (real) {
      // Tras el casco llega más vibración que aire: refuerzo grave a bordo y menos fuera.
      this.weight = filter(ctx, this.motor, 'lowshelf', 170);
      this.recorded = gain(ctx, this.weight, 1);
    }
    this.mix();
    this.white = noise(ctx, false);
    this.low = noise(ctx, true);
    this.createTrack();
    this.createRivals();
    // Ningún recurso ni módulo bloquea la carga del circuito.
    this.ready = Promise.all([this.synthesis(), this.load()]);
  }

  // volúmenes elegidos en Ajustes; con la ventana en segundo plano se puede callar
  mix() {
    if (!this.ctx) return;
    const P = prefs(), t = this.ctx.currentTime, hush = P.bgMute && globalThis.document?.hidden;
    for (const [g, v] of [[this.out, hush ? 0 : P.vol], [this.cars, P.volCar], [this.amb, P.volAmb], [this.music, P.volMus], [this.voice, P.volRadio]]) set(g.gain, v, t);
  }

  async synthesis() {
    const ctx = this.ctx;
    const fallback = () => {
      if (this.v6 || !ctx.createScriptProcessor) return;
      const sp = ctx.createScriptProcessor(1024, 0, 1);
      const gen = makeV6(ctx.sampleRate, 7, options);
      const p = this.v6 = { rpm: 4500, load: 0, cut: 0 };
      sp.onaudioprocess = e => {
        const out = e.outputBuffer.getChannelData(0);
        gen(out, out.length, p.rpm, p.load, p.cut);
      };
      sp.connect(this.dsp);
    };
    if (!ctx.audioWorklet) return fallback();
    const timeout = setTimeout(fallback, real ? 6000 : 1500);
    try {
      await ctx.audioWorklet.addModule(new URL('./v6worklet.js', import.meta.url));
      if (this.v6) return;
      if (real) try {
        const bank = (await sample(ctx, 'v8', false)).getChannelData(0);
        if (this.v6) return;
        const engine = (bus, seed, channels) => {
          const n = new AudioWorkletNode(ctx, 'v8', { outputChannelCount: [channels], processorOptions: { bank, seed } });
          n.connect(bus);
          return n;
        };
        this.v6 = engine(this.recorded, 1, 2);
        this.rivals.forEach((v, i) => { v.engine = engine(v.lp, i + 2, 1); });
        return;
      } catch (e) { console.warn('Motor sin grabación', e); }
      const node = new AudioWorkletNode(ctx, 'v6', { outputChannelCount: [1], processorOptions: options });
      node.connect(this.dsp);
      this.v6 = node;
    } catch { fallback(); }
    finally { clearTimeout(timeout); }
  }

  async load() {
    const ctx = this.ctx;
    const add = async (name, bus) => {
      try {
        const b = await sample(ctx, name, !!bus);
        this.buffers[name] = b;
        if (bus) this.layers[name] = loop(ctx, bus, b);
      } catch (e) { console.warn('Audio sin ' + name, e); }
    };
    if (!real) await Promise.all(['bloque', 'admision', 'gas', 'escape', 'recta'].map(name => add(name, this.motor)));
    if (this.buffers.escape) {
      this.rivals.forEach((v, i) => {
        v.exhaust = loop(ctx, v.lp, this.buffers.escape, this.buffers.escape.duration * (.15 + .21 * i));
      });
    }
    await Promise.all([add('grada', this.amb), add('ovacion'), add('gato'), add('pistola'),
      add('parrilla', this.music), add('podio'), add('lluvia', this.amb),
      add('grava', this.gravelPan), add('piedras')]);
  }

  // Solo se trae el paisaje sonoro de la sede actual. Si cambia el circuito
  // durante la descarga, ignorar la respuesta anterior.
  async loadVenue(id) {
    this.venueId = id;
    if (this.venue) {
      const t = this.ctx.currentTime;
      set(this.venue.level, 0, t, .08);
      this.venue.src.stop(t + .5);
      this.venue = null;
    }
    const ambience = id === 'cascade' ? 'forest' : id === 'neon' ? 'urban' : id;
    if (!['gp', 'forest', 'urban', 'coast', 'night', 'mount', 'duna'].includes(ambience)) return;
    try {
      const b = await sample(this.ctx, ambience);
      if (this.venueId === id) this.venue = loop(this.ctx, this.amb, b);
    } catch (e) { console.warn('Sin ambiente local', id, e); }
  }

  band(bus, hz, q = 1, buffer = this.white, type = 'bandpass') {
    const f = filter(this.ctx, bus, type, hz, q);
    const l = loop(this.ctx, f, buffer, Math.random() * buffer.duration);
    return { ...l, freq: f.frequency };
  }

  tone(bus, type = 'sine') {
    const ctx = this.ctx, osc = ctx.createOscillator(), g = gain(ctx, bus);
    if (typeof type === 'string') osc.type = type;
    else osc.setPeriodicWave(type);
    osc.connect(g);
    osc.start();
    return { level: g.gain, freq: osc.frequency };
  }

  createTrack() {
    const ctx = this.ctx;
    this.turbo = this.band(this.air, 3700, 9);
    this.ers = this.tone(this.air);
    this.wind = this.band(this.amb, 500, .55, this.low, 'lowpass');
    this.road = this.band(this.car, 280, .8, this.low);
    this.rain = this.band(this.amb, 3200, .55);
    this.gravelPan = stereo(ctx, this.car);
    this.radio = filter(ctx, filter(ctx, this.voice, 'lowpass', 3100), 'highpass', 390);
    this.static = this.band(this.radio, 1670, 1.4);
    this.crowd = [480, 1150, 2500].map(hz => ({ ...this.band(this.amb, hz, 2.4, this.low), hz, next: 0 }));
    // Un impulso por vuelta de una rueda con un plano. Los armónicos se
    // siguen oyendo cuando la frecuencia de rotación cae por debajo de 20 Hz.
    const harmonics = Float32Array.from({ length: 16 }, (_, i) => i ? Math.exp(-i * .17) : 0);
    const flat = ctx.createPeriodicWave(harmonics, new Float32Array(harmonics.length));
    this.tyres = [-1, 1].map(side => {
      const p = stereo(ctx, this.car);
      if (p.pan) p.pan.value = side * .56;
      return {
        skid: this.band(p, 1050, 12), lock: this.band(p, 1850, 25),
        grit: this.band(p, 930, .9, this.low), kerb: this.tone(p, 'triangle'),
        spray: this.band(p, 4200, .8), flat: this.tone(p, flat), bus: p,
      };
    });
    this.walls = [1, -1].map(side => {
      const p = stereo(ctx, this.cars);
      if (p.pan) p.pan.value = -side * .78;
      const g = gain(ctx, p), delay = ctx.createDelay(.4);
      const lp = filter(ctx, g, 'lowpass', 3300);
      this.car.connect(delay).connect(lp);
      return { side, delay: delay.delayTime, level: g.gain };
    });
    const tail = gain(ctx, this.cars);
    this.tail = tail.gain;
    for (const [seconds, pan] of [[.043, -.65], [.067, .65]]) {
      const d = ctx.createDelay(.1), p = stereo(ctx, tail);
      if (p.pan) p.pan.value = pan;
      d.delayTime.value = seconds;
      const lp = filter(ctx, p, 'lowpass', 2600);
      this.track.connect(d).connect(lp);
      lp.connect(gain(ctx, d, .46));
    }
  }

  createRivals() {
    const ctx = this.ctx;
    this.rivals = Array.from({ length: 4 }, () => {
      const p = stereo(ctx, this.track), g = gain(ctx, p);
      const lp = filter(ctx, g, 'lowpass', 3600);
      return { p, lp, level: g.gain, freq: lp.frequency, bank: this.tone(lp, 'sawtooth'), body: this.tone(lp, 'triangle') };
    });
  }

  // El navegador reproduce speechSynthesis fuera del grafo Web Audio. El canal
  // de radio filtra la portadora y los avisos, y deja sitio a la voz en la mezcla.
  radioCue(g = 1) {
    if (!this.on || presence.away || (g < 1 && !this.radioOpen)) return;
    const t = this.ctx.currentTime;
    this.radioOpen = g === 1;
    this.radioDeadline = t + 18;
    this.hit(this.radio, t, .45 * g, .18, 2450, 640, true);
    this.hit(this.radio, t + .012, .15 * g, .105, 1210, 1210);
    this.hit(this.radio, t + .077, .13 * g, .091, 930, 930);
    set(this.static.level, this.radioOpen ? .045 : 0, t);
  }

  // Los transitorios se apagan solos. Toda la señal, incluida la cola, pasa por el mute.
  hit(bus, t, volume, duration, hz, end, noise = false, q = 1) {
    const ctx = this.ctx, g = gain(ctx, bus);
    const src = noise ? ctx.createBufferSource() : ctx.createOscillator();
    if (noise) src.buffer = noise === 'low' ? this.low : this.white;
    const f = noise ? filter(ctx, g, 'bandpass', hz, q) : g;
    const freq = noise ? f.frequency : src.frequency;
    freq.setValueAtTime(hz, t);
    freq.exponentialRampToValueAtTime(end, t + duration);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(volume, t + .003);
    g.gain.exponentialRampToValueAtTime(.00001, t + duration);
    src.connect(f);
    src.start(t);
    src.stop(t + duration);
  }

  engine(c, t, doppler, onboard, lights) {
    // En repetición la marcha llega interpolada. Solo cambia una vez al cruzar el punto medio.
    const speed = c.v || 0, gear = Math.round(c.gear || 1), brake = c.brake || 0;
    const launch = this.launch || 0;
    const throttle = c.state === 'grid' ? .14 + lights * .095 : Math.max(c.throttle || 0, .6 * launch);
    if (this.prevCar !== c) {
      this.prevCar = c;
      this.prevGear = gear;
      this.prevGas = throttle;
      this.cut = this.blip = 0;
    }
    if (gear !== this.prevGear && speed > 6) {
      const up = gear > this.prevGear;
      if (up) {
        // El reloj de audio devuelve el par aunque el siguiente fotograma tarde en llegar.
        this.cut = t + .039;
        const ignition = this.ignition.gain;
        ignition.cancelScheduledValues(t);
        set(ignition, .25, t, .003);
        set(ignition, 1, this.cut, .016);
      } else this.blip = t + .148;
      this.hit(this.car, t, up ? .35 : .23, .12, 144, 48);
      this.hit(this.car, t, classic ? .09 : .24, .12, 1250, 370, true);
    }
    if (this.prevGas - throttle > .38 && speed > 15) this.hit(this.car, t, classic ? .07 : .22, .42, 4600, 1100, true);
    this.prevGas = throttle;
    this.prevGear = gear;
    const cut = t < this.cut, blip = ramp(this.blip - t, 0, .148);
    const gas = Math.max(throttle, real ? .5 * blip : classic ? .11 * blip * blip : .49 * blip);
    const rpm = Math.min(15000, revs(c, lights, t, launch) + (real ? 420 : classic ? 230 : 780) * blip);
    // Acotar después del Doppler para que síntesis y bucles mantengan la misma afinación.
    const pitch = clamp(rpm * doppler, 1000, 16000);
    if (this.v6?.parameters) {
      const p = this.v6.parameters;
      set(p.get('rpm'), pitch, t, classic ? .026 : .013);
      set(p.get('load'), gas, t, .016);
      const gate = p.get('cut');
      if (this.gated !== cut) {
        this.gated = cut;
        gate.cancelScheduledValues(t);
        set(gate, +cut, t, .002);
        if (cut) set(gate, 0, this.cut, .004);
      }
    } else if (this.v6) Object.assign(this.v6, { rpm: pitch, load: gas, cut: +cut });
    if (this.weight) set(this.weight.gain, onboard ? 3.5 : 1, t);
    else if (classic) set(this.exhaustBus.frequency, (onboard ? 1350 : 2500) + gas * 1300, t);
    set(this.motor.gain, .85 + .15 * gas, t, .015);
    const mid = ramp(rpm, 5100, 8600), high = ramp(rpm, 8200, 12400);
    const layer = (name, base, level) => {
      const l = this.layers[name];
      if (!l) return;
      const ratio = classic ? (base >= 8000 ? .9 : 1.35) : grave ? (base >= 8000 ? .5 : 1) : v8 ? (base >= 8000 ? .9 : 1.35) : 1;
      set(l.rate, clamp(pitch / base * ratio, .25, 2.8), t, classic ? .026 : .013);
      const weight = classic ? (base >= 10000 ? 1.03 : base === 8000 ? .74 : 1.25) : grave && base >= 8000 ? .48 : 1;
      set(l.level, level * weight, t, classic ? .045 : .024);
    };
    // Afinar el escape a una bancada (1.35 x 4 / 3 / 2) para seguir el giro del motor.
    // V8: el motor gira un 35 % por encima del V6 y hay cuatro encendidos por vuelta.
    // V6: 67 y 85 Hz siguen al cigüeñal. A 400, 500 y 560 Hz seguimos las tres explosiones por vuelta.
    layer('bloque', 4020, (.52 - .27 * gas) * (1 - mid));
    const intake = classic ? (.39 - .23 * gas) * (1 - .38 * high) : (.16 + .14 * (1 - gas)) * (1 - .86 * high);
    layer('admision', 5100, intake * (onboard ? 1 : .65));
    layer('gas', 8000, (.25 + .50 * gas) * Math.sqrt(1 - high) * (.24 + .76 * mid));
    layer('escape', 10000, Math.sqrt(mid) * (.19 + .27 * gas) * (1 - .78 * high));
    layer('recta', 11200, Math.sqrt(high) * (.16 + .42 * gas) * (onboard ? .85 : 1.1));
    set(this.turbo.freq, (2350 + rpm * .21) * doppler, t, .12);
    set(this.turbo.level, v8 || grave ? 0 : .085 * gas, t);
    const assist = c.ersMode === 'boost' && (c.ers ?? 1) > 0;
    const charge = c.ersMode === 'charge' && (c.ers ?? 0) < 1;
    const recovery = Math.max(brake, charge ? .52 * (1 - .5 * gas) : 0);
    set(this.ers.freq, (790 + speed * 23) * doppler, t);
    set(this.ers.level, real || c.inPit ? 0 : ramp(speed, 6, 18) * ((assist ? .011 : .003) * gas + .017 * recovery), t);
  }

  play(name, t, level, pan = 0, rate = 1, duration, offset = 0, bus = this.scene) {
    const buffer = this.buffers[name];
    if (!buffer) return;
    const ctx = this.ctx, src = ctx.createBufferSource(), p = stereo(ctx, bus);
    if (p.pan) p.pan.value = pan;
    src.buffer = buffer;
    src.playbackRate.value = rate;
    const g = gain(ctx, p);
    const len = duration ?? (buffer.duration - offset) / rate;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + .008);
    g.gain.setValueAtTime(level, t + len * .67);
    g.gain.linearRampToValueAtTime(0, t + len);
    src.connect(g);
    const sound = { src, level: g.gain };
    this.transients.add(sound);
    src.onended = () => this.transients.delete(sound);
    src.start(t, offset);
    src.stop(t + len);
  }

  fadeEvents(t) {
    // Evitar que una ovación o un gato de boxes reaparezcan al abrir otra sesión.
    for (const { src, level } of this.transients) {
      level.cancelScheduledValues(t);
      set(level, 0, t, .045);
      src.stop(t + .3);
    }
    this.transients.clear();
  }

  reaction(t, kind, onboard) {
    if (kind !== 'victory' && t < this.nextCheer) return;
    const win = kind === 'victory', crash = kind === 'crash';
    this.nextCheer = t + (win ? 8 : 2.4);
    const level = win ? 1 : (onboard ? .3 : .68);
    this.play('ovacion', t + .08, level, 0, crash ? .81 : win ? 1 : 1.08, win ? 7.7 : crash ? 1.8 : 3.2, win ? 0 : .83);
  }

  guns(t, fitting) {
    // Cada mecánico trabaja en un lado. El segundo grupo lo dispara el tiempo
    // restante de la parada, incluso si hay un problema y se alarga.
    for (let j = 0; j < 4; j++) {
      const rate = (fitting ? 1.45 : 1.19) + j * .069;
      this.play('pistola', t + j * .042, .87, j % 2 ? .72 : -.72, rate);
    }
  }

  race(sim, c, t, paused, onboard, camera, visuals) {
    const events = sim.events || [], end = events.length;
    const last = this.lastEvent;
    this.lastEvent = events[end - 1];
    const ss = sim.session;
    if (ss !== this.session) {
      this.fadeEvents(t);
      this.session = ss;
      this.nextCheer = this.nextCrash = this.nextDebris = 0;
      this.stopCar = null;
      this.podium = false;
      this.startTime = null;
    }
    const grid = !paused && (ss?.phase === 'grid' || ss?.phase === 'lights');
    if (this.layers.parrilla) set(this.layers.parrilla.level, grid ? .64 - .095 * (sim.lights || 0) : 0, t, grid ? .24 : .038);
    // Fuera del bus de carrera para oír el podio con el reloj parado en resultados.
    if (!this.podium && ss?.id === 'RACE' && ss.done && this.buffers.podio) {
      this.podium = true;
      this.play('podio', t, .85, 0, 1, undefined, 0, this.music);
    }
    if (paused) return;
    if (live(c) && c.pitPhase === 'stop' && c.inPit) {
      if (this.stopCar !== c) {
        this.stopCar = c;
        this.fitted = false;
        if ((c.pitT || 0) < .4) {
          this.play('gato', t, 1.25, -.18, .95);
          this.guns(t + .12, false);
        }
      }
      if (!this.fitted && c.stopTime - c.pitT < .86) {
        this.fitted = true;
        this.guns(t, true);
      }
    } else {
      if (this.stopCar === c && c?.inPit) {
        this.play('gato', t, 1.16, .15, 1.28);
        this.hit(this.scene, t, .48, .23, 106, 38);
      }
      this.stopCar = null;
    }
    // La lista de eventos de Sim es circular. Guardar la identidad del último
    // evita reproducir impactos por duplicado y no obliga a modificar la simulación.
    let first = end;
    while (first && events[first - 1] !== last && sim.t >= events[first - 1].t && sim.t - events[first - 1].t < .45) first--;
    for (let i = first; i < end; i++) {
      const e = events[i];
      if (e.type === 'light') this.hit(this.scene, t, .12, .17, 840, 820);
      if (e.type === 'start') {
        this.startTime = sim.t;
        this.reaction(t, 'pass', onboard);
      }
      if (e.type === 'finish' && e.pos === 1) this.reaction(t, 'victory', false);
      if (!e.car) continue;
      const mine = e.car === c || e.other === c;
      const root = visuals?.[e.car.i]?.root;
      if (!mine && !root) continue;
      const a = space(e.car, root, camera);
      if (!mine && a.dist > 85) continue;
      const level = mine ? 1 : .6 / (1 + a.dist / 18);
      if (e.type === 'puncture' && mine) {
        const side = this.tyres[e.wheel & 1].bus;
        this.hit(side, t, .59, .25, 167, 47);
        this.hit(side, t, .75, .88, 4100, 670, true);
      }
      if (e.type === 'overtake' && (!e.how || e.how === 'pista') && (mine || !onboard)) this.reaction(t, 'pass', onboard);
      if (e.type === 'contact' && t >= this.nextCrash) {
        this.nextCrash = t + .12;
        const k = level * clamp(e.sev / 14, .21, 1);
        this.hit(this.scene, t, .95 * k, .34, 157, 36);
        this.hit(this.scene, t, 1.8 * k, .59, 1520, 180, true);
        if (e.sev > 5) this.reaction(t, 'crash', onboard);
      }
      if (e.type === 'debris' && t >= this.nextDebris) {
        this.nextDebris = t + .16;
        const k = level * (e.broken ? 1 : .42);
        for (let j = 0; j < 6; j++) {
          this.hit(this.scene, t + j ** 1.5 * .031, k / (1 + j * .3), .13, 5800 - 480 * j, 1650, true, 2);
        }
      }
    }
  }

  wheels(c, t, doppler, wet) {
    const v = c.v || 0, speed = ramp(v, 2, 24);
    set(this.road.level, .17 * ramp(v, 0, 80), t);
    set(this.road.freq, 90 + v * 4, t);
    let gravel = 0, balance = 0;
    for (let side = 0; side < 2; side++) {
      const b = this.tyres[side];
      // La lluvia y el agua que levantan las ruedas son independientes. En la
      // trazada se seca antes y al pisar un charco puede mojarse un solo lado.
      const water = clamp(c.inPit ? wet : (c.w?.[side]?.water ?? wet));
      set(b.spray.level, Math.sqrt(water) * ramp(v, 0, 76) * .165, t, .075);
      set(b.spray.freq, 2700 + v * 20 + water * 580, t, .11);
      let skid = 0, lock = 0, kerb = 0, grit = 0, flat = 0, omega = 0;
      for (let j = side; j < 4; j += 2) {
        const w = c.w?.[j], load = clamp((w?.load ?? 2100) / 2100);
        const slip = Math.abs(w?.slip ?? 0), angle = Math.abs(w?.ang ?? c.beta ?? 0);
        const damage = w?.puncture ? 1 : clamp((w?.flat ?? 0) * 2.4) * load;
        if (damage > flat) {
          flat = damage;
          omega = Math.abs(w?.omega ?? v / .36);
        }
        const ratio = Math.hypot(slip / .105, angle / (j < 2 ? .077 : .083));
        const surface = w?.surf ?? (Math.abs(c.d || 0) > 10.6 && !c.inPit ? 1 : -1);
        const scrub = ramp(ratio, .78, 1.65) * load;
        if (surface === 0 || surface === 1) {
          grit = Math.max(grit, load * (surface ? 1 : .45));
          if (surface === 1) {
            gravel += load;
            balance += side ? load : -load;
          }
        } else {
          skid = Math.max(skid, scrub);
          lock = Math.max(lock, (w?.lock ?? c.lock ?? 0) * load);
          if (surface === 4) kerb = Math.max(kerb, load);
        }
      }
      set(b.skid.freq, (880 + 340 * skid + v * 2.4) * doppler, t);
      set(b.skid.level, speed * skid * .5 * (1 - .5 * water), t);
      set(b.lock.freq, (1520 + 500 * lock + v * 4) * doppler, t);
      set(b.lock.level, speed * lock * .95, t, .016);
      set(b.grit.level, speed * grit * .55, t);
      set(b.grit.rate, .5 + v * .014, t);
      set(b.kerb.freq, clamp(v / .52, 25, 210) * doppler, t);
      set(b.kerb.level, speed * kerb * .19, t, .009);
      set(b.flat.freq, clamp(omega / (2 * Math.PI), 1, 63) * doppler, t);
      set(b.flat.level, flat * .31 * ramp(omega, 6, 38), t);
    }
    const stones = this.layers.grava;
    if (stones) {
      const pan = .7 * balance / Math.max(1, gravel);
      if (this.gravelPan.pan) set(this.gravelPan.pan, pan, t);
      set(stones.rate, (.84 + .012 * v) * doppler, t);
      set(stones.level, speed * clamp(gravel * .58) * .98, t, .023);
      if (gravel > .35 && this.lastGravel <= .35 && v > 5 && t >= (this.nextStones || 0)) {
        this.play('piedras', t, 1.35, pan, 1 + .007 * v, undefined, 0, this.car);
        this.nextStones = t + .74;
      }
      this.lastGravel = gravel;
    }
  }

  traffic(sim, c, t, visuals, camera, fixed, onboard) {
    const near = [];
    const yaw = visuals?.[c?.i]?.root?.rotation?.y ?? 0;
    const listener = !fixed && live(c) ? { x: c.v * Math.sin(yaw), z: c.v * Math.cos(yaw) } : null;
    if (camera?.position && visuals) for (const other of sim.cars || []) {
      if (other === c || !live(other)) continue;
      const root = visuals[other.i]?.root;
      if (!root?.position) continue;
      const a = space(other, root, camera, root.position, listener);
      if (a.dist < (onboard ? 46 : 190)) near.push({ ...a, other });
    }
    near.sort((a, b) => a.dist - b.dist);
    near.length = Math.min(near.length, this.rivals.length);
    // Conservar la voz de cada rival cuando se intercambian el orden de proximidad.
    for (const v of this.rivals) if (!near.some(n => n.other === v.c)) v.c = null;
    for (const a of near) {
      const v = this.rivals.find(v => v.c === a.other) || this.rivals.find(v => !v.c);
      const car = v.c = a.other, gas = car.throttle || 0;
      const hz = revs(car, sim.lights || 0, t, this.launch) / 40 * a.doppler;
      const range = (onboard ? 46 : 190);
      const level = (1 - a.dist / range) ** 2 / (1 + a.dist / 40);
      set(v.level, level * (onboard ? .102 : .29) * (.55 + .45 * gas), t);
      set(v.freq, 800 + 4500 / (1 + a.dist / 28), t);
      if (v.p.pan) set(v.p.pan, a.pan, t);
      if (v.engine) {
        const p = v.engine.parameters;
        set(p.get('rpm'), clamp(hz * 40, 1000, 16000), t, .018);
        set(p.get('load'), gas, t, .03);
        set(p.get('cut'), 0, t, .004);
        set(v.bank.level, 0, t);
        set(v.body.level, 0, t);
        set(v.level, level * (onboard ? .3 : .85), t);
        set(v.freq, 1100 + 9500 / (1 + a.dist / 34), t);
        continue;
      }
      set(v.bank.freq, hz, t, .018);
      set(v.body.freq, hz * .668, t, .018);
      if (v.exhaust) {
        set(v.exhaust.rate, hz / 250, t, .018);
        set(v.exhaust.level, .94 + .87 * gas, t);
      }
      set(v.bank.level, (v.exhaust ? .21 : .53) + gas * .22, t);
      set(v.body.level, .42, t);
    }
    for (const v of this.rivals) if (!v.c) {
      set(v.level, 0, t);
      if (v.engine) set(v.engine.parameters.get('cut'), 1, t, .05);
    }
  }

  ambience(sim, t, onboard, fixed, v, s) {
    const shower = sim.wx?.rain || 0;
    const rain = clamp(shower * (shower && s != null ? sim.rainCell?.(s) ?? 1 : 1));
    const tunnel = clamp(this.tunnel || 0);
    const id = sim.T?.id;
    if (id !== this.venueId) this.venueReady = this.loadVenue(id);
    if (this.venue) {
      const level = onboard ? .034 : fixed ? .18 : .095;
      set(this.venue.level, level * (1 - tunnel) * (1 - rain * .65), t, .26);
    }
    // El rumor del salto aumenta durante la bajada y se pierde tras la horquilla.
    if (id === 'cascade' && !this.falls) this.falls = this.band(this.amb, 880, .45);
    if (this.falls) {
      const flow = id === 'cascade' && s != null ? ramp(s, 3120, 3640) * (1 - ramp(s, 3700, 4080)) : 0;
      set(this.falls.level, flow * (onboard ? .048 : .18), t, .2);
    }
    const stands = id === 'gp' ? 1.3 : id === 'urban' || id === 'neon' ? 1.1 : id === 'forest' ? .4 : .8;
    const crowd = (onboard ? .03 : fixed ? .16 : .085) * stands * (1 - tunnel);
    if (this.layers.grada) set(this.layers.grada.level, crowd, t, .32);
    for (const b of this.crowd) if (t >= b.next) {
      b.next = t + .25 + Math.random() * .9;
      set(b.level, crowd * (.22 + Math.random() * .6), t, .35);
      set(b.freq, b.hz * (.9 + Math.random() * .2), t, .5);
    }
    const real = sim.wind?.k || 0;   // la racha de la simulación (Duna Brava)
    if (!this.gust || t >= this.gust.next) this.gust = { k: .55 + Math.random() * .9, next: t + 1.5 + Math.random() * 3.5 };
    const gust = this.gust.k * (id === 'mount' ? 1.7 : id === 'duna' ? 1.6 + 2.6 * real : id === 'coast' ? 1.4 : 1);
    set(this.wind.level, (.033 * gust + ramp(v, 0, 95) ** 2 * (onboard ? .29 : fixed ? .025 : .13)) * (1 - .7 * tunnel), t, .24);
    set(this.wind.freq, (260 + 14 * v) * (.78 + .24 * gust), t, .3);
    const drops = this.layers.lluvia, fall = Math.sqrt(rain) * (1 - tunnel);
    set(this.rain.level, fall * (onboard ? .12 : .21) * (drops ? .4 : 1), t, .18);
    if (drops) {
      set(drops.level, fall * (onboard ? .43 : .65), t, .13);
      set(drops.rate, .86 + rain * .18 + (onboard ? v * .002 : 0), t, .29);
    }
    set(this.tail, .035 + (id === 'urban' || id === 'neon' ? .105 : id === 'mount' ? .08 : .02) + tunnel * .37, t, .09);
  }

  update(c, cam, camera, pos, speed = 1, sim = {}, visuals) {
    if (!this.on || !this.ctx || presence.away) return;
    const t = this.ctx.currentTime;
    const paused = speed === 0 || speed > 4;
    const onboard = ['cockpit', 'tcam', 'nose', 'rear'].includes(cam);
    const fixed = ['track', 'wide', 'free'].includes(cam);
    const active = live(c);
    this.race(sim, c, t, paused, onboard, camera, visuals);
    this.launch = this.startTime == null ? 0 : 1 - ramp(sim.t - this.startTime, .35, 2.45);
    if (this.radioOpen && (paused || t > this.radioDeadline)) {
      this.radioOpen = false;
      set(this.static.level, 0, t);
    }
    set(this.scene.gain, paused || this.podium ? 0 : this.radioOpen ? .43 : 1, t, this.radioOpen ? .035 : .09);
    if (paused) { this.prevCar = null; return; }
    this.ambience(sim, t, onboard, fixed, active ? c.v || 0 : 0, c?.s);
    this.traffic(sim, c, t, visuals, camera, fixed, onboard);
    if (!active) {
      set(this.car.gain, 0, t);
      this.prevCar = null;
      return;
    }
    const a = space(c, visuals?.[c.i]?.root, camera, pos);
    const doppler = fixed ? a.doppler : 1;
    const distance = fixed ? 1 / (1 + a.dist / 40) : 1;
    const volume = onboard ? 1 : fixed ? 1.26 * distance : cam === 'heli' ? .54 : .87;
    const hz = cam === 'cockpit' ? (real ? 7600 : 5400) : real && fixed ? 14000 : cam === 'nose' ? 4200 : cam === 'heli' ? 3200 : 8900;
    set(this.air.frequency, hz * (.29 + .71 * distance), t, .06);
    set(this.car.gain, volume, t, .052);
    if (this.pan.pan) set(this.pan.pan, fixed ? a.pan : 0, t);
    for (const w of this.walls) {
      const d = clamp((sim.T?.wall?.(c.s, w.side) ?? 35) - w.side * (c.d || 0), 1, 60);
      set(w.delay, 2 * d / 343, t, .095);
      set(w.level, (.23 - .13 * ramp(d, 1, 14)) * (1 - ramp(d, 14, 35)), t, .09);
    }
    this.engine(c, t, doppler, onboard, sim.lights || 0);
    this.wheels(c, t, doppler, clamp(sim.wx?.wet || 0));
  }
}
