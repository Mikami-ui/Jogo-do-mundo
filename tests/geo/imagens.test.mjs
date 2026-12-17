// Fotos de satélite: o quadro "sem dados" da Esri em qualquer zoom, a opção Esri + Sentinel-2 e o pedaço de chão sem
// foto em zoom nenhum (tests/geo/auditoria/IMAGENS.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Scene } from 'three';
import { Terrain, IMAGERY, ESRI_BLANK, isBlankTile, loadPhoto, fotoAgua, AGUA_FOTO } from '../../src/terrain.js';
import { Frame } from '../../src/geo.js';

// o quadro de verdade, como a Esri manda (Nuuk, Antártida, mar aberto: igual em todos os zooms)
const BLANK = new Uint8Array(readFileSync(new URL('./auditoria/imagens/esri-sem-dados.jpg', import.meta.url)));

test('quadro "sem dados": reconhecido pelo conteúdo; tile de verdade do mesmo tamanho passa', () => {
  assert.equal(BLANK.length, ESRI_BLANK.size);
  assert.equal(isBlankTile(BLANK, ESRI_BLANK), true);
  const other = BLANK.slice(); other[1200] ^= 1;
  assert.equal(isBlankTile(other, ESRI_BLANK), false);
  assert.equal(isBlankTile(new Uint8Array(700), ESRI_BLANK), false); // tile de água de verdade pode ser pequeno (Lagoa dos Patos)
  assert.equal(isBlankTile(BLANK, null), false);
});

// servidor de mentira: url → bytes (ausente = 404)
function servidor(t, tiles) {
  const pedidos = [];
  const fetch0 = globalThis.fetch, cib0 = globalThis.createImageBitmap;
  globalThis.fetch = async (url) => {
    pedidos.push(url);
    const b = tiles(url);
    if (!b) return new Response(null, { status: 404 });
    return new Response(b, { status: 200, headers: { 'content-type': b === BLANK ? 'image/jpeg' : 'image/png' } });
  };
  globalThis.createImageBitmap = async (blob) => ({ bytes: blob.size });
  t.after(() => { globalThis.fetch = fetch0; globalThis.createImageBitmap = cib0; });
  return pedidos;
}
const FOTO = new Uint8Array(9000).fill(7), VAZIO_S2 = new Uint8Array(116).fill(3), FOTO_S2 = new Uint8Array(8000).fill(9);
const esri = (u) => u.includes('arcgisonline'), s2 = (ano) => (u) => u.includes('s2cloudless-' + ano);

test('Esri: o quadro "sem dados" nos zooms 12–17 é falta de foto (antes virava o chão); foto de verdade carrega', async (t) => {
  servidor(t, (u) => (esri(u) ? (u.includes('/15/') ? BLANK : FOTO) : null));
  await assert.rejects(loadPhoto('esri', 15, 9000, 7000), (e) => e.permanent === true && e.semFoto === true);
  assert.equal((await loadPhoto('esri', 13, 2250, 1750)).bytes, FOTO.length);
});

test('Esri + Sentinel-2: onde a Esri não tem foto, o Sentinel-2 de 2025 no mesmo tile (até o zoom 15)', async (t) => {
  const pedidos = servidor(t, (u) => (esri(u) ? BLANK : s2('2025')(u) ? FOTO_S2 : null));
  assert.equal((await loadPhoto('misto', 15, 9000, 7000)).bytes, FOTO_S2.length);
  assert.ok(pedidos.at(-1).includes('s2cloudless-2025_3857/default/g/15/7000/9000.jpg'), pedidos.at(-1));
  // acima do 15 o Sentinel-2 só ampliaria o 15: falta, e o pedaço desce de zoom até ele
  const n = pedidos.length;
  await assert.rejects(loadPhoto('misto', 17, 36000, 28000), (e) => e.permanent && e.semFoto);
  assert.equal(pedidos.length, n + 1);
});

test('Esri + Sentinel-2: onde nem o Sentinel-2 tem (quadro de uma cor só), falta de foto', async (t) => {
  let s2 = VAZIO_S2;
  servidor(t, (u) => (esri(u) ? BLANK : s2));
  await assert.rejects(loadPhoto('misto', 14, 4500, 3500), (e) => e.permanent === true); // PNG de 116 bytes
  s2 = new Uint8Array(671).fill(5); // JPEG azul liso do oceano no zoom 15
  await assert.rejects(loadPhoto('misto', 15, 9000, 7000), (e) => e.permanent === true);
  s2 = new Uint8Array(979).fill(5); // mar de verdade, com um navio (60 km de Cabo Frio)
  assert.equal((await loadPhoto('misto', 14, 4500, 3500)).bytes, 979);
});

test('Esri + Sentinel-2: onde a Esri tem foto, é ela (o Sentinel-2 nem é pedido)', async (t) => {
  const pedidos = servidor(t, (u) => (esri(u) ? FOTO : FOTO_S2));
  assert.equal((await loadPhoto('misto', 15, 9000, 7000)).bytes, FOTO.length);
  assert.ok(pedidos.every(esri));
});

test('as duas opções de antes ficam como estavam; a mista não muda o globo do menu', () => {
  assert.deepEqual(Object.keys(IMAGERY), ['esri', 's2', 'misto']);
  assert.equal(IMAGERY.s2.url(15, 1, 2), 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/g/15/2/1.jpg');
  assert.equal(IMAGERY.s2.maxZ, 15); assert.equal(IMAGERY.esri.maxZ, 19);
  assert.equal(IMAGERY.misto.globe, 'esri');
  assert.equal(IMAGERY.misto.url(15, 1, 2), IMAGERY.esri.url(15, 1, 2));
  assert.match(IMAGERY.misto.credit, /Esri/); assert.match(IMAGERY.misto.credit, /Sentinel-2 cloudless 2025/);
});

function setup() {
  const f = new Frame(), t = new Terrain(null, new Scene(), f, {});
  const x = 4300, y = 2900, z = 13;
  t.elev.map.set(t.elev.key(z, x, y), { x, y, z, data: new Float32Array(65536).fill(50), state: 'ok', src: 'mapterhorn' });
  const Tile = t.roots[0].constructor;
  const pai = new Tile(t, 16, x * 8 + 4, y * 8 + 1, null);
  const filho = new Tile(t, 17, x * 16 + 9, y * 16 + 3, pai);
  return { t, pai, filho };
}

test('nenhum zoom tem foto: o pedaço usa a foto já carregada de um maior, em vez de ficar sem foto', () => {
  const { pai, filho } = setup();
  pai.tex = { state: 'ok', tex: { isTexture: true, nome: 'z13' }, refs: 1 }; pai.imgZ = 13;
  filho.tex = { state: 'fail', refs: 1 }; filho.imgZ = 13; // já desceu os 4 zooms
  filho.request(1);
  assert.equal(filho.btex, pai.tex); assert.equal(filho.bz, 13);
  assert.ok(filho.mesh, 'montado');
  const u = filho.mesh.material.uniforms;
  assert.equal(u.uHasTex.value, 1); assert.equal(u.uTex.value, pai.tex.tex);
  // z17 dentro do tile z13: 1/16 do lado, na posição (9, 3) do tile do avô
  assert.deepEqual(u.uUvX.value.toArray().map((v) => +v.toFixed(4)), [9 / 16, 3 / 16, 1 / 16, 1 / 16]);
  assert.equal(filho.texWait, false);
});

test('sem foto e o maior ainda sem a dele: monta sem foto e pega a do maior assim que ela chega', () => {
  const { pai, filho } = setup();
  pai.tex = { state: 'loading', refs: 1 }; pai.imgZ = 16;
  filho.tex = { state: 'fail', refs: 1 }; filho.imgZ = 13;
  filho.request(1);
  assert.ok(filho.mesh); assert.equal(filho.btex, null);
  assert.equal(filho.mesh.material.uniforms.uHasTex.value, 0);
  assert.equal(filho.texWait, true, 'continua esperando');
  pai.tex = { state: 'ok', tex: { isTexture: true }, refs: 1 }; pai.imgZ = 15;
  filho.upgradeTex(1);
  const u = filho.mesh.material.uniforms;
  assert.equal(u.uHasTex.value, 1); assert.equal(u.uTex.value, pai.tex.tex); assert.equal(filho.bz, 15);
  assert.equal(filho.texWait, false);
});

test('sem foto própria: troca a emprestada pela de um ancestral mais próximo assim que ele ganha a dele', () => {
  const { t, pai, filho } = setup();
  const Tile = t.roots[0].constructor;
  const avo = new Tile(t, 10, pai.wx >> 6, pai.y >> 6, null); pai.parent = avo;
  avo.tex = { state: 'ok', tex: { isTexture: true, nome: 'z10' }, refs: 1 }; avo.imgZ = 10;
  pai.tex = { state: 'loading', refs: 1 }; pai.imgZ = 16;
  filho.tex = { state: 'fail', refs: 1 }; filho.imgZ = 13;
  filho.request(1);
  assert.equal(filho.btex, avo.tex); assert.equal(filho.bz, 10); assert.equal(avo.tex.refs, 2);
  assert.equal(filho.texWait, true, 'a de zoom 10 é bem pior que a que o pai pode ter');
  filho.upgradeTex(1); assert.equal(filho.btex, avo.tex, 'pai ainda sem foto: fica');
  pai.tex = { state: 'ok', tex: { isTexture: true, nome: 'z13' }, refs: 1 }; pai.imgZ = 13;
  filho.upgradeTex(1);
  const u = filho.mesh.material.uniforms;
  assert.equal(filho.btex, pai.tex); assert.equal(filho.bz, 13); assert.equal(u.uTex.value.nome, 'z13');
  assert.deepEqual(u.uUvX.value.toArray().map((v) => +v.toFixed(4)), [9 / 16, 3 / 16, 1 / 16, 1 / 16]);
  assert.equal(avo.tex.refs, 1, 'devolveu a do avô'); assert.equal(pai.tex.refs, 2);
  assert.equal(filho.texWait, false);
});

// Água pela cor da foto (AGUA_FOTO): a sombra azul-escura dos prédios virava lagoa (Pentágono, Crystal City; na varredura
// do mundo, Tóquio, Osaka, Miami, Fort Lauderdale, Jacarta). Amostras de pixels reais da Esri que a regra antiga
// transformava em água, com a cor média de ~32 m e de ~128 m em volta e 1 se o mapa (OSM) já tem água ali (agua-foto.py).
const AF = JSON.parse(readFileSync(new URL('./auditoria/imagens/agua-foto.json', import.meta.url)));
test('água pela foto: sombra de prédio não vira lagoa; mar e baía azuis continuam água', () => {
  const taxa = (L, f = fotoAgua) => L.amostras.filter(([p, a, a2]) => f(p, a, a2)).length / L.amostras.length;
  let somb = 0, ns = 0;
  for (const [nome, L] of Object.entries(AF.lugares)) {
    if (!L.amostras.length) continue;
    const t = taxa(L);
    if (L.tipo === 'sombra') { assert.ok(t <= 0.15, `${nome}: ${t}`); somb += t; ns++; continue; }
    // água: no geral quase tudo fica; e fora da água do mapa (onde só a foto decide, como na Baía de Manila) tudo
    assert.ok(t >= 0.8, `${nome}: ${t}`);
    const fora = L.amostras.filter((s) => !s[3]);
    if (fora.length >= 10) assert.ok(fora.filter(([p, a, a2]) => fotoAgua(p, a, a2)).length / fora.length >= 0.9, `${nome} fora do mapa`);
  }
  assert.ok(ns >= 11 && somb / ns <= 0.02, `sombra média ${somb / ns}`);
  // os lugares do relato: nada sobra
  for (const n of ['pentagon-city', 'pentagono', 'crystal-city']) assert.ok(taxa(AF.lugares[n]) <= 0.01, n);
  // a média de ~128 m é o que limpa a sombra larga dos arranha-céus; e a água que ela deixa de pegar está toda dentro
  // da água do mapa (beira de ilha e de cais), onde o jogo já pinta água sem olhar a foto
  const so32 = (p, a) => fotoAgua(p, a, [0, 0, 1]);
  const big = ['toquio-shiodome', 'osaka-umeda', 'fort-lauderdale', 'miami-brickell', 'jacarta-sudirman'];
  assert.ok(big.reduce((s, n) => s + taxa(AF.lugares[n], so32), 0) / big.length >= 0.2, 'só com os 32 m a sombra larga passava');
  assert.ok(big.reduce((s, n) => s + taxa(AF.lugares[n]), 0) / big.length <= 0.03);
  for (const L of Object.values(AF.lugares)) if (L.tipo === 'agua') for (const [p, a, a2, m] of L.amostras) if (so32(p, a) && !fotoAgua(p, a, a2)) assert.equal(m, 1);
  // no meio da cidade pelo mapa (prédio a até ~40–60 m, e.urb) a foto não pinta água: o resto de Tóquio (a praça de
  // Shiodome, sombra de ~120 m com a cor da água de Benidorm) some; nenhuma amostra de água está nessa máscara
  const jogo = ([p, a, a2, , c]) => !c && fotoAgua(p, a, a2);
  const tq = AF.lugares['toquio-shiodome'];
  assert.ok(taxa(tq) > 0.05 && tq.amostras.filter(jogo).length === 0, 'Tóquio: a cor sozinha ainda deixava, a cidade tira');
  for (const L of Object.values(AF.lugares)) if (L.tipo === 'agua') assert.ok(L.amostras.every((s) => s[4] === 0));
  for (const L of Object.values(AF.lugares)) if (L.tipo === 'sombra') assert.ok(L.amostras.filter(jogo).length <= 1, JSON.stringify(L.lat));
  // a regra antiga (só o pixel) pegava as sombras: o teste mede a diferença de verdade
  const antiga = ([r, g, b]) => b > r * 2.2 && b > g * 0.85 && 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.22;
  for (const L of Object.values(AF.lugares)) assert.ok(L.amostras.every(([p]) => antiga(p)));
  assert.ok(AF.lugares['crystal-city'].antiga_pct > 20 && AF.lugares['crystal-city'].nova_pct < 1);
  assert.equal(AF.area_m, AGUA_FOTO.areaM);
});

// Varredura do mundo (agua-mundo.py, 91 lugares, só o chão < 12 m fora da água do mapa; regra = cor e fora da cidade pelo
// mapa): o que ainda vira água em cidade, placa solar, estufa, mangue e sombra de morro; e a água fora do mapa que continua
const AM = JSON.parse(readFileSync(new URL('./auditoria/imagens/agua-mundo.json', import.meta.url)));
test('água pela foto no mundo: sombra e superfície escura quase não viram água; regra igual à do jogo', () => {
  const L = Object.values(AM.lugares), g = (t) => L.filter((r) => r.grupo === t);
  assert.ok(L.length >= 90 && g('sombra').length >= 50 && g('escuro').length >= 8 && g('agua').length >= 20);
  assert.deepEqual({ lgBR: AM.regra.lgBR, arBR: AM.regra.arBR, pxBGmax: AM.regra.pxBGmax, cidade: AM.regra.cidade }, { lgBR: AGUA_FOTO.lgBR, arBR: AGUA_FOTO.arBR, pxBGmax: AGUA_FOTO.pxBGmax, cidade: true });
  const media = (R, k) => R.reduce((s, r) => s + r[k], 0) / R.length;
  assert.ok(media(g('sombra'), 'antiga_pct') > 3 && media(g('sombra'), 'nova_pct') < 0.02, 'cidades');
  for (const r of [...g('sombra'), ...g('escuro')]) assert.ok(r.nova_pct < 0.2, JSON.stringify(r));
  assert.ok(AM.lugares['Baía de Manila'].nova_pct > 99, 'água que o mapa não tem continua água');
});
