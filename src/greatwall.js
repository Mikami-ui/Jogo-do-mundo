// Muralha da China: trecho de verdade (traçado do OpenStreetMap) que sobe e desce os morros seguindo o relevo,
// com ameias dos dois lados, escadas onde a subida é forte, torres de vigia com portas e janelas e o alto
// caminhável (piso próprio + colisão nas muretas). A geometria só é montada quando o relevo detalhado chega.
import * as THREE from 'three';
import { RE, RM, DEG, lonToMx, latToMy } from './geo.js';

// Mutianyu (Pequim): 3,4 km, da torre no alto a noroeste, descendo pelo vale até as três torres de Zhengguantai
// (onde sai o ramal ao sul) e subindo de novo até a ponta leste. Simplificado a 1,2 m do traçado do mapa.
export const MUTIANYU = [[40.44204, 116.55761], [40.44184, 116.55788], [40.44173, 116.558], [40.44144, 116.55805], [40.44132, 116.55811], [40.44108, 116.55832], [40.44104, 116.55875], [40.44093, 116.55895], [40.4408, 116.55915], [40.4405, 116.55945], [40.44043, 116.55956], [40.44042, 116.55963], [40.44054, 116.56004], [40.44054, 116.56014], [40.44049, 116.56023], [40.43966, 116.56071], [40.43885, 116.56113], [40.43853, 116.56136], [40.43827, 116.56143], [40.43814, 116.56135], [40.43796, 116.56128], [40.43782, 116.56127], [40.43753, 116.56135], [40.43738, 116.56144], [40.43719, 116.56171], [40.43671, 116.56207], [40.43627, 116.56199], [40.43612, 116.56203], [40.43593, 116.56203], [40.43576, 116.56192], [40.43556, 116.5619], [40.43539, 116.56197], [40.43525, 116.56211], [40.43467, 116.56304], [40.43452, 116.56335], [40.4344, 116.56348], [40.43418, 116.56355], [40.43381, 116.56382], [40.43316, 116.56419], [40.43311, 116.56418], [40.43298, 116.56405], [40.43266, 116.56392], [40.43254, 116.5639], [40.43229, 116.56396], [40.43205, 116.56415], [40.43184, 116.56438], [40.43151, 116.56453], [40.4309, 116.56451], [40.4308, 116.56471], [40.43062, 116.56516], [40.43007, 116.56592], [40.42986, 116.56592], [40.42977, 116.56598], [40.42936, 116.56637], [40.42924, 116.56663], [40.42926, 116.56687], [40.42923, 116.56709], [40.42917, 116.56721], [40.42907, 116.56747], [40.42904, 116.56772], [40.42905, 116.56799], [40.42913, 116.56846], [40.42915, 116.56874], [40.42928, 116.56939], [40.42958, 116.5702], [40.42972, 116.57038], [40.42996, 116.57049], [40.43019, 116.5707], [40.43043, 116.57106], [40.4307, 116.57115], [40.43088, 116.57127], [40.4312, 116.57156], [40.43132, 116.57179], [40.43133, 116.572], [40.43138, 116.57219], [40.43161, 116.57257], [40.43173, 116.57263], [40.43211, 116.57271], [40.43249, 116.57273], [40.43253, 116.57276], [40.43269, 116.57311], [40.43308, 116.57346], [40.43324, 116.57365], [40.43341, 116.57375], [40.43365, 116.57382], [40.43388, 116.57404], [40.43411, 116.57446], [40.43427, 116.57488], [40.43434, 116.57497], [40.43504, 116.57496], [40.43514, 116.57501], [40.43522, 116.5751], [40.43533, 116.57515], [40.4354, 116.57524], [40.43553, 116.57531], [40.43565, 116.57552], [40.43568, 116.57568], [40.43583, 116.57593], [40.43588, 116.57642], [40.43596, 116.57673], [40.43605, 116.57687], [40.43627, 116.57703], [40.43657, 116.57741], [40.43668, 116.57762], [40.43682, 116.57819], [40.4369, 116.57833], [40.43697, 116.57834], [40.43728, 116.57807], [40.43745, 116.57801], [40.43751, 116.57802], [40.43768, 116.57835]];
// torres marcadas no mapa (as outras saem nos pontos altos, como as de verdade, a cada ~120 m) e as que têm pavilhão
export const MUTIANYU_TOWERS = [[40.44173, 116.558], [40.4408, 116.55915], [40.42907, 116.56818], [40.43211, 116.57271], [40.43324, 116.57365], [40.43431, 116.57492], [40.43556, 116.57536], [40.43665, 116.57756]];
export const MUTIANYU_PAV = [[40.42907, 116.56818]];

// medidas (m): meia largura no alto (com as muretas), espessura da mureta, altura do muro sobre o chão,
// mureta contínua e ameia acima do piso; torre: meio comprimento, meia largura, parede, pé-direito
const HW = 2.5, PT = 0.45, HWW = HW - PT, HWALL = 6.5, PAR = 1.0, MER = 1.85;
const TA = 4.6, TB = 4.8, TTH = 0.8, THT = 4.4, DS = 3, MAXGAP = 125;

// ---------- caminho 2D (sem relevo): serve para tirar árvores e casas de cima do muro antes de ele existir ----------
export function wallPath(it) {
  const k = Math.cos(it.lat * DEG) * RE / RM; // metros por unidade de Mercator na latitude do muro
  let P = it.wall.map(([la, lo]) => [(lonToMx(lo) - it.mx) * k, (it.my - latToMy(la)) * k]);
  // reamostra a linha em passos iguais de ~step metros
  const resample = (P, step) => {
    const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const L = cum[cum.length - 1], n = Math.ceil(L / step) + 1, ds = L / (n - 1), out = [];
    for (let i = 0, j = 0; i < n; i++) {
      const s = i * ds; while (j < P.length - 2 && cum[j + 1] < s) j++;
      const t = Math.min(1, Math.max(0, (s - cum[j]) / (cum[j + 1] - cum[j] || 1)));
      out.push([P[j][0] + (P[j + 1][0] - P[j][0]) * t, P[j][1] + (P[j + 1][1] - P[j][1]) * t]);
    }
    return { P: out, L, ds };
  };
  // curvas arredondadas (raio de uns 8 m): o traçado do mapa tem quinas de até 120° que dobrariam a fita do
  // muro sobre ela mesma e fariam o caminho sair pela lateral de uma torre
  P = resample(P, 1.5).P;
  for (let pass = 0; pass < 4; pass++) {
    const Q = P.map((p) => p.slice());
    for (let i = 1; i < P.length - 1; i++) {
      let sx = 0, sz = 0, c = 0;
      for (let j = Math.max(0, i - 4); j <= Math.min(P.length - 1, i + 4); j++) { sx += P[j][0]; sz += P[j][1]; c++; }
      const e = Math.min(1, Math.min(i, P.length - 1 - i) / 4); // pontas presas no lugar
      Q[i] = [P[i][0] + (sx / c - P[i][0]) * e, P[i][1] + (sz / c - P[i][1]) * e];
    }
    P = Q;
  }
  const RS = resample(P, DS), L = RS.L, ds = RS.ds, n = RS.P.length;
  const X = new Float64Array(n), Z = new Float64Array(n), TX = new Float64Array(n), TZ = new Float64Array(n);
  for (let i = 0; i < n; i++) { X[i] = RS.P[i][0]; Z[i] = RS.P[i][1]; }
  let R = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = X[b] - X[a], dz = Z[b] - Z[a], l = Math.hypot(dx, dz) || 1;
    TX[i] = dx / l; TZ[i] = dz / l; R = Math.max(R, Math.hypot(X[i], Z[i]));
  }
  // grade de 20 m com as amostras de cada célula (busca rápida do ponto do muro mais perto)
  const G = 20, grid = new Map(), key = (cx, cz) => cx * 100003 + cz;
  for (let i = 0; i < n; i++) { const kk = key(Math.floor(X[i] / G), Math.floor(Z[i] / G)); let a = grid.get(kk); if (!a) grid.set(kk, (a = [])); a.push(i); }
  // amostra mais perto de (x, z) dentro de 20 m (ou -1)
  const nearest = (x, z) => {
    const cx = Math.floor(x / G), cz = Math.floor(z / G); let best = 400, bi = -1;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const a = grid.get(key(cx + dx, cz + dz)); if (a) for (const i of a) { const d = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (d < best) { best = d; bi = i; } } }
    return bi;
  };
  // perto do muro (ou de uma torre)? mx, my em Mercator; pad = folga (m)
  const near = (mx, my, pad = 0) => {
    const x = (mx - it.mx) * k, z = (it.my - my) * k, i = nearest(x, z);
    return i >= 0 && Math.hypot(X[i] - x, Z[i] - z) < TB + 1.5 + pad;
  };
  return { k, X, Z, TX, TZ, n, ds, L, R, nearest, near };
}

// ---------- texturas (canvas, uma vez) ----------
let texCache = null;
function rnd(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function textures() {
  if (texCache) return texCache;
  const mk = (draw) => {
    const c = document.createElement('canvas'); c.width = c.height = 128; draw(c.getContext('2d'));
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
  };
  // tijolo cinza em fiadas (128 px = 1,6 m × 0,8 m): tijolos de 40 × 10 cm, um pouco diferentes entre si
  const brick = mk((x) => {
    const r = rnd(7); x.fillStyle = '#aba9a3'; x.fillRect(0, 0, 128, 128);
    for (let j = 0; j < 8; j++) for (let i = -1; i < 4; i++) {
      const v = 128 + Math.floor(r() * 34) - 17, w = Math.floor(r() * 10);
      x.fillStyle = `rgb(${v + 2},${v + 1},${v - 3 - w})`; x.fillRect(i * 32 + (j % 2) * 16 + 1, j * 16 + 1, 30, 14);
    }
    x.fillStyle = 'rgba(60,58,52,0.10)'; for (let i = 0; i < 40; i++) x.fillRect(r() * 128, r() * 128, 2 + r() * 6, 1 + r() * 3);
  });
  // piso de tijolo do caminho (128 px = 1,6 m): tijolos deitados em fiadas transversais
  const floor = mk((x) => {
    const r = rnd(11); x.fillStyle = '#9b958a'; x.fillRect(0, 0, 128, 128);
    for (let j = 0; j < 4; j++) for (let i = -1; i < 9; i++) {
      const v = 120 + Math.floor(r() * 30) - 15;
      x.fillStyle = `rgb(${v + 4},${v},${v - 8})`; x.fillRect(i * 16 + (j % 2) * 8 + 1, j * 32 + 1, 14, 30);
    }
  });
  texCache = { brick, floor };
  return texCache;
}

// ---------- montagem da geometria ----------
export class Geo {
  constructor() { this.P = []; this.U = []; this.C = []; }
  // quadrilátero a-b-c-d (cada um [x, y, z]) com uv por vértice e cor (uma só ou uma por vértice)
  quad(a, b, c, d, uv, col) {
    const cs = col.length === 4 ? col : [col, col, col, col], V = [a, b, c, d];
    for (const k of [0, 1, 2, 0, 2, 3]) { this.P.push(V[k][0], V[k][1], V[k][2]); this.U.push(uv[k * 2], uv[k * 2 + 1]); this.C.push(cs[k][0], cs[k][1], cs[k][2]); }
  }
  // caixa orientada: centro (cx, cz), eixo u = (ux, uz), meias medidas hu (ao longo) e hv (de lado), de y0 a y1 (sem o fundo)
  box(cx, cz, ux, uz, hu, hv, y0, y1, col, top = true) {
    const P = (a, b, y) => [cx + ux * a - uz * b, y, cz + uz * a + ux * b];
    const cs = [[-hu, -hv], [hu, -hv], [hu, hv], [-hu, hv]];
    for (let i = 0; i < 4; i++) {
      const [a0, b0] = cs[i], [a1, b1] = cs[(i + 1) % 4], p0 = P(a0, b0, y0), p1 = P(a1, b1, y0);
      const l = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]), u0 = (p0[0] * 0.37 + p0[2] * 0.61) / 1.6;
      this.quad(p0, p1, P(a1, b1, y1), P(a0, b0, y1), [u0, y0 / 0.8, u0 + l / 1.6, y0 / 0.8, u0 + l / 1.6, y1 / 0.8, u0, y1 / 0.8], col);
    }
    if (top) { const q = cs.map(([a, b]) => P(a, b, y1)); this.quad(q[0], q[1], q[2], q[3], q.flatMap((p) => [p[0] / 1.6, p[2] / 1.6]), col); }
  }
  tri(a, b, c, col) { for (const v of [a, b, c]) { this.P.push(v[0], v[1], v[2]); this.U.push(0, 0); this.C.push(col[0], col[1], col[2]); } }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    g.computeVertexNormals(); g.computeBoundingSphere();
    return new THREE.Mesh(g, mat);
  }
}
const GREY = [0.76, 0.76, 0.75], STONE = [0.88, 0.85, 0.79], PAVE = [0.8, 0.78, 0.75], TOWER = [0.8, 0.79, 0.77];

// Monta o muro sobre o relevo carregado. H(x, z) = altura do chão nas coordenadas do muro (m em relação à âncora).
// Devolve { group, boxes (colisão, alturas absolutas), surface(x, z) → altura do piso ou null, ext }
export function buildWall(it, W, H, base) {
  const { X, Z, TX, TZ, n, ds } = W;
  const NX = (i) => -TZ[i], NZ = (i) => TX[i];
  // chão: no eixo, nos lados do caminho e na base (para a fundação descer abaixo do ponto mais baixo)
  const gc = new Float64Array(n), gmax = new Float64Array(n), gmin = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let hi = -1e9, lo = 1e9;
    for (const o of [-HW - 1, -HW, -HWW / 2, 0, HWW / 2, HW, HW + 1]) {
      const h = H(X[i] + NX(i) * o, Z[i] + NZ(i) * o); lo = Math.min(lo, h); if (Math.abs(o) <= HW) hi = Math.max(hi, h);
      if (o === 0) gc[i] = h;
    }
    gmax[i] = hi; gmin[i] = lo;
  }
  // piso do alto: ~6,5 m acima do chão, alisado (o relevo tem degraus de 15 m) e sempre 2,2 m acima do chão mais alto
  let w = new Float64Array(n);
  for (let i = 0; i < n; i++) w[i] = Math.max(gc[i] + HWALL, gmax[i] + 2.2);
  const sm = (a, r) => { const o = new Float64Array(n); for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let j = Math.max(0, i - r); j <= Math.min(n - 1, i + r); j++) { s += a[j]; c++; } o[i] = s / c; } return o; };
  w = sm(w, 3); for (let i = 0; i < n; i++) w[i] = Math.max(w[i], gmax[i] + 2.2);

  // torres: as do mapa, uma em cada ponta e, nos vãos maiores que MAXGAP, no ponto mais alto do meio do vão
  const near = (la, lo) => { const x = (lonToMx(lo) - it.mx) * W.k, z = (it.my - latToMy(la)) * W.k; let b = 1e9, bi = 0; for (let i = 0; i < n; i++) { const d = Math.hypot(X[i] - x, Z[i] - z); if (d < b) { b = d; bi = i; } } return b < 25 ? bi : -1; };
  let T = [Math.round(5 / ds), n - 1 - Math.round(5 / ds)];
  for (const [la, lo] of it.towers || []) { const i = near(la, lo); if (i >= 0) T.push(i); }
  T = [...new Set(T)].sort((a, b) => a - b).filter((v, i, a) => i === 0 || (v - a[i - 1]) * ds > 14);
  for (let guard = 0; guard < 200; guard++) {
    let k = -1; for (let i = 1; i < T.length; i++) if ((T[i] - T[i - 1]) * ds > MAXGAP) { k = i; break; }
    if (k < 0) break;
    const a = T[k - 1], b = T[k], lo = Math.round(a + (b - a) * 0.3), hi = Math.round(b - (b - a) * 0.3);
    let bi = lo; for (let i = lo; i <= hi; i++) if (gc[i] > gc[bi]) bi = i;
    T.splice(k, 0, bi);
  }
  const pav = new Set((it.pav || []).map(([la, lo]) => near(la, lo)).filter((i) => i >= 0).map((i) => T.reduce((b, t) => (Math.abs(t - i) < Math.abs(b - i) ? t : b), T[0])));
  // posição no caminho (só 2D) e, para cada torre, o eixo (a corda do caminho dentro dela) e onde o caminho cruza
  // as faces da frente e do fundo: ali ficam as portas (na curva, a porta no meio da face ficava fora do caminho)
  const pos = (s) => { const f = Math.min(n - 1.000001, Math.max(0, s / ds)), i = Math.floor(f), t = f - i; return [X[i] + (X[i + 1] - X[i]) * t, Z[i] + (Z[i + 1] - Z[i]) * t]; };
  const TI = new Map();
  for (const t of T) {
    const sT = t * ds, c = pos(sT), a = pos(Math.max(0, sT - 5)), b = pos(Math.min(W.L, sT + 5));
    let ux = b[0] - a[0], uz = b[1] - a[1]; const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l;
    // onde o caminho sai da torre (para frente ou para trás): qual face (F, B, L, R) e em que ponto dela
    const exit = (dir) => {
      for (let q = 0.2; q < 5 * TA; q += 0.2) {
        const s1 = sT + dir * q; if (s1 < 0 || s1 > W.L) return null;
        const p = pos(s1), u = (p[0] - c[0]) * ux + (p[1] - c[1]) * uz, v = -(p[0] - c[0]) * uz + (p[1] - c[1]) * ux;
        if (Math.abs(u) < TA && Math.abs(v) < TB) continue;
        const fb = Math.abs(u) / TA >= Math.abs(v) / TB, face = fb ? (u > 0 ? 'F' : 'B') : (v > 0 ? 'L' : 'R'), lim = fb ? TB - 2.0 : TA - TTH - 1.8;
        return { s: s1, face, c: Math.max(-lim, Math.min(lim, fb ? v : u)) };
      }
      return null;
    };
    const o = exit(1), i = exit(-1);
    TI.set(t, { x: c[0], z: c[1], ux, uz, out: o, in: i, sOut: o ? o.s : sT + TA, sIn: i ? i.s : sT - TA });
  }
  // piso plano dentro de cada torre e emendado no caminho dos dois lados
  const tf = new Map();
  for (const t of T) tf.set(t, w[t]);
  const w2 = Float64Array.from(w);
  for (const t of T) {
    const f = tf.get(t), q = TI.get(t);
    for (let i = 0; i < n; i++) {
      const si = i * ds, d = si < q.sIn ? q.sIn - si : si > q.sOut ? si - q.sOut : 0; if (d > 6.5) continue;
      const k = d <= 0.5 ? 1 : 1 - (d - 0.5) / 6;
      w2[i] = w2[i] + (f - w2[i]) * k;
    }
  }
  w = w2;
  const fb = (i) => Math.min(gmin[i], gc[i]) - 4; // fundação: enterrada (o chão desenhado é mais grosso que o relevo)

  // interpolação ao longo do muro
  const at = (s) => {
    const f = Math.min(n - 1.000001, Math.max(0, s / ds)), i = Math.floor(f), t = f - i, j = i + 1;
    let tx = TX[i] + (TX[j] - TX[i]) * t, tz = TZ[i] + (TZ[j] - TZ[i]) * t; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    return { x: X[i] + (X[j] - X[i]) * t, z: Z[i] + (Z[j] - Z[i]) * t, tx, tz, nx: -tz, nz: tx, w: w[i] + (w[j] - w[i]) * t, fb: fb(i) + (fb(j) - fb(i)) * t };
  };
  const wall = new Geo(), floor = new Geo(), roof = new Geo(), boxes = [];
  const y = (v) => v - base; // alturas relativas à âncora (o grupo fica na altura do chão dela)
  const colAt = (yy, top) => { const t = Math.min(1, Math.max(0, (top - yy) / 5)); return [GREY[0] + (STONE[0] - GREY[0]) * t, GREY[1] + (STONE[1] - GREY[1]) * t, GREY[2] + (STONE[2] - GREY[2]) * t]; };

  // trechos abertos entre torres (o meio de cada torre fica por conta dela)
  const runs = [];
  for (let k = 1; k < T.length; k++) { const s0 = TI.get(T[k - 1]).sOut - 0.3, s1 = TI.get(T[k]).sIn + 0.3; if (s1 - s0 > 0.5) runs.push([s0, s1]); }
  for (const [s0, s1] of runs) {
    const st = [s0]; for (let i = Math.ceil(s0 / ds + 1e-6); i * ds < s1 - 0.3; i++) if (i * ds > s0 + 0.3) st.push(i * ds); st.push(s1);
    const A = st.map(at);
    // perfil do piso: rampa onde é suave, escada (espelhos de ~22 cm) onde sobe forte
    const prof = [[s0, A[0].w]];
    for (let k = 1; k < st.length; k++) {
      const a = A[k - 1], b = A[k], L = st[k] - st[k - 1], dw = b.w - a.w;
      if (Math.abs(dw) / L < 0.14) { prof.push([st[k], b.w]); continue; }
      const m = Math.max(1, Math.round(Math.abs(dw) / 0.22));
      for (let q = 0; q < m; q++) {
        const yq = a.w + dw * (q + 0.5) / m, sa = st[k - 1] + L * q / m, sb = st[k - 1] + L * (q + 1) / m;
        prof.push([sa, yq], [sb, yq]);
      }
      prof.push([st[k], b.w]);
    }
    for (let k = 1; k < prof.length; k++) {
      const [sa, ya] = prof[k - 1], [sb, yb] = prof[k]; if (sa === sb && ya === yb) continue;
      const a = at(sa), b = at(sb);
      const L = (p, o, yy) => [p.x + p.nx * o, y(yy), p.z + p.nz * o];
      floor.quad(L(a, -HWW, ya), L(b, -HWW, yb), L(b, HWW, yb), L(a, HWW, ya), [sa / 1.6, 0, sb / 1.6, 0, sb / 1.6, 2 * HWW / 1.6, sa / 1.6, 2 * HWW / 1.6], PAVE);
    }
    // laterais: face de fora (da fundação ao alto da mureta, um pouco inclinada), alto da mureta e face de dentro
    for (let k = 1; k < st.length; k++) {
      const a = A[k - 1], b = A[k], sa = st[k - 1], sb = st[k];
      for (const sg of [-1, 1]) {
        const P = (p, o, yy) => [p.x + p.nx * o * sg, y(yy), p.z + p.nz * o * sg];
        const ta = a.w + PAR, tb = b.w + PAR, ba = a.fb, bb = b.fb;
        wall.quad(P(a, HW + 0.05 * (ta - ba), ba), P(b, HW + 0.05 * (tb - bb), bb), P(b, HW, tb), P(a, HW, ta), [sa / 1.6, ba / 0.8, sb / 1.6, bb / 0.8, sb / 1.6, tb / 0.8, sa / 1.6, ta / 0.8], [colAt(ba, ta), colAt(bb, tb), colAt(tb, tb), colAt(ta, ta)]);
        wall.quad(P(a, HWW, ta), P(b, HWW, tb), P(b, HW, tb), P(a, HW, ta), [sa / 1.6, 0, sb / 1.6, 0, sb / 1.6, PT / 0.8, sa / 1.6, PT / 0.8], GREY);
        wall.quad(P(a, HWW, a.w - 0.4), P(b, HWW, b.w - 0.4), P(b, HWW, tb), P(a, HWW, ta), [sa / 1.6, (a.w - 0.4) / 0.8, sb / 1.6, (b.w - 0.4) / 0.8, sb / 1.6, tb / 0.8, sa / 1.6, ta / 0.8], GREY);
      }
      // colisão: corpo (abaixo do piso) e as duas muretas (até o alto das ameias: não se cai do muro andando)
      const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, c = dx / l, s = dz / l, hl = l / 2 + 0.05;
      const lo = Math.min(a.w, b.w), hi = Math.max(a.w, b.w);
      boxes.push({ k: 'corpo', x: mx, z: mz, c, s, hx: hl, hz: HW, y0: Math.min(a.fb, b.fb), y1: lo - 1.7 }); // bem abaixo do piso: na escada íngreme a caixa da frente não vira degrau alto
      // muretas: a corda entre os pontos deslocados de cada lado (na curva, a de dentro é mais curta e não invade o caminho)
      for (const sg of [-1, 1]) {
        const o = (HWW + PT / 2) * sg, ax2 = a.x + a.nx * o, az2 = a.z + a.nz * o, bx2 = b.x + b.nx * o, bz2 = b.z + b.nz * o, ll = Math.hypot(bx2 - ax2, bz2 - az2) || 1;
        boxes.push({ k: 'mureta', x: (ax2 + bx2) / 2, z: (az2 + bz2) / 2, c: (bx2 - ax2) / ll, s: (bz2 - az2) / ll, hx: ll / 2 + 0.03, hz: PT / 2 + 0.05, y0: lo - 1.8, y1: hi + MER });
      }
    }
    // ameias dos dois lados (Mutianyu tem dos dois), de topo plano: na subida ficam em degraus
    for (let sm2 = s0 + 1.2; sm2 < s1 - 0.8; sm2 += 2.2) {
      const p = at(sm2), lo = Math.min(at(sm2 - 0.7).w, at(sm2 + 0.7).w);
      for (const sg of [-1, 1]) wall.box(p.x + p.nx * sg * (HWW + PT / 2), p.z + p.nz * sg * (HWW + PT / 2), p.tx, p.tz, 0.7, PT / 2 + 0.01, y(lo + PAR - 0.05), y(p.w + MER), GREY);
    }
  }

  // torres de vigia
  const towers = [];
  for (const t of T) {
    const q0 = TI.get(t), p = { x: q0.x, z: q0.z }, f = tf.get(t), ux = q0.ux, uz = q0.uz;
    let b0 = 1e9; for (let i = Math.max(0, t - 3); i <= Math.min(n - 1, t + 3); i++) b0 = Math.min(b0, fb(i));
    for (const [oa, ob] of [[TA, TB], [-TA, TB], [TA, -TB], [-TA, -TB]]) b0 = Math.min(b0, H(p.x + ux * oa - uz * ob, p.z + uz * oa + ux * ob) - 4);
    const O = (a, b) => [p.x + ux * a - uz * b, p.z + uz * a + ux * b];
    const bx = (a0, a1, b0_, b1, y0, y1, col = TOWER, g = wall, top = true) => { const [cx, cz] = O((a0 + a1) / 2, (b0_ + b1) / 2); g.box(cx, cz, ux, uz, (a1 - a0) / 2, (b1 - b0_) / 2, y(y0), y(y1), col, top); };
    const col = (a0, a1, b0_, b1, y0, y1) => { const [cx, cz] = O((a0 + a1) / 2, (b0_ + b1) / 2); boxes.push({ k: 'torre' + t, x: cx, z: cz, c: ux, s: uz, hx: (a1 - a0) / 2, hz: (b1 - b0_) / 2, y0, y1 }); };
    // base maciça (pedra clara embaixo) até o piso
    bx(-TA - 0.25, TA + 0.25, -TB - 0.25, TB + 0.25, b0, f, STONE, wall, false);
    bx(-TA + 0.1, TA - 0.1, -TB + 0.1, TB - 0.1, f - 0.3, f, PAVE, floor);
    col(-TA - 0.25, TA + 0.25, -TB - 0.25, TB + 0.25, b0, f - 0.15);
    // paredes com vãos: frente e fundo (porta no meio do caminho e duas janelas), lados (três janelas)
    const wallOpen = (len, ops, put) => {
      let v = -len; const sorted = [...ops].sort((a, b) => a.c - b.c);
      for (const o of sorted) {
        const a = o.c - o.w / 2, b = o.c + o.w / 2;
        if (a > v) put(v, a, f, f + THT);
        if (o.y0 > f) put(a, b, f, o.y0);
        put(a, b, o.y1, f + THT);
        v = b;
      }
      if (len > v) put(v, len, f, f + THT);
    };
    const win = (c) => ({ c, w: 0.8, y0: f + 1.3, y1: f + 2.6 });
    // faces: frente/fundo (u = ±TA, ao longo de v) e lados (v = ±TB, ao longo de u); portas onde o caminho passa
    const FACES = { F: [[TA - TTH, TA], TB, [-3.2, 3.2], 'v'], B: [[-TA, -TA + TTH], TB, [-3.2, 3.2], 'v'], L: [[TB - TTH, TB], TA - TTH, [-2.3, 0, 2.3], 'u'], R: [[-TB, -TB + TTH], TA - TTH, [-2.3, 0, 2.3], 'u'] };
    for (const [name, [fx, len, wins, ax]] of Object.entries(FACES)) {
      const doors = [q0.out, q0.in].filter((d) => d && d.face === name).map((d) => d.c).sort((a, b) => a - b);
      const ops = [...doors.map((c) => ({ c, w: 3.2, y0: f, y1: f + 3.0 })), ...wins.filter((c) => doors.every((dc) => Math.abs(c - dc) > 2.3)).map(win)];
      wallOpen(len, ops, (a, b, y0, y1) => (ax === 'v' ? bx(fx[0], fx[1], a, b, y0, y1) : bx(a, b, fx[0], fx[1], y0, y1)));
      const full = ax === 'v' ? TB : TA, colF = (a, b) => (ax === 'v' ? col(fx[0], fx[1], a, b, f - 0.5, f + THT) : col(a, b, fx[0], fx[1], f - 0.5, f + THT));
      let v0 = -full; for (const dc of doors) { if (dc - 1.6 > v0 + 0.05) colF(v0, dc - 1.6); v0 = dc + 1.6; }
      if (full > v0 + 0.05) colF(v0, full);
    }
    // corredor de porta a porta (como os corredores abobadados das torres de verdade): pilares compridos dos dois
    // lados do caminho — por dentro ninguém fica preso num canto tentando achar a outra porta
    if (q0.in && q0.out) {
      const fp = (d) => (d.face === 'F' ? [TA, d.c] : d.face === 'B' ? [-TA, d.c] : d.face === 'L' ? [d.c, TB] : [d.c, -TB]);
      const A = fp(q0.in), B = fp(q0.out); let du = B[0] - A[0], dv = B[1] - A[1]; const L = Math.hypot(du, dv); du /= L; dv /= L;
      const hl = L / 2 - TTH * 1.1, wx = ux * du - uz * dv, wz = uz * du + ux * dv;
      if (hl > 0.5) for (const sg of [-1, 1]) {
        const mu = (A[0] + B[0]) / 2 - dv * sg * 1.85, mv = (A[1] + B[1]) / 2 + du * sg * 1.85, [cx, cz] = O(mu, mv);
        wall.box(cx, cz, wx, wz, hl, 0.25, y(f), y(f + THT), TOWER);
        boxes.push({ k: 'torre' + t, x: cx, z: cz, c: wx, s: wz, hx: hl, hz: 0.25, y0: f - 0.5, y1: f + THT });
      }
    }
    // laje do teto com beiral, mureta e ameias em volta
    const R0 = f + THT, R1 = R0 + 0.45;
    bx(-TA - 0.3, TA + 0.3, -TB - 0.3, TB + 0.3, R0, R1);
    col(-TA - 0.3, TA + 0.3, -TB - 0.3, TB + 0.3, R0, R1);
    for (const sg of [-1, 1]) {
      bx(-TA - 0.3, TA + 0.3, sg * (TB + 0.3) - 0.225 - sg * 0.225, sg * (TB + 0.3) + 0.225 - sg * 0.225, R1, R1 + 0.9);
      bx(sg * (TA + 0.3) - 0.225 - sg * 0.225, sg * (TA + 0.3) + 0.225 - sg * 0.225, -TB + 0.15, TB - 0.15, R1, R1 + 0.9);
      col(-TA - 0.3, TA + 0.3, sg * (TB + 0.3) - 0.45 * (sg > 0 ? 1 : 0), sg * (TB + 0.3) + 0.45 * (sg > 0 ? 0 : 1), R1, R1 + 1.7);
      col(sg * (TA + 0.3) - 0.45 * (sg > 0 ? 1 : 0), sg * (TA + 0.3) + 0.45 * (sg > 0 ? 0 : 1), -TB - 0.3, TB + 0.3, R1, R1 + 1.7);
      for (let q = -TA; q <= TA + 0.01; q += 2.3) bx(q - 0.55, q + 0.55, sg * (TB + 0.075) - 0.225, sg * (TB + 0.075) + 0.225, R1 + 0.9, R1 + 1.7);
      for (let q = -TB + 1.15; q <= TB - 1.1; q += 2.4) bx(sg * (TA + 0.075) - 0.225, sg * (TA + 0.075) + 0.225, q - 0.55, q + 0.55, R1 + 0.9, R1 + 1.7);
    }
    // pavilhão de telhado (algumas torres): quatro pilares e telhado de quatro águas de telha escura
    if (pav.has(t)) {
      for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) bx(a * 2.6 - 0.18, a * 2.6 + 0.18, b * 2.8 - 0.18, b * 2.8 + 0.18, R1, R1 + 2.6, [0.62, 0.2, 0.15], roof);
      const e = R1 + 2.5, ap = [...O(0, 0)], C4 = [[TA - 0.6, TB - 0.4], [TA - 0.6, -TB + 0.4], [-TA + 0.6, -TB + 0.4], [-TA + 0.6, TB - 0.4]].map(([a, b]) => O(a, b));
      for (let q = 0; q < 4; q++) { const a = C4[q], b = C4[(q + 1) % 4]; roof.tri([a[0], y(e), a[1]], [b[0], y(e), b[1]], [ap[0], y(e + 2.3), ap[1]], [0.4, 0.39, 0.38]); }
    }
    towers.push({ x: p.x, z: p.z, ux, uz, f });
  }

  const tx = textures();
  const group = new THREE.Group();
  group.add(wall.mesh(new THREE.MeshLambertMaterial({ map: tx.brick, vertexColors: true, side: THREE.DoubleSide })));
  group.add(floor.mesh(new THREE.MeshLambertMaterial({ map: tx.floor, vertexColors: true, side: THREE.DoubleSide })));
  if (roof.P.length) group.add(roof.mesh(new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, side: THREE.DoubleSide })));

  // piso caminhável: dentro de torre, o piso dela; no caminho, a rampa do alto (as escadas desenhadas ficam a ±11 cm)
  const surface = (x, z) => {
    for (const q of towers) {
      const dx = x - q.x, dz = z - q.z;
      if (Math.abs(dx * q.ux + dz * q.uz) < TA - TTH + 0.05 && Math.abs(-dx * q.uz + dz * q.ux) < TB - TTH + 0.05) return q.f;
    }
    const i = W.nearest(x, z); if (i < 0) return null;
    let best = null;
    for (const j of [i - 1, i]) {
      if (j < 0 || j + 1 >= n) continue;
      const ex = X[j + 1] - X[j], ez = Z[j + 1] - Z[j], l2 = ex * ex + ez * ez; if (!l2) continue;
      const t = ((x - X[j]) * ex + (z - Z[j]) * ez) / l2; if (t < -0.05 || t > 1.05) continue;
      const tc = Math.max(0, Math.min(1, t)), d = Math.abs((x - X[j] - ex * tc) * -ez + (z - Z[j] - ez * tc) * ex) / Math.sqrt(l2);
      if (d <= HWW + 0.05) { const v = w[j] + (w[j + 1] - w[j]) * tc; if (best == null || v > best) best = v; }
    }
    return best;
  };
  return { group, boxes, surface, ext: W.R + 20, towers: T.length, length: W.L, dbg: { T, TI, w } };
}
