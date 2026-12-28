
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


// Acabado común al visor y a las ruedas instanciadas en carrera.
export function treadFragment(source) {
  return 'uniform sampler2D worn;\n'+source.replace('#include <map_fragment>',`
      #include <map_fragment>
      // La caída deja el hombro exterior sin estrenar algo más de tiempo.
      float across = (vMapUv.y - 0.5) * 2.0;
      float gloss = (1.0 - smoothstep(0.65, 0.93, abs(across))) *
        smoothstep(0.0, 1.0, abs(mould) + mould * across * (1.0 - abs(mould)));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012,0.013,0.016), gloss);
      vec3 wear = texture2D(worn,vMapUv).rgb;
      diffuseColor.rgb = mix(diffuseColor.rgb,wear,contact.z) + contact.w*vec3(0.058,0.035,0.012);
    `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + (diffuseColor.g - 0.032)*3.2 + contact.z*0.1,0.27,0.91);
        roughnessFactor = mix(roughnessFactor, 0.185, gloss);
      `);
}
