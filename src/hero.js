// Personagem: humanoide articulado (modelo glTF com esqueleto) com animações capturadas de movimento real
// (parado, andando, correndo) misturadas a poses procedurais (voar, turbo, pairar, planar, nadar, pular, mortal,
// cair, pousar, pouso de super-herói, investida, acenar).
// Três personagens com o mesmo esqueleto (Mixamo): masculino (armadura), feminino e o robô.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clamp, lerp } from './geo.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { shapeArmor, robotHardware, femaleShape } from './armorVariants.js';
import { createJetpack } from './jetpack.js';
import { buildSuit } from './suits.js';

const CDN = 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r170/examples/models/gltf/';
export const HEROES = {
  m: { name: 'Masculino', urls: ['assets/hero-m.glb', CDN + 'Soldier.glb'], h: 1.83, tint: 'armor', pack: 0.2 },
  f: { name: 'Feminino', urls: ['assets/hero.glb', CDN + 'Xbot.glb'], h: 1.7, tint: 'eva', pack: 0.19 },
  r: { name: 'Robô', urls: ['assets/hero.glb', CDN + 'Xbot.glb'], h: 1.8, tint: 'robot', pack: 0.19 },
};
// animações de chão do robô, usadas por quem não tem as próprias
const ANIM_URLS = ['assets/anims.glb', CDN + 'Xbot.glb'];
// membros controlados: nome do osso e o osso seguinte (define a direção do membro)
const LIMBS = { SP: 'Spine1', HD: 'Head', LA: 'LeftArm', LF: 'LeftForeArm', RA: 'RightArm', RF: 'RightForeArm', LU: 'LeftUpLeg', LL: 'LeftLeg', RU: 'RightUpLeg', RL: 'RightLeg' };
const ORDER = ['SP', 'HD', 'LA', 'LF', 'RA', 'RF', 'LU', 'LL', 'RU', 'RL'];
const NEXT = { SP: 'Spine2', HD: 'HeadTop_End', LA: 'LeftForeArm', LF: 'LeftHand', RA: 'RightForeArm', RF: 'RightHand', LU: 'LeftLeg', LL: 'LeftFoot', RU: 'RightLeg', RL: 'RightFoot' };
// direções no espaço do corpo em pé: X = esquerda do personagem, Y = cabeça, Z = frente
const mirror = (p) => { const o = { ...p }; for (const k of ['A', 'F', 'U', 'L']) if (p['L' + k] && !p['R' + k]) o['R' + k] = [-p['L' + k][0], p['L' + k][1], p['L' + k][2]]; return o; };
export const POSES = {
  cruise: mirror({ SP: [0, 1, -0.06], HD: [0, 0.7, -0.71], LA: [0.24, -0.96, -0.12], LF: [0.18, -0.98, -0.06], LU: [0.09, -1, -0.02], LL: [0.09, -1, -0.06] }),
  turbo: mirror({ SP: [0, 1, -0.05], HD: [0, 0.62, -0.78], LA: [0.13, 1, 0.1], LF: [0.05, 1, 0.08], LU: [0.07, -1, -0.02], LL: [0.07, -1, -0.04] }),
  // voo de super-herói: um braço à frente (punho fechado), o outro junto ao corpo
  hero: { SP: [0, 1, -0.05], HD: [0, 0.66, -0.75], RA: [-0.1, 1, 0.12], RF: [-0.04, 1, 0.1], LA: [0.22, -0.96, -0.1], LF: [0.16, -0.98, -0.04], LU: [0.07, -1, -0.02], LL: [0.07, -1, -0.05], RU: [-0.05, -1, 0.06], RL: [-0.04, -0.94, -0.33] },
  glide: mirror({ SP: [0, 1, -0.1], HD: [0, 0.68, -0.73], LA: [0.86, -0.5, -0.05], LF: [0.9, -0.42, -0.02], LU: [0.33, -0.94, -0.03], LL: [0.3, -0.95, -0.08] }),
  // pairando como os heróis de Invencível: em pé, peito aberto e queixo erguido, braços retos ao lado do corpo com os
  // punhos fechados, pernas penduradas com os joelhos um pouco dobrados (a direita um pouco atrás da esquerda)
  hover: { SP: [0, 1, -0.05], HD: [0, 1, -0.08], LA: [0.2, -0.97, -0.02], LF: [0.18, -0.98, 0.03], RA: [-0.2, -0.97, -0.02], RF: [-0.18, -0.98, 0.03],
    LU: [0.07, -1, 0.07], LL: [0.05, -0.95, -0.28], RU: [-0.05, -1, -0.06], RL: [-0.04, -0.92, -0.38] },
  // parado no ar por uns segundos: cruza os braços (o antebraço esquerdo por cima)
  cross: { SP: [0, 1, -0.07], HD: [0, 1, -0.13], LA: [0.05, -0.8, 0.6], LF: [-0.9, 0.36, 0.24], RA: [-0.02, -0.86, 0.5], RF: [0.93, 0.18, 0.3] },
  // decolagem: punho direito para o céu, braço esquerdo junto ao corpo, pernas esticadas, olhando para cima
  launch: { fast: true, SP: [0, 1, -0.08], HD: [0, 0.88, -0.48], RA: [-0.12, 1, 0.1], RF: [-0.05, 1, 0.06], LA: [0.2, -0.97, -0.1], LF: [0.15, -0.98, -0.04],
    LU: [0.05, -1, -0.02], LL: [0.04, -0.99, -0.12], RU: [-0.05, -1, 0.03], RL: [-0.04, -0.97, -0.22] },
  // freio no voo: o corpo se ergue contra o vento, braços abertos à frente e pernas adiante, como um paraquedista freando
  flare: mirror({ SP: [0, 1, 0.1], HD: [0, 0.9, -0.44], LA: [0.84, 0.12, 0.52], LF: [0.72, 0.3, 0.62], LU: [0.12, -0.8, 0.58], LL: [0.1, -0.99, -0.08] }),
  // trombada: cabeça para trás, braços protegendo o rosto, joelhos para cima
  recoil: mirror({ fast: true, SP: [0, 1, -0.2], HD: [0, 0.9, -0.44], LA: [0.4, -0.2, 0.9], LF: [-0.2, 0.9, 0.38], LU: [0.12, -0.6, 0.79], LL: [0.1, -0.9, -0.42] }),
  // derrapagem ao frear a corrida: tronco para trás, uma perna à frente travando, a outra dobrada, braços equilibrando
  skid: { SP: [0, 1, -0.12], HD: [0, 1, 0.05], LA: [0.5, -0.3, 0.75], LF: [0.4, -0.1, 0.9], RA: [-0.55, -0.5, 0.6], RF: [-0.4, -0.3, 0.85],
    LU: [0.12, -0.75, 0.66], LL: [0.1, -0.97, 0.2], RU: [-0.1, -0.95, -0.25], RL: [-0.08, -0.7, -0.7] },
  fall: mirror({ SP: [0, 1, 0.12], HD: [0, 0.95, 0.3], LA: [0.72, 0.6, 0.34], LF: [0.45, 0.85, 0.28], LU: [0.26, -0.9, 0.34], LL: [0.2, -0.7, -0.68] }),
  jump: { SP: [0, 1, 0.1], HD: [0, 1, 0.05], LA: [0.5, -0.5, 0.7], LF: [0.3, 0.1, 0.95], RA: [-0.55, -0.75, -0.35], RF: [-0.4, -0.8, 0.45], LU: [0.1, -0.7, 0.7], LL: [0.08, -0.8, -0.6], RU: [-0.1, -0.98, -0.12], RL: [-0.1, -0.85, -0.52] },
  // mortal: encolhido, abraçando os joelhos
  tuck: mirror({ fast: true, SP: [0, 0.9, 0.45], HD: [0, 0.75, 0.66], LA: [0.3, -0.45, 0.84], LF: [0.12, -0.92, 0.38], LU: [0.14, 0.25, 0.96], LL: [0.1, -0.97, -0.2] }),
  land: mirror({ SP: [0, 0.9, 0.42], HD: [0, 1, -0.1], LA: [0.6, -0.7, 0.4], LF: [0.5, -0.6, 0.62], LU: [0.16, -0.62, 0.77], LL: [0.1, -0.72, -0.69] }),
  // pouso de super-herói: joelho direito no chão, punho direito no chão, braço esquerdo aberto para trás
  superland: { fast: true, SP: [0, 0.72, 0.69], HD: [0, 0.92, 0.38], RA: [-0.22, -0.86, 0.46], RF: [-0.06, -0.99, 0.1], LA: [0.78, -0.3, -0.55], LF: [0.62, -0.35, -0.7],
    LU: [0.16, -0.3, 0.94], LL: [0.05, -1, -0.04], RU: [-0.12, -0.94, 0.3], RL: [-0.05, -0.12, -0.99] },
  // investida no chão: inclinado, braços para trás
  dash: mirror({ fast: true, SP: [0, 0.86, 0.5], HD: [0, 0.8, 0.6], LA: [0.3, -0.55, -0.78], LF: [0.22, -0.45, -0.86], LU: [0.12, -0.8, 0.58], LL: [0.1, -0.9, -0.42] }),
  wave: { RA: [-0.62, 0.74, 0.25], RF: [-0.3, 0.95, 0.1] },
};
const ease = (t) => t * t * (3 - 2 * t);
// mistura duas poses membro a membro (o membro que só uma das duas define fica como está nela)
export const blend = (a, b, t) => {
  const o = {};
  for (const key of ORDER) {
    const x = a && a[key], y = b && b[key];
    o[key] = !x ? y && y.slice() : !y || t <= 0 ? x.slice() : t >= 1 ? y.slice() : [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t];
  }
  return o;
};
// soma um deslocamento a um membro da pose (a direção é normalizada na hora de aplicar)
const nudge = (p, key, dx, dy, dz) => { const v = p[key]; if (v) p[key] = [v[0] + dx, v[1] + dy, v[2] + dz]; };
// Mola criticamente amortecida (a mesma conta do SmoothDamp): sai devagar, acelera e chega devagar, sem passar do
// ponto, estável com qualquer duração de quadro. Com a suavização exponencial antiga o membro dava um tranco no
// primeiro quadro de cada troca de pose (um quinto do caminho de uma vez); a mola reparte o movimento.
export const damp = (x, v, target, om, dt) => {
  const e = om * dt, ex = 1 / (1 + e + 0.48 * e * e + 0.235 * e * e * e), ch = x - target, tp = (v + om * ch) * dt;
  return [target + (ch + tp) * ex, (v - om * tp) * ex];
};
const dampV = (c, vel, target, om, dt) => {
  for (const a of ['x', 'y', 'z']) { const r = damp(c[a], vel[a], target[a], om, dt); c[a] = r[0]; vel[a] = r[1]; }
};
// alvo do giro de um membro: até 90° de distância, o próprio alvo; mais longe que isso (braço que sai de baixo e vai
// para cima), primeiro o ponto a 90° no caminho até ele. Sem isso a mola atravessaria o meio da esfera e o membro
// viraria de lado num quadro só
export const arcAim = (c, t, out) => {
  const d = c.x * t.x + c.y * t.y + c.z * t.z;
  if (d >= 0) return out.copy(t);
  out.set(t.x - d * c.x, t.y - d * c.y, t.z - d * c.z);
  if (out.lengthSq() < 1e-4) out.set(c.z, 0, -c.x).lengthSq() > 1e-4 || out.set(0, c.z, -c.y); // oposto exato: por um lado
  return out.normalize();
};
// quanto girar o braço em volta da própria direção d (espaço do corpo) para a palma p ir para a frente do corpo (+Z);
// tudo perpendicular a d. Limitado a 150° para não trocar de lado quando a palma está exatamente ao contrário
export const armTwist = (d, p, tmp) => {
  p.addScaledVector(d, -p.dot(d));
  tmp.set(-d.z * d.x, -d.z * d.y, 1 - d.z * d.z); // +Z sem a parte na direção do braço
  if (p.lengthSq() < 1e-8 || tmp.lengthSq() < 1e-8) return 0;
  p.normalize(); tmp.normalize();
  const a = Math.atan2(d.x * (p.y * tmp.z - p.z * tmp.y) + d.y * (p.z * tmp.x - p.x * tmp.z) + d.z * (p.x * tmp.y - p.y * tmp.x), p.dot(tmp));
  return clamp(a, -2.6, 2.6);
};
export const PACK = 1.3; // tamanho da mochila-jato em relação ao modelo original
const TAKE = 0.8, BURST = 0.7, HIT = 0.55; // duração (s): decolagem, arrancada do turbo, trombada
// punho fechado: quanto cada falange dobra (rad); o polegar dobra menos e por cima dos dedos
const CURL = { 1: 1.15, 2: 1.4, 3: 0.95 }, THUMB = { 1: 0.25, 2: 0.55, 3: 0.5 };
// polegar do punho fechado: no fim deita por cima do indicador e do médio, em vez de ficar espetado para fora da palma.
// [ω do polegar 1 no referencial da mão (dedo, palma, lado do indicador; espelhado entre as mãos), dobra do 2, do 3],
// ajustado sobre a pose dos dedos da animação de cada mão e sobre a malha (na esquerda a última falange do polegar é
// presa ao osso 2, então só o 1 e o 2 a movem). Até uns 70% fechado ele segue o caminho de antes (para fora),
// que não cruza o indicador enquanto este dobra; daí para cima vai para a posição deitada
const THUMB_WRAP = { Right: [-1.18, -1.07, -0.64, 0.85, 0.89], Left: [-0.69, -0.85, -1.07, 1.44, 0] };
export const thumbWrap = (k) => smooth(0.7, 1, k);
const ROLL_LAND = 0.7, SKID = 0.45; // duração (s): rolamento ao pousar correndo, derrapagem ao frear a corrida
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// entra e sai devagar (trejeitos)
const env = (u) => smooth(0, 0.2, u) * (1 - smooth(0.75, 1, u));
// ruído suave (soma de senos com fase própria de cada membro): no ar o corpo nunca fica parado como estátua
const SEED = { SP: 0.3, HD: 1.7, LA: 2.9, LF: 4.1, RA: 5.3, RF: 6.6, LU: 7.2, LL: 8.8, RU: 9.4, RL: 10.9 };
export const wobble = (t, sd) => Math.sin(t * 1.31 + sd) * 0.6 + Math.sin(t * 2.87 + sd * 1.7) * 0.4;
// inércia: quanto cada parte atrasa quando o corpo acelera (as pontas atrasam mais)
const INR = { SP: 0.12, HD: 0.3, LA: 0.65, LF: 1, RA: 0.65, RF: 1, LU: 0.4, LL: 0.75, RU: 0.4, RL: 0.75 };
// perdeu o chão (saiu andando de uma beirada): braços girando como moinho, pernas pedalando, olhando para baixo
export const flailPose = (t) => {
  const a = t * 9, b = a + Math.PI, p = t * 8;
  const arm = (ph, sg) => [sg * (0.62 + 0.3 * Math.cos(ph)), 0.72 * Math.sin(ph), 0.3 + 0.18 * Math.cos(ph)];
  const fore = (ph, sg) => [sg * (0.5 + 0.35 * Math.cos(ph - 0.7)), 0.25 + 0.6 * Math.sin(ph - 0.7), 0.45];
  return { om: 20, SP: [0, 1, 0.1], HD: [0, 0.9, 0.42], LA: arm(a, 1), LF: fore(a, 1), RA: arm(b, -1), RF: fore(b, -1),
    LU: [0.12, -0.86, 0.2 + 0.42 * Math.sin(p)], LL: [0.08, -0.9, -0.3 - 0.3 * Math.cos(p)],
    RU: [-0.12, -0.86, 0.2 + 0.42 * Math.sin(p + Math.PI)], RL: [-0.08, -0.9, -0.3 - 0.3 * Math.cos(p + Math.PI)] };
};
// trejeitos de quem está parado. No chão: olhar em volta, conferir o pulso, alongar os braços, soltar o pescoço.
// Pairando: olhar a cidade lá embaixo, olhar em volta. Cada um dá uma pose parcial (só os membros que mexem, o resto
// segue a animação de parado) e para onde a cabeça vira (rad; yaw > 0 para a direita, pitch > 0 para cima)
export const FIDGETS = {
  olhar: { dur: 2.8, at: (u) => ({ yaw: 0.95 * Math.sin(Math.PI * 2 * u) * env(u), pitch: 0.06 * env(u) }) },
  relogio: { dur: 2.3, at: (u) => ({ pose: { partial: true, LA: [0.3, -0.7, 0.65], LF: [-0.6, 0.42, 0.68] }, w: env(u), yaw: -0.4 * env(u), pitch: -0.5 * env(u) }) },
  alongar: { dur: 2.6, at: (u) => ({ pose: { partial: true, SP: [0, 1, -0.14], HD: [0, 0.95, -0.3], LA: [0.16, 1, 0.04], LF: [-0.14, 1, 0.02], RA: [-0.16, 1, 0.04], RF: [0.14, 1, 0.02] }, w: env(u), pitch: 0.3 * env(u) }) },
  pescoco: { dur: 1.9, at: (u) => ({ roll: 0.5 * Math.sin(Math.PI * 2 * u) * env(u), pitch: -0.1 * env(u) }) },
  baixo: { dur: 2.6, at: (u) => ({ pitch: -0.6 * env(u), yaw: 0.25 * Math.sin(Math.PI * 2 * u) * env(u) }) },
};
const GROUND_FIDGETS = ['olhar', 'relogio', 'alongar', 'pescoco'], AIR_FIDGETS = ['baixo', 'olhar'];
// a cabeça acompanha para onde a câmera olha (até ~65° para cada lado e um pouco para cima e para baixo); com a
// câmera na frente do personagem ela volta a olhar reto, para a câmera
export const headLook = (rel, pitch) => { const w = clamp((2.3 - Math.abs(rel)) / 0.7, 0, 1); return [clamp(rel * 0.75, -1.1, 1.1) * w, clamp(pitch * 0.6, -0.45, 0.4) * w]; };
// crawl, braço esquerdo (o direito é o espelho): [fase 0..1, braço, antebraço]. Z negativo = costas, ou seja, acima
// da água quando o corpo está deitado; Z positivo = para o fundo
const SWIM_KEYS = [
  [0.00, [0.12, 1, 0.1], [0.1, 1, 0.08]], // entrada: braço estendido à frente
  [0.12, [0.1, 0.93, 0.36], [0.05, 0.72, 0.69]], // pegada: o antebraço desce primeiro (cotovelo alto)
  [0.28, [0.08, 0.45, 0.9], [-0.04, -0.05, 1]], // puxada: mão embaixo do peito, antebraço na vertical
  [0.45, [0.18, -0.55, 0.82], [0.1, -0.86, 0.5]], // empurrada: a mão passa pela barriga
  [0.55, [0.3, -0.93, 0.22], [0.28, -0.96, -0.04]], // saída: mão junto da coxa
  [0.7, [0.74, -0.35, -0.56], [0.36, -0.6, 0.72]], // volta por cima: o cotovelo sobe para o lado, a mão solta embaixo
  [0.86, [0.58, 0.48, -0.64], [0.28, 0.6, 0.75]], // cotovelo alto passando pelo ombro, mão rente à água
  [1.00, [0.12, 1, 0.1], [0.1, 1, 0.08]],
];

// cores do traje nos personagens com textura: o masculino recebe a cor em toda a armadura (preservando os detalhes da
// textura); no feminino a calça amarela troca de cor e o resto (pele, cabelo, blusa) fica como é
const TINT_GLSL = {
  armor: `{ float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
    diffuseColor.rgb = uSuit * (0.1 + lum * 2.5) + vec3(lum * 0.04); }`, // só o brilho da textura (o bege dela deixava o azul roxo)
  pants: `{ vec3 c = diffuseColor.rgb; float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
    float sat = (mx - mn) / max(mx, 1e-4), gr = c.g / max(c.r, 1e-4);
    float yel = smoothstep(0.5, 0.64, gr) * (1.0 - smoothstep(1.15, 1.35, gr)) * smoothstep(0.55, 0.72, sat) * smoothstep(0.05, 0.12, mx);
    float lum = dot(c, vec3(0.3, 0.59, 0.11));
    diffuseColor.rgb = mix(c, uSuit * (0.15 + lum * 2.1), yel); }`,
};

// passa as animações do robô para outro esqueleto Mixamo. Os ossos têm os mesmos nomes, mas cada modelo tem eixos
// locais e pose de descanso próprios: a animação é "assada" quadro a quadro copiando a rotação de cada osso no mundo
// em relação à pose de descanso (W_destino = W_origem · Descanso_origem⁻¹ · Descanso_destino); o quadril também
// copia a posição, na escala da altura do quadril de cada um. Os dois modelos olham para +Z.
function retarget(src, dst) {
  const byName = (root) => { const m = new Map(); root.traverse((o) => { if (/^mixamorig/.test(o.name)) m.set(o.name, o); }); return m; };
  const S = byName(src.scene), D = byName(dst);
  const hipsS = [...S.values()].find((o) => /Hips$/.test(o.name)), hipsD = [...D.values()].find((o) => /Hips$/.test(o.name));
  if (!hipsS || !hipsD) return [];
  src.scene.updateMatrixWorld(true); dst.updateMatrixWorld(true);
  const wq = (o) => o.getWorldQuaternion(new THREE.Quaternion());
  const names = [...D.keys()].filter((n) => S.has(n)); // em ordem de hierarquia (pais primeiro)
  const restS = new Map(names.map((n) => [n, wq(S.get(n)).invert()]));
  const restD = new Map(names.map((n) => [n, wq(D.get(n))]));
  const parentRest = new Map(names.map((n) => [n, wq(D.get(n).parent)]));
  const k = hipsD.getWorldPosition(new THREE.Vector3()).y / Math.max(hipsS.getWorldPosition(new THREE.Vector3()).y, 1e-6);
  const iPd = hipsD.parent.matrixWorld.clone().invert();
  const mixer = new THREE.AnimationMixer(src.scene);
  const W = new Map(), q = new THREE.Quaternion(), v = new THREE.Vector3();
  const out = [];
  for (const clip of src.animations) {
    const ref = clip.tracks.find((t) => t.name === hipsS.name + '.quaternion') || clip.tracks[0];
    const times = Array.from(ref.times);
    const qv = new Map(names.map((n) => [n, new Float32Array(times.length * 4)])), pv = new Float32Array(times.length * 3);
    mixer.stopAllAction(); const a = mixer.clipAction(clip); a.play();
    times.forEach((t, i) => {
      mixer.setTime(t); src.scene.updateMatrixWorld(true);
      for (const n of names) {
        const d = D.get(n);
        const w = wq(S.get(n)).multiply(restS.get(n)).multiply(restD.get(n));
        W.set(n, w);
        const pw = W.get(d.parent.name) || parentRest.get(n);
        q.copy(pw).invert().multiply(w).toArray(qv.get(n), i * 4);
      }
      hipsS.getWorldPosition(v).multiplyScalar(k).applyMatrix4(iPd).toArray(pv, i * 3);
    });
    a.stop(); mixer.uncacheAction(clip);
    const tracks = names.map((n) => new THREE.QuaternionKeyframeTrack(n + '.quaternion', times, qv.get(n)));
    tracks.push(new THREE.VectorKeyframeTrack(hipsD.name + '.position', times, pv));
    out.push(new THREE.AnimationClip(clip.name, clip.duration, tracks));
  }
  // devolve a origem à pose de descanso (outro modelo pode usá-la depois)
  mixer.stopAllAction(); src.scene.traverse((o) => { if (o.userData.rq) { o.quaternion.copy(o.userData.rq); o.position.copy(o.userData.rp); } });
  return out;
}

const loader = new GLTFLoader();
async function loadFirst(urls) { for (const u of urls) { try { return await loader.loadAsync(u); } catch (e) { /* tenta o próximo */ } } return null; }

export class Hero {
  constructor(fallback, kind = 'm') {
    this.root = new THREE.Group();
    this.tilt = new THREE.Group(); this.root.add(this.tilt);
    this.fallback = fallback; // boneco simples, mostrado até o modelo carregar (ou se não carregar)
    if (fallback) this.root.add(fallback.root);
    this.ready = false; this.t = 0; this.w = 0; this.prone = 0; this.proneV = 0; this.cur = {}; this.vel = {}; this.phase = 0; this.waveT = 0;
    this.flipT = 0; this.flipDur = 0.62; this.roll = 0; this.sink = 0; this.swimMix = 0; this.swimRoll = 0; this.swimSink = 0; this.swimProne = 1; this.breath = 0; this.breathSide = 1; this.strokeN = 0; this.strokeSide = 1; this.halfK = 0; this.superT = 0; this.dashT = 0; this.rollT = 0; this.popT = 1; this.lean = 0; this.crouch = 0; this.spin = 0; this.floatT = 0; this.floatMix = 0; this.fallMix = 0; this.fallProne = 0; this.fallRoll = 0;
    this.diveMix = 0; this.steerX = 0; this.steerY = 0; this.fallLean = 0; // queda: mergulho e corpo guiado pelo analógico
    this.hoverT = 0; this.cross = 0; this.leanF = 0; this.leanR = 0; this.rise = 0; this.bobY = 0; this.bob = 0; this.hoverProne = 0; this.hoverLean = 0; // pairando
    this.brakeMix = 0; this.bank = 0; this.flightProne = 1; this.twoUp = false; this.oneUp = false; this.twoMix = 0; this.twoV = 0; this.oneMix = 0; this.oneV = 0; this.burstT = 0; this.boostPrev = 0; this.takeT = 0; this.hitT = 0; this.fist = 0; this.thrust = 0;
    this.crouchV = 0; this.footRef = -1; this.gc = 0; this.lastPartial = false; this.airT = 0; this.rollLandT = 0; this.skidT = 0; this.skidN = 0; this.spPrev = 0; this.accLean = 0; this.alive = 0; // pouso, queda, derrapagem
    this.idleT = 0; this.fidN = 0; this.fidKind = null; this.fidT = 0; this.fidNext = 6; this.live = {}; // trejeitos
    this.headYaw = 0; this.headYawV = 0; this.headPitch = 0; this.headPitchV = 0; this.headRoll = 0; this.headRollV = 0; // cabeça
    this.acc = new THREE.Vector3(); this.accB = new THREE.Vector3(); this.inr = new THREE.Vector3(); this.pv = null; this.mqb = new THREE.Quaternion(); this.q3 = new THREE.Quaternion(); this.v3 = new THREE.Vector3(); // inércia
    this.handL = new THREE.Vector3(); this.handR = new THREE.Vector3();
    this.colors = { suit: '#1c3f9e', acc: '#ff6a1a', wing: '#eeeeee' };
    this.q1 = new THREE.Quaternion(); this.q2 = new THREE.Quaternion(); this.mq = new THREE.Quaternion(); this.v1 = new THREE.Vector3(); this.v2 = new THREE.Vector3();
    this.q4 = new THREE.Quaternion(); this.q5 = new THREE.Quaternion(); this.v4 = new THREE.Vector3(); this.v5 = new THREE.Vector3(); this.tw = {}; // torção do braço
    this.cache = {}; this.C = null; this.onSwap = null;
    // membranas do wingsuit (compartilhadas pelos personagens)
    this.wingGeo = new THREE.BufferGeometry();
    this.wingPos = new Float32Array(27);
    this.wingGeo.setAttribute('position', new THREE.BufferAttribute(this.wingPos, 3));
    this.wingMat = new THREE.MeshStandardMaterial({ color: this.colors.wing, side: THREE.DoubleSide, roughness: 0.6, transparent: true, opacity: 0 });
    this.wing = new THREE.Mesh(this.wingGeo, this.wingMat); this.wing.frustumCulled = false; this.wing.visible = false;
    this.root.add(this.wing);
    this.inv = new THREE.Matrix4();
    this.uSuit = { value: new THREE.Color(this.colors.suit) }; this.uAcc = { value: new THREE.Color(this.colors.acc) };
    this.setKind(HEROES[kind] ? kind : 'm');
  }
  get kind() { return this._kind; }
  // troca de personagem: o atual continua na tela até o novo carregar; então ele aparece com um "pop"
  setKind(kind) {
    if (!HEROES[kind] || kind === this._kind) return;
    this._kind = kind;
    this.cache[kind] ||= this.build(kind).catch((e) => { console.warn('personagem', kind, e); return null; });
    this.cache[kind].then((C) => {
      if (this._kind !== kind) return;
      if (!C) { if (kind !== 'r') { this._kind = null; this.setKind('r'); } return; } // não carregou: usa o robô
      if (this.C) this.tilt.remove(this.C.body);
      this.C = C; this.tilt.add(C.body);
      this.mats = C.mats;
      for (const k of ORDER) { this.cur[k] = new THREE.Vector3(0, k === 'SP' || k === 'HD' ? 1 : -1, 0); this.vel[k] = new THREE.Vector3(); }
      if (this.fallback) this.fallback.root.visible = false;
      const first = !this.ready;
      this.ready = true; this.popT = first ? 1 : 0;
      this.setColors(this.colors.suit, this.colors.acc, this.colors.wing);
      if (!first) this.onSwap?.(kind);
    });
  }
  anims() {
    return (this._anims ||= loadFirst(ANIM_URLS).then((g) => { g?.scene.traverse((o) => { o.userData.rq = o.quaternion.clone(); o.userData.rp = o.position.clone(); }); return g; }));
  }
  async build(kind) {
    const def = HEROES[kind];
    // Compartilhar as texturas da armadura, preservando esqueletos e cores independentes.
    const base = await (this.armorSource ||= loadFirst(HEROES.m.urls.slice(0,1)));
    const gltf = base ? {scene:clone(base.scene),animations:base.animations}
      : await loadFirst(kind === 'm' ? def.urls.slice(1) : def.urls);
    if (!gltf) return null;
    const model = gltf.scene;
    const body = new THREE.Group(); body.add(model);
    const bones = {};
    model.traverse((o) => {
      if (o.isBone || /^mixamorig/.test(o.name)) bones[o.name.replace(/^mixamorig:?/, '')] = o; // pontas (HeadTop_End) podem não ser ossos da pele
      if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; }
    });
    if (!bones.Hips || !bones.HeadTop_End || !bones.LeftToeBase) return null;
    const mats = { suit: [], acc: [], tint: [], visor: [] };
    if (!base && kind !== 'm') buildSuit(model, bones, kind === 'r', mats);
    else if (kind !== 'm') shapeArmor(model,kind);
    // animações de chão: as do próprio modelo ou as do robô adaptadas ao esqueleto (antes de girar e escalar o modelo)
    const pick = (list) => { const o = {}; for (const n of ['idle', 'walk', 'run']) o[n] = list.find((a) => a.name.toLowerCase() === n); return o; };
    let clips = pick(gltf.animations);
    if (!clips.idle || !clips.walk || !clips.run) { const A = await this.anims(); if (A) clips = pick(retarget(A, model)); }
    // virado para +Z no espaço do corpo (a esquerda do personagem em +X), seja qual for a orientação do arquivo
    model.updateMatrixWorld(true);
    const wp = (b) => b.getWorldPosition(new THREE.Vector3());
    const L = wp(bones.LeftUpLeg).sub(wp(bones.RightUpLeg));
    model.rotation.y = -Math.atan2(-L.z, L.x);
    model.updateMatrixWorld(true);
    // escala para a altura do personagem e pés no chão; o centro do corpo (pivô do jogo) fica 1 m acima dos pés
    const top = wp(bones.HeadTop_End).y, foot = Math.min(wp(bones.LeftToeBase).y, wp(bones.RightToeBase).y);
    const sc = def.h / Math.max(top - foot, 1e-3);
    model.scale.setScalar(sc); model.position.y = -1.0 - foot * sc + 0.02;
    model.updateMatrixWorld(true);
    // punho fechado: cada falange gira em volta do eixo que a dobra para a palma. A palma sai da quiralidade da mão
    // (direção do dedo médio × linha do mínimo ao indicador, com o sinal trocado na direita), o que vale para qualquer
    // pose de descanso; o eixo vai para o espaço do próprio osso (uma dobradiça mantém o eixo ao girar)
    // No traje feminino o molde aproxima os braços do tronco e a malha da mão anda uns 6 cm em direção ao ombro, mas
    // os ossos ficam onde estavam: girando em volta da junta do osso o dedo da malha sairia do lugar (vira garra).
    // c = onde ficou a junta na malha, no espaço do osso; o giro é feito em volta dela
    const skins = []; model.traverse((o) => { if (o.isSkinnedMesh) skins.push(o); });
    const shaped = !!base && kind === 'f';
    const fingers = [], twist = {};
    for (const [S, side] of [['Left', 1], ['Right', -1]]) {
      const H = bones[S + 'Hand'], I = bones[S + 'HandIndex1'], M = bones[S + 'HandMiddle1'], P = bones[S + 'HandPinky1'];
      if (!H || !I || !M || !P) continue;
      const f = wp(M).sub(wp(H)).normalize(), l = wp(I).sub(wp(P)).normalize();
      const palm = new THREE.Vector3().crossVectors(f, l).multiplyScalar(side).normalize();
      const lat = new THREE.Vector3().crossVectors(palm, f).multiplyScalar(side), w = THUMB_WRAP[S];
      // a palma no espaço do braço e do antebraço (com a mão na pose de descanso ela gira junto com eles)
      for (const [key, bn] of [[S[0] + 'A', S + 'Arm'], [S[0] + 'F', S + 'ForeArm']]) if (bones[bn])
        twist[key] = { palm: palm.clone().applyQuaternion(bones[bn].getWorldQuaternion(new THREE.Quaternion()).invert()), k: key[1] === 'A' ? 0.5 : 1 };
      for (const F of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']) for (const n of [1, 2, 3]) {
        const bn = bones[S + 'Hand' + F + n], tip = bones[S + 'Hand' + F + (n + 1)];
        if (!bn || !tip) continue;
        const ax = new THREE.Vector3().crossVectors(wp(tip).sub(wp(bn)).normalize(), palm);
        if (ax.lengthSq() < 1e-6) continue;
        const toBone = bn.getWorldQuaternion(new THREE.Quaternion()).invert();
        ax.normalize().applyQuaternion(toBone);
        const fg = { bone: bn, axis: ax, ang: (F === 'Thumb' ? THUMB : CURL)[n] };
        if (F === 'Thumb') { // giro final do polegar deitado (no espaço do osso)
          const wa = f.clone().multiplyScalar(w[0]).addScaledVector(palm, w[1]).addScaledVector(lat, w[2]).multiplyScalar(-side);
          const wl = wa.length();
          fg.wrap = n === 1 ? new THREE.Quaternion().setFromAxisAngle(wa.normalize().applyQuaternion(toBone), wl) : new THREE.Quaternion().setFromAxisAngle(ax, w[n + 1]);
        }
        const sm = shaped && skins.find((o) => o.skeleton.bones.includes(bn));
        if (sm) {
          const inv = sm.skeleton.boneInverses[sm.skeleton.bones.indexOf(bn)];
          // (bindMatrixInverse acompanha a malha a cada quadro; aqui vale a matriz do momento da amarração)
          const j = new THREE.Vector3().setFromMatrixPosition(inv.clone().invert()).applyMatrix4(sm.bindMatrix.clone().invert());
          const c = new THREE.Vector3(...femaleShape(j.x, j.y, j.z)).applyMatrix4(sm.bindMatrix).applyMatrix4(inv);
          if (c.lengthSq() > 1e-12) fg.c = c;
        } else if (shaped && n > 1 && fingers.at(-1)?.c) { // falange fora da pele (sem matriz própria): a do pai, deslocada
          fg.c = fingers.at(-1).c.clone().sub(bn.position);
        }
        // k = a mesma junta no espaço do pai, onde a falange de trás da malha a deixa. Qualquer giro do dedo (o da
        // animação e o do punho) tem de manter a junta ali: posição do osso = k − Q·c
        if (fg.c) fg.k = fg.c.clone().applyQuaternion(bn.quaternion).add(bn.position);
        fingers.push(fg);
      }
    }
    // materiais
    if (base || kind === 'm') model.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material = o.material.clone();
      if (/visor/i.test(m.name + o.name)) { m.metalness = 0.6; m.roughness = 0.2; mats.visor.push(m); return; }
      m.metalness = .35; m.roughness = .45;
      const glsl = TINT_GLSL.armor;
      m.onBeforeCompile = (sh) => { sh.uniforms.uSuit = this.uSuit; sh.fragmentShader = 'uniform vec3 uSuit;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n' + glsl); };
      m.customProgramCacheKey = () => 'hero-' + def.tint;
      mats.tint.push(m);
    });
    if (base && kind === 'r') robotHardware(bones,mats);
    // pose de descanso de cada membro: rotação e direção no espaço do pai
    const rest = {};
    for (const k of ORDER) {
      const b = bones[LIMBS[k]], child = bones[NEXT[k]];
      rest[k] = { bone: b, q: b.quaternion.clone(), dir: child.position.clone().normalize().applyQuaternion(b.quaternion) };
    }
    // tronco e ombros na pose de descanso (retos): nas poses procedurais eles saem da animação de parado, que é torta
    // (peso numa perna, um ombro mais baixo) — os braços saíam de ombros desnivelados e a mochila ficava de lado
    const neutral = ['Hips', 'Spine', 'Spine2', 'Neck', 'LeftShoulder', 'RightShoulder', 'LeftHand', 'RightHand'].filter((n) => bones[n]).map((n) => ({ bone: bones[n], q: bones[n].quaternion.clone() }));
    const mixer = new THREE.AnimationMixer(model);
    const act = {};
    for (const n of ['idle', 'walk', 'run']) {
      if (!clips[n]) continue;
      const a = mixer.clipAction(clips[n]); a.play(); a.setEffectiveWeight(n === 'idle' ? 1 : 0); act[n] = a;
    }
    // acessórios: mochila-jato nas costas (posta no espaço do corpo, vale para qualquer esqueleto) e chamas nas pernas
    const accMat = new THREE.MeshStandardMaterial({ color: this.colors.acc, emissive: this.colors.acc, emissiveIntensity: 0.9 });
    const pack = createJetpack(accMat);
    body.updateMatrixWorld(true);
    // (30% maior que o modelo original; a frente da mochila continua encostada nas costas, ela cresce para trás,
    // para cima e para baixo)
    const sp = bones.Spine2, at = new THREE.Matrix4().compose(wp(sp).add(new THREE.Vector3(0, 0.06, -def.pack - 0.06 * (PACK - 1))), new THREE.Quaternion(), new THREE.Vector3(PACK, PACK, PACK));
    sp.matrixWorld.clone().invert().multiply(at).decompose(pack.position, pack.quaternion, pack.scale);
    sp.add(pack);
    const flames = [];
    for (const n of ['LeftLeg', 'RightLeg']) {
      // chama na ponta da canela, apontando na direção da perna
      const bone = bones[n], ft = bones[n === 'LeftLeg' ? 'LeftFoot' : 'RightFoot'];
      const ws = bone.getWorldScale(new THREE.Vector3()).x || 1;
      const g = new THREE.ConeGeometry(0.075, 0.8, 10, 1, true); g.translate(0, 0.4, 0);
      const fl = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      const dir = ft.position.clone().normalize();
      fl.position.copy(ft.position).addScaledVector(dir, 0.1 / ws);
      fl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      fl.scale.setScalar(1 / ws); fl.baseScale = 1 / ws;
      bone.add(fl); flames.push(fl);
    }
    body.rotation.y = Math.PI; // o jogo usa -Z como frente
    // pontos que podem tocar o chão numa pose (rolamento, pouso, derrapagem) e a espessura do corpo em volta de cada um
    const contact = [['LeftToeBase', 0], ['RightToeBase', 0], ['LeftFoot', 0.07], ['RightFoot', 0.07], ['LeftLeg', 0.06], ['RightLeg', 0.06], ['Hips', 0.1], ['Spine2', 0.12],
      ['Head', 0.1], ['HeadTop_End', 0.03], ['LeftHand', 0.04], ['RightHand', 0.04], ['LeftForeArm', 0.05], ['RightForeArm', 0.05], ['LeftArm', 0.07], ['RightArm', 0.07]]
      .filter(([n]) => bones[n]).map(([n, r]) => ({ bone: bones[n], r }));
    return { kind, body, model, bones, mats, rest, neutral, mixer, act, flames, accMat, fingers, contact, twist, pivots: fingers.some((F) => F.k) };
  }
  setColors(suit, acc, wing) {
    this.colors = { suit, acc, wing };
    this.fallback?.setColors(suit, acc, wing);
    this.uSuit.value.set(suit); this.uAcc.value.set(acc);
    this.wingMat.color.set(wing);
    if (!this.ready) return;
    const M = this.C.mats;
    for (const m of M.suit) m.color.set(suit);
    for (const m of M.acc) { m.color.set(acc); m.emissive = new THREE.Color(acc); m.emissiveIntensity = 0.25; }
    for (const m of M.visor) { m.color.set(acc); m.emissive = new THREE.Color(acc); m.emissiveIntensity = 0.55; }
    this.C.accMat.color.set(acc); this.C.accMat.emissive.set(acc);
  }
  wave() { this.waveT = 2.4; }
  flip() { this.flipT = this.flipDur; }
  superLand() { if (this.rollLandT <= 0) this.superT = 0.75; }
  // pouso: o corpo afunda nos joelhos na proporção da velocidade de queda (m/s) e volta
  landImpact(v) { this.crouchV += clamp(v || 0, 0, 40) * 0.07; }
  // pousou correndo: rolamento para a frente em vez de travar
  landRoll() { this.rollLandT = ROLL_LAND; this.superT = 0; }
  takeoff() { this.takeT = TAKE; this.hoverT = 0; }
  hit() { this.hitT = HIT; }
  dash(air) { if (air) this.rollT = 0.5; else this.dashT = 0.32; }
  // s: { mode, speed (horizontal m/s; no voo rápido e no planeio, a velocidade total), vy, air (fora do chão),
  //      turbo 0..1 (voo rápido), boost 0..1 (TURBO apertado, em qualquer modo), hover, landing 0..1, turn (rad/s),
  //      descend (descendo para pousar), agl (altura sobre o chão, m), mx/my (analógico: direita/frente),
  //      vf/vr (velocidade para a frente e para a direita do corpo, m/s), brake 0..1 (freando no voo),
  //      vx/vz (velocidade no mundo, m/s, para a inércia), jumps (pulos desde que saiu do chão), pitch (do voo, rad),
  //      look/lookP (para onde a câmera olha em relação ao corpo: direita e para cima, rad) }
  animate(dt, s) {
    this.t += dt;
    if (!this.ready) { this.fallback?.animate(dt, { fly: s.mode === 'walk' || s.mode === 'swim' ? 0 : s.hover ? 0.5 : 1, upright: s.hover, spread: s.mode === 'glide' ? 1 : 0.5, walk: s.mode === 'walk' ? s.speed : 0, boost: s.turbo, flutter: 0.5 }); if (this.fallback) { this.handL.copy(this.fallback.handL); this.handR.copy(this.fallback.handR); } return; }
    const C = this.C;
    const k = (r) => 1 - Math.exp(-dt * r);
    const ground = s.mode === 'walk' && !s.air;
    this.flipT = Math.max(0, this.flipT - dt); this.dashT = Math.max(0, this.dashT - dt); this.rollT = Math.max(0, this.rollT - dt);
    this.hitT = Math.max(0, this.hitT - dt); this.burstT = Math.max(0, this.burstT - dt);
    this.takeT = s.mode === 'fly' && !s.descend ? Math.max(0, this.takeT - dt) : 0;
    this.superT = ground || s.landing > 0.05 ? Math.max(0, this.superT - dt) : 0;
    if (ground && s.speed > 2.5) this.superT = Math.min(this.superT, 0.12); // saiu andando: levanta logo
    if (!s.air) this.flipT = 0;
    this.rollLandT = s.mode === 'walk' ? Math.max(0, this.rollLandT - dt) : 0;
    this.skidT = Math.max(0, this.skidT - dt);
    this.airT = s.air ? this.airT + dt : 0;
    // inércia: aceleração do corpo, no espaço do corpo do quadro anterior. Os membros atrasam (braços e pernas ficam
    // para trás quando arranca, vão à frente quando freia) e no chão o corpo inclina ao arrancar e ao parar
    if (s.vx !== undefined) {
      if (this.pv && dt > 0 && dt < 0.2) {
        this.v1.set((s.vx - this.pv.x) / dt, (s.vy - this.pv.y) / dt, (s.vz - this.pv.z) / dt);
        if (this.v1.length() > 2500) this.v1.set(0, 0, 0); // teletransporte, não aceleração
        this.acc.lerp(this.v1, k(7));
      }
      (this.pv ||= new THREE.Vector3()).set(s.vx, s.vy, s.vz);
      this.accB.copy(this.acc).applyQuaternion(this.q3.copy(this.mqb).invert());
    }
    this.accLean = lerp(this.accLean, ground ? clamp(this.accB.z * 0.006, -0.14, 0.16) : 0, k(6));
    // derrapagem: freou forte correndo (mais de 30 m/s² a partir de 4,5 m/s)
    // (só quando soltou o analógico: depois da investida, correndo, a velocidade também cai rápido)
    if (ground && this.spPrev > 4.5 && Math.hypot(s.mx || 0, s.my || 0) < 0.2 && (this.spPrev - s.speed) / Math.max(dt, 1e-3) > 30 && this.skidT <= 0 && this.dashT <= 0 && this.hitT <= 0 && this.rollLandT <= 0) { this.skidT = SKID; this.skidN++; }
    this.spPrev = ground ? s.speed : 0;
    // arrancada do turbo no voo rápido: as pernas dão um coice e o corpo estica
    const tb = s.mode === 'fly' && !s.hover && !s.descend ? s.turbo : 0;
    if (tb > 0.5 && this.boostPrev <= 0.5) this.burstT = BURST;
    this.boostPrev = tb;
    const hovering = s.mode === 'fly' && s.hover && !s.descend;
    // (degrau ou meio-fio baixo não conta: só com uns 2 m de chão sumindo debaixo dos pés)
    const flailing = s.air && !s.jumps && this.airT < 1.4 && s.vy < -1.5 && (s.agl ?? 9) > 2 - s.vy * 0.15 && !((s.boost || 0) > 0.5) && this.flipT <= 0;
    const falling = (s.mode === 'fly' && s.descend) || (s.air && s.vy < -9 && this.flipT <= 0 && s.landing <= 0.05 && this.superT <= 0 && !flailing);
    // trejeitos de quem está parado (no chão ou pairando de braços cruzados)
    const calmGround = ground && s.speed < 0.15 && this.superT <= 0 && !(s.landing > 0.05) && this.dashT <= 0 && this.skidT <= 0 && this.rollLandT <= 0 && this.hitT <= 0 && this.waveT <= 0;
    const calmAir = hovering && this.cross > 0.9;
    let fid = null;
    if (calmGround || calmAir) {
      this.idleT += dt;
      if (!this.fidKind && this.idleT > this.fidNext) { const L = calmAir ? AIR_FIDGETS : GROUND_FIDGETS; this.fidKind = L[this.fidN++ % L.length]; this.fidT = 0; }
      if (this.fidKind) {
        const F = FIDGETS[this.fidKind]; this.fidT += dt;
        if (this.fidT >= F.dur || (calmAir && !AIR_FIDGETS.includes(this.fidKind))) { this.fidKind = null; this.fidNext = this.idleT + 6 + (this.fidN * 2.7) % 4; }
        else fid = F.at(this.fidT / F.dur);
      }
    } else { this.idleT = 0; this.fidKind = null; this.fidNext = 6; }
    // ---- escolhe a pose procedural, o peso dela sobre as animações de chão e o quanto as mãos fecham ----
    let pose = null, w = 0, prone = 0, fist = 0;
    if (s.mode === 'fly') {
      w = 1;
      if (s.descend) { pose = this.fallPose(dt, s); prone = this.fallProne; fist = 0.3 * this.diveMix; }
      else if (s.hover) { pose = this.hoverPose(dt, s); prone = this.hoverProne; fist = 1 - 0.7 * this.cross; }
      else { pose = this.flightPose(dt, s); prone = this.flightProne; fist = lerp(s.turbo > 0.5 ? 1 : 0.6, 0.1, this.brakeMix); }
      if (this.takeT > 0) { // decolagem: por cima do pairar, entra rápido e solta devagar
        const u = 1 - this.takeT / TAKE, e = ease(Math.min(1, u / 0.1) * Math.min(1, this.takeT / 0.45));
        pose = blend(pose, POSES.launch, e); pose.fast = e > 0.5; prone = lerp(prone, -0.04, e); fist = 1;
      }
    } else if (s.mode === 'glide') { pose = this.glidePose(dt, s); w = 1; prone = 1; }
    else if (s.mode === 'swim') { pose = this.swimPose(dt, s); w = 1; prone = this.swimProne; }
    else if (this.rollLandT > 0) { pose = POSES.tuck; w = 1; fist = 0.6; }
    else if (this.superT > 0) { pose = POSES.superland; w = Math.min(1, this.superT * 5); fist = 1; }
    else if (s.landing > 0.05) { pose = POSES.land; w = s.landing; fist = 0.5; }
    else if (this.flipT > 0) { pose = POSES.tuck; w = 1; fist = 0.7; }
    else if (flailing) { pose = flailPose(this.t); w = Math.min(1, this.airT * 6); fist = 0; }
    else if (falling) { pose = this.fallPose(dt, s); w = 1; prone = this.fallProne; fist = 0.3 * this.diveMix; }
    else if (s.air) { pose = s.vy > 1.5 ? POSES.jump : POSES.fall; w = 1; fist = 0.4; }
    else if (this.dashT > 0) { pose = POSES.dash; w = Math.min(1, this.dashT * 8); fist = 0.8; }
    else if (this.skidT > 0) { const u = 1 - this.skidT / SKID; pose = POSES.skid; w = Math.min(1, u / 0.15) * (1 - ease(clamp((u - 0.4) / 0.6, 0, 1))); fist = 0.3; }
    else if (fid && fid.pose) { pose = fid.pose; w = fid.w; }
    // trombada (parede no voo ou correndo): por cima de qualquer pose, menos nadando
    if (this.hitT > 0 && s.mode !== 'swim') {
      const u = 1 - this.hitT / HIT, e = Math.min(1, u / 0.12) * (1 - ease(clamp((u - 0.3) / 0.7, 0, 1)));
      pose = pose ? blend(pose, POSES.recoil, e) : blend(POSES.recoil, null, 0); pose.fast = true;
      w = Math.max(w, e); prone -= 0.14 * e; fist = Math.max(fist, e);
    }
    if (!hovering) { this.hoverT = 0; this.cross = lerp(this.cross, 0, k(6)); this.bob = lerp(this.bob, 0, k(5)); this.hoverLean = 0; }
    if (!falling) { this.fallMix = lerp(this.fallMix, 0, k(4)); this.diveMix = lerp(this.diveMix, 0, k(4)); this.fallLean = 0; }
    if (!falling && s.mode !== 'glide') { this.steerX = lerp(this.steerX, 0, k(5)); this.steerY = lerp(this.steerY, 0, k(5)); }
    if (s.mode !== 'fly' || s.hover || s.descend) { this.brakeMix = lerp(this.brakeMix, 0, k(5)); this.bank = lerp(this.bank, 0, k(5)); }
    this.alive = lerp(this.alive, (s.mode === 'fly' || s.mode === 'glide' || falling) && !(pose && pose.fast) ? 1 : 0, k(3));
    // (um trejeito interrompido, como sair andando no meio do alongamento, desfaz mais devagar)
    if (pose) this.lastPartial = !!pose.partial;
    [this.w, this.wV] = damp(this.w, this.wV || 0, w, pose && pose.fast ? 24 : !pose && this.lastPartial ? 7 : 13, dt);
    this.w = clamp(this.w, 0, 1);
    [this.prone, this.proneV] = damp(this.prone, this.proneV, prone, pose && pose.fast ? 12 : 7.5, dt);
    // ---- animações de chão: parado / andando / correndo ----
    const sp = ground ? s.speed : 0;
    const wWalk = clamp(sp / 1.6, 0, 1) * (1 - clamp((sp - 2.2) / 2.2, 0, 1)), wRun = clamp((sp - 2.2) / 2.2, 0, 1);
    // (os pesos mudam com mola: começam e terminam a troca devagar, sem tranco no primeiro quadro)
    const A = C.act, mw = this.mocapW ||= { idle: [1, 0], walk: [0, 0], run: [0, 0] };
    for (const [n, tw] of [['idle', 1 - wWalk - wRun], ['walk', wWalk], ['run', wRun]]) {
      const m = mw[n]; [m[0], m[1]] = damp(m[0], m[1], tw, 11, dt); m[0] = clamp(m[0], 0, 1);
      if (A[n]) A[n].setEffectiveWeight(m[0]);
    }
    if (A.walk) A.walk.timeScale = clamp(sp / 1.45, 0.6, 1.5);
    if (A.run) A.run.timeScale = clamp(sp / 5.2, 0.75, 1.9);
    C.mixer.update(dt);
    // ---- corpo inteiro: deitar no voo, inclinar ao correr, nas curvas e no ar, mortal, rolamento, agachar no pouso ----
    const skidE = this.skidT > 0 ? Math.sin(Math.PI * (1 - this.skidT / SKID)) : 0;
    const runLean = ground ? clamp((sp - 6) / 30, 0, 0.32) + (this.dashT > 0 ? 0.25 : 0) + this.accLean - 0.3 * skidE : 0;
    this.lean = lerp(this.lean, ground ? clamp(-(s.turn || 0) * sp * 0.035, -0.3, 0.3) : falling ? this.fallLean : hovering ? this.hoverLean : 0, k(8));
    let fx = 0;
    if (this.flipT > 0) { const u = 1 - this.flipT / this.flipDur; fx = -Math.PI * 2 * ease(u); }
    const rollU = this.rollLandT > 0 ? 1 - this.rollLandT / ROLL_LAND : 0;
    if (this.rollLandT > 0) fx = -Math.PI * 2 * ease(rollU);
    this.tilt.rotation.x = -Math.PI / 2 * this.prone - runLean + fx;
    this.spin = this.rollT > 0 ? Math.PI * 2 * ease(1 - this.rollT / 0.5) : 0;
    this.tilt.rotation.z = this.lean + this.spin;
    // nado: o tronco rola em volta do próprio eixo a cada braçada e, parado, o corpo afunda até os ombros
    // na queda o corpo balança devagar em volta do próprio eixo, como quem se equilibra no vento, e rola para o lado
    // para onde o analógico o leva
    const swimming = s.mode === 'swim';
    this.roll = lerp(this.roll, swimming ? this.swimRoll : falling ? this.fallRoll : 0, k(swimming ? 14 : 6));
    this.sink = lerp(this.sink, swimming ? this.swimSink : 0, k(4));
    this.tilt.rotation.y = this.roll;
    // agachar: pouso de super-herói, rolamento (o centro do corpo desce perto do chão no meio do giro), pouso comum
    // (o corpo desce o tanto que os joelhos dobram, os pés ficam no chão) e derrapagem; o impacto do pouso empurra
    // a mola para baixo e ela volta sozinha
    const crouchT = this.superT > 0 ? 0.5 : this.rollLandT > 0 ? 0.95 * Math.sin(Math.PI * rollU ** 1.8) : (ground && s.landing > 0.05 ? 0.15 * s.landing : 0) + 0.12 * skidE;
    [this.crouch, this.crouchV] = damp(this.crouch, this.crouchV, crouchT, this.rollLandT > 0 ? 45 : this.superT > 0 ? 28 : 8, dt);
    this.tilt.position.y = -this.crouch + this.sink + this.bob;
    // aparece com um pulinho ao trocar de personagem
    this.popT = Math.min(1, this.popT + dt * 2.6);
    const u = this.popT - 1, pop = 1 + 2.70158 * u * u * u + 1.70158 * u * u; // sai do zero e passa um pouco do tamanho
    this.tilt.scale.setScalar(Math.max(0.05, pop));
    // ---- aplica a pose procedural por cima ----
    this.waveT = Math.max(0, this.waveT - dt);
    const waving = this.waveT > 0 && ground && this.superT <= 0;
    if (this.w > 0.003 || waving) {
      C.body.updateWorldMatrix(true, false);
      C.body.getWorldQuaternion(this.mq); // espaço do corpo (+Z = frente)
      // vivo no ar: cada membro oscila um pouco, devagar; perto da velocidade do som o vento faz tremer
      const t = this.t, alive = 0.03 * this.alive, trem = 0.035 * this.alive * clamp((s.speed - 150) / 450, 0, 1);
      // inércia: os membros ficam para trás da aceleração (satura em ~16°)
      const io = pose && !pose.fast && s.mode !== 'swim' ? 0.28 : 0;
      this.inr.set(-Math.tanh(this.accB.x / 25) * io, -Math.tanh(this.accB.y / 25) * io, -Math.tanh(this.accB.z / 25) * io);
      if ((pose && !pose.partial) || (!pose && this.w > 0.003)) for (const N of C.neutral) N.bone.quaternion.slerp(N.q, this.w);
      const om = pose?.om ?? (pose && pose.fast ? 26 : 13);
      // voando (para a frente ou pairando) os braços ficam retos e presos ao corpo: sem oscilar, tremer nem ficar para
      // trás nas curvas e ao ir para os lados (vão junto com o corpo)
      const armsStill = s.mode === 'fly' && !s.descend;
      for (const key of ORDER) {
        let target = pose && pose[key], wt = this.w;
        if (waving && (key === 'RA' || key === 'RF')) { target = key === 'RA' ? POSES.wave.RA : [-0.3 + Math.sin(this.t * 9) * 0.38, 0.9, 0.12]; wt = Math.max(wt, Math.min(1, this.waveT * 3, (2.4 - this.waveT) * 4)); }
        // a pose acabou (pousou, terminou a investida, tocou o chão): o membro segura a última direção e volta para
        // a animação de chão aos poucos, pelo peso (antes ele pulava de uma vez para a animação no mesmo quadro)
        // (numa pose parcial, como um trejeito, só os membros que ela mexe)
        const hold = !target && !pose && wt >= 0.003 && this.live[key];
        if (target) this.live[key] = true; else if (pose) this.live[key] = false;
        if ((!target && !hold) || wt < 0.003) { if (this.tw[key]) this.tw[key][0] = this.tw[key][1] = 0; continue; }
        const c = this.cur[key], vel = this.vel[key], R = C.rest[key];
        R.bone.parent.getWorldQuaternion(this.q1);
        if (hold) vel.set(0, 0, 0);
        else {
          // quase sem pose por cima: a mola parte de onde o membro está de verdade (na animação de chão)
          if (wt < 0.05) { c.copy(R.dir).applyQuaternion(this.q2.copy(R.q).invert().premultiply(R.bone.quaternion)).applyQuaternion(this.q1).applyQuaternion(this.q3.copy(this.mq).invert()).normalize(); vel.set(0, 0, 0); }
          this.v1.set(target[0], target[1], target[2]).normalize();
          const still = armsStill && (key[1] === 'A' || key[1] === 'F' || key === 'SP'); // (o tronco também: os ombros vão junto)
          if (alive > 0 && !still) { const sd = SEED[key]; this.v1.x += wobble(t, sd) * alive + Math.sin(t * 29 + sd * 2) * trem; this.v1.z += wobble(t * 1.13, sd + 3) * alive + Math.sin(t * 31 + sd) * trem; }
          if (io && !still) this.v1.addScaledVector(this.inr, INR[key]);
          dampV(c, vel, arcAim(c, this.v1.normalize(), this.v3), om, dt); c.normalize();
        }
        this.q4.copy(this.q1); this.q1.invert();
        this.v2.copy(c).applyQuaternion(this.mq).applyQuaternion(this.q1);
        this.q2.setFromUnitVectors(R.dir, this.v2).multiply(R.q);
        // braço erguido (punho à frente no voo, decolagem, aceno, queda livre): o giro mais curto a partir da pose de
        // descanso deixava a palma virada para fora e o polegar para baixo (punho invertido). Gira o braço em volta do
        // próprio eixo até a palma ficar para a frente do corpo (no voo deitado, para o chão: os nós dos dedos para
        // cima, como o Super-Homem); metade no ombro, o resto no antebraço
        // (com mola: o braço que sobe rápido, como na decolagem, gira a mão aos poucos, sem virar de uma vez)
        const T = C.twist && C.twist[key];
        if (T) {
          const tf = smooth(0.45, 0.85, c.y) * T.k, tw = this.tw[key] ||= [0, 0];
          const goal = tf > 1e-3 ? armTwist(c, this.v4.copy(T.palm).applyQuaternion(this.q2).applyQuaternion(this.q4).applyQuaternion(this.q5.copy(this.mq).invert()), this.v5) * tf : 0;
          [tw[0], tw[1]] = damp(tw[0], tw[1], goal, 12, dt);
          if (Math.abs(tw[0]) > 1e-4) this.q2.premultiply(this.q5.setFromAxisAngle(this.v2.normalize(), tw[0]));
        }
        R.bone.quaternion.slerp(this.q2, wt);
      }
    }
    // punhos: fecham no pairar, no voo de super-herói, na decolagem e nos pousos; abertos na queda, no planeio, no nado
    // e ao acenar. Por cima da animação dos dedos (que o misturador refaz a cada quadro, então não acumula)
    [this.fist, this.fistV] = damp(this.fist, this.fistV || 0, waving ? 0 : fist, 14, dt);
    const closing = this.fist > 0.01;
    // No traje feminino o giro é sempre em volta da junta da malha, também com a mão aberta (a animação dobra os dedos)
    if (C.fingers && (closing || C.fistOn || C.pivots)) {
      const wrap = thumbWrap(this.fist);
      for (const F of C.fingers) {
        if (closing) {
          this.q1.setFromAxisAngle(F.axis, F.ang * this.fist);
          if (F.wrap && wrap > 0) this.q1.slerp(F.wrap, wrap);
          F.bone.quaternion.multiply(this.q1);
        }
        if (F.k) F.bone.position.copy(F.k).sub(this.v1.copy(F.c).applyQuaternion(F.bone.quaternion));
      }
      C.fistOn = closing;
    }
    // cabeça: parada (no chão ou pairando) acompanha para onde a câmera olha; mais os trejeitos
    const lookOn = (ground && s.speed < 2 && this.superT <= 0 && !(s.landing > 0.05) && this.rollLandT <= 0 && this.skidT <= 0 && !waving) || hovering;
    const [ly0, lp0] = lookOn ? headLook(s.look || 0, s.lookP || 0) : [0, 0];
    [this.headYaw, this.headYawV] = damp(this.headYaw, this.headYawV, ly0 + (fid?.yaw || 0), 6, dt);
    [this.headPitch, this.headPitchV] = damp(this.headPitch, this.headPitchV, lp0 + (fid?.pitch || 0), 6, dt);
    [this.headRoll, this.headRollV] = damp(this.headRoll, this.headRollV, fid?.roll || 0, 7, dt);
    if (Math.abs(this.headYaw) + Math.abs(this.headPitch) + Math.abs(this.headRoll) > 2e-3 && C.bones.Head && C.bones.Neck) {
      C.body.getWorldQuaternion(this.q3);
      for (const [bone, part] of [[C.bones.Neck, 0.35], [C.bones.Head, 0.65]]) {
        bone.parent.getWorldQuaternion(this.q1).invert();
        // giro em volta dos eixos do corpo (cima, esquerda, frente), levados para o espaço do pai do osso
        for (const [ax, ang] of [[[0, 1, 0], -this.headYaw], [[1, 0, 0], -this.headPitch], [[0, 0, 1], this.headRoll]]) {
          if (Math.abs(ang) < 1e-4) continue;
          this.v3.set(ax[0], ax[1], ax[2]).applyQuaternion(this.q3).applyQuaternion(this.q1);
          bone.quaternion.premultiply(this.q2.setFromAxisAngle(this.v3, ang * part));
        }
      }
    }
    // pés no chão: com uma pose por cima no chão (rolamento, pouso, derrapagem, investida, trejeito) o ponto mais baixo
    // do corpo fica onde ficam os pés na animação de parado, sem flutuar nem afundar. A altura de referência vem da
    // própria animação de parado (o centro do corpo fica 1 m acima dos pés)
    if (ground && C.contact && (this.w > 0.01 || s.speed < 0.5)) {
      this.root.updateWorldMatrix(true, false); this.inv.copy(this.root.matrixWorld).invert();
      let low = Infinity;
      for (const P of C.contact) low = Math.min(low, P.bone.getWorldPosition(this.v1).applyMatrix4(this.inv).y - P.r);
      if (this.w < 0.01) this.footRef = lerp(this.footRef, low, k(2));
      this.gc = this.w < 0.01 ? 0 : clamp(this.footRef - low, -0.7, 0.9) * this.w;
    } else this.gc = 0;
    this.tilt.position.y += this.gc;
    // nado: a cabeça gira para o lado na hora de respirar
    if (s.mode === 'swim' && this.breath > 0.01 && C.bones.Head) C.bones.Head.rotateY(-this.breath * this.breathSide * 1.1 * this.w);
    // chamas: turbo no voo, mergulho na queda, o empurrão da decolagem e o coice da arrancada
    const kick = this.burstT > 0 ? Math.sin(Math.PI * (1 - this.burstT / BURST)) : 0;
    const thrust = this.thrust = Math.max(s.turbo || 0, falling ? this.diveMix : 0, this.takeT > 0 ? 0.85 * Math.min(1, this.takeT / 0.35) : 0);
    for (const f of C.flames) { f.material.opacity = Math.min(1, thrust * (0.55 + Math.random() * 0.4) + kick * 0.3); f.scale.set(f.baseScale, f.baseScale * (0.5 + thrust * (1.1 + Math.random() * 0.8) + kick * 1.3), f.baseScale); f.visible = thrust > 0.02 || kick > 0.02; }
    C.accMat.emissiveIntensity = 0.9 + thrust * 1.6 + kick * 0.8 + Math.sin(this.t * 3) * 0.1;
    // membranas do wingsuit: ombro–mão–quadril de cada lado e entre as pernas
    const wOp = lerp(this.wingMat.opacity, s.mode === 'glide' ? 0.92 : s.mode === 'fly' && !s.hover && s.turbo < 0.5 ? 0.55 : 0, k(6));
    this.wingMat.opacity = wOp; this.wing.visible = wOp > 0.02;
    this.root.updateWorldMatrix(true, true);
    const b = C.bones;
    b.LeftHand.getWorldPosition(this.handL); b.RightHand.getWorldPosition(this.handR);
    if (this.wing.visible) {
      this.inv.copy(this.root.matrixWorld).invert();
      const P = (bone, i) => { bone.getWorldPosition(this.v1).applyMatrix4(this.inv); this.wingPos[i * 3] = this.v1.x; this.wingPos[i * 3 + 1] = this.v1.y; this.wingPos[i * 3 + 2] = this.v1.z; };
      P(b.LeftArm, 0); P(b.LeftHand, 1); P(b.LeftUpLeg, 2); P(b.RightArm, 3); P(b.RightUpLeg, 4); P(b.RightHand, 5); P(b.Hips, 6); P(b.LeftFoot, 7); P(b.RightFoot, 8);
      // o tecido tremula no vento (a borda de trás, nos quadris e nos pés)
      const fl = 0.015 * clamp(s.speed / 40, 0, 1);
      for (const i of [2, 4, 6, 7, 8]) this.wingPos[i * 3 + 1] += Math.sin(this.t * 27 + i * 1.7) * fl;
      this.wingGeo.attributes.position.needsUpdate = true; this.wingGeo.computeVertexNormals();
    }
    C.body.getWorldQuaternion(this.mqb);
  }
  // Pairando, como os heróis de Invencível. Parado: o corpo sobe e desce devagar no ar, as pernas atrasam um pouco o
  // balanço e o peito respira; depois de uns segundos parado, cruza os braços. Andando no ar, o corpo inclina para
  // onde vai: para a frente deita um pouco e as pernas ficam para trás; para trás o tronco recua e as pernas vão à
  // frente; para o lado tomba de leve e as pernas arrastam do outro lado. Subindo, pernas juntas e esticadas;
  // descendo, joelhos dobrados e braços abrindo.
  hoverPose(dt, s) {
    const K = (r) => 1 - Math.exp(-dt * r), t = this.t;
    const vf = s.vf || 0, vr = s.vr || 0, vy = s.vy || 0, mv = Math.hypot(vf, vr, vy);
    this.hoverT = mv < 0.8 && !((s.boost || 0) > 0.3) ? this.hoverT + dt : 0;
    const want = this.hoverT > 2.6 ? 1 : 0;
    this.cross = lerp(this.cross, want, K(want ? 2.2 : 9));
    this.leanF = lerp(this.leanF, clamp(vf / 11, -1, 1), K(3.5));
    this.leanR = lerp(this.leanR, clamp(vr / 11, -1, 1), K(3.5));
    this.rise = lerp(this.rise, clamp(vy / 9, -1, 1), K(3.5));
    const calm = clamp(1 - mv / 4, 0, 1), ph = t * 2.5;
    this.bob = lerp(this.bob, Math.sin(ph) * 0.045 * calm, K(8));
    const lag = Math.cos(ph) * calm * 0.07, br = Math.sin(t * 1.7) * 0.015;
    const lf = this.leanF, lr = this.leanR, up = this.rise, cr = ease(clamp(this.cross, 0, 1));
    const p = blend(POSES.hover, POSES.cross, cr);
    nudge(p, 'SP', 0, 0, br);
    nudge(p, 'HD', -0.12 * lr, 0, -0.25 * Math.max(lf, 0));
    nudge(p, 'LL', 0, 0, -lag); nudge(p, 'RL', 0, 0, -lag * 1.2);
    // indo para os lados o corpo inteiro inclina para onde vai, como uma peça só: os braços vão junto (retos, presos
    // ao corpo) e as pernas só arrastam um pouco
    for (const key of ['LU', 'RU']) nudge(p, key, 0.07 * lr, 0, -0.34 * lf);
    for (const key of ['LL', 'RL']) nudge(p, key, 0.07 * lr, 0, -0.28 * lf + 0.22 * up);
    this.hoverProne = 0.03 + (lf > 0 ? 0.36 : 0.2) * lf;
    this.hoverLean = -0.3 * lr;
    return p;
  }
  // Voo rápido: cruzeiro, voo de super-herói (um braço à frente) ou turbo máximo (os dois braços). Freando, o corpo se
  // ergue contra o vento e abre braços e pernas; nas curvas a cabeça olha para dentro e as pernas abrem para fora; na
  // arrancada do turbo as pernas dão um coice (dobram e esticam de uma vez).
  flightPose(dt, s) {
    const K = (r) => 1 - Math.exp(-dt * r);
    // braços como os heróis de Invencível: um punho à frente no turbo (ou subindo forte), os dois muito rápido ou
    // mergulhando. Cada troca é uma decisão com folga (não fica indo e voltando perto do limite) e acontece uma vez,
    // devagar; entre uma troca e outra os braços ficam retos e parados à frente
    const pc = s.pitch || 0, tb = s.turbo > 0.5;
    this.twoUp = tb && (this.twoUp ? s.speed > 480 || pc < -0.35 : s.speed > 600 || pc < -0.75);
    this.oneUp = tb || (this.oneUp ? pc > 0.4 : pc > 0.6);
    [this.twoMix, this.twoV] = damp(this.twoMix, this.twoV, this.twoUp ? 1 : 0, 7, dt);
    [this.oneMix, this.oneV] = damp(this.oneMix, this.oneV, this.oneUp ? 1 : 0, 7, dt);
    let base = blend(POSES.cruise, blend(POSES.hero, POSES.turbo, clamp(this.twoMix, 0, 1)), clamp(this.oneMix, 0, 1));
    this.brakeMix = lerp(this.brakeMix, clamp(s.brake || 0, 0, 1) * clamp((s.speed - 10) / 25, 0, 1), K(5));
    this.bank = lerp(this.bank, clamp((s.turn || 0) * 0.7, -1, 1), K(4));
    const out = blend(base, POSES.flare, ease(this.brakeMix)), b = this.bank * (1 - this.brakeMix);
    // na curva o corpo inclina inteiro (a rolagem vem do jogador); só a cabeça olha para dentro da curva e as pernas
    // abrem só um pouco, para o corpo não entortar e os braços seguirem retos com ele
    nudge(out, 'HD', -0.32 * b, 0, 0);
    for (const key of ['LU', 'LL', 'RU', 'RL']) nudge(out, key, 0.04 * b, 0, 0);
    let e = 0;
    if (this.burstT > 0) {
      e = Math.sin(Math.PI * (1 - this.burstT / BURST)) ** 2;
      for (const key of ['LU', 'RU']) nudge(out, key, 0, 0.15 * e, 0.42 * e);
      for (const key of ['LL', 'RL']) nudge(out, key, 0, 0.35 * e, -0.7 * e);
    }
    this.flightProne = lerp(1, 0.42, ease(this.brakeMix)) - 0.06 * e;
    return out;
  }
  // Wingsuit: mergulhando (analógico para a frente) os braços varrem para trás e as pernas fecham, o corpo afina;
  // freando o mergulho, tudo abre por completo. Virando, o braço de dentro da curva baixa e a cabeça olha a curva.
  glidePose(dt, s) {
    const K = (r) => 1 - Math.exp(-dt * r);
    this.steerX = lerp(this.steerX, clamp(s.mx || 0, -1, 1), K(5)); this.steerY = lerp(this.steerY, clamp(s.my || 0, -1, 1), K(5));
    const x = this.steerX, dn = Math.max(this.steerY, 0), up = Math.max(-this.steerY, 0);
    const out = blend(POSES.glide, null, 0);
    for (const [A, F, sg] of [['LA', 'LF', 1], ['RA', 'RF', -1]]) {
      out[A] = [sg * (0.86 - 0.3 * dn + 0.06 * up), -0.5 - 0.3 * dn + 0.25 * up, -0.05 - 0.12 * dn + 0.08 * up];
      out[F] = [sg * (0.9 - 0.32 * dn + 0.05 * up), -0.42 - 0.32 * dn + 0.25 * up, -0.02 - 0.1 * dn];
    }
    for (const [U, L, sg] of [['LU', 'LL', 1], ['RU', 'RL', -1]]) { nudge(out, U, sg * (-0.14 * dn + 0.06 * up), 0, 0); nudge(out, L, sg * (-0.14 * dn + 0.06 * up), 0, 0); }
    nudge(out, 'RA', 0, -0.22 * x, 0); nudge(out, 'RF', 0, -0.22 * x, 0); nudge(out, 'LA', 0, 0.22 * x, 0); nudge(out, 'LF', 0, 0.22 * x, 0);
    nudge(out, 'HD', -0.3 * x, 0, 0);
    return out;
  }
  // Queda / descida para pousar. Alto e rápido: queda livre de barriga para baixo em arco (braços em W, pernas
  // dobradas para trás, cabeça erguida olhando o horizonte), com o vento sacudindo antebraços e canelas.
  // Perto do chão (ou devagar) o corpo vira em pé: olha para baixo, braços abertos se equilibrando e joelhos à frente,
  // prontos para amortecer o pouso. A mistura segue a altura sobre o chão e a velocidade de queda.
  // TURBO: mergulho de paraquedista, o corpo inclina para a frente e para baixo (uns 50° abaixo do horizonte), braços
  // colados para trás ao longo do corpo, pernas esticadas e juntas, cabeça erguida olhando para onde vai.
  // Analógico: o corpo se mexe como o de um paraquedista — para a frente os braços varrem para trás e a cabeça abaixa;
  // para trás os braços vão à frente, as pernas encolhem e o corpo se ergue (desliza de costas); para o lado o corpo
  // rola, o braço daquele lado baixa e o outro sobe, e a cabeça olha para lá.
  fallPose(dt, s) {
    const K = (r) => 1 - Math.exp(-dt * r);
    const agl = s.agl ?? 1000;
    const fast = clamp((-s.vy - 6) / 14, 0, 1), high = clamp((agl - 10) / 22, 0, 1);
    this.fallMix = lerp(this.fallMix, fast * high, K(3));
    this.diveMix = lerp(this.diveMix, clamp(s.boost || 0, 0, 1) * clamp((agl - 6) / 26, 0, 1), K(3.2));
    this.steerX = lerp(this.steerX, clamp(s.mx || 0, -1, 1), K(5)); this.steerY = lerp(this.steerY, clamp(s.my || 0, -1, 1), K(5));
    const f = this.fallMix, dv = this.diveMix, t = this.t;
    const flat = Math.max(f, dv), sx = this.steerX, sf = Math.max(this.steerY, 0), sb = Math.max(-this.steerY, 0);
    const gust = clamp(-s.vy / 50, 0.25, 1), w1 = Math.sin(t * 17) * 0.07 * gust, w2 = Math.sin(t * 13.3 + 1.1) * 0.07 * gust;
    const b1 = Math.sin(t * 2.3), b2 = Math.sin(t * 1.9 + 0.8);
    const box = {
      SP: [0, 1, -0.18], HD: [0, 0.78, -0.62],
      LA: [0.86, 0.42, -0.3 + w1], LF: [0.38, 0.88, -0.25 + w2], RA: [-0.86, 0.42, -0.3 + w2], RF: [-0.38, 0.88, -0.25 + w1],
      LU: [0.24, -0.96, -0.12], LL: [0.2, -0.55 + w2, -0.8], RU: [-0.24, -0.96, -0.12], RL: [-0.2, -0.55 + w1, -0.8],
    };
    const prep = {
      SP: [0, 1, 0.1], HD: [0, 0.95, 0.32],
      LA: [0.9 + 0.05 * b1, -0.12 + 0.14 * b1, 0.12], LF: [0.85, 0.2 + 0.14 * b1, 0.3],
      RA: [-0.9 - 0.05 * b2, -0.12 + 0.14 * b2, 0.12], RF: [-0.85, 0.2 + 0.14 * b2, 0.3],
      LU: [0.14, -0.78, 0.6], LL: [0.1, -0.96, -0.25], RU: [-0.14, -0.86, 0.48], RL: [-0.1, -0.96, -0.28],
    };
    // mergulho: o vento forte faz antebraços e canelas tremerem rápido e pouco
    const g2 = clamp(-s.vy / 90, 0.3, 1), t1 = Math.sin(t * 21) * 0.05 * g2, t2 = Math.sin(t * 16.7 + 0.6) * 0.05 * g2;
    const track = {
      SP: [0, 1, 0.1], HD: [0, 0.74, -0.67],
      LA: [0.32, -0.92, -0.22 + t1], LF: [0.26, -0.95, -0.16 + t2], RA: [-0.32, -0.92, -0.22 + t2], RF: [-0.26, -0.95, -0.16 + t1],
      LU: [0.08, -1, -0.03], LL: [0.07, -1, -0.07 + t2], RU: [-0.08, -1, -0.03], RL: [-0.07, -1, -0.07 + t1],
    };
    // de barriga para baixo, o analógico para a frente já puxa um pouco para a pose de mergulho
    const out = blend(blend(prep, box, f), track, ease(clamp(dv + 0.4 * sf * f * (1 - dv), 0, 1)));
    // para trás: braços à frente, pernas encolhidas (desliza de costas)
    const bk = sb * flat * (1 - 0.6 * dv);
    nudge(out, 'LA', 0, -0.25 * bk, 0.75 * bk); nudge(out, 'RA', 0, -0.25 * bk, 0.75 * bk);
    nudge(out, 'LF', 0, -0.2 * bk, 0.7 * bk); nudge(out, 'RF', 0, -0.2 * bk, 0.7 * bk);
    nudge(out, 'LU', 0, 0.2 * bk, 0.45 * bk); nudge(out, 'RU', 0, 0.2 * bk, 0.45 * bk);
    // para o lado: o braço daquele lado baixa, o outro sobe, a cabeça olha para lá, as pernas abrem para fora
    const sd = sx * flat;
    nudge(out, 'RA', 0, -0.4 * sd, 0); nudge(out, 'RF', 0, -0.35 * sd, 0); nudge(out, 'LA', 0, 0.4 * sd, 0); nudge(out, 'LF', 0, 0.35 * sd, 0);
    nudge(out, 'HD', -0.3 * sd, 0, 0);
    for (const key of ['LU', 'LL', 'RU', 'RL']) nudge(out, key, 0.12 * sd, 0, 0);
    // perto do chão (em pé) o corpo só se inclina para onde vai
    const pr = (1 - flat) * this.steerY * 0.22;
    const boxProne = lerp(0.04, 0.85, f) + 0.16 * (sf - sb) * f + pr;
    const diveProne = 1.48 + 0.12 * clamp(-s.vy / 110, 0, 1) + 0.06 * this.steerY;
    this.fallProne = lerp(boxProne, diveProne, ease(dv));
    this.fallRoll = (Math.sin(t * 1.3) * 0.07 + Math.sin(t * 0.7 + 2) * 0.04) * (0.4 + 0.6 * f) * (1 - 0.5 * dv) + 0.34 * sd;
    this.fallLean = -0.2 * sx * (1 - flat);
    return out;
  }
  // Nado. Andando: crawl — braço entra estendido à frente, o antebraço desce (cotovelo alto) e puxa por baixo do peito
  // até a coxa, sai e volta por cima da água com o cotovelo alto e a mão solta; o tronco rola para o lado do braço que
  // puxa, a cabeça vira para respirar a cada 3 braçadas (um lado e depois o outro) e as pernas batem 6 vezes por ciclo.
  // Parado: em pé com a água nos ombros, remando com as mãos e pedalando com as pernas. Um mistura no outro pela velocidade.
  // Parado por uns segundos: deita de costas e boia, braços abertos remando de leve, pernas soltas, balançando nas ondas.
  swimPose(dt, s) {
    const sp = clamp(s.speed, 0, 6), TAU = Math.PI * 2;
    this.swimMix = lerp(this.swimMix, clamp((sp - 0.25) / 0.9, 0, 1), 1 - Math.exp(-dt * 2.5));
    const m = this.swimMix;
    this.phase += dt * TAU * lerp(0.42, 0.55 + sp * 0.12, m); // ciclos por segundo (uma braçada de cada lado por ciclo)
    const p = this.phase, uL = ((p / TAU) % 1 + 1) % 1, uR = (uL + 0.5) % 1;
    // braçada: quadros-chave de braço (A) e antebraço (F) no espaço do corpo em pé (X = esquerda, Y = cabeça, Z = peito)
    const K = SWIM_KEYS, sm = (t) => t * t * (3 - 2 * t);
    const stroke = (u, side) => {
      let i = 0; while (i < K.length - 2 && u >= K[i + 1][0]) i++;
      const a = K[i], b = K[i + 1], t = sm((u - a[0]) / (b[0] - a[0]));
      const L = (x, y) => [side * (x[0] + (y[0] - x[0]) * t), x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t];
      return [L(a[1], b[1]), L(a[2], b[2])];
    };
    const [LAc, LFc] = stroke(uL, 1), [RAc, RFc] = stroke(uR, -1);
    // pernada de 6 batidas: a coxa sobe e desce pouco, a canela dobra na subida e estica na batida
    const kp = p * 3, kick = (side, off) => [[side * 0.07, -1, 0.16 * Math.sin(kp + off)], [side * 0.05, -1, -0.12 + 0.24 * Math.sin(kp + off - 1)]];
    const [LUc, LLc] = kick(1, 0), [RUc, RLc] = kick(-1, Math.PI);
    // em pé na água: mãos remando para dentro e para fora, pernas pedalando em círculo (uma de cada vez)
    const q = p * 2, sc = Math.sin(q), pe = p * 1.7;
    const tread = {
      SP: [0, 1, 0.06], HD: [0, 1, 0.02],
      LA: [0.66, -0.42, 0.62], LF: [0.3 + 0.45 * sc, -0.18, 0.86], RA: [-0.66, -0.42, 0.62], RF: [-0.3 - 0.45 * sc, -0.18, 0.86],
      LU: [0.3, -0.72, 0.62], LL: [0.22 + 0.28 * Math.cos(pe), -0.9, -0.2 + 0.3 * Math.sin(pe)],
      RU: [-0.3, -0.72, 0.62], RL: [-0.22 - 0.28 * Math.cos(pe + Math.PI), -0.9, -0.2 + 0.3 * Math.sin(pe + Math.PI)],
    };
    const crawl = { SP: [0, 1, -0.02], HD: [0, 0.97, 0.12], LA: LAc, LF: LFc, RA: RAc, RF: RFc, LU: LUc, LL: LLc, RU: RUc, RL: RLc };
    const out = { fast: true };
    for (const key of ORDER) { const a = tread[key], b = crawl[key]; out[key] = [a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m, a[2] + (b[2] - a[2]) * m]; }
    // respiração: a cada 3 braçadas, durante a volta do braço daquele lado, o corpo rola mais e a cabeça vira
    const hk = Math.floor(p / Math.PI), v = p / Math.PI - hk;
    if (hk !== this.halfK) { this.halfK = hk; if (m > 0.5) { this.strokeN++; this.strokeSide = hk % 2 ? -1 : 1; } } // mão entrando na água (par: a esquerda)
    const breathing = hk % 3 === 0, side = hk % 2 ? 1 : -1; // meia volta par: o braço direito é o que volta por cima
    const bt = breathing ? Math.sin(Math.PI * v) ** 2 * m : 0;
    this.breath = bt; this.breathSide = side;
    // rolamento: ombro do braço que puxa desce (até ~35°), mais um pouco ao respirar
    const r = Math.sin(TAU * (uL - 0.05)) * 0.5 * m;
    this.swimRoll = -r + side * 0.2 * bt;
    this.swimProne = lerp(0.12, 1, m);
    this.swimSink = lerp(-0.42 + Math.sin(q) * 0.03, Math.sin(p * 2) * 0.025, m);
    // boiar: só depois de ficar parado; qualquer movimento desfaz logo (vira de volta para nadar)
    this.floatT = s.speed < 0.2 ? this.floatT + dt : 0;
    const want = this.floatT > 2.2 ? 1 : 0;
    this.floatMix = lerp(this.floatMix, want, 1 - Math.exp(-dt * (want ? 1.1 : 4)));
    const fl = this.floatMix;
    if (fl > 0.001) {
      const t = this.t, sc = Math.sin(t * 1.6), wv = Math.sin(t * 0.9);
      const fp = {
        SP: [0, 1, -0.04], HD: [0, 0.97, 0.22 + 0.04 * Math.sin(t * 1.1)],
        LA: [0.9, 0.3, -0.12], LF: [0.88, 0.4 + 0.12 * sc, -0.05 + 0.18 * sc], RA: [-0.9, 0.3, -0.12], RF: [-0.88, 0.4 + 0.12 * sc, -0.05 + 0.18 * sc],
        LU: [0.2, -0.98, 0.04], LL: [0.22, -0.97, -0.02 + 0.05 * wv], RU: [-0.2, -0.98, 0.04], RL: [-0.22, -0.97, -0.02 - 0.05 * wv],
      };
      for (const key of ORDER) { const a = out[key], b = fp[key]; out[key] = [a[0] + (b[0] - a[0]) * fl, a[1] + (b[1] - a[1]) * fl, a[2] + (b[2] - a[2]) * fl]; }
      this.breath *= 1 - fl;
      this.swimRoll = lerp(this.swimRoll, Math.sin(t * 0.7) * 0.07 + Math.sin(t * 1.3 + 1) * 0.03, fl);
      this.swimProne = lerp(this.swimProne, -0.88, fl);
      this.swimSink = lerp(this.swimSink, -0.03 + Math.sin(t * 1.4) * 0.025, fl);
    }
    return out;
  }
}
