// Coliseu, Torre de Pisa e Ópera de Sydney: modelos feitos à mão com as medidas de verdade e a planta conferida
// no contorno do OpenStreetMap e na foto de satélite. Colisão: caixas próprias (userData.shapes, com giro "a")
// para o que a colisão automática não acerta (anel oco do Coliseu, escadaria da Ópera).
import * as THREE from 'three';
import { Geo } from './greatwall.js';

const TAU = Math.PI * 2;
function rnd(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const texCache = new Map();
function canvasTex(key, w, h, draw) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  texCache.set(key, t); return t;
}
// fundo de pedra com manchas (cor base rgb 0–255)
function stoneBg(x, w, h, [r, g, b], seed, k = 22) {
  x.fillStyle = `rgb(${r},${g},${b})`; x.fillRect(0, 0, w, h);
  const q = rnd(seed);
  for (let i = 0; i < w * h / 40; i++) { const v = (q() - 0.5) * k; x.fillStyle = `rgba(${r + v | 0},${g + v | 0},${b + v * 0.9 | 0},0.55)`; x.fillRect(q() * w, q() * h, 1 + q() * 3, 1 + q() * 2); }
}
const mat = (map, opts = {}) => new THREE.MeshLambertMaterial({ color: 0xffffff, map, vertexColors: true, side: THREE.DoubleSide, ...opts });
// caixa orientada para a colisão (no sistema do modelo): eixo u = (ux, uz)
const sbox = (S, cx, cz, ux, uz, hu, hv, y0, y1) => S.push({ x: cx, z: cz, hx: hu, hz: hv, y0, y1, a: Math.atan2(uz, ux) });

// =====================================================================================================
// COLISEU (Anfiteatro Flávio): elipse de 189 × 156 m, eixo maior no rumo 111,5° (OpenStreetMap). No modelo o eixo
// maior é x e o lado norte é z < 0. Anel externo de 4 andares (48,5 m: arcadas toscana, jônica e coríntia e o ático
// com janelinhas) de pé só no lado norte, com os contrafortes de tijolo nas pontas; no sul aparece o anel interno
// (~36 m) com os tocos das paredes radiais do anel que caiu. Dentro: a cávea em degraus de tijolo, o pódio, a arena
// sem piso mostrando as paredes do hipogeu e o pedaço de piso de madeira refeito na ponta leste.
// =====================================================================================================
const CA = 94.5, CB = 78, CN = 80;            // semieixos e número de arcos (80 de verdade)
const ST = [0, 10.5, 22.35, 33.95, 48.5];      // andares do anel externo
function ellipseTs(A, B, N) { // parâmetros t com arcos de mesmo comprimento; arco 0 centrado em t = 0
  const M = 4000, cum = new Float64Array(M + 1); let px = A, pz = 0;
  for (let i = 1; i <= M; i++) { const t = i / M * TAU, x = A * Math.cos(t), z = B * Math.sin(t); cum[i] = cum[i - 1] + Math.hypot(x - px, z - pz); px = x; pz = z; }
  const L = cum[M], ts = []; let j = 0;
  for (let k = 0; k <= N; k++) { const s = ((k - 0.5 + N) % N) / N * L; j = 0; while (j < M - 1 && cum[j + 1] < s) j++; const f = (s - cum[j]) / ((cum[j + 1] - cum[j]) || 1); ts.push((j + f) / M * TAU); }
  for (let k = 1; k <= N; k++) while (ts[k] <= ts[k - 1]) ts[k] += TAU; // crescente
  return ts;
}
// ponto da curva paralela à elipse, d metros para dentro
function eP(t, d) { const c = Math.cos(t), s = Math.sin(t), nx = CB * c, nz = CA * s, l = Math.hypot(nx, nz); return [CA * c - nx / l * d, CB * s - nz / l * d]; }
function arcadeTex() { // um vão por repetição: arco aberto (transparente), meia-coluna nas bordas e a cornija em cima
  return canvasTex('col-arco', 128, 128, (x, w, h) => {
    stoneBg(x, w, h, [222, 208, 180], 3);
    x.fillStyle = 'rgba(255,248,232,0.55)'; x.fillRect(0, 0, 9, h); x.fillRect(w - 9, 0, 9, h);           // meia-coluna (luz)
    x.fillStyle = 'rgba(120,100,80,0.45)'; x.fillRect(9, 0, 3, h); x.fillRect(w - 12, 0, 3, h);          // sombra dela
    x.fillStyle = 'rgba(110,92,72,0.5)'; x.fillRect(0, 14, w, 3); x.fillRect(0, 4, w, 2);                // cornija
    x.fillStyle = 'rgba(255,250,235,0.5)'; x.fillRect(0, 8, w, 5);
    x.fillStyle = 'rgba(120,100,80,0.5)'; x.fillRect(16, 51, w - 32, 3);                                  // imposta do arco
    x.globalCompositeOperation = 'destination-out';
    x.beginPath(); x.moveTo(30, h); x.lineTo(30, 58); x.arc(64, 58, 34, Math.PI, 0); x.lineTo(98, h); x.closePath(); x.fill();
    x.globalCompositeOperation = 'source-over';
    x.strokeStyle = 'rgba(100,84,66,0.7)'; x.lineWidth = 3; x.beginPath(); x.arc(64, 58, 36, Math.PI, 0); x.stroke(); // aduelas
  });
}
function atticTex() { // ático: pilastras, janela retangular e as mísulas dos mastros do toldo
  return canvasTex('col-atico', 128, 128, (x, w, h) => {
    stoneBg(x, w, h, [214, 199, 170], 5);
    x.fillStyle = 'rgba(255,248,232,0.45)'; x.fillRect(0, 0, 8, h); x.fillRect(w - 8, 0, 8, h);
    x.fillStyle = 'rgba(110,92,72,0.5)'; x.fillRect(0, 10, w, 3);
    for (const cx of [32, 96]) { x.fillStyle = 'rgba(90,74,58,0.7)'; x.fillRect(cx - 4, 22, 8, 6); }     // mísulas
    x.globalCompositeOperation = 'destination-out'; x.fillRect(52, 62, 24, 26); x.globalCompositeOperation = 'source-over';
  });
}
function brickTex() {
  return canvasTex('col-tijolo', 128, 128, (x, w, h) => {
    stoneBg(x, w, h, [176, 122, 92], 7, 30);
    x.fillStyle = 'rgba(70,45,32,0.35)'; for (let y = 0; y < h; y += 6) x.fillRect(0, y, w, 1);
    const q = rnd(9); for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(${200 + q() * 40 | 0},${180 + q() * 40 | 0},${150 + q() * 30 | 0},0.5)`; x.fillRect(q() * w, q() * h, 6 + q() * 20, 4 + q() * 10); } // remendos de travertino
  });
}
function plainTex() { return canvasTex('col-pedra', 64, 64, (x, w, h) => stoneBg(x, w, h, [218, 204, 178], 11)); }

export function coliseu() {
  const g = new THREE.Group(), S = [], r = rnd(21);
  const ts = ellipseTs(CA, CB, CN), N = CN;
  const gA = new Geo(), gT = new Geo(), gS = new Geo(), gB = new Geo(), gD = new Geo();
  const W = [1, 1, 1], WARM = [0.93, 0.88, 0.82];
  // trecho de parede entre os parâmetros ta e tb, d metros para dentro, de y0 a y1, uma repetição de textura por vão
  const strip = (G, ta, tb, d, y0, y1, v0, v1, col) => { const a = eP(ta, d), b = eP(tb, d); G.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], [0, v0, 1, v0, 1, v1, 0, v1], col); };
  const ring = (G, ta, tb, d0, d1, y, col) => { const a0 = eP(ta, d0), b0 = eP(tb, d0), a1 = eP(ta, d1), b1 = eP(tb, d1); G.quad([a0[0], y, a0[1]], [b0[0], y, b0[1]], [b1[0], y, b1[1]], [a1[0], y, a1[1]], [a0[0] / 8, a0[1] / 8, b0[0] / 8, b0[1] / 8, b1[0] / 8, b1[1] / 8, a1[0] / 8, a1[1] / 8], col); };
  // caixa de colisão de um trecho reto entre ta e tb (de d0 a d1 para dentro)
  const cbox = (ta, tb, d0, d1, y0, y1, frac = 1) => {
    const a = eP(ta, (d0 + d1) / 2), b = eP(tb, (d0 + d1) / 2), ux = b[0] - a[0], uz = b[1] - a[1], l = Math.hypot(ux, uz);
    sbox(S, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, ux / l, uz / l, l / 2 * frac + 0.05, (d1 - d0) / 2, y0, y1);
  };
  const pier = (t, d0, d1, y1) => { const p = eP(t, (d0 + d1) / 2), q = eP(t + 0.01, (d0 + d1) / 2), ux = q[0] - p[0], uz = q[1] - p[1], l = Math.hypot(ux, uz); sbox(S, p[0], p[1], ux / l, uz / l, 1.15, (d1 - d0) / 2, -2, y1); };
  const north = (t) => Math.sin(t) < 0;
  const T0 = Math.PI + 0.07, T1 = TAU - 0.1; // anel externo de pé (do oeste-noroeste ao leste-sudeste, passando pelo norte)
  const stand = (i) => { const tm = (ts[i] + ts[i + 1]) / 2 % TAU; return tm > T0 && tm < T1; };
  const gate = (i) => i === 0 || i === N / 2; // entradas nas pontas do eixo maior (passagem por baixo da cávea)
  for (let i = 0; i < N; i++) {
    const ta = ts[i], tb = ts[i + 1], tm = (ta + tb) / 2 % TAU;
    if (stand(i)) {
      // anel externo: face de fora e de dentro (os arcos atravessam a parede de 2,4 m), 3 arcadas + ático
      for (const d of [0, 2.4]) {
        for (let k = 0; k < 3; k++) strip(gA, ta, tb, d, k ? ST[k] : -2, ST[k + 1], k ? 0 : -2 / (ST[1] - ST[0]), 1, W);
        strip(gT, ta, tb, d, ST[3], ST[4], 0, 1, W);
      }
      ring(gS, ta, tb, 0, 2.4, ST[4], W);
      for (const y of [ST[1], ST[2], ST[3]]) ring(gS, ta, tb, 2.4, 6.5, y, [0.82, 0.76, 0.68]); // pisos dos corredores
      cbox(ta, tb, 0, 2.4, 7.3, ST[4]); pier(ta, 0, 2.4, 7.3);
    } else if (!north(tm) && Math.abs(Math.sin(tm)) > 0.12) {
      // sul: tocos das paredes radiais e o chão do anel que caiu
      const h = 2 + r() * 7.5, p = eP(ta, 3.4), q = eP(ta, 0), ux = p[0] - q[0], uz = p[1] - q[1], l = Math.hypot(ux, uz);
      gS.box(p[0], p[1], ux / l, uz / l, 3.2, 0.9, -1, h, WARM);
      sbox(S, p[0], p[1], ux / l, uz / l, 3.2, 0.9, -1, h);
      ring(gS, ta, tb, 0, 6.5, 0.04, [0.8, 0.76, 0.7]);
    }
    // anel interno (todo o contorno): no norte fica atrás do externo; no sul é a fachada que se vê, com o topo quebrado
    const top = north(tm) ? 36 : 31.5 + r() * 4.5;
    for (const d of [6.5, 8.9]) for (let k = 0; k < 3; k++) {
      const y0 = k ? ST[k] : -2, y1 = Math.min(ST[k + 1], top); if (y1 <= y0) continue;
      strip(gA, ta, tb, d, y0, y1, k ? 0 : -2 / (ST[1] - ST[0]), (y1 - ST[k]) / (ST[k + 1] - ST[k]), north(tm) ? W : WARM);
    }
    ring(gS, ta, tb, 6.5, 8.9, top, WARM);
    cbox(ta, tb, 6.5, 8.9, 7.3, top); pier(ta, 6.5, 8.9, 7.3);
    // cávea: 14 degraus largos de tijolo do anel interno até o pódio da arena (4 m); nas entradas, túnel de 6,5 m
    const K = 14, d0 = 8.9, d1 = 51;
    let yPrev = null;
    for (let k = 0; k < K; k++) {
      const da = d0 + (d1 - d0) * k / K, db = d0 + (d1 - d0) * (k + 1) / K, y = 4 + 27 * Math.pow(1 - k / (K - 1), 1.2), yn = k < K - 1 ? 4 + 27 * Math.pow(1 - (k + 1) / (K - 1), 1.2) : 0;
      const sh = 0.82 + r() * 0.2, col = (i + k) % 2 ? [0.86 * sh, 0.8 * sh, 0.74 * sh] : [0.95 * sh, 0.9 * sh, 0.84 * sh];
      if (gate(i) && y < 6.5) continue; // a passagem fura os degraus mais baixos e o pódio
      ring(gB, ta, tb, da, db, y, col);
      const yr = gate(i) ? Math.max(yn, 6.5) : yn;
      if (y > yr) strip(gB, ta, tb, db, yr, y, 0, (y - yr) / 4, col);
      cbox(ta, tb, da, db, gate(i) ? 6.5 : -1, y);
      yPrev = y;
    }
    if (gate(i)) { // túnel: teto e paredes laterais
      ring(gD, ta, tb, d0, d1, 6.5, [0.45, 0.38, 0.32]);
      for (const t of [ta, tb]) { const a = eP(t, d0), b = eP(t, d1); gB.quad([a[0], -1, a[1]], [b[0], -1, b[1]], [b[0], 6.5, b[1]], [a[0], 6.5, a[1]], [0, 0, 6, 0, 6, 1.6, 0, 1.6], [0.8, 0.72, 0.64]); }
    }
  }
  // contrafortes de tijolo nas duas pontas do anel externo (Stern a leste, Valadier a oeste): rampa de 48 m até o chão
  for (const [te, dir] of [[T0, -1], [T1, 1]]) {
    const n = 4, BR = [0.86, 0.62, 0.5];
    for (let j = 0; j < n; j++) {
      const t0 = te + dir * 0.025 * j, t1 = te + dir * 0.025 * (j + 1), h0 = ST[4] * (1 - j / n), h1 = ST[4] * (1 - (j + 1) / n);
      for (const d of [-0.6, 3.0]) { const a = eP(t0, d), b = eP(t1, d); gB.quad([a[0], -1, a[1]], [b[0], -1, b[1]], [b[0], h1, b[1]], [a[0], h0, a[1]], [0, 0, 2, 0, 2, h1 / 4, 0, h0 / 4], BR); }
      const a0 = eP(t0, -0.6), b0 = eP(t1, -0.6), a1 = eP(t0, 3.0), b1 = eP(t1, 3.0);
      gB.quad([a0[0], h0, a0[1]], [b0[0], h1, b0[1]], [b1[0], h1, b1[1]], [a1[0], h0, a1[1]], [0, 0, 2, 0, 2, 1, 0, 1], BR);
      cbox(Math.min(t0, t1), Math.max(t0, t1), -0.6, 3.0, -1, (h0 + h1) / 2);
    }
  }
  // arena: chão escuro do hipogeu, paredes compridas paralelas ao eixo maior e o piso de madeira refeito a leste
  const AA = 43.5, AB = 27;
  for (let i = 0; i < 48; i++) { const a = i / 48 * TAU, b = (i + 1) / 48 * TAU; gD.tri([0, 0.03, 0], [AA * Math.cos(b), 0.03, AB * Math.sin(b)], [AA * Math.cos(a), 0.03, AB * Math.sin(a)], [0.36, 0.3, 0.25]); }
  for (let z = -22; z <= 22; z += 4) {
    const xm = AA * Math.sqrt(Math.max(0, 1 - (z * z) / (AB * AB))) - 2; if (xm < 4) continue;
    gS.box(0, z, 1, 0, xm, 0.45, -1, 2.6, [0.72, 0.6, 0.5]); sbox(S, 0, z, 1, 0, xm, 0.45, -1, 2.6);
  }
  for (const x of [-30, -18, -6, 6]) { gS.box(x, 0, 0, 1, 20, 0.45, -1, 2.6, [0.72, 0.6, 0.5]); sbox(S, x, 0, 0, 1, 20, 0.45, -1, 2.6); }
  const WOOD = [0.62, 0.48, 0.34];
  { const x0 = 24, x1 = AA - 1, hz = AB * Math.sqrt(1 - (((x0 + x1) / 2) ** 2) / (AA * AA)) * 0.9; gS.box((x0 + x1) / 2, 0, 1, 0, (x1 - x0) / 2, hz, 2.6, 3.0, WOOD); sbox(S, (x0 + x1) / 2, 0, 1, 0, (x1 - x0) / 2, hz, 2.6, 3.0); }
  const M = (G, m) => { const o = G.mesh(m); o.userData.nc = true; g.add(o); return o; };
  M(gA, mat(arcadeTex(), { alphaTest: 0.5 })); M(gT, mat(atticTex(), { alphaTest: 0.5 }));
  M(gS, mat(plainTex())); M(gB, mat(brickTex())); M(gD, mat(null));
  g.userData.shapes = S;
  return g;
}

// =====================================================================================================
// TORRE DE PISA (55,86 m): base de 15,5 m de diâmetro com 15 arcos cegos, 6 galerias abertas de 30 colunas,
// a câmara dos sinos menor no alto; mármore branco com faixas cinza. Inclinada 3,97° para o sul.
// =====================================================================================================
function pisaArcTex(n) { // galeria: arcos abertos entre colunas (as colunas de verdade ficam na frente)
  return canvasTex('pisa-arco' + n, 64, 64, (x, w, h) => {
    stoneBg(x, w, h, [236, 230, 216], 13, 14);
    x.fillStyle = 'rgba(150,145,135,0.5)'; x.fillRect(0, 6, w, 2);
    x.globalCompositeOperation = 'destination-out';
    x.beginPath(); x.moveTo(6, h); x.lineTo(6, 30); x.arc(32, 30, 26, Math.PI, 0); x.lineTo(58, h); x.closePath(); x.fill();
    x.globalCompositeOperation = 'source-over';
  });
}
function pisaBlindTex() { // térreo: arcos cegos com o losango e as faixas cinza
  return canvasTex('pisa-cego', 128, 256, (x, w, h) => {
    stoneBg(x, w, h, [238, 233, 220], 17, 12);
    x.fillStyle = 'rgba(120,118,112,0.35)'; for (let y = 0; y < h; y += 16) x.fillRect(0, y, w, 5);
    x.fillStyle = 'rgba(255,255,250,0.6)'; x.fillRect(0, 0, 12, h); x.fillRect(w - 12, 0, 12, h); // colunas
    x.strokeStyle = 'rgba(110,105,98,0.8)'; x.lineWidth = 4; x.beginPath(); x.moveTo(14, h); x.lineTo(14, 70); x.arc(64, 70, 50, Math.PI, 0); x.lineTo(114, h); x.stroke();
    x.fillStyle = 'rgba(110,105,98,0.55)'; x.beginPath(); x.moveTo(64, 26); x.lineTo(76, 42); x.lineTo(64, 58); x.lineTo(52, 42); x.closePath(); x.fill(); // losango
    x.fillStyle = 'rgba(60,58,55,0.8)'; x.fillRect(50, 170, 28, 86); // porta (num dos arcos aparece em todos: de longe fica o ritmo)
  });
}
function pisaCoreTex() {
  return canvasTex('pisa-nucleo', 64, 64, (x, w, h) => { stoneBg(x, w, h, [228, 222, 208], 19, 14); x.fillStyle = 'rgba(70,66,60,0.75)'; x.fillRect(24, 22, 16, 42); x.fillStyle = 'rgba(130,126,118,0.4)'; for (let y = 0; y < h; y += 8) x.fillRect(0, y, w, 2); });
}
export function pisa() {
  const g = new THREE.Group(), t = new THREE.Group(); g.add(t);
  const MW = 0xf2eee4, seg = 30;
  const cyl = (r0, r1, y0, y1, m, open = false, n = seg) => { const geo = new THREE.CylinderGeometry(r1, r0, y1 - y0, n, 1, open); const o = new THREE.Mesh(geo, m); o.position.y = (y0 + y1) / 2; t.add(o); return o; };
  const marble = new THREE.MeshLambertMaterial({ color: MW });
  const uvRep = (o, u, v) => { const a = o.geometry.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * u, a.getY(i) * v); };
  // base e térreo
  cyl(8.9, 8.9, -1.5, 0.3, marble);
  const blind = new THREE.MeshLambertMaterial({ color: 0xffffff, map: pisaBlindTex() });
  const b = cyl(7.75, 7.75, 0.3, 12.0, blind, false, 45); uvRep(b, 15, 1);
  const L = [12.8, 19, 25, 31, 36.4, 42.2, 48]; // pisos das galerias
  const ring = (y, r0 = 8.35) => cyl(r0, r0, y - 0.8, y, marble);
  ring(12.8);
  const core = new THREE.MeshLambertMaterial({ color: 0xffffff, map: pisaCoreTex() });
  const arcM = new THREE.MeshLambertMaterial({ color: 0xffffff, map: pisaArcTex(30), alphaTest: 0.5, side: THREE.DoubleSide });
  const colGeo = new THREE.CylinderGeometry(0.24, 0.27, 1, 8); colGeo.translate(0, 0.5, 0);
  const cols = new THREE.InstancedMesh(colGeo, marble, 6 * 30), m4 = new THREE.Matrix4();
  for (let k = 0; k < 6; k++) {
    const y0 = L[k], y1 = L[k + 1] - 0.8;
    const c = cyl(6.2, 6.2, y0, y1 + 0.8, core); uvRep(c, 10, 1);            // parede de dentro, com portas
    const a = cyl(7.7, 7.7, y0, y1, arcM, true, 60); uvRep(a, 30, 1);        // arcos da galeria
    a.userData.nc = true;
    for (let i = 0; i < 30; i++) { const an = (i + 0.5) / 30 * TAU; m4.compose(new THREE.Vector3(Math.cos(an) * 7.75, y0, Math.sin(an) * 7.75), new THREE.Quaternion(), new THREE.Vector3(1, (y1 - y0) * 0.62, 1)); cols.setMatrixAt(k * 30 + i, m4); }
    ring(L[k + 1]);
    cyl(7.95, 7.95, y1, L[k + 1] - 0.4, marble).userData.nc = true; // parapeito
  }
  cols.userData.nc = true; cols.computeBoundingSphere(); t.add(cols);
  // câmara dos sinos: menor, arcos grandes, cornija e a escadinha do alto
  const bell = new THREE.MeshLambertMaterial({ color: 0xffffff, map: pisaArcTex(12), alphaTest: 0.5, side: THREE.DoubleSide });
  const bc = cyl(5.0, 5.0, 48, 54.6, core); uvRep(bc, 6, 1);
  const ba = cyl(6.05, 6.05, 48, 54.4, bell, true, 36); uvRep(ba, 12, 1); ba.userData.nc = true;
  cyl(6.5, 6.5, 54.4, 55.2, marble); cyl(6.2, 6.2, 55.2, 55.86, marble, false, 30);
  cyl(2.2, 2.0, 55.86, 56.67, marble, false, 12);
  // inclinação: 3,97° para o sul (+z), girando em volta do pé da torre
  t.rotation.x = 3.97 * Math.PI / 180;
  return g;
}

// =====================================================================================================
// ÓPERA DE SYDNEY: pódio de granito sobre a ponta de Bennelong, a escadaria monumental ao sul e três conjuntos de
// cascas (Sala de Concertos a oeste, Teatro Joan Sutherland a leste e o restaurante), posições e rumos tirados da
// foto de satélite; cascas maiores com a boca envidraçada para o norte (o porto) e a menor de costas, para o sul.
// Sistema do modelo: x leste, z sul, metros a partir do centro do conjunto.
// =====================================================================================================
const OPERA_SETS = [ // [x, z do pé sul, rumo do eixo (sul → norte), comprimento, meia largura da boca, altura máxima]
  [-13.2, 64, 0.8, 126, 27, 58],   // Sala de Concertos (a casca mais alta: 67 m acima do mar)
  [19, 53.6, 16.9, 99.5, 24, 50],  // Teatro Joan Sutherland
  [-43.8, 91, 9.4, 41.5, 13, 19],  // restaurante Bennelong
];
const OPERA_PODIUM = [[-43.8, -87.6], [48, -91], [64, -86], [73, -72], [76, -55], [75.2, -38.2], [56.5, 23], [44, 60], [36, 62], [-28, 62], [-28, 106], [-66, 106], [-60.8, 60.4]];
const OP_TOP = 9; // pódio: 9 m acima do chão
function tileTex() { // azulejos brancos em chevron (brilhantes e foscos) com as juntas das nervuras
  return canvasTex('opera-casca', 128, 128, (x, w, h) => {
    x.fillStyle = '#f1eee6'; x.fillRect(0, 0, w, h);
    const q = rnd(23);
    for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { const v = 225 + q() * 22 | 0, cr = (i + j) % 3 === 0 ? v - 12 : v; x.fillStyle = `rgb(${cr},${cr - 3},${cr - 10})`; x.fillRect(i * 8, j * 8, 7, 7); }
    x.fillStyle = 'rgba(170,165,150,0.8)'; x.fillRect(0, 0, 2, h); x.fillRect(64, 0, 2, h);
  });
}
function graniteTex() { return canvasTex('opera-granito', 128, 128, (x, w, h) => { stoneBg(x, w, h, [222, 196, 174], 29, 26); x.fillStyle = 'rgba(90,70,60,0.3)'; for (let y = 0; y < h; y += 32) x.fillRect(0, y, w, 2); for (let i = 0; i < w; i += 64) x.fillRect(i, 0, 2, h); }); }
export function opera() {
  const g = new THREE.Group(), S = [];
  // ---- pódio e escadaria ----
  const shape = new THREE.Shape(OPERA_PODIUM.map(([x, z]) => new THREE.Vector2(x, -z)));
  const pg = new THREE.ExtrudeGeometry(shape, { depth: OP_TOP + 6, bevelEnabled: false }); pg.rotateX(-Math.PI / 2); pg.translate(0, -6, 0);
  const uv = pg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 6, uv.getY(i) / 6);
  const gran = new THREE.MeshLambertMaterial({ color: 0xffffff, map: graniteTex() });
  const pod = new THREE.Mesh(pg, gran); pod.userData.nc = true; g.add(pod);
  // colisão do pódio: faixas de 4 m de largura cortando o contorno (sem precisar de caixa torta)
  const inPoly = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
  for (let z = -92; z < 108; z += 4) {
    let x0 = null;
    for (let x = -70; x <= 80; x += 1) { const ins = inPoly(OPERA_PODIUM, x + 0.5, z + 2); if (ins && x0 == null) x0 = x; if ((!ins || x === 80) && x0 != null) { sbox(S, (x0 + x) / 2, z + 2, 1, 0, (x - x0) / 2, 2, -6, OP_TOP); x0 = null; } }
  }
  // escadaria monumental: 30 degraus de 0,3 m entre o pódio (z = 62) e o pátio (z = 106), de x = -28 a 36
  const steps = new Geo(), NS = 30, SC = [0.8, 0.72, 0.66];
  for (let i = 0; i < NS; i++) {
    const z0 = 62 + (106 - 62) * i / NS, z1 = 62 + (106 - 62) * (i + 1) / NS, y = OP_TOP * (1 - (i + 0.5) / NS) + 0.15;
    steps.quad([-28, y, z0], [36, y, z0], [36, y, z1], [-28, y, z1], [0, 0, 16, 0, 16, 0.5, 0, 0.5], SC);
    steps.quad([-28, y, z1], [36, y, z1], [36, y - OP_TOP / NS, z1], [-28, y - OP_TOP / NS, z1], [0, 0, 16, 0, 16, 0.1, 0, 0.1], [0.66, 0.58, 0.52]);
    sbox(S, 4, (z0 + z1) / 2, 1, 0, 32, (z1 - z0) / 2, -6, y);
  }
  const st = steps.mesh(mat(graniteTex())); st.userData.nc = true; g.add(st);
  // ---- cascas ----
  const shellM = new THREE.MeshLambertMaterial({ color: 0xffffff, map: tileTex(), emissive: 0x3c3a36, side: THREE.DoubleSide }); // o lado de dentro (visto do porto) não fica cinza-escuro
  const glassM = new THREE.MeshLambertMaterial({ color: 0x8a8884, emissive: 0x58544e, side: THREE.DoubleSide }); // vidro bronze refletindo o céu (de frente para o norte quase não pega sol)
  const ribM = new THREE.MeshLambertMaterial({ color: 0xd9d2c2, side: THREE.DoubleSide });
  const rend = [new Geo(), new Geo(), new Geo()]; // cascas, vidro, pedestais (desenho); colisão: malhas invisíveis por casca
  for (const [sx, sz, brg, len, hw, hmax] of OPERA_SETS) {
    const b = brg * Math.PI / 180, ax = Math.sin(b), az = -Math.cos(b), px = -az, pz = ax; // eixo (para o norte) e lado (leste)
    const at = (f, lat, y) => [sx + ax * f * len + px * lat, OP_TOP + y, sz + az * f * len + pz * lat]; // f = 0 no pé sul, 1 na boca norte
    // [posição da boca (f), pé de trás (f), meia largura, altura, sentido (+1 boca para o norte)]
    const SH = len > 60
      ? [[1.0, 0.58, hw, hmax * 0.82, 1], [0.83, 0.38, hw * 0.86, hmax, 1], [0.6, 0.2, hw * 0.7, hmax * 0.74, 1], [0.0, 0.42, hw * 0.42, hmax * 0.5, -1]]
      : [[1.0, 0.3, hw, hmax, 1], [0.0, 0.45, hw * 0.6, hmax * 0.7, -1]];
    // pedestal do conjunto (as salas): bloco sob as cascas
    { const G = rend[2], c0 = at(0.02, 0, 0), c1 = at(0.98, 0, 0), mx = (c0[0] + c1[0]) / 2, mz = (c0[2] + c1[2]) / 2; G.box(mx, mz, ax, az, len * 0.48, hw * 0.82, OP_TOP - 0.5, OP_TOP + 3, [0.84, 0.74, 0.66]); sbox(S, mx, mz, ax, az, len * 0.48, hw * 0.82, OP_TOP - 1, OP_TOP + 3); }
    for (const [fm, fb, w, h, dir] of SH) {
      const Lf = at(fm, -w, 0), Rf = at(fm, w, 0), A = at(fm + dir * 0.06, 0, h), B = at(fb, 0, 0);
      const coll = new Geo();
      for (const side of [-1, 1]) {
        const F = side < 0 ? Lf : Rf, n = 10, out = [px * side, 0.35, pz * side];
        const P = (u, v) => { // u: do pé de trás (0) à boca (1); v: do eixo (0) ao pé da boca (1)
          const a = v * u, bb = (1 - v) * u, c = 1 - u; // pesos de F, A, B
          const x = a * F[0] + bb * A[0] + c * B[0], y = a * F[1] + bb * A[1] + c * B[1], z = a * F[2] + bb * A[2] + c * B[2];
          const ridge = 4 * bb * c * h * 0.18, bulge = 4 * (a * bb + a * c) * w * 0.35, up = 4 * a * bb * w * 0.35 * out[1]; // a base fica no chão
          return [x + out[0] * bulge, y + ridge + up, z + out[2] * bulge];
        };
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
          const u0 = i / n, u1 = (i + 1) / n, v0 = j / n, v1 = (j + 1) / n;
          const q = [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)], uvq = [v0 * 3, u0 * 4, v0 * 3, u1 * 4, v1 * 3, u1 * 4, v1 * 3, u0 * 4];
          rend[0].quad(...q, uvq, [1, 1, 1]); coll.quad(...q, uvq, [1, 1, 1]);
        }
        // boca envidraçada (só as viradas para o porto): leque da linha do chão entre os pés até ~2/3 do arco da boca;
        // acima dele fica a abertura, mostrando a casca por dentro (como o vidro recuado sob a aba da casca)
        if (dir > 0) for (let j = 0; j < n; j++) {
          const g0 = at(fm, side * w * j / n, 0), g1 = at(fm, side * w * (j + 1) / n, 0), M = (g, p) => g.map((v, k) => v + (p[k] - v) * 0.64);
          const p0 = M(g0, P(1, j / n)), p1 = M(g1, P(1, (j + 1) / n));
          const q = [g0, g1, p1, p0]; rend[1].quad(...q, [0, 0, 1, 0, 1, 1, 0, 1], [1, 1, 1]); coll.quad(g0, g1, P(1, (j + 1) / n), P(1, j / n), [0, 0, 1, 0, 1, 1, 0, 1], [1, 1, 1]);
        }
      }
      const cm = coll.mesh(ribM); cm.visible = false; g.add(cm); // só para a colisão automática (fatias de 4 m)
    }
  }
  const m0 = rend[0].mesh(shellM); m0.userData.nc = true; g.add(m0);
  const m1 = rend[1].mesh(glassM); m1.userData.nc = true; g.add(m1);
  const m2 = rend[2].mesh(mat(graniteTex())); m2.userData.nc = true; g.add(m2);
  g.userData.shapes = S;
  return g;
}
