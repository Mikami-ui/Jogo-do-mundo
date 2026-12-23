// Punho fechado dos personagens: na armadura feminina os dedos da malha giram em volta das próprias juntas (o molde
// tira a malha da mão do lugar dos ossos), o punho fecha por inteiro (não vira garra) e o polegar deita por cima dos
// dedos, sem ficar espetado para fora nem atravessar os dedos enquanto o punho fecha.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Vector3, Quaternion } from 'three';
import { Hero, thumbWrap } from '../../src/hero.js';

const HOVER = { mode: 'fly', hover: true, speed: 0, vy: 0, vf: 0, vr: 0 };
const WALK = { mode: 'walk', speed: 0, vy: 0 };
const bytes = readFileSync(new URL('../../assets/hero-m.glb', import.meta.url));
async function load(t, kind) {
  globalThis.self = globalThis;
  t.after(() => { delete globalThis.self; });
  t.mock.method(GLTFLoader.prototype, 'loadAsync', function (url) {
    if (url !== 'assets/hero-m.glb') throw new Error('Sem rede');
    this.register(() => ({ name: 'SemTexturas', loadTexture: async () => null }));
    return this.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
  });
  const h = new Hero(null, kind);
  await h.cache[kind];
  return h;
}
const run = (h, st, n = 90) => { for (let i = 0; i < n; i++) h.animate(1 / 60, st); h.root.updateMatrixWorld(true); };
// centro dos vértices em que o osso é o de maior peso, em cm do modelo
function centroid(h, bone) {
  const acc = new Vector3(), v = new Vector3(); let n = 0;
  h.C.model.traverse((m) => {
    if (!m.isSkinnedMesh) return;
    const idx = m.skeleton.bones.indexOf(bone); if (idx < 0) return;
    const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight;
    for (let i = 0; i < si.count; i++) {
      let best = -1, w = 0; for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > w) { w = sw.getComponent(i, k); best = si.getComponent(i, k); }
      if (best !== idx) continue;
      m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld); acc.add(v); n++;
    }
  });
  return n ? acc.divideScalar(n * h.C.bones.Hips.getWorldScale(v).x) : null;
}

// quanto o polegar passa dos dedos dobrados na direção para onde a palma olha (referencial da mão no repouso), em cm
const palms = new WeakMap();
function protrusion(h, S) {
  const B = h.C.bones, H = B[S + 'Hand'], n = palms.get(h)[S], inv = H.matrixWorld.clone().invert(), v = new Vector3();
  const thumb = new Set([1, 2, 3].map((i) => B[S + 'HandThumb' + i])), fing = new Set();
  for (const F of ['Index', 'Middle', 'Ring', 'Pinky']) for (const i of [1, 2, 3]) fing.add(B[S + 'Hand' + F + i]);
  let th = -Infinity, fi = -Infinity;
  h.C.model.traverse((m) => {
    if (!m.isSkinnedMesh) return;
    const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight;
    for (let i = 0; i < si.count; i++) {
      let best = -1, w = 0; for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > w) { w = sw.getComponent(i, k); best = si.getComponent(i, k); }
      const b = m.skeleton.bones[best], g = thumb.has(b) ? 1 : fing.has(b) ? 2 : 0; if (!g) continue;
      const d = m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).applyMatrix4(inv).dot(n);
      if (g === 1) th = Math.max(th, d); else fi = Math.max(fi, d);
    }
  });
  return th - fi;
}
function restPalms(h) {
  const B = h.C.bones, out = {}; h.root.updateMatrixWorld(true);
  for (const [S, side] of [['Right', -1], ['Left', 1]]) {
    const wp = (b) => b.getWorldPosition(new Vector3()), H = B[S + 'Hand'];
    const f = wp(B[S + 'HandMiddle1']).sub(wp(H)).normalize(), l = wp(B[S + 'HandIndex1']).sub(wp(B[S + 'HandPinky1'])).normalize();
    out[S] = new Vector3().crossVectors(f, l).multiplyScalar(side).normalize().applyQuaternion(H.getWorldQuaternion(new Quaternion()).invert());
  }
  palms.set(h, out);
}

test('armadura feminina: as falanges da malha não se soltam nas juntas, com a mão aberta, fechando e fechada', async (t) => {
  const h = await load(t, 'f');
  const chains = new Map();
  for (const F of h.C.fingers) if (F.c) {
    const key = F.bone.name.replace(/\d$/, '');
    (chains.get(key) || chains.set(key, []).get(key)).push(F);
  }
  assert.ok(chains.size >= 8, 'dedos das duas mãos com a junta da malha');
  const gaps = () => { h.root.updateMatrixWorld(true); const s = h.C.bones.Hips.getWorldScale(new Vector3()).x, out = [];
    for (const fs of chains.values()) for (let i = 1; i < fs.length; i++)
      out.push(fs[i - 1].c.clone().applyMatrix4(fs[i - 1].bone.matrixWorld).distanceTo(fs[i].c.clone().applyMatrix4(fs[i].bone.matrixWorld)) / s);
    return out; };
  const bind = gaps();
  for (const [st, fist] of [[WALK, null], [HOVER, null], [HOVER, 0.5], [HOVER, 0.8]]) {
    run(h, st, 30);
    if (fist != null) { h.fist = fist; h.fistV = 0; h.animate(1e-6, st); }
    gaps().forEach((g, i) => assert.ok(Math.abs(g - bind[i]) < 0.02, `${st.mode} punho ${fist ?? h.fist.toFixed(2)}: ${g.toFixed(2)} × ${bind[i].toFixed(2)} cm`));
  }
});

for (const kind of ['m', 'f']) test(`punho fechado (${kind}): pontas dos dedos dentro da palma e polegar deitado por cima dos dedos`, async (t) => {
  const h = await load(t, kind), B = h.C.bones;
  restPalms(h);
  for (const S of ['Right', 'Left']) {
    const along = () => ['Index', 'Middle', 'Ring'].map((F) => { // da junta à ponta, ao longo da direção da mão (cm)
      const kn = centroid(h, B[S + 'Hand' + F + '1']), dir = kn.clone().sub(centroid(h, B[S + 'Hand'])).normalize();
      return centroid(h, B[S + 'Hand' + F + '3']).sub(kn).dot(dir);
    });
    run(h, WALK);
    for (const a of along()) assert.ok(a > 1.5, `${S} mão aberta: dedo estendido (${a.toFixed(1)})`);
    run(h, HOVER);
    assert.ok(h.fist > 0.99);
    for (const a of along()) assert.ok(a < -1.5, `${S} punho: ponta do dedo para dentro da junta, não garra (${a.toFixed(1)})`);
    // polegar: antes ficava espetado para baixo (9–10 cm do indicador); agora em cima do indicador e do médio
    // (na mão esquerda a última falange do polegar é presa ao osso 2)
    const t3 = centroid(h, B[S + 'HandThumb3']), th = t3 || centroid(h, B[S + 'HandThumb2']), d = th.distanceTo(centroid(h, B[S + 'HandIndex2']));
    assert.ok(d > 1.5 && d < (t3 ? 5.5 : 7.5), `${S} polegar a ${d.toFixed(1)} cm do meio do indicador`);
    // e não sai à frente dos dedos dobrados mais que a própria grossura (antes saía uns 8 cm)
    const out = protrusion(h, S);
    assert.ok(out < 3, `${S} polegar sai ${out.toFixed(1)} cm à frente dos dedos`);
  }
});

test('o polegar não atravessa os dedos enquanto o punho fecha (segue para fora e só no fim deita)', async (t) => {
  const h = await load(t, 'm'), B = h.C.bones;
  assert.equal(thumbWrap(0.6), 0); assert.equal(thumbWrap(1), 1);
  // o que a malha mostra: uma falange sem pele (a última do polegar esquerdo, a do mínimo) vai presa à anterior
  const skin = new Set(); h.C.model.traverse((m) => { if (m.isSkinnedMesh) m.skeleton.bones.forEach((b) => skin.add(b)); });
  h.root.updateMatrixWorld(true);
  const rest = {}; for (const S of ['Right', 'Left']) { const T2 = B[S + 'HandThumb2'], i2 = T2.matrixWorld.clone().invert();
    rest[S] = ['Thumb3', 'Thumb4'].map((n) => B[S + 'Hand' + n].getWorldPosition(new Vector3()).applyMatrix4(i2)); }
  for (const S of ['Right', 'Left']) {
    run(h, HOVER);
    let min = Infinity;
    for (let k = 0; k <= 20; k++) {
      h.fist = k / 20; h.fistV = 0; h.animate(1e-6, HOVER); h.root.updateMatrixWorld(true);
      const inv = B[S + 'Hand'].matrixWorld.clone().invert(), P = (n) => B[S + 'Hand' + n].getWorldPosition(new Vector3()).applyMatrix4(inv);
      const segs = []; for (const F of ['Index', 'Middle', 'Ring', 'Pinky']) for (const i of [1, 2, 3]) if (skin.has(B[S + 'Hand' + F + i]) && B[S + 'Hand' + F + (i + 1)]) segs.push([P(F + i), P(F + (i + 1))]);
      const T2 = B[S + 'HandThumb2'], t2 = P('Thumb2');
      const [t3, t4] = skin.has(B[S + 'HandThumb3']) ? [P('Thumb3'), P('Thumb4')] : rest[S].map((o) => o.clone().applyMatrix4(T2.matrixWorld).applyMatrix4(inv));
      for (let j = 0; j <= 8; j++) {
        const p = j <= 4 ? t2.clone().lerp(t3, j / 4) : t3.clone().lerp(t4, (j - 4) / 4);
        for (const [a, b] of segs) { const ab = b.clone().sub(a), u = Math.min(1, Math.max(0, p.clone().sub(a).dot(ab) / ab.lengthSq())); min = Math.min(min, a.clone().addScaledVector(ab, u).distanceTo(p)); }
      }
    }
    assert.ok(min > 2, `${S}: polegar a ${min.toFixed(2)} cm (centro a centro) dos dedos`);
  }
});
