import * as THREE from 'three';
import { Batch, arm, rod, box, group, mesh, CF, DARK, STEEL, TI } from './kit.js';
import { skin, surface, clamp } from './surface.js';
import { tyreSide, wheelCover, tread } from './rubber.js';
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

function tyreGeo(w,steps) {
  const ring=[[0.229,-w+0.013],[0.299,-w],[0.323,-w+0.003],[0.351,-w+0.021],[0.36,-w+0.041]];
  const profile=ring.concat(ring.slice().reverse().map(([r,x])=>[r,-x]));
  const geo=new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),steps);
  geo.rotateZ(Math.PI/2);
  const a=geo.attributes;
  for(let i=0;i<a.position.count;i++) a.uv.setY(i,0.5+a.position.getX(i)/(w*2));
  return geo;
}

function contactMaterial() {
  const m=new THREE.MeshStandardMaterial({map:tread('dry',false),roughness:0.75});
  const state={value:new THREE.Vector4()};
  m.userData.carTread=state;
  m.customProgramCacheKey=()=>'car-tread';
  m.onBeforeCompile=shader=>{
    shader.uniforms.contact=state;
    shader.uniforms.worn={value:tread('dry',true)};
    shader.vertexShader='uniform vec4 contact;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec2 down = vec2(-cos(contact.x),sin(contact.x));
      float dy = dot(position.yz,down);
      transformed.yz -= down * max(0.0,dy-contact.y);
      transformed.x *= 1.0 + smoothstep(0.24,0.35,dy)*(0.36-contact.y)*3.2;
    `);
    shader.fragmentShader='uniform vec4 contact; uniform sampler2D worn;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec3 wear = texture2D(worn,vMapUv).rgb;
      diffuseColor.rgb = mix(diffuseColor.rgb,wear,contact.z) + contact.w*vec3(0.058,0.035,0.012);
    `);
  };
  return {m,state};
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

function hub(w,s,front) {
  const b=new Batch(), k=-s*w;
  b.add(rod([k+s*0.096,0,0],[k+s*0.051,0,0],0.217,24),DARK);
  b.add(rod([k-s*0.046,0,0],[s*w,0,0],0.043,16),STEEL,'metal');
  b.add(box(0.05,0.31,0.064,0.018).translate(k,0,0));
  b.add(box(0.047,0.163,0.072,0.012).rotateX(0.36).translate(k+s*0.017,0.047,-0.133),TI,'metal');
  // Conducto convergente con labio y tabique central delante del disco.
  const path=[[0,0],[0,1],[1,1],[1,0]];
  const section=(z,width,h)=>path.map(([u,v])=>[k-s*(0.039+(u-0.5)*width),0.044+(v-0.5)*h,z]);
  b.add(skin([section(0.173,0.096,0.159),section(0.124,0.118,0.16),section(0,0.08,0.213)],16,7,{wrapU:true}));
  b.add(skin([section(0.171,0.091,0.15),section(0.151,0,0)],16,2,{wrapU:true}),0x08090a,'void');
  b.add(rod([k-s*0.039,-0.02,0.171],[k-s*0.039,0.108,0.171],0.004));
  if(front) {
    b.add(arm([k-s*0.011,0.083,0],[k-s*0.011,0.371,0.04],0.008,0.056));
    b.add(surface(16,2,(u,v)=>[k+s*(v*0.046-0.025),0.38*Math.cos(u-0.56),0.38*Math.sin(u-0.56)]),CF,'gloss');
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
    const {m,state}=contactMaterial();
    const band=mesh(spin,shared('tread'+w,()=>tyreGeo(w,64)),m);
    const midBand=mesh(spin,shared('mid'+w,()=>tyreGeo(w,28)),rubber);
    const side=sign=>{
      const g=shared('side',()=>{
        const geo=new THREE.RingGeometry(0.228,0.327,56,1),p=geo.attributes.position;
        for(let i=0;i<p.count;i++)geo.attributes.uv.setXY(i,0.5+p.getX(i)/0.70,0.5+p.getY(i)/0.70);
        return geo;
      });
      const obj=mesh(spin,g,S.tyre.M,false);
      obj.position.x=sign*(w+0.001);obj.rotation.y=sign*Math.PI/2;return obj;
    };
    const tyre=side(s), tyreIn=side(-s);
    const cov=mesh(spin,shared('cap',()=>new THREE.CircleGeometry(0.232,40)),cover,false);
    cov.position.x=s*(w-0.017);cov.rotation.y=s*Math.PI/2;
    mesh(spin,shared('nut',()=>rod([-0.015,0,0],[0.015,0,0],0.032,12)),rim,false).position.x=s*(w-0.006);
    mesh(spin,shared('barrel'+w,()=>rod([-w,0,0],[w,0,0],0.232,40,0.232,true)),rim,false);
    const discMat=new THREE.MeshStandardMaterial({color:0x504542,metalness:0.61,roughness:0.53,emissive:0xff3605,emissiveIntensity:0});
    discMat.userData.carDisc=true;
    const disc=mesh(steer,shared('disc',()=>rod([-0.014,0,0],[0.014,0,0],0.172,32)),discMat,false);
    disc.position.x=-s*(w-0.027);
    const duct=mesh(steer,shared('duct'+w+s,()=>hub(w,s,front)),paint,false);
    const arms=mesh(hi,shared('arms'+w+s,()=>suspension(s,front,x-w,z)),paint,false);
    arms.matrixAutoUpdate=false;
    wheels.push({front,s,x,z,w,steer,spin,tyre,tyreIn,band,midBand,state,duct,arms,disc,heat:0});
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
    if(i===1) w.steer.rotation.z=(car.parts?.susp??0)*0.38;
    const omega=car.inPit?car.v/0.36:data?.omega??car.v/0.36;
    const lock=data?.lock??car.lock??0;
    w.spin.rotation.x=(w.spin.rotation.x+clamp(omega*dt,-0.91,0.91))%(Math.PI*2);
    w.tyre.material=w.tyreIn.material=(fast&&lock<0.7?S.tyreFast:S.tyre)[compound];
    const deflection=clamp(0.002+(data?.load??2200)*0.000002,0,0.019)+(data?.puncture?0.062:0);
    const travel=progress?0:(data?.susp??0)-deflection;
    w.steer.position.y=0.36+travel;
    if(w.front)w.steer.rotation.y=clamp(steer*0.48,-0.395,0.395);
    const gradient=travel/(w.x-w.w-0.13);
    w.arms.matrix.elements[1]=gradient*w.s;
    w.arms.matrix.elements[13]=-0.13*gradient;
    w.arms.matrixWorldNeedsUpdate=true;
    w.midBand.visible=level===1;
    w.tyreIn.visible=w.band.visible=w.duct.visible=w.disc.visible=level===0;
    const brake=car.brake??0, target=brake*Math.min(1,car.v/38)*(i<2?1:0.75);
    w.heat=studio?brake:w.heat+(target-w.heat)*(1-Math.exp(-dt*(target>w.heat?3.5:0.45)));
    if(level)continue;
    w.disc.material.emissiveIntensity=Math.max(0,w.heat-0.16)**2*6;
    const wet=compound==='W'||compound==='I';
    w.band.material.map=tread(wet?compound:'dry',false);
    const wear=fresh?0:clamp((data?.wear??car.tyre?.wear??0)+(data?.grain??0)+(data?.blister??0)+0.25*(data?.flat??0));
    w.state.value.set(w.spin.rotation.x,0.36-deflection,wet?wear*0.38:wear,fresh?0:clamp(data?.dirt??0));
    w.band.material.roughness=(wet?0.45:0.73)+0.12*wear-0.09*clamp(((data?.temp??90)-85)/50);
  }
}
