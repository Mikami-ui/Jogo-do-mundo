// ShapeUtils remove o ponto de fechamento antes de numerar as faces.
// Os índices do contorno e de cada ilha precisam seguir a mesma convenção.
export function openRings(rings) {
  for(const r of rings) {
    while(r.length>1 && r[0][0]===r.at(-1)[0] && r[0][1]===r.at(-1)[1]) r.pop();
  }
  return rings;
}

// Para um rio linear, cada seção transversal só pode ter uma altura.
// Em uma queda abrupta, distribuir o desnível a montante, conservando
// as cotas naturais mais baixas e o restante do perfil.
export function riverLevels(levels) {
  for(let i=1;i<levels.length;i++) levels[i]=Math.min(levels[i],levels[i-1]+6);
  for(let i=levels.length-2;i>=0;i--) levels[i]=Math.min(levels[i],levels[i+1]+6);
  return levels;
}

// O mesmo vértice pertence a várias faces. Limitar o desnível de 6 m
// por aresta uma única vez para a superfície toda, sem elevar o fundo.
export function riverSurface(levels,tris) {
  if(!tris.some(([a,b,c])=>Math.max(levels[a],levels[b],levels[c])-Math.min(levels[a],levels[b],levels[c])>6)) return levels;
  const adjacent=levels.map(()=>[]);
  for(const [a,b,c] of tris) {
    adjacent[a].push(b,c);
    adjacent[b].push(a,c);
    adjacent[c].push(a,b);
  }
  const pending=levels.map((_,i)=>i),queued=new Uint8Array(levels.length).fill(1);
  while(pending.length) {
    const i=pending.pop(),limit=levels[i]+6;
    queued[i]=0;
    for(const j of adjacent[i]) if(levels[j]>limit) {
      levels[j]=limit;
      if(!queued[j]) {pending.push(j);queued[j]=1;}
    }
  }
  return levels;
}

// Subtrair uma quadra convexa da face molhada, preservando altura e
// coordenada da margem. As partes externas são disjuntas e convexas.
function subtract(poly,quad,next) {
  const start=next.length;
  let rest=poly;
  for(let i=0;i<4;i++) {
    const a=quad[i],b=quad[(i+1)%4],dx=b[0]-a[0],dz=b[1]-a[1];
    const side=p=>(p[0]-a[0])*dz-(p[2]-a[1])*dx;
    const inner=[],outer=[];
    let p=rest.at(-1),d=side(p);
    for(const q of rest) {
      const e=side(q);
      if((d<0&&e>0)||(e<0&&d>0)) {
        const point=p.map((v,j)=>v+(q[j]-v)*d/(d-e));
        inner.push(point);outer.push(point);
      }
      if(e>=0) inner.push(q);
      if(e<=0) outer.push(q);
      d=e;p=q;
    }
    if(inner.length<3||outer.length===rest.length&&rest.every(v=>side(v)<=0)) {
      next.length=start;next.push(poly);return;
    }
    if(outer.length>=3) next.push(outer);
    rest=inner;
  }
}

// As calçadas podem parar no meio de um trecho junto a um cruzamento.
// Interpolar nos mesmos intervalos e com as mesmas normais de World.
function cutRoad(polys,s,sw) {
  const full=pieces=>pieces?.length===1&&pieces[0][0]===0&&pieces[0][1]===1;
  const l=full(s.swL)?sw:0,r=full(s.swR)?sw:0;
  function cut(q) {
    const next=[];
    for(const p of polys) subtract(p,q,next);
    polys=next;
  }
  const edge=(x,z,n,w)=>[x+n[0]*w,z+n[1]*w];
  cut([edge(s.ax,s.az,s.na,-s.wa-l),edge(s.ax,s.az,s.na,s.wa+r),
       edge(s.bx,s.bz,s.nb,s.wb+r),edge(s.bx,s.bz,s.nb,-s.wb-l)]);
  function partial(pieces,side) {
    const at=(t,d)=>{
      const a=edge(s.ax,s.az,s.na,(s.wa+d)*side),b=edge(s.bx,s.bz,s.nb,(s.wb+d)*side);
      return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
    };
    for(const [a,b] of pieces) {
      const q=[at(a,0),at(a,sw),at(b,sw),at(b,0)];
      cut(side>0?q:q.reverse());
    }
  }
  if(s.swL&&!l) partial(s.swL,-1);
  if(s.swR&&!r) partial(s.swR,1);
  return polys;
}

// Altura na malha final de um único rio largo, depois dos recortes.
// Tentar primeiro o último triângulo encontrado durante o deslocamento.
export function riverHeight(p,range,x,z) {
  if(!p || range.start>=range.end) return null;
  let i=range.last??range.start;
  for(let left=range.end-range.start;left>0;left-=9) {
    const ux=p[i+3]-p[i],uz=p[i+5]-p[i+2],vx=p[i+6]-p[i],vz=p[i+8]-p[i+2];
    const dx=x-p[i],dz=z-p[i+2],det=ux*vz-uz*vx;
    if(Math.abs(det)>1e-9) {
      const u=(dx*vz-dz*vx)/det,v=(ux*dz-uz*dx)/det;
      if(u>=-1e-6 && v>=-1e-6 && u+v<=1.000001) {
        range.last=i;
        return p[i+1]+u*(p[i+4]-p[i+1])+v*(p[i+7]-p[i+1]);
      }
    }
    i+=9;
    if(i>=range.end) i=range.start;
  }
  return null;
}

// Reutiliza o índice local de ruas. Uma ponte nunca corta o rio.
// Triângulos inteiramente afastados das vias seguem sem subdivisão.
export function clipWater(arr,linear,c,cell,sw,bank,offset=0) {
  const keep=[],seen=new Set();
  // A subtração de ruas muda a quantidade de faces. Registrar os novos
  // intervalos no buffer final. Os polígonos precedem os canais em linha.
  const rivers=linear ? c.channels : c.waterPolys?.filter(w=>w.river);
  let cursor=0,active=null;
  for(let i=0;i<arr.length;i+=9) {
    if(active && i===active.end) {active.end=offset+keep.length;active=null;}
    if(rivers && rivers[cursor]?.river.start===i) {
      active=rivers[cursor++].river;
      active.start=offset+keep.length;
    }
    const last=i%18===0?1:-1;
    const x0=Math.min(arr[i],arr[i+3],arr[i+6]),x1=Math.max(arr[i],arr[i+3],arr[i+6]);
    const z0=Math.min(arr[i+2],arr[i+5],arr[i+8]),z1=Math.max(arr[i+2],arr[i+5],arr[i+8]);
    let polys;
    seen.clear();
    if(c.roadGrid.size) {
      for(let x=Math.floor(x0/cell);x<=Math.floor(x1/cell);x++)
        for(let z=Math.floor(z0/cell);z<=Math.floor(z1/cell);z++) {
          const list=c.roadGrid.get(x*4096+z);
          if(!list) continue;
          for(const ix of list) {
            if(seen.has(ix)) continue;
            seen.add(ix);
            const s=c.segs[ix];
            if(s.br) continue;
            const pad=1.35*(s.hw+sw);
            if(Math.min(s.ax,s.bx)>x1+pad||Math.max(s.ax,s.bx)<x0-pad||
               Math.min(s.az,s.bz)>z1+pad||Math.max(s.az,s.bz)<z0-pad) continue;
            polys??=[[[arr[i],arr[i+1],arr[i+2],-1],[arr[i+3],arr[i+4],arr[i+5],1],[arr[i+6],arr[i+7],arr[i+8],last]]];
            polys=cutRoad(polys,s,sw);
          }
        }
    }
    if(!polys) {
      for(let j=i;j<i+9;j++) keep.push(arr[j]);
      if(linear) bank.push(-1,1,last);
      continue;
    }
    for(const p of polys) for(let j=2;j<p.length;j++){
      const a=p[0],b=p[j-1],d=p[j];
      if(Math.abs((b[0]-a[0])*(d[2]-a[2])-(d[0]-a[0])*(b[2]-a[2]))<1e-7) continue;
      keep.push(a[0],a[1],a[2],b[0],b[1],b[2],d[0],d[1],d[2]);
      if(linear) bank.push(a[3],b[3],d[3]);
    }
  }
  if(active) active.end=offset+keep.length;
  return keep;
}

// Faixa onde o relevo desce embaixo de um rio em linha: cada pedaço [x0, z0, ox0, oz0, x1, z1, ox1, oz1, ha, hb]
// (centro e meia-largura nas duas pontas, nível da água nas duas pontas) vira um quadrilátero alargado em pad de cada
// lado, na altura da água. skip(x0, z0, x1, z1, r) = true deixa o pedaço de fora (cidade, rua sem ponte).
export function carveStrip(rib, pad, skip) {
  const out = [];
  for (const [x0, z0, ox0, oz0, x1, z1, ox1, oz1, ha, hb] of rib) {
    const h0 = Math.hypot(ox0, oz0), h1 = Math.hypot(ox1, oz1); if (!(h0 > 0.1 && h1 > 0.1)) continue;
    if (skip && skip(x0, z0, x1, z1, Math.max(h0, h1) + pad)) continue;
    const f0 = (h0 + pad) / h0, f1 = (h1 + pad) / h1;
    const a = [x0 - ox0 * f0, ha, z0 - oz0 * f0], b = [x0 + ox0 * f0, ha, z0 + oz0 * f0], c = [x1 + ox1 * f1, hb, z1 + oz1 * f1], d = [x1 - ox1 * f1, hb, z1 - oz1 * f1];
    out.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  return out;
}
