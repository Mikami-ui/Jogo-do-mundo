// Animações procedurais do personagem: boiar de costas na água e queda/descida para pousar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Hero } from '../../src/hero.js';

// estado mínimo que as poses usam (sem carregar o modelo)
const rig = () => Object.assign(Object.create(Hero.prototype), {
  t: 0, phase: 0, halfK: 0, strokeN: 0, strokeSide: 1, breath: 0, breathSide: 1,
  swimMix: 0, swimRoll: 0, swimSink: 0, swimProne: 1, floatT: 0, floatMix: 0, fallMix: 0, fallProne: 0, fallRoll: 0,
});
const run = (h, fn, s, secs) => { let out; for (let i = 0; i < secs * 60; i++) { h.t += 1 / 60; out = fn.call(h, 1 / 60, s); } return out; };

test('parado na água por alguns segundos, deita de costas e boia na superfície', () => {
  const h = rig();
  run(h, Hero.prototype.swimPose, { speed: 0 }, 1.5);
  assert.ok(h.floatMix < 0.05, 'ainda não boia logo ao parar');
  assert.ok(h.swimProne > 0, 'em pé na água antes de boiar');
  run(h, Hero.prototype.swimPose, { speed: 0 }, 6);
  assert.ok(h.floatMix > 0.95);
  assert.ok(h.swimProne < -0.8, 'de costas (rosto para cima)');
  assert.ok(Math.abs(h.swimSink) < 0.1, 'na superfície, não afundado até os ombros');
  assert.ok(h.breath < 0.01, 'sem virar a cabeça para respirar');
});

test('ao voltar a nadar, sai da boia rápido', () => {
  const h = rig();
  run(h, Hero.prototype.swimPose, { speed: 0 }, 8);
  run(h, Hero.prototype.swimPose, { speed: 2 }, 1.2);
  assert.ok(h.floatMix < 0.05);
  assert.ok(h.swimProne > 0.5, 'deitado de bruços no crawl');
});

test('descendo para pousar: queda livre no alto, em pé e pronto perto do chão', () => {
  const h = rig();
  const hi = run(h, Hero.prototype.fallPose, { vy: -60, agl: 300 }, 3);
  assert.ok(h.fallMix > 0.95 && h.fallProne > 0.8, 'de barriga para baixo no alto');
  assert.ok(hi.LA[0] > 0.6 && hi.RA[0] < -0.6, 'braços abertos');
  const lo = run(h, Hero.prototype.fallPose, { vy: -6, agl: 3 }, 3);
  assert.ok(h.fallMix < 0.05 && h.fallProne < 0.1, 'em pé perto do chão');
  assert.ok(lo.LU[2] > 0.4 && lo.RU[2] > 0.4, 'joelhos à frente para amortecer');
  for (const v of Object.values(lo)) for (const c of v) assert.ok(Number.isFinite(c));
});
