import * as THREE from 'three';
import { Batch, box, ball, rod, plate, tube, group, mesh, CF, DARK, STEEL, TI } from './kit.js';
import { panel, paintCanvas, texture, word } from './livery.js';
import { clamp, surface } from './surface.js';

let legend, displayGeo, armGeo, visorMat;
const wheelGeoCache = new Map(), seatGeoCache = new Map();
function instrument(parent,d) {
  const g=paintCanvas(512,256), map=texture(g,2);
  map.generateMipmaps=false; map.minFilter=THREE.LinearFilter;
  const mat=new THREE.MeshBasicMaterial({map,toneMapped:false});
  mat.userData.individual=true;
  const display=mesh(parent,displayGeo ??= new THREE.PlaneGeometry(0.124,0.062),mat,false,false);
  display.rotation.y=Math.PI; display.position.set(0,0.014,-0.022);
  let prev='', drawn=false;
  return (car,time,force,visible=true)=>{
    if(drawn && !force && !visible) return;
    const speed=Math.round(car.v*3.6), rpm=Math.round(car.rpm||0);
    const key=[Math.floor(time*15),car.gear,car.drs,car.inPit].join('/');
    if(drawn && !force && prev===key) return;
    prev=key; drawn=true;
    const c=car.inPit?'#ffcd38':car.drs?'#76ff89':'#52e6ff';
    g.fillStyle='#061018';g.fillRect(0,0,512,256);
    for(let i=0;i<15;i++){
      g.fillStyle=rpm>7900+i*282?(i<5?'#5dff77':i<10?'#ff3931':'#5ecbff'):'#20303a';
      g.beginPath();g.arc(20+i*33.5,17,12,0,Math.PI*2);g.fill();
    }
    g.fillStyle='#11212b';g.fillRect(170,38,172,209);
    g.fillStyle='#5e737e';g.fillRect(0,35,512,2);g.fillRect(0,186,165,2);g.fillRect(348,186,164,2);
    g.fillStyle='#d9e8ef';g.fillRect(168,38,2,209);g.fillRect(342,38,2,209);
    word(g,String(car.gear||'N'),'#ffffff',256,144,105,159);
    word(g,car.inPit?'PIT':car.drs?'DRS':'KM/H',c,82,72,93,26);
    word(g,String(speed).padStart(3,'0'),'#faffff',84,142,146,69);
    word(g,'VUELTA',c,426,72,117,25);
    word(g,String(Math.max(1,(car.lap||0)+1)).padStart(2,'0'),'#ffffff',426,142,101,69);
    word(g,'ERS','#dce9eb',45,220,69,24);
    g.fillStyle=c; g.fillRect(91,207,69*clamp(car.ers??1),24);
    word(g,String(rpm),rpm>11600?'#ff7652':'#9ae9fd',426,217,134,30);
    map.needsUpdate=true;
  };
}

function gauntlet(b,s,d){
  // Secciones del dorso desde el antebrazo hasta la primera falange.
  const rows=[
    [-.105,.151,-.099,.044,.035],[-.086,.149,-.079,.045,.036],
    [-.068,.147,-.058,.041,.035],[-.056,.145,-.046,.036,.032],
    [-.047,.144,-.039,.037,.032],[-.042,.143,-.035,.035,.03],
    [-.034,.142,-.03,.036,.03],[-.018,.142,-.022,.038,.033],
    [.006,.143,-.016,.039,.037],[.026,.144,-.012,.037,.035],
    [.039,.143,-.008,.031,.029],[.046,.14,-.005,.02,.018],[.048,.14,-.004,.003,.003]];
  const point=(a,i,offset=0)=>{
    const [y,x,z,w,h]=rows[i],fold=.0011*Math.cos(5*a+i*.8);
    return [s*(x+(w+offset+fold)*Math.sin(a)),y+.005*Math.sin(a),z-(h+offset+fold)*Math.cos(a)];
  };
  const strip=(from,to,start,end,color,offset=0,label=false)=>{
    b.add(surface(18,to-from,(u,v,i,j)=>point(start+(end-start)*u,from+j,offset),
      {uv:(_,u,v)=>panel('label',s>0?1-u:u,1-v)}),color,'cloth',label,
      (x,y,z)=>.48+.38*clamp((-z-.012)*22)+.12*Math.cos(y*290));
  };
  strip(0,12,-Math.PI,Math.PI,0x1c1e24);
  strip(0,3,-Math.PI,Math.PI,0x24262c,.001);
  strip(5,11,-.84,1.73,d.a,.0012);
  strip(7,9,-.64,.52,0xffffff,.0026,true);
  b.add(ball(.043,.024,.034,18,10).rotateX(.63).translate(s*.151,-.105,-.099),0x212329,'cloth');
  for(const a of [-.84,.77,1.04]){
    const path=rows.slice(4,12).map((_,i)=>point(a,i+4,.002));
    b.add(tube(path,.0008,13,5),a===.77?d.b:0x555861,'cloth');
  }
  for(const i of [0,1,3,5,10]){
    const seam=Array.from({length:15},(_,j)=>point(-1.5+j*.23,i,.0017));
    b.add(tube(seam,i===1?.002:.00085,16,5),i===1?d.b:0x45464c,'cloth');
  }
  for(let j=0;j<4;j++){
    const y=.035-j*.019;
    b.add(tube([[s*.156,y,-.021],[s*.17,y,.002],[s*.148,y,.025],[s*.114,y,.014]],.0097,11,8),0x21232a,'cloth');
    b.add(tube([[s*.16,y+.006,-.022],[s*.179,y+.005,0],[s*.157,y+.005,.029]],.001,8,5),d.b,'cloth');
  }
  const thumb=[[s*.131,-.025,-.04],[s*.119,-.011,-.042],[s*.113,.007,-.039],[s*.102,.019,-.03]];
  b.add(tube(thumb,.013,14,12),0x24262d,'cloth');
  b.add(ball(.012,.012,.011).translate(...thumb[3]),0x24262d,'cloth');
  b.add(tube(thumb.map(([x,y,z])=>[x+s*.005,y,z-.011]),.0015,10,6),d.b,'cloth');
  for(let i=0;i<3;i++)b.add(box(.013,.0016,.002).rotateZ(-s*.5).translate(s*(.11+i*.002),.013-i*.004,-.05),0x64666a,'rubber');
}

// Serigrafía compartida. Los huecos dejan pasar el carbono, la pantalla y los mandos.
function dialLegends(){
  const g=paintCanvas(1024,640);
  g.translate(512,320);g.scale(4,4);
  g.textAlign='center';g.textBaseline='middle';
  g.font='bold 5px Arial';
  for(const s of [-1,1]){
    for(let i=0;i<3;i++){
      const y=38-i*26,x=-s*85;
      g.fillStyle='#ced3d7';
      g.fillText((s===1?['PIT','RAD','N']:['OT','DRS','ACK'])[i],x,-y-10.5);
      g.strokeStyle='#939aa1';g.lineWidth=.55;
      g.beginPath();g.arc(x,-y,9.3,-1,4.1);g.stroke();
    }
  }
  for(const s of [-1,0,1]){
    const x=-s*38;
    for(let j=0;j<12;j++){
      const a=j*Math.PI/6;
      g.strokeStyle=['#73d3ea','#f0f3f5','#ff6456','#ffce46'][Math.floor(j/3)];
      g.lineWidth=2;g.beginPath();g.arc(x,46,16,a+.025,a+.49);g.stroke();
      g.fillStyle='#fff';g.fillText(String(j+1),x+Math.sin(a)*13,46-Math.cos(a)*13);
    }
    g.fillText(['MODE','STRAT','DIFF'][s+1],x,68);
  }
  const geo=new THREE.PlaneGeometry(.256,.16);
  geo.rotateY(Math.PI);geo.translate(0,0,-.021);
  return [geo,new THREE.MeshBasicMaterial({map:texture(g,4),alphaTest:.32,toneMapped:false})];
}

function controls(parent,d,material) {
  const column=group(parent,0,0.655,0.5); column.rotation.x=-0.16;
  const wheel=group(column);
  let wg=wheelGeoCache.get(d.id);
  if(!wg){
    const b=new Batch();
    b.add(plate([[-0.114,0.048],[-0.067,0.062],[0.067,0.062],[0.114,0.048],[0.112,-0.042],
      [0.073,-0.046],[0.051,-0.076],[-0.051,-0.076],[-0.073,-0.046],[-0.112,-0.042]],0.027,0.004));
    b.add(box(0.14,0.075,0.01,0.004).translate(0,0.014,-0.016),DARK,'rubber');
    const button=(x,y,r,color,n=18)=>{
      b.add(rod([x,y,-0.014],[x,y,-0.022],r+0.0025,n),0x24272b,'metal');
      b.add(rod([x,y,-0.022],[x,y,-0.028],r,n),color,'satin');
    };
    for (const s of [-1,1]) {
      b.add(tube([[s*0.095,-0.046,0],[s*0.126,-0.052,0],[s*0.131,0.041,0],[s*0.101,0.047,0]],0.015,16,10),DARK,'rubber');
      b.add(box(0.022,0.093,0.007,0.003).translate(s*0.115,0,0.035),TI,'metal');
      for(let i=0;i<3;i++) button(s*0.085,0.038-i*0.026,0.006,(s<0?[0x73ec50,0x219eff,0xffb82b]:[0xff352e,0x1380fa,0xb67fff])[i]);
      // Rodillos de pulgar, alojamientos y pulsadores secundarios.
      const ax=s*.078;
      b.add(rod([ax-.009,-.034,-.018],[ax+.009,-.034,-.018],.008,16),DARK,'rubber');
      for(let j=0;j<5;j++){
        const a=(j-2)*.56;
        b.add(rod([ax-.007,-.034+.008*Math.sin(a),-.018-.008*Math.cos(a)],
          [ax+.007,-.034+.008*Math.sin(a),-.018-.008*Math.cos(a)],.00085,5),j===2?TI:STEEL,'metal');
      }
      button(s*.062,-.026,.0044,s>0?0xc0e234:0xe84126);
      button(s*.099,.043,.0046,0xcacccd);
      for(let j=0;j<2;j++) {
        const x=s*(0.059+0.042*j);
        b.add(rod([x,-0.035,-0.01],[x,-0.035,-0.025],0.003,8),STEEL,'chrome');
      }
      // Guantes con costura, nudillos, pulgar y puño. El antebrazo une la muñeca móvil al codo.
      gauntlet(b,s,d);
    }
    // Placa de identificación sobre la pantalla.
    b.add(surface(1,1,(u,v)=>[(0.5-u)*0.079,0.052+v*0.009,-0.0185],
      {uv:(_,u,v)=>panel('halo',u,1-v)}),0xffffff,'satin',true);
    for(const s of [-1,0,1]){
      const x=s*0.038, y=-0.046;
      button(x,y,0.011,[0x18b6ff,0xff4431,0xffda28][s+1],12);
      b.add(box(0.009,0.025,0.008,0.002).rotateZ(s*0.61).translate(x,y,-0.031),DARK,'rubber');
      b.add(box(.002,.009,.002).rotateZ(s*.61).translate(x-.003*Math.sin(s*.61),y+.003*Math.cos(s*.61),-.035),0xffffff,'satin');
    }
    wheelGeoCache.set(d.id, wg=b.bake());
  }
  mesh(wheel,wg,material,false);
  mesh(wheel,...(legend ??= dialLegends()),false,false);
  const screen=instrument(wheel,d);
  armGeo ??= new THREE.CylinderGeometry(0.023,0.046,1,24);
  const arms=[1,-1].map(s=>{
    const a=mesh(column,armGeo,new THREE.MeshStandardMaterial({color:0x202129,roughness:0.87}),false);
    return {a,elbow:new THREE.Vector3(s*0.163,-0.175,-0.264),hand:new THREE.Vector3(s*0.151,-0.108,-0.103)};
  });
  const dir=new THREE.Vector3(), up=new THREE.Vector3(0,1,0);
  return {wheel,column,turn(car,angle,time,force,dashVis=true){
    wheel.rotation.z=angle;
    for(const {a,hand,elbow} of arms){
      dir.copy(hand).applyQuaternion(wheel.quaternion).sub(elbow);
      a.position.copy(elbow).addScaledVector(dir,0.5);
      a.scale.y=dir.length(); a.quaternion.setFromUnitVectors(up,dir.normalize());
    }
    screen(car,time,force,dashVis);
  }};
}

let shellGeo, visorGeo, smallGeo, trimGeo;

function shield(a, t, offset = 0) {
  const scale = Math.cos(t);
  return [(0.148+offset)*scale*Math.sin(a),0.15*Math.sin(t),(0.168+offset)*scale*Math.cos(a)+0.015];
}

// Juntas, anclajes, tomas de ventilación y banda del patrocinador. Un lote para los 22 cascos.
function helmetTrim() {
  const trim = new Batch();
  for (const s of [-1,1]) {
    trim.add(rod([s*0.13,0.016,0.049],[s*0.149,0.016,0.049],0.022,16),DARK,'rubber');
    trim.add(rod([s*0.148,0.016,0.049],[s*0.152,0.016,0.049],0.014,16),STEEL,'chrome');
    trim.add(rod([s*0.151,0.016,0.049],[s*0.154,0.016,0.049],0.008,6),DARK);
    trim.add(tube([-0.122,0.08,0.22,0.358].map(t=>shield(s*1.325,t)),0.0045,6,6),DARK,'rubber');
    for(let i=0;i<3;i++){
      const a=s*(0.39+0.086*i);
      const vent=box(0.007,0.019,0.005,0.002).rotateZ(-s*0.29).rotateY(a);
      trim.add(vent.translate(0.136*Math.sin(a),-0.058,0.155*Math.cos(a)+0.021),DARK,'rubber');
    }
  }
  for(const t of [-0.122,0.358]) {
    const rim=Array.from({length:13},(_,i)=>shield((i-6)*2.65/12,t));
    trim.add(tube(rim,0.004,26,6),DARK,'rubber');
  }
  trim.add(surface(26,2,(u,v)=>shield((u-0.5)*2.64,0.234+v*0.123,0.0015),
    {uv:(_,u,v)=>panel('halo',u*1.9-0.45,1-v)}),0xffffff,'satin',true);
  trim.add(box(0.081,0.029,0.014,0.005).rotateX(-0.15).translate(0,-0.052,0.166),DARK,'rubber');
  for(const h of [-1,0,1])trim.add(box(0.068,0.002,0.006).translate(0,-0.052+h*0.007,0.173+h*0.001),CF,'satin');
  for(const sign of [-1,1]){
    trim.add(box(.019,.007,.044,.003).rotateZ(-sign*.33).rotateX(.1).translate(.046*sign,.142,.025),CF,'gloss');
    trim.add(box(.016,.006,.003,.001).rotateZ(-sign*.33).translate(.046*sign,.14,.047),DARK,'void');
  }
  return trim.bake();
}
function helmetMap(d,drv){
  const g=paintCanvas(1024,512);g.scale(2,2);
  g.fillStyle=drv.helmet;g.fillRect(0,0,512,256);
  for(const [color,y,h] of [[d.a,52,26],['#fbfbfe',84,4],[d.b,90,8],[d.a,157,49],[d.b,216,10]]) {
    g.fillStyle=color; g.beginPath();
    for(let x=0;x<=512;x+=4) g.lineTo(x,y+21*Math.sin(x*Math.PI/128));
    for(let x=512;x>=0;x-=4) g.lineTo(x,y+h+21*Math.sin(x*Math.PI/128));g.fill();
  }
  for(const x of [126,386]) word(g,String(drv.num),'#fff',x,153,52,36,0.12,'#151826');
  for(const side of [-1,1]){
    g.save();g.translate(256,0);g.scale(side,1);
    for(const [w,color] of [[15,d.a],[7,d.b],[2,'#fff']]){
      g.beginPath();g.moveTo(98,0);g.bezierCurveTo(101,38,66,55,34,72);
      g.strokeStyle=color;g.lineWidth=w;g.stroke();
    }
    g.restore();
  }
  for(const x of [0,512]){
    for(const [r,color] of [[74,d.a],[64,d.b],[59,'#fafafa'],[54,d.a]]){
      g.fillStyle=color;g.beginPath();g.ellipse(x,0,r,r*.61,0,0,7);g.fill();
    }
    word(g,String(drv.num),'#fff',x,23,56,17,.06,'#11151a');
    word(g,d.partner,'#fff',x,49,94,11,.05,'#141821');
  }
  return texture(g);
}

export function cockpit(hi,lo,d,drv,material){
  const head=group(hi,0,0.788,0.024);
  const hull=new THREE.MeshStandardMaterial({map:helmetMap(d,drv),metalness:0.46,roughness:0.17});
  const shell=shellGeo ??= surface(32,18,(u,v)=>{
    const a=(u-0.5)*Math.PI*2,t=(v-0.5)*Math.PI;
    const r=Math.pow(Math.max(0,Math.cos(t)),v<0.5?0.48:0.76);
    return [0.139*r*Math.sin(a),0.15*Math.sin(t),0.159*r*Math.cos(a)+0.029*(1-v)+0.02*Math.max(0,0.45-v)*Math.max(0,Math.cos(a))];
  },{wrapU:true});
  mesh(head,shell,hull);
  const visor=visorGeo ??= surface(26,7,(u,v)=>shield((u-0.5)*2.65,(v-0.5)*0.48+0.118));
  mesh(head,visor,visorMat ??= new THREE.MeshStandardMaterial({color:0x344961,metalness:0.91,roughness:0.105}),false);
  const trim=mesh(head,trimGeo ??= helmetTrim(),material,false);
  mesh(lo,smallGeo ??= ball(0.14,0.15,0.16,10,7),hull,false).position.copy(head.position);
  let sg=seatGeoCache.get(d.id);
  if(!sg){
    const seat=new Batch();
    seat.add(ball(0.211,0.147,0.188).translate(0,0.537,0.022),d.a,'cloth');
    seat.add(rod([0,0.617,0.657],[0,0.655,0.51],0.032),CF);
    seat.add(box(.424,.18,.46,.025).translate(0,.419,.348),DARK,'cloth');
    for(const s of [1,-1]) seat.add(box(0.046,0.031,0.266,0.007).rotateX(0.65).translate(s*0.122,0.579,0.126),d.b,'cloth');
    seatGeoCache.set(d.id, sg=seat.bake());
  }
  mesh(hi,sg,material,false);
  return {head,trim,...controls(hi,d,material)};
}
