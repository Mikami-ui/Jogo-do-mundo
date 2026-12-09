// Ponte Golden Gate: torres de 227 m acima da água com os pórticos art déco, cabos principais, pendurais a cada
// 15 m, tabuleiro com a treliça laranja e a pista caminhável, pilares de concreto das ancoragens, o arco sobre
// Fort Point e os blocos das ancoragens. Torres, ancoragens e pilares nas posições do OpenStreetMap (vão de 1.284 m).
// Montada sobre o relevo detalhado (como a muralha): a pista do mapa em cima da ponte sai e as cabeceiras emendam
// na altura do tabuleiro.
import * as THREE from 'three';
import { RE, RM, DEG, lonToMx, latToMy } from './geo.js';
import { Geo } from './greatwall.js';

export const GG = {
  lat: 37.8197475, lon: -122.4785595,
  south: [37.814004, -122.477887], north: [37.825491, -122.479232],   // torres (pilares do mapa)
  ancS: [37.80941, -122.477428], ancN: [37.828946, -122.479651],       // blocos das ancoragens
  endS: [37.8091, -122.47731], endN: [37.82948, -122.4797],            // fim do tabuleiro (a estrada do mapa segue dali)
};
export const GG_PTS = [GG.south, GG.north, GG.ancS, GG.ancN];
const Y_T = 69, Y_M = 74, Y_ES = 62, Y_EN = 63; // pista (m acima do mar): nas torres, no meio do vão e nas pontas
const TOP = 227, CAB = 14.5, HALF = 12.7;        // topo das torres; cabos a 14,5 m do eixo; meia largura do tabuleiro

function axis(it, k) {
  const P = ([la, lo]) => [(lonToMx(lo) - it.mx) * k, (it.my - latToMy(la)) * k];
  const S = P(GG.south), N = P(GG.north), L = Math.hypot(N[0] - S[0], N[1] - S[1]);
  const ux = (N[0] - S[0]) / L, uz = (N[1] - S[1]) / L, px = -uz, pz = ux; // eixo (sul → norte) e lado (leste)
  const proj = (x, z) => [(x - S[0]) * ux + (z - S[1]) * uz, (x - S[0]) * px + (z - S[1]) * pz];
  const at = (s, l) => [S[0] + ux * s + px * l, S[1] + uz * s + pz * l];
  return { S, N, L, ux, uz, px, pz, proj, at, sS: proj(...P(GG.endS))[0], sN: proj(...P(GG.endN))[0], sAS: proj(...P(GG.ancS))[0], sAN: proj(...P(GG.ancN))[0] };
}
function roadY(A, s) {
  if (s <= 0) return Y_T + (Y_ES - Y_T) * Math.min(1, s / A.sS);
  if (s >= A.L) return Y_T + (Y_EN - Y_T) * Math.min(1, (s - A.L) / (A.sN - A.L));
  return Y_T + (Y_M - Y_T) * Math.sin(Math.PI * s / A.L);
}
// para o mapa de ruas: ponto (Mercator) em cima da ponte → { cut }; logo depois das cabeceiras → { y } do tabuleiro
export function ggRoad(it) {
  const k = Math.cos(it.lat * DEG) * RE / RM, A = axis(it, k);
  return (mx, my) => {
    const [s, l] = A.proj((mx - it.mx) * k, (it.my - my) * k);
    if (Math.abs(l) > 30 || s < A.sS - 70 || s > A.sN + 70) return null;
    if (s >= A.sS && s <= A.sN) return Math.abs(l) < 22 ? { cut: true, y: null } : null;
    return { cut: false, y: roadY(A, s < A.sS ? A.sS : A.sN) };
  };
}

const texCache = new Map();
function canvasTex(key, w, h, draw) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  texCache.set(key, t); return t;
}
const ORANGE = '#c0362c';
// treliça de enrijecimento (Warren com montantes): um painel de 7,6 m por repetição
const trussTex = () => canvasTex('gg-trelica', 128, 128, (x, w, h) => {
  x.clearRect(0, 0, w, h); x.strokeStyle = ORANGE; x.lineCap = 'square';
  x.lineWidth = 14; x.beginPath(); x.moveTo(0, 7); x.lineTo(w, 7); x.moveTo(0, h - 7); x.lineTo(w, h - 7); x.stroke(); // banzos
  x.lineWidth = 8; x.beginPath(); x.moveTo(4, 0); x.lineTo(4, h); x.moveTo(4, h - 7); x.lineTo(w / 2, 7); x.lineTo(w - 4, h - 7); x.moveTo(w / 2, 0); x.lineTo(w / 2, h); x.stroke();
});
const railTex = () => canvasTex('gg-grade', 64, 32, (x, w, h) => {
  x.clearRect(0, 0, w, h); x.fillStyle = ORANGE; x.fillRect(0, 0, w, 5); x.fillRect(0, h - 4, w, 4);
  for (let i = 0; i < w; i += 8) x.fillRect(i, 0, 3, h);
});
const roadTex = () => canvasTex('gg-pista', 64, 64, (x, w, h) => {
  x.fillStyle = '#4b4b4d'; x.fillRect(0, 0, w, h);
  x.fillStyle = 'rgba(230,230,220,0.9)'; for (const u of [10.6, 21.3, 42.7, 53.3]) x.fillRect(u - 0.6, 0, 1.2, h / 2); // faixas tracejadas
  x.fillStyle = '#d8b23a'; x.fillRect(31, 0, 2, h); // divisória do meio
});

export function buildGG(it, W, H, base) {
  const A = axis(it, W.k), { ux, uz, px, pz } = A, boxes = [], group = new THREE.Group();
  const gO = new Geo(), gC = new Geo(), gT = new Geo(), gG = new Geo(), gR = new Geo();
  const OR = [1, 1, 1], CO = [1, 1, 1];
  const P3 = (s, l, y) => { const [x, z] = A.at(s, l); return [x, y - base, z]; };
  // caixa alinhada com a ponte: centro (s, l), meias medidas ao longo (hu) e de lado (hv), y absolutos
  const bx = (G, s, l, hu, hv, y0, y1, col, coll = true) => {
    const [x, z] = A.at(s, l); G.box(x, z, ux, uz, hu, hv, y0 - base, y1 - base, col);
    if (coll) boxes.push({ x, z, c: ux, s: uz, hx: hu, hz: hv, y0, y1 });
  };
  // viga entre dois pontos (s, l, y) com seção 2hw (ao longo da ponte) × 2hd
  const beam = (G, a, b, hw, hd, col) => {
    const A3 = P3(...a), B3 = P3(...b), d = new THREE.Vector3(B3[0] - A3[0], B3[1] - A3[1], B3[2] - A3[2]).normalize();
    const e1 = Math.abs(d.x * ux + d.z * uz) < 0.9 ? new THREE.Vector3(ux, 0, uz) : new THREE.Vector3(px, 0, pz); // cabo ao longo da ponte: usa o lado
    const e2 = new THREE.Vector3().crossVectors(d, e1).normalize(), e1b = new THREE.Vector3().crossVectors(e2, d).normalize();
    const C = (p, i, j) => [p[0] + e1b.x * hw * i + e2.x * hd * j, p[1] + e1b.y * hw * i + e2.y * hd * j, p[2] + e1b.z * hw * i + e2.z * hd * j];
    const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let q = 0; q < 4; q++) { const [i0, j0] = cs[q], [i1, j1] = cs[(q + 1) % 4]; G.quad(C(A3, i0, j0), C(A3, i1, j1), C(B3, i1, j1), C(B3, i0, j0), [0, 0, 1, 0, 1, 1, 0, 1], col); }
  };
  const ground = (s, l) => { const [x, z] = A.at(s, l); return H(x, z); };
  // ---------- torres ----------
  const TIERS = [[13, 95, 8, 4.5], [95, 135, 7.1, 4.2], [135, 175, 6.3, 3.95], [175, 213, 5.6, 3.7], [213, TOP, 5, 3.5]];
  for (const s0 of [0, A.L]) {
    bx(gC, s0, 0, 12, 21.5, -12, 13, CO);                                               // pilar de concreto (defensa)
    for (const sd of [-1, 1]) for (const [y0, y1, hu, hv] of TIERS) bx(gO, s0, sd * 17.5, hu, hv, y0, y1, OR); // pernas em degraus
    for (const [y0, y1] of [[100, 110], [140, 148.5], [178, 186.5], [214, 224]]) bx(gO, s0, 0, 3.2, 14, y0, y1, [0.93, 0.93, 0.93]); // pórticos
    for (const sd of [-1, 1]) { bx(gO, s0 - sd * 4.2, sd * 17.5, 0.6, 4.6, TOP, TOP + 3.5, OR, false); } // selas dos cabos
    // contraventamento em X embaixo do tabuleiro e a viga logo abaixo dele
    beam(gO, [s0, -13, 16], [s0, 13, 56], 2.2, 1.0, OR); beam(gO, [s0, 13, 16], [s0, -13, 56], 2.2, 1.0, OR);
    bx(gO, s0, 0, 2.4, 14, 56, 59, OR);
  }
  // ---------- tabuleiro ----------
  const step = 12;
  for (let s0 = A.sS; s0 < A.sN - 0.01; s0 += step) {
    const s1 = Math.min(A.sN, s0 + step), y0 = roadY(A, s0), y1 = roadY(A, s1);
    const q = (G, l0, l1, d0, d1, uv, col) => G.quad(P3(s0, l0, y0 + d0), P3(s1, l0, y1 + d0), P3(s1, l1, y1 + d1), P3(s0, l1, y0 + d1), uv, col);
    q(gR, -9.7, 9.7, 0, 0, [0, s0 / 8, 0, s1 / 8, 1, s1 / 8, 1, s0 / 8], CO);                      // pista (6 faixas)
    for (const sd of [-1, 1]) {
      q(gC, sd * 9.7, sd * HALF, 0.22, 0.22, [0, 0, 1, 0, 1, 1, 0, 1], [0.8, 0.79, 0.76]);           // calçada
      q(gC, sd * 9.7, sd * 9.7, 0, 0.22, [0, 0, 1, 0, 1, 1, 0, 1], [0.7, 0.7, 0.68]);                // meio-fio
      q(gT, sd * 12.95, sd * 12.95, -7.6, 0.3, [s0 / 7.6, 0, s1 / 7.6, 0, s1 / 7.6, 1, s0 / 7.6, 1], OR); // treliça
      gG.quad(P3(s0, sd * HALF, y0 + 0.2), P3(s1, sd * HALF, y1 + 0.2), P3(s1, sd * HALF, y1 + 1.45), P3(s0, sd * HALF, y0 + 1.45), [s0 / 2.4, 0, s1 / 2.4, 0, s1 / 2.4, 1, s0 / 2.4, 1], OR); // grade
    }
    q(gO, -12.95, 12.95, -7.6, -7.6, [0, 0, 1, 0, 1, 1, 0, 1], [0.62, 0.6, 0.6]);                  // fundo (contraventamento)
    q(gO, -12.95, 12.95, -0.4, -0.4, [0, 0, 1, 0, 1, 1, 0, 1], [0.55, 0.55, 0.55]);                // laje vista de baixo
    const sm = (s0 + s1) / 2, ym = Math.min(y0, y1);
    boxes.push({ ...xz(A, sm, 0), c: ux, s: uz, hx: (s1 - s0) / 2 + 0.1, hz: 12.95, y0: ym - 7.6, y1: ym - 0.6 }); // corpo
    for (const sd of [-1, 1]) boxes.push({ ...xz(A, sm, sd * 13.05), c: ux, s: uz, hx: (s1 - s0) / 2 + 0.1, hz: 0.3, y0: ym - 1, y1: Math.max(y0, y1) + 1.4 }); // grade
  }
  // postes de luz a cada 50 m
  for (let s0 = A.sS + 10; s0 < A.sN; s0 += 50) for (const sd of [-1, 1]) { const y = roadY(A, s0); bx(gO, s0, sd * 12.2, 0.12, 0.12, y + 0.2, y + 7.5, OR, false); bx(gC, s0, sd * 11.6, 0.6, 0.18, y + 7.2, y + 7.55, [1, 0.97, 0.85], false); }
  // ---------- cabos principais e pendurais ----------
  const sP1 = -343, sP2 = -457, sPN = A.L + 343;
  const yP = (s) => roadY(A, s) + 14;
  const cable = (s) => {
    if (s >= 0 && s <= A.L) { const t = 2 * s / A.L - 1; return TOP - 2 - (TOP - 2 - (Y_M + 4)) * (1 - t * t); }
    if (s < 0 && s >= sP1) { const t = s / sP1; return TOP - 2 + (yP(sP1) - TOP + 2) * t - 4 * 11 * t * (1 - t); }
    if (s > A.L && s <= sPN) { const t = (s - A.L) / 343; return TOP - 2 + (yP(sPN) - TOP + 2) * t - 4 * 11 * t * (1 - t); }
    return null;
  };
  const cs = []; for (let s = sP1; s <= sPN; s += 12) cs.push(s); cs.push(sPN);
  for (const sd of [-1, 1]) {
    for (let i = 0; i + 1 < cs.length; i++) beam(gO, [cs[i], sd * CAB, cable(cs[i])], [cs[i + 1], sd * CAB, cable(cs[i + 1])], 0.55, 0.55, OR);
    // do pilar até a ancoragem
    beam(gO, [sP1, sd * CAB, yP(sP1)], [A.sAS + 30, sd * CAB, 44], 0.55, 0.55, OR);
    beam(gO, [sPN, sd * CAB, yP(sPN)], [A.sAN - 25, sd * CAB, 56], 0.55, 0.55, OR);
  }
  const lp = [];
  for (const [a, b] of [[sP1 + 8, -6], [6, A.L - 6], [A.L + 6, sPN - 8]]) for (let s = a; s <= b; s += 15.24) {
    const yc = cable(s), yr = roadY(A, s); if (yc == null || yc - yr < 1.5) continue;
    for (const sd of [-1, 1]) { const p0 = P3(s, sd * CAB, yc), p1 = P3(s, sd * 13, yr + 0.3); lp.push(...p0, ...p1); }
  }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xb53a2e })); group.add(lines);
  // ---------- pilares de concreto (art déco) das pontas dos vãos laterais e o arco sobre Fort Point ----------
  for (const s0 of [sP1, sP2, sPN]) {
    const g0 = Math.min(ground(s0, -17), ground(s0, 17), ground(s0, 0)) - 3, yt = roadY(A, s0) + (s0 === sP2 ? 2 : 14);
    for (const sd of [-1, 1]) { bx(gC, s0, sd * 17.5, 6, 4.2, g0, yt, CO); bx(gC, s0, sd * 17.5, 5, 3.6, yt, yt + 1.5, [0.9, 0.88, 0.84]); }
    bx(gC, s0, 0, 4, 14, roadY(A, s0) - 11, roadY(A, s0) - 7.6, CO);
  }
  { // arco de aço entre os pilares sobre o forte (vão de 114 m)
    const ga = Math.min(ground(sP1, 0), ground(sP2, 0)) + 4, yc = roadY(A, (sP1 + sP2) / 2) - 9, n = 12;
    const ay = (t) => ga + (yc - ga) * (1 - (2 * t - 1) ** 2), as = (t) => sP1 + (sP2 - sP1) * t;
    for (const sd of [-1, 1]) {
      for (let i = 0; i < n; i++) beam(gO, [as(i / n), sd * 10.5, ay(i / n)], [as((i + 1) / n), sd * 10.5, ay((i + 1) / n)], 1.2, 0.9, OR);
      for (let i = 1; i < n; i++) beam(gO, [as(i / n), sd * 10.5, ay(i / n)], [as(i / n), sd * 10.5, roadY(A, as(i / n)) - 7.6], 0.35, 0.35, OR);
    }
  }
  // pilares do viaduto sul (entre o arco e a ponta)
  for (const s0 of [-500, -535]) { const g0 = Math.min(ground(s0, -10), ground(s0, 10)) - 3, y = roadY(A, s0) - 7.6; for (const sd of [-1, 1]) bx(gC, s0, sd * 10, 2.2, 2.2, g0, y, CO); }
  // ---------- ancoragens ----------
  for (const [s0, hu, hv, top] of [[A.sAS, 52, 21.5, 46], [A.sAN, 56, 25, roadY(A, A.sN) - 8.5]]) {
    let g0 = Infinity; for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) g0 = Math.min(g0, ground(s0 + a * hu, b * hv));
    bx(gC, s0, 0, hu, hv, g0 - 3, Math.max(top, g0 + 4), CO);
  }
  // ---------- malhas ----------
  const add = (G, m) => { const o = G.mesh(m); group.add(o); return o; };
  add(gO, new THREE.MeshLambertMaterial({ color: 0xc0362c, vertexColors: true, side: THREE.DoubleSide }));
  add(gC, new THREE.MeshLambertMaterial({ color: 0xbab5ab, vertexColors: true }));
  add(gR, new THREE.MeshLambertMaterial({ color: 0xffffff, map: roadTex(), vertexColors: true, side: THREE.DoubleSide }));
  add(gT, new THREE.MeshLambertMaterial({ color: 0xffffff, map: trussTex(), alphaTest: 0.5, vertexColors: true, side: THREE.DoubleSide }));
  add(gG, new THREE.MeshLambertMaterial({ color: 0xffffff, map: railTex(), alphaTest: 0.5, vertexColors: true, side: THREE.DoubleSide }));
  // piso caminhável: a pista e as calçadas (com 12 m a mais nas pontas, para emendar na estrada do mapa)
  const surface = (x, z) => {
    const [s, l] = A.proj(x, z);
    if (s < A.sS - 12 || s > A.sN + 12 || Math.abs(l) > HALF) return null;
    return roadY(A, Math.max(A.sS, Math.min(A.sN, s))) + (Math.abs(l) > 9.7 ? 0.22 : 0) + 0.02;
  };
  return { group, boxes, surface, ext: W.R + 250 };
}
function xz(A, s, l) { const [x, z] = A.at(s, l); return { x, z }; }
