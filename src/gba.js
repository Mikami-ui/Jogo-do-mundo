// Alturas de prédio do GlobalBuildingAtlas (GBA LoD1, Universidade Técnica de Munique: Zhu et al. 2025, Earth System
// Science Data 17, 6647; licença CC BY-NC 4.0 — uso não comercial, com crédito) para os prédios que o mapa (Overture /
// OpenStreetMap) não mede. Sem isso a altura sai de um chute pela área da planta (até ~11 m), e uma cidade inteira de
// torres (Balneário Camboriú, Boa Viagem, Buenos Aires) ficava baixinha.
//
// Lê o Parquet do Source Cooperative por pedaços (HTTP Range), sem baixar o arquivo de ~1 GB: o rodapé do arquivo de
// 5° × 5° (0,6–1,1 MB, uma vez por região) e só as colunas height e bbox dos grupos de 16.384 linhas que cruzam a célula
// (~0,4 MB cada; o arquivo é ordenado no espaço, então 2 a 7 grupos por célula de 2,4 km). O contorno não é baixado: o
// prédio do mapa casa com a menor caixa do GBA que contém o centro dele (o mesmo que casar pelos contornos em >90% dos
// casos; quando difere, a altura difere ~1 m — tests/geo/auditoria/predios/validacao/caixa.py).
//
// O GBA achata prédio alto (dá ~0,4–0,7× a altura do mapa) e não ganha do chute nos baixos. Validada contra a altura do
// mapa onde ela existe (tests/geo/auditoria/predios/PREDIOS.md), a regra híbrida — GBA ≥ 12 m → máx(1,4 × GBA, chute);
// senão fica o chute — leva o erro dos prédios altos de 24,8 para 15,7 m em 12 cidades, com este código, e quase não
// muda as casas (2,3 → 2,5 m).
import { parquetMetadataAsync, parquetRead } from 'hyparquet';
import { decompress } from 'fzstd';
import { fetchBytes, netFail } from './net.js';

export const GBA_URL = 'https://data.source.coop/tge-labs/globalbuildingatlas-lod1/';
export const GBA_REGRA = { min: 12, fator: 1.4 };
// altura mínima que o GBA impõe ao prédio (0: nada a mudar, fica o chute pela área)
export const gbaPiso = (hg) => (hg >= GBA_REGRA.min ? hg * GBA_REGRA.fator : 0);
// prédio do mapa que pode receber a altura do GBA: sem altura, no chão, não é ruína/túmulo, e grande o bastante para
// poder ser prédio alto (as menores que isso nunca passaram de 12 m no GBA das 10 cidades)
export const gbaQuer = (r) => !(r.h > 0) && !r.stone && !(r.minH > 0) && r.area >= 100;

// arquivo de 5° × 5° do ponto: oeste/norte/leste/sul, ex. w055_s25_w050_s30 = longitude -55..-50, latitude -25..-30
const lonTag = (v) => (v >= 0 ? 'e' : 'w') + String(Math.abs(v)).padStart(3, '0');
const latTag = (v) => (v >= 0 ? 'n' : 's') + String(Math.abs(v)).padStart(2, '0');
export function gbaFile(lon, lat) {
  const x0 = Math.floor(lon / 5) * 5, y1 = Math.floor(lat / 5) * 5 + 5;
  return `${lonTag(x0)}_${latTag(y1)}_${lonTag(x0 + 5)}_${latTag(y1 - 5)}.parquet`;
}

// caixas do GBA (lon/lat) numa grade sobre a área pedida; match: altura da menor caixa que contém o ponto (-1: nenhuma)
export class GBAIndex {
  constructor(lon0, lat0, lon1, lat1, N = 64) {
    this.x0 = lon0; this.y0 = lat0; this.N = N; this.sx = N / (lon1 - lon0); this.sy = N / (lat1 - lat0);
    this.g = new Map(); this.b = []; this.n = 0;
  }
  add(x0, y0, x1, y1, h) {
    const N = this.N, i0 = Math.floor((x0 - this.x0) * this.sx), i1 = Math.floor((x1 - this.x0) * this.sx);
    const j0 = Math.floor((y0 - this.y0) * this.sy), j1 = Math.floor((y1 - this.y0) * this.sy);
    if (i1 < 0 || j1 < 0 || i0 >= N || j0 >= N || !(h >= 0)) return;
    const id = this.n++; this.b.push(x0, y0, x1, y1, h, (x1 - x0) * (y1 - y0));
    for (let j = Math.max(j0, 0); j <= Math.min(j1, N - 1); j++) for (let i = Math.max(i0, 0); i <= Math.min(i1, N - 1); i++) {
      const k = j * N + i; let L = this.g.get(k); if (!L) this.g.set(k, (L = [])); L.push(id);
    }
  }
  // grupo lido do arquivo: caixas relativas à origem (ox, oy) do grupo, em Float32
  addGroup(q) { const { ox, oy, b, h } = q; for (let i = 0; i < h.length; i++) this.add(ox + b[4 * i], oy + b[4 * i + 1], ox + b[4 * i + 2], oy + b[4 * i + 3], h[i]); }
  match(lon, lat) {
    const i = Math.floor((lon - this.x0) * this.sx), j = Math.floor((lat - this.y0) * this.sy);
    if (i < 0 || j < 0 || i >= this.N || j >= this.N) return -1;
    const L = this.g.get(j * this.N + i); if (!L) return -1;
    let best = -1, ba = Infinity; const B = this.b;
    for (const id of L) { const o = id * 6; if (B[o] <= lon && B[o + 2] >= lon && B[o + 1] <= lat && B[o + 3] >= lat && B[o + 5] < ba) { ba = B[o + 5]; best = B[o + 4]; } }
    return best;
  }
}

// sem passar a saída: o fzstd compara o buffer de saída com 1 (`w == 1`), o que vira um texto do buffer inteiro (~10 ms por página)
const ZSTD = { ZSTD: (inp) => decompress(inp) };
const ab = (u8) => u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.length);
const TAIL = 1 << 20; // o rodapé cabe nisso na maioria dos arquivos; se não, o hyparquet pede o resto

export class GBA {
  constructor({ maxGroups = 24, maxGroupsCell = 8, get = fetchBytes, tail = TAIL } = {}) {
    this.files = new Map(); this.groups = new Map(); this.max = maxGroups; this.maxCell = maxGroupsCell; this.get = get; this.tail = tail;
    this.bytes = 0; // baixados até agora (para medir o custo no celular)
  }
  async range(url, r) { const q = await this.get(url, 20000, r); this.bytes += q.bytes.length; return q; }
  // rodapé do arquivo: caixa e linhas de cada grupo. null = não existe (mar, região sem prédio)
  arquivo(fn) {
    let p = this.files.get(fn);
    if (!p) {
      p = this.abre(fn).catch((e) => { if (!e.permanent) this.files.delete(fn); else return null; throw e; });
      this.files.set(fn, p);
    }
    return p;
  }
  async abre(fn) {
    const url = GBA_URL + fn, t = await this.range(url, 'bytes=-' + this.tail);
    const total = +String(t.range || '').split('/')[1];
    if (!(total > 0)) throw netFail('sem Content-Range', false);
    const tail = ab(t.bytes), t0 = total - tail.byteLength;
    const file = { byteLength: total, slice: async (a, b = total) => (a >= t0 ? tail.slice(a - t0, b - t0) : ab((await this.range(url, `bytes=${a}-${b - 1}`)).bytes)) };
    const md = await parquetMetadataAsync(file, { initialFetchSize: tail.byteLength });
    const G = []; let row = 0;
    for (const rg of md.row_groups) {
      const st = (p) => rg.columns.find((c) => c.meta_data?.path_in_schema.join('.') === p)?.meta_data?.statistics || {};
      const n = Number(rg.num_rows);
      G.push({ x0: Number(st('bbox.xmin').min_value), y0: Number(st('bbox.ymin').min_value), x1: Number(st('bbox.xmax').max_value), y1: Number(st('bbox.ymax').max_value), r0: row, r1: row + n });
      row += n;
      for (const c of rg.columns) if (c.meta_data) c.meta_data.statistics = undefined; // solta as estatísticas (as do contorno são quase todo o rodapé)
    }
    // o rodapé só serve até ler os grupos; o resto do arquivo é buscado por pedaços
    return { url, file: { byteLength: total, slice: (a, b = total) => (a >= t0 ? Promise.resolve(tail.slice(a - t0, b - t0)) : file.slice(a, b)) }, md, G };
  }
  // colunas height e bbox de um grupo (guardado: as células vizinhas usam os mesmos grupos)
  grupo(F, gi) {
    const key = F.url + '#' + gi; let p = this.groups.get(key);
    if (p) { this.groups.delete(key); this.groups.set(key, p); return p; }
    p = (async () => {
      const g = F.G[gi]; let rows = [];
      await parquetRead({ file: F.file, metadata: F.md, columns: ['height', 'bbox'], rowStart: g.r0, rowEnd: g.r1, compressors: ZSTD, onComplete: (r) => { rows = r; } });
      const n = rows.length, b = new Float32Array(n * 4), h = new Float32Array(n);
      const ox = n ? rows[0][1].xmin : 0, oy = n ? rows[0][1].ymin : 0; // origem do grupo: Float32 relativo (~1 mm), não absoluto (~1 m)
      for (let i = 0; i < n; i++) { const [hh, q] = rows[i]; h[i] = hh ?? -1; b[4 * i] = q.xmin - ox; b[4 * i + 1] = q.ymin - oy; b[4 * i + 2] = q.xmax - ox; b[4 * i + 3] = q.ymax - oy; }
      return { ox, oy, b, h };
    })();
    p.catch(() => this.groups.delete(key));
    this.groups.set(key, p);
    while (this.groups.size > this.max) this.groups.delete(this.groups.keys().next().value);
    return p;
  }
  // índice das caixas do GBA na área (lon/lat). null: área com grupos demais (dados demais para uma célula)
  async caixa(lon0, lat0, lon1, lat1) {
    const fns = new Set();
    for (const lo of [lon0, lon1]) for (const la of [lat0, lat1]) fns.add(gbaFile(lo, la));
    const idx = new GBAIndex(lon0, lat0, lon1, lat1), sel = [];
    for (const fn of fns) {
      const F = await this.arquivo(fn); if (!F) continue;
      F.G.forEach((g, gi) => { if (g.x0 <= lon1 && g.x1 >= lon0 && g.y0 <= lat1 && g.y1 >= lat0) sel.push([F, gi]); });
    }
    if (sel.length > this.maxCell) return null;
    for (const [F, gi] of sel) idx.addGroup(await this.grupo(F, gi));
    idx.grupos = sel.length;
    return idx;
  }
}
