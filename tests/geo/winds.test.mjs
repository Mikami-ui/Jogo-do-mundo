import {test} from 'node:test';
import assert from 'node:assert/strict';
import {windVector,windProfile,localWind,orbitalWind,levels} from '../../src/winds.js';
import {OrbitalWeather} from '../../src/orbitalWeather.js';
import {fetchWeather} from '../../src/services.js';
const now=Date.UTC(2026,11,14,8);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b);
function sample(dir=270) {
  const hourly={time:[now/1000],cloud_cover_low:[20],cloud_cover_mid:[60],cloud_cover_high:[20]};
  const hourly_units={};
  for(const [i,l] of levels.entries()) {
    hourly['wind_speed_'+l+'hPa']=[10*(i+1)];
    hourly['wind_direction_'+l+'hPa']=[dir];
    hourly_units['wind_speed_'+l+'hPa']='m/s';
  }
  return {current:{cloud_cover:70,time:now/1000},hourly,hourly_units};
}
test('Vento meteorológico, calmaria e interpolação vertical sem inverter a direção',()=>{
  near(windVector(10,0).z,10);near(windVector(10,90).x,-10);
  assert.equal(windVector(null,0),null);assert.equal(windVector(3,361),null);
  assert.deepEqual(windVector(0,null),{x:0,z:0});
  const row=sample();
  row.hourly.wind_speed_850hPa=[36];row.hourly_units.wind_speed_850hPa='km/h';
  const w=windProfile(row,0);
  near(localWind(w,1550-50).x,10);near(localWind(w,3500).x,15);
  near(localWind(w,10400).x,30);
  assert.equal(localWind([null,null,null],800),null);
});
test('A cobertura por nível pondera o vento na esfera e respeita o antimeridiano',()=>{
  const row=sample();
  const at=lon=>orbitalWind(row,{lat:0,lon}).v;
  near(at(0)[1],20);near(at(180)[1],-20);near(at(180)[0],at(-180)[0]);
  row.hourly.cloud_cover_mid=[0];row.hourly.cloud_cover_high=[0];
  near(at(0)[1],10);row.hourly.cloud_cover_low=[null];
  assert.equal(orbitalWind(row,{lat:0,lon:0}),null);
});
test('Quatro lotes existentes carregam cobertura e vento, polos contínuos, expiração e falha',async t=>{
  const w=new OrbitalWeather();let calls=0;
  t.mock.method(globalThis,'fetch',async url=>{
    if(++calls>4)throw Error('offline');
    const q=new URL(url).searchParams;
    assert.equal(q.get('forecast_hours'),'1');assert.ok(q.get('hourly').includes('wind_direction_250hPa'));
    return Response.json(q.get('latitude').split(',').map(()=>sample()));
  });
  w.update(true,now);await w.pending;
  assert.equal(calls,4);assert.equal(w.windCount,266);assert.equal(w.count,266);
  const data=w.wind.image.data;
  for(let i=0;i<24;i++)assert.deepEqual([...data.slice(i*4,i*4+4)],[128,148,128,255]);
  w.update(true,now+3600001);await w.pending;
  assert.equal(w.windCount,0);assert.ok(data.every(x=>!x));
});
test('Sem variáveis de altitude o jogo preserva o clima local original',async t=>{
  let calls=0;
  t.mock.method(globalThis,'fetch',async url=>{
    if(++calls===1)return new Response('',{status:400});
    assert.ok(!url.includes('hPa'));
    return Response.json({current:{weather_code:3,wind_speed_10m:9},hourly:{time:[now/1000]}});
  });
  const w=await fetchWeather(-29,-51);assert.equal(w.wind,9);assert.equal(w.code,3);
  assert.deepEqual(w.upperWinds,[null,null,null]);
});
test('Uma nova hora troca o vento mesmo se a cobertura ainda estiver fresca',async t=>{
  const w=new OrbitalWeather();let calls=0;
  t.mock.method(globalThis,'fetch',async url=>{
    const q=new URL(url).searchParams;
    const row=sample(calls++<4?270:90);
    row.hourly.time[0]+=calls<=4?0:3600;
    row.current.time+=(calls<=4?2700:3600);
    return Response.json(q.get('latitude').split(',').map(()=>row));
  });
  w.update(true,now+2700000);await w.pending;
  assert.equal(w.wind.image.data[1],148);
  w.update(true,now+3600000);await w.pending;
  assert.equal(calls,8);assert.equal(w.wind.image.data[1],108);
});
