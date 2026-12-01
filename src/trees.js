// Etapa 3 — árvores de verdade e leves para celular.
// • Perto: modelo 3D com tronco e galhos (casca) e folhas em cartões recortados — a textura das folhas é
//   desenhada folha por folha no começo do jogo (nada é baixado da rede).
// • Longe: "impostor". No começo do jogo cada espécie é fotografada de 9 ângulos (cor e direção da superfície);
//   cada árvore distante vira um único cartão virado para a câmera com a foto do ângulo certo, iluminada pelo
//   sol, pela neblina e pela noite como todo o resto do mundo.
// • A troca entre o modelo e o cartão é pontilhada (sem "pulo"); no limite da distância o cartão some aos poucos.
// • Espécies: folhosa de copa redonda, folhosa de copa larga (tropical), pinheiro e araucária (serra do Sul).
import * as THREE from 'three';
import { getTextures } from './textures.js';

export const FOLHOSA = 0, LARGA = 1, PINHEIRO = 2, ARAUCARIA = 3;
const NV = 4, NF = 9, GRID = 6, EL1 = 0.6981317; // 4 espécies × 9 fotos (4 de lado, 4 do alto a 40°, 1 de cima)
const UP = new THREE.Vector3(0, 1, 0);
const s2l = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lin = (r, g, b) => [s2l(r), s2l(g), s2l(b)];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------------- textura das folhas (4 células: folhas largas, folhinhas miúdas, agulhas, tufo de araucária) ----------------
function drawLeaves(S) {
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d', { willReadFrequently: true });
  const C = S / 2, R = rng(1234);
  const hsl = (h, s, l, a = 1) => `hsla(${h.toFixed(1)},${s.toFixed(1)}%,${l.toFixed(1)}%,${a})`;
  g.lineCap = 'round';
  const leaf = (x, y, ang, len, wid, h, s, l) => {
    g.save(); g.translate(x, y); g.rotate(ang - Math.PI / 2);
    g.beginPath(); g.moveTo(0, 0);
    g.bezierCurveTo(wid * 1.1, len * 0.2, wid * 0.85, len * 0.72, 0, len);
    g.bezierCurveTo(-wid * 0.85, len * 0.72, -wid * 1.1, len * 0.2, 0, 0);
    const gr = g.createLinearGradient(0, 0, 0, len);
    gr.addColorStop(0, hsl(h, s, l * 0.78)); gr.addColorStop(1, hsl(h + 5, s, Math.min(l * 1.18, 62)));
    g.fillStyle = gr; g.fill();
    g.lineWidth = Math.max(1, wid * 0.08); g.strokeStyle = hsl(h, s, l * 0.55, 0.45); g.stroke();
    g.beginPath(); g.moveTo(0, len * 0.05); g.lineTo(0, len * 0.88);
    g.lineWidth = Math.max(1, wid * 0.09); g.strokeStyle = hsl(h - 8, Math.max(s - 12, 5), l + 16, 0.5); g.stroke();
    g.restore();
  };
  const twig = (x, y, ang, len, steps, curl, w, col) => {
    const pts = []; g.beginPath(); g.moveTo(x, y);
    for (let i = 1; i <= steps; i++) { ang += (R() - 0.5) * curl; x += Math.cos(ang) * len / steps; y += Math.sin(ang) * len / steps; g.lineTo(x, y); pts.push([x, y, ang]); }
    g.lineWidth = w; g.strokeStyle = col; g.stroke(); return pts;
  };
  const needle = (x, y, a, l, w, h, s, lt) => { g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.lineWidth = w; g.strokeStyle = hsl(h, s, lt); g.stroke(); };
  const clip = (cx, cy) => { g.restore(); g.save(); g.beginPath(); g.rect(cx * C + 2, cy * C + 2, C - 4, C - 4); g.clip(); }; // cada desenho fica dentro da sua célula
  g.save();
  // célula 0 — raminhos com folhas largas (copa redonda)
  clip(0, 0);
  for (let t = 0; t < 4; t++) {
    const pts = twig(C * 0.5, C * 0.985, -Math.PI / 2 + (t - 1.5) * 0.36 + (R() - 0.5) * 0.12, C * (0.6 + R() * 0.16), 9, 0.14, C * 0.014, '#4b3b2a');
    pts.forEach(([x, y, pa], i) => {
      if (i < 2) return;
      const sc = 0.65 + 0.35 * (i / pts.length);
      for (const sd of [-1, 1]) {
        if (R() < 0.12) continue;
        const len = C * (0.15 + R() * 0.07) * sc, back = R() < 0.2;
        leaf(x, y, pa + sd * (0.7 + R() * 0.45), len, len * 0.34, back ? 80 + R() * 10 : 90 + R() * 24, back ? 22 + R() * 10 : 40 + R() * 22, back ? 40 + R() * 8 : 25 + R() * 15);
      }
    });
    const e = pts[pts.length - 1]; leaf(e[0], e[1], e[2], C * 0.17, C * 0.058, 98, 50, 30);
  }
  // célula 1 — folhinhas miúdas em raminhos (copa larga tropical: figueira, tipuana, jacarandá)
  clip(1, 0);
  for (let t = 0; t < 7; t++) {
    const pts = twig(C * 1.5, C * 0.985, -Math.PI / 2 + (t - 3) * 0.24 + (R() - 0.5) * 0.1, C * (0.58 + R() * 0.24), 13, 0.12, C * 0.01, '#4a3a29');
    pts.forEach(([x, y, pa], i) => {
      if (i < 2) return;
      for (const sd of [-1, 1]) { const len = C * (0.06 + R() * 0.035); leaf(x, y, pa + sd * (0.95 + R() * 0.4), len, len * 0.42, 94 + R() * 22, 38 + R() * 24, 23 + R() * 14); }
    });
    const e = pts[pts.length - 1]; leaf(e[0], e[1], e[2], C * 0.075, C * 0.03, 104, 48, 27);
  }
  // célula 2 — ramo de pinheiro (agulhas em leque)
  clip(0, 1);
  {
    const main = twig(C * 0.5, C * 1.985, -Math.PI / 2, C * 0.9, 40, 0.05, C * 0.013, '#3d3022');
    const needles = (pts, len, w) => { for (const [x, y, pa] of pts) for (const sd of [-1, 1]) needle(x, y, pa + sd * (0.55 + R() * 0.35), len * (0.75 + R() * 0.5), w, 118 + R() * 26, 30 + R() * 18, 17 + R() * 15); };
    needles(main.slice(3), C * 0.09, C * 0.0085);
    for (let i = 4; i < 37; i += 2) {
      const [x, y, pa] = main[i];
      for (const sd of [-1, 1]) { if (R() < 0.15) continue; needles(twig(x, y, pa + sd * (0.6 + R() * 0.3), C * (0.14 + 0.24 * (1 - i / 40)), 10, 0.08, C * 0.006, '#3d3022'), C * 0.065, C * 0.008); }
    }
  }
  // célula 3 — tufo de araucária (grimpas curvadas para cima, agulhas curtas e grossas)
  clip(1, 1);
  {
    const stem = twig(C * 1.5, C * 1.985, -Math.PI / 2, C * 0.4, 10, 0.05, C * 0.017, '#4a3a2a');
    const [sx, sy] = stem[stem.length - 1];
    for (let b = 0; b < 9; b++) {
      const br = twig(sx, sy, -Math.PI / 2 + (b - 4) * 0.3 + (R() - 0.5) * 0.1, C * (0.3 + R() * 0.16), 12, 0.1, C * 0.008, '#3a2f22');
      for (const [x, y, pa] of br) for (let k = 0; k < 4; k++) needle(x, y, pa + (R() - 0.5) * 2.2, C * (0.035 + R() * 0.035), C * 0.012, 112 + R() * 24, 28 + R() * 16, 17 + R() * 14);
    }
  }
  g.restore();
  return new Uint8Array(g.getImageData(0, 0, S, S).data.buffer);
}
// espalha a cor das folhas para os pixels transparentes (sem contorno escuro no filtro) — busca em largura
function bleed(d, S) {
  const N = S * S, dist = new Uint8Array(N).fill(255), q = new Int32Array(N);
  let qh = 0, qt = 0, sr = 0, sg = 0, sb = 0, sn = 0;
  for (let i = 0; i < N; i++) if (d[i * 4 + 3] > 0) { dist[i] = 0; q[qt++] = i; sr += d[i * 4]; sg += d[i * 4 + 1]; sb += d[i * 4 + 2]; sn++; }
  const go = (i, j, nd) => { if (dist[j] !== 255) return; dist[j] = nd; d[j * 4] = d[i * 4]; d[j * 4 + 1] = d[i * 4 + 1]; d[j * 4 + 2] = d[i * 4 + 2]; q[qt++] = j; };
  while (qh < qt) {
    const i = q[qh++], nd = dist[i] + 1; if (nd > 14) continue;
    const x = i % S;
    if (x > 0) go(i, i - 1, nd); if (x < S - 1) go(i, i + 1, nd); if (i >= S) go(i, i - S, nd); if (i < N - S) go(i, i + S, nd);
  }
  if (sn) for (let i = 0; i < N; i++) if (dist[i] === 255) { d[i * 4] = sr / sn; d[i * 4 + 1] = sg / sn; d[i * 4 + 2] = sb / sn; }
}
// níveis de mipmap: cor média ponderada pela opacidade e opacidade reajustada para manter a cobertura de cada
// célula — sem isso as folhas "somem" de longe (o filtro comum vai deixando tudo transparente)
function mipChain(d0, S, cells) {
  const out = [{ data: d0, width: S, height: S }], cs0 = S / cells, cov = new Float32Array(cells * cells);
  for (let cy = 0; cy < cells; cy++) for (let cx = 0; cx < cells; cx++) {
    let n = 0; for (let y = cy * cs0; y < (cy + 1) * cs0; y++) for (let x = cx * cs0; x < (cx + 1) * cs0; x++) if (d0[(y * S + x) * 4 + 3] >= 128) n++;
    cov[cy * cells + cx] = n / (cs0 * cs0);
  }
  let cur = d0, w = S;
  while (w > 1) {
    const nw = w >> 1, nd = new Uint8Array(nw * nw * 4);
    for (let y = 0; y < nw; y++) for (let x = 0; x < nw; x++) {
      let r = 0, g = 0, b = 0, a = 0, r0 = 0, g0 = 0, b0 = 0;
      for (let k = 0; k < 4; k++) {
        const o = ((y * 2 + (k >> 1)) * w + x * 2 + (k & 1)) * 4, al = cur[o + 3];
        r += cur[o] * al; g += cur[o + 1] * al; b += cur[o + 2] * al; a += al; r0 += cur[o]; g0 += cur[o + 1]; b0 += cur[o + 2];
      }
      const o = (y * nw + x) * 4;
      if (a > 0) { nd[o] = r / a; nd[o + 1] = g / a; nd[o + 2] = b / a; } else { nd[o] = r0 / 4; nd[o + 1] = g0 / 4; nd[o + 2] = b0 / 4; }
      nd[o + 3] = a / 4;
    }
    const cs = nw / cells;
    if (cs >= 2) for (let cy = 0; cy < cells; cy++) for (let cx = 0; cx < cells; cx++) {
      const hist = new Uint32Array(256);
      for (let y = cy * cs; y < (cy + 1) * cs; y++) for (let x = cx * cs; x < (cx + 1) * cs; x++) hist[nd[(y * nw + x) * 4 + 3]]++;
      const want = cov[cy * cells + cx] * cs * cs; let acc = 0, t = 255;
      for (; t > 1; t--) { acc += hist[t]; if (acc >= want) break; }
      const s = Math.min(4, Math.max(0.6, 127.5 / t));
      for (let y = cy * cs; y < (cy + 1) * cs; y++) for (let x = cx * cs; x < (cx + 1) * cs; x++) { const o = (y * nw + x) * 4 + 3; nd[o] = Math.min(255, nd[o] * s); }
    }
    out.push({ data: nd, width: nw, height: nw }); cur = nd; w = nw;
  }
  return out;
}
let leafLevels = null;
function leafTexture(S, drop) {
  if (!leafLevels) { const d = drawLeaves(S); bleed(d, S); leafLevels = mipChain(d, S, 2); }
  const L = leafLevels.slice(drop ? 1 : 0);
  const t = new THREE.DataTexture(L[0].data, L[0].width, L[0].height, THREE.RGBAFormat);
  t.mipmaps = L; t.generateMipmaps = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; t.flipY = false; t.needsUpdate = true;
  return t;
}

// ---------------- modelos (altura 1; a instância escala para a altura real) ----------------
class GB {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.k = []; }
  vert(p, n, u, v, c, k = 1) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.u.push(u, v); this.c.push(c[0], c[1], c[2]); this.k.push(k); return this.p.length / 3 - 1; }
  get count() { return this.p.length / 3; }
}
// tubo afunilado ao longo de uma linha (casca); rad = raio em cada ponto
function tube(B, pts, rad, seg, col, vRep) {
  const n = pts.length, T = V(), tmp = V(), base = B.count; let N = null, len = 0;
  for (let i = 0; i < n; i++) {
    T.subVectors(pts[Math.min(i + 1, n - 1)], pts[Math.max(i - 1, 0)]).normalize();
    if (!N) N = (Math.abs(T.y) < 0.9 ? V(0, 1, 0) : V(1, 0, 0)).cross(T).normalize();
    else N.sub(tmp.copy(T).multiplyScalar(N.dot(T))).normalize();
    const Bv = V().crossVectors(T, N);
    if (i > 0) len += pts[i].distanceTo(pts[i - 1]);
    for (let j = 0; j <= seg; j++) {
      const th = (j / seg) * Math.PI * 2, d = N.clone().multiplyScalar(Math.cos(th)).addScaledVector(Bv, Math.sin(th));
      B.vert(pts[i].clone().addScaledVector(d, rad[i]), d, (j / seg) * 2, len * vRep, col);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const a = base + i * (seg + 1) + j, b = a + seg + 1; B.i.push(a, a + 1, b, a + 1, b + 1, b); }
}
// linha que cresce na direção d0, puxada para cima por "pull" e torta por "jit"
function path(R, p0, d0, len, n, pull, jit) {
  const pts = [p0.clone()], d = d0.clone().normalize(), p = p0.clone();
  for (let i = 0; i < n; i++) { d.addScaledVector(UP, pull).add(V((R() - 0.5) * jit, (R() - 0.5) * jit, (R() - 0.5) * jit)).normalize(); p.addScaledVector(d, len / n); pts.push(p.clone()); }
  return pts;
}
const taper = (n, r0, r1, flare = 1) => Array.from({ length: n }, (_, i) => (r0 + (r1 - r0) * (i / (n - 1))) * (i === 0 ? flare : 1));
// cartão de folhas: a base do raminho (meio de baixo da célula) fica no ponto de apoio e ele cresce para "out"
function quad(L, at, b, n, size, cell, aspect, bright) {
  const t = V().crossVectors(b, n).normalize(), w = size * aspect, cx = cell % 2, cy = cell >> 1;
  const base = at.clone().addScaledVector(b, -size * 0.06), k = L.count;
  for (const [x, y] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) L.vert(base.clone().addScaledVector(t, x * w).addScaledVector(b, y * size), n, (cx + x + 0.5) / 2, (cy + 1 - y) / 2, [1, 1, 1], bright);
  L.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
}
function card(L, R, at, out, size, cell, aspect = 1, cross = false) {
  const b = out.clone().normalize();
  const n = V(R() - 0.5, R() - 0.5, R() - 0.5); n.addScaledVector(b, -n.dot(b));
  if (n.lengthSq() < 1e-6) n.set(1, 0, 0).addScaledVector(b, -b.x);
  n.normalize();
  const br = 0.86 + R() * 0.26;
  quad(L, at, b, n, size, cell, aspect, br);
  if (cross) quad(L, at, b, V().crossVectors(b, n).normalize(), size * 0.92, cell, aspect, br);
}
const randDir = (R, minY = -1) => { for (;;) { const v = V(R() * 2 - 1, R() * 2 - 1, R() * 2 - 1); const l = v.length(); if (l > 0.2 && l <= 1 && v.y / l >= minY) return v.divideScalar(l); } };
const BARK = lin(0.42, 0.35, 0.28), BARK_P = lin(0.36, 0.28, 0.22), BARK_A = lin(0.45, 0.37, 0.3);

function sFolhosa(R) { // copa redonda: tronco, líder, 5 pernadas com galhos e folhas largas
  const B = new GB(), L = new GB(), anchors = [];
  const tp = path(R, V(), V((R() - 0.5) * 0.12, 1, (R() - 0.5) * 0.12), 0.31 + R() * 0.04, 5, 0.05, 0.05);
  tube(B, tp, taper(6, 0.024, 0.016, 1.45), 7, BARK, 7);
  const top = tp[tp.length - 1], lead = path(R, top, UP, 0.34, 3, 0.1, 0.25);
  tube(B, lead, taper(4, 0.015, 0.004), 5, BARK, 7);
  anchors.push([lead[3], UP.clone()], [lead[2], V(R() - 0.5, 0.5, R() - 0.5)]);
  for (let i = 0; i < 6; i++) {
    const az = i * 2.39996 + R() * 0.4, tl = 0.32 + R() * 0.42, s = tp[3 + Math.min(2, Math.floor(R() * 3))];
    const d = V(Math.sin(tl) * Math.cos(az), Math.cos(tl), Math.sin(tl) * Math.sin(az));
    const lp = path(R, s, d, 0.27 + R() * 0.09, 3, 0.14, 0.3);
    tube(B, lp, taper(4, 0.011, 0.004), 5, BARK, 7);
    for (const k of [1, 2, 3]) for (let j = 0; j < 2; j++) {
      const d2 = d.clone().add(V(R() - 0.5, R() * 0.5, R() - 0.5).normalize().multiplyScalar(0.9)).normalize();
      const bp = path(R, lp[k], d2, 0.12 + R() * 0.08, 2, 0.1, 0.3);
      tube(B, bp, taper(3, 0.0045, 0.0015), 4, BARK, 7);
      anchors.push([bp[1], d2], [bp[2], d2]);
    }
    anchors.push([lp[3], d]);
  }
  for (const [p, d] of anchors) { const n = 2 + (R() < 0.5 ? 1 : 0); for (let j = 0; j < n; j++) card(L, R, p, d.clone().add(V(R() - 0.5, R() - 0.3, R() - 0.5).multiplyScalar(1.1)), 0.2 + R() * 0.08, 0, 1, R() < 0.3); }
  shell(L, R, 40, 0.2, 0.07, 0, -0.55);
  return { B, L, trunkR: 0.024, crownY: 0.4 };
}
function sLarga(R) { // copa larga e achatada: tronco curto que se abre em 4 pernadas compridas (tropical)
  const B = new GB(), L = new GB(), anchors = [];
  const tp = path(R, V(), V((R() - 0.5) * 0.1, 1, (R() - 0.5) * 0.1), 0.27 + R() * 0.04, 4, 0.05, 0.06);
  tube(B, tp, taper(5, 0.03, 0.022, 1.55), 7, BARK, 6);
  const top = tp[tp.length - 1];
  for (let i = 0; i < 4; i++) {
    const az = i * 1.5708 + R() * 0.6, tl = 0.95 + R() * 0.3;
    const d = V(Math.sin(tl) * Math.cos(az), Math.cos(tl), Math.sin(tl) * Math.sin(az));
    const lp = path(R, top, d, 0.42 + R() * 0.08, 4, 0.22, 0.2);
    tube(B, lp, taper(5, 0.015, 0.005), 5, BARK, 6);
    for (const k of [2, 3, 4]) for (let j = 0; j < 2; j++) {
      const d2 = d.clone().add(V(R() - 0.5, R() * 0.7, R() - 0.5).normalize().multiplyScalar(0.85)).normalize();
      const bp = path(R, lp[k], d2, 0.13 + R() * 0.08, 2, 0.15, 0.3);
      tube(B, bp, taper(3, 0.005, 0.0015), 4, BARK, 6);
      anchors.push([bp[1], d2], [bp[2], d2]);
    }
    anchors.push([lp[4], d]);
  }
  anchors.push([top.clone().add(V(0, 0.08, 0)), UP.clone()]);
  for (const [p, d] of anchors) { const n = 3; for (let j = 0; j < n; j++) card(L, R, p, d.clone().add(V(R() - 0.5, R() * 0.4, R() - 0.5).multiplyScalar(1.2)), 0.22 + R() * 0.08, 1, 1.05, R() < 0.3); }
  shell(L, R, 38, 0.22, 0.07, 1, -0.4);
  return { B, L, trunkR: 0.03, crownY: 0.3 };
}
function sPinheiro(R) { // cone: tronco até a ponta e verticilos de ramos que encurtam para cima
  const B = new GB(), L = new GB();
  const tp = path(R, V(), UP, 1.0, 8, 0, 0.02);
  tube(B, tp, taper(9, 0.02, 0.002, 1.35), 7, BARK_P, 7);
  for (let w = 0; w < 17; w++) {
    const y = 0.27 + w * 0.042 + (R() - 0.5) * 0.012; if (y > 0.94) break;
    const t = (y - 0.27) / 0.67, len = 0.06 + 0.28 * Math.pow(1 - t, 1.05), nb = w < 10 ? 6 : 5;
    for (let i = 0; i < nb; i++) {
      const az = w * 1.1 + (i * 2 * Math.PI) / nb + (R() - 0.5) * 0.4, droop = -0.1 - 0.12 * (1 - t) + (R() - 0.5) * 0.08;
      const d = V(Math.cos(az), droop, Math.sin(az)).normalize(), at = V(0, y, 0).addScaledVector(d, 0.01);
      const n0 = UP.clone().addScaledVector(d, -d.y).normalize(), br = 0.86 + R() * 0.26;
      for (const roll of [0.5, -0.5]) quad(L, at, d, n0.clone().applyAxisAngle(d, roll + (R() - 0.5) * 0.3), len * 1.05, 2, 0.85, br);
    }
  }
  card(L, R, V(0, 0.88, 0), UP.clone(), 0.14, 2, 0.75, true);
  return { B, L, trunkR: 0.02, crownY: 0.27 };
}
function sAraucaria(R) { // candelabro: tronco alto e reto, galhos no alto curvando para cima, tufos nas pontas
  const B = new GB(), L = new GB();
  const tp = path(R, V(), UP, 0.86, 7, 0, 0.015);
  tube(B, tp, taper(8, 0.017, 0.009, 1.35), 7, BARK_A, 6);
  for (let w = 0; w < 7; w++) {
    const y = 0.56 + w * 0.05, len = 0.32 * (1 - w * 0.1), nb = 7, lift = (0.93 - y) * 0.85;
    for (let i = 0; i < nb; i++) {
      const az = w * 0.45 + (i * 2 * Math.PI) / nb + (R() - 0.5) * 0.3, d = V(Math.cos(az), 0, Math.sin(az)), p0 = V(0, y, 0);
      const pts = [p0, p0.clone().addScaledVector(d, len * 0.4).add(V(0, -0.012, 0)), p0.clone().addScaledVector(d, len * 0.76).add(V(0, lift * 0.35, 0)), p0.clone().addScaledVector(d, len).add(V(0, lift, 0))];
      tube(B, pts, [0.008, 0.006, 0.0045, 0.0035], 4, BARK_A, 6);
      const o = UP.clone().multiplyScalar(0.85).addScaledVector(d, 0.35);
      for (let j = 0; j < 3; j++) card(L, R, pts[3].clone().add(V(0, -0.03, 0)), o.clone().add(V(R() - 0.5, 0, R() - 0.5).multiplyScalar(0.5)), 0.17 + R() * 0.04, 3, 1, j === 0);
      for (let j = 0; j < 2; j++) card(L, R, pts[2], o.clone().addScaledVector(d, 0.4).add(V(R() - 0.5, 0, R() - 0.5).multiplyScalar(0.4)), 0.12 + R() * 0.03, 3, 1, false);
    }
  }
  for (let j = 0; j < 4; j++) card(L, R, V(0, 0.87, 0), V(R() - 0.5, 1, R() - 0.5), 0.17, 3, 1, true);
  return { B, L, trunkR: 0.017, crownY: 0.54 };
}
// cartões extras na superfície da copa (fecham os buracos da silhueta)
function shell(L, R, n, size, sj, cell, minY) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < L.p.length; i += 3) { x0 = Math.min(x0, L.p[i]); x1 = Math.max(x1, L.p[i]); y0 = Math.min(y0, L.p[i + 1]); y1 = Math.max(y1, L.p[i + 1]); z0 = Math.min(z0, L.p[i + 2]); z1 = Math.max(z1, L.p[i + 2]); }
  const c = V((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), r = V((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2);
  for (let i = 0; i < n; i++) {
    const u = randDir(R, minY), p = c.clone().add(V(u.x * r.x, u.y * r.y, u.z * r.z).multiplyScalar(0.72 + R() * 0.16));
    card(L, R, p, u, size + R() * sj, cell, 1, R() < 0.3);
  }
}
// copa: normal "esférica" (luz macia, como uma copa de verdade) e sombra interna (o miolo é mais escuro)
function finish(B, L) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < L.p.length; i += 3) { x0 = Math.min(x0, L.p[i]); x1 = Math.max(x1, L.p[i]); y0 = Math.min(y0, L.p[i + 1]); y1 = Math.max(y1, L.p[i + 1]); z0 = Math.min(z0, L.p[i + 2]); z1 = Math.max(z1, L.p[i + 2]); }
  const c = V((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), r = V(Math.max((x1 - x0) / 2, 0.01), Math.max((y1 - y0) / 2, 0.01), Math.max((z1 - z0) / 2, 0.01));
  const q = V(), ns = V(), nf = V();
  for (let i = 0, vi = 0; i < L.p.length; i += 3, vi++) {
    q.set((L.p[i] - c.x) / r.x, (L.p[i + 1] - c.y) / r.y, (L.p[i + 2] - c.z) / r.z);
    const d = q.length();
    ns.set(q.x / r.x, q.y / r.y, q.z / r.z).normalize(); nf.set(L.n[i], L.n[i + 1], L.n[i + 2]);
    if (nf.dot(ns) < 0) nf.negate();
    ns.multiplyScalar(0.78).addScaledVector(nf, 0.22).addScaledVector(UP, 0.35).normalize(); // um pouco para cima: a copa recebe a luz do céu
    L.n[i] = ns.x; L.n[i + 1] = ns.y; L.n[i + 2] = ns.z;
    const ao = (0.58 + 0.42 * smooth(0.2, 1.0, d)) * (0.84 + 0.16 * Math.min(1, Math.max(0, q.y * 0.5 + 0.5))) * L.k[vi];
    L.c[i] = L.c[i + 1] = L.c[i + 2] = ao;
  }
  for (let i = 0; i < B.p.length; i += 3) { // casca: mais escura dentro da copa
    q.set((B.p[i] - c.x) / r.x, (B.p[i + 1] - c.y) / r.y, (B.p[i + 2] - c.z) / r.z);
    const a = 0.55 + 0.45 * smooth(0.3, 1.15, q.length());
    B.c[i] *= a; B.c[i + 1] *= a; B.c[i + 2] *= a;
  }
}
function makeModels() {
  const out = [];
  [sFolhosa, sLarga, sPinheiro, sAraucaria].forEach((fn, v) => {
    const R = rng(101 + v * 77), { B, L, trunkR, crownY } = fn(R);
    finish(B, L);
    let top = 0; for (let i = 1; i < B.p.length; i += 3) top = Math.max(top, B.p[i]); for (let i = 1; i < L.p.length; i += 3) top = Math.max(top, L.p[i]);
    const s = 1 / top, nb = B.count, sw = [0.8, 1, 1, 1][v]; // a folhosa fica um pouco mais estreita: copa redonda
    for (const A of [B.p, L.p]) for (let i = 0; i < A.length; i += 3) { A[i] *= sw; A[i + 2] *= sw; }
    const g = new THREE.BufferGeometry(), cat = (a, b, m = 1) => { const r = new Float32Array(a.length + b.length); for (let i = 0; i < a.length; i++) r[i] = a[i] * m; for (let i = 0; i < b.length; i++) r[a.length + i] = b[i] * m; return r; };
    g.setAttribute('position', new THREE.BufferAttribute(cat(B.p, L.p, s), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(cat(B.n, L.n), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(cat(B.u, L.u), 2));
    g.setAttribute('color', new THREE.BufferAttribute(cat(B.c, L.c), 3));
    g.setIndex([...B.i, ...L.i.map((i) => i + nb)]);
    g.addGroup(0, B.i.length, 0); g.addGroup(B.i.length, L.i.length, 1);
    g.computeBoundingSphere();
    let rad = 0; const P = g.attributes.position.array; for (let i = 0; i < P.length; i += 3) rad = Math.max(rad, Math.hypot(P[i], P[i + 2]));
    out.push({ geo: g, trunkR: trunkR * s * sw, crownY: crownY * s, radius: rad, cy: 0.5, tris: (B.i.length + L.i.length) / 3 });
  });
  return out;
}

// ---------------- materiais ----------------
const IGN = 'float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }';
// outono e inverno só nas folhosas (aV < 2) e só no que é verde (o tronco não muda de cor)
const SEASON = `
  { float lumA = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)), gm = smoothstep(0.0, 0.02, diffuseColor.g - diffuseColor.r) * vDec;
    vec3 aut = mix(vec3(0.6, 0.18, 0.03), vec3(0.78, 0.55, 0.06), fract(vRn * 7.31)) * lumA * 2.4;
    diffuseColor.rgb = mix(diffuseColor.rgb, aut, uAutumn * gm * step(vRn, 0.82) * 0.85);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lumA) * vec3(1.08, 1.0, 0.86), uWinter * gm * 0.3); }`;
// neve nas copas pela linha de neve do momento (a mesma do chão): mais em cima dos galhos, só no que é folha
const SNOW = `
  { float gm = smoothstep(0.0, 0.02, diffuseColor.g - diffuseColor.r) + 0.0001;
    float upN = clamp(dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)) * 0.6 + 0.55, 0.0, 1.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.75, 0.8), clamp(vSnow * upN * gm, 0.0, 0.85)); }`;
function nearMaterials(q, U, leafTex) {
  const T = getTextures(), pbr = q !== 'baixa';
  const bark = pbr ? new THREE.MeshStandardMaterial({ vertexColors: true, map: T.bark, normalMap: T.barkN, roughness: 0.95 }) : new THREE.MeshLambertMaterial({ vertexColors: true, map: T.bark });
  const leaf = new THREE.MeshLambertMaterial({ vertexColors: true, map: leafTex, alphaTest: 0.5, side: THREE.DoubleSide });
  const patch = (sh, isLeaf) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTimeT; uniform float uWind; uniform float uSnowLine; attribute float aV; varying float vFd; varying float vRn; varying float vDec; varying float vSnow;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  vRn = fract(aV); vDec = aV < 2.0 ? 1.0 : 0.0; vSnow = smoothstep(uSnowLine - 250.0, uSnowLine + 150.0, instanceMatrix[3].y);
  ${isLeaf ? `{ // vento: a copa balança (mais no alto) e as folhas tremulam; a fase é fixa de cada árvore
    float ph = vRn * 40.0, gust = 0.55 + 0.45 * sin(uTimeT * 0.7 + ph * 0.3), hw = max(position.y - 0.25, 0.0) * uWind * gust;
    transformed.x += (sin(uTimeT * 1.6 + ph + position.y * 7.0) * 0.006 + 0.004) * hw;
    transformed.z += cos(uTimeT * 1.25 + ph * 1.3 + position.x * 7.0) * 0.006 * hw;
    transformed += objectNormal * sin(uTimeT * 7.0 + dot(position, vec3(37.0, 41.0, 29.0))) * 0.003 * uWind; }` : ''}
  { vec4 icw = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); vFd = distance(icw.xyz, cameraPosition); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uNearR; uniform float uBand; uniform float uAutumn; uniform float uWinter; varying float vFd; varying float vRn; varying float vDec; varying float vSnow;\n${IGN}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  if (ign(gl_FragCoord.xy) < smoothstep(uNearR - uBand, uNearR, vFd)) discard; // vira cartão aos poucos
  if (ign(gl_FragCoord.yx * 1.37 + 11.0) < 1.0 - smoothstep(${isLeaf ? '1.2, 6.0' : '0.4, 1.4'}, length(vViewPosition))) discard; // perto da câmera a copa fica vazada: não tampa a visão`);
    if (isLeaf) sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + SEASON)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal; // normal da copa, igual dos dois lados\n' + SNOW);
  };
  bark.onBeforeCompile = (sh) => patch(sh, false); bark.customProgramCacheKey = () => 'arvore-casca-' + q;
  leaf.onBeforeCompile = (sh) => patch(sh, true); leaf.customProgramCacheKey = () => 'arvore-folha';
  return { bark, leaf };
}
// cartão de longe (impostor): escolhe a foto pelo ângulo de visão e ilumina pela direção da superfície fotografada
function impostorMaterial(U, I) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, { uImpC: { value: I.rtC.texture }, uImpN: { value: I.rtN.texture }, uHS: { value: I.hs }, uCY: { value: I.cy } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute float aV; uniform float uHS[${NV * 3}]; uniform float uCY[${NV}]; uniform float uNearR; uniform float uBand; uniform float uFarR; uniform float uSnowLine;
varying vec2 vQ; varying vec4 vFr; varying float vT; varying vec2 vCS; varying float vFade; varying float vRn; varying float vDec; varying float vSnow;`)
      .replace('#include <project_vertex>', `
  vec3 ib = instanceMatrix[3].xyz; float iw = length(instanceMatrix[0].xyz), ih = length(instanceMatrix[1].xyz);
  float co = instanceMatrix[0].x / iw, si = -instanceMatrix[0].z / iw;
  int vi = int(aV); vRn = fract(aV); vDec = vi < 2 ? 1.0 : 0.0; vSnow = smoothstep(uSnowLine - 250.0, uSnowLine + 150.0, ib.y);
  vec4 wc = modelMatrix * vec4(ib + vec3(0.0, uCY[vi] * ih, 0.0), 1.0);
  vec3 tc = cameraPosition - wc.xyz; float dist = length(tc);
  wc.y -= min(dist * 0.0025, 4.0); // de longe o terreno é desenhado mais grosso: afunda um pouco para não flutuar
  tc = cameraPosition - wc.xyz; vec3 dw = tc / max(dist, 0.001);
  vec3 dm = vec3(co * dw.x - si * dw.z, dw.y, si * dw.x + co * dw.z);   // direção da câmera no espaço da árvore
  float el = asin(clamp(dm.y, 0.0, 1.0)), az = atan(dm.x, dm.z);
  float ai = mod(floor(az / 1.5707963 + 0.5), 4.0);
  float r0 = el < ${EL1} ? 0.0 : 1.0;
  vT = el < ${EL1} ? el / ${EL1} : (el - ${EL1}) / ${(Math.PI / 2 - EL1).toFixed(7)};
  float fv = float(vi) * ${NF}.0;
  float f0 = fv + r0 * 4.0 + ai, f1 = r0 < 0.5 ? fv + 4.0 + ai : fv + 8.0;
  float h0 = uHS[vi * 3 + int(r0)], h1 = uHS[vi * 3 + int(r0) + 1], hq = max(h0, h1);
  float sy = mix(ih, iw, smoothstep(0.75, 1.45, el));
  vec4 mvPosition = viewMatrix * wc + vec4(position.x * hq * iw, position.y * hq * sy, 0.0, 0.0);
  gl_Position = projectionMatrix * mvPosition;
  vQ = position.xy; vFr = vec4(f0, f1, hq / h0, hq / h1); vCS = vec2(co, si);
  vFade = smoothstep(uNearR - uBand, uNearR, dist) * (1.0 - smoothstep(uFarR * 0.84, uFarR, dist));
  if (vFade < 0.004) gl_Position = vec4(0.0, 0.0, 2.0, 1.0); // fora do alcance: o cartão inteiro é descartado`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uImpC; uniform sampler2D uImpN; uniform float uAutumn; uniform float uWinter;
varying vec2 vQ; varying vec4 vFr; varying float vT; varying vec2 vCS; varying float vFade; varying float vRn; varying float vDec; varying float vSnow;
${IGN}
vec4 impS(sampler2D tx, float f, float k) {
  vec2 uv = vQ * k * 0.5 + 0.5;
  float inside = step(0.0, uv.x) * step(0.0, uv.y) * step(uv.x, 1.0) * step(uv.y, 1.0);
  float r = floor((f + 0.5) / ${GRID}.0), c = f - r * ${GRID}.0;
  return texture2D(tx, (vec2(c, r) + clamp(uv, 0.006, 0.994)) / ${GRID}.0) * inside;
}`)
      .replace('#include <map_fragment>', `
  if (ign(gl_FragCoord.xy) >= vFade) discard;
  vec4 cA = mix(impS(uImpC, vFr.x, vFr.z), impS(uImpC, vFr.y, vFr.w), vT);
  if (cA.a < 0.5) discard;
  diffuseColor.rgb *= cA.rgb / cA.a;`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + SEASON)
      .replace('#include <normal_fragment_begin>', `
  float faceDirection = 1.0;
  vec4 nA = mix(impS(uImpN, vFr.x, vFr.z), impS(uImpN, vFr.y, vFr.w), vT);
  vec3 nm = normalize(nA.rgb / max(nA.a, 0.001) * 2.0 - 1.0);
  vec3 normal = normalize((viewMatrix * vec4(vCS.x * nm.x + vCS.y * nm.z, nm.y, -vCS.y * nm.x + vCS.x * nm.z, 0.0)).xyz);
  vec3 nonPerturbedNormal = normal;
` + SNOW);
  };
  m.customProgramCacheKey = () => 'arvore-impostor';
  return m;
}
// materiais da "foto" (cor sem luz, ou direção da superfície)
function bakeMaterial(map, isLeaf, mode) {
  return new THREE.ShaderMaterial({
    vertexColors: true, side: isLeaf ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: { uMap: { value: map } },
    vertexShader: 'varying vec3 vC; varying vec2 vU; varying vec3 vN; void main(){ vC = color; vU = uv; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D uMap; varying vec3 vC; varying vec2 vU; varying vec3 vN;
void main(){ vec4 t = texture2D(uMap, vU); ${isLeaf ? 'if (t.a < 0.5) discard;' : ''}
  gl_FragColor = ${mode ? 'vec4(normalize(vN) * 0.5 + 0.5, 1.0)' : 'vec4(t.rgb * vC, 1.0)'}; }`,
  });
}

// ---------------- sistema ----------------
const QUAL = {
  //        cartão(px)  distância  perto: raio, máx. por espécie   espaçamento   textura das folhas sem o nível 0
  baixa: { fr: 128, far: 600, nearR: 34, cap: 40, sp: 1.35, drop: true },
  media: { fr: 170, far: 900, nearR: 56, cap: 90, sp: 1.12, drop: false },
  alta: { fr: 170, far: 1400, nearR: 86, cap: 180, sp: 1.0, drop: false },
};
export class Trees {
  constructor(renderer, scene, frame, G) {
    this.renderer = renderer; this.frame = frame;
    this.group = new THREE.Group(); scene.add(this.group);
    this.U = { uTimeT: G.uTime, uWind: { value: 1 }, uNearR: { value: 50 }, uBand: { value: 8 }, uFarR: { value: 900 }, uAutumn: G.uAutumn, uWinter: G.uWinter, uSnowLine: G.uSnowLine };
    this.models = makeModels();
    this.sets = new Set(); this.near = null; this.nearT = 0; this.nearMx = 0; this.nearMy = 0; this._cand = [];
    this.quad = new THREE.PlaneGeometry(2, 2);
    this.q = null; this.farR = 900; this.spacingQ = 1;
  }
  setQuality(q, shadows) {
    const P = QUAL[q];
    this.farR = P.far; this.spacingQ = P.sp; this.nearR = P.nearR; this.cap = P.cap;
    this.U.uFarR.value = P.far; this.U.uBand.value = q === 'baixa' ? 6 : 8;
    if (this.q !== q) {
      this.leafTex?.dispose(); this.leafTex = leafTexture(1024, P.drop);
      this.bake(P.fr);
      for (const m of [this.mats?.bark, this.mats?.leaf, this.impMat]) m?.dispose();
      this.mats = nearMaterials(q, this.U, this.leafTex);
      this.impMat = impostorMaterial(this.U, this.imp);
      for (const s of this.sets) s.mesh.material = this.impMat;
      this.q = q;
    }
    this.makeNear(P.cap, shadows);
  }
  // modelos de perto: um InstancedMesh por espécie, com a capacidade da qualidade
  makeNear(cap, shadows) {
    for (const m of this.near || []) { this.group.remove(m); m.geometry.dispose(); m.dispose(); }
    this.cap = cap;
    this.near = this.models.map((M) => {
      const g = M.geo.clone(); g.setAttribute('aV', new THREE.InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage));
      const im = new THREE.InstancedMesh(g, [this.mats.bark, this.mats.leaf], cap);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.setColorAt(0, new THREE.Color(1, 1, 1));
      im.count = 0; im.visible = false; im.frustumCulled = false; im.castShadow = shadows; im.receiveShadow = shadows;
      this.group.add(im); return im;
    });
    this.nearT = 0;
  }
  // fotografa cada espécie de 9 ângulos num atlas (cor) e noutro (direção da superfície)
  bake(FR) {
    const r = this.renderer, A = FR * GRID;
    this.imp?.rtC.dispose(); this.imp?.rtN.dispose();
    const opt = { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: true };
    const rtC = new THREE.WebGLRenderTarget(A, A, { ...opt, colorSpace: THREE.SRGBColorSpace }), rtN = new THREE.WebGLRenderTarget(A, A, opt);
    const T = getTextures(), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.05, 20);
    const mC = [bakeMaterial(T.bark, false, 0), bakeMaterial(this.leafTex, true, 0)], mN = [bakeMaterial(T.bark, false, 1), bakeMaterial(this.leafTex, true, 1)];
    const mesh = new THREE.Mesh(this.models[0].geo, mC); mesh.frustumCulled = false; scene.add(mesh);
    const prevRT = r.getRenderTarget(), prevCC = r.getClearColor(new THREE.Color()), prevCA = r.getClearAlpha(), prevAuto = r.autoClear;
    r.setClearColor(0x000000, 0); r.autoClear = false;
    const hs = new Float32Array(NV * 3), cy = new Float32Array(NV), P = new THREE.Vector3();
    const setCam = (c, row, az) => {
      const el = [0, EL1, Math.PI / 2][row];
      cam.position.set(c.x + Math.sin(az) * Math.cos(el) * 5, c.y + Math.sin(el) * 5, c.z + Math.cos(az) * Math.cos(el) * 5);
      if (row === 2) cam.up.set(-Math.sin(az), 0, -Math.cos(az)); else cam.up.set(0, 1, 0);
      cam.lookAt(c); cam.updateMatrixWorld();
    };
    this.models.forEach((M, v) => {
      mesh.geometry = M.geo; const c = V(0, M.cy, 0), pos = M.geo.attributes.position;
      const rowHS = [0, 0, 0];
      for (let f = 0; f < NF; f++) {
        const row = f < 4 ? 0 : f < 8 ? 1 : 2; setCam(c, row, (f % 4) * Math.PI / 2);
        let e = 0; for (let i = 0; i < pos.count; i++) { P.fromBufferAttribute(pos, i).applyMatrix4(cam.matrixWorldInverse); e = Math.max(e, Math.abs(P.x), Math.abs(P.y)); }
        rowHS[row] = Math.max(rowHS[row], e * 1.04);
      }
      for (let i = 0; i < 3; i++) hs[v * 3 + i] = rowHS[i];
      cy[v] = M.cy;
      for (let f = 0; f < NF; f++) {
        const row = f < 4 ? 0 : f < 8 ? 1 : 2, h = rowHS[row]; setCam(c, row, (f % 4) * Math.PI / 2);
        cam.left = -h; cam.right = h; cam.top = h; cam.bottom = -h; cam.updateProjectionMatrix();
        const F = v * NF + f, x = (F % GRID) * FR, y = Math.floor(F / GRID) * FR;
        for (const [rt, mats] of [[rtC, mC], [rtN, mN]]) {
          rt.viewport.set(x, y, FR, FR); rt.scissor.set(x, y, FR, FR); rt.scissorTest = true;
          r.setRenderTarget(rt); r.clear(true, true, false); mesh.material = mats; r.render(scene, cam);
        }
      }
    });
    r.setRenderTarget(prevRT); r.setClearColor(prevCC, prevCA); r.autoClear = prevAuto;
    for (const m of [...mC, ...mN]) m.dispose();
    this.imp = { rtC, rtN, hs, cy, fr: FR };
    if (this.impMat) { this.impMat.dispose(); this.impMat = null; }
  }
  // espécie e tamanho pelo clima do lugar (latitude, altitude) e pelo tipo de lugar: 'mata' | 'parque' | 'rua' | 'arbusto'
  pick(lat, lon, alt, kind, R) {
    const a = Math.abs(lat);
    let con = a >= 55 ? 0.85 : a >= 45 ? 0.5 + (alt > 900 ? 0.3 : 0) : a >= 37 ? 0.25 + (alt > 1200 ? 0.5 : alt > 700 ? 0.2 : 0) : alt > 2200 ? 0.6 : alt > 1500 ? 0.25 : 0;
    if (kind === 'rua') con *= 0.15; else if (kind === 'arbusto') con *= 0.5;
    const arauc = kind !== 'rua' && kind !== 'arbusto' && lat < -22 && lat > -30.8 && lon > -56.5 && lon < -47.5 && alt > 450;
    const r1 = R(), r2 = R(), r3 = R();
    let v;
    if (arauc && r1 < (kind === 'mata' ? 0.3 : 0.15)) v = ARAUCARIA;
    else if (r1 < con) v = PINHEIRO;
    else v = r2 < (a < 23.5 ? 0.55 : 0.3) ? LARGA : FOLHOSA;
    const rr = (lo, hi) => lo + (hi - lo) * r3;
    let h;
    if (kind === 'rua') h = rr(6, 12) * (v === LARGA ? 1.08 : 1);
    else if (kind === 'parque') h = rr(7, 16);
    else if (kind === 'arbusto') h = rr(2.5, 5);
    else h = a < 23.5 ? rr(15, 28) : a < 37 ? rr(11, 22) : a < 55 ? rr(13, 24) : rr(9, 18);
    if (v === PINHEIRO && kind !== 'arbusto') h *= 1.2;
    if (v === ARAUCARIA) h = kind === 'mata' ? rr(20, 31) : rr(14, 22); // araucária adulta sobressai acima da mata
    if (alt > 2500 && kind !== 'rua') h *= 0.6; // perto do limite das árvores na montanha ficam baixas
    return { v, h, w: h * (0.92 + R() * 0.16) };
  }
  // espaçamento típico (m) entre árvores de mata no lugar, para a quantidade de cartões
  spacing(lat, alt) {
    const a = Math.abs(lat), hm = a < 23.5 ? 21 : a < 37 ? 16 : a < 55 ? 18 : 13, con = a >= 50 || alt > 1500;
    return Math.min(13, Math.max(5, 0.48 * hm * (con ? 0.62 : 1))) * this.spacingQ;
  }
  // colisor só do tronco (folhas e galhos não bloqueiam) e objetivo "Examinar o tronco"
  trunk(t, id) {
    const M = this.models[t.v], r = Math.max(0.12, M.trunkR * t.w);
    return { t: 'c', x: t.x, z: t.z, r, y0: t.y - 1, y1: t.y + M.crownY * t.h, walk: false, tag: 'tree', id, ax: t.x, az: t.z, ay: t.y + 1.1 };
  }
  // conjunto de árvores (de um pedaço do mapa): posições em metros a partir do canto (amx, amy) em Mercator, escala k0
  // t = { x, y, z, h, w, v, yaw, rnd, tint:[r,g,b] }
  addSet(amx, amy, k0, list) {
    const n = list.length; if (!n) return null;
    const geo = this.quad.clone(), av = new Float32Array(n), data = new Float32Array(n * 10);
    geo.setAttribute('aV', new THREE.InstancedBufferAttribute(av, 1));
    const im = new THREE.InstancedMesh(geo, this.impMat, n);
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), Cc = new THREE.Color();
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y0 = Infinity, y1 = -Infinity, hm = 0;
    list.forEach((t, i) => {
      Q.setFromAxisAngle(UP, t.yaw);
      im.setMatrixAt(i, M4.compose(P.set(t.x, t.y, t.z), Q, S.set(t.w, t.h, t.w)));
      im.setColorAt(i, Cc.setRGB(t.tint[0], t.tint[1], t.tint[2]));
      av[i] = t.v + t.rnd * 0.9;
      data.set([t.x, t.y, t.z, t.h, t.w, t.yaw, av[i], t.tint[0], t.tint[1], t.tint[2]], i * 10);
      x0 = Math.min(x0, t.x); x1 = Math.max(x1, t.x); z0 = Math.min(z0, t.z); z1 = Math.max(z1, t.z); y0 = Math.min(y0, t.y); y1 = Math.max(y1, t.y); hm = Math.max(hm, t.h);
    });
    im.instanceMatrix.needsUpdate = true;
    im.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2 + hm / 2, (z0 + z1) / 2), Math.hypot(x1 - x0, z1 - z0, y1 - y0 + hm) / 2 + hm);
    im.castShadow = false; im.receiveShadow = false; im.visible = false;
    this.group.add(im);
    const set = { amx, amy, k0, n, data, mesh: im, x0, x1, z0, z1, on: false };
    this.sets.add(set); this.nearT = 0;
    return set;
  }
  removeSet(set) { if (!set || !this.sets.has(set)) return; this.group.remove(set.mesh); set.mesh.geometry.dispose(); set.mesh.dispose(); this.sets.delete(set); this.nearT = 0; }
  // por quadro: posiciona os conjuntos ligados em relação à câmera e escolhe as árvores que viram modelo 3D
  update(C, speed) {
    const f = this.frame;
    for (const s of this.sets) {
      const m = s.mesh; m.visible = s.on; if (!s.on) continue;
      const sc = f.k / s.k0; m.position.set(f.mercToLocalX(s.amx) - C.x, 0, f.mercToLocalZ(s.amy) - C.z); m.scale.set(sc, 1, sc);
    }
    if (!this.near) return;
    const now = performance.now();
    if (now - this.nearT > 160) { this.nearT = now; this.pickNear(C, speed); }
    const x = f.mercToLocalX(this.nearMx) - C.x, z = f.mercToLocalZ(this.nearMy) - C.z;
    for (const m of this.near) m.position.set(x, 0, z);
  }
  pickNear(C, speed) {
    const f = this.frame, Rs = this.nearR + 6 + Math.min(speed || 0, 80) * 0.25, R2 = Rs * Rs, cand = this._cand; cand.length = 0;
    for (const s of this.sets) {
      if (!s.on) continue;
      const sc = f.k / s.k0, ox = f.mercToLocalX(s.amx) - C.x, oz = f.mercToLocalZ(s.amy) - C.z;
      if (ox + s.x1 * sc < -Rs || ox + s.x0 * sc > Rs || oz + s.z1 * sc < -Rs || oz + s.z0 * sc > Rs) continue;
      const D = s.data;
      for (let i = 0; i < s.n; i++) { const dx = ox + D[i * 10] * sc, dz = oz + D[i * 10 + 2] * sc, d = dx * dx + dz * dz; if (d < R2) cand.push({ d, s, i, dx, dz }); }
    }
    cand.sort((a, b) => a.d - b.d);
    this.nearMx = f.localToMx(C.x); this.nearMy = f.localToMy(C.z);
    const cnt = [0, 0, 0, 0], M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), Cc = new THREE.Color();
    let limit = this.nearR;
    for (const c of cand) {
      const D = c.s.data, o = c.i * 10, av = D[o + 6], v = Math.floor(av), im = this.near[v];
      if (cnt[v] >= this.cap) { limit = Math.min(limit, Math.sqrt(c.d) - 3); continue; }
      const sc = f.k / c.s.k0, k = cnt[v]++;
      Q.setFromAxisAngle(UP, D[o + 5]);
      im.setMatrixAt(k, M4.compose(P.set(c.dx, D[o + 1], c.dz), Q, S.set(D[o + 4] * sc, D[o + 3], D[o + 4] * sc)));
      im.setColorAt(k, Cc.setRGB(D[o + 7], D[o + 8], D[o + 9]));
      im.geometry.attributes.aV.array[k] = av;
    }
    this.U.uNearR.value = Math.max(limit, 4);
    this.near.forEach((im, v) => { im.count = cnt[v]; im.visible = cnt[v] > 0; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.geometry.attributes.aV.needsUpdate = true; });
  }
  get stats() { let n = 0, on = 0; for (const s of this.sets) { n += s.n; if (s.on) on += s.n; } return { conjuntos: this.sets.size, arvores: n, ligadas: on, perto: this.near ? this.near.reduce((a, m) => a + m.count, 0) : 0, raioPerto: +this.U.uNearR.value.toFixed(1) }; }
}
