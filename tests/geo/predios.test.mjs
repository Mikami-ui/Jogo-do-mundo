// Prédios do Overture com partes (has_parts): o corpo do prédio não pode sumir quando as partes ficam só no alto
// (Pentágono: as únicas partes são as cumeeiras de 23–25 m e o prédio virava lajes finas voando).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { partFloors, chunkReach, boxDist } from '../../src/world.js';
import { toPolygons } from '../../src/mvt.js';

// recorte do tile z14 do Overture (release 2026-12-16) em volta do Pentágono: contornos com partes e as partes
const PT = JSON.parse(readFileSync(new URL('./auditoria/imagens/pentagono-overture.json', import.meta.url)));

test('Pentágono: contorno com só cumeeiras no alto entra do chão até 23 m; prédio com parte no chão fica como antes', () => {
  const F = partFloors(PT.building, PT.building_part);
  const pent = PT.building.features.find((f) => f.props.height === 23 && f.props.class === 'government');
  assert.ok(pent, 'contorno do Pentágono no recorte');
  assert.equal(F.get(pent), 23);
  // a lanchonete do pátio tem partes no chão (sem altura): só as partes, como antes
  const outros = PT.building.features.filter((f) => f !== pent);
  assert.ok(outros.length >= 1);
  for (const f of outros) assert.equal(F.has(f), false);
});

const sq = (x0, z0, x1, z1, cw = true) => (cw ? [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]] : [[x0, z0], [x0, z1], [x1, z1], [x1, z0], [x0, z0]]);
const layer = (features) => ({ extent: 4096, features });

test('partFloors: parte no chão, parte no pátio (furo) e parte fora não dão corpo ao contorno', () => {
  // contorno 1000–3000 com pátio 1800–2200
  const outline = { props: { has_parts: true, height: 30 }, geom: [sq(1000, 1000, 3000, 3000), sq(1800, 1800, 2200, 2200, false)] };
  const alto = (x, z, m) => ({ props: { min_height: m, height: m + 2 }, geom: [sq(x, z, x + 100, z + 100)] });
  // só parte alta: corpo até a base mais baixa
  assert.equal(partFloors(layer([outline]), layer([alto(1200, 1200, 20), alto(2500, 2500, 12)])).get(outline), 12);
  // com uma parte no chão: só as partes (o mapa descreve o prédio inteiro)
  assert.equal(partFloors(layer([outline]), layer([alto(1200, 1200, 20), alto(2500, 1200, 0)])).has(outline), false);
  // parte no pátio (furo) não conta; parte fora do contorno também não
  assert.equal(partFloors(layer([outline]), layer([alto(1950, 1950, 0), alto(3500, 3500, 0), alto(1200, 1200, 15)])).get(outline), 15);
  // nenhuma parte dentro (as partes estão na célula vizinha): fica como antes
  assert.equal(partFloors(layer([outline]), layer([alto(3500, 3500, 15)])).has(outline), false);
  // parte subterrânea não conta
  assert.equal(partFloors(layer([outline]), layer([{ props: { is_underground: true, min_height: 0 }, geom: [sq(1200, 1200, 1300, 1300)] }, alto(2500, 2500, 9)])).get(outline), 9);
  // contorno sem has_parts nunca entra aqui
  assert.equal(partFloors(layer([{ props: { height: 10 }, geom: outline.geom }]), layer([alto(1200, 1200, 20)])).size, 0);
});

test('Pentágono pela lista de lugares: o quarteirão do corpo (470 m, maior que o quarteirão) monta a malha pela borda do prédio', () => {
  // tile z14 a 38,87° N: ~1905 m de lado, quarteirões (CG = 5) de ~381 m; a câmera do lugar fica a ~620 m do centro
  const sizeL = 40075016.686 * Math.cos(38.871 * Math.PI / 180) / 2 ** 14, CG = 5, half = sizeL / CG / 2;
  const pent = PT.building.features.find((f) => f.props.height === 23 && f.props.class === 'government');
  const sc = sizeL / PT.building.extent;
  const rings = toPolygons(pent.geom).map((p) => [p.outer.map((q) => [q[0] * sc, q[1] * sc])]);
  let cx = 0, cz = 0; for (const p of rings[0][0]) { cx += p[0]; cz += p[1]; } cx /= rings[0][0].length; cz /= rings[0][0].length;
  const ch = { cx: (Math.floor(cx / sizeL * CG) + 0.5) * sizeL / CG, cz: (Math.floor(cz / sizeL * CG) + 0.5) * sizeL / CG, recs: [{ rings: rings[0] }] };
  const bb = chunkReach(ch, half);
  assert.ok(bb, 'o Pentágono passa da borda do quarteirão');
  assert.ok(bb[2] - bb[0] > 2 * half || bb[3] - bb[1] > 2 * half || bb[0] < ch.cx - half);
  // câmera a 620 m do centro do prédio, rumo 215° (vindo de sudoeste), na origem; célula deslocada para isso
  const az = 215 * Math.PI / 180, camX = cx + 620 * Math.sin(az), camZ = cz - 620 * Math.cos(az);
  const ox = -camX, oz = -camZ; // s = 1 (mesma escala)
  const dQuad = Math.hypot(Math.max(Math.abs(ox + ch.cx) - half, 0), Math.max(Math.abs(oz + ch.cz) - half, 0));
  const dPred = boxDist(bb, ox, oz, 1);
  assert.ok(dPred < 380, `borda do prédio a ${dPred.toFixed(0)} m: dentro do alcance médio (380 m)`);
  assert.ok(dPred <= dQuad);
  // quarteirão de casinhas: nada passa da borda, a conta fica a de antes
  assert.equal(chunkReach({ cx: 100, cz: 100, recs: [{ rings: [[[60, 60], [90, 60], [90, 90]]] }] }, 50), null);
  assert.equal(boxDist([-10, -10, 10, 10], 0, 0, 1), 0);
  assert.equal(boxDist([0, 0, 10, 10], 30, 40, 1), 50);
});
