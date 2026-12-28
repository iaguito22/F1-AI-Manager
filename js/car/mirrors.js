// Dos recortes de una sola vista trasera. El asfalto se muestrea en las mismas
// coordenadas que la simulación. No se repiten ni las cascadas ni el postprocesado.
import { PRECARGA } from '../render/precarga.js';
import * as THREE from 'three';
import { driverUV } from './livery.js';

function ribbon(scene, T, night) {
  // Secciones consecutivas de arcén, líneas blancas, asfalto y barreras.
  const length = 48, strips = 11;
  const pos = new THREE.BufferAttribute(new Float32Array(length*strips*4*3),3);
  const rgb = new THREE.BufferAttribute(new Float32Array(pos.array.length),3);
  const geo = new THREE.BufferGeometry(), indices = [];
  const palette = [0x475243,0x899097,0x526940,0x949697,0xf5f2e9,0x61636a,0xf5f2e9,0x949697,0x526940,0x899097,0x475243];
  for(let i=0;i<length;i++){
    for(let j=0;j<strips;j++){
      const n=(i*strips+j)*4;
      const col = new THREE.Color(j===1||j===9 ? (i%6<3?0xb5bbbf:0x727882) : palette[j]);
      for(let k=0;k<4;k++) rgb.setXYZ(n+k,col.r,col.g,col.b);
      indices.push(n,n+1,n+2,n+1,n+3,n+2);
    }
  }
  pos.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position',pos);
  geo.setAttribute('color',rgb);
  geo.setIndex(indices);
  const mat = new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide});
  const m = new THREE.Mesh(geo,mat);
  m.frustumCulled=false;
  scene.add(m);
  const P=[0,0,0], row=new Float32Array((strips+1)*3);
  return (car,cloud)=>{
    mat.color.setScalar(night?0.57:1.75-cloud*0.88);
    // El origen del tramo queda anclado al circuito, incluidas las juntas de los guardarraíles.
    const start=Math.floor(car.s/3)*3+9;
    for(let i=0;i<=length;i++){
      const s=start-i*3;
      const pit=car.inPit, center=pit?T.pit.d:0, edge=pit?5.8:T.hwAt(s);
      for(const side of [-1,1]){
        const wall=pit?8.6:Math.max(edge+0.6,T.barrier(s,side));
        const point=(k,d,h)=>{
          T.pos(s,center+d*side,P);
          const j=(side>0?strips-k:k)*3;
          row[j]=P[0];row[j+1]=P[1]+h;row[j+2]=P[2];
        };
        point(0,wall+13,3.8);
        point(1,wall,pit?3:1.05);
        point(2,wall,0);
        point(3,edge+0.44,0);
        point(4,edge,0);
        point(5,edge-0.18,0);
      }
      for(let j=0;j<strips;j++){
        const a=(i*strips+j)*4;
        for(let k=0;k<2;k++){
          const q=(j+k)*3;
          if(i)pos.setXYZ(a-strips*4+k+2,row[q],row[q+1],row[q+2]);
          if(i<length)pos.setXYZ(a+k,row[q],row[q+1],row[q+2]);
        }
      }
    }
    pos.needsUpdate=true;
  };
}

// Las piezas rígidas del nivel lejano forman una sola malla por equipo.
// Se conservan las UV y el array de libreas que ya está en la GPU.
function silhouette(v) {
  const pos=[],col=[],uv=[],ix=[];
  const point=new THREE.Vector3(), normal=new THREE.Vector3();
  v.lo.updateWorldMatrix(true,true);
  const local=new THREE.Matrix4().copy(v.lo.matrixWorld).invert(), matrix=new THREE.Matrix4();
  v.lo.traverse(m=>{
    if(!m.isMesh||!m.geometry.attributes.finish)return;
    const g=m.geometry, a=g.attributes, start=pos.length/3, rubber=m===v.loWheels[0];
    matrix.multiplyMatrices(local,m.matrixWorld);
    for(let i=0;i<a.position.count;i++){
      point.fromBufferAttribute(a.position,i).applyMatrix4(matrix);
      normal.fromBufferAttribute(a.normal,i).transformDirection(matrix);
      const shade=0.64+Math.max(0,normal.y)*0.66;
      pos.push(point.x,point.y,point.z);
      uv.push(a.uv.getX(i),a.uv.getY(i));
      if(rubber)col.push(0.017,0.019,0.022);
      else col.push(a.color.getX(i)*shade,a.color.getY(i)*shade,a.color.getZ(i)*shade);
    }
    for(const n of g.index.array)ix.push(start+n);
  });
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(ix);
  return g;
}

function rivalMaterial(pool, v) {
  return new THREE.ShaderMaterial({
    side:THREE.DoubleSide, vertexColors:true,
    uniforms:{ atlasMap:{value:pool.liveries}, layer:{value:v.paintLayer}, slot:{value:v.signals.z} },
    vertexShader:`
      uniform float layer, slot;
      varying vec3 tex, tint;
      void main(){
        vec2 uvCar=uv;
        vec2 atlas=vec2(uv.x,1.0-uv.y)*vec2(2048.0,1024.0);
        ${driverUV}
        tex=vec3(uvCar.x,1.0-uvCar.y,layer);
        tint=color;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
      }`,
    fragmentShader:`
      uniform highp sampler2DArray atlasMap;
      varying vec3 tex, tint;
      void main(){
        gl_FragColor=vec4(texture(atlasMap,tex).rgb*tint,1.0);
      }`
  });
}

function mirrorGlass(texture){
  const vertices=[], tex=[], ix=[];
  for(const s of [-1,1]){
    for(let j=0;j<=1;j++)for(let i=0;i<=8;i++){
      const u=i/8, x=u-0.5, k=vertices.length/3;
      vertices.push(0.602*s-x*0.141,0.755+(j-0.5)*0.038,0.658+0.006*x*x);
      tex.push((s>0?1:0.61)-0.61*u,j);
      if(!j&&i<8)ix.push(k,k+1,k+9,k+1,k+10,k+9);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(tex,2));
  geo.setIndex(ix);
  const glass = new THREE.Mesh(geo,new THREE.MeshBasicMaterial({map:texture,color:0xe6efff,side:THREE.DoubleSide})); glass.material.defines={PANTALLA:''};
  glass.layers.set(1);
  glass.visible=false;
  return glass;
}

export function installMirrors(render, director, visuals, pool, quality) {
  const { renderer, sky }=render;
  const light=quality==='low';
  const target=new THREE.WebGLRenderTarget(light?256:480,light?44:80);
  const cam=new THREE.PerspectiveCamera(14,6,0.2,138);
  const scene=new THREE.Scene();
  scene.add(sky.dome.clone());
  const updateRoad=ribbon(scene,director.T,sky.profile.night);
  const glass=mirrorGlass(target.texture);
  PRECARGA.push(()=>[glass]);
  const shared=new Map();
  const cars=visuals.map(v=>{
    const key=v.levels[2].front.geometry;
    if(!shared.has(key))shared.set(key,silhouette(v));
    const obj=new THREE.Mesh(shared.get(key),rivalMaterial(pool,v));
    obj.matrixAutoUpdate=false;
    scene.add(obj);
    return obj;
  });
  let previous=null,last=0;
  render.onBefore.push((_,focus,cut)=>{
    const car=director.focus;
    const type=director.actualType||director.type;
    const use=focus&&car&&car.state!=='garage'&&!car.out&&(type==='cockpit'||type==='tcam');
    if(!use){
      if(previous){glass.removeFromParent();glass.visible=false;previous=null;}
      return;
    }
    const now=performance.now();
    if(car===previous&&!cut&&now-last<1000/(light?14:28))return;
    const view=visuals[car.i];
    if(previous!==car){view.body.add(glass);glass.visible=true;previous=car;}
    last=now;
    cam.position.set(0,0.8,0.56).applyMatrix4(view.root.matrixWorld);
    cam.quaternion.copy(view.root.quaternion);
    cam.rotateX(-0.042);
    updateRoad(car,sky.cloud);
    for(let i=0;i<cars.length;i++){
      const m=cars[i], root=visuals[i].root;
      m.visible=i!==car.i&&root.visible&&cam.position.distanceToSquared(root.position)<125*125;
      if(m.visible){m.matrix.copy(root.matrixWorld);m.matrixWorldNeedsUpdate=true;}
    }
    const prev=renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene,cam);
    } finally {renderer.setRenderTarget(prev);}
  });
}
