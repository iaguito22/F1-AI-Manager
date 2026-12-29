// Hojarasca, trébol, taludes y madera muerta. Los grupos del arcén solo
// se dibujan cuando la cámara puede distinguir las hojas del suelo.
import * as THREE from 'three';
import { Kit } from './kit.js';
import { rng } from './noise.js';
import { mountainRoad, approaches, mouth } from './byways.js';

const litter = [[.22,.092,.017],[.28,.19,.042],[.111,.055,.014],[.177,.139,.029],[.067,.084,.013]];
const bark = {l:'tablaOscura',c:[.63,.43,.27],s:1.3};
const moss = {l:'piedra',c:[.31,.45,.116],s:1.45};

function hillside(k, ctx, r, s, side) {
  const {T,world}=ctx, i=T.idx(s);
  const [x,,z]=T.pos(s,side*(T.barrier(s,side)+2.8+r()*3));
  if(world.nature.terrain.nearRoad(x,z,3) || world.nature.edgeRaw(x,z)<2.1)return;
  const y=world.meshY(x,z);
  k.push(x,y,z,Math.atan2(T.tx[i],T.tz[i])+.22*(r()-.5));
  // Tocón con el cambium más claro bajo el corte y hongos en la corteza.
  const h=.31+r()*.54, w=.24+.23*r();
  k.cyl(0,-.55,0,w*1.72,w,h+.55,9,bark);
  k.cyl(0,h,0,w*.84,w*.82,.011,10,{l:'tabla',c:[.94,.83,.72]});
  for(let j=0;j<4;j++) k.cyl(-side*w,.07+j*h*.16,(r()-.5)*w,.124,.066,.059,6,{c:[.35,.2,.08]});
  if (r()<.68) {
    // Madera caída paralela al quitamiedos. La altura del extremo sigue la ladera.
    const d=2.7+3.8*r(), drop=world.meshY(x+d*T.tx[i],z+d*T.tz[i])-y;
    const frame=new THREE.Matrix4().makeRotationX(Math.atan2(d,drop)).setPosition(.21,.17,.48);
    k.mul(frame);
    const length=Math.hypot(d,drop);
    k.cyl(0,0,0,.26,.18,length,8,bark);
    k.cyl(0,0,-.129,.18,.1,length*.81,7,moss);
    k.pop();
  }
  for(let j=0;j<6;j++){
    const a=6.28*r(),p=Math.sin(a),q=Math.cos(a),l=.77+r()*.76;
    k.beam([0,.27,0],[p*l,-.14,q*l],.15,.17,j%2?bark:moss);
  }
  k.pop();
}

function scatter(r,P,I,C,pt,l,w,a,h,c) {
  const [x,y,z]=pt,dx=Math.sin(a),dz=Math.cos(a), i=P.length/3;
  const point=(u,v,t,k)=>{
    P.push(x+dx*u*l+dz*v*w,y+t*h,z+dz*u*l-dx*v*w);
    C.push(k*c[0],k*c[1],k*c[2]);
  };
  point(0,0,0,.43);point(.58,-1,.71,.83);point(1,0,1,1);
  point(.53,1,.87,.94);point(.47,0,.21,.56+r()*.3);
  I.push(i,i+1,i+4,i+1,i+2,i+4,i+2,i+3,i+4,i+3,i,i+4);
}

export function understory(nat,ctx,k) {
  const T=ctx.T,r=rng(88173);
  const mat = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.92,side:THREE.DoubleSide});
  const groups=[];
  for(let s0=1420;s0<5150;s0+=120) {
    const P=[],I=[],C=[];
    for (const side of [-1,1]) for(let s=s0;s<s0+120;s+=1.2+2.65*r()){
      if(!mountainRoad(s) || (s>=3394 && s<3514) || mouth(s,side,16))continue;
      if(r()<.054)hillside(k,ctx,r,s,side);
      const verge=T.hwAt(s),barrier=T.barrier(s,side);
      if(approaches.some(q=>side===q.side && s>q.start && s<q.start+64))continue;
      const clover=r()<.45;
      const d=clover?verge+1.06+r()**2*1.33:r()<.75?verge+.24+r()*.54:barrier-.8;
      const pile=r()<.14;
      const count=(pile?27:6)*(nat.hi?1:.42);
      for(let j=0;j<count;j++){
        const off=d+(r()-.5)*.49, p=T.pos(s+(r()-.5)*(pile?.67:1.65),side*off);
        p[1]+=off-verge>.93?-.012:.006;
        const a=6.28*r(),size=.045+r()*.115;
        if(clover){
          for(let l=0;l<3;l++)scatter(r,P,I,C,p,.042,.023,a+l*2.094,.055+.067*r(),[.074,.159,.021]);
        } else {
          if(pile)p[1]+=.019*r();
          const twig=r()<.06;
          scatter(r,P,I,C,p,twig?.4:size,twig?.012:size*.36,a,.015+.027*r(),litter[Math.floor(r()*litter.length)]);
        }
      }
    }
    if(!I.length)continue;
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(C,3));
    g.setIndex(I);g.computeVertexNormals();g.computeBoundingSphere();
    const m=new THREE.Mesh(g,mat);m.name='Hojarasca';m.receiveShadow=true;m.userData.noOcclude=true;
    groups.push(m);nat.group.add(m);
  }
  nat.updates.push((dt,cam,focus,zoom)=>{
    for(const m of groups) m.visible=m.geometry.boundingSphere.distanceToPoint(cam.position)<82*zoom;
  });
}
