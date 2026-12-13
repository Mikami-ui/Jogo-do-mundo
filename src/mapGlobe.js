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

// ---- Globo do mapa grande em alta definição ----
// O Blue Marble (2048×1024, ~20 km por pixel) só dá conta da Terra inteira. Ao aproximar, o mapa grande
// usa as mesmas imagens de satélite do jogo (Esri World Imagery), no zoom que bate com os pixels da tela,
// com amostragem bilinear e na resolução real da tela. Primeiro chega a base inteira do zoom 3 (64 blocos);
// até ela estar completa o globo fica todo no Blue Marble, para não virar uma colcha de quadrados de duas cores.
// O minimapa do canto não passa por aqui (continua exatamente como era).
const IMG = (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
const HQ_MIN_Z = 3, HQ_MAX_Z = 9, HQ_CACHE = 80; // + os 64 blocos da base, que nunca saem do cache
const hqTiles = new Map(); // 'z/x/y' -> { data: Uint8ClampedArray | null, fail: tempo para tentar de novo }
let hqLoading = 0, hqVersion = 0, hqBroken = false, hqBaseReady = false;
const hqWaiters = new Set();
function hqNotify() {
  hqVersion++;
  for (const o of hqWaiters) { clearTimeout(o.hqTimer); o.hqTimer = setTimeout(() => o.draw?.(), 90); }
}
function hqRequest(z, x, y) {
  const k = z + '/' + x + '/' + y;
  const t = hqTiles.get(k);
  if (t && (t.data || t.loading || performance.now() < t.fail)) return;
  if (hqLoading >= 8 || hqBroken) return;
  const e = { data: null, loading: true, fail: 0 };
  hqTiles.set(k, e); hqLoading++;
  const img = new Image(); img.crossOrigin = 'anonymous';
  const done = () => { hqLoading--; e.loading = false; };
  img.onload = () => {
    done();
    try {
      const cv = document.createElement('canvas'); cv.width = cv.height = 256;
      const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, 256, 256);
      e.data = g.getImageData(0, 0, 256, 256).data;
    } catch (err) { hqBroken = true; return; } // servidor sem CORS: fica no Blue Marble
    if (z > HQ_MIN_Z) {
      let extra = 0; for (const key of hqTiles.keys()) if (!key.startsWith(HQ_MIN_Z + '/')) extra++;
      for (const old of hqTiles.keys()) {
        if (extra <= HQ_CACHE) break;
        if (old === k || old.startsWith(HQ_MIN_Z + '/')) continue;
        hqTiles.delete(old); extra--;
      }
    }
    // base ainda incompleta: só pede o próximo bloco (o globo continua no Blue Marble, nada a redesenhar)
    if (z === HQ_MIN_Z && !hqBaseReady && !hqBase()) return;
    hqNotify();
  };
  img.onerror = () => { done(); e.fail = performance.now() + 8000; setTimeout(hqNotify, 8100); };
  img.src = IMG(z, x, y);
}
// base do zoom 3 (8×8 blocos): pede o que falta e diz se já está toda carregada
function hqBase() {
  if (hqBaseReady) return true;
  let ok = true;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    if (!hqTiles.get(HQ_MIN_Z + '/' + x + '/' + y)?.data) { ok = false; hqRequest(HQ_MIN_Z, x, y); }
  }
  return hqBaseReady = ok;
}
// procura o bloco carregado mais detalhado (do zoom pedido para baixo) que cobre o ponto
function hqFind(z, fx, fy) {
  for (let q = z; q >= HQ_MIN_Z; q--) {
    const sh = 2 ** (z - q), x = Math.floor(fx / sh), y = Math.floor(fy / sh);
    const t = hqTiles.get(q + '/' + x + '/' + y);
    if (t && t.data) {
      // bloco usado agora vai para o fim da fila (o cache descarta primeiro os menos usados)
      if (q > HQ_MIN_Z) { const key = q + '/' + x + '/' + y; hqTiles.delete(key); hqTiles.set(key, t); }
      return { data: t.data, x0: x * 256 * sh, y0: y * 256 * sh, inv: 1 / sh, z: q };
    }
  }
  return null;
}
function bilinear(data, w, h, px, py, out, wrapX) {
  px -= .5; py -= .5;
  let x0 = Math.floor(px), y0 = Math.floor(py); const fx = px - x0, fy = py - y0;
  let x1 = x0 + 1, y1 = y0 + 1;
  if (wrapX) { x0 = (x0 % w + w) % w; x1 = (x1 % w + w) % w; } else { x0 = Math.max(0, Math.min(w - 1, x0)); x1 = Math.max(0, Math.min(w - 1, x1)); }
  y0 = Math.max(0, Math.min(h - 1, y0)); y1 = Math.max(0, Math.min(h - 1, y1));
  const a = 4 * (y0 * w + x0), b = 4 * (y0 * w + x1), c = 4 * (y1 * w + x0), d = 4 * (y1 * w + x1);
  for (let i = 0; i < 3; i++) {
    const top = data[a + i] + (data[b + i] - data[a + i]) * fx, bot = data[c + i] + (data[d + i] - data[c + i]) * fx;
    out[i] = top + (bot - top) * fy;
  }
}
function globeImageHQ(m, w, h, lat, lon, low, owner) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cw = Math.min(2 * m.radius, w), ch = Math.min(2 * m.radius, h);
  // durante o arraste/pinça: rápido (como antes); parado: a resolução real da tela
  const scale = low ? Math.min(1, 400 / Math.max(cw, ch)) : dpr;
  const W = Math.max(1, Math.ceil(cw * scale)), H = Math.max(1, Math.ceil(ch * scale));
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d'), pixels = g.createImageData(W, H), dst = pixels.data;
  const { width, height, data } = raster, { s, c } = m;
  const R = m.radius * scale;
  // zoom das imagens: um pixel do bloco por pixel da tela no centro do globo (Mercator estica por 1/cos)
  const zWant = Math.ceil(Math.log2(m.radius * dpr * 2 * Math.PI * Math.max(.05, Math.cos(lat * DEG)) / 256));
  const z = hqBroken || !hqBase() ? 0 : Math.max(HQ_MIN_Z, Math.min(HQ_MAX_Z, zWant));
  const n = 2 ** z, want = new Map(), bm = [0, 0, 0], tc = [0, 0, 0];
  let last = -1, lastT = null;
  for (let j = 0; j < H; j++) {
    const y = (H / 2 - j - .5) / R;
    for (let i = 0; i < W; i++) {
      const x = (i + .5 - W / 2) / R, d = 1 - x * x - y * y;
      if (d < 0) continue;
      const zz = Math.sqrt(d);
      const sinLat = Math.max(-1, Math.min(1, y * c + zz * s));
      const dl = Math.atan2(x, c * zz - s * y);
      const u = (1.5 + lon / 360 + dl / (2 * Math.PI)) % 1;
      const la = Math.asin(sinLat);
      bilinear(data, width, height, u * width, (.5 - la / Math.PI) * height, bm, true);
      let r = bm[0], gg = bm[1], b = bm[2];
      const alat = Math.abs(la) / DEG;
      if (z && alat < 84.5) {
        // posição no mundo Mercator, em pixels do zoom z
        const fx = u * n, my = .5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI), fy = my * n;
        const tx = Math.floor(fx), ty = Math.floor(fy), key = ty * n + tx;
        if (key !== last) {
          last = key; lastT = hqFind(z, tx, ty);
          if (!lastT || lastT.z < z) want.set(key, [tx, ty, (i - W / 2) ** 2 + (j - H / 2) ** 2]);
        }
        if (lastT) {
          bilinear(lastT.data, 256, 256, (fx * 256 - lastT.x0) * lastT.inv, (fy * 256 - lastT.y0) * lastT.inv, tc, false);
          const t = alat < 80 ? 1 : 1 - (alat - 80) / 4.5; // perto do polo volta ao Blue Marble (gelo do Ártico)
          r += (tc[0] - r) * t; gg += (tc[1] - gg) * t; b += (tc[2] - b) * t;
        }
      }
      const bi = 4 * (j * W + i);
      const light = .72 + .45 * zz + .12 * (y - x), rim = (1 - zz) ** 3;
      dst[bi] = r * light + 12 * rim;
      dst[bi + 1] = gg * light + 95 * rim;
      dst[bi + 2] = b * light + 165 * rim;
      dst[bi + 3] = 255;
    }
  }
  g.putImageData(pixels, 0, 0);
  // pede os blocos que faltam, primeiro os do meio da tela
  if (!hqBaseReady && !hqBroken) hqWaiters.add(owner);
  if (want.size) {
    hqWaiters.add(owner);
    [...want.values()].sort((a, b) => a[2] - b[2]).slice(0, 48).forEach(([tx, ty]) => hqRequest(z, ((tx % n) + n) % n, ty));
  }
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
    if (owner.hq) {
      // parado: resolução cheia; se a vista mudou agora há pouco (roda do mouse, botões +/−), desenha leve
      // e refaz em alta quando parar
      const view=[w,h,lat,lon,zoom].join('/'), now=performance.now();
      const moving=owner.drag || (owner.hqView!==view && now-(owner.hqAt||0)<140);
      if (owner.hqView!==view) { owner.hqView=view; owner.hqAt=now; }
      const key=view+'/'+(moving?1:0)+'/'+hqVersion;
      if (owner.key!==key) { owner.image=globeImageHQ(m,w,h,lat,lon,moving,owner); owner.key=key; }
      clearTimeout(owner.hqSettle);
      if (moving && !owner.drag) owner.hqSettle=setTimeout(()=>owner.draw?.(),160);
    } else {
    const key=[w,h,lat,lon,zoom,owner.drag].join('/');
    if (owner.key!==key) {
      owner.image=globeImage(m,w,h,lon,owner.drag);
      owner.key=key;
    }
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
