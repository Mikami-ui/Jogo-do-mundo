import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, PerspectiveCamera } from 'three';
import { Player, CameraRig } from '../../src/player.js';
import { Physics } from '../../src/collision.js';
import { Terrain } from '../../src/terrain.js';
import { Frame, mulberry } from '../../src/geo.js';
import { banks } from '../../src/waterways.js';

const dry = { waterAt: () => null, surfaceAt: () => null };
const input = { mx: 0, my: 0, jump: () => false, fly: () => false, glide: () => false };
const cam = () => ({yaw: 0, pitch: 0});
const land = height => ({heightAt: (x,z) => ({ok: true, water: false, h: height(x,z)})});
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-5, a+' vs '+b);

function makeTerrain(z,quality='baixa') {
  const f = new Frame(), t = new Terrain(null,new Scene(),f,{});
  t.setQuality(quality);
  let node = t.roots.find(r => r.x===2 && r.y===2);
  while(node.z < z) node = node.ensureChildren()[0];
  const et = node.elevTile(), data = new Float32Array(65536).fill(1000);
  t.elev.map.set(t.elev.key(et.z,et.x,et.y),{...et,data});
  node.tex = {state:'fail'};
  node.build(data,et);
  node.mesh.visible = true;
  return {f,t,node, size:node.size*f.k};
}

test('Contato respeita os dois triângulos, índices e perfis gráficos',()=>{
  for (const [zoom,quality,step] of [[12,'baixa',2],[13,'media',1],[14,'baixa',1],
    [15,'baixa',1],[16,'media',1],[17,'baixa',2],[18,'media',4],[19,'alta',8]]) {
    const {t,node,size}=makeTerrain(zoom,quality);
    const [a,c,b]=node.mesh.geometry.index.array;
    assert.equal(b,step);
    assert.equal(c,33*step);
    node.heights[a]=1000;node.heights[b]=1010;
    node.heights[c]=1020;node.heights[b+c]=1060;
    const unit=size*step/32;
    const profile={sizeL:size};
    const uv=.25*step/32;
    node.heightUV(uv,uv,profile);
    near(profile.slope,Math.hypot(10,20)/unit);
    node.heightUV(3*uv,3*uv,profile);
    near(profile.slope,Math.hypot(50,40)/unit);
    near(t.heightAt(unit*.25,unit*.25,true).h,1007.5);
    near(t.heightAt(unit*.75,unit*.75,true).h,1037.5);
    near(t.heightAt(unit*.5,unit*.5,true).h,1015);
    near(t.heightAt(unit*.5,unit*.5).h,1000);
    node.mesh.visible=false;
    near(t.heightAt(unit*.75,unit*.75,true).h,1000);
  }
});

test('Só o nível visível sustenta o jogador. Trocas preservam saltos e pontes',()=>{
  const {t,node,size}=makeTerrain(15);
  const child=node.ensureChildren()[0];
  child.tex={state:'fail'};
  child.build(new Float32Array(65536).fill(1008),child.elevTile());
  const p=new Player();
  Object.assign(p,{x:size/4,z:size/4,y:1001,ground:1000,mode:'walk',onGround:true});
  p.syncGround(t,dry); near(p.y,1001);
  node.mesh.visible=false;child.mesh.visible=true;
  p.syncGround(t,dry); near(p.y,1009);
  node.mesh.visible=true;child.mesh.visible=false;
  p.syncGround(t,dry); near(p.y,1001);
  p.onGround=false;p.y=1014;p.syncGround(t,dry);near(p.y,1014);
  p.onGround=true;p.y=1021;
  p.syncGround(t,{...dry,surfaceAt:()=>({y:1020,kind:'road'})}); near(p.y,1021);
  t.reset();near(t.heightAt(p.x,p.z,true).h,1000);
});

test('Caminhada em aclive e declive mantém pés, solo e estado sincronizados',()=>{
  for (const dt of [1/60,1/20]) for (const slope of [-1.2,0.8]) {
    const p = new Player(), t=land(x=>1500+slope*x);
    Object.assign(p,{mode:'walk',onGround:true,y:1501,phys:new Physics(new Frame())});
    for(let i=0;i<80;i++) {
      p.update(dt,{...input,mx:1,turbo:true},t,dry,cam());
      near(p.ground,t.heightAt(p.x,p.z).h);
      near(p.y,p.ground+1); assert.ok(p.onGround);
    }
    assert.ok(p.x>5);
    p.update(dt,{...input,jump:()=>true},t,dry,cam());
    assert.ok(!p.onGround && p.vy>0);
  }
});

test('Caminhada não escala um paredão e preserva a colisão com troncos',()=>{
  const p=new Player(), f=new Frame();
  Object.assign(p,{mode:'walk',onGround:true,y:1201,phys:new Physics(f)});
  const t=land(x=>1200+4*Math.max(0,x));
  for(let i=0;i<20;i++)p.update(.05,{...input,mx:1},t,dry,cam());
  near(p.x,0);near(p.y,1201);
  p.phys.addGroup(f.omx,f.omy,f.k,10,[{t:'c',x:0,z:-2,r:.45,y0:1200,y1:1205}]);
  for(let i=0;i<25;i++)p.update(.05,{...input,my:1},t,dry,cam());
  assert.ok(p.z<-.5 && p.z>=-1.211);
});

test('Pouso vertical e planado, incluindo estado no quadro do impacto',()=>{
  for(const mode of ['fly','glide']){
    const p=new Player(), t=land(()=>2740);
    Object.assign(p,{mode,y:2744,agl:3,landing:mode==='fly',speed:mode==='fly'?0:25,pitch:-.4});
    for(let i=0;i<120 && p.mode!=='walk';i++)p.update(1/30,input,t,dry,cam());
    assert.equal(p.mode,'walk');assert.ok(p.onGround && !p.landing);
    near(p.y,2741);near(p.agl,0);near(p.vy,0);
    assert.equal(p.events.filter(x=>x==='land').length,1);
  }
});

test('Um voo rápido não atravessa a crista intermediária abaixo dos pés',()=>{
  const p=new Player(), t=land(x=>1500+Math.max(0,25-3*Math.abs(15-x)));
  p.launch(Math.PI/2,0,600);p.y=1511;
  p.update(.05,input,t,dry,cam());
  assert.ok(p.x>=10 && p.x<10.1,p.x); near(p.y,p.ground+1);
  assert.ok(p.dir.y>0);
});

test('Pousar na água preserva o modo de nado e a saída para terra',()=>{
  const p=new Player(), lake={...dry,waterAt:()=>({level:500,small:false})};
  Object.assign(p,{landing:true,y:501.01,agl:0,vy:-3});
  p.update(.05,input,land(()=>480),lake,cam());
  assert.equal(p.mode,'swim');assert.equal(p.onGround,false);
  p.update(.05,input,land(()=>501),dry,cam());
  assert.equal(p.mode,'walk');assert.equal(p.onGround,true);near(p.y,502);
});

test('Vértices repetidos não separam as margens de um rio em curva',()=>{
  const edges=banks([[0,0],[30,0],[30,0],[30,0],[30,20]],5);
  for(const i of [1,2,3])assert.deepEqual(edges[i],[-5,5]);
});

test('Voo que termina dentro de uma encosta para na entrada, sem subir ao topo',()=>{
  const p=new Player(), t=land(x=>1500+Math.max(0,x-25)*10);
  p.launch(Math.PI/2,0,600);p.y=1511;
  p.update(.05,input,t,dry,cam());
  assert.ok(p.x>=26 && p.x<26.1,p.x);
  near(p.y,p.ground+1);
});

function plantForest({t,node,size}) {
  const pixels=new Uint8Array(256*256*4);
  for(let i=0;i<pixels.length;i+=4) pixels.set([30,80,20,255],i);
  node.tex.pixels=pixels;
  const trees=[], trunks=[];
  t.treeClass=()=>1;
  t.trees={
    spacing:()=>size/4, pick:(_lat,_lon,_h,_kind,R)=>({v:R(),h:R(),w:R(),r:R()}),
    trunk:tree=>({x:tree.x,y:tree.y,z:tree.z}),
    addSet:(x,y,k,list)=>{ trees.push(...list); }
  };
  t.physics={addGroup:(x,y,k,s,items)=>{ trunks.push(...items); }};
  t.treeStep(node,performance.now()+1000);
  return {trees,trunks};
}

test('Paredões opostos não se anulam na crista ao decidir o plantio',()=>{
  for(const slope of [1.2,1.6]) {
    const terrain=makeTerrain(16),{node,size}=terrain;
    for(let i=0;i<node.heights.length;i++) node.heights[i]=1000+(i%33%2)*slope*size/32;
    const {trees,trunks}=plantForest(terrain);
    assert.equal(trees.length,slope>1.4?0:16);
    assert.equal(trunks.length,trees.length);
  }
});

test('Troncos e colisores acompanham o relevo local e ficam fora da água',()=>{
  for(const water of [false,true]) {
    const {t,node,size}=makeTerrain(16);
    const data=t.elev.map.values().next().value.data;
    if(water) data.fill(-1);
    // Uma malha inclinada já construída pode divergir do DEM em cache.
    for(let i=0;i<node.heights.length;i++) node.heights[i]=1000+(i%33)*2;
    const {trees,trunks}=plantForest({t,node,size});
    assert.equal(trees.length,water?0:16);
    assert.equal(trunks.length,trees.length);
    for(const [i,tree] of trees.entries()) {
      near(tree.y+.15,1000+64*tree.x/size);
      near(trunks[i].y,tree.y);
    }
  }
});
test('Caminhar sobre via recortada e ponte não aciona nado. Abaixo do vão a água continua acessível',()=>{
  const p=new Player(),t=land(()=>1),world={waterAt:()=>({level:1.7,small:false}),surfaceAt:()=>({kind:'road',y:1.5})};
  Object.assign(p,{mode:'walk',y:2.5,onGround:true});
  for(let i=0;i<60;i++)p.update(1/60,input,t,world,cam());
  assert.equal(p.mode,'walk');assert.ok(!p.onWater);near(p.y,2.5);
  world.surfaceAt=()=>({kind:'road',bridge:true,y:7});
  p.y=8;assert.equal(p.probe(t,world,0,0).water,false);
  p.y=1.7;assert.equal(p.probe(t,world,0,0).water,true);
});

test('O contato nas depressões continentais segue a face visível, sem converter o piso em mar',()=>{
  const f=new Frame(36.23,-116.82), t=new Terrain(null,new Scene(),f,{});
  t.setQuality('baixa');
  let n=t.roots.find(r=>r.x===0&&r.y===1);
  while(n.z<16) n=n.ensureChildren().find(r=>r.minX<=f.omx && f.omx<r.minX+r.size &&
    r.maxY>=f.omy && f.omy>r.maxY-r.size);
  const et=n.elevTile(),data=new Float32Array(65536).fill(-80);
  const x0=(n.wx%et.s)*32, y0=(n.y%et.s)*32;
  data[(y0+10)*256+x0+10]=-60;
  const tile={...et,data};
  t.elev.map.set(t.elev.key(et.z,et.x,et.y),tile);
  n.tex={state:'fail'};
  n.build(data,et);n.mesh.visible=true;
  const player=new Player();
  let max=0;
  const pos=n.mesh.geometry.attributes.position;
  for(let k=0;k<n.mesh.geometry.index.count;k+=3){
    const ids=n.mesh.geometry.index.array.subarray(k,k+3);
    if(Math.max(...ids)>=33*33)continue;
    const mid=axis=>ids.reduce((sum,i)=>sum+pos.getComponent(i,axis),0)/3;
    const x=f.mercToLocalX(n.minX+mid(0)*n.size), z=f.mercToLocalZ(n.maxY-mid(2)*n.size);
    const contact=player.probe(t,dry,x,z);
    assert.ok(contact.ok && !contact.water);
    max=Math.max(max,Math.abs(contact.ground-mid(1)));
  }
  assert.ok(max<.001,'erro nas faces da depressão em m = '+max);
  const x=f.mercToLocalX(n.minX+n.size*10.5/32),z=f.mercToLocalZ(n.maxY-n.size*10.5/32);
  near(t.heightAt(x,z,true).h,-75);
  near(t.heightAt(x,z).h,-60);
  t.elev.map.clear();
  const evicted=t.heightAt(x,z,true);
  assert.ok(evicted.ok && evicted.dep && !evicted.water);
  near(evicted.h,-75);
  t.elev.map.set(t.elev.key(et.z,et.x,et.y),tile);
  n.mesh.visible=false;
  near(t.heightAt(x,z,true).h,-60);
  data.fill(-200);near(t.heightAt(x,z,true).h,-90);
  tile.sea=new Uint8Array(65536).fill(1);
  assert.ok(t.heightAt(x,z,true).water);
});

test('Uma nova exclusão local não desloca os outros troncos, copas e colisores do bloco',()=>{
  const a=makeTerrain(16),b=makeTerrain(16);
  const before=plantForest(a);
  b.t.treeFilter=(x,z)=>x>=b.size/4 || z>=b.size/4;
  const after=plantForest(b);
  assert.equal(after.trunks.length,15);
  const moved=after.trees.filter((tree,i)=>tree.x!==before.trees[i+1].x || tree.z!==before.trees[i+1].z);
  assert.equal(moved.length,0,'árvores vizinhas deslocadas');
  assert.deepEqual(after.trees,before.trees.slice(1));
  assert.deepEqual(after.trunks,before.trunks.slice(1));
});

test('O sorteio por posição preserva a sequência original de uma mata sem exclusões',()=>{
  const seed=34567*7919+32123*104729;
  const indexed=mulberry(seed,10),serial=mulberry(seed);
  for(let i=0;i<4096;i++) {
    assert.equal(indexed(i),serial());
    for(let j=1;j<10;j++)assert.equal(indexed(),serial());
  }
  assert.equal(indexed(0),mulberry(seed)());
});

test('A margem que emerge dentro do contorno do lago interrompe o nado',()=>{
  const p=new Player(), lake={...dry,waterAt:()=>({level:60,small:false})};
  Object.assign(p,{mode:'swim',y:60});
  p.update(.05,input,land(()=>65),lake,cam());
  assert.equal(p.mode,'walk');assert.equal(p.onWater,false);near(p.y,66);
  assert.equal(p.probe(land(()=>58),lake,0,0).water,true);
});

test('No canal só entra em nado com água acima dos pés e do centro do corpo',()=>{
  const p=new Player(), channel={...dry,waterAt:()=>({level:60,linear:true})};
  Object.assign(p,{mode:'walk',y:60.5,onGround:true});
  p.update(.05,input,land(()=>59.5),channel,cam());
  assert.equal(p.mode,'walk');
  p.y=59;
  p.update(.05,input,land(()=>58),channel,cam());
  assert.equal(p.mode,'swim');
  p.update(.05,input,land(()=>59.75),channel,cam());
  assert.equal(p.mode,'walk');
});

test('Sair da água aceita um degrau baixo, sem saltar para o alto de um barranco',()=>{
  const world={...dry,waterAt:x=>x<=0 ? {level:60} : null};
  for(const dt of [1/60,.05]) for(const delta of [0.25,8]){
    const p=new Player(),t=land(x=>x<=0?55:60+delta);
    Object.assign(p,{mode:'swim',y:60,x:0});
    p.update(dt,{...input,mx:1},t,world,cam());
    if(delta>1){
      assert.equal(p.mode,'swim');near(p.x,0);assert.ok(Math.abs(p.y-60)<.04);
    } else {
      assert.equal(p.mode,'walk');near(p.y,61.25);
    }
  }
});

test('Após pouso, câmera atenua ondulações sem tirar os pés do piso',()=>{
  for(const hz of [30,60,120]) {
    const dt=1/hz, rig=new CameraRig(new PerspectiveCamera()), p=new Player();
    const t=land(x=>30+.04*Math.sin(x*12));
    Object.assign(p,{mode:'walk',onGround:false,y:32,phys:new Physics(new Frame())});
    function frame(mx,jump=false){
      p.update(dt,{...input,mx,jump:()=>jump},t,dry,rig);
      return rig.update(dt,p,t).y;
    }
    for(let i=0;i<4*hz;i++) frame(0);
    assert.ok(p.onGround);
    const base=frame(0)-p.y;
    let raw=0, filtered=0;
    for(let i=0;i<3*hz;i++){
      const y=frame(1);
      near(p.y,t.heightAt(p.x,p.z).h+1);
      if(i>hz){
        raw+=(p.y-31)**2;
        filtered+=(y-31-base)**2;
      }
    }
    const rms=x=>Math.sqrt(x/(2*hz-1))*1000;
    console.log(hz,'Hz RMS mm',rms(raw),rms(filtered));
    assert.ok(raw>0 && filtered<raw*.16);
    for(let i=0;i<3*hz;i++) frame(0);
    near(frame(0)-p.y,base);
    near(frame(0,true)-p.y,base);
    assert.ok(!p.onGround);
  }
});
