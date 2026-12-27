// Ejes del monoplaza en metros: +z delante, +x izquierda, +y arriba. El origen está en el suelo.
import * as THREE from 'three';
import { DRIVERS } from './teams.js';
import { group, mesh, box, Batch } from './car/kit.js';
import { clamp } from './car/surface.js';
import { design } from './car/designs.js';
import { bodywork } from './car/body.js';
import { wings } from './car/wings.js';
import { paint, microstructure } from './car/materials.js';
import { service, nextCompound } from './car/service.js';
import { cockpit } from './car/cockpit.js';
import { getSharedMats, makeWheels, updateWheels } from './car/wheels.js';
import { tread } from './car/rubber.js';

const wingCache=new Map();
let lampGeo;
export function buildCar(team,drv,quality='high') {
  const d=design(team), slot=Number(DRIVERS.find(p=>p.team===team.id)?.code!==drv.code);
  const root=new THREE.Group(), body=group(root), lod=group(body), hi=group(lod), lo=group(lod);
  const dirt={value:0}, near=paint(d,dirt,quality!=='low'), far=paint(d,dirt,false);
  const levels=[0,1,2].map(n=>{
    const parent=group(n===2?lo:hi), mat=n?far:near;
    const k=team.id+n;
    if(!wingCache.has(k)) wingCache.set(k,wings(d,n));
    const a=wingCache.get(k);
    mesh(parent,bodywork(d,slot,n),mat);
    const front=mesh(parent,a.front,mat), rear=mesh(parent,a.rear,mat);
    const flap=mesh(rear,a.flap,mat);
    flap.position.set(0,0.985,-2.548);
    return {parent,front,rear,flap};
  });
  if(!lampGeo){
    const lamp=new Batch();
    for(let i=0;i<5;i++) for(let j=0;j<3;j++) lamp.add(box(0.019,0.016,0.009).translate((j-1)*0.024,0.3+(i-2)*0.023,-2.497));
    lampGeo=lamp.bake();
  }
  const rain=mesh(hi,lampGeo,new THREE.MeshStandardMaterial({color:0x680007,emissive:0xff2109,emissiveIntensity:0}),false);
  const pilot=cockpit(hi,lo,d,drv,near);
  const V={
    root,body,hi,lo,lod,levels,rain,pilot,dirt,level:0,detailed:true,mid:false,opening:0,
    ...makeWheels(hi,lo,d,near),
    // La portada usa la misma construcción, sin bucle de simulación.
    setCompound(c,fast=false) {
      this.loWheels[0].material=getSharedMats().lowTyre[c];
      for(const wheel of this.wheels) wheel.tyre.material=wheel.tyreIn.material=(fast?getSharedMats().tyreFast:getSharedMats().tyre)[c];
    },
    update(car,opts){
      const {time,dt,steer,camera,studio}=opts;
      const eff=(opts.distance??0)*(quality==='low'?1.7:1);
      const n=opts.lod??(eff>(this.level===2?69:86)?2:eff>(this.level?16:21)?1:0);
      this.level=n; this.detailed=n!==2; this.mid=n===1;
      hi.visible=n!==2;lo.visible=n===2;
      for(let j=0;j<3;j++)levels[j].parent.visible=j===n;
      const pit=car.inPit&&car.pitPhase==='stop';
      const {p:progress,lift}=pit?service(car):{p:0,lift:0};
      const parked=car.state==='garage'||car.out;
      body.position.y=lift+(parked?0:clamp((car.rideHeight??0.065)-0.065,-0.05,0.02));
      body.rotation.set(parked?0:car.pitch??0,0,parked?0:-(car.roll??0));
      const wear=car.tyre?.wear??0;
      dirt.value=opts.dirt??clamp(0.046*Math.max(0,car.lap||0)+0.45*wear+(car.w?.[0]?.dirt??0)*0.48);
      const {front,rear,flap}=levels[n], fw=car.parts?.fw??0, rw=car.parts?.rw??0;
      const pressure=clamp(car.v/90)**2;
      front.visible=fw<0.92;
      front.position.y=-0.011*pressure;
      front.rotation.z=fw>0.15?fw*(0.047+0.009*Math.sin(time*29)):0;
      rear.rotation.z=rw>0.24?rw*(0.121+0.023*Math.sin(time*26)):0;
      rear.position.y=-0.013*pressure;
      flap.visible=rw<0.81;
      this.opening+=((car.drs?1:0)-this.opening)*(studio?1:1-Math.exp(-dt*15));
      flap.rotation.x=0.78-this.opening*0.68;
      rain.material.emissiveIntensity=(car.inPit||opts.vsc||car.v<15)&&Math.floor(time*4)%2===0?4:opts.wet>0.15?3:0.03;
      pilot.head.visible=camera!=='cockpit';
      pilot.head.rotation.set(0.095*(car.brake??0),clamp(steer*1.38,-0.49,0.49),clamp(steer*0.46,-0.13,0.13));
      pilot.column.visible=n===0;
      if(!n)pilot.turn(car,clamp(-steer*3,-2.3,2.3),time,studio,camera==='cockpit'||studio||(opts.distance??99)<8);
      updateWheels(this,car,opts,n,progress,pit?nextCompound(car):null);
    }
  };
  V.update({v:0,tyre:{c:'M'}},{time:0,dt:0,steer:0,lod:0});
  return V;
}

// Pool GPU instanciado para los 22 monoplazas: agrupa todas las piezas con geometría y material compartidos
// (o materiales lisos del mismo roughness/metalness mediante instanceColor) en ~25 InstancedMesh en vez de ~700 mallas.
export function createCarPool(scene, visuals, layer = 1) {
  const S = getSharedMats();
  const plainKey = (m) => {
    if (m.isMeshStandardMaterial && !m.map && !m.normalMap && !m.roughnessMap && !m.metalnessMap && !m.emissiveMap && m.emissive.getHex() === 0 && !m.transparent) {
      return `P|${Math.round(m.roughness * 20)}|${Math.round(m.metalness * 20)}|${m.side}|${Math.round(m.envMapIntensity * 10)}`;
    }
    return null;
  };
  // Empaquetado en DataArrayTexture (WebGL2 sampler2DArray) para materiales texturizados por coche/equipo
  // (cascos 512×256, tapacubos 512²): 100% misma nitidez, sin sangrado de mipmaps, -120 draw calls
  const arrayKey = (m) => {
    const tx = m.map;
    if (!tx || !tx.image || !(tx.image instanceof HTMLCanvasElement)) return null;
    if (m.normalMap || m.roughnessMap || m.metalnessMap || m.emissiveMap || m.alphaMap) return null;
    const tp = m.isMeshPhysicalMaterial ? 'Ph' : m.isMeshStandardMaterial ? 'St' : m.isMeshBasicMaterial ? 'Ba' : null;
    if (!tp) return null;
    const w = tx.image.width, h = tx.image.height;
    const cc = m.isMeshPhysicalMaterial ? `|${Math.round(m.clearcoat * 10)}|${Math.round(m.clearcoatRoughness * 20)}` : '';
    const r = m.roughness != null ? Math.round(m.roughness * 20) : 0;
    const me = m.metalness != null ? Math.round(m.metalness * 20) : 0;
    const env = m.envMapIntensity != null ? Math.round(m.envMapIntensity * 10) : 0;
    return `A|${tp}|${w}x${h}|${r}|${me}|${m.side}|${env}|${m.transparent ? 1 : 0}|${m.depthWrite ? 1 : 0}${cc}`;
  };
  const arrGroups = new Map();   // arrayKey -> { baseMat, w, h, texList: [], texIdx: Map, mat: null }
  const paintGroups = new Map(); // 'near'|'far' -> { close, baseMat, w, h, texList: [], texIdx: Map, mat: null }
  const plainMats = new Map();
  const buckets = new Map();   // key -> { geo, mat, castShadow, receiveShadow, colored, arrKey, paintKey, entries: [] }
  const dynTyreEntries = [];   // flancos (side/sideIn) que cambian de compuesto/velocidad dinámicamente
  const dynLoWheelEntries = []; // ruedas lo que cambian de compuesto
  const dynTreadEntries = [];  // bandas de rodadura (88) con deformación/desgaste por instancia
  const dynDiscEntries = [];   // discos de freno (88) con incandescencia por instancia

  const isVisChain = (m, root) => {
    for (let o = m; o && o !== root; o = o.parent) if (!o.visible) return false;
    return root.visible;
  };

  for (let ci = 0; ci < visuals.length; ci++) {
    const V = visuals[ci], root = V.root;
    const tyreSet = new Set(V.wheels.flatMap((w) => [w.tyre, w.tyreIn]));
    const loWheelSet = new Set(V.loWheels);
    root.traverse((m) => {
      if (!m.isMesh || Array.isArray(m.material) || m === V.rain || m.material.userData.individual) return;
      if (tyreSet.has(m)) {
        dynTyreEntries.push({ m, root, geo: m.geometry });
        m.layers.set(31);
        return;
      }
      if (loWheelSet.has(m)) {
        dynLoWheelEntries.push({ m, root, geo: m.geometry });
        m.layers.set(31);
        return;
      }
      if (m.material.userData.carTread) {
        dynTreadEntries.push({ m, root, geo: m.geometry, state: m.material.userData.carTread });
        m.layers.set(31);
        return;
      }
      if (m.material.userData.carDisc) {
        dynDiscEntries.push({ m, root, geo: m.geometry });
        m.layers.set(31);
        return;
      }
      const cp = m.material.userData.carPaint;
      if (cp) {
        const pk = cp.close ? 'near' : 'far';
        let pg = paintGroups.get(pk);
        if (!pg) paintGroups.set(pk, pg = { close: cp.close, baseMat: m.material, w: m.material.map.image.width, h: m.material.map.image.height, texList: [], texIdx: new Map(), mat: null });
        const tx = m.material.map;
        let layerIdx = pg.texIdx.get(tx.uuid);
        if (layerIdx === undefined) {
          layerIdx = pg.texList.length;
          pg.texIdx.set(tx.uuid, layerIdx);
          pg.texList.push(tx);
        }
        const key = `${m.geometry.uuid}|CP_${pk}|${m.castShadow ? 1 : 0}|${m.receiveShadow ? 1 : 0}`;
        let b = buckets.get(key);
        if (!b) buckets.set(key, b = { geo: m.geometry, mat: m.material, castShadow: m.castShadow, receiveShadow: m.receiveShadow, colored: false, arrKey: null, paintKey: pk, entries: [] });
        b.entries.push({ m, root, color: null, layer: layerIdx, dirt: cp.dirt });
        return;
      }
      const pk = plainKey(m.material);
      const ak = pk ? null : arrayKey(m.material);
      let mat = m.material, colored = false, mk = m.material.uuid, layerIdx = -1;
      if (pk) {
        colored = true;
        mk = pk;
        mat = plainMats.get(pk);
        if (!mat) {
          mat = m.material.clone();
          mat.color.setHex(0xffffff);
          plainMats.set(pk, mat);
        }
      } else if (ak) {
        mk = ak;
        let ag = arrGroups.get(ak);
        if (!ag) arrGroups.set(ak, ag = { baseMat: m.material, w: m.material.map.image.width, h: m.material.map.image.height, texList: [], texIdx: new Map(), mat: null });
        const tx = m.material.map;
        layerIdx = ag.texIdx.get(tx.uuid);
        if (layerIdx === undefined) {
          layerIdx = ag.texList.length;
          ag.texIdx.set(tx.uuid, layerIdx);
          ag.texList.push(tx);
        }
      }
      const key = `${m.geometry.uuid}|${mk}|${m.castShadow ? 1 : 0}|${m.receiveShadow ? 1 : 0}`;
      let b = buckets.get(key);
      if (!b) buckets.set(key, b = { geo: m.geometry, mat, castShadow: m.castShadow, receiveShadow: m.receiveShadow, colored, arrKey: ak, paintKey: null, entries: [] });
      b.entries.push({ m, root, color: colored ? m.material.color.clone() : null, layer: layerIdx });
    });
  }

  // Construye un DataArrayTexture compartido para las 11 libreas de equipo (near + far comparten el mismo array)
  let sharedPaintArr = null;
  for (const [pk, pg] of paintGroups.entries()) {
    if (pg.texList.length < 1) continue;
    if (!sharedPaintArr) {
      const { w, h, texList } = pg, depth = texList.length, stride = w * h * 4;
      const data = new Uint8Array(stride * depth);
      for (let i = 0; i < depth; i++) {
        const cv = texList[i].image;
        data.set(cv.getContext('2d').getImageData(0, 0, w, h).data, i * stride);
      }
      sharedPaintArr = new THREE.DataArrayTexture(data, w, h, depth);
      sharedPaintArr.colorSpace = texList[0].colorSpace || THREE.SRGBColorSpace;
      sharedPaintArr.format = THREE.RGBAFormat;
      sharedPaintArr.type = THREE.UnsignedByteType;
      sharedPaintArr.generateMipmaps = true;
      sharedPaintArr.minFilter = THREE.LinearMipmapLinearFilter;
      sharedPaintArr.magFilter = THREE.LinearFilter;
      sharedPaintArr.wrapS = sharedPaintArr.wrapT = THREE.ClampToEdgeWrapping;
      sharedPaintArr.anisotropy = texList[0].anisotropy || 8;
      sharedPaintArr.needsUpdate = true;
    }
    const close = pg.close;
    const params = { side: THREE.DoubleSide, vertexColors: true, roughness: 0.34, metalness: 0.24 };
    const mat = close ? new THREE.MeshPhysicalMaterial({ ...params, clearcoat: 0.84, clearcoatRoughness: 0.16 }) : new THREE.MeshStandardMaterial(params);
    mat.customProgramCacheKey = () => 'monoplaza-inst-' + close;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.tArr = { value: sharedPaintArr };
      sh.uniforms.uFibre = { value: microstructure() };
      sh.vertexShader = 'attribute vec4 finish; attribute float aLayer, aDirt; varying vec4 vFinish; varying vec3 vPoint; varying float vLayer, vDirt; varying vec2 vArrUv;\n' + sh.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n vFinish = finish; vPoint = position; vLayer = aLayer; vDirt = aDirt; vArrUv = uv;');
      sh.fragmentShader = 'uniform sampler2DArray tArr; uniform sampler2D uFibre; varying vec4 vFinish; varying vec3 vPoint; varying float vLayer, vDirt; varying vec2 vArrUv;\n' +
        sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor *= texture( tArr, vec3( vArrUv.x, 1.0 - vArrUv.y, vLayer ) );')
        .replace('#include <color_fragment>', `
        #include <color_fragment>
        vec2 coord = vec2(vPoint.x + vPoint.z*0.68, vPoint.y + vPoint.z*0.81 - vPoint.x*0.37);
        float grime = 0.0, grain = 0.0;
        ${close ? `
        vec2 fibre = texture2D(uFibre, coord*4.4).rg - 0.5;
        float dust = texture2D(uFibre,coord*0.91).b;
        grime = vDirt * (0.29 + 0.71 * (1.0-smoothstep(0.08,0.65,vPoint.y))) * min(1.0, 0.17 + dust*2.7);
        grain = fibre.g*0.09 + fibre.x*vFinish.a*0.38;
        diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 + grain*1.95),vec3(0.038,0.03,0.024),grime);
        ` : ''}`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vFinish.r + grime*0.48 - grain*0.45,0.09,1.0);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.g*(1.0-grime);')
        .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoat *= vFinish.b * (1.0-grime);
        #endif`);
    };
    pg.mat = mat;
  }

  // Construye un DataArrayTexture por cada grupo texturizado que tenga al menos 2 capas
  for (const [ak, ag] of arrGroups.entries()) {
    if (ag.texList.length < 2) continue;
    const { w, h, texList } = ag, depth = texList.length, stride = w * h * 4;
    const data = new Uint8Array(stride * depth);
    for (let i = 0; i < depth; i++) {
      const cv = texList[i].image;
      data.set(cv.getContext('2d').getImageData(0, 0, w, h).data, i * stride);
    }
    const arr = new THREE.DataArrayTexture(data, w, h, depth);
    arr.colorSpace = texList[0].colorSpace || THREE.SRGBColorSpace;
    arr.format = THREE.RGBAFormat;
    arr.type = THREE.UnsignedByteType;
    arr.generateMipmaps = true;
    arr.minFilter = THREE.LinearMipmapLinearFilter;
    arr.magFilter = THREE.LinearFilter;
    arr.wrapS = arr.wrapT = THREE.ClampToEdgeWrapping;
    arr.anisotropy = texList[0].anisotropy || 4;
    arr.needsUpdate = true;

    const mat = ag.baseMat.clone();
    mat.map = null;
    const cacheTag = 'car-arr-' + (mat.isMeshPhysicalMaterial ? 'phys' : mat.isMeshBasicMaterial ? 'basic' : 'std');
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.tArr = { value: arr };
      sh.vertexShader = 'attribute float aLayer; varying float vLayer; varying vec2 vArrUv;\n' + sh.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLayer = aLayer; vArrUv = uv;');
      sh.fragmentShader = 'uniform sampler2DArray tArr; varying float vLayer; varying vec2 vArrUv;\n' + sh.fragmentShader
        .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor *= texture( tArr, vec3( vArrUv.x, 1.0 - vArrUv.y, vLayer ) );');
    };
    mat.customProgramCacheKey = () => cacheTag;
    ag.mat = mat;
  }

  const staticPools = [];
  for (const b of buckets.values()) {
    if (b.entries.length < 2) continue;
    let mat = b.mat, geo = b.geo, aLayer = null, aDirt = null;
    if (b.paintKey) {
      const pg = paintGroups.get(b.paintKey);
      if (!pg?.mat) continue;
      mat = pg.mat;
      geo = new THREE.BufferGeometry();
      for (const k in b.geo.attributes) geo.setAttribute(k, b.geo.attributes[k]);
      if (b.geo.index) geo.setIndex(b.geo.index);
      aLayer = new THREE.InstancedBufferAttribute(new Float32Array(b.entries.length), 1);
      aDirt = new THREE.InstancedBufferAttribute(new Float32Array(b.entries.length), 1);
      aLayer.setUsage(THREE.DynamicDrawUsage);
      aDirt.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aLayer', aLayer);
      geo.setAttribute('aDirt', aDirt);
    } else if (b.arrKey) {
      const ag = arrGroups.get(b.arrKey);
      if (!ag?.mat) continue;
      mat = ag.mat;
      geo = new THREE.BufferGeometry();
      for (const k in b.geo.attributes) geo.setAttribute(k, b.geo.attributes[k]);
      if (b.geo.index) geo.setIndex(b.geo.index);
      aLayer = new THREE.InstancedBufferAttribute(new Float32Array(b.entries.length), 1);
      aLayer.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aLayer', aLayer);
    }
    const im = new THREE.InstancedMesh(geo, mat, b.entries.length);
    im.castShadow = b.castShadow;
    im.receiveShadow = b.receiveShadow;
    im.frustumCulled = false;
    im.layers.set(layer);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (b.colored) {
      for (let i = 0; i < b.entries.length; i++) im.setColorAt(i, b.entries[i].color);
      im.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    im.count = 0;
    im.visible = false;
    im.userData.dynamic = true;
    scene.add(im);
    for (const e of b.entries) e.m.layers.set(31);   // oculta la malla original al render sin tocar .visible
    staticPools.push({ im, colored: b.colored, aLayer, aDirt, entries: b.entries });
  }

  // Pool de 88 bandas de rodadura (2 geometrías: delante/detrás × 3 dibujos dry/I/W) con aContact por instancia
  const treadPools = new Map();
  if (dynTreadEntries.length) {
    const treadGeos = new Map();
    for (const e of dynTreadEntries) if (!treadGeos.has(e.geo.uuid)) treadGeos.set(e.geo.uuid, { geo: e.geo, cnt: 0 });
    for (const e of dynTreadEntries) treadGeos.get(e.geo.uuid).cnt++;
    const wornTex = tread('dry', true);
    const treadMats = new Map();
    for (const kind of ['dry', 'I', 'W']) {
      const map = tread(kind, false);
      const tm = new THREE.MeshStandardMaterial({ map, roughness: kind === 'dry' ? 0.75 : 0.48 });
      tm.customProgramCacheKey = () => 'car-tread-inst';
      tm.onBeforeCompile = (sh) => {
        sh.uniforms.worn = { value: wornTex };
        sh.vertexShader = 'attribute vec4 aContact; varying vec4 vContact;\n' + sh.vertexShader.replace('#include <begin_vertex>', `
          #include <begin_vertex>
          vContact = aContact;
          vec2 down = vec2(-cos(aContact.x),sin(aContact.x));
          float dy = dot(position.yz,down);
          transformed.yz -= down * max(0.0,dy-aContact.y);
          transformed.x *= 1.0 + smoothstep(0.24,0.35,dy)*(0.36-aContact.y)*3.2;
        `);
        sh.fragmentShader = 'varying vec4 vContact; uniform sampler2D worn;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
          #include <map_fragment>
          vec3 wear = texture2D(worn,vMapUv).rgb;
          diffuseColor.rgb = mix(diffuseColor.rgb,wear,vContact.z) + vContact.w*vec3(0.058,0.035,0.012);
        `);
      };
      treadMats.set(map.uuid, tm);
    }
    for (const [gu, { geo, cnt }] of treadGeos) {
      for (const [mu, tm] of treadMats) {
        const g = new THREE.BufferGeometry();
        for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
        if (geo.index) g.setIndex(geo.index);
        const aContact = new THREE.InstancedBufferAttribute(new Float32Array(cnt * 4), 4);
        aContact.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute('aContact', aContact);
        const im = new THREE.InstancedMesh(g, tm, cnt);
        im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
        im.layers.set(layer); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        im.count = 0; im.visible = false; im.userData.dynamic = true;
        scene.add(im);
        treadPools.set(gu + '|' + mu, { im, aContact, n: 0 });
      }
    }
  }

  // Pool de 88 discos de freno en 1 InstancedMesh con aHeat por instancia
  let discPool = null;
  if (dynDiscEntries.length) {
    const geo = dynDiscEntries[0].geo, g = new THREE.BufferGeometry();
    for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    if (geo.index) g.setIndex(geo.index);
    const aHeat = new THREE.InstancedBufferAttribute(new Float32Array(dynDiscEntries.length), 1);
    aHeat.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aHeat', aHeat);
    const dm = new THREE.MeshStandardMaterial({ color: 0x504542, metalness: 0.61, roughness: 0.53, emissive: 0xff3605, emissiveIntensity: 1 });
    dm.customProgramCacheKey = () => 'car-disc-inst';
    dm.onBeforeCompile = (sh) => {
      sh.vertexShader = 'attribute float aHeat; varying float vHeat;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeat = aHeat;');
      sh.fragmentShader = 'varying float vHeat;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vHeat;');
    };
    const im = new THREE.InstancedMesh(g, dm, dynDiscEntries.length);
    im.castShadow = false; im.receiveShadow = true; im.frustumCulled = false;
    im.layers.set(layer); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.count = 0; im.visible = false; im.userData.dynamic = true;
    scene.add(im);
    discPool = { im, aHeat };
  }

  // Pools dinámicos por compuesto para los 176 flancos de rueda (side + sideIn) y las 22 ruedas lo
  const tyrePools = new Map();
  if (dynTyreEntries.length) {
    const geo = dynTyreEntries[0].geo;
    for (const c of 'SMHIW') {
      for (const mat of [S.tyre[c], S.tyreFast[c]]) {
        const im = new THREE.InstancedMesh(geo, mat, dynTyreEntries.length);
        im.castShadow = false; im.receiveShadow = true; im.frustumCulled = false;
        im.layers.set(layer); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        im.count = 0; im.visible = false; im.userData.dynamic = true;
        scene.add(im);
        tyrePools.set(mat, { im, n: 0 });
      }
    }
  }
  const loWheelPools = new Map();
  if (dynLoWheelEntries.length) {
    const geo = dynLoWheelEntries[0].geo;
    for (const c of 'SMHIW') {
      const mat = S.lowTyre[c];
      const im = new THREE.InstancedMesh(geo, mat, dynLoWheelEntries.length);
      im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
      im.layers.set(layer); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.count = 0; im.visible = false; im.userData.dynamic = true;
      scene.add(im);
      loWheelPools.set(mat, { im, n: 0 });
    }
  }

  return {
    update() {
      for (let i = 0; i < visuals.length; i++) visuals[i].root.updateMatrixWorld();
      for (let p = 0; p < staticPools.length; p++) {
        const pool = staticPools[p], im = pool.im, entries = pool.entries, colored = pool.colored, aLayer = pool.aLayer, aDirt = pool.aDirt;
        let n = 0;
        for (let i = 0; i < entries.length; i++) {
          const e = entries[i];
          if (!isVisChain(e.m, e.root)) continue;
          im.setMatrixAt(n, e.m.matrixWorld);
          if (colored) im.setColorAt(n, e.color);
          if (aLayer) aLayer.setX(n, e.layer);
          if (aDirt) aDirt.setX(n, e.dirt.value);
          n++;
        }
        im.count = n;
        im.visible = n > 0;
        if (n > 0) {
          im.instanceMatrix.needsUpdate = true;
          if (colored) im.instanceColor.needsUpdate = true;
          if (aLayer) aLayer.needsUpdate = true;
          if (aDirt) aDirt.needsUpdate = true;
        }
      }
      if (dynTreadEntries.length) {
        for (const tp of treadPools.values()) tp.n = 0;
        for (let i = 0; i < dynTreadEntries.length; i++) {
          const e = dynTreadEntries[i];
          if (!isVisChain(e.m, e.root)) continue;
          const tp = treadPools.get(e.geo.uuid + '|' + e.m.material.map.uuid);
          if (tp) {
            const st = e.state.value;
            tp.im.setMatrixAt(tp.n, e.m.matrixWorld);
            tp.aContact.setXYZW(tp.n, st.x, st.y, st.z, st.w);
            tp.n++;
          }
        }
        for (const tp of treadPools.values()) {
          tp.im.count = tp.n;
          tp.im.visible = tp.n > 0;
          if (tp.n > 0) { tp.im.instanceMatrix.needsUpdate = true; tp.aContact.needsUpdate = true; }
        }
      }
      if (discPool) {
        let n = 0;
        for (let i = 0; i < dynDiscEntries.length; i++) {
          const e = dynDiscEntries[i];
          if (!isVisChain(e.m, e.root)) continue;
          discPool.im.setMatrixAt(n, e.m.matrixWorld);
          discPool.aHeat.setX(n, e.m.material.emissiveIntensity);
          n++;
        }
        discPool.im.count = n;
        discPool.im.visible = n > 0;
        if (n > 0) { discPool.im.instanceMatrix.needsUpdate = true; discPool.aHeat.needsUpdate = true; }
      }
      if (dynTyreEntries.length) {
        for (const tp of tyrePools.values()) tp.n = 0;
        for (let i = 0; i < dynTyreEntries.length; i++) {
          const e = dynTyreEntries[i];
          if (!isVisChain(e.m, e.root)) continue;
          const tp = tyrePools.get(e.m.material);
          if (tp) tp.im.setMatrixAt(tp.n++, e.m.matrixWorld);
        }
        for (const tp of tyrePools.values()) {
          tp.im.count = tp.n;
          tp.im.visible = tp.n > 0;
          if (tp.n > 0) tp.im.instanceMatrix.needsUpdate = true;
        }
      }
      if (dynLoWheelEntries.length) {
        for (const lp of loWheelPools.values()) lp.n = 0;
        for (let i = 0; i < dynLoWheelEntries.length; i++) {
          const e = dynLoWheelEntries[i];
          if (!isVisChain(e.m, e.root)) continue;
          const lp = loWheelPools.get(e.m.material);
          if (lp) lp.im.setMatrixAt(lp.n++, e.m.matrixWorld);
        }
        for (const lp of loWheelPools.values()) {
          lp.im.count = lp.n;
          lp.im.visible = lp.n > 0;
          if (lp.n > 0) lp.im.instanceMatrix.needsUpdate = true;
        }
      }
    },
  };
}

export const CAM_MOUNTS = {
  cockpit: { pos: [0, 0.81, 0.117], look: [0, 0.25, 6] },
  tcam: { pos: [0, 1.365, -0.39], look: [0, 0.09, 8] },
  nose: { pos: [0.0, 0.50, 2.65], look: [0, 0.40, 10] },
  rear: { pos: [0.0, 1.245, -0.68], look: [0, 0.60, -8] },
};
