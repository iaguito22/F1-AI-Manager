import * as THREE from 'three';
import { Batch, arm, rod, box, group, mesh, CF, DARK, STEEL, TI } from './kit.js';
import { skin, surface, clamp, mix } from './surface.js';
import { tyreSide, wheelCover, tread, treadFragment, treadRelief, blankRelief, CHANNEL_SPEC, scars, visible, markFlats } from './rubber.js';
import { changePhase } from './service.js';
import { COMPOUNDS } from '../teams.js';

const cache=new Map();
function shared(key,fn) {
  if(!cache.has(key)) cache.set(key,fn());
  return cache.get(key);
}

export function getSharedMats() {
  return shared('compounds',()=>{
    const s={tyre:{},tyreFast:{},lowTyre:{}};
    for(const c of 'SMHIW'){
      const color=COMPOUNDS[c].color;
      for(const fast of [true,false]){
        const map=tyreSide(color,fast);
        (fast?s.tyreFast:s.tyre)[c]=new THREE.MeshStandardMaterial({map,emissiveMap:map,emissive:0xffffff,
          emissiveIntensity:0.105,roughness:0.79});
      }
      s.lowTyre[c]=new THREE.MeshStandardMaterial({color:0x23252a,roughness:0.86,emissive:new THREE.Color(color),emissiveIntensity:0.019});
    }
    return s;
  });
}

// Perfil axial de la garganta, labio mecanizado, tornillería y cierre central.
function rimFace(steps=56){
  const b=new Batch();
  const turn=(profile,color,n=steps)=>b.add(new THREE.LatheGeometry(
    profile.map(p=>new THREE.Vector2(...p)),n).rotateX(Math.PI/2),color);
  turn([[0.229,-0.014],[0.231,0.002],[0.227,0.005],[0.22,0.003],[0.215,-0.012],
    [0.204,-0.014],[0.197,-0.006],[0.19,-0.003],[0.186,-0.006],
    [0.184,-0.014],[0.186,-0.05],[0.188,-0.096]],0x434751);
  turn([[0.226,0.005],[0.224,0.005]],0xaba49b);
  turn([[0.064,-0.064],[0.059,-0.05],[0.053,-0.041],[0.042,-0.045],[0.039,-0.026]],0x383942,32);
  turn([[0.039,-0.036],[0.039,-0.006],[0.033,-0.002],[0.03,-0.009]],0xd95128,12);
  turn([[0.03,-0.024],[0.03,0.002],[0.024,0.006],[0.017,0.006],[0.017,-0.03]],0xadb3bf,12);
  turn([[0.017,-0.002],[0.0001,-0.002]],0xc5de24,16);
  // Diez radios bifurcados. Nacen hundidos en el buje y salen hasta el labio.
  const spoke=(from,to,w0,w1,n)=>b.add(surface(8,n,(u,v)=>{
    const a=u*Math.PI*2,c=Math.cos(a),e=Math.sin(a),f=(Math.abs(c)**4+Math.abs(e)**4)**-.25;
    const r=mix(from[0],to[0],v),t=mix(from[1],to[1],v)+f*c*mix(w0,w1,v)/r;
    return [r*Math.cos(t),r*Math.sin(t),mix(from[2],to[2],v**1.5)+f*e*.0065-.002];
  },{wrapU:true}),0x2c2f36);
  for(let i=0;i<10;i++){
    const a=(i+.5)*Math.PI/5;
    spoke([.045,a,-.045],[.115,a,-.035],.0105,.0088,steps>20?3:1);
    for(const k of [-1,1])spoke([.104,a+k*.03,-.037],[.189,a+k*.158,-.012],.0062,.0066,steps>20?5:2);
  }
  if(steps>20)for(let i=0;i<10;i++){
    const a=i*Math.PI/5,x=0.206*Math.cos(a),y=0.206*Math.sin(a);
    b.add(rod([x,y,-0.014],[x,y,-0.008],0.005,6),STEEL);
  }
  return b.bake();
}

function tyreGeo(w,steps,kind='dry') {
  const ring=[[0.229,-w+0.013],[0.299,-w],[0.323,-w+0.003],[0.336,-w+0.007],[0.346,-w+0.014],[0.354,-w+0.024],[0.358,-w+0.036],[0.36,-w+0.052],[0.361,-w*0.32]];
  let profile=ring.concat(ring.slice().reverse().map(([r,x])=>[r,-x]));
  const spec=CHANNEL_SPEC[kind];
  if(spec) {
    // Esculpe los canales circunferenciales en 3D en el propio perfil de la banda (visible en silueta y con sombras reales).
    const crown=x=>{
      const t=Math.min(1,Math.abs(x)/(w*0.32));
      return 0.361+(1-t*t)*0.0005;
    };
    const mid=[];
    const sorted=spec.centers.slice().sort((a,b)=>a-b);
    for(const c of sorted) {
      const cx=c*w, hw=spec.halfW*w, b=hw*0.26, d=spec.geoDepth;
      mid.push(
        [crown(cx-hw-b),cx-hw-b],
        [crown(cx-hw+b)-d,cx-hw+b],
        [crown(cx+hw-b)-d,cx+hw-b],
        [crown(cx+hw+b),cx+hw+b],
      );
    }
    const left=ring.slice(0,-1), right=ring.slice(0,-1).reverse().map(([r,x])=>[r,-x]);
    profile=left.concat([[crown(-w*0.68),-w*0.68]],mid,[[crown(w*0.68),w*0.68]],right);
    profile.sort((a,b)=>a[1]-b[1]);
  }
  const geo=new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),steps);
  geo.rotateZ(Math.PI/2);
  const a=geo.attributes;
  for(let i=0;i<a.position.count;i++) a.uv.setY(i,0.5+a.position.getX(i)/(w*2));
  return geo;
}

function contactMaterial(w,geos) {
  const m=new THREE.MeshStandardMaterial({map:tread('dry',false),roughness:0.75});
  const state={value:new THREE.Vector4()};
  const mould={value:0}, defect={value:new THREE.Vector4()}, flats={value:new THREE.Vector4()};
  const relief={map:{value:blankRelief()},on:{value:0},depth:{value:0}};
  m.userData.relief=relief;
  m.userData.carTread={state,mould,defect,flats,geos,width:w*2};
  m.customProgramCacheKey=()=>'car-tread';
  m.onBeforeCompile=shader=>{
    shader.uniforms.contact=state;
    shader.uniforms.mould=mould;
    shader.uniforms.defect=defect;
    shader.uniforms.flats=flats;
    shader.uniforms.reliefMap=relief.map;
    shader.uniforms.reliefOn=relief.on;
    shader.uniforms.reliefDepth=relief.depth;
    shader.uniforms.treadWidth={value:w*2};
    shader.uniforms.scarMap={value:scars()};
    shader.uniforms.worn={value:tread('dry',true)};
    shader.vertexShader='uniform vec4 contact;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec2 down = vec2(-cos(contact.x),sin(contact.x));
      float dy = dot(position.yz,down);
      transformed.yz -= down * max(0.0,dy-contact.y);
      transformed.x *= 1.0 + smoothstep(0.24,0.35,dy)*(0.36-contact.y)*3.2;
    `);
    shader.fragmentShader='uniform float mould; uniform vec4 contact; uniform vec4 defect; uniform vec4 flats;\n'+treadFragment(shader.fragmentShader);
  };
  return {m,state,mould,defect,flats};
}

function suspension(s,front,x,z) {
  const b=new Batch();
  const inner=front?0.129:0.099;
  for(const upper of [true,false]) for(const dir of [-1,1]){
    const a=[s*inner,(upper?0.451:0.239)+(dir<0?0.032:-0.024)-(front?0:0.045),z+dir*(upper?0.281:0.332)];
    const p=[s*x,upper?0.502:0.219,z+dir*0.017];
    b.add(arm(a,p,0.012,0.044));
    b.add(rod(a,[s*(inner+0.068),a[1],a[2]-dir*0.037],0.017,8),DARK);
  }
  b.add(arm([s*inner,0.32,z+0.129],[s*x,0.362,z+0.092],0.009,0.021));
  b.add(arm([s*inner,front?0.232:0.458,z-0.058],[s*x,front?0.49:0.225,z],0.013,0.023));
  if(!front)b.add(rod([s*inner,0.356,z],[s*x,0.357,z],0.017),STEEL,'metal');
  return b.bake();
}

function hub(w,s) {
  const b=new Batch(), k=-s*w;
  b.add(rod([k+s*0.096,0,0],[k+s*0.051,0,0],0.217,24),DARK);
  b.add(rod([k-s*0.046,0,0],[s*(w-0.048),0,0],0.038,16),STEEL,'metal');
  b.add(box(0.05,0.31,0.064,0.018).translate(k,0,0));
  b.add(box(0.047,0.163,0.072,0.012).rotateX(0.36).translate(k+s*0.017,0.047,-0.133),TI,'metal');
  // Conducto convergente con labio y tabique central delante del disco.
  const path=[[0,0],[0,1],[1,1],[1,0]];
  const section=(z,width,h)=>path.map(([u,v])=>[k-s*(0.039+(u-0.5)*width),0.044+(v-0.5)*h,z]);
  b.add(skin([section(0.173,0.096,0.159),section(0.124,0.118,0.16),section(0,0.08,0.213)],16,7,{wrapU:true}));
  b.add(skin([section(0.171,0.091,0.15),section(0.151,0,0)],16,2,{wrapU:true}),0x08090a,'void');
  b.add(rod([k-s*0.039,-0.02,0.171],[k-s*0.039,0.108,0.171],0.004));
  // Carenado interior del disco y toma de refrigeración.
  b.add(rod([k-s*0.012,0,0],[k-s*0.022,0,0],0.185,36,0.162),CF,'gloss');
  b.add(rod([k-s*0.022,0,0],[k-s*0.029,0,0],0.098,24,0.083),DARK);
  for(let i=0;i<5;i++){
    const a=2*Math.PI*i/5;
    const y=0.11*Math.sin(a),z=0.11*Math.cos(a);
    b.add(rod([k-s*0.02,y,z],[k-s*0.025,y,z],0.006,6),STEEL,'metal');
  }
  return b.bake();
}

export function makeWheels(hi,lo,d,paint) {
  const S=getSharedMats(), wheels=[];
  const low=shared('low',()=>{
    const b=new Batch();
    for(const s of [-1,1]) for(const front of [true,false]) {
      b.add(rod([s*0.59,0.36,front?1.8:-1.8],[s*0.969,0.36,front?1.8:-1.8],0.36,18));
    }
    return b.bake();
  });
  const loWheels=[mesh(lo,low,S.lowTyre.M)];
  const cover=shared('cover'+d.id,()=>new THREE.MeshStandardMaterial({map:wheelCover(d.b),metalness:0.47,roughness:0.32}));
  const rim=shared('rim',()=>new THREE.MeshStandardMaterial({color:0x525860,metalness:0.79,roughness:0.3,side:THREE.DoubleSide}));
  const rubber=shared('rubber',()=>new THREE.MeshStandardMaterial({color:0x28292c,roughness:0.83}));
  for(const front of [true,false]) for(const s of [1,-1]){
    const w=front?0.1525:0.2025, z=front?1.8:-1.8, x=front?0.8:0.78;
    const steer=group(hi,x*s,0.36,z), spin=group(steer);
    const geos={
      dry:shared('tread'+w,()=>tyreGeo(w,64,'dry')),
      I:shared('tread'+w+'I',()=>tyreGeo(w,64,'I')),
      W:shared('tread'+w+'W',()=>tyreGeo(w,64,'W')),
    };
    const {m,state,mould,defect,flats}=contactMaterial(w,geos);
    const band=mesh(spin,geos.dry,m);
    const midBand=mesh(spin,shared('mid'+w,()=>tyreGeo(w,28)),rubber);
    const side=sign=>{
      const g=shared('side',()=>{
        const geo=new THREE.RingGeometry(0.228,0.329,64,6),p=geo.attributes.position;
        for(let i=0;i<p.count;i++){
          geo.attributes.uv.setXY(i,0.5+p.getX(i)/0.70,0.5+p.getY(i)/0.70);
          const t=(Math.hypot(p.getX(i),p.getY(i))-0.228)/0.101;
          p.setZ(i,0.008*Math.sin(t*Math.PI)-0.003*t);
        }
        geo.computeVertexNormals();
        return geo;
      });
      const obj=mesh(spin,g,S.tyre.M,false);
      obj.position.x=sign*(w+0.001);obj.rotation.y=sign*Math.PI/2;return obj;
    };
    const tyre=side(s), tyreIn=side(-s);
    const lip=mesh(spin,shared('rimFace',rimFace),shared('alloy',()=>new THREE.MeshStandardMaterial({
      vertexColors:true,metalness:0.64,roughness:0.35,side:THREE.DoubleSide
    })),false);
    lip.position.x=s*w;lip.rotation.y=s*Math.PI/2;
    const midLip=mesh(spin,shared('rimFar',()=>rimFace(20)),lip.material,false);
    midLip.position.copy(lip.position);midLip.rotation.copy(lip.rotation);
    const cov=mesh(spin,shared('cap',()=>new THREE.CircleGeometry(0.232,40)),cover,false);
    cov.position.x=s*(w-0.095);cov.rotation.y=s*Math.PI/2;
    mesh(spin,shared('barrel'+w,()=>rod([-w,0,0],[w,0,0],0.232,40,0.232,true)),rim,false);
    const discMat=new THREE.MeshStandardMaterial({color:0x504542,metalness:0.61,roughness:0.53,emissive:0xff3605,emissiveIntensity:0});
    discMat.userData.carDisc=true;
    const disc=mesh(steer,shared('disc',()=>rod([-0.014,0,0],[0.014,0,0],0.172,32)),discMat,false);
    disc.position.x=-s*(w-0.027);
    const duct=mesh(steer,shared('duct'+w+s,()=>hub(w,s)),paint,false);
    const arms=mesh(hi,shared('arms'+w+s,()=>suspension(s,front,x-w,z)),paint,false);
    arms.matrixAutoUpdate=false;
    // Cuelgan de la rueda sin moverse respecto a ella: su matriz local se calcula una vez.
    for(const part of [...spin.children,disc,duct]){part.updateMatrix();part.matrixAutoUpdate=false;}
    wheels.push({front,s,x,z,w,steer,spin,tyre,tyreIn,band,geos,midBand,lip,midLip,state,mould,defect,flats,spots:[0,0,0,0],duct,arms,disc,heat:0});
  }
  return {wheels,loWheels};
}

export function updateWheels(V,car,opts,level,progress,incoming) {
  const {dt,studio,steer}=opts, fast=car.v>22;
  const S=getSharedMats();
  const mounted=car.tyre?.c||'M';
  V.loWheels[0].material=S.lowTyre[progress>=0.59?incoming:mounted];
  if(level===2)return;
  for(let i=0;i<4;i++){
    const w=V.wheels[i], data=car.w?.[i];
    const phase=progress?changePhase(progress,i):0, fresh=phase>=0.59;
    const compound=fresh?incoming:mounted;
    w.spin.visible=phase<=0.26||fresh;
    // Arrancada: queda el muñón de los brazos, caído.
    const gone=(car.lost??0)>>i&1;
    w.steer.visible=!gone;
    if(i===1) w.steer.rotation.z=(car.parts?.susp??0)*0.38;
    const omega=car.inPit?car.v/0.36:data?.omega??car.v/0.36;
    const lock=data?.lock??car.lock??0;
    const turned=clamp(omega*dt,-0.91,0.91);
    w.spin.rotation.x=(w.spin.rotation.x+turned)%(Math.PI*2);
    markFlats(w.spots,fresh?0:data?.flat??0,w.spin.rotation.x-Math.PI/2,Math.abs(omega)<0.35*car.v/0.36);
    w.tyre.material=w.tyreIn.material=(fast&&lock<0.7?S.tyreFast:S.tyre)[compound];
    const deflection=clamp(0.002+(data?.load??2200)*0.000002,0,0.019)+(data?.puncture?0.062:0);
    const travel=progress?0:(data?.susp??0)-deflection;
    w.steer.position.y=0.36+travel;
    if(w.front)w.steer.rotation.y=clamp(steer/2.2,-0.395,0.395);
    const gradient=gone?-0.34:travel/(w.x-w.w-0.13);
    w.arms.matrix.elements[0]=gone?0.72:1;
    w.arms.matrix.elements[1]=gradient*w.s;
    w.arms.matrix.elements[13]=-0.13*gradient;
    w.arms.matrixWorldNeedsUpdate=true;
    w.midLip.visible=w.midBand.visible=level===1;
    w.lip.visible=level===0;
    w.tyreIn.visible=w.band.visible=w.duct.visible=w.disc.visible=level===0;
    const brake=car.brake??0, target=brake*Math.min(1,car.v/38)*(i<2?1:0.75);
    w.heat=studio?brake:w.heat+(target-w.heat)*(1-Math.exp(-dt*(target>w.heat?3.5:0.45)));
    if(level)continue;
    w.disc.material.emissiveIntensity=Math.max(0,w.heat-0.16)**2*6;
    const wet=compound==='W'||compound==='I';
    const kind=wet?compound:'dry';
    w.band.material.map=tread(kind,false);
    if(w.band.geometry!==w.geos[kind])w.band.geometry=w.geos[kind];
    treadRelief(w.band.material,kind);
    const wear=fresh?0:clamp(data?.wear??car.tyre?.wear??0);
    w.state.value.set(w.spin.rotation.x,0.36-deflection,wet?wear*0.38:wear,fresh?0:clamp(data?.dirt??0));
    // Graining, ampollas y planos se dibujan aparte del desgaste; girando deprisa se funden en anillos.
    w.defect.value.set(fresh?0:visible(data?.grain,7),fresh?0:visible(data?.blister,5),0.86*clamp((Math.abs(turned)-0.06)/0.4),w.s);
    w.flats.value.set(w.spots[0],visible(w.spots[1],9),w.spots[2],visible(w.spots[3],9));
    // Solo los slicks sin rodar tienen la superficie pulida del molde.
    w.mould.value=wet?0:w.s*clamp(1-wear/0.009-3*w.state.value.w);
    w.band.material.roughness=(wet?0.39:0.58)+0.12*wear-0.09*clamp(((data?.temp??90)-85)/50);
  }
}
