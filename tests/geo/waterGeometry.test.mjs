import test from 'node:test';
import assert from 'node:assert/strict';
import {ShapeUtils,Vector2} from 'three';
import {openRings,riverLevels,riverSurface,riverHeight,clipWater} from '../../src/waterGeometry.js';

test('Fechamento repetido não desloca índices das ilhas',()=>{
  const rings=openRings([[[0,0],[120,0],[120,72],[0,72],[0,0]],[[30,10],[30,30],[60,30],[60,10],[30,10]]]);
  const [outer,...holes]=rings.map(r=>r.map(p=>new Vector2(...p)));
  const points=rings.flat().map(p=>new Vector2(...p));
  const triangles=ShapeUtils.triangulateShape(outer,holes);
  const area=triangles.reduce((sum,t)=>sum+Math.abs(ShapeUtils.area(t.map(i=>points[i]))),0);
  assert.equal(area,8040);
});
test('Perfil compartilhado na queda, nível natural no restante do rio',()=>{
  assert.deepEqual(riverLevels([1,1,18,18,18,19,20]),[1,1,7,13,18,19,20]);
  assert.deepEqual(riverLevels([18,18,18,1]),[18,13,7,1]);
});
test('A rua recorta só seu corredor, a ponte não remove água',()=>{
  const s={na:[0,1],nb:[0,1],ax:0,az:4,bx:12,bz:4,hw:1,wa:1,wb:1};
  const c={roadGrid:new Map([[0,[0]]]),segs:[s]};
  const water=[0,1,0,12,1,0,12,1,12,0,1,0,12,1,12,0,1,12];
  for(const br of [false,true]) {
    s.br=br;
    const bank=[],a=clipWater(water,true,c,16,1.6,bank);
    let area=0;
    for(let i=0;i<a.length;i+=9)area+=Math.abs((a[i+3]-a[i])*(a[i+8]-a[i+2])-(a[i+6]-a[i])*(a[i+5]-a[i+2]))/2;
    assert.equal(area,br?144:120);
    assert.equal(bank.length,a.length/3);
    assert.ok(bank.every(v=>v>=-1&&v<=1));
    if(br)assert.deepEqual(a,water);
  }
});
test('A margem só perde a área da calçada efetivamente desenhada',()=>{
  const s={na:[0,1],nb:[0,1],ax:0,az:4,bx:12,bz:4,hw:1,wa:1,wb:1};
  const c={roadGrid:new Map([[0,[0]]]),segs:[s]};
  const water=[0,1,0,12,1,0,12,1,12,0,1,0,12,1,12,0,1,12];
  for(const side of ['swL','swR']){
    s[side]=[[0,.25],[.75,1]];
    const a=clipWater(water,false,c,16,1.6,[]);
    let area=0;
    for(let i=0;i<a.length;i+=9)area+=Math.abs((a[i+3]-a[i])*(a[i+8]-a[i+2])-(a[i+6]-a[i])*(a[i+5]-a[i+2]))/2;
    assert.ok(Math.abs(area-110.4)<1e-6,'área restante '+area);
    delete s[side];
  }
});
test('Faces adjacentes do rio usam uma cota por vértice independente da triangulação percorrida',()=>{
  const faces=[[0,1,2],[1,2,3],[3,2,4],[3,4,5]];
  for(const tris of [faces,faces.slice().reverse()]){
    assert.deepEqual(riverSurface([1,1,18,18,18,19],tris),[1,1,7,7,13,13]);
    assert.deepEqual(riverSurface([1,2,4,7,8,9],tris),[1,2,4,7,8,9]);
  }
});
test('Nível do segundo rio continua correto após a pista recortar o primeiro',()=>{
  const first={start:0,end:9},second={start:9,end:18};
  const c={waterPolys:[{river:first},{river:second}],roadGrid:new Map([[0,[0]]]),
    segs:[{na:[0,1],nb:[0,1],ax:0,az:4,bx:12,bz:4,hw:1,wa:1,wb:1}]};
  const p=clipWater([0,1,0,12,1,0,12,1,12, 30,4,0,42,10,0,42,10,12],false,c,16,1.6,[]);
  assert.ok(first.end>9);assert.equal(first.end,second.start);
  assert.equal(riverHeight(p,first,10,4),null);
  assert.equal(riverHeight(p,first,10,6),1);
  assert.equal(riverHeight(p,second,36,2),7);
});

test('Faixas de canais usam os índices finais depois de lagos, córregos e recortes de pista',()=>{
  const quad=(x,y)=>[x,y,0,x+12,y,0,x+12,y,12,x,y,0,x+12,y,12,x,y,12];
  const road={na:[0,1],nb:[0,1],ax:0,az:4,bx:12,bz:4,hw:1,wa:1,wb:1};
  const first={start:0,end:18},last={start:36,end:54};
  const c={channels:[{river:first},{river:last}],roadGrid:new Map([[0,[0]]]),segs:[road]};
  const lake=quad(-20,90);
  const water=clipWater([...quad(0,3),...quad(20,6),...quad(40,7)],true,c,16,1.6,[],lake.length);
  const p=Float32Array.from([...lake,...water]);
  assert.equal(first.start,lake.length);assert.equal(last.end,p.length);
  assert.equal(last.start-first.end,18);
  assert.equal(riverHeight(p,first,6,4),null);
  assert.equal(riverHeight(p,first,6,8),3);
  assert.equal(riverHeight(p,last,45,6),7);
  assert.equal(riverHeight(p,last,25,6),null);
});
