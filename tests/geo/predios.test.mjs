// Prédios do Overture com partes (has_parts): o corpo do prédio não pode sumir quando as partes ficam só no alto
// (Pentágono: as únicas partes são as cumeeiras de 23–25 m e o prédio virava lajes finas voando).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { partFloors, chunkReach, boxDist, World } from '../../src/world.js';
import { toPolygons } from '../../src/mvt.js';
import { GBA, GBAIndex, gbaFile, gbaPiso, gbaQuer, GBA_REGRA } from '../../src/gba.js';
import { fetchBytes, netFail } from '../../src/net.js';
import { tileMinX, tileMaxY, tileSize, mxToLon, myToLat } from '../../src/geo.js';
import * as THREE from 'three';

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

// ---------------- alturas do GlobalBuildingAtlas (src/gba.js) ----------------
test('GBA: arquivo de 5° do ponto, regra híbrida (≥12 m → ×1,4) e quem pode receber a altura', () => {
  assert.equal(gbaFile(-48.634, -26.992), 'w050_s25_w045_s30.parquet'); // Balneário Camboriú
  assert.equal(gbaFile(-34.9, -8.12), 'w035_s05_w030_s10.parquet'); // Boa Viagem
  assert.equal(gbaFile(-0.1, 51.5), 'w005_n55_e000_n50.parquet'); // Londres: meridiano zero
  assert.equal(gbaFile(0.5, 0.5), 'e000_n05_e005_n00.parquet'); // equador
  assert.equal(gbaFile(139.7, 35.6), 'e135_n40_e140_n35.parquet'); // Tóquio
  assert.deepEqual(GBA_REGRA, { min: 12, fator: 1.4 }); // validado em tests/geo/auditoria/predios/PREDIOS.md
  assert.equal(gbaPiso(11.9), 0); assert.equal(gbaPiso(-1), 0);
  assert.ok(Math.abs(gbaPiso(12) - 16.8) < 1e-9); assert.ok(Math.abs(gbaPiso(30) - 42) < 1e-9);
  const r = { h: 0, minH: 0, area: 300, stone: null };
  assert.ok(gbaQuer(r));
  assert.ok(!gbaQuer({ ...r, h: 25 })); // o mapa mede: fica a do mapa
  assert.ok(!gbaQuer({ ...r, area: 90 })); // casinha: fica o chute
  assert.ok(!gbaQuer({ ...r, minH: 10 })); // parte de prédio no alto
  assert.ok(!gbaQuer({ ...r, stone: { mode: 'pedra' } })); // ruína/túmulo de sítio arqueológico
});

test('GBA: índice acha a menor caixa que contém o centro do prédio (torre dentro da quadra)', () => {
  const I = new GBAIndex(-48.64, -27.0, -48.62, -26.98);
  I.add(-48.6300, -26.9900, -48.6290, -26.9890, 6); // quadra
  I.add(-48.6298, -26.9898, -48.6294, -26.9894, 30); // torre dentro dela
  I.add(-48.6500, -26.9950, -48.6395, -26.9945, 20); // passa da borda da área: entra mesmo assim
  I.add(-48.70, -26.99, -48.69, -26.98, 99); // fora da área: não entra
  assert.equal(I.n, 3);
  assert.equal(I.match(-48.6296, -26.9896), 30);
  assert.equal(I.match(-48.6291, -26.9891), 6);
  assert.equal(I.match(-48.6398, -26.9947), 20);
  assert.equal(I.match(-48.625, -26.985), -1);
  assert.equal(I.match(-48.695, -26.985), -1);
});

// servidor de mentira: serve pedaços (HTTP Range) do Parquet de teste no formato do GBA (gba-fixture.py)
const FIX = readFileSync(new URL('./auditoria/predios/gba-fixture.parquet', import.meta.url));
const servidor = (pedidos) => async (url, ms, range) => {
  pedidos.push([url, range]);
  if (!url.endsWith('w050_s25_w045_s30.parquet')) throw netFail('HTTP 404', true);
  const m = /^bytes=(?:(\d+)-(\d+)|-(\d+))$/.exec(range); assert.ok(m, 'sempre por pedaço: ' + range);
  const a = m[3] ? Math.max(0, FIX.length - +m[3]) : +m[1], b = m[3] ? FIX.length : +m[2] + 1;
  return { bytes: new Uint8Array(FIX.subarray(a, b)), type: '', range: `bytes ${a}-${b - 1}/${FIX.length}` };
};

test('GBA: lê por pedaços só os grupos que cruzam a célula, guarda o que leu, e arquivo que não existe não trava', async () => {
  const pedidos = [], G = new GBA({ get: servidor(pedidos), tail: 1500 });
  const idx = await G.caixa(-48.6310, -26.9910, -48.6230, -26.9830);
  assert.equal(idx.grupos, 2); // o grupo longe (-48,50; -26,90) não é lido
  assert.equal(idx.n, 8);
  assert.equal(idx.match(-48.62985, -26.98985), 30); // torre (dentro da quadra de 6 m)
  assert.equal(idx.match(-48.62925, -26.98925), 6);
  assert.equal(idx.match(-48.62385, -26.98385), 80);
  assert.ok(G.bytes < FIX.length, `baixou ${G.bytes} de ${FIX.length} bytes`);
  const n0 = pedidos.length, b0 = G.bytes;
  const idx2 = await G.caixa(-48.6310, -26.9910, -48.6230, -26.9830); // de novo (célula vizinha usa os mesmos grupos)
  assert.equal(pedidos.length, n0); assert.equal(G.bytes, b0); assert.equal(idx2.match(-48.62985, -26.98985), 30);
  // no mar (arquivo não existe): índice vazio, e não pede de novo
  const mar = await G.caixa(-30.10, -20.10, -30.09, -20.09);
  assert.equal(mar.n, 0); const n1 = pedidos.length; await G.caixa(-30.10, -20.10, -30.09, -20.09); assert.equal(pedidos.length, n1);
  // célula com grupos demais (dados demais para o celular): desiste, sem baixar grupo nenhum
  const p2 = [], G2 = new GBA({ get: servidor(p2), maxGroupsCell: 1 });
  assert.equal(await G2.caixa(-48.6310, -26.9910, -48.6230, -26.9830), null);
  assert.equal(p2.length, 1); // só o rodapé
});

test('GBA: rede caiu → erro (tenta de novo depois); servidor sem Range (mandaria 1 GB) é recusado', async () => {
  let falha = true;
  const G = new GBA({ get: async (...a) => { if (falha) throw netFail('rede', false); return servidor([])(...a); }, tail: 1500 });
  await assert.rejects(G.caixa(-48.6310, -26.9910, -48.6230, -26.9830));
  falha = false;
  assert.equal((await G.caixa(-48.6310, -26.9910, -48.6230, -26.9830)).match(-48.62985, -26.98985), 30);
  const f0 = globalThis.fetch;
  try {
    let abortado = false;
    globalThis.fetch = async (u, o) => { o.signal.addEventListener('abort', () => { abortado = true; }); assert.equal(o.headers.Range, 'bytes=-1048576'); return new Response('x'.repeat(100), { status: 200 }); };
    await assert.rejects(fetchBytes('https://exemplo/a.parquet', 1000, 'bytes=-1048576'), (e) => e.permanent === true);
    assert.ok(abortado);
    globalThis.fetch = async () => new Response('abc', { status: 206, headers: { 'content-range': 'bytes 7-9/10' } });
    const r = await fetchBytes('https://exemplo/a.parquet', 1000, 'bytes=-3');
    assert.equal(r.range, 'bytes 7-9/10'); assert.equal(r.bytes.length, 3);
  } finally { globalThis.fetch = f0; }
});

// mundo mínimo para montar um quarteirão no Node (relevo plano a 10 m)
function mundo() {
  const W = Object.create(World.prototype);
  Object.assign(W, { frame: { mercToLocalX: (x) => x, mercToLocalZ: (y) => -y, k: 1 }, terrain: { heightAt: () => ({ ok: true, z: 14, h: 10 }), needElev() {} },
    group: new THREE.Group(), shadows: false, snowRoof: false, physics: null, roadDist: () => 99, gbaBusy: false, gbaStats: { celulas: 0, predios: 0 }, cells: new Map(), quality: 'media' });
  W.mats = new Proxy({}, { get: () => new THREE.MeshBasicMaterial() });
  return W;
}

test('GBA no jogo: prédio sem altura no mapa sobe para máx(1,4 × GBA, chute); o quarteirão já montado é refeito no lugar', async () => {
  const W = mundo(), tx = 6018, ty = 9426; // célula z14 de Balneário Camboriú
  const c = { z: 14, x: tx, y: ty, key: `14/${tx}/${ty}`, amx: tileMinX(14, tx), amy: tileMaxY(14, ty), k: 1, meshes: [], state: 'built' };
  const sq = (x, z, s) => [[x, z], [x + s, z], [x + s, z + s], [x, z + s]];
  const rec = (x, z, s, extra) => ({ rings: [sq(x, z, s)], area: s * s, h: 0, minH: 0, cx: x + s / 2, cz: z + s / 2, fc: null, rc: null, stone: null, det: false, ...extra });
  const torre = rec(100, 100, 20), baixo = rec(200, 100, 20), medido = rec(300, 100, 20, { h: 25 }), casinha = rec(400, 100, 8);
  const ll = (r) => [mxToLon(c.amx + r.cx / c.k), myToLat(c.amy - r.cz / c.k)];
  c.chunks = [{ recs: [torre, baixo, medido, casinha], cx: 300, cz: 300 }];
  for (let i = 0; i < 9; i++) c.chunks[0].recs.push(rec(100 + i * 30, 500, 12)); // prédios grandes o bastante: a célula vale a leitura
  W.cells.set(c.key, c);
  W.buildChunk(c, c.chunks[0], false);
  const topo = (r) => c.chunks[0].fp[c.chunks[0].recs.indexOf(r)].y1;
  const antes = [torre, baixo, medido, casinha].map(topo);
  assert.ok(antes[0] < 10 + 11.1, 'sem GBA: chute pela área (até 11 m)');
  let area = null;
  W.gba = { caixa: async (lon0, lat0, lon1, lat1) => {
    area = [lon0, lat0, lon1, lat1]; const I = new GBAIndex(lon0, lat0, lon1, lat1), d = 1e-5;
    for (const [r, h] of [[torre, 30], [baixo, 9], [medido, 50], [casinha, 40]]) { const [lo, la] = ll(r); I.add(lo - d, la - d, lo + d, la + d, h); }
    return I; } };
  W.gbaStep([[tx, ty, 0]]);
  assert.ok(W.gbaBusy); await new Promise((r) => setTimeout(r, 0)); await new Promise((r) => setTimeout(r, 0));
  assert.ok(!W.gbaBusy); assert.equal(c.gba, 'ok');
  // a área pedida é a da célula
  assert.ok(Math.abs(area[0] - mxToLon(c.amx)) < 1e-9 && Math.abs(area[2] - mxToLon(c.amx + tileSize(14))) < 1e-9);
  assert.ok(Math.abs(area[3] - myToLat(c.amy)) < 1e-9 && Math.abs(area[1] - myToLat(c.amy - tileSize(14))) < 1e-9);
  assert.ok(Math.abs(torre.hg - 42) < 1e-9); assert.equal(baixo.hg, undefined); assert.equal(medido.hg, undefined); assert.equal(casinha.hg, undefined);
  assert.equal(W.gbaStats.predios, 1);
  assert.equal(c.chunks[0].redo, true);
  // updateChunks escolhe o quarteirão marcado e troca a malha no mesmo quadro
  const mesh0 = c.chunks[0].mesh; assert.ok(mesh0);
  W.bDist = 900; W.pDist = 300; W.trees = null; W.tick = 0;
  W.updateChunks({ x: c.amx + 300, z: -c.amy + 300 });
  assert.notEqual(c.chunks[0].mesh, mesh0); assert.equal(c.chunks[0].redo, false);
  const depois = [torre, baixo, medido, casinha].map(topo);
  assert.ok(Math.abs(depois[0] - (10 + 42)) < 1e-6, 'torre: 1,4 × 30 m');
  assert.deepEqual(depois.slice(1), antes.slice(1), 'baixo no GBA, medido pelo mapa e casinha: iguais');
  // não lê de novo a mesma célula; qualidade baixa não lê nada
  W.gbaStep([[tx, ty, 0]]); assert.ok(!W.gbaBusy);
  const c2 = { ...c, key: `14/${tx + 1}/${ty}`, x: tx + 1, gba: undefined }; W.cells.set(c2.key, c2); W.quality = 'baixa';
  W.gbaStep([[tx + 1, ty, 0]]); assert.ok(!W.gbaBusy); assert.equal(c2.gba, undefined);
});

test('GBA no jogo: célula sem prédio grande sem altura não baixa nada; rede caiu → tenta de novo depois', async () => {
  const W = mundo(); let chamadas = 0;
  W.gba = { caixa: async () => { chamadas++; throw netFail('rede', false); } };
  const sq = (x, z, s) => [[x, z], [x + s, z], [x + s, z + s], [x, z + s]];
  const mk = (n, extra) => Array.from({ length: n }, (_, i) => ({ rings: [sq(i * 30, 0, 12)], area: 144, h: 0, minH: 0, cx: i * 30 + 6, cz: 6, stone: null, ...extra }));
  const a = { key: '14/1/1', amx: tileMinX(14, 1), amy: tileMaxY(14, 1), k: 1, state: 'built', chunks: [{ recs: mk(20, { h: 30 }) }] }; // o mapa mede tudo
  W.cells.set(a.key, a); W.gbaStep([[1, 1, 0]]); assert.equal(a.gba, 'nada'); assert.equal(chamadas, 0);
  const b = { key: '14/2/1', amx: tileMinX(14, 2), amy: tileMaxY(14, 2), k: 1, state: 'built', chunks: [{ recs: mk(20) }] };
  W.cells.set(b.key, b); W.gbaStep([[1, 1, 0], [2, 1, 0]]); assert.equal(chamadas, 1);
  await new Promise((r) => setTimeout(r, 0)); await new Promise((r) => setTimeout(r, 0));
  assert.ok(!W.gbaBusy); assert.ok(!b.gba); assert.ok(b.gbaRetry > performance.now());
  W.gbaStep([[2, 1, 0]]); assert.equal(chamadas, 1, 'espera antes de tentar de novo');
  b.gbaRetry = 0; W.gbaStep([[2, 1, 0]]); assert.equal(chamadas, 2);
});

test('GBA nas 12 cidades (auditoria com o código do jogo): erro dos prédios altos cai, casas quase iguais, dados por célula limitados', () => {
  const A = JSON.parse(readFileSync(new URL('./auditoria/predios/gba-cidades.json', import.meta.url)));
  assert.deepEqual(A.regra, GBA_REGRA);
  assert.equal(Object.keys(A.cidades).length, 12);
  const M = A.media;
  assert.ok(M.altos12.hibrido <= M.altos12.chute * 0.7, `altos: ${M.altos12.chute} → ${M.altos12.hibrido} m`);
  assert.ok(M.altos30.hibrido < M.altos30.chute - 8);
  assert.ok(M.todos.hibrido < M.todos.chute - 2);
  assert.ok(M.baixos.hibrido - M.baixos.chute <= 0.5, `casas: ${M.baixos.chute} → ${M.baixos.hibrido} m`);
  for (const [nome, c] of Object.entries(A.cidades)) {
    const [ch, hb] = c.erro.altos12; if (ch != null) assert.ok(hb <= ch + 1, `${nome}: altos ${ch} → ${hb}`);
    assert.ok(c.MB <= 4.5 && c.grupos <= 8, `${nome}: ${c.MB} MB, ${c.grupos} grupos (primeira célula, com o rodapé)`);
  }
  // onde o mapa não mede (Boa Viagem, Balneário, BH, Buenos Aires): centenas de prédios sobem; em Parobé quase nada
  for (const k of ['recife-boa-viagem', 'balneario-camboriu', 'bh-savassi', 'buenos-aires-centro']) assert.ok(A.cidades[k].sobem > 300, k);
  assert.ok(A.cidades.parobe.sobem < 10);
});
