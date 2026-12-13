// Contexto regional, não cobertura local: o mapa vetorial e as copas da
// imagem continuam decidindo onde plantar. Sem download ou textura na GPU.
import { runs } from './climate-data.js';
import { clamp } from './geo.js';

const grid = new Uint8Array(720 * 360);
const data = atob(runs);
for (let i = 0, offset = 0; i < data.length; i += 2) {
  const size = data.charCodeAt(i);
  grid.fill(data.charCodeAt(i + 1), offset, offset + size);
  offset += size;
}

function zone(code, lat) {
  if (code === 30) return 'gelo'; // EF
  if (code === 31 || (Math.abs(lat) >= 66 && (code === 6 || code === 8))) return 'tundra';
  if (code <= 2) return 'tropical'; // Af, Am
  if (code <= 4) return 'savana'; // As, Aw
  if (code === 5) return 'semiarido';
  if (code === 6) return 'estepe';
  if (code <= 8) return 'deserto';
  if (code >= 12 && code <= 14) return 'mediterraneo';
  if (code >= 18 && (code - 18) % 4 >= 2) return 'taiga'; // D*c e D*d
  return 'temperada';
}

// Interpola pesos, nunca os códigos das classes. Ignorar mar nas costas,
// com envolvimento de longitude e centros de célula em múltiplos de 0,5° + 0,25°.
export function climateAt(lat, lon) {
  const x = (lon + 180) * 2 - 0.5, y = clamp((90 - lat) * 2 - 0.5, 0, 359);
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
  const result = {};
  let sum = 0;
  for (let k = 0; k < 4; k++) {
    const u = k & 1, v = k >> 1;
    const code = grid[Math.min(j + v, 359) * 720 + ((i + u) % 720 + 720) % 720];
    const weight = (u ? fx : 1 - fx) * (v ? fy : 1 - fy);
    if (!code || !weight) continue;
    const name = zone(code, 90 - (j + v + 0.5) / 2);
    result[name] = (result[name] || 0) + weight;
    sum += weight;
  }
  if (sum && sum !== 1) for (const name in result) result[name] /= sum;
  return result;
}

// Cache de ~1 km para o laço de animação. Ajustes aproximados em metros,
// antes da neve observada pelo serviço de clima.
let lastLat, lastLon, offset;
export function snowOffset(lat, lon) {
  const a = Math.round(lat * 100), b = Math.round(lon * 100);
  if (a !== lastLat || b !== lastLon) {
    const w = climateAt(a / 100, b / 100);
    offset = 620 * (w.deserto || 0) + 280 * ((w.semiarido || 0) + (w.estepe || 0))
      + 120 * (w.mediterraneo || 0) - 130 * (w.taiga || 0) - 240 * (w.tundra || 0) - 600 * (w.gelo || 0);
    lastLat = a; lastLon = b;
  }
  return offset;
}
