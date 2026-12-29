// Pequeños lugares del puerto. Los objetos estáticos se hornean con el
// resto del kit de Cascade Valley, también las ruedas y los farolillos.
import * as THREE from 'three';
import { addCrowd } from '../world/crowd.js';
import { Kit } from './kit.js';
import { rng } from './noise.js';
import { mouth } from './byways.js';

const paint = (r,g,b,e=0) => ({c:[r,g,b],e});
const vermilion=paint(.72,.046,.014), cream=paint(.81,.75,.59), green=paint(.018,.19,.132);
const paper=paint(.9,.48,.12,1.3), lamp=paint(1,.23,.012,2.1), white=paint(.93,.93,.87);
const iron=paint(.036,.038,.041), tyre=paint(.014,.013,.012), glass={c:[.032,.073,.083],r:.14,k:.36};
const wood={l:'tablaOscura',c:[1.2,.96,.68]}, cedar={l:'tabla',c:[1.13,.91,.64]};
const metal={l:'chapa',c:[.93,.98,1.01],k:.4}, slate={l:'teja',c:[.17,.23,.26]};
const stone={l:'silleria',c:[.61,.64,.59],s:2.4}, paving={l:'adoquin',c:[.7,.67,.59]};
const world=(k,x,y,z)=>new THREE.Vector3(x,y,z).applyMatrix4(k.m);
function disk(k,x,y,z,r,d,col,axis='z',n=16) {
  const m=new THREE.Matrix4();
  if(axis==='z')m.makeRotationX(Math.PI/2);else m.makeRotationZ((axis==='-x'?1:-1)*Math.PI/2);
  k.mul(m.setPosition(x,y,z));
  k.cyl(0,-d/2,0,r,r,d,n,col);
  k.pop();
}
function lantern(k,x,y,z,shade) {
  k.cyl(x,y-.48,z,.156,.265,.17,10,shade);
  k.cyl(x,y-.31,z,.265,.265,.55,10,shade);
  k.cyl(x,y+.24,z,.265,.14,.17,10,shade);
  for(const h of [-.51,.39]) k.cyl(x,y+h,z,.158,.158,.084,10,iron);
  for(let j=0;j<4;j++) k.cyl(x,y-.24+j*.14,z,.27,.27,.016,10,wood);
}
function cone(k,x,z) {
  k.box(x,0,z,.47,.06,.47,tyre);
  k.cyl(x,.06,z,.205,.03,.77,9,vermilion);
  k.cyl(x,.34,z,.15,.111,.17,9,white);
}
// Luz rebotada de los faroles en la madera y la lona. Se hornea en los
// vértices del kit una vez, en coordenadas locales de cada fachada.
function lanternLight(k,start,lights) {
  const local=k.m.clone().invert(), p=new THREE.Vector3(), n=new THREE.Vector3();
  for(let i=start;i<k.p.length;i+=3){
    const e=i/3*4+2;
    if(k.k[e]>0)continue;
    p.fromArray(k.p,i).applyMatrix4(local);
    n.fromArray(k.n,i).transformDirection(local);
    let fill=0;
    for(const [x,y,z,power] of lights){
      const dx=x-p.x,dy=y-p.y,dz=z-p.z,d2=dx*dx+dy*dy+dz*dz;
      const facing=Math.max(0,(n.x*dx+n.y*dy+n.z*dz)/Math.sqrt(.01+d2));
      fill+=power*(.22+.78*facing)/(1+d2);
    }
    k.k[e]=Math.min(.31,fill)*(k.k[e-2]>=0?.48:1);
  }
}
function house(k,tea){
  const start=k.p.length;
  const pine={l:'tablaClara',c:[1.28,.92,.58]};
  k.box(0,0,-1,7.8,3.54,4.5,tea?cream:pine);
  k.gable(0,3.58,-1,7.8,4.5,1.96,.68,slate,wood,.33);
  for(const a of [-1,1])for(let i=0;i<15;i++){
    const x=a*(i+.58)*.307,y=5.86-Math.abs(x)*.503;
    k.beam([x,y,-3.93],[x,y,1.93],.072,.09,{l:'teja',c:[.34,.42,.49]});
  }
  k.tri(0,3.52,1.26,7.8,1.98,1,tea?wood:pine);
  k.tri(0,3.52,-3.26,7.8,1.98,-1,wood);
  k.box(0,5.69,-1,.29,.21,6.12,slate);
  for(const x of [-3.75,-1.23,1.23,3.75])k.box(x,0,1.37,.19,3.63,.19,wood);
  for(const x of [-2.46,0,2.46]){
    const h=x===0?.12:.87;
    k.box(x,h,1.29,2.23,2.46-h,.099,x===0?wood:paint(.77,.37,.11,tea?.56:.42));
    for(let i=-3;i<=3;i++) k.box(x+i*.31,h,1.355,.041,2.51-h,.038,wood);
    for(let i=0;i<3;i++) k.box(x,1.1+i*.7,1.38,2.24,.058,.043,wood);
  }
  k.box(0,2.85,2.13,8.42,.19,2.17,slate);
  if(tea){
    for(let j=-4;j<=4;j++)lantern(k,.86*j,2.4,2.96,j%2?vermilion:paper);
    for(let j=-2;j<=2;j++)k.box(.46*j,1.68,1.57,.44,.84,.042,green,'nsewtb');
    for(const x of [-2.8,2.9]) k.box(x,.4,3.03,1.86,.165,.54,vermilion);
    k.cyl(-2.51,3.15,-1,.15,.15,2.82,9,iron);
    for(let j=-4;j<5;j++)k.box(.89*j,2.75,2.13,.09,.16,2.35,cedar);
    for(const x of [-2.8,2.9]) for(const o of [-.67,.67])k.box(x+o,0,3,.14,.42,.47,wood);
  }else{
    // Cercha y borde del tejado contra el hastial claro.
    for(const a of [-1,1])k.beam([0,5.48,1.39],[a*3.9,3.52,1.39],.15,.18,wood);
    k.box(0,3.54,1.37,.19,1.96,.21,wood);
    k.box(0,3.51,1.37,7.86,.15,.22,wood);
    for(let j=0;j<5;j++)for(let i=0;i<7-j;i++){
      const x=-3.52+(i+j*.5)*.49,y=.26+j*.432;
      disk(k,x,y,2.16,.245,1.61,wood);
      disk(k,x,y,2.973,.21,.03,pine);
      disk(k,x,y,2.992,.095,.013,wood);
    }
    for(let j=0;j<3;j++)cone(k,1.6+j*.87,2.7+.25*Math.sin(j));
    k.beam([2.4,0,2],[3,2.3,1.48],.062,.07,cedar);k.box(3,2.17,1.48,.61,.22,.07,iron);
    lanternLight(k,start,[[-2.36,2.27,3.35,.59],[2.36,2.27,3.35,.59]]);
  }
}
function shrine(k) {
  for(let j=0;j<9;j++)k.box(0,0,3.74-j*.69,5.31,j*.22+.15,.7,stone);
  for(const x of [-2.31,2.31]){
    k.cyl(x,1,-.38,.47,.41,.76,12,stone);
    k.cyl(x,1.76,-.38,.265,.218,4.94,14,vermilion);
    k.cyl(x,1.76,-.38,.28,.28,.62,14,iron);
    k.cyl(x,6.18,-.38,.42,.29,.22,14,iron);
  }
  k.box(0,5.24,-.38,6.35,.27,.32,vermilion);
  k.box(0,5.46,-.38,.69,.79,.18,wood);
  k.box(0,6.41,-.38,7.36,.34,.64,vermilion);
  for(let i=-5;i<5;i++){
    const p=j=>[j*.82,6.85+.015*j*j,-.38],q=j=>[j*.446,4.64+.021*j*j,-.38];
    k.beam(p(i),p(i+1),.83,.24,iron);k.beam(q(i),q(i+1),.095,.079,cedar);
    if(i%2===0)k.box(i*.446,q(i)[1]-.34,-.38,.1,.36,.076,cream);
  }
  for(const side of [-1,1]) for(let j=0;j<3;j++){
    const x=side*3.35,z=2.38-j*1.6,h=.45+j*.39;
    k.cyl(x,0,z,.55,.49,h,8,stone);
    k.cyl(x,h,z,.42,.245,.78,10,stone);
    k.cyl(x,h+.5,z,.35,.27,.22,10,vermilion);
    k.cyl(x,h+.72,z,.25,.32,.28,12,stone);
    k.cyl(x,h+1,z,.32,.12,.17,12,stone);
    k.cyl(x,h+1.16,z,.33,.09,.141,10,vermilion);
    for(const a of [-1,1]){
      disk(k,x+a*.102,h+.93,z+.302,.037,.042,iron);
      k.beam([x+a*.337,h+.24,z+.15],[x+a*.052,h+.47,z+.412],.143,.156,paving);
    }
    k.box(x,h+.52,z+.303,.34,.23,.053,vermilion);
  }
}
function bus(k){
  k.box(-1.3,0,-.8,5.4,3.2,.24,wood);
  for(const x of [-3.89,1.3])k.box(x,0,1.3,.16,3.25,.16,wood);
  k.box(-1.3,3.21,.23,5.97,.2,3.01,green);
  k.box(-1.3,.6,.23,4.2,.12,.72,cedar);
  for(const x of [-3,.4])k.box(x,0,.24,.14,.62,.75,iron);
  k.box(.31,1.21,-.63,1.16,1.61,.12,cream);
  for(let j=0;j<11;j++) k.box(.3,1.34+.121*j,-.545,.87,.029,.045,j%3?iron:vermilion);
  k.cyl(-4.37,0,2,.079,.079,3.4,8,cream);
  k.box(-4.37,2.7,2,1.17,1.45,.18,paint(.018,.19,.41));
  k.box(-4.37,3.12,2.1,.78,.73,.027,cream);
  k.box(-4.37,3.42,2.123,.64,.31,.025,iron);
  for(const x of [-4.62,-4.12]){
    k.box(x,3.015,2.1,.12,.17,.04,tyre);
    disk(k,x,3.25,2.129,.061,.041,green);
  }
  for(let j=0;j<2;j++){
    const x=2.39+j*1.5;
    k.box(x,0,.24,1.39,2.55,1.09,j?white:vermilion);
    k.box(x,1.1,.81,1.24,1.27,.1,iron);
    for(let t=0;t<3;t++){
      k.box(x,1.19+t*.37,.91,1.18,.06,.08,paper);
      for(let m=-3;m<=3;m++) k.cyl(x+m*.16,1.26+t*.37,.91,.057,.063,.22,6,[cream,green,vermilion,lamp][(t+m+3)%4]);
    }
    k.box(x,.26,.81,1.03,.31,.06,iron);
  }
  k.cyl(1.34,.04,1.23,.12,.063,.93,9,paint(.021,.14,.54));
  k.cyl(1.34,.97,1.23,.017,.017,.25,6,white);
}
function vehicle(k,van,col){
  const w=van?2.19:1.88;
  k.box(0,.29,0,w,.74,4.37,col);
  if(van){
    k.box(0,1.03,-.52,w-.16,1.26,3.11,col);
    k.box(0,1.03,1.07,w-.22,.94,1.45,glass);
    k.box(0,1.99,1.13,w-.16,.11,1.59,col);
  }else{
    // Luna inclinada, pilares del habitáculo y molduras laterales.
    k.box(0,1.6,-.46,1.61,.083,2.25,col);
    for(const a of [-1,1]){
      const lf=[a*.896,1.03,1.31],rf=[a*.79,1.61,.65],rb=[a*.79,1.61,-1.55],lb=[a*.89,1.03,-2];
      k.face([lf,rf,rb,lb],glass,null,true);
      k.beam(lf,rf,.069,.073,col);
      k.beam(lb,rb,.11,.08,col);
      k.beam([a*.903,1.02,-.48],[a*.797,1.59,-.48],.064,.071,iron);
      k.box(a*.942,.339,0,.041,.093,3.96,tyre);
      for(const z of [-1,.07])k.box(a*.943,.84,z,.032,.05,.22,iron);
    }
    for(const a of [-1,1]){
      const f=a>0?1.31:-2,t=a>0?.65:-1.55;
      k.face([[-.896,1.03,f],[.896,1.03,f],[.79,1.61,t],[-.79,1.61,t]],glass,null,true);
    }
  }
  k.box(0,.45,2.2,w,.16,.12,iron);
  k.box(0,.71,2.196,.87,.23,.09,tyre);
  k.box(0,.44,2.29,.49,.21,.03,cream);
  for(const a of [-1,1]){
    k.box(a*w*.388,.67,2.202,.39,.2,.08,white);
    k.box(a*w*.465,1.22,1.41,.2,.21,.15,col);
    k.box(a*w*.42,.68,-2.21,.26,.23,.07,vermilion);
    for(const z of [-1.4,1.4]){
      const x=a*w*.5;
      const axis=a>0?'x':'-x';
      disk(k,x,.357,z,.36,.225,tyre,axis);
      disk(k,x+a*.116,.357,z,.218,.037,metal,axis);
      disk(k,x+a*.141,.357,z,.116,.031,iron,axis);
    }
    if(van){
      k.cyl(a*.62,2.13,1.32,.19,.16,.26,9,lamp);
      k.box(a*w*.47,1.34,-.53,.1,.38,3.01,white);
    }
  }
}

function overlook(k) {
  for(let j=0;j<2;j++){
    k.push(4.3*j-2.42,0,-1.23,j?.65:-.21);
    vehicle(k,false,j?paint(.96,.91,.73,.11):paint(.25,.36,.56,.11));k.pop();
  }
  k.box(0,.84,3.09,9.73,.11,.12,cedar);
  for(let x=-4.75;x<5;x+=1.19)k.box(x,0,3.09,.12,.87,.12,wood);
  for(const x of [-2.4,.22,2.91]){
    for(let i=0;i<3;i++) k.beam([x+.58*Math.sin(i*2.09),.02,2+.58*Math.cos(i*2.09)],[x,1.47,2],.048,.042,iron);
    k.box(x,1.44,2,.34,.22,.21,tyre);
    disk(k,x,1.56,2.46,.11,.73,white);
    disk(k,x,1.56,2.84,.124,.12,iron);
  }
}
function stall(k){
  const start=k.p.length, lights=[];
  for(const x of [-2.7,2.7])for(const z of [-1.5,1.5])k.box(x,0,z,.096,3.23,.096,metal);
  for(let i=-5;i<5;i++){
    const x=i*.6+.3,c=i%2?vermilion:cream;
    for(const d of [-1,1])k.beam([x,3.7,0],[x,2.85,d*2],.603,.09,c);
    k.box(x,2.4,1.96,.6,.48,.12,c);
    if(!(i%2)){
      lantern(k,x,2.07,1.78,paper);
      lights.push([x,2.06,2.46,.38]);
    }
  }
  // Listones y ribete de madera del mostrador.
  for(let i=-8;i<=8;i++)k.box(i*.32,0,1.24,.32,1.1,.94,i%2?green:paint(.027,.25,.17));
  for(const h of [.11,.98])k.box(0,h,1.733,5.52,.075,.05,cedar);
  k.box(0,1.1,1.24,5.77,.1,1.08,cedar);
  for(let i=-7;i<8;i++) k.cyl(i*.34,1.2,1.42,.091,.087,.24,7,i%3?cream:vermilion);
  k.box(3.43,0,1.71,1.18,.66,.54,green);k.box(3.43,.66,1.71,1.2,.085,.57,white);
  lanternLight(k,start,lights);
}
function lookout(k){
  k.box(0,.2,0,5,1.17,2.7,green);
  for(const a of [-1,1])for(const b of [-1,1])k.box(a*2.38,.1,b*1.29,.12,2.9,.12,cream);
  k.box(0,3,0,5.71,.19,3.57,vermilion);
  for(const a of [-1,1]){
    k.cyl(3.1*a,.01,1.4,.181,.18,.72,8,vermilion);
    k.cyl(3.1*a,.72,1.4,.12,.1,.16,8,iron);
    k.box(3.1*a,.29,1.4,.33,.2,.33,white);
    cone(k,3.9*a,1.4);
  }
}
function boat(k,groundAt,plants,visitors) {
  // Orillas pedregosas del estrecho bajo el viaducto.
  const r=rng(3919);
  for(let j=0;j<175;j++){
    const z=1232+r()*57, right=j%2;
    let a=-241,b=right?-212:-278;
    for(let i=0;i<8;i++){
      const m=(a+b)*.5;
      if(groundAt(m,z)>23)b=m;else a=m;
    }
    const x=b+(right?1:-1)*(r()*6-2.25),y=groundAt(x,z);
    if(y<20||y>30)continue;
    const h=.29+1.96*r(),w=h*(.81+.73*r());
    k.push(x,y-.27*h,z,r()*6.28);
    const rim=[],base=[],top=[];
    for(let i=0;i<7;i++){
      const c=Math.cos(i*.8976),s=Math.sin(i*.8976),f=.75+r()*.36;
      base.push([c*w*.77,-h*1.6,s*h*.8]);
      rim.push([c*w*f,h*(.46+.33*r()),s*h*f]);
      top.push([c*w*.56,h*(.78+.38*r()),s*h*.56]);
    }
    for(let i=0;i<7;i++){
      const t=(i+1)%7,rock={l:'grava',c:[.28,.29,.26],s:6.7,r:.55};
      k.face([base[i],rim[i],rim[t],base[t]],rock);
      k.face([rim[i],top[i],top[t],rim[t]],rock);
    }
    k.face(top.reverse(),{l:'grava',c:[.19,.25,.085],s:5.8});
    k.pop();
    if(y>23.1 && r()<.63)plants.push([x,z,'espino',.39+r()*.58,y+h*.32]);
    if(y>22.35 && y<23.3)for(let f=0;f<8;f++){
      const dx=r()-.5,dz=r()-.5;
      k.beam([x+dx,y-.32,z+dz],[x+dx*1.53,y+.51+r()*1.08,z+dz*1.43],.043,.061,paint(.144,.198,.046));
    }
  }
  k.push(-245,23,1260,-.96);
  // Cuadernas de la barca. La borda se ensancha y sube al llegar a la proa.
  const frames=[[-2.25,.67,.67],[-1.77,.8,.58],[-.17,.91,.55],[1.18,.88,.62],[1.94,.67,.71],[2.43,.37,.86],[2.81,.026,1.04]];
  const hull={l:'tabla',c:[.074,.34,.29]},gunwale={l:'tablaClara',c:[1.2,1.09,.77]};
  for(const a of [-1,1]){
    for(let i=0;i<frames.length-1;i++){
      const pt=(j,t)=>{const [z,w,h]=frames[j];return [a*w*(.64+.36*t),-.35+(h+.35)*t,z]};
      for(let j=0;j<4;j++){
        const f=j/4,t=(j+1)/4;
        k.face([pt(i,f),pt(i,t),pt(i+1,t),pt(i+1,f)],j===0?iron:hull,null,true);
        k.beam(pt(i,t),pt(i+1,t),.044,.034,j===3?gunwale:wood);
      }
      k.beam(pt(i,.21),pt(i,1.02),.085,.06,cedar);
      k.beam(pt(i,1),pt(i+1,1),.115,.091,gunwale);
    }
  }
  k.box(0,-.31,-2.25,1.32,.97,.11,hull);
  for(let i=-3;i<=3;i++)k.box(i*.19,.074,-.25,.182,.04,3.8,wood);
  k.face([[-.84,.12,1.48],[0,.12,2.77],[.84,.12,1.48]],cedar,null,true);
  k.face([[-.59,.66,2.04],[0,1.04,2.81],[.59,.66,2.04]],cedar,null,true);
  for(const z of [-1.57,-.12,1.22])k.box(0,.437,z,1.6,.096,.37,cedar);
  k.box(0,.53,-2.22,.47,.42,.49,iron);
  k.box(0,.94,-2.22,.46,.046,.48,cream);
  k.cyl(-.33,.19,.91,.17,.196,.32,10,metal);
  for(const a of [-1,1]){
    k.beam([a*.32,.91,.91],[a*1.93,.11,-1.1],.055,.058,cedar);
    k.beam([a*1.93,.11,-1.1],[a*2.22,-.027,-1.52],.155,.052,cedar);
  }
  visitors.push({p:world(k,0,.079,-.18).toArray(),yaw:-.78,sit:true,cell:2,color:0xbb4624});
  k.beam([.053,.87,.24],[1.91,2.51,3.45],.024,.025,wood);
  k.beam([1.91,2.51,3.45],[1.93,.012,4.62],.008,.009,metal);
  k.cyl(1.93,-.016,4.62,.043,.037,.119,7,vermilion);
  k.pop();
}

// Grava suelta sobre el talud y un borde de piedra con juntas irregulares.
function garden(k,r,site,plants,groundAt) {
  const peat={l:'grava',c:[.53,.47,.33]},moss={l:'piedra',c:[.276,.397,.088]};
  const pots=site==='tea'||site==='bus'||site==='logs'||site==='stall';
  k.box(0,-.17,0,10.66,.17,8.52,peat);
  // El extremo del camino sigue la cota real de la cuneta.
  for(let j=0;j<5;j++){
    const z=4.26+j*.47;
    const h=(x,t)=>{const p=world(k,x,0,t);return Math.min(.01,(groundAt(p.x,p.z)-p.y+.04)*(t-4.26)/2.35)};
    const pt=(x,t)=>[x,h(x,t),t];
    k.face([pt(-1.06,z+.47),pt(1.06,z+.47),pt(1.06,z),pt(-1.06,z)],peat);
  }
  // Talud de grava con piedra irregular. Donde cae la ladera cierra el
  // espacio hasta la rasante del patio, dejando el camino entre dos alas.
  const rock={l:'mamposteria',c:[.63,.65,.42],s:1.75};
  const bank=(x,j)=>{
    const t=j/4,l=Math.abs(x)/5.36;
    const z=4.18+t*(2.45-1.11*l+.155*Math.sin(x*3.71));
    const p=world(k,x,0,z);
    return [x,Math.min(.01,groundAt(p.x,p.z)-p.y-.09)*t*t-.11-.17*t+.059*Math.cos(4*x),z];
  };
  for(let j=0;j<20;j++){
    const x=(j-9.5)*.536;
    if(Math.abs(x)>1.06)for(let i=0;i<4;i++){
      const left=q=>bank(x-.268,q),right=q=>bank(x+.268,q);
      k.face([left(i+1),right(i+1),right(i),left(i)],i>1?moss:rock);
    }
    const h=.12+r()*.16;
    if(Math.abs(x)>1.06)k.box(x,-.61,4.21,.53,.49,.41,stone);
    const cap=r()<.36?moss:paving;
    if(Math.abs(x)>1.06)k.box(x,-.15,4.21,.52,h,.47,cap);
    if(Math.abs(x)>1.5 && r()<.59){
      const p=world(k,x,-.16,4.42);
      plants.push([p.x,p.z,'espino',.085+r()*.13,p.y]);
    }
  }
  for(const a of [-1,1]){
    for(let i=0;i<8;i++){
      const p=world(k,a*(5+r()*1.25),-.31,3.8-i*1.04);
      plants.push([p.x,p.z,'espino',(i<4?.19:.43)+r()*.22,p.y]);
    }
    const p=world(k,a*5.61,0,-4.76);
    plants.push([p.x,p.z,a>0?'arce':'hinoki',a>0?1.12:.53]);
    if(pots)for(let j=0;j<2;j++){
      const x=a*(4.4-j*.77),z=2.52+j*.57;
      k.cyl(x,.01,z,.232,.36,.48,10,{l:'teja',c:[.92,.56,.27]});
      k.cyl(x,.44,z,.38,.38,.106,10,cedar);
      const q=world(k,x,.44,z);plants.push([q.x,q.z,'espino',.179,q.y]);
    }
  }
  if(site==='tea'||site==='stall'||site==='view'){
    // Nobori con emblema de montaña junto al acceso.
    const x=site==='view'?4.63:-4.73,z=3.23;
    k.cyl(x,.01,z,.039,.037,4.25,8,cedar);
    k.box(x+.43,4.12,z,1.14,.043,.044,wood);
    const fabric=site==='tea'?vermilion:paint(.023,.144,.199);
    k.box(x+.5,1.19,z,.84,2.88,.031,fabric);
    for(const h of [1.32,1.44,3.83])k.box(x+.5,h,z+.018,.84,.042,.012,cream);
    disk(k,x+.51,3.28,z+.024,.251,.016,paper);
    for(const a of [-1,1]){
      k.beam([x+.12,2.12+a*.19,z+.034],[x+.48,2.54+a*.19,z+.034],.034,.112,cream);
      k.beam([x+.48,2.54+a*.19,z+.034],[x+.86,2.12+a*.19,z+.034],.034,.112,cream);
    }
  }
  if(site==='stall'||site==='bus'){
    k.box(-2,.51,3.57,2.7,.109,.52,cedar);
    for(const x of [-3,-1])k.box(x,0,3.57,.108,.54,.42,wood);
    for(let j=0;j<3;j++){
      k.box(4.44,.42*j,-.4,.86,.411,.78,cedar);
      k.box(4.44,.42*j+.19,.005,.32,.085,.02,wood);
    }
    for(const x of [1.71,2.99]) {
      disk(k,x,.52,3.63,.47,.06,iron);
      disk(k,x,.52,3.68,.412,.03,metal);
      k.beam([x,.52,3.75],[2.28,1.08,3.75],.06,.06,vermilion);
    }
    k.beam([1.71,.52,3.75],[2.02,1.47,3.75],.056,.054,metal);
    k.box(2.27,1.065,3.75,.39,.11,.14,tyre);
  }
  if(site==='shrine'){
    for(let j=0;j<14;j++){
      k.box(0,-1,-2.36-j*.52,4.38,3+j*.192,.55,stone);
      if(j%2===0)for(const a of [-1,1])k.cyl(a*2.15,1.81+j*.192,-2.36-j*.52,.094,.1,1.29,7,vermilion);
    }
    for(const a of [-1,1])k.beam([a*2.15,3.05,-2.36],[a*2.15,5.46,-8.92],.14,.11,wood);
    k.box(0,4.37,-9.61,4.4,2.21,2.81,wood);
    k.gable(0,6.65,-9.61,4.52,3.14,1.37,.68,slate,wood);
    for(const x of [-1.52,1.52])lantern(k,x,6.04,-7.77,paper);
  }
  if(site==='logs'||site==='flags'){
    for(let j=0;j<5;j++)k.box(-3.2+r()*.1,.28*j,3.54,1.93,.245,.47,j%2?wood:cedar);
    for(let j=0;j<3;j++)k.cyl(.65+j*.57,.04,3.56,.219,.245,.65,9,j%2?green:metal);
    for(const a of [-1,1])lantern(k,2.36*a,2.35,1.78,paper);
  }
}
function slope(nat,world,r){
  const route=nat.terrain.routes[1].strip;
  for(let j=0;j<225;j++){
    const p=route[15+Math.floor(r()*37)], d=(r()<.36?-1:1)*(7+23*r());
    const x=p.x+p.tz*d, z=p.z-p.tx*d;
    if(nat.edgeRaw(x,z)<5||nat.terrain.nearRoad(x,z,1.66)||world.meshY(x,z)<p.y-12) continue;
    nat.extraTrees.push([x,z,r()<.55?'espino':r()<.5?'roble':'sugi',.51+.97*r()]);
  }
}

// Luz indirecta pintada por vértice sobre grava y tablas, sin luces de escena.
function glow(k,x,z,radius,peak){
  for(let j=-4;j<4;j++)for(let i=-4;i<4;i++){
    const u=x+radius*i*.25,v=z+radius*j*.25,d=radius*.25,start=k.k.length;
    k.face([[u,.012,v+d],[u+d,.012,v+d],[u+d,.012,v],[u,.012,v]],{l:'grava',c:[.53,.39,.2]});
    for(let n=0;n<4;n++){
      const r2=((i+(n===1||n===2))**2+(j+(n<2))**2)/16;
      k.k[start+n*4+2]=peak*Math.max(0,1-r2)**2;
    }
  }
}

function hamlet(nat,T,terrain){
  const groundAt=terrain.meshY;
  const openings=[];
  const plants=[],random=rng(8707);
  const visitors=[],r=rng(7313), plots=[];
  // Frente hacia el coche que llega. En los tramos con desnivel el zócalo
  // se prolonga bajo la ladera para que no quede un hueco al pie del edificio.
  for(const [s,side,site,people] of [[1580,-1,'tea',9],[1940,1,'bus',3],[2180,-1,'stall',16],
      [3090,-1,'shrine',3],[3650,-1,'view',5],[4590,1,'logs',2],[4900,-1,'flags',3]]){
    const i=T.idx(s), p=T.pos(s,side*(T.barrier(s,side)+8.7)), yaw=Math.atan2(-T.tx[i],-T.tz[i])+side*.84;
    const floor=p[1]+(site==='view'?2:site==='shrine'?.64:1.16);
    const k=new Kit().push(p[0],floor,p[2],yaw);
    if(['tea','view','stall','shrine','logs'].includes(site)){
      const patio=world(k,0,1.52,2.77);
      const sun=terrain.sunDir;
      openings.push([patio.clone().addScaledVector(sun,site==='stall'?4.8:8),patio.clone().addScaledVector(sun,75)]);
      if(site==='stall'||site==='logs'){
        const roof=world(k,0,site==='stall'?3.4:4.7,1);
        openings.push([roof,roof.clone().addScaledVector(sun,96)]);
      }
    }
    k.box(0,-8,0,10.36,7.83,8.35,{l:'mamposteria',c:[.98,.94,.76]});
    garden(k,random,site,plants,groundAt);
    if(['tea','logs','flags','stall'].includes(site))for(const x of [-2.32,2.32]) glow(k,x,2.66,1.52,site==='tea'?.39:.18);
    if(site==='tea'||site==='logs')house(k,site==='tea');
    if(site==='bus')bus(k);
    if(site==='stall')stall(k);
    if(site==='shrine')shrine(k);
    if(site==='view')overlook(k);
    if(site==='flags')lookout(k);
    for(let j=0;j<people;j++){
      const x=site==='shrine'?-4.69+j*.39:site==='view'&&j<3?[-2.4,.22,2.91][j]:(r()-.5)*8.73;
      const z=site==='view'?1.46:site==='flags'?.38+r()*.76:site==='stall'?1.96+r()*1.37:site==='tea'&&j%2?2.36:3.39+r()*.53;
      const a=world(k,x,.017,z);visitors.push({p:a.toArray(),yaw:yaw+(site==='view'?.1:(r()-.5)*2.59+(j%3===0?2.63:0))});
    }
    if(site==='flags'||site==='stall')for(const a of [-1,1]){
      const p=world(k,4.79*a,0,-1.9);
      nat.flagList.push([p.x,p.y,p.z,5.9,2.24,[.9,.15,.02],[.95,.86,.61],[.05,.26,.19],site==='flags'?1:0]);
    }
    k.pop();
    // Una sola tanda por lugar. Los objetos que no entran en la cámara
    // se descartan con su parcela, incluidos sus pases de sombra.
    nat.group.add(k.mesh(nat.mats.kit,{shadow:site==='tea'||site==='shrine'||site==='logs'}));
    // Hueco en el dosel en dirección al sol (azimut de 205 grados).
    for(const d of [9,17,25]){
      const x=p[0]-.423*d,z=p[2]-.906*d;
      plots.push([x,z,6.1]);
      nat.clears.push([x,z,6.1,10.2]);
    }
    for(const offset of [0,-9,-18]){
      const q=offset?T.pos(s+offset,side*(T.barrier(s+offset,side)+3.6)):p;
      const radius=offset?6.6:10;plots.push([q[0],q[2],radius]);
      nat.clears.push([q[0],q[2],radius,radius+4]);
    }
  }
  const k=new Kit(),route=nat.terrain.routes[1].strip[17];
  k.push(route.x,route.y,route.z,Math.atan2(-route.tx,-route.tz));
  k.mul(new THREE.Matrix4().makeRotationX(Math.atan(.135)));
  vehicle(k,true,paint(.88,.29,.026));
  for(let j=0;j<5;j++)cone(k,-1.8,3.9-1.6*j);
  k.pop();k.pop();
  nat.group.add(k.mesh(nat.mats.kit));
  const shore=new Kit();
  boat(shore,groundAt,plants,visitors);
  nat.group.add(shore.mesh(nat.mats.kit,{shadow:false}));
  nat.sunWindows=openings;
  for(const [x,z,r] of [[-257,1267,4.2],[-248,1261,5.6]]){
    nat.clears.push([x,z,r,r+3]);
    plots.push([x,z,r]);
  }
  addCrowd(nat.group,visitors,{seed:821,fans:.6});
  nat.extraTrees=nat.extraTrees.filter(([x,z])=>!plots.some(([a,b,d])=>(x-a)**2+(z-b)**2<d*d));
  nat.extraTrees.push(...plants.filter(([x,z])=>nat.edgeRaw(x,z)>3.5&&!nat.terrain.nearRoad(x,z,1.6)));
  (nat.blockR ||= []).push(...plots);
}

function roadside(k,T,nat){
  const orange=paint(.95,.18,.012), wire=paint(.021,.017,.012);
  for(const [a,b,side] of [[1521,2089,-1],[2880,3300,-1],[4580,4960,1]]){
    let prev=null;
    for(let s=a;s<=b;s+=38){
      if(mouth(s,side,18))continue;
      const p=T.pos(s,side*(T.barrier(s,side)+2.23)),i=T.idx(s);
      if(nat.terrain.nearRoad(p[0],p[2],1.3))continue;
      k.push(...p,Math.atan2(T.tx[i],T.tz[i]));
      k.cyl(0,-2,0,.187,.134,11.67,8,stone);
      k.box(0,8.75,0,2.77,.12,.12,iron);
      for(let j=0;j<4;j++) k.cyl(0,.64+j*.2,0,.187,.187,.2,9,j%2?iron:paper);
      const points=[];
      for(let j=-1;j<2;j++){
        k.cyl(j,8.78,0,.068,.068,.26,7,cream);
        const q=world(k,j,9.05,0);
        points.push(q);
      }
      k.pop();
      if(prev)points.forEach((v,j)=>{
        const curve=t=>{const p=v.clone().lerp(prev[j],t);p.y-=4*t*(1-t)*(.93+.19*j);return p.toArray()};
        for(let l=0;l<7;l++)k.beam(curve(l/7),curve((l+1)/7),.027,.026,wire);
      });
      prev=points;
    }
  }
  for(const [s,side,kind] of [[1518,1,1],[1654,-1,0],[1893,1,0],[2055,-1,2],[2760,-1,1],[3008,-1,0],
    [3225,1,2],[3367,-1,0],[3576,-1,0],[4630,1,1],[4820,-1,0],[4958,1,0]]){
    const p=T.pos(s,side*(T.barrier(s,side)+1.85)),i=T.idx(s);
    k.push(...p,Math.atan2(-T.tx[i],-T.tz[i])+side*.39);
    k.cyl(0,-1,0,.073,.065,4.14,9,kind?metal:orange);
    if(!kind){
      disk(k,0,3.35,.1,.699,.19,orange,'z',24);
      disk(k,0,3.35,.21,.597,.061,{c:[.27,.39,.42],k:.68,r:.29},'z',24);
      k.box(0,3.97,.2,.91,.095,.46,orange);
    }else{
      k.push(0,3.38,.13);k.mul(new THREE.Matrix4().makeRotationZ(.7854));
      k.box(0,-.685,0,1.37,1.37,.11,iron);k.box(0,-.626,.06,1.252,1.252,.049,paint(.98,.56,.034));k.pop();
      if(kind===1){
        k.box(0,-.03,.12,.63,.24,.05,iron);
        k.beam([.19,0,.13],[.37,.35,.13],.086,.16,iron);
        for(const x of [-.26,.24])k.beam([x,0,.13],[x*1.24,-.36,.13],.06,.07,iron);
        for(const x of [.21,.43])k.beam([.34,.33,.13],[x,.5,.13],.046,.049,iron);
      }else{
        k.tri(-.24,-.37,.12,.46,.91,1,iron);
        for(let m=0;m<3;m++)disk(k,.016+.16*m,.32-.26*m,.121,.094,.048,iron,'z',6);
      }
      k.pop();
    }
    k.pop();
  }
  for(let s=1000;s<6000;s+=500){
    const side=T.barrier(s,1)<T.barrier(s,-1)?1:-1;
    if(s===3500||mouth(s,side,22))continue;
    const i=T.idx(s);
    k.push(...T.pos(s,side*(T.barrier(s,side)+1.13)),Math.atan2(-T.tx[i],-T.tz[i]));
    k.box(0,-.44,0,.49,2.23,.29,white);
    k.box(0,1.48,0,.51,.33,.31,green);
    for(let j=0;j<Math.floor(s/1000);j++)k.box(.063*j-.12,1.52,.164,.035,.23,.024,white);
    k.pop();
  }
}
export function takimi(nat,k,T,terrain){
  hamlet(nat,T,terrain);
  slope(nat,terrain,rng(8109));
  roadside(k,T,nat);
}
