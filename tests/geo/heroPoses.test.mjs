// Animações procedurais do personagem: boiar de costas na água, queda/descida para pousar, mergulho de paraquedista,
// corpo guiado pelo analógico na queda, pairar como os heróis de Invencível, freio, curvas e arrancada no voo,
// trejeitos de quem está parado, cabeça acompanhando a câmera, desequilíbrio na beirada e voo subindo e mergulhando.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Hero, damp, blend, POSES, arcAim, flailPose, FIDGETS, headLook, wobble, armTwist } from '../../src/hero.js';
import * as THREE from 'three';
import { Player, DRIFT, DIVE_TRACK, spring } from '../../src/player.js';

// estado mínimo que as poses usam (sem carregar o modelo)
const rig = () => Object.assign(Object.create(Hero.prototype), {
  t: 0, phase: 0, halfK: 0, strokeN: 0, strokeSide: 1, breath: 0, breathSide: 1,
  swimMix: 0, swimRoll: 0, swimSink: 0, swimProne: 1, floatT: 0, floatMix: 0, fallMix: 0, fallProne: 0, fallRoll: 0,
  diveMix: 0, steerX: 0, steerY: 0, fallLean: 0, hoverT: 0, cross: 0, leanF: 0, leanR: 0, rise: 0, bob: 0, hoverProne: 0, hoverLean: 0,
  brakeMix: 0, bank: 0, flightProne: 1, burstT: 0, twoUp: false, oneUp: false, twoMix: 0, twoV: 0, oneMix: 0, oneV: 0,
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

test('membro que vai para o lado oposto gira por fora, sem atravessar o meio (sem virar num quadro)', () => {
  const V = (x, y, z) => new THREE.Vector3(x, y, z), out = V(0, 0, 0);
  // perto: o próprio alvo
  assert.deepEqual(arcAim(V(0, -1, 0), V(0.6, -0.8, 0), out).toArray(), [0.6, -0.8, 0]);
  // braço para baixo indo para cima (alongar): primeiro para o lado, a 90°
  const a = arcAim(V(0.1, -1, 0).normalize(), V(0.16, 1, 0.04).normalize(), out);
  assert.ok(Math.abs(a.length() - 1) < 1e-9);
  assert.ok(Math.abs(a.dot(V(0.1, -1, 0).normalize())) < 1e-9, 'a 90° de onde está');
  assert.ok(a.x > 0.9, 'por fora (para o lado do próprio braço)');
  // oposto exato: escolhe um lado em vez de travar
  const b = arcAim(V(0, -1, 0), V(0, 1, 0), out);
  assert.ok(Number.isFinite(b.x) && Math.abs(b.length() - 1) < 1e-9 && Math.abs(b.y) < 1e-9);
  // a mola com o alvo intermediário nunca dá um salto grande por quadro
  const c = V(0.1, -1, 0).normalize(), vel = V(0, 0, 0), t = V(0.16, 1, 0.04).normalize(), prev = c.clone();
  let worst = 0;
  for (let i = 0; i < 90; i++) {
    const tg = arcAim(c, t, V(0, 0, 0));
    for (const k of ['x', 'y', 'z']) { const r = damp(c[k], vel[k], tg[k], 13, 1 / 60); c[k] = r[0]; vel[k] = r[1]; }
    c.normalize(); worst = Math.max(worst, prev.angleTo(c)); prev.copy(c);
  }
  assert.ok(worst < 0.25, 'maior giro por quadro: ' + worst);
  assert.ok(c.angleTo(t) < 0.05, 'chega lá');
});

test('saiu de uma beirada sem pular: braços girando como moinho, pernas pedalando, olhando para baixo', () => {
  const a = flailPose(0), b = flailPose(0.25);
  for (const key of ['SP', 'HD', 'LA', 'LF', 'RA', 'RF', 'LU', 'LL', 'RU', 'RL']) assert.ok(a[key], key);
  finite(a); finite(b);
  assert.ok(unit(a.HD)[2] > 0.3, 'cabeça olha para baixo e para a frente');
  assert.ok(Math.abs(a.LA[1] - b.LA[1]) > 0.5, 'o braço gira');
  assert.ok(Math.abs(a.LU[2] - b.LU[2]) > 0.3, 'a perna pedala');
  assert.ok(Math.sign(a.LA[1]) !== Math.sign(a.RA[1]) || Math.abs(a.LA[1]) < 0.2, 'braços alternados');
  assert.ok(a.om > 13, 'segue rápido');
});

test('trejeitos de quem está parado: começam e terminam sem tranco e mexem de verdade no meio', () => {
  for (const [n, F] of Object.entries(FIDGETS)) {
    assert.ok(F.dur > 1 && F.dur < 4, n);
    for (const u of [0, 1]) { const r = F.at(u); assert.ok(Math.abs(r.yaw || 0) + Math.abs(r.pitch || 0) + Math.abs(r.roll || 0) + (r.w || 0) < 1e-6, n + ' parado em ' + u); }
    const mid = [0.25, 0.5].map((u) => F.at(u));
    assert.ok(mid.some((r) => Math.abs(r.yaw || 0) + Math.abs(r.pitch || 0) + Math.abs(r.roll || 0) + (r.w || 0) > 0.2), n + ' mexe');
    for (const r of mid) if (r.pose) { assert.ok(r.pose.partial, n + ' é parcial (o resto segue a animação de parado)'); finite(r.pose); }
  }
  assert.ok(FIDGETS.alongar.at(0.5).pose.LA[1] > 0.9, 'alongar: braços para cima');
  assert.ok(FIDGETS.relogio.at(0.5).pitch < -0.3, 'conferir o pulso: olha para baixo');
  assert.ok(FIDGETS.baixo.at(0.5).pitch < -0.4, 'pairando: olha a cidade lá embaixo');
});

test('cabeça acompanha a câmera dos lados e volta a olhar reto com a câmera na frente', () => {
  assert.deepEqual(headLook(0, 0), [0, 0]);
  const [y, p] = headLook(1, 0.3);
  assert.ok(y > 0.6 && y < 1.1 && p > 0.1, 'vira para a direita e para cima');
  assert.ok(headLook(-1, 0)[0] < -0.6, 'para a esquerda');
  assert.ok(Math.abs(headLook(3, 0)[0]) < 1e-9 && Math.abs(headLook(-2.5, 0.5)[1]) < 1e-9, 'câmera na frente: reto');
  assert.ok(Math.abs(headLook(1.9, 0)[0]) <= 1.1, 'nunca torce além do pescoço');
  assert.ok(headLook(0, -2)[1] >= -0.45 && headLook(0, 2)[1] <= 0.4);
  // sem pulo ao passar do lado para a frente
  let prev = headLook(1.5, 0)[0];
  for (let r = 1.5; r <= 3.1; r += 0.02) { const y2 = headLook(r, 0)[0]; assert.ok(Math.abs(y2 - prev) < 0.06); prev = y2; }
});

test('vivo no ar: a oscilação é suave e pequena', () => {
  let prev = wobble(0, 1.7), mx = 0;
  for (let t = 0; t < 20; t += 1 / 60) { const v = wobble(t, 1.7); assert.ok(Math.abs(v) <= 1); mx = Math.max(mx, Math.abs(v - prev)); prev = v; }
  assert.ok(mx < 0.06, 'sem saltos: ' + mx);
});

test('voo: subindo forte o punho vai à frente, mergulhando no turbo vão os dois', () => {
  const d = (a, b) => ['LA', 'LF', 'RA', 'RF'].reduce((s, k) => s + Math.hypot(...unit(a[k]).map((c, i) => c - unit(b[k])[i])), 0);
  const lvl = run(rig(), Hero.prototype.flightPose, { speed: 200, turbo: 0, pitch: 0 }, 2);
  const up = run(rig(), Hero.prototype.flightPose, { speed: 200, turbo: 0, pitch: 0.85 }, 2);
  assert.ok(d(up, POSES.hero) < d(lvl, POSES.hero) * 0.5, 'subindo, perto da pose de super-herói');
  const hero = run(rig(), Hero.prototype.flightPose, { speed: 300, turbo: 1, pitch: 0 }, 2);
  const dive = run(rig(), Hero.prototype.flightPose, { speed: 300, turbo: 1, pitch: -1 }, 2);
  assert.ok(d(dive, POSES.turbo) < d(hero, POSES.turbo) * 0.5, 'mergulhando no turbo, os dois punhos à frente');
  finite(up); finite(dive);
});

test('voo: um punho ou os dois, sem ficar trocando perto do limite (folga) e só uma troca por vez', () => {
  const h = rig(), st = (speed, pitch = 0) => ({ speed, turbo: 1, pitch });
  run(h, Hero.prototype.flightPose, st(300), 1);
  assert.ok(!h.twoUp && h.oneMix > 0.95, 'turbo: um punho à frente');
  run(h, Hero.prototype.flightPose, st(620), 1.5);
  assert.ok(h.twoUp && h.twoMix > 0.95, 'muito rápido: os dois punhos');
  // velocidade oscilando em volta de 600 não troca de novo
  let flips = 0, prev = h.twoUp;
  for (let i = 0; i < 600; i++) { h.t += 1 / 60; Hero.prototype.flightPose.call(h, 1 / 60, st(600 + 70 * Math.sin(i * 0.08))); if (h.twoUp !== prev) flips++; prev = h.twoUp; }
  assert.equal(flips, 0, 'perto do limite fica como está');
  run(h, Hero.prototype.flightPose, st(300), 1.5);
  assert.ok(!h.twoUp && h.twoMix < 0.05, 'desacelerou bem: volta a um punho');
  // os braços da pose final ficam esticados (antebraço na mesma linha do braço)
  const p = run(h, Hero.prototype.flightPose, st(700), 2);
  for (const [a, f] of [['LA', 'LF'], ['RA', 'RF']]) { const u = unit(p[a]), v = unit(p[f]); assert.ok(u[0] * v[0] + u[1] * v[1] + u[2] * v[2] > 0.99, a + ' reto'); }
});

test('voo: a curva começa e termina macia, sem parada seca, e o corpo inclina para dentro', () => {
  const p = new Player(); Object.assign(p, { y: 2000, mode: 'fly', landing: false, hover: false, speed: 300 }); p.dir.set(0, 0, -1); p.vz = -300;
  const cam = { yaw: 0, pitch: 0 }, inp = pad({ turbo: true, my: 1 });
  for (let i = 0; i < 120; i++) p.update(1 / 60, inp, flat, dry, cam);
  cam.yaw = 1.2;
  let prev = p.yaw, prevW = 0, maxJump = 0, peak = 0, minRoll = 0;
  for (let i = 0; i < 240; i++) {
    p.update(1 / 60, inp, flat, dry, cam);
    const w = (p.yaw - prev) * 60; maxJump = Math.max(maxJump, Math.abs(w - prevW)); peak = Math.max(peak, w); minRoll = Math.min(minRoll, p.roll);
    if (i === 0) assert.ok(w < 0.3, 'não sai girando de uma vez: ' + w);
    prev = p.yaw; prevW = w;
  }
  assert.ok(maxJump < 0.25, 'velocidade de giro sem saltos: ' + maxJump);
  assert.ok(peak > 1.5, 'gira de verdade: ' + peak);
  assert.ok(Math.abs(p.yaw - 1.2) < 0.01, 'chega na direção da câmera sem passar');
  assert.ok(minRoll < -0.5 && Math.abs(p.roll) < 0.05, 'inclina na curva e volta a nivelar');
});

test('mola do voo e da câmera: sem passar do ponto', () => {
  let x = 0, v = 0, peak = 0;
  for (let i = 0; i < 200; i++) { [x, v] = spring(x, v, 1, 7, 1 / 60); peak = Math.max(peak, x); }
  assert.ok(peak <= 1 + 1e-9 && x > 0.999);
});

const ang = (a, b) => { const x = unit(a), y = unit(b); return Math.acos(Math.min(1, x[0] * y[0] + x[1] * y[1] + x[2] * y[2])); };
test('punho à frente no voo não fica invertido: o braço gira até a palma ficar para a frente do corpo (para o chão)', () => {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  // braço esquerdo erguido com a palma para fora e o polegar para baixo (o giro mais curto da pose de descanso)
  const d = V(0.05, 1, 0.08).normalize(), a = armTwist(d, V(1, -0.05, 0), V());
  assert.ok(Math.abs(a + Math.PI / 2) < 0.12, 'gira 90° para dentro: ' + a);
  const p = V(1, -0.05, 0).applyAxisAngle(d, a); p.addScaledVector(d, -p.dot(d)).normalize();
  assert.ok(p.z > 0.99, 'palma para a frente do corpo');
  // o direito é o espelho
  assert.ok(Math.abs(armTwist(V(-0.05, 1, 0.08).normalize(), V(-1, -0.05, 0), V()) - Math.PI / 2) < 0.12);
  // palma já certa: não gira; palma exatamente ao contrário: limitado, sem trocar de lado
  assert.ok(Math.abs(armTwist(d, V(0, 0, 1), V())) < 0.1);
  assert.ok(Math.abs(armTwist(d, V(0.001, 0, -1), V())) <= 2.6);
  // braço apontando para a frente do corpo: nada a corrigir
  assert.equal(armTwist(V(0, 0, 1), V(1, 0, 0), V()), 0);
});
test('pairando: braços retos e presos ao corpo, indo para os lados o corpo inteiro inclina e os braços vão junto', () => {
  assert.ok(ang(POSES.hover.LA, POSES.hover.LF) < 0.1 && ang(POSES.hover.RA, POSES.hover.RF) < 0.1, 'cotovelos retos');
  const h = rig(), p0 = run(h, Hero.prototype.hoverPose, { vf: 0, vr: 0, vy: 0 }, 0.5);
  for (const s of [{ vf: 0, vr: 11, vy: 0 }, { vf: 0, vr: -11, vy: 0 }, { vf: 11, vr: 0, vy: 0 }, { vf: 0, vr: 0, vy: -9 }]) {
    const q = rig(), p = run(q, Hero.prototype.hoverPose, s, 2);
    for (const k of ['LA', 'LF', 'RA', 'RF']) assert.ok(ang(p[k], p0[k]) < 0.02, k + ' não se mexe em relação ao corpo: ' + JSON.stringify(s));
    if (s.vr) {
      assert.ok(Math.abs(q.hoverLean) > 0.25 && Math.sign(q.hoverLean) === -Math.sign(s.vr), 'o corpo inteiro inclina para onde vai');
      assert.ok(Math.abs(unit(p.LU)[0] - unit(p0.LU)[0]) < 0.1, 'as pernas só arrastam um pouco');
    }
  }
});
test('voo rápido na curva: o corpo inclina inteiro, braços parados e pernas quase sem abrir', () => {
  const a = rig(), b = rig();
  const p0 = run(a, Hero.prototype.flightPose, { speed: 300, turbo: 1 }, 2), p1 = run(b, Hero.prototype.flightPose, { speed: 300, turbo: 1, turn: 1.5 }, 2);
  for (const k of ['LA', 'LF', 'RA', 'RF']) assert.ok(ang(p0[k], p1[k]) < 1e-6, k);
  for (const k of ['LU', 'LL', 'RU', 'RL']) assert.ok(ang(p0[k], p1[k]) < 0.06, k + ' abre pouco');
  assert.ok(ang(p0.HD, p1.HD) > 0.2, 'a cabeça olha para dentro da curva');
});
