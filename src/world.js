import { openRings, riverLevels, riverSurface, riverHeight, clipWater, carveStrip } from './waterGeometry.js';
// Mundo vetorial (OpenStreetMap via OpenFreeMap): casas e prédios 3D com janelas, lagos e rios com água de verdade,
// e nomes de bairros, cidades, picos e lagos flutuando sobre o cenário.
import { alignJunctions, walkIntervals, roadProfile, sampleRoad, limitExpansion, crossSection, transitions, pavement, sidewalkHeight, hasWalk, isBridge, fitOverpasses } from './roads.js';
import { halfWidth, banks } from './waterways.js';
import { halfWidths, porte, RegisteredWidths, toCell } from './riverWidth.js';
import * as THREE from 'three';
import { ATMO_GLSL } from './atmosphere.js';
import { decodeMVT, toPolygons } from './mvt.js';
import { fetchBytes } from './net.js';
import { GBA, gbaPiso, gbaQuer } from './gba.js';
import { PMTiles, FetchSource } from './vendor/pmtiles.js';
import { makeMaterials, propGeometries, lin } from './scenery.js';
import { tileSize, tileMinX, tileMaxY, MERC_MAX, RE, mulberry, clamp, mxToLon, myToLat, wrapLon } from './geo.js';
import { climateAt } from './climate.js';

const s2l = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const DZ = 14;
const SW = 1.6, RC = 16; // largura da calçada (m); célula da grade de ruas (m)
const DOORS = [[0.36, 0.22, 0.13], [0.2, 0.3, 0.24], [0.16, 0.22, 0.36], [0.55, 0.52, 0.48], [0.42, 0.12, 0.1]].map((c) => c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)));
const CG = 5; // cada tile de detalhe é dividido em CG×CG quarteirões de prédios
const OV_CATALOG = 'https://stac.overturemaps.org/catalog.json';
const OV_KEYS = ['height', 'num_floors', 'min_height', 'is_underground', 'has_parts', 'roof_color', 'facade_color', 'class', '@geometry_source'];
const hex2lin = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); if (!m) return null; const n = parseInt(m[1], 16); return [s2l((n >> 16) / 255), s2l(((n >> 8) & 255) / 255), s2l((n & 255) / 255)]; };
const inRing = (r, x, z) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
// Overture: prédio com partes (has_parts) é desenhado só pelas partes. No Pentágono as únicas partes no mapa são as
// cumeeiras (23–25 m): o corpo do prédio sumia e sobravam lajes finas voando, com árvores da foto no lugar dos telhados.
// Para cada contorno com partes: se nenhuma parte dentro dele chega ao chão, devolve a base da parte mais baixa (o contorno
// entra do chão até ali). Contorno sem parte dentro (nesta célula) ou com parte no chão: fica como antes (só as partes).
// Quarteirão com prédio que passa da borda dele (o Pentágono tem 470 m; o quarteirão, ~380 m): a caixa de todos os
// contornos (coordenadas da célula), ou null se tudo cabe no quadrado do quarteirão. A malha é montada pela distância até
// essa caixa: de longe apareciam só as cumeeiras dos quarteirões vizinhos, sem o corpo do prédio.
export function chunkReach(ch, half) {
  let x0 = ch.cx - half, x1 = ch.cx + half, z0 = ch.cz - half, z1 = ch.cz + half;
  for (const r of ch.recs) for (const p of r.rings[0]) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < z0) z0 = p[1]; if (p[1] > z1) z1 = p[1]; }
  return x0 < ch.cx - half || x1 > ch.cx + half || z0 < ch.cz - half || z1 > ch.cz + half ? [x0, z0, x1, z1] : null;
}
// distância da origem (câmera) até a caixa [x0, z0, x1, z1] deslocada por (ox, oz) e escalada por s
export const boxDist = (b, ox, oz, s) => Math.hypot(Math.max(ox + b[0] * s, 0, -(ox + b[2] * s)), Math.max(oz + b[1] * s, 0, -(oz + b[3] * s)));
export function partFloors(B, P) {
  const res = new Map(); if (!B || !P) return res;
  const pts = [];
  for (const ft of P.features) {
    if (ft.props.is_underground) continue;
    for (const poly of toPolygons(ft.geom)) {
      let x = 0, z = 0; for (const q of poly.outer) { x += q[0]; z += q[1]; }
      pts.push(x / poly.outer.length / P.extent, z / poly.outer.length / P.extent, +ft.props.min_height || 0);
    }
  }
  if (!pts.length) return res;
  for (const ft of B.features) {
    if (!ft.props.has_parts || ft.props.is_underground) continue;
    let low = Infinity;
    for (const poly of toPolygons(ft.geom)) {
      const R = poly.outer.map((q) => [q[0] / B.extent, q[1] / B.extent]), H = poly.holes.map((h) => h.map((q) => [q[0] / B.extent, q[1] / B.extent]));
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const q of R) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < z0) z0 = q[1]; if (q[1] > z1) z1 = q[1]; }
      for (let i = 0; i < pts.length; i += 3) {
        const x = pts[i], z = pts[i + 1];
        if (x < x0 || x > x1 || z < z0 || z > z1 || !inRing(R, x, z) || H.some((h) => inRing(h, x, z))) continue;
        if (pts[i + 2] < low) low = pts[i + 2];
      }
    }
    if (low !== Infinity && low > 1) res.set(ft, low);
  }
  return res;
}
const TILEJSON = 'https://tiles.openfreemap.org/planet';
// Etapa 2 — cores estilizadas, poucas e fixas (as mais comuns em fachadas e telhados):
// casas em 5 cores suaves; telhado de cerâmica (terracota) ou cinza; prédios cinza, os altos em parte de vidro.
const hexl = (h) => [s2l(((h >> 16) & 255) / 255), s2l(((h >> 8) & 255) / 255), s2l((h & 255) / 255)];
const pickW = (list, x) => { let t = 0; for (const [w, c] of list) { t += w; if (x < t) return c; } return list[list.length - 1][1]; };
const HOUSE = [[0.3, 0xece7dc], [0.25, 0xdfc9a2], [0.18, 0xebd18c], [0.14, 0xd9a283], [0.13, 0xbfcca5]].map(([w, c]) => [w, hexl(c)]); // off-white, bege-areia, amarelo-claro, terracota suave, verde-sálvia
const ROOF_CER = [0xa05a42, 0x8e5240, 0xad6a50].map(hexl), ROOF_GRAY = [0x6a6d71, 0x55585d].map(hexl), ROOF_FLAT = [0x8c8d8f, 0x77797c, 0x9a9894].map(hexl);
const GRAYS = [0xc9c7c1, 0xb8b6b0, 0xd3cfc6, 0xa5a39e].map(hexl);   // prédios: cinza claro, médio, quente, escuro (puxados para o quente: a sombra já é azulada)
const GLASS = [0xa8bccb, 0x9db3c3, 0xb3c3cd].map(hexl);              // vidro azulado
const RANGE = { landmark: 45e3, continent: 0, country: 0, state: 0, city: 260e3, town: 70e3, village: 22e3, suburb: 9e3, quarter: 7e3, neighbourhood: 4500, hamlet: 4500, isolated_dwelling: 1500, peak: 30e3, lake: 6000 };
const WEIGHT = { landmark: 6, city: 7, town: 4.5, peak: 3.2, village: 3, suburb: 2.6, quarter: 2.3, lake: 1.4, neighbourhood: 2, hamlet: 1.8, isolated_dwelling: 1 };

const WATER_VERT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${ATMO_GLSL}
varying vec3 vRel; varying vec2 vP; varying vec3 vAerial; varying vec3 vT;
attribute float aBank; varying float vBank;
uniform float uCamAltW;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vRel = wp.xyz - vec3(0.0, uCamAltW, 0.0);
  vP = position.xz; vBank = aBank;
  // névoa da distância (chuva, neblina, fim de tarde) igual à do chão em volta: sem ela o lago ficava um buraco escuro
  float L = max(length(vRel), 0.01); vec3 T;
  vAerial = aerial(uCamAltW, wp.y, L, dot(vRel / L, uSunDir), uSunDir.y, T); vT = T;
  gl_Position = projectionMatrix * viewMatrix * wp;
  #include <logdepthbuf_vertex>
}`;
const WATER_FRAG = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${ATMO_GLSL}
varying float vBank;
uniform float uTime; uniform vec3 uMoon; uniform float uFrozen; uniform float uWindS; uniform vec3 uFreshCol;
varying vec3 vRel; varying vec2 vP; varying vec3 vAerial; varying vec3 vT;
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
void main(){
  #include <logdepthbuf_fragment>
  float L = length(vRel);
  vec3 V = -vRel / L;
  float wk = 0.5 + clamp(uWindS / 8.0, 0.0, 2.2); // rio e lago encrespam com o vento
  vec2 q = vP*0.18 + vec2(uTime*0.35, uTime*0.22)*(0.8 + uWindS / 15.0);
  float amp = (0.1 * (1.0 - smoothstep(300.0, 2500.0, L)) * (1.0 - uFrozen) + 0.015) * wk;
  vec3 n = normalize(vec3((vn(q) - 0.5)*amp + (vn(q*3.1 + 7.0) - 0.5)*amp*0.6, 1.0, (vn(q + 31.7) - 0.5)*amp + (vn(q*3.1 + 19.0) - 0.5)*amp*0.6));
  float fres = 0.03 + 0.97*pow(1.0 - max(dot(V, n), 0.0), 5.0);
  vec3 ts = sunTransmit(uCamAlt, uSunDir.y) * (1.0 - 0.78*uOvercast);
  vec3 deep = mix(uFreshCol, vec3(0.55, 0.6, 0.66), uFrozen) * (ts*SUNK*(0.3 + 0.7*max(uSunDir.y, 0.0)) + uAmbient + uMoon);
  vec3 skyc = uAmbient*1.5 + ts*0.15 + uMoon;
  vec3 R = reflect(-V, n);
  float sd = max(dot(R, uSunDir), 0.0);
  vec3 col = mix(deep, skyc, fres*(1.0 - 0.7*uFrozen)) + ts*SUNK*(pow(sd, 400.0)*40.0 + pow(sd, 30.0)*0.35)*(1.0 - uOvercast)*(1.0 - 0.8*uFrozen);
  col = col * vT + vAerial + uMoon * 0.7 * (vec3(1.0) - vT);
  // A cor regional do leito vem da camada de terreno logo abaixo.
  float feather = clamp(fwidth(vBank), 0.055, 0.36);
  float coverage = 1.0 - smoothstep(1.0 - feather, 1.0, abs(vBank));
  gl_FragColor = vec4(col, mix(mix(0.44, 0.88, fres), 0.96, uFrozen) * coverage);
}`;

// ---- cobertura do solo do OpenStreetMap numa grade LCN×LCN por célula ----
const LCN = 256;
function lcClass(cl, sub) {
  if (cl === 'wood') return 1;                                                   // mata, bosque, floresta
  if (cl === 'wetland') return sub === 'mangrove' || sub === 'swamp' ? 1 : 4;     // mangue e brejo com mata; banhado aberto
  if (cl === 'grass') return sub === 'scrub' || sub === 'heath' ? 3 : (sub === 'meadow' || sub === 'grassland' || sub === 'flowerbed' || sub === 'fell' || sub === 'tundra') ? 4 : 2;
  if (cl === 'farmland') return sub === 'orchard' || sub === 'plant_nursery' ? 2 : 4; // pomar e viveiro: só onde há copa
  if (cl === 'sand' || cl === 'rock' || cl === 'ice') return 4;
  return 0;
}
// preenche os anéis do polígono (regra par-ímpar: buracos ficam vazios), coordenadas do tile × s
function fillRings(g, N, rings, s, v) {
  const E = []; let y0 = Infinity, y1 = -Infinity;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const ay = r[j][1] * s, by = r[i][1] * s; if (ay === by) continue;
    E.push(r[j][0] * s, ay, r[i][0] * s, by); y0 = Math.min(y0, ay, by); y1 = Math.max(y1, ay, by);
  }
  const xs = [];
  for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(N - 1, Math.ceil(y1)); y++) {
    const yc = y + 0.5; xs.length = 0;
    for (let e = 0; e < E.length; e += 4) { const ay = E[e + 1], by = E[e + 3]; if ((ay > yc) !== (by > yc)) xs.push(E[e] + ((yc - ay) / (by - ay)) * (E[e + 2] - E[e])); }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) { const xa = Math.max(0, Math.ceil(xs[k] - 0.5)), xb = Math.min(N - 1, Math.floor(xs[k + 1] - 0.5)); for (let x = xa; x <= xb; x++) g[y * N + x] = v; }
  }
}
function landcoverGrid(LC, LU) {
  const g = new Uint8Array(LCN * LCN), polys = [];
  for (const L of [LC, LU]) if (L) for (const ft of L.features) {
    if (ft.type !== 3) continue;
    const v = L === LU ? (ft.props.class === 'cemetery' ? 2 : 0) : lcClass(ft.props.class, ft.props.subclass);
    if (v) polys.push([v, ft.geom, LCN / L.extent]);
  }
  const ORDER = { 2: 0, 3: 1, 1: 2, 4: 3 }; // parque < arbustos < mata < aberto (clareira dentro da mata fica aberta)
  polys.sort((a, b) => ORDER[a[0]] - ORDER[b[0]]);
  for (const [v, rings, s] of polys) fillRings(g, LCN, rings, s, v);
  return g;
}

export class World {
  constructor(scene, frame, terrain, G, camera) {
    this.scene = scene; this.frame = frame; this.terrain = terrain; this.G = G; this.camera = camera;
    this.wideRoads=typeof location!=='undefined' && new URLSearchParams(location.search).get('vias')==='amplas';
    this.cells = new Map(); this.inflight = 0; this.inflightO = 0; this.template = null; this.failed = false; this.on = true; this.labelsOn = true;
    this.radius = 1; this.snowRoof = false; this.night = { value: 0 }; this.pm = null; this.bDist = 900; this.pDist = 300;
    this.gba = new GBA(); this.gbaBusy = false; this.gbaStats = { celulas: 0, predios: 0 }; // alturas por satélite (gba.js)
    this.group = new THREE.Group(); scene.add(this.group);
    this.time = { value: 0 };
    this.props = propGeometries();
    this.setQuality('media');
    this.exclude = []; this.sites = []; this.extraLabels = [];
    this.wMat = new THREE.ShaderMaterial({ vertexShader: WATER_VERT, fragmentShader: WATER_FRAG, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide,
      uniforms: { ...G, uCamAltW: G.uCamAlt, uFrozen: G.uFrozen || { value: 0 } } });
    // rótulos em DOM
    this.labelEl = document.getElementById('labels');
    this.pool = [];
    for (let i = 0; i < 16; i++) { const d = document.createElement('div'); d.className = 'wl'; d.style.display = 'none'; this.labelEl?.appendChild(d); this.pool.push({ el: d, lab: null }); }
    this.active = []; this.tick = 0; this.v = new THREE.Vector3();
    this.regW = new RegisteredWidths(); this.riverSrc = { contorno: 0, registrada: 0, estimada: 0 };
    this.init();
  }
  // materiais por qualidade: troca nos objetos já criados sem reconstruir a geometria
  setQuality(q) {
    this.quality = q;
    const old = this.mats;
    this.mats = makeMaterials(q, { night: this.night, time: this.time });
    this.shadows = q !== 'baixa';
    this.group.traverse((o) => { if (o.isMesh && o.userData.mat) { o.material = this.mats[o.userData.mat]; o.castShadow = this.shadows && o.userData.cast; o.receiveShadow = this.shadows; } });
    if (old) for (const m of Object.values(old)) m.dispose();
  }
  mesh(geo, mat, cast) { const m = new THREE.Mesh(geo, this.mats[mat]); m.userData.mat = mat; m.userData.cast = !!cast; m.castShadow = this.shadows && !!cast; m.receiveShadow = this.shadows; return m; }
  async init() {
    // prédios do mundo inteiro (OSM + contornos detectados por satélite): Overture Maps, release mais recente
    this.pmReady = (async () => {
      try {
        const cat = await (await fetch(OV_CATALOG)).json();
        let url = null;
        try { const bc = await (await fetch(`https://stac.overturemaps.org/${cat.latest}/buildings/catalog.json`)).json(); url = bc.links.find((l) => l.rel === 'pmtiles')?.href; } catch (e) { /* tenta o padrão */ }
        url = url || `https://tiles.overturemaps.org/${cat.latest}/buildings.pmtiles`;
        const pm = new PMTiles(new FetchSource(url));
        await pm.getHeader();
        this.pm = pm;
      } catch (e) { this.pm = null; }
      return this.pm;
    })();
    try {
      const r = await fetch(TILEJSON); if (!r.ok) throw 0;
      const j = await r.json();
      this.template = j.tiles[0];
    } catch (e) { this.failed = true; }
  }
  clear() { for (const c of this.cells.values()) this.disposeCell(c); this.cells.clear(); }
  disposeCell(c) { c.dead = true; this.terrain?.unflatten?.(c.key); for (const m of c.meshes || []) { this.group.remove(m); if (!m.isInstancedMesh) m.geometry.dispose(); else m.dispose(); } for (const g of c.pgroups || []) this.physics?.removeGroup(g); if (c.chunks) for (const ch of c.chunks) { this.physics?.removeGroup(ch.pg); if (ch.tset) this.trees?.removeSet(ch.tset); } c.meshes = []; c.pgroups = []; c.labels = []; c.chunks = null; c.waterPolys = null; c.waterPositions=null; c.channels=null; c.wsegs=null; c.segs = null; c.roadGrid = null; }
  wantCell(z, x, y, detail, kind) {
    const n = 2 ** z; if (y < 0 || y >= n) return null;
    const key = z + '/' + x + '/' + y;
    let c = this.cells.get(key);
    if (!c) {
      // os tiles só de mar têm fila própria: antes esperavam atrás dos de detalhe e o mar ficava escuro/torto por muito tempo
      if (kind === 'ocean' ? this.inflightO >= 2 : this.inflight >= 3) return null;
      c = { z, x, y, key, detail, kind, state: 'loading', meshes: [], labels: [], amx: tileMinX(z, x), amy: tileMaxY(z, y) };
      this.cells.set(key, c); this.load(c);
    }
    c.used = this.tick;
    return c;
  }
  async load(c) {
    const O = c.kind === 'ocean';
    if (O) this.inflightO++; else this.inflight++;
    try {
      const n = 2 ** c.z, wx = ((c.x % n) + n) % n;
      // com vigia (net.js): conexão travada do celular não prende mais uma das 3 vagas para sempre
      let buf;
      try { buf = (await fetchBytes(this.template.replace('{z}', c.z).replace('{x}', wx).replace('{y}', c.y), 15000)).bytes; }
      catch (er) { if (er.permanent && /404/.test(er.message)) { c.state = 'built'; return; } throw er; }
      if (!buf.length) { c.state = 'built'; return; } // 204: tile vazio
      if (c.kind === 'ocean') { c.layers = decodeMVT(buf, ['water']); this.oceanOf(c); c.layers = null; c.state = 'built'; return; }
      // porte dos rios: os que já aparecem no zoom 6 (rios principais), no 8 e no 9 (rios médios) — ver riverWidth.js
      const riverNames = (L) => new Set((L?.features || []).filter((f) => f.props.class === 'river' && f.props.name).map((f) => f.props.name));
      if (c.kind === 'rios') { c.rivers = riverNames(decodeMVT(buf, ['waterway']).waterway); c.state = 'built'; return; }
      c.layers = decodeMVT(buf, c.detail ? ['water', 'waterway', 'transportation', 'place', 'mountain_peak', 'water_name', 'landcover', 'landuse'] : ['place', 'mountain_peak', 'water_name', ...(c.z === 9 ? ['water', 'waterway'] : [])]);
      if (c.z === 9) { c.coastal = !!c.layers.water?.features.some((f) => f.props.class === 'ocean'); c.rivers = riverNames(c.layers.waterway); }
      this.oceanOf(c); // o mar entra no relevo já, sem esperar os prédios
      if (c.detail) {
        let ov = null;
        const pm = await Promise.race([this.pmReady, new Promise((res) => setTimeout(() => res(null), 7000))]);
        if (pm) try { const t = await Promise.race([pm.getZxy(c.z, wx, c.y), new Promise((res) => setTimeout(() => res(null), 20000))]); if (t && t.data) ov = decodeMVT(new Uint8Array(t.data), ['building', 'building_part'], OV_KEYS); } catch (e) { ov = null; }
        if (ov) c.layers.ov = ov;
        else { const b = decodeMVT(buf, ['building']).building; if (b) c.layers.building = b; }
      }
      this.readLabels(c);
      c.state = c.detail ? 'data' : 'built';
      if (!c.detail) c.layers = null;
    } catch (e) { c.state = 'fail'; c.retry = performance.now() + 8000; }
    finally { if (O) this.inflightO--; else this.inflight--; }
  }
  // meia-largura em cada vértice dos rios, canais e córregos em linha (ft.hwl) e a maior delas (ft.hwMax)
  riverWidths(c, sizeL, small, mid, big) {
    const WW = c.layers.waterway; if (!WW) return;
    const s = sizeL / WW.extent, polys = [], W = c.layers.water;
    if (W) {
      const sw = sizeL / W.extent;
      for (const ft of W.features) for (const p of toPolygons(ft.geom)) {
        const rings = [p.outer, ...p.holes].map((r) => r.map((q) => [q[0] * sw, q[1] * sw]));
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
        for (const q of rings[0]) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < z0) z0 = q[1]; if (q[1] > z1) z1 = q[1]; }
        polys.push({ rings, x0, x1, z0, z1 });
      }
    }
    const inside = (x, z) => polys.some((p) => x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1 && inRing(p.rings[0], x, z) && !p.rings.slice(1).some((h) => inRing(h, x, z)));
    const nW = 2 ** c.z, reg = toCell(this.regW.ways(c.z, ((c.x % nW) + nW) % nW, c.y), c.amx, c.amy, c.k || this.frame.k, sizeL);
    for (const ft of WW.features) {
      const lines = ft.geom.map((l) => l.map((q) => [q[0] * s, q[1] * s]));
      const { hw, src } = halfWidths(lines, ft.props, { rank: porte(ft.props.name, big, mid, small), reg, inside });
      ft.hwl = hw; ft.hwMax = 0;
      for (const a of hw) for (const v of a) if (v > ft.hwMax) ft.hwMax = v;
      for (const k in src) this.riverSrc[k] += src[k];
    }
  }
  coastal(mx, my) {
    const ts = tileSize(9), cx = Math.floor((mx + MERC_MAX) / ts), cy = Math.floor((MERC_MAX - my) / ts);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (this.cells.get(9 + '/' + (cx + i) + '/' + (cy + j))?.coastal) return true;
    return false;
  }
  // onde é oceano neste tile: o relevo usa para aplainar o mar que o mapa de altitude marca como terra (terrain.addOcean)
  // Fontes: zoom 14 (detalhe, perto) e zoom 12 (só água, até ~3 km). O zoom 9 não serve: nele as ilhas pequenas somem
  // (a Ilha da Liberdade vira mar) — só diz se a região tem mar, para saber se vale baixar o zoom 12.
  oceanOf(c) {
    const W = c.layers && c.layers.water;
    if (!this.terrain?.addOcean || (!c.detail && c.kind !== 'ocean')) return;
    const polys = [], beaches = [], LC = c.layers.landcover;
    if (W) for (const ft of W.features) if (ft.props.class === 'ocean') for (const p of toPolygons(ft.geom)) polys.push([p.outer, ...p.holes]);
    // areia de praia: o relevo também costuma estar errado nela (ver terrain.oceanFix)
    if (LC && (!W || LC.extent === W.extent)) for (const ft of LC.features) if (ft.props.subclass === 'beach') for (const p of toPolygons(ft.geom)) beaches.push([p.outer, ...p.holes]);
    const n = 2 ** c.z;
    this.terrain.addOcean(c.z, ((c.x % n) + n) % n, c.y, W ? W.extent : LC ? LC.extent : 4096, polys, beaches);
  }
  readLabels(c) {
    const ts = tileSize(c.z);
    const add = (L, kind) => {
      if (!L) return;
      for (const f of L.features) {
        const p = f.props, g = f.geom[0]; if (!g || !p.name) continue;
        let cls = kind || p.class;
        if (kind === 'peak' && p.class !== 'peak' && p.class !== 'volcano') continue;
        if (!(RANGE[cls] > 0)) continue;
        if (!c.detail && !(cls === 'city' || cls === 'town' || cls === 'peak' || (cls === 'village' && c.z >= 9))) continue;
        if (c.detail && (cls === 'city' || cls === 'town')) continue; // vêm dos tiles de visão geral
        if (c.z < 8 && cls !== 'city') continue;
        const pt = g[Math.floor(g.length / 2)];
        if (pt[0] < 0 || pt[1] < 0 || pt[0] >= L.extent || pt[1] >= L.extent) continue;
        const name = p['name:pt'] || p['name:latin'] || p.name;
        c.labels.push({ name: kind === 'peak' && p.ele ? `${name} · ${Math.round(p.ele)} m` : name, cls, ele: kind === 'peak' ? +p.ele || 0 : null, rank: p.rank || 9,
          mx: c.amx + (pt[0] / L.extent) * ts, my: c.amy - (pt[1] / L.extent) * ts, range: RANGE[cls] * (cls === 'peak' && p.rank <= 1 ? 2.5 : 1) * (cls === 'city' && c.z < 8 ? 12 : 1) });
      }
    };
    add(c.layers.place); add(c.layers.mountain_peak, 'peak'); add(c.layers.water_name, 'lake');
  }
  build(c) {
    const f = this.frame, T = this.terrain, k = f.k;
    const ts = tileSize(c.z), sizeL = ts * k;
    const ax = f.mercToLocalX(c.amx), az = f.mercToLocalZ(c.amy);
    // ruas, calçadas e casas são assentadas no relevo: só constrói com o relevo definitivo (zoom 13) carregado,
    // senão ficariam enterradas ou flutuando quando o relevo detalhado chegasse
    const probe = T.heightAt(ax + sizeL * 0.5, az + sizeL * 0.5);
    if (!probe.ok || probe.z < 13) { T.needElev(ax + sizeL * 0.5, az + sizeL * 0.5); return false; }
    // as ruas da beira do tile passam um pouco para o vizinho: o relevo detalhado de lá também tem que ter chegado,
    // senão esse pedaço de rua pega a altura grosseira (até ~20 m errada nos morros) e fica de pé como um paredão.
    // Se demorar demais (servidor fora), monta assim mesmo
    let elevOk = true;
    if (T.elevReady) {
      const mg = sizeL * 0.06;
      for (const [px, pz] of [[-mg, -mg], [sizeL + mg, -mg], [-mg, sizeL + mg], [sizeL + mg, sizeL + mg]]) if (!T.elevReady(ax + px, az + pz)) elevOk = false;
      const now = performance.now();
      if (!elevOk && now - (c.elevT ||= now) < 20000) return false;
    }
    // largura dos rios em linha: porte (zooms 9, 8 e 6 do mapa) e larguras registradas no OSM; no máximo 10 s de espera
    const nW = 2 ** c.z, cxw = ((c.x % nW) + nW) % nW;
    const c9 = this.wantCell(9, cxw >> (c.z - 9), c.y >> (c.z - 9), false), c6 = this.wantCell(6, cxw >> (c.z - 6), c.y >> (c.z - 6), false, 'rios');
    const c8 = this.wantCell(8, cxw >> (c.z - 8), c.y >> (c.z - 8), false, 'rios');
    const regSt = c.layers.waterway ? this.regW.want(c.z, cxw, c.y) : 'ok';
    const rdy = (q) => q && (q.state === 'built' || q.state === 'fail');
    if ((!rdy(c9) || !rdy(c8) || !rdy(c6) || regSt === 'loading') && performance.now() - (c.rivT ||= performance.now()) < 10000) return false;
    this.riverWidths(c, sizeL, c9?.rivers, c8?.rivers, c6?.rivers);
    // Só os pontos de detalhe, depois de chegar o DEM definitivo.
    for (const l of c.labels || []) if (l.cls === 'peak' && l.ele) T.addPeak(l.mx, l.my, l.ele);
    c.k = k;
    const H = (x, z) => T.heightAt(ax + x, az + z).h;
    const rnd = mulberry(c.x * 31 + c.y * 17);
    // ---- prédios: só registra os contornos por quarteirão; a malha 3D é criada quando o jogador chega perto ----
    c.chunks = [];
    for (let i = 0; i < CG * CG; i++) c.chunks.push({ recs: [], mesh: null, fp: null, cx: ((i % CG) + 0.5) * sizeL / CG, cz: (Math.floor(i / CG) + 0.5) * sizeL / CG });
    // Os vetores podem incluir a fachada de um edifício cujo centro
    // pertence ao vizinho. Só o bloco dono constrói a malha e o colisor.
    const border = { recs: [] };
    const floors = c.layers.ov ? partFloors(c.layers.ov.building, c.layers.ov.building_part) : null;
    const addB = (L, ov) => {
      if (!L) return;
      const s = sizeL / L.extent;
      for (const ft of L.features) {
        const pr = ft.props;
        // contorno com partes: só o corpo abaixo das partes, quando nenhuma delas chega ao chão (partFloors)
        const low = ov && pr.has_parts && L.name === 'building' ? floors.get(ft) || 0 : 0;
        if (pr.hide_3d || pr.is_underground || (ov && pr.has_parts && L.name === 'building' && !low)) continue;
        let h = ov ? +pr.height || (pr.num_floors > 0 ? pr.num_floors * 3.1 + 1 : 0) : +pr.render_height || 0;
        const minH = ov ? +pr.min_height || 0 : +pr.render_min_height || 0;
        if (low) { h = Math.min(h || low, low); if (minH >= h) continue; }
        for (const poly of toPolygons(ft.geom)) {
          const rings = [poly.outer, ...poly.holes].map((r) => r.map((p) => [p[0] * s, p[1] * s]));
          const outer = rings[0];
          const area = poly.area * s * s;
          if (outer.length < 3 || area < 7) continue;
          let cx = 0, cz = 0;
          for (const p of outer) { cx += p[0]; cz += p[1]; }
          cx /= outer.length; cz /= outer.length;
          const bmx = c.amx + cx / k, bmy = c.amy - cz / k;
          if (this.exclude.some((e) => Math.hypot((bmx - e.mx) * k, (bmy - e.my) * k) < e.r && (!e.fn || e.fn(bmx, bmy, Math.sqrt(area) * 0.6)))) continue; // no muro: qualquer parte da casa encostando
          // área especial de monumento: some (ilha, alto do morro) ou vira bloco de pedra (sítio arqueológico)
          const site = this.siteAt(bmx, bmy, k);
          if (site && (site.mode === 'limpa' || (ov && pr['@geometry_source'] && pr['@geometry_source'] !== 'OpenStreetMap'))) continue;
          const det = !!(ov && pr['@geometry_source'] && pr['@geometry_source'] !== 'OpenStreetMap');
          if (cx < 0 || cz < 0 || cx >= sizeL || cz >= sizeL) {
            if (minH<=1) border.recs.push({rings,area,minH,cx,cz,det});
            continue;
          }
          c.chunks[Math.min(CG - 1, Math.floor(cx / sizeL * CG)) + CG * Math.min(CG - 1, Math.floor(cz / sizeL * CG))].recs.push({ rings, area, h, minH, cx, cz, fc: hex2lin(pr.facade_color), rc: hex2lin(pr.roof_color), stone: site || null, det }); // det: contorno detectado por satélite
        }
      }
    };
    if (c.layers.ov) { addB(c.layers.ov.building, true); addB(c.layers.ov.building_part, true); } else addB(c.layers.building, false);
    for (const ch of c.chunks) ch.bb = chunkReach(ch, sizeL / CG / 2);
    const surroundings=border.recs.length ? [...c.chunks,border] : c.chunks;
    const buildRecGrid = () => { c.recGrid = new Map();
    for (const ch of surroundings) for (const r of ch.recs) {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const p of r.rings[0]) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < z0) z0 = p[1]; if (p[1] > z1) z1 = p[1]; }
      for (let gz = Math.floor((z0 - 1.5) / 32); gz <= Math.floor((z1 + 1.5) / 32); gz++) for (let gx = Math.floor((x0 - 1.5) / 32); gx <= Math.floor((x1 + 1.5) / 32); gx++) { const key = gx * 4096 + gz; let a = c.recGrid.get(key); if (!a) c.recGrid.set(key, (a = [])); a.push(r); }
    } };
    buildRecGrid();
    // Compartilhar uma medida entre corte no DEM, desenho e piso físico.
    const profiles=new Map();
    for(const ft of c.layers.transportation?.features||[]) {
      if(ft.type!==2) continue;
      const profile=roadProfile(ft.props,this.wideRoads);
      if(!profile) continue;
      const scale=sizeL/c.layers.transportation.extent;
      profile.samples=ft.geom.map(line=>sampleRoad(profile,line,scale,c.recGrid,SW));
      profiles.set(ft,profile);
    }
    limitExpansion(profiles,c.layers,sizeL,SW);
    // relevo de radar nas cidades: aplaina o morrinho de cada prédio antes de assentar ruas e casas, e corta a ladeira forte
    // na beira das ruas (terrain.flatten).
    // Máscara = pixels do tile de altitude de detalhe com prédio a até 2 pixels; só em célula com casas de verdade e longe
    // dos monumentos (o relevo deles foi acertado à mão)
    if (T.flatten && c.detail && c.z >= 13) {
      const n = 2 ** c.z, dz = c.z - 13, cxw = ((c.x % n) + n) % n, span = 256 >> dz, pm = sizeL / span, M = new Uint8Array(span * span);
      let nb = 0;
      for (const ch of c.chunks) for (const r of ch.recs) {
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
        for (const p of r.rings[0]) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < z0) z0 = p[1]; if (p[1] > z1) z1 = p[1]; }
        const i0 = Math.max(0, Math.floor(x0 / pm) - 2), i1 = Math.min(span - 1, Math.floor(x1 / pm) + 2), j0 = Math.max(0, Math.floor(z0 / pm) - 2), j1 = Math.min(span - 1, Math.floor(z1 / pm) + 2);
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) M[j * span + i] = 1;
        nb++;
      }
      const zones = [];
      for (const e of this.exclude) {
        // prédios: nada a até r + 150 m; ruas: nenhum corte a até r + 300 m (o morro em volta do Cristo fica como estava)
        const lx = (e.mx - c.amx) * k, lz = (c.amy - e.my) * k, rr = (e.r || 0) + 150, rz = rr + 150;
        if (lx < -rz || lz < -rz || lx > sizeL + rz || lz > sizeL + rz) continue;
        zones.push([lx, lz, rz]);
        for (let j = Math.max(0, Math.floor((lz - rr) / pm)); j <= Math.min(span - 1, Math.floor((lz + rr) / pm)); j++)
          for (let i = Math.max(0, Math.floor((lx - rr) / pm)); i <= Math.min(span - 1, Math.floor((lx + rr) / pm)); i++)
            if (Math.hypot((i + 0.5) * pm - lx, (j + 0.5) * pm - lz) < rr) M[j * span + i] = 0;
      }
      // ruas (sem ponte, túnel e trilho; fora da área dos monumentos): um ponto a cada ~0,45 pixel, para o corte na ladeira;
      // também as da beira das células vizinhas (até mg m para fora), que cortam o chão desta célula perto da divisa
      const ox0 = (cxw & ((1 << dz) - 1)) * span, oy0 = (c.y & ((1 << dz) - 1)) * span, RS = [], TRf = c.layers.transportation;
      if (TRf) {
        const mg = 16 + 1.25 * pm, sp = Math.max(6, pm * 0.45);
        for (const ft of TRf.features) {
          const profile=profiles.get(ft);
          if(!profile||profile.source==='rail'||profile.source==='pier'||ft.props.brunnel||isBridge(ft.props)) continue;
          const hw=profile.width/2;
          for (const {pts,widths} of profile.samples) for (let i=1;i<pts.length;i++) {
            const [ax,az]=pts[i-1],[bx,bz]=pts[i],nn=Math.max(1,Math.ceil(Math.hypot(bx-ax,bz-az)/sp));
            for(let q=i===1?0:1;q<=nn;q++) {
              const x=ax+(bx-ax)*q/nn,z=az+(bz-az)*q/nn;
              const half=widths?widths[i-1]+(widths[i]-widths[i-1])*q/nn:hw;
              if (x < -mg || z < -mg || x >= sizeL + mg || z >= sizeL + mg || zones.some((w) => Math.hypot(x - w[0], z - w[1]) < w[2])) continue;
              RS.push(ox0 + x / pm - 0.5, oy0 + z / pm - 0.5, half + SW);
            }
          }
        }
      }
      if (nb >= 40 || RS.length) T.flatten(c.key, cxw >> dz, c.y >> dz, ox0, oy0, span, nb >= 40 ? M : null, RS.length ? Float32Array.from(RS) : null, pm);
      // rios e córregos em linha: o detalhe fino do relevo (lidar) sai do leito e da beira, senão o chão aparece em
      // retalhos por baixo da faixa de água (tem de vir antes de calcular a altura da água, logo abaixo)
      if (T.fineHoles) {
        const WWf = c.layers.waterway, WS = [];
        if (WWf) {
          const s = sizeL / WWf.extent, out = pm * 2;
          for (const ft of WWf.features) {
            if (ft.props.brunnel === 'tunnel' || ft.props.intermittent === 1) continue;
            const hw = ft.hwMax ?? halfWidth(ft.props); if (!hw) continue;
            for (const line of ft.geom) for (let i = 1; i < line.length; i++) {
              const ax = line[i - 1][0] * s, az = line[i - 1][1] * s, bx = line[i][0] * s, bz = line[i][1] * s;
              const np = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / (pm * 0.5)));
              for (let q = 0; q <= np; q++) {
                const x = ax + (bx - ax) * q / np, z = az + (bz - az) * q / np;
                if (x < -out || z < -out || x > sizeL + out || z > sizeL + out) continue;
                WS.push(ox0 + x / pm - 0.5, oy0 + z / pm - 0.5, hw + 8);
              }
            }
          }
        }
        T.fineHoles(c.key, cxw >> dz, c.y >> dz, WS.length ? Float32Array.from(WS) : null, pm);
      }
    }
    // ---- cobertura do solo (mata, parque, lavoura…) numa grade de ~8 m: diz onde as árvores podem nascer ----
    c.lc = landcoverGrid(c.layers.landcover, c.layers.landuse);
    // ---- água: lagos, rios, canais ----
    const wpos = [];
    const W = c.layers.water;
    // a altura da água deste tile é calculada uma vez só e guardada com o relevo (terrain.addWater): o fundo do lago
    // desce para baixo dela, e recalcular depois em cima do fundo rebaixado afundaria o lago a cada volta ao lugar
    const wkey = c.z + '/' + c.x + '/' + c.y, wold = T.waterOf?.(wkey), wlv = [], wys = [];
    const reuse = !!(wold && (wold.good || !elevOk));
    if (W) {
      const s = sizeL / W.extent;
      // lagoa "intermitente" no mapa (seca em parte do ano): em clima úmido quase sempre tem água e, ignorada,
      // virava chão pintado com a foto da água, preta e sem reflexo (lagoas junto ao aeroporto de Porto Alegre).
      // Em clima árido (salinas, lagos de deserto) continua de fora: lá costuma estar seca.
      let dry = null;
      const intermittentDry = () => { if (dry === null) { const w = climateAt(myToLat(c.amy), mxToLon(c.amx)); dry = (w.deserto || 0) + (w.estepe || 0) + (w.semiarido || 0) >= 0.5; } return dry; };
      for (const ft of W.features) {
        if (ft.props.class === 'swimming_pool' || (ft.props.intermittent === 1 && intermittentDry())) continue;
        const ocean = ft.props.class === 'ocean'; // o mar já é desenhado pelo terreno; aqui só serve para saber onde se nada
        for (const poly of toPolygons(ft.geom)) {
          const rings = [poly.outer, ...poly.holes].map((r) => r.map((p) => [clamp(p[0], -64, W.extent + 64) * s, clamp(p[1], -64, W.extent + 64) * s]));
          const flat = openRings(rings).flat();
          let tris = [];
          if (!ocean) try { tris = THREE.ShapeUtils.triangulateShape(rings[0].map((p) => new THREE.Vector2(p[0], p[1])), rings.slice(1).map((r) => r.map((p) => new THREE.Vector2(p[0], p[1])))); } catch (e) { /* ignora */ }
          const lake = ft.props.class !== 'river' && !ocean;
          let lvl = Infinity;
          if (lake) {
            if (reuse && wlv.length < wold.lv.length) lvl = wold.lv[wlv.length];
            else {
              for (const p of rings[0]) lvl = Math.min(lvl, H(p[0], p[1]));
              // represa: o ponto mais baixo da margem pode ser o pé da barragem (20–90 m abaixo da água em Pampulha e
              // Itaipu). O relevo de satélite é plano sobre lago grande: o nível não fica muito abaixo do miolo dele
              const inner = [];
              let A = 0; const cum = [];
              for (const tr of tris) { const a = flat[tr[0]], b = flat[tr[1]], d = flat[tr[2]]; if (a && b && d) A += Math.abs((b[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b[1] - a[1])) / 2; cum.push(A); }
              const ns = A > 0 ? Math.min(160, Math.max(8, Math.ceil(A / 900))) : 0;
              for (let i = 0; i < ns; i++) {
                const t = ((i + 0.5) / ns) * A; let lo = 0, hi = cum.length - 1;
                while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < t) lo = mid + 1; else hi = mid; }
                const tr = tris[lo], a = flat[tr[0]], b = flat[tr[1]], d = flat[tr[2]]; if (!a || !b || !d) continue;
                let u = (i * 0.618034 + 0.31) % 1, v = (i * 0.414214 + 0.17) % 1; if (u + v > 1) { u = 1 - u; v = 1 - v; }
                inner.push(H(a[0] + (b[0] - a[0]) * u + (d[0] - a[0]) * v, a[1] + (b[1] - a[1]) * u + (d[1] - a[1]) * v));
              }
              if (inner.length >= 8) { inner.sort((p, q) => p - q); lvl = Math.max(lvl, inner[Math.floor(inner.length * 0.1)] - 1); }
            }
            wlv.push(lvl);
          }
          let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
          for (const p of rings[0]) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < z0) z0 = p[1]; if (p[1] > z1) z1 = p[1]; }
          // chafariz e laguinho de praça (menos de 600 m², inteiro dentro do tile): dá pé, o jogador anda dentro em vez de nadar
          let small = false;
          if (!ocean && x0 > 0.5 && z0 > 0.5 && x1 < sizeL - 0.5 && z1 < sizeL - 0.5 && (x1 - x0) * (z1 - z0) < 2400) {
            let a2 = 0; const R = rings[0]; for (let i = 0, j = R.length - 1; i < R.length; j = i++) a2 += (R[j][0] - R[i][0]) * (R[j][1] + R[i][1]);
            small = Math.abs(a2) / 2 < 600;
          }
          const riverRange=!lake&&!ocean&&tris.length ? {start:wpos.length,end:wpos.length+9*tris.length} : null;
          (c.waterPolys ||= []).push({ x0, x1, z0, z1, rings, level: lake ? lvl + 0.7 : null, ocean, small, river:riverRange });
          // rio: o contorno do mapa às vezes sobe pelo barranco; a altura de cada ponto é o fundo do vale ali perto
          // (menor altura num raio de 60 m). As faces vizinhas compartilham a cota nos vértices.
          const cached = reuse && wys.length + 3 * tris.length <= wold.ys.length;
          const river = !cached && !lake && tris.length ? riverSurface(flat.map(([x,z]) => {
            let v = H(x,z);
            for (let i=0; i<8; i++) {
              const a=i*Math.PI/4;
              for (const d of [15,35,60]) v=Math.min(v,H(x+Math.cos(a)*d,z+Math.sin(a)*d));
            }
            return v+.3;
          }),tris) : null;
          for (const tr of tris) {
            const q = tr.map((ii) => flat[ii]); if (q.some((p) => !p)) continue;
            const ys = cached ? tr.map((_,i)=>wold.ys[wys.length+i]) : tr.map(i=>lake ? lvl+.7 : river[i]);
            wys.push(ys[0], ys[1], ys[2]);
            q.forEach((p, i) => wpos.push(p[0], ys[i], p[1]));
          }
        }
      }
    }
    const wpolyN = wpos.length; // até aqui: lagos e rios largos (polígonos); depois, os rios e córregos em linha
    const WW = c.layers.waterway, wline = [], rib = [], rlOut = [];
    // nível de cada pedaço dos rios em linha: calculado uma vez e guardado com a água do tile (como o dos lagos), porque
    // o relevo desce embaixo da faixa (ver addWater abaixo) e recalcular em cima do fundo rebaixado afundaria o rio
    const rlOld = reuse && wold.rl ? wold.rl : null; let rli = 0;
    if (WW) {
      const s = sizeL / WW.extent;
      for (const ft of WW.features) {
        if (ft.props.brunnel === 'tunnel' || ft.props.intermittent === 1) continue;
        const hwm = ft.hwMax ?? halfWidth(ft.props);
        if (!hwm) continue;
        for (let li = 0; li < ft.geom.length; li++) {
          const line = ft.geom[li], hv = ft.hwl ? ft.hwl[li] : null;
          const edges = banks(line, 1).map((e, i) => { const h = hv ? hv[i] : hwm; return [e[0] * h, e[1] * h]; }), first=wline.length, levels=[];
          for (let i = 0; i < line.length - 1; i++) {
            const a = [line[i][0] * s, line[i][1] * s], b = [line[i + 1][0] * s, line[i + 1][1] * s];
            const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (l < 0.01) continue;
            const [nx, nz] = edges[i], [mx, mz] = edges[i+1], hw = hv ? Math.max(hv[i], hv[i + 1]) : hwm;
            (c.wsegs ||= []).push([a[0], a[1], b[0], b[1], hw]);
            const np = Math.min(Math.ceil(l / 6), 60);
            // Reutilizar as faces de rios e canais no contato. Córregos
            // continuam transitáveis. As normais já incluem a curva.
            if (ft.props.class !== 'stream') {
              const rx=Math.max(Math.abs(nx),Math.abs(mx)), rz=Math.max(Math.abs(nz),Math.abs(mz));
              (c.channels ||= []).push({
                x0:Math.min(a[0],b[0])-rx, x1:Math.max(a[0],b[0])+rx,
                z0:Math.min(a[1],b[1])-rz, z1:Math.max(a[1],b[1])+rz,
                river:{start:wline.length,end:wline.length+18*np}
              });
            }
            for (let q = 0; q < np; q++) {
              const p0 = [a[0] + dx * q / np, a[1] + dz * q / np], p1 = [a[0] + dx * (q + 1) / np, a[1] + dz * (q + 1) / np];
              // fundo do vale perto do ponto (a linha do mapa nem sempre passa exatamente no leito)
              const floor = (x, z) => { let v = H(x, z); for (let i = 0; i < 8; i++) { const an = i * Math.PI / 4; for (const d of [hw + 6, 25, 45]) v = Math.min(v, H(x + Math.cos(an) * d, z + Math.sin(an) * d)); } return v; };
              const lvAt = (x, z) => rlOld && rli < rlOld.length ? rlOld[rli++] : floor(x, z) + .3;
              if(!levels.length) levels.push(lvAt(p0[0],p0[1]));
              const ha=levels.at(-1),hb=lvAt(p1[0],p1[1]);
              levels.push(hb);
              const t0 = q / np, t1 = (q + 1) / np;
              const x0 = nx + (mx - nx) * t0, z0 = nz + (mz - nz) * t0;
              const x1 = nx + (mx - nx) * t1, z1 = nz + (mz - nz) * t1;
              wline.push(p0[0]-x0,ha,p0[1]-z0, p0[0]+x0,ha,p0[1]+z0, p1[0]+x1,hb,p1[1]+z1,
                         p0[0]-x0,ha,p0[1]-z0, p1[0]+x1,hb,p1[1]+z1, p1[0]-x1,hb,p1[1]-z1);
            }
          }
          riverLevels(levels);
          for (const v of levels) rlOut.push(v);
          const carve = ft.props.class !== 'stream';
          for(let j=1,i=first;j<levels.length;j++,i+=18) {
            wline[i+1]=wline[i+4]=wline[i+10]=levels[j-1];
            wline[i+7]=wline[i+13]=wline[i+16]=levels[j];
            // pedaço da faixa: centro e meia-largura nas duas pontas (para rebaixar o relevo embaixo dela)
            if (carve) rib.push([(wline[i]+wline[i+3])/2, (wline[i+2]+wline[i+5])/2, (wline[i+3]-wline[i])/2, (wline[i+5]-wline[i+2])/2,
              (wline[i+15]+wline[i+6])/2, (wline[i+17]+wline[i+8])/2, (wline[i+6]-wline[i+15])/2, (wline[i+8]-wline[i+17])/2, levels[j-1], levels[j]]);
          }
        }
      }
    }
    // ---- ruas, estradas, pontes e trilhos; calçadas com meio-fio; postes, bancos e placas ----
    const TR = c.layers.transportation;
    c.segs = []; c.roadGrid = new Map(); c.pgroups = [];
    const items = []; // colisores dos elementos da célula
    const gridAdd = (i, sg) => { const m = (sg.hw + SW) * 1.35 + 0.5; for (let gz = Math.floor((Math.min(sg.az, sg.bz) - m) / RC); gz <= Math.floor((Math.max(sg.az, sg.bz) + m) / RC); gz++) for (let gx = Math.floor((Math.min(sg.ax, sg.bx) - m) / RC); gx <= Math.floor((Math.max(sg.ax, sg.bx) + m) / RC); gx++) { const key = gx * 4096 + gz; let a = c.roadGrid.get(key); if (!a) c.roadGrid.set(key, (a = [])); a.push(i); } };
    // área urbana: há construção a menos de ~40 m
    const occ = new Set();
    for (const ch of surroundings) for (const r of ch.recs) { const gx = Math.floor(r.cx / 32), gz = Math.floor(r.cz / 32); for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) occ.add((gx + dx) * 4096 + gz + dz); }
    const urban = (x, z) => occ.has(Math.floor(x / 32) * 4096 + Math.floor(z / 32));
    c.occ = occ;
    if (TR) {
      const lines = [], roadZones = this.exclude.filter((e) => e.road);
      // píeres por último: a numeração das outras ruas (que decide onde ficam árvores, postes e bancos) não muda
      for (const ft of [...TR.features.filter((f) => f.props.class !== 'pier'), ...TR.features.filter((f) => f.props.class === 'pier')]) {
        const p = ft.props, cl = p.class;
        const profile=profiles.get(ft);
        if (!profile) continue;
        const hw=profile.width/2;
        if (cl === 'rail' && p.subclass && p.subclass !== 'rail') continue;
        // píer (plataforma de pesca de Tramandaí, trapiche, cais): tabuleiro reto sobre pilares, com guarda-corpo
        const pier = cl === 'pier', bridge = isBridge(p) || pier;
        const mark = cl === 'rail' || pier ? 0 : profile.lanes>=3 ? profile.lanes : profile.lanes===2 ? (hw>=5.5?2:1) : 0;
        const g0 = cl === 'rail' ? 0.05 : cl === 'service' ? 0.085 : 0.06 + (c.x * 7 + c.y) % 3 * 0.004;
        for (const {pts:pts0,widths:sampleWidths} of profile.samples) {
          if (pts0.length < 2) continue;
          // ponte que o jogo desenha como monumento (Golden Gate): a pista do mapa em cima dela sai, e o pedaço que
          // continua em terra começa na altura do tabuleiro (sem degrau na cabeceira)
          let pieces = [pts0], endY = null;
          if (roadZones.length && (bridge || cl === 'motorway' || cl === 'trunk')) { // ruas de baixo (Fort Point) ficam
            const zq = (p) => { const mx = c.amx + p[0] / c.k, my = c.amy - p[1] / c.k; for (const e of roadZones) { const r = e.road(mx, my); if (r) return r; } return null; };
            const qs = pts0.map(zq);
            if (qs.some(Boolean)) {
              pieces = []; let cur = [];
              for (let i = 0; i < pts0.length; i++) { if (qs[i] && qs[i].cut) { if (cur.length > 1) pieces.push(cur); cur = []; } else cur.push(pts0[i]); }
              if (cur.length > 1) pieces.push(cur);
              endY = (p) => { const r = zq(p); return r && r.y != null ? r.y : null; };
            }
          }
          for (const pts of pieces) {
          const widths=sampleWidths && (pts===pts0?sampleWidths:pts.map(p=>sampleWidths[pts0.indexOf(p)]));
          const cum = [0];
          for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
          const tot = cum[cum.length - 1]; if (tot < 1) continue;
          let h0 = H(pts[0][0], pts[0][1]), h1 = H(pts[pts.length - 1][0], pts[pts.length - 1][1]);
          const e0 = endY && endY(pts[0]), e1 = endY && endY(pts[pts.length - 1]);
          if (e0 != null) h0 = e0 - 1.2; if (e1 != null) h1 = e1 - 1.2;
          const ys = [], ns = [];
          // píer: tabuleiro na altura da ponta mais alta em terra + 0,6 m (no mar, pelo menos 2,5 m acima da água)
          let deck = null;
          if (pier) { let mh = -Infinity, sea = false; for (const q of pts) { const h = H(q[0], q[1]); if (h > mh) mh = h; if (h < 0.8) sea = true; } deck = Math.max(mh + 0.6, sea ? 2.5 : -Infinity); }
          for (let i = 0; i < pts.length; i++) {
            const a = pts[Math.max(i - 1, 0)], b = pts[Math.min(i + 1, pts.length - 1)];
            const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
            ns.push(pier||cl==='rail' ? [-dz/l,dx/l] : crossSection(pts,i,hw));
            const t = cum[i] / tot;
            let y = H(pts[i][0], pts[i][1]) + 0.5;
            // ponte: tabuleiro quase reto entre as cabeceiras, com leve arco (até 6 m) e sempre acima do chão/água
            if (pier) y = deck;
            else if (bridge) y = Math.max(y, h0 + (h1 - h0) * t + Math.sin(Math.PI * t) * Math.min(tot * 0.02, 6) + (endY||cl==='rail'?1.2:.5+.7*Math.min(1,cum[i]/12,(tot-cum[i])/12)));
            ys.push(y);
          }
          // beira da rua no relevo: a pista é reta de lado a lado e, em ladeira (ou com o radar alto do lado: prédio, árvore),
          // a metade de cima ficava enterrada (La Paz, Hong Kong, Sydney). A beira de cima sobe até o chão dali (até 30% da
          // meia largura, no máximo 1,5 m), a de baixo desce um pouco e a calçada acompanha. Rua plana não muda nada.
          // lf[s] = [beira, fora da calçada] por ponto; s = 0 lado -, 1 lado +
          let lf = null;
          if (!bridge && e0 == null && e1 == null && cl !== 'rail') {
            const cap = Math.min(1.5, hw * 0.3), A = [[], []];
            let any = false;
            for (let i = 0; i < pts.length; i++) {
              const hw=widths?.[i]??profile.width/2;
              const need = [0, 1].map((q) => { const sd = q ? 1 : -1, nx = ns[i][0] * sd, nz = ns[i][1] * sd; return [H(pts[i][0] + nx * hw, pts[i][1] + nz * hw) + 0.25 - ys[i], H(pts[i][0] + nx * (hw + SW), pts[i][1] + nz * (hw + SW)) + 0.1 - ys[i] - 0.15]; });
              const up = need[0][0] > 0 || need[1][0] > 0;
              for (const q of [0, 1]) {
                const [ne, no] = need[q], e = !up ? 0 : ne > 0 ? Math.min(cap, ne) : Math.max(-0.4, ne);
                const o = no > 0 ? Math.min(no, Math.max(e, 0) + 0.6, cap + 0.6) : Math.min(0, Math.max(e, no));
                A[q].push(e, o); if (e || o) any = true;
              }
            }
            if (any) lf = A;
          }
          const L = { profile, widths, custom:!!endY, pts, cum, ys, ns, hw, cl, mark, g0, bridge, lf, li: lines.length, s0: c.segs.length };
          for (let i = 0; i < pts.length - 1; i++) {
            const sg = { profile, na:ns[i],nb:ns[i+1], ax: pts[i][0], az: pts[i][1], bx: pts[i + 1][0], bz: pts[i + 1][1], ya: ys[i], yb: ys[i + 1], hw, li: L.li, rail: cl === 'rail', br: bridge };
            gridAdd(c.segs.push(sg) - 1, sg);
          }
          lines.push(L);
          }
        }
      }
      // Não manter as amostras temporárias nos perfis retidos pela física.
      for(const profile of profiles.values()) profile.samples=null;
      transitions(lines);
      alignJunctions(lines,H,SW);
      fitOverpasses(lines,c.segs,c.roadGrid,RC);
      for(const L of lines) for(let i=0;i<L.pts.length-1;i++) {
        const sg=c.segs[L.s0+i];
        const lf=L.lf;
        if (lf) { sg.la = [lf[0][i * 2], lf[1][i * 2], lf[0][i * 2 + 1], lf[1][i * 2 + 1]]; sg.lb = [lf[0][i * 2 + 2], lf[1][i * 2 + 2], lf[0][i * 2 + 3], lf[1][i * 2 + 3]]; }
        sg.wa=L.widths?.[i]??L.hw; sg.wb=L.widths?.[i+1]??L.hw;
        sg.ya=L.ys[i]; sg.yb=L.ys[i+1];
      }
      // píeres que se encostam (a plataforma e o T da ponta) ficam na mesma altura: a mais alta do grupo. Na ponta em
      // terra que não encosta em outro píer, rampa (1:6) da areia até o tabuleiro, para subir andando
      { const PL = lines.filter((L) => L.cl === 'pier');
        const segD = (p, B) => { let m = Infinity; for (let i = 0; i < B.pts.length - 1; i++) { const a = B.pts[i], b = B.pts[i + 1], ex = b[0] - a[0], ez = b[1] - a[1], l2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ez) / l2)); m = Math.min(m, Math.hypot(p[0] - a[0] - ex * t, p[1] - a[1] - ez * t)); } return m; };
        const par = PL.map((_, i) => i), f = (i) => (par[i] === i ? i : (par[i] = f(par[i])));
        for (let i = 0; i < PL.length; i++) for (let j = i + 1; j < PL.length; j++) { const A = PL[i], B = PL[j], m = A.hw + B.hw + 0.5; if (A.pts.some((p) => segD(p, B) < m) || B.pts.some((p) => segD(p, A) < m)) par[f(i)] = f(j); }
        const top = new Map(); PL.forEach((L, i) => { const r = f(i); top.set(r, Math.max(top.get(r) ?? -Infinity, L.ys[0])); });
        PL.forEach((L, i) => {
          const y = top.get(f(i)), n = L.pts.length; L.ys.fill(y); L.ends = [];
          for (const [e, k] of [[0, 1], [n - 1, -1]]) {
            const p = L.pts[e], other = PL.some((B, j) => j !== i && segD(p, B) < B.hw + 0.3), he = H(p[0], p[1]);
            const fora = p[0] < 0 || p[1] < 0 || p[0] >= sizeL || p[1] >= sizeL; // pedaço cortado na borda do tile: continua no vizinho
            const road = !fora && !other && this.roadDist(c, p[0], p[1], L.li) < 0; // ponta que encosta numa rua do cais
            L.ends.push(fora ? 'cut' : other ? 'pier' : he >= 0.8 || road ? 'land' : 'sea');
            if (L.ends[L.ends.length - 1] !== 'land' || y - he < 0.9) continue;
            for (let q = e; q >= 0 && q < n; q += k) { const d = Math.abs(L.cum[q] - L.cum[e]), r = he + 0.35 + d / 6; if (r >= y) break; L.ys[q] = Math.min(L.ys[q], Math.max(r, H(L.pts[q][0], L.pts[q][1]) + 0.3)); }
          }
          for (let q = 0; q < n - 1; q++) { const sg = c.segs[L.s0 + q]; sg.ya = L.ys[q]; sg.yb = L.ys[q + 1]; }
        }); }
      // contorno detectado por satélite com o centro em cima da pista, dentro d'água ou na areia da praia é carro, ônibus,
      // barco, barraca ou guarda-sol confundido com casa: sai (na areia ainda virava parede entre o calçadão e o mar).
      // Os do OpenStreetMap ficam todos — palafita, prédio sobre rua, píer e quiosque existem de verdade
      { const inP = (L, x, z) => L.some((w) => x >= w.x0 && x <= w.x1 && z >= w.z0 && z <= w.z1 && inRing(w.rings[0], x, z) && !w.rings.slice(1).some((h) => inRing(h, x, z)));
        const beach = [], LCB = c.layers.landcover;
        if (LCB && c.chunks.some((ch) => ch.recs.some((r) => r.det))) {
          const s = sizeL / LCB.extent;
          for (const ft of LCB.features) if (ft.type === 3 && ft.props.subclass === 'beach') for (const poly of toPolygons(ft.geom)) {
            const rings = [poly.outer, ...poly.holes].map((r) => r.map((p) => [p[0] * s, p[1] * s]));
            let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
            for (const p of rings[0]) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < z0) z0 = p[1]; if (p[1] > z1) z1 = p[1]; }
            beach.push({ x0, x1, z0, z1, rings });
          }
        }
        let tirou = 0;
        for (const ch of c.chunks) { const n0 = ch.recs.length; ch.recs = ch.recs.filter((r) => !(r.det && (this.roadDist(c, r.cx, r.cz) < -0.5 || inP(c.waterPolys || [], r.cx, r.cz) || inP(beach, r.cx, r.cz)))); tirou += n0 - ch.recs.length; }
        if (tirou) buildRecGrid(); }
      const rp = [], rc = [], ru = [], rt = [], walks = {};
      const quad = (P, a, b, d, e) => P.push(a[0], a[1], a[2], b[0], b[1], b[2], d[0], d[1], d[2], a[0], a[1], a[2], d[0], d[1], d[2], e[0], e[1], e[2]);
      const lamps = [], benches = [], signs = [], tslots = [];
      const cs = lin(0.6, 0.59, 0.56), cc = lin(0.72, 0.71, 0.68), ce = lin(0.4, 0.4, 0.39);
      const inTile = (x, z) => x >= 0 && z >= 0 && x < sizeL && z < sizeL;
      // píer: tabuleiro de concreto (caixa de 45 cm), guarda-corpo de 1 m com colisão e pilares até o fundo a cada 6 m
      const PP = [], PC = [], PT = [];
      const pq = (a, b, d, e, col) => { quad(PP, a, b, d, e); for (const v of [a, b, d, a, d, e]) { PC.push(col[0], col[1], col[2]); PT.push((v[0] + v[1]) / 2, (v[2] + v[1]) / 2); } };
      const pbox = (cx, y0, cz, hl, y1, ht, ux, uz, col) => {
        const P = (su, y, sv) => [cx + ux * hl * su - uz * ht * sv, y, cz + uz * hl * su + ux * ht * sv];
        const b = [P(-1, y0, -1), P(1, y0, -1), P(1, y0, 1), P(-1, y0, 1)], t = [P(-1, y1, -1), P(1, y1, -1), P(1, y1, 1), P(-1, y1, 1)];
        for (let i = 0; i < 4; i++) pq(b[i], b[(i + 1) % 4], t[(i + 1) % 4], t[i], col);
        pq(t[0], t[1], t[2], t[3], col); pq(b[0], b[1], b[2], b[3], col);
      };
      const cDeck = lin(0.62, 0.61, 0.58), cRail = lin(0.78, 0.78, 0.76), cPil = lin(0.5, 0.49, 0.46);
      // trecho [t0, t1] do segmento a→b dentro do tile (a borda de cada tile tem uma folga em que o vizinho também desenha)
      const clipT = (a, b) => {
        let t0 = 0, t1 = 1;
        for (const k of [0, 1]) {
          const d = b[k] - a[k];
          if (Math.abs(d) < 1e-9) { if (a[k] < 0 || a[k] >= sizeL) return null; continue; }
          let u0 = -a[k] / d, u1 = (sizeL - a[k]) / d; if (u0 > u1) [u0, u1] = [u1, u0];
          t0 = Math.max(t0, u0); t1 = Math.min(t1, u1);
        }
        return t1 - t0 > 1e-4 ? [t0, t1] : null;
      };
      // laje entre p0 (altura y0) e p1 (y1): largura 2·ht, espessura th; segue a rampa
      const slab = (p0, y0, p1, y1, ht, th, col) => {
        const dx = p1[0] - p0[0], dz = p1[1] - p0[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l * ht, nz = dx / l * ht;
        slabFaces([[p0[0] - nx, y0, p0[1] - nz], [p1[0] - nx, y1, p1[1] - nz], [p1[0] + nx, y1, p1[1] + nz], [p0[0] + nx, y0, p0[1] + nz]],th,col);
      };
      const slabFaces = (T4,th,col) => {
        const B4 = T4.map((v) => [v[0], v[1] - th, v[2]]);
        pq(T4[0], T4[1], T4[2], T4[3], col); pq(B4[0], B4[1], B4[2], B4[3], col);
        for (let i = 0; i < 4; i++) pq(B4[i], B4[(i + 1) % 4], T4[(i + 1) % 4], T4[i], col);
      };
      // (x, z) está em cima de outra pista (outra linha), na altura y ± 1,5 m? Lá o guarda-corpo abre passagem
      const onOther = (x, z, y, li) => {
        const a = c.roadGrid.get(Math.floor(x / RC) * 4096 + Math.floor(z / RC)); if (!a) return false;
        for (const i of a) {
          const sg = c.segs[i]; if (sg.li === li || sg.rail) continue;
          const ex = sg.bx - sg.ax, ez = sg.bz - sg.az, l2 = ex * ex + ez * ez, t = l2 > 0 ? Math.max(0, Math.min(1, ((x - sg.ax) * ex + (z - sg.az) * ez) / l2)) : 0;
          if (Math.hypot(x - sg.ax - ex * t, z - sg.az - ez * t) < sg.wa + (sg.wb-sg.wa)*t - 0.15 && Math.abs(sg.ya + (sg.yb - sg.ya) * t - y) < 1.5) return true;
        }
        return false;
      };
      const pierMesh = (L) => {
        const { pts, cum, ys, hw } = L, n = pts.length;
        for (let i = 0; i < n - 1; i++) {
          const a = pts[i], b = pts[i + 1], l = cum[i + 1] - cum[i]; if (l < 0.05) continue;
          const cl = clipT(a, b); if (!cl) continue;
          const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], yt = (t) => ys[i] + (ys[i + 1] - ys[i]) * t;
          const [t0, t1] = cl, e0 = t0 > 0 || i === 0 ? 0 : 0.03, e1 = t1 < 1 || i === n - 2 ? 0 : 0.03; // emenda sem fresta; borda do tile e ponta, corte exato
          const A = at(t0), B = at(t1), lc = l * (t1 - t0);
          slab([A[0] - ux * e0, A[1] - uz * e0], yt(t0), [B[0] + ux * e1, B[1] + uz * e1], yt(t1), hw, 0.45, cDeck);
          // guarda-corpo dos dois lados, em pedaços de até 1,5 m; some onde encosta em outro píer ou rua (passagem livre)
          for (const sd of [-1, 1]) {
            const o = sd * (hw - 0.06), m = Math.max(1, Math.ceil(lc / 1.5)), keep = [];
            for (let q = 0; q < m; q++) { const tq = t0 + (t1 - t0) * (q + 0.5) / m, p = at(tq); keep.push(!onOther(p[0] - uz * o, p[1] + ux * o, yt(tq), L.li)); }
            for (let q = 0; q < m; ) {
              if (!keep[q]) { q++; continue; }
              let r = q; while (r + 1 < m && keep[r + 1]) r++;
              const u0 = t0 + (t1 - t0) * q / m, u1 = t0 + (t1 - t0) * (r + 1) / m, p0 = at(u0), p1 = at(u1), y0 = yt(u0), y1 = yt(u1);
              const q0 = [p0[0] - uz * o, p0[1] + ux * o], q1 = [p1[0] - uz * o, p1[1] + ux * o];
              slab(q0, y0 + 1.06, q1, y1 + 1.06, 0.04, 0.08, cRail); slab(q0, y0 + 0.55, q1, y1 + 0.55, 0.03, 0.05, cRail);
              const rx = (q0[0] + q1[0]) / 2, rz = (q0[1] + q1[1]) / 2, hl = Math.hypot(q1[0] - q0[0], q1[1] - q0[1]) / 2;
              items.push({ t: 'b', x: rx, z: rz, hx: hl, hz: 0.08, c: ux, s: uz, y0: Math.min(y0, y1) - 0.4, y1: Math.max(y0, y1) + 1.06, tag: null, id: `pier:${c.x}/${c.y}:${L.li}:${i}:${sd}:${q}`, ax: rx, az: rz, ay: (y0 + y1) / 2 + 1 });
              // pilaretes a cada 2,5 m (contados do começo da linha, iguais dos dois lados da borda do tile)
              for (let k = Math.ceil((cum[i] + l * u0) / 2.5); k * 2.5 < cum[i] + l * u1; k++) { const tq = (k * 2.5 - cum[i]) / l, pp = at(tq), y = yt(tq); pbox(pp[0] - uz * o, y, pp[1] + ux * o, 0.04, y + 1.06, 0.04, ux, uz, cRail); }
              q = r + 1;
            }
          }
          // pilares a cada 6 m até o fundo (só onde o tabuleiro está a mais de 0,6 m do chão)
          for (let k = Math.ceil((cum[i] + l * t0) / 6); k * 6 < cum[i] + l * t1; k++) {
            const tq = (k * 6 - cum[i]) / l, pp = at(tq), y = yt(tq);
            for (const sd of [-1, 1]) {
              const o = sd * (hw - 0.35), px = pp[0] - uz * o, pz = pp[1] + ux * o, gy = H(px, pz);
              if (y - 0.45 - gy < 0.6) continue;
              pbox(px, gy - 0.6, pz, 0.22, y - 0.45, 0.22, ux, uz, cPil);
              items.push({ t: 'c', x: px, z: pz, r: 0.3, y0: gy - 1, y1: y - 0.45, walk: false, tag: null, id: `pierp:${c.x}/${c.y}:${L.li}:${k}:${sd}`, ax: px, az: pz, ay: gy });
            }
          }
        }
        // ponta solta sobre a água: guarda-corpo atravessado (sem ele o jogador caía no mar no fim do T)
        L.ends.forEach((kind, j) => {
          if (kind !== 'sea') return;
          const e = j ? n - 1 : 0, p = pts[e], q = pts[j ? n - 2 : 1], l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, ux = (p[0] - q[0]) / l, uz = (p[1] - q[1]) / l;
          if (!inTile(p[0], p[1]) || this.roadDist(c, p[0], p[1], L.li) < -0.3) return;
          const y = ys[e], cx = p[0] - ux * 0.06, cz = p[1] - uz * 0.06;
          pbox(cx, y + 0.98, cz, 0.04, y + 1.06, hw, ux, uz, cRail); pbox(cx, y + 0.5, cz, 0.03, y + 0.55, hw, ux, uz, cRail);
          for (const v of [-0.5, 0, 0.5]) pbox(cx - uz * hw * v, y, cz + ux * hw * v, 0.04, y + 1.06, 0.04, ux, uz, cRail);
          items.push({ t: 'b', x: cx, z: cz, hx: 0.08, hz: hw, c: ux, s: uz, y0: y - 0.4, y1: y + 1.06, tag: null, id: `pierf:${c.x}/${c.y}:${L.li}:${j}`, ax: cx, az: cz, ay: y + 1 });
        });
      };
      // ponte: viga de concreto de 1 m embaixo da pista, mureta de 85 cm (com colisão) dos dois lados e pilares até o chão
      // ou o fundo do rio (vão de 24 a 80 m, conforme a altura). Antes era só a pista de asfalto com uma aba escura: de longe, uma faixa preta
      // flutuando (ponte de Imbé, em Tramandaí)
      const cGird = lin(0.64, 0.63, 0.6), cPar = lin(0.74, 0.73, 0.7), cCol = lin(0.56, 0.55, 0.52);
      const bridgeMesh = (L) => {
        const { pts, cum, ys, hw } = L, n = pts.length, rail = L.cl === 'rail';
        // vão entre pilares conforme a altura (ponte alta tem vão grande: 24 m a 80 m) e pilar mais grosso na ponte alta
        let alt = 0; for (let i = 0; i < n; i++) alt = Math.max(alt, ys[i] - H(pts[i][0], pts[i][1]));
        const vao = Math.max(24, Math.min(80, Math.round(alt * 3 / 8) * 8)), pr = rail ? 0.4 : Math.min(1.4, 0.5 + Math.max(0, alt - 8) * 0.035);
        for (let i = 0; i < n - 1; i++) {
          const a = pts[i], b = pts[i + 1], l = cum[i + 1] - cum[i]; if (l < 0.05) continue;
          const cl = clipT(a, b); if (!cl) continue;
          const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], yt = (t) => ys[i] + (ys[i + 1] - ys[i]) * t;
          const [t0, t1] = cl, A = at(t0), B = at(t1), lc = l * (t1 - t0);
          // Mesmas seções da malha do asfalto, inclusive na parte externa da curva.
          const edge=(t,off)=>{
            const p=at(t),n=L.ns[i],m=L.ns[i+1];
            return [p[0]+off*(n[0]+(m[0]-n[0])*t),p[1]+off*(n[1]+(m[1]-n[1])*t)];
          };
          const height=(t,sd)=>{
            const side=L.lf?.[sd>0?1:0];
            return yt(t)+(side?side[2*i]*(1-t)+side[2*i+2]*t:0);
          };
          const corner=(t,sd)=>{
            const [x,z]=edge(t,sd*(hw+.3));
            return [x,height(t,sd)-.03,z];
          };
          if(rail) slab(A,yt(t0)-.03,B,yt(t1)-.03,hw+.3,1,cGird);
          else slabFaces([corner(t0,-1),corner(t1,-1),corner(t1,1),corner(t0,1)],1,cGird);
          if (!rail) for (const sd of [-1, 1]) {
            const o = sd * (hw + 0.15), m = Math.max(1, Math.ceil(lc / 1.5)), keep = [];
            for (let q = 0; q < m; q++) { const tq = t0 + (t1 - t0) * (q + 0.5) / m, p = edge(tq,o); keep.push(!onOther(p[0],p[1],height(tq,sd),L.li)); }
            for (let q = 0; q < m; ) {
              if (!keep[q]) { q++; continue; }
              let r = q; while (r + 1 < m && keep[r + 1]) r++;
              const u0 = t0 + (t1 - t0) * q / m, u1 = t0 + (t1 - t0) * (r + 1) / m, y0 = height(u0,sd), y1 = height(u1,sd);
              const q0 = edge(u0,o), q1 = edge(u1,o);
              slab(q0, y0 + 0.85, q1, y1 + 0.85, 0.13, 1.15, cPar);
              const rx = (q0[0] + q1[0]) / 2, rz = (q0[1] + q1[1]) / 2, hl = Math.hypot(q1[0] - q0[0], q1[1] - q0[1]) / 2;
              if(hl<1e-5) {q=r+1;continue;}
              items.push({ t: 'b', x: rx, z: rz, hx: hl, hz: 0.15, c: (q1[0]-q0[0])/(2*hl), s: (q1[1]-q0[1])/(2*hl), y0: Math.min(y0, y1) - 0.3, y1: Math.max(y0, y1) + 0.85, tag: null, id: `brp:${c.x}/${c.y}:${L.li}:${i}:${sd}:${q}`, ax: rx, az: rz, ay: (y0 + y1) / 2 + 0.8 });
              q = r + 1;
            }
          }
          for (let k = Math.ceil((cum[i] + l * t0) / vao); k * vao < cum[i] + l * t1; k++) {
            const tq = (k * vao - cum[i]) / l, pp = at(tq), yb = yt(tq) - 1.03;
            for (const o of hw > 3.5 ? [-hw * 0.55, hw * 0.55] : [0]) {
              const px = pp[0] - uz * o, pz = pp[1] + ux * o, gy = H(px, pz), r = pr;
              if (yb - gy < 1.2 || this.roadDist(c, px, pz, L.li, 1, true) < 0.8) continue; // baixa demais, ou cairia numa rua de baixo
              pbox(px, gy - 0.8, pz, r, yb, r, ux, uz, cCol);
              items.push({ t: 'c', x: px, z: pz, r: r * 1.2, y0: gy - 1, y1: yb, walk: false, tag: null, id: `brc:${c.x}/${c.y}:${L.li}:${k}:${o > 0 ? 1 : 0}`, ax: px, az: pz, ay: gy });
            }
          }
        }
      };
      for (const L of lines) {
        if (L.cl === 'pier') { pierMesh(L); continue; }
        const { pts, cum, ys, ns, hw, mark, g0, lf } = L, n = pts.length;
        const E = (i, off, dy) => { off+=Math.sign(off)*((L.widths?.[i]??hw)-hw); return [pts[i][0] + ns[i][0] * off, ys[i] + dy + (lf && off ? lf[off > 0 ? 1 : 0][i * 2] : 0), pts[i][1] + ns[i][1] * off]; };
        // quanto a superfície sobe no ponto j, a off m do eixo, no lado sd (pista: reta entre as duas beiras; calçada: da beira até fora)
        const LS = (j, sd, off) => {
          if (!lf) return 0;
          const a = lf[sd > 0 ? 1 : 0], e = a[j * 2];
          if (off >= hw) return e + (a[j * 2 + 1] - e) * Math.min(1, (off - hw) / SW);
          const eL = lf[0][j * 2], eR = lf[1][j * 2]; return (eL + eR) / 2 + (sd * off / hw) * (eR - eL) / 2;
        };
        for (let i = 0; i < n - 1; i++) { // pista + taludes laterais
          // rua da cidade (tem casa do lado): à noite fica iluminada pelos postes; estrada no meio do mato fica escura
          const mx = (pts[i][0] + pts[i + 1][0]) / 2, mz = (pts[i][1] + pts[i + 1][1]) / 2, o = hw + 4;
          const lit = L.cl !== 'rail' && (urban(mx, mz) || urban(mx + ns[i][0] * o, mz + ns[i][1] * o) || urban(mx - ns[i][0] * o, mz - ns[i][1] * o)) ? 1 : 0;
          quad(rp, E(i, -hw, 0), E(i, hw, 0), E(i + 1, hw, 0), E(i + 1, -hw, 0));
          // Interpolar distâncias em metros para manter o eixo nas transições de largura.
          const wa=L.widths?.[i]??hw, wb=L.widths?.[i+1]??hw;
          ru.push(-wa,cum[i],mark,lit, wa,cum[i],mark,lit, wb,cum[i+1],mark,lit,
                  -wa,cum[i],mark,lit, wb,cum[i+1],mark,lit, -wb,cum[i+1],mark,lit);
          rt.push(0, cum[i] / 4, hw / 2, cum[i] / 4, hw / 2, cum[i + 1] / 4, 0, cum[i] / 4, hw / 2, cum[i + 1] / 4, 0, cum[i + 1] / 4);
          for (let v = 0; v < 6; v++) rc.push(g0, g0, g0 * 1.06);
          if (!L.bridge) for (const sd of [-1, 1]) { // na ponte, a viga de concreto faz a lateral
            quad(rp, E(i, sd * hw, 0), E(i, sd * (hw + 0.5), -0.75), E(i + 1, sd * (hw + 0.5), -0.75), E(i + 1, sd * hw, 0));
            for (let v = 0; v < 6; v++) { ru.push(0, 0, 0, 0); rt.push(0, 0); rc.push(g0 * 0.7, g0 * 0.68, g0 * 0.62); }
          }
        }
        if (L.bridge) bridgeMesh(L);
        if (L.bridge || !(L.cl === 'minor' || L.cl === 'tertiary' || L.cl === 'secondary' || L.cl === 'primary')) continue;
        const ph = ((L.li * 7919) % 36);
        for (const sd of [-1, 1]) for (let i = 0; i < n - 1; i++) {
          if(!hasWalk(L.profile.tags,sd)) continue;
          // ponto da calçada no trecho i: t ao longo do trecho, off = distância do eixo da rua, dy = altura sobre a pista
          const SP = (t, off, dy) => {
            const a=off+(L.widths?.[i]??hw)-hw,b=off+(L.widths?.[i+1]??hw)-hw;
            const coord=j=>pts[i][j]+(pts[i+1][j]-pts[i][j])*t+sd*(ns[i][j]*a*(1-t)+ns[i+1][j]*b*t);
            return [coord(0),ys[i]+(ys[i+1]-ys[i])*t+dy+(lf?LS(i,sd,off)*(1-t)+LS(i+1,sd,off)*t:0),coord(1)];
          };
          // A largura mínima do asfalto ou uma medida explícita pode
          // deixar menos espaço que o passeio. Cortar só a parte impedida.
          const checkHouse = Math.min(L.widths?.[i]??hw,L.widths?.[i+1]??hw)<=1.25 ||
            L.profile.source==='width' || L.profile.source==='width:lanes';
          const free = (t) => [hw + 0.25, hw + SW / 2, hw + SW - (checkHouse ? 0 : 0.1)].every((o) => {
            const [x,,z]=SP(t,o,0);
            if(this.roadDist(c,x,z,L.li,1,true)<.05) return false;
            if(checkHouse) {
              const records=c.recGrid.get(Math.floor(x/32)*4096+Math.floor(z/32));
              if(records?.some(r=>r.minH<=1 && inRing(r.rings[0],x,z) && !r.rings.slice(1).some(h=>inRing(h,x,z)))) return false;
            }
            return true;
          });
          const mid = SP(0.5, hw + SW / 2, 0);
          if (!urban(mid[0], mid[2])) continue;
          // a calçada para antes das ruas que cruzam: o trecho é cortado em pedaços e só ficam os livres
          const pieces=walkIntervals(cum[i+1]-cum[i],free);
          if (!pieces.length) continue;
          c.segs[L.s0 + i][sd > 0 ? 'swR' : 'swL'] = pieces;
          const ci = Math.min(CG - 1, Math.max(0, Math.floor(mid[0] / sizeL * CG))) + CG * Math.min(CG - 1, Math.max(0, Math.floor(mid[2] / sizeL * CG)));
          const W = walks[ci] || (walks[ci] = { p: [], c: [], t: [] });
          // Reutilizar o próprio buffer da calçada na consulta de piso.
          pieces.chunk=ci;
          for (const piece of pieces) {
            const [t0,t1]=piece;
            piece[2]=W.p.length;
            const u0 = (cum[i] + (cum[i + 1] - cum[i]) * t0) / 2, u1 = (cum[i] + (cum[i + 1] - cum[i]) * t1) / 2;
            const a0 = SP(t0, hw, 0.15), a1 = SP(t0, hw + SW, 0.15), b0 = SP(t1, hw, 0.15), b1 = SP(t1, hw + SW, 0.15);
            quad(W.p, a0, a1, b1, b0); W.t.push(0, u0, SW / 2, u0, SW / 2, u1, 0, u0, SW / 2, u1, 0, u1);
            for (let v = 0; v < 6; v++) W.c.push(cs[0], cs[1], cs[2]);
            quad(W.p, SP(t0, hw, -0.02), a0, b0, SP(t1, hw, -0.02)); // meio-fio
            for (let v = 0; v < 6; v++) { W.c.push(cc[0], cc[1], cc[2]); W.t.push(0, 0); }
            // borda externa até o terreno: em ladeira o lado de baixo da calçada fica alto (muro de arrimo), não solto no ar
            const ft = (p) => [p[0], Math.min(p[1] - 0.9, H(p[0], p[2]) - 0.3), p[2]];
            quad(W.p, a1, ft(a1), ft(b1), b1);
            for (let v = 0; v < 6; v++) { W.c.push(ce[0], ce[1], ce[2]); W.t.push(0, 0); }
          }
          const has = (t) => pieces.some((r) => t >= r[0] && t <= r[1]);
          // postes (lado direito, a cada 36 m) e bancos (lado esquerdo, alguns quarteirões)
          const place = (t, off) => [...SP(t,off,.15),Math.atan2(-sd*ns[i][0],-sd*ns[i][1])];
          const k0 = Math.floor((cum[i] + ph) / 36), k1 = Math.floor((cum[i + 1] + ph) / 36);
          if (sd > 0 && k1 > k0) { const tq = (k1 * 36 - ph - cum[i]) / (cum[i + 1] - cum[i]), q = place(tq, hw + SW - 0.3); if (has(tq) && inTile(q[0], q[2])) lamps.push(q); }
          const j0 = Math.floor((cum[i] + ph * 2) / 90), j1 = Math.floor((cum[i + 1] + ph * 2) / 90);
          if (sd < 0 && j1 > j0 && (L.li * 31 + j1 * 17) % 3 === 0) { const tq = (j1 * 90 - ph * 2 - cum[i]) / (cum[i + 1] - cum[i]), q = place(tq, hw + SW - 0.42); if (has(tq) && inTile(q[0], q[2])) benches.push(q); }
          // vagas de árvore de calçada a cada 11 m (rua arborizada): se há copa ali, a foto de satélite decide depois
          { const off = (sd > 0 ? 0 : 5.5) + ph * 0.7, q0 = Math.floor((cum[i] + off) / 11), q1 = Math.floor((cum[i + 1] + off) / 11);
            for (let qq = q0 + 1; qq <= q1; qq++) { const tq = (qq * 11 - off - cum[i]) / (cum[i + 1] - cum[i]); if (!has(tq)) continue; const p = place(tq, hw + SW * 0.62); if (inTile(p[0], p[2])) tslots.push([p[0], p[1] - 0.05, p[2], sd * ns[i][0], sd * ns[i][1], L.li, hw + SW * 0.62]); } }
        }
        // placa de PARE onde a rua começa num cruzamento
        if (hasWalk(L.profile.tags,1) && (L.cl === 'minor' || L.cl === 'tertiary') && cum[cum.length - 1] > 30 && urban(pts[0][0], pts[0][1]) && this.roadNear(c, pts[0][0], pts[0][1], L.li, 1.2)) {
          const t = Math.min(1, 6 / Math.max(cum[1], 0.1)), x = pts[0][0] + (pts[1][0] - pts[0][0]) * t, z = pts[0][1] + (pts[1][1] - pts[0][1]) * t, off = (L.widths ? L.widths[0]*(1-t)+L.widths[1]*t : hw) + 0.55;
          const q = [x + ns[0][0] * off, ys[0] + 0.15 + LS(0, 1, off), z + ns[0][1] * off, Math.atan2(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1])];
          if (inTile(q[0], q[2]) && !this.roadNear(c, q[0], q[2], L.li, 0.2)) signs.push(q);
        }
      }
      // vagas de árvore: longe de poste, banco, placa, esquina e casa; agrupadas por quarteirão
      const near = (L, x, z) => { for (const o of L) if (Math.abs(o[0] - x) < 2.6 && Math.abs(o[2] - z) < 2.6) return true; return false; };
      // água do mapa (canal, rio, lago, mar) no ponto: a calçada do lado do canal às vezes passa por cima da borda da água
      const wet = (x, z) => { for (const w of c.waterPolys || []) { if (x < w.x0 || x > w.x1 || z < w.z0 || z > w.z1 || !inRing(w.rings[0], x, z)) continue; let hole = false; for (let i = 1; i < w.rings.length; i++) if (inRing(w.rings[i], x, z)) { hole = true; break; } if (!hole) return true; } return false; };
      for (const q of tslots) {
        const x = q[0], z = q[2];
        if (near(lamps, x, z) || near(benches, x, z) || near(signs, x, z) || this.roadNear(c, x, z, q[5], 1.6)) continue;
        // tronco longe da pista de qualquer rua, inclusive da própria: na parte de dentro de uma curva fechada o ponto da calçada cai em cima da pista
        if (this.roadDist(c, x, z) < 0.55) continue;
        if (wet(x, z) || wet(x + 0.7, z) || wet(x - 0.7, z) || wet(x, z + 0.7) || wet(x, z - 0.7)) continue;
        const a = c.recGrid.get(Math.floor(x / 32) * 4096 + Math.floor(z / 32)); if (a && a.some((r) => inRing(r.rings[0], x, z) || inRing(r.rings[0], x + q[3] * 1.5, z + q[4] * 1.5))) continue;
        (c.chunks[Math.min(CG - 1, Math.max(0, Math.floor(x / sizeL * CG))) + CG * Math.min(CG - 1, Math.max(0, Math.floor(z / sizeL * CG)))].tslots ||= []).push(q);
      }
      const mk = (P, C, U, mat, extra) => { if (!P.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); if (extra) g.setAttribute('ruv', new THREE.Float32BufferAttribute(extra, 4)); g.computeVertexNormals(); const m = this.mesh(g, mat, false); m.renderOrder = 1; c.meshes.push(m); this.group.add(m); return m; };
      mk(rp, rc, rt, 'road', ru);
      mk(PP, PC, PT, 'walk');
      // calçadas: uma malha por quarteirão, desenhada só perto do jogador
      for (const ci in walks) { const W = walks[ci]; const m = mk(W.p, W.c, W.t, 'walk'); if (m) { c.chunks[ci].walkPositions=m.geometry.attributes.position.array; m.visible = false; (c.chunks[ci].props ||= []).push(m); } }
      // elementos instanciados: um draw call por tipo
      const inst = (geo, mat, list, cast) => { if (!list.length) return; const im = new THREE.InstancedMesh(geo, this.mats[mat], list.length); im.userData.mat = mat; im.userData.cast = cast; im.castShadow = this.shadows && cast; im.receiveShadow = false; const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), S1 = new THREE.Vector3(1, 1, 1), V = new THREE.Vector3(); list.forEach((q, i) => { Q.setFromAxisAngle(UP, q[3]); if (q[4]) S1.set(q[4], q[5], q[4]); im.setMatrixAt(i, M4.compose(V.set(q[0], q[1], q[2]), Q, S1)); if (q[6]) im.setColorAt(i, new THREE.Color(q[6][0], q[6][1], q[6][2])); }); im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); c.meshes.push(im); this.group.add(im); return im; };
      // postes, bancos e placas agrupados por quarteirão: só os próximos do jogador são desenhados
      const byChunk = (list) => { const m = new Map(); for (const q of list) { const i = Math.min(CG - 1, Math.max(0, Math.floor(q[0] / sizeL * CG))) + CG * Math.min(CG - 1, Math.max(0, Math.floor(q[2] / sizeL * CG))); let a = m.get(i); if (!a) m.set(i, (a = [])); a.push(q); } return m; };
      for (const [geo, mat, list, cast] of [[this.props.lamp, 'prop', lamps, true], [this.props.bulb, 'bulb', lamps, false], [this.props.bench, 'prop', benches, true], [this.props.sign, 'prop', signs, true]]) {
        for (const [ci, sub] of byChunk(list)) { const im = inst(geo, mat, sub, cast); if (im) { im.visible = false; (c.chunks[ci].props ||= []).push(im); } }
      }
      const id = (t, i) => `${t}:${c.x}/${c.y}:${i}`;
      lamps.forEach((q, i) => items.push({ t: 'c', x: q[0], z: q[2], r: 0.16, y0: q[1] - 1, y1: q[1] + 6.4, walk: false, tag: 'post', id: id('post', i), ax: q[0], az: q[2], ay: q[1] + 1.2 }));
      signs.forEach((q, i) => items.push({ t: 'c', x: q[0], z: q[2], r: 0.08, y0: q[1] - 1, y1: q[1] + 2.6, walk: false, tag: 'sign', id: id('sign', i), ax: q[0], az: q[2], ay: q[1] + 1.4 }));
      benches.forEach((q, i) => items.push({ t: 'b', x: q[0], z: q[2], hx: 0.82, hz: 0.26, c: Math.cos(q[3]), s: -Math.sin(q[3]), y0: q[1] - 0.5, y1: q[1] + 0.52, tag: 'bench', id: id('bench', i), ax: q[0], az: q[2], ay: q[1] + 0.7 }));
    }
    // ---- pedras em terreno natural inclinado (fora de ruas, casas e água) ----
    {
      const rocks = [], rr = mulberry(c.x * 131 + c.y * 71);
      for (let t = 0; t < 260 && rocks.length < 70; t++) {
        const x = rr() * sizeL, z = rr() * sizeL;
        if (urban(x, z) || this.roadNear(c, x, z, -1, 4)) continue;
        const h = H(x, z); if (h < 0.5) continue;
        const sl = Math.hypot(H(x + 3, z) - H(x - 3, z), H(x, z + 3) - H(x, z - 3)) / 6;
        if (sl < 0.14) continue;
        const col = T.colorAt(ax + x, az + z);
        if (col && (col[1] > col[0] * 1.06 && col[1] > col[2] || col[2] > col[0] * 1.3)) continue; // mata ou água
        const r = 0.4 + rr() * rr() * 1.7, g = col ? Math.min(1, 150 / Math.max(col[0], col[1], col[2], 1)) : 1;
        rocks.push([x, h - r * 0.12, z, rr() * 6.28, r, r * (0.65 + rr() * 0.4), col ? lin((col[0] * g + 30) / 255, (col[1] * g + 28) / 255, (col[2] * g + 26) / 255) : lin(0.5, 0.48, 0.45)]);
      }
      if (rocks.length) {
        const im = new THREE.InstancedMesh(this.props.rock, this.mats.rock, rocks.length); im.userData.mat = 'rock'; im.userData.cast = true; im.castShadow = this.shadows; im.receiveShadow = this.shadows;
        const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), S1 = new THREE.Vector3();
        rocks.forEach((q, i) => {
          Q.setFromAxisAngle(UP, q[3]); im.setMatrixAt(i, M4.compose(V.set(q[0], q[1], q[2]), Q, S1.set(q[4], q[5], q[4]))); im.setColorAt(i, new THREE.Color(q[6][0], q[6][1], q[6][2]));
          // colisão no contorno de verdade da pedra (antes era um círculo menor que ela: dava para entrar na pedra)
          const co = Math.cos(q[3]), si = Math.sin(q[3]), ring = this.props.rockHull.map(([hx, hz]) => [q[0] + (hx * co + hz * si) * q[4], q[2] + (-hx * si + hz * co) * q[4]]);
          let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
          // (hg + giro/escala: quem pisa em cima segue a superfície da pedra, não uma tampa reta)
          items.push({ t: 'p', ring, x0, x1, z0, z1, y0: q[1] - 1, y1: q[1] + q[5] * this.props.rockTop * 0.95, tag: 'rock', id: `rock:${c.x}/${c.y}:${i}`, ax: q[0], az: q[2], ay: q[1] + q[5], hg: this.props.rockGrid, co, si, sc: q[4], sy: q[5], by: q[1] });
        });
        im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); c.meshes.push(im); this.group.add(im);
      }
    }
    if (items.length && this.physics) c.pgroups.push(this.physics.addGroup(c.amx, c.amy, k, sizeL, items));
    // lagos e rios largos entram no relevo (depois das ruas: elas continuam assentadas como sempre foram)
    // Rios e canais em linha também: sem isso a faixa de água ficava quase toda escondida embaixo do relevo de satélite
    // (no leito estreito ele não desce até a água: Río Biata, na Bolívia, aparecia como chão marrom com retalhos de água).
    // O relevo desce até a água numa faixa um pouco mais larga que o rio (um pixel do relevo de cada lado, senão a
    // margem da malha corta a água), no máximo 8 m (terrain.js), sem pintar essa faixa de água: a água é só a faixa do rio. Fica de fora: córrego, cidade (casa a menos de ~40 m)
    // e perto de rua sem ponte (a rua continua na altura de antes e ficaria no ar).
    const carve = [];
    if (T.addWater && rib.length) {
      const pxL = tileSize(13) / 256 * k;
      const roadNear = (x, z, r) => {
        for (let gx = Math.floor((x - r - 30) / RC); gx <= Math.floor((x + r + 30) / RC); gx++) for (let gz = Math.floor((z - r - 30) / RC); gz <= Math.floor((z + r + 30) / RC); gz++) {
          const L = c.roadGrid.get(gx * 4096 + gz); if (!L) continue;
          for (const ix of L) { const g = c.segs[ix]; if (g.br) continue;
            const ex = g.bx - g.ax, ez = g.bz - g.az, l2 = ex * ex + ez * ez, t = l2 > 0 ? Math.max(0, Math.min(1, ((x - g.ax) * ex + (z - g.az) * ez) / l2)) : 0;
            if (Math.hypot(x - g.ax - ex * t, z - g.az - ez * t) < r + g.hw + SW) return true; }
        }
        return false;
      };
      for (const v of carveStrip(rib, 2 * pxL, (x0, z0, x1, z1, r) => urban(x0, z0) || urban(x1, z1) || roadNear((x0 + x1) / 2, (z0 + z1) / 2, r + Math.hypot(x1 - x0, z1 - z0) / 2))) carve.push(v);
    }
    if (T.addWater && (wpolyN || carve.length || rlOut.length)) {
      const n = 2 ** c.z, mxb = -MERC_MAX + (((c.x % n) + n) % n) * ts, myb = MERC_MAX - c.y * ts, tri = new Float32Array(wpolyN), cv = new Float32Array(carve.length);
      for (let i = 0; i < wpolyN; i += 3) { tri[i] = wpos[i] / k; tri[i + 1] = -wpos[i + 2] / k; tri[i + 2] = wpos[i + 1]; }
      for (let i = 0; i < carve.length; i += 3) { cv[i] = carve[i] / k; cv[i + 1] = -carve[i + 2] / k; cv[i + 2] = carve[i + 1]; }
      T.addWater(wkey, mxb, myb, tri, { good: elevOk, lv: wlv, ys: Float32Array.from(wys), rl: Float32Array.from(rlOut) }, cv);
    }
    // água (rios e canais) não é desenhada sobre rua nem calçada: em mapas, o canal às vezes invade a pista. Ponte e píer
    // não contam: a água passa por baixo deles (antes ficava um rasgo escuro no rio embaixo da ponte de Imbé)
    const edgeSigns = [];
    {
      const a1=clipWater(wpos,false,c,RC,SW,edgeSigns),a2=clipWater(wline,true,c,RC,SW,edgeSigns,a1.length);
      wpos.length = 0; for (const v of a1) wpos.push(v); for (const v of a2) wpos.push(v);
    }
    if (wpos.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(wpos, 3));
      c.waterPositions = g.attributes.position.array;
      const bank = new Int8Array(wpos.length / 3);
      for(let i=0;i<edgeSigns.length;i++) bank[bank.length-edgeSigns.length+i]=Math.round(edgeSigns[i]*127);
      g.setAttribute('aBank', new THREE.BufferAttribute(bank, 1, true));
      const m = new THREE.Mesh(g, this.wMat); m.frustumCulled = false; m.renderOrder = 2; c.meshes.push(m); this.group.add(m);
    }
    c.state = 'built'; c.layers = null;
    this.onCellBuilt?.(c, ax, az, sizeL);
    return true;
  }
  update(C, camAlt, agl) {
    this.tick++; this.agl = Math.max(agl, 0);
    const f = this.frame;
    const show = this.on && agl < 7000;
    this.group.visible = show;
    if (!this.template) { this.hideLabels(); return; }
    const mx = f.localToMx(C.x), my = f.localToMy(C.z);
    const tile = (z) => { const ts = tileSize(z); return [Math.floor((mx + MERC_MAX) / ts), Math.floor((MERC_MAX - my) / ts)]; };
    // tiles de visão geral (rótulos)
    if (this.labelsOn || camAlt <= 60000) { // o zoom 9 também diz onde é oceano (relevo), mesmo sem os nomes na tela
      const lz = camAlt > 60000 ? 5 : 9;
      const [lx, ly] = tile(lz);
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) this.wantCell(lz, lx + i, ly + j, false);
    }
    if (show) {
      const [cx, cy] = tile(DZ);
      // só os tiles de detalhe realmente próximos (cada um traz milhares de casas)
      const R = this.radius, want = [], tsL = tileSize(DZ) * f.k, reach = Math.max(this.bDist + 100, 450);
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
        const x0 = f.mercToLocalX(tileMinX(DZ, cx + i)) - C.x, z0 = f.mercToLocalZ(tileMaxY(DZ, cy + j)) - C.z;
        const d = Math.hypot(Math.max(x0, 0, -(x0 + tsL)), Math.max(z0, 0, -(z0 + tsL)));
        if (d < reach) want.push([cx + i, cy + j, d]);
      }
      want.sort((a, b) => a[2] - b[2]);
      let budget = 1;
      for (const [x, y] of want) {
        const c = this.wantCell(DZ, x, y, true);
        if (c && c.state === 'data' && budget > 0 && this.build(c)) budget--; // uma célula por quadro; as que esperam o relevo não travam as outras
      }
      this.gbaStep(want);
    }
    // mar falso do relevo: polígonos de oceano do zoom 12 (só a camada de água) até ~3 km, se a região tem mar
    if (camAlt < 15000 && this.coastal(mx, my)) {
      const OZ = 12, [ox, oy] = tile(OZ), tsO = tileSize(OZ) * f.k;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const x0 = f.mercToLocalX(tileMinX(OZ, ox + i)) - C.x, z0 = f.mercToLocalZ(tileMaxY(OZ, oy + j)) - C.z;
        if (Math.hypot(Math.max(x0, 0, -(x0 + tsO)), Math.max(z0, 0, -(z0 + tsO))) < 3000) this.wantCell(OZ, ox + i, oy + j, false, 'ocean');
      }
    }
    if (show) this.updateChunks(C);
    else for (const c of this.cells.values()) if (c.chunks) for (const ch of c.chunks) if (ch.tset) ch.tset.on = false; // mapa escondido (muito alto): sem árvores de calçada
    const now = performance.now();
    for (const c of this.cells.values()) {
      if (c.state === 'fail' && now > c.retry) { this.cells.delete(c.key); continue; }
      if (this.tick - c.used > 600 && c.state !== 'loading') { this.disposeCell(c); this.cells.delete(c.key); continue; }
      if (c.meshes.length) {
        const px = f.mercToLocalX(c.amx) - C.x, pz = f.mercToLocalZ(c.amy) - C.z, s = f.k / c.k;
        for (const m of c.meshes) { m.position.set(px, 0, pz); m.scale.set(s, 1, s); }
      }
    }
    this.updateLabels(C, camAlt);
  }
  // célula de detalhe e coordenadas locais dela para um ponto do mundo
  cellAt(x, z) {
    const f = this.frame, mx = f.localToMx(x), my = f.localToMy(z), ts = tileSize(DZ);
    const c = this.cells.get(DZ + '/' + Math.floor((mx + MERC_MAX) / ts) + '/' + Math.floor((MERC_MAX - my) / ts));
    if (!c || c.state !== 'built' || !c.k) return null;
    this._lx = (mx - c.amx) * c.k; this._lz = (c.amy - my) * c.k;
    return c;
  }
  // o mapa de água (mar, lago, rio) deste ponto já chegou? (célula de detalhe pronta: aí o mar vem dos polígonos)
  waterKnown(x, z) { const c = this.cellAt(x, z); return !!(c && c.detail); }
  // área especial (SITES em landmarks.js) que contém o ponto em Mercator, ou null; k = metros locais por unidade
  siteAt(mx, my, k) {
    for (const s of this.sites) {
      if (s.poly) { if (mx >= s.x0 && mx <= s.x1 && my >= s.y0 && my <= s.y1 && inRing(s.poly, mx, my)) return s; }
      else if (Math.hypot((mx - s.mx) * k, (my - s.my) * k) < s.r) return s;
    }
    return null;
  }
  // prédio sob o ponto: { top, base } (alturas absolutas) ou null
  buildingAt(x, z) {
    const c = this.cellAt(x, z); if (!c || !c.chunks) return null;
    const lx = this._lx, lz = this._lz, sizeL = tileSize(DZ) * c.k;
    const gx = Math.floor(lx / sizeL * CG), gz = Math.floor(lz / sizeL * CG);
    let best = null;
    for (let j = gz - 1; j <= gz + 1; j++) for (let i = gx - 1; i <= gx + 1; i++) {
      if (i < 0 || j < 0 || i >= CG || j >= CG) continue;
      const fp = c.chunks[i + j * CG].fp; if (!fp) continue;
      for (const b of fp) {
        if (b.t !== 'p' || lx < b.x0 || lx > b.x1 || lz < b.z0 || lz > b.z1 || !inRing(b.ring, lx, lz)) continue;
        if (!best || b.y1 > best.top) best = { top: b.y1, base: b.y0 };
      }
    }
    return best;
  }
  // Consultar os contornos primeiro. Só testar os canais onde faltam polígonos.
  waterAt(x, z, levelNeeded = true) {
    const c = this.cellAt(x, z); if (!c) return null;
    const lx = this._lx, lz = this._lz;
    if (c.waterPolys) for (const w of c.waterPolys) {
      if (lx < w.x0 || lx > w.x1 || lz < w.z0 || lz > w.z1 || !inRing(w.rings[0], lx, lz)) continue;
      let hole = false; for (let i = 1; i < w.rings.length; i++) if (inRing(w.rings[i], lx, lz)) { hole = true; break; }
      if (!hole) {
        const level=levelNeeded && w.river ? riverHeight(c.waterPositions,w.river,lx,lz) : w.level;
        return { level, ocean: w.ocean, small: w.small };
      }
    }
    // treeOk já verifica os eixos com uma folga para as margens.
    if (!levelNeeded || !c.channels) return null;
    let top=null;
    for (const w of c.channels) {
      if (lx<w.x0 || lx>w.x1 || lz<w.z0 || lz>w.z1) continue;
      const h=riverHeight(c.waterPositions,w.river,lx,lz);
      if (h!=null && (top==null || h>top)) top=h;
    }
    return top==null ? null : {level:top,linear:true};
  }
  // Alturas do GlobalBuildingAtlas (gba.js) para os prédios que o mapa não mede: uma célula por vez, a mais perto do
  // jogador primeiro, e só quando a célula tem prédio grande sem altura (onde o mapa já mede quase tudo — São Paulo,
  // Manhattan — quase nada é baixado). Na qualidade baixa fica desligado (dados do celular: 1–4 MB na primeira célula
  // de uma região, ~0,5 MB nas vizinhas). Quarteirão já montado é refeito no lugar (ch.redo).
  gbaStep(want) {
    if (!this.gba || this.gbaBusy || this.quality === 'baixa') return;
    const now = performance.now();
    for (const [x, y] of want) {
      const c = this.cells.get(DZ + '/' + x + '/' + y);
      if (!c || c.state !== 'built' || !c.chunks || c.gba || now < (c.gbaRetry || 0)) continue;
      let n = 0; for (const ch of c.chunks) for (const r of ch.recs) if (gbaQuer(r)) n++;
      if (n < 10) { c.gba = 'nada'; continue; }
      this.gbaCell(c); return;
    }
  }
  async gbaCell(c) {
    this.gbaBusy = true; c.gba = 'lendo';
    try {
      const ts = tileSize(DZ), k = c.k, a = mxToLon(c.amx), w = mxToLon(c.amx + ts) - a, lon0 = wrapLon(a + w / 2) - w / 2;
      const idx = await this.gba.caixa(lon0, myToLat(c.amy - ts), lon0 + w, myToLat(c.amy));
      if (c.dead) return;
      if (!idx) { c.gba = 'nada'; return; } // grupos demais para uma célula
      const d = lon0 - a; // célula numa volta do mundo a mais (x fora de 0..2^14): longitude da volta do índice
      let n = 0;
      for (const ch of c.chunks) {
        let mud = false;
        for (const r of ch.recs) {
          if (!gbaQuer(r)) continue;
          const p = gbaPiso(idx.match(mxToLon(c.amx + r.cx / k) + d, myToLat(c.amy - r.cz / k)));
          if (p > 0 && p !== r.hg) { r.hg = p; mud = true; n++; }
        }
        if (mud && ch.mesh) ch.redo = true;
      }
      c.gba = 'ok'; this.gbaStats.celulas++; this.gbaStats.predios += n;
    } catch (e) { c.gba = null; c.gbaRetry = performance.now() + 20000; } // rede caiu: tenta de novo depois
    finally { this.gbaBusy = false; }
  }
  // cria/descarta as malhas 3D dos quarteirões conforme a distância
  updateChunks(C) {
    const f = this.frame; let best = null, bd = Infinity, tb = 1;
    for (const c of this.cells.values()) {
      if (!c.chunks || c.state !== 'built') continue;
      const ox = f.mercToLocalX(c.amx) - C.x, oz = f.mercToLocalZ(c.amy) - C.z, s = f.k / c.k;
      const half = (tileSize(DZ) * f.k) / CG / 2;
      for (const ch of c.chunks) {
        if (!ch.recs.length && !ch.props && !ch.tslots) continue;
        // distância até a borda do quarteirão (não até o centro): o que está ao lado do jogador nunca some
        const d = Math.hypot(Math.max(Math.abs(ox + ch.cx * s) - half, 0), Math.max(Math.abs(oz + ch.cz * s) - half, 0));
        if (ch.props) for (const m of ch.props) m.visible = d < this.pDist;
        if (ch.tslots && this.trees) { // árvores de calçada: decididas quando a foto de satélite do quarteirão já chegou
          const on = d < this.trees.farR;
          if (on && !ch.tdone && this.tick >= (ch.tretry || 0) && tb-- > 0) this.streetTrees(c, ch);
          if (ch.tset) ch.tset.on = on;
        }
        if (!ch.recs.length) continue;
        const dB = ch.bb ? boxDist(ch.bb, ox, oz, s) : d; // prédio maior que o quarteirão: até a borda do prédio (chunkReach)
        if (!ch.mesh && !ch.empty && dB < this.bDist && dB < bd) { bd = dB; best = [c, ch, dB < 90]; }
        else if (ch.mesh && !ch.fine && dB < 60 && dB < bd) { bd = dB; best = [c, ch, true]; } // chegou perto: refaz com os detalhes finos
        else if (ch.mesh && ch.redo && dB < bd) { bd = dB; best = [c, ch, ch.fine]; } // ganhou altura do GBA: refaz igual, com a altura nova
        else if (ch.mesh && dB > this.bDist * 1.5 + 150) { for (const m of [ch.mesh, ch.roof]) if (m) { this.group.remove(m); m.geometry.dispose(); c.meshes.splice(c.meshes.indexOf(m), 1); } this.physics?.removeGroup(ch.pg); ch.mesh = ch.roof = null; ch.fp = null; ch.pg = null; }
      }
    }
    if (best) {
      const [c, ch, fine] = best;
      if (ch.mesh) { for (const m of [ch.mesh, ch.roof]) if (m) { this.group.remove(m); m.geometry.dispose(); c.meshes.splice(c.meshes.indexOf(m), 1); } this.physics?.removeGroup(ch.pg); ch.mesh = ch.roof = null; ch.pg = null; }
      this.buildChunk(c, ch, fine);
    }
  }
  // tipo do lugar para árvores: 1 mata, 2 parque/praça/jardim, 3 arbustos, 4 aberto (lavoura, pasto, banhado, areia),
  // 5 sem tipo fora da cidade, 6 sem tipo dentro da cidade (quintais: sem árvore), -1 sem mapa carregado
  treeClass(x, z) {
    const c = this.cellAt(x, z); if (!c || !c.lc) return -1;
    const lx = this._lx, lz = this._lz, sz = tileSize(c.z) * c.k, gx = Math.floor((lx / sz) * LCN), gz = Math.floor((lz / sz) * LCN);
    const v = gx >= 0 && gz >= 0 && gx < LCN && gz < LCN ? c.lc[gz * LCN + gx] : 0;
    if (v) return v;
    return c.occ && c.occ.has(Math.floor(lx / 32) * 4096 + Math.floor(lz / 32)) ? 6 : 5;
  }
  // árvores de calçada do quarteirão: só nas vagas onde a foto de satélite mostra copa (rua arborizada)
  streetTrees(c, ch) {
    const f = this.frame, T = this.terrain, s = f.k / c.k, ox = f.mercToLocalX(c.amx), oz = f.mercToLocalZ(c.amy);
    const list = [], items = [], R = mulberry(c.x * 977 + c.y * 131 + Math.round(ch.cx * 7 + ch.cz * 13));
    let miss = 0;
    for (const q of ch.tslots) {
      if (this.nearLandmark(ox + q[0] * s, oz + q[2] * s)) continue;
      let veg = 0, nul = 0;
      let dark = 0;
      for (const o of [0, -2.4, 2.4]) { const v = T.canopyAt(ox + (q[0] + q[3] * o) * s, oz + (q[2] + q[4] * o) * s); if (v < 0) nul++; else if (v > 0) { veg++; if (v === 2) dark++; } }
      if (nul > 1) { miss++; continue; }
      // calçada bem acima do chão ali (lado de baixo de rua em ladeira): de longe, sem a calçada desenhada, a árvore ficava no ar
      const gq = T.heightAt(ox + q[0] * s, oz + q[2] * s); if (gq.ok && q[1] - gq.h > 1.5) continue;
      if (veg < 2 || !dark) continue; // copa (verde-escuro) na calçada; faixa de grama clara sozinha não é árvore
      // copa também no meio da rua: túnel verde (árvores antigas e altas, como na Gonçalo de Carvalho)
      const mid = T.canopyAt(ox + (q[0] - q[3] * q[6]) * s, oz + (q[2] - q[4] * q[6]) * s) > 0;
      const ll = f.toLatLon(ox + q[0] * s, oz + q[2] * s), t = this.trees.pick(ll.lat, ll.lon, q[1], 'rua', R), b = 0.85 + R() * 0.3;
      if (mid) { const k = 1.45 + R() * 0.3; t.h *= k; t.w *= k * 1.1; }
      t.x = q[0]; t.y = q[1]; t.z = q[2]; t.yaw = R() * 6.283; t.rnd = R(); t.tint = [b, b, b];
      list.push(t); items.push(this.trees.trunk(t, `tree:${c.x}/${c.y}:r${Math.round(q[0])}:${Math.round(q[2])}`));
    }
    if (miss > ch.tslots.length * 0.25) { ch.tretry = this.tick + 45; return; } // a foto desse pedaço ainda não chegou
    ch.tdone = true;
    if (!list.length) return;
    ch.tset = this.trees.addSet(c.amx, c.amy, c.k, list);
    if (this.physics) { ch.tpg = this.physics.addGroup(c.amx, c.amy, c.k, tileSize(c.z) * c.k, items); c.pgroups.push(ch.tpg); }
  }
  // perto de um monumento (dentro do raio dele e uma folga): sem árvore em cima da pirâmide, na frente da
  // Torre Eiffel ou escondendo o Cristo
  nearLandmark(x, z) {
    if (!this.exclude.length) return false;
    const f = this.frame, mx = f.localToMx(x), my = f.localToMy(z);
    for (const e of this.exclude) if (Math.hypot((mx - e.mx) * f.k, (my - e.my) * f.k) < (e.rt ?? e.r) + 10 && (!e.fn || e.fn(mx, my, 10))) return true;
    return false;
  }
  // árvore pode nascer aqui? não em rua, calçada nem dentro (ou colada) de construção
  treeOk(x, z, gap = 0) { // gap: folga extra da rua (m)
    if (this.nearLandmark(x, z)) return false;
    const c = this.cellAt(x, z); if (!c) return true;
    const lx = this._lx, lz = this._lz;
    if (this.waterAt(x, z, false)) return false;
    if (c.wsegs) for (const [ax, az, bx, bz, hw] of c.wsegs) {
      if (lx < Math.min(ax, bx) - hw - 3 || lx > Math.max(ax, bx) + hw + 3 || lz < Math.min(az, bz) - hw - 3 || lz > Math.max(az, bz) + hw + 3) continue;
      const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez, t = l2 > 0 ? Math.max(0, Math.min(1, ((lx - ax) * ex + (lz - az) * ez) / l2)) : 0;
      if (Math.hypot(lx - ax - ex * t, lz - az - ez * t) < hw + 2.5) return false;
    }
    if (this.roadDist(c, lx, lz) < SW + 0.8 + gap) return false;
    const a = c.recGrid && c.recGrid.get(Math.floor(lx / 32) * 4096 + Math.floor(lz / 32));
    // dentro do prédio (ou a 1,2 m da parede) não; no pátio interno (furo do contorno: Pentágono, quadras com miolo) pode
    if (a) for (const r of a) { const R = r.rings[0], solid = (x, z) => inRing(R, x, z) && !r.rings.some((h, i) => i > 0 && inRing(h, x, z)); if (solid(lx, lz) || solid(lx + 1.2, lz) || solid(lx - 1.2, lz) || solid(lx, lz + 1.2) || solid(lx, lz - 1.2)) return false; }
    return true;
  }
  // distância até a borda da rua mais próxima (negativa = em cima da pista); Infinity se não há rua por perto
  roadDist(c, lx, lz, exceptLi = -1, reach = 1, skipBridge = false) {
    let best = Infinity; if (!c.roadGrid) return best;
    const gx0 = Math.floor(lx / RC), gz0 = Math.floor(lz / RC);
    for (let gz = gz0 - reach + 1; gz <= gz0 + reach - 1; gz++) for (let gx = gx0 - reach + 1; gx <= gx0 + reach - 1; gx++) {
      const a = c.roadGrid.get(gx * 4096 + gz); if (!a) continue;
      for (const i of a) {
        const sg = c.segs[i]; if (sg.li === exceptLi || (skipBridge && sg.br)) continue;
        const ex = sg.bx - sg.ax, ez = sg.bz - sg.az, l2 = ex * ex + ez * ez, t = l2 > 0 ? Math.max(0, Math.min(1, ((lx - sg.ax) * ex + (lz - sg.az) * ez) / l2)) : 0;
        const d = Math.hypot(lx - sg.ax - ex * t, lz - sg.az - ez * t) - (sg.wa+(sg.wb-sg.wa)*t);
        if (d < best) best = d;
      }
    }
    return best;
  }
  roadNear(c, lx, lz, exceptLi, margin) { return this.roadDist(c, lx, lz, exceptLi) < margin; }
  // piso construído sob o ponto: altura absoluta da pista ou da calçada (15 cm acima), ou null se é só terreno
  // feet (opcional): altura dos pés; onde duas pistas se sobrepõem (viaduto sobre rua, as duas mãos de uma ponte
  // com alturas diferentes) fica a mais alta que ainda está sob os pés, e não a primeira que aparecer
  surfaceAt(x, z, feet) {
    const ex = this.extraSurface && this.extraSurface(x, z); if (ex && (feet == null || ex.y <= feet + 1.6)) return ex; // alto da muralha
    const c = this.cellAt(x, z); if (!c || !c.roadGrid) return ex || null;
    const lx = this._lx, lz = this._lz, a = c.roadGrid.get(Math.floor(lx / RC) * 4096 + Math.floor(lz / RC)); if (!a) return ex || null;
    let walk = null, road = null;
    const pick = (cur, y) => cur == null || (y <= feet + 0.9 ? cur.y > feet + 0.9 || y > cur.y : cur.y > feet + 0.9 && y < cur.y);
    for (const i of a) {
      const sg = c.segs[i]; if (sg.rail) continue;
      const floor=pavement(sg,lx,lz);
      if(floor!=null) {
        if(feet==null) return {y:floor,kind:'road',bridge:sg.br};
        if(pick(road,floor)) road={y:floor,kind:'road',bridge:sg.br};
        continue;
      }
      if(!sg.swL && !sg.swR) continue;
      for(let side=0;side<2;side++) {
        const pieces=side?sg.swR:sg.swL;
        if(!pieces) continue;
        const y=sidewalkHeight(c.chunks[pieces.chunk].walkPositions,pieces,lx,lz);
        if(y!=null && (feet==null || pick(walk,y))) walk={y,kind:'walk'};
      }
    }
    if (road && walk) { const rOk = road.y <= feet + 0.9, wOk = walk.y <= feet + 0.9; if (wOk && (!rOk || walk.y > road.y + 0.5)) road = walk; } // pista ganha da calçada no mesmo nível
    return road || walk || ex || null;
  }
  buildChunk(c, ch, fine = true) {
    ch.redo = false;
    const f = this.frame, T = this.terrain;
    const ax = f.mercToLocalX(c.amx), az = f.mercToLocalZ(c.amy), sc = f.k / c.k;
    const probe = T.heightAt(ax + ch.cx * sc, az + ch.cz * sc);
    if (!probe.ok || probe.z < 13) { T.needElev(ax + ch.cx * sc, az + ch.cz * sc); return; }
    const H = (x, z) => T.heightAt(ax + x * sc, az + z * sc).h;
    const rnd = mulberry(c.x * 31 + c.y * 17 + Math.round(ch.cx));
    // paredes (+ portas, calhas, muros) num mesh; telhados em outro: dois materiais, dois draw calls por quarteirão
    const wp = [], wc = [], wu = [], wt = [], rp = [], rc = [], rt = [], items = [];
    const wtri = (a, b, d, col) => { wp.push(a[0], a[1], a[2], b[0], b[1], b[2], d[0], d[1], d[2]); for (let v = 0; v < 3; v++) { wc.push(col[0], col[1], col[2]); wu.push(-1, -1); } wt.push(a[0] * 0.3 + a[2] * 0.3, a[1] * 0.33, b[0] * 0.3 + b[2] * 0.3, b[1] * 0.33, d[0] * 0.3 + d[2] * 0.3, d[1] * 0.33); };
    const wquad = (a, b, d, e, col) => { wtri(a, b, d, col); wtri(a, d, e, col); };
    // caixa orientada (eixo u = (ux, uz)): 12 triângulos
    const wbox = (cx, y0, cz, hl, y1, ht, ux, uz, col) => {
      const P = (su, y, sv) => [cx + ux * hl * su - uz * ht * sv, y, cz + uz * hl * su + ux * ht * sv];
      const b = [P(-1, y0, -1), P(1, y0, -1), P(1, y0, 1), P(-1, y0, 1)], t = [P(-1, y1, -1), P(1, y1, -1), P(1, y1, 1), P(-1, y1, 1)];
      for (let i = 0; i < 4; i++) wquad(b[i], b[(i + 1) % 4], t[(i + 1) % 4], t[i], col);
      wquad(t[0], t[1], t[2], t[3], col);
    };
    let ax0 = 1, az0 = 0;
    const rtri = (a, b, d, col, sh) => { rp.push(a[0], a[1], a[2], b[0], b[1], b[2], d[0], d[1], d[2]); for (const q of [a, b, d]) { rc.push(col[0] * sh, col[1] * sh, col[2] * sh); rt.push((q[0] * ax0 + q[2] * az0) / 1.6, (-q[0] * az0 + q[2] * ax0) / 1.6 + q[1] * 0.4); } };
    const gut = lin(0.42, 0.43, 0.45);
    ch.recs.forEach((r, bi) => {
      const rnd = mulberry((Math.round(r.cx * 7) * 73856093) ^ (Math.round(r.cz * 7) * 19349663) ^ (c.x * 83492791 + c.y)); // sorteio próprio de cada casa: a mesma casa sai sempre igual
      const outer = r.rings[0], N = outer.length;
      let gmin = Infinity, gmax = -Infinity, x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const p of outer) { const gh = H(p[0], p[1]); if (gh < gmin) gmin = gh; if (gh > gmax) gmax = gh; if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < z0) z0 = p[1]; if (p[1] > z1) z1 = p[1]; }
      if (r.stone) { // túmulo/ruína: bloco de pedra baixo, sem janelas, porta nem telhado
        const S = r.stone, sh2 = 0.88 + rnd() * 0.2, col = S.cor.map((v) => s2l(v) * sh2);
        // altura do mapa = topo acima do chão (como nas casas); a parte de prédio começa em minH (torre sobre o telhado)
        const hh = r.h > 0 ? Math.min(r.h, S.hmax) - r.minH : S.h[0] + rnd() * (S.h[1] - S.h[0]);
        if (!(hh > 0.3)) return;
        // o topo acompanha o chão (cada canto fica hh acima do chão ali): em declive não vira um paredão alto
        const tops = new Map(), topOf = (p) => { let t = tops.get(p); if (t == null) { t = H(p[0], p[1]) + hh + r.minH; tops.set(p, t); } return t; };
        const base = gmin - 1.5 + r.minH;
        let tsum = 0; for (const p of outer) tsum += topOf(p);
        const top = tsum / outer.length;
        for (let ri = 0; ri < r.rings.length; ri++) {
          const ring = r.rings[ri];
          // faces viradas para fora (para o lado de fora do contorno, ou para dentro do buraco): senão a sombra fica riscada
          let flip = false;
          for (let i = 0; i < ring.length; i++) {
            const a = ring[i], b = ring[(i + 1) % ring.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 0.3) continue;
            const px = (a[0] + b[0]) / 2 - ((b[1] - a[1]) / len) * 0.1, pz = (a[1] + b[1]) / 2 + ((b[0] - a[0]) / len) * 0.1;
            flip = ri === 0 ? inRing(ring, px, pz) : !inRing(ring, px, pz); break;
          }
          let u = 0;
          for (let i = 0; i < ring.length; i++) { // textura ao longo da parede (u = metros na parede, v = altura), sem janelas
            let a = ring[i], b = ring[(i + 1) % ring.length];
            const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
            if (flip) [a, b] = [b, a];
            const ta = topOf(a), tb = topOf(b), u0 = flip ? u + len : u, u1 = flip ? u : u + len;
            wp.push(a[0], base, a[1], b[0], base, b[1], b[0], tb, b[1], a[0], base, a[1], b[0], tb, b[1], a[0], ta, a[1]);
            for (let v = 0; v < 6; v++) { wc.push(col[0], col[1], col[2]); wu.push(-1, -1); }
            wt.push(u0 / 3, base / 3, u1 / 3, base / 3, u1 / 3, tb / 3, u0 / 3, base / 3, u1 / 3, tb / 3, u0 / 3, ta / 3);
            u += len;
          }
        }
        let tris = [];
        try { tris = THREE.ShapeUtils.triangulateShape(outer.map((p) => new THREE.Vector2(p[0], p[1])), r.rings.slice(1).map((q) => q.map((p) => new THREE.Vector2(p[0], p[1])))); } catch (e) { /* polígono inválido */ }
        const flat = r.rings.flat(), tc = col.map((v) => v * 1.06);
        for (const tr of tris) {
          const a = flat[tr[0]], d = flat[tr[2]]; let b = flat[tr[1]], e = d; if (!a || !b || !d) continue;
          if ((b[1] - a[1]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[1] - a[1]) < 0) { e = b; b = d; } // normal para cima
          wtri([a[0], topOf(a), a[1]], [b[0], topOf(b), b[1]], [e[0], topOf(e), e[1]], tc);
        }
        items.push({ t: 'p', ring: outer, x0, x1, z0, z1, y0: base, y1: top, tag: null, id: `ruin:${c.x}/${c.y}:${Math.round(r.cx * 2)}:${Math.round(r.cz * 2)}` });
        return;
      }
      // altura: a real quando existe; senão estimada pelo tamanho da construção, e no mínimo a do GBA (prédio alto que o
      // mapa não mede: gba.js, r.hg)
      let h = r.h;
      if (!(h > 0)) { h = r.area < 45 ? 2.8 + rnd() * 0.6 : r.area < 170 ? 3.3 + rnd() * 1.2 : r.area < 500 ? 4.5 + rnd() * 3 : 6 + rnd() * 5; if (r.hg > h) h = r.hg; }
      const base = gmin - 1.5 + r.minH, top = Math.min(gmax, gmin + 4) + h;
      const sh = 0.94 + rnd() * 0.12; // variação pequena de tom entre construções da mesma cor
      // prédio = alto (4+ andares), grande (galpão, loja) ou parte de prédio; o resto é casa
      const predio = h >= 12 || r.area >= 700 || r.minH > 0;
      const glass = predio && rnd() < (h > 45 ? 0.65 : h > 22 ? 0.2 : 0);
      const fc = !predio ? pickW(HOUSE, rnd()) : glass ? GLASS[Math.floor(rnd() * GLASS.length)] : GRAYS[Math.floor(rnd() * GRAYS.length)];
      const wcol = [fc[0] * sh, fc[1] * sh, fc[2] * sh];
      const pitched = r.rings.length === 1 && r.area < 420 && h < 13 && r.minH === 0 && N <= 8; // casa com telhado inclinado
      let rcol = this.snowRoof ? [0.62, 0.66, 0.72] : pitched ? (rnd() < 0.62 ? ROOF_CER[Math.floor(rnd() * ROOF_CER.length)] : ROOF_GRAY[Math.floor(rnd() * ROOF_GRAY.length)]) : ROOF_FLAT[Math.floor(rnd() * ROOF_FLAT.length)];
      const uo = Math.floor(rnd() * 500) * 2.9;
      for (const ring of r.rings) { // paredes com janelas
        let u = uo;
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i], b = ring[(i + 1) % ring.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
          wp.push(a[0], base, a[1], b[0], base, b[1], b[0], top, b[1], a[0], base, a[1], b[0], top, b[1], a[0], top, a[1]);
          const v0 = base - (gmin + r.minH), v1 = top - (gmin + r.minH);
          if (glass) { const g0 = -2000 - v0, g1 = -2000 - v1; wu.push(u, g0, u + len, g0, u + len, g1, u, g0, u + len, g1, u, g1); } // fachada de vidro (marcada com y < -1000)
          else wu.push(u, v0, u + len, v0, u + len, v1, u, v0, u + len, v1, u, v1);
          wt.push(u / 3, v0 / 3, (u + len) / 3, v0 / 3, (u + len) / 3, v1 / 3, u / 3, v0 / 3, (u + len) / 3, v1 / 3, u / 3, v1 / 3);
          for (let v = 0; v < 6; v++) wc.push(wcol[0], wcol[1], wcol[2]);
          u += len;
        }
      }
      // eixo do telhado = aresta mais longa
      let li = 0, ll = 0; for (let i = 0; i < N; i++) { const a = outer[i], b = outer[(i + 1) % N], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > ll) { ll = l; li = i; } }
      ax0 = (outer[(li + 1) % N][0] - outer[li][0]) / (ll || 1); az0 = (outer[(li + 1) % N][1] - outer[li][1]) / (ll || 1);
      let roofTop = top;
      const small = r.rings.length === 1 && r.area < 420 && h < 13 && r.minH === 0;
      if (small && N <= 8) {
        // beiral: o telhado avança 40 cm além das paredes; calha cinza na borda e um cano de descida
        const EV = outer.map((p) => { const dx = p[0] - r.cx, dz = p[1] - r.cz, l = Math.hypot(dx, dz) || 1; return [p[0] + (dx / l) * 0.4, top - 0.05, p[1] + (dz / l) * 0.4]; });
        if (fine) { for (let i = 0; i < N; i++) { const a = EV[i], b = EV[(i + 1) % N]; wquad([a[0], a[1] - 0.14, a[2]], [b[0], b[1] - 0.14, b[2]], b, a, gut); }
          const cp = EV[0]; wbox(cp[0], gmin - 0.3, cp[2], 0.045, top - 0.1, 0.045, 1, 0, gut); }
        if (N === 4) { // duas águas com cumeeira no eixo maior
          const l1 = Math.hypot(outer[(li + 2) % 4][0] - outer[(li + 1) % 4][0], outer[(li + 2) % 4][1] - outer[(li + 1) % 4][1]);
          const q = [EV[li], EV[(li + 1) % 4], EV[(li + 2) % 4], EV[(li + 3) % 4]];
          const rh = Math.min(3.6, l1 * 0.3 + 0.4), ins = Math.min(l1 * 0.45, ll * 0.3) / (ll || 1);
          const mA = [(q[0][0] + q[3][0]) / 2, (q[0][2] + q[3][2]) / 2], mB = [(q[1][0] + q[2][0]) / 2, (q[1][2] + q[2][2]) / 2];
          const A = [mA[0] + (mB[0] - mA[0]) * ins, top + rh, mA[1] + (mB[1] - mA[1]) * ins], Bq = [mB[0] + (mA[0] - mB[0]) * ins, top + rh, mB[1] + (mA[1] - mB[1]) * ins];
          rtri(q[0], q[1], Bq, rcol, 1); rtri(q[0], Bq, A, rcol, 1); rtri(q[2], q[3], A, rcol, 0.84); rtri(q[2], A, Bq, rcol, 0.84); rtri(q[1], q[2], Bq, rcol, 0.92); rtri(q[3], q[0], A, rcol, 0.92);
          roofTop = top + rh * 0.5;
          if (rnd() < 0.25 && fine) wbox(A[0] + (Bq[0] - A[0]) * 0.3, top + rh * 0.4, A[2] + (Bq[2] - A[2]) * 0.3, 0.28, top + rh + 0.55, 0.28, ax0, az0, lin(0.5, 0.31, 0.25)); // chaminé
        } else {
          const rh = Math.min(3.4, Math.sqrt(r.area) * 0.2 + 0.6);
          for (let i = 0; i < N; i++) rtri(EV[i], EV[(i + 1) % N], [r.cx, top + rh, r.cz], rcol, 0.85 + (i % 2) * 0.15);
          roofTop = top + rh * 0.4;
        }
      } else {
        const flat = r.rings.flat();
        let tris = [];
        try { tris = THREE.ShapeUtils.triangulateShape(outer.map((p) => new THREE.Vector2(p[0], p[1])), r.rings.slice(1).map((q) => q.map((p) => new THREE.Vector2(p[0], p[1])))); } catch (e) { /* polígono inválido */ }
        for (const tr of tris) { const a = flat[tr[0]], b = flat[tr[1]], d = flat[tr[2]]; if (a && b && d) rtri([a[0], top, a[1]], [b[0], top, b[1]], [d[0], top, d[1]], rcol, 0.9); }
        for (let i = 0; i < N; i++) { const a = outer[i], b = outer[(i + 1) % N]; wquad([a[0], top, a[1]], [b[0], top, b[1]], [b[0], top + 0.45, b[1]], [a[0], top + 0.45, a[1]], [wcol[0] * 0.9, wcol[1] * 0.9, wcol[2] * 0.9]); } // platibanda
        roofTop = top;
      }
      // porta: na parede mais próxima de uma rua (ou na mais longa), com batente e degrau
      let door = null;
      if (r.minH === 0 && r.rings.length === 1) {
        let best = Infinity, bi2 = -1;
        for (let i = 0; i < N; i++) { const a = outer[i], b = outer[(i + 1) % N], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1.7) continue; const d = this.roadDist(c, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, -1, 3); const sc2 = d === Infinity ? 1e6 - l : d; if (sc2 < best) { best = sc2; bi2 = i; } }
        if (bi2 >= 0) {
          const a = outer[bi2], b = outer[(bi2 + 1) % N], l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
          const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2; let nx = uz, nz = -ux;
          if (inRing(outer, mx + nx * 0.3, mz + nz * 0.3)) { nx = -nx; nz = -nz; }
          const gy = H(mx, mz), dcol = DOORS[Math.floor(rnd() * DOORS.length)], fr = lin(0.82, 0.8, 0.76);
          const Q = (su, y, off) => [mx + ux * su + nx * off, y, mz + uz * su + nz * off];
          wquad(Q(-0.47, gy, 0.06), Q(0.47, gy, 0.06), Q(0.47, gy + 2.05, 0.06), Q(-0.47, gy + 2.05, 0.06), dcol);
          if (fine) { wquad(Q(-0.6, gy, 0.035), Q(0.6, gy, 0.035), Q(0.6, gy + 2.2, 0.035), Q(-0.6, gy + 2.2, 0.035), fr);
            wbox(mx + nx * 0.3, gy - 0.3, mz + nz * 0.3, 0.7, gy + 0.14, 0.3, ux, uz, lin(0.55, 0.54, 0.52)); }
          door = [mx + nx * 0.95, mz + nz * 0.95, gy + 1];
        }
      }
      items.push({ t: 'p', ring: outer, x0, x1, z0, z1, y0: base, y1: roofTop, tag: door ? 'house' : null, id: `house:${c.x}/${c.y}:${Math.round(r.cx * 2)}:${Math.round(r.cz * 2)}`, ax: door ? door[0] : r.cx, az: door ? door[1] : r.cz, ay: door ? door[2] : gmin + 1 });
      // muro baixo de quintal em parte das casas, com portão voltado para a porta
      if (small && door && r.area > 35 && rnd() < 0.3 && fine) {
        let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
        for (const p of outer) { const u = p[0] * ax0 + p[1] * az0, v = -p[0] * az0 + p[1] * ax0; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
        const m = 2.2 + rnd() * 1.6; u0 -= m; u1 += m; v0 -= m; v1 += m;
        const W = (u, v) => [u * ax0 - v * az0, u * az0 + v * ax0];
        const cor = [W(u0, v0), W(u1, v0), W(u1, v1), W(u0, v1)];
        const free = (x, z) => this.roadDist(c, x, z, -1, 2) > 0.4 + SW && !ch.recs.some((o, oi) => oi !== bi && inRing(o.rings[0], x, z));
        let okW = true;
        for (let i = 0; i < 4 && okW; i++) for (const t of [0, 0.25, 0.5, 0.75]) { const a = cor[i], b = cor[(i + 1) % 4]; if (!free(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)) { okW = false; break; } }
        if (okW) {
          const mcol = [wcol[0] * 0.88, wcol[1] * 0.88, wcol[2] * 0.86];
          for (let i = 0; i < 4; i++) {
            const a = cor[i], b = cor[(i + 1) % 4], l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
            // portão: vão de 1,8 m no trecho do lado da porta mais próximo dela
            const td = ((door[0] - a[0]) * ux + (door[1] - a[1]) * uz) / l, dd = Math.abs(-(door[0] - a[0]) * uz + (door[1] - a[1]) * ux);
            const parts = td > 0.1 && td < 0.9 && dd < m + 1.2 ? [[0, td - 0.9 / l], [td + 0.9 / l, 1]] : [[0, 1]];
            for (const [t0, t1] of parts) {
              if (t1 - t0 < 0.02) continue;
              const cx = a[0] + (b[0] - a[0]) * (t0 + t1) / 2, cz = a[1] + (b[1] - a[1]) * (t0 + t1) / 2, hl = l * (t1 - t0) / 2, gy = H(cx, cz);
              wbox(cx, gy - 0.5, cz, hl, gy + 1.15, 0.07, ux, uz, mcol);
              items.push({ t: 'b', x: cx, z: cz, hx: hl, hz: 0.09, c: ux, s: uz, y0: gy - 0.5, y1: gy + 1.15, tag: 'wall', id: `wall:${c.x}/${c.y}:${Math.round(cx * 2)}:${Math.round(cz * 2)}`, ax: cx, az: cz, ay: gy + 0.8 });
            }
          }
        }
      }
    });
    if (!wp.length) { ch.empty = true; return; }
    const mkm = (P, C, U, mat, extra) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); if (extra) g.setAttribute('wuv', new THREE.Float32BufferAttribute(extra, 2)); g.computeVertexNormals(); g.computeBoundingSphere(); const m = this.mesh(g, mat, true); c.meshes.push(m); this.group.add(m); return m; };
    ch.mesh = mkm(wp, wc, wt, 'wall', wu);
    ch.roof = rp.length ? mkm(rp, rc, rt, 'roof') : null;
    ch.fp = items; ch.fine = fine;
    if (this.physics) ch.pg = this.physics.addGroup(c.amx, c.amy, c.k, tileSize(DZ) * c.k, items);
    this.onChunkBuilt?.(c, ch);
  }
  // cidades conhecidas ao redor (para as corridas)
  cities() {
    const out = new Map();
    for (const c of this.cells.values()) if (c.z === 9) for (const l of c.labels) if (l.cls === 'city' || l.cls === 'town') out.set(l.name, l);
    return [...out.values()];
  }
  hideLabels() { for (const p of this.pool) if (p.lab) { p.el.style.display = 'none'; p.lab = null; } }
  updateLabels(C, camAlt) {
    if (!this.labelsOn || !this.labelEl) { this.hideLabels(); return; }
    const f = this.frame, cam = this.camera, W = window.innerWidth, Hh = window.innerHeight, v = this.v;
    const project = (l) => {
      const dx = f.mercToLocalX(l.mx) - C.x, dz = f.mercToLocalZ(l.my) - C.z;
      const d = Math.hypot(dx, dz);
      if (l.h == null || (this.tick % 120 === 0 && !l.hok)) { const g = this.terrain.heightAt(dx + C.x, dz + C.z); l.h = Math.max(g.ok ? g.h : 0, l.ele || 0); l.hok = g.ok; }
      const y = l.h + (l.cls === 'peak' ? 25 : 35) + d * 0.012 - (d * d) / (2 * RE);
      v.set(dx, y, dz);
      l.d = Math.hypot(d, y - camAlt);
      v.applyMatrix4(cam.matrixWorldInverse);
      if (v.z > -1) return false;
      v.applyMatrix4(cam.projectionMatrix);
      l.sx = (v.x * 0.5 + 0.5) * W; l.sy = (-v.y * 0.5 + 0.5) * Hh;
      return l.sx > 40 && l.sx < W - 40 && l.sy > 50 && l.sy < Hh - 90;
    };
    if (this.tick % 12 === 0) {
      const cand = [];
      const seen = new Set();
      const groups = [...this.cells.values()]; groups.push({ z: 0, labels: this.extraLabels });
      for (const c of groups) for (const l of c.labels) {
        if (camAlt > 60000 && c.z > 5) continue;
        if (seen.has(l.name)) continue;
        // no chão só aparecem os nomes de perto; quanto mais alto, mais longe se enxerga
        if (!project(l) || l.d > Math.min(l.range, 2500 + this.agl * 70) || l.d < 60) continue;
        seen.add(l.name);
        l.score = (WEIGHT[l.cls] || 1) * (1 - l.d / l.range) + (10 - Math.min(l.rank, 10)) * 0.05;
        cand.push(l);
      }
      cand.sort((a, b) => b.score - a.score);
      const chosen = [];
      for (const l of cand) {
        if (chosen.length >= this.pool.length) break;
        if (chosen.some((o) => Math.abs(o.sx - l.sx) < 130 && Math.abs(o.sy - l.sy) < 26)) continue;
        chosen.push(l);
      }
      const set = new Set(chosen);
      for (const p of this.pool) if (p.lab && !set.has(p.lab)) { p.el.style.display = 'none'; p.lab.slot = null; p.lab = null; }
      for (const l of chosen) {
        if (l.slot) continue;
        const p = this.pool.find((q) => !q.lab); if (!p) break;
        p.lab = l; l.slot = p; p.el.textContent = (l.cls === 'peak' ? '▲ ' : '') + l.name; p.el.className = 'wl wl-' + l.cls; p.el.style.display = 'block';
      }
    }
    for (const p of this.pool) {
      const l = p.lab; if (!l) continue;
      if (!project(l)) { p.el.style.opacity = 0; continue; }
      p.el.style.transform = `translate(${l.sx.toFixed(1)}px, ${l.sy.toFixed(1)}px) translate(-50%, -100%)`;
      p.el.style.opacity = clamp(1.6 * (1 - l.d / l.range) + 0.25, 0, 1).toFixed(2);
    }
  }
}
