import { skin, surface, spline, mix, smooth } from './surface.js';
import { panel } from './livery.js';
import { CatmullRomCurve3 } from 'three';
import { v3, Batch, CF, DARK, BLACK, STEEL, TI, box, rod, plate, remap, tube, ball, arm } from './kit.js';

// Secciones transversales abiertas por el habitáculo. El interior queda por debajo de las manos.
function monocoque(b, d, level) {
  const shape = [
    [d.reach,0.008,0.19,0.2], [d.reach-0.012,d.tip*0.82,0.165,0.224],
    [d.reach-0.058,d.tip,0.14,0.25], [2.67,d.tip+0.009,0.137,0.303],
    [2.32,0.141,0.175,0.397], [1.8,0.184,0.185,d.bridge], [1.32,0.233,0.125,0.6],
    [0.89,0.278,0.087,0.642], [0.705,0.298,0.075,0.649], [0.59,0.305,0.07,0.642,0.202],
    [0.37,0.312,0.066,0.632,0.236], [0.07,0.32,0.066,0.645,0.231],
    [-0.172,0.326,0.07,0.692,0.21], [-0.289,0.301,0.073,0.73], [-0.46,0.26,0.075,0.65],
    [-0.79,0.202,0.085,0.45], [-1.22,0.148,0.093,0.3],
  ];
  // Techo plano y hombro biselado entre el habitáculo y el eje delantero.
  // El radio crece hacia el extremo del morro y detrás de la abertura.
  for (const sign of [-1,1]) {
    const net=shape.map(([z,w,y,t,gap=0])=>{
      const h=t-y;
      const flat=smooth(0.06,0.65,z)*(1-smooth(1.82,2.67,z));
      const x=u=>sign*mix(gap,w,u);
      const r=mix(0.13,0.026,flat);
      return [[x(0),t,z],[x(0.42),t,z],[x(0.79),t-h*0.008*(1-flat),z],
        [x(0.915),t-h*r*0.14,z],[x(0.989),t-h*r,z],[x(1),t-h*r*1.6,z],
        [x(1),t-h*0.26,z],[sign*w*0.995,y+h*0.28,z],[sign*w*0.82,y,z],[sign*w*0.45,y,z],[0,y,z]];
    });
    b.add(skin(net,[20,10,7][level],[46,24,16][level], {flip:sign<0,
      uv:([x,y,z],u)=> panel('nose0',(d.reach-z)/(d.reach-0.48),0.5+sign*(u<0.2?u:0.2+(u-0.2)*0.42))
    }),0xffffff,'paint',true, (x,y)=>0.44+0.56*smooth(0.09,0.35,y));
    b.add(skin(net.map(r=>[r[0],[r[0][0]*0.89,0.31,r[0][2]]]).slice(8,15),1,12),DARK,'rubber');
  }
  b.add(box(0.49,0.08,0.89).translate(0,0.325,0.16),BLACK,'void');
  b.add(box(0.43,0.26,0.046).translate(0,0.491,0.63),DARK);
  if (!level) {
    for (const [z,y,h] of [[1.1,0.622,0.131],[1.53,0.554,0.086],[2.14,0.431,0.044]]) {
      b.add(rod([0,y-0.035,z],[0,y+0.012,z],0.017,12,0.009),CF);
      b.add(rod([0,y,z],[0,y+h,z],0.004,8,0.002),STEEL,'metal');
    }
    b.add(rod([0,0.475,2.14],[0,0.475,2.26],0.004),STEEL,'chrome');
  }
}

// La primera sección vuelve hacia dentro para formar una boca con labio y radiador retranqueado.
function pod(b,d,s,l) {
  const rows = [
    [0.827,0.736,0.574-d.aperture,0.574,0,1],[0.794,0.766,0.558-d.aperture,0.59,0,1],
    [0.681,0.803,0.34,0.61,0.01,0.51],[0.37,0.825,0.271,0.632,0.04,0],
    [0.09,0.831,0.193,0.622,d.trough,0],[-0.27,0.812,0.142,0.583,d.trough,0],
    [-0.62,0.735,0.108,0.468,d.trough*0.85,0],[-0.93,d.tail,0.091,0.309,0.041,0],
    [-1.29,d.tail*0.72,0.091,0.19,0.016,0],[-1.53,0.327,0.106,0.166,0,0],[-1.76,0.19,0.131,0.152,0,0]
  ].map(([z,w,bottom,top,q,lip])=>{
    // Mantener el conducto fuera del hueco de los brazos al girar.
    const inner=mix(mix(0.12,0.241,smooth(-0.65,-0.16,z)),0.254,lip);
    return [[0,0.95],[0.16,1.04],[0.43,1],[0.7,1],[0.91,1.02],[0.995,0.961],
      [1,0.83],[0.991,0.56],[0.915,0.23],[0.77,0.02],[0.54,-0.01],[0.15,0],[0,0.09],[0,0.5]]
      .map(([u,v],i)=>[s*mix(inner,w,u),mix(bottom,top,v)-q*(i===2?1:i===3||i===1?0.34:0),
        z-0.128*u+d.lip*lip*(0.5-v)]);
  });
  const lip=rows[0], shrink=(k,z)=>lip.map(([x,y,a])=>[mix(0.48*s,x,k),mix(0.574-d.aperture/2,y,k),a-z]);
  const wrapU=true, flip=s<0, n=[36,20,12][l];
  b.add(skin(rows,n,[30,16,10][l],{wrapU,flip,uv:([x,y,z],u)=>panel(s>0?'podL':'podR',s>0?(0.95-z)/2.78:1-(0.95-z)/2.78,u*1.08)}),
    0xffffff,'paint',true,(x,y)=>0.46+0.54*smooth(0.11,0.33,y));
  b.add(skin([shrink(0.86,0.026),shrink(0.92,-0.015),lip],n,l?2:6,{wrapU,flip}),d.a,'paint');
  b.add(skin([shrink(0,0.16),shrink(0.82,0.132),shrink(0.86,0.026)],n,l?2:4,{wrapU,flip}),BLACK,'void');
  if (!l) for (let j=0;j<12;j++) {
    const x=0.335+j*0.027;
    b.add(rod([s*x,0.565-d.aperture,0.718-0.24*(x-0.25)],[s*x,0.56,0.718-0.24*(x-0.25)],0.0028,5),0x383e45,'metal');
  }
}

function engine(b,d,l) {
  for (const s of [1,-1]) {
    const rows=[[-0.196,0.312,0.72,0.078],[-0.28,0.343,0.944,0.075],[-0.457,0.354,1.001,0.071],
      [-0.737,0.331,0.969,0.075],[-1.026,0.294,0.861,0.084],[-1.32,0.226,0.694,0.096],
      [-1.65,0.168,0.54,0.134],[-2.03,0.123,0.47,0.185],[-2.254,0.09,0.417,0.21]]
      .map(([z,w,t,b])=>[[0,1],[0.23,1],[0.33,0.923],[0.41,0.762],[0.68,0.673],[0.98,0.61],[1,0.46],[0.86,0.23],[0.81,0],[0,0]]
        .map(([x,y])=>[s*x*w,mix(b,t,y),z]));
    b.add(skin(rows,[22,10,6][l],[29,14,9][l],{flip:s<0,uv:([x,y,z])=>panel(s>0?'engineL':'engineR',s>0?-z/2.3:1+z/2.3,(1.04-y)/0.82)}),0xffffff,'paint',true);
    if (!l) for(let j=0;j<8;j++){
      const z=-0.58-0.051*j, y=0.659-j*0.012;
      const path=[[s*(0.145-j*0.002),y+0.041,z],[s*(0.191-j*0.004),y+0.005,z-0.01],[s*(0.28-j*0.004),y-0.03,z-0.046]];
      b.add(tube(path,0.012,6,6),DARK,'rubber');
    }
  }
  const fin=plate([[0.52,0.89],[0.56,0.996],[1.78,0.803],[1.91,0.763],[1.82,0.527],[1.74,0.47],[1.02,0.695]],0.016,l?0:0.003).rotateY(Math.PI/2);
  b.add(remap(fin,(x,y,z)=>panel('tail0',0.5+Math.sign(x)*(-z-1.618)/0.44,(0.834-y)/0.186)),0xffffff,'paint',true);
  b.add(rod([0,0.99,-0.555],[0,0.798,-1.785],0.008,6),d.c,'paint');
  const mouth = [[0,1.014],[0.128,1.005],[0.133,0.941],[0.063,0.811],[0,0.803],[-0.063,0.811],[-0.133,0.941],[-0.128,1.005]];
  const ring=(k,z)=>mouth.map(([x,y])=>[k*x,mix(0.932,y,k),z-(y-0.92)*0.18]);
  b.add(skin([ring(0.79,-0.235),ring(0.88,-0.167),ring(1,-0.177),ring(1.09,-0.35),ring(0.86,-0.66)],l?12:32,l?5:12,{wrapU:true}),d.a,'paint');
  b.add(skin([ring(0,-0.238),ring(0.79,-0.235)],l?12:32,1,{wrapU:true}),BLACK,'void');
  b.add(rod([0,0.82,-0.19],[0,1.006,-0.218],0.008),CF);
  b.add(box(0.047,0.083,0.109).translate(0,1.017,-0.33),CF);
  b.add(remap(box(0.254,0.049,0.103,l?0:0.018).translate(0,1.064,-0.33),()=>panel('cam0',0.5,0.5)),0xffffff,'satin',true);
  b.add(rod([0.081,1.064,-0.28],[0.081,1.064,-0.27],0.017),BLACK,'glass');
  b.add(box(0.162,0.197,0.422,l?0:0.025).translate(0,0.313,-2.262),CF);
  b.add(rod([0,0.429,-2.12],[0,0.46,-2.449],0.061,l?10:28,0.055,true),TI,'metal');
  b.add(rod([0,0.448,-2.362],[0,0.45,-2.38],0.056,16),BLACK,'void');
  b.add(box(0.096,0.143,0.036).translate(0,0.303,-2.476),DARK);
}

function floor(b,d,s,l) {
  // Doble túnel Venturi con salida abocinada. Los tabiques acompañan la rampa.
  const keel=z=>0.061+0.176*smooth(-1.62,-2.44,z);
  const stations=[[1.26,0.43,0.19],[1.013,0.845,0.193],[0.81,0.893,0.165],[0.23,0.87,0.08],[-0.62,0.875,0.062],
    [-1.22,0.855,0.077],[-1.442,0.622,0.104],[-1.58,0.531,0.114],[-1.96,0.528,0.186],[-2.44,0.526,0.322]];
  const sections=stations.map(([z,w,h])=>[[0,keel(z)],[0.14,keel(z)],[0.19,h],[w*0.87,h],[w-0.02,0.067],[w,0.064],[w,0.09],[w*0.88,h+0.039],[0.17,h+0.035],[0,z < -2 ? 0.299 : 0.092]]
    .map(([x,y])=>[s*x,y,z]));
  const steps=[28,14,8][l];
  b.add(skin(sections,steps,[34,16,9][l],{flip:s>0}),CF,[0.52,0.17,0.08,1],false,
    (x,y,z)=>0.21+0.65*smooth(0.4,0.9,Math.abs(x)+Math.abs(z)*0.23));
  // Unir extradós e intradós en el borde del difusor y la boca de entrada.
  // El túnel entre la cara inferior y el asfalto se mantiene abierto.
  for(const row of [sections[0],sections.at(-1)]) {
    b.add(surface(steps/2,1,(u,v)=>spline(row,v?1-u*0.5:u*0.5)),0x171a20,'carbon');
  }
  if(!l){
    const lip=Array.from({length:15},(_,i)=>spline(sections.at(-1),i/28));
    b.add(tube(lip,0.005,20,6),0x383c46,'carbon');
    b.add(rod([s*0.082,0.307,-2.16],[s*0.108,0.289,-2.394],0.014,8),TI,'metal');
    for(const z of [-1.52,-2.08]) {
      b.add(box(0.102,0.074,0.09,0.017).translate(s*0.089,z< -2?0.406:0.427,z),DARK,'carbon');
      b.add(rod([s*0.104,0.414,z],[s*0.149,0.414,z],0.021,10),STEEL,'metal');
    }
  }
  for (let j=0;j<3;j++) {
    const x=0.22+j*0.146;
    b.add(plate([[-1.26,0.066],[-1.225,0.211],[-0.98,0.234],[-0.43,0.09],[-0.46,0.065]],0.009).rotateY(Math.PI/2-s*0.18).translate(s*x,0,0));
    b.add(plate([[1.72,0.066],[1.72,0.123],[2.44,0.323],[2.44,0.166],[2.31,0.095]],0.009).rotateY(Math.PI/2).translate(s*(0.133+j*0.181),0,0));
  }
  const edge=[[s*0.793,0.194,0.974],[s*0.885,0.151,0.77],[s*0.894,0.073,0.345],[s*0.881,0.079,-0.616],[s*0.905,0.119,-1.232],[s*0.696,0.09,-1.42]];
  b.add(skin(edge.map(([x,y,z])=>[[x-s*0.055,y-0.021,z],[x,y,z],[x+s*0.014,y+0.036,z]]),l?2:6,l?8:28),CF,'gloss');
  if (!l) {
    b.add(tube(edge,0.006,28,5),d.b,'satin');
    for(let i=0;i<5;i++) b.add(arm([s*0.832,0.096,0.24-i*0.123],[s*0.891,0.113,0.196-i*0.123],0.006,0.04));
  }
}

const HALO=[0.47,0.16,0.16,0.8];
function surround(b,d,l) {
  const rail=[[0.267,0.64,-0.23],[0.302,0.848,-0.055],[0.294,0.92,0.164],[0.223,0.951,0.384],[0.121,0.961,0.474],[0,0.963,0.504],[-0.121,0.961,0.474],
    [-0.223,0.951,0.384],[-0.294,0.92,0.164],[-0.302,0.848,-0.055],[-0.267,0.64,-0.23]];
  const hoop=new CatmullRomCurve3(rail.map(v3));
  // Perfil carenado: cara exterior redondeada y salida afilada hacia el piloto.
  const fairing=(t,a,grow=0)=>{
    const p=hoop.getPointAt(t), q=hoop.getTangentAt(t), m=Math.hypot(q.x,q.z)||1;
    const out=[-q.z/m,q.x/m], c=Math.cos(a), front=smooth(0.55,1,Math.abs(q.x));
    const r=(c<0?0.024:0.026+0.016*front)*c, h=(0.0215-0.0045*front*Math.max(0,c))*Math.sin(a);
    const k=1+grow/0.024, up=Math.hypot(q.x,q.z), lean=-q.y;
    return [p.x-out[0]*r*k+q.x/m*lean*h*k,p.y+up*h*k,p.z-out[1]*r*k+q.z/m*lean*h*k];
  };
  b.add(surface(l?8:20,l?20:64,(u,v)=>fairing(v,u*Math.PI*2),{wrapU:true}),CF,HALO);
  // Carenado aerodinámico del aro y visera superior con ranura de aire.
  if(!l){
    const lip=Array.from({length:19},(_,i)=>{
      const x=(i-9)*0.024;
      return [x,0.998-x*x*0.26,0.492-x*x*2.35];
    });
    b.add(tube(lip,0.009,36,9),CF,HALO);
    b.add(tube(lip.map(([x,y,z])=>[x,y+0.003,z-0.007]),0.002,36,6),d.b,'paint');
    for(const i of [1,9,17]){
      const [x,y,z]=lip[i];
      b.add(rod([x,y-0.022,z+0.012],[x,y,z],0.006),DARK);
    }
    for(const s of [-1,1]){
      b.add(surface(26,6,(u,v)=>{
        return fairing(s>0?0.175+0.18*u:0.645+0.18*u,Math.PI*(0.5+(0.5-v)*0.42),0.0008);
      },{uv:(_,u,v)=>panel('halo',u,1-v)}),0xffffff,HALO,true);
    }
    const rim=[[-0.215,0.627,0.29],[-0.218,0.64,0.495],[-0.177,0.653,0.601],
      [-0.092,0.665,0.635],[0,0.668,0.644],[0.092,0.665,0.635],[0.177,0.653,0.601],[0.218,0.64,0.495],[0.215,0.627,0.29]];
    b.add(tube(rim,0.019,48,12),DARK,'rubber');
    b.add(tube(rim.map(([x,y,z])=>[x,y+0.017,z]),0.004,48,7),CF,'gloss');
    for(const s of [-1,1]){
      b.add(tube([[s*0.215,0.624,0.23],[s*0.22,0.635,0.456],[s*0.191,0.646,0.561]],0.003),TI,'metal');
      for(const z of [0.39,0.47,0.55]){
        b.add(rod([s*0.248,0.602,z],[s*0.248,0.642,z],0.006,14),CF);
        b.add(rod([s*0.248,0.642,z],[s*0.248,0.644,z],0.0035,6),STEEL,'metal');
      }
    }
  }
  b.add(arm([0,0.631,0.746],[0,0.961,0.503],0.0115,0.041,l?6:16),CF,'gloss');
  for(const s of [-1,1]){
    // Acolchado que nace a ras del borde y gana altura hasta rodear el casco.
    const pad=[[0.226,0.612,0.44,0.004],[0.227,0.616,0.4,0.013],[0.228,0.63,0.27,0.023],[0.226,0.662,0.12,0.036],
      [0.205,0.7,-0.09,0.049],[0.12,0.719,-0.19,0.052],[0,0.72,-0.212,0.052]];
    b.add(surface(l?6:16,l?8:26,(u,v)=>{
      const [x,y,z,r]=spline(pad,v),a=u*Math.PI*2,q=smooth(0.55,0.95,v),c=Math.cos(a),e=Math.sin(a);
      const f=r*(Math.abs(c)**3+Math.abs(e)**3)**(-1/3);
      return [s*(x+f*0.82*c*(1-q)),y+f*e,z+f*c*q];
    },{wrapU:true,flip:s>0}),0x17191e,'cloth');
    b.add(ball(0.044,0.066,0.075,l?6:20,l?4:14).translate(s*0.258,0.652,-0.208),CF,HALO);
    b.add(arm([s*0.224,0.584,0.638],[s*0.604,0.739,0.709],0.011,0.029));
    b.add(arm([s*0.556,0.566,0.62],[s*0.632,0.728,0.708],0.0045,0.017),CF,'gloss');
    // Carcasa en gota: la boca enmarca el cristal y el frente se cierra contra el aire.
    const housing=[[0.66,1,1],[0.672,1.03,1.05],[0.7,1,1.02],[0.735,0.83,0.8],[0.757,0.5,0.45],[0.763,0.02,0.02]];
    b.add(surface(l?12:28,l?4:12,(u,v)=>{
      const [z,w,h]=spline(housing,v),a=u*Math.PI*2,c=Math.cos(a),e=Math.sin(a);
      const f=(Math.abs(c)**4+Math.abs(e)**4)**-0.25;
      return [s*0.602+0.0855*w*f*c,0.755+0.031*h*f*e,z];
    },{wrapU:true}),d.a,'paint');
    b.add(box(0.153,0.048,0.01,l?0:0.004).translate(s*0.602,0.755,0.665),DARK,'rubber');
    b.add(surface(l?2:10,3,(u,v)=>[s*0.602+(u-0.5)*0.142,0.755+(v-0.5)*0.039,
      0.659+0.005*(u-0.5)**2+0.001*(v-0.5)**2]),0xa3bdd5,'glass');
    if (!l) b.add(arm([s*0.492,0.718,0.699],[s*0.697,0.721,0.699],0.005,0.041),CF,'gloss');
  }
}

export function bodywork(d,l) {
  const b = new Batch();
  monocoque(b,d,l);
  engine(b,d,l);
  surround(b,d,l);
  for(const s of [-1,1]) { pod(b,d,s,l); floor(b,d,s,l); }
  b.add(box(0.286,0.016,2.98).translate(0,0.053,-0.18),0x705238,'bare');
  if(!l) for(const z of [1,0,-1.3,-1.58]) b.add(rod([0,0.04,z],[0,0.06,z],0.069,16),TI,'metal');
  return b.bake();
}
