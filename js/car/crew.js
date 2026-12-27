// Equipo de boxes. Todas las posturas dependen de la fase de servicio, incluso en pausa.
// Instancias locales al box, reutilizadas cuando se encadenan varias paradas.
import * as THREE from 'three';
import { COMPOUNDS, TEAMS } from '../teams.js';
import { smooth } from './surface.js';
import { group, box, ball, rod, Batch, DARK, STEEL, TI } from './kit.js';
import { changePhase, service, nextCompound } from './service.js';

const up = new THREE.Vector3(0,1,0), tool = new THREE.Object3D(), color = new THREE.Color();
const axis = new THREE.Vector3();
const V = (x,y,z)=>new THREE.Vector3(x,y,z);
const black=0x17181c, lens=0x263345;

function rig(parent) {
  const root=group(parent);
  root.userData.dynamic=true;
  const pools=[];
  function bucket(geo,n,roughness=0.73,metalness=0.07) {
    const m=new THREE.InstancedMesh(geo,new THREE.MeshStandardMaterial({roughness,metalness}),n);
    m.frustumCulled=false; m.castShadow=true; m.receiveShadow=true;
    m.count=0; pools.push(m); root.add(m);
    return m;
  }
  const joint=bucket(ball(1,1,1,12,8),330);
  const limb=bucket(new THREE.CylinderGeometry(0.92,1,1,10),280);
  const helmet=bucket(ball(1,1,1,16,10),48,0.27,0.31);
  const hard=bucket(box(1,1,1,0.18),130,0.44,0.26);
  const shaft=bucket(new THREE.CylinderGeometry(1,1,1,16),88,0.33,0.61);
  const rubber=bucket(new THREE.CylinderGeometry(0.36,0.36,1,40).rotateZ(Math.PI/2),8,0.81);
  const band=bucket(new THREE.TorusGeometry(0.303,0.013,5,44).rotateY(Math.PI/2),16,0.61);
  function put(pool,p,x,y,z,c,yaw=0) {
    tool.position.copy(p);
    tool.scale.set(x,y,z);
    tool.rotation.set(0,yaw,0);
    tool.updateMatrix();
    pool.setMatrixAt(pool.count,tool.matrix);
    pool.setColorAt(pool.count++,color.set(c));
  }
  function link(pool,a,b,r,c,depth=r) {
    axis.subVectors(b,a);
    tool.scale.set(r,axis.length(),depth);
    tool.position.copy(a).lerp(b,0.5);
    tool.quaternion.setFromUnitVectors(up,axis.normalize());
    tool.updateMatrix();
    pool.setMatrixAt(pool.count,tool.matrix);
    pool.setColorAt(pool.count++,color.set(c));
  }
  function wheel(p,width,c) {
    put(rubber,p,width,1,1,0x222326);
    for(const s of [-1,1]) {
      const wall=V(p.x+s*width*0.5,p.y,p.z);
      put(band,wall,1,1,1,COMPOUNDS[c].color);
      link(shaft,wall,V(wall.x+s*0.008,p.y,p.z),0.226,0x383c45);
      link(shaft,wall,V(wall.x+s*0.019,p.y,p.z),0.045,TI);
    }
  }

  function pose(team,base,target,reach,squat,grip,handHeight=0) {
    const {c1,c2}=team;
    const f=target.clone().sub(base); f.y=0;f.normalize();
    const right=V(f.z,0,-f.x), yaw=Math.atan2(f.x,f.z);
    const local=(origin,x,y,z)=>origin.clone().addScaledVector(right,x).addScaledVector(up,y).addScaledVector(f,z);
    const hips=local(base,0,0.89-squat*0.41,-0.05);
    const shoulders=local(hips,0,0.48-0.18*reach,0.12+0.256*reach);
    const neck=local(shoulders,0,0.062,0.07);
    const head=local(neck,0,0.112-0.059*reach,0.046);
    put(joint,hips,0.175,0.136,0.131,c1,yaw);
    link(limb,hips,shoulders,0.178,c1,0.153);
    put(joint,shoulders,0.225,0.123,0.144,c1,yaw);
    put(joint,local(hips,0,0.053,0.017),0.186,0.055,0.158,black,yaw);
    put(joint,neck,0.105,0.123,0.096,DARK,yaw);
    put(helmet,head,0.145,0.154,0.16,c2,yaw);
    put(helmet,local(head,0,-0.024,0.069),0.146,0.074,0.117,lens,yaw);
    put(hard,local(head,0,-0.094,0.098),0.18,0.055,0.108,c1,yaw);
    put(hard,local(head,0,0.141,-0.009),0.051,0.031,0.132,c1,yaw);
    // Franjas del mono en espalda y hombros.
    put(hard,local(shoulders,0,0.014,-0.139),0.24,0.044,0.022,c2,yaw);
    put(hard,local(shoulders,0,-0.036,-0.137),0.17,0.017,0.018,0xf5f6fa,yaw);
    for(const s of [-1,1]){
      const thigh=local(hips,s*0.091,0,0);
      const knee=local(base,s*(0.14+0.058*squat),0.48-squat*(s>0?0.35:0.11),0.077+0.207*squat);
      const foot=local(base,s*0.16,0.085,s>0?-0.13-0.225*squat:0.14);
      link(limb,thigh,knee,0.098,c1);
      put(joint,knee,0.092,0.105,0.101,black,yaw);
      link(limb,knee,foot,0.075,c1);
      put(hard,local(foot,0,-0.016,0.035),0.143,0.131,0.287,black,yaw);
      const shoulder=local(shoulders,s*0.18,0,0);
      const hand=local(target,s*grip,s*handHeight,0);
      const elbow=local(shoulder.clone().lerp(hand,0.52),s*0.114,-0.086,-0.045);
      put(joint,shoulder,0.095,0.089,0.091,c2);
      link(limb,shoulder,elbow,0.076,c1);
      put(joint,elbow,0.071,0.07,0.074,c1);
      link(limb,elbow,hand,0.065,c1);
      link(limb,hand,hand.clone().lerp(elbow,0.24),0.068,c2);
      put(joint,hand,0.068,0.063,0.077,black,yaw);
    }
  }

  function animate(car,position,yaw,departing) {
    root.visible=true;
    root.position.fromArray(position); root.rotation.y=yaw;
    for(const m of pools)m.count=0;
    const {team}=car, {p,lift}=departing?{p:1,lift:0}:service(car);
    const action=smooth(0,0.12,p)*(1-smooth(0.79,0.99,p));
    for(let i=0;i<4;i++){
      const s=i%2?-1:1, z=i<2?1.8:-1.8, x=i<2?0.8:0.78;
      const t=changePhase(p,i), width=i<2?0.305:0.405;
      const pull=smooth(0.26,0.43,t), push=1-smooth(0.42,0.59,t);
      for(const old of [true,false]){
        const outward=old?pull:push, sign=old?1:-1;
        const center=V(s*(x+outward*0.92),0.36+(1-outward)*lift+0.078*Math.sin(outward*Math.PI),z+sign*outward**2*0.82);
        const hands=V(center.x+s*width*0.5,center.y+0.123,center.z+sign*0.088);
        if(old?p<0.12:p>0.79)hands.x+=s*(1-action)*0.54;
        const base=V(s*(1.46+outward*0.512+0.186*(1-action)),0,z+sign*(0.66+0.722*outward));
        pose(team,base,hands,0.94,0.76,0.21,0.077);
        if(old?t>0.26:t<0.59)wheel(center,width,old?car.tyre.c:nextCompound(car));
      }
      const gun=smooth(0,0.09,t)*(1-smooth(0.19,0.31,t))+smooth(0.56,0.67,t)*(1-smooth(0.77,0.91,t));
      const tip=V(s*(0.969+0.962*(1-gun)),0.36+lift+0.24*(1-gun),z);
      const grip=V(tip.x+s*0.302,tip.y-0.033,z);
      link(shaft,tip,grip,0.046,STEEL);
      put(hard,grip,0.265,0.149,0.132,0x343b43);
      put(hard,V(grip.x,grip.y-0.081,z),0.072,0.157,0.095,team.c2);
      pose(team,V(s*(1.983+(1-gun)*0.327),0,z),grip,0.97,1,0.071,0.039);
    }
    for(const s of [-1,1]){
      const z=s>0?3.023:-2.469;
      const retreat=smooth(0.856,1,p);
      const lateral=-1.87*(s>0?retreat:1-smooth(0,0.085,p));
      const foot=V(lateral,0.098,z+s*(0.284+retreat*0.41));
      const handle=V(lateral,1.067-0.367*action,foot.z+s*(0.32+0.448*action));
      const base=V(lateral,0,foot.z+s*(0.82+0.379*action));
      pose(team,base,handle,0.45+action*0.38,0.29,0.17);
      link(shaft,foot,handle,0.036,STEEL);
      put(hard,foot,0.32,0.094,0.24,team.c2);
      put(hard,V(foot.x,foot.y-0.04+lift,foot.z-s*0.22),0.193,0.059,0.558,DARK);
      put(hard,handle,0.489,0.048,0.046,DARK);
      for(const k of [-1,1])link(shaft,V(lateral+k*0.137,0.079,foot.z),V(lateral+k*0.2,0.079,foot.z),0.078,black);
    }
    for(const m of pools){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}
  }
  return {root,animate};
}

export function pitLane(scene,T) {
  const rigs=[], position=[0,0,0];
  return sim=>{
    let n=0;
    if(sim.session?.id==='RACE')for(const car of sim.cars){
      if(!car.inPit||car.out||car.retired)continue;
      const box=T.pit.boxes[TEAMS.indexOf(car.team)];
      const stop=car.pitPhase==='stop';
      const departing=car.pitPhase==='out' && Math.abs(T.rel(box.s,car.s))<22;
      if(!stop && !departing && !(car.pitPhase==='in'&&T.ahead(car.s,box.s)<90))continue;
      const s=stop?car.s:box.s-0.67;
      T.pos(s,stop?car.d:box.d,position);
      const crew=rigs[n]??=rig(scene);
      crew.animate(car,position,Math.atan2(T.lerp(T.tx,s),T.lerp(T.tz,s)),departing);
      n++;
    }
    for(;n<rigs.length;n++)rigs[n].root.visible=false;
  };
}

// Dos lotes para los once garajes. El tejido principal toma el color de la escudería por instancia.
export function garageUniform() {
  const suit=new Batch(), gear=new Batch();
  suit.add(rod([0,0.86,0],[0,1.37,0],0.169,9,0.195),0xffffff);
  suit.add(ball(0.18,0.125,0.149,10,6).translate(0,0.856,0),0xffffff);
  gear.add(rod([0,0.9,0],[0,0.958,0],0.187,10),black);
  gear.add(rod([0,1.34,0],[0,1.465,0],0.105),black);
  gear.add(ball(0.125,0.145,0.132).translate(0,1.573,0.019),0xbc845e);
  gear.add(ball(0.141,0.087,0.154).translate(0,1.65,0),black);
  suit.add(box(0.215,0.018,0.182).translate(0,1.65,0.12),0xffffff);
  gear.add(box(0.325,0.197,0.029).rotateX(-0.43).translate(0,1.126,0.389),DARK);
  gear.add(box(0.298,0.171,0.018).rotateX(-0.43).translate(0,1.136,0.41),lens);
  for(const s of [-1,1]){
    gear.add(rod([s*0.106,1.566,0],[s*0.153,1.566,0],0.077),black);
    gear.add(rod([s*0.107,1.338,-0.039],[s*0.246,1.328,0],0.089),black);
    suit.add(rod([s*0.2,1.334,0],[s*0.237,1.041,0.062],0.085,8,0.07),0xffffff);
    suit.add(rod([s*0.237,1.041,0.062],[s*0.167,1.094,0.358],0.073,8,0.052),0xffffff);
    gear.add(ball(0.058,0.066,0.063,8,5).translate(s*0.16,1.1,0.379),black);
    suit.add(rod([s*0.086,0.85,0],[s*0.127,0.435,0.063],0.098,8,0.087),0xffffff);
    suit.add(rod([s*0.127,0.448,0.063],[s*0.156,0.1,s*0.089],0.087,8,0.069),0xffffff);
    gear.add(box(0.162,0.136,0.3).translate(s*0.156,0.066,0.049+s*0.089),black);
  }
  return [suit.bake(),gear.bake()];
}
