import { surface, smooth } from './surface.js';
import { panel } from './livery.js';
import { Batch, CF, DARK, STEEL, TAU, rod, plate, remap, arm, box, tube } from './kit.js';

// Perfil cerrado de espesor variable. t=0 es el borde de ataque, t=1 la salida.
function foil(l, point, uv) {
  return surface([32,16,8][l], [18,10,6][l], (u,v)=>{
    const t=(1-Math.cos(v*TAU))*0.5;
    return point(u*2-1,t,Math.sin(v*TAU)*(1-0.64*t));
  },{wrapV:true,uv});
}

export function wings(d,l) {
  // La cara interior de cada deriva usa la proyección opuesta para que los rótulos no salgan reflejados.
  const face=(geo,s,i)=>geo.attributes.normal.getX(i)*s<-0.9?-s:s;
  const front=new Batch(d.finish), rear=new Batch(d.finish), flap=new Batch(d.finish);
  function profile(x,t,h,i){
    const a=Math.abs(x), up=d.arch*0.68*Math.sin(a*Math.PI)**2;
    const rise=(1-d.fall*smooth(0.55,1,a)*0.66)*(0.72+0.28*smooth(0,0.28,a));
    const z=3.082-0.173*x*x-[0,0.2,0.31,0.398][i]-t*[0.224,0.133,0.111,0.103][i];
    const y=0.097+up+0.012*a+rise*([0,0.046,0.095,0.148][i]+t*(0.039+i*0.006))-
      0.058*t*(1-t)+h*(i?0.008:0.018);
    return [x*0.969,y,z];
  }
  for(const i of l===2?[0,2,3]:[0,1,2,3]) {
    front.add(foil(l,(x,t,h)=>profile(x,t,h,i)),i===3?d.flaps[1]:i===2?d.flaps[0]:CF,i>1?'paint':'gloss');
  }
  for(const s of [-1,1]){
    const ep=plate([[-2.962,0.076],[-2.91,0.145],[-2.679,0.218],[-2.539,0.287],[-2.355,0.281],[-2.372,0.148],[-2.441,0.068]],0.018,l?0:0.005)
      .rotateY(Math.PI/2).translate(0.967*s,0,0);
    front.add(remap(ep,(x,y,z,i)=>panel('plate',0.5+face(ep,s,i)*(2.61-z)/0.58,(0.285-y)/0.235)),0xffffff,'paint',true);
    front.add(plate([[-2.95,0.064],[-2.39,0.054],[-2.35,0.073],[-2.89,0.085]],0.076).rotateY(Math.PI/2).translate(0.952*s,0,0));
    front.add(arm([s*0.067,0.114,2.882],[s*0.067,0.219,2.716],0.009,0.083));
    if(!l) {
      front.add(tube(Array.from({length:21},(_,i)=>profile(s*i/20,1,0,3)),0.0045,24,6),d.c,'paint');
      for(const x of [0.23,0.556,0.887]) for(let i=0;i<3;i++)
        front.add(rod(profile(s*x,0.965,0,i),profile(s*x,0.084,0,i+1),0.0045,6),STEEL,'metal');
    }
    const end=plate([[2.022,0.482],[2.049,0.722],[2.108,0.862],[2.212,0.92],[2.384,0.981],[2.537,0.98],[2.586,0.921],[2.528,0.449],[2.266,0.414]],0.018,l?0:0.005)
      .rotateY(Math.PI/2).translate(s*0.525,0,0);
    rear.add(remap(end,(x,y,z,i)=>panel('plate',0.5+face(end,s,i)*(-z-2.305)/0.566,(0.995-y)/0.594)),0xffffff,'paint',true);
    rear.add(rod([s*0.524,0.485,-2.523],[s*0.524,0.89,-2.574],0.014,8),DARK);
    if(!l) {
      for (let j=0;j<4;j++) rear.add(rod([s*0.514,0.91-j*0.137,-2.43],[s*0.541,0.91-j*0.137,-2.43],0.009),STEEL,'metal');
    }
  }
  rear.add(foil(l,(x,t,h)=>[x*0.53,0.739+d.spoon*x*x+0.058*t-0.099*t*(1-t)+0.026*h+0.058*x**12,-2.061-0.316*t-0.063*x*x]),CF,'gloss');
  for(const k of [0,1]) rear.add(foil(l,(x,t,h)=>[x*0.525,0.357+k*0.129+0.062*t+0.011*h+0.024*x*x,-2.225-0.18*t-k*0.115]));
  for(const x of d.pillars===1?[0]:[-0.093,0.093]){
    rear.add(plate([[2.118,0.34],[2.272,0.344],[2.213,0.673],[2.298,0.747],[2.296,0.77],[2.117,0.746],[2.081,0.64]],0.021,l?0:0.004).rotateY(Math.PI/2).translate(x,0,0));
  }
  rear.add(box(0.049,0.055,0.252,l?0:0.019).rotateX(0.17).translate(0,0.819,-2.237));
  rear.add(rod([0,0.831,-2.309],[0,0.923,-2.487],0.011),STEEL,'chrome');
  // La bisagra va en la salida. Al abrir el DRS solo se eleva el borde anterior.
  flap.add(foil(l,(x,t,h)=>[x*0.515,0.014*h-0.011*Math.sin(t*Math.PI),0.239*(1-t)],
    ([x,y,z],u,v)=>panel('rear',v<0.5?u:1-u,z/0.239)),0xffffff,'paint',true);
  flap.add(box(1.026,0.014,0.011).translate(0,0.005,0),CF);
  return {front:front.bake(),rear:rear.bake(),flap:flap.bake()};
}
