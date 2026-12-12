// Armadura feminina: transforma a personagem feminina (corpo de roupa comum, malha única) numa armadura justa.
// - o corpo inteiro vira um traje escuro na cor do traje (como o masculino, a cor vem do ajuste "cor do traje");
// - placas de armadura (peitoral, ombreiras, braçadeiras, cinto, coxas, joelheiras, caneleiras e botas) saem da própria
//   malha: os vértices dessas regiões são empurrados 1 cm para fora no shader, então a placa acompanha o corpo e a pose;
// - a calça boca de sino é afinada na canela e o cabelo e os fones ficam dentro de um capacete com visor e rabo de cavalo.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function armorFemale(mesh, bones, hReal, U) {
  const g = mesh.geometry, sk = mesh.skeleton;
  if (!g || !sk || !g.attributes.skinIndex) return null;
  const pos = g.attributes.position, nor = g.attributes.normal, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = pos.count;
  const idx = (name) => sk.bones.indexOf(bones[name]);
  // posição de cada osso no espaço de "bind" (o mesmo dos vértices depois da bindMatrix)
  const bp = sk.boneInverses.map((m) => V().setFromMatrixPosition(m.clone().invert()));
  const B = (name) => bp[idx(name)] || V();
  const bind = mesh.bindMatrix, bindInv = mesh.bindMatrix.clone().invert(); // (bindMatrixInverse acompanha a malha no mundo: não serve aqui)
  const H = B('HeadTop_End').y - Math.min(B('LeftToeBase').y, B('RightToeBase').y);
  const left = V().subVectors(B('LeftUpLeg'), B('RightUpLeg')).normalize(), up = V(0, 1, 0);
  const fwd = V().crossVectors(left, up).normalize();
  const bs = V().setFromMatrixScale(bind).x || 1; // unidades locais → bind
  // nome do osso dominante de cada vértice
  const names = {}; for (const k of Object.keys(bones)) { const i = idx(k); if (i >= 0) names[i] = k; }
  const plate = new Float32Array(n), glow = new Float32Array(n);
  const p = V(), q = V(), a = V(), b = V(), c = V();
  const seg = (A, Bn) => { a.copy(B(A)); b.copy(B(Bn)); const d = V().subVectors(b, a); const t = c.subVectors(p, a).dot(d) / Math.max(d.lengthSq(), 1e-9); q.copy(a).addScaledVector(d, t); return t; };
  // capacete: elipsoide em volta da cabeça (cabelo, fones e óculos ficam dentro dele)
  const hd = B('Head'), ht = B('HeadTop_End'), hl = hd.distanceTo(ht);
  const hc = V().lerpVectors(hd, ht, 0.42).addScaledVector(fwd, hl * 0.06);
  const hr = V(hl * 0.6, hl * 0.66, hl * 0.64); // meia-largura, meia-altura, meia-profundidade (no espaço de bind)
  const hipY = B('Hips').y, mid = B('Hips').dot(left), sp2 = B('Spine2');
  const side = () => (p.dot(left) > mid ? 'Left' : 'Right');
  let moved = false;
  for (let i = 0; i < n; i++) {
    p.fromBufferAttribute(pos, i).applyMatrix4(bind);
    let bi = si.getX(i), bw = sw.getX(i);
    for (const k of ['Y', 'Z', 'W']) { const w = sw['get' + k](i); if (w > bw) { bw = w; bi = si['get' + k](i); } }
    const nm = (names[bi] || '').replace(/^(Left|Right)/, '');
    let pl = 0, gl = 0;
    if (nm === 'Head' || nm === 'HeadTop_End') {
      // puxa para dentro do capacete o que sai dele (tufos de cabelo, fones)
      c.subVectors(p, hc); const e = Math.hypot(c.dot(left) / hr.x, c.y / hr.y, c.dot(fwd) / hr.z);
      if (e > 0.9) { p.copy(hc).addScaledVector(c, 0.9 / e); moved = true; pos.setXYZ(i, ...q.copy(p).applyMatrix4(bindInv).toArray()); }
    } else if (nm === 'Spine2' || nm === 'Shoulder') pl = 1; // peitoral, costas e ombros
    else if (nm === 'Arm') { const s = side(); const t = seg(s + 'Arm', s + 'ForeArm'); pl = t < 0.38 ? 1 : 0; } // ombreira
    else if (nm === 'ForeArm') { const s = side(); const t = seg(s + 'ForeArm', s + 'Hand'); pl = t > 0.22 ? 1 : 0; if (Math.abs(t - 0.62) < 0.035) gl = 1; } // braçadeira com faixa de luz
    else if (nm === 'Hips' || nm === 'Spine') {
      const y = (p.y - hipY) / H;
      if (y > -0.06 && y < 0.035) pl = 1; // cinto e quadril
      if (Math.abs(y - 0.022) < 0.008 && c.subVectors(p, B('Hips')).dot(fwd) > 0) gl = 1; // luz do cinto (frente)
    } else if (nm === 'UpLeg') { const s = side(); const t = seg(s + 'UpLeg', s + 'Leg'); pl = t > 0.34 && t < 0.93 ? 1 : 0; }
    else if (nm === 'Leg') {
      // lado: a canela (linha joelho–tornozelo) mais próxima — a boca de sino pode passar do meio do corpo
      seg('LeftLeg', 'LeftFoot'); const dl = p.distanceTo(q);
      seg('RightLeg', 'RightFoot'); const s = p.distanceTo(q) < dl ? 'Right' : 'Left';
      const t = seg(s + 'Leg', s + 'Foot');
      pl = 1;
      // canela justa: a calça boca de sino é afinada até o raio de uma caneleira
      const rMax = H * (0.036 - 0.009 * Math.min(Math.max(t, 0), 1)), r = p.distanceTo(q);
      if (t > 0.15 && r > rMax) { c.subVectors(p, q).multiplyScalar(rMax / r); p.copy(q).add(c); moved = true; pos.setXYZ(i, ...c.copy(p).applyMatrix4(bindInv).toArray()); }
      if (Math.abs(t - 0.08) < 0.03 && c.subVectors(p, q).dot(fwd) > 0) gl = 0.7; // joelheira
    } else if (nm === 'Foot' || nm === 'ToeBase' || nm === 'Toe_End') pl = 1; // botas
    // núcleo de energia no peito
    if (nm === 'Spine2') { c.subVectors(p, sp2); if (c.dot(fwd) > 0 && Math.abs(c.dot(left)) < H * 0.012 && Math.abs(c.y - H * 0.03) < H * 0.012) gl = 1; }
    plate[i] = pl; glow[i] = gl;
  }
  if (moved) { pos.needsUpdate = true; g.computeBoundingSphere(); }
  g.setAttribute('aPlate', new THREE.BufferAttribute(plate, 1));
  g.setAttribute('aGlow', new THREE.BufferAttribute(glow, 1));
  const inflate = 0.011 * H / hReal / bs; // 1,1 cm no mundo (H: altura no espaço da malha; hReal: altura do personagem)
  const compile = (sh) => {
    sh.uniforms.uSuit = U.suit; sh.uniforms.uAcc = U.acc; sh.uniforms.uInflate = { value: inflate };
    sh.vertexShader = 'attribute float aPlate; attribute float aGlow; varying float vPlate; varying float vGlow; uniform float uInflate;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normal * aPlate * uInflate; vPlate = aPlate; vGlow = aGlow;');
    sh.fragmentShader = 'uniform vec3 uSuit; uniform vec3 uAcc; varying float vPlate; varying float vGlow;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
  float plF = smoothstep(0.42, 0.8, vPlate);
  { float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
    vec3 suitC = uSuit * (0.11 + lum * 0.12) + vec3(0.006);
    vec3 plateC = uSuit * (1.05 + lum * 0.2) + vec3(0.05);
    float seam = 1.0 - 0.8 * exp(-pow((vPlate - 0.42) / 0.1, 2.0));
    float bevel = exp(-pow((vPlate - 0.7) / 0.09, 2.0)) * 0.35;
    diffuseColor.rgb = (mix(suitC, plateC, plF) + plateC * bevel) * seam; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(0.6, 0.3, plF);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(0.12, 0.5, plF);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(mix(normal, nonPerturbedNormal, 0.85));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += uAcc * vGlow * 1.8;');
  };
  return { compile };
}

// capacete com visor e rabo de cavalo, preso ao osso da cabeça
export function helmetFemale(bones, mats, accMat) {
  const head = bones.Head, top = bones.HeadTop_End;
  head.updateWorldMatrix(true, true);
  const hp = head.getWorldPosition(V()), tp = top.getWorldPosition(V()), hl = hp.distanceTo(tp);
  const g = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({ color: 0x1c3f9e, metalness: 0.5, roughness: 0.3 });
  const visor = new THREE.MeshStandardMaterial({ color: 0xff6a1a, emissive: 0xff6a1a, emissiveIntensity: 0.55, metalness: 0.6, roughness: 0.2 });
  const hair = new THREE.MeshStandardMaterial({ color: 0x1a120e, roughness: 0.55, metalness: 0.05 });
  mats.suit.push(shell); mats.visor.push(visor);
  const rx = hl * 0.62, ry = hl * 0.68, rz = hl * 0.66;
  const sh = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), shell); sh.scale.set(rx, ry, rz); g.add(sh);
  // visor: faixa na frente, na altura dos olhos, um pouco mais estreita no queixo
  const vg = new THREE.SphereGeometry(1.03, 28, 8, Math.PI / 2 - 0.95, 1.9, Math.PI * 0.4, Math.PI * 0.2);
  const vs = new THREE.Mesh(vg, visor); vs.scale.set(rx, ry, rz); g.add(vs);
  // crista fina no alto (dá o desenho do capacete) e o rabo de cavalo saindo atrás
  const crest = new THREE.Mesh(new THREE.BoxGeometry(rx * 0.16, ry * 0.12, rz * 1.6), shell); crest.position.set(0, ry * 0.93, -rz * 0.05); g.add(crest);
  const tie = new THREE.Mesh(new THREE.TorusGeometry(hl * 0.085, hl * 0.03, 8, 16), accMat); tie.position.set(0, ry * 0.62, -rz * 0.88); tie.rotation.x = 0.95; g.add(tie);
  const pt = new THREE.CylinderGeometry(hl * 0.085, hl * 0.035, hl * 1.15, 10, 4); pt.translate(0, -hl * 0.575, 0);
  // curva suave: as fatias de baixo vão para trás
  const pa = pt.attributes.position; for (let i = 0; i < pa.count; i++) { const y = pa.getY(i) / (hl * 1.15); pa.setZ(i, pa.getZ(i) - y * y * hl * 0.35); }
  pt.computeVertexNormals();
  const tail = new THREE.Mesh(pt, hair); tail.position.set(0, ry * 0.62, -rz * 0.9); tail.rotation.x = 0.3; g.add(tail);
  for (const m of g.children) { m.castShadow = true; m.frustumCulled = false; }
  // centro do capacete entre a base e o topo da cabeça, um pouco à frente; de pé no espaço do corpo
  const c = V().lerpVectors(hp, tp, 0.42);
  const upD = V().subVectors(tp, hp).normalize();
  const qd = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), upD);
  const at = new THREE.Matrix4().compose(c.addScaledVector(V(0, 0, 1).applyQuaternion(qd), hl * 0.06), qd, V(1, 1, 1));
  head.matrixWorld.clone().invert().multiply(at).decompose(g.position, g.quaternion, g.scale);
  head.add(g);
  return g;
}
