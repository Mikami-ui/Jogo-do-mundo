// Animações procedurais do personagem: boiar de costas na água, queda/descida para pousar, mergulho de paraquedista,
// corpo guiado pelo analógico na queda, pairar como os heróis de Invencível, freio, curvas e arrancada no voo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Hero, damp, blend, POSES } from '../../src/hero.js';
import { Player, DRIFT, DIVE_TRACK } from '../../src/player.js';

// estado mínimo que as poses usam (sem carregar o modelo)
const rig = () => Object.assign(Object.create(Hero.prototype), {
  t: 0, phase: 0, halfK: 0, strokeN: 0, strokeSide: 1, breath: 0, breathSide: 1,
  swimMix: 0, swimRoll: 0, swimSink: 0, swimProne: 1, floatT: 0, floatMix: 0, fallMix: 0, fallProne: 0, fallRoll: 0,
  diveMix: 0, steerX: 0, steerY: 0, fallLean: 0, hoverT: 0, cross: 0, leanF: 0, leanR: 0, rise: 0, bob: 0, hoverProne: 0, hoverLean: 0,
  brakeMix: 0, bank: 0, flightProne: 1, burstT: 0,
});
const unit = (v) => { const l = Math.hypot(...v); return v.map((c) => c / l); };
const finite = (pose) => { for (const v of Object.values(pose)) if (Array.isArray(v)) for (const c of v) assert.ok(Number.isFinite(c)); };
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

test('TURBO na queda: mergulho de paraquedista, inclinado para a frente e para baixo', () => {
  const h = rig();
  const p = run(h, Hero.prototype.fallPose, { vy: -110, agl: 900, speed: 55, boost: 1 }, 3);
  assert.ok(h.diveMix > 0.9, 'entrou no mergulho');
  assert.ok(h.fallProne > 1.35 && h.fallProne < 1.75, 'cabeça à frente e abaixo do horizonte, sem ficar de ponta-cabeça: ' + h.fallProne);
  for (const k of ['LA', 'RA', 'LF', 'RF']) assert.ok(unit(p[k])[1] < -0.8, k + ' colado ao corpo, apontando para os pés');
  for (const k of ['LL', 'RL']) assert.ok(unit(p[k])[1] < -0.97, k + ' perna esticada');
  assert.ok(unit(p.HD)[2] < -0.5, 'cabeça erguida olhando para onde vai');
  finite(p);
  // perto do chão o corpo se endireita para pousar, mesmo com o TURBO apertado
  run(h, Hero.prototype.fallPose, { vy: -8, agl: 3, speed: 4, boost: 1 }, 3);
  assert.ok(h.diveMix < 0.08 && h.fallProne < 0.3, 'em pé perto do chão');
});

test('analógico na queda: o corpo rola, abaixa um braço e se ergue para trás', () => {
  const base = rig(); run(base, Hero.prototype.fallPose, { vy: -60, agl: 600 }, 3);
  const r = rig(); const pr = run(r, Hero.prototype.fallPose, { vy: -60, agl: 600, mx: 1 }, 3);
  assert.ok(r.fallRoll > 0.22, 'rola para a direita');
  assert.ok(unit(pr.RA)[1] < unit(pr.LA)[1] - 0.3, 'braço direito mais baixo que o esquerdo');
  assert.ok(unit(pr.HD)[0] < -0.15, 'olha para a direita');
  const l = rig(); run(l, Hero.prototype.fallPose, { vy: -60, agl: 600, mx: -1 }, 3);
  assert.ok(l.fallRoll < -0.22, 'e para a esquerda');
  const b = rig(); const pb = run(b, Hero.prototype.fallPose, { vy: -60, agl: 600, my: -1 }, 3);
  assert.ok(b.fallProne < base.fallProne - 0.1, 'para trás o corpo se ergue');
  assert.ok(unit(pb.LA)[2] > 0.25 && unit(pb.RA)[2] > 0.25, 'braços à frente');
  const f = rig(); run(f, Hero.prototype.fallPose, { vy: -60, agl: 600, my: 1 }, 3);
  assert.ok(f.fallProne > base.fallProne + 0.1, 'para a frente a cabeça abaixa');
  // muda suave: um quadro depois de soltar o analógico a pose quase não mudou
  const roll0 = r.fallRoll; run(r, Hero.prototype.fallPose, { vy: -60, agl: 600 }, 1 / 60);
  assert.ok(Math.abs(r.fallRoll - roll0) < 0.03);
});

test('pairando parado: sobe e desce devagar e, depois de uns segundos, cruza os braços', () => {
  const h = rig();
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < 90; i++) { h.t += 1 / 60; Hero.prototype.hoverPose.call(h, 1 / 60, { vf: 0, vr: 0, vy: 0 }); }
  assert.ok(h.cross < 0.05, 'ainda não cruzou os braços');
  for (let i = 0; i < 300; i++) { h.t += 1 / 60; Hero.prototype.hoverPose.call(h, 1 / 60, { vf: 0, vr: 0, vy: 0 }); lo = Math.min(lo, h.bob); hi = Math.max(hi, h.bob); }
  assert.ok(h.cross > 0.95, 'braços cruzados');
  assert.ok(hi - lo > 0.05 && hi - lo < 0.11, 'balanço de alguns centímetros: ' + (hi - lo));
  assert.ok(Math.abs(h.hoverProne) < 0.06, 'em pé');
  const p = run(h, Hero.prototype.hoverPose, { vf: 8, vr: 0, vy: 0 }, 1);
  assert.ok(h.cross < 0.1, 'descruza ao sair andando');
  assert.ok(h.hoverProne > 0.2, 'inclina para a frente');
  assert.ok(unit(p.LU)[2] < 0 && unit(p.RU)[2] < 0, 'pernas ficam para trás');
  run(h, Hero.prototype.hoverPose, { vf: -8, vr: 0, vy: 0 }, 1.5);
  assert.ok(h.hoverProne < -0.08, 'recua o tronco indo para trás');
  run(h, Hero.prototype.hoverPose, { vf: 0, vr: 8, vy: 0 }, 1.5);
  assert.ok(h.hoverLean < -0.05, 'tomba de leve para o lado');
  finite(p);
});

test('voo: freio ergue o corpo, curva vira a cabeça, arrancada do turbo dá um coice', () => {
  const h = rig();
  run(h, Hero.prototype.flightPose, { speed: 200, turbo: 0 }, 1);
  assert.ok(h.flightProne > 0.95, 'deitado no cruzeiro');
  run(h, Hero.prototype.flightPose, { speed: 200, turbo: 0, brake: 1 }, 2);
  assert.ok(h.flightProne < 0.55, 'freando, o corpo fica contra o vento');
  const c = rig(); const pc = run(c, Hero.prototype.flightPose, { speed: 200, turbo: 0, turn: 1.2 }, 2);
  assert.ok(unit(pc.HD)[0] < -0.15, 'curva para a direita: olha para a direita');
  const k0 = rig(); const p0 = run(k0, Hero.prototype.flightPose, { speed: 300, turbo: 1 }, 0.5);
  const k1 = rig(); k1.burstT = 0.25; const p1 = Hero.prototype.flightPose.call(k1, 1 / 60, { speed: 300, turbo: 1 });
  assert.ok(unit(p1.LL)[2] < unit(p0.LL)[2] - 0.3, 'canelas dobram na arrancada');
  finite(p1);
});

test('wingsuit: mergulhando os braços varrem para trás, virando o braço de dentro baixa', () => {
  const h = rig(); const pd = run(h, Hero.prototype.glidePose, { my: 1 }, 2);
  const g = rig(); const pg = run(g, Hero.prototype.glidePose, {}, 2);
  assert.ok(unit(pd.LA)[1] < unit(pg.LA)[1] - 0.1);
  const t = rig(); const pt = run(t, Hero.prototype.glidePose, { mx: 1 }, 2);
  assert.ok(unit(pt.RA)[1] < unit(pt.LA)[1] - 0.2);
});

// física da descida para pousar: chão plano a 0 m, câmera olhando para o norte (-Z)
const flat = { heightAt: () => ({ ok: true, water: false, h: 0 }) };
const dry = { waterAt: () => null, surfaceAt: () => null };
const pad = (o = {}) => ({ mx: 0, my: 0, up: 0, turbo: false, brake: false, jump: () => false, fly: () => false, glide: () => false, dash: () => false, ...o });
const descend = (y, inp, secs) => {
  const p = new Player(); Object.assign(p, { y, mode: 'fly', landing: true, hover: true, speed: 0 });
  const cam = { yaw: 0, pitch: -0.3 };
  for (let i = 0; i < secs * 60; i++) p.update(1 / 60, inp, flat, dry, cam);
  return p;
};

test('descendo para pousar: TURBO mergulha para a frente e para baixo', () => {
  const calm = descend(3000, pad(), 3), dive = descend(3000, pad({ turbo: true }), 3);
  assert.ok(Math.abs(calm.vx) < 0.5 && Math.abs(calm.vz) < 0.5, 'sem comando cai reto');
  assert.ok(dive.vy < calm.vy - 20, 'mergulho cai mais rápido: ' + dive.vy + ' × ' + calm.vy);
  assert.ok(-dive.vz > DIVE_TRACK * 0.8 && Math.abs(dive.vx) < 1, 'avança para onde a câmera olha');
  const ang = Math.atan2(-dive.vy, Math.hypot(dive.vx, dive.vz)) * 180 / Math.PI;
  assert.ok(ang > 45 && ang < 75, 'uns 60° abaixo do horizonte: ' + ang.toFixed(0));
  assert.equal(dive.mode, 'fly'); assert.ok(dive.landing, 'continua descendo para pousar');
});

test('descendo para pousar: o analógico desloca o corpo, e perto do chão a deriva some', () => {
  const r = descend(3000, pad({ mx: 1 }), 2), b = descend(3000, pad({ my: -1 }), 2);
  assert.ok(r.vx > DRIFT * 0.85 && Math.abs(r.vz) < 1, 'desliza para a direita');
  assert.ok(b.vz > DRIFT * 0.85 && Math.abs(b.vx) < 1, 'desliza para trás');
  const low = descend(5.5, pad({ mx: 1, turbo: true }), 0.25);
  assert.ok(Math.hypot(low.vx, low.vz) < 3, 'rente ao chão quase não desliza');
});

test('mola das poses: sai sem tranco, não passa do ponto e aguenta quadro lento', () => {
  // do repouso, o primeiro quadro anda bem menos que a suavização exponencial antiga (1 − e^(−9/60) ≈ 14%)
  const [x1] = damp(0, 0, 1, 13, 1 / 60);
  assert.ok(x1 > 0 && x1 < 0.03, 'primeiro quadro: ' + x1);
  let x = 0, v = 0, peak = 0;
  for (let i = 0; i < 120; i++) { [x, v] = damp(x, v, 1, 13, 1 / 60); peak = Math.max(peak, x); }
  assert.ok(peak <= 1 + 1e-9 && x > 0.999, 'chega sem passar do ponto');
  // celular engasgando: quadros de 0,25 s não explodem
  x = 0; v = 0; for (let i = 0; i < 20; i++) { [x, v] = damp(x, v, 1, 26, 0.25); assert.ok(x >= -1e-9 && x <= 1 + 1e-6, 'estável: ' + x); }
});

test('poses novas: membros completos e mistura sem buracos', () => {
  for (const k of ['hover', 'launch', 'flare', 'recoil']) for (const key of ['SP', 'HD', 'LA', 'LF', 'RA', 'RF', 'LU', 'LL', 'RU', 'RL']) assert.ok(POSES[k][key], k + '.' + key);
  const m = blend(POSES.hover, POSES.cross, 0.5);
  assert.ok(m.LU && m.LF, 'perna vem do pairar, braço da mistura');
  assert.deepEqual(blend(POSES.hover, POSES.cross, 0).LA, POSES.hover.LA);
  assert.deepEqual(blend(POSES.hover, POSES.cross, 1).LA, POSES.cross.LA);
});
