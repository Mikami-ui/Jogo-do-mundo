// Geografia: Web Mercator, referencial local plano (leste = +X, sul = +Z, cima = +Y), sol.
import { south } from './antarctica.js';
export const RM = 6378137;            // raio usado pela projeção Web Mercator
export const RE = 6371000;            // raio da esfera usada na renderização
export const DEG = Math.PI / 180;
export const MERC_MAX = Math.PI * RM;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };

export const lonToMx = (lon) => lon * DEG * RM;
export const MERC_LAT = Math.atan(Math.sinh(Math.PI)) / DEG;
// Banquisa ao nível do mar. No sul, a mesma grade ortográfica de
// elevação usada no shader do gelo, centrada na estação Amundsen–Scott.
export function iceHeight(lat,lon) {
  if (lat >= 0) return 0;
  if (lat === -90) return south[32*65+32]; // nenhuma dependência do meridiano no polo
  const r = RE*Math.cos(lat*DEG)/18000;
  const x = clamp(32+r*Math.cos(lon*DEG),0,63.99999);
  const y = clamp(32+r*Math.sin(lon*DEG),0,63.99999);
  const i = Math.floor(x), j = Math.floor(y), a = 65*j+i;
  return lerp(lerp(south[a],south[a+1],x-i),lerp(south[a+65],south[a+66],x-i),y-j);
}

// Projeção azimutal equidistante no plano tangente local, inclusive a ±90°.
export function offsetLL(lat, lon, x, z) {
  const r = Math.hypot(x, z);
  if (!r) return { lat, lon };
  const p = lat * DEG, d = r / RE, c = Math.cos(d), s = Math.sin(d) / r;
  const a = Math.cos(p) * c + Math.sin(p) * s * z, b = x * s;
  return { lat: Math.atan2(Math.sin(p) * c - Math.cos(p) * s * z, Math.hypot(a,b)) / DEG,
    lon: wrapLon(lon + Math.atan2(b,a) / DEG) };
}
export function surfaceOffset(lat, lon, targetLat, targetLon) {
  const p = lat * DEG, t = targetLat * DEG, dl = (targetLon - lon) * DEG;
  const x = Math.cos(t) * Math.sin(dl), z = Math.sin(p) * Math.cos(t) * Math.cos(dl) - Math.cos(p) * Math.sin(t);
  const cos = Math.sin(p) * Math.sin(t) + Math.cos(p) * Math.cos(t) * Math.cos(dl);
  const len = Math.hypot(x,z), k = len ? RE * Math.atan2(len, cos) / len : RE;
  return { x: x*k, z: z*k };
}

export const latToMy = (lat) => { lat = clamp(lat, -85.0511, 85.0511); return RM * Math.log(Math.tan(Math.PI / 4 + (lat * DEG) / 2)); };
export const mxToLon = (mx) => mx / RM / DEG;
export const myToLat = (my) => (2 * Math.atan(Math.exp(my / RM)) - Math.PI / 2) / DEG;
export const wrapLon = (lon) => ((((lon + 180) % 360) + 360) % 360) - 180;

export const tileSize = (z) => (2 * MERC_MAX) / 2 ** z;
export const tileMinX = (z, x) => -MERC_MAX + x * tileSize(z);
export const tileMaxY = (z, y) => MERC_MAX - y * tileSize(z);

// Referencial local: origem em (lat0, lon0). Escala k converte metros Mercator em metros reais na esfera.
export class Frame {
  constructor(lat = 0, lon = 0) { this.set(lat, lon); }
  set(lat, lon) {
    this.lat0 = lat; this.lon0 = lon;
    this.omx = lonToMx(lon); this.omy = latToMy(lat);
    this.polar = Math.abs(lat) >= 84;
    this.k = Math.cos(clamp(lat,-MERC_LAT,MERC_LAT) * DEG) * RE / RM;
  }
  mercToLocalX(mx) { return (mx - this.omx) * this.k; }
  mercToLocalZ(my) { return -(my - this.omy) * this.k; }
  localToMx(x) { return this.omx + x / this.k; }
  localToMy(z) { return this.omy - z / this.k; }
  toLatLon(x, z) { return this.polar ? offsetLL(this.lat0, this.lon0, x, z) : { lat: myToLat(this.localToMy(z)), lon: wrapLon(mxToLon(this.localToMx(x))) }; }
  // O relevo usa o plano dos tiles. Acima dele, medir o deslocamento sobre
  // a esfera, sem acumular a variação de escala da projeção Mercator.
  position(x,z,alt) {
    if (this.polar || alt >= 20000) return offsetLL(this.lat0,this.lon0,x,z);
    const ll = this.toLatLon(x,z);
    if (alt > 9000) {
      const g = offsetLL(this.lat0,this.lon0,x,z), t = smooth(9000,20000,alt);
      ll.lat = lerp(ll.lat,g.lat,t);
      ll.lon = wrapLon(ll.lon + t*wrapLon(g.lon-ll.lon));
    }
    return ll;
  }
  // Rotação entre as bases tangentes pelo arco de grande círculo. Usar
  // a meia diferença de longitude evita subtrair rumos quase paralelos.
  turnTo({lat,lon}) {
    const dl = wrapLon(lon-this.lon0)*DEG/2;
    return 2*Math.atan2(Math.sin((lat+this.lat0)*DEG/2)*Math.sin(dl),
                        Math.cos((lat-this.lat0)*DEG/2)*Math.cos(dl));
  }
  rebase(player,rig) {
    const ll = this.position(player.x,player.z,player.y);
    const turn = this.turnTo(ll);
    const c = Math.cos(turn), s = Math.sin(turn);
    const rotate = (o,x,z) => { const a=o[x], b=o[z]; o[x]=c*a-s*b; o[z]=s*a+c*b; };
    rotate(player,'vx','vz'); rotate(player.dir,'x','z');
    player.yaw += turn; rig.yaw += turn;
    this.set(ll.lat,ll.lon);
    player.x = player.z = 0;
    return turn;
  }
  toLocal(lat, lon) {
    if (this.polar || Math.abs(lat) > MERC_LAT) return surfaceOffset(this.lat0, this.lon0, lat, lon);
    let mx = lonToMx(lon);
    // escolhe a cópia do mundo mais próxima da origem (antimeridiano)
    while (mx - this.omx > MERC_MAX) mx -= 2 * MERC_MAX;
    while (mx - this.omx < -MERC_MAX) mx += 2 * MERC_MAX;
    return { x: this.mercToLocalX(mx), z: this.mercToLocalZ(latToMy(lat)) };
  }
}

// Posição do sol (aprox. de baixa precisão, suficiente para jogo). Retorna elevação e azimute (norte, horário) em rad.
export function sunPosition(ms, lat, lon) {
  const d = ms / 86400000 - 10957.5;
  const g = (357.529 + 0.98560028 * d) * DEG;
  const q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * DEG;
  const e = (23.439 - 0.00000036 * d) * DEG;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = (((18.697374558 + 24.06570982441908 * d) % 24) + 24) % 24;
  const H = gmst * 15 * DEG + lon * DEG - ra;
  const phi = lat * DEG;
  const el = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(phi) - Math.sin(phi) * Math.cos(H));
  return { el, az };
}
// Posição da lua (aprox. de baixa precisão, a mesma do SunCalc: erro de ~1°, suficiente para jogo). Elevação e azimute em rad.
export function moonPosition(ms, lat, lon) {
  const d = ms / 86400000 - 10957.5, e = 23.4397 * DEG;
  const L = (218.316 + 13.176396 * d) * DEG, M = (134.963 + 13.064993 * d) * DEG, F = (93.272 + 13.22935 * d) * DEG;
  const l = L + 6.289 * DEG * Math.sin(M), b = 5.128 * DEG * Math.sin(F); // longitude e latitude eclípticas
  const ra = Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l));
  const dec = Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l));
  const gmst = (((18.697374558 + 24.06570982441908 * d) % 24) + 24) % 24;
  const H = gmst * 15 * DEG + lon * DEG - ra, phi = lat * DEG;
  const el = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(phi) - Math.sin(phi) * Math.cos(H));
  return { el, az };
}
export function sunDirLocal(el, az, out) {
  out.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
  return out;
}
// velocidade do som (m/s) pela atmosfera padrão
export function speedOfSound(alt) {
  const T = 288.15 - 0.0065 * clamp(alt, 0, 11000);
  return 20.05 * Math.sqrt(T);
}
export function dayOfYear(ms) {
  const d = new Date(ms); const start = Date.UTC(d.getUTCFullYear(), 0, 1);
  return (ms - start) / 86400000;
}
// hash determinístico 2D -> [0,1)
export function hash2(x, y, s = 0) {
  let h = (x * 374761393 + y * 668265263 + s * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export function mulberry(seed, stride = 0) {
  let a = seed >>> 0;
  const step = 0x6d2b79f5;
  return (index) => {
    // Acesso direto a uma subsequência, sem percorrer os sorteios pulados.
    if (stride && index !== undefined) a = (seed + Math.imul(index * stride, step)) | 0;
    a = (a + step) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
