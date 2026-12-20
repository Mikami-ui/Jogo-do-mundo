// Personagem original (traje wingsuit azul/laranja com botas-jato), física de voo e câmera.
import * as THREE from 'three';
import { RE, clamp, lerp, speedOfSound } from './geo.js';

const SUIT = 0x1c3f9e, SUIT2 = 0x14245a, ACC = 0xff6a1a, SKIN = 0xeeeeee;

function cap(r, len, color, rough = 0.6) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.1 }));
  return m;
}
function limb(r, len, color) {
  // membro com pivô no topo, apontando para -Y
  const g = new THREE.Group();
  const m = cap(r, len, color); m.position.y = -len / 2 - r * 0.3; g.add(m);
  return g;
}

export class Avatar {
  constructor() {
    this.root = new THREE.Group();
    this.body = new THREE.Group(); this.root.add(this.body); // pivô de rotação (centro do corpo)
    const B = new THREE.Group(); B.position.y = -1.0; this.body.add(B); // pés em y=0 no espaço do corpo
    const torso = cap(0.19, 0.42, SUIT, 0.45); torso.position.y = 1.28; torso.scale.set(1.08, 1, 0.8); B.add(torso);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 0.33), new THREE.MeshStandardMaterial({ color: ACC, emissive: ACC, emissiveIntensity: 0.35 }));
    stripe.position.set(0, 1.3, 0); B.add(stripe);
    const pelvis = cap(0.17, 0.12, SUIT2); pelvis.position.y = 0.98; pelvis.scale.set(1.05, 1, 0.8); B.add(pelvis);
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.07), new THREE.MeshStandardMaterial({ color: 0x2a3a66, roughness: 0.45, metalness: 0.3 }));
    pack.position.set(0, 1.32, 0.16); B.add(pack);
    const packLight = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.075), new THREE.MeshStandardMaterial({ color: ACC, emissive: ACC, emissiveIntensity: 0.8 }));
    packLight.position.set(0, 1.42, 0.165); B.add(packLight);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.135, 20, 14), new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.25, metalness: 0.2 }));
    helmet.position.y = 1.72; helmet.scale.set(1, 1.1, 1.05); B.add(helmet);
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.27), new THREE.MeshStandardMaterial({ color: ACC, emissive: ACC, emissiveIntensity: 0.3 }));
    crest.position.set(0, 1.86, 0.01); B.add(crest);
    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.128, 20, 12, Math.PI * 1.15, Math.PI * 0.7, Math.PI * 0.3, Math.PI * 0.35),
      new THREE.MeshStandardMaterial({ color: 0x0b0d14, roughness: 0.05, metalness: 0.9, emissive: 0xff7a30, emissiveIntensity: 0.08 }));
    visor.position.copy(helmet.position); visor.scale.set(1.06, 1.12, 1.1); B.add(visor);
    const mk = (side) => {
      const sh = new THREE.Group(); sh.position.set(0.25 * side, 1.5, 0); B.add(sh);
      const upper = limb(0.06, 0.26, SUIT); sh.add(upper);
      const el = new THREE.Group(); el.position.y = -0.33; upper.add(el);
      const fore = limb(0.05, 0.24, SUIT); el.add(fore);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), new THREE.MeshStandardMaterial({ color: 0x1a1a1a })); hand.position.y = -0.33; fore.add(hand);
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.05, 10), new THREE.MeshStandardMaterial({ color: ACC, emissive: ACC, emissiveIntensity: 0.5 })); cuff.position.y = -0.27; fore.add(cuff);
      const hip = new THREE.Group(); hip.position.set(0.1 * side, 0.94, 0); B.add(hip);
      const thigh = limb(0.08, 0.34, SUIT2); hip.add(thigh);
      const kn = new THREE.Group(); kn.position.y = -0.44; thigh.add(kn);
      const shin = limb(0.065, 0.32, SUIT); kn.add(shin);
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 0.2), new THREE.MeshStandardMaterial({ color: 0x3a4255, metalness: 0.5, roughness: 0.35 }));
      boot.position.set(0, -0.44, -0.04); shin.add(boot);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.7, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false }));
      flame.position.set(0, -0.82, 0); flame.rotation.x = Math.PI; shin.add(flame);
      return { sh, upper, el, hand, hip, thigh, kn, flame };
    };
    this.L = mk(-1); this.R = mk(1);
    // membranas do wingsuit (atualizadas por quadro)
    this.wingGeo = new THREE.BufferGeometry();
    this.wingPos = new Float32Array(3 * 3 * 3);
    this.wingGeo.setAttribute('position', new THREE.BufferAttribute(this.wingPos, 3));
    this.wing = new THREE.Mesh(this.wingGeo, new THREE.MeshStandardMaterial({ color: SUIT, side: THREE.DoubleSide, roughness: 0.55, transparent: true, opacity: 0.94 }));
    this.wing.frustumCulled = false;
    B.add(this.wing);
    this.B = B;
    // materiais agrupados por papel, para personalizar as cores
    this.parts = { suit: [], suit2: [], acc: [], helmet: [] };
    this.root.traverse((o) => {
      if (!o.isMesh || !o.material.color) return;
      const hex = o.material.color.getHex();
      if (hex === SUIT) this.parts.suit.push(o.material); else if (hex === SUIT2) this.parts.suit2.push(o.material);
      else if (hex === ACC) this.parts.acc.push(o.material); else if (hex === SKIN) this.parts.helmet.push(o.material);
    });
    this.t = 0; this.fly = 1; this.walkPhase = 0;
    this.tmp = new THREE.Vector3(); this.inv = new THREE.Matrix4();
    this.handL = new THREE.Vector3(); this.handR = new THREE.Vector3();
  }
  setColors(suit, acc, helmet) {
    const c = new THREE.Color(suit);
    for (const m of this.parts.suit) m.color.copy(c);
    for (const m of this.parts.suit2) m.color.copy(c).multiplyScalar(0.5);
    for (const m of this.parts.acc) { m.color.set(acc); if (m.emissive) m.emissive.set(acc); }
    for (const m of this.parts.helmet) m.color.set(helmet);
  }
  // pose: fly (0..1), spread (abertura do wingsuit), walk speed, boost
  animate(dt, s) {
    this.t += dt;
    const k = 1 - Math.exp(-dt * 6);
    this.fly = lerp(this.fly, s.fly, k);
    const f = this.fly;
    this.body.rotation.x = -Math.PI / 2 * f * (s.upright ? 0.55 : 1);
    this.walkPhase += dt * s.walk * 1.6;
    const sw = Math.sin(this.walkPhase) * Math.min(s.walk / 5, 1) * (1 - f);
    const flut = Math.sin(this.t * 21) * 0.025 * s.flutter;
    for (const [side, P] of [[-1, this.L], [1, this.R]]) {
      // braços: em voo abertos (asa), andando balançam
      const spread = s.spread;
      P.sh.rotation.z = side * lerp(0.12, lerp(0.35, 1.25, spread), f) + flut * side;
      P.sh.rotation.x = lerp(sw * side * 0.9, lerp(-0.1, 0.25, spread), f);
      P.el.rotation.x = lerp(-0.25 - Math.max(0, sw * side) * 0.5, -0.05, f);
      P.hip.rotation.z = side * lerp(0.03, 0.05 + spread * 0.17, f);
      P.hip.rotation.x = lerp(-sw * side * 0.8, s.upright ? 0.25 : 0.06, f);
      P.kn.rotation.x = lerp(Math.max(0, sw * side) * 1.1, s.upright ? 0.5 : 0.1 + flut, f);
      P.flame.material.opacity = s.boost * (0.6 + Math.random() * 0.4);
      P.flame.scale.set(1, 0.6 + s.boost * (1.2 + Math.random() * 0.8), 1);
    }
    // membranas: ombro-pulso-quadril e entre as pernas
    this.B.updateMatrixWorld(true);
    this.inv.copy(this.B.matrixWorld).invert();
    const lp = (o, v) => o.getWorldPosition(v).applyMatrix4(this.inv);
    const sL = lp(this.L.sh, new THREE.Vector3()), sR = lp(this.R.sh, new THREE.Vector3());
    const hL = lp(this.L.hand, new THREE.Vector3()), hR = lp(this.R.hand, new THREE.Vector3());
    const pL = lp(this.L.hip, new THREE.Vector3()), pR = lp(this.R.hip, new THREE.Vector3());
    const aL = lp(this.L.kn, new THREE.Vector3()), aR = lp(this.R.kn, new THREE.Vector3());
    const w = this.wingPos; let i = 0;
    const put = (...vs) => { for (const v of vs) { w[i++] = v.x; w[i++] = v.y; w[i++] = v.z; } };
    put(sL, hL, pL); put(sR, pR, hR);
    const mid = pL.clone().add(pR).multiplyScalar(0.5);
    const ankL = aL.clone().lerp(pL, -0.9), ankR = aR.clone().lerp(pR, -0.9);
    put(mid, ankL, ankR);
    this.wingGeo.attributes.position.needsUpdate = true;
    this.wingGeo.computeVertexNormals();
    this.wing.visible = f > 0.3;
    this.wing.material.opacity = 0.94 * clamp((f - 0.3) / 0.4, 0, 1);
    this.L.hand.getWorldPosition(this.handL); this.R.hand.getWorldPosition(this.handR);
  }
}

// ---------------- física ----------------
// Níveis de boost: velocidade de cruzeiro (analógico) e velocidade máxima com o TURBO (m/s)
export const BOOSTS = [
  { name: 'Passeio', cruise: 12, top: 70, run: 9 },
  { name: 'Rápido', cruise: 30, top: 250, run: 12 },
  { name: 'Supersônico', cruise: 60, top: 680, run: 16 },
  { name: 'Hipersônico', cruise: 110, top: 2040, run: 20 },
  { name: 'Orbital', cruise: 160, top: 7800, run: 24 },
  { name: 'Máximo', cruise: 200, top: Infinity, run: 28 },
];
// mola criticamente amortecida (começa e termina sem tranco, não passa do ponto); devolve [valor, velocidade]
export const spring = (x, v, target, om, dt) => {
  const e = om * dt, ex = 1 / (1 + e + 0.48 * e * e + 0.235 * e * e * e), ch = x - target, tp = (v + om * ch) * dt;
  return [target + (ch + tp) * ex, (v - om * tp) * ex];
};
const angDiff = (a, b) => { let d = (a - b) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };

const MAX_WALK_SLOPE = 1.4; // desnível por metro horizontal, como no limite de paredão das árvores
// queda para pousar (m/s): deriva pelo analógico e mergulho do TURBO. Um paraquedista de barriga para baixo cai a
// ~55 m/s e desliza poucos metros por segundo; de cabeça para baixo passa de 80 m/s. O mergulho do jogo (com a
// mochila-jato empurrando) cai até 150 m/s e avança 75 m/s, uns 60° abaixo do horizonte
export const DRIFT = 9, DIVE_TRACK = 75, DIVE_FALL = 150;

export class Player {
  constructor() {
    this.x = 0; this.y = 2000; this.z = 0;
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.yaw = 0; this.pitch = 0; this.roll = 0; this.speed = 0;
    this.mode = 'fly'; // walk | swim | fly | glide
    this.boost = 1; this.agl = 1000; this.ground = 0; this.onWater = false; this.waterLevel = 0;
    this.onGround = false; this.hover = true; this.landing = false; this.landT = 0; this.t = 0;
    this.events = []; this.boostAmt = 0; this.machPrev = 0;
    this.jumps = 0; this.coyote = 0; this.jumpBuf = 0; this.dashT = 0; this.dashT0 = -9; this.fallMax = 0;
    this.phys = null; this.pfloor = -Infinity;
    this.dir = new THREE.Vector3(0, 0, -1); this.L = new THREE.Vector3(); this.tmp = new THREE.Vector3();
    this.stickX = 0; this.stickXV = 0; this.turnRate = 0; this.turnRateV = 0; // voo: analógico e curva com inércia
  }
  forward(out) {
    if (this.speed > 2) return out.set(this.vx, this.vy, this.vz).multiplyScalar(1 / this.speed);
    const cp = Math.cos(this.pitch);
    return out.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
  }
  get mach() { return this.speed / speedOfSound(this.y); }
  get hspeed() { return Math.hypot(this.vx, this.vz); }
  // coloca o jogador voando numa direção (teletransporte)
  launch(yaw, pitch, speed) {
    this.mode = 'fly'; this.landing = false; this.yaw = yaw; this.pitch = pitch;
    this.dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    this.speed = speed; this.vx = this.dir.x * speed; this.vy = this.dir.y * speed; this.vz = this.dir.z * speed;
    this.hover = speed < 14; this.machPrev = this.mach;
  }
  // terreno, água e construções num ponto
  probe(terrain, world, x, z) {
    const g = terrain.heightAt(x, z, true);
    const lake = world.waterAt(x, z);
    let sea = !!g.water;
    if (sea) { const c = terrain.colorAt(x, z); if (c && c[0] > c[2] * 1.12 && c[0] + c[1] + c[2] > 300) sea = false; } // areia clara na foto: é praia
    else if (g.ok && !g.ice && g.h < 6 && !lake && !world.surfaceAt(x, z) && !world.waterKnown?.(x, z)) { // costa: o relevo às vezes marca o mar 1–4 m acima de zero; a foto azul-escura decide (até 6 m e fora da rua: sombra de prédio na foto também é azul-escura, e em Haia o jogador nadava no meio da cidade). Só enquanto o mapa de água do lugar não chegou: depois o mar e o lago vêm dos polígonos (em Miami Beach a piscina do hotel na foto virava mar e o jogador nadava no chão)
      if (terrain.photoWaterAt?.(x, z)) sea = true; // a mesma regra do chão desenhado (sombra de prédio não é mar)
    }
    const surf=world.surfaceAt(x,z,this.y-1);
    // O traçado do lago pode passar pela rua. A água foi recortada ali,
    // mas sob uma ponte o mesmo ponto pode ser navegável a outra altura.
    const paved=surf && (surf.kind==='road'||surf.kind==='walk') &&
      (!surf.bridge || this.y-1>=surf.y-.9);
    const level=lake ? (lake.ocean ? Math.max(g.h,0) : lake.level??(g.h+.45)) : g.water ? 0 : g.h;
    // O contorno pode avançar pelo barranco. Uma lâmina enterrada
    // não sustenta o nadador. Em canais, se o chão chega aos pés
    // (1 m abaixo do centro), o personagem continua em pé.
    const inland = lake && !lake.small &&
      (lake.ocean || (lake.linear ? g.ok && level-g.h>1 : !g.ok || level>=g.h));
    return { ground:g.h, ok:g.ok, water:!paved && (sea || !!inland), level, surf };
  }
  // piso sob os pés: terreno, pista/calçada/ponte e topo de objetos sólidos (telhado, pedra, banco, muro)
  floorOf(e, feet) {
    let floor = e.ground + 1;
    if (e.surf && feet >= e.surf.y - (e.surf.kind === 'wall' ? 1.6 : 0.9)) floor = Math.max(floor, e.surf.y + 1); // escada da muralha: sobe até 1,6 m num passo
    if (this.pfloor > -1e8 && feet >= this.pfloor - 0.5) floor = Math.max(floor, this.pfloor + 1);
    return floor;
  }
  // move o cilindro do jogador (raio 34 cm) resolvendo a colisão: é empurrado para fora do obstáculo e perde só a
  // parte da velocidade que entra nele, então desliza em paredes e quinas. step = degrau que sobe sozinho.
  move(dt, step) {
    const feet = this.y - 1;
    if (!this.phys) { this.x += this.vx * dt; this.z += this.vz * dt; this.pfloor = -Infinity; return false; }
    const r = this.phys.resolve(this.x + this.vx * dt, this.z + this.vz * dt, 0.34, feet + 0.02, feet + 1.8, step);
    this.x = r.x; this.z = r.z; this.pfloor = r.floor;
    if (r.hit) { const d = this.vx * r.nx + this.vz * r.nz; if (d < 0) { this.vx -= r.nx * d; this.vz -= r.nz * d; } }
    return r.hit;
  }
  // Entre dois quadros o voo pode cruzar uma crista inteira. Procurar
  // contato também no caminho, com limite de amostras para o turbo.
  moveAir(dt, terrain) {
    const x = this.x, z = this.z, y = this.y;
    // Velocidade em m/s na altitude de voo. Só a projeção horizontal
    // na superfície percorre um arco menor, a subida continua em metros.
    const radius = RE + Math.max(0,y + this.vy*dt/2);
    const hit = this.move(dt * RE / radius, 0);
    this.y += this.vy * dt;
    const dx = this.x - x, dz = this.z - z, dy = this.y - y;
    if (Math.min(y, this.y) > 9000) return hit;
    const steps = Math.min(48, Math.ceil(Math.hypot(dx, dz) / 5));
    if (steps <= 1) return hit; // o destino já será resolvido no passo normal
    for (let i = 1; i <= steps; i++) {
      const t = i / steps, px = x + dx * t, pz = z + dz * t;
      const g = terrain.heightAt(px, pz, true);
      if (g.ok && !g.water && g.h + 1 > y + dy * t) {
        // Refinar a entrada na encosta, sem lançar o jogador até o topo.
        let lo = (i - 1) / steps, hi = t;
        for (let j = 0; j < 6; j++) {
          const mid = (lo + hi) / 2;
          const h = terrain.heightAt(x + dx * mid, z + dz * mid, true);
          if (h.ok && !h.water && h.h + 1 > y + dy * mid) hi = mid;
          else lo = mid;
        }
        this.x = x + dx * hi; this.z = z + dz * hi; this.y = y + dy * hi;
        this.pfloor = -Infinity;
        return false; // o contato com a encosta precede o obstáculo no destino
      }
    }
    return hit;
  }
  // A seleção de detalhe ocorre depois da física. Manter o apoio na
  // nova malha no próprio quadro, sem puxar saltos ou telhados para baixo.
  syncGround(terrain, world) {
    if (this.mode !== 'walk' || !this.onGround || this.onWater) return;
    const e = this.probe(terrain, world, this.x, this.z);
    if (!e.ok || e.water) return;
    const floor = this.floorOf(e, this.y - 1);
    if (Math.abs(this.y - 1 - this.ground) < 0.01 || floor > this.y) this.y = floor;
    this.ground = e.ground;
    this.agl = this.y - floor;
  }
  toggleFly() {
    if (this.mode === 'fly') { this.landing = !this.landing; if (this.landing) this.events.push('landing'); }
    else {
      const fromWater = this.mode === 'swim';
      if (fromWater) this.events.push('splash');
      const wasGround = this.mode !== 'glide';
      this.mode = 'fly'; this.landing = false; this.hover = this.speed < 14;
      if (wasGround) { this.y += 0.6; this.vy = 6; this.vx *= 0.5; this.vz *= 0.5; }
      if (fromWater) this.y = Math.max(this.y, this.waterLevel + 1.6); // sai da água de uma vez (senão a água puxa de volta)
      this.events.push('takeoff');
    }
  }
  update(dt, inp, terrain, world, cam) {
    this.t += dt;
    const here = this.probe(terrain, world, this.x, this.z);
    this.waterLevel = here.level;
    let e;
    const alt = Math.max(this.y, 0), rho = Math.exp(-alt / 8500);
    const B = BOOSTS[this.boost];
    const turbo = !!inp.turbo;
    this.boostAmt = lerp(this.boostAmt, turbo && this.mode !== 'swim' ? 1 : 0, 1 - Math.exp(-dt * 6));
    this.landT = Math.max(0, this.landT - dt);
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cpt = Math.cos(cam.pitch);
    const L = this.L.set(sy * cpt, Math.sin(cam.pitch), -cy * cpt);
    const m = Math.min(Math.hypot(inp.mx, inp.my), 1);
    if (inp.fly()) this.toggleFly();
    // investida (toque duplo no TURBO ou V): arrancada curta na direção do movimento; recarrega em 0,7 s
    const dashReq = inp.dash?.() && this.t - this.dashT0 > 0.7;
    this.dashT = Math.max(0, this.dashT - dt);
    if (inp.glide() && this.mode === 'fly' && this.agl > 4) { this.mode = 'glide'; this.landing = false; this.speed = Math.max(this.speed, 22); this.pitch = Math.min(this.pitch, -0.2); this.yaw = Math.atan2(this.dir.x, -this.dir.z); this.events.push('release'); }

    if (this.mode === 'walk' || this.mode === 'swim') {
      const swim = this.mode === 'swim';
      // direção do analógico relativa à câmera
      let tx = 0, tz = 0;
      if (m > 0.06) {
        const a = cam.yaw + Math.atan2(inp.mx, inp.my);
        const sp = swim ? (turbo ? 4.6 : 1.9) * m : turbo ? B.run * Math.max(m, 0.6) : m < 0.45 ? (m / 0.45) * 1.7 : lerp(1.7, 6.4, (m - 0.45) / 0.55);
        tx = Math.sin(a) * sp; tz = -Math.cos(a) * sp;
        this.yaw += angDiff(a, this.yaw) * (1 - Math.exp(-dt * (swim ? 5 : 12)));
      }
      if (dashReq && !swim) {
        const a = m > 0.06 ? cam.yaw + Math.atan2(inp.mx, inp.my) : this.yaw, ds = Math.max(17, B.run * 1.5);
        this.yaw = a; this.vx = Math.sin(a) * ds; this.vz = -Math.cos(a) * ds; this.dashT = 0.28; this.dashT0 = this.t;
        if (!this.onGround) this.vy = Math.max(this.vy, 2.5);
        this.events.push(this.onGround ? 'dash' : 'dashAir');
      }
      // durante a investida a velocidade se mantém (sem atrito) e cai pouco
      const acc = this.dashT > 0 ? 0 : 1 - Math.exp(-dt * (swim ? 3 : this.onGround ? 11 : 2.2));
      this.vx += (tx - this.vx) * acc; this.vz += (tz - this.vz) * acc;
      const v0 = this.hspeed, x0 = this.x, z0 = this.z, prevFloor = this.pfloor;
      if (this.move(dt, 0.45) && v0 > 8 && this.hspeed < v0 * 0.6 && this.t - (this.bonkT || 0) > 0.5) { this.bonkT = this.t; this.events.push('bonk'); }
      e = this.probe(terrain, world, this.x, this.z);
      const feet = this.y - 1;
      const stride = Math.hypot(this.x - x0, this.z - z0);
      // Um paredão não é um degrau. Comparar com a inclinação local
      // para o mesmo limite valer em passos curtos e longos.
      // Ao sair da água o apoio anterior é a superfície, não o fundo.
      const limit = stride * MAX_WALK_SLOPE;
      const steep = swim
        ? here.water && e.ground - here.level > Math.max(.45,limit)
        : !e.surf && e.ground > feet && e.ground - here.ground > limit;
      if (steep && here.ok && e.ok && !e.water && stride > 0) {
        this.x = x0; this.z = z0; this.pfloor = prevFloor;
        this.vx = this.vz = 0; e = here;
      }
      const floor = this.floorOf(e, feet);
      if (swim) {
        if (!e.water) { this.mode = 'walk'; this.y = Math.max(this.y, floor); this.vy = 0; this.onGround = true; this.events.push('land'); }
        else {
          this.y = lerp(this.y, e.level + 0.02 + Math.sin(this.t * 2.2) * 0.035, 1 - Math.exp(-dt * 6)); this.vy = 0;
          if (inp.jump()) this.toggleFly();
        }
        if (e.water) this.onGround = false;
      } else {
        const was = this.onGround;
        // pulo com tolerância: vale apertar um pouco antes de tocar o chão (buffer) ou logo depois de sair da beirada
        // (coyote); no ar, um segundo pulo com mortal
        this.coyote = this.onGround ? 0.12 : Math.max(0, this.coyote - dt);
        this.jumpBuf = inp.jump() ? 0.15 : Math.max(0, this.jumpBuf - dt);
        if (this.onGround) this.jumps = 0;
        if (this.jumpBuf > 0 && (this.onGround || this.coyote > 0) && this.jumps === 0) {
          // O passo horizontal já aconteceu. Saltar do novo piso na subida.
          if (was) this.y = Math.max(this.y, floor);
          this.vy = turbo ? 9.5 : 6.8; this.onGround = false; this.coyote = 0;
          this.jumpBuf = 0; this.jumps = 1; this.events.push('jump');
        }
        else if (this.jumpBuf > 0 && !this.onGround && this.jumps < 2) { this.vy = turbo ? 11 : 8.6; this.jumpBuf = 0; this.jumps = 2; this.events.push('jump2'); }
        this.vy -= (this.dashT > 0 ? 6 : 19) * dt;
        this.fallMax = this.onGround ? 0 : Math.min(this.fallMax, this.vy);
        this.y += this.vy * dt;
        const followSlope = was && this.vy <= 0 && this.y - floor < Math.max(0.75, stride * MAX_WALK_SLOPE) &&
          (this.y - floor < 0.75 || (!here.surf && !e.surf && prevFloor === -Infinity));
        if (this.y <= floor || followSlope) {
          if (this.vy < -11) { this.landT = 0.32; this.events.push(this.vy < -30 ? 'impact' : 'land'); if (this.vy < -17) this.events.push('superland'); }
          this.y = floor; this.vy = 0; this.onGround = true;
        } else this.onGround = false;
        if (e.water && this.y <= e.level + 1.15) { this.mode = 'swim'; this.onGround = false; if (this.vy < -4 || this.hspeed > 5) this.events.push('splash'); this.vy = 0; }
        // caiu de muito alto: abre o wingsuit
        else if (!this.onGround && this.y - floor > 45 && this.vy < -24) { this.mode = 'glide'; this.speed = Math.hypot(this.vx, this.vy, this.vz); this.pitch = -0.6; this.events.push('release'); }
      }
      this.pitch = 0; this.roll = lerp(this.roll, 0, 1 - Math.exp(-dt * 8));
      this.speed = Math.hypot(this.vx, this.vy, this.vz); this.hover = false; this.landing = false;
      this.agl = this.y - floor;
    } else if (this.mode === 'fly') {
      const fwd = Math.max(inp.my, 0), back = Math.max(-inp.my, 0);
      const vmaxAir = Math.min(1700 * Math.exp(alt / 12000), 120000);
      const sT = this.landing ? 0 : turbo ? Math.min(B.top, vmaxAir) : fwd * B.cruise;
      let s = this.speed;
      const flight = !this.landing && (s > 14 || sT > 14);
      const d = this.dir;
      if (dashReq) { // arrancada: no voo soma velocidade; pairando, dispara para onde a câmera olha
        if (!flight) { d.copy(L); s = Math.max(s, 38); }
        else s = Math.min(s + Math.max(40, s * 0.5), Math.max(vmaxAir * 1.2, s));
        this.dashT0 = this.t; this.events.push('dashFly');
      }
      if (flight || dashReq) {
        // voo rápido: voa para onde a câmera aponta; o analógico vira (X) e acelera/freia (Y). O analógico entra com
        // mola (a curva começa e termina macia, como num avião, mesmo com o dedo pulando no celular)
        [this.stickX, this.stickXV] = spring(this.stickX, this.stickXV, inp.mx, 7, dt);
        cam.yaw += this.stickX * lerp(1.5, 0.55, clamp(s / 1500, 0, 1)) * dt;
        if (s < 1.5) d.copy(L);
        // só muda de rumo quando o jogador pilota (analógico ou turbo); sem comando, segue reto e a visão fica livre.
        // O corpo tem inércia de giro: acelera a curva aos poucos, gira até ~3 rad/s devagar e vai suavizando ao chegar
        // na direção da câmera (sem parar seco nem sacudir)
        const steer = fwd > 0.05 || turbo || Math.abs(inp.mx) > 0.05;
        const ang = d.angleTo(L), wMax = lerp(3.2, 1.3, clamp(s / 1200, 0, 1));
        // (giro com aceleração limitada: ganha velocidade aos poucos e freia na medida certa para parar exatamente
        // na direção da câmera, sem parada seca)
        const aMax = 6, rT = steer ? Math.min(wMax, Math.sqrt(2 * aMax * ang), ang * 5) : 0;
        this.turnRate += clamp(rT - this.turnRate, -3 * aMax * dt, aMax * dt); // (freia mais rápido do que acelera)
        const step = Math.min(ang, Math.max(this.turnRate, 0) * dt);
        if (ang > 1e-4 && step > 1e-7) { this.tmp.copy(L).sub(d).multiplyScalar(step / ang); d.add(this.tmp).normalize(); }
        if (inp.brake || back > 0.15) s -= (s * 2.3 + 14) * dt * Math.max(back, inp.brake ? 1 : 0);
        else if (sT > s) s = Math.min(sT, s + (turbo ? (B.top === Infinity ? 26 + s * 0.55 : Math.max((sT - s) * 0.85, 12)) : (sT - s) * 1.3 + 5) * dt);
        else s = Math.max(sT, s - (Math.sqrt(rho) * 0.4 * (s - sT) + 2.5 * Math.sqrt(rho)) * dt);
        s = Math.max(s, 0);
        this.vx = d.x * s; this.vy = d.y * s; this.vz = d.z * s;
        const yawT = Math.atan2(d.x, -d.z);
        const dy = angDiff(yawT, this.yaw);
        this.roll = lerp(this.roll, clamp(-dy / Math.max(dt, 1e-3) * 0.55 - this.stickX * 0.5, -1.1, 1.1) * clamp(s / 30, 0.3, 1), 1 - Math.exp(-dt * 4));
        this.yaw = yawT; this.pitch = Math.asin(clamp(d.y, -1, 1));
      } else {
        // pairando: move-se em qualquer direção relativa à câmera (para a frente segue o olhar)
        this.stickX = this.stickXV = this.turnRate = this.turnRateV = 0;
        let wx = 0, wy = 0, wz = 0;
        if (this.landing) {
          // descendo para pousar, como um paraquedista: o analógico desloca o corpo (deriva para os lados, para a
          // frente e para trás) e o TURBO vira mergulho, de cabeça para a frente e para baixo, rumo para onde a
          // câmera olha. Perto do chão a deriva some e o pouso acontece no ponto escolhido
          const near = clamp((this.agl - 4) / 36, 0, 1), dive = this.boostAmt;
          const fw = (inp.my * DRIFT + dive * DIVE_TRACK) * near, sd = inp.mx * DRIFT * near;
          wx = sy * fw + cy * sd; wz = -cy * fw + sy * sd;
          wy = -clamp(this.agl * 1.3 + 3, 3, lerp(90, DIVE_FALL, dive));
        }
        else {
          const hv = 11;
          wx = (L.x * inp.my + cy * inp.mx) * hv; wz = (L.z * inp.my + sy * inp.mx) * hv; wy = (L.y * inp.my + (inp.up || 0)) * hv;
          if (inp.brake) { wx = wz = wy = 0; }
        }
        const k = 1 - Math.exp(-dt * 4);
        this.vx += (wx - this.vx) * k; this.vy += (wy - this.vy) * (this.landing ? 1 - Math.exp(-dt * 8) : k); this.vz += (wz - this.vz) * k;
        s = Math.hypot(this.vx, this.vy, this.vz);
        if (s > 0.5) d.set(this.vx, this.vy, this.vz).multiplyScalar(1 / s);
        if (m > 0.1 || s > 2) this.yaw += angDiff(cam.yaw, this.yaw) * (1 - Math.exp(-dt * 6));
        this.pitch = lerp(this.pitch, 0, 1 - Math.exp(-dt * 6)); this.roll = lerp(this.roll, -inp.mx * 0.22, 1 - Math.exp(-dt * 5));
      }
      this.speed = s; this.hover = !flight; this.onGround = false;
      const py = this.y;
      // parede: em voo rápido quica para cima; pairando só desliza (dá para subir rente à parede)
      if (this.moveAir(dt, terrain) && flight && s > 12) {
        if (s > 20) this.events.push('impact');
        s *= 0.25; this.speed = s; d.y = Math.abs(d.y) + 0.3; d.normalize();
        this.vx = d.x * s; this.vz = d.z * s; this.vy = d.y * s; this.y = py + this.vy * dt;
      }
      e = this.probe(terrain, world, this.x, this.z);
      const floor = this.floorOf(e, py - 1);
      if (e.water && this.y < e.level + 1.0 && floor <= e.level + 1.1) {
        if (this.landing || (s < 18 && this.vy < 1)) { this.mode = 'swim'; this.landing = false; this.events.push('splash'); this.vy = 0; }
        else { if (this.vy < -15) this.events.push('splash'); this.y = e.level + 1.0; d.y = Math.max(d.y, 0.03); d.normalize(); }
      } else if (this.y < floor) {
        if (this.vy < -20 && !this.landing) { this.events.push('impact'); s *= 0.5; this.speed = s; }
        this.y = floor;
        if (this.landing || (s < 16 && !turbo)) { this.mode = 'walk'; this.landing = false; this.onGround = true; this.landT = 0.3; this.vy = 0; this.events.push('land', 'superland'); }
        else { d.y = Math.max(d.y, 0.03); d.normalize(); }
      }
      this.agl = this.y - floor;
    } else {
      // planando de wingsuit: vira com o analógico (X); para a frente mergulha, para trás freia o mergulho
      cam.yaw += inp.mx * 1.0 * dt;
      this.yaw += angDiff(cam.yaw, this.yaw) * (1 - Math.exp(-dt * 3));
      this.pitch = lerp(this.pitch, -0.4 - inp.my * 0.32, 1 - Math.exp(-dt * 2.2));
      let s = this.speed;
      if (dashReq) { s += 30; this.dashT0 = this.t; this.events.push('dashFly'); }
      s += (-9.81 * Math.sin(this.pitch) - 0.00145 * rho * s * s) * dt;
      if (rho < 0.2) s += 9.81 * dt * 0.5;
      s = Math.max(s, 5); this.speed = s;
      const d = this.dir.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
      this.vx = d.x * s; this.vy = d.y * s; this.vz = d.z * s;
      this.roll = lerp(this.roll, -inp.mx * 0.7, 1 - Math.exp(-dt * 4));
      const py = this.y;
      const hit = this.moveAir(dt, terrain);
      e = this.probe(terrain, world, this.x, this.z);
      const floor = this.floorOf(e, py - 1);
      this.onGround = false;
      if (turbo || inp.jump()) { this.mode = 'fly'; this.hover = false; this.y = Math.max(this.y, floor); this.events.push('takeoff'); }
      else if (e.water && this.y < e.level + 1.0 && floor <= e.level + 1.1) { this.mode = 'swim'; this.events.push('splash'); this.vx *= 0.2; this.vz *= 0.2; this.vy = 0; }
      else if (this.y < floor || hit) {
        if (s > 32 || hit) this.events.push('impact');
        this.y = Math.max(this.y, floor); this.mode = 'walk'; this.onGround = this.y <= floor; this.landT = 0.35; this.vx *= 0.15; this.vz *= 0.15; this.vy = 0; this.events.push('land'); if (!hit) this.events.push('superland');
      }
      this.hover = false; this.agl = this.y - floor;
    }
    this.ground = e.ground; this.onWater = e.water; this.waterLevel = e.level;
    // Mach 1: estrondo sônico
    const mc = this.mach;
    if (this.machPrev < 1 && mc >= 1 && rho > 0.05) this.events.push('boom');
    this.machPrev = mc;
  }
}

// ---------------- câmera ----------------
// Órbita livre em torno do personagem: o jogador gira a visão; voando, o personagem segue para onde a câmera aponta.
export class CameraRig {
  constructor(camera) {
    this.camera = camera; this.mode = 0; // 0 normal, 1 perto, 2 primeira pessoa
    this.yaw = 0; this.pitch = -0.12; this.dist = 8; this.shake = 0; this.fov = 65;
    this.L = new THREE.Vector3(); this.look = new THREE.Vector3(); this.tmpA = new THREE.Vector3(); this.tmpB = new THREE.Vector3();
    this.t = 0; this.pv = null; this.acc = new THREE.Vector3(); this.off = new THREE.Vector3(); this.offV = new THREE.Vector3(); // tremor e atraso da câmera
  }
  next() { this.mode = (this.mode + 1) % 3; return ['Câmera normal', 'Câmera próxima', 'Primeira pessoa'][this.mode]; }
  turn(dx, dy) { this.yaw += dx; this.pitch = clamp(this.pitch - dy, -1.45, 1.45); }
  update(dt, p, terrain) {
    const v = p.speed;
    const sp = clamp(Math.log(1 + v / 60) / Math.log(1 + 3000 / 60), 0, 1);
    const ground = p.mode === 'walk' || p.mode === 'swim';
    const cp = Math.cos(this.pitch);
    const L = this.L.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
    const fp = this.mode === 2;
    const want = fp ? 0 : ground ? (this.mode === 1 ? 2.6 : 4.4) : this.mode === 1 ? 4 + sp * 1.5 : 6.5 + sp * 3.5;
    this.dist = lerp(this.dist, want, 1 - Math.exp(-dt * 5));
    // colisão da câmera: se há parede, tronco ou muro entre ela e o personagem, ela se aproxima em vez de atravessar
    let clear = this.dist;
    if (this.phys && !fp && v < 60) {
      const hy = p.y + (ground ? 0.95 : 1.1);
      for (let d = 0.5; d <= this.dist; d += 0.3) if (this.phys.solidAt(p.x - L.x * d, hy - L.y * d, p.z - L.z * d)) { clear = Math.max(0.45, d - 0.4); break; }
    }
    this.cdist = clear < (this.cdist ?? clear) ? clear : lerp(this.cdist ?? clear, clear, 1 - Math.exp(-dt * 4));
    const dist = Math.min(this.dist, this.cdist);
    this.near = !fp && dist < 1.1; // parede logo atrás: a câmera encosta na cabeça e o personagem some (senão o capacete tapa a tela)
    const up = fp ? (ground ? 0.72 : 0.2) : ground ? 0.95 : p.hover ? 1.0 : 1.25;
    const C = { x: p.x - L.x * dist + (fp ? L.x * 0.25 : 0), y: p.y + up - L.y * dist, z: p.z - L.z * dist + (fp ? L.z * 0.25 : 0) };
    // voando, a câmera sente a aceleração: fica um pouco para trás ao acelerar, se adianta ao frear e abre por fora
    // nas curvas, e volta com mola (sem isso ela andava colada no personagem, sem sensação de peso nem de velocidade)
    this.t += dt;
    const air = !ground && !fp && p.vx !== undefined;
    if (air && this.pv && dt > 0 && dt < 0.2) {
      const ax = (p.vx - this.pv.x) / dt, ay = (p.vy - this.pv.y) / dt, az = (p.vz - this.pv.z) / dt;
      if (ax * ax + ay * ay + az * az < 3000 * 3000) this.acc.lerp(this.tmpA.set(ax, ay, az), 1 - Math.exp(-dt * 5)); // (teletransporte não conta)
    } else if (!air) this.acc.set(0, 0, 0);
    if (p.vx !== undefined) (this.pv ||= new THREE.Vector3()).set(p.vx, p.vy, p.vz);
    const ot = this.tmpB.copy(this.acc).multiplyScalar(air ? -0.0045 : 0);
    if (ot.length() > 1.6) ot.setLength(1.6);
    for (const a of ['x', 'y', 'z']) [this.off[a], this.offV[a]] = spring(this.off[a], this.offV[a], ot[a], 4.5, dt);
    C.x += this.off.x; C.y += this.off.y; C.z += this.off.z;
    // Filtrar somente a altura visual dos passos. A física continua sobre
    // o triângulo exato, e a proteção contra encostas tem a última palavra.
    if (p.mode === 'walk' && p.onGround) {
      const delta = (this.walkY ?? p.y) - p.y;
      const lag = Math.abs(delta) < .75 ? clamp(delta * Math.exp(-dt * 10), -.16, .16) : 0;
      this.walkY = p.y + lag;
      C.y += lag;
    } else this.walkY = null;
    const g = terrain.heightAt(C.x, C.z, true);
    // Em cristas e encostas a câmera precisa de folga também nas laterais.
    if (g.ok) { let top = g.h; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, h2 = terrain.heightAt(C.x + Math.cos(a) * 4, C.z + Math.sin(a) * 4, true); if (h2.ok) top = Math.max(top, h2.h); } if (C.y < top + 1.2) C.y = top + 1.2; }
    // tremor em alta velocidade / perto do Mach 1 / impactos
    const m = p.mach;
    const trans = Math.exp(-((m - 1) ** 2) / 0.01) * 0.25;
    const sh = this.shake + (v > 200 ? Math.min((v - 200) / 3000, 0.12) : 0) * Math.exp(-p.y / 15000) + trans;
    this.shake = Math.max(0, this.shake - dt * 1.5);
    // (tremor suave, de vento: soma de ondas em vez de sorteio a cada quadro, que dava um chacoalhar seco; nos impactos
    // as ondas são mais rápidas)
    const t = this.t, f = 1 + Math.min(this.shake, 1) * 2.5;
    const nx = Math.sin(t * 17 * f) * 0.5 + Math.sin(t * 31 * f + 1.3) * 0.3 + Math.sin(t * 53 * f + 2.1) * 0.2;
    const ny = Math.sin(t * 19 * f + 0.7) * 0.5 + Math.sin(t * 29 * f + 2.6) * 0.3 + Math.sin(t * 47 * f + 0.4) * 0.2;
    this.camera.position.set(nx * sh * 0.5, C.y + ny * sh * 0.5, 0);
    this.look.set(L.x, C.y + L.y, L.z);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.look);
    if (!ground) this.camera.rotateZ(p.roll * (fp ? 0.8 : 0.3));
    // a lente abre com a velocidade (sensação de rapidez perto do chão); no espaço não há nada perto para dar essa
    // sensação e a lente aberta (até 96° na vertical, 136° na horizontal com o celular deitado) encolhia e
    // arredondava a Terra como num olho de peixe: lá em cima a lente volta a uma câmera normal (52°, como as fotos
    // da Estação Espacial), e a Terra aparece no tamanho e na curvatura reais
    const space = clamp((p.y - 25000) / 95000, 0, 1);
    const fovT = lerp(62 + sp * 34 + p.boostAmt * 6 + (this.kick || 0), 52, space * space * (3 - 2 * space));
    this.kick = Math.max(0, (this.kick || 0) - dt * 30);
    this.fov = lerp(this.fov, fovT, 1 - Math.exp(-dt * 3));
    this.camera.fov = this.fov; this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    return C;
  }
}
