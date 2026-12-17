import {halfWidth} from './waterways.js';
// Metros na base tangente do World. As tags opcionais dependem do provedor MVT.
const estimates={motorway:7.5,trunk:8,primary:8.8,secondary:8.2,tertiary:7.8,minor:7.4,service:3.6,busway:7.4};
// A comparação é por URL e não grava preferências. Medidas explícitas,
// acessos estreitos e obras de arte não participam do alargamento.
const targets={motorway:9.4,trunk:10,primary:12,secondary:11,tertiary:10,minor:9.5,busway:9};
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
export function roadProfile(p,wide=false) {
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
  const lane=express ? (p.country==='US'?3.6576:3.6) : cl==='service'?3:cl==='primary'?3.7:3.5;
  const explicit=metres(p.width);
  let width,source;
  if(explicit>=1.5 && explicit<=60 && (!n || explicit/n>=1.6)) {
    width=explicit;source='width';
  } else if(widths) { width=widths.reduce((a,b)=>a+b);source='width:lanes'; }
  else if(n) { width=lane*n;source='lanes'; }
  else {
    source='class';
    width=p.service==='alley'||type==='living_street'||p.narrow==='yes'?3.2 : ramp?4 :
      p.service==='industrial'&&!one?8.5 :
      one && !express ? (cl==='primary'||cl==='secondary'?4.5:cl==='minor'?4.2:3.8) : estimates[cl];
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
  const original=width;
  const industrial=p.service==='industrial'&&!one;
  const fixed=ramp || isBridge(p) || p.narrow==='yes' || p.service==='alley' ||
    type==='living_street' || p.junction==='roundabout' || p.hgv==='no' ||
    ['private','no'].includes(p.access) || metres(p.maxwidth)!=null || p.layer<0;
  if(!fixed && (targets[cl]||industrial)) {
    if(source==='class' && (!one||express))
      width=wide ? original*2 : industrial ? 13 : targets[cl];
    else if(source==='lanes' && n>=2)
      width=Math.max(width,n*(wide?5:4.5));
  }
  // A faixa útil não recebe a largura de acostamentos, estacionamento ou calçadas.
  // As tags brutas ficam disponíveis, inclusive limites legais distintos da geometria.
  return {width,original,lanes:n,one,source,tags:p,layer:Number(p.layer)||0,
    maxheight:metres(p.maxheight),maxwidth:metres(p.maxwidth),maxlength:metres(p.maxlength)};
}
export function hasWalk(p,side) {
  const dir=side>0?'right':'left',tag=p['sidewalk:'+dir]??p['sidewalk:both'];
  if(tag!=null) return enabled(tag)&&tag!=='separate';
  return p.sidewalk==null||['both','yes',dir].includes(p.sidewalk);
}

// Distância da fachada à faixa de asfalto, projetada na direção do
// segmento. A grade já está em metros locais. A margem inclui o passeio
// quando ele existe. O limite é local, nunca o mínimo de um bloco inteiro.
function facadeLimit(a,b,grid,half,left,right,start,end,original) {
  const [x,z]=a, dx=b[0]-x,dz=b[1]-z, len=Math.hypot(dx,dz);
  if(!len) return half;
  const reachLimit=half+Math.max(left,right)+.25;
  const pad=reachLimit*(start||end?1.35:1);
  const x0=Math.floor((Math.min(x,b[0])-pad)/32),x1=Math.floor((Math.max(x,b[0])+pad)/32);
  const z0=Math.floor((Math.min(z,b[1])-pad)/32),z1=Math.floor((Math.max(z,b[1])+pad)/32);
  const ux=dx/len,uz=dz/len;
  // O canto externo da bissetriz pode ir além da ponta do eixo.
  const low=start?-reachLimit*Math.abs(ux*start[0]+uz*start[1]):0;
  const high=len+(end?reachLimit*Math.abs(ux*end[0]+uz*end[1]):0);
  let limit=half;
  for(let i=x0;i<=x1;i++) for(let j=z0;j<=z1;j++) {
    const records=grid.get(i*4096+j);
    if(!records) continue;
    for(const rec of records) {
      if(rec.minH>1) continue;
      const small=rec.det && rec.area<20;
      if(small && half<=original) continue;
      const ring=rec.rings[0],prev=ring.at(-1);
      let u=(prev[0]-x)*ux+(prev[1]-z)*uz,v=(prev[1]-z)*ux-(prev[0]-x)*uz;
      for(const p of ring) {
        const t=(p[0]-x)*ux+(p[1]-z)*uz,d=(p[1]-z)*ux-(p[0]-x)*uz;
        if(Math.min(u,t)<=high && Math.max(u,t)>=low) {
          if(v*d<=0) {
            // Conflito de origem. Não ampliar nem deslocar a construção.
            limit=Math.min(limit,original);
            u=t;v=d;continue;
          }
          let reach=Math.min(Math.abs(v),Math.abs(d));
          if(reach<pad && t!==u) {
            const at=k=>v+(d-v)*Math.max(0,Math.min(1,(k-u)/(t-u)));
            reach=Math.min(Math.abs(at(low)),Math.abs(at(high)));
          }
          // Se o eixo já atravessa uma detecção, não tentar solucionar
          // um erro de posição criando uma pista de largura zero.
          if(reach<1.5) limit=Math.min(limit,original);
          else if(reach<pad)
            limit=Math.min(limit,Math.max(small?original:1.25,reach-.25-(v<0?left:right)));
        }
        u=t;v=d;
      }
    }
  }
  return limit;
}

// Os mesmos pontos de até 9 m usados no desenho alimentam o corte no
// terreno. Limites de fachadas valem nas duas pontas, inclusive em curvas.
export function sampleRoad(profile,line,scale,grid,walk=0) {
  const pts=[],half=profile.width/2;
  const corners=[];
  for(const p of line) {
    const a=pts.at(-1),x=p[0]*scale,z=p[1]*scale;
    if(a) {
      const dx=x-a[0],dz=z-a[1];
      if(!dx&&!dz) continue;
      if(pts.length>1) corners.push(pts.length-1);
      const n=Math.min(120,Math.ceil(Math.hypot(dx,dz)/9));
      for(let k=1;k<n;k++) pts.push([a[0]+dx*k/n,a[1]+dz*k/n]);
    }
    pts.push([x,z]);
  }
  const tags=profile.tags;
  if(!grid.size || !['class','lanes'].includes(profile.source) || isBridge(tags)) return {pts};
  const sidewalk=['minor','primary','secondary','tertiary'].includes(tags.class)?walk:0;
  const left=hasWalk(tags,-1)?sidewalk:0, right=hasWalk(tags,1)?sidewalk:0;
  const normals=[];
  for(const i of corners) if(i>0) normals[i]=crossSection(pts,i,half);
  let widths;
  for(let i=1;i<pts.length;i++) {
    const limit=facadeLimit(pts[i-1],pts[i],grid,half,left,right,normals[i-1],normals[i],(profile.original??profile.width)/2);
    if(limit>=half) continue;
    widths??=pts.map(()=>half);
    widths[i-1]=Math.min(widths[i-1],limit);
    widths[i]=limit;
  }
  smoothWidths(pts,widths);
  return {pts,widths};
}

function smoothWidths(pts,widths) {
  // Reabrir o corredor de forma gradual, no máximo 1 m por 8 m de cada lado.
  if(widths) for(const step of [1,-1]) {
    for(let i=step>0?1:pts.length-2;i>=0&&i<pts.length;i+=step) {
      const a=pts[i],b=pts[i-step];
      widths[i]=Math.min(widths[i],widths[i-step]+Math.hypot(a[0]-b[0],a[1]-b[1])/8);
    }
  }
}

// Índice temporário por bloco. Usa os mesmos eixos OSM, sem solicitações
// extras. Preservar o canteiro entre pistas separadas e a margem de água.
export function limitExpansion(profiles,layers,size,walk) {
  const grid=new Map(),cell=32;
  function add(a,b,margin,profile,line) {
    const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
    if(!len) return;
    const edge={a,b,margin,profile,line,ux:dx/len,uz:dz/len};
    const n=Math.ceil(len/cell);
    // Divisão só para o índice, inclusive em costas com diagonais longas.
    for(let k=0;k<n;k++) {
      const x=a[0]+dx*(k+.5)/n,z=a[1]+dz*(k+.5)/n;
      const pad=margin+len/(2*n);
      for(let i=Math.floor((x-pad)/cell);i<=Math.floor((x+pad)/cell);i++)
        for(let j=Math.floor((z-pad)/cell);j<=Math.floor((z+pad)/cell);j++){
          const key=i*4096+j;
          let list=grid.get(key);
          if(!list) grid.set(key,list=[]);
          if(list.at(-1)!==edge) list.push(edge);
        }
    }
  }
  let needed=false;
  for(const p of profiles.values()) if(p.width>p.original) {needed=true;break;}
  if(!needed) return;
  for(const p of profiles.values()) {
    if(isBridge(p.tags)||p.source==='pier') continue;
    for(const line of p.samples) for(let i=1;i<line.pts.length;i++)
      add(line.pts[i-1],line.pts[i],p.width/2,p,line);
  }
  for(const name of ['water','waterway']) {
    const layer=layers[name];
    if(!layer) continue;
    const scale=size/layer.extent;
    for(const ft of layer.features) {
      const linear=name==='waterway';
      const margin=linear?(ft.hwMax??halfWidth(ft.props)):0;
      if(isTunnel(ft.props)||ft.props.intermittent===1&&linear||linear&&!margin) continue;
      for(const ring of ft.geom) {
        let a=linear?null:ring.at(-1)?.map(v=>v*scale);
        for(const pt of ring) {
          const b=[pt[0]*scale,pt[1]*scale];
          if(a) add(a,b,margin,null,null);
          a=b;
        }
      }
    }
  }
  const seen=new Set();
  for(const p of profiles.values()) {
    if(!(p.width>p.original)) continue;
    const half=p.width/2;
    const sw=['primary','secondary','tertiary','minor'].includes(p.tags.class)?walk:0;
    for(const line of p.samples) {
      const {pts}=line;
      for(let k=1;k<pts.length;k++) {
        const a=pts[k-1],b=pts[k],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
        const ux=dx/len,uz=dz/len,pad=half+sw+1;
        let limit=half;
        seen.clear();
        for(let i=Math.floor((Math.min(a[0],b[0])-pad)/cell);i<=Math.floor((Math.max(a[0],b[0])+pad)/cell);i++)
          for(let j=Math.floor((Math.min(a[1],b[1])-pad)/cell);j<=Math.floor((Math.max(a[1],b[1])+pad)/cell);j++) {
            const list=grid.get(i*4096+j);
            if(!list) continue;
            for(const e of list) {
              // Um retorno pode conter as duas pistas numa só linha OSM.
              // Não confundir a continuação do eixo com o ramo de volta.
              const dot=ux*e.ux+uz*e.uz;
              if(e.line===line && (dot>-.94 || e.a===b || e.b===a)) continue;
              if(seen.has(e)) continue;
              seen.add(e);
              const other=e.profile;
              if(other && ((other.layer??0)!==p.layer || Math.abs(dot)<.94)) continue;
              const x=e.a[0]-a[0],z=e.a[1]-a[1],X=e.b[0]-a[0],Z=e.b[1]-a[1];
              const u=x*ux+z*uz,v=X*ux+Z*uz;
              if(Math.max(u,v)<=0 || Math.min(u,v)>=len) continue;
              const l=z*ux-x*uz,r=Z*ux-X*uz;
              if(l*r<=0 && other) continue;
              const side=t=>l+(r-l)*Math.min(1,Math.max(0,(t-u)/(v-u)));
              const distance=l*r<=0?0:u===v?Math.min(Math.abs(l),Math.abs(r)):
                Math.min(Math.abs(side(0)),Math.abs(side(len)));
              const clearance=other?.width>other?.original ?
                Math.min((distance-1)/2,distance-other.original/2-1) :
                distance-e.margin-(other?1:sw+.35);
              limit=Math.min(limit,Math.max(p.original/2,clearance));
            }
          }
        if(limit<half) {
          const widths=line.widths??=pts.map(()=>half);
          widths[k-1]=Math.min(widths[k-1],limit);
          widths[k]=Math.min(widths[k],limit);
        }
      }
      smoothWidths(pts,line.widths);
    }
  }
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

// A pista e o tabuleiro precisam terminar na mesma seção transversal.
// Reaproveitar a normal do apoio sem alongar a ponte nem mover o eixo OSM.
function joinDeck(deck,j,road,i) {
  if(deck.custom||road.custom) return;
  const sign=!!i===!!j?-1:1;
  const n=road.ns[i],d=deck.ns[j];
  const next=i?i-1:1;
  const length=Math.abs(road.cum[next]-road.cum[i]);
  if(Math.abs(n[0]*d[1]-n[1]*d[0])*road.hw>length*.8) return;
  n[0]=sign*d[0];n[1]=sign*d[1];
  if(!road.lf) return;
  // Conservar o caimento da via no apoio e distribuir a mudança no vão.
  const run=Math.min(18,deck.cum.at(-1)/2);
  if(!run) return;
  for(let side=0;side<2;side++) {
    const edge=road.lf[sign>0?side:1-side][2*i];
    if(!edge) continue;
    deck.lf??=[new Float32Array(2*deck.pts.length),new Float32Array(2*deck.pts.length)];
    for(let k=j;k>=0&&k<deck.pts.length;k+=j?-1:1) {
      const distance=Math.abs(deck.cum[k]-deck.cum[j]);
      if(distance>=run) break;
      deck.lf[side][2*k]=edge*(1-distance/run);
    }
  }
}

// Afinar apenas a ponta mais larga de duas vias alinhadas no mesmo nível.
export function transitions(lines) {
  const ends=new Map();
  for(const l of lines) {
    if(l.cl==='pier'||l.cl==='rail') continue;
    for(const i of [0,l.pts.length-1]) {
      const k=l.pts[i].join('/');
      if(!ends.has(k)) ends.set(k,[]);
      ends.get(k).push([l,i]);
    }
  }
  for(const pair of ends.values()) {
    if(pair.length!==2) continue;
    const [[a,i],[b,j]]=pair;
    // O apoio da ponte pode mudar de layer sem mudar a cota da entrada.
    if(a.bridge&&b.bridge || !a.bridge&&!b.bridge&&a.profile.layer!==b.profile.layer) continue;
    const ha=a.widths?.[i]??a.hw,hb=b.widths?.[j]??b.hw;
    if(a===b||Math.abs(a.ys[i]-b.ys[j])>.25) continue;
    const dot=(a.ns[i][0]*b.ns[j][0]+a.ns[i][1]*b.ns[j][1])*(i?1:-1)*(j?1:-1);
    if(dot>-.9) continue;
    if(a.bridge) joinDeck(a,i,b,j);
    if(b.bridge) joinDeck(b,j,a,i);
    if(ha===hb) continue;
    const [wide,start]=ha>hb?[a,i]:[b,j];
    if(wide.bridge||['width','width:lanes'].includes(wide.profile.source)) continue;
    const delta=wide.hw-Math.min(ha,hb),run=Math.min(24,Math.max(9,delta*6));
    if(wide.cum.at(-1)<run && (!(a.bridge||b.bridge)||wide.cum.at(-1)<delta*4)) continue;
    wide.widths??=wide.pts.map(()=>wide.hw);
    for(let q=start;q>=0&&q<wide.pts.length;q+=start?-1:1) {
      const t=Math.abs(wide.cum[q]-wide.cum[start])/Math.min(run,wide.cum.at(-1));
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
// A calçada é recortada nos cruzamentos. Consultar apenas os dois
// triângulos do piso em cada pedaço, sem incluir meio-fio ou arrimo.
export function sidewalkHeight(positions,pieces,x,z) {
  for(const piece of pieces) {
    const start=piece[2];
    for(let i=start;i<start+18;i+=9) {
      const y=triangle(x,z,positions[i],positions[i+2],positions[i+1],
        positions[i+3],positions[i+5],positions[i+4],
        positions[i+6],positions[i+8],positions[i+7]);
      if(y!=null) return y;
    }
  }
  return null;
}

export function pavement(s,x,z) {
  const {ax,az,bx,bz,ya,yb}=s;
  const axo=s.na[0]*s.wa,azo=s.na[1]*s.wa,bxo=s.nb[0]*s.wb,bzo=s.nb[1]*s.wb;
  const al=ya+(s.la?.[0]||0),ar=ya+(s.la?.[1]||0),bl=yb+(s.lb?.[0]||0),br=yb+(s.lb?.[1]||0);
  return triangle(x,z,ax-axo,az-azo,al,ax+axo,az+azo,ar,bx+bxo,bz+bzo,br)
      ?? triangle(x,z,ax-axo,az-azo,al,bx+bxo,bz+bzo,br,bx-bxo,bz-bzo,bl);
}

// Maior cota da pista de baixo na faixa coberta pelo tabuleiro.
// Recortar o intervalo longitudinal inclusive quando a subida atravessa
// várias seções de pista. Usar a borda mais alta em cada seção.
function underpassTop(lower,segment,index,u,reach) {
  let top=segment.ya+(segment.yb-segment.ya)*u;
  if(!lower) return top;
  const {cum,ys,lf}=lower;
  const j=index-lower.s0;
  const center=cum[j]+(cum[j+1]-cum[j])*u;
  const edge=k=>ys[k]+(lf?Math.max(0,lf[0][2*k],lf[1][2*k]):0);
  for(const dir of [-1,1]){
    for(let k=dir>0?j+1:j;k>=0&&k<cum.length;k+=dir){
      const d=dir*(cum[k]-center);
      if(d<=reach) top=Math.max(top,edge(k));
      else {
        const prev=k-dir;
        const t=(d-reach)/Math.abs(cum[k]-cum[prev]);
        top=Math.max(top,edge(k)*(1-t)+edge(prev)*t);
        break;
      }
    }
  }
  return top;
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
        const scale=Math.hypot(ux,uz)*Math.hypot(vx,vz)/Math.abs(det);
        const skew=Math.abs(ux*vx+uz*vz)/Math.abs(det);
        const half=(l.hw??0)+.3;
        const span=(b.hw+1)*scale+half*skew+9;
        const left=center-span,right=len-center-span;
        if(Math.min(left,right)<1) continue;
        const height=underpassTop(lines[b.li],b,idx,u,half*scale+b.hw*skew)+4.9+1.03;
        if(height<=Math.max(l.ys[0],l.ys.at(-1))||height-l.ys[0]>.10*left||height-l.ys.at(-1)>.10*right) continue;
        for(let k=1;k<l.ys.length-1;k++) {
          const d=l.cum[k],y=Math.min(height,l.ys[0]+(height-l.ys[0])*d/left,l.ys.at(-1)+(height-l.ys.at(-1))*(len-d)/right);
          l.ys[k]=Math.max(l.ys[k],y);
        }
      }
    }
  }
}

// Recortar na última posição livre em vez de perder todo o módulo da calçada.
export function walkIntervals(length, free) {
  const first = free(0);
  if (first && free(.5) && free(1)) return [[0,1,0]];
  const pieces = [], n = 2 * Math.max(2, Math.ceil(length / 3));
  let open = first, start = 0;
  for (let i=1; i<=n; i++) {
    const next = free(i/n);
    if (open === next) continue;
    let a=(i-1)/n, b=i/n;
    for (let j=0; j<7; j++) {
      const mid=(a+b)/2;
      if (free(mid) === open) a=mid;
      else b=mid;
    }
    if (open && (a-start)*length>.01) pieces.push([start,a,0]);
    if (next) start=b;
    open=next;
  }
  if (open && (1-start)*length>.01) pieces.push([start,1,0]);
  return pieces;
}

// Só unir vias que compartilham um nó no mesmo nível. Uma aproximação
// plana local evita dois caimentos incompatíveis na boca do cruzamento.
export function alignJunctions(lines, height, sidewalk) {
  const nodes = new Map();
  for (const L of lines) {
    if (L.bridge || L.custom || L.cl==='rail' || L.cl==='pier') continue;
    L.pts.forEach(([x,z],i)=>{
      const key = L.profile.layer+'/'+x+'/'+z;
      if (!nodes.has(key)) nodes.set(key,[]);
      nodes.get(key).push({L,i});
    });
  }
  for (const entries of nodes.values()) {
    if (entries.length<2) continue;
    const {L:road,i:index}=entries[0], [nx,nz]=road.ns[index];
    if (!entries.some(({L,i})=>L!==road && Math.abs(nx*L.ns[i][1]-nz*L.ns[i][0])>.45)) continue;
    const [x,z]=road.pts[index], y=height(x,z)+.5;
    const r=Math.max(4,...entries.map(({L,i})=>L.widths?.[i]??L.hw));
    const gx=(height(x+r,z)-height(x-r,z))/(2*r);
    const gz=(height(x,z+r)-height(x,z-r))/(2*r);
    if (Math.hypot(gx,gz)>.24 || !Number.isFinite(gx+gz+y)) continue;
    // A pista contínua tem prioridade visual. Desempatar superfícies
    // coincidentes por milímetros evita cintilação das faixas na sobreposição.
    const rank=({L,i})=>(i>0 && i<L.pts.length-1 ? 100 : 0)+(L.widths?.[i]??L.hw);
    entries.sort((a,b)=>rank(b)-rank(a));
    for (const [order,{L,i}] of entries.entries()) {
      for (const dir of [-1,1]) {
        for (let j=dir<0?i-1:i; j>=0 && j<L.pts.length; j+=dir) {
          const d=Math.abs(L.cum[j]-L.cum[i]);
          const weight=Math.min(1,(r+14-d)/8);
          if (weight<=0) break;
          const [px,pz]=L.pts[j], [a,b]=L.ns[j], w=L.widths?.[j]??L.hw;
          const delta=y-.003*order+gx*(px-x)+gz*(pz-z)-L.ys[j], slope=gx*a+gz*b;
          // Não prolongar o plano sobre cristas, depressões ou muros.
          if (Math.abs(delta)>.35 || Math.abs(slope*w)>1.5) break;
          if (L.lf && [0,1].some(side=>{
            const m=side?slope:-slope, edge=L.lf[side];
            return (edge[2*j]>0 && edge[2*j]-m*w-delta>.22) ||
                   (edge[2*j+1]>0 && edge[2*j+1]-m*(w+sidewalk)-delta>.22);
          })) break;
          if (!L.lf && !slope && !delta) continue;
          L.lf ??= [Array(2*L.pts.length).fill(0),Array(2*L.pts.length).fill(0)];
          L.ys[j]+=delta*weight;
          for (const side of [0,1]) {
            const offsets=L.lf[side], m=side? slope:-slope;
            for (const k of [0,1]) {
              const id=2*j+k;
              offsets[id]+=(m*(w+k*sidewalk)-offsets[id])*weight;
            }
          }
        }
      }
    }
  }
}
