import {orbitalFields,orbitalWind} from './winds.js';
// A cobertura de nuvens é um percentual do modelo meteorológico, não
// uma fotografia. A forma fina das nuvens continua a cargo do shader.
import * as THREE from 'three';

const W=24, H=13, KEY='jdm-cloud-grid-v2', HOUR=3600000;
const points=[];
for (let j=0;j<H;j++) {
  const pole=j===0 || j===H-1;
  for(let i=0;i<(pole?1:W);i++)
    points.push({lat:-90+j*15,lon:pole?0:-172.5+i*15,start:j*W+i,count:pole?W:1});
}

const valid=(cell,now)=>Number.isFinite(cell?.value) && cell.value>=0 && cell.value<=100 &&
  Number.isFinite(cell.time) && cell.time<=now+900000 && cell.time>now-HOUR;

const fresh=(cell,now)=>valid(cell,now) && now-cell.time<1800000 &&
  (!cell.wind || now-cell.wind.time<HOUR);

async function fetchBatch(batch) {
  const url='https://api.open-meteo.com/v1/forecast?latitude='+batch.map(p=>p.lat).join(',')+
    '&longitude='+batch.map(p=>p.lon).join(',')+
    '&current=cloud_cover&cell_selection=nearest&timeformat=unixtime&timezone=GMT';
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),12000);
  try {
    const extra='&hourly='+orbitalFields+'&forecast_hours=1&wind_speed_unit=ms';
    let r=await fetch(url+extra,{signal:controller.signal});
    if(r.status===400||r.status===422) r=await fetch(url,{signal:controller.signal});
    if(!r.ok) throw Error('Open-Meteo '+r.status);
    const rows=await r.json();
    // Não deslocar os dados para o meridiano seguinte se faltar um ponto.
    if(!Array.isArray(rows) || rows.length!==batch.length) return [];
    return rows.map((row,i)=>({wind:orbitalWind(row,batch[i]),value:row?.current?.cloud_cover,time:row?.current?.time*1000}));
  } finally { clearTimeout(timer); }
}

export class OrbitalWeather {
  constructor() {
    const map=this.map=new THREE.DataTexture(new Uint8Array(W*H*4),W,H);
    map.wrapS=THREE.RepeatWrapping;
    map.minFilter=map.magFilter=THREE.LinearFilter;
    map.needsUpdate=true;
    this.wind=new THREE.DataTexture(new Uint8Array(W*H*4),W,H);
    this.wind.wrapS=THREE.RepeatWrapping;
    this.wind.minFilter=this.wind.magFilter=THREE.LinearFilter;
    this.wind.needsUpdate=true;
    this.windCount=0;
    this.cells=[]; this.next=0; this.count=0;
  }
  update(enabled,now=Date.now()) {
    this.enabled=enabled;
    if(!enabled || this.pending || now<this.next) return;
    if(!this.loaded) {
      this.loaded=true;
      try {
        const saved=JSON.parse(localStorage.getItem(KEY));
        if(Array.isArray(saved) && saved.length===points.length) this.cells=saved;
      } catch { /* armazenamento privado ou indisponível */ }
    }
    this.apply(now);
    if(this.count===points.length && this.cells.every(c=>fresh(c,now))) return;
    this.pending=this.refresh(now).finally(()=>{this.pending=null;});
  }
  async refresh(now) {
    // Quatro lotes no máximo. Repetir apenas os lotes com pontos vencidos.
    const batches=[];
    for(let i=0;i<points.length;i+=70) {
      const batch=points.slice(i,i+70);
      if(batch.every((_,j)=>fresh(this.cells[i+j],now))) continue;
      batches.push(fetchBatch(batch).then(rows=>{
        rows.forEach((cell,j)=>{ if(valid(cell,now)) this.cells[i+j]=cell; });
      }));
    }
    await Promise.allSettled(batches);
    this.apply(now);
    if(this.count) {
      try { localStorage.setItem(KEY,JSON.stringify(this.cells)); } catch { /* sem armazenamento */ }
    }
  }
  // Relógio relativo evita enviar milissegundos de época para a GPU.
  elapsed(now=Date.now()) {
    return this.count ? Math.max(0,Math.min(3600,(now-this.referenceTime)/1000)) : 0;
  }
  apply(now) {
    this.referenceTime=now;
    const data=this.map.image.data;
    const wind=this.wind.image.data;
    data.fill(0);wind.fill(0);this.windCount=0;
    let expires=Infinity;
    this.count=0; this.time=Infinity;
    points.forEach(({start,count},i)=>{
      const cell=this.cells[i];
      if (!valid(cell,now)) return;
      this.count++; this.time=Math.min(this.time,cell.time);
      const w=cell.wind;
      const ok=w && Number.isFinite(w.time) && w.time<=now && now-w.time<HOUR &&
        Array.isArray(w.v) && w.v.length===3 && w.v.every(n=>Number.isFinite(n)&&Math.abs(n)<=150);
      if(ok) {this.windCount++;expires=Math.min(expires,w.time+HOUR);}
      for(let k=start;k<start+count;k++) {
        data[k*4]=Math.round(cell.value*2.55);
        // Canal verde livre. Cada unidade representa 20 s de idade,
        // com margem para a próxima amostra de 15 minutos do provedor.
        data[k*4+1]=Math.round((now-cell.time)/20000)+45;
        data[k*4+3]=255;
        if(ok) {
          // 1 m/s por unidade. O alfa permite excluir lacunas na interpolação.
          for(let j=0;j<3;j++) wind[k*4+j]=Math.max(1,Math.min(255,128+Math.round(w.v[j])));
          wind[k*4+3]=255;
        }
      }
    });
    this.map.needsUpdate=this.wind.needsUpdate=true;
    this.next=this.count===points.length ? Math.max(now+300000,this.time+1800000) : now+600000;
    if(this.count) this.next=Math.min(this.next,this.time+HOUR,expires);
  }
  get label() {
    if(!this.enabled) return 'Nuvens simuladas';
    if(!this.count) return this.pending ? 'Consultando nuvens…' : 'Nuvens simuladas · sem dados';
    return 'Nuvens · Open-Meteo '+new Date(this.time).toISOString().slice(11,16)+' UTC'+
      (this.count<points.length?' · parcial':'')+(this.windCount?' · vento em altitude':'');
  }
}
