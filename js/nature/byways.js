// Caminos de acceso cerrados durante el gran premio. La sección de cada
// camino empieza detrás del muro y hace de plantilla para abrir el talud.
import * as THREE from 'three';
import { lerp, sstep } from './noise.js';

export const mountainRoad = s => (s >= 1450 && s < 2360) || (s >= 2610 && s < 3720) || (s >= 4520 && s < 5130);
export const mouth = (s, side, r=11) => junctions.some(([q,k]) => k === side && Math.abs(s-q) <= r);

export const junctions = [
  // estación, lado, distancia al muro, longitud, pendiente, giro
  [1492, -1, 17.30, 118, .118, .53, "朝霧峠", "Asagiri Pass", 71],
  [2321, 1, 17.08, 116, .135, .37, "滝見湖", "Lake Takimi", 32],
  [2841, -1, 16.99, 156, .105, .52, "杉ノ沢", "Suginosawa", 414],
  [5045, 1, 15.70, 168, .128, .56, "夕森台", "Yumoridai", 86],
];

// Prolongación de los ejes de los caminos sobre el arcén.
const run = 50;
export const approaches = junctions.map(([s,side,width]) => ({
  start: s - run, side, curvature: width/(run*run)
}));

export function fitByways(T, G0, info) {
  const routes = [], cells = new Map(), cell = 32;
  for (const [s, side, width, len, grade, bend] of junctions) {
    const i = T.idx(s), p = [], strip = [];
    T.pos(s, side * (T.barrier(s,side) + .65), p);
    let [x, y, z] = p;
    for (let d = 0; d <= len; d += 2) {
      const a = Math.atan(2*width/run) + bend*sstep(36, 96, d);
      const tx = Math.cos(a) * T.tx[i] + side * Math.sin(a) * T.lx[i];
      const tz = Math.cos(a) * T.tz[i] + side * Math.sin(a) * T.lz[i];
      const f = { x, y, z, tx, tz, d };
      strip.push(f);
      for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) {
        const key = (Math.floor(x / cell) + u) * 100003 + Math.floor(z / cell) + v;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(f);
      }
      x += tx * 2; z += tz * 2; y += grade * 2;
    }
    routes.push({ s, side, strip });
  }
  const G = (x, z) => {
    const y = G0(x, z), list = cells.get(Math.floor(x / cell) * 100003 + Math.floor(z / cell));
    if (!list || info.e < 0) return y;
    let dist = 27 ** 2, nearest;
    for (const p of list) {
      const r = (p.x-x)**2 + (p.z-z)**2;
      if (r < dist) { nearest = p; dist = r; }
    }
    if (!nearest) return y;
    return lerp(y, nearest.y - .26, sstep(27, 11, Math.sqrt(dist)) * sstep(0, 3, info.e));
  };
  const nearRoad = (x,z,r=0) => cells.get(Math.floor(x / cell) * 100003 + Math.floor(z / cell))
    ?.some(p => (x-p.x)**2 + (z-p.z)**2 < (5+r)**2) || false;
  return { G, routes, nearRoad };
}

const concrete = { l: 'hormigon', c: [.66,.68,.68] };
const steel = { l: 'chapa', c: [1.32,1.42,1.48], k: .56, r: .46 };
const orange = { c: [.84,.117,.012], r: .61 };
const ivory = { c: [.76,.77,.71], r: .53 };
const amber = { c: [.86,.33,.041] };

function closure(k, p) {
  k.push(p.x,p.y,p.z,Math.atan2(p.tx,p.tz));
  for (const x of [-3.1,-2.16,-1.23,1.28,2.24,3.2]) {
    k.box(x,0,0,.47,.064,.47,{c:[.032,.03,.028]});
    k.cyl(x,.06,0,.19,.037,.66,9,orange);
    k.cyl(x,.33,0,.136,.096,.15,9,ivory);
  }
  for (const x of [-.78,.78]) {
    k.box(x,0,0,.27,.11,1.24,concrete);
    k.cyl(x,0,0,.058,.048,1.5,8,steel);
  }
  k.box(0,.57,0,2.17,.77,.109,orange,'nsewtb');
  for (let j = -2; j <= 2; j++) k.beam([.39*j-.2,.59,-.068],[.39*j+.2,1.32,-.068],.037,.17,ivory);
  k.mul(new THREE.Matrix4().makeRotationX(-Math.PI/2).setPosition(0,1.81,-.08));
  k.cyl(0,0,0,.425,.425,.055,28,{c:[.69,.019,.011]});
  k.pop();
  k.box(0,1.734,-.153,.63,.152,.04,ivory);
  k.pop();
}

// Placas de orientación. El lado positivo de la pista cae a la izquierda
// del conductor. La placa y los dos postes quedan por detrás del cierre.
function sign(nat, k, T, [s, side, , , , , kanji, town, road]) {
  const panel = document.createElement('canvas');
  panel.width=1024; panel.height=448;
  const c=panel.getContext('2d');
  c.fillStyle='#09458a'; c.fillRect(0,0,1024,448);
  c.fillStyle=c.strokeStyle='#fffeed'; c.lineWidth=9;
  c.beginPath(); c.roundRect(15,15,994,418,21); c.stroke();
  c.textAlign='center'; c.font='bold 142px "Yu Gothic","MS Gothic",sans-serif';
  c.fillText(kanji,512,176,555);
  c.font='bold 66px Arial'; c.fillText(town,512,269,559);
  const numberX=side<0 ? 136 : 888;
  c.font='bold 76px Arial'; c.fillText(String(road),numberX,141);
  c.beginPath(); c.roundRect(numberX-96,54,190,126,56); c.stroke();
  c.save();
  if (side<0) { c.translate(1024,0); c.scale(-1,1); }
  c.beginPath();c.moveTo(44,207);c.lineTo(170,140);c.lineTo(142,196);
  c.lineTo(177,192);c.lineTo(306,338);c.lineTo(930,338);c.lineTo(930,376);
  c.lineTo(284,376);c.lineTo(135,226);c.lineTo(164,281);c.fill();c.restore();
  const map=new THREE.CanvasTexture(panel); map.colorSpace=THREE.SRGBColorSpace; map.anisotropy=8;
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(5.6,2.45),new THREE.MeshStandardMaterial({map, roughness:.74}));
  const q=s-17, i=T.idx(q), yaw=Math.atan2(-T.tx[i],-T.tz[i]);
  const p=T.pos(q,side*(T.barrier(q,side)+3.65));
  k.push(...p,yaw);
  for (const x of [-2.08,2.08]) k.cyl(x,-1,0,.108,.099,6.12,10,steel);
  k.box(0,2.6,.18,5.64,2.49,.14,steel);
  mesh.position.set(0,3.845,.27).applyMatrix4(k.m); mesh.rotation.y=yaw;
  mesh.receiveShadow=true; mesh.userData.noOcclude=true; nat.group.add(mesh);
  k.pop();
  (nat.clears ||= []).push([p[0],p[2],6.5,10]);
  nat.extraTrees=nat.extraTrees.filter(([x,z])=>Math.hypot(x-p[0],z-p[2])>6.5);
}

// Postes de chapa, captafaros y tramos de muro de contención en la ladera.
function roadside(k,T) {
  const patina = {l:'chapa', c:[.46,.19,.085], r:.82};
  const white = {c:[.73,.69,.56],r:.69};
  const moss = {l:'piedra',c:[.19,.25,.095]};
  for (const side of [-1,1]) {
    for(let s=1450;s<5130;s+=4) {
      if (!mountainRoad(s) || mouth(s,side,9) || (s>3397 && s<3512)) continue;
      const i=T.idx(s),yaw=Math.atan2(T.tx[i],T.tz[i]);
      k.push(...T.pos(s,side*(T.barrier(s,side)+.12)),yaw);
      k.box(0,.15,0,.17,.94,.13,steel);
      if ((s-1450)%16===0) {
        k.cyl(0,.76,0,.042,.042,.57,6,white);
        k.box(0,1.22,0,.17,.21,.08,white);
        k.box(0,1.256,-.05,.14,.126,.024,{c:side>0?[1,.49,.032]:[.91,.95,.89],e:.4});
        k.box(0,.87,0,.177,.09,.143,patina);
      }
      k.pop();
    }
  }
  for(const [a,b,side] of [[1695,1795,-1],[1930,2040,-1],[2905,3010,1],[3160,3265,-1],[4605,4640,1],[4760,4860,-1]]) {
    for(let s=a;s<b;s+=2.5) {
      const curve = x=>Math.min(1,(x-a)/21,(b-x)/18);
      const h=1.5+3.1*curve(s)+.45*Math.sin(s*.11);
      const at=(d,y)=>{const p=T.pos(s+d,side*(T.barrier(s+d,side)+1.53));p[1]+=y;return p;};
      const l=at(0,h),r=at(2.5,h);
      k.face([at(0,-.8),at(2.5,-.8),r,l],{l:'mamposteria',c:[.51,.49,.42],s:2.7},null,true);
      k.beam(l,r,.39,.2,moss);
      // Red antidesprendimientos entre postes anclados al muro.
      if ((a===1695||a===2905||a===4760) && curve(s)>.76) {
        const strand={c:[.088,.094,.069],k:.48,r:.61};
        const net=(x,t)=>{
          const q=s+x,p=T.pos(q,side*(T.barrier(q,side)+1.53+.87*t));
          p[1]+=h-.31+.45*(Math.sin((q)*.11)-Math.sin(s*.11))+2.7*t;
          return p;
        };
        k.beam(net(0,0),net(0,1.08),.082,.071,steel);
        for(let i=0;i<5;i++){
          k.beam(net(i*.5,0),net(i*.5,1),.019,.02,strand);
          k.beam(net(0,i*.2),net(2.5,i*.2),.026,.018,strand);
        }
        k.beam(net(0,1),net(2.5,1),.04,.046,steel);
        k.beam(net(0,0),net(2.5,1),.029,.026,strand);
      }
      if (s%5===0) {
        k.beam(at(0,.6),l,.33,.32,concrete);
        k.beam(at(.12,h-.31),at(.16,h-.88-.47*Math.sin(s)),.23,.32,moss);
      }
    }
  }
}

export function byways(nat, k, T) {
  roadside(k,T);
  for(const entry of junctions) sign(nat,k,T,entry);
  const { routes, nearRoad } = nat.terrain;
  const asphalt = { l: 'hormigon', c: [.18,.19,.199], r: .83, s: 2.7 };
  for (const { strip, s, side } of routes) {
    // Cortar la sección oblicua por la cara de atrás de la barrera.
    const idx = T.idx(s), start = strip[0];
    const along = 1 / (start.tz*T.tx[idx] - start.tx*T.tz[idx]);
    const at = (p, off, h=0) => {
      if (p.d === 0) {
        const q = s + off*along, origin = T.pos(q, side * (T.barrier(q,side) + .43));
        origin[1] += h;
        return origin;
      }
      return [p.x + p.tz*off, p.y + h, p.z - p.tx*off];
    };
    // Los primeros doce metros conectan el corte oblicuo con la sección normal.
    for (let i=6; i<strip.length; i++) {
      const p = i === 6 ? start : strip[i-1], q = strip[i];
      const band = (a,b,h,mat) => k.face([at(p,a,h),at(q,a,h),at(q,b,h),at(p,b,h)],mat);
      band(-4.3,4.3,0,asphalt);
      band(-.087,.087,.021,amber);
      for (const side of [-1,1]) {
        const offset=side*3.77;
        band(offset-.081,offset+.081,.024,ivory);
        k.face([at(p,side*4.3),at(q,side*4.3),at(q,side*4.3,-1.8),at(p,side*4.3,-1.8)],concrete,null,true);
        if (p.d < 8) continue;
        k.beam(at(p,side*4.1,.69),at(q,side*4.1,.69),.118,.31,steel);
        if (i%2) {
          const [x,y,z] = at(p,side*4.1);
          k.cyl(x,y-.32,z,.079,.079,1.25,8,steel);
          k.cyl(x,y+.91,z,.084,.084,.085,8,amber);
        }
      }
      if (i%3 === 1 && i < strip.length-4) (nat.clears ||= []).push([p.x,p.z,5.8,9.3]);
    }
    closure(k,strip[12]);
    // El bordillo de protección bajo permite ver la cuesta tras la entrada.
    for(let d=-10;d<=10;d+=2) {
      const q=s+d, i=T.idx(q);
      k.push(...T.pos(q, side*(T.barrier(q,side)+.25)),Math.atan2(T.tx[i],T.tz[i]));
      k.box(0,.01,0,.62,.68,1.93,d%4 ? orange : ivory);
      k.box(0,.68,0,.35,.095,1.88,d%4 ? orange : ivory);
      k.pop();
    }
  }
  // Las aberturas para ver las salidas también dejan que el sol toque las rampas.
  const sight=[];
  for(const {strip,s,side} of routes) {
    for(const i of [1,9,16,24,32,40]){
      const p=strip[i], inside=T.pos(s+p.d*.76, side*(T.barrier(s+p.d*.76,side)+1.2));
      const x=.68*p.x+.32*inside[0], z=.68*p.z+.32*inside[2];
      sight.push([x,z]); nat.clears.push([x,z,12,17]);
    }
  }
  nat.extraTrees = nat.extraTrees.filter(([x,z]) => !nearRoad(x,z,4) && !sight.some(([a,b])=>Math.hypot(x-a,z-b)<11));
  nat.ocupado = nearRoad;
}
