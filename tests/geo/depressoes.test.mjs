// Terra seca abaixo do nível do mar (DEPRESSOES). Fora das caixas o relevo negativo vira mar; dentro é chão.
// As minas a céu aberto entraram na revisão geral do Mapterhorn: o fundo da cava (Hambach a -321 m) aparecia como lago.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pisoDepressao } from '../../src/terrain.js';

test('depressões naturais continuam com o piso de antes', () => {
  assert.equal(pisoDepressao(31.5, 35.5), -440); // Mar Morto
  assert.equal(pisoDepressao(36.25, -116.8), -90); // Vale da Morte
  assert.equal(pisoDepressao(52.0, 4.6), -9); // Zuidplaspolder
});

test('minas a céu aberto abaixo do nível do mar são chão seco, com piso abaixo do fundo medido', () => {
  const minas = [
    ['Hambach', 50.905, 6.52, -321], ['Inden (caixa de Hambach)', 50.86, 6.39, -321], ['Garzweiler', 51.07, 6.47, -104],
    ['Bełchatów', 51.242, 19.25, -74], ['Fushun', 41.842, 123.89, -328], ['Neyveli', 11.54, 79.49, -94],
    ['Mir', 62.529, 113.993, -112], ['Palabora', -23.992, 31.128, -257], ['Batu Hijau', -8.965, 116.87, -121],
    ['Aitik', 67.078, 20.947, -125],
  ];
  for (const [n, lat, lon, fundo] of minas) {
    const f = pisoDepressao(lat, lon);
    assert.ok(f !== null, n + ' fora das caixas');
    assert.ok(f < fundo && f > fundo - 30, n + ': piso ' + f + ' longe do fundo ' + fundo);
  }
});

test('mar e lugares comuns ficam fora das caixas', () => {
  for (const [lat, lon] of [[51.3, 3.6], [-22.97, -43.18], [11.75, 79.8], [-8.9, 116.75], [50.94, 6.96], [41.8, 123.43]])
    assert.equal(pisoDepressao(lat, lon), null, lat + ',' + lon);
});
