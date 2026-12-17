// Ensaio opcional da prévia. Nunca interpreta o brilho da imagem terrestre.
import * as THREE from 'three';
const ROOT='https://gibs.earthdata.nasa.gov/';
const W=1440,H=720,DAY=86400000;
const key=(r,g,b)=>(r<<16)|(g<<8)|b;

export function palette(entries) {
  const list=[];
  for (const e of entries) {
    if(e.nodata==='true'||e.transparent==='true'||!e.value||!e.rgb) continue;
    const rgb=e.rgb.split(',').map(Number);
    if(rgb.length!==3||!rgb.every(v=>Number.isInteger(v)&&v>=0&&v<256)) continue;
    const values=e.value.replace(/[\[\]()]/g,'').split(',').map(Number);
    if(!values.every(Number.isFinite)||values.length>2||Math.min(...values)<0) continue;
    list.push([key(...rgb),values]);
  }
  const max=list.reduce((m,[,v])=>Math.max(m,...v),0);
  if(![1,100].includes(max)) throw Error('Escala MODIS desconhecida');
  const result=new Map();
  for(const [color,v] of list) {
    const mean=(v[0]+v[v.length-1])/(2*max);
    result.set(color,result.has(color)?null:Math.round(255*mean));
  }
  if(result.size<2) throw Error('Legenda incompleta');
  return result;
}

export function classify(pixels,table,out) {
  let valid=0,unknown=0;
  for(let i=0;i<pixels.length;i+=4) {
    if(out[i+3] || pixels[i+3]!==255) continue;
    const c=table.get(key(pixels[i],pixels[i+1],pixels[i+2]));
    if(c==null) {unknown++; continue;}
    out[i]=c; out[i+3]=255; valid++;
  }
  return {valid,unknown};
}

async function get(path,type) {
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),15000);
  try {
    const r=await fetch(ROOT+path,{signal:controller.signal,mode:'cors'});
    if(!r.ok) throw Error('GIBS '+r.status);
    if(type==='xml') return await r.text();
    if(!r.headers.get('content-type')?.includes('image/png')) throw Error('Formato GIBS');
    return await r.blob();
  } finally { clearTimeout(timeout); }
}

async function legend(layer) {
  const xml=await get('colormaps/v1.3/'+layer+'.xml','xml');
  const doc=new DOMParser().parseFromString(xml,'application/xml');
  return palette(Array.from(doc.querySelectorAll('ColorMapEntry'),el=>Object.fromEntries(
    Array.from(el.attributes,a=>[a.name,a.value]))));
}

async function observe(layer,date,data,table) {
  // Uma única grade global em coordenadas geográficas, sem emendas XYZ.
  const path='wms/epsg4326/best/wms.cgi?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS='+layer+
    '&SRS=EPSG:4326&BBOX=-180,-90,180,90&WIDTH='+W+'&HEIGHT='+H+'&FORMAT=image/png&TRANSPARENT=TRUE&TIME='+date+'&STYLES=';
  const img=await createImageBitmap(await get(path,'png'),{colorSpaceConversion:'none'});
  try {
    if(img.width!==W||img.height!==H) throw Error('Grade GIBS');
    const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
    const ctx=canvas.getContext('2d');
    ctx.drawImage(img,0,0);
    return classify(ctx.getImageData(0,0,W,H).data,table,data);
  } finally {img.close();}
}

export class Modis {
  update(active,now=Date.now()) {
    if(this.date && now-Date.parse(this.date)>=2*DAY) {
      this.texture.dispose(); this.texture=null; this.date=null;
    }
    if(!active||this.pending||now<this.next) return;
    this.next=now+3600000;
    this.pending=this.load(now).catch(()=>{}).finally(()=>{this.pending=null;});
  }
  async load(now) {
    const layers=['MODIS_Terra_Cloud_Fraction_Day','MODIS_Terra_Cloud_Fraction_Night'];
    const tables=await Promise.allSettled(layers.map(legend));
    for(const ms of [now,now-DAY]) {
      const date=new Date(ms).toISOString().slice(0,10);
      const data=new Uint8Array(W*H*4);
      const sources=[];
      let count=0;
      for(const [i,layer] of layers.entries()) {
        if(tables[i].status!=='fulfilled') continue;
        try {
          const stats=await observe(layer,date,data,tables[i].value);
          if(stats.valid) { count+=stats.valid; sources.push({layer,...stats}); }
        } catch { /* uma passagem ausente não invalida a outra */ }
      }
      if(!count) continue;
      const texture=new THREE.DataTexture(data,W,H);
      texture.flipY=true; texture.wrapS=THREE.RepeatWrapping;
      texture.minFilter=texture.magFilter=THREE.LinearFilter;texture.needsUpdate=true;
      this.texture?.dispose();
      Object.assign(this,{texture,date,sources,count});
      return;
    }
  }
  get label() {
    if(!this.date) return this.pending?'Consultando MODIS':'MODIS indisponível';
    return 'MODIS · '+this.date+' UTC'+(this.count<W*H?' · parcial':'');
  }
}
