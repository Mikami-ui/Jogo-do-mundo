import * as T from 'three';
import {Terrain} from '/src/terrain.js';
import {Trees} from '/src/trees.js';
import {Physics} from '/src/collision.js';
import {pavement} from '/src/roads.js';
import {World} from '/src/world.js';
import {Player} from '/src/player.js';
import {Frame,tileSize,sunPosition,sunDirLocal} from '/src/geo.js';
import {getTextures} from '/src/textures.js';
import {sweep,vehicles} from './sweep.mjs';
const r=new T.WebGLRenderer({logarithmicDepthBuffer:true,preserveDrawingBuffer:true,antialias:true});
r.setSize(720,405);document.body.append(r.domElement);
World.prototype.init=()=>{};
export function run(name){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(52,720/405,.1,2000);
  const lat=name==="seca"?24:name==="umida"?-29.991:-22.958,lon=name==="seca"?18:name==="umida"?-51.151:-43.178,f=new Frame(lat,lon),size=tileSize(14),extent=size*f.k,h=extent/2;
  const C={x:0,y:15,z:23},snow=false,mountain=false,woods=false;
  const shift=name==='limite'?3.5-h:name==='dono'?3.5+h:0;
  const hill=name==='ladeira'||name==='cotovelo',bridge=['viaduto','vaoInclinado','vaoRestrito'].includes(name);
  if(bridge) Object.assign(C,{x:6,y:3,z:19});
  if(name==='ponte') Object.assign(C,{x:32,y:23,z:42});
  if(name==='beco') Object.assign(C,{x:0,y:11,z:16});
  if(['lago','ilha','rio','poligono','umida','seca','canal'].includes(name)) Object.assign(C,{x:0,y:100,z:38});
  camera.position.set(0,C.y,0);camera.lookAt(-C.x,bridge?2.6:0,-C.z);
  scene.background=new T.Color(0xc4def3);
  const light=new T.DirectionalLight(0xfff5d5,2);light.position.set(-8,12,7);
  scene.add(new T.AmbientLight(0xffffff,1.6),light);
  const sun = sunPosition(Date.parse('2025-06-21T15:00Z')-lon*240000,lat,lon);
  const G = Object.fromEntries(Object.entries({
    uSunDir:sunDirLocal(sun.el,sun.az,new T.Vector3()),uSunI:20,uHaze:1,uAmbient:new T.Vector3(.2,.25,.35),
    uOvercast:0,uCamAlt:C.y,uCamLL:new T.Vector2(lat*Math.PI/180,lon*Math.PI/180),uMaxDist:300000,
    uDetail:getTextures().detail,uSnowLine:snow?450:mountain?2780:4200,uAutumn:0,uWinter:0,uMoon:new T.Vector3(),uTime:12,
    uFlat:+woods,uFlatD:new T.Vector2(1500,5000),uLights:null,uLightsBox:new T.Vector4(),uLightsOn:0,
    uWindS:3,uWet:0,uFrozen:0,uSeaCol:new T.Vector3(.035,.14,.27),uFreshCol:new T.Vector3(.06,.12,.075),
    uShadowOn:0,uShadowMatrix:new T.Matrix4(),uShadowTexel:0,uShadowMap:null
  }).map(([k,value])=>[k,{value}]));
  if(['encosta','mata','clareira','recarga'].includes(name)) return encosta(scene,camera,G,name);
  const terrain={colorAt:()=>null,heightAt:(x,z)=>({h:name==='esquina'?1+.15*z:name.startsWith('vao')?1+.14*z:name==='entradaInclinada'?1+.12*z:name==='poligono'?(x> -60?18:1):name==='rio'?(x>0?18:1):hill?8+.17*x+.16*z:1,ok:true,z:13}),elevReady:()=>true};
  const world=new World(scene,f,terrain,G,camera);world.setQuality('baixa');
  function box(x,y,z,l,w,t,angle,col) {
    const m=new T.Mesh(new T.BoxGeometry(l,t,w),new T.MeshStandardMaterial({color:col}));
    m.position.set(x-C.x,y+t/2,z-C.z);m.rotation.y=-angle;scene.add(m);
    m.add(new T.LineSegments(new T.EdgesGeometry(m.geometry),new T.LineBasicMaterial({color:0x1b2737})));
    return m;
  }
  const floor=box(0,hill?7.85:-.15,0,800,800,.2,0,0x808d68);
  if(hill) floor.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(-.17,1,-.16).normalize());
  const layers={};
  let rails=[];
  if(name==='ponteCurva') world.physics={
    addGroup(x,z,k,size,items){rails=items.filter(item=>item.id?.startsWith('brp:'));},
    removeGroup(){}
  };
  function feature(layer,props,...rings){
    (layers[layer]??={extent,features:[]}).features.push({type:['transportation','waterway'].includes(layer)?2:3,props,
      geom:rings.map(line=>line.map(([x,z])=>[h+x,h+z+shift]))});
  }
  const road=(props,pts=[[-110,0],[110,0]])=>feature('transportation',props,pts);
  const rect=(x,z,a,b)=>[[x,z],[a,z],[a,b],[x,b]];
  const truck=(x,z,angle,color=0xffb943)=>box(x,1.5,z,12,2.6,4.4,angle,color);
  switch(name){
    case 'grade':
      for(let n=-400;n<=400;n+=100){
        road({class:'minor'},[[n,-450],[n,450]]);
        road({class:'primary',lanes:4},[[-450,n],[450,n]]);
        for(let j=-400;j<=400;j+=100)
          feature('building',{render_height:6},rect(n+12,j+15,n+70,j+64));
      }
      break;
    case 'umida':
    case 'seca':
      feature('water',{class:'lake',intermittent:1},rect(-60,-36,60,36));break;
    case 'lago':
      feature('water',{class:'lake'},rect(-60,-36,60,36));
      road({class:'service'},[[-70,-12],[70,-12]]);break;
    case 'ilha': {
      const close=ring=>[...ring,ring[0]];
      feature('water',{class:'lake'},close(rect(-60,-36,60,36)),close(rect(-15,-10,15,10).reverse()));break;
    }
    case 'poligono':
      feature('water',{class:'river'},[[-80,-20],[-20,-22],[16,-18],[80,-21],[80,20],[16,22],[-20,18],[-80,20]]);break;
    case 'canal':
      feature('waterway',{class:'canal',width:'12 m'},[[0,-80],[0,0],[0,80]]);
      road({class:'minor'},[[-80,-24],[80,-24]]);
      road({class:'primary',brunnel:'bridge',layer:1},[[-80,24],[80,24]]);
      break;
    case 'rio':
      feature('waterway',{class:'river',width:'28 m'},[[-80,0],[80,0]]);break;
    case 'paralelas':
      for(const z of [-5.5,5.5]) road({class:'minor',sidewalk:'no'},[[-110,z],[110,z]]);
      break;
    case 'margem':
      road({class:'minor'});
      feature('water',{class:'lake'},rect(-180,-80,180,-6));
      break;
    case 'limite':
    case 'dono':
    case 'justa': {
      const gap=name==='justa'?2.35:4;
      road({class:'minor'});
      feature('building',{render_height:5},rect(-14,-12,14,-gap));
      box(0,0,-(12+gap)/2,28,12-gap,5,0,0xd4bd8f);
      break;
    }
    case 'retorno':
      road({class:'minor',sidewalk:'no'},[[-90,-4.5],[36,-4.5],[41,0],[36,4.5],[-90,4.5]]);
      break;
    case 'cotovelo':
      road({class:'minor'},[[-24,0],[-6,0],[0,0],[4,6],[4,24]]);
      feature('building',{render_height:4},rect(-15,-13,-5,-6));
      break;
    case 'esquina':
      road({class:'primary',width:'12'},[[-60,0],[0,0],[60,0]]);
      road({class:'minor',width:'7'},[[0,0],[0,60]]);
      feature('building',{render_height:4},rect(-23,10,-10,25));
      box(-16.5,2.5,17.5,13,15,4,0xc8af8e);
      break;
    case 'fachada':
      road({class:'minor'});
      feature('building',{render_height:4},rect(-12,-12,-1,-4.7));
      box(-6.5,0,-8.35,11,7.3,4,0,0xc8af8e);
      break;
    case 'dupla':
      road({class:'minor'});truck(-2,-1.6,0);truck(2,1.6,0,0x349cc0);break;
    case 'avenida':
      road({class:'primary',lanes:4});box(0,1.5,5.25,13,2.6,4.2,0,0x39c1ac);break;
    case 'curva': {
      const R=35,t=Math.PI/2;
      road({class:'primary',lanes:4},Array.from({length:61},(_,i)=>[R*Math.sin((i-30)*.04),R*(1-Math.cos((i-30)*.04))]));
      const a=sweep('trailer',R,t).heading-t,[l,w,y,wb,nose]=vehicles.trailer,back=l-wb-nose;
      box(4+(wb+nose)/2,1.5,0,wb+nose,w,y,0,0xf9a932);
      box(4-back/2*Math.cos(a),1.5,-back/2*Math.sin(a),back,w,y,a,0x349cc0);break;
    }
    case 'entradaCurva':
    case 'entradaInclinada':
    case 'entradaCurta': {
      const start=name==='entradaCurta'?[-7,0]:name==='entradaCurva'?[-45,18]:[-45,0];
      road({class:'primary'},[start,[0,0]]);
      road({class:'primary',brunnel:'bridge',layer:1},[[0,0],[110,0]]);
      break;
    }
    case 'ponteCurva':
      road({class:'primary',brunnel:'bridge',layer:1},[[-60,0],[0,0],[42,24]]);
      break;
    case 'vaoInclinado':
    case 'vaoRestrito':
      road({class:'primary',brunnel:'bridge',layer:1});
      road({class:'primary',...(name==='vaoRestrito'?{maxheight:'3.9 m'}:{})},[[0,-90],[0,90]]);
      box(0,1.5,0,12,2.6,4.4,Math.PI/2,0xffb943).rotateZ(Math.atan(.14));
      break;
    case 'viaduto':
      road({class:'primary',brunnel:'bridge',layer:1});road({class:'primary'},[[0,-90],[0,90]]);truck(-1.8,0,Math.PI/2);break;
    case 'ponte':
      road({class:'primary',brunnel:'bridge',layer:1});
      feature('water',{class:'river'},rect(-29,-110,29,110));break;
    case 'beco':
      road({class:'minor',width:'3 m',sidewalk:'no'},[[0,-60],[0,60]]);
      for(const x of [-6,6]) {
        feature('building',{render_height:4},rect(x-4,-20,x+4,15));box(x,0,0,8,35,4,0,0xc8af8e);
      }break;
    case 'ladeira':
      road({class:'secondary'},[[-35,-14],[-3,-3],[7,3],[55,10]]);break;
  }
  const make=()=>({x:6226,y:9200,z:14,amx:f.omx-size/2,amy:f.omy+size/2,meshes:[],key:name,layers});
  const samples=[];
  for(let j=0;j<30;j++) {
    const c=make(),start=performance.now();
    if(!world.build(c))throw Error('build');
    if(j>=5)samples.push(performance.now()-start);
    world.disposeCell(c);
  }
  const c=make();world.build(c);
  for(const m of c.meshes)m.position.set(-h-C.x,0,-h-C.z-shift);
  const sidewalks=c.meshes.filter(m=>m.userData.mat==='walk');
  for(const m of sidewalks) m.visible=true;
  r.render(scene,camera);
  const mesh=c.meshes.find(m=>m.userData.mat==='road'),water=c.meshes.find(m=>m.material===world.wMat);
  world.cellAt=(x,z)=>{world._lx=h+x;world._lz=h+z+shift;return c};
  if(name==='grade'){
    samples.sort((a,b)=>a-b);
    return {ms:samples[12],p95:samples[23],segments:c.segs.length,vertices:mesh.geometry.attributes.position.count};
  }
  const checks={};
  const probe=(x,z,y)=>{
    const player=new Player();player.y=y;
    const hit=player.probe(terrain,world,x,z);
    return {wet:hit.water,level:hit.level,kind:hit.surf?.kind};
  };
  if(name==='lago'){
    checks.asphalt=probe(0,-12,2.5);
    checks.middle=probe(0,0,1.7);
  }
  if(name==='rio'||name==='canal'){
    // Mesmo canal visto com o leito abaixo ou quase na cota da superfície.
    const bed=h=>({heightAt:()=>({ok:true,h}),colorAt:()=>null});
    const sample=(x,z,h,y=1.3)=>{
      const player=new Player();player.y=y;
      const hit=player.probe(bed(h),world,x,z);
      return {wet:hit.water,level:hit.level};
    };
    checks.deep=sample(0,0,0);
    checks.shallow=sample(0,0,1);
    checks.outside=sample(20,20,0);
    if(name==='canal'){
      checks.below=sample(0,24,0);
      checks.deck=sample(0,24,0,world.surfaceAt(0,24).y+1);
      checks.cut=world.waterAt(0,-24);
    }
  }
  if(name==='ilha'){
    checks.island=probe(0,0,2);checks.water=probe(20,0,1.7);
  }
  if(name==='ponte'){
    checks.below=probe(0,0,1.3);
    checks.above=probe(0,0,world.surfaceAt(0,0).y+1);
  }
  if(name.startsWith('entrada')){
    const first=c.segs.find(s=>s.br),last=c.segs.filter(s=>!s.br).at(-1);
    checks.approach=2*last.wb;checks.deck=2*first.wa;
    let gap=0,total=0,step=0;
    // Amostrar a faixa usada por dois caminhões de 2,60 m com folgas.
    for(let j=-31;j<=31;j++){
      const z=j/10;
      for(let i=-40;i<=40;i++){
        total++;
        if(world.surfaceAt(i/20,z,1.5)?.kind!=='road')gap++;
      }
      if(name==='entradaInclinada'){
        const y=x=>world.surfaceAt(x,z,1.5)?.y;
        step=Math.max(step,Math.abs(y(-.001)-y(.001)));
      }
    }
    Object.assign(checks,{gap,total,step});
  }
  if(name==='ponteCurva'){
    let seam=0;
    for(const side of [-1,1]){
      const row=rails.filter(q=>q.id.endsWith(':'+side+':0'));
      for(let i=1;i<row.length;i++){
        const a=row[i-1],b=row[i];
        seam=Math.max(seam,Math.hypot(a.x+a.hx*a.c-b.x+b.hx*b.c,a.z+a.hx*a.s-b.z+b.hx*b.s));
      }
    }
    Object.assign(checks,{seam,rails:rails.length});
  }
  if(bridge){
    // Interseção vertical com o concreto na face inferior, em coordenadas do bloco.
    const pos=sidewalks[0].geometry.attributes.position;
    const ray=new T.Ray(new T.Vector3(),new T.Vector3(0,1,0));
    const a=new T.Vector3(),b=new T.Vector3(),d=new T.Vector3(),hit=new T.Vector3();
    let min=Infinity,n=0;
    for(const x of [-3.1,-1.55,0,1.55,3.1])for(let k=-18;k<=18;k++){
      const z=k/4,y=world.surfaceAt(x,z,1.5+.14*z).y;
      ray.origin.set(h+x,y,h+z);
      let low=Infinity;
      for(let i=0;i<pos.count;i+=3){
        if(ray.intersectTriangle(a.fromBufferAttribute(pos,i),b.fromBufferAttribute(pos,i+1),d.fromBufferAttribute(pos,i+2),false,hit))low=Math.min(low,hit.y-y);
      }
      if(Number.isFinite(low)){min=Math.min(min,low);n++;}
    }
    Object.assign(checks,{min,n});
  }
  let error=0,miss=0;
  if(mesh){
    const p=mesh.geometry.attributes.position;
    let i=0;
    if(name==='esquina'){
      const main=c.segs.filter(s=>s.li===0),side=c.segs.filter(s=>s.li===1);
      checks.gap=Math.min(...side.flatMap(s=>(s.swR||[]).map(([t])=>s.az+(s.bz-s.az)*t-h)))-main[0].wa;
      const height=(road,x,z)=>road.map(s=>pavement(s,h+x,h+z)).find(Number.isFinite);
      checks.step=0;
      for(let x=-3;x<=3;x++) for(let z=.1;z<6;z+=.1)
        checks.step=Math.max(checks.step,Math.abs(height(main,x,z)-height(side,x,z)));
    }
    for(const sg of c.segs){
      if(name==='fachada'){
        const u=mesh.geometry.attributes.ruv;
        const t=u.getX(i)/(u.getX(i)-u.getX(i+2));
        checks.offset=Math.max(checks.offset||0,Math.abs(p.getZ(i)*(1-t)+p.getZ(i+2)*t-h));
      }
      for(const j of [i,i+3]){
      const mean=fn=>(fn(j)+fn(j+1)+fn(j+2))/3;
      const y=mean(k=>p.getY(k)),s=world.surfaceAt(mean(k=>p.getX(k))-h,mean(k=>p.getZ(k))-h-shift,y);
      if(s?.kind!=='road')miss++;else error=Math.max(error,Math.abs(s.y-y));
      }
      i+=sg.br?6:18;
    }
    if(i!==p.count)throw Error("malha de pista incompleta");
  }
  const walk={samples:0,missing:0,error:0,inside:0};
  for(const m of sidewalks){
    if(!c.chunks.some(chunk=>chunk.props?.includes(m)))continue;
    const p=m.geometry.attributes.position;
    // Seis vértices de piso seguidos do meio-fio e do muro de arrimo.
    for(let i=0;i<p.count;i+=18)for(const j of [i,i+3]){
      const mean=fn=>(fn(j)+fn(j+1)+fn(j+2))/3;
      const x=mean(k=>p.getX(k))-h,z=mean(k=>p.getZ(k))-h-shift,y=mean(k=>p.getY(k));
      const s=world.surfaceAt(x,z,y);
      walk.samples++;
      if(s?.kind!=='walk')walk.missing++;
      else walk.error=Math.max(walk.error,Math.abs(s.y-y));
      if(name==='justa')for(let k=j;k<j+3;k++){
        if(Math.abs(p.getX(k)-h)<14 && p.getZ(k)-h< -2.35)walk.inside++;
      }
    }
  }
  let wet=0,jump=0;
  if(water){
    const p=water.geometry.attributes.position,seen=new Map();
    for(let i=0;i<p.count;i++){
      const key=[p.getX(i),p.getZ(i)].join();
      if(seen.has(key))jump=Math.max(jump,Math.abs(p.getY(i)-seen.get(key)));
      seen.set(key,p.getY(i));
      if(i%3===0) wet+=Math.abs((p.getX(i+1)-p.getX(i))*(p.getZ(i+2)-p.getZ(i))-(p.getX(i+2)-p.getX(i))*(p.getZ(i+1)-p.getZ(i)))/2;
    }
  }
  if(name==='poligono'){
    const p=water.geometry.attributes.position;
    checks.levelError=0;checks.faces=p.count/3;
    // Leito do rio em cota baixa. Comparar a altura de nado com a água desenhada.
    const player=new Player(),bed={heightAt:()=>({ok:true,h:0}),colorAt:()=>null};
    for(let i=0;i<p.count;i+=3){
      const mean=fn=>(fn(i)+fn(i+1)+fn(i+2))/3;
      const x=mean(k=>p.getX(k))-h,z=mean(k=>p.getZ(k))-h,y=mean(k=>p.getY(k));
      player.y=y;
      const hit=player.probe(bed,world,x,z);
      if(!hit.water)throw Error("água ausente no centro da face");
      checks.levelError=Math.max(checks.levelError,Math.abs(y-hit.level));
    }
  }
  for(const quality of ['media','alta','baixa']) {
    world.setQuality(quality);r.render(scene,camera);
    if(r.getContext().getError()) throw Error('WebGL '+quality);
  }
  const asphalt=c.segs?.map(s=>2*(s.wa??s.hw));
  const range=asphalt?.length?[Math.min(...asphalt),Math.max(...asphalt)]:null;
  const center=c.segs?.filter(s=>Math.abs(s.ax-h)<5).map(s=>s.wa*2)??[];
  return {checks,walk,owned:c.chunks.reduce((n,ch)=>n+ch.recs.length,0),center,wet,jump,range,width:c.segs?.length?c.segs[0].hw*2:null,vertices:mesh?.geometry.attributes.position.count,water:water?.geometry.attributes.position.count,
    maxError:error,miss,ms:samples.sort((a,b)=>a-b)[12],clearance:bridge?world.surfaceAt(0,0,12).y-1.03-world.surfaceAt(0,0,1.5).y:null};
}

// Bloco de controle com dois patamares e uma escarpa. A máscara de
// copas é uniforme para isolar a decisão pelo declive de cada face.
function encosta(scene,camera,G,name) {
  const f=new Frame(0,0), t=new Terrain(null,scene,f,G);
  t.setQuality('baixa');
  const trees=new Trees(r,scene,f,G);
  trees.setQuality('baixa',false);
  t.trees=trees;
  t.treeClass=()=>1;
  let n=t.roots.find(a=>a.x===2&&a.y===2);
  while(n.z<16) n=n.ensureChildren()[0];
  const size=n.size*f.k,cell=size/32,et=n.elevTile();
  const data=Float32Array.from({length:65536},(_,i)=>
    100+Math.min(3,Math.max(0,i%256+.5-14))*cell*1.46);
  t.elev.map.set(t.elev.key(et.z,et.x,et.y),{...et,data});
  const pixels=new Uint8Array(256*256*4);
  for(let i=0;i<pixels.length;i+=4) pixels.set([30,80,20,255],i);
  n.tex={state:'fail',pixels};
  n.build(data,et);
  const C={x:cell*8,y:185,z:cell*17};
  const m=n.mesh;
  m.visible=true;
  m.material=new T.MeshLambertMaterial({color:0x998b72,flatShading:true});
  m.scale.set(size,1,size);m.position.set(-C.x,0,-C.z);m.updateMatrix();
  if(name==='recarga') {
    t.physics=new Physics(f);
    t.C=C;t.camAlt=C.y;
    for(let p=n;p;p=p.parent)p.lastUsed=t.frameNo;
    const totals=[];
    let passes=0;
    for(let round=0;round<32;round++) {
      t.treeFilter=round%2?x=>x>size/2:null;
      t.refreshTrees(0,0,size);
      do {
        t.updateTrees(C);
        if(++passes>3000)throw Error('plantio sem progresso');
        if(t.physics.groups.size!==trees.sets.size || trees.sets.size>1)throw Error('conjuntos sobrepostos');
      } while(!n.treesDone);
      if(!trees.sets.has(n.treeSet)||!t.physics.groups.has(n.treePg))throw Error('conjunto ausente');
      if(n.treePg.items.length!==n.treeSet.n)throw Error('troncos e colisores divergentes');
      totals.push(n.treeSet.n);
    }
    trees.update(C,0);
    camera.position.set(0,C.y,0);
    camera.lookAt(cell*7.5,147,-cell);
    r.render(scene,camera);
    t.reset();
    return {totals,passes,sets:trees.sets.size,groups:t.physics.groups.size};
  }
  t.treeStep(n,performance.now()+1000);
  let refresh;
  if(name!=='encosta') {
    // A informação nova retira apenas o primeiro tronco fora da câmera.
    // Os outros têm de manter modelo, posição, altura e cor.
    const old=n.treeSet;
    const x=old.data[0],z=old.data[2];
    t.treeFilter=(a,b)=>Math.hypot(a-x,b-z)>1;
    if(name==='clareira') {
      t.refreshTrees(0,0,size);
      t.treeStep(n,performance.now()+1000);
    }
    const keys=s=>new Set(Array.from({length:s.n},(_,i)=>s.data.slice(i*10,i*10+10).join(',')));
    const current=keys(n.treeSet);
    refresh={before:old.n,after:n.treeSet.n,retained:[...keys(old)].filter(p=>current.has(p)).length};
  }
  trees.update(C,0);
  camera.position.set(0,C.y,0);
  camera.lookAt(cell*7.5,147,-cell);
  r.render(scene,camera);
  const {data:positions,n:total}=n.treeSet;
  let cliffs=0;
  for(let i=0;i<total;i++) {
    const col=Math.floor(positions[10*i]/cell);
    if(Math.abs(n.heights[col+1]-n.heights[col])/cell>1.4) cliffs++;
  }
  return {total,cliffs,refresh,profile:Array.from(n.heights.slice(12,20))};
}
