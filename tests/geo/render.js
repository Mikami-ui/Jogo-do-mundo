// Exercita os módulos do jogo sem rede, relógio, personagem ou câmera automática.
import * as T from 'three';
import { Terrain } from '/src/terrain.js';
import { World } from '/src/world.js';
import { Post } from '/src/post.js';
import { Trees } from '/src/trees.js';
import { getTextures } from '/src/textures.js';
import { Frame, tileSize, tileMinX, tileMaxY, myToLat, mxToLon, mulberry, sunPosition, sunDirLocal } from '/src/geo.js';

export async function run(name) {
  const r = new T.WebGLRenderer({logarithmicDepthBuffer:true, preserveDrawingBuffer:true});
  document.body.append(r.domElement);
  r.setSize(720,405);
  r.info.autoReset = false;
  const post = new Post(r);
  post.setSize(720,405,1);
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(52,720/405,1,name==='lagoon'?400000:50000);
  scene.background = new T.Color(0.49,0.72,1);
  const lagoon = name==='lagoon' ? new Uint8Array(await (await fetch('/lagoon')).arrayBuffer()) : null;
  const mountain = name==='sierra', woods = name==='tundra', cliff = name==='cliff';
  const roof = name==='roof', snow = name==='snow';
  const river = name==='river', cloud = name==='cloud'||roof||snow, water = name==='water';
  const z = roof ? 17 : lagoon ? 7 : mountain ? 14 : woods ? 16 : river ? 14 : 15;
  const lat = lagoon ? -30.751278 : woods ? 70.23 : mountain ? 37.45 : cliff ? 36.1 : -3.1;
  const lon = lagoon ? -52.03125 : woods ? -148.45 : mountain ? -119.14 : cliff ? -112.1 : -60;
  const dem = new Float32Array(await (await fetch('/dem')).arrayBuffer());
  const x = mountain ? 692*4 : Math.floor((lon+180)/360*2**z);
  const y = mountain ? 1587*4 : Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*2**(z-1));
  const size = tileSize(z), count = mountain ? 4 : 1;
  const midX=tileMinX(z,x)+size*count/2, midY=tileMaxY(z,y)-size*count/2;
  const f = new Frame(myToLat(midY),mxToLon(midX));
  const width=size*f.k;
  const C = roof ? {x:0,y:238,z:0} : lagoon ? {x:0,y:141000,z:0} : mountain ? {x: -1400,y:2910,z:1750} : cliff ? {x:0,y:263,z:210} :
    woods ? {x:0,y:127,z:72} : river ? {x:0,y:130,z:75} : {x:0,y:cloud?645:435,z:165};
  camera.position.set(0,C.y,0);
  camera.lookAt(...(lagoon ? [0,0,-1] : mountain ? [3700,2780,-1770] : [0,cliff?234:woods?100:cloud?110:river?100:0,-C.z]));
  const sun = sunPosition(Date.parse('2025-06-21T15:00Z')-lon*240000,lat,lon);
  const G = Object.fromEntries(Object.entries({
    uSunDir:sunDirLocal(sun.el,sun.az,new T.Vector3()),uSunI:20,uHaze:1,uAmbient:new T.Vector3(.2,.25,.35),
    uOvercast:0,uCamAlt:C.y,uCamLL:new T.Vector2(lat*Math.PI/180,lon*Math.PI/180),uMaxDist:300000,
    uDetail:getTextures().detail,uSnowLine:snow?450:mountain?2780:4200,uAutumn:0,uWinter:0,uMoon:new T.Vector3(),uTime:12,
    uFlat:+woods,uFlatD:new T.Vector2(1500,5000),uLights:null,uLightsBox:new T.Vector4(),uLightsOn:0,
    uWindS:3,uWet:0,uFrozen:0,uSeaCol:new T.Vector3(.035,.14,.27),uFreshCol:new T.Vector3(.06,.12,.075),
    uShadowOn:0,uShadowMatrix:new T.Matrix4(),uShadowTexel:0,uShadowMap:null
  }).map(([k,value])=>[k,{value}]));
  const terrain = new Terrain(r,scene,f,G), Tile = terrain.roots[0].constructor;
  terrain.setQuality('baixa');
  const rand = mulberry(537);
  function photo(parent) {
    const pixels=new Uint8ClampedArray(256*256*4);
    for(let j=0;j<256;j++) for(let i=0;i<256;i++) {
      const u=parent?i*2-256*(x%2):i, v=parent?j*2-256*(y%2):j;
      const noise=rand()*22-11;
      const band=Math.sin(u*.06+Math.sin(v*.09)*2)*11;
      const bank=108+23*Math.sin(v*.036);
      let color = cliff ? [118,96,75] : woods ? [55,87,43] : [54,82+band,45];
      if(roof && !parent && Math.abs(u-128)<4 && Math.abs(v-128)<4) color=[244,245,246];
      if(cloud && !roof && !parent && Math.hypot((u-118)*.7,v-105)+band*.5<33) color=[244,245,246];
      if(water && u>bank) color=u<180?[130,95,56]:[56,87,95];
      if(river && Math.abs(v-128)<3) color=[135,102,62];
      pixels.set([...color.map(c=>c+noise),255],4*(j*256+i));
    }
    if(lagoon) for(let i=0;i<65536;i++) pixels.set(lagoon.subarray(i*3,i*3+3),4*i);
    const tex=new T.DataTexture(new Uint8Array(pixels.buffer),256,256);
    tex.colorSpace=T.SRGBColorSpace;tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;
    tex.magFilter=T.LinearFilter;tex.needsUpdate=true;
    return {state:'ok',tex,pixels,refs:1};
  }
  const start=performance.now();
  const tiles=[];
  for(let j=0;j<count;j++) for(let i=0;i<count;i++) {
    const parent=new Tile(terrain,z-1,x>>1,y>>1,null);
    if(cloud) {
      parent.tex=photo(true);
      r.initTexture(parent.tex.tex);
      parent.tex.uploaded=true;
    }
    const tile=new Tile(terrain,z,x+i,y+j,parent), et=tile.elevTile();
    tile.tex=mountain?{state:'fail'}:photo(false);
    const data=mountain?dem:new Float32Array(65536), sea=new Uint8Array(65536);
    if(!mountain) for(let l=0;l<65536;l++) {
      const u=((l%256)+.5)*et.s-(x%et.s)*256, v=((l>>8)+.5)*et.s-(y%et.s)*256;
      data[l]=cliff?240-185*Math.tanh((v-128)*.13):cloud?110:100;
      if(water) {
        const dist=u-108-23*Math.sin(v*.036);
        data[l]=Math.max(0,-dist*.38);
        if(dist>0) sea[l]=u<180?3:1;
      }
    }
    if(lagoon) {
      sea.set(lagoon.subarray(65536*3));
      for(let i=0;i<65536;i++) data[i]=sea[i]?0:4;
    }
    terrain.elev.map.set(terrain.elev.key(et.z,et.x,et.y),{state:'ok',data,sea:water||lagoon?sea:null,...et});
    tile.build(data,et); tiles.push(tile);
    tile.photoTransition?.(100);tile.photoTransition?.(500);
    tile.mesh.visible=true;
    const U=tile.mesh.material.uniforms;
    U.uTileRel.value.set(f.mercToLocalX(tile.minX)-C.x,f.mercToLocalZ(tile.maxY)-C.z);
    U.uTileSize.value=width;
    U.uDetOff.value.set((tile.minX*f.k)%64,(-tile.maxY*f.k)%64);
  }
  const buildMs=performance.now()-start;
  let trees=0,hw=0;
  if(woods) {
    const tr=terrain.trees=new Trees(r,scene,f,G);
    tr.setQuality('baixa',false);
    terrain.treeClass=()=>1;
    while(!tiles[0].treesDone) terrain.treeStep(tiles[0],performance.now());
    tr.update(C,0);trees=tiles[0].treeSet?.n||0;
    scene.add(new T.AmbientLight(0xffffff,1.5));
  }
  if(river) {
    World.prototype.init=()=>{};
    const world=new World(scene,f,terrain,G,camera);
    terrain.elevReady=()=>true;
    terrain.elev.map.set(terrain.elev.key(13,x>>1,y>>1),{state:'ok',data:new Float32Array(65536).fill(100),z:13,x:x>>1,y:y>>1});
    const c={x,y,z,amx:tileMinX(z,x),amy:tileMaxY(z,y),meshes:[],key:'river',layers:{
      waterway:{extent:4096,features:[{props:{class:'river',width:'34 m'},geom:[[[0,2048],[4096,2048]]]}]}}};
    if(!world.build(c)) throw Error('world.build');
    for(const m of c.meshes) m.position.set(-width/2-C.x,0,-width/2-C.z);
    hw=c.wsegs[0][4];
  }
  const draw=()=>{
    r.info.reset();post.render(scene,camera);
    const gl=r.getContext();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
    if(gl.getError()) throw Error('GL');
  };
  draw();draw();
  const times=[];
  for(let i=0;i<12;i++){const t=performance.now();draw();times.push(performance.now()-t);}
  times.sort((a,b)=>a-b);
  const conditions={};
  if(water) {
    const gl=r.getContext(), pixels=new Uint8Array(64*64*4);
    for(const [period,hour,cloud,haze,alt] of [
      ['sol',12,0,1,435],['nublado',12,1,1,120],['chuva',14,1,3,60],
      ['entardecer',18,.25,1,80],['noite',0,0,1,15],['amanhecer',6,.1,1,30]
    ]) {
      const pos=sunPosition(Date.parse('2025-06-21T00:00Z')+hour*3600000-lon*240000,lat,lon);
      sunDirLocal(pos.el,pos.az,G.uSunDir.value);
      G.uOvercast.value=cloud;G.uHaze.value=haze;G.uWet.value=+(period==='chuva');
      camera.position.y=G.uCamAlt.value=alt;
      camera.lookAt(0,0,-C.z);
      draw();
      gl.readPixels(328,170,64,64,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      let hash=2166136261;
      for(const byte of pixels) hash=Math.imul(hash^byte,16777619);
      conditions[period]=hash>>>0;
    }
    if(new Set(Object.values(conditions)).size!==6) throw Error('Captura repetida');
    sunDirLocal(sun.el,sun.az,G.uSunDir.value);
    G.uOvercast.value=G.uWet.value=0;G.uHaze.value=1;
    camera.position.y=G.uCamAlt.value=C.y;
    camera.lookAt(0,0,-C.z);
    draw();
  }
  return {conditions,lat:f.lat0,lon:f.lon0,trees,hw,peak:Math.max(...tiles.map(t=>t.maxH)),buildMs,
    times,frameMs:(times[5]+times[6])/2,heap:performance.memory.usedJSHeapSize, ...r.info.memory,
    calls:r.info.render.calls,triangles:r.info.render.triangles};
}
