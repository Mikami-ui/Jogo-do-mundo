// Minimapa e mapa-múndi (mapa deslizante simples em canvas 2D).
import { drawGlobe, rotateGlobe, invertedProjection } from './mapGlobe.js';
import { DEG, clamp, wrapLon } from './geo.js';

// cor de destaque (segue a cor da interface escolhida nos ajustes)
let ACC = '#12a352';
export function setMapAccent(c) { ACC = c; }
const TOPO = (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/${z}/${y}/${x}`;
const tiles = new Map(), retry = new Map();
function tile(z, x, y, onload) {
  const n = 2 ** z; x = ((x % n) + n) % n;
  if (y < 0 || y >= n) return null;
  const k = z + '/' + x + '/' + y;
  let t = tiles.get(k);
  // falhou ou travou (internet do celular): esquece e pede de novo — antes o pedaço ficava preto até reiniciar
  // (o endereço da nova tentativa muda um pouco: o navegador juntaria o pedido novo ao travado)
  if (t && !t.ok && (t.bad ? performance.now() > t.bad : performance.now() - t.t0 > 15000)) { t.onload = t.onerror = null; t.src = ''; tiles.delete(k); if (retry.size > 500) retry.clear(); retry.set(k, (retry.get(k) || 0) + 1); t = null; }
  if (!t) {
    t = new Image(); t.ok = false; t.t0 = performance.now(); t.bad = 0;
    t.onload = () => { t.ok = true; retry.delete(k); onload?.(); }; t.onerror = () => { t.bad = performance.now() + 4000; };
    const r = retry.get(k);
    t.src = TOPO(z, x, y) + (r ? '?r=' + r : '');
    tiles.set(k, t);
    if (tiles.size > 260) tiles.delete(tiles.keys().next().value);
  }
  return t;
}
const nx = (lon) => (lon + 180) / 360;
const ny = (lat) => { const s = Math.sin(clamp(lat, -85, 85) * DEG); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
const lonOf = (x) => x * 360 - 180;
const latOf = (y) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) / DEG;

export function drawMap(ctx, w, h, lat, lon, zoom, redraw) {
  const z = clamp(Math.floor(zoom), 1, 17), sc = 2 ** (zoom - z), world = 256 * 2 ** z;
  const cx = nx(lon) * world, cy = ny(lat) * world;
  ctx.fillStyle = '#10141b'; ctx.fillRect(0, 0, w, h);
  const x0 = Math.floor((cx - w / 2 / sc) / 256), x1 = Math.floor((cx + w / 2 / sc) / 256);
  const y0 = Math.floor((cy - h / 2 / sc) / 256), y1 = Math.floor((cy + h / 2 / sc) / 256);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    const t = tile(z, tx, ty, redraw);
    if (t && t.ok) ctx.drawImage(t, Math.round((tx * 256 - cx) * sc + w / 2), Math.round((ty * 256 - cy) * sc + h / 2), Math.ceil(256 * sc), Math.ceil(256 * sc));
  }
  return { toXY: (la, lo) => { let dx = nx(lo) * world - cx; if (dx > world / 2) dx -= world; if (dx < -world / 2) dx += world; return [dx * sc + w / 2, (ny(la) * world - cy) * sc + h / 2]; },
    toLL: (x, y) => [latOf((cy + (y - h / 2) / sc) / world), lonOf((((cx + (x - w / 2) / sc) / world) % 1 + 1) % 1)] };
}
function arrow(ctx, x, y, hd, s, color) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(hd);
  ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * 0.7, s * 0.8); ctx.lineTo(0, s * 0.4); ctx.lineTo(-s * 0.7, s * 0.8); ctx.closePath();
  ctx.fillStyle = color; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.fill(); ctx.stroke(); ctx.restore();
}
// aviãozinho (voos ao vivo) apontando para o rumo
function plane(ctx, x, y, hd, s, fill) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(hd); ctx.scale(s / 10, s / 10);
  ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(1.4, -6); ctx.lineTo(1.4, -2.5); ctx.lineTo(9, 2); ctx.lineTo(9, 4); ctx.lineTo(1.4, 2); ctx.lineTo(1.2, 6.5); ctx.lineTo(3.6, 8.5); ctx.lineTo(3.6, 10); ctx.lineTo(0, 9); ctx.lineTo(-3.6, 10); ctx.lineTo(-3.6, 8.5); ctx.lineTo(-1.2, 6.5); ctx.lineTo(-1.4, 2); ctx.lineTo(-9, 4); ctx.lineTo(-9, 2); ctx.lineTo(-1.4, -2.5); ctx.lineTo(-1.4, -6); ctx.closePath();
  ctx.fillStyle = fill; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.lineWidth = 2; ctx.stroke(); ctx.fill(); ctx.restore();
}
// muitos aviões na tela (país, mundo): pontinhos quadrados (muito mais leves que um desenho por avião: com 10 mil
// aviões, ~10 ms em vez de ~1 s); o rumo volta a aparecer quando a pessoa aproxima o mapa
function planeBatch(ctx, pts, s) {
  const h = s / 2;
  ctx.fillStyle = 'rgba(0,0,0,.6)'; for (const p of pts) ctx.fillRect(p[0] - h - 0.8, p[1] - h - 0.8, s + 1.6, s + 1.6);
  ctx.fillStyle = '#c9ced6'; for (const p of pts) if (p[3]) ctx.fillRect(p[0] - h, p[1] - h, s, s);
  ctx.fillStyle = '#ffd21a'; for (const p of pts) if (!p[3]) ctx.fillRect(p[0] - h, p[1] - h, s, s);
}
function dot(ctx, x, y, r, fill, stroke = '#fff') { ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke(); }

export class MiniMap {
  constructor(canvas) { this.c = canvas; this.ctx = canvas.getContext('2d'); this.t = 0; }
  draw(dt, lat, lon, hd, agl, dest, planes, sel) {
    this.t -= dt; if (this.t > 0) return; this.t = 0.25;
    const dpr = Math.min(window.devicePixelRatio || 1, 2), s = this.c.clientWidth;
    if (!s) return;
    if (this.c.width !== s * dpr) { this.c.width = this.c.height = s * dpr; }
    const ctx = this.ctx; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const zoom = clamp(15.3 - Math.log2(Math.max(agl, 200) / 200), 2.2, 15.3);
    const m = Math.abs(lat)>83 ? drawGlobe(ctx,s,s,lat,lon,Math.min(zoom,6),this) : drawMap(ctx, s, s, lat, lon, zoom, () => { this.t = 0; });
    if (dest && Number.isFinite(m.toXY(...dest)[0])) { const [x, y] = m.toXY(dest[0], dest[1]); const a = Math.atan2(y - s / 2, x - s / 2), r = Math.min(Math.hypot(x - s / 2, y - s / 2), s / 2 - 7); dot(ctx, s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r, 4.5, ACC); }
    if (planes) {
      const vis = [];
      for (const p of planes) {
        if (!p.s) continue;
        const [x, y] = m.toXY(p.s.lat, p.s.lon);
        if (x < -8 || y < -8 || x > s + 8 || y > s + 8) continue;
        if (p.hex === sel) vis.sel = [x, y, p.s.trk * DEG]; else vis.push([x, y, p.s.trk * DEG, !!p.s.ground]);
      }
      if (vis.length > 150) planeBatch(ctx, vis, 3);
      else for (const [x, y, hd, g] of vis) plane(ctx, x, y, hd, 6.5, g ? '#c9ced6' : '#ffd21a');
      if (vis.sel) plane(ctx, vis.sel[0], vis.sel[1], vis.sel[2], 9, ACC);
    }
    arrow(ctx, s / 2, s / 2, hd, 8, ACC);
  }
}

export class WorldMap {
  constructor(canvas, onPick) {
    this.c = canvas; this.ctx = canvas.getContext('2d'); this.lat = 0; this.lon = 0; this.zoom = 3; this.pin = null; this.onPick = onPick; this.marks = () => [];
    this.hq = true; // globo em alta definição (só no mapa grande; o minimapa continua como era)
    new ResizeObserver(() => this.draw()).observe(canvas);
    const pts = new Map(); let moved = 0, pinch = 0;
    const pos = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, pos(e)); moved = 0; if (pts.size === 2) { moved=99; const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
    canvas.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      const p = pos(e), o = pts.get(e.pointerId); pts.set(e.pointerId, p);
      this.drag = true;
      if (pts.size === 1) {
        const dx = p[0]-o[0], dy = p[1]-o[1]; moved += Math.abs(dx)+Math.abs(dy);
        if (this.m?.radius) {
          rotateGlobe(this,dx,dy,this.m.radius);
        } else {
          const sign=this.inverted ? -1 : 1;
          const world = 256 * 2 ** this.zoom;
          this.lon = wrapLon(this.lon - sign*dx*360/world);
          this.lat = latOf(ny(this.lat)-sign*dy/world);
        }
      }
      else if (pts.size === 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) this.zoom = clamp(this.zoom + Math.log2(d / pinch), 1.6, 16.5); pinch = d; moved = 99; }
      if (!this.raf) this.raf=requestAnimationFrame(()=>{this.raf=0; this.draw();});
    });
    const up = (e) => {
      if (!pts.delete(e.pointerId)) return;
      pinch = 0;
      if (pts.size) return;
      this.drag=false;
      this.draw();
      if (e.type === 'pointercancel') return;
      if (moved < 8 && this.m) {
        const [x,y]=pos(e), ll=this.m.toLL(x,y);
        if (!ll) return;
        this.pin=ll; this.focus={lat:ll[0],lon:ll[1]};
        this.onPick?.(...ll,x,y);
        this.draw();
        this.onFocus?.(...ll);
      } else { this.focus={lat:this.lat,lon:this.lon}; this.onFocus?.(this.lat,this.lon); }
    };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel',up);
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom = clamp(this.zoom - e.deltaY * 0.003, 1.6, 16.5); this.draw(); }, { passive: false });
  }
  zoomBy(d) { this.zoom = clamp(this.zoom + d, 1.6, 16.5); this.draw(); }
  center(lat, lon, zoom) { this.inverted=false; this.lat = lat; this.lon = lon; if (zoom) this.zoom = zoom; this.draw(); }
  draw() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2), w = this.c.clientWidth, h = this.c.clientHeight;
    if (!w || !h) return;
    if (this.c.width !== Math.round(w * dpr) || this.c.height !== Math.round(h * dpr)) { this.c.width = Math.round(w * dpr); this.c.height = Math.round(h * dpr); }
    const ctx = this.ctx; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.save();
    if (this.inverted) { ctx.translate(w,h); ctx.scale(-1,-1); }
    this.m = this.zoom < 6.6 || Math.abs(this.lat)>83
      ? drawGlobe(ctx,w,h,this.lat,this.lon,this.zoom,this)
      : drawMap(ctx, w, h, this.lat, this.lon, this.zoom, () => { clearTimeout(this.rt); this.rt = setTimeout(() => this.draw(), 60); });
    ctx.restore();
    if (this.inverted) this.m=invertedProjection(this.m,w,h);
    // aviões: primeiro só os que estão na tela; com mais de 400, viram pontinhos
    const marks = this.marks(), pts = [], rest = []; let me = null, sel = null;
    for (const k of marks) {
      const [x, y] = this.m.toXY(k.lat, k.lon);
      if (x < -20 || y < -20 || x > w + 20 || y > h + 20) continue;
      if (this.m.heading && k.hd != null) k.hd=this.m.heading(k.lat,k.lon,k.hd);
      if (k.type === 'plane') { if (k.sel) sel = [x, y, k.hd]; else pts.push([x, y, k.hd, !!k.p?.s?.ground]); }
      else if (k.type === 'me') me = [x, y, k.hd];
      else rest.push([k, x, y]);
    }
    for (const [k, x, y] of rest) {
      if (k.type === 'fav') { ctx.font = '16px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffd21a'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.strokeText('★', x, y + 6); ctx.fillText('★', x, y + 6); }
      else if (k.type === 'lm') dot(ctx, x, y, 4.5, k.found ? '#ffd21a' : '#8a93a3');
      else if (k.type === 'dest') dot(ctx, x, y, 6, ACC);
    }
    this.visiblePlanes=pts.length+(sel ? 1 : 0);
    if (pts.length > 400) planeBatch(ctx, pts, this.zoom < 3 ? 2.6 : 3.4);
    else for (const [x, y, hd, g] of pts) plane(ctx, x, y, hd, 7.5, g ? '#c9ced6' : '#ffd21a');
    if (sel) plane(ctx, sel[0], sel[1], sel[2], 11, ACC);
    if (me) arrow(ctx, me[0], me[1], me[2], 10, ACC);
    if (this.pin && Number.isFinite(this.m.toXY(...this.pin)[0])) { const [x, y] = this.m.toXY(this.pin[0], this.pin[1]); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 7, y - 16); ctx.arc(x, y - 18, 7.3, Math.PI, 0); ctx.lineTo(x, y); ctx.fillStyle = '#e8413a'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke(); }
  }
}
