
import * as THREE from 'three';
import { paintCanvas, texture } from './livery.js';
const cache = new Map();
function once(key, create) { if (!cache.has(key)) cache.set(key, create()); return cache.get(key); }
const canvas = (w,h) => paintCanvas(w,h).canvas;
const tex = c => texture(c.getContext('2d'));

// El dibujo y el relieve comparten el mismo molde, incluida la unión de la vuelta.
function grooves(g,kind,height=false) {
  const full=kind==='W';
  for(const inset of height?[0,1,2]:[0]) {
    g.strokeStyle=g.fillStyle=height?['#aaa','#444','#000'][inset]:'#101216';
    g.lineWidth=Math.max(1,(full?7:4)-2*inset);
    for(let i=-1;i<34;i++) for(const s of [-1,1]) {
      const x=i*32;
      g.beginPath(); g.moveTo(x,128+s*9);
      g.bezierCurveTo(x+36,128+s*46,x-8,128+s*64,x+27,128+s*99);g.stroke();
    }
    for(const y of full?[61,103,153,195]:[86,170]) g.fillRect(0,y+inset,1024,7-2*inset);
  }
}

export function treadRelief(material,kind) {
  const wet=kind==='I'||kind==='W';
  const bump=wet?once('grooves'+kind,()=>{
    const g=paintCanvas(1024,256);
    g.fillStyle='white';g.fillRect(0,0,1024,256);
    grooves(g,kind,true);
    const map=texture(g);
    map.colorSpace=''; // datos de altura lineales
    return map;
  }):null;
  if(material.bumpMap===bump)return;
  if(Boolean(material.bumpMap)!==Boolean(bump))material.needsUpdate=true;
  material.bumpMap=bump;
  material.bumpScale=kind==='W'?0.005:0.003;
}

// Banda desenrollada. La UV horizontal da una vuelta, la vertical cruza la huella.
export function tread(kind, worn) {
  return once('tread'+kind+worn,()=>{
    const g=paintCanvas(1024,256), img=g.createImageData(1024,256);
    let seed=3813;
    const rnd=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
    for(let y=0;y<256;y++) {
      const shoulder=Math.abs(y-128)/128;
      const shade=42+rnd()*8+Math.sin(y*.18)*2-12*shoulder**3+5*Math.cos(y*.071);
      for(let x=0;x<1024;x++) {
        const n=(x+y*1024)*4, v=shade+(rnd()-0.5)*(worn?46:23)
          +3*Math.sin(x*.021+Math.sin(y*.04))+2*Math.sin(x*.13+y*.37)+2*Math.cos(x*.033-y*.52);
        img.data.set([v,v+1,v+3,255],n);
      }
    }
    g.putImageData(img,0,0);
    // Estrías de molde, testigos de profundidad y grano arrastrado.
    for(let i=0;i<1650;i++){
      const x=rnd()*1024,y=15+rnd()*226;
      g.fillStyle=rnd()<.42?'#0c090844':'#b8b1a52a';
      g.fillRect(x,y,1+rnd()**4*30,.25+rnd());
    }
    for(const y of [32,37,219,224]){
      g.fillStyle='#13141688';g.fillRect(0,y,1024,1.3);
      g.fillStyle='#acaba949';g.fillRect(0,y+1.3,1024,.75);
    }
    for(let x=14;x<1024;x+=128)for(const y of [68,188]){
      g.fillStyle='#99958e';g.beginPath();g.ellipse(x,y+1,1.7,2.4,0,0,7);g.fill();
      g.fillStyle='#080809';g.beginPath();g.ellipse(x,y,1.7,2.4,0,0,7);g.fill();
    }
    if(kind!=='dry') grooves(g,kind);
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
export function treadFragment(source) {
  return `uniform sampler2D worn;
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
      // La caída deja el hombro exterior sin estrenar algo más de tiempo.
      float across = (vMapUv.y - 0.5) * 2.0;
      float gloss = (1.0 - smoothstep(0.65, 0.93, abs(across))) *
        smoothstep(0.0, 1.0, abs(mould) + mould * across * (1.0 - abs(mould)));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012,0.013,0.016), gloss);
      vec3 wear = texture2D(worn,vMapUv).rgb;
      diffuseColor.rgb = mix(diffuseColor.rgb,wear,contact.z) + contact.w*vec3(0.058,0.035,0.012);
      vec2 slope = vec2(0.0);
      float hurt = 0.0, filed = 0.0, scars = defect.x+defect.y, spots = flats.y+flats.w;
      // Una goma sana no paga nada de esto.
      if (scars+spots > 0.0) {
        vec2 gx = dFdx(vMapUv), gy = dFdy(vMapUv);
        vec4 t = scarTex(vMapUv,gx,gy);
        float turn = vMapUv.x*6.2831853;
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
            vec4 tx = scarTex(vMapUv+gx,gx,gy), ty = scarTex(vMapUv+gy,gx,gy);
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
          if (deep > 0.8) bare = mix(bare,vec3(0.3,0.26,0.19),0.6*smoothstep(0.8,0.97,deep)*smoothstep(0.1,0.7,sin(vMapUv.y*330.0+vMapUv.x*420.0))
            *smoothstep(0.75,1.0,filed)*(1.0-smoothstep(0.25,0.6,abs(across+0.35*defect.w)+0.3*t.a))*(1.0-defect.z));
          diffuseColor.rgb = mix(diffuseColor.rgb,bare,filed);
          slope *= 1.0-filed;
        }
        gloss *= 1.0-max(filed,hurt);
      }
    `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + (diffuseColor.g - 0.032)*3.2 + contact.z*0.1,0.27,0.91);
        roughnessFactor = mix(roughnessFactor, 0.185, gloss);
        roughnessFactor = mix(roughnessFactor, 0.94, hurt);
        roughnessFactor = mix(roughnessFactor, 0.5, filed);
      `).replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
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
