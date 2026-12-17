// Relevo do mundo: Mapterhorn (WebP sem perdas, codificação Terrarium, 512 px). A base é o Copernicus GLO-30 (30 m,
// o mundo todo, Antártida e Brasil inclusive), trocado pela fonte nacional onde ela existe (151 fontes, 0,5–20 m: EUA,
// Canadá, Europa, Japão, Austrália, Nova Zelândia, Islândia, Groenlândia… lista em download.mapterhorn.com/attribution.json).
// Comparação real com a Terrarium em 9 regiões do Brasil e 31 lugares do mundo (tests/geo/auditoria/RELEVO.md):
// mesma posição, sem o "mar falso" de 10–25 m na beira da praia, sem degraus na costa nem emendas retas, cânions
// inteiros, prédio não vira morro (Manhattan, Tóquio, Sydney), Islândia e Groenlândia sem os 30–65 m a mais, a
// Antártida com relevo (a Terrarium é um borrão) e cumes mais perto da cota real. Vale nos zooms 1–13 (os mesmos
// dados de perto e de longe: sem degrau entre os níveis de detalhe); se o Mapterhorn não tiver o tile (mar aberto),
// falhar, ou se o aparelho mexer nas cores da imagem, continua a Terrarium.
// O tile z(n−1) de 512 px tem exatamente os pixels dos quatro tiles z(n) de 256 px (mesma grade): cada um pega seu quarto.
import { fetchBytes } from './net.js';

export const MT_URL = (z, x, y) => `https://tiles.mapterhorn.com/${z}/${x}/${y}.webp`;
export const MT_MIN_Z = 1, MT_MAX_Z = 13;

// Relevo próprio de uma prévia (ANADEM misto em São Paulo, ver tests/geo/auditoria/ANADEM.md): a página define
// window.ATLAS_RELEVO = { base: 'anadem/', nome: 'anadem-misto', tiles: { 'z/x/y': bytes } } antes do jogo. Os tiles
// listados vêm de lá, na mesma grade e codificação do Mapterhorn (512 px); se falharem, volta o Mapterhorn. Sem isso
// (o jogo de sempre), nada muda.
export function localTile(z, x, y) {
  const L = typeof window !== 'undefined' ? window.ATLAS_RELEVO : null;
  return L && L.tiles && L.tiles[z + '/' + x + '/' + y] ? { url: L.base + z + '/' + x + '/' + y + '.webp', nome: L.nome || 'local' } : null;
}

// tile de altitude (z, x, y) que deve vir do Mapterhorn
export function mtCovers(z, x, y) {
  const n = 2 ** z;
  return z >= MT_MIN_Z && z <= MT_MAX_Z && x >= 0 && x < n && y >= 0 && y < n;
}

// Defeito conhecido da fonte: na baía de Sydney (Port Jackson, Middle Harbour, Lane Cove, Parramatta) o lidar
// australiano preencheu a água com triângulos de 1 a 15 m (a Terrarium dá 0). O mapa trata a baía como lago e
// tirava o nível da água desse chão: lâminas de água em alturas diferentes de um tile para outro. Ali, onde a Terrarium
// é água com folga de 2 pixels (não pega o degrau da costa dela), vale o menor dos dois; a terra fica do Mapterhorn.
export const WATER_PATCH = [[-33.875, -33.77, 151.05, 151.3]]; // [lat0, lat1, lon0, lon1]
const lonOf = (x, n) => x / n * 360 - 180;
const latOf = (y, n) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI;
export function mtWaterPatch(z, x, y) {
  const n = 2 ** z, lo0 = lonOf(x, n), lo1 = lonOf(x + 1, n), la0 = latOf(y + 1, n), la1 = latOf(y, n);
  for (const [a0, a1, o0, o1] of WATER_PATCH) if (la0 < a1 && la1 > a0 && lo0 < o1 && lo1 > o0) return true;
  return false;
}
// d (Mapterhorn) e t (Terrarium) do mesmo tile, 256×256: água da Terrarium (< 0,5 m) com 2 pixels de folga → min(d, max(t, 0))
export function mtFixWater(d, t, R = 2) {
  const W = new Uint8Array(65536), A = new Uint8Array(65536);
  for (let k = 0; k < 65536; k++) W[k] = t[k] < 0.5 ? 1 : 0;
  // erosão: a linha e depois a coluna inteiras do quadrado (2R+1)² têm de ser água
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
    let ok = 1; for (let q = Math.max(0, i - R); q <= Math.min(255, i + R) && ok; q++) ok = W[j * 256 + q];
    A[j * 256 + i] = ok;
  }
  let n = 0;
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
    let ok = 1; for (let q = Math.max(0, j - R); q <= Math.min(255, j + R) && ok; q++) ok = A[q * 256 + i];
    const k = j * 256 + i;
    if (ok) { const v = Math.max(t[k], 0); if (d[k] > v) { d[k] = v; n++; } }
  }
  return n;
}

// quarto (qx, qy) do tile de 512 px em RGBA → alturas (m) do tile de 256 px, como a Terrarium: R·256 + G + B/256 − 32768
export function mtQuadrant(rgba, qx, qy, d) {
  const ox = qx * 256, oy = qy * 256;
  for (let j = 0; j < 256; j++) {
    let p = ((oy + j) * 512 + ox) * 4, k = j * 256;
    for (let i = 0; i < 256; i++, p += 4, k++) d[k] = rgba[p] * 256 + rgba[p + 1] + rgba[p + 2] / 256 - 32768;
  }
  return d;
}

// ---- verificação do aparelho: a imagem tem de chegar com os bytes exatos ----
// Uma WebP sem perdas de 4×4 com cores conhecidas (extremos, meios-tons, canais diferentes). Se o navegador mexer em
// qualquer valor (gestão de cor, pré-multiplicação), uma unidade no vermelho seria 256 m de erro: aí fica a Terrarium.
const PROBE = 'UklGRnoAAABXRUJQVlA4TG4AAAAvA8AAAH+gJgCQho0riN1MYTNL+JrBk48aSgMAaYBE4v9TiOCovmLbS1EkSc0lVefh/GECA0jhlYOC9GL+AwDm/5hEkJqyvWp0gVGir17CsxF5c4KXm7t1gmMJCAIgFkxYEKHJmh8LTiL6HzgzuQ==';
export const PROBE_RGB = [0, 0, 0, 255, 255, 255, 128, 0, 0, 0, 128, 0, 0, 0, 128, 1, 2, 3, 127, 128, 129, 200, 17, 90, 128, 1, 7, 64, 192, 32, 250, 5, 128, 3, 250, 61, 129, 129, 1, 17, 34, 51, 68, 85, 102, 119, 136, 153];

let canvas = null;
function pixels(bmp, w, h) {
  if (!canvas || canvas.width !== w) {
    canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
    canvas.ctx = canvas.getContext('2d', { willReadFrequently: true });
  }
  const c = canvas.ctx;
  c.clearRect(0, 0, w, h);
  c.drawImage(bmp, 0, 0);
  return c.getImageData(0, 0, w, h).data;
}
const decode = (bytes) => createImageBitmap(new Blob([bytes], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });

let probeOk = null;
export function mtUsable() {
  return (probeOk ||= (async () => {
    try {
      if (typeof createImageBitmap === 'undefined') return false;
      const bin = atob(PROBE), b = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
      const bmp = await decode(b);
      if (bmp.width !== 4 || bmp.height !== 4) return false;
      const px = pixels(bmp, 4, 4); bmp.close?.();
      for (let i = 0; i < 16; i++) for (let c = 0; c < 3; c++) if (px[i * 4 + c] !== PROBE_RGB[i * 3 + c]) return false;
      return true;
    } catch (er) { return false; }
  })());
}

// ---- tiles de 512 px: um download serve os quatro filhos; guarda os últimos poucos já decodificados ----
const KEEP = 10;
const store = new Map(); // 'z/x/y' → { p: Promise<rgba>, until (falhou: não tenta antes disso) }
function parent(z, x, y) {
  const key = z + '/' + x + '/' + y;
  let s = store.get(key);
  if (s && s.until && performance.now() > s.until) { store.delete(key); s = null; }
  if (s) { store.delete(key); store.set(key, s); return s; } // mais recente no fim
  s = { p: null, until: 0, src: 'mapterhorn' };
  const get = async (url) => {
    const { bytes } = await fetchBytes(url);
    const bmp = await decode(bytes);
    if (bmp.width !== 512 || bmp.height !== 512) { bmp.close?.(); throw new Error('tamanho'); }
    const px = new Uint8ClampedArray(pixels(bmp, 512, 512)); bmp.close?.();
    return px;
  };
  const loc = localTile(z, x, y);
  s.p = loc ? get(loc.url).then((px) => { s.src = loc.nome; return px; }, () => get(MT_URL(z, x, y))) : get(MT_URL(z, x, y));
  // falha: sem o tile (404) desiste de vez; rede caiu, tenta o Mapterhorn de novo daqui a 1 min (até lá, Terrarium)
  s.p.catch((er) => { s.until = performance.now() + (er && er.permanent ? 36e5 : 6e4); });
  store.set(key, s);
  while (store.size > KEEP) store.delete(store.keys().next().value);
  return s;
}

// Preenche d (256×256) com o tile de altitude vindo do Mapterhorn. Devolve o nome da fonte que carregou de fato
// ('mapterhorn' ou o relevo próprio da prévia); false = usar a Terrarium.
export async function mtLoad(z, x, y, d) {
  if (!mtCovers(z, x, y) || !(await mtUsable())) return false;
  try {
    const s = parent(z - 1, x >> 1, y >> 1), rgba = await s.p;
    mtQuadrant(rgba, x & 1, y & 1, d);
    for (let i = 0; i < 65536; i += 4099) if (!(d[i] > -12000 && d[i] < 9000)) return false; // lixo: não confia
    return s.src;
  } catch (er) { return false; }
}

// Detalhe fino: o tile (z, x, y) de 512 px inteiro em alturas (Float32 512×512), sem passar pela memória dos tiles da
// base. null = o Mapterhorn não tem esse tile (sem fonte fina ali: Brasil, Andes, Himalaia…); erro de rede sobe.
// res = 2 (modo 5 m, só nas prévias): os quatro filhos z+1 lado a lado (Float32 1024×1024). Onde falta algum filho
// (o dado nacional não chega a 5 m ali) volta para o de 10 m.
async function fine512(z, x, y) {
  let bytes;
  try { ({ bytes } = await fetchBytes(MT_URL(z, x, y))); } catch (er) { if (er && er.permanent) return null; throw er; }
  const bmp = await decode(bytes);
  if (bmp.width !== 512 || bmp.height !== 512) { bmp.close?.(); return null; }
  const px = pixels(bmp, 512, 512); bmp.close?.();
  const f = new Float32Array(262144);
  for (let k = 0, p = 0; k < 262144; k++, p += 4) f[k] = px[p] * 256 + px[p + 1] + px[p + 2] / 256 - 32768;
  for (let i = 0; i < 262144; i += 8191) if (!(f[i] > -12000 && f[i] < 9000)) return null; // lixo: não confia
  return f;
}
export const MT_FINE5_Z = 14; // o filho mais fundo que o modo 5 m pede
export async function mtFine(z, x, y, res = 1) {
  if (z < MT_MIN_Z || z > MT_MAX_Z || !(await mtUsable())) return null;
  if (res === 2 && z + 1 <= MT_FINE5_Z) {
    const kids = await Promise.all([0, 1, 2, 3].map((q) => fine512(z + 1, 2 * x + (q & 1), 2 * y + (q >> 1))));
    if (kids.every(Boolean)) {
      const f = new Float32Array(1048576);
      for (let q = 0; q < 4; q++) {
        const o = (q >> 1) * 512 * 1024 + (q & 1) * 512, c = kids[q];
        for (let j = 0; j < 512; j++) f.set(c.subarray(j * 512, j * 512 + 512), o + j * 1024);
      }
      return f;
    }
  }
  return fine512(z, x, y);
}
