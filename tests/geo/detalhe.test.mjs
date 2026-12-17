// Detalhe fino do relevo (lidar do Mapterhorn, tile z13 de 512 px) por cima da base do jogo (256 px).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { Terrain } from '../../src/terrain.js';
import { Frame, tileMinX, tileMaxY, tileSize } from '../../src/geo.js';
import { fineResidual, fineAt, fineBlend, fineWeight, fineSide, peakControl, PEAK_MIN } from '../../src/relief.js';

// base suave (rampa) e fino = base + uma crista estreita que a base não tem
const raw = Float32Array.from({ length: 65536 }, (_, k) => 1000 + (k & 255) * 2 + (k >> 8));
const bil = (d, n, x, y) => {
  x = Math.min(Math.max(x, 0), n - 1); y = Math.min(Math.max(y, 0), n - 1);
  const i = Math.min(Math.floor(x), n - 2), j = Math.min(Math.floor(y), n - 2), tx = x - i, ty = y - j, o = j * n + i;
  return (d[o] * (1 - tx) + d[o + 1] * tx) * (1 - ty) + (d[o + n] * (1 - tx) + d[o + n + 1] * tx) * ty;
};
const ridge = (i, j) => (Math.abs(i - 300) < 2 ? 25 : 0) + (j === 200 ? -12 : 0);
const fine = Float32Array.from({ length: 262144 }, (_, k) => {
  const i = k & 511, j = k >> 9;
  return bil(raw, 256, (i + 0.5) / 2 - 0.5, (j + 0.5) / 2 - 0.5) + ridge(i, j);
});

test('resíduo: base + resíduo devolve o lidar nos pixels finos; onde o fino é a base, zero', () => {
  const R = fineResidual(fine, raw);
  for (const [i, j] of [[300, 50], [301, 400], [10, 200], [100, 100], [511, 511], [0, 0]]) {
    const x = (i + 0.5) / 2 - 0.5, y = (j + 0.5) / 2 - 0.5;
    assert.ok(Math.abs(bil(raw, 256, x, y) + fineAt(R, x, y) - fine[j * 512 + i]) < 0.06, i + ',' + j);
  }
  assert.ok(Math.abs(fineAt(R, 40.25, 70.75)) < 0.06);
});

test('mistura: sem peso fica a base com o cone do pico; com peso inteiro vale o lidar, sem o cone', () => {
  assert.equal(fineBlend(100, 130, 0, 7), 130);
  assert.equal(fineBlend(100, 130, 1, 7), 107);
  assert.equal(fineBlend(100, 100, 0.5, 8), 104);
  const W = new Uint8Array(65536).fill(1); W[10 * 256 + 10] = 0;
  assert.equal(fineWeight(W, 10, 10), 0); assert.equal(fineWeight(W, 12, 12), 1); assert.equal(fineWeight(W, 10.5, 10), 0.5);
});

function setup() {
  const f = new Frame(), t = new Terrain(null, new Scene(), f, {});
  const x = 4300, y = 2900, z = 13, px = tileSize(z) / 256;
  const e = { x, y, z, data: raw.slice(), state: 'ok', src: 'mapterhorn' };
  t.elev.map.set(t.elev.key(z, x, y), e);
  e.fine = { st: 'ok', R: fineResidual(fine, raw), used: 0 };
  const at = (i, j) => { // centro do pixel fino (i, j)
    const mx = tileMinX(z, x) + (i + 0.5) / 512 * tileSize(z), my = tileMaxY(z, y) - (j + 0.5) / 512 * tileSize(z);
    return t.heightAt(f.mercToLocalX(mx), f.mercToLocalZ(my)).h;
  };
  return { t, e, at, px, f, x, y };
}

test('no jogo: a altura do ponto tem o lidar; mar, cidade, ruas e a beira do tile ficam na base', () => {
  const { t, e, at } = setup();
  assert.ok(Math.abs(at(300, 50) - fine[50 * 512 + 300]) < 0.1, 'crista do lidar');
  assert.ok(Math.abs(at(120, 200) - fine[200 * 512 + 120]) < 0.1, 'vala do lidar');
  // pixel mexido pelo jogo (mar, lago, cidade): a crista some ali
  e.oIdx = Int32Array.from([24 * 256 + 149, 24 * 256 + 150, 25 * 256 + 149, 25 * 256 + 150]);
  assert.ok(Math.abs(at(300, 50) - bil(raw, 256, 149.75, 24.75)) < 0.1, 'mexido: base');
  // rua aplainada passando pelo ponto: também a base
  e.oIdx = null;
  t.flats.set('c', { ex: e.x, ey: e.y, ox: 0, oy: 0, span: 128, mask: null, roads: Float32Array.from([149.75, 74.75, 5]), pm: 19 });
  t.flatsVer = 1;
  assert.ok(Math.abs(at(300, 150) - bil(raw, 256, 149.75, 74.75)) < 0.1, 'rua: base');
  assert.ok(Math.abs(at(300, 400) - fine[400 * 512 + 300]) < 0.1, 'longe da rua: lidar');
  // leito de rio em linha: a base
  t.fineHoles('c', e.x, e.y, Float32Array.from([149.75, 99.75, 6]), 19);
  assert.ok(Math.abs(at(300, 200) - bil(raw, 256, 149.75, 99.75)) < 0.1, 'rio: base');
  t.fineHoles('c', e.x, e.y, null, 19);
  assert.ok(Math.abs(at(300, 200) - fine[200 * 512 + 300]) < 0.1, 'rio saiu: lidar');
  // beira do tile: a base (o vizinho tem outro resíduo)
  assert.ok(Math.abs(at(301, 0) - bil(raw, 256, 150.25, -0.25)) < 0.1, 'beira: base');
  // sem o detalhe (outro país, ou saiu da memória): tudo como antes
  e.fine = null;
  assert.ok(Math.abs(at(300, 50) - bil(raw, 256, 149.75, 24.75)) < 0.01);
});

test('malha de perto: mesmos valores do ponto e grade duas vezes mais fina; longe fica igual', () => {
  const { t, e, f, x, y } = setup();
  const Tile = t.roots[0].constructor;
  const near = new Tile(t, 17, x * 16 + 9, y * 16 + 3, null); near.tex = { state: 'fail' };
  near.build(e.data, near.elevTile());
  assert.equal(near.fineOn, true); assert.equal(near.gridStep, 1);
  for (const [u, v] of [[0, 0], [0.5, 0.25], [1, 1], [0.375, 0.875]]) {
    const mx = near.minX + u * near.size, my = near.maxY - v * near.size;
    assert.ok(Math.abs(near.heightUV(u, v) - t.heightAt(f.mercToLocalX(mx), f.mercToLocalZ(my)).h) < 0.05, u + ',' + v);
  }
  const far = new Tile(t, 15, x * 4 + 2, y * 4 + 1, null); far.tex = { state: 'fail' };
  far.build(e.data, far.elevTile());
  assert.equal(far.fineOn, false);
  e.fine = null;
  const plain = new Tile(t, 17, x * 16 + 9, y * 16 + 3, null); plain.tex = { state: 'fail' };
  plain.build(e.data, plain.elevTile());
  assert.equal(plain.fineOn, false); assert.equal(plain.gridStep, 2);
});

test('malha de perto: no leito do rio (sem detalhe) a superfície é a mesma da grade grossa de antes', () => {
  const { t, e, x, y } = setup();
  // base com ondas de um pixel (o que a grade grossa alisava e a fina copiaria, furando a água do rio)
  for (let k = 0; k < 65536; k++) e.data[k] += ((k & 1) ^ ((k >> 8) & 1)) * 3;
  const Tile = t.roots[0].constructor, cx = x * 16 + 9, cy = y * 16 + 3;
  // rio estreito no mapa de mar (2 pixels de largura): a pintura de água no chão não pode virar losangos
  e.sea = new Uint8Array(65536); for (let j = 0; j < 256; j++) { e.sea[j * 256 + 153] = 1; e.sea[j * 256 + 154] = 1; }
  const fine0 = e.fine; e.fine = null;
  const plain = new Tile(t, 17, cx, cy, null); plain.tex = { state: 'fail' };
  plain.build(e.data, plain.elevTile());
  e.fine = fine0;
  t.fineHoles('c', e.x, e.y, Float32Array.from([152, 56, 600]), 19); // rio largo cobrindo o pedaço inteiro
  const near = new Tile(t, 17, cx, cy, null); near.tex = { state: 'fail' };
  near.build(e.data, near.elevTile());
  assert.equal(near.fineOn, true); assert.equal(near.gridStep, 1);
  for (let v = 0; v <= 1; v += 1 / 64) for (let u = 0; u <= 1; u += 1 / 64)
    assert.ok(Math.abs(near.heightUV(u, v) - plain.heightUV(u, v)) < 1e-3, u + ',' + v);
  // pintura de mar/rio por vértice: nos vértices novos, a mesma da grade grossa (mesma diagonal da malha)
  const O = near.mesh.geometry.attributes.aOcn.array, P = plain.mesh.geometry.attributes.aOcn.array, n1 = 33;
  const S = near.mesh.geometry.attributes.aOcn.itemSize; // mar, areia/lago e cidade
  let lit = 0;
  for (let j = 0; j <= 32; j++) for (let i = 0; i <= 32; i++) {
    const I = Math.min(i - (i % 2), 30), J = Math.min(j - (j % 2), 30), tx = (i - I) / 2, ty = (j - J) / 2, a = J * n1 + I;
    const want = tx + ty <= 1 ? P[a * S] * (1 - tx - ty) + P[(a + 2) * S] * tx + P[(a + 2 * n1) * S] * ty
      : P[(a + 2 * n1 + 2) * S] * (tx + ty - 1) + P[(a + 2) * S] * (1 - ty) + P[(a + 2 * n1) * S] * (1 - tx);
    assert.ok(Math.abs(O[(j * n1 + i) * S] - want) < 1e-5, 'pintura ' + i + ',' + j);
    if (O[(j * n1 + i) * S] > 0) lit++;
  }
  assert.ok(lit > 0, 'o rio aparece na pintura');
  // sem o rio, o detalhe volta nos vértices do meio
  t.fineHoles('c', e.x, e.y, null, 19);
  const back = new Tile(t, 17, cx, cy, null); back.tex = { state: 'fail' };
  back.build(e.data, back.elevTile());
  let dif = 0;
  for (let v = 1 / 32; v < 1; v += 1 / 16) for (let u = 1 / 32; u < 1; u += 1 / 16) dif = Math.max(dif, Math.abs(back.heightUV(u, v) - plain.heightUV(u, v)));
  assert.ok(dif > 1, 'detalhe nos vértices do meio: ' + dif);
});

test('pedido do detalhe: só sobre a base do Mapterhorn; sem ele, as ruas não esperam', () => {
  const { t, e } = setup();
  e.fine = null; e.src = 'terrarium';
  assert.equal(t.fineWant(e, 1).st, 'none');
  e.fine = null; e.src = 'mapterhorn+agua';
  assert.equal(t.fineWant(e, 1).st, 'none');
  e.fine = null; e.src = 'mapterhorn';
  assert.equal(t.fineWant(e, 1).st, 'idle'); // na fila (no Node o download falha e vira 'none' ou 'fail')
});

test('pico do OSM: agora a partir de 100 m (Pão de Açúcar, 396 m), com as mesmas travas', () => {
  assert.equal(PEAK_MIN, 100);
  const cone = Float32Array.from({ length: 65536 }, (_, k) => Math.max(0, 324 - 6 * Math.hypot((k & 255) - 128, (k >> 8) - 128)));
  const p = peakControl(cone, 128, 128, 17.6, 324, 396);
  assert.ok(p && p.rise === 72, 'Pão de Açúcar');
  assert.equal(peakControl(cone, 128, 128, 17.6, 324, 324 + 200), null, 'subida grande demais');
  const low = cone.map((v) => v * 0.25);
  assert.equal(peakControl(low, 128, 128, 17.6, 81, 95), null, 'abaixo de 100 m');
  assert.equal(peakControl(new Float32Array(65536).fill(300), 128, 128, 17.6, 300, 380), null, 'sem cume no DEM');
});

// ---- modo 5 m (prévia): resíduo 1024×1024 vindo dos quatro tiles z14 ----
const fine5 = Float32Array.from({ length: 1048576 }, (_, k) => {
  const i = k & 1023, j = k >> 10;
  return bil(raw, 256, (i + 0.5) / 4 - 0.5, (j + 0.5) / 4 - 0.5) + (Math.abs(i - 600) < 2 ? 9 : 0) + (j === 333 ? -4 : 0);
});

test('5 m: resíduo 1024 devolve o lidar em cada pixel fino, com o mesmo alinhamento do de 10 m', () => {
  const R = fineResidual(fine5, raw);
  assert.equal(R.length, 1048576); assert.equal(fineSide(R), 1024); assert.equal(fineSide(fineResidual(fine, raw)), 512);
  for (const [i, j] of [[600, 50], [601, 900], [10, 333], [100, 100], [1023, 1023], [0, 0], [599, 333]]) {
    const x = (i + 0.5) / 4 - 0.5, y = (j + 0.5) / 4 - 0.5;
    assert.ok(Math.abs(bil(raw, 256, x, y) + fineAt(R, x, y) - fine5[j * 1024 + i]) < 0.06, i + ',' + j);
  }
  // um 5 m que é só o 10 m repetido dá o mesmo relevo do 10 m em qualquer ponto
  const rep = Float32Array.from({ length: 1048576 }, (_, k) => fine[((k >> 10) >> 1) * 512 + ((k & 1023) >> 1)]);
  const R10 = fineResidual(fine, raw), R5 = fineResidual(rep, raw);
  for (const [x, y] of [[149.75, 24.75], [150.25, 100.25], [40, 70]]) assert.ok(Math.abs(fineAt(R10, x, y) - fineAt(R5, x, y)) < 0.06, x + ',' + y);
});

test('5 m: a malha z18 fica com um quarto do passo (~5 m); z17 continua na metade; trocar o modo descarta o detalhe', () => {
  const { t, e, f, x, y } = setup();
  e.fine = { st: 'ok', R: fineResidual(fine5, raw), used: 0 };
  t.fineSet.add(e);
  const Tile = t.roots[0].constructor;
  const n18 = new Tile(t, 18, x * 32 + 19, y * 32 + 7, null); n18.tex = { state: 'fail' };
  n18.build(e.data, n18.elevTile());
  assert.equal(n18.fineOn, true); assert.equal(n18.gridStep, 1);
  for (const [u, v] of [[0, 0], [0.5, 0.25], [1, 1], [0.40625, 0.84375]]) {
    const mx = n18.minX + u * n18.size, my = n18.maxY - v * n18.size;
    assert.ok(Math.abs(n18.heightUV(u, v) - t.heightAt(f.mercToLocalX(mx), f.mercToLocalZ(my)).h) < 0.05, u + ',' + v);
  }
  const n17 = new Tile(t, 17, x * 16 + 9, y * 16 + 3, null); n17.tex = { state: 'fail' };
  n17.build(e.data, n17.elevTile());
  assert.equal(n17.gridStep, 1);
  // com o detalhe de 10 m, o z18 fica na metade (como antes)
  e.fine = { st: 'ok', R: fineResidual(fine, raw), used: 0 };
  const m18 = new Tile(t, 18, x * 32 + 19, y * 32 + 7, null); m18.tex = { state: 'fail' };
  m18.build(e.data, m18.elevTile());
  assert.equal(m18.gridStep, 2);
  // padrão 10 m; trocar para 5 m tira o detalhe guardado e marca as malhas para refazer
  assert.equal(t.fineRes, 1);
  t.oceanDirty.clear();
  t.setFineRes(2);
  assert.equal(t.fineRes, 2); assert.equal(e.fine, null); assert.equal(t.fineSet.size, 0);
  assert.ok(t.oceanDirty.has(t.elev.key(e.z, e.x, e.y)));
  t.setFineRes(7); assert.equal(t.fineRes, 1); // valor estranho: volta ao padrão
});

test('resíduo por faixas de linhas (repartido entre quadros) é idêntico ao de uma vez, em 10 m e 5 m', () => {
  for (const F of [fine, fine5]) {
    const n = Math.round(Math.sqrt(F.length)), whole = fineResidual(F, raw), R = new Int16Array(n * n);
    for (let j = 0; j < n; j += 128) fineResidual(F, raw, R, j, j + 128);
    assert.deepEqual(R, whole);
  }
});

test('trocar o modo com a malha já montada: ela pede o detalhe novo uma vez; sem troca, nada muda', () => {
  const { t, e, x, y } = setup();
  const Tile = t.roots[0].constructor;
  const n18 = new Tile(t, 18, x * 32 + 19, y * 32 + 7, null); n18.tex = { state: 'fail' };
  n18.build(e.data, n18.elevTile());
  assert.equal(n18.fineGen, t.fineGen); // nasceu na geração atual: o select não pede nada a mais
  t.setFineRes(2);
  assert.notEqual(n18.fineGen, t.fineGen); assert.equal(e.fine, null);
  t.fineAgain(n18, 1);
  assert.equal(e.fine.st, 'idle'); // na fila do agendador; enquanto não sair da fila, pede de novo no próximo quadro
  e.fine.st = 'loading'; t.fineAgain(n18, 1);
  assert.equal(n18.fineGen, t.fineGen); // começou: não pede mais
  const far = new Tile(t, 15, x * 4 + 2, y * 4 + 1, null); far.fineGen = -1; t.fineAgain(far, 1);
  assert.equal(far.fineGen, t.fineGen); // longe (z < 16): não usa detalhe
});
