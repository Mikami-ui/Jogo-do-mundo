// Largura dos rios em linha: contorno mapeado mantém a margem; largura registrada (OSM) quando há; senão estimativa
import test from 'node:test';
import assert from 'node:assert/strict';
import { halfWidths, porte, estimate, legacy, parseWidth, EST, toCell } from '../../src/riverWidth.js';

const line = [[[0, 0], [100, 0], [200, 0], [300, 0]]];

test('porte: zoom 6 = grande, zoom 8 = médio, zoom 9 = regional, só de perto = pequeno, sem nome', () => {
  // nomes reais dos tiles de Cavinas (Bolívia): o Biata só aparece no zoom 9; o Manupare no 8; o Beni no 6
  const big = new Set(['Río Beni', 'Río Madre de Dios']), mid = new Set(['Río Beni', 'Río Manupare']), reg = new Set(['Río Beni', 'Río Biata', 'Río Geneshuaya']);
  assert.equal(porte('Río Beni', big, mid, reg), 'grande');
  assert.equal(porte('Río Manupare', big, mid, reg), 'medio');
  assert.equal(porte('Río Biata', big, mid, reg), 'regional');
  assert.equal(porte('Arroio do Meio', big, mid, reg), 'pequeno');
  assert.equal(porte(null, big, mid, reg), 'semNome');
  assert.equal(porte('Río Biata', null, null, null), 'pequeno'); // sem os tiles de porte: estimativa conservadora
});

test('estimativa pelo tipo e porte (e não mais 10 m para quase tudo)', () => {
  assert.equal(estimate({ class: 'river' }, 'grande'), EST.grande);
  assert.equal(estimate({ class: 'river' }, 'medio'), 50);
  assert.equal(estimate({ class: 'river' }, 'regional'), 25);
  assert.equal(estimate({ class: 'river' }, 'pequeno'), 14);
  assert.equal(estimate({ class: 'river' }, 'semNome'), 10);
  assert.equal(estimate({ class: 'canal' }), 12);
  assert.equal(estimate({ class: 'stream' }), 3);
  assert.equal(estimate({ class: 'drain' }), 0);
  assert.ok(EST.grande > EST.medio && EST.medio > EST.regional && EST.regional > EST.pequeno && EST.pequeno > EST.semNome);
});

test('rio da Bolívia (Río Biata, só a linha, aparece no zoom 9): 25 m em vez de 10 m', () => {
  const { hw, src } = halfWidths(line, { class: 'river', name: 'Río Biata' }, { rank: 'regional' });
  assert.deepEqual([...hw[0]], [12.5, 12.5, 12.5, 12.5]);
  assert.deepEqual(src, { contorno: 0, registrada: 0, estimada: 4 });
});

test('contorno mapeado: dentro do polígono a faixa fica como antes (as margens são as do mapa)', () => {
  const inside = (x) => x >= 150; // metade da linha dentro do contorno do rio
  const { hw, src } = halfWidths(line, { class: 'river', name: 'Rhein' }, { rank: 'grande', inside });
  assert.deepEqual([...hw[0]], [40, 40, 5, 5]);
  assert.equal(src.contorno, 2); assert.equal(src.estimada, 2);
  assert.equal(legacy({ class: 'river' }), 10); assert.equal(legacy({ class: 'stream' }), 2.6);
});

test('largura registrada no OSM vale no trecho dela; outro nome ou longe não vale', () => {
  const reg = [{ pts: [[0, 5], [150, 5]], w: 62, name: 'Río Biata' }, { pts: [[200, 0], [300, 0]], w: 90, name: 'Outro' }];
  const { hw, src } = halfWidths(line, { class: 'river', name: 'Río Biata' }, { rank: 'regional', reg });
  assert.deepEqual([...hw[0]], [31, 31, 12.5, 12.5]);
  assert.deepEqual(src, { contorno: 0, registrada: 2, estimada: 2 });
  // a própria linha com a largura (outras fontes de mapa)
  const own = halfWidths(line, { class: 'canal', width: '7,5 m' }, {});
  assert.deepEqual([...own.hw[0]], [3.75, 3.75, 3.75, 3.75]);
});

test('leitura da largura: metros, pés, vírgula; lixo e exagero ficam de fora', () => {
  assert.equal(parseWidth('12'), 12); assert.equal(parseWidth('12,5 m'), 12.5);
  assert.ok(Math.abs(parseWidth("10'") - 3.048) < 1e-9);
  assert.equal(parseWidth('10;20'), null); assert.equal(parseWidth('900'), null); assert.equal(parseWidth(null), null);
});

test('larguras registradas em Mercator viram coordenadas locais da célula; as de longe ficam de fora', () => {
  const ways = [{ w: 30, name: 'A', merc: [[1000, 2000], [1100, 2000]] }, { w: 30, name: 'B', merc: [[90000, 2000], [91000, 2000]] }];
  const out = toCell(ways, 900, 2100, 1, 500);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0].pts, [[100, 100], [200, 100]]);
});

test('rio em linha: o relevo desce numa faixa um pouco mais larga que a água, na altura da água', async () => {
  const { carveStrip } = await import('../../src/waterGeometry.js');
  // pedaço de 0 a 100 m no eixo x, meia-largura 12,5 m (Río Biata, 25 m), água a 130,3 → 130,1 m
  const rib = [[0, 0, 0, 12.5, 100, 0, 0, 12.5, 130.3, 130.1]];
  const t = carveStrip(rib, 38, null);
  assert.equal(t.length, 18); // dois triângulos
  const zs = [t[2], t[5], t[8], t[11], t[14], t[17]];
  assert.ok(Math.abs(Math.max(...zs) - 50.5) < 1e-9 && Math.abs(Math.min(...zs) + 50.5) < 1e-9); // 12,5 + 38 de cada lado
  assert.deepEqual([t[1], t[4], t[7], t[16]], [130.3, 130.3, 130.1, 130.1]);
  // cidade ou rua sem ponte perto: fica de fora (o relevo não muda ali)
  assert.equal(carveStrip(rib, 38, () => true).length, 0);
  // faixa degenerada (largura zero) não gera nada
  assert.equal(carveStrip([[0, 0, 0, 0, 10, 0, 0, 0, 1, 1]], 38, null).length, 0);
});
