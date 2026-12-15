// Relevo do mundo pelo Mapterhorn (Copernicus GLO-30 e fontes nacionais): zooms cobertos, recorte do tile de 512 px e reserva Terrarium.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mtCovers, mtQuadrant, mtLoad, mtWaterPatch, mtFixWater, MT_URL, MT_MIN_Z, MT_MAX_Z, PROBE_RGB } from '../../src/mapterhorn.js';

const tileOf = (lat, lon, z) => {
  const n = 2 ** z;
  return [Math.floor((lon + 180) / 360 * n), Math.floor((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n)];
};

test('usa o Mapterhorn no mundo inteiro (Brasil, outros países, polos e ilhas)', () => {
  const lugares = {
    Itaimbezinho: [-29.146, -50.083], 'Pão de Açúcar': [-22.9486, -43.1566], 'Fernando de Noronha': [-3.85, -32.42],
    'Buenos Aires': [-34.6, -58.4], Lisboa: [38.7, -9.1], 'São Francisco': [37.77, -122.42], Matterhorn: [45.9763, 7.6586],
    Everest: [27.988, 86.925], Islândia: [64.255, -21.13], Groenlândia: [64.18, -51.72], Antártida: [-64.825, -63.494],
    Sydney: [-33.857, 151.215], Tóquio: [35.69, 139.7], 'Ilha de Páscoa': [-27.12, -109.29], 'Mar Morto': [31.5, 35.5],
    'Kamchatka (antimeridiano)': [56.0, 179.9], 'Svalbard': [78.2, 15.6],
  };
  for (const [n, [la, lo]] of Object.entries(lugares)) for (const z of [1, 5, 9, 10, 13]) assert.ok(mtCovers(z, ...tileOf(la, lo, z)), n + ' z' + z);
});

test('zooms 1–13 (z0 e além do 13 ficam com a Terrarium) e só tiles que existem', () => {
  assert.ok(!mtCovers(0, 0, 0), 'z0');
  for (const z of [14, 15]) assert.ok(!mtCovers(z, ...tileOf(-22.95, -43.2, z)), 'z' + z);
  for (let z = MT_MIN_Z; z <= MT_MAX_Z; z++) assert.ok(mtCovers(z, ...tileOf(-22.95, -43.2, z)), 'z' + z);
  assert.equal(MT_MIN_Z, 1); assert.equal(MT_MAX_Z, 13);
  assert.ok(!mtCovers(5, -1, 3) && !mtCovers(5, 32, 3) && !mtCovers(5, 3, 32), 'fora da grade');
});

test('o tile pedido ao Mapterhorn é o pai de 512 px', () => {
  assert.equal(MT_URL(12, 1521, 2278), 'https://tiles.mapterhorn.com/12/1521/2278.webp');
});

test('cada tile z13 pega o seu quarto do tile z12 de 512 px, com a codificação Terrarium', () => {
  const rgba = new Uint8ClampedArray(512 * 512 * 4);
  const enc = (h) => { const v = h + 32768; return [Math.floor(v / 256), Math.floor(v) % 256, Math.round((v % 1) * 256)]; };
  // altura única por pixel: 100 + coluna·0,5 + linha·0,25 (com frações de 1/256 para conferir o azul)
  const H = (i, j) => 100 + i * 0.5 + j * 0.25;
  for (let j = 0; j < 512; j++) for (let i = 0; i < 512; i++) { const [r, g, b] = enc(H(i, j)); const p = (j * 512 + i) * 4; rgba[p] = r; rgba[p + 1] = g; rgba[p + 2] = b; rgba[p + 3] = 255; }
  for (const [qx, qy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const d = mtQuadrant(rgba, qx, qy, new Float32Array(65536));
    for (const [i, j] of [[0, 0], [255, 0], [0, 255], [255, 255], [17, 200]]) assert.equal(d[j * 256 + i], H(qx * 256 + i, qy * 256 + j), `q${qx}${qy} ${i},${j}`);
  }
  // fundo do mar e altitudes negativas também
  const neg = new Uint8ClampedArray(512 * 512 * 4); const [r, g, b] = enc(-35.5); neg[0] = r; neg[1] = g; neg[2] = b;
  assert.equal(mtQuadrant(neg, 0, 0, new Float32Array(65536))[0], -35.5);
});

test('sem decodificador de imagem (ou fora dos zooms) devolve false: o jogo segue com a Terrarium', async () => {
  const d = new Float32Array(65536);
  assert.equal(await mtLoad(13, ...tileOf(-22.95, -43.2, 13), d), false); // Node: sem createImageBitmap
  assert.equal(await mtLoad(14, ...tileOf(38.7, -9.1, 14), d), false);
  assert.equal(await mtLoad(0, 0, 0, d), false);
  assert.equal(d[0], 0, 'não mexe nas alturas quando não usa');
});

test('imagem de verificação cobre extremos e meios-tons dos três canais', () => {
  assert.equal(PROBE_RGB.length, 48);
  for (let c = 0; c < 3; c++) {
    const ch = PROBE_RGB.filter((_, i) => i % 3 === c);
    assert.ok(ch.includes(0) || ch.some((v) => v < 5), 'baixo ' + c);
    assert.ok(ch.some((v) => v > 240), 'alto ' + c);
    assert.ok(ch.some((v) => v > 120 && v < 136), 'meio ' + c);
  }
});

test('baía de Sydney: só os tiles da baía recebem a água da Terrarium', () => {
  for (const z of [10, 12, 13]) {
    assert.ok(mtWaterPatch(z, ...tileOf(-33.8545, 151.226, z)), 'Fort Denison z' + z);
    assert.ok(mtWaterPatch(z, ...tileOf(-33.8568, 151.2153, z)), 'Ópera z' + z);
  }
  for (const [n, [la, lo]] of Object.entries({ Botany: [-33.99, 151.19], Manly: [-33.6, 151.3], Parramatta: [-33.81, 150.95], Rio: [-22.95, -43.2], Hobart: [-42.89, 147.35] }))
    assert.ok(!mtWaterPatch(13, ...tileOf(la, lo, 13)), n);
});

test('correção da água: abaixa só o miolo da água da Terrarium; terra e margem ficam do Mapterhorn', () => {
  const d = new Float32Array(65536).fill(8), t = new Float32Array(65536).fill(20);
  for (let j = 50; j < 150; j++) for (let i = 50; i < 150; i++) t[j * 256 + i] = j === 100 && i === 100 ? -3 : 0.2; // água
  t[20 * 256 + 20] = -30; // degrau da costa da Terrarium: pixel solto, não é água
  const n = mtFixWater(d, t);
  assert.equal(d[100 * 256 + 100], 0, 'fundo negativo vira 0 (a malha também faz isso)');
  assert.equal(d[90 * 256 + 90], Math.fround(0.2));
  assert.equal(d[50 * 256 + 50], 8, 'margem (2 pixels de folga) fica');
  assert.equal(d[52 * 256 + 52], Math.fround(0.2));
  assert.equal(d[20 * 256 + 20], 8, 'pixel solto fica');
  assert.equal(d[10 * 256 + 10], 8, 'terra fica');
  assert.equal(n, 96 * 96);
  const low = new Float32Array(65536).fill(-1), t2 = new Float32Array(65536).fill(0);
  mtFixWater(low, t2); assert.equal(low[5000], -1, 'nunca sobe');
});
