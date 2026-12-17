// Nos LODs com dois pixels do DEM por segmento, o vértice fica entre quatro
// amostras. Preservar a maior só se for um cume (não degraus ou rampas).
export function summitSample(d, i, j, h) {
  if (h < 250 || i < 2 || j < 2 || i > 254 || j > 254) return h;
  const k = j * 256 + i;
  let p = k;
  if (d[k - 1] > d[p]) p = k - 1;
  if (d[k - 256] > d[p]) p = k - 256;
  if (d[k - 257] > d[p]) p = k - 257;
  const top = d[p];
  if (top - h < 2 || top - h > 60) return h;
  // Descartar plataformas e degraus com vários vizinhos na mesma cota.
  let ties = 0;
  for (let y = -256; y <= 256; y += 256) {
    for (let x = -1; x <= 1; x++) {
      if (!x && !y) continue;
      const neighbor = d[p + y + x];
      if (neighbor > top || (neighbor === top && ++ties > 1)) return h;
    }
  }
  return top;
}

// A elevação vetorial (m) só complementa um topo confirmado pelo DEM.
// O raio fica dentro do próprio tile e a correção nunca se soma a outra.
// Vale a partir de 100 m (era 400): morros íngremes do litoral, como o Pão de Açúcar (396 m), saíam ~70 m baixos.
export const PEAK_MIN = 100;
export function peakControl(data, x, y, meters, base, ele) {
  const rise = ele - base;
  if (!(ele >= PEAK_MIN && ele <= 8850 && rise > 4 && rise <= 150 && meters > 0)) return null;
  const r = Math.ceil(Math.max(65, rise * 1.25) / meters);
  if (Math.min(x, y, 255 - x, 255 - y) < r + 1) return null;
  let sum = 0;
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    const v = data[Math.round(y + Math.sin(a) * r) * 256 + Math.round(x + Math.cos(a) * r)];
    if (v > base + 8 || v <= 0) return null;
    sum += base - v;
  }
  if (sum / 8 < Math.max(18, rise * 0.4)) return null;
  return { x, y, r, rise, ele };
}

export function withPeaks(peaks, x, y, h) {
  let out = h;
  for (const p of peaks) {
    const dx = x - p.x, dy = y - p.y;
    const q = (dx * dx + dy * dy) / (p.r * p.r);
    if (q < 1) out = Math.max(out, Math.min(p.ele, h + p.rise * (1 - q) ** 2));
  }
  return out;
}

// ---- detalhe fino (lidar) ----
// Onde o Mapterhorn tem dado nacional fino (Europa, EUA, Japão, Austrália, Nova Zelândia, parte do Canadá), o tile
// z13 de 512 px tem o dobro do detalhe da base do jogo (256 px, ~19 m no equador). O jogo continua usando a base para
// tudo (mar, lagos, cidades, ruas); o detalhe entra como resíduo: fino − base (bilinear), somado só onde a base não foi
// mexida. Guardado em décimos de metro (Int16: ±3276 m).
export const FINE_DM = 10;
function bil(d, n, x, y) {
  const m = n - 1;
  x = x < 0 ? 0 : x > m ? m : x; y = y < 0 ? 0 : y > m ? m : y;
  const i = Math.min(Math.floor(x), m - 1), j = Math.min(Math.floor(y), m - 1);
  const tx = x - i, ty = y - j, o = j * n + i;
  return (d[o] * (1 - tx) + d[o + 1] * tx) * (1 - ty) + (d[o + n] * (1 - tx) + d[o + n + 1] * tx) * ty;
}
// fine: n×n (m), n = 512 (10 m, Mapterhorn z13) ou 1024 (5 m, os quatro z14); raw: a base 256×256 do mesmo tile, como
// veio da fonte (antes das correções do jogo). O pixel fino k cobre o centro (k + 0,5)/s − 0,5 da base (s = n/256)
// Pode ser feito por faixas de linhas [j0, j1) num R já criado (o jogo reparte entre quadros: no celular o de 5 m
// inteiro de uma vez travava a tela por um instante)
export function fineResidual(fine, raw, R = null, j0 = 0, j1 = Infinity) {
  const n = Math.round(Math.sqrt(fine.length)), s = n / 256;
  R = R || new Int16Array(n * n); j1 = Math.min(j1, n);
  for (let j = j0, k = j0 * n; j < j1; j++) {
    const v = (j + 0.5) / s - 0.5;
    for (let i = 0; i < n; i++, k++) {
      const r = Math.round((fine[k] - bil(raw, 256, (i + 0.5) / s - 0.5, v)) * FINE_DM);
      R[k] = r > 32767 ? 32767 : r < -32767 ? -32767 : r;
    }
  }
  return R;
}
// lado do resíduo: 512 (10 m) ou 1024 (5 m)
export const fineSide = (R) => (R.length === 1048576 ? 1024 : 512);
// resíduo (m) no ponto (x, y) em pixels da base, com o −0,5 de sampleBilinear (centro do pixel 0 = 0)
export const fineAt = (R, x, y) => {
  const n = fineSide(R), s = n / 256;
  return bil(R, n, s * (x + 0.5) - 0.5, s * (y + 0.5) - 0.5) / FINE_DM;
};
// peso do detalhe (0–1) no mesmo ponto: W é 256×256 com 0 onde a base foi mexida
export const fineWeight = (W, x, y) => bil(W, 256, x, y);
// altura final: hb = base (bilinear), hp = base com o cone de pico do OSM. Com o detalhe inteiro (w = 1) vale o lidar
// (ele já tem o cume), sem detalhe (w = 0) fica como antes
export const fineBlend = (hb, hp, w, r) => (w > 0 ? hp + w * (hb + r - hp) : hp);
