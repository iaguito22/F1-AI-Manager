// Cupé de dirección de carrera. Aletas con hueco de rueda real, parabrisas
// y techo por secciones y un lote por cada grupo de luces que parpadea.
import * as THREE from 'three';
import { Batch, box, ball, rod, plate, tube, mesh, group, DARK, BLACK, CF, STEEL, TAU } from './kit.js';
import { paintCanvas, texture, word } from './livery.js';
import { paint } from './materials.js';
import { surface, spline, mix, clamp, smooth } from './surface.js';

const silver=0xd6dadf, lime=0xd4ff18;
const lacquer=[0.215,0.64,0.99,0];
const glass=[0.105,0.75,0.85,0];

function decals(){
  const g=paintCanvas(1024,512);
  g.fillStyle='#fff';g.fillRect(0,0,1024,512);
  g.fillStyle='#171b22';g.fillRect(0,0,1024,192);
  word(g,'SAFETY CAR','#ecf3f6',515,92,892,94,0.11);
  g.fillStyle='#d4ff18';g.fillRect(0,173,1024,19);
  word(g,'SC','#151a23',161,336,272,153,0.11);
  g.fillStyle='#14171c';g.fillRect(344,221,673,158);
  word(g,'RACE CONTROL','#d4ff18',679,300,594,66,0.08);
  g.fillStyle='#14171c';g.fillRect(345,408,515,98);
  word(g,'SAFETY CAR','#f8fbff',602,457,480,58,0.08);
  return texture(g,8);
}
const uv=(u,v,x=0,y=0,w=1024,h=192)=>[(x+3+u*(w-6))/1024,1-(y+3+v*(h-6))/512];

function chassis(b){
  // Sección longitudinal, semiancho, cintura y capó.
  const stations=[
    [2.364,0.638,0.49,0.53],[2.323,0.789,0.516,0.559],[2.224,0.911,0.599,0.615],
    [1.959,0.963,0.733,0.672],[1.505,0.986,0.802,0.718],[1.17,0.971,0.804,0.738],
    [0.817,0.942,0.788,0.785],[0.49,0.927,0.791,0.819],[-0.412,0.904,0.838,0.869],
    [-0.839,0.951,0.868,0.885],[-1.331,0.993,0.919,0.895],[-1.689,0.992,0.93,0.884],
    [-2.037,0.956,0.89,0.86],[-2.218,0.92,0.866,0.858],[-2.313,0.882,0.818,0.834]
  ];
  for(const s of [-1,1]){
    const side=(u,v)=>{
      const [z,w,h,c]=spline(stations,v);
      const dz=Math.min(Math.abs(z-1.42),Math.abs(z+1.405));
      const arch=dz<0.39?0.344+Math.sqrt(0.39**2-dz*dz):mix(0.344,0.151,smooth(0.39,0.43,dz));
      const bottom=Math.max(arch,0.151+0.093*smooth(1.78,2.4,-z));
      const f=1-smooth(0.335,0.69,dz);
      return spline([[0,c],[0.49*w,c-0.012],[0.68*w,c+0.008],[0.797*w,h+0.009],[0.92*w,h+0.002],
        [0.982*w,h-0.016],[w,h-0.077],[w*(0.991+0.009*f),mix(h,bottom,0.59)],
        [w*(0.918+0.083*f),mix(h,bottom,0.82)],[w*(0.971+0.029*f),bottom+0.032],[w,bottom],[w-0.083,bottom+0.008]],u)
        .map((x,i)=>i===0?s*x:x).concat(z);
    };
    b.add(surface(24,128,side,{flip:s<0}),silver, lacquer);
    // Talonera, placa de identificación curva y tirador enrasado.
    b.add(box(0.12,0.068,1.982,0.023).translate(s*0.899,0.16,0),CF,'gloss');
    b.add(box(0.028,0.034,1.884,0.01).translate(s*0.952,0.187,0),lime,'paint');
    const door=(u,v)=>{
      const z=1.63*(u-0.5), w=0.926+0.027*z*z-0.012*z;
      return [s*(w+v*0.011),0.313+0.295*v-0.021*z,z];
    };
    b.add(surface(18,3,door,{uv:(_,u,v)=>uv(s>0?1-u:u,1-v)}),0xffffff,'satin',true);
    b.add(box(0.027,0.024,0.163,0.011).translate(s*0.93,0.725,-0.535),DARK,'rubber');
    b.add(rod([s*0.806,0.841,0.468],[s*1.012,0.927,0.361],0.023),CF);
    b.add(ball(0.127,0.054,0.079,18,8).translate(s*1.043,0.935,0.359),lime,'paint');
    b.add(box(0.162,0.063,0.034,0.016).translate(s*1.047,0.94,0.305),0x526576,'glass');
    for(const z of [-1.405,1.42]){
      const path=Array.from({length:29},(_,i)=>{
        const a=i/28*Math.PI;
        return [s*(z>0?0.978:0.991),0.343+0.389*Math.sin(a),z+0.389*Math.cos(a)];
      });
      b.add(tube(path,0.013,32,6),DARK,'rubber');
      b.add(rod([s*0.69,0.344,z],[s*0.802,0.344,z],0.335,32),BLACK,'void');
    }
    for(let i=0;i<5;i++){
      b.add(box(0.059,0.019,0.263,0.008).rotateX(0.139).rotateY(-s*0.22)
        .translate(s*(0.568+i*0.032),0.737+i*0.012,1.528-i*0.021),DARK);
    }
  }
  b.add(box(1.73,0.29,3.8,0.119).translate(0,0.369,0),DARK);
  b.add(box(1.41,0.072,4.386,0.021).translate(0,0.145,0.025),CF);
  // Dorsal sobre el capó, ajustado a su pendiente.
  b.add(surface(8,12,(u,v)=>[(u-0.5)*0.642,0.775-0.075*v,1.029+v*0.69],
    {uv:(_,u,v)=>uv(u,v,0,209,324,254)}),0xffffff,'satin',true);
}

function canopy(b){
  const sections=[
    [1.045,0.846,0.759,0.771],[0.827,0.849,0.787,0.88],[0.229,0.821,0.799,1.278],
    [-0.025,0.815,0.804,1.331],[-0.45,0.81,0.836,1.344],[-0.927,0.806,0.866,1.293],
    [-1.272,0.837,0.871,1.143],[-1.828,0.852,0.888,0.938],[-2.015,0.821,0.857,0.87]
  ];
  const cabin=(s,u,v)=>{
    const [z,w,y,h]=spline(sections,v);
    const [x,t]=spline([[0,h],[0.49*w,h-0.012],[0.716*w,h-0.036],[0.79*w,h-0.05],
      [0.83*w,h-0.078],[0.934*w,mix(y,h,0.5)],[w,y+0.02],[w,y-0.062]],u);
    return [s*x,t,z+(u**2)*(-0.302+0.639*v)];
  };
  for(const s of [-1,1]){
    b.add(surface(20,38,(u,v)=>cabin(s,u,v)),0x233141,glass);
    b.add(surface(10,16,(u,v)=>{
      const p=cabin(s,u*0.406,0.309+0.343*v);p[1]+=0.009;return p;
    }),silver,lacquer);
    const seal=(a,b1,c,d,r,color)=>b.add(tube(Array.from({length:14},(_,i)=>cabin(s,mix(a,c,i/13),mix(b1,d,i/13))),r,20,7),color,'paint');
    seal(0.825,0.125,0.421,0.327,0.027,silver);
    seal(0.421,0.327,0.427,0.638,0.025,silver);
    seal(0.427,0.638,0.827,0.877,0.054,silver);
    seal(0.459,0.52,0.856,0.523,0.027,DARK);
    seal(0.863,0.123,0.875,0.865,0.019,DARK);
    seal(0.849,0.624,0.485,0.584,0.019,silver);
  }
  b.add(surface(24,4,(u,v)=>{
    const p=cabin(u<0.5?-1:1,Math.abs(u-0.5)*0.83,0.244+v*0.054);
    p[1]+=0.006;p[2]+=0.009;return p;
  },{uv:(_,u,v)=>uv(u,1-v,344,221,673,158)}),0xffffff,'satin',true);
  b.add(rod([0,1.246,-0.919],[0,1.554,-1.035],0.008,6,0.003),CF);
}

function bumpers(b,head,tail,flash){
  // Morro y parrilla dividida.
  b.add(box(1.763,0.362,0.278,0.087,2).translate(0,0.363,2.185),silver,lacquer);
  b.add(box(1.858,0.048,0.398,0.023).translate(0,0.132,2.161),CF,'gloss');
  b.add(box(1.792,0.052,0.14,0.018).translate(0,0.18,2.296),lime,'paint');
  b.add(plate([[-0.547,0.202],[0.547,0.202],[0.421,0.459],[-0.421,0.459]],0.084,0.008)
    .translate(0,0,2.304),BLACK,'void');
  for(let i=0;i<6;i++)b.add(box(0.934-i*0.029,0.009,0.019).translate(0,0.227+i*0.039,2.35),0x434956,'metal');
  b.add(box(0.028,0.263,0.047).translate(0,0.339,2.352),CF);
  // Zaga, hueco de matrícula y difusor.
  b.add(box(1.804,0.57,0.285,0.087,2).translate(0,0.548,-2.179),silver,lacquer);
  b.add(box(1.788,0.183,0.169,0.062).translate(0,0.717,-2.255),DARK,'gloss');
  b.add(box(1.769,0.16,0.455,0.051).rotateX(-0.109).translate(0,0.243,-2.109),CF);
  b.add(box(1.736,0.033,0.217,0.015).translate(0,0.35,-2.245),lime,'paint');
  for(let i=-2;i<=2;i++)b.add(box(0.016,0.137,0.371).rotateX(-0.137).translate(i*0.211,0.183,-2.149));
  b.add(surface(1,1,(u,v)=>[0.713*(0.5-u),0.422+0.146*v,-2.327],
    {uv:(_,u,v)=>uv(u,1-v,345,408,515,98)}),0xffffff,'satin',true);
  tail.add(box(1.706,0.022,0.029,0.01).translate(0,0.763,-2.332));
  b.add(box(1.73,0.038,0.231,0.016).rotateX(0.094).translate(0,1.116,-2.155),CF,'gloss');
  b.add(box(0.955,0.068,0.27,0.033).translate(0,1.372,-0.419),DARK);
  for(const s of [-1,1]){
    const f=flash[s<0?0:1];
    b.add(box(0.233,0.222,0.084,0.032).translate(s*0.703,0.322,2.289),BLACK,'void');
    b.add(box(0.389,0.113,0.132,0.049,2).rotateY(s*0.46).translate(s*0.682,0.54,2.245),DARK,'glass');
    head.add(tube([[s*0.514,0.55,2.381],[s*0.759,0.578,2.295],[s*0.856,0.599,2.191]],0.011,12,8));
    for(let i=0;i<3;i++)head.add(box(0.045,0.024,0.041,0.009).rotateY(s*0.45).translate(s*(0.602+i*0.063),0.524,2.354-i*0.03));
    for(let i=0;i<4;i++)tail.add(box(0.053,0.048,0.035,0.01).rotateZ(-s*0.31).translate(s*(0.557+i*0.073),0.693,-2.334));
    b.add(box(0.04,0.271,0.147,0.015).rotateX(-0.27).translate(s*0.55,0.988,-2.122));
    b.add(box(0.024,0.092,0.269,0.011).translate(s*0.861,1.113,-2.153),lime,'paint');
    b.add(rod([s*0.696,0.268,-2.166],[s*0.696,0.268,-2.378],0.083,24,0.079,true),STEEL,'metal');
    b.add(rod([s*0.696,0.268,-2.319],[s*0.696,0.268,-2.374],0.073,24),BLACK,'void');
    f.add(box(0.153,0.051,0.031,0.012).translate(s*0.273,0.371,2.364));
    f.add(box(0.175,0.042,0.027,0.012).translate(s*0.292,0.694,-2.343));
    b.add(box(0.112,0.079,0.183,0.02).translate(s*0.341,1.338,-0.41),CF);
    for(let i=0;i<6;i++)f.add(box(0.063,0.079,0.218,0.016).translate(s*(0.063+i*0.069),1.44,-0.42));
  }
  b.add(box(0.952,0.022,0.247,0.009).translate(0,1.492,-0.42),CF);
}

function alloy(s){
  const b=new Batch();
  const barrel=(r,w,n=36,open=true)=>rod([-w,0,0],[w,0,0],r,n,r,open);
  const section=[[0.235,-0.144],[0.284,-0.144],[0.332,-0.14],[0.345,-0.104],[0.345,0.104],[0.332,0.14],[0.284,0.144],[0.235,0.144]];
  b.add(new THREE.LatheGeometry(section.map(p=>new THREE.Vector2(...p)),44).rotateZ(Math.PI/2),0x232428,'rubber');
  b.add(barrel(0.239,0.145),STEEL,'metal');
  b.add(barrel(0.192,0.074,28,false),0x4f5355,'metal');
  b.add(rod([s*0.071,0,0],[s*0.142,0,0],0.067,16),CF,'gloss');
  b.add(rod([s*0.141,0,0],[s*0.152,0,0],0.035,12),lime,'paint');
  for(let i=0;i<10;i++){
    const a=TAU*i/10;
    for(const k of [-1,1]){
      const t=a+0.094*k;
      b.add(rod([0.112*s,0.048*Math.sin(a),0.048*Math.cos(a)],[0.146*s,0.236*Math.sin(t),0.236*Math.cos(t)],0.014,5,0.009),0x676d75,'chrome');
    }
    b.add(rod([s*0.138,0.051*Math.sin(a),0.051*Math.cos(a)],[s*0.147,0.051*Math.sin(a),0.051*Math.cos(a)],0.009,6),STEEL,'metal');
  }
  return b.bake();
}

export function buildSafety(){
  const root=new THREE.Group(), b=new Batch(), head=new Batch(), tail=new Batch(), flash=[new Batch(),new Batch()];
  const material=paint(null,new THREE.Vector3(),true,null,decals());
  chassis(b);canopy(b);bumpers(b,head,tail,flash);
  mesh(root,b.bake(),material);
  function light(batch,c,intensity){
    const mat=new THREE.MeshBasicMaterial({color:c,side:THREE.DoubleSide});
    mat.color.multiplyScalar(intensity);
    mesh(root,batch.bake(),mat,false,false);
    return mat;
  }
  const amber=flash.map(f=>light(f,0xff950b,1));
  light(head,0xfff9e9,3.8);
  const stop=light(tail,0xff1710,1.5);
  const wheels=[];
  for(const s of [-1,1]){
    const rim=alloy(s);
    for(const z of [-1.405,1.42]){
      const pivot=group(root,s*0.855,0.345,z);
      const tyre=mesh(pivot,rim,material);
      wheels.push({pivot,tyre,front:z>0});
    }
  }
  root.rotation.order='YXZ';
  root.userData.dynamic=true;
  return {root,update(speed,dt,steering,time,lights,braking){
    for(const {pivot,tyre,front} of wheels){
      tyre.rotation.x=(tyre.rotation.x+speed*dt/0.345)%TAU;
      if(front)pivot.rotation.y=clamp(steering,-0.5,0.5);
    }
    const phase=time*2.37%1;
    amber.forEach((m,k)=>{
      const t=(phase+0.5*k)%1;
      m.color.setHex(0xff940a).multiplyScalar(lights&&(t<0.205||t>0.265&&t<0.46)?6:0.19);
    });
    stop.color.setHex(0xff160d).multiplyScalar(braking?4.7:1.04);
  }};
}
