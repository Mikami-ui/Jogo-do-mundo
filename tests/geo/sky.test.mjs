import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OrbitalWeather } from '../../src/orbitalWeather.js';

const now=Date.UTC(2026,5,2,12);
function response(url,clouds) {
  const params=new URL(url).searchParams;
  assert.equal(params.get('current'),'cloud_cover');
  const lat=params.get('latitude').split(',').map(Number);
  const lon=params.get('longitude').split(',').map(Number);
  assert.equal(lat.length,lon.length);
  assert.ok(lat.length<=70);
  return Response.json(lat.map((v,i)=>({current:{cloud_cover:clouds(v,lon[i]),time:now/1000}})));
}

test('Nuvens orbitais usam células geográficas, polos contínuos, hora UTC e cache',async t=>{
  const w=new OrbitalWeather();
  let calls=0;
  t.mock.method(globalThis,'fetch',async url=>{
    calls++;
    return response(url,(lat,lon)=>Math.abs(lat)===90 ? (lat>0?100:0) : (lon>0?75:25));
  });
  w.update(false,now);
  assert.equal(calls,0);
  w.update(true,now);
  w.update(true,now);
  await w.pending;
  assert.equal(calls,4);
  assert.equal(w.count,266);
  assert.equal(w.label,'Nuvens · Open-Meteo 12:00 UTC');
  const sample=(i,j)=>w.map.image.data[(j*24+i)*4];
  for(let i=0;i<24;i++) {
    assert.equal(sample(i,0),0);
    assert.equal(sample(i,12),255);
    assert.equal(sample(i,6),i<12?64:191);
  }
  w.update(false,now+30000);
  assert.equal(w.label,'Nuvens simuladas');
  w.update(true,now+60000);
  assert.equal(calls,4);
});

test('Dados ausentes ou vencidos não viram céu limpo nem continuam marcados como atuais',async t=>{
  const w=new OrbitalWeather();
  let calls=0;
  t.mock.method(globalThis,'fetch',async url=>{
    calls++;
    if (calls===1 || calls>4) throw Error('offline');
    return response(url,(lat,lon)=>lon>0 ? null : 0);
  });
  w.update(true,now); await w.pending;
  const alpha=(i,j)=>w.map.image.data[(j*24+i)*4+3];
  assert.match(w.label,/parcial/);
  assert.equal(alpha(0,0),0);
  assert.equal(alpha(3,7),255);
  assert.equal(alpha(18,7),0);
  w.update(true,now+3600001); await w.pending;
  assert.equal(w.count,0);
  assert.equal(alpha(3,7),0);
  assert.match(w.label,/sem dados/);
});

test('Transporte orbital conserva a idade de cada amostra e exclui lacunas',()=>{
  const w=new OrbitalWeather();
  w.cells=[{time:now-900000,value:65},{time:now+900000,value:0},null];
  w.apply(now);
  const data=w.map.image.data;
  const age=(i,at)=>Math.max(0,w.elapsed(at)+20*(data[i*4+1]-45));
  assert.equal(age(0,now+10000),910);
  assert.equal(age(24,now+10000),0);
  assert.equal(data[25*4+3],0);
  w.apply(now+300000);
  assert.equal(age(0,now+300000),1200);
  assert.equal(w.elapsed(now+9000000),3600);
});
