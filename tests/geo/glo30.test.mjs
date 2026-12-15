// Relevo do Brasil pelo Copernicus GLO-30 (Mapterhorn): região coberta, recorte do tile de 512 px e reserva Terrarium.
import test from 'node:test';
import assert from 'node:assert/strict';
import { glo30Covers, glo30Quadrant, glo30Load, brazilTouches, PROBE_RGB } from '../../src/glo30.js';

const tileOf = (lat, lon, z) => {
  const n = 2 ** z;
  return [Math.floor((lon + 180) / 360 * n), Math.floor((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n)];
};

test('usa o GLO-30 no Brasil inteiro (regiões comparadas, capitais, divisas e ilhas)', () => {
  const dentro = {
    'Serra do Mar': [-23.892, -46.485], 'Pão de Açúcar': [-22.9486, -43.1566], Corcovado: [-22.9519, -43.2105],
    Itaimbezinho: [-29.146, -50.083], 'Chapada Diamantina': [-12.456, -41.472], Pantanal: [-19.58, -57.01],
    'São Paulo': [-23.5614, -46.6559], 'Porto Alegre': [-30.0311, -51.2288], Parobé: [-29.628, -50.835],
    Manaus: [-3.1, -60.02], 'Boa Vista': [2.82, -60.67], Chuí: [-33.69, -53.46], 'Foz do Iguaçu': [-25.55, -54.58],
    'Oiapoque': [3.84, -51.83], 'Fernando de Noronha': [-3.85, -32.42], Trindade: [-20.51, -29.32],
  };
  for (const [n, [la, lo]] of Object.entries(dentro)) assert.ok(glo30Covers(13, ...tileOf(la, lo, 13)), n);
});

test('fora do Brasil continua a Terrarium (sem ganho comprovado lá)', () => {
  const fora = {
    'Buenos Aires': [-34.6, -58.4], Montevidéu: [-34.9, -56.2], Assunção: [-25.28, -57.63], 'Santa Cruz de la Sierra': [-17.8, -63.18],
    Caiena: [4.92, -52.33], Lima: [-12.05, -77.04], Lisboa: [38.7, -9.1], 'São Francisco': [37.77, -122.42], Bogotá: [4.71, -74.07],
  };
  for (const [n, [la, lo]] of Object.entries(fora)) assert.ok(!glo30Covers(13, ...tileOf(la, lo, 13)), n);
});

test('só nos zooms 10–13 (longe, os tiles grandes misturariam países)', () => {
  for (const z of [5, 8, 9, 14, 15]) assert.ok(!glo30Covers(z, ...tileOf(-22.95, -43.2, z)), 'z' + z);
  for (const z of [10, 11, 12, 13]) assert.ok(glo30Covers(z, ...tileOf(-22.95, -43.2, z)), 'z' + z);
  assert.ok(!brazilTouches(-60, -55, -70, -60), 'Antártida/Drake');
});

test('cada tile z13 pega o seu quarto do tile z12 de 512 px, com a codificação Terrarium', () => {
  const rgba = new Uint8ClampedArray(512 * 512 * 4);
  const enc = (h) => { const v = h + 32768; return [Math.floor(v / 256), Math.floor(v) % 256, Math.round((v % 1) * 256)]; };
  // altura única por pixel: 100 + coluna·0,5 + linha·0,25 (com frações de 1/256 para conferir o azul)
  const H = (i, j) => 100 + i * 0.5 + j * 0.25;
  for (let j = 0; j < 512; j++) for (let i = 0; i < 512; i++) { const [r, g, b] = enc(H(i, j)); const p = (j * 512 + i) * 4; rgba[p] = r; rgba[p + 1] = g; rgba[p + 2] = b; rgba[p + 3] = 255; }
  for (const [qx, qy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const d = glo30Quadrant(rgba, qx, qy, new Float32Array(65536));
    for (const [i, j] of [[0, 0], [255, 0], [0, 255], [255, 255], [17, 200]]) assert.equal(d[j * 256 + i], H(qx * 256 + i, qy * 256 + j), `q${qx}${qy} ${i},${j}`);
  }
  // fundo do mar e altitudes negativas também
  const neg = new Uint8ClampedArray(512 * 512 * 4); const [r, g, b] = enc(-35.5); neg[0] = r; neg[1] = g; neg[2] = b;
  assert.equal(glo30Quadrant(neg, 0, 0, new Float32Array(65536))[0], -35.5);
});

test('sem decodificador de imagem (ou fora do Brasil) devolve false: o jogo segue com a Terrarium', async () => {
  const d = new Float32Array(65536);
  assert.equal(await glo30Load(13, ...tileOf(-22.95, -43.2, 13), d), false); // Node: sem createImageBitmap
  assert.equal(await glo30Load(13, ...tileOf(38.7, -9.1, 13), d), false);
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
