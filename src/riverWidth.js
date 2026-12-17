// Largura dos rios, canais e córregos que no mapa são só uma linha (sem o contorno da água).
//
// Ordem de preferência, ponto a ponto da linha:
//  1. contorno mapeado: o rio já tem o polígono da água; a faixa continua como antes (estreita, por baixo dele)
//  2. largura registrada no OpenStreetMap (tag width), buscada no Overpass por região (~20 km)
//  3. estimativa pelo tipo e pelo porte do rio. O porte é o menor zoom em que o rio aparece no mapa (OpenMapTiles):
//     no zoom 6 só entram os rios principais do continente, no 8 os rios grandes regionais, no 9 os rios médios com
//     nome, no 12 todos. Calibrado com ~240 rios de 66 regiões do mundo que têm o contorno mapeado (largura medida no
//     polígono, só no eixo do rio): mediana zoom 6 = 324 m (p10 61), zoom 8 = 108 m (p10 46), só no 9 = 43 m (p25 20),
//     com nome só de perto = 28 m (p25 15), canal = 23 m (p25 12). Onde o rio é só uma linha ele quase sempre é mais
//     estreito do que onde já tem contorno (ninguém desenhou as margens), então a estimativa fica perto do p10–p25.
//     Medições e conferência com foto de satélite: tests/geo/auditoria/RIOS.md
import { tileMinX, tileMaxY } from './geo.js';

// largura total (m)
export const EST = { grande: 80, medio: 50, regional: 25, pequeno: 14, semNome: 10, canal: 12, corrego: 3 };
// largura de antes (m): usada onde o rio tem o contorno mapeado, para não mexer nas margens
export const LEGACY = { river: 10, canal: 8, stream: 2.6 };

export function parseWidth(raw, max = 400) {
  if (raw == null) return null;
  const m = String(raw).trim().match(/^(\d+(?:[.,]\d+)?)\s*(m|ft|')?$/i);
  if (!m) return null;
  const v = Number(m[1].replace(',', '.')) * (m[2] && m[2].toLowerCase() !== 'm' ? 0.3048 : 1);
  return v >= 0.4 && v <= max ? v : null;
}

// porte: 'grande' (já no zoom 6), 'medio' (no 8), 'regional' (no 9), 'pequeno' (com nome, só de perto), 'semNome'
export function porte(name, big, mid, reg) {
  if (!name) return 'semNome';
  if (big && big.has(name)) return 'grande';
  if (mid && mid.has(name)) return 'medio';
  if (reg && reg.has(name)) return 'regional';
  return 'pequeno';
}

export function estimate(props, rank) {
  const cl = props.class;
  if (cl === 'river') return EST[rank || 'semNome'];
  if (cl === 'canal') return EST.canal;
  if (cl === 'stream') return EST.corrego;
  return 0;
}

export function legacy(props) {
  const w = parseWidth(props.width, 160) ?? parseWidth(props.est_width, 160);
  return w ?? LEGACY[props.class] ?? 0;
}

// distância do ponto ao segmento
function segDist(px, pz, ax, az, bx, bz) {
  const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * ex + (pz - az) * ez) / l2)) : 0;
  return Math.hypot(px - ax - ex * t, pz - az - ez * t);
}

/**
 * Meia-largura em cada vértice das linhas de uma feição.
 * lines: [[x,z],...] em metros locais da célula; reg: [{pts:[[x,z]...], w, name}] larguras registradas na mesma escala;
 * inside(x,z): o ponto está dentro de um polígono de água mapeado. Devolve {hw: [Float32Array por linha], src: contagem}
 */
export function halfWidths(lines, props, { rank, reg, inside } = {}) {
  const src = { contorno: 0, registrada: 0, estimada: 0 };
  const est = estimate(props, rank), old = legacy(props);
  if (!est && !old) return { hw: lines.map((l) => new Float32Array(l.length)), src };
  // a própria feição já traz a largura (outras fontes de mapa): vale como registrada
  const own = parseWidth(props.width) ?? parseWidth(props.est_width);
  const hw = lines.map((line) => {
    const out = new Float32Array(line.length);
    for (let i = 0; i < line.length; i++) {
      const [x, z] = line[i];
      if (inside && inside(x, z)) { out[i] = old / 2; src.contorno++; continue; }
      let w = own;
      if (w == null && reg && reg.length) {
        let best = Infinity;
        for (const r of reg) {
          if (props.name && r.name && r.name !== props.name) continue;
          const near = Math.max(20, r.w / 2 + 10);
          for (let j = 1; j < r.pts.length; j++) {
            const d = segDist(x, z, r.pts[j - 1][0], r.pts[j - 1][1], r.pts[j][0], r.pts[j][1]);
            if (d < near && d < best) { best = d; w = r.w; }
          }
        }
      }
      if (w != null) { out[i] = w / 2; src.registrada++; }
      else { out[i] = est / 2; src.estimada++; }
    }
    return out;
  });
  return { hw, src };
}

// ---------------- larguras registradas no OpenStreetMap (Overpass), por região ----------------
const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
const RZ = 11; // região de ~20 km
export class RegisteredWidths {
  constructor() { this.tiles = new Map(); this.inflight = 0; this.server = 0; this.next = 0; this.fails = 0; }
  key(z, x, y) { const d = z - RZ; return d >= 0 ? `${x >> d}/${y >> d}` : null; }
  // estado da região da célula (z, x, y): 'ok' | 'fail' | 'loading'; dispara o pedido se preciso
  want(z, x, y) {
    const k = this.key(z, x, y); if (!k) return 'fail';
    let t = this.tiles.get(k);
    if (!t) {
      if (this.inflight > 0 || performance.now() < this.next) return 'loading';
      t = { state: 'loading', ways: [] }; this.tiles.set(k, t);
      const [rx, ry] = k.split('/').map(Number); this.load(t, rx, ry);
    }
    return t.state;
  }
  ways(z, x, y) { const t = this.tiles.get(this.key(z, x, y)); return t && t.state === 'ok' ? t.ways : []; }
  async load(t, x, y) {
    this.inflight++;
    const deg = (m) => (m / 6378137) * 57.29578, lat = (my) => (2 * Math.atan(Math.exp(my / 6378137)) - Math.PI / 2) * 57.29578;
    const w = deg(tileMinX(RZ, x)), e = deg(tileMinX(RZ, x + 1)), n = lat(tileMaxY(RZ, y)), s = lat(tileMaxY(RZ, y + 1));
    const q = `[out:json][timeout:15];way["waterway"~"^(river|canal|stream)$"]["width"](${s.toFixed(5)},${w.toFixed(5)},${n.toFixed(5)},${e.toFixed(5)});out tags geom qt 2000;`;
    try {
      const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 20000);
      const r = await fetch(SERVERS[this.server], { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ctl.signal });
      clearTimeout(to);
      if (!r.ok) throw new Error('overpass ' + r.status);
      const d = await r.json();
      for (const el of d.elements || []) {
        const wd = parseWidth(el.tags && el.tags.width); if (!wd || !el.geometry) continue;
        // guarda em Mercator (m); a célula converte para as coordenadas locais dela
        t.ways.push({ w: wd, name: el.tags.name || null, merc: el.geometry.map((g) => [g.lon * 111319.49079327357, Math.log(Math.tan(Math.PI / 4 + (g.lat * Math.PI) / 360)) * 6378137]) });
      }
      t.state = 'ok'; this.fails = 0; this.next = performance.now() + 1500;
    } catch (e) {
      t.state = 'fail'; this.fails++; this.server = (this.server + 1) % SERVERS.length;
      this.next = performance.now() + Math.min(3000 * this.fails, 30000);
    } finally { this.inflight--; }
  }
}

// converte as larguras registradas para as coordenadas locais da célula (x para leste, z para o sul, em metros do jogo)
export function toCell(ways, amx, amy, k, size) {
  const out = [], mg = 200;
  for (const wy of ways) {
    const pts = wy.merc.map(([mx, my]) => [(mx - amx) * k, (amy - my) * k]);
    if (pts.every((p) => p[0] < -mg || p[0] > size + mg || p[1] < -mg || p[1] > size + mg)) continue;
    out.push({ pts, w: wy.w, name: wy.name });
  }
  return out;
}
