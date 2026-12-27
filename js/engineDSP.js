// Motor V6/V8 por explosiones: en vez de osciladores (sonaba a sintetizador), un tren de pulsos de presión —uno por
// cilindro, 3 o 4 por vuelta del cigüeñal— con pequeñas diferencias entre cilindros y de un ciclo a otro, que pasa por
// el escape (resonancias + tubo). Con gas los pulsos son densos, graves y con cuerpo; sin gas, suaves.
// Es una función pura para poder usarla dentro de un AudioWorklet y también en node (tools/engineWav.mjs).
// opt (variantes a probar; sin opt, el sonido de siempre): org = irregularidad orgánica (explosiones menos iguales,
// vueltas que no están quietas y soplido de admisión/turbo); low = timbre más grave y redondo
export function makeV6(sr, seed = 1, opt = {}) {
  const org = opt.org || 0, low = opt.low || 0;
  let wob = 0, wobV = 0, whoosh = 0, wl = 0, wb = 0;
  let rs = seed >>> 0 || 1;
  const rnd = () => { rs ^= rs << 13; rs ^= rs >>> 17; rs ^= rs << 5; return (rs >>> 0) / 4294967296; };
  const cyl = opt.v8 ? [1.04, .97, .94, 1.02, .98, 1.06, 1.03, .96] : [1.02, 0.88, 1.08, 0.92, 1.05, 0.85];      // balance y asimetría de flujo entre cilindros / bancadas
  // resonador de 2 polos (paso banda) con frecuencia y Q
  const res = (f, q) => ({ f, q, y1: 0, y2: 0 });
  const fs = 1 - 0.15 * low;
  const R = [res(360 * fs, 1.9), res(860 * fs, 1.8), res(1900 * fs, 1.4), res(150 * fs, 1.4), res(80, 1.6)];
  const RG = new Float32Array(R.length);
  // Los formantes fijos se calculan una sola vez, fuera del hilo de renderizado por bloques.
  function tune(r) {
    const w = 2 * Math.PI * r.f / sr, pole = Math.exp(-w / (2 * r.q));
    r.a1 = -2 * pole * Math.cos(w);
    r.a2 = pole * pole;
    r.b = (1 - pole) * (48000 / sr);
  }
  if (opt.racing) {
    // Resonancias de los colectores y de la caja de admisi?n.
    R[1].f = opt.v8 ? 1120 : 710;
    R[2].f = opt.v8 ? 2350 : 1540;
  }
  R.forEach(tune);
  // medio orden (media frecuencia de encendido): el «bramido» grave del escape de un V6, que sigue a las vueltas
  const half = res(200, 2.2);
  const comb = new Float32Array(Math.round(sr * 0.01)); let cw = 0;
  let combLp = 0;
  // Presi?n desigual en el colector y vibraci?n transmitida al chasis.
  // El ciclo completo sigue dos vueltas del cig?e?al, incluso durante reducciones.
  let firing = 1, pressure = 1, body = 0, rasp = 0;
  const bodyRate = 1 - Math.exp(-2 * Math.PI * 330 / sr);
  let phase = 0, env = 0, nEnv = 0, lp = 0, last = 0, dc = 0, next = 0;
  return function process(out, n, rpm, load, cut) {
    const cycleHz = rpm * (opt.v8 ? 1.35 : 1) / 120;                          // ciclo de 4 tiempos = 2 vueltas
    const fire = cycleHz * cyl.length;
    const tau = Math.max(0.0006, (0.35 + 0.22 * load) / fire); // pulso con mayor masa acústica bajo carga
    const dEnv = Math.exp(-1 / (sr * tau)), dNoise = Math.exp(-1 / (sr * 0.0013));
    const bright = opt.racing ? .28 + .28 * load : 0.18 + 0.15 * load;                  // brillo controlado con gas para evitar silbido de sintetizador
    // Ganancias de formantes: con gas dominan los subgraves y cuerpo (80 y 150 Hz)
    RG[0] = 0.80 - 0.10 * load;
    RG[1] = 0.45 - 0.25 * load;
    RG[2] = (0.22 - 0.12 * load) * (1 - 0.4 * low);
    RG[3] = 0.60 + 0.45 * load;
    RG[4] = 0.90 + 0.55 * load;
    if (opt.racing) {
      RG[1] = .65 + .57 * load;
      RG[2] = .72 + 1.6 * load;
      RG[3] *= .44;
      RG[4] *= .20;
    }
    half.f = Math.min(900, fire * 0.5);
    tune(half);
    // Al acercarse en TV el Doppler puede llevar el tono por encima de 20.000 rpm.
    const dly = sr * Math.max(0.0007, 0.0016 + 0.0022 * (1 - (rpm - 4000) / 9000));
    for (let i = 0; i < n; i++) {
      // Micro-irregularidad torsional / combustión estocástica bajo carga
      const jitter = (rnd() * 2 - 1) * 0.008 * load;   // (con 0,024 las explosiones salían a destiempo: petardeaba con gas)
      // (org) deriva lenta de las vueltas: el motor nunca va a un régimen exacto (paseo aleatorio amortiguado, ~±0,4 %)
      if (org) { wobV += (rnd() * 2 - 1) * 0.0000014 * org - wob * 0.00001 - wobV * 0.002; wob += wobV; }
      phase += (cycleHz * (1 + jitter + wob)) / sr;
      if (phase >= 1) phase -= 1;
      const k = Math.floor(phase * cyl.length);
      if (k !== next) {
        next = k;
        if (opt.classic) firing = .65 + .7 * rnd();
        if (opt.grave && k === 0) pressure = .4 + 1.2 * rnd();
        // explosión: fuerza según gas; en corte de encendido no hay
        const onLoad = 0.28 + 0.72 * load;
        // las dos bancadas no suenan igual (escapes de distinta longitud): esa alternancia es la que da energía a media
        // frecuencia de encendido, el tono grave que se oye por debajo del aullido
        const bank = k % 2 ? 1 - 0.26 * load : 1 + 0.26 * load;
        let a = cyl[k] * bank * onLoad * (0.90 - 0.08 * org + (0.20 + 0.16 * org) * rnd()) * (1 - cut);
        // (14/10: sin petardeo en retención: explosiones sueltas de 1,3-1,9 veces una normal que sonaban a chisporroteo)
        env += a;
        nEnv += a * (0.35 + 0.5 * (1 - load) + 0.28 * load);
      }
      // Textura mecánica / raspado de combustión
      const noise = (rnd() * 2 - 1) * nEnv;
      const x = env + noise * (opt.racing ? .21 : 0.50 + 0.18 * load);
      env *= dEnv; nEnv *= dNoise;
      lp += bright * (x - lp);
      let y = lp * (0.32 + 0.06 * (1 - load));
      for (let r = 0; r < R.length; r++) {
        const Z = R[r], v = Z.b * lp - Z.a1 * Z.y1 - Z.a2 * Z.y2;
        Z.y2 = Z.y1; Z.y1 = v; y += v * RG[r];
      }
      { const v = half.b * lp - half.a1 * half.y1 - half.a2 * half.y2; half.y2 = half.y1; half.y1 = v; y += v * (1.0 + 0.35 * low) * load; }
      // (org) soplido de admisión y turbo: ruido en banda media-alta que sube con el gas y las vueltas
      if (org) { const nz = rnd() * 2 - 1; wl += 0.18 * (nz - wl); wb += 0.02 * (wl - wb); whoosh += 0.0005 * ((0.15 + 0.85 * load) * Math.min(1, rpm * (opt.v8 ? 1.35 : 1) / 12000) - whoosh); y += (wl - wb) * whoosh * 0.9 * org; }   // (sin gas, nada: la retención gustaba como estaba)
      // Tubo de escape con amortiguación de agudos en la realimentación
      const rp = cw - dly, i0 = Math.floor(rp), fr = rp - i0, L = comb.length;
      const del = comb[(i0 + L) % L] * (1 - fr) + comb[(i0 + 1 + L) % L] * fr;
      const combDamp = 0.22 + 0.48 * (1 - load);
      combLp += combDamp * (del - combLp);
      const fbGain = 0.28 * (1 - 0.35 * load);
      const yc = y + fbGain * combLp;
      comb[cw] = yc; cw = cw + 1 >= L ? 0 : cw + 1;
      // Quitar continua y saturación analógica suave
      dc += 0.0015 * (yc - dc);
      const dry = yc - dc;
      const drive = 0.20 - 0.10 * load;
      const s = Math.tanh(dry * drive);
      if (opt.grave) {
        // Dos pulsos desiguales por ciclo. La turbulencia se concentra en el ataque.
        const a = 1 - phase, b = phase < .5 ? .5 - phase : 1.5 - phase;
        const a3 = a * a * a, b3 = b * b * b;
        const pulse = a3 * a3 + .42 * b3 * b3;
        rasp += bodyRate * (noise - rasp);
        const push = (pulse - 1.42 / 7) * pressure + 1.65 * rasp;
        body += bodyRate * (push - body);
        last = .30 * s + .55 * Math.tanh((body + .19 * rasp) * (1.35 + 2.4 * load) * (1 - cut));
        if (opt.classic) {
          // Colectores del V8. Cuatro pulsos por bancada y ciclo, con
          // el segundo escape desfasado medio encendido. Conservar el grano al soltar gas.
          const bankPhase = 4 * phase - Math.floor(4 * phase);
          const u = 1 - bankPhase, v = bankPhase < .5 ? .5 - bankPhase : 1.5 - bankPhase;
          const pipes = u ** 4 + .29 * v ** 4 - .258;
          const bark = pipes * (firing + .45 * (pressure - 1) + .62 * rasp);
          const exhaust = Math.tanh((bark + .16 * noise) * (2 + 1.8 * load));
          last = .77 * last + (.16 + .14 * load) * exhaust * (1 - cut);
        }
      } else last = s * .80;
      out[i] = last;
    }
    return last;
  };
}
