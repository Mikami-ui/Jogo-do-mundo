// Monumentos famosos modelados à mão (formas simples), colocados nas coordenadas reais.
import * as THREE from 'three';
import { RE, lonToMx, latToMy } from './geo.js';
import { getTextures } from './textures.js';
import { LAYER } from './collision.js';
import { MUTIANYU, MUTIANYU_TOWERS, MUTIANYU_PAV, wallPath, buildWall } from './greatwall.js';
import { RANO, pointSet, tongarikiPts, buildTongariki, buildRano } from './moai.js';
import { coliseu, pisa, opera } from './famous.js';
import { GG, GG_PTS, ggRoad, buildGG } from './goldengate.js';

const mats = new Map();
const FLOOD = 0.16; // força dos holofotes dos monumentos à noite
const M = (hex, emissive = 0) => {
  const k = hex + ':' + emissive;
  if (!mats.has(k)) mats.set(k, new THREE.MeshLambertMaterial({ color: hex, emissive: emissive ? hex : 0, emissiveIntensity: emissive }));
  return mats.get(k);
};
const box = (g, w, h, d, x, y, z, hex) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M(hex)); m.position.set(x, y + h / 2, z); g.add(m); return m; };
const cyl = (g, r0, r1, h, x, y, z, hex, seg = 16) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, seg), M(hex)); m.position.set(x, y + h / 2, z); g.add(m); return m; };
const sph = (g, r, x, y, z, hex, sy = 1) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), M(hex)); m.position.set(x, y, z); m.scale.y = sy; g.add(m); return m; };

// ---- peças comuns dos modelos ----
// junta várias geometrias (já posicionadas) numa só: menos chamadas de desenho
function merge(geos) {
  const parts = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  let n = 0; for (const g of parts) n += g.attributes.position.count;
  const P = new Float32Array(n * 3), Nn = new Float32Array(n * 3), U = new Float32Array(n * 2);
  let o = 0;
  for (const g of parts) {
    if (!g.attributes.normal) g.computeVertexNormals();
    P.set(g.attributes.position.array, o * 3); Nn.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) U.set(g.attributes.uv.array, o * 2);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); out.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  return out;
}
const at = (geo, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
  return geo.applyMatrix4(m);
};
const mesh = (g, geo, mat) => { const m = new THREE.Mesh(geo, mat); g.add(m); return m; };
// tronco de pirâmide de base quadrada por níveis [y, cx, cz, meia-largura], só as 4 faces (treliça vazada)
// u: número fixo de painéis por face (estreitam para cima, como na torre de verdade); v: pela altura
function lattice(levels, panels) {
  const pos = [], uv = [];
  for (let i = 0; i + 1 < levels.length; i++) {
    const [y0, x0, z0, w0] = levels[i], [y1, x1, z1, w1] = levels[i + 1];
    const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const v0 = levels[i][4] ?? y0 / ((w0 * 2) / panels), v1 = v0 + (y1 - y0) / (((w0 + w1)) / panels);
    levels[i + 1][4] = v1;
    for (let f = 0; f < 4; f++) {
      const a = cs[f], b = cs[(f + 1) % 4];
      const A0 = [x0 + a[0] * w0, y0, z0 + a[1] * w0], B0 = [x0 + b[0] * w0, y0, z0 + b[1] * w0], A1 = [x1 + a[0] * w1, y1, z1 + a[1] * w1], B1 = [x1 + b[0] * w1, y1, z1 + b[1] * w1];
      pos.push(...A0, ...B0, ...B1, ...A0, ...B1, ...A1);
      uv.push(0, v0, panels, v0, panels, v1, 0, v0, panels, v1, 0, v1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  return g;
}
// texturas desenhadas na hora (canvas), uma vez só
const ctex = new Map();
function canvasTex(key, size, draw) {
  if (ctex.has(key)) return ctex.get(key);
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  ctex.set(key, t); return t;
}
// treliça de ferro (Torre Eiffel, Skytree): moldura + X; ~50% cheio, então de longe não some (vira silhueta escura)
function trussMat(key, col, hi) {
  const map = canvasTex('truss' + key, 128, (x, S) => {
    x.clearRect(0, 0, S, S); x.strokeStyle = col; x.lineCap = 'square';
    x.lineWidth = 16; x.strokeRect(0, 0, S, S);
    x.lineWidth = 10; x.beginPath(); x.moveTo(0, 0); x.lineTo(S, S); x.moveTo(S, 0); x.lineTo(0, S); x.stroke();
    x.lineWidth = 6; x.beginPath(); x.moveTo(0, S / 2); x.lineTo(S, S / 2); x.stroke();
    x.strokeStyle = hi; x.lineWidth = 2; x.beginPath(); x.moveTo(0, 8); x.lineTo(S, 8); x.moveTo(8, 0); x.lineTo(8, S); x.stroke();
  });
  return new THREE.MeshLambertMaterial({ color: 0xffffff, map, alphaTest: 0.4, side: THREE.DoubleSide });
}

const uvs = (geo, su, sv) => { const u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * su, u.getY(i) * sv); return geo; };
const texMats = new Map();
const TM = (key, tex, opts = {}) => { if (!texMats.has(key)) texMats.set(key, new THREE.MeshLambertMaterial({ color: 0xffffff, map: tex, ...opts })); return texMats.get(key); };
// fachada gótica (Torre Elizabeth/Big Ben): painéis verticais estreitos com arco no alto e faixas
function gothicTex() {
  return canvasTex('gothic', 128, (x, S) => {
    x.fillStyle = '#c8ad78'; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 4; i++) {
      const x0 = i * 32 + 7, w = 18;
      x.fillStyle = '#8f7a52'; x.fillRect(x0, 20, w, 96);
      x.beginPath(); x.moveTo(x0, 20); x.quadraticCurveTo(x0 + w / 2, 4, x0 + w, 20); x.fill();
      x.fillStyle = '#5a4c35'; x.fillRect(x0 + 4, 30, w - 8, 78);
      x.fillStyle = '#d9c08c'; x.fillRect(i * 32, 0, 3, S);
    }
    x.fillStyle = '#ab9364'; x.fillRect(0, 118, S, 6); x.fillStyle = '#e0c995'; x.fillRect(0, 124, S, 4);
  });
}
// janelas em faixas verticais (Empire State, art déco): pilares de pedra clara e colunas de janelas escuras
function decoTex() {
  return canvasTex('deco', 128, (x, S) => {
    x.fillStyle = '#c9c0ad'; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 8; i++) { x.fillStyle = '#4b5059'; x.fillRect(i * 16 + 5, 0, 7, S); for (let j = 0; j < 8; j++) { x.fillStyle = '#8d8a80'; x.fillRect(i * 16 + 5, j * 16 + 12, 7, 4); } }
  });
}
// vidro espelhado (Burj Khalifa): faixas de andares e montantes verticais
function glassTex() {
  return canvasTex('glass', 128, (x, S) => {
    const gr = x.createLinearGradient(0, 0, S, 0); gr.addColorStop(0, '#93a9bb'); gr.addColorStop(0.5, '#b9cad6'); gr.addColorStop(1, '#93a9bb');
    x.fillStyle = gr; x.fillRect(0, 0, S, S);
    x.fillStyle = '#7a8d9c'; for (let j = 0; j < 8; j++) x.fillRect(0, j * 16, S, 3);
    x.fillStyle = '#d6e0e7'; for (let i = 0; i < 8; i++) x.fillRect(i * 16, 0, 2, S);
  });
}

// Cristo Redentor: 30 m de estátua sobre 8 m de pedestal (capela), braços abertos de 28 m, túnica com as mangas
// caindo dos braços (a silhueta de cruz), pedra-sabão clara
function cristo() {
  const g = new THREE.Group(), c = 0xdedcd2, st = 0x8f8d84;
  box(g, 10, 60, 10, 0, -60, 0, 0x7d7c74);           // base de pedra até o chão (o morro é íngreme)
  box(g, 16, 1.2, 16, 0, -1.2, 0, 0x9a988f);           // plataforma
  const ped = new THREE.CylinderGeometry(4.6 * Math.SQRT2, 5.2 * Math.SQRT2, 8, 4); ped.rotateY(Math.PI / 4); mesh(g, at(ped, 0, 4), M(st));
  box(g, 10.6, 0.8, 10.6, 0, 7.6, 0, 0xa3a198);
  const B = 8.4; // pé da estátua
  // túnica (perfil de revolução, achatada na frente/atrás)
  const prof = [[0, 0], [3.1, 0], [3.2, 2], [2.95, 7], [2.65, 12], [2.45, 16], [2.55, 19.5], [2.75, 21.5], [2.6, 22.6], [1.5, 23.2], [0.85, 23.6], [0, 23.7]].map((p) => new THREE.Vector2(p[0], p[1]));
  mesh(g, at(new THREE.LatheGeometry(prof, 18), 0, B, 0, 0, 0, 0, 1, 1, 0.72), M(c));
  // braços abertos (afinam até o punho) e mãos
  for (const sx of [-1, 1]) {
    const arm = new THREE.CylinderGeometry(0.62, 1.25, 11.6, 10); arm.rotateZ(-sx * Math.PI / 2);
    mesh(g, at(arm, sx * 7.9, B + 21.4, 0), M(c));
    mesh(g, at(new THREE.BoxGeometry(1.9, 0.5, 1.15), sx * 14.4, B + 21.3, 0, 0, 0, sx * 0.08), M(c));
    // manga da túnica pendurada sob o braço (triângulo grosso)
    const sh = new THREE.Shape(); sh.moveTo(0, 0.4); sh.lineTo(sx * 10.2, 0.4); sh.lineTo(sx * 9.6, -1.6); sh.lineTo(sx * 4.5, -3.9); sh.lineTo(sx * 0.6, -5.2); sh.lineTo(0, -5.2);
    const sl = new THREE.ExtrudeGeometry(sh, { depth: 1.3, bevelEnabled: false }); sl.translate(0, 0, -0.65);
    mesh(g, at(sl, sx * 1.6, B + 21.2, 0), M(c));
  }
  // cabeça levemente inclinada para a frente, cabelo e pescoço
  mesh(g, at(new THREE.CylinderGeometry(0.75, 0.85, 1.4, 10), 0, B + 24.2, 0), M(c));
  const head = mesh(g, at(new THREE.SphereGeometry(1.55, 16, 12), 0, B + 26.3, 0.15, 0, 0.18, 0, 1, 1.22, 1), M(c));
  mesh(g, at(new THREE.SphereGeometry(1.68, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), 0, B + 26.6, -0.25, 0, -0.35, 0, 1, 1.15, 1), M(0xc4c2b6));
  return g;
}
// Torre Eiffel (330 m): 4 pernas de treliça que se curvam para dentro e se juntam acima do 2º andar, arcos
// decorativos embaixo do 1º andar (57 m), 2º andar (116 m), 3º andar (276 m) e antena. Base de 125 m.
function eiffel() {
  const g = new THREE.Group(), c = 0x6b5138, dk = 0x4f3b28;
  const W = (y) => Math.max(4.6, 62.5 * Math.exp(-y / 98)), L = (y) => 26 * Math.exp(-y / 130); // contorno externo e largura da perna
  const truss = trussMat('eiffel', '#5c4430', '#7d6247');
  const legs = [];
  for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
    const lv = [0, 8, 20, 34, 48, 57.6, 72, 88, 104, 116].map((y) => { const w = L(y) / 2, cc = W(y) - w; return [y, sx * cc, sz * cc, w]; });
    legs.push(lattice(lv, 3));
  }
  mesh(g, merge(legs), truss);
  // acima do 2º andar as pernas viram uma torre só
  mesh(g, lattice([116, 130, 150, 180, 210, 245, 276].map((y) => [y, 0, 0, W(y) * 0.93]), 4), truss);
  // arcos decorativos entre as pernas (pé a 8 m, topo a 39 m)
  const arcs = [];
  for (let f = 0; f < 4; f++) {
    const y0 = 8, a = W(y0) - L(y0) + 1, sh = new THREE.Shape();
    const N = 20; for (let i = 0; i <= N; i++) { const t = Math.PI - (i / N) * Math.PI; sh[i ? 'lineTo' : 'moveTo'](Math.cos(t) * a, y0 + Math.sin(t) * (39 - y0)); }
    for (let i = N; i >= 0; i--) { const t = Math.PI - (i / N) * Math.PI; sh.lineTo(Math.cos(t) * (a - 2.2), y0 + Math.sin(t) * (39 - y0 - 2.6)); }
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 1.6, bevelEnabled: false }); geo.translate(0, 0, -0.8);
    const fw = W(30) - L(30) / 2; // no plano do meio das pernas
    arcs.push(at(geo, Math.sin(f * Math.PI / 2) * fw, 0, Math.cos(f * Math.PI / 2) * fw, f * Math.PI / 2));
  }
  for (const a of arcs) mesh(g, a, M(dk)); // um por face: juntos fechariam um quadrado e a colisão viraria um piso invisível
  // andares: plataforma com a faixa decorada (1º), 2º, 3º (cabine) e o topo
  const p1 = W(57.6) * 2 + 3, p2 = W(116) * 2 + 2;
  box(g, p1, 4.5, p1, 0, 55.5, 0, dk); box(g, p1 - 2, 3, p1 - 2, 0, 60, 0, c);
  box(g, p2, 3.5, p2, 0, 114, 0, dk); box(g, p2 - 3, 3, p2 - 3, 0, 117.5, 0, c);
  box(g, 17, 4, 17, 0, 274, 0, dk); box(g, 13, 8, 13, 0, 278, 0, 0x7a6048);
  cyl(g, 4.2, 3.2, 12, 0, 286, 0, dk, 8); cyl(g, 2.6, 2.6, 6, 0, 298, 0, 0x8a7258, 8); cyl(g, 1.1, 0.35, 26, 0, 304, 0, 0xb9b2a6, 6);
  // sapatas de pedra das pernas
  for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) { const cc = W(0) - L(0) / 2; box(g, L(0) + 2, 2.5, L(0) + 2, sx * cc, -1, sz * cc, 0x9c9384); }
  return g;
}
function liberty() {
  const g = new THREE.Group(), v = 0x5fae98, gr = 0xb8b1a3, gr2 = 0xa49d8f;
  const patina = new THREE.MeshStandardMaterial({ color: v, roughness: 0.55, metalness: 0.25 });
  const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  // Forte Wood: estrela de 11 pontas, 6 m de altura
  const star = new THREE.Shape();
  for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2, r = i % 2 ? 31 : 46; const x = Math.cos(a) * r, y = Math.sin(a) * r; i ? star.lineTo(x, y) : star.moveTo(x, y); }
  const sg = new THREE.ExtrudeGeometry(star, { depth: 7, bevelEnabled: false }); sg.rotateX(-Math.PI / 2); sg.translate(0, -1, 0);
  add(sg, M(gr2));
  // pedestal (até 47 m): base escalonada, corpo, cornija e balcão
  box(g, 32, 4, 32, 0, 6, 0, gr); box(g, 26, 4, 26, 0, 10, 0, gr);
  const ped = new THREE.CylinderGeometry(9.5 * Math.SQRT2, 11.5 * Math.SQRT2, 26, 4); ped.rotateY(Math.PI / 4); add(ped, M(gr), 0, 27, 0);
  box(g, 22, 3, 22, 0, 40, 0, gr2); box(g, 17, 4, 17, 0, 43, 0, gr);
  // manto (perfil de revolução), pescoço e cabeça
  const prof = [[0, 0], [6.4, 0], [6.6, 2], [6.0, 7], [5.3, 13], [4.8, 18], [4.3, 22], [3.9, 25], [3.5, 27], [2.9, 28.5], [1.2, 29.5], [0, 29.6]].map((p) => new THREE.Vector2(p[0], p[1]));
  add(new THREE.LatheGeometry(prof, 20), patina, 0, 47, 0);
  add(new THREE.CylinderGeometry(1.0, 1.2, 2.2, 10), patina, 0, 77.4, 0);
  const head = add(new THREE.SphereGeometry(2.2, 16, 12), patina, 0, 80.2, 0.2); head.scale.set(0.95, 1.2, 1.0);
  // coroa: faixa e 7 raios abertos para cima e para a frente (+z)
  add(new THREE.CylinderGeometry(2.4, 2.4, 0.9, 16), patina, 0, 82.0, 0.2);
  for (let i = 0; i < 7; i++) {
    const a = -1.05 + i * 0.35, ray = new THREE.Mesh(new THREE.ConeGeometry(0.35, 3.6, 5), patina);
    ray.position.set(Math.sin(a) * 2.9, 83.0 + Math.cos(a) * 0.9, 0.2 + Math.cos(a) * 1.2); ray.rotation.set(0.55 * Math.cos(a), 0, -a); g.add(ray);
  }
  // braço direito erguido com a tocha (ponta da chama a 93 m)
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.25, 12.8, 10), patina); arm.position.set(4.3, 81.5, 0.3); arm.rotation.z = -0.24; g.add(arm);
  add(new THREE.CylinderGeometry(0.75, 0.55, 2.6, 10), patina, 5.85, 88.9, 0.3);
  add(new THREE.CylinderGeometry(1.5, 1.1, 0.5, 14), M(0xc9a227), 5.85, 90.4, 0.3);
  add(new THREE.ConeGeometry(0.9, 2.6, 10), M(0xffc94a, 1.6), 5.85, 91.9, 0.3);
  // braço esquerdo dobrado segurando a tábua (4 × 7 m)
  const fa = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.9, 6, 10), patina); fa.position.set(-4.6, 70, 1.2); fa.rotation.set(0.9, 0, 0.35); g.add(fa);
  const tab = new THREE.Mesh(new THREE.BoxGeometry(4.1, 7.2, 0.8), patina); tab.position.set(-4.9, 68.5, 2.3); tab.rotation.set(-0.35, 0, 0.12); g.add(tab);
  return g;
}
// Torre Elizabeth (Big Ben), 96 m: fuste de 12 m com painéis góticos, estágio do relógio (mostradores de 7 m a 55 m),
// campanário com arcadas, pináculos nos cantos, telhado de ferro alto e agulha dourada
function bigben() {
  const g = new THREE.Group(), stone = TM('gothic', gothicTex()), gold = 0xc9a227, slate = 0x3c434c, dark = 0x40362a;
  mesh(g, at(uvs(new THREE.BoxGeometry(12, 49, 12), 3, 8), 0, 24.5), stone);
  for (const [x, z] of [[6.3, 6.3], [-6.3, 6.3], [6.3, -6.3], [-6.3, -6.3]]) box(g, 1.4, 49, 1.4, x, 0, z, 0xbea370); // contrafortes dos cantos
  mesh(g, at(uvs(new THREE.BoxGeometry(13.6, 13.5, 13.6), 3, 2), 0, 55.75), stone);       // estágio do relógio
  for (let f = 0; f < 4; f++) {
    const a = f * Math.PI / 2, nx = Math.sin(a), nz = Math.cos(a);
    const face = new THREE.CylinderGeometry(3.5, 3.5, 0.3, 32); face.rotateX(Math.PI / 2);
    mesh(g, at(face, nx * 6.9, 55, nz * 6.9, a), M(0xf1ecda, 0.3));
    const rim = new THREE.TorusGeometry(3.6, 0.32, 6, 32); mesh(g, at(rim, nx * 6.95, 55, nz * 6.95, a), M(gold));
    box(g, 9.2, 0.6, 0.4, nx * 6.85, 59.6, nz * 6.85, gold).rotation.y = a; // friso dourado acima do mostrador
    // ponteiros (10h10)
    const hh = new THREE.BoxGeometry(0.28, 2.0, 0.12); hh.translate(0, 1.0, 0); mesh(g, at(hh, nx * 7.12, 55, nz * 7.12, a, 0, 1.05), M(0x1c1c1c));
    const mh = new THREE.BoxGeometry(0.2, 3.0, 0.12); mh.translate(0, 1.5, 0); mesh(g, at(mh, nx * 7.14, 55, nz * 7.14, a, 0, -1.05), M(0x1c1c1c));
  }
  // campanário com 3 arcadas escuras por lado
  box(g, 11.6, 9.5, 11.6, 0, 62.5, 0, 0xc2a772);
  for (let f = 0; f < 4; f++) { const a = f * Math.PI / 2; for (const o of [-3.4, 0, 3.4]) box(g, 2.2, 6, 0.3, Math.sin(a) * 5.85 + Math.cos(a) * o, 63.8, Math.cos(a) * 5.85 - Math.sin(a) * o, dark).rotation.y = a; }
  // pináculos dos cantos (no alto do relógio e do campanário)
  for (const [x, z] of [[6.6, 6.6], [-6.6, 6.6], [6.6, -6.6], [-6.6, -6.6]]) { cyl(g, 0.8, 0.1, 6, x, 62.5, z, 0xbea370, 6); cyl(g, 0.55, 0.05, 4.5, x * 0.86, 72, z * 0.86, gold, 6); }
  // telhado de ferro (pirâmide alta) com faixas douradas, lanterna e agulha
  const roof = new THREE.CylinderGeometry(0.9, 8.4, 17, 4); roof.rotateY(Math.PI / 4); mesh(g, at(roof, 0, 80.5), M(slate));
  for (const [y, r] of [[74.5, 7.6], [79, 6.2], [83.5, 4.0]]) { const b = new THREE.CylinderGeometry(r, r + 0.4, 0.5, 4); b.rotateY(Math.PI / 4); mesh(g, at(b, 0, y), M(gold)); }
  box(g, 2.4, 2.6, 2.4, 0, 89, 0, gold); cyl(g, 0.7, 0.05, 5.4, 0, 91.6, 0, gold, 6);
  return g;
}
// prisma com seção retangular variável por níveis [y, cx, cz, hx, hz] (4 faces + tampa em cima); u/v em metros/escala
function frustum(levels, su = 8, sv = 8, cap = true) {
  const pos = [], uv = [];
  const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let i = 0; i + 1 < levels.length; i++) {
    const [y0, x0, z0, a0, b0] = levels[i], [y1, x1, z1, a1, b1] = levels[i + 1];
    for (let f = 0; f < 4; f++) {
      const p = cs[f], q = cs[(f + 1) % 4];
      const A0 = [x0 + p[0] * a0, y0, z0 + p[1] * b0], B0 = [x0 + q[0] * a0, y0, z0 + q[1] * b0], A1 = [x1 + p[0] * a1, y1, z1 + p[1] * b1], B1 = [x1 + q[0] * a1, y1, z1 + q[1] * b1];
      const w0 = Math.hypot(B0[0] - A0[0], B0[2] - A0[2]) / su, w1 = Math.hypot(B1[0] - A1[0], B1[2] - A1[2]) / su;
      pos.push(...A0, ...B1, ...B0, ...A0, ...A1, ...B1);
      uv.push(0, y0 / sv, w1, y1 / sv, w0, y0 / sv, 0, y0 / sv, 0, y1 / sv, w1, y1 / sv);
    }
  }
  if (cap) {
    const [y, x, z, a, b] = levels[levels.length - 1];
    pos.push(x - a, y, z - b, x - a, y, z + b, x + a, y, z + b, x - a, y, z - b, x + a, y, z + b, x + a, y, z - b);
    uv.push(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  return g;
}
const lathe = (pts, seg = 20) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg);
// Burj Khalifa (828 m): planta em Y (três alas a 120° em volta de um núcleo), cada ala recua em degraus que sobem
// em espiral (uma ala de cada vez), fachada de vidro prateado; acima de 600 m só o núcleo e a agulha
function burj() {
  const g = new THREE.Group(), glass = TM('glass', glassTex()), parts = [];
  for (let k = 0; k < 3; k++) {
    const a = k * 2 * Math.PI / 3;
    let y = 0, L = 50, w = 13.5;
    for (let j = 0; j <= 9; j++) {
      const y1 = j < 9 ? 120 + 17.2 * (3 * j + k) : 590 + 12 * k;
      parts.push(at(frustum([[y, L / 2, 0, L / 2, w], [y1, L / 2, 0, L / 2, w]], 16, 32), 0, 0, 0, a));
      y = y1; L -= 3.9; w -= 0.55;
    }
  }
  mesh(g, merge(parts), glass);
  // núcleo central (sobe acima das alas) e coroa de vidro
  mesh(g, uvs(new THREE.CylinderGeometry(9.5, 15, 600, 6), 5, 19), glass).position.y = 300;
  mesh(g, uvs(new THREE.CylinderGeometry(7, 9.5, 85, 6), 3, 2.7), glass).position.y = 642.5;
  // agulha (de 685 a 828 m), metálica
  cyl(g, 6.5, 3.4, 70, 0, 685, 0, 0xc3cdd5, 8); cyl(g, 3.4, 1.4, 50, 0, 755, 0, 0xcfd8de, 8); cyl(g, 1.4, 0.25, 23, 0, 805, 0, 0xdfe5ea, 6);
  return g;
}
// CN Tower (553 m): três pernas de concreto em Y que afinam até o disco principal (342 m), fuste hexagonal,
// disco com faixa de janelas escuras, SkyPod (447 m) e a antena
function cntower() {
  const g = new THREE.Group(), c = 0xc9c7bf, win = 0x2d3640, wings = [];
  for (let k = 0; k < 3; k++) wings.push(at(frustum([[0, 16, 0, 16, 4.6], [60, 13.5, 0, 13.5, 4.2], [180, 10, 0, 10, 3.8], [300, 8, 0, 8, 3.4], [336, 7, 0, 7, 3.2]], 8, 8), 0, 0, 0, k * 2 * Math.PI / 3 + Math.PI / 2));
  mesh(g, merge(wings), M(c));
  cyl(g, 9, 6.5, 336, 0, 0, 0, c, 6);
  // disco principal: base inclinada, aro branco largo, faixa de janelas (2 andares) e cobertura
  mesh(g, at(lathe([[0, 0], [7, 0], [17, 6], [21.5, 8.5], [21.5, 10.5], [0, 10.5]], 28), 0, 330), M(0xd7d6d0));
  mesh(g, at(new THREE.CylinderGeometry(19.8, 19, 7, 28), 0, 344), M(win, 0.15));
  mesh(g, at(lathe([[0, 0], [20.6, 0], [20.6, 1.6], [18, 2.6], [17.6, 5], [12, 8.5], [6, 10], [0, 10.2]], 28), 0, 347.5), M(0xd7d6d0));
  // fuste acima do disco, SkyPod e antena (listra vermelha perto do topo)
  cyl(g, 6.2, 5.2, 100, 0, 357, 0, c, 6);
  cyl(g, 6.2, 9.5, 3, 0, 443, 0, 0xd7d6d0, 16); cyl(g, 9.5, 9.5, 5, 0, 446, 0, win, 16); cyl(g, 9.5, 3, 4, 0, 451, 0, 0xd7d6d0, 16);
  cyl(g, 3, 2, 60, 0, 455, 0, 0xe4e4e0, 8); cyl(g, 2, 1, 22, 0, 515, 0, 0xc23b32, 8); cyl(g, 1, 0.3, 16, 0, 537, 0, 0xe4e4e0, 6);
  return g;
}
// Tokyo Skytree (634 m): treliça branca de aço (base em triângulo que vira círculo no alto), núcleo de concreto,
// mirante Tembo Deck (350 m), Tembo Galleria (445 m) e a torre de antenas até 634 m
function skytree() {
  const g = new THREE.Group(), white = 0xe9eef2, steel = trussMat('skytree', '#dfe7ed', '#ffffff');
  const segs = [[0, 120, 39, 30, 3], [120, 338, 30, 19, 12], [355, 444, 17, 13.5, 12], [454, 500, 12, 9.5, 12]];
  for (const [y0, y1, r0, r1, n] of segs) {
    const geo = new THREE.CylinderGeometry(r1, r0, y1 - y0, n, 1, true); uvs(geo, n === 3 ? 9 : 24, (y1 - y0) / 9);
    mesh(g, at(geo, 0, (y0 + y1) / 2, 0, n === 3 ? Math.PI / 6 : 0), steel);
  }
  cyl(g, 8, 7, 500, 0, 0, 0, 0xd3dade, 12); // núcleo
  // Tembo Deck: três andares com janelas inclinadas
  mesh(g, at(lathe([[0, 0], [19, 0], [23, 4], [24.5, 9], [23, 15], [20, 17], [0, 17]], 28), 0, 338), M(0xb9c6d1));
  mesh(g, at(new THREE.CylinderGeometry(24.4, 23.4, 8, 28, 1, true), 0, 346.5), M(0x3a4654, 0.15));
  // Tembo Galleria
  mesh(g, at(lathe([[0, 0], [14, 0], [15.5, 3], [15.5, 8], [14, 10], [0, 10]], 24), 0, 444), M(0xb9c6d1));
  mesh(g, at(new THREE.CylinderGeometry(15.6, 15.6, 5, 24, 1, true), 0, 449.5), M(0x3a4654, 0.15));
  // torre de antenas
  cyl(g, 6, 4, 60, 0, 500, 0, white, 8); cyl(g, 4, 2.4, 50, 0, 560, 0, 0xdfe5ea, 8); cyl(g, 2.4, 0.5, 24, 0, 610, 0, 0xf2f4f6, 6);
  return g;
}
// Empire State (381 m no telhado, 443 m na antena): base de 5 andares ocupando a quadra, recuo, torre com colunas
// de janelas (art déco), recuos em degraus perto do topo, mirante do 86º andar, mastro de atracação e antena
function empire() {
  const g = new THREE.Group(), deco = TM('deco', decoTex()), lim = 0xcac1ae;
  const B = (w, h, d, y) => mesh(g, at(uvs(new THREE.BoxGeometry(w, h, d), w / 16, h / 32), 0, y + h / 2), deco);
  B(129, 24, 57, 0);
  B(104, 58, 52, 24);
  B(76, 118, 30, 82); B(64, 178, 44, 82); B(46, 198, 50, 82); // corpo com as alas recuadas e a faixa central saliente
  B(56, 12, 40, 260); B(50, 18, 36, 272); B(44, 16, 32, 290); B(36, 14, 28, 306);
  box(g, 30, 4, 22, 0, 320, 0, 0xb5ac98); // mirante do 86º andar
  // mastro de atracação: torre octogonal escalonada, cúpula e antena
  cyl(g, 11, 9.5, 16, 0, 324, 0, lim, 8); cyl(g, 9.5, 7.5, 18, 0, 340, 0, 0xd0c8b6, 8); cyl(g, 7.5, 5, 12, 0, 358, 0, 0xbab3a3, 8);
  cyl(g, 5, 3, 8, 0, 370, 0, 0xc9c2b2, 8); cyl(g, 3, 1.2, 4, 0, 378, 0, 0xa8a293, 8);
  cyl(g, 1.3, 1.0, 40, 0, 382, 0, 0x9d9a92, 6); cyl(g, 0.8, 0.25, 21, 0, 422, 0, 0xb8b5ad, 6);
  return g;
}
// arco ogival (frente de um iwan/janela): retângulo com topo em ponta, largura w e altura h, extrudado d
function ogee(w, h, d) {
  const s = new THREE.Shape(), r = w / 2, sh = h - w * 0.75;
  s.moveTo(-r, 0); s.lineTo(-r, sh); s.quadraticCurveTo(-r, h - w * 0.25, 0, h); s.quadraticCurveTo(r, h - w * 0.25, r, sh); s.lineTo(r, 0); s.lineTo(-r, 0);
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 6 });
}
// Taj Mahal (73 m): plataforma de 100 m, mausoléu de cantos chanfrados com um grande iwan (arco recuado) em cada face,
// arcos menores nos chanfros, tambor e cúpula em forma de cebola com remate dourado, 4 quiosques (chhatris) no telhado
// e 4 minaretes de 40 m nos cantos da plataforma
function taj() {
  const g = new THREE.Group(), c = 0xf1eee6, sh = 0xb7b3a8, gold = 0xc9a227;
  box(g, 100, 7, 100, 0, 0, 0, 0xe6e1d4);
  const plan = new THREE.Shape(), H = 28, ch = 9;
  plan.moveTo(-H + ch, -H); plan.lineTo(H - ch, -H); plan.lineTo(H, -H + ch); plan.lineTo(H, H - ch); plan.lineTo(H - ch, H); plan.lineTo(-H + ch, H); plan.lineTo(-H, H - ch); plan.lineTo(-H, -H + ch); plan.lineTo(-H + ch, -H);
  const body = new THREE.ExtrudeGeometry(plan, { depth: 30, bevelEnabled: false }); body.rotateX(-Math.PI / 2);
  mesh(g, at(body, 0, 7), M(c));
  const dark = [], frames = [];
  for (let f = 0; f < 4; f++) {
    const a = f * Math.PI / 2;
    frames.push(at(new THREE.BoxGeometry(24, 33, 1.2), Math.sin(a) * 28.3, 7 + 16.5, Math.cos(a) * 28.3, a)); // pishtaq (moldura alta)
    dark.push(at(ogee(15, 24, 0.6), Math.sin(a) * 28.75, 8, Math.cos(a) * 28.75, a));
    for (const s of [-1, 1]) for (const y of [8.5, 21]) dark.push(at(ogee(5, 10, 0.5), Math.sin(a) * 28.1 + Math.cos(a) * s * 15.5, y, Math.cos(a) * 28.1 - Math.sin(a) * s * 15.5, a)); // arcos laterais
    const d = a + Math.PI / 4; // chanfro
    for (const y of [8.5, 21]) dark.push(at(ogee(6, 10, 0.5), Math.sin(d) * 33.7, y, Math.cos(d) * 33.7, d));
  }
  mesh(g, merge(frames), M(c)); mesh(g, merge(dark), M(sh));
  // tambor, cúpula de cebola e remate
  cyl(g, 14.5, 14.5, 7, 0, 37, 0, c, 24);
  mesh(g, at(lathe([[0, 0], [14.6, 0], [16.8, 2.5], [18.2, 6], [18.3, 9], [17.2, 12.5], [14.5, 16], [10.5, 19], [6, 21.5], [2.6, 23], [0.9, 24], [0, 24.4]], 28), 0, 44), M(c));
  cyl(g, 1.3, 0.9, 1.8, 0, 68.2, 0, gold, 8); sph(g, 1.1, 0, 70.6, 0, gold); cyl(g, 0.35, 0.05, 3.2, 0, 71.4, 0, gold, 6);
  // chhatris do telhado
  for (const [x, z] of [[19, 19], [-19, 19], [19, -19], [-19, -19]]) {
    cyl(g, 4.2, 4.2, 5, x, 37, z, 0xe4dfd2, 8);
    mesh(g, at(lathe([[0, 0], [4.6, 0], [4.9, 1.6], [4.2, 3.4], [2.4, 5], [0.6, 5.8], [0, 6]], 14), x, 42, z), M(c));
    cyl(g, 0.3, 0.05, 2.2, x, 48, z, gold, 6);
  }
  // minaretes (ligeiramente inclinados para fora, como os de verdade), com 3 sacadas e um chhatri no alto
  for (const [x, z] of [[46.5, 46.5], [-46.5, 46.5], [46.5, -46.5], [-46.5, -46.5]]) {
    const m = new THREE.Group(); m.position.set(x, 7, z); m.rotation.set(-Math.sign(z) * 0.012, 0, Math.sign(x) * 0.012); g.add(m);
    cyl(m, 3.1, 2.4, 38, 0, 0, 0, c, 12);
    for (const y of [12.5, 25]) cyl(m, 3.7, 3.7, 0.9, 0, y, 0, 0xe4dfd2, 12);
    cyl(m, 3.6, 3.6, 0.9, 0, 38, 0, 0xe4dfd2, 12); cyl(m, 2.6, 2.6, 3, 0, 38.9, 0, 0xe4dfd2, 8);
    mesh(m, at(lathe([[0, 0], [3.2, 0], [3.3, 1.2], [2.6, 2.6], [1.2, 3.8], [0, 4.2]], 12), 0, 41.9), M(c));
    cyl(m, 0.25, 0.05, 2, 0, 46, 0, gold, 6);
  }
  return g;
}
// Monumento a Washington (169 m): obelisco de mármore com a mudança de tom a 46 m (a obra parou e o mármore novo
// veio de outra pedreira), janelinhas no alto e o piramidião
function washington() {
  const g = new THREE.Group();
  const lo = new THREE.CylinderGeometry(10.85, 11.88, 46, 4); lo.rotateY(Math.PI / 4); mesh(g, at(lo, 0, 23), M(0xe9e4d8));
  const hi = new THREE.CylinderGeometry(7.42, 10.85, 106, 4); hi.rotateY(Math.PI / 4); mesh(g, at(hi, 0, 99), M(0xd8cfbd));
  const tip = new THREE.CylinderGeometry(0.15, 7.42, 17, 4); tip.rotateY(Math.PI / 4); mesh(g, at(tip, 0, 160.5), M(0xddd5c3));
  for (let f = 0; f < 4; f++) { const a = f * Math.PI / 2; for (const o of [-1.1, 1.1]) box(g, 0.9, 1.6, 0.2, Math.sin(a) * 5.3 + Math.cos(a) * o, 150.5, Math.cos(a) * 5.3 - Math.sin(a) * o, 0x2e2e2e).rotation.y = a; }
  return g;
}
// Gateway Arch (192 m de altura e de vão): catenária ponderada de aço inox, seção de triângulo equilátero que afina
// de 16,5 m na base para 5,2 m no alto (uma aresta para fora, a face plana para dentro do arco)
function arch() {
  const g = new THREE.Group(), N = 72, F = 0.3048, pts = [];
  for (let i = 0; i <= N; i++) { const x = -299.2239 + 598.4478 * i / N; pts.push([x * F, (693.8597 - 68.7672 * Math.cosh(0.0100333 * x)) * F]); }
  const top = pts[N / 2][1], pos = [], sec = [];
  for (let i = 0; i <= N; i++) {
    const [x, y] = pts[i], p = pts[Math.max(0, i - 1)], q = pts[Math.min(N, i + 1)];
    let tx = q[0] - p[0], ty = q[1] - p[1]; const tl = Math.hypot(tx, ty); tx /= tl; ty /= tl;
    const nx = -ty, ny = tx; // normal no plano do arco (para fora/cima)
    const s = 16.46 - (16.46 - 5.18) * Math.pow(Math.max(0, y) / top, 0.8), R = s / Math.sqrt(3);
    const yy = Math.max(y, -3);
    sec.push([[x + nx * R, yy + ny * R, 0], [x - nx * R / 2, yy - ny * R / 2, s / 2], [x - nx * R / 2, yy - ny * R / 2, -s / 2]]);
  }
  for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) {
    const a = sec[i][k], b = sec[i][(k + 1) % 3], c = sec[i + 1][(k + 1) % 3], d = sec[i + 1][k];
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
  const steel = new THREE.MeshPhongMaterial({ color: 0xc4cad0, specular: 0x9aa3ab, shininess: 70, side: THREE.DoubleSide });
  mesh(g, geo, steel);
  return g;
}
// London Eye (135 m): roda de 120 m com aro duplo de treliça, 64 cabos ligando ao cubo, 32 cápsulas ovais por fora
// do aro e o pórtico em A inclinado do lado da terra (+z); a roda fica em balanço sobre o rio
function eye() {
  const g = new THREE.Group(), c = 0xeef1f3, Y = 72, R = 60;
  const band = new THREE.CylinderGeometry(R, R, 5, 64, 1, true); uvs(band, 64, 1); band.rotateX(Math.PI / 2);
  mesh(g, at(band, 0, Y), trussMat('eye', '#e8ecef', '#ffffff'));
  const rims = []; for (const z of [-2.5, 2.5]) rims.push(at(new THREE.TorusGeometry(R, 0.55, 5, 64), 0, Y, z));
  mesh(g, merge(rims), M(c));
  const sp = [];
  for (let i = 0; i < 32; i++) {
    const a = (i + 0.5) / 32 * Math.PI * 2, ex = Math.cos(a) * R, ey = Math.sin(a) * R;
    for (const [zh, zr] of [[6, 2.5], [-6, -2.5]]) {
      const dx = ex, dy = ey, dz = zr - zh, L = Math.hypot(dx, dy, dz);
      const cyl0 = new THREE.CylinderGeometry(0.18, 0.18, L, 3); cyl0.translate(0, L / 2, 0);
      cyl0.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / L, dy / L, dz / L))));
      sp.push(at(cyl0, 0, Y, zh));
    }
  }
  const spokes = mesh(g, merge(sp), M(0xc9cfd4)); spokes.userData.nc = true; // cabos finos: sem colisão
  const caps = [];
  for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2; caps.push(at(new THREE.SphereGeometry(1, 10, 6), Math.cos(a) * (R + 3.2), Y + Math.sin(a) * (R + 3.2), 0, 0, 0, 0, 2.2, 2.2, 4.2)); }
  mesh(g, merge(caps), M(0xbfd3de));
  const hub = new THREE.CylinderGeometry(3, 3, 14, 16); hub.rotateX(Math.PI / 2); mesh(g, at(hub, 0, Y, 1), M(0xb8bfc5));
  // pórtico em A: duas pernas do cubo até o chão do lado da terra, abertas para os lados
  for (const sx of [-1, 1]) {
    const a = new THREE.Vector3(sx * 2, Y, 7), b = new THREE.Vector3(sx * 24, 0, 34), d = b.clone().sub(a), L = d.length();
    const leg = new THREE.CylinderGeometry(1.1, 1.7, L, 10); leg.translate(0, -L / 2, 0);
    leg.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), d.normalize())));
    mesh(g, at(leg, a.x, a.y, a.z), M(0xdfe3e6));
  }
  box(g, 34, 1.5, 3, 0, 23.3, 25, 0xdfe3e6); // travessa do pórtico
  return g;
}
// Grande Esfinge (73 m × 20 m): leão deitado esculpido no calcário, patas da frente esticadas, cabeça com o toucado
// (nemes) virada para o leste (+x); pedra com a mesma textura das pirâmides
function sphinx() {
  const g = new THREE.Group();
  const T = getTextures(), map = T.rock.clone(), nm = T.rockN.clone();
  for (const t of [map, nm]) { t.repeat.set(0.12, 0.12); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; }
  const mat = new THREE.MeshStandardMaterial({ color: 0xe8cf9f, map, normalMap: nm, normalScale: new THREE.Vector2(1.1, 1.1), roughness: 0.95 });
  const side = (pts, w, z = 0, bevel = 1.2) => {
    const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    const geo = new THREE.ExtrudeGeometry(s, { depth: w - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 4 });
    geo.translate(0, 0, z - (w - 2 * bevel) / 2); return geo;
  };
  const parts = [];
  // corpo: das ancas ao peito (de perfil), costas um pouco arqueadas
  parts.push(side([[-37, -2], [-37, 5.5], [-34, 8.4], [-27, 9.6], [-14, 9.3], [-2, 9.8], [4, 10.6], [8, 11], [11, 9], [12.5, 5], [13, -2]], 14));
  // ancas (patas de trás dobradas, mais largas)
  for (const z of [-6.2, 6.2]) parts.push(side([[-37, -2], [-37, 4.5], [-33, 6.8], [-26, 6.6], [-21, 3.5], [-19, -2]], 5, z));
  // patas da frente (15 m à frente do peito)
  for (const z of [-4.8, 4.8]) parts.push(side([[8, -2], [8, 4.5], [12, 4.2], [30, 3.4], [33.5, 2.6], [34, -2]], 4.4, z, 0.8));
  // pescoço e toucado (nemes): trapézio largo nos ombros
  parts.push(side([[3, 9], [3, 15.5], [5, 19.6], [9.5, 20.2], [12, 18.5], [12.5, 14], [11, 9]], 10.5, 0, 1));
  for (const z of [-4.9, 4.9]) parts.push(side([[6.5, 8.5], [6.5, 16], [10.8, 16], [11.8, 8.5]], 2.2, z, 0.5)); // abas do nemes
  // rosto
  parts.push(side([[11, 12.2], [11, 18.2], [13.4, 17.8], [14.1, 15.6], [14.7, 15], [14.1, 14.2], [13.6, 12.4]], 5, 0, 0.6));
  mesh(g, merge(parts), mat);
  return g;
}
function pyramid(base, h) {
  const g = new THREE.Group(), D = 30; // a base continua 30 m para dentro do chão
  const T = getTextures(), map = T.rock.clone(), nm = T.rockN.clone();
  for (const t of [map, nm]) { t.repeat.set(26, 16); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; }
  const mat = new THREE.MeshStandardMaterial({ color: 0xd8bf8f, map, normalMap: nm, normalScale: new THREE.Vector2(1.6, 1.6), roughness: 0.95 });
  const r = (base / Math.SQRT2) * (h + D) / h;
  const geo = new THREE.ConeGeometry(r, h + D, 4, 12); geo.translate(0, (h + D) / 2 - D, 0); geo.rotateY(Math.PI / 4);
  const m = new THREE.Mesh(geo, mat); g.add(m);
  return g;
}

export const LANDMARKS = [
  // vb = de que lado a câmera chega para ver o monumento (rumo a partir dele: 0 norte, 90 leste): a frente dele,
  // ou a roda/arco de frente e não de lado. Sem vb: do lado do sol (sul no hemisfério norte, norte no sul).
  // vd = distância de chegada (m), quando a regra geral (1,6× a altura) deixa o monumento pequeno demais na tela
  { id: 'cristo', foot: 5, top: true, name: 'Cristo Redentor', lat: -22.95192, lon: -43.21049, r: 25, rot: 15, vb: 195, vd: 100, build: cristo, onde: 'Rio de Janeiro, Brasil', alt: ['Cristo', 'Christ the Redeemer', 'Corcovado', 'Cristo do Corcovado'] }, // do lado em que o morro desce (pelo norte o relevo tapa); a cidade e a baía ficam atrás dele
  { id: 'eiffel', foot: 55, name: 'Torre Eiffel', lat: 48.85837, lon: 2.29448, r: 75, rot: 45, build: eiffel, onde: 'Paris, França', alt: ['Eiffel', 'Eiffel Tower', 'Tour Eiffel'] },
  { id: 'liberdade', foot: 20, name: 'Estátua da Liberdade', lat: 40.68925, lon: -74.0445, r: 60, rot: -45, vb: 135, build: liberty, onde: 'Nova York, EUA', alt: ['Statue of Liberty', 'Liberty Island', 'Ilha da Liberdade'] }, // virada para sudeste
  { id: 'bigben', foot: 7, name: 'Big Ben', lat: 51.50073, lon: -0.12463, r: 18, rot: 10, vb: 90, build: bigben, onde: 'Londres, Reino Unido', alt: ['Elizabeth Tower', 'Torre Elizabeth', 'Torre do Big Ben'] },
  { id: 'eye', foot: 15, name: 'London Eye', lat: 51.50329, lon: -0.11969, r: 75, rot: -83, vb: 277, build: eye, onde: 'Londres, Reino Unido', alt: ['Roda-gigante de Londres', 'Millennium Wheel'] }, // roda de frente, do outro lado do Tâmisa; plano e centro pelas cápsulas do OpenStreetMap (r cobre a roda: as do mapa viravam pilhas de caixas)
  { id: 'burj', foot: 28, name: 'Burj Khalifa', lat: 25.1972, lon: 55.27438, r: 70, rot: 0, build: burj, onde: 'Dubai, Emirados Árabes Unidos', alt: ['Burj Dubai'] },
  { id: 'quéops', foot: 115, name: 'Pirâmide de Quéops', lat: 29.97923, lon: 31.13423, r: 140, rot: 0, build: () => pyramid(230, 139), onde: 'Gizé, Egito', alt: ['Grande Pirâmide de Gizé', 'Pirâmide de Khufu', 'Pirâmide de Queops', 'Great Pyramid of Giza', 'Pirâmides de Gizé', 'Pirâmides do Egito'] },
  { id: 'quéfren', foot: 107, name: 'Pirâmide de Quéfren', lat: 29.97611, lon: 31.13077, r: 130, rot: 0, build: () => pyramid(215, 136), onde: 'Gizé, Egito', alt: ['Pirâmide de Khafre', 'Pyramid of Khafre'] },
  { id: 'miquerinos', foot: 52, name: 'Pirâmide de Miquerinos', lat: 29.97252, lon: 31.12825, r: 70, rot: 0, build: () => pyramid(105, 65), onde: 'Gizé, Egito', alt: ['Pirâmide de Menkaure', 'Pyramid of Menkaure'] },
  { id: 'taj', foot: 40, name: 'Taj Mahal', lat: 27.17501, lon: 78.04209, r: 75, rot: 0, build: taj, onde: 'Agra, Índia', alt: [] }, // centro pelos 4 minaretes do OpenStreetMap (16 m ao sul do de antes)
  { id: 'empire', foot: 50, name: 'Empire State', lat: 40.74844, lon: -73.98566, r: 75, rot: 29, build: empire, onde: 'Nova York, EUA', alt: ['Empire State Building'] },
  { id: 'cn', foot: 12, name: 'CN Tower', lat: 43.64257, lon: -79.38706, r: 40, rot: 0, build: cntower, onde: 'Toronto, Canadá', alt: ['Torre CN'] },
  { id: 'skytree', foot: 28, name: 'Tokyo Skytree', lat: 35.71006, lon: 139.8107, r: 50, rot: 0, build: skytree, onde: 'Tóquio, Japão', alt: ['Skytree', 'Torre Skytree'] },
  { id: 'washington', foot: 8, name: 'Monumento a Washington', lat: 38.88948, lon: -77.03528, r: 25, rot: 0, build: washington, onde: 'Washington, EUA', alt: ['Washington Monument', 'Obelisco de Washington'] },
  { id: 'arch', foot: 90, name: 'Gateway Arch', lat: 38.62469, lon: -90.18478, r: 110, rot: 80, vb: 80, build: arch, onde: 'St. Louis, EUA', alt: ['Arco Gateway', 'Arco de St. Louis'] }, // arco de frente, do lado do rio
  { id: 'esfinge', foot: 18, name: 'Grande Esfinge', lat: 29.97528, lon: 31.13764, r: 45, rot: 0, vb: 130, vd: 85, build: sphinx, onde: 'Gizé, Egito', alt: ['Esfinge', 'Esfinge de Gizé', 'Grande Esfinge de Gizé', 'Great Sphinx'] }, // olha para o leste: chega pelo sudeste, vendo o rosto e o corpo de lado
  // muralha: trecho real seguindo o relevo (greatwall.js); âncora nas torres de Zhengguantai; chega pelo leste, com o muro subindo a crista
  { id: 'muralha', tb: buildWall, wall: MUTIANYU, towers: MUTIANYU_TOWERS, pav: MUTIANYU_PAV, name: 'Muralha da China', lat: 40.42907, lon: 116.56818, r: 0, foot: 1, vb: 110, vd: 330, vh: 90, va: 5, onde: 'Mutianyu, Pequim, China', alt: ['Grande Muralha', 'Grande Muralha da China', 'Great Wall', 'Great Wall of China', 'Mutianyu', 'Muralha de Mutianyu'] },
  // Coliseu: centro e eixo maior (rumo 111,5°) pelo contorno do OpenStreetMap; chega pelo noroeste, de onde se vê o anel
  // externo de pé e a ponta quebrada com o contraforte
  { id: 'coliseu', foot: 45, name: 'Coliseu', lat: 41.890267, lon: 12.492346, r: 112, rot: 21.5, vb: 325, vd: 290, build: coliseu, onde: 'Roma, Itália', alt: ['Colosseum', 'Colosseo', 'Coliseu de Roma', 'Anfiteatro Flávio', 'Coliseo'] },
  // Torre de Pisa: pé pelo contorno do OpenStreetMap; chega pelo leste, de onde a inclinação (para o sul) aparece de lado
  { id: 'pisa', foot: 8, name: 'Torre de Pisa', lat: 43.723003, lon: 10.396633, r: 12, rt: 40, rot: 0, vb: 95, build: pisa, onde: 'Pisa, Itália', alt: ['Torre Inclinada de Pisa', 'Leaning Tower of Pisa', 'Torre di Pisa', 'Torre Pendente de Pisa', 'Torre de Pisa'] },
  // Ópera de Sydney: chega pelo noroeste, do lado do porto (das cascas com a boca de vidro)
  { id: 'opera', foot: 5, name: 'Ópera de Sydney', lat: -33.85694, lon: 151.21512, r: 135, rot: 0, vb: 300, vd: 320, build: opera, onde: 'Sydney, Austrália', alt: ['Sydney Opera House', 'Opera House', 'Ópera House', 'Casa de Ópera de Sydney', 'Opera de Sydney'] },
  // Golden Gate: chega pelo noroeste (Battery Spencer, do lado de Marin), com a cidade atrás da ponte
  { id: 'goldengate', tb: buildGG, pts: GG_PTS, nr: 30, road: ggRoad, name: 'Golden Gate', lat: GG.lat, lon: GG.lon, r: 0, foot: 1, vb: 333, vd: 990, vh: 125, va: 110, onde: 'São Francisco, EUA', alt: ['Ponte Golden Gate', 'Golden Gate Bridge', 'Ponte Golden Gate de São Francisco'] },
  // moais de Rapa Nui: os 15 de Ahu Tongariki (de costas para o mar; chega pela frente deles) e as cabeças de Rano Raraku
  { id: 'tongariki', tb: buildTongariki, pts: tongarikiPts(), nr: 16, name: 'Moais de Ahu Tongariki', lat: -27.12582, lon: -109.2768, r: 0, foot: 1, vb: 298, vd: 85, vh: 14, va: 4, onde: 'Rapa Nui (Ilha de Páscoa), Chile', alt: ['Moai', 'Moais', 'Ahu Tongariki', 'Tongariki', 'Ilha de Páscoa', 'Rapa Nui', 'Easter Island', 'Moais da Ilha de Páscoa'] },
  { id: 'rano', tb: buildRano, pts: RANO, nr: 6, name: 'Moais de Rano Raraku', lat: -27.12545, lon: -109.28811, r: 0, foot: 1, vb: 200, vd: 130, vh: 25, va: 8, onde: 'Rapa Nui (Ilha de Páscoa), Chile', alt: ['Rano Raraku', 'Pedreira dos Moais'] },
  // pirâmides das rainhas (posição e tamanho pelos contornos do OpenStreetMap): sem nome no céu nem na lista de descobertas
  { id: 'g1a', minor: true, foot: 22, name: 'Pirâmide de Hetepheres I', lat: 29.97887, lon: 31.13621, r: 30, rot: 0, build: () => pyramid(44, 30) },
  { id: 'g1b', minor: true, foot: 23, name: 'Pirâmide de Meritites I', lat: 29.97834, lon: 31.13621, r: 30, rot: 0, build: () => pyramid(46, 30) },
  { id: 'g1c', minor: true, foot: 23, name: 'Pirâmide de Henutsen', lat: 29.97788, lon: 31.13621, r: 30, rot: 0, build: () => pyramid(46, 29.6) },
  { id: 'g3a', minor: true, foot: 17, name: 'Pirâmide de rainha (G3-a)', lat: 29.97162, lon: 31.12830, r: 24, rot: 0, build: () => pyramid(35, 22) },
  { id: 'g3b', minor: true, foot: 16, name: 'Pirâmide de rainha (G3-b)', lat: 29.97163, lon: 31.12781, r: 22, rot: 0, build: () => pyramid(31.6, 20) },
  { id: 'g3c', minor: true, foot: 15, name: 'Pirâmide de rainha (G3-c)', lat: 29.97162, lon: 31.12734, r: 21, rot: 0, build: () => pyramid(29.5, 19) },
];

// Áreas em volta de monumentos onde as construções do mapa não podem ser desenhadas como casas comuns:
//  'limpa' — tira tudo (quiosques, lojas e estações que virariam casas com janelas na ilha ou no alto do morro);
//  'pedra' — sítio arqueológico: as do OpenStreetMap viram blocos baixos de pedra sem janelas (túmulos, ruínas)
//            e as "detectadas por satélite" (pedras confundidas com casas) são descartadas.
// Contornos conferidos sobre a foto de satélite com os contornos dos prédios por cima.
export const SITES = [
  { id: 'gize', mode: 'pedra', cor: [0.8, 0.69, 0.52], h: [3.2, 5], hmax: 18, poly: [[29.9655, 31.115], [29.976, 31.115], [29.9768, 31.1215], [29.977, 31.1258], [29.979, 31.1262], [29.9812, 31.125], [29.9832, 31.1262], [29.9828, 31.1295], [29.9812, 31.1318], [29.9812, 31.1352], [29.9808, 31.1388], [29.9745, 31.139], [29.9728, 31.1378], [29.97, 31.1365], [29.9655, 31.138]] },
  { id: 'machu-picchu', mode: 'pedra', cor: [0.6, 0.58, 0.54], h: [2.2, 3.2], hmax: 4, poly: [[-13.1603, -72.548], [-13.1603, -72.5428], [-13.165, -72.5425], [-13.1652, -72.548]] },
  { id: 'liberdade', mode: 'limpa', lat: 40.68925, lon: -74.0445, r: 360 },   // a ilha inteira (o prédio mais longe fica a 270 m)
  { id: 'corcovado', mode: 'limpa', lat: -22.95192, lon: -43.21049, r: 170 }, // o alto do morro (estação, lojas, elevadores)
  // Piazza dei Miracoli (Pisa): Catedral, Batistério e Camposanto viravam prédios comuns com janelas; ficam de mármore branco
  { id: 'miracoli', mode: 'pedra', cor: [0.93, 0.91, 0.86], h: [8, 14], hmax: 60, poly: [[43.7226, 10.3932], [43.7244, 10.3932], [43.7244, 10.3972], [43.7226, 10.3972]] },
  // Palácio de Westminster e Abadia ao lado do Big Ben: as torres (Victoria, 98 m) viravam prédios de vidro azul
  { id: 'westminster', mode: 'pedra', cor: [0.76, 0.67, 0.5], h: [14, 20], hmax: 100, poly: [[51.50095, -0.1235], [51.498, -0.124], [51.4977, -0.1255], [51.4977, -0.1265], [51.4982, -0.1265], [51.4982, -0.129], [51.5004, -0.129], [51.5004, -0.1265], [51.50095, -0.1265]] },
];

// Colisão a partir do próprio modelo: cada peça é fatiada na altura e cada fatia vira uma caixa
// (as fatias de um cone viram degraus). Fatias com vãos (pernas, arco, roda) viram várias caixas.
export function buildColliderShapes(obj) {
  const keepPos = obj.position.clone(), keepRot = obj.rotation.y;
  obj.position.set(0, 0, 0); obj.rotation.y = 0; obj.updateMatrixWorld(true);
  const shapes = [], boxes = [], v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  obj.traverse((m) => {
    if (!m.isMesh || m.userData.nc) return;
    const g = m.geometry; g.computeBoundingBox();
    const bb = g.boundingBox.clone().applyMatrix4(m.matrixWorld), sz = bb.getSize(v);
    if (Math.max(sz.x, sz.y, sz.z) < 1.5) return; // detalhes pequenos (raios da coroa, chama) não bloqueiam
    // grade horizontal da peça (no máximo 40 × 40 células) e pontos da superfície a cada meia célula
    const cell = Math.max(1, Math.max(sz.x, sz.z) / 40), stepL = cell / 2;
    const P = g.attributes.position, idx = g.index, pts = [];
    const tri = (i) => (idx ? idx.getX(i) : i);
    const n = idx ? idx.count : P.count;
    // pontos sobre toda a superfície de cada triângulo (não só nas arestas): faces grandes e lisas também contam
    const C3 = new THREE.Vector3();
    for (let i = 0; i < n; i += 3) {
      a.fromBufferAttribute(P, tri(i)).applyMatrix4(m.matrixWorld); b.fromBufferAttribute(P, tri(i + 1)).applyMatrix4(m.matrixWorld); C3.fromBufferAttribute(P, tri(i + 2)).applyMatrix4(m.matrixWorld);
      const n1 = Math.min(400, Math.max(1, Math.ceil(a.distanceTo(b) / stepL))), n2 = Math.min(400, Math.max(1, Math.ceil(a.distanceTo(C3) / stepL)));
      for (let u = 0; u <= n1; u++) for (let w = 0; w <= n2; w++) {
        const fu = u / n1, fw = w / n2; if (fu + fw > 1.0001) continue;
        pts.push([a.x + (b.x - a.x) * fu + (C3.x - a.x) * fw, a.y + (b.y - a.y) * fu + (C3.y - a.y) * fw, a.z + (b.z - a.z) * fu + (C3.z - a.z) * fw]);
      }
      // arestas BC finas (triângulos alongados) também
      const k = Math.max(1, Math.ceil(b.distanceTo(C3) / stepL));
      for (let q = 0; q <= k; q++) pts.push([b.x + (C3.x - b.x) * q / k, b.y + (C3.y - b.y) * q / k, b.z + (C3.z - b.z) * q / k]);
    }
    const nb = Math.max(1, Math.min(24, Math.ceil(sz.y / 4))), bh = sz.y / nb;
    const gx0 = bb.min.x - cell, gz0 = bb.min.z - cell, W = Math.ceil((bb.max.x - gx0) / cell) + 2, H = Math.ceil((bb.max.z - gz0) / cell) + 2;
    for (let k = 0; k < nb; k++) {
      const y0 = bb.min.y + k * bh, y1 = y0 + bh;
      // marca as células com superfície nesta fatia
      const mark = new Uint8Array(W * H);
      for (const p of pts) if (p[1] >= y0 - 0.01 && p[1] <= y1 + 0.01) mark[Math.floor((p[2] - gz0) / cell) * W + Math.floor((p[0] - gx0) / cell)] = 1;
      // preenche o interior fechado (casca oca vira sólido): o que não se alcança pela borda fica cheio.
      // A busca usa as paredes engrossadas em 1 célula para não "vazar" por frestas na diagonal.
      const wall = new Uint8Array(W * H);
      for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if (mark[z * W + x]) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, zz = z + dz; if (xx >= 0 && zz >= 0 && xx < W && zz < H) wall[zz * W + xx] = 1; }
      const out = new Uint8Array(W * H), st = [];
      for (let x = 0; x < W; x++) { st.push(x, (H - 1) * W + x); } for (let z = 0; z < H; z++) { st.push(z * W, z * W + W - 1); }
      while (st.length) { const i = st.pop(); if (out[i] || wall[i]) continue; out[i] = 1; const x = i % W, z = (i - x) / W; if (x > 0) st.push(i - 1); if (x < W - 1) st.push(i + 1); if (z > 0) st.push(i - W); if (z < H - 1) st.push(i + W); }
      const solid = (i) => mark[i] || (!out[i] && !wall[i]) || (wall[i] && !out[i] && isEnclosed(i));
      const isEnclosed = (i) => { const x = i % W, z = (i - x) / W; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, zz = z + dz; if (xx < 0 || zz < 0 || xx >= W || zz >= H || out[zz * W + xx]) return false; } return true; };
      // linhas da grade viram caixas; linhas iguais e vizinhas se juntam numa só
      let prev = [];
      for (let z = 0; z < H; z++) {
        const runs = [];
        for (let x = 0; x < W; x++) { if (!solid(z * W + x)) continue; let e = x; while (e + 1 < W && solid(z * W + e + 1)) e++; runs.push([x, e]); x = e; }
        const next = [];
        for (const r of runs) { const p = prev.find((q) => q.x0 === r[0] && q.x1 === r[1]); if (p) { p.z1 = z; next.push(p); } else { const q = { x0: r[0], x1: r[1], z0: z, z1: z }; next.push(q); boxes.push(q); } }
        prev = next;
      }
      for (const q of boxes.splice(0)) shapes.push({ x: gx0 + (q.x0 + q.x1 + 1) / 2 * cell, z: gz0 + (q.z0 + q.z1 + 1) / 2 * cell, hx: (q.x1 - q.x0 + 1) / 2 * cell, hz: (q.z1 - q.z0 + 1) / 2 * cell, y0, y1 });
    }
  });
  obj.position.copy(keepPos); obj.rotation.y = keepRot; obj.updateMatrixWorld(true);
  return shapes;
}

// nome sem acento, minúsculo e sem pontuação (para comparar o que o jogador digitou)
const normName = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export class Landmarks {
  constructor(scene, frame, terrain, world) {
    this.frame = frame; this.terrain = terrain;
    this.group = new THREE.Group(); scene.add(this.group);
    this.items = LANDMARKS.map((L) => ({ ...L, mx: lonToMx(L.lon), my: latToMy(L.lat), obj: null, h: null, hz: -1, dist: Infinity }));
    this.major = this.items.filter((i) => !i.minor); // os que contam como descoberta e aparecem no mapa
    // montados sobre o relevo detalhado (muralha, moais): cada peça no chão do seu ponto
    this.tbs = this.items.filter((i) => i.tb);
    for (const it of this.tbs) it.wp = it.wall ? wallPath(it) : pointSet(it, it.pts, it.nr);
    // em volta do monumento não nasce árvore nem casa do mapa; no muro, só numa faixa ao longo dele
    world.exclude = this.items.map((i) => (i.wp ? { mx: i.mx, my: i.my, r: i.wp.R * 1.5 + 100, fn: i.wp.near, road: i.road ? i.road(i) : undefined } : { mx: i.mx, my: i.my, r: i.r, rt: i.rt })); // rt: raio sem árvores (gramado em volta)
    world.extraSurface = (x, z) => this.surfaceAt(x, z);
    world.sites = SITES.map((s) => {
      const z = { ...s, poly: s.poly ? s.poly.map(([la, lo]) => [lonToMx(lo), latToMy(la)]) : null, mx: s.lon != null ? lonToMx(s.lon) : 0, my: s.lat != null ? latToMy(s.lat) : 0 };
      if (z.poly) { z.x0 = Math.min(...z.poly.map((p) => p[0])); z.x1 = Math.max(...z.poly.map((p) => p[0])); z.y0 = Math.min(...z.poly.map((p) => p[1])); z.y1 = Math.max(...z.poly.map((p) => p[1])); }
      return z;
    });
    world.extraLabels = this.items.map((i) => ({ name: i.name, cls: 'landmark', mx: i.mx, my: i.my, rank: 0, range: i.minor ? 1 : 45e3, ele: 0, lm: i }));
    this.labels = world.extraLabels;
  }
  // altura de assentamento: o ponto mais baixo do chão sob a pegada (assim nada fica flutuando em declive)
  ground(it, p) {
    const T = this.terrain;
    // monumento de cume (Cristo): o mapa de relevo pode ter o topo do morro deslocado; encaixa no ponto mais alto por perto
    if (it.peak) {
      let best = -1e9, bx = 0, bz = 0;
      for (const [R, st, cx, cz] of [[it.peak, 10, 0, 0], [12, 2, null, null]]) {
        const ox = cx ?? bx, oz = cz ?? bz;
        for (let dx = -R; dx <= R; dx += st) for (let dz = -R; dz <= R; dz += st) { if (Math.hypot(dx + ox, dz + oz) > it.peak) continue; const g = T.heightAt(p.x + ox + dx, p.z + oz + dz); if (g.ok && g.h > best) { best = g.h; bx = ox + dx; bz = oz + dz; } }
      }
      it.off = [bx, bz]; p = { x: p.x + bx, z: p.z + bz };
    }
    const g0 = T.heightAt(p.x, p.z); if (!g0.ok) return null;
    let h = g0.h;
    // em cume (top): assenta no ponto mais alto (a base de pedra desce até o chão); senão, no mais baixo
    for (const fr of [0.5, 1]) for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, g = T.heightAt(p.x + Math.cos(a) * it.foot * fr, p.z + Math.sin(a) * it.foot * fr); if (g.ok) h = it.top ? Math.max(h, g.h) : Math.min(h, g.h); }
    return { h, z: g0.z };
  }
  // monumentos do jogo cujo nome (ou outro nome conhecido) bate com a busca: entram primeiro nos resultados.
  // (o mapa às vezes nem traz o certo: "Big Ben" só devolve morros com esse nome e o de Londres se chama Elizabeth Tower)
  find(q) {
    const nq = normName(q); if (nq.length < 3) return [];
    return this.major.filter((L) => [L.name, ...(L.alt || [])].map(normName).some((n) => n === nq || nq.includes(n))); // nome inteiro ("Washington" sozinho continua sendo a cidade)
  }
  // de onde ver o monumento ao chegar ("Ir até lá" e busca): na frente dele, a uma distância proporcional à altura e
  // um pouco abaixo do meio — ele aparece inteiro no meio da tela (antes a câmera ficava a 1,5 km de altura e ele
  // saía na borda de baixo, ou ficava bem embaixo da câmera, fora da tela)
  view(it) {
    if (it.tb) return { dist: it.vd, h: it.vh, aim: it.va, bearing: it.vb };
    if (it.hm == null) {
      if (!it.obj) { it.obj = it.build(); it.obj.rotation.y = -(it.rot || 0) * Math.PI / 180; it.obj.visible = false; this.group.add(it.obj); }
      const b = new THREE.Box3().setFromObject(it.obj); it.hm = b.max.y - it.obj.position.y; it.wm = Math.max(b.max.x - b.min.x, b.max.z - b.min.z); // altura acima do chão e largura
    }
    const H = it.hm, W = it.wm; // altura e largura: torre alta pede distância pela altura; esfinge e pirâmide, pela largura
    // a 1,6× a altura ele ocupa metade da altura da tela (antes, a 2,6×, torre fina virava um risco e o Cristo, um bonequinho)
    return { dist: it.vd ?? Math.min(2000, Math.max(120, Math.max(1.6 * H, 1.15 * W) + 60)), h: 0.55 * H + 25, aim: 0.5 * H, bearing: it.vb ?? (it.lat >= 0 ? 180 : 0) };
  }
  // colisores do monumento (caixas orientadas) no sistema de colisão do jogo
  collide(it) {
    if (!this.physics) return;
    this.physics.removeGroup(it.pg); it.pg = null;
    // caixas próprias do modelo (com giro "a" no sistema do modelo) + as automáticas das peças sem userData.nc
    it.shapes ||= [...(it.obj.userData.shapes || []), ...buildColliderShapes(it.obj)];
    const f = this.frame, th = -(it.rot || 0) * Math.PI / 180, c = Math.cos(th), s = Math.sin(th);
    let ext = 10; for (const q of it.shapes) ext = Math.max(ext, Math.hypot(q.x, q.z) + Math.hypot(q.hx, q.hz) + 5);
    const S = ext * 2, items = it.shapes.map((q, i) => ({
      t: 'b', x: S / 2 + q.x * c + q.z * s, z: S / 2 - q.x * s + q.z * c, hx: q.hx, hz: q.hz,
      c: q.a ? Math.cos(q.a - th) : c, s: q.a ? Math.sin(q.a - th) : -s,
      y0: it.h + q.y0, y1: it.h + q.y1, layer: LAYER.STATIC, id: `lm:${it.id}:${i}`,
    }));
    const o = it.off || [0, 0];
    it.pg = this.physics.addGroup(it.mx + (o[0] - S / 2) / f.k, it.my - (o[1] - S / 2) / f.k, f.k, S, items);
  }
  // Etapa 4 — à noite os monumentos ficam iluminados como os de verdade (holofotes): brilham na própria cor
  // (Cristo branco, Torre Eiffel dourada, Estátua verde-clara); as pirâmides, enormes, um pouco menos
  floodlight(it) {
    this.mlist ||= new Set();
    const k = it.id === 'rano' ? 0.3 : /^(qué|miq|g[13]|esf|mur|ton)/.test(it.id) ? 0.6 : 1; // as cabeças da encosta, só um pouco (não viram fantasmas no morro escuro)
    it.obj.traverse((m) => {
      if (!m.isMesh || !m.material || this.mlist.has(m.material)) return;
      const mt = m.material; this.mlist.add(mt);
      mt.userData.emi0 = mt.emissive.getHex() ? mt.emissiveIntensity : 0;
      if (!mt.emissive.getHex()) mt.emissive.copy(mt.color);
      if (mt.map && !mt.emissiveMap) { mt.emissiveMap = mt.map; mt.needsUpdate = true; } // o brilho segue a textura (pedra)
      mt.userData.flood = k;
      mt.emissiveIntensity = mt.userData.emi0;
    });
    this.lastNight = -1;
  }
  // Muralha e moais: distância = até o ponto mais perto; monta quando o relevo detalhado de todo o conjunto chegou
  updateTB(it, n, C, p) {
    const W = it.wp, sc = this.frame.k / W.k, cx = (C.x - p.x) / sc, cz = (C.z - p.z) / sc;
    let d = Infinity; for (let i = 0; i < W.n; i += W.n > 60 ? 3 : 1) d = Math.min(d, Math.hypot(W.X[i] - cx, W.Z[i] - cz));
    d *= sc; it.dist = d;
    if (d > 60000) { if (it.obj) it.obj.visible = false; if (it.pg) { this.physics?.removeGroup(it.pg); it.pg = null; } return; }
    if (!it.obj) {
      const T = this.terrain; let ready = true;
      for (let i = 0; i < W.n; i += 25) if (!T.elevReady(p.x + W.X[i] * sc, p.z + W.Z[i] * sc)) ready = false;
      if (!T.elevReady(p.x + W.X[W.n - 1] * sc, p.z + W.Z[W.n - 1] * sc)) ready = false;
      const g0 = T.heightAt(p.x, p.z);
      if (!ready || !g0.ok) return;
      it.h = g0.h;
      it.wd = it.tb(it, W, (x, z) => T.heightAt(p.x + x * sc, p.z + z * sc).h, it.h);
      it.obj = it.wd.group; this.group.add(it.obj);
      this.labels[n].ele = it.h + 60; this.labels[n].h = null;
      this.floodlight(it);
    }
    if (!it.pg && this.physics) {
      const S = it.wd.ext * 2, k = W.k;
      const items = it.wd.boxes.map((q, i) => ({ t: q.t || 'b', x: S / 2 + q.x, z: S / 2 + q.z, hx: q.hx, hz: q.hz, c: q.c, s: q.s, r: q.r, y0: q.y0, y1: q.y1, layer: LAYER.STATIC, id: `lm:${it.id}:${i}` }));
      it.pg = this.physics.addGroup(it.mx - S / 2 / k, it.my + S / 2 / k, k, S, items);
    }
    it.obj.visible = true;
    it.obj.scale.set(sc, 1, sc);
    it.obj.position.set(p.x - C.x, it.h - (d * d) / (2 * RE), p.z - C.z);
  }
  // piso construído de monumento sob o ponto (alto da muralha, chão das torres) ou null
  surfaceAt(x, z) {
    const f = this.frame;
    for (const it of this.tbs) {
      if (!it.wd || !it.wd.surface || it.dist > 3000) continue;
      const W = it.wp, wx = (f.localToMx(x) - it.mx) * W.k, wz = (it.my - f.localToMy(z)) * W.k;
      if (Math.abs(wx) > it.wd.ext || Math.abs(wz) > it.wd.ext) continue;
      const y = it.wd.surface(wx, wz); if (y != null) return { y, kind: 'wall' };
    }
    return null;
  }
  update(C, night = 0) {
    const f = this.frame;
    if (this.mlist && Math.abs(night - this.lastNight) > 0.005) {
      for (const mt of this.mlist) mt.emissiveIntensity = mt.userData.emi0 + night * FLOOD * mt.userData.flood;
      this.lastNight = night;
    }
    for (let n = 0; n < this.items.length; n++) {
      const it = this.items[n];
      const p = f.toLocal(it.lat, it.lon);
      if (it.tb) { this.updateTB(it, n, C, p); continue; }
      const o = it.off || [0, 0], dx = p.x + o[0] - C.x, dz = p.z + o[1] - C.z, d = Math.hypot(dx, dz);
      it.dist = d;
      if (d > 60000) { if (it.obj) it.obj.visible = false; if (it.pg) { this.physics?.removeGroup(it.pg); it.pg = null; it.hz = -1; } continue; }
      if (!it.obj) { it.obj = it.build(); it.obj.rotation.y = -(it.rot || 0) * Math.PI / 180; this.group.add(it.obj); }
      if (!it.lit) { it.lit = true; this.floodlight(it); }
      if (it.hz < 13) { const g = this.ground(it, p); if (g && g.z > it.hz) { it.h = g.h - 0.3; it.hz = g.z; this.labels[n].ele = g.h + 60; this.labels[n].h = null; if (it.off) { this.labels[n].mx = it.mx + it.off[0] / f.k; this.labels[n].my = it.my - it.off[1] / f.k; } it.obj.position.y = it.h; this.collide(it); } }
      it.obj.visible = it.h != null;
      it.obj.position.set(dx, (it.h || 0) - (d * d) / (2 * RE), dz);
    }
  }
}
