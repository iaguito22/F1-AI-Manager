
import { paintCanvas, texture } from './livery.js';
const cache = new Map();
function once(key, create) { if (!cache.has(key)) cache.set(key, create()); return cache.get(key); }
const canvas = (w,h) => paintCanvas(w,h).canvas;
const tex = c => texture(c.getContext('2d'));

// Banda desenrollada. La UV horizontal da una vuelta, la vertical cruza la huella.
export function tread(kind, worn) {
  return once('tread'+kind+worn,()=>{
    const g=paintCanvas(1024,256), img=g.createImageData(1024,256);
    let seed=3813;
    const rnd=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
    for(let y=0;y<256;y++) {
      const shade=38+rnd()*7+Math.sin(y*0.25)*2;
      for(let x=0;x<1024;x++) {
        const n=(x+y*1024)*4, v=shade+(rnd()-0.5)*(worn?31:14);
        img.data.set([v,v+1,v+3,255],n);
      }
    }
    g.putImageData(img,0,0);
    if(kind!=='dry') {
      g.lineWidth=kind==='W'?7:4;
      for(let i=-1;i<34;i++) for(const s of [-1,1]) {
        const x=i*32;
        g.strokeStyle='#101216'; g.beginPath(); g.moveTo(x,128+s*9);
        g.bezierCurveTo(x+36,128+s*46,x-8,128+s*64,x+27,128+s*99);g.stroke();
      }
      for(const y of kind==='W'?[61,103,153,195]:[86,170]) g.fillStyle='#101115',g.fillRect(0,y,1024,7);
    }
    if(worn) for(let i=0;i<3200;i++){
      const y=128+(rnd()>0.5?1:-1)*Math.pow(rnd(),0.45)*85;
      g.fillStyle=rnd()>0.48?'#171619ab':'#67615d80';
      g.beginPath(); g.ellipse(1024*rnd(),y,1+rnd()*7,0.3+rnd()**5*3,0.18*rnd(),0,7);g.fill();
    }
    return texture(g);
  });
}

export function tyreSide(color, blur = false) {
  return once('tyre' + color + blur, () => {
    const c = canvas(512, 512), g = c.getContext('2d');
    g.fillStyle = '#202126'; g.fillRect(0, 0, 512, 512);

    // Anillo exterior de caucho
    g.strokeStyle = '#1d1f24'; g.lineWidth = 8;
    g.beginPath(); g.arc(256, 256, 245, 0, Math.PI * 2); g.stroke();

    // Banda de compuesto principal (vibrante)
    g.strokeStyle = color; g.lineWidth = 9;
    g.beginPath(); g.arc(256, 256, 229, 0, Math.PI * 2); g.stroke();

    // Filetes de acento interior y exterior de la banda
    g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 2;
    g.beginPath(); g.arc(256, 256, 233, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(256, 256, 211, 0, Math.PI * 2); g.stroke();

    // Anillo interior de unión con la llanta
    g.strokeStyle = '#22252b'; g.lineWidth = 6;
    g.beginPath(); g.arc(256, 256, 175, 0, Math.PI * 2); g.stroke();

    if (blur) {
      // (girando: la banda se emborrona con su propio color; con blanco encima el rojo se volvía rosa)
      g.globalAlpha = 0.55; g.strokeStyle = color; g.lineWidth = 18;
      g.beginPath(); g.arc(256, 256, 222, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1;
    } else {
      g.fillStyle = color; g.font = 'italic 900 29px "Titillium Web", Arial, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const a0 of [0, Math.PI]) {
        const txt = 'GRIPTEC';
        for (let k = 0; k < txt.length; k++) {
          g.save(); g.translate(256, 256);
          g.rotate(a0 + (k - 3) * 0.113);
          g.fillText(txt[k], 0, -200);
          g.restore();
        }
      }
      // Marcas de código de barras / RFID en el flanco
      g.fillStyle = 'rgba(255,255,255,0.6)';
      for (let i = 0; i < 6; i++) {
        g.fillRect(250 + (i % 2 ? 3 : 0), 65 + i * 4, 12, 2);
        g.fillRect(250 + (i % 2 ? 3 : 0), 435 + i * 4, 12, 2);
      }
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

    // Aletas / radios aerodinámicos de la llanta (10 álabes de flujo)
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      g.save();
      g.translate(256, 256);
      g.rotate(a);
      g.fillStyle = i % 2 === 0 ? '#2d3038' : '#1b1c20';
      g.beginPath();
      g.moveTo(60, -10); g.lineTo(220, -22); g.lineTo(218, 12); g.lineTo(60, 6);
      g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 1.5; g.stroke();
      g.restore();
    }

    // Anillo aerodinámico con color de equipo
    g.strokeStyle = teamColor; g.lineWidth = 14;
    g.beginPath(); g.arc(256, 256, 185, 0.2, 2.3); g.stroke();
    g.beginPath(); g.arc(256, 256, 185, 3.3, 5.4); g.stroke();

    g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 2;
    g.beginPath(); g.arc(256, 256, 194, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(256, 256, 176, 0, Math.PI * 2); g.stroke();

    // Centro / tuerca de bloqueo central de titanio anodizado
    g.fillStyle = '#0f1012'; g.beginPath(); g.arc(256, 256, 56, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#8e96a0'; g.beginPath(); g.arc(256, 256, 42, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#b0b8c2'; g.beginPath(); g.arc(256, 256, 32, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#1c1e22'; g.beginPath(); g.arc(256, 256, 18, 0, Math.PI * 2); g.fill();

    // 5 pines de bloqueo de rueda
    g.fillStyle = '#111316';
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      g.beginPath(); g.arc(256 + Math.cos(a) * 110, 256 + Math.sin(a) * 110, 12, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.2)'; g.lineWidth = 2; g.stroke();
    }
    return tex(c);
  });
}

