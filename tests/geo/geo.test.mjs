import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { Terrain } from '../../src/terrain.js';
import { Frame, tileMinX, tileMaxY, tileSize, RE, mulberry } from '../../src/geo.js';
import { summitSample, peakControl, withPeaks } from '../../src/relief.js';

test('Cume estreito preservado, rampa e limites intactos',()=>{
  const d=Float32Array.from({length:65536},(_,i)=>1000+(i%256)*8);
  assert.equal(summitSample(d,10,10,1076),1076);
  d[10*256+10]=1100;
  assert.equal(summitSample(d,10,10,1081),1100);
  assert.equal(summitSample(d,0,10,1000),1000);
  const step=Float32Array.from(d,(_,i)=>i%256>=10?1030:1000);
  assert.equal(summitSample(step,10,10,1015),1015);
  assert.equal(peakControl(d,10,10,19,1100,8888),null);
  assert.equal(peakControl(d.fill(1000),130,130,19,1000,1100),null);
});

test('Pico OSM local afeta grade e altura física uma vez, sem alterar o DEM',()=>{
  assert.equal(RE,6371000);
  const f=new Frame(), t=new Terrain(null,new Scene(),f,{});
  const x=4096,y=4096,z=13, px=tileSize(z)/256;
  const mx=tileMinX(z,x)+px*128, my=tileMaxY(z,y)-px*128;
  const data=Float32Array.from({length:65536},(_,i)=>Math.max(500,1000-12*Math.hypot(i%256-127.5,(i>>8)-127.5)));
  const e={x,y,z,data}; t.elev.map.set(t.elev.key(z,x,y),e);
  const original=data.slice();
  t.addPeak(mx,my,1040); t.addPeak(mx,my,1040);
  assert.equal(e.peaks.length,1);
  assert.equal(t.heightAt(f.mercToLocalX(mx),f.mercToLocalZ(my)).h,1040);
  assert.equal(withPeaks(e.peaks,140,140,700),700);
  const tile=new t.roots[0].constructor(t,16,x*8+4,y*8+4,null);
  tile.tex={state:'fail'};tile.build(data,tile.elevTile());
  assert.equal(tile.heightUV(0,0),1040);
  assert.deepEqual(data,original);
  assert.equal(t.seamDirty.length,1);
});

test('Troca da foto usa o quadrante correto, termina e dispensa pai indisponível',()=>{
  const t=new Terrain(null,new Scene(),new Frame(),{}), Tile=t.roots[0].constructor;
  const p=new Tile(t,14,910,1111,null), n=new Tile(t,15,1821,2222,p);
  p.tex={state:'ok',tex:{},refs:1,uploaded:false}; n.tex={state:'ok',tex:{}};
  n.build(new Float32Array(65536),n.elevTile());
  const u=n.mesh.material.uniforms;
  n.photoTransition(10);
  assert.equal(u.uParent.value,null);
  p.tex.uploaded=true;
  n.photoTransition(100);
  assert.deepEqual(u.uParentOffset.value.toArray(),[0.5,0]);
  assert.equal(u.uParent.value,p.tex.tex);
  assert.equal(u.uParentMix.value,1);
  n.photoTransition(260);assert.equal(u.uParentMix.value,0.5);
  n.photoTransition(450);assert.equal(u.uParentMix.value,0);
  assert.equal(p.tex.refs,1);
  p.tex=null;n.photoTransition(500);
  assert.equal(u.uParentMix.value,-1);
  assert.equal(u.uParent.value,null);
});

import { climateAt, snowOffset } from '../../src/climate.js';
import { Trees, CONIFERA, PINHEIRO, ARBUSTO } from '../../src/trees.js';

test('Grade climática, costas e antimeridiano',()=>{
  for(const [lat,lon,zone] of [
    [70.23,-148.45,'tundra'], [62,100,'taiga'], [48,2,'temperada'],
    [-3,-60,'tropical'], [-15,-48,'savana'], [7,23,'savana'], [-9,-40,'semiarido'],
    [23,13,'deserto'], [-24,134,'deserto'], [-78,145,'gelo']
  ]) assert.deepEqual(climateAt(lat,lon),{[zone]:1});
  assert.deepEqual(climateAt(65,180),climateAt(65,-180));
  assert.deepEqual(climateAt(0,-145),{});
  for(let lat=-85;lat<86;lat+=3) for(let lon=-180;lon<180;lon+=3) {
    const sum=Object.values(climateAt(lat,lon)).reduce((a,b)=>a+b,0);
    assert.ok(!sum || Math.abs(sum-1)<1e-8);
  }
  assert.ok(snowOffset(23,13)>0 && snowOffset(62,100)<0);
});
test('Vegetação conserva quatro sorteios e respeita clima e porte',()=>{
  const random=mulberry(718), t=Trees.prototype;
  let count=0, pines=0;
  function draw(){ count++; return random(); }
  for(let i=0;i<100;i++) {
    const tree=t.pick(62,100,200,'mata',draw);
    if([CONIFERA,PINHEIRO].includes(tree.v)) pines++;
    const bush=t.pick(70.23,-148.45,50,'arbusto',draw);
    assert.ok(bush.v===ARBUSTO && bush.h<=1.3);
  }
  assert.equal(count,800);
  assert.ok(pines>85);
  assert.equal(t.dry(-3,-60,100),0);
  assert.ok(t.dry(-15,-48,1100)>0);
});

import { halfWidth, banks } from '../../src/waterways.js';
test('Larguras conhecidas, conversão de unidades e limites por classe',()=>{
  for(const [type,expected] of [['river',5],['canal',4],['stream',1.3],['ditch',0]]) {
    assert.equal(halfWidth({class:type}),expected);
    assert.equal(halfWidth({class:type,width:'40000'}),expected);
    assert.equal(halfWidth({class:type,width:'8-10 m'}),expected);
  }
  assert.equal(halfWidth({class:'river',width:'34 m'}),17);
  assert.equal(halfWidth({class:'stream',width:'2,5'}),1.25);
  assert.equal(halfWidth({class:'canal',est_width:'10 ft'}),1.524);
  assert.equal(halfWidth({class:'river',width:0,est_width:16}),8);
});
test('Curvas de rio com seção compartilhada e sem espículas',()=>{
  const line=[[0,0],[10,0],[10,10],[10,10],[10,0],[10.01,10]];
  const edges=banks(line,5);
  assert.deepEqual(edges[1],[-5,5]);
  for(const pair of edges) assert.ok(Math.hypot(...pair)<8);
});
test('Praia, lago, oceano e terreno comum conservam máscaras distintas',()=>{
  const f=new Frame(), t=new Terrain(null,new Scene(),f,{});
  const tile=new t.roots[0].constructor(t,16,32768,32768,null);
  const e=tile.elevTile(),data=new Float32Array(65536),sea=new Uint8Array(65536);
  t.elev.map.set(t.elev.key(e.z,e.x,e.y),{...e,data,sea});
  tile.tex={state:'fail'};
  for(const [code,expected] of [[1,[1,0]],[2,[0,1]],[3,[1,-1]],[0,[0,0]]]) {
    sea.fill(code);tile.build(data,e);
    assert.deepEqual([...tile.mesh.geometry.attributes.aOcn.array.slice(0,2)],expected);
  }
  assert.equal(t.heightAt(1,1).water,true);
  data.fill(70);
  assert.equal(t.heightAt(1,1).water,false);
});

test('Cidade pelo mapa: prédio perto (flatten) vira e.urb com um pixel de folga, o canal z do chão e o urbAt do jogador',()=>{
  const f=new Frame(), t=new Terrain(null,new Scene(),f,{});
  const tile=new t.roots[0].constructor(t,16,32768,32768,null), e=tile.elevTile();
  const ent={...e,data:new Float32Array(65536).fill(2)};
  t.elev.map.set(t.elev.key(e.z,e.x,e.y),ent);
  const span=128, M=new Uint8Array(span*span); M[4*span+4]=1; // um pixel de prédio (a máscara do flatten já inclui 2 de folga)
  t.flatten('c',e.x,e.y,0,0,span,M,null,15);
  t.oceanFixCore(ent);
  assert.ok(ent.urb, 'máscara da cidade');
  assert.equal(ent.urb[4*256+4],1); assert.equal(ent.urb[5*256+5],1); assert.equal(ent.urb[3*256+3],1);
  assert.equal(ent.urb[6*256+6],0); assert.equal(ent.urb[100*256+100],0);
  const px=tileSize(13)/256, at=(i,j)=>t.urbAt(f.mercToLocalX(tileMinX(13,e.x)+(i+0.5)*px), f.mercToLocalZ(tileMaxY(13,e.y)-(j+0.5)*px));
  assert.equal(at(4,4),true); assert.equal(at(5,3),true); assert.equal(at(60,60),false);
  // no chão: canal z = 1 perto do prédio, 0 longe; mar e areia (x, y) não mudam
  tile.tex={state:'fail'}; tile.build(ent.data,e);
  const A=tile.mesh.geometry.attributes.aOcn; assert.equal(A.itemSize,3);
  let on=0, off=0; for(let k=0;k<33*33;k++){ if(A.array[k*3+2]>0.5) on++; else off++; assert.equal(A.array[k*3],0); }
  assert.ok(on>0 && off>on, on+' '+off);
  // sem prédio a máscara sai (a célula foi embora e o tile é refeito)
  t.unflatten('c'); t.oceanFixCore(ent); assert.ok(ent.urb===null, 'a máscara saiu');
});

test('Badwater permanece seco a −86 m e um oceano marcado conserva sua superfície',()=>{
  const f=new Frame(36.23,-116.77), t=new Terrain(null,new Scene(),f,{});
  const z=13, ts=tileSize(z);
  const x=Math.floor((f.omx-tileMinX(z,0))/ts), y=Math.floor((tileMaxY(z,0)-f.omy)/ts);
  const e={z,x,y,data:new Float32Array(65536).fill(-86)};
  t.elev.map.set(t.elev.key(z,x,y),e);
  const h=t.heightAt(0,0);
  assert.ok(h.ok && h.dep && !h.water && Math.abs(h.h+86)<1e-5);
  e.sea=new Uint8Array(65536).fill(1);
  assert.deepEqual(t.heightAt(0,0),{h:0,ok:true,z,water:true});
});

test('Perfis, alcance de detalhe e provedores preservam os limites anteriores',()=>{
  const t=new Terrain(null,new Scene(),new Frame(),{});
  for(const [profile,maxZ,budget] of [['baixa',17,2],['media',18,3],['alta',19,4]]) {
    t.setQuality(profile);
    t.setImagery('s2');
    assert.equal(t.imgMaxZ,15);
    t.setImagery('esri');
    assert.equal(t.maxZ,maxZ);
    assert.equal(t.imgMaxZ,maxZ);
    assert.equal(t.treeMs,budget);
  }
});
