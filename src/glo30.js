// Relevo do Brasil: Copernicus GLO-30 servido pelo Mapterhorn (WebP sem perdas, codificação Terrarium, 512 px).
// Comparação real com a Terrarium em 9 regiões (tests/geo/auditoria/RELEVO.md): mesma posição, sem o "mar falso" de
// 10–25 m na beira da praia, sem degraus na costa nem emendas retas, cânion do Itaimbezinho inteiro (a Terrarium
// enchia o fundo em até 40 m), menos prédio virando morro (São Paulo: +7 m em média na Terrarium) e cumes mais
// perto da cota real. Só vale dentro do Brasil (com ~20 km de folga) e só nos zooms 10–13; fora disso, ou se o
// Mapterhorn falhar, ou se o aparelho mexer nas cores da imagem, continua a Terrarium.
// O tile z12 de 512 px tem exatamente os pixels dos quatro tiles z13 de 256 px (mesma grade): cada um pega seu quarto.
import { fetchBytes } from './net.js';

export const GLO30_URL = (z, x, y) => `https://tiles.mapterhorn.com/${z}/${x}/${y}.webp`;
export const GLO30_MIN_Z = 10, GLO30_MAX_Z = 13;

// Brasil com ~20 km de folga, em faixas de 0,25° de latitude a partir de 34° S: em cada faixa, pares [início, fim) de
// longitude em quartos de grau a partir de 74,5° O (gerado de assets/country.json; ver RELEVO.md)
const ROWS = [[83,86],[83,88],[83,89],[83,89],[83,89],[82,90],[82,91],[80,92],[79,94],[77,95],[73,75,76,96],[73,97],[72,97],[71,98],[66,98],[66,99],[67,99],[68,100],[69,101],[70,102],[71,104],[72,104],[72,105],[73,105],[74,105],[76,106],[77,106],[79,105],[81,105],[82,105],[82,105],[81,105],[79,105],[78,107],[78,108],[79,108],[79,110],[79,111],[79,113],[75,118],[75,118],[75,120],[74,124],[74,131],[74,132],[74,132],[65,134],[65,135],[65,135],[65,135],[65,136],[65,136],[65,137],[65,138],[64,138],[64,139],[64,140],[64,140],[65,140],[65,140],[66,140],[66,140],[66,141],[66,142],[66,143],[64,143],[63,143],[63,143],[63,143],[60,143],[56,143],[56,144],[56,144],[56,144],[55,144],[54,143],[54,143],[55,143],[55,143],[55,144],[53,144],[49,144],[47,144],[45,146],[43,147],[39,148],[38,148],[37,149],[36,149],[35,150],[16,17,22,25,35,151],[14,26,35,151],[14,28,35,153],[14,30,35,154],[14,31,35,155],[8,156],[8,156],[4,157],[4,158],[4,159],[4,159],[3,159],[2,160],[2,160],[1,160],[1,160],[1,160],[1,160],[2,160],[2,160],[3,159],[4,159],[4,159],[4,159],[5,158],[5,158],[5,157],[7,151],[9,149],[11,148],[14,147],[17,146],[17,144],[18,143],[18,141],[18,139],[18,129],[18,122,123,127],[18,121],[19,121],[19,120],[19,120],[18,115],[17,112],[17,110],[16,106],[16,103],[16,101],[16,99],[17,99],[17,100],[17,32,37,100],[17,31,39,100],[17,31,40,61,64,99],[24,30,41,60,67,98],[27,29,41,60,72,98],[40,60,73,80,82,96],[40,59,77,79,87,96],[40,60,87,95],[40,60,87,95],[39,61,88,95],[38,61,89,95],[37,61,90,95],[37,42,47,60,90,94],[51,60,91,93],[53,59],[54,59],[54,59],[],[]];
const ISLANDS = [ // [lat0, lat1, lon0, lon1]: ilhas oceânicas que o contorno do país não traz
  [-4.1, -3.6, -32.7, -32.2],   // Fernando de Noronha
  [-4.0, -3.7, -33.95, -33.65], // Atol das Rocas
  [-20.7, -20.3, -29.5, -28.7], // Trindade e Martim Vaz
  [0.8, 1.05, -29.45, -29.2],   // São Pedro e São Paulo
];

const lonOf = (x, n) => x / n * 360 - 180;
const latOf = (y, n) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI;
// algum pedaço do Brasil (com a folga) cai dentro do retângulo lat0..lat1 × lon0..lon1?
export function brazilTouches(lat0, lat1, lon0, lon1) {
  for (const [a0, a1, o0, o1] of ISLANDS) if (lat0 < a1 && lat1 > a0 && lon0 < o1 && lon1 > o0) return true;
  const r0 = Math.max(0, Math.floor((lat0 + 34) / 0.25)), r1 = Math.min(ROWS.length - 1, Math.floor((lat1 + 34) / 0.25));
  const q0 = (lon0 + 74.5) / 0.25, q1 = (lon1 + 74.5) / 0.25;
  for (let r = r0; r <= r1; r++) {
    const s = ROWS[r];
    for (let i = 0; i < s.length; i += 2) if (q0 < s[i + 1] && q1 > s[i]) return true;
  }
  return false;
}
// tile de altitude (z, x, y) que deve vir do GLO-30
export function glo30Covers(z, x, y) {
  if (z < GLO30_MIN_Z || z > GLO30_MAX_Z) return false;
  const n = 2 ** z;
  return brazilTouches(latOf(y + 1, n), latOf(y, n), lonOf(x, n), lonOf(x + 1, n));
}

// quarto (qx, qy) do tile de 512 px em RGBA → alturas (m) do tile de 256 px, como a Terrarium: R·256 + G + B/256 − 32768
export function glo30Quadrant(rgba, qx, qy, d) {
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
export function glo30Usable() {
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
const KEEP = 6;
const store = new Map(); // 'z/x/y' → { p: Promise<rgba>, until (falhou: não tenta antes disso) }
function parent(z, x, y) {
  const key = z + '/' + x + '/' + y;
  let s = store.get(key);
  if (s && s.until && performance.now() > s.until) { store.delete(key); s = null; }
  if (s) { store.delete(key); store.set(key, s); return s.p; } // mais recente no fim
  s = { p: null, until: 0 };
  s.p = (async () => {
    const { bytes } = await fetchBytes(GLO30_URL(z, x, y));
    const bmp = await decode(bytes);
    if (bmp.width !== 512 || bmp.height !== 512) { bmp.close?.(); throw new Error('tamanho'); }
    const px = new Uint8ClampedArray(pixels(bmp, 512, 512)); bmp.close?.();
    return px;
  })();
  // falha: sem o tile (404) desiste de vez; rede caiu, tenta o Mapterhorn de novo daqui a 1 min (até lá, Terrarium)
  s.p.catch((er) => { s.until = performance.now() + (er && er.permanent ? 36e5 : 6e4); });
  store.set(key, s);
  while (store.size > KEEP) store.delete(store.keys().next().value);
  return s.p;
}

// Preenche d (256×256) com o tile z13 (ou menor) vindo do GLO-30. true = deu certo; false = usar a Terrarium.
export async function glo30Load(z, x, y, d) {
  if (!glo30Covers(z, x, y) || !(await glo30Usable())) return false;
  try {
    const rgba = await parent(z - 1, x >> 1, y >> 1);
    glo30Quadrant(rgba, x & 1, y & 1, d);
    for (let i = 0; i < 65536; i += 4099) if (!(d[i] > -12000 && d[i] < 9000)) return false; // lixo: não confia
    return true;
  } catch (er) { return false; }
}
