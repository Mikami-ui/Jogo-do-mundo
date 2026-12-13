import {test} from 'node:test';
import assert from 'node:assert/strict';
import {palette,classify,Modis} from '../../src/modis.js';
test('MODIS só aceita cores identificadas, sem inferir pela claridade',()=>{
  const lut=palette([{value:'[0]',rgb:'255,255,255'},{value:'[1]',rgb:'0,0,0'},
    {value:'[0.2,0.4)',rgb:'0,255,0'},{value:'[0.5]',nodata:'true',rgb:'255,0,0'}]);
  const out=new Uint8Array(24);
  const p=new Uint8Array([255,255,255,255, 0,0,0,255, 0,255,0,255, 255,0,0,255, 255,255,255,0, 1,2,3,255]);
  assert.deepEqual(classify(p,lut,out),{valid:3,unknown:2});
  assert.deepEqual([...out.filter((_,i)=>i%4===3)],[255,255,255,0,0,0]);
  assert.equal(out[0],0); assert.equal(out[4],255);assert.equal(out[8],77);
  p.fill(0);p[3]=p[15]=255;
  assert.equal(classify(p,lut,out).valid,1);assert.equal(out[0],0);assert.equal(out[12],255);
  assert.throws(()=>palette([{value:'[4]',rgb:'0,0,0'}]));
});
test('Falha de rede não cria observações e não repete a cada quadro',async t=>{
  let calls=0;
  t.mock.method(globalThis,'fetch',async()=>{calls++;throw Error('offline');});
  const m=new Modis();m.update(false);assert.equal(calls,0);
  m.update(true);await m.pending;m.update(true);assert.equal(calls,2);assert.ok(!m.texture);
});
