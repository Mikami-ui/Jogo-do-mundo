// A cobertura de nuvens é um percentual do modelo meteorológico, não
// uma fotografia. A forma fina das nuvens continua a cargo do shader.
import * as THREE from 'three';

const W=24, H=13, KEY='jdm-cloud-grid-v1', HOUR=3600000;
const points=[];
for (let j=0;j<H;j++) {
  const pole=j===0 || j===H-1;
  for(let i=0;i<(pole?1:W);i++)
    points.push({lat:-90+j*15,lon:pole?0:-172.5+i*15,start:j*W+i,count:pole?W:1});
}

const valid=(cell,now)=>Number.isFinite(cell?.value) && cell.value>=0 && cell.value<=100 &&
  Number.isFinite(cell.time) && cell.time<=now+900000 && cell.time>now-HOUR;

async function fetchBatch(batch) {
  const url='https://api.open-meteo.com/v1/forecast?latitude='+batch.map(p=>p.lat).join(',')+
    '&longitude='+batch.map(p=>p.lon).join(',')+
    '&current=cloud_cover&cell_selection=nearest&timeformat=unixtime&timezone=GMT';
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),12000);
  try {
    const r=await fetch(url,{signal:controller.signal});
    if(!r.ok) throw Error('Open-Meteo '+r.status);
    const rows=await r.json();
    // Não deslocar os dados para o meridiano seguinte se faltar um ponto.
    if(!Array.isArray(rows) || rows.length!==batch.length) return [];
    return rows.map(row=>({value:row?.current?.cloud_cover,time:row?.current?.time*1000}));
  } finally { clearTimeout(timer); }
}

export class OrbitalWeather {
  constructor() {
    const map=this.map=new THREE.DataTexture(new Uint8Array(W*H*4),W,H);
    map.wrapS=THREE.RepeatWrapping;
    map.minFilter=map.magFilter=THREE.LinearFilter;
    map.needsUpdate=true;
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
    if(this.count===points.length && now-this.time<1800000) return;
    this.pending=this.refresh(now).finally(()=>{this.pending=null;});
  }
  async refresh(now) {
    // Quatro lotes no máximo. Repetir apenas os lotes com pontos vencidos.
    const batches=[];
    for(let i=0;i<points.length;i+=70) {
      const batch=points.slice(i,i+70);
      if(batch.every((_,j)=>valid(this.cells[i+j],now) && now-this.cells[i+j].time<1800000)) continue;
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
  apply(now) {
    const data=this.map.image.data;
    data.fill(0);
    this.count=0; this.time=Infinity;
    points.forEach(({start,count},i)=>{
      const cell=this.cells[i];
      if (!valid(cell,now)) return;
      this.count++; this.time=Math.min(this.time,cell.time);
      for(let k=start;k<start+count;k++) {
        data[k*4]=Math.round(cell.value*2.55);
        data[k*4+3]=255;
      }
    });
    this.map.needsUpdate=true;
    this.next=this.count===points.length ? Math.max(now+300000,this.time+1800000) : now+600000;
    if(this.count) this.next=Math.min(this.next,this.time+HOUR);
  }
  get label() {
    if(!this.enabled) return 'Nuvens simuladas';
    if(!this.count) return this.pending ? 'Consultando nuvens…' : 'Nuvens simuladas · sem dados';
    return 'Nuvens · Open-Meteo '+new Date(this.time).toISOString().slice(11,16)+' UTC'+
      (this.count<points.length?' · parcial':'');
  }
}
