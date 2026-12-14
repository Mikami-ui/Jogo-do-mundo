// Georreferenciamento puro. Não supõe que os traçados reais foram carregados.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {Frame,RE} from '../../../src/geo.js';
import {climateAt} from '../../../src/climate.js';
import {sweep} from './sweep.mjs';
const result={};
for(const group of ['vias','agua']){
  const points=JSON.parse(readFileSync(new URL('./acesso-'+group+'.json',import.meta.url)));
  delete points.openfreemap;
  result[group]={};
  for(const [name,{lat,lon}] of Object.entries(points)){
    const frame=new Frame(lat,lon);
    const rad=Math.PI/180;
    let maxError=0;
    for(const width of [3,6.4,7.4,14,21]) {
      const a=frame.toLatLon(-width/2,0),b=frame.toLatLon(width/2,0);
      const geo=2*RE*Math.asin(Math.cos(lat*rad)*Math.sin((b.lon-a.lon)*rad/2));
      maxError=Math.max(maxError,Math.abs(geo-width));
    }
    assert.ok(maxError<1e-6);
    const w=climateAt(lat,lon);
    result[group][name]={maxError,arid:(w.deserto||0)+(w.estepe||0)+(w.semiarido||0)>=.5};
  }
}
assert.equal(result.agua.Aeroporto.arid,false);
result.curves=[];
for(const name of ['bus','trailer','long'])for(const r of [14,35,100,200])for(const degrees of [90,360])
  result.curves.push({name,r,degrees,...sweep(name,r,degrees*Math.PI/180)});
console.log(JSON.stringify(result,null,2));
