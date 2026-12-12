// Atlas — explorador do mundo real em 3D.
import * as THREE from 'three';
import { mountUI, reportError } from './ui.js';
import { Frame, DEG, RE, clamp, lerp, smooth, sunPosition, moonPosition, sunDirLocal, speedOfSound, dayOfYear } from './geo.js';
import { sunTransmitJS, skyRadianceJS } from './atmosphere.js';
import { Terrain, IMAGERY, altOffset } from './terrain.js';
import { Globe, Sky } from './globe.js';
import { Clouds, Precip, CloudDeck } from './clouds.js';
import { Avatar, Player, CameraRig, BOOSTS } from './player.js';
import { Hero, HEROES } from './hero.js';
import { Effects } from './effects.js';
import { Post } from './post.js';
import { Buildings } from './buildings.js';
import { World } from './world.js';
import { Trees } from './trees.js';
import { NightLights } from './nightlights.js';
import { getTextures } from './textures.js';
import { Physics } from './collision.js';
import { Objectives, OBJECTIVE_TYPES } from './objectives.js';
import { Landmarks } from './landmarks.js';
import { Game, fmtTime as fmtDur } from './game.js';
import { MiniMap, WorldMap, setMapAccent } from './map.js';
import { lonToMx, latToMy } from './geo.js';
import { WMO, WEATHER_PRESETS, fetchWeather, reverseGeocode, searchPlaces, Sound } from './services.js';

mountUI(); // monta a interface antes de qualquer outra coisa (não depende do HTML da página)
const $ = (id) => document.getElementById(id);

// ---------------- lugares ----------------
const PLACES = [
  { n: 'Chamonix-Mont-Blanc', s: 'Alpes franceses, de frente para o Mont Blanc', lat: 45.931, lon: 6.877, alt: 1700, tgt: [45.8327, 6.8652, 0], tag: 'ALPES' },
  { n: 'Rio de Janeiro', s: 'Baía de Botafogo e o Pão de Açúcar', lat: -22.937, lon: -43.181, alt: 450, tgt: [-22.9495, -43.1562, 0], tag: 'BRASIL' },
  { n: 'Grand Canyon', s: 'Arizona, EUA — 1.800 m de cânion', lat: 36.050, lon: -112.110, alt: 2500, tgt: [36.095, -112.100, -300], tag: 'EUA' },
  { n: 'Monte Everest', s: 'Himalaia, o teto do mundo (8.849 m)', lat: 27.955, lon: 86.860, alt: 7600, tgt: [27.9881, 86.9252, 0], tag: 'NEPAL' },
  { n: 'Fiorde de Geiranger', s: 'Noruega — paredões e cachoeiras', lat: 62.112, lon: 7.020, alt: 700, tgt: [62.1006, 7.2059, 0], tag: 'NORUEGA' },
  { n: 'Yosemite', s: 'El Capitan e Half Dome', lat: 37.7155, lon: -119.677, alt: 1650, tgt: [37.7460, -119.5333, 0], tag: 'EUA' },
  { n: 'Monte Fuji', s: 'Japão — o vulcão sagrado', lat: 35.300, lon: 138.670, alt: 3300, tgt: [35.3628, 138.7308, 0], tag: 'JAPÃO' },
  { n: 'Torres del Paine', s: 'Patagônia chilena', lat: -51.000, lon: -72.960, alt: 1600, tgt: [-50.9423, -72.9606, 0], tag: 'CHILE' },
  { n: 'Machu Picchu', s: 'Andes peruanos', lat: -13.172, lon: -72.537, alt: 2750, tgt: [-13.1643, -72.5450, 0], tag: 'PERU' },
  { n: 'Dolomitas', s: 'Tre Cime di Lavaredo, Itália', lat: 46.600, lon: 12.270, alt: 2700, tgt: [46.6178, 12.2954, 0], tag: 'ITÁLIA' },
  { n: 'Nova York', s: 'Manhattan e o Central Park', lat: 40.752, lon: -73.988, alt: 420, tgt: [40.7828, -73.9654, 0], tag: 'EUA' },
  { n: 'Lençóis Maranhenses', s: 'Dunas e lagoas no Maranhão', lat: -2.660, lon: -42.960, alt: 300, tgt: [-2.6833, -42.9380, 0], tag: 'BRASIL' },
  { n: 'Islândia — Landmannalaugar', s: 'Montanhas coloridas e vulcões', lat: 64.000, lon: -19.050, alt: 1100, tgt: [63.9706, -19.0806, 0], tag: 'ISLÂNDIA' },
  { n: 'Dubai', s: 'Burj Khalifa e o deserto', lat: 25.180, lon: 55.240, alt: 700, tgt: [25.1970, 55.2741, 400], tag: 'EAU' },
  { n: 'Kilimanjaro', s: 'O teto da África', lat: -3.130, lon: 37.300, alt: 6200, tgt: [-3.0764, 37.3540, 0], tag: 'TANZÂNIA' },
  { n: 'Paris', s: 'Torre Eiffel, o Sena e os bulevares', lat: 48.845, lon: 2.277, alt: 420, tgt: [48.8583, 2.2945, 150], tag: 'FRANÇA' },
  { n: 'Londres', s: 'Big Ben, London Eye e o Tâmisa', lat: 51.492, lon: -0.135, alt: 380, tgt: [51.5007, -0.1246, 50], tag: 'REINO UNIDO' },
  { n: 'Pirâmides de Gizé', s: 'Quéops, Quéfren e Miquerinos', lat: 29.962, lon: 31.118, alt: 420, tgt: [29.9792, 31.1342, 70], tag: 'EGITO' },
  { n: 'Tóquio', s: 'Tokyo Skytree e o rio Sumida', lat: 35.690, lon: 139.790, alt: 600, tgt: [35.7101, 139.8107, 300], tag: 'JAPÃO' },
  { n: 'Órbita da Terra', s: 'Comece a 400 km de altitude', lat: -12, lon: -48, alt: 400000, hd: 90, spd: 7600, tag: 'ESPAÇO' },
];

// ---------------- ajustes ----------------
const DEFAULTS = { now: true, hour: 12, ts: '1', season: 'auto', weather: 'live', quality: 'auto', img: 'esri', chao: 'cores', suit: '#1c3f9e', acc: '#ff6a1a', helmet: '#eeeeee', trail: '#ffffff', ui: '#2fe37a', char: 'm', full: true, boost: 1, bld: true, lbl: true, snd: true, inv: false, blur: true, sens: 1 };
let S = { ...DEFAULTS };
try { S = { ...DEFAULTS, ...JSON.parse(localStorage.getItem('jdm-settings') || '{}') }; } catch (e) { /* sem storage */ }
const saveS = () => { try { localStorage.setItem('jdm-settings', JSON.stringify(S)); } catch (e) { /* ok */ } };

// ---------------- renderer ----------------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, 1, 0.3, 4e7);
const post = new Post(renderer);
let pixelRatio = 1;
// qualidade em uso: a escolhida, ou — no modo automático — a que o aparelho aguenta (começa pela do tipo de aparelho)
let safeMode = false;
try { safeMode = localStorage.getItem('jdm-safe') === '1'; } catch (e) { /* ok */ }
let Q = safeMode ? 'baixa' : S.quality === 'auto' ? (matchMedia('(pointer: coarse)').matches ? 'media' : 'alta') : S.quality;
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  try { localStorage.setItem('jdm-safe', '1'); } catch (er) { /* ok */ }
  reportError(new Error('O aparelho ficou sem memória de vídeo. Toque em Recarregar: o jogo volta na qualidade Baixa.'));
});
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  const maxPR = { baixa: 1, media: 1.5, alta: 2 }[Q];
  pixelRatio = Math.min(window.devicePixelRatio || 1, maxPR);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(w, h, false);
  post.setSize(w, h, pixelRatio);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

// ---------------- uniforms globais ----------------
const G = {
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunI: { value: 20 }, uHaze: { value: 1 }, uAmbient: { value: new THREE.Vector3(0.2, 0.25, 0.35) },
  uOvercast: { value: 0 }, uCamAlt: { value: 1000 }, uCamLL: { value: new THREE.Vector2() }, uMaxDist: { value: 3e5 },
  uDetail: { value: getTextures().detail },
  uSnowLine: { value: 3000 }, uAutumn: { value: 0 }, uWinter: { value: 0 }, uMoon: { value: new THREE.Vector3() }, uTime: { value: 0 },
  uFlat: { value: S.chao === 'foto' ? 0 : 1 }, uFlatD: { value: new THREE.Vector2(1500, 5000) }, // chão em cores lisas até 1,5 km, foto a partir de 5 km
  uLights: { value: null }, uLightsBox: { value: new THREE.Vector4() }, uLightsOn: { value: 0 }, // luzes das cidades à noite (foto noturna da NASA)
  uMoonDir: { value: new THREE.Vector3(0, -1, 0) }, uSouth: { value: 0 }, // lua no céu (posição real; a fase sai da luz do sol)
  uCirrus: { value: 0 }, uCloudOff: { value: new THREE.Vector2() }, // cirros (véus altos) e quanto o vento levou as nuvens (m)
  uWindS: { value: 3 }, uWet: { value: 0 }, // vento do lugar (m/s) e chão molhado de chuva (0–1)
  uFrozen: { value: 0 }, // lagos e rios congelados (0–1): a água do mapa e o chão-água do relevo
  // cor da água (linear): mar azul claro; água doce (lago, lagoa, rio) verde de lagoa
  uSeaCol: { value: new THREE.Vector3(0.035, 0.14, 0.27) }, uFreshCol: { value: new THREE.Vector3(0.06, 0.12, 0.075) },
};
const nightLights = new NightLights(G);
const NIGHT = { moon: [0.030, 0.042, 0.080] }; // luar (luz ambiente da noite)

const frame = new Frame(45.9, 6.86);
const terrain = new Terrain(renderer, scene, frame, G);
const globe = new Globe(scene, G);
const sky = new Sky(scene, G);
const clouds = new Clouds(scene, G, frame);
const deck = new CloudDeck(scene, G); // céu encoberto (nublado, chuva, tempestade): camada contínua
const precip = new Precip(scene);
const effects = new Effects(scene);
const buildings = new Buildings(scene, frame, terrain);
const world = new World(scene, frame, terrain, G, camera);
const trees = new Trees(renderer, scene, frame, G); // Etapa 3: árvores com tronco, galhos e folhas; de longe, cartões
terrain.trees = trees; world.trees = trees;
const avatar = new Hero(new Avatar(), S.char); scene.add(avatar.root);
const player = new Player();
const rig = new CameraRig(camera);
const sound = new Sound();

const sunLight = new THREE.DirectionalLight(0xffffff, 3); scene.add(sunLight); scene.add(sunLight.target);
const hemi = new THREE.HemisphereLight(0x8899bb, 0x443322, 1); scene.add(hemi);
scene.fog = new THREE.FogExp2(0x9fb3c8, 0.00002);

// sombras do sol: mapa único que acompanha o jogador; só objetos relevantes projetam (casas, árvores próximas, postes, personagem)
const SHADOW = { baixa: null, media: { size: 1024, range: 55, type: THREE.PCFShadowMap }, alta: { size: 2048, range: 110, type: THREE.PCFSoftShadowMap } };
Object.assign(G, { uShadowMap: { value: null }, uShadowMatrix: { value: sunLight.shadow.matrix }, uShadowOn: { value: 0 }, uShadowTexel: { value: 1 / 1024 } });
const physics = new Physics(frame);
world.physics = physics; terrain.physics = physics; player.phys = physics; rig.phys = physics;
terrain.treeFilter = (x, z, gap) => world.treeOk(x, z, gap);
terrain.treeClass = (x, z) => world.treeClass(x, z); // mata, parque, lavoura… pelo mapa
world.onCellBuilt = (c, ax, az, size) => terrain.refreshTrees(ax, az, size); // refaz as árvores dali já sabendo onde há rua e casa
function applyQuality() {
  terrain.setQuality(Q);
  world.setQuality(Q);
  world.radius = 1; world.bDist = { baixa: 200, media: 380, alta: 650 }[Q]; world.pDist = { baixa: 110, media: 190, alta: 300 }[Q]; // distâncias medidas até a borda do quarteirão
  const sh = SHADOW[Q];
  renderer.shadowMap.enabled = !!sh; sunLight.castShadow = !!sh;
  if (sh) {
    renderer.shadowMap.type = sh.type;
    sunLight.shadow.mapSize.set(sh.size, sh.size); sunLight.shadow.map?.dispose(); sunLight.shadow.map = null;
    const cam = sunLight.shadow.camera; cam.left = -sh.range; cam.right = sh.range; cam.top = sh.range; cam.bottom = -sh.range; cam.near = 5; cam.far = 600; cam.updateProjectionMatrix();
    sunLight.shadow.bias = -0.0008; sunLight.shadow.normalBias = 0.25;
    G.uShadowTexel.value = 1 / sh.size;
  } else { G.uShadowOn.value = 0; G.uShadowMap.value = null; }
  terrain.shadowRange = sh ? sh.range : 0;
  trees.setQuality(Q, !!sh); terrain.treeDist = trees.farR;
  scene.traverse((o) => { if (o.material) for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.needsUpdate = true; });
  post.mat.uniforms.uSamples.value = Q === 'baixa' ? 1 : Q === 'media' ? 6 : 10;
  resize();
}
// modo automático: se o jogo ficar abaixo de 24 quadros por segundo por alguns segundos, desce um nível
renderer.info.autoReset = false;
const stats = { calls: 0, tris: 0, ms: 0 }; // chamadas de desenho, triângulos e tempo de CPU por quadro
let slowT = 0;
function autoQuality(dt, fpsNow) {
  if (S.quality !== 'auto' || Q === 'baixa' || !playing || menuOpen || terrain.loading > 40) { slowT = 0; return; }
  slowT = fpsNow < 24 ? slowT + dt : Math.max(0, slowT - dt * 2);
  if (slowT > 5) { slowT = 0; Q = Q === 'alta' ? 'media' : 'baixa'; applyQuality(); toast('Qualidade ajustada: ' + (Q === 'media' ? 'Média' : 'Baixa')); }
}
terrain.imgSrc = S.img;
applyQuality();
buildings.on = false; world.on = S.bld; world.labelsOn = S.lbl;
sound.setOn(S.snd);

// ---------------- estado ----------------
let playing = false, menuOpen = false, photoReq = false;
let simUtc = Date.now(), hourOffsetMs = 0;
let weather = { ...WEATHER_PRESETS.clear, live: false };
let liveWeather = null, wxPos = null, wxT = -1e9;
let place = { name: '', sub: '' }, geoPos = null, geoT = -1e9, geoBusy = false;
let atmoT = 0, lightningT = 5, flash = 0, exposure = 1, stormK = 0;
let arriving = false, arriveT = 0, spawnMin = 250, aimTarget = null, relAlt = null, skyAgl = null;
const LIFT = 0.18; // chegada olhando para o lugar: ele fica um pouco acima do meio da tela (o personagem não tapa)
const env = { light: 1, humidity: 0.5, snowy: false, pr: 1 };
const amb = [0.2, 0.25, 0.35], sunT = [1, 1, 1];

// ---------------- entrada ----------------
// Analógico (ou WASD) = direção do movimento, relativa à câmera. Outro lado da tela (ou mouse/setas) = visão.
const keys = new Set(), pressed = new Set();
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const take = (...names) => { let r = false; for (const n of names) if (pressed.delete(n)) r = true; return r; };
const inp = {
  mx: 0, my: 0, up: 0, turbo: false, brake: false, stickX: 0, stickY: 0, tTurbo: false, tBrake: false,
  fly() { return take('KeyF', 'fly'); },
  glide() { return take('KeyX', 'glide'); },
  jump() { return take('Space', 'jump'); },
  dash() { return take('KeyV', 'dash'); },
};
function setBoost(i, quiet) {
  player.boost = clamp(i, 0, BOOSTS.length - 1); S.boost = player.boost; saveS();
  setLbl('t-level', 'BOOST ' + (player.boost + 1));
  if (!quiet) { toast(`Boost ${player.boost + 1}: ${BOOSTS[player.boost].name}`); sound.boostLevel(player.boost); }
}
// rótulo dos botões de toque: só troca quando muda (com uma animaçãozinha); o texto fica num <span> para não apagar
// o efeito de toque que está dentro do botão
function setLbl(id, txt) {
  const b = $(id); if (b.dataset.l === txt) return;
  const first = b.dataset.l == null; b.dataset.l = txt;
  let sp = b.querySelector('.tl'); if (!sp) { b.textContent = ''; sp = document.createElement('span'); sp.className = 'tl'; b.appendChild(sp); }
  sp.textContent = txt;
  if (!first) { b.classList.remove('lbl'); void b.offsetWidth; b.classList.add('lbl'); }
}
let lastShift = -1e9, lastTurbo = -1e9, lastTouch = 0;
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (!keys.has(e.code)) pressed.add(e.code);
  if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && !e.repeat) { const n = e.timeStamp; if (n - lastShift < 320) pressed.add('dash'); lastShift = n; } // Shift duas vezes: investida (hora do toque, não de quando o quadro tratou)
  keys.add(e.code);
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
  if (e.code === 'KeyM' || e.code === 'Escape') { if (playing) toggleMenu(); }
  if (!playing) return;
  if (/^Digit[1-6]$/.test(e.code)) setBoost(+e.code.slice(5) - 1);
  if (e.code === 'KeyC') toast(rig.next());
  if (e.code === 'KeyG') avatar.wave();
  if (e.code === 'KeyE' && !menuOpen && player.mode !== 'fly') objectives.interact();
  else if (e.code === 'KeyE' && !menuOpen && player.hover) objectives.interact();
  if (e.code === 'KeyP') photoReq = true;
  if (e.code === 'KeyR' && !menuOpen) game.startRings();
  if (e.code === 'KeyT') { hourOffsetMs += 3600000; toast('+1 hora'); }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());
canvas.addEventListener('click', () => { if (playing && !isTouch && !menuOpen) canvas.requestPointerLock?.(); });
const lookSign = () => (S.inv ? -1 : 1);
document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas) return;
  rig.turn(e.movementX * 0.0026 * S.sens, e.movementY * 0.0026 * S.sens * lookSign());
});
// toque: analógico na metade esquerda; arrastar em qualquer ponto da direita (inclusive sobre os botões) gira a visão
const stick = $('stick'), knob = $('stick-knob');
let stickId = null, stickO = null;
const looks = new Map();
const lookMove = (e) => {
  for (const t of e.changedTouches) {
    const p = looks.get(t.identifier); if (!p) continue;
    rig.turn((t.clientX - p.x) * 0.0058 * S.sens, (t.clientY - p.y) * 0.0048 * S.sens * lookSign());
    p.x = t.clientX; p.y = t.clientY;
  }
};
const lookEnd = (e) => { for (const t of e.changedTouches) looks.delete(t.identifier); };
canvas.addEventListener('touchstart', (e) => {
  e.preventDefault(); sound.init();
  for (const t of e.changedTouches) {
    if (t.clientX < window.innerWidth * 0.45 && stickId === null) {
      stickId = t.identifier; stickO = { x: t.clientX, y: t.clientY };
      stick.style.left = t.clientX + 'px'; stick.style.top = t.clientY + 'px'; stick.classList.add('on');
    } else looks.set(t.identifier, { x: t.clientX, y: t.clientY });
  }
}, { passive: false });
canvas.addEventListener('touchmove', (e) => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (t.identifier !== stickId) continue;
    let dx = t.clientX - stickO.x, dy = t.clientY - stickO.y;
    const r = Math.hypot(dx, dy), R = 58;
    if (r > R) { dx *= R / r; dy *= R / r; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const mag = Math.min(r / R, 1), dead = 0.12, g = mag < dead ? 0 : (mag - dead) / (1 - dead) / Math.max(mag, 1e-3);
    inp.stickX = (dx / R) * g; inp.stickY = (-dy / R) * g;
  }
  lookMove(e);
}, { passive: false });
const endTouch = (e) => {
  for (const t of e.changedTouches) if (t.identifier === stickId) { stickId = null; inp.stickX = inp.stickY = 0; knob.style.transform = ''; stick.classList.remove('on'); }
  lookEnd(e);
};
canvas.addEventListener('touchend', endTouch); canvas.addEventListener('touchcancel', endTouch);
const btn = (id, down, up) => {
  const b = $(id);
  const d = (e) => {
    e.preventDefault(); if (e.type === 'mousedown' && Date.now() - lastTouch < 800) return; // toque já tratado (o navegador repete como clique)
    b.classList.add('down'); sound.init(); down(e);
    const r = document.createElement('i'); r.className = 'rip'; b.appendChild(r); setTimeout(() => r.remove(), 460); // onda do toque
    if (e.changedTouches) { try { navigator.vibrate?.(8); } catch (er) { /* sem vibração */ } for (const t of e.changedTouches) looks.set(t.identifier, { x: t.clientX, y: t.clientY }); }
  };
  const u = (e) => { e.preventDefault(); if (e.changedTouches) lastTouch = Date.now(); b.classList.remove('down'); up?.(); if (e.changedTouches) lookEnd(e); };
  b.addEventListener('touchstart', d, { passive: false }); b.addEventListener('touchmove', (e) => { e.preventDefault(); lookMove(e); }, { passive: false });
  b.addEventListener('touchend', u); b.addEventListener('touchcancel', u);
  b.addEventListener('mousedown', d); b.addEventListener('mouseup', u); b.addEventListener('mouseleave', (e) => { if (b.classList.contains('down')) u(e); });
};
btn('t-boost', (e) => { const n = e.timeStamp; if (n - lastTurbo < 320) pressed.add('dash'); lastTurbo = n; inp.tTurbo = true; }, () => (inp.tTurbo = false)); // dois toques rápidos: investida
btn('t-a', () => { if (player.mode === 'fly') inp.tBrake = true; else pressed.add('jump'); }, () => (inp.tBrake = false));
btn('t-fly', () => pressed.add('fly'));
btn('t-x', () => { if (player.mode === 'fly') pressed.add('glide'); else avatar.wave(); });
btn('t-level', () => setBoost((player.boost + 1) % BOOSTS.length));

function updateInput(dt) {
  const k = (c) => keys.has(c);
  inp.mx = clamp((k('KeyD') ? 1 : 0) - (k('KeyA') ? 1 : 0) + inp.stickX, -1, 1);
  inp.my = clamp((k('KeyW') ? 1 : 0) - (k('KeyS') ? 1 : 0) + inp.stickY, -1, 1);
  const ax = (k('ArrowRight') ? 1 : 0) - (k('ArrowLeft') ? 1 : 0), ay = (k('ArrowUp') ? 1 : 0) - (k('ArrowDown') ? 1 : 0);
  if (ax || ay) rig.turn(ax * 1.9 * dt, -ay * 1.3 * dt * lookSign());
  inp.turbo = k('ShiftLeft') || k('ShiftRight') || inp.tTurbo;
  inp.brake = k('KeyB') || inp.tBrake;
  inp.up = player.mode === 'fly' ? (k('Space') || k('KeyE') ? 1 : 0) - (k('KeyQ') || k('ControlLeft') ? 1 : 0) : 0;
  if (player.mode === 'fly') pressed.delete('Space');
}

// ---------------- UI ----------------
let toastT = 0;
function toast(msg, dur = 2.2) { const t = $('toast'); t.textContent = msg; t.classList.toggle('long', msg.length > 40); t.classList.add('show'); toastT = dur; }
// cada dica de controle aparece por uns 12 s no total e depois some (não fica cobrindo a tela); carregando/pousando sempre aparecem
const hintSeen = new Map();
function setHint(msg, dt = 0.1) {
  if (msg && !/Carregando|Pousando|Sem internet/.test(msg)) { const t = (hintSeen.get(msg) || 0) + dt; hintSeen.set(msg, t); if (t > 12) msg = ''; }
  const h = $('hint'); if (h.textContent !== msg && msg) h.textContent = msg; h.classList.toggle('show', !!msg);
}
function renderPlaces(el, onPick) {
  el.innerHTML = '';
  for (const p of PLACES) {
    const b = document.createElement('button'); b.className = 'place';
    b.innerHTML = `<span class="tag">${p.tag}</span><b>${p.n}</b><small>${p.s}</small>`;
    b.onclick = () => onPick(p);
    el.appendChild(b);
  }
}
async function doSearch(q, out) {
  if (!q.trim()) return;
  out.innerHTML = '<button disabled>Buscando…</button>';
  try {
    const own = landmarks.find(q).map((L) => ({ name: `${L.name}, ${L.onde}`, lat: L.lat, lon: L.lon, lm: L })); // monumentos do jogo primeiro
    let r = [];
    try { r = await searchPlaces(q); } catch (e) { if (!own.length) throw e; }
    r = own.concat(r.filter((p) => !own.some((o) => Math.hypot((p.lat - o.lat) * 111320, (p.lon - o.lon) * 111320 * Math.cos(o.lat * DEG)) < 400))).slice(0, 7);
    out.innerHTML = '';
    if (!r.length) out.innerHTML = '<button disabled>Nada encontrado.</button>';
    for (const p of r) {
      const b = document.createElement('button'); b.textContent = p.name;
      b.onclick = () => go(placeView(p));
      out.appendChild(b);
    }
  } catch (e) { out.innerHTML = '<button disabled>Não foi possível buscar agora.</button>'; }
}
// chegada olhando para o lugar (busca e "Ir até lá"): a câmera fica a v.dist metros dele, do lado v.bearing
// (rumo a partir do lugar), v.h metros acima do chão do lugar, parada no ar e já mirando nele (v.aim = altura mirada).
// Antes a busca deixava o jogador 1,5 km bem em cima do ponto, olhando para o norte: o lugar ficava fora da tela
// (ex.: "Estátua da Liberdade" mostrava só a cidade de Nova York em volta).
function viewOf(n, lat, lon, v, s = '') {
  const b = v.bearing * DEG, k = 111320;
  return { n, s, lat: lat + (Math.cos(b) * v.dist) / k, lon: lon + (Math.sin(b) * v.dist) / (k * Math.cos(lat * DEG)), alt: null, rel: v.h, spd: 0, tgt: [lat, lon, v.aim] };
}
// monumento do jogo a menos de r metros do ponto (ou null)
function landmarkNear(lat, lon, r = 400) { for (const L of landmarks.major) if (Math.hypot((lat - L.lat) * 111320, (lon - L.lon) * 111320 * Math.cos(L.lat * DEG)) < r) return L; return null; }
function placeView(p) {
  const n = p.name.split(',')[0];
  // monumento do jogo a menos de 400 m do resultado: chega na frente dele (e o nome é o do jogo, não "東京スカイツリー")
  const L = p.lm || landmarkNear(p.lat, p.lon);
  if (L) return viewOf(L.name, L.lat, L.lon, landmarks.view(L));
  // outro lugar: a distância segue o tamanho dele no mapa (estátua ou prédio ~500 m, bairro ~1 km, cidade até 4 km)
  let S = 0; if (p.bb && p.bb.length === 4) S = Math.hypot((p.bb[1] - p.bb[0]) * 111320, (p.bb[3] - p.bb[2]) * 111320 * Math.cos(p.lat * DEG));
  const D = clamp(0.35 * (S || 0) + 400, 500, 4000);
  return viewOf(n, p.lat, p.lon, { dist: D, h: 0.25 * D, aim: 0, bearing: p.lat >= 0 ? 180 : 0 });
}
renderPlaces($('places'), (p) => go(p));
renderPlaces($('menu-places'), (p) => go(p));
$('start-go').onclick = () => doSearch($('start-q').value, $('start-results'));
$('start-q').onkeydown = (e) => { if (e.key === 'Enter') doSearch(e.target.value, $('start-results')); };
$('menu-go').onclick = () => doSearch($('menu-q').value, $('menu-results'));
$('menu-q').onkeydown = (e) => { if (e.key === 'Enter') doSearch(e.target.value, $('menu-results')); };
$('start-geo').onclick = () => playHere();

// ---------------- tela inicial: menu com telas que deslizam, música e sons ----------------
const VIEWS = ['v-main', 'v-hero', 'v-places'];
function showView(id, back) {
  for (const v of VIEWS) $(v).classList.toggle('on', v === id);
  document.querySelector('.st-col').classList.toggle('wide', id === 'v-places');
  sound.init(); if (back) sound.uiClose(); else sound.uiOpen();
  startView = id;
}
let startView = 'v-main';
$('st-places').onclick = () => showView('v-places');
$('st-hero').onclick = () => showView('v-hero');
$('st-opts').onclick = () => { sound.init(); openTab('ajustes'); };
$('st-play').onclick = () => playHere();
document.querySelector('#v-hero [data-play]').onclick = () => playHere();
document.querySelectorAll('#start [data-back]').forEach((b) => (b.onclick = () => showView('v-main', true)));
document.querySelectorAll('.mbtn, .hcard, .place, .tabs button').forEach((b) => b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { sound.init(); sound.uiHover(); } }));
// o som só pode começar depois do primeiro toque na página
$('start').addEventListener('pointerdown', () => { sound.init(); if (!playing) sound.music(true); });
// personagem
let heroCard = null;
function setChar(k, quiet) {
  if (!HEROES[k]) k = 'm';
  S.char = k; saveS();
  document.querySelectorAll('.hcard').forEach((c) => { c.classList.toggle('on', c.dataset.k === k); c.classList.remove('loading'); });
  $('st-hero-name').textContent = HEROES[k].name;
  if (avatar.C?.kind !== k) { heroCard = k; document.querySelectorAll(`.hcard[data-k="${k}"]`).forEach((c) => c.classList.add('loading')); }
  avatar.setKind(k);
  if (!quiet) { sound.init(); sound.uiSelect(); }
}
document.querySelectorAll('.hcard').forEach((c) => (c.onclick = () => setChar(c.dataset.k)));
avatar.onSwap = () => {
  sound.swap();
  effects.sparkle(player.x, player.y, player.z, 50, 4.5, 0.28);
  effects.wave(player.x, player.y - 0.95, player.z, tmpV.set(0, 1, 0), 2.4, 0.6);
};
setChar(S.char, true);
// nascer no céu de onde a pessoa está: GPS do aparelho (com permissão); sem ele, a última posição conhecida; sem
// nada, a cidade principal do fuso horário do aparelho
const TZ = {
  'America/Sao_Paulo': ['São Paulo', -23.55, -46.63], 'America/Bahia': ['Salvador', -12.97, -38.5], 'America/Fortaleza': ['Fortaleza', -3.73, -38.52],
  'America/Recife': ['Recife', -8.05, -34.9], 'America/Maceio': ['Maceió', -9.66, -35.73], 'America/Belem': ['Belém', -1.46, -48.49], 'America/Manaus': ['Manaus', -3.12, -60.02],
  'America/Cuiaba': ['Cuiabá', -15.6, -56.1], 'America/Campo_Grande': ['Campo Grande', -20.45, -54.62], 'America/Porto_Velho': ['Porto Velho', -8.76, -63.9],
  'America/Rio_Branco': ['Rio Branco', -9.97, -67.81], 'America/Boa_Vista': ['Boa Vista', 2.82, -60.67], 'America/Araguaina': ['Palmas', -10.18, -48.33],
  'America/Santarem': ['Santarém', -2.44, -54.71], 'America/Noronha': ['Fernando de Noronha', -3.85, -32.42],
  'America/Argentina/Buenos_Aires': ['Buenos Aires', -34.6, -58.38], 'America/Montevideo': ['Montevidéu', -34.9, -56.16], 'America/Asuncion': ['Assunção', -25.26, -57.58],
  'America/Santiago': ['Santiago', -33.45, -70.67], 'America/Lima': ['Lima', -12.05, -77.04], 'America/Bogota': ['Bogotá', 4.71, -74.07], 'America/La_Paz': ['La Paz', -16.5, -68.15],
  'America/Caracas': ['Caracas', 10.49, -66.88], 'America/Guayaquil': ['Guayaquil', -2.19, -79.89], 'America/Mexico_City': ['Cidade do México', 19.43, -99.13],
  'America/New_York': ['Nova York', 40.71, -74.0], 'America/Chicago': ['Chicago', 41.88, -87.63], 'America/Denver': ['Denver', 39.74, -104.99], 'America/Los_Angeles': ['Los Angeles', 34.05, -118.24],
  'America/Toronto': ['Toronto', 43.65, -79.38], 'America/Vancouver': ['Vancouver', 49.28, -123.12], 'Europe/Lisbon': ['Lisboa', 38.72, -9.14], 'Europe/London': ['Londres', 51.51, -0.13],
  'Europe/Madrid': ['Madri', 40.42, -3.7], 'Europe/Paris': ['Paris', 48.86, 2.35], 'Europe/Berlin': ['Berlim', 52.52, 13.4], 'Europe/Rome': ['Roma', 41.9, 12.5],
  'Europe/Amsterdam': ['Amsterdã', 52.37, 4.9], 'Europe/Brussels': ['Bruxelas', 50.85, 4.35], 'Europe/Zurich': ['Zurique', 47.37, 8.54], 'Europe/Vienna': ['Viena', 48.21, 16.37],
  'Europe/Warsaw': ['Varsóvia', 52.23, 21.01], 'Europe/Athens': ['Atenas', 37.98, 23.73], 'Europe/Istanbul': ['Istambul', 41.01, 28.98], 'Europe/Moscow': ['Moscou', 55.76, 37.62],
  'Europe/Kyiv': ['Kiev', 50.45, 30.52], 'Europe/Kiev': ['Kiev', 50.45, 30.52], 'Europe/Stockholm': ['Estocolmo', 59.33, 18.07], 'Europe/Dublin': ['Dublin', 53.35, -6.26],
  'Africa/Luanda': ['Luanda', -8.84, 13.23], 'Africa/Maputo': ['Maputo', -25.97, 32.57], 'Africa/Lagos': ['Lagos', 6.52, 3.38], 'Africa/Cairo': ['Cairo', 30.04, 31.24],
  'Africa/Johannesburg': ['Joanesburgo', -26.2, 28.05], 'Africa/Nairobi': ['Nairóbi', -1.29, 36.82], 'Africa/Casablanca': ['Casablanca', 33.57, -7.59],
  'Asia/Tokyo': ['Tóquio', 35.68, 139.69], 'Asia/Seoul': ['Seul', 37.57, 126.98], 'Asia/Shanghai': ['Xangai', 31.23, 121.47], 'Asia/Hong_Kong': ['Hong Kong', 22.32, 114.17],
  'Asia/Singapore': ['Singapura', 1.35, 103.82], 'Asia/Bangkok': ['Bangkok', 13.76, 100.5], 'Asia/Jakarta': ['Jacarta', -6.2, 106.85], 'Asia/Manila': ['Manila', 14.6, 120.98],
  'Asia/Kolkata': ['Mumbai', 19.08, 72.88], 'Asia/Calcutta': ['Mumbai', 19.08, 72.88], 'Asia/Dubai': ['Dubai', 25.2, 55.27], 'Asia/Tehran': ['Teerã', 35.69, 51.39],
  'Asia/Karachi': ['Karachi', 24.86, 67.0], 'Asia/Riyadh': ['Riad', 24.71, 46.68], 'Asia/Jerusalem': ['Jerusalém', 31.77, 35.21], 'Australia/Sydney': ['Sydney', -33.87, 151.21],
  'Australia/Melbourne': ['Melbourne', -37.81, 144.96], 'Australia/Brisbane': ['Brisbane', -27.47, 153.03], 'Australia/Perth': ['Perth', -31.95, 115.86], 'Pacific/Auckland': ['Auckland', -36.85, 174.76],
};
function tzCity() {
  let tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { /* sem fuso */ }
  const c = TZ[tz] || ['Rio de Janeiro', -22.91, -43.2];
  return { n: c[0], lat: c[1], lon: c[2] };
}
function savedHome() { try { const h = JSON.parse(localStorage.getItem('jdm-home') || 'null'); return h && Number.isFinite(h.lat) && Number.isFinite(h.lon) ? h : null; } catch (e) { return null; } }
// posição do aparelho. Antes o limite de ~10 s contava também o tempo da pergunta "permitir localização?" na tela:
// quem demorava a responder caía na cidade do fuso. Agora, com a pergunta aberta, espera a resposta (até 40 s); o
// erro diz o motivo (bloqueada no navegador, localização do celular desligada, ou demorou)
async function locate(onAsk) {
  if (!navigator.geolocation) return { err: 'sem' };
  let st = 'prompt';
  try { st = (await navigator.permissions?.query({ name: 'geolocation' }))?.state || 'prompt'; } catch (e) { /* sem a API: pergunta */ }
  if (st === 'denied') return { err: 'negada' };
  if (st === 'prompt') onAsk?.();
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    setTimeout(() => fin({ err: 'demorou' }), st === 'granted' ? 12000 : 40000);
    try {
      navigator.geolocation.getCurrentPosition((p) => fin({ lat: p.coords.latitude, lon: p.coords.longitude }),
        (e) => fin({ err: e.code === 1 ? 'negada' : e.code === 2 ? 'desligada' : 'demorou' }), { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 });
    } catch (e) { fin({ err: 'sem' }); }
  });
}
// tela cheia e paisagem no celular. O Chrome sempre mostra o aviso "arraste pela parte de cima da tela para sair da
// tela cheia" quando um site entra em tela cheia (é dele, por segurança; o site não consegue esconder). Por isso:
// pede uma vez só (antes pedia de novo a cada teletransporte e logo depois do GPS, e o aviso voltava), nunca pede no
// app instalado (que já abre em tela cheia, sem aviso) e dá para desligar em Ajustes. O pedido precisa de um toque:
// se não deu no JOGAR (o GPS demorou, ou a pergunta da localização tirou da tela cheia), tenta no próximo toque.
const asApp = () => matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
let fullWant = false, fullBusy = false;
function goFull() {
  if (!isTouch || !S.full || asApp() || document.fullscreenElement) { fullWant = false; return; }
  if (fullBusy) return;
  fullBusy = true; fullWant = false;
  (async () => {
    try { await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }); } catch (e) { fullWant = true; } // sem toque recente: tenta no próximo
    try { if (document.fullscreenElement) await screen.orientation?.lock?.('landscape'); } catch (e) { /* opcional */ }
    fullBusy = false;
  })();
}
document.addEventListener('touchend', () => { if (fullWant && playing) goFull(); }, { passive: true, capture: true });
// instalar como app: abre em tela cheia de verdade, sem o aviso do Chrome e sem a barra de endereço
let instEv = null;
const showInstall = (v) => document.querySelectorAll('.btn-install').forEach((b) => b.classList.toggle('hidden', !v));
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); instEv = e; showInstall(!asApp()); });
addEventListener('appinstalled', () => { instEv = null; showInstall(false); toast('Atlas instalado: abra pelo ícone na tela inicial', 4); });
document.querySelectorAll('.btn-install').forEach((b) => (b.onclick = async () => {
  sound.init(); sound.uiTap();
  if (!instEv) return;
  instEv.prompt();
  try { const r = await instEv.userChoice; if (r.outcome === 'accepted') showInstall(false); } catch (e) { /* ok */ }
  instEv = null;
}));
let locating = false;
async function playHere() {
  if (locating) return; locating = true;
  sound.init(); sound.uiTap(); goFull();
  const btnP = $('st-play'), sub = $('st-play-sub'), old = sub.textContent;
  btnP.classList.add('busy'); sub.textContent = 'Procurando sua localização…';
  const r = await locate(() => { sub.textContent = 'Toque em Permitir no aviso de localização'; });
  let pos = r, how = 'gps';
  if (!r.err) { try { localStorage.setItem('jdm-home', JSON.stringify(pos)); } catch (e) { /* ok */ } }
  else { pos = savedHome(); how = 'salva'; if (!pos) { pos = tzCity(); how = 'fuso'; } }
  btnP.classList.remove('busy'); sub.textContent = old; locating = false;
  const why = { negada: 'Localização bloqueada no navegador', desligada: 'Localização do celular desligada', demorou: 'A localização demorou demais', sem: 'Sem localização neste navegador' }[r.err];
  const fix = r.err === 'negada' ? ' Para liberar: toque no ícone ao lado do endereço → Permissões → Localização.' : r.err === 'desligada' ? ' Ligue a localização do celular e toque em JOGAR de novo.' : '';
  const msg = how === 'gps' ? 'No céu de onde você está' : (how === 'salva' ? `${why} — no céu da sua última localização.` : `${why} — começando em ${pos.n}.`) + fix;
  go({ n: how === 'fuso' ? pos.n : 'Seu céu', lat: pos.lat, lon: pos.lon, alt: null, hd: 0, spd: 0, sky: true, msg });
}
$('btn-menu').onclick = () => toggleMenu();
$('menu-close').onclick = () => toggleMenu(false);
$('btn-cam').onclick = () => toast(rig.next());
$('menu').addEventListener('click', (e) => { if (e.target.id === 'menu') toggleMenu(false); });
document.querySelectorAll('.tabs button').forEach((b) => b.onclick = () => {
  if (!b.classList.contains('on')) { sound.init(); sound.uiTab(); }
  document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('on', x === b));
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('hidden', t.id !== 'tab-' + b.dataset.tab));
});
let menuCloseT = 0;
function toggleMenu(v = !menuOpen) {
  if (v === menuOpen) return;
  menuOpen = v; const m = $('menu');
  clearTimeout(menuCloseT);
  if (v) { m.classList.remove('hidden', 'closing'); document.exitPointerLock?.(); sound.init(); sound.uiOpen(); }
  else { m.classList.add('closing'); sound.uiClose(); menuCloseT = setTimeout(() => { m.classList.add('hidden'); m.classList.remove('closing'); }, 220); } // a janela encolhe e some antes de esconder
}
// controles segmentados
function seg(id, key, onChange) {
  const el = $(id);
  el.innerHTML = '';
  for (const o of el.dataset.opts.split(',')) {
    const [v, label] = o.split(':');
    const b = document.createElement('button'); b.textContent = label; b.dataset.v = v;
    b.classList.toggle('on', String(S[key]) === v);
    b.onclick = () => { S[key] = v; saveS(); el.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); onChange?.(v); };
    el.appendChild(b);
  }
}
seg('set-ts', 'ts');
seg('set-season', 'season');
seg('set-weather', 'weather', () => applyWeather());
seg('set-quality', 'quality', (v) => { try { localStorage.removeItem('jdm-safe'); } catch (e) { /* ok */ } Q = v === 'auto' ? (isTouch ? 'media' : 'alta') : v; applyQuality(); });
seg('set-img', 'img', (v) => { terrain.setImagery(v); globe.loadTextures(v); updateCredits(); });
seg('set-chao', 'chao', (v) => { G.uFlat.value = v === 'foto' ? 0 : 1; }); // chão de perto: cores lisas por tipo ou a foto
const chk = (id, key, fn) => { const el = $(id); el.checked = !!S[key]; el.onchange = () => { S[key] = el.checked; saveS(); fn?.(el.checked); }; };
chk('set-now', 'now', (v) => { hourOffsetMs = 0; if (!v) setHour(S.hour); });
chk('set-bld', 'bld', (v) => { world.on = v; if (!v) { buildings.on = false; buildings.clear(); } });
chk('set-lbl', 'lbl', (v) => { world.labelsOn = v; });
chk('set-snd', 'snd', (v) => sound.setOn(v));
chk('set-inv', 'inv'); chk('set-blur', 'blur');
chk('set-full', 'full', (v) => { if (!v && document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); });
$('set-sens').value = S.sens; $('set-sens').oninput = (e) => { S.sens = +e.target.value; saveS(); };
$('set-hour').value = S.hour;
$('set-hour').oninput = (e) => { S.hour = +e.target.value; S.now = false; $('set-now').checked = false; saveS(); setHour(S.hour); };
function updateCredits() { $('cred-img').textContent = IMAGERY[S.img].credit; $('cred-img2').textContent = IMAGERY[S.img].credit; }
updateCredits();

// hora local ajustada: define o instante UTC em que, no fuso do lugar, são `h` horas
function utcOffsetSec() {
  if (liveWeather && liveWeather.utcOffset != null) return liveWeather.utcOffset;
  const ll = frame.toLatLon(player.x, player.z);
  return Math.round(ll.lon / 15) * 3600;
}
function setHour(h) {
  const off = utcOffsetSec() * 1000;
  const localNow = Date.now() + off;
  const dayStart = Math.floor(localNow / 86400000) * 86400000;
  simUtc = dayStart + h * 3600000 - off;
  hourOffsetMs = 0;
}
function fmtTime(ms) { const d = new Date(ms + utcOffsetSec() * 1000); return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0'); }

// ---------------- clima ----------------
let wxHour = -1, wxFresh = true;
function applyWeather() {
  const tNow = simUtc + hourOffsetMs;
  const realtime = Math.abs(tNow - Date.now()) < 1800000;
  wxHour = Math.floor(tNow / 3600000);
  const prev = weather.desc;
  if (S.weather === 'live') weather = liveWeather ? { ...liveWeather, ...(realtime ? {} : liveWeather.at(tNow)), live: true, forecast: !realtime } : { ...WEATHER_PRESETS.clear, live: false };
  else {
    weather = { ...WEATHER_PRESETS[S.weather], live: false, utcOffset: liveWeather?.utcOffset };
    // clima escolhido muda o céu, mas a temperatura continua a do lugar (Manaus não fica com 18 °C nem a Antártida);
    // com neve fica sempre abaixo de zero, para o chão branquear
    const lt = liveWeather ? (realtime ? liveWeather.temp : liveWeather.at(tNow).temp) : null;
    if (Number.isFinite(lt)) weather.temp = S.weather === 'snow' ? Math.min(lt, -3) : lt - ({ cloudy: 2, rain: 4, storm: 3, fog: 2 }[S.weather] || 0);
  }
  const w = WMO[weather.code] || WMO[0];
  weather.desc = w[0]; weather.precip = w[1]; weather.intensity = w[2];
  weather.thunder = weather.code >= 95;
  let cov = weather.cover / 100;
  // tempo fechado é céu cheio de nuvens: "Nublado" (encoberto) ao menos 90%, chuva/neve/garoa 94%, trovoada 100%
  // (o serviço às vezes manda chuva com 50–60% de nuvens e o céu ficava azul com chuva caindo)
  if (weather.code === 3) cov = Math.max(cov, 0.9);
  if (weather.precip === 'rain' || weather.precip === 'snow') cov = Math.max(cov, weather.thunder ? 1 : 0.94);
  // base das nuvens pelo ponto de orvalho (aprox.)
  const lcl = clamp(25 * (100 - weather.rh), 250, 2600);
  weather.base = Math.max(player.ground, 0) + lcl + 200;
  weather.cov = cov;
  clouds.set(cov, weather.base, clamp((cov - 0.6) * 2, 0, 1) + (weather.intensity > 0 ? 0.3 : 0) + (weather.thunder ? 0.25 : 0));
  globe.cloudMat.uniforms.uCover.value = cov;
  if (playing && prev && prev !== weather.desc && toastT <= 0) toast('Clima: ' + weather.desc); // não cobre um aviso que ainda está na tela
}
async function refreshWeather(lat, lon) {
  wxT = performance.now(); wxPos = { lat, lon };
  const first = !liveWeather || wxFresh;
  try { liveWeather = await fetchWeather(lat, lon); liveWeather.pos = { lat, lon }; }
  catch (e) {
    // sem o clima do lugar novo, não fica com o fuso e o tempo do lugar antigo (dava noite com o relógio em 12:00 e
    // 36 °C em Roma em dezembro): usa o fuso pela longitude e o céu limpo, e tenta de novo em 20 s
    if (liveWeather?.pos && Math.hypot(liveWeather.pos.lat - lat, (liveWeather.pos.lon - lon) * Math.cos(lat * DEG)) > 0.6) liveWeather = null;
    wxT = performance.now() - 280000;
  }
  if (first && !S.now) setHour(S.hour); // agora que o fuso real do lugar é conhecido
  wxFresh = false;
  applyWeather();
}
async function refreshPlace(lat, lon, alt) {
  if (geoBusy) return;
  geoBusy = true; geoT = performance.now(); geoPos = { lat, lon };
  try {
    const zoom = alt > 150000 ? 3 : alt > 25000 ? 5 : alt > 6000 ? 8 : player.agl > 2500 ? 10 : 14;
    const r = await reverseGeocode(lat, lon, zoom);
    place = r || { name: alt > 150000 ? 'Órbita terrestre' : 'Oceano', sub: '' };
  } catch (e) { /* mantém */ }
  geoBusy = false;
}

// ---------------- desafios, mapa, fotos, favoritos e personagem ----------------
const landmarks = new Landmarks(scene, frame, terrain, world);
landmarks.physics = physics;
const wpEl = $('wp'), goalEl = $('goal');
const game = new Game(scene, frame, terrain, player, camera, {
  toast, sound: (k) => sound[k]?.(),
  goal: (t) => { if (goalEl.textContent !== t) goalEl.textContent = t; goalEl.classList.toggle('show', !!t); },
  pointer: (p, dist) => {
    if (!p) { wpEl.style.display = 'none'; return; }
    let x = p.x, y = p.y;
    if (!p.on) { const m = Math.max(Math.abs(x) / 0.86, Math.abs(y) / 0.74, 1e-6); x /= m; y /= m; }
    wpEl.style.display = 'block'; wpEl.classList.toggle('on', p.on);
    wpEl.style.transform = `translate(${((x * 0.5 + 0.5) * innerWidth).toFixed(1)}px, ${((-y * 0.5 + 0.5) * innerHeight).toFixed(1)}px) translate(-50%, -50%)`;
    wpEl.firstChild.style.transform = p.on ? '' : `rotate(${Math.atan2(x, y)}rad)`;
    wpEl.lastChild.textContent = dist >= 1000 ? (dist / 1000).toFixed(dist >= 100000 ? 0 : 1) + ' km' : Math.round(dist) + ' m';
  },
});
const actEl = $('act');
const objectives = new Objectives(scene, frame, physics, {
  prompt: (text, ok) => {
    if (!text) { actEl.classList.add('hidden'); return; }
    const t = ok ? (isTouch ? 'TOQUE · ' : 'E · ') + text : text;
    if (actEl.textContent !== t) actEl.textContent = t;
    actEl.classList.remove('hidden'); actEl.classList.toggle('no', !ok);
  },
  completed: (o) => {
    toast(`${o.def.feito} · ${objectives.total} objetivos concluídos`);
    sound.burst(0.35, 2400, 0.35); sound.burst(0.5, 900, 0.3, 0.12);
    for (let i = 0; i < 36; i++) { const a = Math.random() * 6.28; effects.emit(o.x, o.y + 0.6, o.z, Math.cos(a) * 2.5, 2 + Math.random() * 4, Math.sin(a) * 2.5, 0.7 + Math.random() * 0.5, 0.07 + Math.random() * 0.09, 'spark'); }
  },
});
const doAct = (e) => { e?.preventDefault(); sound.init(); objectives.interact(); };
actEl.addEventListener('click', doAct); actEl.addEventListener('touchstart', doAct, { passive: false });
const mini = new MiniMap($('minimap'));
const here = () => frame.toLatLon(player.x, player.z);
let favs = [];
try { favs = JSON.parse(localStorage.getItem('jdm-favs') || '[]'); } catch (e) { /* ok */ }
const saveFavs = () => { try { localStorage.setItem('jdm-favs', JSON.stringify(favs)); } catch (e) { /* ok */ } };
function renderFavs() {
  const el = $('fav-list'); el.innerHTML = '';
  if (!favs.length) el.innerHTML = '<button disabled>Nenhum favorito ainda.</button>';
  favs.forEach((f, i) => {
    const row = document.createElement('div'); row.className = 'fav-row';
    const b = document.createElement('button'); b.textContent = `★ ${f.n} · ${Math.abs(f.lat).toFixed(2)}°${f.lat >= 0 ? 'N' : 'S'} ${Math.abs(f.lon).toFixed(2)}°${f.lon >= 0 ? 'L' : 'O'}`; b.onclick = () => go(f);
    const d = document.createElement('button'); d.className = 'del'; d.textContent = '✕'; d.title = 'Remover'; d.onclick = () => { favs.splice(i, 1); saveFavs(); renderFavs(); };
    row.append(b, d); el.appendChild(row);
  });
}
$('fav-add').onclick = () => {
  if (!playing) return;
  const ll = here();
  favs.unshift({ n: place.name || 'Lugar salvo', s: place.sub || '', lat: +ll.lat.toFixed(5), lon: +ll.lon.toFixed(5), alt: Math.round(player.y), hd: Math.round(player.yaw / DEG) });
  favs = favs.slice(0, 30); saveFavs(); renderFavs(); toast('Lugar salvo nos favoritos');
};
// mapa-múndi
let pick = null;
const wmap = new WorldMap($('wmap'), (la, lo) => {
  pick = { lat: la, lon: lo, name: `${Math.abs(la).toFixed(2)}°${la >= 0 ? 'N' : 'S'}, ${Math.abs(lo).toFixed(2)}°${lo >= 0 ? 'L' : 'O'}` };
  $('wmap-act').classList.remove('hidden');
  $('wmap-info').textContent = 'Ponto escolhido: ' + pick.name;
  const p = pick;
  reverseGeocode(la, lo, 10).then((r) => { if (r && pick === p) { p.name = r.name; $('wmap-info').textContent = `Ponto escolhido: ${r.name}${r.sub ? ' · ' + r.sub : ''}`; } }).catch(() => {});
});
wmap.marks = () => {
  const ll = here(), out = [];
  for (const L of landmarks.major) out.push({ type: 'lm', lat: L.lat, lon: L.lon, found: !!game.found[L.id] });
  for (const f of favs) out.push({ type: 'fav', lat: f.lat, lon: f.lon });
  if (game.dest) { const d = game.ll(game.dest); out.push({ type: 'dest', lat: d[0], lon: d[1] }); }
  if (playing) out.push({ type: 'me', lat: ll.lat, lon: ll.lon, hd: player.yaw });
  return out;
};
$('wmap-in').onclick = () => wmap.zoomBy(1); $('wmap-out').onclick = () => wmap.zoomBy(-1);
$('wmap-me').onclick = () => { const ll = here(); wmap.center(ll.lat, ll.lon); };
$('wmap-go').onclick = () => { if (!pick) return; const L = landmarkNear(pick.lat, pick.lon); go(L ? viewOf(L.name, L.lat, L.lon, landmarks.view(L)) : { n: pick.name, lat: pick.lat, lon: pick.lon, alt: null, hd: Math.round(player.yaw / DEG) }); }; // monumento escolhido no mapa: chega na frente dele
$('wmap-dest').onclick = () => { if (pick) { game.setDest(pick.name, lonToMx(pick.lon), latToMy(pick.lat)); toggleMenu(false); } };
function openTab(name) { toggleMenu(true); document.querySelector(`.tabs button[data-tab="${name}"]`)?.click(); }
$('minimap').onclick = () => { if (playing) openTab('mapa'); };
// desafios
function renderChallenges() {
  $('ch-stop').classList.toggle('hidden', !game.mode);
  const ll = here(), el = $('ch-races'); el.innerHTML = '';
  const cs = world.cities().map((c) => { const p = frame.toLocal(...game.ll(c)); return { c, d: Math.hypot(p.x - player.x, p.z - player.z) }; }).filter((o) => o.d > 6000 && o.d < 500000).sort((a, b) => a.d - b.d).slice(0, 6);
  if (!cs.length) el.innerHTML = '<button disabled>Nenhuma cidade carregada por perto ainda — voe um pouco e volte aqui.</button>';
  for (const o of cs) { const b = document.createElement('button'); b.textContent = `Corrida até ${o.c.name} · ${Math.round(o.d / 1000)} km`; b.onclick = () => { game.startRace(o.c); toggleMenu(false); }; el.appendChild(b); }
  const st = game.stats, n = (v) => Math.round(v).toLocaleString('pt-BR');
  $('ch-stats').innerHTML = [
    [n(st.maxSpeed * 3.6) + ' km/h', 'Velocidade máxima'], [st.maxAlt > 10000 ? n(st.maxAlt / 1000) + ' km' : n(st.maxAlt) + ' m', 'Altitude máxima'],
    [n(st.km) + ' km', 'Distância voada'], [st.bestRings ? fmtDur(st.bestRings) : '—', `Melhor percurso de anéis (${st.ringsDone} feitos)`],
    [st.bestRace ? n(st.bestRace) + ' km/h' : '—', `Melhor média em corrida (${st.racesDone} feitas)`],
  ].map(([v, l]) => `<div><b>${v}</b><small>${l}</small></div>`).join('');
  $('ch-obj').innerHTML = `<div><b>${objectives.total}</b><small>Objetivos concluídos</small></div>` + Object.entries(OBJECTIVE_TYPES).map(([k, d]) => `<div><b>${objectives.counts[k] || 0}</b><small>${d.acao}</small></div>`).join('');
  const fe = $('ch-found'); fe.innerHTML = '';
  $('ch-found-n').textContent = `(${Object.keys(game.found).length}/${landmarks.major.length})`;
  for (const L of landmarks.major) { const b = document.createElement('button'); b.textContent = (game.found[L.id] ? '✓ ' : '') + L.name; b.className = game.found[L.id] ? 'ok' : ''; b.title = 'Ir até lá'; b.onclick = () => go(viewOf(L.name, L.lat, L.lon, landmarks.view(L))); fe.appendChild(b); }
}
$('ch-rings').onclick = () => { if (playing) { game.startRings(); toggleMenu(false); } };
$('ch-stop').onclick = () => { game.stop(); renderChallenges(); };
document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.tab === 'mapa') requestAnimationFrame(() => { const ll = here(); wmap.center(ll.lat, ll.lon, wmap.zoom < 4 ? 8 : wmap.zoom); });
  if (b.dataset.tab === 'desafios') renderChallenges();
  if (b.dataset.tab === 'lugares') renderFavs();
}));
renderFavs();
// personagem
function applyLook() { avatar.setColors(S.suit, S.acc, S.helmet); effects.tint.set(S.trail); effects.energy.set(S.acc); applyUi(S.ui); }
// cor da interface: a partir da cor escolhida (verde, ciano, azul, roxo, rosa, vermelho, laranja, amarelo) monta os tons
// claros e escuros que o CSS usa (botões, menus, bússola, brilhos) e o destaque do minimapa
function applyUi(hex) {
  hex = /^#[0-9a-f]{6}$/i.test(hex || '') ? hex : '#2fe37a';
  const R = parseInt(hex.slice(1, 3), 16) / 255, Gc = parseInt(hex.slice(3, 5), 16) / 255, Bc = parseInt(hex.slice(5, 7), 16) / 255;
  const mx = Math.max(R, Gc, Bc), mn = Math.min(R, Gc, Bc), d = mx - mn;
  const H = d === 0 ? 0 : mx === R ? ((Gc - Bc) / d + 6) % 6 / 6 : mx === Gc ? ((Bc - R) / d + 2) / 6 : ((R - Gc) / d + 4) / 6;
  const rgb = (s, l) => { const k = (n) => (n + H * 12) % 12, a = s * Math.min(l, 1 - l); return [0, 8, 4].map((n) => Math.round((l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))) * 255)); };
  const css = (s, l) => `rgb(${rgb(s, l).join(', ')})`, trip = (s, l) => rgb(s, l).join(', ');
  const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), lum = 0.2126 * lin(R) + 0.7152 * lin(Gc) + 0.0722 * lin(Bc);
  const set = (k, v) => document.documentElement.style.setProperty(k, v);
  set('--acc', hex); set('--acc-rgb', [R, Gc, Bc].map((v) => Math.round(v * 255)).join(', '));
  set('--acc2', css(0.79, 0.4)); set('--acc2-rgb', trip(0.79, 0.4));
  set('--accd', css(0.81, 0.23));
  // texto sobre o botão principal: escuro nas cores claras (verde, amarelo, ciano), claro nas escuras (azul, roxo, vermelho)
  const dark = lum > 0.33;
  set('--acc-ink', dark ? css(0.83, 0.07) : '#fbfbff'); set('--acc-ink-rgb', dark ? trip(0.83, 0.07) : '251, 251, 255');
  set('--acc-hi', css(0.85, 0.61)); set('--acc-hi2', css(1, 0.75)); set('--acc-hi3', css(1, 0.82)); set('--acc-hi3-rgb', trip(1, 0.82));
  set('--acc-pale', css(1, 0.81)); set('--acc-pale2', css(1, 0.89)); set('--acc-dk', css(0.83, 0.42)); set('--acc-mid', css(0.74, 0.47)); set('--acc-lt', css(1, 0.69));
  set('--acc-deep-rgb', trip(0.82, 0.13));
  setMapAccent(css(0.8, 0.36));
}

document.querySelectorAll('.sw').forEach((el) => {
  const key = el.dataset.key;
  for (const c of el.dataset.opts.split(',')) {
    const b = document.createElement('button'); b.style.background = c; b.dataset.c = c; b.classList.toggle('on', S[key] === c); b.setAttribute('aria-label', c);
    b.onclick = () => { S[key] = c; saveS(); document.querySelectorAll(`.sw[data-key="${key}"] button`).forEach((x) => x.classList.toggle('on', x.dataset.c === c)); applyLook(); sound.init(); sound.uiTap(); };
    el.appendChild(b);
  }
});
applyLook();
// fotos
$('btn-photo').onclick = () => { if (playing) photoReq = true; };
function takePhoto() {
  const c2 = document.createElement('canvas'); c2.width = canvas.width; c2.height = canvas.height;
  const x = c2.getContext('2d'); x.drawImage(canvas, 0, 0);
  const s = c2.height / 720, ll = here();
  const g = x.createLinearGradient(0, c2.height - 120 * s, 0, c2.height); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.6)');
  x.fillStyle = g; x.fillRect(0, c2.height - 120 * s, c2.width, 120 * s);
  x.fillStyle = '#fff'; x.textBaseline = 'alphabetic';
  x.font = `700 ${26 * s}px 'Barlow Condensed', sans-serif`; x.fillText((place.name || 'Terra').toUpperCase(), 22 * s, c2.height - 42 * s);
  x.font = `400 ${13 * s}px Inter, sans-serif`; x.globalAlpha = 0.85;
  x.fillText(`${Math.abs(ll.lat).toFixed(3)}° ${ll.lat >= 0 ? 'N' : 'S'}  ${Math.abs(ll.lon).toFixed(3)}° ${ll.lon >= 0 ? 'L' : 'O'}  ·  ${Math.round(player.y - altOffset(ll.lat, ll.lon)).toLocaleString('pt-BR')} m  ·  ${Math.round(player.speed * 3.6).toLocaleString('pt-BR')} km/h  ·  ${fmtTime2()}  ·  ${weather.desc || ''} ${Math.round(weather.temp)} °C`, 22 * s, c2.height - 20 * s);
  x.textAlign = 'right'; x.font = `700 ${14 * s}px 'Barlow Condensed', sans-serif`; x.fillText('ATLAS', c2.width - 22 * s, c2.height - 20 * s);
  c2.toBlob((b) => {
    if (!b) return;
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `atlas-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.jpg`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 8000);
  }, 'image/jpeg', 0.92);
  const fl = $('flash'); fl.style.transition = 'none'; fl.style.opacity = 0.8; requestAnimationFrame(() => { fl.style.transition = ''; fl.style.opacity = 0; });
  toast('Foto salva'); game.stats.photos = (game.stats.photos || 0) + 1;
}
const fmtTime2 = () => fmtTime(simUtc + hourOffsetMs);

// ---------------- teletransporte ----------------
async function go(p) {
  sound.init();
  const st = $('start'), first = !playing;
  if (!st.classList.contains('hidden') && !st.classList.contains('out')) { // sai da tela inicial com um clarão verde
    st.classList.add('go', 'out'); setTimeout(() => st.classList.add('hidden'), 750);
    sound.uiStart(); sound.music(false);
  }
  if (first) { rig.mode = 0; camera.clearViewOffset(); }
  $('hud').classList.remove('hidden');
  $('touch').classList.toggle('hidden', !isTouch);
  toggleMenu(false);
  // tela cheia e paisagem: só ao sair da tela inicial (nos teletransportes pelo menu, não pede de novo)
  if (first) goFull();
  frame.set(p.lat, p.lon);
  terrain.reset(); buildings.clear(); world.clear(); effects.clear(); clouds.cellKey = ''; game.stop(true);
  player.x = 0; player.z = 0;
  player.y = p.alt ?? 1500;
  arriving = (p.alt ?? 1500) < 20000; arriveT = 0; relAlt = p.rel ?? null; spawnMin = relAlt != null ? 40 : p.alt == null ? 250 : 60;
  aimTarget = p.tgt || null;
  if (aimTarget) { const t = frame.toLocal(aimTarget[0], aimTarget[1]); p.hd = Math.atan2(t.x, -t.z) / DEG; }
  rig.yaw = (p.hd || 0) * DEG; rig.pitch = p.alt > 100000 ? -0.28 : p.sky ? -0.42 : -0.12;
  skyAgl = p.sky ? 650 : null; // nascer no céu: ~650 m acima do chão do lugar, olhando para baixo
  player.launch(rig.yaw, p.alt > 100000 ? 0 : -0.05, p.spd ?? 45);
  setBoost(S.boost ?? 1, true);
  place = { name: p.n, sub: p.s || '' };
  playing = true;
  if (!S.now) setHour(S.hour);
  wxFresh = true; refreshWeather(p.lat, p.lon);
  geoT = performance.now() + 4000; geoPos = { lat: p.lat, lon: p.lon };
  if (p.sky) { geoT = performance.now() - 9000; geoPos = null; } // nascer no céu: o nome da cidade aparece em ~3 s
  toast(p.msg || p.n, !p.msg ? 2.2 : p.msg.length > 60 ? 9 : 4);
  avatar.popT = 0; effects.sparkle(player.x, player.y, player.z, 60, 6, 0.35); // o personagem surge com um brilho
}

// ---------------- estação / neve ----------------
function seasonDate() {
  const t = simUtc + hourOffsetMs;
  if (S.season === 'auto') return t;
  const ll = frame.toLatLon(player.x, player.z);
  const south = ll.lat < 0;
  const m = { spring: 3, summer: 6, autumn: 9, winter: 0 }[S.season];
  const month = south ? (m + 6) % 12 : m;
  const d = new Date(t);
  return Date.UTC(d.getUTCFullYear(), month, 18) + (t % 86400000);
}
function seasonName(lat, doy) {
  const nh = ['inverno', 'primavera', 'verão', 'outono'];
  let i = doy < 79 ? 0 : doy < 172 ? 1 : doy < 266 ? 2 : doy < 355 ? 3 : 0;
  if (lat < 0) i = (i + 2) % 4;
  return nh[i];
}
function seasonal(lat, doy) {
  const a = Math.abs(lat) * DEG;
  const summer = 5300 * Math.pow(Math.cos(a), 1.5);
  const amp = 2700 * Math.sin(a);
  const peak = lat >= 0 ? 25 : 207;
  const s = 0.5 + 0.5 * Math.cos((2 * Math.PI * (doy - peak)) / 365);
  let line = summer - amp * s - 200;
  const cyc = (d, p, w) => { let x = Math.abs(d - p); x = Math.min(x, 365 - x); return Math.exp(-((x / w) ** 2)); };
  const latF = smooth(22, 40, Math.abs(lat)) * (1 - smooth(65, 72, Math.abs(lat)));
  const autumn = cyc(doy, lat >= 0 ? 292 : 110, 24) * latF;
  const winter = cyc(doy, lat >= 0 ? 20 : 200, 45) * latF;
  return { line, autumn, winter };
}

// ---------------- laço principal ----------------
const clock = new THREE.Clock();
const tmpV = new THREE.Vector3(), fwdV = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
let stepAcc = 0, prevYaw = 0;
const menuT = Math.floor(Date.now() / 86400000) * 86400000 + 11.5 * 3600000; // 11h30 no Mont Blanc (fuso ~UTC)
let hudT = 0, fps = 60;
// um erro num quadro não pode apagar a tela para sempre: é mostrado na tela e o jogo tenta seguir
function loop() {
  requestAnimationFrame(loop);
  try { tick(); } catch (e) { reportError(e); }
}
function tick() {
  const t0 = performance.now();
  const dt = Math.min(clock.getDelta(), 0.1);
  fps = lerp(fps, 1 / Math.max(dt, 1e-3), 0.05);
  autoQuality(dt, fps);
  G.uTime.value += dt;
  simUtc += dt * 1000 * (+S.ts) ;
  if (!playing) simUtc = menuT; // atrás do menu é sempre fim de manhã (o personagem aparece bem)
  else if (S.now && S.ts === '1') simUtc = Date.now();
  updateInput(dt);

  // chegada a um lugar: o jogador fica parado no ar até o relevo detalhado do ponto carregar. Sem isso, o relevo
  // provisório (de baixa resolução) podia ficar acima dele, fazê-lo "pousar" numa colina falsa e depois despencar.
  if (arriving) {
    arriveT += dt;
    terrain.needElev(player.x, player.z);
    const g = terrain.heightAt(player.x, player.z);
    // chegada "olhando para o lugar": a altura conta a partir do chão do lugar, e a câmera já mira nele enquanto carrega
    if (relAlt != null && aimTarget) {
      const t = frame.toLocal(aimTarget[0], aimTarget[1]); terrain.needElev(t.x, t.z);
      const th = terrain.heightAt(t.x, t.z);
      if (th.ok) {
        const dx = t.x - player.x, dz = t.z - player.z, aimY = th.h + aimTarget[2];
        let y = Math.max(g.ok ? g.h + spawnMin : -1e9, th.h + relAlt);
        // linha de visão livre até o lugar: morro no caminho não pode tapar (folga de 25 m para árvores e casas perto da
        // câmera, diminuindo até o lugar, que pode estar no meio delas)
        for (let i = 1; i <= 9; i++) { const s = i / 10, hk = terrain.heightAt(player.x + dx * s, player.z + dz * s); if (hk.ok) y = Math.max(y, (hk.h + 25 * (1 - s) - aimY * s) / (1 - s)); }
        player.y = y;
        rig.yaw = Math.atan2(dx, -dz); player.yaw = rig.yaw;
        rig.pitch = clamp(Math.atan2(th.h + aimTarget[2] - player.y - 1, Math.hypot(dx, dz)) - LIFT, -0.6, 0.25);
      }
    }
    if (skyAgl != null && g.ok) player.y += (g.h + skyAgl - player.y) * (1 - Math.exp(-dt * 2.5)); // desce suave até a altura certa
    if ((g.ok && g.z >= 12) || arriveT > 25) {
      if (skyAgl != null && g.ok) player.y = g.h + skyAgl;
      skyAgl = null;
      if (g.ok && player.y < g.h + spawnMin) player.y = g.h + spawnMin;
      const lift = relAlt != null ? LIFT : 0;
      if (relAlt != null) { const bd = world.buildingAt(player.x, player.z); if (bd && player.y < bd.top + 12) player.y = bd.top + 12; relAlt = null; } // nunca dentro de prédio alto
      arriving = false;
      if (aimTarget) { // mira o alvo (direção e inclinação)
        const t = frame.toLocal(aimTarget[0], aimTarget[1]), dx = t.x - player.x, dz = t.z - player.z, d = Math.hypot(dx, dz), th = terrain.heightAt(t.x, t.z);
        rig.yaw = Math.atan2(dx, -dz); player.yaw = rig.yaw;
        if (th.ok) rig.pitch = clamp(Math.atan2(th.h + aimTarget[2] - player.y - 1, d) - lift, -0.6, 0.25);
        aimTarget = null;
      }
    }
  } else if (playing && !menuOpen) { const n = dt > 0.04 ? 2 : 1; for (let i = 0; i < n; i++) player.update(dt / n, inp, terrain, world, rig); } // subpassos mantêm a física estável em aparelhos lentos
  for (const ev of player.events) {
    if (ev === 'boom') { sound.boom(); effects.boom(player, player.forward(fwdV)); rig.shake = 0.6; toast('Barreira do som!'); }
    else if (ev === 'impact') { sound.impact(); effects.burst(player, env.snowy ? 'snow' : 'dust', 160, 1.2); rig.shake = 0.9; }
    else if (ev === 'splash') { sound.impact(); effects.burst(player, 'water', 70, 1.1); rig.shake = 0.4; }
    else if (ev === 'release') { sound.whoosh(); toast('Planando'); }
    else if (ev === 'takeoff') {
      sound.takeoff(); toast('Voando'); rig.kick = 6;
      if (player.agl < 8) { effects.wave(player.x, player.ground + 0.15, player.z, UP, 5.5, 0.55); effects.burst(player, env.snowy ? 'snow' : 'dust', 30, 0.45); }
      effects.sparkle(player.x, player.y - 0.7, player.z, 26, 5, 0.3);
    }
    else if (ev === 'landing') toast('Pousando…');
    else if (ev === 'bonk') { sound.burst(0.25, 500, 0.5); rig.shake = 0.25; }
    else if (ev === 'jump') sound.jump();
    else if (ev === 'jump2') { sound.jump2(); avatar.flip(); effects.wave(player.x, player.y - 1, player.z, UP, 2.4, 0.4); effects.sparkle(player.x, player.y - 0.8, player.z, 28, 5, 0.26); }
    else if (ev === 'land') { sound.land(); if (player.mode === 'walk') effects.burst(player, env.snowy ? 'snow' : 'dust', 14, 0.25); }
    else if (ev === 'superland') { // pouso de super-herói: joelho no chão, onda de choque e poeira
      if (player.mode === 'walk') { avatar.superLand(); sound.superland(); effects.wave(player.x, player.ground + 0.12, player.z, UP, 9, 0.7); effects.wave(player.x, player.ground + 0.1, player.z, UP, 4.5, 0.45, 0.7); effects.burst(player, env.snowy ? 'snow' : 'dust', 8, 0.2); effects.sparkle(player.x, player.ground + 0.3, player.z, 30, 7, 0.22); rig.shake = Math.max(rig.shake, 0.45); }
    } else if (ev === 'dash' || ev === 'dashAir' || ev === 'dashFly') { // investida: arrancada com anel de energia
      const f = player.forward(tmpV);
      sound.dash(); avatar.dash(ev !== 'dash'); rig.kick = ev === 'dashFly' ? 14 : 10; rig.shake = Math.max(rig.shake, 0.2);
      effects.wave(player.x + f.x * 0.6, player.y, player.z + f.z * 0.6, f, ev === 'dashFly' ? 5 : 2.6, 0.4);
      effects.sparkle(player.x, player.y, player.z, 22, 4, 0.22);
    }
  }
  player.events.length = 0;
  // passos e braçadas no ritmo do movimento
  if (player.mode === 'walk' && player.onGround && player.hspeed > 0.8) {
    stepAcc += player.hspeed * dt;
    if (stepAcc > (player.hspeed > 4 ? 1.9 : 1.25)) { stepAcc = 0; sound.step(clamp(player.hspeed / 6, 0.5, 1.4)); }
  } else if (player.mode === 'swim' && player.hspeed > 0.5) { stepAcc += dt * (0.6 + player.hspeed * 0.25); if (stepAcc > 1) { stepAcc = 0; sound.stroke(); } }
  else stepAcc = 0.9;

  // rebase da origem para manter precisão
  if (Math.hypot(player.x, player.z) > 20000) {
    const ll = frame.toLatLon(player.x, player.z);
    const ox = player.x, oz = player.z;
    frame.set(ll.lat, ll.lon);
    player.x = 0; player.z = 0;
    for (const tr of [effects.trailL, effects.trailR]) for (const p of tr.pts) { p.x -= ox; p.z -= oz; }
    for (let i = 0; i < effects.NP; i++) { effects.pw[i * 3] -= ox; effects.pw[i * 3 + 2] -= oz; }
    game.shift(ox, oz);
  }

  if (!playing) { // atrás do menu: a câmera gira devagar em volta do personagem, que aparece à direita da tela
    const w = innerWidth, h = innerHeight;
    if (startView === 'v-hero') rig.yaw += (((player.yaw + Math.PI + Math.sin(G.uTime.value * 0.4) * 0.5 - rig.yaw) % 6.2832 + 9.4248) % 6.2832 - 3.1416) * (1 - Math.exp(-dt * 2.5));
    else rig.yaw += dt * 0.1;
    rig.pitch = lerp(rig.pitch, startView === 'v-hero' ? -0.02 : -0.1, 1 - Math.exp(-dt * 2));
    if (w > 560) camera.setViewOffset(w, h, -w * (startView === 'v-places' ? 0.3 : 0.2), 0, w, h); else camera.setViewOffset(w, h, 0, -h * 0.22, w, h);
  }
  const C = rig.update(dt, player, terrain);
  const camAlt = C.y;
  const ll = frame.toLatLon(C.x, C.z);
  const pll = frame.toLatLon(player.x, player.z);

  // sol, estação
  const sd = seasonDate();
  const sun = sunPosition(sd, ll.lat, ll.lon);
  sunDirLocal(sun.el, sun.az, G.uSunDir.value);
  const moon = moonPosition(sd, ll.lat, ll.lon); sunDirLocal(moon.el, moon.az, G.uMoonDir.value); G.uSouth.value = ll.lat < 0 ? 1 : 0;
  const doy = dayOfYear(sd);
  const ss = seasonal(pll.lat, doy);
  let line = ss.line;
  if (weather.snow > 0.03) line = Math.min(line, player.ground - 300);
  if (weather.precip === 'snow' || weather.temp < -2) line = Math.min(line, Math.max(player.ground, 0) - 200);
  G.uSnowLine.value = lerp(G.uSnowLine.value, line, 0.05);
  G.uAutumn.value = ss.autumn; G.uWinter.value = ss.winter * (weather.snow > 0.03 ? 0.3 : 1);
  env.snowy = player.ground > G.uSnowLine.value - 100;

  // clima
  if (playing && (performance.now() - wxT > 300000 || (wxPos && Math.hypot(pll.lat - wxPos.lat, (pll.lon - wxPos.lon) * Math.cos(pll.lat * DEG)) > 0.6))) refreshWeather(pll.lat, pll.lon);
  if (playing && performance.now() - geoT > 12000 && (!geoPos || Math.hypot(pll.lat - geoPos.lat, (pll.lon - geoPos.lon) * Math.cos(pll.lat * DEG)) > 0.03)) refreshPlace(pll.lat, pll.lon, camAlt);
  if (Math.floor((simUtc + hourOffsetMs) / 3600000) !== wxHour) applyWeather();
  const below = 1 - smooth(weather.base + 300, weather.base + 1800, camAlt);
  // temperatura no ar: cai ~6,5 °C por km acima da estação
  env.tempAir = Math.max(weather.temp - 6.5 * (player.y - (liveWeather?.elevation ?? Math.max(player.ground, 0))) / 1000, -56.5);
  const precipOn = weather.precip === 'rain' || weather.precip === 'snow';
  const hazeW = weather.precip === 'fog' ? clamp(18000 / Math.max(weather.vis, 300), 4, 40) : weather.precip === 'snow' ? 6 : weather.precip === 'rain' ? 3.5 : 1 + weather.cov * 0.6;
  G.uHaze.value = lerp(1, hazeW, below) * (weather.vis < 10000 && weather.precip !== 'fog' ? 1.5 : 1);
  G.uOvercast.value = clamp((weather.cov - 0.35) / 0.6, 0, 1) * below * (precipOn ? 1 : 0.85);
  env.humidity = weather.rh / 100;

  // atmosfera no CPU (luz ambiente, cor do sol)
  atmoT -= dt;
  const sunArr = [G.uSunDir.value.x, G.uSunDir.value.y, G.uSunDir.value.z];
  if (atmoT <= 0) {
    atmoT = 0.2;
    const h = Math.min(camAlt, 60000);
    const dirs = [[0, 1, 0], [0.8, 0.6, 0], [-0.8, 0.6, 0], [0, 0.6, 0.8], [0, 0.6, -0.8]];
    const acc = [0, 0, 0];
    for (const d of dirs) { const c = skyRadianceJS(d, Math.max(h, 0), sunArr, G.uHaze.value); for (let i = 0; i < 3; i++) acc[i] += c[i] / dirs.length; }
    const oc = G.uOvercast.value;
    // chuva e temporal escurecem a luz do céu (nuvem carregada); antes só o sol direto caía e o temporal virava névoa branca
    const dk = (weather.precip === 'rain' || weather.thunder ? 0.3 + 0.35 * Math.min(1, weather.intensity) + (weather.thunder ? 0.15 : 0) : 0) * below; stormK = dk; // acima das nuvens o céu é limpo
    for (let i = 0; i < 3; i++) { const v = lerp(amb[i], (acc[i] * (1 - oc * 0.35) + oc * 0.12 * Math.max(sun.el + 0.1, 0)) * (1 - dk * 0.6), 0.5); amb[i] = Number.isFinite(v) ? v : 0.1; }
    G.uAmbient.value.set(amb[0], amb[1], amb[2]);
    sunTransmitJS(Math.max(player.y, 0), G.uSunDir.value.y, G.uHaze.value, sunT);
  }
  const night = smooth(0.05, -0.15, G.uSunDir.value.y);
  // Etapa 4 — luar mais forte (era 0,010/0,014/0,028: a noite ficava preta); ainda azulado e bem mais escuro que o dia
  // a lua cheia e alta clareia um pouco mais; sem lua (nova ou abaixo do horizonte) fica 30% mais escuro, mas nunca preto
  const moonUp = (0.5 - 0.5 * G.uMoonDir.value.dot(G.uSunDir.value)) * smooth(-0.05, 0.15, G.uMoonDir.value.y);
  G.uMoon.value.set(NIGHT.moon[0], NIGHT.moon[1], NIGHT.moon[2]).multiplyScalar(night * (0.7 + 0.3 * moonUp));
  nightLights.update(frame, C, player.x, player.z, night);
  G.uCamAlt.value = camAlt;
  G.uCamLL.value.set(ll.lat * DEG, ll.lon * DEG);
  const horizon = (h) => Math.sqrt(2 * RE * Math.max(h, 1) + h * h);
  const beta = 13.5e-6 * Math.exp(-camAlt / 8000) + 2.1e-5 * G.uHaze.value * 1.1 * Math.exp(-Math.max(camAlt, 0) / 1200);
  G.uMaxDist.value = Math.min(horizon(camAlt) + horizon(5000), Math.max(8 / beta, 30000));
  const oc = G.uOvercast.value * (1 - smooth(weather.base, weather.base + 600, player.y));
  env.light = clamp(2.2 * sunT[1] * (0.3 + 0.8 * Math.max(G.uSunDir.value.y, 0)) * smooth(-0.1, 0.05, G.uSunDir.value.y) * (1 - oc * 0.75) + amb[1] * 1.3 + G.uMoon.value.y, 0.005, 3);

  // luzes para objetos padrão do three
  const sunCol = new THREE.Color(sunT[0], sunT[1], sunT[2]).multiplyScalar(1 - oc * 0.78);
  sunLight.color.copy(sunCol); sunLight.intensity = Math.PI * 2.2;
  sunLight.position.copy(G.uSunDir.value).multiplyScalar(100); sunLight.target.position.set(0, 0, 0);
  const shc = SHADOW[Q];
  if (shc) {
    const d = G.uSunDir.value, on = d.y > 0.07 && player.agl < 1500;
    sunLight.castShadow = on;
    G.uShadowMap.value = sunLight.shadow.map ? sunLight.shadow.map.texture : null;
    G.uShadowOn.value = on && G.uShadowMap.value ? 1 : 0;
    if (on) {
      const xl = Math.hypot(d.z, d.x) || 1, xx = d.z / xl, xz = -d.x / xl;           // eixo X da câmera de sombra = up × dir
      const yx = d.y * xz, yy = d.z * xx - d.x * xz, yz = -d.y * xx;                    // eixo Y = dir × X
      const tex = (2 * shc.range) / shc.size;
      const sx = player.x * xx + player.z * xz, sy = player.x * yx + player.y * yy + player.z * yz;
      const ox = Math.round(sx / tex) * tex - sx, oy = Math.round(sy / tex) * tex - sy;
      const cx = player.x + xx * ox + yx * oy - C.x, cy = player.y + yy * oy, cz = player.z + xz * ox + yz * oy - C.z;
      sunLight.target.position.set(cx, cy, cz); sunLight.position.set(cx + d.x * 300, cy + d.y * 300, cz + d.z * 300);
    }
  }
  sunLight.target.updateMatrixWorld();
  {
    // de dia a luz do céu fica mais neutra (menos azul), para a parede na sombra mostrar a cor dela; à noite continua azulada
    const ds = 0.6 * THREE.MathUtils.smoothstep(G.uSunDir.value.y, -0.05, 0.2), al = amb[0] * 0.2126 + amb[1] * 0.7152 + amb[2] * 0.0722;
    const a0 = amb[0] + (al - amb[0]) * ds, a1 = amb[1] + (al - amb[1]) * ds, a2 = amb[2] + (al - amb[2]) * ds;
    hemi.color.setRGB(a0 * 1.2 + G.uMoon.value.x, a1 * 1.2 + G.uMoon.value.y, a2 * 1.2 + G.uMoon.value.z); hemi.groundColor.setRGB(a0 * 0.5, a1 * 0.45, a2 * 0.4); hemi.intensity = Math.PI;
  }
  {
    const hc = skyRadianceJS([0.97 * Math.cos(player.yaw - Math.PI / 2), 0.05, 0.97 * Math.sin(player.yaw - Math.PI / 2)], Math.max(Math.min(camAlt, 20000), 0), sunArr, G.uHaze.value);
    const mo = G.uMoon.value; // à noite a névoa da distância é o céu de luar (azul-escuro), não preto
    scene.fog.color.setRGB(hc[0] * 0.6 + amb[0] * 0.4 + mo.x * 0.7, hc[1] * 0.6 + amb[1] * 0.4 + mo.y * 0.7, hc[2] * 0.6 + amb[2] * 0.4 + mo.z * 0.7);
    scene.fog.density = beta * 0.8;
  }

  // objetos do mundo
  terrain.update(camera, C, camAlt, G.uMaxDist.value);
  globe.update(ll.lat, ll.lon, camAlt);
  sky.update(camera);
  { const wd2 = (weather.windDir + 180) * DEG, ws2 = weather.wind / 3.6; clouds.update(dt, C, { x: Math.sin(wd2) * ws2, z: -Math.cos(wd2) * ws2 }); deck.update(dt, C, weather.cov ?? 0, weather.base ?? 2000, clouds.mat.uniforms.uDark.value); }
  G.uCirrus.value = smooth(0.08, 0.45, weather.cov) * (1 - smooth(0.75, 0.97, weather.cov)) * 0.85; // véus altos com céu parcialmente nublado
  buildings.snowRoof = world.snowRoof = env.snowy;
  // casas, água e nomes: OpenFreeMap; se indisponível, prédios pelo Overpass
  if (world.failed && S.bld) buildings.on = true;
  if (playing) { world.update(C, camAlt, camAlt - Math.max(player.ground, 0)); buildings.update(C, camAlt - Math.max(player.ground, 0)); }
  trees.U.uWind.value = clamp(0.35 + weather.wind / 22, 0.3, 3); // copas balançam com o vento do lugar
  trees.update(C, player.speed);
  world.night.value = night;
  world.wMat.uniforms.uFrozen.value = lerp(world.wMat.uniforms.uFrozen.value, weather.temp < -6 && weather.snow > 0.05 ? 1 : 0, 0.02);
  const pAmt = precipOn && camAlt < weather.base + 400 ? weather.intensity : 0;
  const wd = (weather.windDir + 180) * DEG, ws = weather.wind / 3.6;
  env.wind = { x: Math.sin(wd) * ws, z: -Math.cos(wd) * ws }; G.uWindS.value = ws;
  // chão molhado: molha em ~30 s de chuva e seca em ~3 min
  { const wetT = weather.precip === 'rain' && env.tempAir > 0.5 ? Math.min(1, 0.4 + weather.intensity) : 0; G.uWet.value += (wetT - G.uWet.value) * Math.min(1, dt / (wetT > G.uWet.value ? 30 : 180));
    const wm = world.mats; if (wm && wm.road) { const wv = G.uWet.value; for (const [m, r0] of [[wm.road, 0.92], [wm.walk, 0.95]]) { m.color.setScalar(1 - 0.32 * wv); if (m.roughness !== undefined) m.roughness = r0 - 0.5 * wv; } } }
  player.forward(fwdV);
  precip.update(dt, C, camAlt, weather.precip === 'rain' && env.tempAir < 0.5 ? 'snow' : weather.precip, pAmt, tmpV.set(Math.sin(wd) * ws * 0.8, 0, -Math.cos(wd) * ws * 0.8), fwdV.clone().multiplyScalar(Math.min(player.speed, 80)), env.light);
  sound.update(player.speed, Math.exp(-Math.max(player.y, 0) / 8500), player.boostAmt, pAmt, player.agl < 300 ? ws : 0);

  // raios
  flash = Math.max(0, flash - dt * 4);
  if (weather.thunder && camAlt < weather.base + 3000) {
    lightningT -= dt;
    if (lightningT <= 0) { lightningT = 4 + Math.random() * 10; flash = 1.2; sound.thunder(); }
  }
  sky.mat.uniforms.uFlash.value = flash * 0.15;
  sky.mat.uniforms.uOverCol.value.set(amb[0] * 1.3 + 0.002, amb[1] * 1.3 + 0.002, amb[2] * 1.3 + 0.003);

  // avatar
  avatar.root.position.set(player.x - C.x, player.y, player.z - C.z);
  const flying = (player.mode === 'fly' && !player.hover) || player.mode === 'glide';
  avatar.root.rotation.set(flying ? player.pitch : 0, -player.yaw, player.mode === 'fly' || player.mode === 'glide' ? player.roll : 0, 'YXZ');
  const yawRate = ((((player.yaw - prevYaw) % 6.2832) + 9.4248) % 6.2832 - 3.1416) / Math.max(dt, 1e-3); prevYaw = player.yaw;
  if (heroCard && avatar.C?.kind === heroCard) { heroCard = null; document.querySelectorAll('.hcard.loading').forEach((c) => c.classList.remove('loading')); }
  else if (heroCard && avatar.kind && avatar.kind !== heroCard) { heroCard = null; setChar(avatar.kind, true); } // não carregou (sem internet): ficou o robô
  avatar.animate(dt, {
    turn: yawRate, mode: player.mode, speed: flying ? player.speed : player.hspeed, vy: player.vy, air: player.mode === 'walk' && !player.onGround,
    turbo: player.mode === 'fly' && !player.hover ? player.boostAmt : 0, hover: player.hover, landing: clamp(player.landT / 0.3, 0, 1),
  });
  avatar.root.visible = rig.mode !== 2 && !rig.near;
  if (player.mode === 'swim' && player.hspeed > 0.7 && Math.random() < 0.6) {
    const a = Math.random() * 6.28;
    effects.emit(player.x + Math.cos(a) * 0.6, player.waterLevel + 0.15, player.z + Math.sin(a) * 0.6, Math.cos(a) * 1.5 - player.vx * 0.3, 1.5 + Math.random() * 2, Math.sin(a) * 1.5 - player.vz * 0.3, 0.5 + Math.random() * 0.5, 0.16 + Math.random() * 0.26, 'water');
  }
  env.pr = pixelRatio;
  effects.update(dt, player, C, camera, avatar, env);
  landmarks.update(C, world.night.value);
  objectives.update(dt, C, player, playing && !menuOpen);
  world.time.value = G.uTime.value;
  game.update(dt, C, landmarks, playing && !menuOpen);
  if (playing) mini.draw(dt, pll.lat, pll.lon, player.yaw, Math.max(player.agl, 0), game.dest ? game.ll(game.dest) : null);

  // pós
  const sp = player.speed;
  const nearF = clamp(3000 / (Math.max(player.agl, 0) + 3000) + 0.12 * Math.exp(-player.y / 30000), 0, 1);
  const blurT = S.blur && (player.mode === 'fly' || player.mode === 'glide') ? (clamp((sp - 120) / 1400, 0, 1) * 0.11 + player.boostAmt * 0.02) * nearF : 0;
  post.mat.uniforms.uBlur.value = lerp(post.mat.uniforms.uBlur.value, blurT, 1 - Math.exp(-dt * 3));
  const lumAmb = amb[0] * 0.3 + amb[1] * 0.6 + amb[2] * 0.1;
  const lumSun = (sunT[0] * 0.3 + sunT[1] * 0.6 + sunT[2] * 0.1) * Math.max(G.uSunDir.value.y, 0) * (1 - oc * 0.7);
  const lumTs = sunT[0] * 0.3 + sunT[1] * 0.6 + sunT[2] * 0.1;
  let key = 2.2 * lumTs * (0.3 + 0.8 * Math.max(G.uSunDir.value.y, 0)) * smooth(-0.1, 0.05, G.uSunDir.value.y) * (1 - oc * 0.78) + lumAmb + G.uMoon.value.y;
  const spaceF = smooth(15000, 60000, camAlt);
  const dip = -Math.sqrt(2 * Math.max(camAlt, 0) / RE);
  key = lerp(key, G.uSunDir.value.y > dip ? 3.2 : 0.03, spaceF);
  const expT = clamp(0.44 * Math.pow(2.4 / (key + 0.004), 0.65), 0.25, 8) * (1 - 0.3 * stormK); // no temporal o olho não compensa tudo: fica mais escuro
  exposure = lerp(exposure, expT, 1 - Math.exp(-dt * 1.5));
  post.mat.uniforms.uExposure.value = exposure;
  post.mat.uniforms.uTime.value = G.uTime.value;
  post.mat.uniforms.uFlash.value = flash * 0.08;
  post.mat.uniforms.uVig.value = 0.3;

  renderer.info.reset();
  post.render(scene, camera);
  stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles; stats.ms = lerp(stats.ms, performance.now() - t0, 0.1);
  if (photoReq) { photoReq = false; takePhoto(); }

  // HUD
  hudT -= dt; toastT -= dt;
  if (toastT > 0 && !player.landing && player.mode !== 'fly' && $('toast').textContent === 'Pousando…') toastT = 0; // já pousou: tira o aviso
  if (toastT <= 0) $('toast').classList.remove('show');
  if (playing && hudT <= 0) { hudT = 0.1; updateHUD(ll, pll, camAlt, doy); }
}

const NUM = new Intl.NumberFormat('pt-BR');
const CARD = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'];
function updateHUD(ll, pll, camAlt, doy) {
  const kmh = Math.round(player.speed * 3.6);
  $('spd-num').textContent = kmh;
  const m = player.speed / speedOfSound(player.y);
  const mach = $('spd-mach');
  mach.textContent = m >= 0.3 && player.y < 100000 ? 'MACH ' + m.toFixed(2) : player.y >= 100000 ? 'ÓRBITA' : '';
  mach.classList.toggle('super', m >= 1);
  const aoff = altOffset(pll.lat, pll.lon), alt = player.y - aoff; // bacia do Cáspio: o relevo foi subido, a altitude mostrada não
  $('spd-alt').textContent = 'ALT ' + (alt > 10000 ? NUM.format(Math.round(alt / 100) / 10) + ' km' : NUM.format(Math.round(alt)) + ' m') + ' · ' + NUM.format(Math.round(Math.max(player.agl, 0))) + ' m do solo';
  $('loc-name').textContent = place.name || '—';
  $('loc-sub').textContent = place.sub || '';
  const ns = pll.lat >= 0 ? 'N' : 'S', ew = pll.lon >= 0 ? 'L' : 'O';
  $('loc-coord').textContent = `${Math.abs(pll.lat).toFixed(3)}° ${ns} ${Math.abs(pll.lon).toFixed(3)}° ${ew} · solo ${NUM.format(Math.round(player.ground - aoff))} m`;
  const t = fmtTime(simUtc + hourOffsetMs);
  if (menuOpen) { // ajustes: o número ao lado da barra mostra a hora do jogo; com "Agora" ligado, a barra acompanha o relógio
    $('set-hour-v').textContent = t;
    if (S.now && document.activeElement !== $('set-hour')) { const [hh, mm] = t.split(':'); $('set-hour').value = +hh + Math.round(+mm / 15) / 4; }
  }
  const air = player.y > 90000 ? '' : ` · ${Math.round(env.tempAir)} °C no ar`;
  $('loc-wx').textContent = `${t} · ${seasonName(pll.lat, doy)} · ${weather.desc || ''}${weather.live ? (weather.forecast ? ' (previsão)' : ' (ao vivo)') : ''} · ${Math.round(weather.temp)} °C no solo${air} · vento ${Math.round(weather.wind)} km/h · nuvens ${Math.round(weather.cover)}%`;
  // bússola
  const hd = ((player.yaw / DEG) % 360 + 360) % 360;
  const strip = $('compass-strip');
  if (!strip.dataset.built) {
    let h = '';
    for (let r = 0; r < 3; r++) for (let d = 0; d < 360; d += 15) { const c = d % 45 === 0 ? CARD[d / 45] : d % 45 === 0 ? '' : '·'; h += `<span class="${d % 90 === 0 ? 'c' : ''}">${d % 45 === 0 ? c : String(d)}</span>`; }
    strip.innerHTML = h; strip.dataset.built = 1;
  }
  strip.style.transform = `translateX(${-(360 + hd) / 15 * 30 - 15}px)`;
  // dicas
  let hint = '';
  const touch = isTouch, md = player.mode;
  if (navigator.onLine === false) hint = 'Sem internet · o mapa e o relevo carregam quando a conexão voltar';
  else if (arriving) hint = 'Carregando o terreno…';
  else if (md === 'fly') hint = player.landing ? 'Pousando…' : player.hover ? (touch ? 'Analógico: mover · arraste a direita: olhar · TURBO: voar rápido · POUSAR: descer' : 'WASD: mover · mouse: olhar · Shift: turbo · F: pousar · Espaço/Q: subir/descer') : player.speed > 250 ? (touch ? 'Voa para onde você olha · FREIO: parar · PLANAR: wingsuit' : 'Voa para onde você olha · S: frear · X: planar · 1–6: boost') : '';
  else if (md === 'glide') hint = touch ? 'Planando · analógico: virar e mergulhar · TURBO: voltar a voar' : 'Planando · A/D: virar · W/S: mergulhar/frear · Shift: voltar a voar';
  else if (md === 'swim') hint = touch ? 'Nadando · TURBO: nadar rápido · VOAR: sair da água' : 'Nadando · Shift: nadar rápido · F: voar';
  else hint = player.hspeed < 0.3 ? (touch ? 'Analógico: andar · TURBO: correr (2 toques: investida) · PULAR (2×: mortal) · VOAR' : 'WASD: andar · Shift: correr (2×: investida) · Espaço: pular (2×: mortal) · F: voar · G: acenar') : '';
  setHint(hint);
  setLbl('t-fly', md === 'fly' ? (player.landing ? 'CANCELAR' : 'POUSAR') : 'VOAR');
  setLbl('t-a', md === 'fly' ? 'FREIO' : 'PULAR'); $('t-a').style.visibility = md === 'glide' ? 'hidden' : 'visible';
  setLbl('t-x', md === 'fly' ? 'PLANAR' : 'ACENAR'); $('t-x').style.visibility = md === 'fly' || md === 'walk' ? 'visible' : 'hidden';
  setLbl('t-boost', md === 'walk' ? 'CORRER' : 'TURBO');
  $('spd-boost').textContent = `BOOST ${player.boost + 1} · ${BOOSTS[player.boost].name.toUpperCase()}`;
  $('obj').textContent = objectives.pending ? `◆ ${objectives.pending} objetivo${objectives.pending > 1 ? 's' : ''} por perto · ${objectives.total} concluído${objectives.total === 1 ? '' : 's'}` : objectives.total ? `◆ ${objectives.total} objetivos concluídos` : '';
  const L = terrain.loading;
  $('loading').textContent = L > 3 ? `carregando terreno… ${L}` : '';
}

// ---------------- início ----------------
applyWeather();
resize();
G.uSunDir.value.set(0.3, 0.6, -0.5).normalize();
globe.loadTextures(S.img);
$('boot').textContent = 'Versão ' + (typeof __BUILD__ !== 'undefined' ? __BUILD__ : 'dev');
loop();
// posição inicial atrás do menu (cenário de fundo)
frame.set(45.905, 6.86); player.y = 2600; rig.yaw = 205 * DEG; player.launch(rig.yaw, 0, 0); rig.mode = 1;
document.addEventListener('visibilitychange', () => { if (sound.ctx) { if (document.hidden) sound.ctx.suspend?.(); else sound.ctx.resume?.(); } }); // sem som com o jogo em segundo plano
window.__jdm = { sound, setChar, showView, playHere, player, terrain, frame, go, G, S, setHour, rig, NIGHT, nightLights, clouds, PLACES, trees, weather: () => weather, applyWeather, renderer, scene, camera, post, sky, globe, buildings, world, game, landmarks, openTab, inp, avatar, setBoost, physics, objectives, quality: () => Q, fps: () => fps, stats, arriving: () => arriving, takePhoto: () => { photoReq = true; } };
