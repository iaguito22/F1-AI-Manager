// Torres y bloques de Bahía Neón. La forma se construye aquí (plantas en cruz, con chaflán o redondeadas, retranqueos,
// miradores, pilastras, coronaciones, azoteas) y la fachada la resuelve un sombreador que trabaja en metros: huecos hundidos,
// terrazas, muro cortina con sus forjados, salas con techo, luminarias y fondo, y cristal que refleja la ciudad.
import * as THREE from 'three';
import { Geo, M, LAYER } from './geo.js';
import { surfaces, LIT_F, cityMaterial } from './surf.js';
import { REFL } from './water.js';

export const F = { cortina: 0, balcon: 1, hueco: 2, aletas: 3, viejo: 4, zocalo: 5, lamas: 6, liso: 7, vestibulo: 8 };

// ---------------------------------------------------------------- sombreador
const PARS = /* glsl */`
precision highp sampler2DArray; uniform sampler2DArray uSA, uSB; uniform vec4 uSI[NL_]; uniform float uTime; ${LIT_F}
varying vec3 vWP; varying vec2 vQ; flat varying vec4 vA, vB; varying vec4 vC; flat varying vec3 vFN;
vec3 fEmi, fCol; float fRough;
float ch( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float cn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( ch( i ), ch( i + vec2( 1, 0 ) ), f.x ), mix( ch( i + vec2( 0, 1 ) ), ch( i + vec2( 1, 1 ) ), f.x ), f.y ); }
// parte del píxel (de ancho w) que cae en la franja [a, b] que se repite cada P: sin dientes ni centelleo a cualquier distancia
float ti( float t, float A, float B ) { return floor( t ) * ( B - A ) + clamp( fract( t ) - A, 0.0, B - A ); }
float pulso( float x, float a, float b, float P, float w ) { w = max( w, 1e-3 ); return clamp( ( ti( ( x + w * 0.5 ) / P, a / P, b / P ) - ti( ( x - w * 0.5 ) / P, a / P, b / P ) ) * P / w, 0.0, 1.0 ); }
vec3 tempe( float h ) { return h < 0.34 ? vec3( 1.0, 0.63, 0.33 ) : h < 0.72 ? vec3( 1.0, 0.76, 0.5 ) : h < 0.93 ? vec3( 1.0, 0.88, 0.72 ) : vec3( 0.84, 0.93, 1.0 ); }
// lo que se ve en el cristal: cielo, resplandor del horizonte y las torres de enfrente con sus luces
vec3 reflejo( vec3 R, float w ) {
  vec3 c = mix( vec3( 0.075, 0.060, 0.056 ), vec3( 0.008, 0.012, 0.022 ), smoothstep( 0.0, 0.55, R.y ) );
  float az = atan( R.x, R.z ) * 7.0, i = floor( az ), h = 0.05 + 0.34 * ch( vec2( i, 3.0 ) ) * ch( vec2( i, 8.0 ) );
  float k = smoothstep( h + 0.012, h - 0.012, R.y ) * step( -0.02, R.y );
  vec2 g = vec2( az * 7.0, R.y * 58.0 ); float on = step( 0.62, ch( floor( g ) + i ) ) * step( 0.2, fract( g.x ) ) * step( 0.35, fract( g.y ) );
  c = mix( c, vec3( 0.022, 0.021, 0.024 ) + vec3( 1.0, 0.74, 0.46 ) * mix( on * 0.34, 0.06, clamp( w * 2.0, 0.0, 1.0 ) ), k );
  return mix( vec3( 0.15, 0.105, 0.07 ), c, smoothstep( -0.22, -0.01, R.y ) );
}
// sala vista por la ventana: caja B (ancho, alto, fondo), p en el plano del cristal, d hacia dentro. ofi: oficina con luminarias en el techo
vec3 sala( vec2 p, vec3 d, vec3 B, vec3 luz, vec2 id, float ofi, float w ) {
  vec3 s = vec3( d.x < 0.0 ? -1.0 : 1.0, d.y < 0.0 ? -1.0 : 1.0, 1.0 ), a = max( abs( d ), vec3( 1e-3 ) );
  float tx = ( d.x > 0.0 ? B.x - p.x : p.x ) / a.x, ty = ( d.y > 0.0 ? B.y - p.y : p.y ) / a.y, tz = B.z / a.z, t = max( 0.0, min( tx, min( ty, tz ) ) ); vec3 q = vec3( p + d.xy * t, d.z * t );
  float h1 = ch( id + 1.7 ), h2 = ch( id * 1.3 + 5.1 ), h3 = ch( id * 2.1 + 9.4 ); w *= 1.0 + t * 0.15;
  bool tienda = ofi > 1.5; vec3 muro = ofi > 0.5 ? mix( vec3( 0.62, 0.6, 0.57 ), vec3( 0.42, 0.36, 0.3 ), step( 0.7, h1 ) ) : mix( vec3( 0.66, 0.58, 0.46 ), vec3( 0.5, 0.52, 0.5 ), h1 ), c;
  if ( ty <= tx && ty <= tz ) {
    if ( d.y > 0.0 ) {
      if ( ofi > 0.5 ) { float L = h2 < 0.6 ? pulso( q.x, 0.5, 1.7, 2.4, w ) * pulso( q.z, 0.7, 1.0, 2.0, w ) : pulso( q.z, 0.6, 0.76, 2.4, w ) * 0.9; c = vec3( 0.36 ) + 5.5 * L; }
      else { float r = length( q.xz - B.xz * vec2( 0.5, 0.42 ) ); c = vec3( 0.3 ) + 0.8 * exp( -r * r * 0.9 ) + 6.0 * smoothstep( 0.24 + w, 0.16, r ); }
    } else c = mix( vec3( 0.13, 0.1, 0.075 ), vec3( 0.16 ), ofi );
  } else if ( ofi > 1.2 ) { float u = tz <= tx ? q.x : q.z; c = muro * 0.62;
    if ( tienda ) {                                                   // estanterías con género, un cartel al fondo y luz rasante
      float fy = q.y / 0.46, fx = u / 0.17; vec2 g = vec2( floor( fx ), floor( fy ) ); float hp = ch( g + id * 3.0 ), cerca = 1.0 - smoothstep( 0.05, 0.16, w ); vec3 gen = mix( vec3( 0.55, 0.42, 0.3 ), 0.18 + 0.7 * vec3( ch( g + 1.3 ), ch( g * 1.7 + 2.0 ), ch( g * 2.3 + 5.0 ) ) * vec3( 1.0, 0.86, 0.72 ), cerca );
      float est = step( q.y, 2.3 ) * step( 0.12, fract( u * 0.31 + h1 ) ); c = mix( c, mix( vec3( 0.1 ), gen, step( fract( fy ), 0.35 + 0.5 * hp ) * step( 0.08, fract( fx ) ) * cerca + ( 1.0 - cerca ) * 0.6 ), est ); c *= 0.55 + 0.8 * exp( -abs( q.y - B.y * 0.72 ) * 0.9 );
    } else if ( ofi > 1.2 ) {                                          // portal: aplacado de piedra, bañadores de luz y mostrador
      float pn = pulso( u, 0.0, 0.03, 1.2, w ), sc = abs( fract( u / 2.4 + h3 ) - 0.5 ) * 2.4; c = mix( vec3( 0.42, 0.33, 0.24 ), vec3( 0.34, 0.33, 0.32 ), step( 0.5, ch( vec2( vA.y * 9.0, 4.0 ) ) ) ) * ( 0.8 + 0.4 * cn( vec2( u * 1.3, q.y * 0.5 ) + h1 * 9.0 ) ) * ( 1.0 - 0.5 * pn ) * ( 0.2 + 1.5 * exp( -sc * sc * 3.5 ) * exp( -( B.y - q.y ) * 0.42 ) ); c = mix( c, vec3( 0.05, 0.04, 0.035 ), step( abs( q.x / B.x - 0.5 ), 0.3 ) * step( tz, tx ) * step( q.y, 1.1 ) * step( 0.45, h2 ) );
    }
  } else if ( tz <= tx ) {
    c = muro * 0.62; float x = q.x / B.x;
    if ( ofi > 0.5 ) { float m = floor( q.x / 1.6 ), hh = 0.9 + 0.7 * ch( vec2( m, h3 * 31.0 ) ); c *= mix( 1.0, 0.42, smoothstep( hh + w, hh - w, q.y ) ); c *= 1.0 - 0.5 * step( abs( x - 0.2 - 0.6 * h3 ), 0.45 / B.x ) * step( q.y, 2.1 ); }
    else { c *= 1.0 - 0.6 * step( abs( x - 0.25 - 0.5 * h2 ), 0.16 + 0.1 * h3 ) * step( q.y, 0.8 + 1.2 * h1 ); c = mix( c, vec3( h1, h2, h3 ) * 0.3, step( abs( x - 0.72 + 0.4 * h2 ), 0.09 ) * step( abs( q.y - 1.6 ), 0.28 ) * step( 0.4, h3 ) ); }
  } else c = muro * 0.5;
  // muebles contra la ventana, a contraluz
  { vec2 g = p + d.xy * ( 0.9 / a.z ); float m = floor( g.x / ( ofi > 0.5 ? 1.5 : 1.1 ) ), hh = ( ofi > 0.5 ? 0.72 : 0.5 ) + 0.5 * step( 0.55, ch( vec2( m, h2 * 17.0 ) ) ) * ch( vec2( m, 4.0 + h1 ) ); if ( tz > 0.9 / a.z ) c *= mix( 1.0, 0.3, smoothstep( hh + w, hh - w, g.y ) * step( 0.3, ch( vec2( m, 7.0 + h3 * 9.0 ) ) ) ); }
  return c * luz * mix( 0.45, 1.05, clamp( q.y / B.y, 0.0, 1.0 ) ) * mix( 1.0, 0.6, clamp( q.z / 9.0, 0.0, 1.0 ) );
}
// cristal: p, posición en la sala; pan, identificador de la hoja (cada una con su pequeña inclinación)
vec3 vidrio( vec2 p, vec3 d, vec3 B, vec2 id, vec2 pan, float ofi, float lit, vec3 I, vec3 N, vec3 Tg, float w ) {
  float h1 = ch( id * 1.9 + 3.3 ), h2 = ch( id * 2.7 + 6.1 ), on = step( 1.0 - lit, ch( id * 3.7 + 2.2 ) ); vec3 e = vec3( 0.004, 0.0045, 0.005 );
  float edif = ch( vec2( vA.y * 7.7, 2.0 ) ); vec3 luz = tempe( ofi > 0.5 ? 0.3 + 0.56 * edif + 0.12 * h1 : h1 * ( h2 > 0.9 ? 1.0 : 0.86 ) ); float nivel = ofi > 1.2 ? 0.9 : ofi > 0.5 ? 0.42 + 0.34 * h2 : 0.42 + 0.95 * h2 * h2;
  if ( on > 0.5 ) {
    float lejos = smoothstep( 0.35, 0.9, w ); vec3 med = luz * ( ofi > 0.5 ? mix( 0.2, 0.5, p.y / B.y ) : mix( 0.22, 0.5, p.y / B.y ) ), c = med;
    if ( lejos < 1.0 ) c = mix( sala( p, d, B, luz, id, ofi, w ), med, lejos );
    float h4 = ch( pan * 1.7 + 11.0 ), h5 = ch( id * 4.1 + 13.0 );
    if ( ofi > 0.5 && ofi < 1.2 ) { float baja = h4 > 0.74 ? ( h4 - 0.74 ) * 3.6 * B.y : 0.0, est = smoothstep( B.y - baja - w, B.y - baja + w, p.y ) * step( 0.01, baja ); c = mix( c, luz * vec3( 0.27, 0.26, 0.24 ) * ( 0.85 + 0.15 * sin( p.y * 95.0 ) * smoothstep( 0.04, 0.01, w ) ), est * 0.93 ); }
    else if ( ofi < 0.5 ) { float x = p.x / B.x, e2 = min( x, 1.0 - x ), cw = h5 < 0.3 ? 0.52 : h5 < 0.75 ? 0.1 + 0.26 * h4 : 0.0, cor = smoothstep( cw + 0.012, cw - 0.012, e2 ) * step( 0.02, cw ); vec3 tela = mix( vec3( 0.9, 0.84, 0.72 ), mix( vec3( 0.75, 0.42, 0.3 ), vec3( 0.5, 0.62, 0.6 ), h4 ), step( 0.72, h2 ) ); c = mix( c, luz * tela * ( 0.34 + 0.1 * sin( p.x * 34.0 + h1 * 9.0 ) * smoothstep( 0.09, 0.03, w ) ) * mix( 0.75, 1.15, p.y / B.y ), cor * 0.94 );
      if ( h5 > 0.95 ) c = mix( c * 0.12, vec3( 0.3, 0.45, 0.75 ) * ( 0.3 + 0.22 * ch( vec2( floor( uTime * 2.3 + h1 * 40.0 ), h2 * 9.0 ) ) ), 0.8 ); }
    e += c * nivel * ( 1.0 + 0.9 * lejos );
  } else if ( ofi < 0.5 ) { float x = p.x / B.x, e2 = min( x, 1.0 - x ), v = step( 0.42, h2 ), per = step( h2, 0.26 ); vec3 cal = vec3( 1.0, 0.72, 0.46 ) * 0.055 * exp( -max( 0.0, vWP.y - 6.0 ) / 22.0 ) + vec3( 0.011, 0.012, 0.014 ); float abre = 0.1 + 0.4 * h1; e += cal * ( v * smoothstep( abre + 0.012, abre - 0.012, e2 ) * ( 0.75 + 0.25 * sin( p.x * 36.0 ) * smoothstep( 0.09, 0.03, w ) ) + per * smoothstep( B.y * ( 0.3 + 0.5 * h1 ) - w, B.y * ( 0.3 + 0.5 * h1 ) + w, p.y ) * ( 0.8 + 0.2 * sin( p.y * 80.0 ) * smoothstep( 0.05, 0.02, w ) ) ); }
  else e += luz * 0.03 * ( 0.4 + p.y / B.y ) * step( 0.4, h2 );
  vec3 Np = normalize( N + Tg * ( ch( pan + 0.7 ) - 0.5 ) * 0.022 + vec3( 0.0, 1.0, 0.0 ) * ( ch( pan * 1.3 + 4.0 ) - 0.5 ) * 0.014 ), R = reflect( I, Np ); float f = 0.055 + 0.945 * pow( 1.0 - clamp( -dot( I, Np ), 0.0, 1.0 ), 5.0 ), tin = ch( vec2( vA.y * 5.1, 6.0 ) );
  return e * mix( vec3( 1.0 ), tin < 0.4 ? vec3( 0.82, 0.93, 1.0 ) : tin < 0.6 ? vec3( 1.0, 0.92, 0.8 ) : vec3( 0.92, 0.98, 0.95 ), min( ofi, 1.0 ) * 0.7 ) + reflejo( R, w ) * f * ( ofi > 0.5 ? 2.1 : 1.4 );
}
// revestimiento: textura de la capa, manchas grandes y chorretones
vec3 muroC( vec2 p, float capa, float sucio, float w ) {
  int l = int( capa ); vec3 a = texture( uSA, vec3( p * uSI[l].w, capa ) ).rgb * uSI[l].rgb; float k = 1.0 - smoothstep( 0.15, 0.5, w ); vec3 c = vC.rgb * mix( vec3( 1.0 ), clamp( a, 0.0, 2.0 ), 0.7 * k );
  float g = cn( p * vec2( 0.09, 0.05 ) + vA.y * 50.0 ), ch1 = cn( vec2( p.x * 1.7 + vA.y * 90.0, p.y * 0.07 ) ); return c * ( 0.8 + 0.4 * g ) * mix( 1.0, 0.45 + 0.75 * smoothstep( 0.15, 0.75, ch1 ), sucio );
}
void fachada() {
  int st = int( vA.x + 0.5 ); vec3 N = normalize( vFN ), Tg = vec3( N.z, 0.0, -N.x ), I = normalize( vWP - cameraPosition ), d = vec3( dot( I, Tg ), I.y, max( 0.03, -dot( I, N ) ) );
  float bw = vB.x, fh = vB.y, lit = vB.z, sd = vA.y; vec2 p = vec2( vQ.x * bw, vQ.y ), pw = fwidth( p ); pw = min( pw, vec2( 40.0 ) ); float w = max( pw.x, pw.y );
  float b = floor( vQ.x ), f = floor( p.y / fh ), x = p.x - b * bw, y = p.y - f * fh; vec2 id = vec2( mod( b, 512.0 ) + floor( sd * 311.0 ), mod( f, 512.0 ) + floor( sd * 97.0 ) );
  float e1 = ch( vec2( sd * 13.0, 1.0 ) ), e2 = ch( vec2( sd * 17.0, 2.0 ) ), e3 = ch( vec2( sd * 23.0, 3.0 ) );
  vec3 col, emi = vec3( 0.0 ); float ro = 0.85, ao = 1.0; vec3 marco = mix( vec3( 0.045, 0.047, 0.052 ), vec3( 0.36, 0.37, 0.38 ), step( 0.55, e2 ) );
  // plantas más o menos ocupadas
  float planta = ch( vec2( id.y, sd * 41.0 ) );

  if ( st == 0 ) {                                                     // muro cortina
    float hs = e1 < 0.5 ? 0.95 : 0.5, K = 2.0 + floor( 4.0 * ch( vec2( id.y, sd * 7.0 ) ) ), z = floor( b / K ), li = clamp( lit * ( planta < 0.18 ? 0.12 : planta > 0.82 ? 1.8 : 1.0 ), 0.0, 0.97 );
    float vis = pulso( p.y, hs, fh, fh, pw.y ); vec3 B = vec3( K * bw, fh - hs - 0.12 + hs * 0.55, 6.5 + 4.0 * e3 );
    vec3 g = vidrio( vec2( p.x - z * K * bw, y - hs * 0.45 ), d, B, vec2( z + floor( sd * 311.0 ), id.y ), id, 1.0, li, I, N, Tg, w );
    vec3 Rn = reflect( I, normalize( N + Tg * ( ch( id + 0.7 ) - 0.5 ) * 0.02 ) ); float fr = 0.07 + 0.93 * pow( 1.0 - d.z, 5.0 ); vec3 ant = reflejo( Rn, w ) * fr * 2.0;
    emi = mix( ant + vC.rgb * 0.0, g, vis ); col = mix( vC.rgb * 0.22, vec3( 0.008 ), vis ); ro = 0.1;
    float ms = e2 < 0.6 ? bw : bw * 0.5, mv = pulso( p.x + 0.04, 0.0, 0.08, ms, pw.x ), mh = max( pulso( p.y - hs + 0.035, 0.0, 0.07, fh, pw.y ), pulso( p.y + 0.09, 0.0, 0.18, fh, pw.y ) ), mm = clamp( mv + mh, 0.0, 1.0 ); if ( e3 > 0.6 ) mm = clamp( mv * 0.35 + mh, 0.0, 1.0 );
    emi *= 1.0 - mm; col = mix( col, marco, mm ); ro = mix( ro, 0.45, mm );
  }
  else if ( st == 6 ) { float r = pulso( p.y, 0.0, 0.1, 0.24, pw.y ); col = vC.rgb * mix( 0.6, 0.16, r ); ro = 0.6; float m = pulso( p.x, 0.0, 0.14, bw, pw.x ); col = mix( col, vC.rgb * 0.7, m ); }
  else if ( st == 7 ) { col = muroC( p, ${'${CONC}'}, 0.6, w ); }
  else {
    bool alet = st == 3, bal = st == 1, vie = st == 4, zoc = st == 5 || st == 8, ves = st == 8; float ofi = st == 5 ? 2.0 : ves ? 1.4 : alet || zoc ? 1.0 : 0.0;
    float ww = vie ? bw - 0.7 : mix( 0.5, 0.74, e1 ) * bw, x0 = ( bw - ww ) * 0.5, y0 = 0.85, y1 = fh - 0.55, rec = 0.3;
    if ( alet ) { x0 = 0.3; y0 = 0.0; y1 = fh; rec = 0.55; } if ( vie ) { y0 = 0.9; y1 = fh - 0.45; rec = 0.16; } if ( bal ) { x0 = 0.11; y0 = 0.0; y1 = fh - 0.24; rec = 1.45; } if ( zoc ) { x0 = ves ? 0.2 : 0.28; y0 = 0.06; y1 = ves ? fh - 0.6 : fh - 1.35; rec = 0.4; } float x1 = bw - x0;
    // caja de escalera o paño ciego: una columna de cada diez, con su ventanuco
    float cj = ch( vec2( b + 3.0, sd * 61.0 ) ); bool nucleo = !alet && !zoc && cj < 0.09; if ( nucleo ) { x0 = bw * 0.5 - 0.4; x1 = bw * 0.5 + 0.4; y0 = 1.3; y1 = 2.1; rec = 0.15; bal = false; }
    col = muroC( p, vA.x == 4.0 ? ${'${PLAS}'} : e3 < 0.5 ? ${'${CONC}'} : ${'${SMOO}'}, vie ? 0.75 : zoc || alet ? 0.15 : 0.4, w );
    if ( !alet && !zoc ) { float jt = max( pulso( p.y + 0.02, 0.0, 0.04, fh, pw.y ), e2 > 0.5 ? pulso( p.x + 0.015, 0.0, 0.03, bw, pw.x ) : 0.0 ); col *= 1.0 - 0.35 * jt; col *= 1.0 - 0.3 * smoothstep( 0.0, 0.8, y0 - y ) * step( y, y0 ) * step( x0, x ) * step( x, x1 ) * cn( vec2( p.x * 5.0, p.y * 0.3 ) ); }
    float m = pulso( p.x, x0, x1, bw, pw.x ) * pulso( p.y, y0, y1, fh, pw.y );
    if ( m > 0.0 ) {
      vec2 xy = vec2( clamp( x, x0, x1 ), clamp( y, y0, y1 ) ), q = xy + d.xy * ( rec / d.z ); float kp = 1.0 - smoothstep( rec * 0.5, rec * 1.1, w ); q = mix( clamp( q, vec2( x0, y0 ), vec2( x1, y1 ) ), q, step( 0.01, kp ) );
      vec3 hc = vec3( 0.0 ), he = vec3( 0.0 ); float hr = 0.85; float sal = ch( id * 2.9 + 8.0 ), lamp = bal ? step( 0.86, sal ) : 0.0; vec3 lc = tempe( 0.2 + 0.4 * sal );
      bool dentro = q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1;
      if ( !dentro ) {                                                // canto del hueco: jamba, alféizar o dintel
        float tx = d.x > 0.0 ? ( x1 - xy.x ) / max( d.x, 1e-3 ) : ( xy.x - x0 ) / max( -d.x, 1e-3 ), ty = d.y > 0.0 ? ( y1 - xy.y ) / max( d.y, 1e-3 ) : ( xy.y - y0 ) / max( -d.y, 1e-3 ), z = min( tx, ty ) * d.z / rec; bool vert = tx < ty;
        hc = col * ( vert ? 0.62 : d.y > 0.0 ? 0.42 : 0.85 ) * mix( 0.95, 0.5, z ); if ( bal && !vert && d.y > 0.0 ) hc = vec3( 0.42 ) * mix( 0.8, 0.45, z ); he = hc * lc * lamp * 0.55;
      } else {
        float n = alet ? 1.0 : zoc ? 2.0 : vie ? 3.0 : 2.0, W = x1 - x0, H = y1 - y0; vec2 u = q - vec2( x0, y0 ); float vx0 = 0.0, vx1 = W, vy1 = H; bool cristal = true;
        if ( bal ) { vx0 = 0.12 * W; vx1 = 0.82 * W; vy1 = 2.25; cristal = u.x > vx0 && u.x < vx1 && u.y < vy1; }
        if ( alet && u.y < 0.75 ) { hc = vC.rgb * 0.16; hr = 0.35; }
        else if ( !cristal ) { hc = col * 0.7; he = hc * lc * lamp * 0.7 * exp( -length( vec2( u.x - W * 0.5, u.y - H ) ) * 0.5 ); }
        else {
          float hj = ( vx1 - vx0 ) / n, px = u.x - vx0, j = floor( px / hj ), fx = px - j * hj, gr = vie ? 0.045 : 0.06; float ff = max( pulso( px + gr, 0.0, gr * 2.0, hj, pw.x ), 1.0 - pulso( u.y, gr, vy1 - gr, 1e3, pw.y ) ); if ( vie ) ff = max( ff, pulso( u.y - H * 0.62, 0.0, 0.05, 1e3, pw.y ) );
          float li = ves ? 0.97 : zoc ? 0.74 : alet ? clamp( lit * ( planta < 0.2 ? 0.15 : planta > 0.8 ? 1.7 : 1.0 ), 0.0, 0.95 ) : nucleo ? 0.9 : lit; vec2 idv = ves ? vec2( floor( b / 6.0 ) + floor( sd * 311.0 ), id.y ) : alet ? vec2( floor( b / 3.0 ) + floor( sd * 311.0 ), id.y ) : id;
          vec3 B = ves ? vec3( bw * 6.0, fh - 0.5, 9.0 ) : zoc ? vec3( bw, fh - 0.6, 5.0 + 3.0 * sal ) : alet ? vec3( bw * 3.0, fh - 0.3, 8.0 ) : vec3( bw, fh - 0.35, 4.6 ); vec2 ps = ves ? vec2( q.x + mod( b, 6.0 ) * bw, q.y ) : zoc || bal ? q : alet ? vec2( q.x + mod( b, 3.0 ) * bw, q.y ) : q;
          he = vidrio( ps, d, B, idv, id + vec2( j * 0.37, 0.0 ), ofi, li, I, N, Tg, w ) * ( zoc ? 1.5 : nucleo ? 0.7 : 1.0 ); hr = 0.09;
          if ( st == 5 && sal < 0.16 ) { hc = vec3( 0.3, 0.31, 0.32 ) * ( 0.75 + 0.25 * sin( q.y * 62.0 ) * smoothstep( 0.06, 0.02, w ) ); he *= 0.0; hr = 0.5; ff = 0.0; }   // persiana echada
          he *= 1.0 - ff; hc = mix( hc, marco, ff ); if ( ff > 0.5 ) hr = 0.5;
        }
        float ob = bal ? 0.55 : 0.8; hc *= mix( 1.0, ob, smoothstep( H, H * 0.55, H - u.y + H * 0.3 ) );
      }
      if ( bal ) {                                                    // antepecho: vidrio, barrotes o fábrica
        float an = smoothstep( 1.05 + pw.y, 1.05 - pw.y, y ), pas = pulso( p.y - 1.0, 0.0, 0.06, fh, pw.y );
        if ( e2 < 0.45 ) { vec3 r2 = reflejo( reflect( I, N ), w ) * ( 0.07 + 0.93 * pow( 1.0 - d.z, 5.0 ) ) * 1.5; he = mix( he, he * 0.72 + r2, an ); hc = mix( hc, hc * 0.7 + vec3( 0.01, 0.014, 0.014 ), an ); }
        else if ( e2 < 0.75 ) { float br = pulso( p.x, 0.0, 0.025, 0.12, pw.x ) * an; hc = mix( hc, marco, br ); he *= 1.0 - br; }
        else { hc = mix( hc, col * 0.92, an ); he *= 1.0 - an; }
        hc = mix( hc, marco, pas ); he *= 1.0 - pas;
      }
      col = mix( col, hc, m ); emi = he * m; ro = mix( ro, hr, m );
    }
    if ( st == 5 ) {                                                  // rótulo de la tienda sobre el hueco: caja de luz con letras
      float ry = y - ( fh - 1.18 ), rh = 0.82, cs = ch( id + 21.0 ), on = step( 0.22, ch( id * 1.7 + 5.0 ) ); float mk = pulso( p.x, 0.18, bw - 0.18, bw, pw.x ) * pulso( p.y - ( fh - 1.18 ), 0.0, rh, fh, pw.y );
      vec3 fo = cs < 0.35 ? vec3( 0.86, 0.82, 0.72 ) : cs < 0.55 ? vec3( 0.55, 0.05, 0.035 ) : cs < 0.7 ? vec3( 0.03, 0.2, 0.13 ) : cs < 0.82 ? vec3( 0.03, 0.08, 0.26 ) : cs < 0.92 ? vec3( 0.7, 0.42, 0.06 ) : vec3( 0.06 ); vec3 tx = cs < 0.35 ? ( cs < 0.16 ? vec3( 0.5, 0.03, 0.02 ) : vec3( 0.05 ) ) : vec3( 0.95, 0.9, 0.8 );
      vec2 g = vec2( ( x - bw * 0.22 ) / 0.3, ry / rh ); float le = step( 0.0, g.x ) * step( g.x, floor( bw * 0.56 / 0.3 ) ) * step( 0.26, g.y ) * step( g.y, 0.74 ) * step( 0.16, fract( g.x ) ) * step( 0.32, ch( vec2( floor( g.x * 3.0 ), floor( g.y * 6.0 ) ) + id ) ) * smoothstep( 0.2, 0.08, w );
      vec3 r = mix( fo, tx, le ); col = mix( col, r * 0.5, mk ); emi = mix( emi, r * on * ( 0.55 + 0.25 * sin( g.y * 3.14 ) ), mk ); ro = mix( ro, 0.35, mk );
    }
    if ( ves ) { float mk = pulso( p.y - fh + 0.62, 0.0, 0.62, fh, pw.y ); col = mix( col, vC.rgb * 0.35, mk ); emi = mix( emi, tempe( 0.5 ) * 0.5 * pulso( p.y - fh + 0.62, 0.0, 0.08, fh, pw.y ), mk ); }
  }
  // baño de luz de los proyectores al pie del cuerpo y en la coronación
  vec3 ad; float li = litAt( vWP, 0.0, ad ); float forma = 0.7 + 0.46 * dot( N, vec3( 0.36, 0.0, -0.93 ) ); ad *= forma;
  if ( vC.a > 0.0 ) { float a = abs( fract( vQ.x * 0.5 ) - 0.5 ) * 2.0; ad += vec3( 1.0, 0.74, 0.46 ) * vC.a * exp( -max( 0.0, p.y - vB.w ) / 9.0 ) * step( vB.w, p.y ) * ( 0.45 + 0.75 * a * a ); }
  fEmi = emi + col * ad * ao; fCol = col * li; fRough = ro;
}`;

let mat = null;
function material() {
  if (mat) return mat; const U = surfaces().u, NL = U.uSI.value.length;
  mat = new THREE.MeshStandardMaterial({ roughness: 0.8 }); mat.userData.city = true; mat.customProgramCacheKey = () => 'torre-neon';
  const pars = PARS.replace('NL_', NL).replaceAll('${CONC}', LAYER.concrete + '.0').replaceAll('${PLAS}', LAYER.plaster + '.0').replaceAll('${SMOO}', LAYER.smooth + '.0');
  mat.onBeforeCompile = (sh) => {
    for (const k of ['uSA', 'uSB', 'uSI', 'uTime', 'uLit', 'uLitB', 'uLitF', 'uUrbe']) sh.uniforms[k] = U[k];
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aQ; attribute vec4 aA, aB, aC; varying vec3 vWP; varying vec2 vQ; flat varying vec4 vA, vB; varying vec4 vC; flat varying vec3 vFN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = position; vQ = aQ; vA = aA; vB = aB; vC = aC; vFN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + pars)
      .replace('#include <color_fragment>', 'fachada(); diffuseColor.rgb = fCol;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = fRough;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += fEmi;');
  };
  return mat;
}

// ---------------------------------------------------------------- plantas (metros, centradas; antihorarias)
export const PLANTA = {
  recta: (w, d) => [[-w, -d], [w, -d], [w, d], [-w, d]],
  chaflan: (w, d, c = Math.min(w, d) * 0.28) => [[-w + c, -d], [w - c, -d], [w, -d + c], [w, d - c], [w - c, d], [-w + c, d], [-w, d - c], [-w, -d + c]],
  redonda: (w, d, R = Math.min(w, d) * 0.45, n = 5) => { const o = []; for (const [sx, sz, a0] of [[1, -1, -90], [1, 1, 0], [-1, 1, 90], [-1, -1, 180]]) for (let k = 0; k <= n; k++) { const a = (a0 + 90 * k / n) * Math.PI / 180; o.push([sx * (w - R) + Math.cos(a) * R, sz * (d - R) + Math.sin(a) * R]); } return o; },
  cruz: (w, d) => { const a = w * 0.46, b = d * 0.46, e = Math.min(w, d) * 0.14; return [[-a, -d], [a, -d], [a, -b - e], [a + e, -b], [w, -b], [w, b], [a + e, b], [a, b + e], [a, d], [-a, d], [-a, b + e], [-a - e, b], [-w, b], [-w, -b], [-a - e, -b], [-a, -b - e]]; },
  hache: (w, d) => { const a = w * 0.3, e = d * 0.26; return [[-w, -d], [-a, -d], [-a, -d + e], [a, -d + e], [a, -d], [w, -d], [w, d], [a, d], [a, d - e], [-a, d - e], [-a, d], [-w, d]]; },
  muesca: (w, d) => { const e = Math.min(w, d) * 0.16; return [[-w + e, -d], [w - e, -d], [w - e, -d + e], [w, -d + e], [w, d - e], [w - e, d - e], [w - e, d], [-w + e, d], [-w + e, d - e], [-w, d - e], [-w, -d + e], [-w + e, -d + e]]; },
};
const TONO = {
  piso: ['#b9b0a0', '#a9a7a2', '#c2b19c', '#9fa8a4', '#b79f94', '#c9c3b6', '#8f9aa0', '#a89a80'], viejo: ['#a08f78', '#8c8f8a', '#b0a288', '#8f7a68', '#7f8b88', '#a5968c', '#b8a68c'],
  piedra: ['#b8ab96', '#a39c92', '#c8bfae', '#8b857c'], metal: ['#5a6068', '#7b8288', '#474d55', '#8d9296', '#6a655e'],
};
const lin = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };

export class Torres {
  constructor(scene, r, { low = false, luz } = {}) { this.scene = scene; this.r = r; this.low = low; this.luz = luz; this.z = new Map(); this.gz = new Map(); this.lista = []; this.focos = []; }
  zona(x, z) { const k = Math.floor(x / 520) * 1009 + Math.floor(z / 520); let g = this.z.get(k); if (!g) this.z.set(k, g = { p: [], n: [], q: [], a: [], b: [], c: [], i: [], v: 0 }); return g; }
  geo(x, z) { const k = Math.floor(x / 260) * 1009 + Math.floor(z / 260); let g = this.gz.get(k); if (!g) this.gz.set(k, g = new Geo().pal(0, 7)); return g; }
  /** pared de a a b (o de un anillo a otro). o: { e: estilo, sd, bw, fh, lit, c: [r,g,b], foco, base, n0 } */
  pared(g, a, b, a1, b1, y0, y1, o) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.25 || y1 - y0 < 0.05) return 0; const nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L, n = o.n || Math.max(1, Math.round(L / o.bw)), bw = L / n, n0 = o.n0 || 0, v = g.v, base = o.base ?? y0;
    for (const [P, y, u] of [[a, y0, 0], [b, y0, n], [b1, y1, n], [a1, y1, 0]]) { g.p.push(P[0], y, P[1]); g.n.push(nx, 0, nz); g.q.push(n0 + u, y - base); g.a.push(o.e, o.sd, 0, 0); g.b.push(bw, o.fh, o.lit, (o.y0f ?? y0) - base); g.c.push(...o.c, o.foco || 0); g.v++; }
    g.i.push(v, v + 1, v + 2, v, v + 2, v + 3); return n;
  }
  // anillo entero; estilo puede depender de la cara
  anillo(P, y0, y1, o, P1 = P) { let cx = 0, cz = 0; for (const p of P) { cx += p[0] / P.length; cz += p[1] / P.length; } const g = this.zona(cx, cz); let n0 = 0; for (let k = 0; k < P.length; k++) { const j = (k + 1) % P.length, e = o.cara ? o.cara(k, Math.hypot(P[j][0] - P[k][0], P[j][1] - P[k][1])) : o.e; n0 += this.pared(g, P[k], P[j], P1[k], P1[j], y0, y1, { ...o, e, n0 }) + 1; } }
  tapa(P, y, m) { let cx = P[0][0], cz = P[0][1]; const G = this.geo(cx, cz), V = P.map(([x, z]) => new THREE.Vector2(x, z)), tr = THREE.ShapeUtils.triangulateShape(V, []), b = G.v; G.use(m); for (const [x, z] of P) G.vert(x, y, z, 0, 1, 0); for (const [i, j, k] of tr) { const A = P[i], B = P[j], C = P[k]; if ((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) < 0) G.i.push(b + i, b + j, b + k); else G.i.push(b + i, b + k, b + j); } }
  // banda que vuela d metros: impostas, cantos de forjado, albardillas
  imposta(P, y, h, d, m) { const Q = fuera(P, d), G = this.geo(P[0][0], P[0][1]); G.use(m); for (let k = 0; k < P.length; k++) { const j = (k + 1) % P.length, a = P[k], b = P[j], c = Q[k], e = Q[j]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.3) continue; G.quad([c[0], y, c[1]], [e[0], y, e[1]], [e[0], y + h, e[1]], [c[0], y + h, c[1]]); G.quad([c[0], y + h, c[1]], [e[0], y + h, e[1]], [b[0], y + h, b[1]], [a[0], y + h, a[1]]); G.quad([a[0], y, a[1]], [b[0], y, b[1]], [e[0], y, e[1]], [c[0], y, c[1]]); } }
  /** azotea: pretil, cubierta y maquinaria */
  azotea(P, y, { c, pretil = 1.1, gordo = 1, x, z, yaw = 0, w, d }) {
    const r = this.r, muro = M('#a9a59d', { l: 'concrete', r: 0.9 }), I = fuera(P, -0.32), G = this.geo(P[0][0], P[0][1]); this.anillo(P, y, y + pretil, { e: F.liso, sd: 0.31, bw: 6, fh: 9, lit: 0, c, foco: gordo > 1 ? 0.25 : 0, base: y }); this.tapa(I, y + 0.05, M(r() < 0.5 ? '#6d6a66' : '#5b5e62', { l: 'gravel', r: 0.95 }));
    G.use(muro); for (let k = 0; k < P.length; k++) { const j = (k + 1) % P.length, a = P[k], b = P[j], e = I[j], f = I[k]; G.quad([a[0], y + pretil, a[1]], [b[0], y + pretil, b[1]], [e[0], y + pretil, e[1]], [f[0], y + pretil, f[1]]); G.quad([e[0], y, e[1]], [f[0], y, f[1]], [f[0], y + pretil, f[1]], [e[0], y + pretil, e[1]]); }
    if (!gordo) return; G.at(x, y + 0.05, z, yaw); const W = w * 0.5, D = d * 0.5, ch = 3 + r() * 3.5; G.use(muro).cbox((r() - 0.5) * W * 0.4, 0, (r() - 0.5) * D * 0.3, W * (0.5 + r() * 0.35), ch, D * (0.45 + r() * 0.3), 'FBLRU');
    const cha = M('#8f9498', { r: 0.5, m: 0.4 }), osc = M('#2c2e31', { r: 0.7 }); for (let k = 0; k < 2 + gordo * 3; k++) { const u = (r() - 0.5) * 1.6 * W, v = (r() < 0.5 ? -1 : 1) * D * (0.62 + r() * 0.2); G.use(cha).cbox(u, 0.3, v, 1.8 + r() * 1.6, 1.3 + r() * 0.9, 1.3, 'FBLRU'); G.use(osc).cyl(u, 1.6, v, 0.5, 1.72 + r() * 0.8, 0.5, 9); }
    if (gordo > 1) for (let k = 0; k < 2; k++) { const u = (k - 0.5) * W * 0.7; G.use(cha).cyl(u, ch, 0, 1.5, ch + 2.4, 1.7, 12); G.use(osc).cyl(u, ch + 2.4, 0, 1.3, ch + 2.42, 1.3, 12); } else if (r() < 0.6) G.use(M('#9aa09f', { r: 0.6 })).cyl((r() - 0.5) * W, 1.2, (r() - 0.5) * D, 1.1, 3.4, 1.1, 11);
    G.use(M('#7d8184', { r: 0.4, m: 0.6 })); const mx = (r() - 0.5) * W * 0.5; G.bar([mx, ch, 0], [mx, ch + 3 + r() * 5, 0], 0.05, 4); G.reset();
  }
  /**
   * Torre. tipo: oficina | aletas | viviendas | hotel | bloque; x, z centro; w, d semiancho y semifondo; a giro; fl plantas; y base
   * cerca: con impostas, miradores y pilastras de verdad
   */
  add({ tipo, x, z, w, d, a, fl, y, cerca = false, calle = false, planta, tono }) {
    const r = this.r, c = Math.cos(a), s = Math.sin(a), sd = 0.02 + r() * 0.96, pick = (l) => l[Math.floor(r() * l.length)], Wd = (P) => P.map(([u, v]) => [x + u * c + v * s, z - u * s + v * c]).reverse(), yaw = a; let P, top, fh, H = 0;
    const lejosF = r() < 0.3, alta = fl > 24, foco = (tipo === 'hotel' ? 0.55 : tipo === 'aletas' ? 0.4 : 0.16) * (r() < 0.6 ? 1 : 0), nota = { tipo };
    const suelo = (Pw, hh, e, col) => { this.anillo(Pw, y, y + hh, { e, sd, bw: e === F.vestibulo ? 3 : 4.4, fh: hh, lit: 0.8, c: col }); if (cerca) { this.imposta(Pw, y + hh - 0.12, 0.3, e === F.vestibulo ? 0.5 : 1.3, M('#5a5d62', { r: 0.6, m: 0.2 })); } return y + hh; };
    if (tipo === 'oficina' || tipo === 'aletas' || tipo === 'hotel') {
      const est = tipo === 'oficina' ? F.cortina : tipo === 'aletas' ? F.aletas : F.hueco, col = lin(tono || pick(tipo === 'oficina' ? TONO.metal : TONO.piedra)), lit = tipo === 'hotel' ? 0.2 + r() * 0.16 : 0.16 + r() * 0.3; fh = tipo === 'hotel' ? 3.3 : 3.9; const bw = tipo === 'oficina' ? pick([1.5, 1.8, 3]) : tipo === 'aletas' ? pick([2.4, 3]) : 3.6;
      const forma = planta || pick(tipo === 'oficina' ? ['recta', 'chaflan', 'redonda', 'muesca', 'redonda'] : tipo === 'aletas' ? ['recta', 'muesca', 'chaflan'] : ['recta', 'hache', 'muesca']), base = PLANTA[forma]; let k = 1, yy = suelo(Wd(base(w, d)), 6.2, F.vestibulo, col), left = fl; P = Wd(base(w, d));
      const cuerpos = alta ? (r() < 0.55 ? [0.62, 0.26, 0.12] : [0.82, 0.18]) : [1], achica = 0.78 + r() * 0.1;
      cuerpos.forEach((q, n) => {
        const f = Math.max(2, Math.round(fl * q)), Q = Wd(base(w * k, d * k)), h = f * fh; const o = { e: est, sd, bw, fh, lit, c: col, foco: n || tipo !== 'oficina' ? foco : 0, base: yy };
        this.anillo(Q, yy, yy + h, o); if (tipo === 'aletas' && cerca) this.pilastras(Q, yy, yy + h, bw, col); if (tipo === 'hotel' && cerca) for (let e = 4; e < f; e += 5) this.imposta(Q, yy + e * fh - 0.1, 0.3, 0.22, M('#c4b9a4', { l: 'smooth', r: 0.8 }));
        yy += h; left -= f; P = Q;
        if (n < cuerpos.length - 1) { this.anillo(Q, yy, yy + 1.1, { e: F.liso, sd, bw: 6, fh: 9, lit: 0, c: col }); this.tapa(Q, yy + 0.4, M('#56595e', { l: 'gravel', r: 0.95 })); k *= achica; const R = Wd(base(w * k, d * k)); this.anillo(R, yy, yy + fh * 1.3, { e: F.lamas, sd, bw: 3, fh, lit: 0, c: col }); yy += fh * 1.3; P = R; }
      });
      // coronación: rascacielos altos con corona/arista LED de 9f19044 (hash determinista); nada en casas bajas
      const LED9 = ['#ff2f8e', '#27d8ff', '#a855ff', '#ffd23f', '#2fff9a', '#ff6a2a', '#4a8cff'];
      const hsh = (n) => Math.abs(Math.sin(sd * 127.1 + n * 311.7) * 43758.5453) % 1;
      const c9 = LED9[Math.floor(hsh(1) * 7) % 7], p9 = hsh(2) < 0.48 ? 0 : 1;
      const hc = alta ? 4 + r() * 6 : 1.4; if (alta) { this.anillo(P, yy, yy + hc, { e: r() < 0.5 ? F.lamas : F.liso, sd, bw: 3, fh: 4, lit: 0, c: col.map((q) => 0.12 + q * 0.9), foco: hsh(3) < 0.6 ? 0.55 : 0, base: yy }); }
      if (fl > 26 && hsh(4) < 0.68) { const G = this.geo(x, z); G.use(M(c9, { k: 'led', p: p9 })); for (let k = 0; k < P.length; k++) { const a = P[k], b = P[(k + 1) % P.length]; G.bar([a[0], yy + (alta ? hc : 1.2) + 0.25, a[1]], [b[0], yy + (alta ? hc : 1.2) + 0.25, b[1]], 0.4, 4); } }
      if (fl > 26 && hsh(5) > 0.55) { const G = this.geo(x, z), nF = P.length > 6 ? 4 : 2, idxs = Array.from({ length: nF }, (_, j) => Math.floor(j * P.length / nF)); G.use(M(c9, { k: 'led', p: 1 })); for (const idx of idxs) { const pt = P[idx]; G.bar([pt[0], y + 6, pt[1]], [pt[0], yy + (alta ? hc : 1.0), pt[1]], 0.34, 4); } }
      this.azotea(P, yy, { c: col, pretil: alta ? hc : 1.2, gordo: alta ? 2 : 1, x, z, yaw, w: w * k, d: d * k }); top = yy + (alta ? hc : 1.2);
      if (fl > 40 || (alta && r() < 0.3)) { const G = this.geo(x, z), hh = 10 + r() * 24; G.use(M('#8d9296', { r: 0.4, m: 0.6 })).bar([x, yy, z], [x, top + hh, z], 0.55, 6, 0.12); this.focos.push([x, top + hh, z]); }
      else if (fl > 30) this.focos.push([P[0][0], top + 0.8, P[0][1]]);
      H = top - y; nota.fl = fl;
    } else if (tipo === 'viviendas') {
      fh = 3.05; const col = lin(tono || pick(TONO.piso)), forma = planta || (Math.max(w, d) / Math.min(w, d) > 1.7 ? 'hache' : pick(['cruz', 'cruz', 'hache', 'muesca'])); P = Wd(PLANTA[forma](w, d)); let yy = suelo(P, calle ? 4.6 : 4, calle ? F.zocalo : F.liso, col); const h = fl * fh, lit = 0.17 + r() * 0.15, larga = Math.min(w, d) * 0.7, bal = r() < 0.75;
      this.anillo(P, yy, yy + h, { sd, bw: 3.3, fh, lit, c: col, base: yy, cara: (k, L) => (L < 2 ? F.liso : bal && (L > larga * 1.1 ? k % 4 !== 3 : k % 5 === 1) ? F.balcon : F.hueco) });
      if (cerca) { const m = M('#a8a49b', { l: 'concrete', r: 0.9 }); for (let f = 1; f <= fl; f += 1) this.imposta(P, yy + f * fh - 0.2, 0.2, 0.16, m); } yy += h; this.imposta(P, yy, 0.5, 0.4, M('#a19c92', { l: 'concrete', r: 0.9 }));
      this.azotea(P, yy, { c: col, gordo: 1, x, z, yaw, w: w * 0.6, d: d * 0.6 }); if (fl > 30) this.focos.push([x, yy + 8, z]); top = yy + 1.1; H = top - y;
    } else {                                                          // bloque antiguo: tiendas abajo, ventanas corridas, miradores y añadidos
      fh = 3.1; const col = lin(tono || pick(TONO.viejo)); P = Wd(PLANTA.recta(w, d)); let yy = suelo(P, 4.7, F.zocalo, col); const h = fl * fh, lit = 0.2 + r() * 0.16, bw = pick([3, 3.4, 3.8]), e = r() < 0.7 ? F.viejo : F.hueco; this.anillo(P, yy, yy + h, { e, sd, bw, fh, lit, c: col, base: yy });
      if (cerca) { nota.vuelos = this.miradores(P, yy, h, fh, bw, sd, lit, col); const m = M('#8f8a80', { l: 'concrete', r: 0.95 }); if (r() < 0.5) for (let f = 1; f < fl; f++) this.imposta(P, yy + f * fh - 0.14, 0.16, 0.3, m); }
      yy += h; this.imposta(P, yy - 0.1, 0.35, 0.45, M('#938d82', { l: 'concrete', r: 0.95 })); this.azotea(P, yy + 0.25, { c: col, gordo: 1, x, z, yaw, w, d }); top = yy + 0.25; H = top - y; nota.recta = true;
    }
    const Q4 = Wd(PLANTA.recta(w, d)), o = { P: Q4, x, z, y, h: H, w: w * 2, dp: d * 2, yaw: a, top, res: { floors: fl + 1, hG: tipo === 'bloque' ? 4.7 : 6.2, fl: fh }, style: tipo === 'bloque' ? 'bloque' : 'torre', tipo, sd, nota }; void lejosF; this.lista.push(o); return o;
  }
  pilastras(P, y0, y1, bw, col) { const G = this.geo(P[0][0], P[0][1]); G.use(M('#' + new THREE.Color(...col).getHexString(), { l: 'smooth', r: 0.75 })); for (let k = 0; k < P.length; k++) { const a = P[k], b = P[(k + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < bw) continue; const n = Math.max(1, Math.round(L / bw)); for (let e = 0; e <= n; e++) { const t = e / n; G.at(a[0] + (b[0] - a[0]) * t, 0, a[1] + (b[1] - a[1]) * t, Math.atan2(-(b[1] - a[1]) / L, (b[0] - a[0]) / L)); G.box(-0.16, y0, 0, 0.16, y1, 0.42, 'FLRU'); } } G.reset(); }
  // cuerpos volados de una o dos crujías, de la primera planta a la última
  miradores(P, y, h, fh, bw, sd, lit, col) {
    const vuelos = [];   // saliente real por fachada para montar los rótulos y las pantallas
    const r = this.r, g = this.zona(P[0][0], P[0][1]), G = this.geo(P[0][0], P[0][1]); for (let k = 0; k < P.length; k++) {
      const a = P[k], b = P[(k + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < bw * 2.5) continue; const n = Math.round(L / bw), w = L / n, tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L, nx = -tz, nz = tx; if (r() < 0.3) continue;
      const paso = r() < 0.5 ? 2 : 3, D = 0.75 + r() * 0.35, Q = (t, d) => [a[0] + tx * t + nx * d, a[1] + tz * t + nz * d], alt = h - (r() < 0.4 ? fh : 0);
      vuelos[k] = D;
      for (let e = r() < 0.5 ? 0 : 1; e < n; e += paso) { const t0 = e * w + 0.12, t1 = (e + 1) * w - 0.12, o = { sd, bw: w, fh, lit, c: col, base: y, n0: 200 + e }; this.pared(g, Q(t0, D), Q(t1, D), Q(t0, D), Q(t1, D), y, y + alt, { ...o, e: F.viejo }); this.pared(g, Q(t0, 0), Q(t0, D), Q(t0, 0), Q(t0, D), y, y + alt, { ...o, e: F.liso }); this.pared(g, Q(t1, D), Q(t1, 0), Q(t1, D), Q(t1, 0), y, y + alt, { ...o, e: F.liso }); const V = (p, yy) => [p[0], yy, p[1]]; G.use(M('#8f8a80', { l: 'concrete', r: 0.95 })).quad(V(Q(t0, 0), y), V(Q(t1, 0), y), V(Q(t1, D), y), V(Q(t0, D), y)).quad(V(Q(t0, D), y + alt), V(Q(t1, D), y + alt), V(Q(t1, 0), y + alt), V(Q(t0, 0), y + alt)); }
    }
    return vuelos;
  }
  /** Zócalo comercial de una manzana: tiendas, una o dos plantas y terraza con jardineras. Devuelve la cota de la terraza */
  zocalo(P, y, fl) {
    const r = this.r, c = lin(TONO.piedra[Math.floor(r() * 4)]), sd = 0.02 + r() * 0.96, y1 = y + 5, y2 = y1 + fl * 4.2, o = { sd, bw: 4.6, lit: 0.55, c };
    this.anillo(P, y, y1, { ...o, e: F.zocalo, fh: 5 }); this.imposta(P, y1 - 0.15, 0.35, 1.6, M('#5a5d62', { r: 0.6, m: 0.2 })); this.anillo(P, y1, y2, { ...o, e: r() < 0.5 ? F.cortina : F.aletas, bw: 3, fh: 4.2 }); this.imposta(P, y2, 0.4, 0.25, M('#a8a297', { l: 'concrete', r: 0.9 }));
    this.anillo(P, y2, y2 + 1, { ...o, e: F.liso, bw: 6, fh: 9, lit: 0 }); this.tapa(P, y2 + 0.08, M('#7b776f', { l: 'pavers', r: 0.9 })); const Q = fuera(P, -1.6), G = this.geo(P[0][0], P[0][1]), verde = M('#2c4a26', { r: 0.95 });
    for (let k = 0; k < 4; k++) { const a = Q[k], b = Q[(k + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let t = 2; t < L - 2; t += 3.4) if (r() < 0.6) { const x = a[0] + (b[0] - a[0]) * t / L, z = a[1] + (b[1] - a[1]) * t / L, q = 0.8 + r() * 0.6; G.use(verde).lathe(x, z, [[0.3, y2 + 0.4], [q, y2 + 0.9 + q * 0.4], [q * 0.8, y2 + 1.3 + q], [0.1, y2 + 1.6 + q * 1.3]], 7); } } return y2 + 0.08;
  }
  /** Rascacielos singular: anillos [semiancho, semifondo, altura, giro] unidos en una piel continua */
  piel({ x, z, y, a = 0, forma = 'redonda', R, sd = 0.4, bw = 1.6, fh = 4, lit = 0.35, tono = '#6a7078', foco = 0 }) { const col = lin(tono), W = ([w, d, , g = 0]) => { const c = Math.cos(a + g), s = Math.sin(a + g); return PLANTA[forma](w, d).map(([u, v]) => [x + u * c + v * s, z - u * s + v * c]).reverse(); }; const P0 = W(R[0]), nn = Math.max(1, Math.round(P0.reduce((q, p, k) => q + Math.hypot(P0[(k + 1) % P0.length][0] - p[0], P0[(k + 1) % P0.length][1] - p[1]), 0) / P0.length / bw)); for (let k = 0; k < R.length - 1; k++) this.anillo(W(R[k]), y + R[k][2], y + R[k + 1][2], { e: F.cortina, n: nn, sd, bw, fh, lit, c: col, base: y, foco: k === R.length - 2 ? foco : 0, y0f: y + R[k][2] }, W(R[k + 1])); this.tapa(W(R[R.length - 1]), y + R[R.length - 1][2], M('#4d5157', { r: 0.8 })); return W; }
  finish() {
    const m = material(), sm = cityMaterial('static'), pon = (g, mt, som) => { const o = new THREE.Mesh(g, mt); o.castShadow = som; o.receiveShadow = true; o.userData.dynamic = o.userData.noOcclude = true; o.matrixAutoUpdate = false; o.raycast = () => {}; o.layers.enable(REFL); this.scene.add(o); };
    // piloto rojo de las azoteas altas
    for (const [x, yy, z] of this.focos) this.geo(x, z).use(M('#ff2a18', { k: 'led', p: 0 })).cbox(x, yy, z, 0.5, 0.5, 0.5);
    for (const g of this.z.values()) { const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3)); G.setAttribute('aQ', new THREE.Float32BufferAttribute(g.q, 2)); G.setAttribute('aA', new THREE.Float32BufferAttribute(g.a, 4)); G.setAttribute('aB', new THREE.Float32BufferAttribute(g.b, 4)); G.setAttribute('aC', new THREE.Float32BufferAttribute(g.c, 4)); G.setIndex(g.i); pon(G, m, true); }
    for (const G of this.gz.values()) if (G.v) pon(G.build(), sm, false); this.z.clear(); this.gz.clear();
  }
}
// polígono desplazado d metros hacia fuera (vale para plantas con entrantes)
function fuera(P, d) { const n = P.length; return P.map((b, k) => { const a = P[(k + n - 1) % n], c = P[(k + 1) % n], l1 = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, l2 = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1, n1 = [-(b[1] - a[1]) / l1, (b[0] - a[0]) / l1], n2 = [-(c[1] - b[1]) / l2, (c[0] - b[0]) / l2], s = Math.max(0.35, 1 + n1[0] * n2[0] + n1[1] * n2[1]); return [b[0] + (n1[0] + n2[0]) / s * d, b[1] + (n1[1] + n2[1]) / s * d]; }); }
