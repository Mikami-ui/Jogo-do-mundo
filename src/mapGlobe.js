// Projeção ortográfica. O toque faz a transformação inversa da usada para
// os marcadores. Pontos atrás do horizonte não podem ser selecionados.
import { withArcticIce } from './arctic.js';
import { DEG, clamp, wrapLon } from './geo.js';

// Ao cruzar um polo, o meridiano oposto fica no centro e o norte passa
// a apontar para baixo. O toque e os símbolos acompanham a mesma rotação.
export function rotateGlobe(view,dx,dy,radius) {
  const sign=view.inverted ? -1 : 1;
  view.lon=wrapLon(view.lon-sign*dx/(radius*Math.max(.2,Math.cos(view.lat*DEG)))/DEG);
  const lat=wrapLon(view.lat+sign*dy/radius/DEG);
  if (Math.abs(lat)>90) {
    view.lat=Math.sign(lat)*180-lat;
    view.lon=wrapLon(view.lon+180);
    view.inverted=!view.inverted;
  } else view.lat=lat;
}
export function invertedProjection(m,w,h) {
  return { ...m,
    toXY(la,lo) {
      const [x,y]=m.toXY(la,lo);
      return Number.isFinite(x) ? [w-x,h-y] : [x,y];
    },
    toLL(x,y) { return m.toLL(w-x,h-y); },
    heading(la,lo,angle) { return (m.heading?.(la,lo,angle) ?? angle)+Math.PI; }
  };
}

export function projection(w,h,lat,lon,zoom) {
  const s=Math.sin(lat*DEG), c=Math.cos(lat*DEG);
  const base=.48*Math.min(w,h);
  // Aproximar a escala das ruas ao passar para os blocos de detalhe.
  const scale=256*2**6.6/(2*Math.PI*Math.max(.15,c));
  const radius=zoom<6.6 ? base*(scale/base)**((zoom-1.6)/5) : scale*2**(zoom-6.6);
  return {radius, s, c,
    toXY(la,lo) {
      const a=la*DEG, d=(lo-lon)*DEG;
      const y=Math.sin(a), x=Math.cos(a)*Math.cos(d);
      if (s*y+c*x < -1e-10) return [Infinity,Infinity];
      return [w/2+radius*Math.cos(a)*Math.sin(d), h/2-radius*(c*y-s*x)];
    },
    toLL(px,py) {
      const x=(px-w/2)/radius, y=(h/2-py)/radius, d=1-x*x-y*y;
      if (d < -1e-10) return null;
      const z=Math.sqrt(Math.max(0,d));
      return [Math.asin(clamp(y*c+z*s,-1,1))/DEG,wrapLon(lon+Math.atan2(x,c*z-s*y)/DEG)];
    },
    heading(la,lo,angle) {
      const a=la*DEG,d=(lo-lon)*DEG, east=Math.sin(angle),north=Math.cos(angle);
      return Math.atan2(east*Math.cos(d)-north*Math.sin(a)*Math.sin(d),
        north*(c*Math.cos(a)+s*Math.sin(a)*Math.cos(d))+east*s*Math.sin(d));
    }
  };
}

// NASA Blue Marble, mosaico equirretangular. O mesmo recurso serve ao
// globo orbital e ao mapa, inclusive sem tiles remotos nos polos.
let raster, loading;
function loadEarth() {
  if (!loading) {
    const img=new Image(); img.src='assets/earth.jpg';
    loading=img.decode().then(()=>{
      const canvas=withArcticIce(img);
      raster=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height);
    });
  }
  return loading;
}

function globeImage(m,w,h,lon,drag) {
  const size=Math.min(drag?400:980,Math.ceil(Math.min(2*m.radius,Math.max(w,h))*1.5));
  const scale=size/Math.min(2*m.radius,Math.max(w,h));
  const W=Math.ceil(Math.min(2*m.radius,w)*scale), H=Math.ceil(Math.min(2*m.radius,h)*scale);
  const canvas=document.createElement('canvas'); canvas.width=W; canvas.height=H;
  const g=canvas.getContext('2d'), pixels=g.createImageData(W,H), dst=pixels.data;
  const {width,height,data}=raster, {s,c}=m;
  const R=m.radius*scale;
  for(let j=0;j<H;j++) {
    const y=(H/2-j-.5)/R;
    for(let i=0;i<W;i++) {
      const x=(i+.5-W/2)/R, d=1-x*x-y*y;
      if(d<0) continue;
      const z=Math.sqrt(d);
      const u=(1.5+lon/360+Math.atan2(x,c*z-s*y)/(2*Math.PI))%1;
      const v=.5-Math.asin(clamp(y*c+z*s,-1,1))/Math.PI;
      const a=4*(Math.min(height-1,Math.floor(v*height))*width+Math.floor(u*width)), b=4*(j*W+i);
      const light=.72+.45*z+.12*(y-x), rim=(1-z)**3;
      dst[b]=data[a]*light+12*rim;
      dst[b+1]=data[a+1]*light+95*rim;
      dst[b+2]=data[a+2]*light+165*rim;
      dst[b+3]=255;
    }
  }
  g.putImageData(pixels,0,0);
  return canvas;
}

export function drawGlobe(ctx,w,h,lat,lon,zoom,owner) {
  const m=projection(w,h,lat,lon,zoom), r=m.radius;
  ctx.save();
  ctx.fillStyle='#060f1c'; ctx.fillRect(0,0,w,h);
  ctx.beginPath(); ctx.arc(w/2,h/2,r,0,2*Math.PI);
  ctx.shadowBlur=18; ctx.shadowColor='#339bdc'; ctx.fillStyle='#173d5b'; ctx.fill();
  ctx.shadowBlur=0; ctx.clip();
  if (raster) {
    const key=[w,h,lat,lon,zoom,owner.drag].join('/');
    if (owner.key!==key) {
      owner.image=globeImage(m,w,h,lon,owner.drag);
      owner.key=key;
    }
    const dw=Math.min(2*r,w),dh=Math.min(2*r,h);
    ctx.drawImage(owner.image,(w-dw)/2,(h-dh)/2,dw,dh);
  } else if (!owner.waiting) {
    owner.waiting=true;
    loadEarth().then(()=>owner.onPick && owner.draw()).catch(()=>{ owner.unavailable=true; });
  }
  if (zoom<4) {
    ctx.lineWidth=.65; ctx.strokeStyle='rgba(211,239,255,.21)';
    ctx.beginPath();
    for (let a=-180;a<180;a+=30) {
      for (const parallel of [false,true]) {
        if (parallel && Math.abs(a)>=90) continue;
        let line=false;
        const end=parallel?180:90;
        for(let i=-end;i<=end;i+=2) {
          const [x,y]=parallel?m.toXY(a,i):m.toXY(i,a);
          if (!Number.isFinite(x)) { line=false; continue; }
          if (line) ctx.lineTo(x,y); else ctx.moveTo(x,y);
          line=true;
        }
      }
    }
    ctx.stroke();
  }
  const region = owner.region?.();
  if (region && zoom >= 2.6 && !owner.drag) {
    ctx.beginPath();
    for (const ring of region.rings) {
      let line = false;
      for (const [lo,la] of ring) {
        const [x,y]=m.toXY(la,lo);
        if (!Number.isFinite(x)) { line=false; continue; }
        if (line) ctx.lineTo(x,y); else ctx.moveTo(x,y);
        line=true;
      }
    }
    ctx.lineWidth=3; ctx.strokeStyle='rgba(0,10,24,.7)'; ctx.stroke();
    ctx.lineWidth=1.4; ctx.strokeStyle='#88edff'; ctx.stroke();
  }
  ctx.restore();
  return m;
}
