// Atlas del puerto, 512 texeles por rama. El canal azul del mapa normal
// guarda cobertura. Se hornea fuera del juego con node tools/nature/komorebi.mjs.
import { launch } from '../lib/gpu.mjs';
import fs from 'node:fs';

function twig({ type, seed }) {
  const rand = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
  const maple = type === 'momiji', reed = type === 'take', large = type === 'keyakiL';
  const c = document.createElement('canvas'), ctx = c.getContext('2d', { willReadFrequently: true });
  c.width = c.height = 1536;
  ctx.scale(3,3);
  const stroke = (p, width, color) => {
    ctx.beginPath(); for(const [x,y] of p) ctx.lineTo(x,y);
    ctx.strokeStyle=color; ctx.lineWidth=width; ctx.stroke();
  };
  const leaf = (x,y,a,l) => {
    if (x<l+8 || x>504-l || y<l+7 || y>502-l) return;
    ctx.save();ctx.translate(x,y);ctx.rotate(a);
    const autumn = rand()<.013, tint = rand(), shade = (.63+rand()*.65)*(1.08-y*.0006);
    const rgb = autumn ? [145,106,38] : maple ? [77+tint*16,89+tint*28,31] :
      reed ? [78+tint*15,115+tint*14,40] : [60+24*tint,95+25*tint,37-13*tint];
    const col = v => 'rgb('+rgb.map(k=>Math.round(k*shade*v)).join(',')+')';
    const width = l*(reed?.069:maple?.102:.237)*(.65+.57*rand());
    const roll = .68+.32*rand();
    for(let k=maple?-3:0;k<=(maple?3:0);k++) {
      ctx.save(); ctx.rotate(k*.61);
      const d = l*(1-.149*Math.abs(k)), bias = (rand()-.5)*d*.14;
      for(const side of [-1,1]){
        ctx.beginPath();ctx.moveTo(0,0);
        const n = reed?9:24;
        for(let i=1;i<=n;i++) {
          const t = i/n, edge = Math.pow(Math.sin(Math.PI*t),reed?.8:.76)*(1.35-.76*t);
          const cut = !reed && i%2 ? .82+.13*rand():1;
          ctx.lineTo(bias*t*t + side*width*edge*cut*(side>0?1:roll),-d*t);
        }
        ctx.quadraticCurveTo(0,-d*.37,0,0);
        const g=ctx.createLinearGradient(0,0,side*width,-d);
        g.addColorStop(0,col(.58));g.addColorStop(.45,col(side<0?.93:1.13));g.addColorStop(1,col(1.33));
        ctx.fillStyle=g;ctx.fill();
        if(!reed) for(let j=1;j<5;j++)stroke([[0,-d*j*.137],[side*width*.73,-d*(.14+j*.13)]],.36,col(1.26));
      }
      stroke([[0,1],[0,-d*.38],[bias,-d*.96]],reed?.48:.73,col(1.46));ctx.restore();
    }
    ctx.restore();
  };
  const pts=[[256,504],[253,410],[259,325],[240,218],[255,147],[249,51]];
  for(let i=1;i<pts.length;i++)stroke(pts.slice(i-1,i+1),6-i,'#55432a');
  const leaves=[];
  for(let j=0;j<(reed?13:19);j++) {
    const f=j/(reed?13:19), side=j%2?1:-1, t=.66+f*4.21;
    const k=Math.floor(t), mix=(a,b)=>a+(b-a)*(t-k);
    const x=mix(pts[k][0],pts[k+1][0]),y=mix(pts[k][1],pts[k+1][1]);
    const l=side*(130+rand()*83)*Math.sqrt(1-f*f*.93),h=Math.min(y-53,45+rand()*114);
    const branch=u=>[x+l*u,y-u*h-10*Math.sin(5*u)];
    stroke([0,.27,.54,.82,1].map(branch),1.81,'#584927');
    for(let m=0;m<8;m++) {
      const u=.07+m*.12, [a,b]=branch(u), theta=m%2?-1:1;
      const len=(29+rand()*42)*(1.15-.47*u), bx=a+side*len*.62,by=b+theta*len*.86;
      stroke([[a,b],[bx,by]],1.15,'#60522e');
      const count = reed?5:large?14:7;
      for(let n=0;n<count;n++){
        const w=(n+rand())/count;
        const angle=side*(theta>0?2.54:.52)+(n%2?1:-1)*(.24+rand()*1.08);
        const size=(.52+.48*rand())*(reed?59:maple?28:large?20:34);
        leaves.push([a+w*(bx-a),b+w*(by-b),angle,size]);
      }
    }
  }
  for(const l of leaves) leaf(...l);
  const out=document.createElement('canvas');out.width=out.height=512;
  const o=out.getContext('2d',{willReadFrequently:true});o.drawImage(c,0,0,512,512);
  const a=o.getImageData(0,0,512,512),b=o.createImageData(512,512),p=a.data;
  let coverage=0;
  const light=i=>p[i+1]*p[i+3]/255;
  for(let i=0;i<p.length;i+=4){
    b.data[i]=128+(light(i-4)-light(i+4))*.74;
    b.data[i+1]=128+(light(i+2048)-light(i-2048))*.74;
    b.data[i+2]=p[i+3]; b.data[i+3]=255;
    coverage+=p[i+3]/255;
  }
  for(let i=0;i<p.length;i+=4) {
    if(p[i+3]<28){p[i]=59;p[i+1]=88;p[i+2]=27;}
    p[i+3]=255;
  }
  const jpg = data=>{o.putImageData(data,0,0);return out.toDataURL('image/jpeg',.965).split(',')[1];};
  return {a:jpg(a),n:jpg(b),coverage:coverage/512**2};
}

const browser=await launch();
try {
  const page=await browser.newPage();
  for(const [seed,type] of ['keyaki','keyakiL','momiji','take'].entries()){
    const data=await page.evaluate(twig,{type,seed:882+seed});
    console.log(type,data.coverage.toFixed(3));
    for(const k of ['a','n']) fs.writeFileSync('assets/nature/leaf/'+type+'_'+k+'.jpg',Buffer.from(data[k],'base64'));
  }
} finally { await browser.close(); }
