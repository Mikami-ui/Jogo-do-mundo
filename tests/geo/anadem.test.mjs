// Relevo próprio de prévia (ANADEM misto em São Paulo): só os tiles listados pela página; o jogo de sempre não muda
import test from 'node:test';
import assert from 'node:assert/strict';
import { localTile } from '../../src/mapterhorn.js';

test('sem window.ATLAS_RELEVO (jogo principal): nenhum tile próprio, tudo segue no Mapterhorn', () => {
  assert.equal(localTile(11, 759, 1163), null);
});

test('com a lista da prévia: só os tiles listados mudam de endereço, e a fonte vem com nome', () => {
  globalThis.window = { ATLAS_RELEVO: { base: 'anadem/', nome: 'anadem-misto', tiles: { '11/759/1163': 1234 } } };
  try {
    assert.deepEqual(localTile(11, 759, 1163), { url: 'anadem/11/759/1163.webp', nome: 'anadem-misto' });
    assert.equal(localTile(11, 760, 1163), null); // vizinho fora da lista: Mapterhorn
    assert.equal(localTile(12, 759, 1163), null);
  } finally { delete globalThis.window; }
});
