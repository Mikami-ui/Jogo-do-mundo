// Moais da Ilha de Páscoa (Rapa Nui): os 15 de Ahu Tongariki em pé sobre a plataforma, de costas para o mar,
// e as cabeças enterradas até o peito na encosta de Rano Raraku (a pedreira), nas posições do OpenStreetMap.
// Montados quando o relevo detalhado chega (cada estátua no chão do seu ponto).
import * as THREE from 'three';
import { RE, RM, DEG, lonToMx, latToMy } from './geo.js';

// Ahu Tongariki: meio da fileira (foto de satélite), rumo da fileira e para onde olham (o interior da ilha)
export const TONGARIKI = { lat: -27.12582, lon: -109.2768, row: 28, face: 298, n: 15, len: 77 };
// alturas de cada um (m): de 5,6 a 8,7 m; só um usa o pukao (o "chapéu" de pedra vermelha)
const TONG_H = [5.8, 6.4, 7.2, 6.0, 8.7, 6.6, 7.0, 5.6, 6.9, 7.4, 6.2, 6.8, 7.8, 6.1, 5.9], TONG_PUKAO = 5;
// Rano Raraku: 170 das ~400 estátuas marcadas no mapa na encosta sul, abaixo da pedreira
export const RANO = [[-27.12718,-109.288312],[-27.124211,-109.287561],[-27.124574,-109.288849],[-27.124765,-109.28828],[-27.123867,-109.286778],[-27.124287,-109.287035],[-27.126264,-109.288827],[-27.126197,-109.287186],[-27.126541,-109.287894],[-27.125443,-109.289149],[-27.124602,-109.287432],[-27.124325,-109.287432],[-27.12401,-109.286993],[-27.127266,-109.2874],[-27.125586,-109.289106],[-27.125977,-109.289385],[-27.12464,-109.287508],[-27.124774,-109.287508],[-27.124765,-109.288398],[-27.124736,-109.288538],[-27.125614,-109.288849],[-27.126082,-109.287175],[-27.125653,-109.288259],[-27.125987,-109.288269],[-27.125595,-109.288934],[-27.127457,-109.288323],[-27.126283,-109.287239],[-27.1257,-109.288548],[-27.126703,-109.287432],[-27.12656,-109.287722],[-27.125567,-109.28901],[-27.124889,-109.288645],[-27.124516,-109.289482],[-27.124287,-109.287647],[-27.126254,-109.288409],[-27.124555,-109.289471],[-27.125891,-109.289353],[-27.125567,-109.288945],[-27.125586,-109.288967],[-27.124803,-109.288409],[-27.12487,-109.288677],[-27.12634,-109.287379],[-27.124793,-109.288162],[-27.127075,-109.289932],[-27.125395,-109.289138],[-27.126655,-109.288312],[-27.126808,-109.288291],[-27.124125,-109.287003],[-27.126312,-109.288527],[-27.12697,-109.288023],[-27.124612,-109.287465],[-27.124211,-109.287143],[-27.126751,-109.286917],[-27.126378,-109.287261],[-27.125519,-109.288816],[-27.1257,-109.288924],[-27.12593,-109.288055],[-27.125939,-109.28813],[-27.124182,-109.286982],[-27.124325,-109.287153],[-27.126111,-109.287336],[-27.125939,-109.28754],[-27.126407,-109.289106],[-27.125576,-109.289052],[-27.127209,-109.287475],[-27.126531,-109.288967],[-27.126569,-109.287883],[-27.125777,-109.288988],[-27.123838,-109.287454],[-27.123886,-109.287186],[-27.12464,-109.288902],[-27.124239,-109.287615],[-27.124698,-109.2874],[-27.124707,-109.288183],[-27.125548,-109.289106],[-27.124631,-109.286124],[-27.125767,-109.288366],[-27.125395,-109.289171],[-27.125748,-109.287593],[-27.124526,-109.287057],[-27.12466,-109.288666],[-27.124765,-109.289085],[-27.125366,-109.288591],[-27.125996,-109.287937],[-27.12487,-109.288387],[-27.126082,-109.287658],[-27.125376,-109.287304],[-27.125748,-109.288977],[-27.126674,-109.287969],[-27.124707,-109.288709],[-27.124621,-109.288226],[-27.124717,-109.288924],[-27.125404,-109.289514],[-27.124679,-109.288774],[-27.124449,-109.287111],[-27.125357,-109.28769],[-27.125376,-109.287432],[-27.125719,-109.288666],[-27.12443,-109.287153],[-27.125977,-109.287143],[-27.125557,-109.287443],[-27.126321,-109.28725],[-27.125557,-109.288881],[-27.125891,-109.288001],[-27.124555,-109.287111],[-27.126226,-109.287196],[-27.123752,-109.287046],[-27.124593,-109.287572],[-27.12402,-109.287046],[-27.124411,-109.287754],[-27.126235,-109.287282],[-27.126455,-109.287776],[-27.125576,-109.288645],[-27.125653,-109.291273],[-27.125471,-109.289503],[-27.12464,-109.288827],[-27.12465,-109.287561],[-27.126426,-109.287776],[-27.124383,-109.28769],[-27.125825,-109.288055],[-27.125548,-109.289181],[-27.124669,-109.289042],[-27.125634,-109.286714],[-27.126149,-109.287615],[-27.124793,-109.289256],[-27.126006,-109.287422],[-27.12593,-109.289417],[-27.126493,-109.288076],[-27.125643,-109.288967],[-27.123982,-109.286875],[-27.124679,-109.287282],[-27.127324,-109.289321],[-27.125576,-109.289171],[-27.124717,-109.287454],[-27.126741,-109.287529],[-27.126579,-109.287508],[-27.125786,-109.288162],[-27.124411,-109.287111],[-27.126693,-109.286971],[-27.126044,-109.287905],[-27.1257,-109.289396],[-27.124516,-109.289267],[-27.126703,-109.287475],[-27.12549,-109.288849],[-27.125471,-109.287314],[-27.124679,-109.288548],[-27.124478,-109.287593],[-27.12529,-109.289417],[-27.125767,-109.288301],[-27.124077,-109.286928],[-27.125872,-109.288087],[-27.124698,-109.28622],[-27.123686,-109.287057],[-27.125672,-109.288656],[-27.123791,-109.287003],[-27.12592,-109.288012],[-27.126531,-109.288119],[-27.126159,-109.287164],[-27.125901,-109.288098],[-27.125557,-109.288977],[-27.126541,-109.288183],[-27.124497,-109.289063],[-27.126407,-109.28887],[-27.125863,-109.287583],[-27.126283,-109.287411],[-27.125863,-109.287518],[-27.125614,-109.289074],[-27.125691,-109.289739],[-27.126111,-109.287508],[-27.125614,-109.288795]];
const RANO_CRATER = [-27.1221, -109.289];

// ---------- conjunto de pontos (distância, tirar árvores e casas de cima) ----------
export function pointSet(it, pts, rad) {
  const k = Math.cos(it.lat * DEG) * RE / RM;
  const X = Float64Array.from(pts, (p) => (lonToMx(p[1]) - it.mx) * k), Z = Float64Array.from(pts, (p) => (it.my - latToMy(p[0])) * k);
  let R = 0; for (let i = 0; i < X.length; i++) R = Math.max(R, Math.hypot(X[i], Z[i]));
  const near = (mx, my, pad = 0) => { const x = (mx - it.mx) * k, z = (it.my - my) * k; for (let i = 0; i < X.length; i++) if (Math.abs(X[i] - x) < rad + pad && Math.abs(Z[i] - z) < rad + pad && Math.hypot(X[i] - x, Z[i] - z) < rad + pad) return true; return false; };
  return { k, X, Z, n: X.length, R, near };
}
// posições dos 15 de Tongariki (lat, lon)
export function tongarikiPts() {
  const T = TONGARIKI, b = T.row * DEG, K = 111320, out = [];
  for (let i = 0; i < T.n; i++) { const s = (i / (T.n - 1) - 0.5) * T.len; out.push([T.lat + Math.cos(b) * s / K, T.lon + Math.sin(b) * s / (K * Math.cos(T.lat * DEG))]); }
  return out;
}

// ---------- o moai (altura 1, base em y = 0, olhando para +z) ----------
function rnd(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
let geoCache = null, texCache = null;
function stoneTex() {
  if (texCache) return texCache;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), r = rnd(5);
  x.fillStyle = '#b3aa9e'; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) { const v = 135 + Math.floor(r() * 70); x.fillStyle = `rgba(${v},${v - 6},${v - 14},0.5)`; x.fillRect(r() * 128, r() * 128, 1 + r() * 3, 1 + r() * 3); }
  for (let i = 0; i < 160; i++) { x.fillStyle = 'rgba(60,54,48,0.45)'; x.beginPath(); x.arc(r() * 128, r() * 128, 0.6 + r() * 1.4, 0, 7); x.fill(); } // poros da pedra vulcânica
  texCache = new THREE.CanvasTexture(c); texCache.colorSpace = THREE.SRGBColorSpace; texCache.wrapS = texCache.wrapT = THREE.RepeatWrapping;
  return texCache;
}
function moaiGeo() {
  if (geoCache) return geoCache;
  // seções [y, meia largura, meia profundidade, centro z]: tronco até a cintura, pescoço curto, queixo para a frente,
  // cabeça comprida de topo chato (inclinada um pouco para trás)
  const S = [[0, 0.19, 0.125, 0], [0.3, 0.19, 0.13, 0.005], [0.41, 0.183, 0.125, 0], [0.45, 0.158, 0.12, 0.005], [0.5, 0.15, 0.135, 0.025], [0.56, 0.152, 0.14, 0.022], [0.76, 0.158, 0.138, 0.008], [0.89, 0.157, 0.135, -0.004], [0.96, 0.15, 0.125, -0.014], [1, 0.135, 0.11, -0.02]];
  const seg = 14, pos = [], uv = [], idx = [];
  for (let i = 0; i < S.length; i++) {
    const [y, w, d, zc] = S[i];
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      pos.push(w * Math.sign(ca) * Math.abs(ca) ** 0.55, y, zc + d * Math.sign(sa) * Math.abs(sa) ** 0.55); uv.push(j / seg * 2, y * 3);
    }
  }
  for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const top = pos.length / 3; pos.push(0, 1, -0.02); uv.push(0.5, 3);
  const lt = (S.length - 1) * (seg + 1); for (let j = 0; j < seg; j++) idx.push(lt + j, top, lt + j + 1);
  const body = new THREE.BufferGeometry(); body.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); body.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); body.setIndex(idx); body.computeVertexNormals();
  // detalhes do rosto e do corpo: [largura, altura, profundidade, x, y, z, giro em x, cor]
  const STONE = [1, 1, 1], DARK = [0.55, 0.52, 0.5];
  const F = [
    [0.31, 0.045, 0.07, 0, 0.865, 0.135, 0, STONE],      // sobrancelha pesada (testa)
    [0.075, 0.24, 0.07, 0, 0.735, 0.15, -0.22, STONE],   // nariz comprido, mais saliente embaixo
    [0.12, 0.045, 0.08, 0, 0.625, 0.165, 0, STONE],      // ponta do nariz e narinas
    [0.13, 0.03, 0.05, 0, 0.578, 0.155, 0, STONE],       // lábios fechados (bico)
    [0.09, 0.035, 0.012, -0.068, 0.82, 0.148, 0, DARK],  // olhos fundos sob a sobrancelha
    [0.09, 0.035, 0.012, 0.068, 0.82, 0.148, 0, DARK],
    [0.022, 0.27, 0.07, -0.158, 0.73, -0.01, 0, STONE],  // orelhas compridas
    [0.022, 0.27, 0.07, 0.158, 0.73, -0.01, 0, STONE],
    [0.03, 0.27, 0.05, -0.192, 0.27, 0.02, 0, STONE],    // braços colados no corpo
    [0.03, 0.27, 0.05, 0.192, 0.27, 0.02, 0, STONE],
    [0.12, 0.028, 0.03, -0.085, 0.13, 0.128, 0, STONE],  // mãos sobre a barriga, dedos para o umbigo
    [0.12, 0.028, 0.03, 0.085, 0.13, 0.128, 0, STONE],
  ];
  const parts = [[body, STONE]];
  for (const [w, h, d, x, y, z, rx, col] of F) {
    const g = new THREE.BoxGeometry(w, h, d); g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), new THREE.Vector3(1, 1, 1)));
    parts.push([g, col]);
  }
  let n = 0; const ps = parts.map(([g, c]) => { const q = g.index ? g.toNonIndexed() : g; n += q.attributes.position.count; return [q, c]; });
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), C = new Float32Array(n * 3);
  let o = 0;
  for (const [g, c] of ps) {
    const m = g.attributes.position.count; P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); U.set(g.attributes.uv.array, o * 2);
    for (let i = 0; i < m; i++) C.set(c, (o + i) * 3);
    o += m;
  }
  geoCache = new THREE.BufferGeometry();
  geoCache.setAttribute('position', new THREE.BufferAttribute(P, 3)); geoCache.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geoCache.setAttribute('uv', new THREE.BufferAttribute(U, 2)); geoCache.setAttribute('color', new THREE.BufferAttribute(C, 3));
  return geoCache;
}
const moaiMat = () => new THREE.MeshLambertMaterial({ color: 0xcfc6b8, map: stoneTex(), vertexColors: true });

// ---------- Ahu Tongariki ----------
export function buildTongariki(it, W, H, base) {
  const T = TONGARIKI, b = T.row * DEG, rx = Math.sin(b), rz = -Math.cos(b); // eixo da fileira (x leste, z sul)
  const fb = T.face * DEG, fx = Math.sin(fb), fz = -Math.cos(fb);           // para onde olham
  const nx = fx, nz = fz; // a frente da plataforma
  // plataforma: 92 m × 7,5 m, um pouco mais comprida para nordeste (como a de verdade); topo nivelado
  const L = 92, D = 7.5, off = 6, cx = rx * off, cz = rz * off;
  // topo nivelado ~1,2 m acima do chão médio (o relevo do mapa tem degraus de 1–2 m; numa ponta mais alta a
  // plataforma fica um pouco enterrada, como a de verdade, que é meio encaixada no terreno)
  let gmin = 1e9, gmax = -1e9, gs = 0, gn = 0;
  for (let s = -L / 2; s <= L / 2; s += 4) for (const d of [-D / 2, 0, D / 2]) { const h = H(cx + rx * s + nx * d, cz + rz * s + nz * d); gmin = Math.min(gmin, h); gmax = Math.max(gmax, h); gs += h; gn++; }
  const top = Math.max(gs / gn + 1.2, gmax - 0.3), group = new THREE.Group(), boxes = [];
  const stone = new THREE.MeshLambertMaterial({ color: 0xb4aea4, map: stoneTex() });
  const pg = new THREE.BoxGeometry(L, top - gmin + 2, D); const uvA = pg.attributes.uv; for (let i = 0; i < uvA.count; i++) uvA.setXY(i, uvA.getX(i) * L / 3, uvA.getY(i) * 2);
  const plat = new THREE.Mesh(pg, stone); plat.position.set(cx, (top + gmin - 2) / 2 - base, cz); plat.rotation.y = -Math.atan2(rz, rx); group.add(plat);
  boxes.push({ x: cx, z: cz, c: rx, s: rz, hx: L / 2, hz: D / 2, y0: gmin - 2, y1: top });
  // os 15 moais, de costas para o mar
  const geo = moaiGeo(), inst = new THREE.InstancedMesh(geo, moaiMat(), T.n), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), r = rnd(3);
  const yaw = Math.atan2(fx, fz);
  for (let i = 0; i < T.n; i++) {
    const s = (i / (T.n - 1) - 0.5) * T.len, x = rx * s - nx * 0.4, z = rz * s - nz * 0.4, h = TONG_H[i];
    q.setFromEuler(new THREE.Euler(0, yaw + (r() - 0.5) * 0.08, 0));
    m4.compose(new THREE.Vector3(x, top - 0.05 - base, z), q, new THREE.Vector3(h * (0.95 + r() * 0.1), h, h)); inst.setMatrixAt(i, m4);
    inst.setColorAt(i, new THREE.Color().setRGB(0.92 + r() * 0.1, 0.9 + r() * 0.08, 0.86 + r() * 0.08));
    boxes.push({ t: 'c', x, z, r: 0.19 * h, y0: top - 0.5, y1: top + h });
    if (i === TONG_PUKAO) { // pukao: cilindro de escória vermelha, um pouco para a frente
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.15 * h, 0.16 * h, 0.2 * h, 16), new THREE.MeshLambertMaterial({ color: 0x8c3f28, map: stoneTex() }));
      p.position.set(x + fx * 0.02 * h, top - 0.05 + h * 1.08 - base, z + fz * 0.02 * h); group.add(p);
    }
  }
  inst.computeBoundingSphere(); group.add(inst);
  return { group, boxes, ext: L / 2 + 30, info: { gmin: +gmin.toFixed(2), gmax: +gmax.toFixed(2), gavg: +(gs / gn).toFixed(2), top: +top.toFixed(2) } };
}

// ---------- Rano Raraku: cabeças enterradas até o peito na encosta ----------
export function buildRano(it, W, H, base) {
  const group = new THREE.Group(), boxes = [], r = rnd(11), geo = moaiGeo(), n = W.n;
  const inst = new THREE.InstancedMesh(geo, moaiMat(), n), m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  const K = W.k, ccx = (lonToMx(RANO_CRATER[1]) - it.mx) * K, ccz = (it.my - latToMy(RANO_CRATER[0])) * K;
  for (let i = 0; i < n; i++) {
    const x = W.X[i], z = W.Z[i], g = H(x, z), h = 5.5 + r() * 4.5, bury = h * (0.4 + r() * 0.1);
    // de frente para fora da cratera (encosta abaixo), cada um um pouco torto
    const yaw = Math.atan2(x - ccx, z - ccz) + (r() - 0.5) * 0.9;
    q.setFromEuler(new THREE.Euler((r() - 0.4) * 0.22, yaw, (r() - 0.5) * 0.12, 'YXZ'));
    m4.compose(new THREE.Vector3(x, g - bury - base, z), q, new THREE.Vector3(h * (0.92 + r() * 0.16), h, h)); inst.setMatrixAt(i, m4);
    const t = r(); inst.setColorAt(i, new THREE.Color().setRGB(0.9 + t * 0.12, 0.86 + t * 0.1, 0.78 + r() * 0.1)); // líquen amarelado em alguns
    boxes.push({ t: 'c', x, z, r: 0.16 * h, y0: g - 1, y1: g - bury + h });
  }
  inst.computeBoundingSphere(); group.add(inst);
  return { group, boxes, ext: W.R + 30 };
}
