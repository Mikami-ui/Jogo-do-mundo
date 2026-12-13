// OpenMapTiles normalmente só fornece a classe. Não interpretar faixas,
// listas ou unidades desconhecidas como uma medida em metros.
export function halfWidth(p) {
  const fallback = p.class === 'river' ? 5 : p.class === 'canal' ? 4 : p.class === 'stream' ? 1.3 : 0;
  if (!fallback) return 0;
  for (const raw of [p.width, p.est_width]) {
    if (raw == null) continue;
    const match = String(raw).trim().match(/^(\d+(?:[.,]\d+)?)\s*(m|ft|')?$/i);
    if (!match) continue;
    const m = Number(match[1].replace(',', '.')) * (match[2] && match[2].toLowerCase() !== 'm' ? 0.3048 : 1);
    // Rios muito largos precisam do contorno do polígono, não de uma faixa.
    if (m >= 0.4 && m <= 160) return m / 2;
  }
  return fallback;
}

// Mesma seção nas duas pontas de segmentos consecutivos. Limitar a
// bissetriz nas curvas muito fechadas evita agulhas na margem.
export function banks(line, hw) {
  const normals = [];
  for (let i = 1; i < line.length; i++) {
    const dx = line[i][0] - line[i-1][0], dz = line[i][1] - line[i-1][1];
    const length = Math.hypot(dx, dz);
    normals.push(length ? [-dz / length, dx / length] : null);
  }
  // Vértices consecutivos iguais não podem abrir uma fenda na curva.
  // Usar a mesma normal de entrada e de saída para todo o grupo.
  let prev = -1, next = 0;
  return line.map((_, i) => {
    if (next < i) { prev = next; next = i; }
    while (next < normals.length && !normals[next]) next++;
    const a = normals[prev] || normals[next] || [0, 0], b = normals[next] || a;
    const scale = hw / Math.max(0.8, 1 + a[0]*b[0] + a[1]*b[1]);
    return [(a[0] + b[0]) * scale, (a[1] + b[1]) * scale];
  });
}
