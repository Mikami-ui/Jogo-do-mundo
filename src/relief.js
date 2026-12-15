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
export function peakControl(data, x, y, meters, base, ele) {
  const rise = ele - base;
  if (!(ele >= 400 && ele <= 8850 && rise > 4 && rise <= 150 && meters > 0)) return null;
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
