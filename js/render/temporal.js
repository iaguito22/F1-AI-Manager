// Reconstrucción temporal: la escena se dibuja con menos píxeles y sin MSAA, moviendo la cámara una fracción de píxel en cada
// fotograma, y aquí se junta con lo ya acumulado hasta tener la imagen a resolución completa. Cada píxel se busca donde estaba en el
// fotograma anterior (cámara y coches); lo que ya no encaja con lo que hay alrededor se recorta, para que no deje estela.
// Lo usa render/post.js cuando Q.taa (lado de la escena respecto a la pantalla, 0..1) no es cero.
import * as THREE from 'three';

export const CARS = 24;   // los 22, el safety car y el fantasma
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

// Lo que en la escena depende del tamaño del píxel se calcula para el de la pantalla: texturas con el detalle de la imagen final y
// líneas con su grosor. Se hace al compilar, así que vale la escala con la que se cargó el juego.
export function finePixels(renderer, S) {
  const gl = renderer.getContext(), create = gl.createShader, source = gl.shaderSource, frag = new WeakSet(), bias = Math.log2(S).toFixed(3);
  gl.createShader = function (t) { const s = create.call(gl, t); if (t === gl.FRAGMENT_SHADER && s) frag.add(s); return s; };
  gl.shaderSource = function (s, src) { source.call(gl, s, frag.has(s) ? fine(src, S, bias) : src); };
}
export function fine(src, S, bias) {
  if (/#define texture2D\( ?t, ?u ?\)/.test(src)) return src;   // (los pasos de pantalla completa)
  const cuts = []; let out = '', at = 0; const re = /\btexture(?:2D)?\s*\(/g; let m;
  while ((m = re.exec(src))) {   // con dos argumentos: se añade el sesgo como tercero
    let d = 1, commas = 0, i = re.lastIndex; for (; i < src.length && d; i++) { const c = src[i]; if (c === '(' || c === '[') d++; else if (c === ')' || c === ']') d--; else if (c === ',' && d === 1) commas++; }
    if (d || commas !== 1) continue; cuts.push(i - 1);
  }
  cuts.sort((a, b) => a - b); for (const i of cuts) { out += src.slice(at, i) + ', ' + bias; at = i; } out += src.slice(at);
  return out.replace(/gDx = dFdx\(P\); gDy = dFdy\(P\);/, (x) => x.replace(/dFd[xy]\(P\)/g, `$& * ${S.toFixed(3)}`)).replace(/^(#version[^\n]*\n)?/, `$&#define fwidth( x ) ( fwidth( x ) * ${S.toFixed(3)} )\n`);
}

// Lo que dura menos de lo que se acumula (gotas, chispas) no puede entrar en la mezcla, porque se borraría: con la reconstrucción
// puesta se pinta después, ya a resolución completa, mirando en su sombreador la profundidad de la escena.
const LATE = { list: [], tTras: { value: null }, tHumo: { value: null }, uTras: { value: new THREE.Vector4() } };
export function despues(mesh) {
  const m = mesh.material; Object.assign(m.uniforms, { tTras: LATE.tTras, tHumo: LATE.tHumo, uTras: LATE.uTras }); LATE.list.push(mesh);
  m.fragmentShader = 'uniform highp sampler2D tTras; uniform sampler2D tHumo; uniform vec4 uTras;\n' + m.fragmentShader.replace('void main() {', 'void pinta() { if ( uTras.z != 0.0 && ( textureLod( tTras, gl_FragCoord.xy * uTras.xy, 0.0 ).r - gl_FragCoord.z ) * uTras.z > 0.0 ) discard;') + `
    void main() { pinta(); if ( uTras.w > 0.0 ) gl_FragColor *= 1.0 - clamp( textureLod( tHumo, gl_FragCoord.xy * uTras.xy, 0.0 ).a, 0.0, 1.0 ); }   // lo que levantan los coches va por delante`; return mesh;
}
const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };

export class Temporal {
  constructor(post, mk, DEPTH) {
    this.post = post; this.n = 0; this.j = new THREE.Vector2(); this.j1 = new THREE.Vector2(); this.j2 = new THREE.Vector2(); this.nAnt = 0; this.P = null; this.mas = [];   // mas: otros coches que no están en la lista del render
    const T = (v = null) => ({ value: v }), V2 = () => ({ value: new THREE.Vector2() }), M4 = () => ({ value: new THREE.Matrix4() }), mats = () => ({ value: Array.from({ length: CARS }, () => new THREE.Matrix4()) });
    // de dónde viene cada píxel, en pantallas. Manda lo más cercano de alrededor: el borde de un coche va con el coche
    this.mMove = mk({ ...post.U, tD: T(), uJ: V2(), uTx: V2(), uPP: V2(), uM: M4(), uCI: mats(), uCM: mats(), uCC: { value: Array.from({ length: CARS }, () => new THREE.Vector3()) }, uMv: { value: new Float32Array(CARS) }, uN: T(0), uFoc: T(-1), uHero: T(1), uVol: T(0), uVI: M4(), uVM: M4() }, `uniform float uMv[ ${CARS} ]; uniform int uVol, uFoc; uniform float uHero; uniform mat4 uVI, uVM; uniform highp sampler2D tD; uniform vec2 uJ, uTx, uPP; uniform mat4 uM, uCI[ ${CARS} ], uCM[ ${CARS} ]; uniform vec3 uCC[ ${CARS} ]; uniform int uN; ${DEPTH}
      void main() { ivec2 p = ivec2( gl_FragCoord.xy ), hi = textureSize( tD, 0 ) - 1, b = p; float s = uRev > 0.5 ? 1.0 : -1.0, d = texelFetch( tD, p, 0 ).r;
        for ( int i = 0; i < 4; i ++ ) { ivec2 q = clamp( p + ivec2( i & 1, i >> 1 ) * 2 - 1, ivec2( 0 ), hi ); float e = texelFetch( tD, q, 0 ).r; if ( ( e - d ) * s > 0.0 ) { d = e; b = q; } }
        { float z0 = lin( texelFetch( tD, p, 0 ).r ); if ( lin( d ) > z0 * 0.93 - 0.03 ) { d = texelFetch( tD, p, 0 ).r; b = p; } }   // (en el mismo plano, cada uno lo suyo: el suelo de al lado va a otra velocidad)
        vec2 uv = ( vec2( b ) + 0.5 ) * uTx - uJ; float z = min( lin( d ), 60000.0 ); vec4 v = vec4( vpos( uv, z ), 1.0 ); vec3 q = ( uM * v ).xyz; float hk = 1.0; bool zona = false;   // hk: cuánto desenfoque de movimiento le toca
        for ( int i = 0; i < ${CARS}; i ++ ) { if ( i >= uN ) break; vec3 c = v.xyz - uCC[ i ]; float r2 = dot( c, c ); if ( r2 < 64.0 && uMv[ i ] > 0.5 ) zona = true; if ( r2 > 17.0 ) continue; vec3 l = ( uCI[ i ] * v ).xyz; if ( abs( l.x ) < 1.15 && l.y > 0.03 && l.y < 1.35 && abs( l.z ) < 3.9 ) { q = ( uCM[ i ] * v ).xyz; if ( i == uFoc ) hk = uHero; break; } }
        if ( uVol > 0 && z < 1.5 ) { vec3 l = abs( ( uVI * v ).xyz ); if ( l.x < 0.155 && l.y < 0.1 && l.z < 0.07 ) q = ( uVM * v ).xyz; }   // el volante y las manos, a bordo
        q.z = min( q.z, -0.02 ); if ( zona && hk > 0.98 ) hk = 2.0;   // distinto de 1: hay un coche cerca
        gl_FragColor = vec4( uv - ( q.xy * uPP / - q.z * 0.5 + 0.5 ), z, hk ); }`);
    this.mTaa = mk({ tC: T(), tM: T(), tH: T(), tC1: T(), tC2: T(), tM1: T(), tM2: T(), uJ: V2(), uJ1: V2(), uJ2: V2(), uAnt: T(0), uLo: V2(), uHi: V2(), uHas: T(0) }, `uniform sampler2D tC, tH, tC1, tC2; uniform highp sampler2D tM, tM1, tM2; uniform vec2 uJ, uJ1, uJ2, uLo, uHi; uniform float uHas, uAnt;
      vec3 to( vec3 c ) { c = max( c, vec3( 0.0 ) ); c /= 1.0 + max( c.r, max( c.g, c.b ) ); return vec3( dot( c, vec3( 0.25, 0.5, 0.25 ) ), 0.5 * ( c.r - c.b ), dot( c, vec3( -0.25, 0.5, -0.25 ) ) ); }
      vec3 from( vec3 y ) { float t = y.x - y.z; vec3 c = max( vec3( t + y.y, y.x + y.z, t - y.y ), vec3( 0.0 ) ); return c / max( 1.0 - max( c.r, max( c.g, c.b ) ), 0.01 ); }
      vec4 hist( vec2 uv ) {   // Catmull-Rom con cinco lecturas: conserva el detalle aunque la imagen se desplace
        vec2 p = uv * uHi, c = floor( p - 0.5 ) + 0.5, f = p - c, w0 = f * ( -0.5 + f * ( 1.0 - 0.5 * f ) ), w1 = 1.0 + f * f * ( -2.5 + 1.5 * f ), w2 = f * ( 0.5 + f * ( 2.0 - 1.5 * f ) ), w3 = f * f * ( -0.5 + 0.5 * f ), w = w1 + w2, a = ( c - 1.0 ) / uHi, b = ( c + w2 / w ) / uHi, d = ( c + 2.0 ) / uHi;
        vec4 m = texture2D( tH, b ); float k0 = w.x * w0.y, k1 = w0.x * w.y, k2 = w.x * w.y, k3 = w3.x * w.y, k4 = w.x * w3.y;
        return vec4( to( max( ( texture2D( tH, vec2( b.x, a.y ) ).rgb * k0 + texture2D( tH, vec2( a.x, b.y ) ).rgb * k1 + m.rgb * k2 + texture2D( tH, vec2( d.x, b.y ) ).rgb * k3 + texture2D( tH, vec2( b.x, d.y ) ).rgb * k4 ) / ( k0 + k1 + k2 + k3 + k4 ), vec3( 0.0 ) ) ), m.a ); }
      // límites de color alrededor de un punto en uno de los dos fotogramas anteriores
      bool ant( sampler2D t, highp sampler2D tm, vec2 q, float g, float zm, inout vec3 lo, inout vec3 up ) {
        ivec2 b = ivec2( floor( q ) ), hi = ivec2( uLo ) - 1; vec4 a = texelFetch( tm, clamp( b, ivec2( 0 ), hi ), 0 ); if ( abs( a.w - 1.0 ) > 0.01 || a.z < zm && length( a.xy * uHi ) > 1.0 ) return false; vec3 m = vec3( 0.0 ), m2 = m, mn = vec3( 9.0 ), mx = vec3( -9.0 );
        for ( int i = 0; i < 5; i ++ ) { vec3 c = to( texelFetch( t, clamp( b + ( i < 1 ? ivec2( 0 ) : i < 3 ? ivec2( i * 2 - 3, 0 ) : ivec2( 0, i * 2 - 7 ) ), ivec2( 0 ), hi ), 0 ).rgb ); m += c; m2 += c * c; mn = min( mn, c ); mx = max( mx, c ); }
        m /= 5.0; vec3 sd = sqrt( max( m2 / 5.0 - m * m, 0.0 ) ); lo = min( lo, max( m - sd * g, mn - 0.002 ) ); up = max( up, min( m + sd * g, mx + 0.002 ) ); return true; }
      void main() {
        vec2 q = ( vUv + uJ ) * uLo, r = uHi / uLo; ivec2 b = ivec2( floor( q ) ), hi = ivec2( uLo ) - 1; vec3 v0 = texelFetch( tM, clamp( b, ivec2( 0 ), hi ), 0 ).xyz, v1 = texture2D( tM, q / uLo ).xyz; vec2 v = abs( v1.z - v0.z ) < 0.04 * v0.z ? v1.xy : v0.xy;
        vec3 s = vec3( 0.0 ), s0 = vec3( 0.0 ), m = vec3( 0.0 ), m2 = vec3( 0.0 ), mn = vec3( 9.0 ), mx = vec3( -9.0 ); float w = 1e-5, w0 = 1e-5, best = 0.0, re = 0.0;
        for ( int i = 0; i < N; i ++ ) { ivec2 o = N > 5 ? ivec2( i % 3, i / 3 ) - 1 : i < 1 ? ivec2( 0 ) : i < 3 ? ivec2( i * 2 - 3, 0 ) : ivec2( 0, i * 2 - 7 ); vec4 t = texelFetch( tC, clamp( b + o, ivec2( 0 ), hi ), 0 ); vec3 c = to( t.rgb ); vec2 d = vec2( b + o ) + 0.5 - q, e = d * r; float k = exp( -2.29 * dot( e, e ) ), k0 = exp( -1.4 * dot( d, d ) );
          s += c * k; w += k; s0 += c * k0; w0 += k0; best = max( best, k ); re += t.a * k0; m += c; m2 += c * c; mn = min( mn, c ); mx = max( mx, c ); }
        s0 /= w0; re = clamp( re / w0, 0.0, 1.0 ); vec2 u = vUv - v;
        if ( uHas < 0.5 || min( u.x, u.y ) < 0.0 || max( u.x, u.y ) > 1.0 ) { gl_FragColor = vec4( from( s0 ), best * 0.25 / 16.0 ); return; }
        m /= float( N ); vec3 sd = sqrt( max( m2 / float( N ) - m * m, 0.0 ) ); float still = 1.0 - clamp( length( v * uHi ) * 0.5, 0.0, 1.0 ); vec4 h = hist( u ); float g = mix( 1.35, 1.7, still );
        vec3 lo = max( m - sd * g, mn - 0.002 ), up = min( m + sd * g, mx + 0.002 );
        // una raya más fina que el píxel no sale en todos los fotogramas: sin mirar los dos de antes, el recorte la borraría.
        // Donde hay o acaba de haber un coche no se hace: dejaría estela. Tampoco si antes tapaba ese punto algo más
        // cercano (zm) que se mueve en la imagen: un techo o un poste se repetiría sobre el cielo
        float zm = v0.z * 0.85;
        if ( uAnt > 0.5 && abs( texelFetch( tM, clamp( b, ivec2( 0 ), hi ), 0 ).w - 1.0 ) < 0.01 && ant( tC1, tM1, ( u + uJ1 ) * uLo, g, zm, lo, up ) && uAnt > 1.5 ) ant( tC2, tM2, ( u - v + uJ2 ) * uLo, g, zm, lo, up );
        vec3 c = 0.5 * ( lo + up ), e = 0.5 * ( up - lo ) + 1e-4, a = abs( ( h.rgb - c ) / e ); float cl = max( a.x, max( a.y, a.z ) ); vec3 hc = cl > 1.0 ? c + ( h.rgb - c ) / cl : h.rgb;
        float n = h.a * 16.0 * mix( 1.0, 0.6, clamp( cl - 1.5, 0.0, 2.0 ) * 0.5 ), n1 = min( n + best, mix( 8.0, 12.0, still ) ), k = clamp( best / max( n1, 1e-3 ), 0.0, 1.0 );
        vec3 cur = mix( s0, s / w, smoothstep( 0.5, 3.0, n ) * smoothstep( 0.0, 0.2, best ) ); k = max( k, re * 0.85 ); cur = mix( cur, s0, re );
        gl_FragColor = vec4( from( mix( hc, cur, k ) ), n1 / 16.0 ); }`, { N: 5 });
    this.mCopy = mk({ tC: T() }, 'uniform sampler2D tC; void main() { gl_FragColor = texelFetch( tC, ivec2( gl_FragCoord.xy ), 0 ); }');
    this.VI = new THREE.Matrix4(); this.pv = new THREE.Matrix4(); this.pp = new THREE.Vector2(); this.cars = new Map(); this.wheels = new WeakMap(); this.vol = null; this.volM = new THREE.Matrix4();
  }
  // mueve la cámara dentro del píxel mientras dibuja f
  jitter(camera, f) {
    const p = this.post, S = p.Q.taa, N = Math.min(32, Math.ceil(8 / (S * S))), e = camera.projectionMatrix.elements, a = e[8], b = e[9], late = this.late = LATE.list.filter(shown), i = this.n++ % N + 1; this.j.set((halton(i, 2) - 0.5) / p.lw, (halton(i, 3) - 0.5) / p.lh);
    e[8] -= this.j.x * 2; e[9] -= this.j.y * 2; for (const o of late) o.visible = false; try { f(); } finally { e[8] = a; e[9] = b; for (const o of late) o.visible = true; }
  }
  run(camera, cars, cut, dt) {
    const p = this.post, P = camera.projectionMatrix.elements, u = this.mMove.uniforms, cw = camera.matrixWorld, vi = camera.matrixWorldInverse; let n = 0, near = 160000; u.uFoc.value = -1; u.uHero.value = 1;
    // las matrices se juntan aquí, con toda la precisión: en la tarjeta, lejos del origen, no llegaría al píxel
    if (!p.hasPrev || cut) { this.has = false; this.cars.clear(); }
    u.uM.value.multiplyMatrices(this.pv, cw); u.uPP.value.copy(this.pp); u.uJ.value.copy(this.j); u.uTx.value.set(1 / p.lw, 1 / p.lh); u.tD.value = p.hdr.depthTexture;
    const all = this.mas.length ? [...cars || [], ...this.mas] : cars || [];
    for (const r of all) {
      let o = this.cars.get(r); const d = r.position.distanceToSquared(camera.position); if (r.visible && n < CARS && d < 360000) {
        if (d < near && !this.mas.includes(r)) { near = d; u.uFoc.value = n; u.uHero.value = p.Q.mb ? p.heroBlur(r, camera, dt) : 1; }
        const l = u.uCI.value[n].copy(r.matrixWorld).invert().multiply(cw); u.uMv.value[n] = o && Math.hypot(o.elements[12] - r.matrixWorld.elements[12], o.elements[14] - r.matrixWorld.elements[14]) < 0.02 ? 0 : 1; u.uCC.value[n].setFromMatrixPosition(r.matrixWorld).applyMatrix4(vi); u.uCM.value[n].multiplyMatrices(this.pv, o || r.matrixWorld).multiply(l); n++; }
      if (!o) this.cars.set(r, o = new THREE.Matrix4()); o.copy(r.matrixWorld);
    }
    let vol = null; for (const r of cars || []) if (r.visible && r.position.distanceToSquared(camera.position) < 3) { let w = this.wheels.get(r); if (w === undefined) this.wheels.set(r, w = r.getObjectByName('volante') || null); if (w) { vol = w; break; } }
    u.uVol.value = vol && vol === this.vol ? 1 : 0; if (vol) { if (u.uVol.value) u.uVM.value.multiplyMatrices(this.pv, this.volM).multiply(u.uVI.value.copy(vol.matrixWorld).invert().multiply(cw)); this.volM.copy(vol.matrixWorld); } this.vol = vol;
    u.uN.value = n; p.moves.unshift(p.moves.pop()); p.move = p.moves[0]; p.pass(this.mMove, p.move);
    const t = this.mTaa.uniforms; t.tC.value = p.low.texture; t.tM.value = p.move.texture; t.tH.value = p.hist[0].texture; t.uJ.value.copy(this.j); t.uLo.value.set(p.lw, p.lh); t.uHi.value.set(p.w, p.h); t.uHas.value = this.has ? 1 : 0; t.uAnt.value = this.has ? this.nAnt : 0; t.tC1.value = p.lows[1].texture; t.tC2.value = p.lows[2].texture; t.tM1.value = p.moves[1].texture; t.tM2.value = p.moves[2].texture; t.uJ1.value.copy(this.j1); t.uJ2.value.copy(this.j2);
    p.pass(this.mTaa, p.hist[1]); p.hist.reverse(); this.nAnt = this.has ? Math.min(2, this.nAnt + 1) : 1; this.j2.copy(this.j1); this.j1.copy(this.j); p.lows.unshift(p.lows.pop()); p.low = p.lows[0];
    this.mCopy.uniforms.tC.value = p.hist[0].texture; p.pass(this.mCopy, p.col);
    if (this.late?.length) {
      const S = p.sceneRef, all = S.children, auto = S.matrixWorldAutoUpdate; LATE.tTras.value = p.hdr.depthTexture; LATE.uTras.value.set(1 / p.w, 1 / p.h, p.rev ? 1 : -1, p.soft?.shown ? 1 : 0); LATE.tHumo.value = p.soft?.shown || null; S.children = this.late; S.matrixWorldAutoUpdate = false;
      try { p.r.setRenderTarget(p.col); p.r.render(S, camera); } finally { S.children = all; S.matrixWorldAutoUpdate = auto; LATE.uTras.value.z = LATE.uTras.value.w = 0; }
    }
    this.pv.copy(vi); this.pp.set(P[0], P[5]); this.has = true;
  }
}
