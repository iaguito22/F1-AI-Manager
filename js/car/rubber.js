
import * as THREE from 'three';
import { paintCanvas, texture } from './livery.js';
const cache = new Map();
function once(key, create) { if (!cache.has(key)) cache.set(key, create()); return cache.get(key); }
const canvas = (w,h) => paintCanvas(w,h).canvas;
const tex = c => texture(c.getContext('2d'));

// Geometría compartida de canales circunferenciales (en fracción normalizada [-1, 1] del ancho de banda).
// La usan tanto el lienzo/mapa de relieve como el perfil 3D de LatheGeometry en wheels.js.
export const CHANNEL_SPEC = {
  W: { centers: [-0.53125, -0.203125, 0.203125, 0.53125], halfW: 0.036, geoDepth: 0.0046, pomDepth: 0.0062, latW: 0.032 },
  I: { centers: [-0.328125, 0.328125], halfW: 0.026, geoDepth: 0.0032, pomDepth: 0.0046, latW: 0.021 },
};

// Dibuja los surcos simétricos de lluvia (W) o intermedio (I) con repetición exacta en X (32 pasos).
function grooves(g, kind, W, H, height = false) {
  const spec = CHANNEL_SPEC[kind];
  if (!spec) return;
  const full = kind === 'W', sx = W / 1024, sy = H / 256, cy = H * 0.5;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = g.fillStyle = height ? '#000' : '#090a0d';
  g.lineWidth = spec.latW * H;
  for (let i = -2; i <= 34; i++) for (const s of [-1, 1]) {
    const x = i * 32 * sx;
    g.beginPath();
    g.moveTo(x, cy + s * 9 * sy);
    g.bezierCurveTo(x + 36 * sx, cy + s * 46 * sy, x - 8 * sx, cy + s * 64 * sy, x + 27 * sx, cy + s * 99 * sy);
    g.stroke();
  }
  const chHalf = spec.halfW * cy;
  for (const c of spec.centers) {
    const y = cy - c * cy;
    g.fillRect(0, y - chHalf, W, chHalf * 2);
  }
  // Pequeños chaflanes en el centro para no cortar el dibujo de golpe en la cresta.
  if (!full && !height) {
    g.globalAlpha = 0.25;
    g.fillRect(0, cy - chHalf * 0.22, W, chHalf * 0.44);
    g.globalAlpha = 1;
  }
}

function wrapBlurX(src, dst, W, H, r) {
  const inv = 1 / (r * 2 + 1);
  for (let y = 0; y < H; y++) {
    const row = y * W;
    let sum = 0;
    for (let x = -r; x <= r; x++) sum += src[row + ((x + W) % W)];
    for (let x = 0; x < W; x++) {
      dst[row + x] = sum * inv;
      sum += src[row + ((x + r + 1) % W)] - src[row + ((x - r + W) % W)];
    }
  }
}

function clampBlurY(src, dst, W, H, r) {
  const inv = 1 / (r * 2 + 1);
  for (let x = 0; x < W; x++) {
    let sum = 0;
    for (let y = -r; y <= r; y++) sum += src[Math.max(0, Math.min(H - 1, y)) * W + x];
    for (let y = 0; y < H; y++) {
      dst[y * W + x] = sum * inv;
      sum += src[Math.min(H - 1, y + r + 1) * W + x] - src[Math.max(0, y - r) * W + x];
    }
  }
}

// Mapa RGBA de relieve 3D por compuesto (R: nx, G: ny, B: altura, A: oclusión ambiental en el fondo del surco).
export function reliefMap(kind) {
  if (kind !== 'I' && kind !== 'W') return null;
  return once('relief3d' + kind, () => {
    const W = 2048, H = 512, N = W * H;
    const g = paintCanvas(W, H);
    g.fillStyle = '#fff';
    g.fillRect(0, 0, W, H);
    grooves(g, kind, W, H, true);
    const px = g.getImageData(0, 0, W, H).data;
    const raw = new Float32Array(N), tmp = new Float32Array(N), h = new Float32Array(N), ao = new Float32Array(N);
    for (let i = 0; i < N; i++) raw[i] = px[i * 4] / 255;

    // Bisel suave en dos pasadas (hombros de bloque redondeados y paredes firmes).
    wrapBlurX(raw, tmp, W, H, 2);
    clampBlurY(tmp, h, W, H, 2);
    wrapBlurX(h, tmp, W, H, 2);
    clampBlurY(tmp, h, W, H, 1);
    for (let i = 0; i < N; i++) {
      // Mantiene el fondo plano oscuro y endurece un poco la pared para un corte tipo molde F1.
      const v = Math.min(raw[i] * 0.6 + h[i] * 0.4, h[i] * 1.15);
      h[i] = Math.max(0, Math.min(1, v * v * (3 - 2 * v)));
    }

    // Oclusión ambiental amplia para oscurecer el fondo del canal y las esquinas de los tacos.
    wrapBlurX(raw, tmp, W, H, 7);
    clampBlurY(tmp, ao, W, H, 6);

    const out = new Uint8Array(N * 4);
    // Escala física del gradiente (circunferencia ~2.26 m, ancho ~0.35 m).
    const depth = kind === 'W' ? 0.0085 : 0.0062;
    const kU = depth / (2.262 / W);
    const kV = depth / (0.355 / H);
    for (let y = 0; y < H; y++) {
      const ym = Math.max(0, y - 1) * W, yp = Math.min(H - 1, y + 1) * W, row = y * W;
      for (let x = 0; x < W; x++) {
        const xm = (x - 1 + W) % W, xp = (x + 1) % W;
        // Sobel horizontal (envuelto en X) y vertical (invertido porque v crece hacia arriba).
        const gx = (h[ym + xp] + 2 * h[row + xp] + h[yp + xp] - h[ym + xm] - 2 * h[row + xm] - h[yp + xm]) * 0.125;
        const gy = (h[ym + xm] + 2 * h[ym + x] + h[ym + xp] - h[yp + xm] - 2 * h[yp + x] - h[yp + xp]) * 0.125;
        let nx = -gx * kU, ny = -gy * kV, nz = 1.0;
        const invL = 1 / Math.hypot(nx, ny, nz);
        nx *= invL; ny *= invL; nz *= invL;
        const i = row + x, o = i * 4;
        const occ = Math.max(0.14, Math.min(1, 0.14 + 0.86 * Math.pow(Math.min(1, ao[i] * 0.72 + h[i] * 0.28), 1.15)));
        out[o] = Math.round((nx * 0.5 + 0.5) * 255);
        out[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        out[o + 2] = Math.round(h[i] * 255);
        out[o + 3] = Math.round(occ * 255);
      }
    }
    const t = new THREE.DataTexture(out, W, H, THREE.RGBAFormat);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    t.colorSpace = THREE.NoColorSpace;
    t.flipY = true;
    t.needsUpdate = true;
    return t;
  });
}

let dummyRelief = null;
export function blankRelief() {
  if (!dummyRelief) {
    const t = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1, THREE.RGBAFormat);
    t.colorSpace = THREE.NoColorSpace;
    t.needsUpdate = true;
    dummyRelief = t;
  }
  return dummyRelief;
}

export function treadRelief(material, kind) {
  const wet = kind === 'I' || kind === 'W';
  const r = material.userData?.relief;
  if (r) {
    r.map.value = wet ? reliefMap(kind) : blankRelief();
    r.on.value = wet ? 1 : 0;
    r.depth.value = wet ? CHANNEL_SPEC[kind].pomDepth : 0;
  }
  if (material.bumpMap) { material.bumpMap = null; material.needsUpdate = true; }
}

// Banda desenrollada. La UV horizontal da una vuelta sin costura, la vertical cruza la huella.
export function tread(kind, worn) {
  return once('tread' + kind + worn, () => {
    const W = 1024, H = 256, g = paintCanvas(W, H), img = g.createImageData(W, H);
    let seed = 3813;
    const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const turn = Math.PI * 2 / W;
    for (let y = 0; y < H; y++) {
      const shoulder = Math.abs(y - 128) / 128;
      const shade = 42 + rnd() * 8 + Math.sin(y * .18) * 2 - 12 * shoulder ** 3 + 5 * Math.cos(y * .071);
      for (let x = 0; x < W; x++) {
        const a = x * turn;
        const n = (x + y * W) * 4, v = shade + (rnd() - 0.5) * (worn ? 46 : 23)
          + 3 * Math.sin(a * 3 + Math.sin(y * .04)) + 2 * Math.sin(a * 21 + y * .37) + 2 * Math.cos(a * 5 - y * .52);
        img.data.set([v, v + 1, v + 3, 255], n);
      }
    }
    g.putImageData(img, 0, 0);
    // Estrías de molde, testigos de profundidad y grano arrastrado (envueltas en X).
    for (let i = 0; i < 1650; i++) {
      const x = rnd() * W, y = 15 + rnd() * 226, len = 1 + rnd() ** 4 * 30, th = .25 + rnd();
      g.fillStyle = rnd() < .42 ? '#0c090844' : '#b8b1a52a';
      g.fillRect(x, y, len, th);
      if (x + len > W) g.fillRect(x - W, y, len, th);
    }
    for (const y of [32, 37, 219, 224]) {
      g.fillStyle = '#13141688'; g.fillRect(0, y, W, 1.3);
      g.fillStyle = '#acaba949'; g.fillRect(0, y + 1.3, W, .75);
    }
    for (let x = 14; x < W; x += 128) for (const y of [68, 188]) {
      g.fillStyle = '#99958e'; g.beginPath(); g.ellipse(x, y + 1, 1.7, 2.4, 0, 0, 7); g.fill();
      g.fillStyle = '#080809'; g.beginPath(); g.ellipse(x, y, 1.7, 2.4, 0, 0, 7); g.fill();
    }
    if (kind !== 'dry') grooves(g, kind, W, H, false);
    if (worn) for (let i = 0; i < 3200; i++) {
      const y = 128 + (rnd() > 0.5 ? 1 : -1) * Math.pow(rnd(), 0.45) * 85;
      g.fillStyle = rnd() > 0.48 ? '#171619ab' : '#67615d80';
      g.beginPath(); g.ellipse(W * rnd(), y, 1 + rnd() * 7, 0.3 + rnd() ** 5 * 3, 0.18 * rnd(), 0, 7); g.fill();
    }
    const t = texture(g);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  });
}

export function tyreSide(color, blur = false) {
  return once('tyre' + color + blur, () => {
    const c = canvas(512, 512), g = c.getContext('2d');
    g.fillStyle = '#202126'; g.fillRect(0, 0, 512, 512);

    const ring=(r,w,ink)=>{
      g.lineWidth=w;g.strokeStyle=ink;g.beginPath();g.arc(256,256,r,0,Math.PI*2);g.stroke();
    };
    for(let i=166;i<243;i++)ring(i,1.2,'rgba(138,138,140,'+(.055+.043*Math.sin(i*2.6))+')');
    ring(172,4,'#101114');ring(176,1,'#595954');ring(226,2,'#121315');ring(228,1,'#55565a');
    ring(235,2,'#16171a');
    if(blur){
      g.globalAlpha=.33;ring(202,23,color);g.globalAlpha=.52;ring(212,3,color);
    }else{
      g.translate(256,256);g.textAlign='center';g.textBaseline='middle';
      for(let j=0;j<90;j++){
        g.rotate(Math.PI/45);
        g.fillStyle='#101114';g.fillRect(0,-239,1,j%3?9:14);
        g.fillStyle='#646461';g.fillRect(1,-239,.7,9);
      }
      const arc=(str,a,r,size,step,ink)=>{
        g.font='italic 900 '+size+'px Arial';g.fillStyle=ink;
        for(let i=0;i<str.length;i++){
          g.save();g.rotate(a+(i-(str.length-1)/2)*step);g.fillText(str[i],0,-r);g.restore();
        }
      };
      for(const a of [0,Math.PI]){
        arc('GRIPTEC',a,202,34,.125,color);
        arc('R  ZERO',a+1.58,202,30,.124,color);
        arc('RACING ONLY   •   18    RADIAL',a,181,7,.032,'#82807b');
        arc('R / 26',a+.8,204,15,.058,'#ddd7c4');
        for(let k=0;k<6;k++){
          g.save();g.rotate(a+2.17+k*.054);g.fillStyle=color;
          g.fillRect(-5,-212+10*(k%2),10,10);g.restore();
        }
      }
      g.fillStyle='#d5ccad';g.fillRect(-198,-18,11,36);
      for(let i=-16;i<=16;i+=3){g.fillStyle='#191919';g.fillRect(-197,i,9,i%2?1:2);}
    }
    return tex(c);
  });
}

export function wheelCover(teamColor) {
  return once('cover' + teamColor, () => {
    const c = canvas(512, 512), g = c.getContext('2d', { willReadFrequently: true });
    // Fondo de carbono mate
    g.fillStyle = '#16171a'; g.beginPath(); g.arc(256, 256, 256, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#222429'; g.beginPath(); g.arc(256, 256, 230, 0, Math.PI * 2); g.fill();

    for(let r=60;r<180;r++){
      g.strokeStyle=r%3?'#1e2025':'#303238';
      g.beginPath();g.arc(256,256,r,0,Math.PI*2);g.stroke();
    }
    g.translate(256,256);
    for(let i=0;i<36;i++){
      g.rotate(Math.PI/18);g.fillStyle=i%3?teamColor:'#dfdbcc';
      g.fillRect(-4,-91,10,16);
      g.fillStyle='#0a0b10';g.fillRect(-3,-169,6,16);
    }
    return tex(c);
  });
}


// Lesiones de la goma en un solo mapa de datos, repetido dos veces por vuelta:
// R crestas del graining · G perfil de cada ampolla (1 en el centro) · B a partir de qué nivel sale · A estrías de arrastre.
export function scars() {
  return once('scars',()=>{
    const W=1024,H=256,data=new Uint8Array(W*H*4),turn=Math.PI*2/W;
    // Dos millones de senos y potencias: con tabla se genera en una fracción.
    const wave4k=Float32Array.from({length:4096},(_,i)=>Math.sin(i*Math.PI/2048)), sin=t=>wave4k[t*(2048/Math.PI)&4095];
    const power=e=>Float32Array.from({length:257},(_,i)=>(i/256)**e), crest=power(1.3), tear=power(.8);
    let seed=9127;
    const rnd=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
    for(let y=0;y<H;y++){
      const streak=rnd();
      for(let x=0;x<W;x++){
        // Olas de goma arrastrada, atravesadas a la marcha y rotas a trozos.
        const a=x*turn, warp=1.7*sin(a*7+y*.055)+1.6*sin(a*19-y*.17)+1.5*sin(a*37+y*.37)+.9*sin(a*23-y*.71);
        const wave=.5+.5*sin(a*131+warp), torn=.5+.5*sin(a*47-y*.33+2.4*sin(a*13+y*.21)+1.7*sin(a*29-y*.11));
        const n=(x+y*W)*4;
        data[n]=255*Math.min(1,crest[wave*256|0]*(.12+.88*tear[torn*256|0])+.34*rnd());data[n+2]=255;data[n+3]=255*(.72*streak+.28*rnd());
      }
    }
    for(let i=0;i<460;i++){
      const at=.04+.96*rnd(), r=2.6+7.5*rnd()**2*(.4+.6*at), cx=rnd()*W, cy=8+rnd()*(H-16), p=rnd()*7, q=rnd()*7;
      const R=Math.ceil(r*1.7);
      for(let y=-R;y<=R;y++)for(let x=-R;x<=R;x++){
        const Y=Math.round(cy)+y;
        if(Y<0||Y>=H)continue;
        const far=Math.sqrt(x*x+y*y)/r;
        if(far>1.76)continue;
        const t=Math.atan2(y,x), d=far/(1+.1*sin(t*2+p)+.06*sin(t*3+q)+.05*sin(t*7+p));
        const n=(((Math.round(cx)+x)%W+W)%W+Y*W)*4, g=255*Math.max(0,1-d/1.45);
        if(g>data[n+1]){data[n+1]=g;data[n+2]=255*at;}
      }
    }
    const t=new THREE.DataTexture(data,W,H);
    t.wrapS=THREE.RepeatWrapping;
    t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;
    t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true;
    return t;
  });
}

// Acabado común al visor y a las ruedas instanciadas en carrera.
// defect: graining, ampollas, giro borroso y lado del coche · flats: ángulo y tamaño de dos planos
export function treadFragment(source, { relief = true } = {}) {
  const reliefDecls = relief ? `uniform sampler2D reliefMap;
uniform float reliefOn;
uniform float reliefDepth;
uniform float treadWidth;
` : '';
  const reliefMapBlock = relief ? `
      float grooveMask = 0.0;
      float reliefAO = 1.0;
      float reliefBlend = 0.0;
      vec2 treadUv = vMapUv;
      vec3 reliefNrm = vec3(0.0, 0.0, 1.0);
      vec3 rTan = vec3(1.0, 0.0, 0.0), rBit = vec3(0.0, 1.0, 0.0);
      bool hasFrame = false;
      vec2 rGx = dFdx(vMapUv), rGy = dFdy(vMapUv);
      float rPix = max(abs(rGx.x) + abs(rGy.x), 0.35 * (abs(rGx.y) + abs(rGy.y)));
      if (reliefOn > 0.5) {
        reliefBlend = (1.0 - smoothstep(0.28, 0.68, defect.z)) * (1.0 - smoothstep(0.012, 0.032, rPix));
        // Marco tangente exacto para orientación física de las paredes y paralaje 3D sin distorsión.
        vec3 ex = dFdx(-vViewPosition), ey = dFdy(-vViewPosition);
        float det = rGx.x * rGy.y - rGy.x * rGx.y;
        if (abs(det) > 1e-10) {
          float invD = 1.0 / det;
          rTan = normalize((ex * rGy.y - ey * rGx.y) * invD);
          rBit = normalize((ey * rGx.x - ex * rGy.x) * invD);
          hasFrame = true;
          vec3 vDir = normalize(vViewPosition);
          vec3 vN = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
          // Parallax Occlusion Mapping: desplaza el fondo del surco dentro de la goma al mirar en ángulo.
          float depthEff = reliefDepth * (1.0 - 0.35 * contact.z) * reliefBlend;
          if (reliefBlend > 0.05 && rPix < 0.014 && depthEff > 0.0005) {
            float vt = dot(vDir, rTan), vb = dot(vDir, rBit), vn = max(0.32, abs(dot(vDir, vN)));
            // Aspecto físico real: U = 2*pi*0.36 m, V = treadWidth m.
            vec2 pDir = vec2(vt / 2.262, vb / max(0.25, treadWidth)) * (depthEff / vn);
            // Limita el paso máximo para no estirar en ángulos rasantes.
            float pLen = length(pDir);
            if (pLen > 0.014) pDir *= 0.014 / pLen;
            const int STEPS = 8;
            float layerD = 1.0 / float(STEPS), curD = 0.0;
            vec2 dUv = pDir * layerD;
            vec2 cUv = treadUv;
            float hCur = textureGrad(reliefMap, cUv, rGx, rGy).b;
            float hPrev = hCur, dPrev = 0.0;
            for (int i = 0; i < STEPS; i++) {
              if (curD >= 1.0 - hCur) break;
              dPrev = curD; hPrev = hCur;
              curD += layerD;
              cUv -= dUv;
              hCur = textureGrad(reliefMap, cUv, rGx, rGy).b;
            }
            float after = (1.0 - hCur) - curD;
            float before = (1.0 - hPrev) - dPrev;
            float w = clamp(after / (after - before + 1e-5), 0.0, 1.0);
            treadUv = mix(cUv, cUv + dUv, w);
            treadUv.y = clamp(treadUv.y, 0.002, 0.998);
          }
        }
        vec4 rTex = textureGrad(reliefMap, treadUv, rGx, rGy);
        reliefNrm = normalize(vec3((rTex.rg * 2.0 - 1.0) * reliefBlend * 1.18, 1.0));
        float hNow = mix(1.0, rTex.b + contact.z * 0.22 * (1.0 - rTex.b), reliefBlend);
        grooveMask = 1.0 - smoothstep(0.16, 0.86, hNow);
        reliefAO = mix(1.0, mix(0.18, 1.0, rTex.a) * mix(0.32, 1.0, smoothstep(0.0, 0.85, rTex.b)), reliefBlend);
        // En giro rápido atenúa suavemente los canales circunferenciales sin estroboscopio.
        float blurBand = smoothstep(0.28, 0.68, defect.z);
        if (blurBand > 0.01) {
          float avgA = textureGrad(reliefMap, vec2(0.0, vMapUv.y), rGx, rGy).a;
          reliefAO = min(reliefAO, mix(1.0, 0.55 + 0.45 * avgA, blurBand));
        }
      }
` : `
      float grooveMask = 0.0;
      float reliefAO = 1.0;
      vec2 treadUv = vMapUv;
`;
  const reliefNormalBlock = relief ? `
        if (reliefOn > 0.5 && reliefBlend > 0.01 && hasFrame) {
          vec3 nBase = normalize(normal);
          vec3 T = normalize(rTan - nBase * dot(rTan, nBase));
          vec3 B = normalize(rBit - nBase * dot(rBit, nBase));
          normal = normalize(T * reliefNrm.x + B * reliefNrm.y + nBase * reliefNrm.z);
        }
` : '';
  return `${reliefDecls}uniform sampler2D worn;
uniform sampler2D scarMap;
const vec2 TWICE = vec2(2.0,1.0);
vec4 scarTex(vec2 uv, vec2 gx, vec2 gy) { return textureGrad(scarMap, uv*TWICE, gx*TWICE, gy*TWICE); }
// Goma limada: borde neto delante y detrás, y toda la huella de lado a lado.
float flatAt(float turn, float across, vec2 spot, float streak) {
  float a2 = across*across, size = (0.085+0.15*spot.y)*(1.0-0.42*a2*a2-0.12*a2);
  float d = abs(mod(turn-spot.x+3.14159265,6.2831853)-3.14159265);
  float on = smoothstep(0.0,0.16,spot.y)*(0.62+0.38*spot.y);
  // Cada estría acaba a su altura: el borde queda deshilachado.
  float m = 1.0-smoothstep(size*0.62,size*1.06,d+(streak-0.4)*0.085);
  return on*mix(m,size*0.32,defect.z)*(1.0-smoothstep(0.8,0.96,abs(across)));
}
`+source.replace('#include <map_fragment>',`
      #include <map_fragment>
      ${reliefMapBlock}
      // La caída deja el hombro exterior sin estrenar algo más de tiempo.
      float across = (treadUv.y - 0.5) * 2.0;
      float gloss = (1.0 - smoothstep(0.65, 0.93, abs(across))) *
        smoothstep(0.0, 1.0, abs(mould) + mould * across * (1.0 - abs(mould)));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012,0.013,0.016), gloss);
      vec3 wear = texture2D(worn,treadUv).rgb;
      // El desgaste actúa sobre la superficie de los tacos; no borra los surcos moldeados.
      diffuseColor.rgb = mix(diffuseColor.rgb,wear,contact.z * (1.0 - 0.85 * grooveMask)) + contact.w*vec3(0.058,0.035,0.012);
      vec2 slope = vec2(0.0);
      float hurt = 0.0, filed = 0.0, scars = defect.x+defect.y, spots = flats.y+flats.w;
      // Una goma sana no paga nada de esto.
      if (scars+spots > 0.0) {
        vec2 gx = dFdx(treadUv), gy = dFdy(treadUv);
        vec4 t = scarTex(treadUv,gx,gy);
        float turn = treadUv.x*6.2831853;
        if (scars > 0.0) {
          float inner = -across*defect.w;
          // El graining nace en el hombro interior y se va abriendo a manchas por la banda.
          float reach = 0.24 + 1.25*defect.x;
          float zone = defect.x*(1.0-smoothstep(reach*0.55,reach,abs(inner-0.42)))*(1.0-smoothstep(0.86,0.97,abs(across)));
          float cover = 0.0;
          if (zone > 0.0) {
            float patches = 0.5+0.26*sin(turn*5.0+3.0*sin(across*4.0+turn))+0.24*sin(turn*13.0+across*8.0);
            cover = smoothstep(1.0-1.2*zone, 1.35-1.2*zone, mix(patches,0.5,defect.z)+0.18) * smoothstep(0.0,0.06,zone);
          }
          // Las ampollas salen en anillo por la zona más caliente, primero sueltas y luego juntas.
          float ring = defect.y*(1.0-smoothstep(0.12+0.5*defect.y,0.3+0.65*defect.y,abs(inner-0.3)));
          float shown = smoothstep(-0.03,0.03,ring-t.b)*step(0.001,ring);
          float hole = shown*smoothstep(0.3,0.52,t.g), lip = shown*smoothstep(0.02,0.24,t.g)*(1.0-hole);
          // Relieve: dos lecturas más, solo donde hay lesión, la rueda gira despacio y la cresta ocupa más de un píxel.
          if (defect.z < 0.5 && cover+shown > 0.01 && max(abs(gx.x)+abs(gy.x),0.4*(abs(gx.y)+abs(gy.y))) < 0.004) {
            vec4 tx = scarTex(treadUv+gx,gx,gy), ty = scarTex(treadUv+gy,gx,gy);
            vec3 g = vec3(t.g,tx.g,ty.g), pit = smoothstep(0.3,0.52,g);
            vec3 h = cover*0.0016*vec3(t.r,tx.r,ty.r) + shown*(smoothstep(0.02,0.24,g)*(1.0-pit)*0.0011-pit*0.0028);
            slope = (h.yz-h.x)*(1.0-2.0*defect.z);
          }
          hole = mix(hole,ring*0.16,defect.z); lip = mix(lip,ring*0.1,defect.z);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.009),vec3(0.125,0.121,0.116),mix(t.r*cover,0.95,defect.z)), cover*0.85);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.088,0.083,0.078), lip*0.7);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.0035), hole);
          hurt = max(cover,max(hole,lip));
        }
        if (spots > 0.0) {
          float one = flatAt(turn,across,flats.xy,t.a), two = flats.w > 0.0 ? flatAt(turn,across,flats.zw,t.a) : 0.0;
          filed = max(one,two);
          vec3 bare = vec3(0.098,0.094,0.088)*(0.45+0.95*t.a);
          // En un plano muy profundo asoma la trama de la carcasa.
          float deep = one > two ? flats.y : flats.w;
          if (deep > 0.8) bare = mix(bare,vec3(0.3,0.26,0.19),0.6*smoothstep(0.8,0.97,deep)*smoothstep(0.1,0.7,sin(treadUv.y*330.0+treadUv.x*420.0))
            *smoothstep(0.75,1.0,filed)*(1.0-smoothstep(0.25,0.6,abs(across+0.35*defect.w)+0.3*t.a))*(1.0-defect.z));
          diffuseColor.rgb = mix(diffuseColor.rgb,bare,filed);
          slope *= 1.0-filed;
        }
        gloss *= 1.0-max(filed,hurt);
      }
      // Sombra de cavidad en el fondo y las paredes de los surcos (después de desgaste/lesiones).
      diffuseColor.rgb *= reliefAO;
    `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + (diffuseColor.g - 0.032)*3.2 + contact.z*0.1,0.27,0.91);
        roughnessFactor = mix(roughnessFactor, 0.185, gloss);
        // Dentro del surco la goma queda mate y sin brillo; los tacos superiores conservan el reflejo húmedo.
        roughnessFactor = mix(roughnessFactor, 0.94, grooveMask * 0.92);
        roughnessFactor = mix(roughnessFactor, 0.94, hurt);
        roughnessFactor = mix(roughnessFactor, 0.5, filed);
      `).replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        ${reliefNormalBlock}
        if (scars > 0.0 && defect.z < 0.5) {
          vec3 ex = dFdx(-vViewPosition), ey = dFdy(-vViewPosition);
          vec3 rx = cross(ey,normal), ry = cross(normal,ex);
          float det = dot(ex,rx)*faceDirection;
          normal = normalize(abs(det)*normal-sign(det)*(slope.x*rx+slope.y*ry));
        }
      `);
}

// Las lesiones de carrera se mueven en valores bajos (0,02–0,1): la respuesta las hace
// legibles desde el principio y deja sitio para el caso extremo.
// Por debajo de lo que se aprecia devuelve cero, y el sombreado se salta la lesión entera.
export const visible = (x,k) => x*k>.02?1-Math.exp(-k*x):0;

// Sitio de los planos en la circunferencia. La física solo dice cuánto plano hay; se marca
// donde la rueda toca el suelo al crecer, y si vuelve a bloquear cerca, agranda el mismo.
// spots: [ángulo, tamaño, ángulo, tamaño]
export function markFlats(spots, total, down, locked) {
  const sum=spots[1]+spots[3], grow=total-sum;
  if(total<=0){spots.fill(0);return;}
  if(Math.abs(grow)<1e-6)return;
  if(grow<0||(!locked&&sum>0)){const k=total/sum;spots[1]*=k;spots[3]*=k;return;}
  const gap=a=>Math.abs(((a-down)%(Math.PI*2)+Math.PI*3)%(Math.PI*2)-Math.PI);
  const near=k=>spots[k+1]>0&&gap(spots[k])<0.3;
  let k=near(0)?0:near(2)?2:spots[1]===0?0:spots[3]===0?2:-1;
  if(k<0)k=gap(spots[0])<gap(spots[2])?0:2;
  if(spots[k+1]===0)spots[k]=down;
  spots[k+1]+=grow;
}
