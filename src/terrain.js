// Terreno em quadtree: elevação real (Mapterhorn: Copernicus GLO-30 e fontes nacionais — mapterhorn.js; reserva: Terrain Tiles / Terrarium)
// + imagens de satélite,
// projetado numa esfera em torno da câmera (curvatura real da Terra até a órbita).
import { summitSample, peakControl, withPeaks, fineResidual, fineAt, fineWeight, fineBlend, fineSide } from './relief.js';
import { climateAt } from './climate.js';
import * as THREE from 'three';
import { ATMO_GLSL } from './atmosphere.js';
import { RE, MERC_LAT, iceHeight, tileSize, tileMinX, tileMaxY, MERC_MAX, clamp, mulberry, DEG, lonToMx, latToMy, myToLat, mxToLon, wrapLon } from './geo.js';
import { decodePNG, canDecodePNG } from './png.js';
import { fetchBytes, netFail as fail } from './net.js';
import { mtLoad, mtWaterPatch, mtFixWater, mtFine } from './mapterhorn.js';

const N = 32;                 // segmentos por tile
const ELEV_MAX_Z = 13;
// Detalhe fino (lidar, ver relief.js): o tile z13 de 512 px do Mapterhorn sobre a base z13 de 256 px. Só onde ele existe,
// só nas malhas de perto (z16+) e no máximo FINE_KEEP tiles guardados (512 KB cada no modo 10 m, 2 MB no de 5 m)
const FINE_MESH_Z = 16, FINE_KEEP = 8;
const TREE_Z = 16;
// Onde não tem foto, a Esri devolve sempre o mesmo quadro cinza "Map data not yet available", em qualquer zoom:
// 2521 bytes (soma FNV-1a 92d9118f). Antes só era descartado nos zooms 18–19 (pelo tamanho mínimo, `placeholder`) e,
// nos outros, virava o chão: a Groenlândia inteira, a Antártida e o mar aberto (tests/geo/auditoria/IMAGENS.md)
export const ESRI_BLANK = { size: 2521, sum: 0x92d9118f };
const ESRI_URL = (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
export const IMAGERY = {
  esri: { name: 'Esri World Imagery', maxZ: 19, placeholder: 3600, blank: ESRI_BLANK, url: ESRI_URL, credit: 'Imagens © Esri, Maxar, Earthstar Geographics' },
  s2: { name: 'Sentinel-2 cloudless (EOX)', maxZ: 15, url: (z, x, y) => `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/g/${z}/${y}/${x}.jpg`, credit: 'Sentinel-2 cloudless 2020 © EOX IT Services (dados Copernicus)' },
  // a Esri e, onde ela não tem foto de perto (cidades da Groenlândia, Península Antártica, ilhas no meio do mar), o
  // Sentinel-2 de 2025 no mesmo tile (10 m: até o zoom 15, acima disso o pedaço usa o 15). Onde nem ele tem, o servidor
  // manda um quadro de uma cor só: PNG de 116 bytes (gelo do interior, Antártida funda, oceano) ou, no oceano no zoom 15,
  // JPEG azul liso de 671 bytes. Falta, e vale a Esri de longe (foto de verdade do Sentinel-2 tem mais: mar com navio, 979).
  // O globo do menu continua com a Esri (`globe`).
  misto: { name: 'Esri + Sentinel-2 2025', maxZ: 19, placeholder: 3600, blank: ESRI_BLANK, url: ESRI_URL, globe: 'esri',
    fill: { maxZ: 15, minBytes: 700, url: (z, x, y) => `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2025_3857/default/g/${z}/${y}/${x}.jpg` },
    credit: 'Imagens © Esri, Maxar, Earthstar Geographics · Sentinel-2 cloudless 2025 © EOX IT Services (dados Copernicus)' },
};
const ELEV_URL = (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;

// ---------------- agendador de downloads com prioridade ----------------
class Scheduler {
  constructor(max) { this.max = max; this.active = 0; this.jobs = new Map(); this.frame = 0; }
  want(key, prio, start) {
    let j = this.jobs.get(key);
    if (!j) { j = { key, prio, start, frame: this.frame }; this.jobs.set(key, j); }
    j.prio = prio; j.frame = this.frame;
  }
  update(frame) {
    this.frame = frame;
    if (!this.jobs.size) return;
    const list = [];
    for (const j of this.jobs.values()) {
      if (frame - j.frame > 20) { this.jobs.delete(j.key); j.cancel?.(); continue; }
      list.push(j);
    }
    this.pump();
  }
  // inicia os pedidos mais prioritários; chamado a cada quadro e sempre que um download termina
  pump() {
    while (this.active < this.max && this.jobs.size) {
      let best = null;
      for (const j of this.jobs.values()) if (!best || j.prio < best.prio) best = j;
      this.jobs.delete(best.key);
      this.active++;
      Promise.resolve().then(best.start).catch(() => {}).finally(() => { this.active--; this.pump(); });
    }
  }
  get pending() { return this.jobs.size + this.active; }
}

let readCanvas = null;
function getPixels(bmp) {
  if (!readCanvas) {
    readCanvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(256, 256) : Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
    readCanvas.ctx = readCanvas.getContext('2d', { willReadFrequently: true });
  }
  const c = readCanvas.ctx;
  c.clearRect(0, 0, 256, 256);
  c.drawImage(bmp, 0, 0, 256, 256);
  return c.getImageData(0, 0, 256, 256).data;
}
// é o quadro "sem dados"? (tamanho exato e soma dos bytes: tile de verdade com 2521 bytes passa)
export function isBlankTile(bytes, blank) {
  if (!blank || bytes.length !== blank.size) return false;
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) { h ^= bytes[i]; h = Math.imul(h, 0x01000193) >>> 0; }
  return h === blank.sum;
}
const semFoto = () => Object.assign(fail('sem dados', true), { semFoto: true });
async function fetchBitmap(url, minBytes = 0, blank = null) {
  const { bytes, type } = await fetchBytes(url);
  if (bytes.length < minBytes || isBlankTile(bytes, blank)) throw semFoto(); // tile "Map data not yet available"
  try { return await createImageBitmap(new Blob([bytes], { type }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); }
  catch (er) { throw fail('imagem inválida', true); }
}
// foto de um tile pela fonte escolhida. Sem foto ali: erro permanente (o pedaço passa a usar um zoom menor)
export async function loadPhoto(src, z, x, y) {
  const I = IMAGERY[src];
  try { return await fetchBitmap(I.url(z, x, y), z >= 18 ? I.placeholder || 0 : 0, I.blank); }
  catch (err) {
    if (!I.fill || !err.semFoto) throw err;
    if (z > I.fill.maxZ) throw err; // o pedaço desce até o zoom do complemento
    return fetchBitmap(I.fill.url(z, x, y), I.fill.minBytes);
  }
}

// ---------------- índice compartilhado (grade + saias) ----------------
const VERTS = (N + 1) * (N + 1) + 4 * (N + 1);
// step > 1 pula vértices: tiles de zoom alto usam a mesma grade de vértices com menos triângulos, porque o
// relevo real (zoom 13) não tem mais detalhe que isso — o desenho fica igual com uma fração dos triângulos.
function buildIndex(step = 1) {
  const idx = [];
  const g = (i, j) => j * (N + 1) + i;
  for (let j = 0; j < N; j += step) for (let i = 0; i < N; i += step) {
    const a = g(i, j), b = g(i + step, j), c = g(i, j + step), d = g(i + step, j + step);
    idx.push(a, c, b, b, c, d);
  }
  const base = (N + 1) * (N + 1);
  const edges = [
    (k) => g(k, 0), (k) => g(k, N), (k) => g(0, k), (k) => g(N, k),
  ];
  edges.forEach((e, s) => {
    for (let k = 0; k < N; k += step) {
      const a = e(k), b = e(k + step), c = base + s * (N + 1) + k, d = c + step;
      idx.push(a, b, c, b, d, c, a, c, b, b, c, d);
    }
  });
  return new THREE.BufferAttribute(new Uint16Array(idx), 1);
}

// ---------------- shaders ----------------
const VERT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${ATMO_GLSL}
uniform vec2 uTileRel; uniform float uTileSize; uniform vec3 uMerc; uniform vec2 uCamLL; uniform vec2 uNoiseOff; uniform vec2 uDetOff; uniform mat4 uShadowMatrix;
attribute vec3 aOcn; varying vec3 vOcn; attribute float aDry; varying float vDry;
varying vec2 vUv; varying vec3 vN; varying float vH; varying vec3 vRel; varying vec3 vAerial; varying vec3 vT;
varying float vDist; varying vec2 vNoise; varying float vSunMu; varying float vSlope; varying vec3 vUp; varying vec2 vDet; varying vec4 vShadow;
void main(){
  vec2 p = uTileRel + position.xz*uTileSize;
  float dp = length(p);
  float w = smoothstep(20000.0, 120000.0, dp);
  if (w > 0.0) {
    float mx = uMerc.x + position.x*uMerc.z;
    float my = uMerc.y - position.z*uMerc.z;
    float lon = mx/6378137.0;
    float lat = 2.0*atan(exp(my/6378137.0)) - 1.5707963;
    float dl = lon - uCamLL.y; dl -= 6.2831853*floor((dl+3.1415927)/6.2831853);
    float la1 = uCamLL.x;
    float s1 = sin((lat-la1)*0.5), s2 = sin(dl*0.5);
    float a = s1*s1 + cos(la1)*cos(lat)*s2*s2;
    float d = 2.0*ATM_R*asin(min(sqrt(a),1.0));
    float brg = atan(sin(dl)*cos(lat), cos(la1)*sin(lat) - sin(la1)*cos(lat)*cos(dl));
    p = mix(p, vec2(sin(brg), -cos(brg))*d, w);
    dp = length(p);
  }
  float h = position.y;
  float th = dp/ATM_R;
  vec2 dir = dp > 1e-3 ? p/dp : vec2(0.0, 1.0);
  // Perto da câmera, um pequeno erro absoluto de sin(th) na GPU é
  // multiplicado pelo raio da Terra. Usar as séries de sinc e 1-cos
  // na projeção esférica local, preservando altitude e curvatura.
  float s = sin(th), c = cos(th), hs = sin(th*0.5);
  vec3 wp = vec3(dir.x*(ATM_R+h)*s, h*c - ATM_R*2.0*hs*hs, dir.y*(ATM_R+h)*s);
  if (dp < 20000.0) {
    float t2 = th*th;
    float sinc = 1.0 - t2/6.0;
    float drop = t2*(0.5 - t2/24.0);
    float fade = smoothstep(10000.0, 20000.0, dp);
    s = mix(th*sinc, s, fade);
    c = mix(1.0 - drop, c, fade);
    vec2 xz = p*((1.0 + h/ATM_R)*sinc);
    wp = mix(vec3(xz.x, h - (ATM_R+h)*drop, xz.y), wp, fade);
  }
  vec3 ax = vec3(dir.y, 0.0, -dir.x);
  vec3 n = normal;
  vN = n*c + cross(ax, n)*s + ax*dot(ax, n)*(1.0-c);
  vUp = vec3(dir.x*s, c, dir.y*s);
  vSunMu = dot(vUp, uSunDir);
  vSlope = normal.y;
  vH = h; vUv = position.xz; vNoise = uNoiseOff + position.xz*uTileSize; vOcn = aOcn; vDry = aDry;
  vShadow = uShadowMatrix * vec4(wp, 1.0);
  vDet = uDetOff + position.xz*uTileSize; // coordenada pequena (0–64 m + tile), presa ao mundo: não perde precisão
  vec3 rel = wp - vec3(0.0, uCamAlt, 0.0);
  float L = max(length(rel), 0.01);
  vRel = rel; vDist = dp;
  vec3 T;
  vAerial = aerial(uCamAlt, h, L, dot(rel/L, uSunDir), vSunMu, T);
  vT = T;
  gl_Position = projectionMatrix * (viewMatrix * vec4(wp, 1.0));
  #include <logdepthbuf_vertex>
}`;

// Água pela cor da foto: mar e lagoas rasas que o relevo marca 1–4 m acima de zero são azul-escuros na foto.
// A sombra de prédio também é azul-escura (só o céu azul a ilumina) e virava lagoa no meio da cidade (Pentágono,
// Crystal City). A sombra é quase preta ou com o azul estourado sobre o verde (ruído do JPEG no escuro) e, na média de
// ~32 m em volta (mipmap da foto), se mistura com telhados e asfalto claros e deixa de ser azul; o mar e a lagoa
// continuam azuis. Cores lineares (a foto é sRGB). Medido em fotos reais da Esri: tests/geo/auditoria/imagens/agua-foto.py
// Nos centros de arranha-céus (Tóquio, Osaka, Miami, Jacarta) a sombra é tão larga que a área de ~32 m inteira fica
// azul-escura: aí olha também a média de ~128 m (lgUp níveis de mip acima), que já pega telhado e rua e deixa de ser
// azul; o mar, a baía e a lagoa continuam azuis nessa escala. Varredura de 91 lugares: agua-mundo.py
export const AGUA_FOTO = { pxBR: 2.2, pxBG: 0.85, pxBGmax: 2.0, pxLum: [0.006, 0.22], areaM: 32, arBR: 1.6, arBG: 0.8, arBGmax: 2.0, arLum: [0.006, 0.22], lgUp: 2, lgBR: 1.3 };
const LUM = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
// p = cor do pixel, a = cor média da área em volta, a2 = média da área maior (mesma regra do shader, para os testes)
export function fotoAgua(p, a, a2, W = AGUA_FOTO) {
  const l = LUM(p), la = LUM(a);
  return p[2] > p[0] * W.pxBR && p[2] > p[1] * W.pxBG && p[2] < p[1] * W.pxBGmax && l > W.pxLum[0] && l < W.pxLum[1]
    && a[2] > a[0] * W.arBR && a[2] > a[1] * W.arBG && a[2] < a[1] * W.arBGmax && la > W.arLum[0] && la < W.arLum[1]
    && a2[2] > a2[0] * W.lgBR;
}
const SRGB_LIN = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const gf = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(v)); // número como float do GLSL
const W_ = AGUA_FOTO;
const FOTO_AGUA_GLSL = /* glsl */`
bool fotoAguaPx(vec3 p, float l) {
  return p.b > p.r * ${gf(W_.pxBR)} && p.b > p.g * ${gf(W_.pxBG)} && p.b < p.g * ${gf(W_.pxBGmax)} && l > ${gf(W_.pxLum[0])} && l < ${gf(W_.pxLum[1])};
}
bool fotoAguaArea(vec3 a) {
  float la = dot(a, vec3(0.2126, 0.7152, 0.0722));
  return a.b > a.r * ${gf(W_.arBR)} && a.b > a.g * ${gf(W_.arBG)} && a.b < a.g * ${gf(W_.arBGmax)} && la > ${gf(W_.arLum[0])} && la < ${gf(W_.arLum[1])};
}
bool fotoAguaLonge(vec3 a) { return a.b > a.r * ${gf(W_.lgBR)}; }`;

const FRAG = /* glsl */`
#include <common>
#include <packing>
#include <logdepthbuf_pars_fragment>
${ATMO_GLSL}
uniform float uCloudLod; uniform sampler2D uParent; uniform vec2 uParentOffset; uniform float uParentMix;
uniform sampler2D uTex; uniform sampler2D uDetail; uniform sampler2D uShadowMap; uniform float uShadowOn; uniform float uShadowTexel; uniform float uHasTex; uniform vec4 uUvX; uniform float uMaxDist;
uniform float uTileSize; // lado do tile em metros
uniform float uSnowLine; uniform float uAutumn; uniform float uWinter; uniform vec3 uMoon; uniform float uTime; uniform float uFade;
uniform float uFlat; uniform vec2 uFlatD; uniform float uArid; uniform vec3 uBiome; // tundra, taiga, campo seco
uniform sampler2D uLights; uniform vec4 uLightsBox; uniform float uLightsOn; uniform float uWet; uniform float uWindS; uniform float uFrozen; uniform vec3 uSeaCol; uniform vec3 uFreshCol;
varying float vDry; // 1 = terra seca abaixo do nível do mar (DEPRESSOES)
varying vec3 vOcn; // mapa de ruas: x = é mar (ou lago, rio), y = é areia de praia; y negativo = lago ou rio (0 onde o mapa não chegou); z = cidade (prédio perto)
varying vec2 vUv; varying vec3 vN; varying float vH; varying vec3 vRel; varying vec3 vAerial; varying vec3 vT;
varying float vDist; varying vec2 vNoise; varying float vSunMu; varying float vSlope; varying vec3 vUp; varying vec2 vDet; varying vec4 vShadow;
// Etapa 2 — chão de perto com cores lisas por tipo. O tipo sai da cor da foto de satélite (suavizada):
// verde → mata (escuro) ou grama; amarelado/avermelhado → areia, capim seco ou terra (puxando o tom da região:
// cânion vermelho, duna branca); sem cor → asfalto ou concreto; claro sem cor → areia clara (neve lá no alto);
// sombra funda (não dá para saber o tipo) → fica a foto suavizada. Calibrado em 14 lugares do mundo.
const float CITY_GLOW = 0.035;
// pontos de luz numa grade de células de cs metros (média ~1): um ponto em ~38% das células, tamanho mínimo de meio pixel
float lightDots(vec2 p, float cs) {
  vec2 dc = p / cs, di = floor(dc), df = fract(dc) - 0.5;
  float hh = fract(sin(dot(di, vec2(127.1, 311.7))) * 43758.5453);
  vec2 off = vec2(fract(hh * 17.3), fract(hh * 9.1)) - 0.5;
  float pix = max(length(fwidth(dc)), 1e-4), rr = 0.12 + pix * 0.5;
  float d = step(0.62, hh) * smoothstep(rr, 0.0, length(df - off * 0.6)) * (0.0144 / (rr * rr)) * 190.0;
  return mix(d, 1.0, smoothstep(0.35, 1.2, pix));
} // força das luzes das cidades vistas do alto
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
${FOTO_AGUA_GLSL}
const vec3 C_FOREST = vec3(0.204, 0.318, 0.165), C_GRASS = vec3(0.4, 0.565, 0.247), C_STRAW = vec3(0.6, 0.557, 0.384);
const vec3 C_SAND = vec3(0.831, 0.776, 0.639), C_SOIL = vec3(0.604, 0.478, 0.361), C_ASPH = vec3(0.416, 0.424, 0.435);
const vec3 C_CONC = vec3(0.659, 0.655, 0.635), C_WHITE = vec3(0.827, 0.808, 0.765), C_SNOW = vec3(0.929, 0.941, 0.953);
vec3 tintTo(vec3 pc, vec3 bt){ return pc * 0.5 + clamp(bt * dot(pc, LUMA), 0.0, 1.0) * 0.5; }
vec3 flatGround(vec3 cl, vec3 bigl, float h){
  vec3 c = pow(max(cl, vec3(0.0)), vec3(1.0/2.2)), big = pow(max(bigl, vec3(0.0)), vec3(1.0/2.2));
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), m = max(mx, 1e-3), v = mx, sat = (mx - mn) / m;
  float gr = (c.g - c.r) / m, gb = (c.g - c.b) / m, rb = (c.r - c.b) / m;
  // no deserto (uArid) a pedra escura verde-oliva não é mata: lá só o verde saturado de oásis e lavoura
  float veg = smoothstep(-0.03, 0.04, gr) * smoothstep(0.04, 0.12, gb) * smoothstep(0.12 + 0.23 * uArid, 0.22 + 0.23 * uArid, sat);
  float forest = veg * (1.0 - smoothstep(0.36, 0.5, v)), grass = veg - forest;
  float warm = smoothstep(0.1, 0.2, rb) * (1.0 - veg);
  float sand = warm * smoothstep(0.64, 0.8, v); // só o bem claro é areia; lavoura colhida (mais escura) vira capim seco
  float straw = (warm - sand) * smoothstep(0.8, 0.9, c.g / max(c.r, 1e-3));
  float soil = warm - sand - straw;
  float gray = clamp(1.0 - veg - warm, 0.0, 1.0);
  float bright = gray * smoothstep(0.72, 0.88, v); gray -= bright; // claro sem cor: duna branca; cidade clara fica concreto
  vec3 bt = big / max(dot(big, LUMA), 1e-3);
  // capim seco e terra guardam parte do claro/escuro da foto: lavoura colhida escura não vira areia de praia
  // Apenas vegetação em modo simplificado: não tingir asfalto, rocha ou o modo foto.
  vec3 leaves = mix(C_FOREST, vec3(0.16, 0.265, 0.215), uBiome.y);
  vec3 groundCover = mix(C_GRASS, vec3(0.56, 0.52, 0.30), uBiome.z);
  vec3 tundra = vec3(0.43, 0.415, 0.29);
  vec3 o = forest * mix(leaves, tundra * 0.8, uBiome.x) + grass * mix(groundCover, tundra, uBiome.x) + sand * tintTo(C_SAND, bt) + (straw * tintTo(C_STRAW, bt) + soil * tintTo(C_SOIL, bt)) * clamp(v / 0.6, 0.7, 1.1)
         + gray * mix(C_ASPH, C_CONC, smoothstep(0.28, 0.55, v)) + bright * mix(C_WHITE, C_SNOW, smoothstep(1200.0, 1800.0, h));
  o /= max(forest + grass + sand + straw + soil + gray + bright, 1e-3);
  o = mix(o, c, 1.0 - smoothstep(0.1, 0.2, v));
  o = mix(o, c, 0.15); // um pouco da foto: tira o ar de plástico e suaviza os erros de tipo
  return pow(o, vec3(2.2));
}
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ return vn(p)*0.55 + vn(p*2.13)*0.28 + vn(p*4.7)*0.17; }
void main(){
  #include <logdepthbuf_fragment>
  if (vDist > uMaxDist) discard;
  vec3 n = normalize(vN);
  bool water = vH < 0.3 && vDry < 0.5;
  // O ruído desloca a linha no máximo 190 m e a transição começa
  // 250 m abaixo. Evitar as duas avaliações de fbm fora dessa faixa.
  bool canSnow = vH > uSnowLine - 440.0 && vSlope > 0.57;
  vec3 alb, raw = vec3(0.0), coarse = vec3(0.0);
  float blend = 0.0;
  // nível de mipmap que a foto usaria aqui (derivadas fora de qualquer if: ficam válidas em todos os pixels)
  vec2 tuv = uUvX.xy + vUv*uUvX.zw, tdx = dFdx(tuv * 256.0), tdy = dFdy(tuv * 256.0);
  float tlod = log2(max(max(length(tdx), length(tdy)), 1e-4));
  float fl = uFlat * (1.0 - smoothstep(uFlatD.x, uFlatD.y, length(vRel)));
  float nz = 0.5;
  if (uHasTex < 0.5 || fl > 0.001 || canSnow || uAutumn > 0.001) nz = fbm(vNoise*0.004);
  if (uHasTex > 0.5) {
    raw = texture2D(uTex, tuv).rgb;
    // Só a foto imediatamente anterior, já disponível. -1 = sem essa foto.
    // Uma mancha branca só é candidata se for extensa, neutra, abaixo da neve
    // e a mesma área mostrar vegetação no outro mosaico.
    coarse = raw;
    if (uParentMix >= 0.0) {
      vec2 edge = min(tuv, 1.0 - tuv);
      float seam = 1.0 - smoothstep(0.0, 0.024, min(edge.x, edge.y));
      blend = max(uParentMix, max(0.48 * seam, 0.32 * smoothstep(1.8, 3.5, tlod)));
      float white = min(raw.r, min(raw.g, raw.b));
      bool candidate = white > 0.07 && vH > 8.0 && vH < uSnowLine - 500.0 && vSlope > 0.76
                       && max(raw.r, max(raw.g, raw.b)) - white < 0.24;
      if (blend > 0.0 || candidate) {
        coarse = textureLod(uParent, uParentOffset + tuv * 0.5, max(tlod - 1.0, 0.0)).rgb;
        if (candidate) {
          float neutral = 1.0 - smoothstep(0.10, 0.24, max(raw.r, max(raw.g, raw.b)) - white);
          // Janela de pelo menos ~36 m nos níveis próximos: um telhado
          // pequeno e isolado não é uma nuvem.
          float cover = dot(textureLod(uTex, tuv, uCloudLod).rgb, LUMA);
          vec3 context = textureLod(uParent, uParentOffset + tuv * 0.5, 1.5).rgb;
          float green = context.g - max(context.r, context.b);
          float cloud = neutral * smoothstep(0.07, 0.16, white) * smoothstep(0.095, 0.23, cover);
          blend = max(blend, cloud * smoothstep(0.003, 0.013, green));
        }
      }
    }
    raw = mix(raw, coarse, blend);
    alb = raw;
    // perto: cor lisa pelo tipo de chão; de longe volta a ser a foto de satélite
    if (fl > 0.001) {
      vec3 local = mix(textureLod(uTex, tuv, max(tlod, 2.0)).rgb, coarse, blend);
      vec3 region = mix(textureLod(uTex, tuv, max(tlod + 1.0, 4.0)).rgb, coarse, blend);
      alb = mix(alb, flatGround(local, region, vH) * (0.95 + 0.1 * nz), fl);
    }
    // paredões: a foto é tirada de cima e, nas encostas íngremes, vira listras esticadas.
    // Ali usa a cor média da foto (mipmap borrado) com textura de rocha na vertical.
    float steep = 1.0 - smoothstep(0.42, 0.72, vSlope);
    if (steep > 0.0) {
      vec3 avg = mix(textureLod(uTex, tuv, max(tlod + 2.0, 3.5)).rgb, coarse, blend);
      if (fl > 0.001) avg = mix(avg, flatGround(avg, avg, vH), fl);
      // Projeções verticais em dois planos: x+z colapsava nas faces diagonais.
      // Períodos divisores dos 64 m de vDet, sem faixas periódicas de altitude.
      float wx = n.x*n.x / max(dot(n.xz, n.xz), 0.001);
      vec2 yz = texture2D(uDetail, vec2(vDet.y, vH) / 32.0).rg;
      vec2 xy = texture2D(uDetail, vec2(vDet.x, vH) / 32.0).rg;
      vec2 grain = mix(xy, yz, wx) - 0.5;
      alb = mix(alb, avg * (0.94 + dot(grain, vec2(0.63, 0.39))), steep);
    }
  } else {
    vec3 grass = mix(vec3(0.05,0.09,0.03), vec3(0.11,0.12,0.05), nz);
    vec3 rock = mix(vec3(0.10,0.095,0.09), vec3(0.18,0.16,0.14), nz);
    alb = mix(rock, grass, smoothstep(0.7, 0.88, vSlope) * (1.0 - smoothstep(2200.0, 3000.0, vH)));
    if (water) alb = vec3(0.01, 0.03, 0.05);
  }
  float lum = dot(alb, vec3(0.2126, 0.7152, 0.0722)), rlum = dot(raw, vec3(0.2126, 0.7152, 0.0722));
  // (decide pela foto original, não pela cor lisa)
  // faixa de areia na beira-mar: clara e amarelada na foto → é chão, não água
  if (water && uHasTex > 0.5 && raw.r > raw.b * 1.12 && rlum > 0.16) water = false;
  // mar e lagoas rasas que o relevo marca 1–4 m acima de zero: azul-escuro na foto → é água. Só se a área de ~32 m
  // em volta também for azul-escura e a de ~128 m ainda azul: sombra de prédio não é lagoa (AGUA_FOTO)
  else if (!water && uHasTex > 0.5 && vH < 12.0 && vOcn.z < 0.5 && fotoAguaPx(raw, rlum)) { // e não no meio da cidade (vOcn.z)
    float lvA = log2(${gf(W_.areaM)} * uUvX.z * 256.0 / uTileSize);
    water = fotoAguaArea(mix(textureLod(uTex, tuv, clamp(lvA, 0.0, 8.0)).rgb, coarse, blend))
      && fotoAguaLonge(mix(textureLod(uTex, tuv, clamp(lvA + ${gf(W_.lgUp)}, 0.0, 8.0)).rgb, coarse, blend));
  }
  // onde o mapa de ruas diz o que é, ele manda: água turva da baía (verde-marrom na foto) continua sendo mar
  // (a cor da foto confundia com areia ou asfalto e, molhada de chuva, ficava preta) e a areia da praia é chão.
  // Cobertura contínua nos pixels mistos do mapa. Sem mapa conserva a
  // decisão por altitude/foto e as depressões continentais.
  float edge = clamp(fwidth(vOcn.x), 0.085, 0.28);
  float mapped = smoothstep(0.5 - edge, 0.5 + edge, vOcn.x);
  // A máscara não distingue terra de ausência de dados. Aumentar a
  // cobertura não pode abrir uma faixa seca onde a foto já indica água.
  float shore = max(float(water), mapped);
  shore *= 1.0 - smoothstep(0.25, 0.75, vOcn.y);
  water = shore > 0.001;
  vec3 land = alb;
  if (water && uHasTex > 0.5) {
    // Limitar reflexos e embarcações, preservando a cromaticidade da foto.
    alb = mix(textureLod(uTex, tuv, max(tlod, 3.0)).rgb, coarse, blend);
    lum = dot(alb, LUMA);
    alb *= min(1.0, 0.13 / max(lum, 0.001));
  } else if (water) alb = vec3(0.02, 0.05, 0.065);
  if (!water) {
    float green = clamp((alb.g - max(alb.r, alb.b)) * 12.0, 0.0, 1.0);
    // outono: folhas mudam de cor
    vec3 aut = vec3(alb.g*1.25 + alb.r*0.3, alb.g*0.62 + alb.r*0.1, alb.b*0.5);
    if (uAutumn > 0.001) alb = mix(alb, aut, uAutumn * green * smoothstep(0.3, 0.7, nz + 0.2));
    // inverno sem neve: vegetação sem vida
    alb = mix(alb, vec3(lum)*vec3(1.08, 1.0, 0.88), uWinter * 0.4);
    // neve pela estação, altitude e inclinação
    if (canSnow) {
      // Encostas iluminadas e íngremes retêm menos neve.
      float exposure = max(0.0, dot(n.xz, uSunDir.xz));
      float line = uSnowLine + (nz - 0.5) * 380.0 + exposure * 160.0;
      float retention = smoothstep(0.57, 0.91, vSlope);
      float sn = smoothstep(line - 250.0, line + 250.0, vH);
      float patchy = smoothstep(0.3, 0.62, fbm(vNoise * 0.021) + sn * 0.45 - 0.2);
      float snow = sn * retention * mix(patchy, 1.0, smoothstep(line + 250.0, line + 1100.0, vH));
      snow *= mix(1.0, 0.5, green);
      vec3 snowCol = vec3(0.6, 0.64, 0.7) * (0.6 + 0.9 * clamp(lum * 4.0, 0.0, 1.0));
      alb = mix(alb, snowCol, snow);
    }
  }
  float dNear = 1.0 - smoothstep(20.0, 140.0, length(vRel));
  if (!water && dNear > 0.0) {
    // detalhe de perto: textura repetível ancorada no chão (4 m e 16 m), não na câmera
    vec3 d1 = texture2D(uDetail, vDet / 4.0).rgb, d2 = texture2D(uDetail, vDet / 16.0).rgb;
    alb *= 1.0 + dNear * ((d1.r - 0.5) * 0.5 + (d2.g - 0.5) * 0.3);
  }
  vec3 ts = sunTransmit(max(vH, 0.0), vSunMu) * (1.0 - 0.78*uOvercast);
  float ndl = max(dot(n, uSunDir), 0.0);
  // sombra das casas, árvores, postes e do personagem sobre o chão (mapa de sombra do sol, 4 amostras)
  float shd = 1.0;
  if (uShadowOn > 0.5) {
    vec3 sc = vShadow.xyz / vShadow.w;
    float e = max(abs(sc.x - 0.5), abs(sc.y - 0.5)) * 2.0;
    if (e < 1.0 && sc.z < 1.0 && sc.z > 0.0) {
      float s4 = 0.0;
      s4 += step(sc.z - 0.0007, unpackRGBAToDepth(texture2D(uShadowMap, sc.xy + vec2(-0.6, -0.4) * uShadowTexel)));
      s4 += step(sc.z - 0.0007, unpackRGBAToDepth(texture2D(uShadowMap, sc.xy + vec2(0.6, -0.5) * uShadowTexel)));
      s4 += step(sc.z - 0.0007, unpackRGBAToDepth(texture2D(uShadowMap, sc.xy + vec2(-0.5, 0.6) * uShadowTexel)));
      s4 += step(sc.z - 0.0007, unpackRGBAToDepth(texture2D(uShadowMap, sc.xy + vec2(0.4, 0.5) * uShadowTexel)));
      shd = mix(s4 * 0.25, 1.0, smoothstep(0.8, 1.0, e));
    }
  }
  vec3 light = ts * SUNK * (0.3 + 0.85*ndl) * mix(0.42, 1.0, shd) + uAmbient * 0.9 + uMoon * (0.4 + 0.6*max(n.y, 0.0));
  if (!water) alb *= 1.0 - 0.3 * uWet; // chão molhado de chuva fica mais escuro
  vec3 col = alb * light;
  if (!water && uWet > 0.01) { // e brilha um pouco (reflexo do céu nas poças), mais no chão plano
    float fw = pow(1.0 - max(dot(normalize(-vRel), n), 0.0), 4.0);
    col += uWet * fw * max(n.y, 0.0) * (uAmbient * 1.3 + ts * 0.06 + uMoon) * 0.6;
  }
  // Etapa 4 — à noite, as cidades brilham vistas do alto (foto noturna da NASA); perto quem ilumina são ruas e janelas
  if (uLightsOn > 0.001 && !water) {
    vec2 luv = (vRel.xz - uLightsBox.xy) / (uLightsBox.zw - uLightsBox.xy);
    if (luv.x > 0.0 && luv.y > 0.0 && luv.x < 1.0 && luv.y < 1.0) {
      vec3 cl = texture2D(uLights, luv).rgb;
      float far = smoothstep(400.0, 2500.0, length(vRel.xz)), city = smoothstep(0.08, 0.45, dot(cl, LUMA)) * far;
      col *= 1.0 - 0.55 * city * uLightsOn; // chão da cidade escuro: quem aparece são as luzes (não um cinza de luar)
      // pontos de luz em vez de um cobertor laranja: postes e janelas (células de 16 m) e, mais longe, grupos de luzes
      // (64 m); quando o pixel cobre várias células viram o brilho médio (mesma luz no total, sem piscar)
      vec2 dc = vDet / 16.0;
      float pix = max(length(fwidth(dc)), 1e-4);
      float pat = mix(lightDots(vDet, 16.0), lightDots(vDet, 64.0), smoothstep(0.4, 1.0, pix));
      // metrópole inteira acesa (São Paulo) não vira um cobertor claro: o brilho médio tem teto
      col += min(cl * cl, vec3(0.55)) * vec3(1.0, 0.7, 0.38) * uLightsOn * far * CITY_GLOW * pat;
    }
  }
  if (water) {
    vec3 V = normalize(-vRel);
    float wd = length(vRel);
    // ondas crescem com o vento (mar calmo sem vento, encrespado no temporal)
    float wk = 0.55 + clamp(uWindS / 9.0, 0.0, 2.0);
    vec2 q = vNoise*0.03 + uTime*0.2*(0.8 + uWindS / 15.0);
    float amp = (0.12 + 0.2*(1.0 - smoothstep(40.0, 1200.0, wd))) * wk;
    vec3 wn = normalize(vUp + vec3(vn(q)-0.5 + (vn(q*4.3+3.0)-0.5)*0.5, 0.0, vn(q+17.3)-0.5 + (vn(q*4.3+9.0)-0.5)*0.5)*amp);
    float fres = 0.02 + 0.98*pow(1.0 - max(dot(V, wn), 0.0), 5.0);
    // Proporção de água doce dentro da parte molhada, inclusive na foz.
    float fresh = smoothstep(0.02, 0.98, -vOcn.y / max(vOcn.x, 0.001));
    float signalStrength = uHasTex * smoothstep(0.004, 0.035, lum);
    float regional = signalStrength * mix(0.47, 0.68, fresh);
    vec3 body = mix(mix(uSeaCol, uFreshCol, fresh), alb, regional) * light;
    vec3 R = reflect(-V, wn);
    float sd = max(dot(R, uSunDir), 0.0);
    col = mix(body, uAmbient * 1.3 + ts * 0.05, fres * 0.8) + ts * SUNK * (pow(sd, 300.0) * 50.0 + pow(sd, 22.0) * 0.5) * (1.0 - uOvercast);
    // lago e rio congelados: gelo, como a água desenhada pelo mapa por cima (o mar não congela)
    col = mix(col, vec3(0.55, 0.6, 0.66) * light + uAmbient * 0.2, uFrozen * fresh);
    col = mix(land * light * (1.0 - 0.3 * uWet), col, shore);
  }
  col = col * vT + vAerial + uMoon * 0.7 * (vec3(1.0) - vT); // à noite a distância some no céu de luar, não no preto
  gl_FragColor = vec4(col, uFade);
}`;

// ---------------- correções do relevo ----------------
// Onde o mapa de altitude erra feio num pico fino (suavizado e fora do lugar), um cone com o topo no ponto certo:
// o chão só sobe onde estava mais baixo que o cone. Corcovado: o mapa dava 529 m no Cristo e o topo (645 m) 140 m a
// oeste; o topo real tem ~710 m e é onde a estátua está.
const DEM_FIXES = [
  { lat: -22.95192, lon: -43.21049, h: 706, flat: 16, slope: 1.3, r: 300 },
].map((f) => ({ ...f, mx: lonToMx(f.lon), my: latToMy(f.lat), c: Math.cos(f.lat * DEG) }));
// Monumento que o próprio mapa de altitude já traz (pirâmide, mausoléu): o radar mediu o monumento, suavizou e
// deslocou para o lado, e o modelo ficava com um morro de areia saindo pelas faces (a rampa na frente de Quéops).
// Dentro do quadrado da base o chão fica no nível do terreno em volta (h) e volta ao normal em `blend` metros.
const DEM_CUTS = [
  { lat: 29.97923, lon: 31.13423, h: 58, half: 120, blend: 70 },  // Quéops (o morro do radar vai até 180 m a leste e ao sul)
  { lat: 29.97611, lon: 31.13077, h: 70, half: 112, blend: 65 },  // Quéfren
  { lat: 29.97252, lon: 31.12825, h: 72, half: 56, blend: 30 },   // Miquerinos
  { lat: 27.17501, lon: 78.04209, h: 165, half: 55, blend: 60 },  // Taj Mahal (morro de 15 m a leste da plataforma)
  // só abaixa (lower): o radar mediu o prédio como morro, mas o mar e o chão mais baixo em volta ficam como estão
  { lat: 41.890267, lon: 12.492346, h: 28.5, half: 98, blend: 40, lower: true },  // Coliseu (arena dava 38–47 m)
  { lat: -33.85694, lon: 151.21512, h: 3.5, half: 110, blend: 25, lower: true },  // Ópera de Sydney (as cascas davam 28 m)
].map((f) => ({ ...f, mx: lonToMx(f.lon), my: latToMy(f.lat), c: Math.cos(f.lat * DEG) }));
// Terra seca abaixo do nível do mar. Fora destas caixas, relevo abaixo de zero é fundo de mar: vira 0 e é desenhado
// como água. Dentro delas a altura negativa é chão de verdade: o Vale da Morte (-86 m) e o Vale Imperial (El Centro
// a -15 m, lavouras a -60 m) viravam um mar raso onde o jogador nadava. Lago no meio (Mar de Salton, -70 m) continua
// água: quem desenha é o mapa (perto) e a foto azul (longe). Caixas só onde não há mar.
const DEPRESSOES = [ // [lat0, lat1, lon0, lon1, piso]: abaixo do piso é falha do radar (buraco de centenas de m)
  [35.7, 36.8, -117.3, -116.5, -90],   // Vale da Morte (Badwater -86 m)
  [32.1, 33.85, -116.45, -115.0, -80], // Vale Imperial, Coachella, Mar de Salton (-70 m), Mexicali e Laguna Salada
  [30.9, 32.95, 35.35, 35.7, -440],    // Vale do Jordão: Mar Morto (-430 m), Jericó, Mar da Galileia (-210 m)
  [28.5, 30.4, 25.9, 29.6, -140],      // Depressão de Qattara, Egito (-133 m)
  [29.05, 29.4, 25.0, 25.95, -22],     // Oásis de Siwa (-19 m)
  [29.3, 29.62, 30.3, 30.95, -50],     // Faium: Lago Qarun (-43 m) e lavouras em volta
  [30.2, 30.55, 30.05, 30.5, -28],     // Wadi El Natrun (-23 m)
  [42.4, 43.2, 88.5, 90.0, -160],      // Depressão de Turpan, China (-154 m)
  [13.2, 14.6, 39.9, 40.6, -130],      // Depressão de Danakil, Etiópia (Dallol, -125 m)
  [33.7, 34.45, 5.5, 7.1, -42],        // Chott Melrhir, Argélia (-40 m)
  [18.38, 18.62, -71.85, -71.35, -46], // Lago Enriquillo, República Dominicana (-40 m)
  [-29.7, -27.8, 136.6, 138.2, -18],   // Lago Eyre, Austrália (-15 m)
  [-49.8, -49.3, -68.75, -68.0, -110], // Gran Bajo de San Julián: Laguna del Carbón, Argentina (-105 m)
  [52.32, 52.6, 5.42, 5.85, -9],       // pôlderes da Holanda (-3 a -7 m): Flevoland leste (Lelystad, Dronten)
  [52.32, 52.45, 5.12, 5.42, -9],      //   Flevoland sul (Almere, Zeewolde)
  [52.26, 52.36, 4.62, 4.78, -9],      //   Haarlemmermeer (Schiphol)
  [51.99, 52.05, 4.56, 4.66, -9],      //   Zuidplaspolder (-6,7 m, o ponto mais baixo do país)
  [51.935, 51.99, 4.47, 4.62, -9],     //   Roterdã: Prins Alexander
  [52.62, 52.77, 5.7, 5.95, -9],       //   Noordoostpolder (Emmeloord)
  [52.8, 52.9, 4.97, 5.04, -9],        //   Wieringermeer
  [52.49, 52.6, 4.85, 5.0, -9],        //   Beemster e Purmer
  // caixas que encostam no mar: o mar do mapa de ruas (mapa de mar do tile) continua água dentro delas
  [44.78, 45.12, 11.95, 12.42, -6],    // delta do Pó, Itália (Polesine: Porto Tolle, Adria, -4 m)
  [55.7, 55.82, 11.35, 11.6, -8],      // Lammefjord, Dinamarca (fiorde drenado, -7 m)
  [52.35, 52.65, -0.35, 0.35, -4],     // Fens, Inglaterra (Holme Fen -2,75 m)
  // minas a céu aberto com o fundo abaixo do nível do mar (medido no Mapterhorn): viravam um lago falso no fundo da cava
  [50.845, 50.935, 6.36, 6.6, -330],   // Hambach e Inden, Alemanha (-321 m)
  [51.035, 51.1, 6.42, 6.56, -115],    // Garzweiler, Alemanha (-104 m)
  [51.23, 51.255, 19.22, 19.285, -85], // Bełchatów, Polônia (-74 m)
  [41.83, 41.855, 123.845, 123.925, -340], // Fushun (cava oeste), China (-328 m)
  [11.5, 11.58, 79.44, 79.545, -105],  // Neyveli, Índia (-94 m)
  [62.52, 62.535, 113.98, 114.0, -125], // Mir, Rússia (-112 m)
  [-24.0, -23.985, 31.12, 31.137, -270], // Palabora, África do Sul (-257 m)
  [-8.973, -8.958, 116.862, 116.879, -130], // Batu Hijau, Indonésia (-121 m)
  [67.068, 67.088, 20.938, 20.957, -135], // Aitik, Suécia (-125 m)
].map(([a0, a1, o0, o1, f]) => ({ x0: lonToMx(o0), x1: lonToMx(o1), y0: latToMy(a0), y1: latToMy(a1), f }));
// Bacia do Cáspio: o mar fica a -28 m e as cidades da beira (Baku, Atyrau, Astracã, Makhachkala) também abaixo de zero —
// viravam mar falso, com prédios dentro d'água. Ali o relevo sobe 28,6 m (o mar vai para ~0 e continua água; a terra
// fica acima dele), com rampa suave de 0,6° na volta para não fazer degrau.
const BACIAS = [{ lat0: 36.3, lat1: 48.6, lon0: 45.6, lon1: 55.3, off: 28.6, fade: 0.6 }]
  .map((b) => ({ ...b, x0: lonToMx(b.lon0 - b.fade * 1.5), x1: lonToMx(b.lon1 + b.fade * 1.5), y0: latToMy(b.lat0 - b.fade), y1: latToMy(b.lat1 + b.fade) }));
// quanto o relevo foi subido num ponto (para o altímetro mostrar a altitude de verdade: Baku a -28 m, não a 0)
const basinAt = (b, lat, lon) => {
  const dist = Math.hypot(Math.max(0, b.lat0 - lat, lat - b.lat1), Math.max(0, b.lon0 - lon, lon - b.lon1) * Math.cos(lat * DEG));
  if (dist >= b.fade) return 0;
  const t = dist / b.fade; return b.off * (1 - t * t * (3 - 2 * t));
};
export function altOffset(lat, lon) { let o = 0; for (const b of BACIAS) o += basinAt(b, lat, lon); return o; }
function basinOffset(z, x, y, d) {
  const ts = tileSize(z), mx0 = -MERC_MAX + x * ts, my0 = MERC_MAX - y * ts, px = ts / 256;
  for (const b of BACIAS) {
    if (b.x1 < mx0 || b.x0 > mx0 + ts || b.y1 < my0 - ts || b.y0 > my0) continue;
    const lons = new Float32Array(256);
    for (let i = 0; i < 256; i++) lons[i] = mxToLon(mx0 + (i + 0.5) * px);
    for (let j = 0; j < 256; j++) {
      const lat = myToLat(my0 - (j + 0.5) * px), cl = Math.cos(lat * DEG), dLat = Math.max(0, b.lat0 - lat, lat - b.lat1);
      for (let i = 0; i < 256; i++) {
        const dist = Math.hypot(dLat, Math.max(0, b.lon0 - lons[i], lons[i] - b.lon1) * cl);
        if (dist >= b.fade) continue;
        const t = dist / b.fade; d[j * 256 + i] += b.off * (1 - t * t * (3 - 2 * t));
      }
    }
  }
}
const wrapMx = (mx) => ((mx + MERC_MAX) % (2 * MERC_MAX) + 2 * MERC_MAX) % (2 * MERC_MAX) - MERC_MAX;
const deprAt = (mx, my) => { mx = wrapMx(mx); for (const d of DEPRESSOES) if (mx >= d.x0 && mx <= d.x1 && my >= d.y0 && my <= d.y1) return d; return null; };
// piso da caixa de DEPRESSOES num ponto (null fora delas)
export const pisoDepressao = (lat, lon) => deprAt(lonToMx(lon), latToMy(lat))?.f ?? null;
const deprTile = (mx0, my1, ts) => { mx0 = wrapMx(mx0); for (const d of DEPRESSOES) if (mx0 <= d.x1 && mx0 + ts >= d.x0 && my1 - ts <= d.y1 && my1 >= d.y0) return true; return false; };
function fixDem(z, x, y, d) {
  basinOffset(z, x, y, d);
  const ts = tileSize(z), mx0 = -MERC_MAX + x * ts, my0 = MERC_MAX - y * ts, px = ts / 256;
  for (const f of DEM_CUTS) {
    const R = f.half + f.blend, rm = R / f.c;
    if (f.mx + rm < mx0 || f.mx - rm > mx0 + ts || f.my - rm > my0 || f.my + rm < my0 - ts) continue;
    const i0 = Math.max(0, Math.floor((f.mx - rm - mx0) / px)), i1 = Math.min(255, Math.ceil((f.mx + rm - mx0) / px));
    const j0 = Math.max(0, Math.floor((my0 - f.my - rm) / px)), j1 = Math.min(255, Math.ceil((my0 - f.my + rm) / px));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dist = Math.max(Math.abs(mx0 + (i + 0.5) * px - f.mx), Math.abs(my0 - (j + 0.5) * px - f.my)) * f.c; // quadrado
      if (dist >= R) continue;
      const k = j * 256 + i, t = Math.max(0, dist - f.half) / f.blend;
      const v = f.h + (d[k] - f.h) * t * t * (3 - 2 * t); // nivela (buracos do radar sob a base também somem)
      d[k] = f.lower ? Math.min(d[k], v) : v;
    }
  }
  for (const f of DEM_FIXES) {
    const rm = f.r / f.c; // raio em unidades de Mercator
    if (f.mx + rm < mx0 || f.mx - rm > mx0 + ts || f.my - rm > my0 || f.my + rm < my0 - ts) continue;
    const i0 = Math.max(0, Math.floor((f.mx - rm - mx0) / px)), i1 = Math.min(255, Math.ceil((f.mx + rm - mx0) / px));
    const j0 = Math.max(0, Math.floor((my0 - f.my - rm) / px)), j1 = Math.min(255, Math.ceil((my0 - f.my + rm) / px));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dist = Math.hypot(mx0 + (i + 0.5) * px - f.mx, my0 - (j + 0.5) * px - f.my) * f.c;
      if (dist >= f.r) continue;
      const hc = f.h - f.slope * Math.max(0, dist - f.flat), k = j * 256 + i;
      if (hc > d[k]) d[k] = hc;
    }
  }
}

// zera W (peso do detalhe fino, 256×256) em volta das correções de DEM_CUTS e DEM_FIXES do tile: lá vale a correção
function cutsMask(z, x, y, W) {
  const ts = tileSize(z), mx0 = -MERC_MAX + x * ts, my0 = MERC_MAX - y * ts, px = ts / 256;
  for (const f of [...DEM_CUTS, ...DEM_FIXES]) {
    const rm = (f.r ?? f.half + f.blend) / f.c + px;
    if (f.mx + rm < mx0 || f.mx - rm > mx0 + ts || f.my - rm > my0 || f.my + rm < my0 - ts) continue;
    const i0 = Math.max(0, Math.floor((f.mx - rm - mx0) / px)), i1 = Math.min(255, Math.ceil((f.mx + rm - mx0) / px));
    const j0 = Math.max(0, Math.floor((my0 - f.my - rm) / px)), j1 = Math.min(255, Math.ceil((my0 - f.my + rm) / px));
    for (let j = j0; j <= j1; j++) W.fill(0, j * 256 + i0, j * 256 + i1 + 1);
  }
}

// ---------------- mar falso no mapa de altitude ----------------
// Perto de costa com morro, o mapa de altitude (Terrarium) inventa terra no mar: em Copacabana, Leblon, Botafogo,
// Santos, Salvador, Hong Kong… o mar sai como uma rampa de 10–25 m que vai até 1–2 km da praia (o vazio do radar
// sobre a água foi preenchido puxando a altura da cidade). O mapa de ruas (OpenFreeMap) sabe onde é oceano com
// ~10 m de erro: ali o chão desce para abaixo de zero. Os tiles de detalhe (zoom 14) mandam onde existem — inclusive
// para dizer que é terra —, os de água do zoom 12 cobrem até ~3 km (o zoom 9 perde ilhas pequenas: não serve).
// Marca em m (256×256, pixels do tile de altitude): 1 = terra pelo detalhe, 2 = mar, 4 = areia de praia (o vazio
// do radar costuma pegar a praia também: em Botafogo a areia ficava a 20 m, um paredão bege entre a rua e o mar).
const OCEAN_MIN_Z = 11; // relevo mais grosso que isso só aparece a dezenas de km: a rampa de 20 m não se vê
function oceanMask(P, mx0, my0, px, m) {
  const s = P.ts / P.e; // metros Mercator por unidade do tile vetorial
  const i0 = Math.max(0, Math.ceil((P.mx0 - mx0) / px - 0.5)), i1 = Math.min(255, Math.floor((P.mx0 + P.ts - mx0) / px - 0.5));
  const j0 = Math.max(0, Math.ceil((my0 - P.my1) / px - 0.5)), j1 = Math.min(255, Math.floor((my0 - P.my1 + P.ts) / px - 0.5));
  if (i0 > i1 || j0 > j1) return;
  if (P.z >= 13) for (let j = j0; j <= j1; j++) m.fill(1, j * 256 + i0, j * 256 + i1 + 1);
  const c0 = (P.my1 - my0) / s, cs = px / s, k = s / px, b = (P.mx0 - mx0) / px - 0.5;
  scanFill(P.E, c0, cs, k, b, i0, i1, j0, j1, (row, ia, ib) => m.fill(2, row + ia, row + ib + 1));
  if (P.EB) scanFill(P.EB, c0, cs, k, b, i0, i1, j0, j1, (row, ia, ib) => { for (let q = row + ia; q <= row + ib; q++) if (m[q] !== 2) m[q] = 4; });
}
// varredura por linha (par/ímpar): cada aresta entra só nas linhas que ela cruza — custo ~ número de cruzamentos,
// mesmo com costa recortada. Linha j: y = c0 + (j + 0.5) * cs; coluna contínua do centro do pixel: x * k + b.
function scanFill(E, c0, cs, k, b, i0, i1, j0, j1, span) {
  if (!E || E.length < 8) return;
  const rows = j1 - j0 + 1, B = [];
  for (let r = 0; r < rows; r++) B.push([]);
  for (let q = 0; q < E.length; q += 4) {
    const x1 = E[q], y1 = E[q + 1], x2 = E[q + 2], y2 = E[q + 3];
    const lo = y1 < y2 ? y1 : y2, hi = y1 < y2 ? y2 : y1;
    let ja = Math.ceil((lo - c0) / cs - 0.5), jb = Math.ceil((hi - c0) / cs - 0.5) - 1; // linhas com lo <= y < hi
    if (ja < j0) ja = j0; if (jb > j1) jb = j1;
    for (let j = ja; j <= jb; j++) B[j - j0].push(x1 + ((c0 + (j + 0.5) * cs - y1) * (x2 - x1)) / (y2 - y1));
  }
  for (let r = 0; r < rows; r++) {
    const xs = B[r]; if (xs.length < 2) continue;
    xs.sort((u, v) => u - v);
    const row = (j0 + r) * 256;
    for (let q = 0; q + 1 < xs.length; q += 2) {
      const ia = Math.max(i0, Math.ceil(xs[q] * k + b)), ib = Math.min(i1, Math.floor(xs[q + 1] * k + b));
      if (ia <= ib) span(row, ia, ib);
    }
  }
}
const OM = new Uint8Array(65536), OD = new Float32Array(65536), OO = new Float32Array(65536), OW = new Float32Array(65536); // rascunho (sem lixo para o GC)
const FM = new Uint8Array(65536), FA = new Float32Array(65536), FB = new Float32Array(65536), FW = new Float32Array(65536);
// beira do tile de altitude (zoom 13), t = 0..1023: lado t>>8 (0 oeste = coluna 0, 1 leste = coluna 255, 2 norte = linha 0,
// 3 sul = linha 255) e posição t&255 ao longo dele. SEAM_N: vizinho de cada lado (dx, dy) e o lado dele que encosta no nosso
const SEAM_K = Int32Array.from({ length: 1024 }, (_, t) => { const sd = t >> 8, q = t & 255; return sd === 0 ? q * 256 : sd === 1 ? q * 256 + 255 : sd === 2 ? q : 65280 + q; });
const SEAM_N = [[-1, 0, 1], [1, 0, 0], [0, -1, 3], [0, 1, 2]], SA = new Float32Array(65536), SC = new Uint8Array(65536), AD = new Float32Array(65536), AN = new Uint8Array(65536);
const FT = new Uint8Array(65536), FH = new Float32Array(65536), FL = new Float32Array(65536), FN = new Float32Array(65536), FC = new Float32Array(65536);
// média no quadrado (2R+1)² dentro da janela (na beira do tile, só com os pixels que existem): src → dst, tmp de rascunho
function boxAvg(src, tmp, dst, R, i0, i1, j0, j1) {
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const a = Math.max(i0, i - R), b = Math.min(i1, i + R); let v = 0; for (let q = a; q <= b; q++) v += src[j * 256 + q]; tmp[j * 256 + i] = v / (b - a + 1); }
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const a = Math.max(j0, j - R), b = Math.min(j1, j + R); let v = 0; for (let q = a; q <= b; q++) v += tmp[q * 256 + i]; dst[j * 256 + i] = v / (b - a + 1); }
}
// filtro de mínimo (op = Math.min) ou máximo em linha (dx = 1) ou coluna (dx = 256), raio R, dentro da janela [i0..i1]×[j0..j1]
function runFilt(src, dst, op, R, dx, i0, i1, j0, j1) {
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const k = j * 256 + i, c = dx === 1 ? i : j, lo = Math.max(dx === 1 ? i0 : j0, c - R) - c, hi = Math.min(dx === 1 ? i1 : j1, c + R) - c;
    let v = src[k + lo * dx];
    for (let q = lo + 1; q <= hi; q++) v = op(v, src[k + q * dx]);
    dst[k] = v;
  }
}
// lagos e rios (água doce): os triângulos da superfície da água desenhada pelo mundo (world.js), em metros Mercator
// com a altura de cada vértice. Marca 8 em m e, em OW, a altura que o fundo não pode passar (0,5 m abaixo da água)
function waterMask(W, mx0, my0, px, m) {
  waterTris(W.tris, W, mx0, my0, px, m, 8);
  if (W.carve) waterTris(W.carve, W, mx0, my0, px, m, 9);
}
// code 8 = lago ou rio do mapa (o chão é pintado de água); 9 = leito de rio em linha: o chão só desce (a água é a faixa
// desenhada pelo mundo; pintar a faixa rebaixada inteira deixava o rio duas a três vezes mais largo)
function waterTris(t, W, mx0, my0, px, m, code) {
  const ox = W.bx - mx0, oy = my0 - W.by; // tris: Float32 relativo ao canto do tile (bx, by)
  for (let q = 0; q < t.length; q += 9) {
    const ax = (ox + t[q]) / px - 0.5, ay = (oy - t[q + 1]) / px - 0.5, bx = (ox + t[q + 3]) / px - 0.5, by = (oy - t[q + 4]) / px - 0.5, cx = (ox + t[q + 6]) / px - 0.5, cy = (oy - t[q + 7]) / px - 0.5;
    const i0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), i1 = Math.min(255, Math.floor(Math.max(ax, bx, cx)));
    const j0 = Math.max(0, Math.ceil(Math.min(ay, by, cy))), j1 = Math.min(255, Math.floor(Math.max(ay, by, cy)));
    if (i0 > i1 || j0 > j1) continue;
    const det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(det) < 1e-9) continue;
    const ha = t[q + 2], hb = t[q + 5], hc = t[q + 8];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const wb = ((i - ax) * (cy - ay) - (cx - ax) * (j - ay)) / det, wc = ((bx - ax) * (j - ay) - (i - ax) * (by - ay)) / det, wa = 1 - wb - wc;
      if (wa < -1e-6 || wb < -1e-6 || wc < -1e-6) continue;
      const k = j * 256 + i, h = wa * ha + wb * hb + wc * hc - 0.5;
      if (code === 8) { if (m[k] !== 2) m[k] = 8; }
      else if (m[k] === 0 || m[k] === 1) m[k] = 9;
      else if (m[k] !== 8) continue; // mar, praia: o leito não mexe
      if (h < OW[k]) OW[k] = h;
    }
  }
}
const edgesOf = (polys) => {
  const E = [];
  for (const rings of polys) for (const r of rings) for (let a = 0, b = r.length - 1; a < r.length; b = a++) if (r[a][1] !== r[b][1]) E.push(r[a][0], r[a][1], r[b][0], r[b][1]);
  return Float64Array.from(E);
};

// ---------------- cache de elevação ----------------
// tile da Terrarium em d (256×256): erro de rede ou HTTP sobe para quem chamou (nova tentativa)
async function terrarium(z, x, y, d) {
  if (canDecodePNG) {
    // leitura exata dos bytes do arquivo (não passa pela gestão de cor do aparelho)
    const { bytes } = await fetchBytes(ELEV_URL(z, x, y));
    try {
      const img = await decodePNG(bytes);
      if (img.w !== 256 || img.h !== 256) throw new Error('tamanho');
      const px = img.rgb;
      for (let i = 0, j = 0; i < 65536; i++, j += 3) d[i] = px[j] * 256 + px[j + 1] + px[j + 2] / 256 - 32768;
      return;
    } catch (er) { /* decodificador não deu conta: caminho antigo abaixo */ }
  }
  // navegador sem DecompressionStream: caminho antigo
  const bmp = await fetchBitmap(ELEV_URL(z, x, y));
  const px = getPixels(bmp); bmp.close?.();
  for (let i = 0, j = 0; i < 65536; i++, j += 4) d[i] = px[j] * 256 + px[j + 1] + px[j + 2] / 256 - 32768;
}
class ElevCache {
  constructor(sched) { this.map = new Map(); this.sched = sched; this.max = 220; this.after = null; }
  key(z, x, y) { return z + '/' + x + '/' + y; }
  get(z, x, y) {
    const k = this.key(z, x, y);
    const e = this.map.get(k);
    if (e && e.data) { this.map.delete(k); this.map.set(k, e); }
    return e;
  }
  request(z, x, y, prio) {
    const k = this.key(z, x, y);
    let e = this.map.get(k);
    if (!e) { e = { z, x, y, data: null, state: 'idle', retry: 0 }; this.map.set(k, e); }
    if (e.state === 'ok' || e.state === 'loading') return e;
    if (e.state === 'fail' && performance.now() < e.retry) return e;
    this.sched.want('e' + k, prio, async () => {
      e.state = 'loading';
      try {
        const d = new Float32Array(65536);
        // Mapterhorn (zooms 1–13). Se não houver o tile (mar aberto), ele falhar ou o aparelho alterar as cores da
        // imagem, false: segue a Terrarium como antes
        let done = await mtLoad(z, x, y, d);
        e.src = done || 'terrarium';
        if (done && mtWaterPatch(z, x, y)) { // baía de Sydney: a água vem da Terrarium (ver mapterhorn.js)
          const t = new Float32Array(65536);
          try { await terrarium(z, x, y, t); mtFixWater(d, t); e.src = 'mapterhorn+agua'; } catch (er) { /* fica o Mapterhorn */ }
        }
        if (!done) await terrarium(z, x, y, d);
        fixDem(z, x, y, d);
        e.data = d; e.state = 'ok';
        this.after?.(e); // mar falso (ver oceanMask)
        this.evict();
      } catch (err) {
        // nova tentativa: 3 s, 6 s, 12 s… até 30 s (sem internet não fica martelando o servidor)
        e.state = 'fail'; e.tries = (e.tries || 0) + 1; e.retry = performance.now() + Math.min(30000, 3000 * 2 ** Math.min(e.tries - 1, 4));
      }
    });
    return e;
  }
  evict() {
    if (this.map.size <= this.max) return;
    for (const [k, e] of this.map) {
      if (this.map.size <= this.max) break;
      if (e.state !== 'loading') this.map.delete(k);
    }
  }
  clear() { this.map.clear(); }
}

// ---------------- cache de imagens ----------------
class TexCache {
  constructor(sched, renderer) { this.map = new Map(); this.sched = sched; this.renderer = renderer; this.failCount = 0; this.okCount = 0; }
  request(src, z, x, y, prio, needPixels) {
    const k = src + z + '/' + x + '/' + y;
    let e = this.map.get(k);
    if (!e) { e = { k, tex: null, pixels: null, state: 'idle', refs: 0, needPixels: false, last: 0, tries: 0, retry: 0 }; this.map.set(k, e); }
    e.needPixels ||= needPixels;
    if (e.state === 'idle' && performance.now() >= e.retry) {
      this.sched.want('i' + k, prio, async () => {
        if (e.state !== 'idle') return;
        e.state = 'loading';
        try {
          const bmp = await loadPhoto(src, z, x, y);
          if (e.needPixels) e.pixels = new Uint8ClampedArray(getPixels(bmp));
          const t = new THREE.Texture(bmp);
          t.colorSpace = THREE.SRGBColorSpace; t.flipY = false;
          t.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
          t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
          t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
          t.needsUpdate = true;
          t.onUpdate = () => { e.uploaded = true; bmp.close?.(); };
          e.tex = t; e.state = 'ok'; this.okCount++;
        } catch (err) {
          this.failCount++;
          // o servidor não tem a foto (ou ela veio estragada): o tile usa a de um zoom menor. Antes qualquer falha era
          // para sempre — um soluço da internet deixava o chão com a foto borrada de longe (uma cor só) até reiniciar.
          // Falha de rede, travada ou servidor ocupado agora tenta de novo: 2 s, 4 s, 8 s… até 30 s
          if (err.permanent) e.state = 'fail';
          else { e.state = 'idle'; e.tries++; e.retry = performance.now() + Math.min(30000, 2000 * 2 ** Math.min(e.tries - 1, 4)); }
        }
      });
    }
    return e;
  }
  acquire(e) { e.refs++; }
  release(e) { if (e) { e.refs--; e.last = performance.now(); } }
  gc() {
    if (this.map.size < 300) return;
    const now = performance.now();
    for (const [k, e] of this.map) {
      if (e.refs <= 0 && e.state !== 'loading' && now - e.last > 4000) { e.tex?.dispose(); this.map.delete(k); }
    }
  }
  clear() { for (const e of this.map.values()) e.tex?.dispose(); this.map.clear(); }
}

// ---------------- árvores ----------------
// cor da foto de satélite → 2 = copa (verde escuro), 1 = verde claro (gramado, copa ao sol), 0 = outra coisa
// (copa de mata tem verde bem acima do vermelho: pedra cor de oliva no deserto não passa)
function canopy(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mx < 14) return 0;
  const sat = (mx - mn) / mx, gr = (g - r) / mx, gb = (g - b) / mx;
  if (gr < -0.03 || gb < 0.06 || sat < 0.12) return 0;
  return mx < 105 && gr > 0.05 ? 2 : mx < 150 ? 1 : 0;
}
// no deserto (d = 0..1) o verde da foto só é planta se for forte: palmeiral de oásis e lavoura têm saturação ~0,45;
// pedra escura com verniz do deserto, ~0,27 (medido no Tassili, em Siwa, Tozeur, Luxor e no Hoggar)
function oasis(r, g, b, d) { const mx = Math.max(r, g, b); return mx > 0 && (mx - Math.min(r, g, b)) / mx > 0.12 + 0.23 * d; }

// ---------------- nó da quadtree ----------------
class Node {
  constructor(tm, z, x, y, parent) {
    this.tm = tm; this.z = z; this.x = x; this.y = y; this.parent = parent;
    const n = 2 ** z;
    this.wx = ((x % n) + n) % n;
    this.size = tileSize(z);
    this.minX = tileMinX(z, x); this.maxY = tileMaxY(z, y);
    this.minH = parent ? parent.minH : -100; this.maxH = parent ? parent.maxH : 8900;
    this.children = null; this.mesh = null; this.ready = false; this.lastUsed = 0;
    this.imgZ = Math.min(z, tm.imgMaxZ);
    this.tex = null; this.treeSet = null; this.treePg = null; this.oldSet = null; this.oldPg = null; this.tJob = null; this.treesDone = false; this.heights = null;
    this.btex = null; this.bz = 0; this.waitT = 0; // foto emprestada de um ancestral enquanto a própria não chega
    this.fineGen = tm.fineGen; // malha montada nesta geração do modo de detalhe (10 m ⇄ 5 m)
  }
  get ez() { return Math.min(Math.max(this.z - 2, 0), ELEV_MAX_Z); }
  elevTile() { const ez = this.ez, s = 2 ** (this.z - ez); return { z: ez, x: Math.floor(this.wx / s), y: Math.floor(this.y / s), s }; }
  imgTile() { const s = 2 ** (this.z - this.imgZ); return { z: this.imgZ, x: Math.floor(this.wx / s), y: Math.floor(this.y / s), s }; }
  request(prio) {
    if (this.ready || this.dead) return;
    const tm = this.tm;
    const et = this.elevTile();
    const ee = tm.elev.request(et.z, et.x, et.y, prio);
    if (!this.tex || this.tex.state === 'idle') {
      // pede de novo a cada quadro enquanto estiver na fila (pedidos antigos são descartados pelo agendador)
      const it = this.imgTile();
      const e = tm.texs.request(tm.imgSrc, it.z, it.x, it.y, prio + 0.5, this.z === TREE_Z);
      if (!this.tex) { this.tex = e; tm.texs.acquire(e); }
    }
    if (this.tex.state === 'fail' && this.z - this.imgZ < 4 && this.imgZ > 0) {
      tm.texs.release(this.tex); this.imgZ--; this.tex = null; return;
    }
    // nenhum dos zooms tentados tem foto (Groenlândia, Antártida, mar aberto): a foto de um pedaço maior já carregada,
    // em vez de montar sem foto nenhuma (quadrado escuro no mar, cor de reserva em terra)
    if (this.tex.state === 'fail' && !this.btex) this.borrowTex();
    if (ee.state === 'ok' && this.z >= FINE_MESH_Z && et.z === ELEV_MAX_Z) tm.fineWant(ee, prio); // chega depois: refaz a malha
    if (ee.state === 'ok' && (this.tex.state === 'ok' || this.tex.state === 'fail')) this.build(ee.data, et);
    else if (ee.state === 'ok') {
      // a foto deste pedaço ainda não chegou (internet lenta, servidor de fotos ocupado): o relevo fino não espera por ela.
      // Monta já com a foto de um pedaço maior (mais borrada) e troca quando a certa chegar — senão aparece o relevo
      // grosseiro do pai, mais baixo nos morros, e as ruas (assentadas no relevo fino) ficam no ar como paredes
      const now = performance.now();
      if (!this.waitT) this.waitT = now;
      else if (now - this.waitT > 400 && (this.btex || this.borrowTex())) this.build(ee.data, et);
      // nem a foto de um ancestral existe e a internet está falhando: monta sem foto (relevo certo, cor de reserva)
      // e continua pedindo — antes, sem relevo montado, o jogador ficava num chão invisível sobre o planeta lá embaixo
      else if (now - this.waitT > 8000 && this.tex.tries >= 2) this.build(ee.data, et);
    }
  }
  // foto de um ancestral já carregada (a dele ou a que ele mesmo pegou emprestada)
  borrowTex() {
    for (let p = this.parent; p; p = p.parent) {
      const e = p.tex && p.tex.state === 'ok' ? p.tex : p.btex, z = p.tex && p.tex.state === 'ok' ? p.imgZ : p.bz;
      if (e && e.tex) { this.btex = e; this.bz = z; this.tm.texs.acquire(e); return true; }
    }
    return false;
  }
  // nó já montado com foto emprestada: continua pedindo a própria e troca quando chega (sem refazer a malha)
  upgradeTex(prio) {
    const tm = this.tm;
    if (!this.tex || this.tex.state === 'idle') {
      const it = this.imgTile();
      const e = tm.texs.request(tm.imgSrc, it.z, it.x, it.y, prio + 0.5, this.z === TREE_Z);
      if (!this.tex) { this.tex = e; tm.texs.acquire(e); }
    }
    if (this.tex.state === 'fail' && this.z - this.imgZ < 4 && this.imgZ > 0) { tm.texs.release(this.tex); this.imgZ--; this.tex = null; return; }
    if (this.tex.state === 'fail') {
      // a própria não existe em zoom nenhum: usa a do ancestral mais próximo que já tem foto e troca quando um mais
      // próximo ainda ganhar a dele (o primeiro a chegar costuma ser um bem maior, mais borrado e de outra cor: no mar
      // aberto ficava um quadrado escuro em volta do jogador)
      if (!this.mesh) return;
      let best = null, bz = this.btex ? this.bz : -1;
      for (let p = this.parent; p && p.z > bz; p = p.parent) { // um nó de zoom z só tem foto de zoom ≤ z
        const own = p.tex && p.tex.state === 'ok', e = own ? p.tex : p.btex, z = own ? p.imgZ : p.bz;
        if (e && e.tex && z > bz) { best = e; bz = z; }
      }
      if (best) {
        this.tm.texs.acquire(best); this.tm.texs.release(this.btex); this.btex = best; this.bz = bz;
        const u = this.mesh.material.uniforms, is = 2 ** (this.z - bz), ss = 1 / is;
        u.uTex.value = best.tex; u.uHasTex.value = 1;
        u.uUvX.value.set((this.wx - Math.floor(this.wx / is) * is) * ss, (this.y - Math.floor(this.y / is) * is) * ss, ss, ss);
      }
      // continua olhando até estar com a foto do zoom em que os ancestrais param de ter foto própria
      this.texWait = !this.btex || this.bz < this.imgZ - 1;
      return;
    }
    if (this.tex.state !== 'ok' || !this.mesh) return;
    const it = this.imgTile(), ss = 1 / it.s, u = this.mesh.material.uniforms;
    this.photoStart = null;
    u.uTex.value = this.tex.tex; u.uHasTex.value = 1;
    u.uUvX.value.set((this.wx - it.x * it.s) * ss, (this.y - it.y * it.s) * ss, ss, ss);
    tm.texs.release(this.btex); this.btex = null; this.texWait = false;
    if (this.treesDone && !this.treeSet) { this.treesDone = false; this.tJob = null; } // agora tem foto: as árvores podem nascer
  }
  // O pai vive pelo menos tanto quanto o filho. Não reter texturas
  // emprestadas aqui: elas podem ser devolvidas ao cache a qualquer momento.
  // Não subir fotos extras para a GPU nos níveis pulados pelo pré-carregamento.
  photoTransition(now) {
    const u = this.mesh.material.uniforms, p = this.parent;
    if (this.z < 9 || this.imgZ !== this.z || this.tex?.state !== 'ok' ||
        p?.imgZ !== this.z - 1 || p.tex?.state !== 'ok' || !p.tex.uploaded) {
      u.uParent.value = null; u.uParentMix.value = -1;
      return;
    }
    this.photoStart ??= now;
    u.uParent.value = p.tex.tex;
    u.uParentMix.value = Math.max(0, 1 - (now - this.photoStart) / 320);
  }
  build(data, et) {
    const tm = this.tm;
    const pos = new Float32Array(VERTS * 3), nor = new Float32Array(VERTS * 3);
    const sub = 256 / et.s;
    const ox = (this.wx - et.x * et.s) * sub, oy = (this.y - et.y * et.s) * sub;
    const H = new Float32Array((N + 1) * (N + 1));
    let mn = Infinity, mx = -Infinity;
    const dry = new Float32Array(VERTS), dep = deprTile(this.minX, this.maxY, this.size); // terra abaixo do nível do mar
    const source = tm.elev.map.get(tm.elev.key(et.z, et.x, et.y));
    const peaks = source?.peaks;
    const preserve = this.z >= 12 && sub === 2 * N;
    const SM = source?.sea, UM = source?.urb; // mapa de mar do tile (mapa de ruas): 1 = mar; cidade (prédio perto): 1
    const FR = this.z >= FINE_MESH_Z ? tm.fineOf(source) : null, FW = FR ? tm.fineWeights(source) : null;
    this.fineOn = !!FR;
    // z17–19 pulam vértices para ficar com o espaçamento do z16 (~19 m, o da base). Com o detalhe fino, a metade (~10 m)
    const step0 = Math.min(8, (this.z <= 16 ? 1 : this.z === 17 ? 2 : this.z === 18 ? 4 : 8) * (this.z <= tm.coarseZ ? 2 : 1));
    // Com a grade mais fina, onde o detalhe não entra (leito de rio, rua, mar, beira do pedaço) a malha fica igual à
    // de antes: a mesma superfície da grade grossa. Senão o chão do leito segue cada ondinha da base e fura a água
    // do rio em losangos, e a beira não casa com o vizinho sem detalhe.
    const HC = FR && step0 > 1 ? new Float32Array((N + 1) * (N + 1)) : null, WV = HC && new Float32Array((N + 1) * (N + 1));
    const post = (h, i, j) => {
      const dp = dep && !(SM && SM[clamp(Math.round(oy + (j / N) * sub - 0.5), 0, 255) * 256 + clamp(Math.round(ox + (i / N) * sub - 0.5), 0, 255)] === 1)
        && deprAt(this.minX + (i / N) * this.size, this.maxY - (j / N) * this.size); // a caixa (com o piso) ou nada
      if (dp) { dry[j * (N + 1) + i] = 1; if (h < dp.f) h = dp.f; }
      else if (h < 0) h = 0;
      return h;
    };
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const sx = ox + (i / N) * sub, sy = oy + (j / N) * sub, k = j * (N + 1) + i;
      let h = sampleBilinear(data, sx - 0.5, sy - 0.5);
      if (preserve) h = summitSample(data, sx, sy, h);
      const hb = h;
      if (peaks) h = withPeaks(peaks, sx - 0.5, sy - 0.5, h);
      if (FR) {
        const w = fineWeight(FW, sx - 0.5, sy - 0.5);
        if (HC) { HC[k] = post(h, i, j); WV[k] = w; }
        h = fineBlend(hb, h, w, fineAt(FR, sx - 0.5, sy - 0.5));
      }
      H[k] = post(h, i, j);
    }
    if (HC) for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const k = j * (N + 1) + i, w = WV[k];
      if (w >= 1 || (i % step0 === 0 && j % step0 === 0)) continue;
      // a altura que a grade grossa dava aqui (mesma diagonal de heightUV)
      const I = Math.min(i - (i % step0), N - step0), J = Math.min(j - (j % step0), N - step0), tx = (i - I) / step0, ty = (j - J) / step0;
      const a = J * (N + 1) + I, row = (N + 1) * step0, b = HC[a + step0], c = HC[a + row];
      const hc = tx + ty <= 1 ? HC[a] * (1 - tx - ty) + b * tx + c * ty : HC[a + row + step0] * (tx + ty - 1) + b * (1 - ty) + c * (1 - tx);
      H[k] = hc + w * (H[k] - hc);
    }
    for (let k = 0; k < H.length; k++) { const h = H[k]; if (h < mn) mn = h; if (h > mx) mx = h; }
    this.minH = mn; this.maxH = mx; this.heights = H;
    const cell = (this.size * tm.frame.k) / N;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const k = j * (N + 1) + i;
      const hl = H[j * (N + 1) + Math.max(i - 1, 0)], hr = H[j * (N + 1) + Math.min(i + 1, N)];
      const hu = H[Math.max(j - 1, 0) * (N + 1) + i], hd = H[Math.min(j + 1, N) * (N + 1) + i];
      const dx = (hr - hl) / (cell * ((i > 0 && i < N) ? 2 : 1)), dz = (hd - hu) / (cell * ((j > 0 && j < N) ? 2 : 1));
      const il = 1 / Math.hypot(dx, 1, dz);
      pos[k * 3] = i / N; pos[k * 3 + 1] = H[k]; pos[k * 3 + 2] = j / N;
      nor[k * 3] = -dx * il; nor[k * 3 + 1] = il; nor[k * 3 + 2] = -dz * il;
    }
    const base = (N + 1) * (N + 1);
    const ocn = new Float32Array(VERTS * 3); // x = mar (ou lago, rio), y = areia (negativo: lago ou rio), z = cidade
    if (SM || UM) for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const k = j * (N + 1) + i, fx = clamp(ox + (i / N) * sub - 0.5, 0, 255), fy = clamp(oy + (j / N) * sub - 0.5, 0, 255);
      const i0 = Math.min(Math.floor(fx), 254), j0 = Math.min(Math.floor(fy), 254), tx = fx - i0, ty = fy - j0, o = j0 * 256 + i0;
      const w = [(1 - tx) * (1 - ty), tx * (1 - ty), (1 - tx) * ty, tx * ty];
      if (SM) { const q = [SM[o], SM[o + 1], SM[o + 256], SM[o + 257]];
        for (let a = 0; a < 4; a++) { if (q[a] === 1) ocn[k * 3] += w[a]; else if (q[a] === 2) ocn[k * 3 + 1] += w[a]; else if (q[a] === 3) { ocn[k * 3] += w[a]; ocn[k * 3 + 1] -= w[a]; } } }
      if (UM) ocn[k * 3 + 2] = w[0] * UM[o] + w[1] * UM[o + 1] + w[2] * UM[o + 256] + w[3] * UM[o + 257];
    }
    // a pintura de mar, lago, rio e praia no chão segue a grade grossa de antes: com o dobro de vértices, um rio estreito
    // (1–2 pixels do mapa) virava uma fila de losangos pintados de água no leito (Zermatt)
    if ((SM || UM) && HC) for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      if (i % step0 === 0 && j % step0 === 0) continue;
      const I = Math.min(i - (i % step0), N - step0), J = Math.min(j - (j % step0), N - step0), tx = (i - I) / step0, ty = (j - J) / step0;
      const a = J * (N + 1) + I, row = (N + 1) * step0, k = j * (N + 1) + i;
      for (let ch = 0; ch < 3; ch++) {
        const b = ocn[(a + step0) * 3 + ch], c = ocn[(a + row) * 3 + ch];
        ocn[k * 3 + ch] = tx + ty <= 1 ? ocn[a * 3 + ch] * (1 - tx - ty) + b * tx + c * ty : ocn[(a + row + step0) * 3 + ch] * (tx + ty - 1) + b * (1 - ty) + c * (1 - tx);
      }
    }
    const skirt = Math.max(this.size * tm.frame.k * 0.02, 5, mx - mn); // a borda desce o desnível inteiro do pedaço: fecha as frestas nos paredões
    const edges = [(k) => [k, 0], (k) => [k, N], (k) => [0, k], (k) => [N, k]];
    edges.forEach((e, s) => {
      for (let k = 0; k <= N; k++) {
        const [i, j] = e(k), src = j * (N + 1) + i, dst = base + s * (N + 1) + k;
        pos[dst * 3] = i / N; pos[dst * 3 + 1] = H[src] - skirt; pos[dst * 3 + 2] = j / N;
        ocn[dst * 3] = ocn[src * 3]; ocn[dst * 3 + 1] = ocn[src * 3 + 1]; ocn[dst * 3 + 2] = ocn[src * 3 + 2]; dry[dst] = dry[src];
        nor[dst * 3] = nor[src * 3]; nor[dst * 3 + 1] = nor[src * 3 + 1]; nor[dst * 3 + 2] = nor[src * 3 + 2];
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('aOcn', new THREE.BufferAttribute(ocn, 3));
    geo.setAttribute('aDry', new THREE.BufferAttribute(dry, 1));
    // detalhe de 10 m: a metade do passo; de 5 m (resíduo 1024): um quarto onde dá (z18–19), senão a metade
    this.gridStep = this.fineOn && step0 > 1 ? step0 / (step0 >= 4 && fineSide(FR) === 1024 ? 4 : 2) : step0;
    geo.setIndex(tm.indices[this.gridStep]);
    const own = this.tex.state === 'ok', te = own ? this.tex : this.btex;
    const iz = own ? this.imgZ : this.btex ? this.bz : this.imgZ, is = 2 ** (this.z - iz);
    const it = { x: Math.floor(this.wx / is), y: Math.floor(this.y / is), s: is };
    const ss = 1 / it.s;
    const has = !!(te && te.state === 'ok' && te.tex);
    if (own && this.btex) { tm.texs.release(this.btex); this.btex = null; }
    // montado sem a própria foto: continua pedindo (upgradeTex). Sem foto em zoom nenhum: espera a de um ancestral, ou uma melhor
    this.texWait = !own && (this.tex.state !== 'fail' || !has || iz < this.imgZ - 1);
    const climate = this.z >= 10 ? climateAt(myToLat(this.maxY - this.size / 2), wrapLon(mxToLon(this.minX + this.size / 2))) : {};
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG,
      uniforms: {
        ...tm.G,
        uParent: { value: null }, uParentMix: { value: -1 },
        uCloudLod: { value: Math.max(3, Math.log2(36 * 256 / (this.size * tm.frame.k))) },
        uParentOffset: { value: new THREE.Vector2((this.wx & 1) * 0.5, (this.y & 1) * 0.5) },
        uTex: { value: has ? te.tex : null }, uHasTex: { value: has ? 1 : 0 },
        uUvX: { value: new THREE.Vector4((this.wx - it.x * it.s) * ss, (this.y - it.y * it.s) * ss, ss, ss) },
        uTileRel: { value: new THREE.Vector2() }, uTileSize: { value: 1 },
        uMerc: { value: new THREE.Vector3(this.minX, this.maxY, this.size) },
        uNoiseOff: { value: new THREE.Vector2(((this.minX * tm.frame.k) % 50000), ((-this.maxY * tm.frame.k) % 50000)) },
        uDetOff: { value: new THREE.Vector2() },
        uFade: { value: 1 },
        uArid: { value: climate.deserto || 0 },
        uBiome: { value: new THREE.Vector3((climate.tundra || 0) + (climate.gelo || 0), climate.taiga || 0,
          (climate.savana || 0) + (climate.estepe || 0) + (climate.semiarido || 0)) },
      },
    });
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false;
    tm.group.add(m);
    this.mesh = m; this.ready = true;
    tm.built++;
  }
  // o relevo do tile mudou (mar falso aplainado): refaz a malha sem esperar nada e sem buraco
  rebuild() {
    if (!this.mesh || this.dead || !this.tex) return false;
    const et = this.elevTile(), e = this.tm.elev.map.get(this.tm.elev.key(et.z, et.x, et.y));
    if (!e || !e.data) return false;
    const old = this.mesh;
    this.build(e.data, et);
    this.mesh.visible = old.visible;
    this.tm.group.remove(old); old.geometry.dispose(); old.material.dispose();
    return true;
  }
  // Mesma diagonal b–c de buildIndex, inclusive quando o índice pula vértices.
  heightUV(u, v, profile = null) {
    const H = this.heights; if (!H) return 0;
    const step = this.gridStep, cells = N / step;
    const fx = clamp(u, 0, 1) * cells, fy = clamp(v, 0, 1) * cells;
    const i = Math.min(Math.floor(fx), cells - 1), j = Math.min(Math.floor(fy), cells - 1);
    const tx = fx - i, ty = fy - j, row = (N + 1) * step, a = j * row + i * step;
    const b = H[a + step], c = H[a + row];
    // A inclinação pertence à face de apoio. Amostras dos dois lados
    // de uma crista podem se anular, inclusive nas bordas dos blocos.
    if (profile) {
      const ref = tx + ty <= 1 ? H[a] : H[a + row + step];
      profile.slope = Math.hypot(b - ref, c - ref) * cells / profile.sizeL;
    }
    if (tx + ty <= 1) return H[a] * (1 - tx - ty) + b * tx + c * ty;
    return H[a + row + step] * (tx + ty - 1) + b * (1 - ty) + c * (1 - tx);
  }
  ensureChildren() {
    if (this.children) return this.children;
    const z = this.z + 1, x = this.x * 2, y = this.y * 2, tm = this.tm;
    this.children = [new Node(tm, z, x, y, this), new Node(tm, z, x + 1, y, this), new Node(tm, z, x, y + 1, this), new Node(tm, z, x + 1, y + 1, this)];
    return this.children;
  }
  dispose() {
    this.dead = true;
    if (this.children) { this.children.forEach((c) => c.dispose()); this.children = null; }
    if (this.mesh) { this.tm.group.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh = null; }
    this.tm.dropTrees(this);
    this.tm.texs.release(this.tex); this.tex = null; this.ready = false;
    if (this.btex) { this.tm.texs.release(this.btex); this.btex = null; }
  }
}

function sampleBilinear(d, x, y) {
  x = clamp(x, 0, 255); y = clamp(y, 0, 255);
  const i = Math.min(Math.floor(x), 254), j = Math.min(Math.floor(y), 254);
  const tx = x - i, ty = y - j, o = j * 256 + i;
  return (d[o] * (1 - tx) + d[o + 1] * tx) * (1 - ty) + (d[o + 256] * (1 - tx) + d[o + 257] * tx) * ty;
}

// ---------------- gerenciador ----------------
export class Terrain {
  constructor(renderer, scene, frame, G) {
    this.renderer = renderer; this.frame = frame; this.G = G;
    this.group = new THREE.Group(); this.group.matrixAutoUpdate = false; scene.add(this.group);
    this.indices = { 1: buildIndex(1), 2: buildIndex(2), 4: buildIndex(4), 8: buildIndex(8) };
    this.schedE = new Scheduler(8); this.schedI = new Scheduler(16);
    this.elev = new ElevCache(this.schedE);
    this.texs = new TexCache(this.schedI, renderer);
    this.imgSrc = 'esri'; this.imgMaxZ = 17;
    this.maxZ = 17; this.splitF = 1.9; this.treesOn = true; this.treeDist = 900;
    // árvores (trees.js): quem desenha é o sistema de árvores; aqui se decide onde nascem, tile a tile
    this.trees = null; this.treeClass = null; this.treeFilter = null; this.physics = null; this.shadowRange = 80;
    this.treeOn = []; this.treeQueue = []; this.treeMs = 2.5;
    this.frustum = new THREE.Frustum(); this.tmpM = new THREE.Matrix4(); this.sph = new THREE.Sphere();
    this.frameNo = 0; this.built = 0; this.rendered = [];
    this.roots = [];
    // mar falso: polígonos de oceano do mapa de ruas por tile vetorial, tiles de altitude a refazer e malhas a refazer
    this.oceans = new Map(); this.landQ = new Map(); this.flats = new Map(); this.seamDirty = []; this.oceanQ = new Set(); this.oceanDirty = new Map(); this.waters = new Map(); this.fineSet = new Set(); this.holes = new Map();
    this.fineRes = 1; this.fineGen = 0; this.fineStats = { tiles: 0, t5: 0, ms: 0 };
    this.elev.after = (e) => { this.oceanFix(e); };
    this.reset();
  }
  // polígonos de oceano de um tile vetorial (anéis em unidades do tile, y para baixo); polys vazio no zoom 14 = "aqui é
  // terra", e desfaz o mar da visão geral nesse quadrado
  addOcean(z, x, y, extent, polys, beaches = []) {
    const key = z + '/' + x + '/' + y, ts = tileSize(z);
    const P = { z, ts, e: extent, polys, E: edgesOf(polys), EB: beaches.length ? edgesOf(beaches) : null, mx0: -MERC_MAX + x * ts, my1: MERC_MAX - y * ts };
    const over = (A, B) => A.mx0 < B.mx0 + B.ts && B.mx0 < A.mx0 + A.ts && A.my1 - A.ts < B.my1 && B.my1 - B.ts < A.my1;
    if (!polys.length) {
      if (z < 13) return;
      // detalhe só de terra antes do mar da visão geral daquele lugar: fica guardado e entra quando o mar chegar. Antes era
      // descartado, e a ilha (Veneza) ficava ou não debaixo do mar grosseiro conforme a ordem em que os tiles chegavam
      if (![...this.oceans.values()].some((Q) => Q.z < 13 && Q.polys.length && over(P, Q))) {
        this.landQ.delete(key); this.landQ.set(key, P);
        if (this.landQ.size > 300) this.landQ.delete(this.landQ.keys().next().value);
        return;
      }
    }
    this.landQ.delete(key);
    this.oceans.delete(key); this.oceans.set(key, P);
    if (z < 13 && polys.length) for (const [k2, Q] of this.landQ) if (over(P, Q)) { this.landQ.delete(k2); this.oceans.delete(k2); this.oceans.set(k2, Q); }
    let nLow = 0, nHigh = 0; for (const Q of this.oceans.values()) if (Q.z < 13) nLow++; else nHigh++;
    for (const [k, Q] of this.oceans) { // os mais antigos saem primeiro
      if (nLow <= 24 && nHigh <= 300) break;
      if (Q.z < 13 && nLow > 24) { this.oceans.delete(k); nLow--; } else if (Q.z >= 13 && nHigh > 300) { this.oceans.delete(k); nHigh--; }
    }
    for (const e of this.elev.map.values()) {
      if (!e.data || e.z < OCEAN_MIN_Z) continue;
      const tsT = tileSize(e.z), T = { mx0: -MERC_MAX + e.x * tsT, my1: MERC_MAX - e.y * tsT, ts: tsT };
      if (!over(P, T)) continue;
      // o detalhe chega antes de as ruas e casas serem assentadas: o relevo fino dele é corrigido já
      if (z >= 13 && e.z === ELEV_MAX_Z) this.oceanFix(e); else this.oceanQ.add(e);
    }
  }
  // relevo das cidades: o mapa de altitude é de radar e mede o alto dos prédios e das árvores, então cada torre vira um
  // morrinho de 5 a 20 m e a rua do lado fica enterrada nele (Hong Kong, Sydney). Onde a célula tem casas (mask: pixels do
  // tile de altitude de detalhe com prédio em volta), o relevo passa por uma "abertura" (mínimo e depois máximo num quadrado
  // de 5 pixels, ~80-95 m): some o que é mais estreito que isso (prédio, bosque pequeno) e ficam a ladeira, o vale e o
  // platô largo. Só desce, nunca abaixo de 1 m. A célula chama isto antes de assentar ruas e casas; fica guardado e é
  // refeito junto com o mar quando o tile de altitude é recarregado.
  // roads: pontos das ruas da célula [i, j, meia largura + calçada (m)] em pixels do tile; pm = metros por pixel. Na
  // ladeira forte (paredão de La Paz) a beira de cima da rua ficava enterrada: em volta de cada ponto o chão fica entre
  // a altura da rua ± (0,3 m + 25% da distância além da calçada) — corta o morro acima e aterra abaixo, como rua de
  // verdade em encosta (corte até 10 m, aterro até 4 m). Só em terra (nem mar, areia ou rio); entre ruas em alturas
  // diferentes vale a mais perto.
  flatten(key, ex, ey, ox, oy, span, mask, roads, pm) {
    this.flats.delete(key); this.flats.set(key, { ex, ey, ox, oy, span, mask, roads, pm });
    if (this.flats.size > 64) this.flats.delete(this.flats.keys().next().value);
    const e = this.elev.map.get(this.elev.key(ELEV_MAX_Z, ex, ey));
    this.flatsVer = (this.flatsVer || 0) + 1;
    if (e && e.data) this.oceanFix(e);
    if (e?.fine?.R) this.fineDirty(e); // o detalhe sai das ruas e da cidade: as malhas de lá são refeitas
  }
  // pontos (i, j em pixels do tile z13 de detalhe; raio em m) onde o detalhe fino do relevo não entra: leito dos rios em linha
  fineHoles(key, ex, ey, pts, pm) {
    this.holes.delete(key);
    if (pts) this.holes.set(key, { ex, ey, pts, pm });
    if (this.holes.size > 64) this.holes.delete(this.holes.keys().next().value);
    this.flatsVer = (this.flatsVer || 0) + 1;
    const e = this.elev.map.get(this.elev.key(ELEV_MAX_Z, ex, ey));
    if (e?.fine?.R) this.fineDirty(e);
  }
  unflatten(key) { this.flats.delete(key); } // a célula saiu: o relevo fica como está até o tile ser refeito
  // lagos e rios de um tile do mapa de ruas (key): tris = superfície da água [mx - bx, my - by, altura]×3 por triângulo
  // (metros Mercator a partir do canto bx, by); info = o que o mundo quer de volta ao remontar o tile (waterOf). Onde o relevo de satélite é irregular, o
  // chão ficava por cima da água do lago e aparecia a foto escura do lago como se fosse chão (Pampulha preta, Rio Negro
  // com manchas): o fundo desce até 0,5 m abaixo da água e o terreno ali é desenhado como água.
  // carve (opcional, mesmo formato): leito dos rios em linha, onde o chão só desce, sem ser pintado de água
  addWater(key, bx, by, tris, info, carve = null) {
    const W0 = this.waters.get(key);
    if (W0) { this.waters.delete(key); this.waters.set(key, W0); if (W0.info?.good || !info?.good) return; this.waters.delete(key); }
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const T of carve ? [tris, carve] : [tris]) for (let q = 0; q < T.length; q += 3) { const x = bx + T[q], y = by + T[q + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (!(x1 >= x0)) return;
    const W = { tris, bx, by, info, x0, x1, y0, y1, carve: carve && carve.length ? carve : null };
    this.waters.set(key, W);
    for (const [k, Q] of this.waters) { if (this.waters.size <= 200) break; this.waters.delete(k); this.waterTiles(Q, false); } // os mais antigos saem (e o fundo volta)
    this.waterTiles(W, true);
  }
  waterOf(key) { return this.waters.get(key)?.info || null; }
  // tiles de altitude carregados sob a água W: o de detalhe (zoom 13) é refeito já, os outros entram na fila
  waterTiles(W, now) {
    for (const e of this.elev.map.values()) {
      if (!e.data || e.z < OCEAN_MIN_Z) continue;
      const tsT = tileSize(e.z), mx0 = -MERC_MAX + e.x * tsT, my0 = MERC_MAX - e.y * tsT;
      if (W.x0 > mx0 + tsT || W.x1 < mx0 || W.y0 > my0 || W.y1 < my0 - tsT) continue;
      if (now && e.z === ELEV_MAX_Z) this.oceanFix(e); else this.oceanQ.add(e);
    }
  }
  // aplica no tile de altitude todos os polígonos de oceano (e praias) que o cobrem; guarda os valores originais para
  // poder refazer quando chega um polígono melhor. Marca as malhas que precisam ser refeitas.
  oceanFix(e) { this.oceanFixCore(e); this.seamFix(e); }
  oceanFixCore(e) {
    if (!e.data || e.z < OCEAN_MIN_Z || (!this.oceans.size && !this.waters.size && !this.flats.size && !e.oIdx && !e.sea && !e.urb)) return;
    const tsT = tileSize(e.z), mx0 = -MERC_MAX + e.x * tsT, my0 = MERC_MAX - e.y * tsT, px = tsT / 256;
    const list = [], wlist = [];
    for (const P of this.oceans.values()) if (P.mx0 < mx0 + tsT && mx0 < P.mx0 + P.ts && P.my1 - P.ts < my0 && my0 - tsT < P.my1) list.push(P);
    for (const W of this.waters.values()) if (W.x0 <= mx0 + tsT && W.x1 >= mx0 && W.y0 <= my0 && W.y1 >= my0 - tsT) wlist.push(W);
    const flist = [];
    if (e.z === ELEV_MAX_Z) for (const F of this.flats.values()) if (F.ex === e.x && F.ey === e.y) flist.push(F);
    if (!list.length && !wlist.length && !flist.length && !e.oIdx && !e.sea && !e.urb) return;
    list.sort((a, b) => a.z - b.z); // visão geral primeiro; o detalhe sobrescreve
    const m = OM; m.fill(0);
    for (const P of list) oceanMask(P, mx0, my0, px, m);
    if (wlist.length) { OW.fill(Infinity); for (const W of wlist) waterMask(W, mx0, my0, px, m); }
    this.seamUndo(e); // a emenda da beira (seamFix) fica por cima do mar e das cidades: sai antes e volta depois
    const d = e.data, old = OO; old.set(d);
    if (e.oIdx) for (let q = e.oIdx.length - 1; q >= 0; q--) d[e.oIdx[q]] = e.oVal[q]; // volta ao original (de trás para frente: o primeiro valor guardado de cada pixel é o original)
    const idx = [], val = [];
    let U = null; // cidade: prédio do mapa a até ~2–3 pixels (ver flatten e e.urb abaixo)
    if (flist.length) { // cidades (ver flatten): antes do mar, sobre o relevo original
      const M = FM; M.fill(0); let i0 = 256, i1 = -1, j0 = 256, j1 = -1;
      FT.fill(0);
      for (const F of flist) if (F.mask) for (let j = 0; j < F.span; j++) for (let i = 0; i < F.span; i++) if (F.mask[j * F.span + i]) {
        const ii = F.ox + i, jj = F.oy + j; M[jj * 256 + ii] = 1;
        if (ii < i0) i0 = ii; if (ii > i1) i1 = ii; if (jj < j0) j0 = jj; if (jj > j1) j1 = jj;
      }
      if (i1 >= 0) { // a máscara da cidade com um pixel a mais de folga (~15–19 m)
        U = new Uint8Array(65536);
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (M[j * 256 + i])
          for (let jj = Math.max(0, j - 1); jj <= Math.min(255, j + 1); jj++) U.fill(1, jj * 256 + Math.max(0, i - 1), jj * 256 + Math.min(255, i + 1) + 1);
      }
      if (i1 >= 0) {
        // peso = fração da máscara no quadrado 5×5 em volta: 1 no meio da cidade, caindo a 0 dois pixels fora dela. Sem isso a
        // beira da máscara virava degrau (ladeira de La Paz: rua no pixel aplainado, o vizinho 10 m acima)
        const R = 2, F = 2, c0 = Math.max(0, i0 - F), c1 = Math.min(255, i1 + F), e0 = Math.max(0, j0 - F), e1 = Math.min(255, j1 + F);
        const a0 = Math.max(0, c0 - 2 * R), a1 = Math.min(255, c1 + 2 * R), b0 = Math.max(0, e0 - 2 * R), b1 = Math.min(255, e1 + 2 * R);
        runFilt(d, FA, Math.min, R, 1, a0, a1, b0, b1); runFilt(FA, FB, Math.min, R, 256, a0, a1, b0, b1);
        runFilt(FB, FA, Math.max, R, 1, a0, a1, b0, b1); runFilt(FA, FB, Math.max, R, 256, a0, a1, b0, b1);
        for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) FW[j * 256 + i] = M[j * 256 + i];
        boxAvg(FW, FA, FW, F, a0, a1, b0, b1);
        for (let j = e0; j <= e1; j++) for (let i = c0; i <= c1; i++) {
          const k = j * 256 + i, w = FW[k]; if (w < 0.02) continue;
          const v = d[k], nv = Math.max(v - w * (v - Math.max(FB[k], Math.min(v, 1))), v - 30); // no máximo 30 m
          if (v - nv > 0.5) { idx.push(k); val.push(v); d[k] = nv; FT[k] = 1; }
        }
      }
      // ruas em ladeira (ver flatten): teto e piso por pixel, com a altura das ruas tirada do relevo já aplainado
      let anyR = false;
      for (const F of flist) if (F.roads && F.roads.length) {
        anyR = true;
        for (let j = F.oy; j < F.oy + F.span; j++) for (let i = F.ox; i < F.ox + F.span; i++) { const k = j * 256 + i; FH[k] = Infinity; FL[k] = -Infinity; FN[k] = Infinity; }
      }
      if (anyR) {
        for (const F of flist) {
          const RR = F.roads; if (!RR || !RR.length) continue;
          const pm = F.pm, xa = F.ox, xb = F.ox + F.span - 1, ya = F.oy, yb = F.oy + F.span - 1;
          for (let q = 0; q < RR.length; q += 3) {
            const u = RR[q], v = RR[q + 1], e = RR[q + 2], hc = sampleBilinear(d, u, v), rq = e / pm + 1.25, r2 = rq * rq, rp = Math.ceil(rq);
            const ja = Math.max(ya, Math.floor(v) - rp + 1), jb = Math.min(yb, Math.floor(v) + rp), ia = Math.max(xa, Math.floor(u) - rp + 1), ib = Math.min(xb, Math.floor(u) + rp);
            for (let j = ja; j <= jb; j++) {
              const dy = j - v, dy2 = dy * dy; if (dy2 > r2) continue;
              for (let i = ia; i <= ib; i++) {
                const dx = i - u, q2 = dx * dx + dy2; if (q2 > r2) continue;
                const dd = Math.sqrt(q2) * pm, x = dd > e ? dd - e : 0, a = 0.3 + 0.25 * x, k = j * 256 + i;
                if (hc + a < FH[k]) FH[k] = hc + a;
                if (hc - a > FL[k]) FL[k] = hc - a;
                if (x < FN[k]) { FN[k] = x; FC[k] = hc; }
              }
            }
          }
        }
        for (const F of flist) {
          if (!F.roads || !F.roads.length) continue;
          for (let j = F.oy; j < F.oy + F.span; j++) for (let i = F.ox; i < F.ox + F.span; i++) {
            const k = j * 256 + i; let hi = FH[k], lo = FL[k];
            if (hi === Infinity || (m[k] !== 0 && m[k] !== 1)) continue; // longe das ruas, ou água/areia
            if (lo > hi) { const a = 0.3 + 0.25 * FN[k]; hi = FC[k] + a; lo = FC[k] - a; } // ruas em alturas diferentes (ladeira com ruas em degraus): vale a mais perto
            const v = d[k], nv = Math.max(Math.min(hi, Math.max(lo, v), v + 4), v - 10); // aterro no máximo 4 m, corte no máximo 10 m
            if (Math.abs(nv - v) < 0.3) continue;
            if (!FT[k]) { idx.push(k); val.push(v); FT[k] = 1; }
            d[k] = nv;
          }
        }
      }
    }
    // praia: rampa suave a partir da água (~3,5%), só a até 300 m do mar (praia de lago e deserto ficam como estão).
    // Distância até o mar (chanfro, 2 passadas) só na janela em volta da areia.
    const pm = px * Math.cos(myToLat(my0 - 128 * px) * DEG); // metros de chão por pixel
    const D = OD;
    let wi0 = 256, wi1 = -1, wj0 = 256, wj1 = -1;
    for (let k = 0; k < 65536; k++) if (m[k] === 4) { const i = k & 255, j = k >> 8; if (i < wi0) wi0 = i; if (i > wi1) wi1 = i; if (j < wj0) wj0 = j; if (j > wj1) wj1 = j; }
    if (wi1 >= 0) {
      const R = Math.ceil(300 / pm) + 1;
      wi0 = Math.max(0, wi0 - R); wi1 = Math.min(255, wi1 + R); wj0 = Math.max(0, wj0 - R); wj1 = Math.min(255, wj1 + R);
      for (let j = wj0; j <= wj1; j++) for (let i = wi0; i <= wi1; i++) { const k = j * 256 + i; D[k] = m[k] === 2 ? 0 : 1e9; }
      for (let j = wj0; j <= wj1; j++) for (let i = wi0; i <= wi1; i++) {
        const k = j * 256 + i; let v = D[k];
        if (i > wi0) { const t = D[k - 1] + 1; if (t < v) v = t; }
        if (j > wj0) {
          let t = D[k - 256] + 1; if (t < v) v = t;
          if (i > wi0) { t = D[k - 257] + 1.414; if (t < v) v = t; }
          if (i < wi1) { t = D[k - 255] + 1.414; if (t < v) v = t; }
        }
        D[k] = v;
      }
      for (let j = wj1; j >= wj0; j--) for (let i = wi1; i >= wi0; i--) {
        const k = j * 256 + i; let v = D[k];
        if (i < wi1) { const t = D[k + 1] + 1; if (t < v) v = t; }
        if (j < wj1) {
          let t = D[k + 256] + 1; if (t < v) v = t;
          if (i < wi1) { t = D[k + 257] + 1.414; if (t < v) v = t; }
          if (i > wi0) { t = D[k + 255] + 1.414; if (t < v) v = t; }
        }
        D[k] = v;
      }
    }
    for (let k = 0; k < 65536; k++) {
      const mk = m[k];
      // terra pelo mapa detalhado (nem mar, nem praia, nem lago ou rio) com o radar abaixo de zero: é ruído do radar (Dubai:
      // poças de mar falso entre os prédios) ou baixada da costa. Vira chão seco rente ao mar — menos nas DEPRESSOES,
      // onde a altura negativa é a de verdade (senão um tile ficaria a 0,5 m e o vizinho a -5 m)
      if (mk === 1) {
        if (d[k] < 0.3 && !deprAt(mx0 + ((k & 255) + 0.5) * px, my0 - ((k >> 8) + 0.5) * px)) { idx.push(k); val.push(d[k]); d[k] = 0.5; }
        continue;
      }
      if (mk !== 2 && mk !== 4 && mk !== 8 && mk !== 9) continue;
      const v = d[k];
      let nv = v;
      if (mk === 2) { if (v > -1) nv = -1; }
      else if (mk === 8 || mk === 9) {
        // só o miolo (os 8 vizinhos também água): a beira não muda, e a rua ou casa da margem continua no chão
        const i = k & 255, j = k >> 8; let inner = true;
        for (let dj = -1; dj <= 1 && inner; dj++) for (let di = -1; di <= 1; di++) {
          const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii > 255 || jj > 255) continue;
          const q = m[jj * 256 + ii]; if (q !== 8 && q !== 9 && q !== 2) { inner = false; break; }
        }
        if (inner && OW[k] < v) nv = Math.max(OW[k], v - 8); // no máximo 8 m: se a água calculada errar feio, o chão fica e é desenhado como água
      }
      else { const dm = D[k] * pm; if (dm <= 300) nv = Math.min(v, 0.6 + 0.035 * dm); }
      if (nv !== v) { idx.push(k); val.push(v); d[k] = nv; }
    }
    e.oIdx = idx.length ? Int32Array.from(idx) : null; e.oVal = idx.length ? Float32Array.from(val) : null;
    // mapa de mar (1), areia (2) e lago ou rio (3) para o desenho: a malha põe tudo abaixo de zero em 0, então a altura sozinha não
    // separa mar de baixada, e a cor da foto erra na água turva
    const prevS = e.sea; let S = null;
    for (let k = 0; k < 65536; k++) { const mk = m[k]; if (mk === 2 || mk === 4 || mk === 8) { if (!S) S = new Uint8Array(65536); S[k] = mk === 4 ? 2 : mk === 8 ? 3 : 1; } }
    e.sea = S;
    // cidade pelo mapa (1 = prédio a até ~40–60 m): ali a cor da foto não diz que é água. A sombra larga dos arranha-céus é
    // azul-escura como o mar mesmo na média de 128 m (Tóquio, Shiodome); a água que só a foto vê fica longe de prédio
    // (Baía de Manila). Medido em tests/geo/auditoria/imagens/agua-mundo.py
    const prevU = e.urb; e.urb = U;
    let bx0 = 256, by0 = 256, bx1 = -1, by1 = -1;
    for (let k = 0; k < 65536; k++) if (d[k] !== old[k] || (S ? S[k] : 0) !== (prevS ? prevS[k] : 0) || (U ? U[k] : 0) !== (prevU ? prevU[k] : 0)) { const i = k & 255, j = k >> 8; if (i < bx0) bx0 = i; if (i > bx1) bx1 = i; if (j < by0) by0 = j; if (j > by1) by1 = j; }
    if (bx1 < 0) return;
    const key = this.elev.key(e.z, e.x, e.y), bb = this.oceanDirty.get(key);
    if (bb) { bb[0] = Math.min(bb[0], bx0); bb[1] = Math.min(bb[1], by0); bb[2] = Math.max(bb[2], bx1); bb[3] = Math.max(bb[3], by1); }
    else this.oceanDirty.set(key, [bx0, by0, bx1, by1, e.z, e.x, e.y]);
  }
  // emenda entre tiles de altitude vizinhos (zoom 13): cada tile só interpola dentro de si, então na divisa o chão dava
  // um degrau do tamanho da diferença entre o último pixel de um e o primeiro do outro (em La Paz até ~38 m: paredão reto
  // no relevo e rua enterrada pela metade). O pixel da beira passa a ser a média dele com o do vizinho que encosta (nos
  // cantos, com os dois vizinhos): os dois lados ficam com o mesmo valor e o chão fica contínuo. Mar, areia e rio não mudam.
  // Fica por cima de tudo (oceanFix tira e põe de novo) e guarda o valor de antes (sRaw) para o vizinho usar.
  seamUndo(e) {
    if (!e.sIdx) return;
    const d = e.data; if (!e.sPrev) e.sPrev = new Float32Array(1024);
    for (let t = 0; t < 1024; t++) e.sPrev[t] = d[SEAM_K[t]];
    for (let q = e.sIdx.length - 1; q >= 0; q--) d[e.sIdx[q]] = e.sVal[q];
    e.sIdx = e.sVal = null; e.sPrevOk = true;
  }
  seamFix(e) {
    if (e.z !== ELEV_MAX_Z || !e.data) return;
    const d = e.data, n2 = 2 ** e.z;
    this.seamUndo(e);
    const R = e.sRaw || (e.sRaw = new Float32Array(1024)); let ch = !e.sRawOk;
    for (let t = 0; t < 1024; t++) { const v = d[SEAM_K[t]]; if (R[t] !== v) { R[t] = v; ch = true; } }
    e.sRawOk = true;
    const nb = SEAM_N.map(([dx, dy]) => { const n = e.y + dy < 0 || e.y + dy >= n2 ? null : this.elev.map.get(this.elev.key(e.z, (e.x + dx + n2) % n2, e.y + dy)); return n && n.data && n.sRawOk ? n : null; });
    for (let t = 0; t < 1024; t++) { const k = SEAM_K[t]; SA[k] = R[t]; SC[k] = 1; AD[k] = 0; AN[k] = 0; }
    for (let sd = 0; sd < 4; sd++) {
      const n = nb[sd]; if (!n) continue; const os = SEAM_N[sd][2] * 256;
      for (let q = 0; q < 256; q++) {
        const k = SEAM_K[sd * 256 + q], tn = os + q;
        if ((e.sea && e.sea[k]) || (n.sea && n.sea[SEAM_K[tn]])) { SC[k] = 0; continue; } // mar, areia ou rio
        if (SC[k]) { SA[k] += n.sRaw[tn]; SC[k]++; if (n.sFrz && n.sFrz[tn]) { AD[k] += n.sFin[tn]; AN[k]++; } }
      }
    }
    // beira com rua já assentada (a célula dali já aplainou: foi construída): fica como estava — senão o que o vizinho
    // aplaina depois mudava esta beira e a rua, a calçada e as árvores daqui ficavam enterradas (Santa Teresa: 2 m). Se só
    // o vizinho já está assentado, esta beira copia a dele; se nenhum, a média dos dois
    const Z = e.sFrz, Fn = e.sFin, idx = [], val = [];
    for (let t = 0; t < 1024; t++) {
      const k = SEAM_K[t]; let nv;
      if (Z && Z[t] && !(e.sea && e.sea[k])) nv = Fn[t];
      else if (SC[k] >= 2) nv = AN[k] ? AD[k] / AN[k] : SA[k] / SC[k];
      else continue;
      SC[k] = 0; // canto: uma vez só
      if (Math.abs(nv - d[k]) < 0.01) continue;
      idx.push(k); val.push(d[k]); d[k] = nv;
    }
    if (idx.length) { e.sIdx = Int32Array.from(idx); e.sVal = Float32Array.from(val); }
    const Fin = e.sFin || (e.sFin = new Float32Array(1024)), Zf = e.sFrz || (e.sFrz = new Uint8Array(1024));
    for (let t = 0; t < 1024; t++) Fin[t] = d[SEAM_K[t]];
    for (const F of this.flats.values()) if (F.ex === e.x && F.ey === e.y)
      for (let t = 0; t < 1024; t++) { const k = SEAM_K[t], i = k & 255, j = k >> 8; if (i >= F.ox && i < F.ox + F.span && j >= F.oy && j < F.oy + F.span) Zf[t] = 1; }
    // malhas e árvores da beira que mudou (pedaços de 32 pixels)
    const was = e.sPrevOk ? e.sPrev : R; e.sPrevOk = false;
    for (let sd = 0; sd < 4; sd++) for (let q0 = 0; q0 < 256; q0 += 32) {
      let mx = 0; for (let q = q0; q < q0 + 32; q++) { const t = sd * 256 + q; mx = Math.max(mx, Math.abs(d[SEAM_K[t]] - was[t])); }
      if (mx < 0.01) continue;
      const i = sd === 0 ? 0 : sd === 1 ? 255 : -1, j = sd === 2 ? 0 : sd === 3 ? 255 : -1;
      this.seamDirty.push([e.z, e.x, e.y, i >= 0 ? i : q0, j >= 0 ? j : q0, i >= 0 ? i : q0 + 31, j >= 0 ? j : q0 + 31, mx]);
    }
    if (ch) for (const n of nb) if (n) this.seamFix(n); // o vizinho refaz a média com o valor novo (o dele não muda: para aí)
  }
  // refaz (aos poucos) os tiles de altitude na fila e as malhas que usam os pedaços que mudaram
  oceanStep() {
    if (this.oceanQ.size) {
      const t0 = performance.now(), L = [...this.oceanQ].sort((a, b) => b.z - a.z);
      for (const e of L) { this.oceanQ.delete(e); this.oceanFix(e); if (performance.now() - t0 > 4) break; }
    }
    if (!this.oceanDirty.size && !this.seamDirty.length) return;
    const D = this.oceanDirty, f = this.frame; let n0 = 0;
    const SD = new Map(); for (const b of this.seamDirty) { const k = b[0] + '/' + b[1] + '/' + b[2]; if (!SD.has(k)) SD.set(k, []); SD.get(k).push([b[3], b[4], b[5], b[6]]); }
    const walk = (n) => {
      if (n.ready && n.mesh) {
        const et = n.elevTile(), tk = et.z + '/' + et.x + '/' + et.y, b = D.get(tk), sb = SD.get(tk);
        if (b || sb) {
          const sub = 256 / et.s, ox = (n.wx - et.x * et.s) * sub, oy = (n.y - et.y * et.s) * sub;
          const hit = (b) => b[0] <= ox + sub + 1 && b[2] >= ox - 2 && b[1] <= oy + sub + 1 && b[3] >= oy - 2;
          if (((b && hit(b)) || (sb && sb.some(hit))) && n.rebuild()) n0++;
        }
      }
      if (n.children) n.children.forEach(walk);
    };
    this.roots.forEach(walk);
    for (const b of this.seamDirty) { // árvores perto da emenda (só onde mudou de verdade)
      if (b[7] < 0.5) continue;
      const tsT = tileSize(b[0]), px = tsT / 256, mx0 = -MERC_MAX + b[1] * tsT + b[3] * px, my0 = MERC_MAX - b[2] * tsT - b[4] * px;
      this.refreshTrees(f.mercToLocalX(mx0 - px), f.mercToLocalZ(my0 + px), (Math.max(b[5] - b[3], b[6] - b[4]) + 3) * px * f.k);
    }
    this.seamDirty.length = 0;
    // árvores dos pedaços que mudaram (as que estavam no "morro" do mar somem; as da praia descem junto)
    for (const b of D.values()) {
      if (b[4] < 11) continue;
      const tsT = tileSize(b[4]), mx0 = -MERC_MAX + b[5] * tsT, my0 = MERC_MAX - b[6] * tsT, px = tsT / 256;
      const x0 = f.mercToLocalX(mx0 + b[0] * px), z0 = f.mercToLocalZ(my0 - b[1] * px);
      this.refreshTrees(x0, z0, Math.max(b[2] - b[0] + 1, b[3] - b[1] + 1) * px * f.k);
    }
    D.clear();
    this.oceanRebuilt = (this.oceanRebuilt || 0) + n0;
  }
  setQuality(q) {
    const Q = { baixa: [17, 1.25, 2], media: [18, 1.7, 3], alta: [19, 2.2, 4] }[q];
    [this.maxZ, this.splitF, this.treeMs] = Q;
    if (this.trees) this.treeDist = this.trees.farR;
    this.coarseZ = { baixa: 13, media: 12, alta: 0 }[q]; // até esse zoom a malha usa metade dos triângulos (terreno distante)
    this.imgMaxZ = Math.min(IMAGERY[this.imgSrc].maxZ, this.maxZ);
  }
  setImagery(src) { this.imgSrc = src; this.imgMaxZ = Math.min(IMAGERY[src].maxZ, this.maxZ); this.reset(); this.texs.clear(); }
  reset() {
    this.roots.forEach((r) => r.dispose());
    this.roots = [];
    for (let y = 0; y < 4; y++) for (let x = -2; x < 6; x++) this.roots.push(new Node(this, 2, x, y, null));
  }
  // ---- detalhe fino (lidar) do tile de altitude z13 e: ver relief.js ----
  // pede uma vez; estado em e.fine.st: idle → loading → ok (R: resíduo) | none (não existe ou não serve) | fail (rede)
  fineWant(e, prio) {
    const F = e.fine || (e.fine = { st: 'idle' });
    if (F.st === 'fail' && performance.now() > F.retry) F.st = 'idle';
    if (F.st !== 'idle') return F;
    // só sobre a base do próprio Mapterhorn (o resíduo é contra ela); a baía de Sydney tem a água corrigida: fica sem
    if (e.z !== ELEV_MAX_Z || e.src !== 'mapterhorn' || mtWaterPatch(e.z, e.x, e.y)) { F.st = 'none'; return F; }
    const res = this.fineRes;
    this.elev.sched.want('f' + this.elev.key(e.z, e.x, e.y), prio + 0.25, async () => {
      if (F.st !== 'idle' || e.fine !== F || res !== this.fineRes) return;
      F.st = 'loading';
      try {
        const t0 = performance.now(), fine = await mtFine(e.z, e.x, e.y, res), raw = fine && new Float32Array(65536);
        if (e.fine !== F) return; // trocou de modo (10 m ⇄ 5 m) no meio
        if (!fine || !(await mtLoad(e.z, e.x, e.y, raw))) { F.st = 'none'; return; } // sem fonte fina ali (Brasil, Andes…)
        // por faixas de 128 linhas, cedendo a vez entre elas (o quadro não espera o tile inteiro)
        const n = Math.round(Math.sqrt(fine.length)), R = new Int16Array(n * n);
        for (let j = 0; j < n; j += 128) {
          fineResidual(fine, raw, R, j, j + 128);
          if (j + 128 < n) { await new Promise((r) => setTimeout(r, 0)); if (e.fine !== F) return; }
        }
        F.R = R; F.st = 'ok'; F.used = performance.now();
        const st = this.fineStats; st.tiles++; st.ms += F.used - t0; if (fineSide(F.R) === 1024) st.t5++;
        for (const o of this.fineSet) if (this.elev.map.get(this.elev.key(o.z, o.x, o.y)) !== o || o.fine?.st !== 'ok') this.fineSet.delete(o);
        this.fineSet.add(e);
        if (this.fineSet.size > FINE_KEEP) { // sai o usado há mais tempo (fica longe do jogador): as malhas de lá voltam à base
          let old = null; for (const o of this.fineSet) if (!old || o.fine.used < old.fine.used) old = o;
          this.fineSet.delete(old); old.fine = null; this.fineDirty(old);
        }
        this.fineDirty(e);
      } catch (er) { F.st = 'fail'; F.retry = performance.now() + 60000; }
    });
    return F;
  }
  // modo do detalhe fino: 1 = 10 m (padrão), 2 = 5 m (prévia). Trocar descarta o detalhe guardado: as malhas voltam à
  // base e o detalhe novo chega aos poucos, como numa viagem
  setFineRes(r) {
    r = r === 2 ? 2 : 1;
    if (r === this.fineRes) return;
    this.fineRes = r; this.fineGen++;
    for (const e of this.elev.map.values()) if (e.fine) { const ok = e.fine.st === 'ok'; e.fine = null; if (ok) this.fineDirty(e); }
    this.fineSet.clear();
    this.fineStats = { tiles: 0, t5: 0, ms: 0 };
  }
  // malha já montada antes da troca de modo: pede o detalhe novo uma vez (quem nasce depois pede ao montar)
  fineAgain(n, prio) {
    if (n.z < FINE_MESH_Z) { n.fineGen = this.fineGen; return; }
    const et = n.elevTile(), e = et.z === ELEV_MAX_Z ? this.elev.map.get(this.elev.key(et.z, et.x, et.y)) : null;
    if (!e || e.state !== 'ok') { n.fineGen = this.fineGen; return; }
    if (this.fineWant(e, prio).st !== 'idle') n.fineGen = this.fineGen;
  }
  // memória do detalhe guardado (bytes) e quantos tiles estão em 5 m
  fineMem() { let b = 0, t5 = 0; for (const e of this.fineSet) if (e.fine?.R) { b += e.fine.R.byteLength; if (fineSide(e.fine.R) === 1024) t5++; } return { b, n: this.fineSet.size, t5 }; }
  fineOf(e) { const F = e && e.fine; if (!F || F.st !== 'ok') return null; F.used = performance.now(); return F.R; }
  // peso do detalhe por pixel da base: 0 onde o jogo mexeu no relevo (mar, praia, lago, cidade, ruas, cortes) e na beira
  // do tile (o resíduo de cada lado da divisa é outro: sumindo nela, o chão fica contínuo)
  fineWeights(e) {
    const F = e.fine;
    if (F.W && F.Wo === e.oIdx && F.Wf === this.flatsVer) return F.W;
    const W = F.W || (F.W = new Uint8Array(65536)), d = e.data;
    for (let k = 0; k < 65536; k++) W[k] = d[k] < 1 ? 0 : 1;
    for (let q = 0; q < 256; q++) W[q] = W[65280 + q] = W[q * 256] = W[q * 256 + 255] = 0;
    if (e.oIdx) for (let q = 0; q < e.oIdx.length; q++) W[e.oIdx[q]] = 0;
    for (const L of [...this.flats.values(), ...this.holes.values()]) {
      if (L.ex !== e.x || L.ey !== e.y) continue;
      if (L.mask) for (let j = 0; j < L.span; j++) for (let i = 0; i < L.span; i++) if (L.mask[j * L.span + i]) W[(L.oy + j) * 256 + L.ox + i] = 0;
      const RR = L.roads || L.pts;
      if (RR) for (let q = 0; q < RR.length; q += 3) {
        const ci = RR[q], cj = RR[q + 1], r = (RR[q + 2] + 4) / L.pm + 1.5, r2 = r * r; // +1,5 px: os 4 vizinhos da interpolação
        for (let j = Math.max(0, Math.floor(cj - r)); j <= Math.min(255, Math.ceil(cj + r)); j++)
          for (let i = Math.max(0, Math.floor(ci - r)); i <= Math.min(255, Math.ceil(ci + r)); i++)
            if ((i - ci) * (i - ci) + (j - cj) * (j - cj) <= r2) W[j * 256 + i] = 0;
      }
    }
    cutsMask(e.z, e.x, e.y, W);
    F.Wo = e.oIdx; F.Wf = this.flatsVer;
    return W;
  }
  // as malhas que usam o tile e (e as árvores delas) são refeitas
  fineDirty(e) {
    const key = this.elev.key(e.z, e.x, e.y), bb = this.oceanDirty.get(key);
    if (bb) { bb[0] = bb[1] = 0; bb[2] = bb[3] = 255; } else this.oceanDirty.set(key, [0, 0, 255, 255, e.z, e.x, e.y]);
  }
  addPeak(mx, my, ele) {
    const z = ELEV_MAX_Z, ts = tileSize(z), px = ts / 256;
    const tx = Math.floor((mx + MERC_MAX) / ts), ty = Math.floor((MERC_MAX - my) / ts);
    const x = (mx - tileMinX(z, tx)) / px - 0.5, y = (tileMaxY(z, ty) - my) / px - 0.5;
    const e = this.elev.get(z, (tx + 2 ** z) % 2 ** z, ty);
    if (!e?.data || e.peaks?.some(p => Math.hypot(p.x - x, p.y - y) < 2)) return;
    const p = peakControl(e.data, x, y, px * this.frame.k, sampleBilinear(e.data, x, y), ele);
    if (!p) return;
    (e.peaks ||= []).push(p);
    this.seamDirty.push([z, e.x, ty, x - p.r, y - p.r, x + p.r, y + p.r, p.rise]);
  }
  // Só o jogador e a câmera precisam do triângulo desenhado. Construções,
  // rios e vegetação continuam assentados no DEM, independente da câmera.
  contactHeight(mx, my) {
    let n = this.roots.find(r => mx >= r.minX && mx < r.minX + r.size && my <= r.maxY && my > r.maxY - r.size);
    while (n && !n.mesh?.visible && n.children) {
      const east = mx >= n.minX + n.size / 2, south = my <= n.maxY - n.size / 2;
      n = n.children[(east ? 1 : 0) + (south ? 2 : 0)];
    }
    // Ignorar a visão geral durante a chegada e os filhos ainda em pré-carga.
    if (!n?.mesh?.visible || n.z < 12) return null;
    return n.heightUV((mx - n.minX) / n.size, (n.maxY - my) / n.size);
  }
  heightAt(x, z, contact = false) {
    const f = this.frame;
    if (f.polar) {
      const {lat,lon} = f.toLatLon(x,z);
      if (Math.abs(lat) >= MERC_LAT) return { h: iceHeight(lat,lon), ok: true, water: false, ice: true };
    }
    let mx = f.localToMx(x); const my = f.localToMy(z);
    const surface = contact ? this.contactHeight(mx, my) : null;
    mx = ((mx + MERC_MAX) % (2 * MERC_MAX) + 2 * MERC_MAX) % (2 * MERC_MAX) - MERC_MAX;
    for (let ez = ELEV_MAX_Z; ez >= 2; ez--) {
      const n = 2 ** ez, ts = tileSize(ez);
      const tx = Math.floor((mx + MERC_MAX) / ts), ty = Math.floor((MERC_MAX - my) / ts);
      if (ty < 0 || ty >= n) return { h: 0, ok: false };
      const e = this.elev.get(ez, tx, ty);
      if (e && e.data) {
        const px = ((mx + MERC_MAX) / ts - tx) * 256 - 0.5, py = ((MERC_MAX - my) / ts - ty) * 256 - 0.5;
        let v = sampleBilinear(e.data, px, py);
        // Antes da malha local, os DEMs z10–12 alimentam grades z12–14
        // com dois pixels por passo. Restaurar o mesmo cume no centro do
        // grupo, voltando continuamente ao DEM nos centros dos pixels.
        if (surface == null && ez >= 10 && ez < ELEV_MAX_Z && v > 0) {
          const i = 2 * Math.round((px + 0.5) / 2), j = 2 * Math.round((py + 0.5) / 2);
          const weight = 1 - 2 * Math.max(Math.abs(px + 0.5 - i), Math.abs(py + 0.5 - j));
          if (weight > 0) {
            const base = sampleBilinear(e.data, i - 0.5, j - 0.5);
            const top = summitSample(e.data, i, j, base);
            if (top > base) v += Math.max(0, top - v) * weight;
          }
        }
        const vb = v;
        if (e.peaks) v = withPeaks(e.peaks, px, py, v);
        const FR = ez === ELEV_MAX_Z && surface == null ? this.fineOf(e) : null;
        if (FR) v = fineBlend(vb, v, fineWeight(this.fineWeights(e), px, py), fineAt(FR, px, py));
        const dp = v < 0.3 && !(e.sea && e.sea[clamp(Math.round(py), 0, 255) * 256 + clamp(Math.round(px), 0, 255)] === 1) && deprAt(mx, my);
        if (dp) return { h: Math.max(surface ?? v, dp.f), ok: true, z: ez, water: false, dep: true }; // chão abaixo do nível do mar
        return { h: v > 0 ? (surface ?? v) : 0, ok: true, z: ez, water: v <= 0 };
      }
    }
    // O cache de elevação pode descartar um bloco cuja malha segue visível.
    if (surface > 0) return { h: surface, ok: true, water: false };
    // Uma face negativa já passou pelo limite de profundidade em build().
    // Zero sozinho continua ambíguo sem a máscara de mar.
    if (surface < 0) return { h: surface, ok: true, water: false, dep: true };
    return { h: 0, ok: false };
  }
  // pede o relevo mais detalhado (zoom 13) do ponto, mesmo que nenhum tile de terreno o esteja usando ainda
  needElev(x, z) {
    if (this.frame.polar && Math.abs(this.frame.toLatLon(x,z).lat) >= MERC_LAT) return;
    const f = this.frame; let mx = f.localToMx(x); const my = f.localToMy(z);
    mx = ((mx + MERC_MAX) % (2 * MERC_MAX) + 2 * MERC_MAX) % (2 * MERC_MAX) - MERC_MAX;
    const ts = tileSize(ELEV_MAX_Z);
    this.elev.request(ELEV_MAX_Z, Math.floor((mx + MERC_MAX) / ts), Math.floor((MERC_MAX - my) / ts), 1);
  }
  // o relevo detalhado (zoom 13) do ponto já chegou (ou o servidor não tem)? Se não, pede e responde falso
  elevReady(x, z) {
    const f = this.frame; let mx = f.localToMx(x); const my = f.localToMy(z);
    mx = ((mx + MERC_MAX) % (2 * MERC_MAX) + 2 * MERC_MAX) % (2 * MERC_MAX) - MERC_MAX;
    const ts = tileSize(ELEV_MAX_Z), tx = Math.floor((mx + MERC_MAX) / ts), ty = Math.floor((MERC_MAX - my) / ts);
    if (ty < 0 || ty >= 2 ** ELEV_MAX_Z) return true;
    const e = this.elev.map.get(this.elev.key(ELEV_MAX_Z, tx, ty));
    if (e && e.data) return this.fineWant(e, 1).st !== 'idle' && e.fine.st !== 'loading'; // ruas e casas esperam o detalhe também
    if (e && e.state === 'fail') return true;
    this.elev.request(ELEV_MAX_Z, tx, ty, 1);
    return false;
  }
  // copa na foto de satélite no ponto (2 copa, 1 verde claro, 0 outra coisa) ou -1 se a foto do lugar não carregou
  canopyAt(x, z) { const c = this.colorAt(x, z); return c ? canopy(c[0], c[1], c[2]) : -1; }
  // cor média da imagem de satélite (sRGB 0-255) na posição local, ou null
  colorAt(x, z) {
    const f = this.frame;
    let mx = f.localToMx(x); const my = f.localToMy(z);
    let n = this._colNode;
    if (!n || n.dead || mx < n.minX || mx >= n.minX + n.size || my > n.maxY || my <= n.maxY - n.size || !n.tex || !n.tex.pixels) {
      n = null;
      for (const r of this.roots) if (mx >= r.minX && mx < r.minX + r.size && my <= r.maxY && my > r.maxY - r.size) { n = r; break; }
      while (n && n.z < TREE_Z && n.children) { const i = (mx >= n.minX + n.size / 2 ? 1 : 0) + (my <= n.maxY - n.size / 2 ? 2 : 0); n = n.children[i]; }
      if (!n || n.z !== TREE_Z || !n.tex || !n.tex.pixels) return null;
      this._colNode = n;
    }
    const it = n.imgTile(), ss = 256 / it.s;
    const px = Math.min(255, Math.floor((n.wx - it.x * it.s) * ss + ((mx - n.minX) / n.size) * ss));
    const py = Math.min(255, Math.floor((n.y - it.y * it.s) * ss + ((n.maxY - my) / n.size) * ss));
    const o = (py * 256 + px) * 4, p = n.tex.pixels;
    return [p[o], p[o + 1], p[o + 2]];
  }
  // cidade pelo mapa aqui (prédio a até ~40–60 m: e.urb, ver oceanFixCore)? Igual ao canal z do chão desenhado
  urbAt(x, z) {
    const f = this.frame, mx = ((f.localToMx(x) + MERC_MAX) % (2 * MERC_MAX) + 2 * MERC_MAX) % (2 * MERC_MAX) - MERC_MAX, my = f.localToMy(z);
    const ts = tileSize(ELEV_MAX_Z), tx = Math.floor((mx + MERC_MAX) / ts), ty = Math.floor((MERC_MAX - my) / ts), e = this.elev.get(ELEV_MAX_Z, tx, ty);
    if (!e?.urb) return false;
    const i = clamp(Math.floor(((mx + MERC_MAX) / ts - tx) * 256), 0, 255), j = clamp(Math.floor(((MERC_MAX - my) / ts - ty) * 256), 0, 255);
    return e.urb[j * 256 + i] === 1;
  }
  // a foto diz que aqui é água (AGUA_FOTO: o pixel e as médias de ~32 m e ~128 m em volta, como o shader; nunca no meio da
  // cidade pelo mapa)? null = foto não carregou
  photoWaterAt(x, z) {
    const c = this.colorAt(x, z); if (!c) return null;
    if (this.urbAt(x, z)) return false;
    const n = this._colNode, p = n.tex.pixels, it = n.imgTile();
    const mpp = (n.size * it.s * this.frame.k) / 256, lv = Math.log2(AGUA_FOTO.areaM / mpp);
    const B = 2 ** Math.max(0, Math.min(8, Math.round(lv))), B2 = 2 ** Math.max(0, Math.min(8, Math.round(lv + AGUA_FOTO.lgUp)));
    const ss = 256 / it.s, f = this.frame;
    const px = Math.min(255, Math.floor((n.wx - it.x * it.s) * ss + ((f.localToMx(x) - n.minX) / n.size) * ss));
    const py = Math.min(255, Math.floor((n.y - it.y * it.s) * ss + ((n.maxY - f.localToMy(z)) / n.size) * ss));
    // média de um bloco alinhado como o mipmap (a de 128 m pode ter 256 × 256 px: guardada por foto e bloco)
    const media = (S) => {
      const x0 = px - (px % S), y0 = py - (py % S), key = S * 65536 + y0 * 256 + x0;
      if (n._lgPix !== p) { n._lgPix = p; n._lg = new Map(); }
      let a = n._lg.get(key); if (a) return a;
      a = [0, 0, 0];
      for (let j = y0; j < y0 + S; j++) for (let i = x0; i < x0 + S; i++) { const o = (j * 256 + i) * 4; a[0] += SRGB_LIN[p[o]]; a[1] += SRGB_LIN[p[o + 1]]; a[2] += SRGB_LIN[p[o + 2]]; }
      a = a.map((v) => v / (S * S)); n._lg.set(key, a); return a;
    };
    return fotoAgua([SRGB_LIN[c[0]], SRGB_LIN[c[1]], SRGB_LIN[c[2]]], media(B), media(B2));
  }
  update(camera, C, camAlt, maxDist) {
    const f = ++this.frameNo;
    this.schedE.update(f); this.schedI.update(f);
    camera.updateMatrixWorld();
    this.tmpM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.tmpM);
    for (const n of this.rendered) if (n.mesh) n.mesh.visible = false;
    this.rendered.length = 0;
    // Evitar a sobreposição das grades Mercator com o globo em órbita.
    this.group.visible = camAlt < 200000 && (!this.frame.polar || Math.abs(this.frame.toLatLon(C.x,C.z).lat) < MERC_LAT);
    if (!this.group.visible) return;
    this.oceanStep();
    this.C = C; this.camAlt = camAlt; this.maxDist = maxDist;
    for (const r of this.roots) this.select(r);
    const k = this.frame.k, now = performance.now();
    for (const n of this.rendered) {
      n.photoTransition(now);
      const u = n.mesh.material.uniforms;
      u.uTileRel.value.set(this.frame.mercToLocalX(n.minX) - C.x, this.frame.mercToLocalZ(n.maxY) - C.z);
      u.uTileSize.value = n.size * k;
      const dx = (n.minX * k) % 64, dz = (-n.maxY * k) % 64; u.uDetOff.value.set(dx < 0 ? dx + 64 : dx, dz < 0 ? dz + 64 : dz);
      n.mesh.visible = true;
    }
    if (this.treesOn) this.updateTrees(C);
    if (f % 60 === 0) { this.prune(); this.texs.gc(); }
  }
  nodeDist(n) {
    const k = this.frame.k, C = this.C;
    const x0 = this.frame.mercToLocalX(n.minX) - C.x, z0 = this.frame.mercToLocalZ(n.maxY) - C.z, s = n.size * k;
    const dx = Math.max(x0 - 0, 0, 0 - (x0 + s)), dz = Math.max(z0 - 0, 0, 0 - (z0 + s));
    const dp = Math.hypot(dx, dz);
    const dh = this.camAlt - clamp(this.camAlt, n.minH, n.maxH);
    n._dp = dp; n._d = Math.hypot(dp, dh); n._cx = x0 + s / 2; n._cz = z0 + s / 2; n._s = s;
    return n._d;
  }
  visible(n) {
    const cd = Math.hypot(n._cx, n._cz);
    const th = cd / RE;
    if (th > 1.4) return false;
    const r = Math.max(cd, 1);
    const mh = (n.minH + n.maxH) / 2;
    const cy = mh * Math.cos(th) - RE * (1 - Math.cos(th));
    const scale = (RE + mh) * Math.sin(th) / r;
    this.sph.center.set(n._cx * scale, cy, n._cz * scale);
    this.sph.radius = n._s * 0.75 + (n.maxH - n.minH) * 0.5 + (n._s * n._s) / (4 * RE) + n._s * th * 0.5 + 50;
    return this.frustum.intersectsSphere(this.sph);
  }
  select(n) {
    n.lastUsed = this.frameNo;
    const d = this.nodeDist(n);
    if (n._dp > this.maxDist) return;
    if (n.z <= 3 && n._dp > Math.PI * RE * 0.6) return;
    const vis = this.visible(n);
    const prio = this.prio(n, vis);
    if (!n.ready) { n.request(prio); return; }
    if (n.btex || n.texWait) n.upgradeTex(prio);
    if (n.fineGen !== this.fineGen) this.fineAgain(n, prio);
    const want = n.z < this.maxZ && d < n._s * this.splitF && (vis || d < n._s * 0.9) && n.z < 20;
    if (want) {
      const ch = n.ensureChildren();
      let all = true;
      for (const c of ch) {
        c.lastUsed = this.frameNo;
        if (!c.ready) {
          this.nodeDist(c);
          if (c._dp > this.maxDist) continue;
          c.request(this.prio(c, true)); if (!c.ready) all = false;
        }
      }
      if (all) { for (const c of ch) this.select(c); return; }
      // enquanto os filhos carregam, já pede os níveis mais finos que serão necessários
      for (const c of ch) this.prefetch(c, 0);
    }
    if (vis) this.rendered.push(n);
  }
  prio(n, vis) { return n.z + (4 * n._d) / (n._s * this.splitF) + (vis ? 0 : 8); }
  // tile ainda não carregado: estima a faixa de altitude pelo relevo já conhecido (evita pedir detalhe demais)
  estimate(c) {
    if (c.ready || c._est) return;
    const g = this.heightAt(this.frame.mercToLocalX(c.minX + c.size / 2), this.frame.mercToLocalZ(c.maxY - c.size / 2));
    if (!g.ok) return;
    const r = c.size * this.frame.k * 0.35;
    c.minH = g.h - r; c.maxH = g.h + r; c._est = g.z >= Math.min(c.z - 3, 12);
  }
  prefetch(n, depth) {
    if (n.z >= this.maxZ || depth > 8) return;
    this.nodeDist(n);
    if (n._dp > this.maxDist || n._d >= n._s * this.splitF) return;
    const vis = this.visible(n);
    if (!vis && n._d >= n._s * 0.9) return;
    for (const c of n.ensureChildren()) {
      c.lastUsed = this.frameNo;
      this.estimate(c);
      this.nodeDist(c);
      if (c._dp > this.maxDist) continue;
      if (!c.ready) c.request(this.prio(c, vis));
      this.prefetch(c, depth + 1);
    }
  }
  prune() {
    const old = this.frameNo - 90;
    const walk = (n) => {
      if (!n.children) return;
      if (n.children.every((c) => c.lastUsed < old)) { n.children.forEach((c) => c.dispose()); n.children = null; return; }
      n.children.forEach(walk);
    };
    this.roots.forEach(walk);
  }
  // árvores da natureza nos tiles z16 próximos (mata, parque, arbustos); construídas aos poucos, os mais perto primeiro
  updateTrees(C) {
    for (const s of this.treeOn) s.on = false;
    this.treeOn.length = 0; const Q = this.treeQueue; Q.length = 0;
    if (!this.trees) return;
    const walk = (n) => {
      if (!n || n.z > TREE_Z || n.lastUsed !== this.frameNo) return;
      if (n.z === TREE_Z) {
        if (!n.ready) return;
        this.nodeDist(n);
        if (n._d > this.treeDist) return;
        for (const s of [n.treeSet, n.oldSet]) if (s) { s.on = true; this.treeOn.push(s); }
        if (!n.treesDone) Q.push(n);
        return;
      }
      if (n.children) n.children.forEach(walk);
    };
    this.roots.forEach(walk);
    if (!Q.length) return;
    Q.sort((a, b) => a._d - b._d);
    const t0 = performance.now();
    for (const n of Q) { this.treeStep(n, t0); if (performance.now() - t0 > this.treeMs) break; }
  }
  // tira as árvores do tile (e o conjunto antigo que ainda aparecia enquanto o novo era montado)
  dropTrees(n, onlyOld) {
    if (n.oldSet) { this.trees?.removeSet(n.oldSet); n.oldSet = null; }
    if (n.oldPg) { this.physics?.removeGroup(n.oldPg); n.oldPg = null; }
    if (onlyOld) return;
    if (n.treeSet) { this.trees?.removeSet(n.treeSet); n.treeSet = null; }
    if (n.treePg) { this.physics?.removeGroup(n.treePg); n.treePg = null; }
    n.tJob = null;
  }
  // o mapa (ruas, casas, mata, parques) chegou nessa área: refaz as árvores — as atuais continuam até as novas ficarem prontas
  refreshTrees(x0, z0, size) {
    const f = this.frame;
    const walk = (n) => {
      if (n.z > TREE_Z) return;
      const nx = f.mercToLocalX(n.minX), nz = f.mercToLocalZ(n.maxY), ns = n.size * f.k;
      if (nx > x0 + size || nz > z0 + size || nx + ns < x0 || nz + ns < z0) return;
      if (n.z === TREE_Z) {
        if (n.treeSet) {
          if (n.oldSet) { this.trees?.removeSet(n.treeSet); this.physics?.removeGroup(n.treePg); }
          else { n.oldSet = n.treeSet; n.oldPg = n.treePg; }
          n.treeSet = null; n.treePg = null;
        }
        n.tJob = null; n.treesDone = false; return;
      }
      n.children?.forEach(walk);
    };
    this.roots.forEach(walk);
  }
  // Etapa 3 — onde nascem árvores: só em mata, parque e arbustos (o mapa diz o tipo do lugar e a foto de satélite
  // diz onde está a copa); nunca em lavoura, gramado aberto, rua, calçada, água ou dentro de casa.
  // Sem mapa do lugar (longe ou sem internet), só onde a foto mostra uma mancha de mata fechada.
  treeStep(n, t0) {
    const f = this.frame, tm = this.trees;
    let J = n.tJob;
    if (!J) {
      if (!n.tex || !n.tex.pixels || !n.heights) { n.treesDone = true; this.dropTrees(n, true); return; } // sem foto: sem árvores
      const it = n.imgTile(), ss = 256 / it.s, ox = Math.floor((n.wx - it.x * it.s) * ss), oy = Math.floor((n.y - it.y * it.s) * ss);
      const ll = f.toLatLon(f.mercToLocalX(n.minX + n.size / 2), f.mercToLocalZ(n.maxY - n.size / 2));
      const sizeL = n.size * f.k, nx = Math.max(1, Math.round(sizeL / tm.spacing(ll.lat, (n.minH + n.maxH) / 2)));
      const S0 = Math.max(1, Math.round(ss)), mask = new Uint8Array(S0 * S0), P = n.tex.pixels;
      // deserto (Tassili, Hoggar, Arábia): a pedra com verniz do deserto sai verde-oliva apagado na foto e virava mata de
      // palmeira e acácia em cima da rocha. Lá só é copa o verde forte (saturado) de oásis, palmeiral e lavoura irrigada
      const climate = climateAt(ll.lat, ll.lon);
      const ds = climate.deserto || 0;
      const ice = climate.gelo || 0;
      const treeless = (climate.tundra || 0) + ice;
      let veg = 0, lum = 0;
      for (let y = 0; y < S0; y++) for (let x = 0; x < S0; x++) { const o = (Math.min(255, oy + y) * 256 + Math.min(255, ox + x)) * 4; let c = canopy(P[o], P[o + 1], P[o + 2]); if (c && ds > 0 && !oasis(P[o], P[o + 1], P[o + 2], ds)) c = 0; mask[y * S0 + x] = c; if (c) veg++; lum += P[o] * 0.3 + P[o + 1] * 0.55 + P[o + 2] * 0.15; }
      // lugar seco (pouco verde e chão claro: deserto, semiárido): as manchas verdes viram arbustos baixos, não mata
      const arid = veg / (S0 * S0) < 0.06 && lum / (S0 * S0) > 100;
      // savana, caatinga, cerrado...: além da mata do mapa, árvores soltas no capim onde a foto mostra uma copa escura
      const dry = tm.dry ? tm.dry(ll.lat, ll.lon, (n.minH + n.maxH) / 2) : 0;
      // Reservar por candidato os 10 sorteios de uma árvore completa
      // (3 de posição/seleção, 4 de espécie e porte, 3 de aparência).
      // A chegada de uma rua não desloca as outras árvores nem os colisores.
      J = n.tJob = { i: 0, nx, sizeL, k: f.k, lat: ll.lat, lon: ll.lon, mask, S0, ox, oy, arid, dry, ice, treeless, R: mulberry(n.wx * 7919 + n.y * 104729, 10), list: [], items: [] };
    }
    const sc = f.k / J.k, ox0 = f.mercToLocalX(n.minX), oz0 = f.mercToLocalZ(n.maxY), N = J.nx * J.nx, R = J.R, M = J.mask, S0 = J.S0;
    const at = (x, y) => M[Math.min(S0 - 1, Math.max(0, y)) * S0 + Math.min(S0 - 1, Math.max(0, x))];
    // textura da foto em volta (desvio do brilho 5×5): copa de mata é irregular (copas e sombras), lavoura e gramado são lisos
    const P = n.tex.pixels, ix = J.ox, iy = J.oy;
    const rough = (px, py) => {
      let s = 0, s2 = 0; const cx = ix + px, cy = iy + py;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const o = (Math.min(255, Math.max(0, cy + dy)) * 256 + Math.min(255, Math.max(0, cx + dx))) * 4, l = P[o] * 0.3 + P[o + 1] * 0.55 + P[o + 2] * 0.15; s += l; s2 += l * l; }
      const m = s / 25; return Math.sqrt(Math.max(0, s2 / 25 - m * m));
    };
    while (J.i < N) {
      if ((J.i & 15) === 0 && performance.now() - t0 > this.treeMs) return;
      const gi = J.i++, u = ((gi % J.nx) + R(gi)) / J.nx, v = (Math.floor(gi / J.nx) + R()) / J.nx, r0 = R();
      const px = Math.min(S0 - 1, Math.floor(u * S0)), py = Math.min(S0 - 1, Math.floor(v * S0)), pc = M[py * S0 + px];
      if (!pc && !J.dry) continue;
      const wx = ox0 + u * J.sizeL * sc, wz = oz0 + v * J.sizeL * sc;
      const cls = this.treeClass ? this.treeClass(wx, wz) : -1;
      let kind = null, gap = 0;
      if (!pc) { /* sem verde na foto: só a regra da savana, abaixo */ }
      else if (cls === 1) { if (pc === 2 || r0 < 0.45) kind = 'mata'; }                   // mata do mapa: copa (ou verde) vira árvore
      else if (cls === 2) { if (pc === 2 && r0 < 0.9 && rough(px, py) >= 4) kind = 'parque'; } // parque/praça/jardim: só onde a foto mostra copa
      else if (cls === 3) { if (r0 < 0.5) kind = 'arbusto'; }                              // capoeira, cerrado ralo: arbustos e arvoretas
      else if (cls === 5 || cls === -1 || cls === 4) {                                     // fora de cidade, pasto/campo do mapa e sem tipo: mancha de mata fechada na foto
        if (pc === 2) {                                                                    // (capão e árvore solta no pasto também: a copa aparece na foto)
          let c = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (at(px + dx, py + dy) === 2) c++;
          if (c >= 7 && rough(px, py) >= 5) kind = J.arid ? (r0 < 0.5 ? 'arbusto' : null) : 'mata'; // lavoura (lisa) não vira mata
        }
      }
      else if (cls === 6) {                                                                // perto de casas: quintal, chácara, sítio
        // antes nunca nascia árvore aqui (só a de calçada): em bairro de casas com terreno grande e em sítio, onde a foto
        // mostra copas enormes nos quintais, ficava tudo pelado. Agora: copa fechada e irregular na foto vira árvore —
        // longe da rua o bastante para não dobrar a árvore de calçada, e nunca dentro de casa (treeFilter)
        if (pc === 2 && r0 < 0.85) {
          let c = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (at(px + dx, py + dy) === 2) c++;
          if (c >= 6 && rough(px, py) >= 4) { kind = 'parque'; gap = 3; }
        }
      }
      if (!kind && J.dry && cls !== 2 && cls !== 6) kind = this.dryTree(J, P, px, py, cls, r0);
      // Na tundra só os arbustos indicados pelo mapa. Não gastar sorteios extras.
      if (!kind || r0 < J.ice || (r0 < J.treeless && kind !== 'arbusto')) continue;
      // A grade z16 tem o mesmo espaçamento dos índices z17–19. Assentar
      // tronco e colisor no triângulo local, mantendo a máscara de água.
      const he = this.heightAt(wx, wz); let h = n.heightUV(u, v, J);
      if (n.fineOn && he.ok) h = he.h; // com o detalhe fino, a malha de perto é mais fina que a do z16: vale o relevo do ponto
      if (he.water || (h < 1 && !he.dep) || J.slope > 1.4) continue;
      if (this.treeFilter && !this.treeFilter(wx, wz, gap)) continue; // não nasce em rua, calçada, água nem dentro de casa
      const t = tm.pick(J.lat, J.lon, h, kind, R), b = 0.82 + R() * 0.36; // (a neve nas copas é feita na hora, pela linha de neve)
      t.x = u * J.sizeL; t.y = h - 0.15; t.z = v * J.sizeL; t.yaw = R() * 6.283; t.rnd = R(); t.tint = [b, b, b];
      J.list.push(t); J.items.push(tm.trunk(t, `tree:${n.wx}/${n.y}:${gi}`));
    }
    // pronto: o conjunto novo entra e o antigo sai no mesmo quadro (sem piscar)
    this.dropTrees(n, true);
    n.treeSet = tm.addSet(n.minX, n.maxY, J.k, J.list);
    if (n.treeSet) { n.treeSet.on = true; this.treeOn.push(n.treeSet); }
    if (this.physics && J.items.length) n.treePg = this.physics.addGroup(n.minX, n.maxY, J.k, J.sizeL, J.items);
    n.tJob = null; n.treesDone = true;
  }
  // savana/caatinga/cerrado: árvore solta onde a foto mostra uma mancha mais escura que o capim em volta (a copa e a
  // sombra dela) e, mais rala, no capim liso; nunca em lavoura/pasto do mapa, em água (azulada) nem em areia clara.
  dryTree(J, T, px, py, cls, r0) {
    const o = (Math.min(255, J.oy + py) * 256 + Math.min(255, J.ox + px)) * 4, r = T[o], g = T[o + 1], b = T[o + 2], l = r * 0.3 + g * 0.55 + b * 0.15;
    if (l < 14 || l > 190 || (b > g && b > r)) return null;
    let s = 0; const cx = J.ox + px, cy = J.oy + py;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const q = (Math.min(255, Math.max(0, cy + dy)) * 256 + Math.min(255, Math.max(0, cx + dx))) * 4; s += T[q] * 0.3 + T[q + 1] * 0.55 + T[q + 2] * 0.15; }
    const dark = l < (s / 25) * 0.88 - 2;
    const p = J.dry * (cls === 1 ? 2.2 : cls === 3 ? 1.5 : 1) * (dark ? 1 : cls === 4 ? 0 : cls === 1 || cls === 3 ? 0.35 : 0.25);
    return (r0 * 9973.13) % 1 < p ? 'savana' : null;
  }
  get loading() { return this.schedE.pending + this.schedI.pending; }
}
