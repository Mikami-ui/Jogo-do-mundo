// Metros na base tangente do World. As tags opcionais dependem do provedor MVT.
const estimates={motorway:7.3,trunk:7.4,primary:7.4,secondary:7.2,tertiary:7,minor:6.4,service:3.6,busway:6.8};
const enabled=v=>v!=null && !['0','false','no',''].includes(String(v));
export const isTunnel=p=>p.brunnel==='tunnel'||enabled(p.tunnel);
export const isBridge=p=>p.brunnel==='bridge'||enabled(p.bridge);
export function metres(value) {
  const text=String(value??'').trim().replace(',','.');
  const ft=text.match(/^(\d+)\s*'\s*(\d+(?:\.\d+)?)\s*"$/);
  if(ft && +ft[2]<12) return (+ft[1]*12 + +ft[2])*.0254;
  const m=text.match(/^(\d+(?:\.\d+)?)\s*(m|cm|ft|feet|'|in|")?$/i);
  if(!m||!(+m[1]>0)) return null;
  return +m[1]*({cm:.01,ft:.3048,feet:.3048,"'":.3048,in:.0254,'"':.0254}[m[2]?.toLowerCase()]??1);
}
function lanes(v) {return /^([1-9]|1[0-6])$/.test(String(v))?+v:0;}
export function roadProfile(p) {
  const cl=p.class;
  if(isTunnel(p)) return null;
  if(cl==='rail'||cl==='pier') return {width:cl==='rail'?2.6:4,source:cl,tags:p,lanes:0};
  if(!Object.hasOwn(estimates,cl)) return null;
  const type=p.highway||p.subclass;
  const ramp=enabled(p.ramp)||/_link$/.test(type);
  const one=enabled(p.oneway) || (p.oneway==null && (cl==='motorway'||p.junction==='roundabout'));
  const express=cl==='motorway'||cl==='trunk';
  const split=['forward','backward'].map(d=>lanes(p['lanes:'+d]));
  const both=lanes(p['lanes:both_ways']);
  const raw=p['width:lanes']?.toString().split('|').map(metres);
  const count=lanes(p.lanes) || (split.every(Boolean)||one ? Math.min(16,split[0]+split[1]+both):0);
  const widths=raw && (!count||raw.length===count) && raw.length<=16 && raw.every(w=>w>=1.8&&w<=6) ? raw:null;
  let n=count||widths?.length||0;
  const lane=express ? (p.country==='US'?3.6576:3.6) : cl==='minor'?3.2:cl==='service'?3:3.5;
  const explicit=metres(p.width);
  let width,source;
  if(explicit>=1.5 && explicit<=60 && (!n || explicit/n>=1.6)) {
    width=explicit;source='width';
  } else if(widths) { width=widths.reduce((a,b)=>a+b);source='width:lanes'; }
  else if(n) { width=lane*n;source='lanes'; }
  else {
    source='class';
    width=p.service==='alley'||type==='living_street'?3.2 : ramp?4 :
      cl==='service' && p.service==='industrial'&&!one?7 : one && !express ? 3.8 : estimates[cl];
  }
  // A largura total pode incluir faixas laterais. Só descontar medidas
  // conhecidas, sem somar esses elementos à circulação estimada.
  if(source==='width') {
    let sides=0;
    for(const side of ['left','right']) for(const part of ['shoulder','parking']) {
      const tag=p[part+':'+side]??p[part+':both']??p[part];
      if(tag==='no'||tag==='separate'||tag==='street_side'||tag==='off_street') continue;
      sides+=metres(p[part+':'+side+':width']??p[part+':both:width'])||0;
    }
    if(width-sides>=Math.max(2,n*1.8)) width-=sides;
  }
  if(!n) n=width>=6?2:1;
  // A faixa útil não recebe a largura de acostamentos, estacionamento ou calçadas.
  // As tags brutas ficam disponíveis, inclusive limites legais distintos da geometria.
  return {width,lanes:n,one,source,tags:p,layer:Number(p.layer)||0,
    maxheight:metres(p.maxheight),maxwidth:metres(p.maxwidth),maxlength:metres(p.maxlength)};
}
export function hasWalk(p,side) {
  const dir=side>0?'right':'left',tag=p['sidewalk:'+dir]??p['sidewalk:both'];
  if(tag!=null) return enabled(tag)&&tag!=='separate';
  return p.sidewalk==null||['both','yes',dir].includes(p.sidewalk);
}

// Distância ao contorno das construções da grade já construída. Só reduz
// estimativas, nunca muda uma medida explícita, um prédio ou o eixo OSM.
export function availableWidth(profile,lines,scale,grid) {
  const width=profile.width;
  if(!grid.size||profile.source!=='class'||isBridge(profile.tags)) return width;
  let limit=width/2;
  for(const line of lines) for(let i=1;i<line.length;i++) {
    const [x,z]=line[i-1].map(v=>v*scale), dx=line[i][0]*scale-x,dz=line[i][1]*scale-z;
    const len=Math.hypot(dx,dz);
    if(!len) continue;
    const pad=limit+2;
    const seen=new Set();
    for(let u=Math.floor((x+Math.min(0,dx)-pad)/32);u<=Math.floor((x+Math.max(0,dx)+pad)/32);u++)
      for(let v=Math.floor((z+Math.min(0,dz)-pad)/32);v<=Math.floor((z+Math.max(0,dz)+pad)/32);v++) {
        const records=grid.get(u*4096+v);
        if(!records) continue;
        for(const rec of records) {
          if(rec.det||rec.minH>1||seen.has(rec)) continue;
          seen.add(rec);
          const ring=rec.rings[0];
          // Cortar cada fachada pelos planos das extremidades do segmento.
          let prev=ring.at(-1), a=((prev[0]-x)*dx+(prev[1]-z)*dz)/len, b=((prev[1]-z)*dx-(prev[0]-x)*dz)/len;
          for(const [px,pz] of ring) {
            const c=((px-x)*dx+(pz-z)*dz)/len, d=((pz-z)*dx-(px-x)*dz)/len;
            if(Math.min(a,c)<=len && Math.max(a,c)>=0 && b*d>0) {
              const at=t=>b+(d-b)*Math.max(0,Math.min(1,t));
              const reach=c===a ? Math.min(Math.abs(b),Math.abs(d)) :
                Math.min(Math.abs(at(-a/(c-a))),Math.abs(at((len-a)/(c-a))));
              if(reach>=1.5) limit=Math.min(limit,reach-.25);
            }
            a=c;b=d;
          }
        }
      }
  }
  return limit*2;
}

// Bissetriz das direções unitárias, independente do comprimento dos segmentos.
// Limitar a extensão no canto e preservar curvas reais muito apertadas.
export function crossSection(pts,i,half) {
  const p=pts[i],a=pts[i-1]||p,b=pts[i+1]||p;
  let ux=p[0]-a[0],uz=p[1]-a[1],vx=b[0]-p[0],vz=b[1]-p[1];
  const la=Math.hypot(ux,uz),lb=Math.hypot(vx,vz);
  if(!la||!lb) return [-(uz+vz)/(la+lb||1),(ux+vx)/(la+lb||1)];
  ux/=la;uz/=la;vx/=lb;vz/=lb;
  const l=Math.hypot(ux+vx,uz+vz);
  if(l<1e-5) return [-uz,ux];
  const m=Math.min(2/l,1.35,Math.hypot(1,.8*Math.min(la,lb)/half))/l;
  return [-(uz+vz)*m,(ux+vx)*m];
}

// Afinar apenas a ponta mais larga de duas vias alinhadas no mesmo nível.
export function transitions(lines) {
  const ends=new Map();
  for(const l of lines) {
    if(l.bridge||l.cl==='rail') continue;
    for(const i of [0,l.pts.length-1]) {
      const k=l.pts[i].join('/')+'/'+l.profile.layer;
      if(!ends.has(k)) ends.set(k,[]);
      ends.get(k).push([l,i]);
    }
  }
  for(const pair of ends.values()) {
    if(pair.length!==2) continue;
    const [[a,i],[b,j]]=pair;
    if(a===b||a.hw===b.hw||Math.abs(a.ys[i]-b.ys[j])>.25) continue;
    const dot=(a.ns[i][0]*b.ns[j][0]+a.ns[i][1]*b.ns[j][1])*(i?1:-1)*(j?1:-1);
    if(dot>-.9) continue;
    const [wide,start]=a.hw>b.hw?[a,i]:[b,j];
    if(wide.profile.source==='width') continue;
    const delta=Math.abs(a.hw-b.hw),run=Math.min(24,Math.max(9,delta*6));
    if(wide.cum.at(-1)<run) continue;
    wide.widths??=wide.pts.map(()=>wide.hw);
    for(let q=start;q>=0&&q<wide.pts.length;q+=start?-1:1) {
      const t=Math.abs(wide.cum[q]-wide.cum[start])/run;
      if(t>=1) break;
      wide.widths[q]=Math.min(wide.widths[q],wide.hw-delta*(1-t));
    }
  }
}

// Interseção vertical com as mesmas duas faces usadas para desenhar o piso.
function triangle(x,z,ax,az,ay,bx,bz,by,cx,cz,cy) {
  const det=(bx-ax)*(cz-az)-(bz-az)*(cx-ax);
  if(Math.abs(det)<1e-9) return null;
  const u=((x-ax)*(cz-az)-(z-az)*(cx-ax))/det;
  const v=((bx-ax)*(z-az)-(bz-az)*(x-ax))/det;
  return u>=-1e-6 && v>=-1e-6 && u+v<=1.000001 ? ay+(by-ay)*u+(cy-ay)*v : null;
}
export function pavement(s,x,z) {
  const {ax,az,bx,bz,ya,yb}=s;
  const axo=s.na[0]*s.wa,azo=s.na[1]*s.wa,bxo=s.nb[0]*s.wb,bzo=s.nb[1]*s.wb;
  const al=ya+(s.la?.[0]||0),ar=ya+(s.la?.[1]||0),bl=yb+(s.lb?.[0]||0),br=yb+(s.lb?.[1]||0);
  return triangle(x,z,ax-axo,az-azo,al,ax+axo,az+azo,ar,bx+bxo,bz+bzo,br)
      ?? triangle(x,z,ax-axo,az-azo,al,bx+bxo,bz+bzo,br,bx-bxo,bz-bzo,bl);
}

// Só inferir o vão no cruzamento efetivo de eixos dentro da célula.
// Não mudar os apoios nem criar uma rampa curta para acomodar uma carreta.
export function fitOverpasses(lines,segments,grid,cell) {
  for(const l of lines) {
    if(!l.bridge||l.cl==='pier'||l.cl==='rail'||l.custom||l.profile.tags.maxheight!=null) continue;
    const len=l.cum.at(-1);
    if(len<100) continue;
    for(let i=1;i<l.pts.length;i++) {
      const a=segments[l.s0+i-1],ux=a.bx-a.ax,uz=a.bz-a.az;
      const nearby=grid.get(Math.floor((a.ax+a.bx)/2/cell)*4096+Math.floor((a.az+a.bz)/2/cell));
      for(const idx of nearby||[]) {
        const b=segments[idx];
        if(b.br||b.rail||b.profile.tags.maxheight!=null||b.profile.layer>=(l.profile.layer||1)) continue;
        const vx=b.bx-b.ax,vz=b.bz-b.az,det=ux*vz-uz*vx;
        if(Math.abs(det)<.01) continue;
        const x=b.ax-a.ax,z=b.az-a.az;
        const t=(x*vz-z*vx)/det,u=(x*uz-z*ux)/det;
        if(t<0||t>1||u<0||u>1) continue;
        const center=l.cum[i-1]+t*(l.cum[i]-l.cum[i-1]);
        const span=(b.hw+1)*Math.hypot(ux,uz)*Math.hypot(vx,vz)/Math.abs(det)+9;
        const height=b.ya+(b.yb-b.ya)*u+4.9+1.03;
        const left=center-span,right=len-center-span;
        if(height<=Math.max(l.ys[0],l.ys.at(-1))||Math.min(left,right)<1||height-l.ys[0]>.10*left||height-l.ys.at(-1)>.10*right) continue;
        for(let k=1;k<l.ys.length-1;k++) {
          const d=l.cum[k],y=Math.min(height,l.ys[0]+(height-l.ys[0])*d/left,l.ys.at(-1)+(height-l.ys.at(-1))*(len-d)/right);
          l.ys[k]=Math.max(l.ys[k],y);
        }
      }
    }
  }
}
