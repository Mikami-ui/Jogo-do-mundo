// Personagem: humanoide articulado (modelo glTF com esqueleto) com animações capturadas de movimento real
// (parado, andando, correndo) misturadas a poses procedurais (voar, turbo, pairar, planar, nadar, pular, mortal,
// cair, pousar, pouso de super-herói, investida, acenar).
// Três personagens com o mesmo esqueleto (Mixamo): masculino (armadura), feminino e o robô clássico.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clamp, lerp } from './geo.js';
import { armorFemale, helmetFemale, proportionsFemale } from './armor.js';

const CDN = 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r170/examples/models/gltf/';
export const HEROES = {
  m: { name: 'Masculino', urls: ['assets/hero-m.glb', CDN + 'Soldier.glb'], h: 1.83, tint: 'armor', pack: 0.2 },
  f: { name: 'Feminino', urls: ['assets/hero-f.glb', CDN + 'Michelle.glb'], h: 1.7, tint: 'armorF', pack: 0.15 },
  r: { name: 'Robô', urls: ['assets/hero.glb', CDN + 'Xbot.glb'], h: 1.8, tint: 'robot', pack: 0.15 },
};
// animações de chão do robô, usadas por quem não tem as próprias (o modelo feminino só tem uma dança)
const ANIM_URLS = ['assets/anims.glb', CDN + 'Xbot.glb'];
// membros controlados: nome do osso e o osso seguinte (define a direção do membro)
const LIMBS = { SP: 'Spine1', HD: 'Head', LA: 'LeftArm', LF: 'LeftForeArm', RA: 'RightArm', RF: 'RightForeArm', LU: 'LeftUpLeg', LL: 'LeftLeg', RU: 'RightUpLeg', RL: 'RightLeg' };
const ORDER = ['SP', 'HD', 'LA', 'LF', 'RA', 'RF', 'LU', 'LL', 'RU', 'RL'];
const NEXT = { SP: 'Spine2', HD: 'HeadTop_End', LA: 'LeftForeArm', LF: 'LeftHand', RA: 'RightForeArm', RF: 'RightHand', LU: 'LeftLeg', LL: 'LeftFoot', RU: 'RightLeg', RL: 'RightFoot' };
// direções no espaço do corpo em pé: X = esquerda do personagem, Y = cabeça, Z = frente
const mirror = (p) => { const o = { ...p }; for (const k of ['A', 'F', 'U', 'L']) if (p['L' + k] && !p['R' + k]) o['R' + k] = [-p['L' + k][0], p['L' + k][1], p['L' + k][2]]; return o; };
const POSES = {
  cruise: mirror({ SP: [0, 1, -0.06], HD: [0, 0.7, -0.71], LA: [0.24, -0.96, -0.12], LF: [0.18, -0.98, -0.06], LU: [0.09, -1, -0.02], LL: [0.09, -1, -0.06] }),
  turbo: mirror({ SP: [0, 1, -0.05], HD: [0, 0.62, -0.78], LA: [0.13, 1, 0.1], LF: [0.05, 1, 0.08], LU: [0.07, -1, -0.02], LL: [0.07, -1, -0.04] }),
  // voo de super-herói: um braço à frente (punho fechado), o outro junto ao corpo
  hero: { SP: [0, 1, -0.05], HD: [0, 0.66, -0.75], RA: [-0.1, 1, 0.12], RF: [-0.04, 1, 0.1], LA: [0.22, -0.96, -0.1], LF: [0.16, -0.98, -0.04], LU: [0.07, -1, -0.02], LL: [0.07, -1, -0.05], RU: [-0.05, -1, 0.06], RL: [-0.04, -0.94, -0.33] },
  glide: mirror({ SP: [0, 1, -0.1], HD: [0, 0.68, -0.73], LA: [0.86, -0.5, -0.05], LF: [0.9, -0.42, -0.02], LU: [0.33, -0.94, -0.03], LL: [0.3, -0.95, -0.08] }),
  hover: { SP: [0, 1, 0.04], HD: [0, 1, 0.1], LA: [0.24, -0.96, 0.06], LF: [0.2, -0.88, 0.42], RA: [-0.24, -0.96, 0.06], RF: [-0.2, -0.88, 0.42], LU: [0.1, -0.95, 0.3], LL: [0.07, -0.86, -0.5], RU: [-0.12, -0.99, 0.04], RL: [-0.1, -0.98, -0.16] },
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
    this.ready = false; this.t = 0; this.w = 0; this.prone = 0; this.cur = {}; this.phase = 0; this.waveT = 0;
    this.flipT = 0; this.flipDur = 0.62; this.roll = 0; this.sink = 0; this.swimMix = 0; this.swimRoll = 0; this.swimSink = 0; this.swimProne = 1; this.breath = 0; this.breathSide = 1; this.strokeN = 0; this.strokeSide = 1; this.halfK = 0; this.superT = 0; this.dashT = 0; this.rollT = 0; this.popT = 1; this.lean = 0; this.crouch = 0; this.spin = 0; this.floatT = 0; this.floatMix = 0; this.fallMix = 0; this.fallProne = 0; this.fallRoll = 0;
    this.handL = new THREE.Vector3(); this.handR = new THREE.Vector3();
    this.colors = { suit: '#1c3f9e', acc: '#ff6a1a', wing: '#eeeeee' };
    this.q1 = new THREE.Quaternion(); this.q2 = new THREE.Quaternion(); this.mq = new THREE.Quaternion(); this.v1 = new THREE.Vector3(); this.v2 = new THREE.Vector3();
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
      for (const k of ORDER) this.cur[k] = new THREE.Vector3(0, k === 'SP' || k === 'HD' ? 1 : -1, 0);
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
    const gltf = await loadFirst(def.urls);
    if (!gltf) return null;
    const model = gltf.scene;
    const body = new THREE.Group(); body.add(model);
    const bones = {};
    model.traverse((o) => {
      if (o.isBone || /^mixamorig/.test(o.name)) bones[o.name.replace(/^mixamorig:?/, '')] = o; // pontas (HeadTop_End) podem não ser ossos da pele
      if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; }
    });
    if (!bones.Hips || !bones.HeadTop_End || !bones.LeftToeBase) return null;
    // personagem feminina: cabeça menor e ombros mais largos (o modelo é de desenho; com o capacete ficava cabeçuda)
    if (def.tint === 'armorF') proportionsFemale(model, bones);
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
    // materiais
    const mats = { suit: [], acc: [], tint: [], visor: [] };
    let AF = null; // armadura feminina (placas tiradas da própria malha)
    if (def.tint === 'armorF') model.traverse((o) => { if (o.isSkinnedMesh && !AF) AF = armorFemale(o, bones, def.h, { suit: this.uSuit, acc: this.uAcc }); });
    model.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material;
      if (def.tint === 'robot') { const joints = /Joints/i.test(m.name); m.roughness = joints ? 0.35 : 0.5; m.metalness = joints ? 0.3 : 0.12; (joints ? mats.acc : mats.suit).push(m); return; }
      if (/visor/i.test(m.name + o.name)) { m.metalness = 0.6; m.roughness = 0.2; mats.visor.push(m); return; }
      if (def.tint === 'armorF' && AF) { m.metalness = 0.3; m.roughness = 0.5; m.onBeforeCompile = AF.compile; m.customProgramCacheKey = () => 'hero-armorF'; mats.tint.push(m); return; }
      m.metalness = def.tint === 'armor' ? 0.35 : Math.min(m.metalness ?? 0, 0.1); m.roughness = def.tint === 'armor' ? 0.45 : 0.62;
      const glsl = TINT_GLSL[def.tint] || TINT_GLSL.pants;
      m.onBeforeCompile = (sh) => { sh.uniforms.uSuit = this.uSuit; sh.fragmentShader = 'uniform vec3 uSuit;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n' + glsl); };
      m.customProgramCacheKey = () => 'hero-' + def.tint;
      mats.tint.push(m);
    });
    // pose de descanso de cada membro: rotação e direção no espaço do pai
    const rest = {};
    for (const k of ORDER) {
      const b = bones[LIMBS[k]], child = bones[NEXT[k]];
      rest[k] = { bone: b, q: b.quaternion.clone(), dir: child.position.clone().normalize().applyQuaternion(b.quaternion) };
    }
    // tronco e ombros na pose de descanso (retos): nas poses procedurais eles saem da animação de parado, que é torta
    // (peso numa perna, um ombro mais baixo) — os braços saíam de ombros desnivelados e a mochila ficava de lado
    const neutral = ['Hips', 'Spine', 'Spine2', 'Neck', 'LeftShoulder', 'RightShoulder'].filter((n) => bones[n]).map((n) => ({ bone: bones[n], q: bones[n].quaternion.clone() }));
    const mixer = new THREE.AnimationMixer(model);
    const act = {};
    for (const n of ['idle', 'walk', 'run']) {
      if (!clips[n]) continue;
      const a = mixer.clipAction(clips[n]); a.play(); a.setEffectiveWeight(n === 'idle' ? 1 : 0); act[n] = a;
    }
    // acessórios: mochila-jato nas costas (posta no espaço do corpo, vale para qualquer esqueleto) e chamas nas pernas
    const accMat = new THREE.MeshStandardMaterial({ color: this.colors.acc, emissive: this.colors.acc, emissiveIntensity: 0.9 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x23272f, roughness: 0.4, metalness: 0.5 });
    const pack = new THREE.Group();
    pack.add(new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.1), dark));
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.035, 0.11), accMat); strip.position.y = 0.1; pack.add(strip);
    for (const sx of [-1, 1]) {
      const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.1, 10), dark); noz.position.set(sx * 0.075, -0.2, 0); pack.add(noz);
      const glow = new THREE.Mesh(new THREE.CircleGeometry(0.03, 10), accMat); glow.rotation.x = Math.PI / 2; glow.position.set(sx * 0.075, -0.251, 0); pack.add(glow);
    }
    body.updateMatrixWorld(true);
    const sp = bones.Spine2, at = new THREE.Matrix4().compose(wp(sp).add(new THREE.Vector3(0, 0.06, -def.pack)), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
    sp.matrixWorld.clone().invert().multiply(at).decompose(pack.position, pack.quaternion, pack.scale);
    sp.add(pack);
    if (def.tint === 'armorF' && AF) helmetFemale(bones, mats, accMat);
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
    return { kind, body, model, bones, mats, rest, neutral, mixer, act, flames, accMat };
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
  superLand() { this.superT = 0.75; }
  dash(air) { if (air) this.rollT = 0.5; else this.dashT = 0.32; }
  // s: { mode, speed (horizontal m/s), vy, air (fora do chão), turbo 0..1, hover, landing 0..1, turn (rad/s),
  //      descend (descendo para pousar), agl (altura sobre o chão, m) }
  animate(dt, s) {
    this.t += dt;
    if (!this.ready) { this.fallback?.animate(dt, { fly: s.mode === 'walk' || s.mode === 'swim' ? 0 : s.hover ? 0.5 : 1, upright: s.hover, spread: s.mode === 'glide' ? 1 : 0.5, walk: s.mode === 'walk' ? s.speed : 0, boost: s.turbo, flutter: 0.5 }); if (this.fallback) { this.handL.copy(this.fallback.handL); this.handR.copy(this.fallback.handR); } return; }
    const C = this.C;
    const k = (r) => 1 - Math.exp(-dt * r);
    const ground = s.mode === 'walk' && !s.air;
    this.flipT = Math.max(0, this.flipT - dt); this.dashT = Math.max(0, this.dashT - dt); this.rollT = Math.max(0, this.rollT - dt);
    this.superT = ground || s.landing > 0.05 ? Math.max(0, this.superT - dt) : 0;
    if (ground && s.speed > 2.5) this.superT = Math.min(this.superT, 0.12); // saiu andando: levanta logo
    if (!s.air) this.flipT = 0;
    // ---- escolhe a pose procedural e o peso dela sobre as animações de chão ----
    let pose = null, w = 0, prone = 0;
    if (s.mode === 'fly') {
      w = 1;
      if (s.descend) { pose = this.fallPose(dt, s); prone = this.fallProne; }
      else if (s.hover) { pose = POSES.hover; prone = 0.1 + clamp(s.speed / 14, 0, 1) * 0.35; }
      else { pose = s.turbo > 0.5 ? (s.speed > 600 ? POSES.turbo : POSES.hero) : POSES.cruise; prone = 1; }
    } else if (s.mode === 'glide') { pose = POSES.glide; w = 1; prone = 1; }
    else if (s.mode === 'swim') { pose = this.swimPose(dt, s); w = 1; prone = this.swimProne; }
    else if (this.superT > 0) { pose = POSES.superland; w = Math.min(1, this.superT * 5); }
    else if (s.landing > 0.05) { pose = POSES.land; w = s.landing; }
    else if (this.flipT > 0) { pose = POSES.tuck; w = 1; }
    else if (s.air && s.vy < -9) { pose = this.fallPose(dt, s); w = 1; prone = this.fallProne; }
    else if (s.air) { pose = s.vy > 1.5 ? POSES.jump : POSES.fall; w = 1; }
    else if (this.dashT > 0) { pose = POSES.dash; w = Math.min(1, this.dashT * 8); }
    this.w = lerp(this.w, w, k(pose && pose.fast ? 16 : 9)); this.prone = lerp(this.prone, prone, k(5));
    // ---- animações de chão: parado / andando / correndo ----
    const sp = ground ? s.speed : 0;
    const wWalk = clamp(sp / 1.6, 0, 1) * (1 - clamp((sp - 2.2) / 2.2, 0, 1)), wRun = clamp((sp - 2.2) / 2.2, 0, 1);
    const A = C.act;
    if (A.idle) A.idle.setEffectiveWeight(lerp(A.idle.getEffectiveWeight(), 1 - wWalk - wRun, k(10)));
    if (A.walk) { A.walk.setEffectiveWeight(lerp(A.walk.getEffectiveWeight(), wWalk, k(10))); A.walk.timeScale = clamp(sp / 1.45, 0.6, 1.5); }
    if (A.run) { A.run.setEffectiveWeight(lerp(A.run.getEffectiveWeight(), wRun, k(10))); A.run.timeScale = clamp(sp / 5.2, 0.75, 1.9); }
    C.mixer.update(dt);
    // ---- corpo inteiro: deitar no voo, inclinar ao correr e nas curvas, mortal, rolamento, agachar no pouso ----
    const runLean = ground ? clamp((sp - 6) / 30, 0, 0.32) + (this.dashT > 0 ? 0.25 : 0) : 0;
    this.lean = lerp(this.lean, ground ? clamp(-(s.turn || 0) * sp * 0.035, -0.3, 0.3) : 0, k(8));
    let fx = 0;
    if (this.flipT > 0) { const u = 1 - this.flipT / this.flipDur; fx = -Math.PI * 2 * ease(u); }
    this.tilt.rotation.x = -Math.PI / 2 * this.prone - runLean + fx;
    this.spin = this.rollT > 0 ? Math.PI * 2 * ease(1 - this.rollT / 0.5) : 0;
    this.tilt.rotation.z = this.lean + this.spin;
    // nado: o tronco rola em volta do próprio eixo a cada braçada e, parado, o corpo afunda até os ombros
    // na queda o corpo balança devagar em volta do próprio eixo, como quem se equilibra no vento
    const swimming = s.mode === 'swim', falling = (s.mode === 'fly' && s.descend) || (s.air && s.vy < -9);
    if (!falling) this.fallMix = lerp(this.fallMix, 0, k(4));
    this.roll = lerp(this.roll, swimming ? this.swimRoll : falling ? this.fallRoll : 0, k(swimming ? 14 : 6));
    this.sink = lerp(this.sink, swimming ? this.swimSink : 0, k(4));
    this.tilt.rotation.y = this.roll;
    this.crouch = lerp(this.crouch, this.superT > 0 ? 0.5 : 0, k(this.superT > 0 ? 30 : 7));
    this.tilt.position.y = -this.crouch + this.sink;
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
      const flut = Math.sin(this.t * 23) * 0.02 * clamp(s.speed / 60, 0, 1);
      if (pose || this.w > 0.003) for (const N of C.neutral) N.bone.quaternion.slerp(N.q, this.w);
      for (const key of ORDER) {
        let target = pose && pose[key], wt = this.w;
        if (waving && (key === 'RA' || key === 'RF')) { target = key === 'RA' ? POSES.wave.RA : [-0.3 + Math.sin(this.t * 9) * 0.38, 0.9, 0.12]; wt = Math.max(wt, Math.min(1, this.waveT * 3, (2.4 - this.waveT) * 4)); }
        if (!target || wt < 0.003) continue;
        const c = this.cur[key];
        this.v1.set(target[0], target[1], target[2]).normalize();
        if (key[1] === 'A' || key[1] === 'U') this.v1.z += flut * (key[0] === 'L' ? 1 : -1);
        c.lerp(this.v1, k(pose && pose.fast ? 22 : 9)).normalize();
        const R = C.rest[key];
        R.bone.parent.getWorldQuaternion(this.q1).invert();
        this.v2.copy(c).applyQuaternion(this.mq).applyQuaternion(this.q1);
        this.q2.setFromUnitVectors(R.dir, this.v2).multiply(R.q);
        R.bone.quaternion.slerp(this.q2, wt);
      }
    }
    // nado: a cabeça gira para o lado na hora de respirar
    if (s.mode === 'swim' && this.breath > 0.01 && C.bones.Head) C.bones.Head.rotateY(-this.breath * this.breathSide * 1.1 * this.w);
    // chamas do turbo
    for (const f of C.flames) { f.material.opacity = s.turbo * (0.55 + Math.random() * 0.4); f.scale.set(f.baseScale, f.baseScale * (0.5 + s.turbo * (1.1 + Math.random() * 0.8)), f.baseScale); f.visible = s.turbo > 0.02; }
    C.accMat.emissiveIntensity = 0.9 + s.turbo * 1.6 + Math.sin(this.t * 3) * 0.1;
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
      this.wingGeo.attributes.position.needsUpdate = true; this.wingGeo.computeVertexNormals();
    }
  }
  // Queda / descida para pousar. Alto e rápido: queda livre de barriga para baixo em arco (braços em W, pernas
  // dobradas para trás, cabeça erguida olhando o horizonte), com o vento sacudindo antebraços e canelas.
  // Perto do chão (ou devagar) o corpo vira em pé: olha para baixo, braços abertos se equilibrando e joelhos à frente,
  // prontos para amortecer o pouso. A mistura segue a altura sobre o chão e a velocidade de queda.
  fallPose(dt, s) {
    const fast = clamp((-s.vy - 6) / 14, 0, 1), high = clamp(((s.agl ?? 1000) - 10) / 22, 0, 1);
    this.fallMix = lerp(this.fallMix, fast * high, 1 - Math.exp(-dt * 3));
    const f = this.fallMix, t = this.t;
    const gust = clamp(-s.vy / 50, 0.25, 1), w1 = Math.sin(t * 17) * 0.07 * gust, w2 = Math.sin(t * 13.3 + 1.1) * 0.07 * gust;
    const b1 = Math.sin(t * 2.3), b2 = Math.sin(t * 1.9 + 0.8);
    const dive = {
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
    const out = {};
    for (const key of ORDER) { const a = prep[key], b = dive[key]; out[key] = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; }
    this.fallProne = lerp(0.04, 0.85, f);
    this.fallRoll = (Math.sin(t * 1.3) * 0.07 + Math.sin(t * 0.7 + 2) * 0.04) * (0.4 + 0.6 * f);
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
