// Materiais PBR compartilhados e modelos dos elementos do cenário (poste, banco, placa, pedra). Árvores: trees.js.
// Poucos materiais para o mundo inteiro: cada tipo de superfície usa um só, variando pela cor do vértice.
import * as THREE from 'three';
import { getTextures } from './textures.js';

const s2l = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const lin = (r, g, b) => [s2l(r), s2l(g), s2l(b)];

// junta geometrias simples numa só, com cor por vértice e UV (um draw call por tipo de objeto)
export function merge(parts) {
 // sem índice: cada triângulo com seus vértices
  parts = parts.map((p) => ({ g: p.g.index ? p.g.toNonIndexed() : p.g, c: p.c })); // sem índice: cada triângulo com seus vértices
  let n = 0; for (const p of parts) n += p.g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  let o = 0;
  for (const p of parts) {
    const g = p.g; const c = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    for (let i = 0; i < c; i++) col.set(p.c, (o + i) * 3);
    o += c;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
const box = (w, h, d, x, y, z, c, ry = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); g.translate(x, y + h / 2, z); return { g, c }; };
const cyl = (r0, r1, h, x, y, z, c, seg = 8, rx = 0, rz = 0, open = false) => { const g = new THREE.CylinderGeometry(r1, r0, h, seg, 1, open); g.translate(0, h / 2, 0); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); g.translate(x, y, z); return { g, c }; };

// ---------- modelos (unidade: metros; origem no chão; +Z = lado da rua) ----------
export function propGeometries() {
  const metal = lin(0.2, 0.21, 0.23), wood = lin(0.45, 0.3, 0.17), conc = lin(0.62, 0.62, 0.6);
  // poste de luz: 6,5 m, braço sobre a rua e luminária
  const lamp = merge([cyl(0.1, 0.065, 6.4, 0, 0, 0, metal, 6, 0, 0, true), box(0.3, 0.35, 0.3, 0, 0, 0, lin(0.3, 0.31, 0.33)), cyl(0.045, 0.04, 1.7, 0, 6.35, 0, metal, 5, Math.PI / 2 - 0.12, 0, true), box(0.26, 0.09, 0.6, 0, 6.42, 1.75, lin(0.75, 0.76, 0.78))]);
  // lâmpada (emissiva à noite) separada, na mesma posição
  const bg = new THREE.PlaneGeometry(0.2, 0.5); bg.rotateX(Math.PI / 2); bg.translate(0, 6.415, 1.75);
  const bulb = merge([{ g: bg, c: [1, 1, 1] }]);
  // banco de praça: 1,6 m, ripas de madeira e pés de metal
  const bench = merge([box(1.6, 0.05, 0.42, 0, 0.42, 0, wood), box(1.6, 0.36, 0.05, 0, 0.5, -0.2, wood), box(0.06, 0.42, 0.42, -0.7, 0, 0, metal), box(0.06, 0.42, 0.42, 0.7, 0, 0, metal), box(0.06, 0.45, 0.05, -0.7, 0.42, -0.2, metal), box(0.06, 0.45, 0.05, 0.7, 0.42, -0.2, metal)]);
  // placa de PARE: poste de 2,2 m e octógono vermelho com borda branca
  const oct = new THREE.CylinderGeometry(0.34, 0.34, 0.03, 8); oct.rotateX(Math.PI / 2); oct.rotateZ(Math.PI / 8); oct.translate(0, 2.25, 0.03);
  const octB = new THREE.CylinderGeometry(0.37, 0.37, 0.02, 8); octB.rotateX(Math.PI / 2); octB.rotateZ(Math.PI / 8); octB.translate(0, 2.25, 0.012);
  const sign = merge([cyl(0.03, 0.03, 2.6, 0, 0, 0, lin(0.55, 0.56, 0.58), 5, 0, 0, true), { g: octB, c: lin(0.95, 0.95, 0.95) }, { g: oct, c: lin(0.78, 0.07, 0.07) }, box(0.34, 0.07, 0.01, 0, 2.215, 0.05, lin(0.96, 0.96, 0.96))]);
  // pedra: icosaedro deformado
  const rg = new THREE.IcosahedronGeometry(1, 1); const p = rg.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const d = 0.78 + 0.3 * Math.sin(x * 3.1 + y * 1.7) * Math.cos(z * 2.3 + x) + 0.12 * Math.sin(y * 5.1 + z * 4.3); p.setXYZ(i, x * d, Math.max(y * d * 0.7, -0.25) + 0.25, z * d); }
  rg.computeVertexNormals();
  const uvr = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uvr[i * 2] = p.getX(i) * 0.5 + p.getZ(i) * 0.3; uvr[i * 2 + 1] = p.getY(i) * 0.6 + p.getZ(i) * 0.2; }
  rg.setAttribute('uv', new THREE.BufferAttribute(uvr, 2));
  const rock = merge([{ g: rg, c: [1, 1, 1] }]);
  // contorno da pedra visto de cima (casca convexa) e altura do topo: a colisão segue a forma de verdade da pedra
  const P = []; let rockTop = 0;
  for (let i = 0; i < p.count; i++) { if (p.getY(i) >= 0.12) P.push([p.getX(i), p.getZ(i)]); rockTop = Math.max(rockTop, p.getY(i)); } // (a parte enterrada não conta)
  P.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], hi = [];
  for (const q of P) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = P.length - 1; i >= 0; i--) { const q = P[i]; while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
  const rockHull = lo.slice(0, -1).concat(hi.slice(0, -1));
  // grade de alturas da superfície de cima da pedra: quem sobe numa pedra baixa pisa na forma dela
  // (antes era uma tampa reta na altura máxima: na borda arredondada o boneco ficava flutuando)
  const GN = 20; let gx0 = Infinity, gx1 = -Infinity, gz0 = Infinity, gz1 = -Infinity;
  for (const [x, z] of rockHull) { gx0 = Math.min(gx0, x); gx1 = Math.max(gx1, x); gz0 = Math.min(gz0, z); gz1 = Math.max(gz1, z); }
  const gd = Math.max(gx1 - gx0, gz1 - gz0) / (GN - 1), gh = new Float32Array(GN * GN);
  for (let t = 0; t + 2 < p.count; t += 3) {
    const ax = p.getX(t), ay = p.getY(t), az = p.getZ(t), bx = p.getX(t + 1), by = p.getY(t + 1), bz = p.getZ(t + 1), cx = p.getX(t + 2), cy = p.getY(t + 2), cz = p.getZ(t + 2);
    const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(den) < 1e-9) continue;
    const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - gx0) / gd)), i1 = Math.min(GN - 1, Math.floor((Math.max(ax, bx, cx) - gx0) / gd));
    const j0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) - gz0) / gd)), j1 = Math.min(GN - 1, Math.floor((Math.max(az, bz, cz) - gz0) / gd));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = gx0 + i * gd, z = gz0 + j * gd, w1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / den, w2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / den, w3 = 1 - w1 - w2;
      if (w1 < -1e-6 || w2 < -1e-6 || w3 < -1e-6) continue;
      const y = w1 * ay + w2 * by + w3 * cy; if (y > gh[j * GN + i]) gh[j * GN + i] = y;
    }
  }
  const rockGrid = { n: GN, x0: gx0, z0: gz0, d: gd, h: gh };
  return { lamp, bulb, bench, sign, rock, rockHull, rockTop, rockGrid, conc };
}

// ---------- materiais ----------
// quality: 'baixa' usa Lambert sem normal map (mais leve); 'media'/'alta' usam PBR (Standard) com normal map
// luz dos postes à noite (rua e calçada da cidade): alaranjada como lâmpada de sódio
export const STREET_LIGHT = 'vec3(0.012, 0.0068, 0.0030)'; // (era 2,5× mais: a rua parecia areia alaranjada)
export function makeMaterials(quality, uniforms) {
  const T = getTextures(), pbr = quality !== 'baixa';
  const M = (o) => {
    const { normalMap, normalScale, roughness, metalness, ...rest } = o;
    if (!pbr) return new THREE.MeshLambertMaterial(rest);
    const o2 = { ...rest, roughness: roughness ?? 0.85, metalness: metalness ?? 0 };
    if (normalMap) { o2.normalMap = normalMap; o2.normalScale = new THREE.Vector2(normalScale || 1, normalScale || 1); }
    return new THREE.MeshStandardMaterial(o2);
  };
  const wall = M({ vertexColors: true, side: THREE.DoubleSide, map: T.plaster, normalMap: T.plasterN, normalScale: 0.6, roughness: 0.9 });
  wall.onBeforeCompile = (sh) => {
    sh.uniforms.uNightW = uniforms.night;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 wuv; varying vec2 vWuv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWuv = wuv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vWuv; uniform float uNightW; float wLit = 0.0; float wGlass = 0.0; float wGF = 0.0;')
      .replace('#include <color_fragment>', `#include <color_fragment>
  if (vWuv.y < -1000.0) {
    // fachada de vidro: painéis claros com montantes e uma faixa por andar (sem janelas escuras)
    float gy = -vWuv.y - 2000.0;
    vec2 gc = vec2(vWuv.x / 1.5, gy / 3.4);
    vec2 gf = fract(gc);
    float fw = max(fwidth(vWuv.x) / 1.5, fwidth(gy) / 3.4);
    float near = 1.0 - smoothstep(0.4, 1.0, fw);
    float pane = step(0.07, gf.x)*step(gf.x, 0.93)*step(0.2, gf.y);
    float wh = fract(sin(dot(floor(gc), vec2(12.9898, 78.233)))*43758.5453);
    diffuseColor.rgb *= mix(0.94, mix(1.06, 0.84 + 0.1*wh, pane), near);
    diffuseColor.rgb *= 0.92 + 0.1 * smoothstep(0.0, 60.0, gy); // reflexo do céu mais claro no alto
    wGlass = pane * near * 0.6;
    wGF = mix(1.0, pane, near);
    wLit = mix(0.07, pane*step(0.7, wh)*(0.4 + wh), near);
  } else if (vWuv.y > -0.5) {
    vec2 wc = vec2(vWuv.x / 2.9, vWuv.y / 3.0);
    vec2 wf = fract(wc), wid = floor(wc);
    float win = step(0.24, wf.x)*step(wf.x, 0.76)*step(0.36, wf.y)*step(wf.y, 0.8);
    float frame = step(0.2, wf.x)*step(wf.x, 0.8)*step(0.31, wf.y)*step(wf.y, 0.84) - win; // moldura e peitoril
    float wh = fract(sin(dot(wid, vec2(12.9898, 78.233)))*43758.5453);
    float fw = max(fwidth(vWuv.x) / 2.9, fwidth(vWuv.y) / 3.0);
    float near = 1.0 - smoothstep(0.4, 1.0, fw);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.76, 0.72), frame * near * 0.85);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.07, 0.09), mix(0.14, win*(0.5 + 0.3*wh), near));
    diffuseColor.rgb *= 1.0 - 0.3 * (1.0 - smoothstep(0.35, 0.5, vWuv.y)) * near; // rodapé mais escuro
    wGlass = win * near;
    wLit = mix(0.09, win*step(0.6, wh)*(0.5 + wh), near);
  }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += wLit * uNightW * vec3(1.0, 0.62, 0.28) * 0.14;\n#if NUM_HEMI_LIGHTS > 0\ntotalEmissiveRadiance += wGF * diffuseColor.rgb * hemisphereLights[0].skyColor * (0.6 / PI); // vidro reflete o céu (não fica azul-marinho na sombra)\n#endif');
    if (pbr) sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.12, wGlass);');
  };
  const roof = M({ vertexColors: true, side: THREE.DoubleSide, map: T.roof, normalMap: T.roofN, normalScale: 1.0, roughness: 0.8 });
  const road = M({ vertexColors: true, map: T.asphalt, normalMap: T.asphaltN, normalScale: 0.5, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide });
  road.onBeforeCompile = (sh) => {
    sh.uniforms.uNightW = uniforms.night;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 ruv; varying vec4 vRuv; varying float vRoadHalf;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRuv = ruv; vRoadHalf = abs(ruv.x);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vRuv; varying float vRoadHalf; uniform float uNightW;\n#define STREET_LIGHT ' + STREET_LIGHT)
      // Etapa 4 — rua da cidade à noite: luz dos postes (alaranjada), mais forte perto da calçada
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vRuv.w * uNightW * STREET_LIGHT * (0.8 + 0.2 * abs(vRuv.x)/max(vRoadHalf,.001));')
      .replace('#include <color_fragment>', `#include <color_fragment>
  {
    float across = vRuv.x/max(vRoadHalf,.001);
    float fu = fwidth(across), au = abs(across), far = 1.0 - smoothstep(0.25, 0.7, fu * 6.0);
    if (vRuv.z > 0.5) {
      float mk = (1.0 - smoothstep(0.035, 0.035 + fu, au)) * step(0.45, fract(vRuv.y / 9.0));
      if (vRuv.z > 2.5) {
        float lane=(across+1.)*vRuv.z*.5;
        float line=floor(lane+.5);
        mk=(line>0. && line<vRuv.z ? 1.-smoothstep(.018,.018+fu*vRuv.z*.5,abs(lane-line)) : 0.)*step(.45,fract(vRuv.y/9.));
      } else if (vRuv.z > 1.5) mk = max(mk, smoothstep(0.8 - fu, 0.8, au) * (1.0 - smoothstep(0.88, 0.88 + fu, au)));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.62, 0.58), mk * far);
    }
    // sarjeta escurecida na borda e boca de lobo a cada 30 m
    diffuseColor.rgb *= 1.0 - 0.25 * smoothstep(0.86, 1.0, au) * far;
    float grate = step(0.9, au) * step(fract(vRuv.y / 30.0), 0.035);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012), grate * far);
  }`);
  };
  const walk = M({ vertexColors: true, map: T.slab, normalMap: T.slabN, normalScale: 0.7, roughness: 0.95, side: THREE.DoubleSide });
  walk.onBeforeCompile = (sh) => { // calçada (só existe na cidade): à noite, iluminada pelos postes
    sh.uniforms.uNightW = uniforms.night;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNightW;\n#define STREET_LIGHT ' + STREET_LIGHT)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uNightW * STREET_LIGHT * 0.6;');
  };
  const prop = M({ vertexColors: true, roughness: 0.55, metalness: 0.35 });
  const rock = M({ vertexColors: true, map: T.rock, normalMap: T.rockN, normalScale: 1.2, roughness: 0.95 });
  const bulb = new THREE.MeshBasicMaterial({ color: 0xffffff });
  return { wall, roof, road, walk, prop, rock, bulb };
}
