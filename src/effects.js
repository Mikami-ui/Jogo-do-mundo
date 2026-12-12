// Efeitos: rastros de vapor nas mãos, cone de choque supersônico, anel do estrondo, spray de neve/água/poeira.
import * as THREE from 'three';
import { clamp } from './geo.js';

const TRAIL_VERT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float alpha; varying float vA;
void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vA = alpha * smoothstep(1.5, 7.0, length(mv.xyz)); gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`;
const TRAIL_FRAG = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uCol; varying float vA;
void main(){
  #include <logdepthbuf_fragment>
  gl_FragColor = vec4(uCol, vA); }`;

class Trail {
  constructor(scene, n = 48) {
    this.n = n; this.pts = []; // pontos em coordenadas de mundo (double)
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 2 * 3); this.al = new Float32Array(n * 2);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.al, 1));
    const idx = [];
    for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({ vertexShader: TRAIL_VERT, fragmentShader: TRAIL_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uCol: { value: new THREE.Color(1, 1, 1) } } });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7;
    scene.add(this.mesh); this.geo = g;
  }
  push(p) { this.pts.unshift(p); if (this.pts.length > this.n) this.pts.pop(); }
  update(C, camPos, strength, light, tint) {
    const P = this.pts, n = P.length;
    this.mesh.visible = n > 2 && strength > 0.01;
    if (!this.mesh.visible) return;
    this.mat.uniforms.uCol.value.setRGB(light * tint.r, light * tint.g, light * tint.b);
    const side = new THREE.Vector3(), d = new THREE.Vector3(), v = new THREE.Vector3();
    for (let i = 0; i < this.n; i++) {
      const ii = Math.min(i, n - 1);
      const p = P[ii];
      const q = ii < n - 1 ? P[ii + 1] : P[ii - 1];
      const px = p.x - C.x, py = p.y, pz = p.z - C.z;
      d.set(q.x - p.x, q.y - p.y, q.z - p.z);
      if (ii >= n - 1) d.negate();
      if (d.lengthSq() < 1e-8) d.set(0, 0, 1);
      d.normalize();
      v.set(px - camPos.x, py - camPos.y, pz - camPos.z).normalize();
      side.crossVectors(d, v).normalize();
      const t = i / (this.n - 1);
      const w = 0.03 + t * 0.55;
      this.pos.set([px + side.x * w, py + side.y * w, pz + side.z * w, px - side.x * w, py - side.y * w, pz - side.z * w], i * 6);
      const a = i >= n - 1 ? 0 : strength * (1 - t) * (1 - t) * Math.min(1, i / 2);
      this.al[i * 2] = a; this.al[i * 2 + 1] = a;
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.alpha.needsUpdate = true;
  }
  clear() { this.pts.length = 0; }
}

// barreira do som: efeito desenhado na TELA INTEIRA (não é mais um cone 3D — a câmera ficava dentro da boca do cone e
// aparecia uma "borda" de polígonos). Névoa de vapor em volta do herói perto de Mach 1, riscos de velocidade saindo do centro
// acima de Mach 1 e a onda do estrondo atravessando a tela no instante em que passa a barreira.
const SHOCK_VERT = /* glsl */`
varying vec2 vUv;
void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const SHOCK_FRAG = /* glsl */`
uniform float uMist; uniform float uStreak; uniform float uRing; uniform float uT; uniform float uAsp; uniform vec2 uC; uniform vec3 uCol;
varying vec2 vUv;
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
// ruído que dá a volta no ângulo sem emenda (per = número de células numa volta)
float pn(vec2 p, float per){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  float i0 = mod(i.x, per), i1 = mod(i.x + 1.0, per);
  return mix(mix(h21(vec2(i0, i.y)), h21(vec2(i1, i.y)), f.x), mix(h21(vec2(i0, i.y+1.0)), h21(vec2(i1, i.y+1.0)), f.x), f.y); }
void main(){
  vec2 d = (vUv - uC) * vec2(uAsp, 1.0);
  float r = length(d) + 1e-4;
  float u = atan(d.y, d.x) / 6.2831853 + 0.5;
  float lr = log(r);
  float s1 = pn(vec2(u*64.0, lr*2.0 - uT*6.0), 64.0);
  float s2 = pn(vec2(u*150.0, lr*4.0 - uT*11.0), 150.0);
  float streak = smoothstep(0.55, 0.95, s1*0.55 + s2*0.55);
  float m1 = pn(vec2(u*12.0, lr*1.5 - uT*2.5), 12.0);
  float m2 = pn(vec2(u*28.0 + 7.0, lr*3.0 - uT*4.0), 28.0);
  float mist = m1*0.65 + m2*0.35;
  float hole = smoothstep(0.06, 0.40, r);
  float edge = smoothstep(0.12, 0.95, r);
  float a = hole * (uMist * mist * (0.5 + 0.7*edge) + uStreak * streak * (0.25 + 0.9*edge));
  float ring = 0.0, flash = 0.0;
  if (uRing > 0.0 && uRing < 1.0) {
    float R = uRing * 1.9, w = 0.035 + uRing * 0.09;
    ring = exp(-pow((r - R) / w, 2.0)) * (1.0 - uRing) * (0.6 + 0.4*m2);
    flash = max(0.0, 1.0 - uRing * 5.0) * 0.35;
  }
  gl_FragColor = vec4(uCol, clamp(a + ring*0.75 + flash, 0.0, 0.9));
}`;

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.trailL = new Trail(scene); this.trailR = new Trail(scene); this.tint = new THREE.Color(1, 1, 1);
    // barreira do som em tela inteira (triângulo que cobre a tela; desenhado por cima de tudo, sem teste de profundidade)
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.shockMat = new THREE.ShaderMaterial({ vertexShader: SHOCK_VERT, fragmentShader: SHOCK_FRAG, transparent: true, depthTest: false, depthWrite: false,
      uniforms: { uMist: { value: 0 }, uStreak: { value: 0 }, uRing: { value: 0 }, uT: { value: 0 }, uAsp: { value: 1 }, uC: { value: new THREE.Vector2(0.5, 0.5) }, uCol: { value: new THREE.Color(1, 1, 1) } } });
    this.shock = new THREE.Mesh(sg, this.shockMat); this.shock.frustumCulled = false; this.shock.renderOrder = 30; this.shock.visible = false;
    scene.add(this.shock);
    this.ringT = 99; this.heroScr = new THREE.Vector3();
    // ondas de energia dos poderes (pouso de super-herói, pulo duplo, investida, decolagem): anéis que se abrem e somem
    this.energy = new THREE.Color(0x3dff8a);
    const wg = new THREE.RingGeometry(0.78, 1, 64, 1);
    this.waves = [];
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      m.frustumCulled = false; m.renderOrder = 8; m.visible = false; scene.add(m);
      this.waves.push({ m, t: 99, dur: 0.5, r0: 0.3, r1: 6, x: 0, y: 0, z: 0, n: new THREE.Vector3(0, 1, 0), a: 1 });
    }
    this.wi = 0;
    // partículas
    this.NP = 1500;
    this.pk = new Uint8Array(this.NP); this.pw = new Float64Array(this.NP * 3); this.pv = new Float32Array(this.NP * 3); this.pl = new Float32Array(this.NP); this.pmax = new Float32Array(this.NP); this.pgrow = new Float32Array(this.NP); this.pa = new Float32Array(this.NP).fill(1);
    const g = new THREE.BufferGeometry();
    this.ppos = new Float32Array(this.NP * 3); this.pcol = new Float32Array(this.NP * 4); this.psz = new Float32Array(this.NP);
    g.setAttribute('position', new THREE.BufferAttribute(this.ppos, 3));
    g.setAttribute('pcol', new THREE.BufferAttribute(this.pcol, 4));
    g.setAttribute('psz', new THREE.BufferAttribute(this.psz, 1));
    this.pmat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
      vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 pcol; attribute float psz; varying vec4 vC; uniform float uPx;
void main(){ vC = pcol; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix*mv; gl_PointSize = clamp(psz*uPx/ -mv.z, 0.0, 300.0);
#include <logdepthbuf_vertex>
}`,
      fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
varying vec4 vC; void main(){
#include <logdepthbuf_fragment>
vec2 c = gl_PointCoord-0.5; float a = smoothstep(0.5, 0.0, length(c)); gl_FragColor = vec4(vC.rgb, vC.a*a); }`,
      uniforms: { uPx: { value: 600 } } });
    this.points = new THREE.Points(g, this.pmat); this.points.frustumCulled = false; this.points.renderOrder = 9;
    scene.add(this.points); this.pgeo = g; this.pi = 0;
    this.t = 0;
  }
  emit(x, y, z, vx, vy, vz, life, size, kind) {
    const i = this.pi; this.pi = (this.pi + 1) % this.NP;
    this.pw[i * 3] = x; this.pw[i * 3 + 1] = y; this.pw[i * 3 + 2] = z;
    this.pv[i * 3] = vx; this.pv[i * 3 + 1] = vy; this.pv[i * 3 + 2] = vz;
    this.pl[i] = life; this.pmax[i] = life;
    this.pa[i] = 1; this.psz[i] = size; this.pgrow[i] = kind === 'water' ? size * 0.9 : kind === 'spark' ? size * 0.4 : 6;
    const LEAF = [[0.25, 0.36, 0.12], [0.42, 0.4, 0.14], [0.5, 0.33, 0.13], [0.3, 0.42, 0.16]];
    const E = this.energy;
    const c = kind === 'snow' ? [1, 1, 1.05] : kind === 'water' ? [0.85, 0.9, 0.95] : kind === 'spark' ? [1.6, 1.25, 0.35] : kind === 'energy' ? [E.r * 1.8 + 0.2, E.g * 1.8 + 0.2, E.b * 1.8 + 0.2] : kind === 'leaf' ? LEAF[Math.floor(Math.random() * 4)] : [0.55, 0.47, 0.38];
    if (kind === 'energy') this.pgrow[i] = -size * 0.6;
    this.pk[i] = kind === 'leaf' ? 1 : 0; if (kind === 'leaf') this.pgrow[i] = 0;
    // partículas iluminadas pela luz do momento (brancas de dia, escuras à noite). O piso era 0,05: à noite a luz é ~0,015,
    // e a poeira saía 3× mais clara que tudo em volta (uma coluna bege no meio da tela); faísca continua brilhando
    const L = kind === 'spark' || kind === 'energy' ? Math.max(this.light || 1, 0.25) : Math.max(this.light ?? 1, 0.004);
    this.pcol[i * 4] = c[0] * L; this.pcol[i * 4 + 1] = c[1] * L; this.pcol[i * 4 + 2] = c[2] * L;
  }
  burst(p, kind, n = 120, power = 1) {
    // poeira de pouso comum (power baixo) cresce menos e dura menos: antes virava uma nuvem de 12 m que tapava a tela
    const k = Math.min(1, power * 2);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, s = (5 + Math.random() * 25) * power;
      const w = kind === 'water';
      this.emit(p.x, (w ? Math.max(p.waterLevel || 0, p.ground) : Math.max(p.ground, p.y - 1)) + 0.5, p.z, Math.cos(a) * s * (w ? 0.5 : 1), (4 + Math.random() * 18) * power * (w ? 0.6 : 1), Math.sin(a) * s * (w ? 0.5 : 1), w ? 0.7 + Math.random() * 0.8 : 1.5 + Math.random() * 1.5, w ? 0.3 + Math.random() * 0.6 : 3 + Math.random() * 5, kind);
      if (!w && k < 1) { const q = (this.pi + this.NP - 1) % this.NP; this.pgrow[q] *= k * 0.5; this.psz[q] *= k * k * 0.5; this.pa[q] = 0.4; this.pl[q] = this.pmax[q] = this.pl[q] * (0.5 + 0.5 * k); }
    }
  }
  boom() { this.ringT = 0; }
  // anel de energia: centro (x, y, z) no mundo, normal n (chão = para cima), raio final r1 em dur segundos
  wave(x, y, z, n, r1, dur = 0.5, a = 1) {
    const w = this.waves[this.wi]; this.wi = (this.wi + 1) % this.waves.length;
    Object.assign(w, { t: 0, dur, r0: 0.3, r1, x, y, z, a }); w.n.copy(n);
  }
  // faíscas de energia em volta de um ponto (n partículas, velocidade v)
  sparkle(x, y, z, n = 30, v = 6, size = 0.35) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, b = Math.acos(Math.random() * 2 - 1), s = v * (0.4 + Math.random() * 0.6);
      this.emit(x, y, z, Math.sin(b) * Math.cos(a) * s, Math.cos(b) * s + 1, Math.sin(b) * Math.sin(a) * s, 0.45 + Math.random() * 0.5, size * (0.6 + Math.random() * 0.8), 'energy');
    }
  }
  clear() { this.trailL.clear(); this.trailR.clear(); this.pl.fill(0); }
  update(dt, p, C, camera, avatar, env) {
    this.t += dt; this.light = env.light;
    const f = p.forward(new THREE.Vector3());
    const m = p.mach, rho = Math.exp(-Math.max(p.y, 0) / 8500);
    // rastros das mãos (avatar está em coordenadas relativas à câmera)
    const vis = (p.mode === 'fly' || p.mode === 'glide') && p.speed > 90;
    const str = vis ? clamp((p.speed - 90) / 200, 0, 1) * 0.6 * clamp(rho * 1.4, 0, 1) * (0.35 + env.humidity * 0.5) : 0;
    for (const [tr, h] of [[this.trailL, avatar.handL], [this.trailR, avatar.handR]]) {
      if (vis) tr.push({ x: h.x + C.x, y: h.y, z: h.z + C.z }); else tr.clear();
      tr.update(C, camera.position, str, env.light, this.tint);
    }
    // barreira do som (tela inteira): névoa perto de Mach 1, riscos acima, onda do estrondo
    const flyM = p.mode === 'fly' || p.mode === 'glide' ? 1 : 0;
    const near1 = Math.exp(-((m - 1) ** 2) / 0.006);
    const sup = clamp((m - 1.05) / 2, 0, 1);
    const air = clamp(rho * 1.5, 0, 1) * flyM;
    this.ringT += dt;
    const U = this.shockMat.uniforms;
    U.uMist.value = near1 * 0.55 * air;
    U.uStreak.value = (near1 * 0.3 + sup * 0.6) * air;
    U.uRing.value = this.ringT < 1 ? Math.max(this.ringT, 1e-4) : 0;
    U.uT.value = this.t; U.uAsp.value = camera.aspect || 1;
    U.uCol.value.setRGB(env.light, env.light, env.light);
    this.shock.visible = U.uMist.value > 0.01 || U.uStreak.value > 0.01 || U.uRing.value > 0;
    if (this.shock.visible) {
      const h = this.heroScr.set(p.x - C.x, p.y + 0.3, p.z - C.z).project(camera);
      if (h.z < 1 && Math.abs(h.x) < 1.5 && Math.abs(h.y) < 1.5) U.uC.value.set(h.x * 0.5 + 0.5, h.y * 0.5 + 0.5); else U.uC.value.set(0.5, 0.5);
    }
    // ondas de energia
    for (const w of this.waves) {
      w.t += dt;
      const u = w.t / w.dur;
      w.m.visible = u < 1;
      if (!w.m.visible) continue;
      const e = 1 - (1 - u) ** 3;
      w.m.scale.setScalar(w.r0 + (w.r1 - w.r0) * e);
      w.m.position.set(w.x - C.x, w.y, w.z - C.z);
      w.m.lookAt(w.m.position.x + w.n.x, w.m.position.y + w.n.y, w.m.position.z + w.n.z);
      const L = Math.max(env.light, 0.3);
      w.m.material.color.setRGB((this.energy.r * 0.8 + 0.2) * L, (this.energy.g * 0.8 + 0.2) * L, (this.energy.b * 0.8 + 0.2) * L);
      w.m.material.opacity = (1 - u) * (1 - u) * w.a;
    }
    // spray ao voar rente ao chão
    if ((p.mode === 'fly' || p.mode === 'glide') && p.agl < 35 && p.speed > 30) {
      const kind = p.onWater ? 'water' : env.snowy ? 'snow' : 'dust';
      const n = Math.min(Math.floor(p.speed / 10 * (1 - p.agl / 35)), 25);
      for (let i = 0; i < n; i++) {
        const s = p.speed * 0.25;
        this.emit(p.x - f.x * (2 + Math.random() * 6) + (Math.random() - 0.5) * 4, p.ground + 0.3, p.z - f.z * (2 + Math.random() * 6) + (Math.random() - 0.5) * 4,
          (Math.random() - 0.5) * s + f.x * s, 3 + Math.random() * 12 * (1 - p.agl / 40), (Math.random() - 0.5) * s + f.z * s, 1 + Math.random() * 1.6, 2.5 + Math.random() * 4, kind);
      }
    }
    // vento forte (mais de ~25 km/h) perto do chão: folhas e ciscos passando
    this.windV = env.wind || { x: 0, z: 0 };
    const wms = Math.hypot(this.windV.x, this.windV.z);
    if (wms > 7 && p.agl < 40 && !env.snowy && p.mode !== 'swim') {
      this.leafAcc = (this.leafAcc || 0) + dt * Math.min(30, (wms - 7) * 4);
      while (this.leafAcc >= 1) {
        this.leafAcc -= 1;
        const a = Math.random() * 6.283, d = 4 + Math.random() * 22, ux = -this.windV.x / wms, uz = -this.windV.z / wms;
        this.emit(p.x + ux * 14 + Math.cos(a) * d, p.ground + 0.3 + Math.random() * 4, p.z + uz * 14 + Math.sin(a) * d, this.windV.x * 0.6, 0.5, this.windV.z * 0.6, 4 + Math.random() * 3, 0.14 + Math.random() * 0.12, 'leaf');
      }
    }
    // integra partículas
    for (let i = 0; i < this.NP; i++) {
      const l = this.pl[i];
      if (l <= 0) { this.pcol[i * 4 + 3] = 0; this.ppos[i * 3 + 1] = -1e7; continue; }
      this.pl[i] = l - dt;
      if (this.pk[i]) { // folha: o vento leva, ela tremula e cai devagar
        const wv = this.windV, fl = Math.sin(this.t * 7 + i) * 2.2;
        this.pv[i * 3] += (wv.x - this.pv[i * 3]) * dt * 1.8 + fl * dt; this.pv[i * 3 + 2] += (wv.z - this.pv[i * 3 + 2]) * dt * 1.8 - fl * dt;
        this.pv[i * 3 + 1] += (-0.7 + Math.sin(this.t * 3.1 + i * 1.7) * 1.4 - this.pv[i * 3 + 1]) * dt * 2;
      } else { this.pv[i * 3] *= 1 - dt * 1.5; this.pv[i * 3 + 2] *= 1 - dt * 1.5; this.pv[i * 3 + 1] = this.pv[i * 3 + 1] * (1 - dt * 1.2) - 4 * dt; }
      this.pw[i * 3] += this.pv[i * 3] * dt; this.pw[i * 3 + 1] += this.pv[i * 3 + 1] * dt; this.pw[i * 3 + 2] += this.pv[i * 3 + 2] * dt;
      this.ppos[i * 3] = this.pw[i * 3] - C.x; this.ppos[i * 3 + 1] = this.pw[i * 3 + 1]; this.ppos[i * 3 + 2] = this.pw[i * 3 + 2] - C.z;
      const t = this.pl[i] / this.pmax[i];
      this.pcol[i * 4 + 3] = Math.min(t * 1.5, 1) * 0.75 * this.pa[i];
      this.psz[i] = Math.max(0, this.psz[i] + dt * this.pgrow[i]);
      const L = env.light;
      if (i % 1 === 0) { /* luz */ }
    }
    this.pmat.uniforms.uPx.value = window.innerHeight * 0.9 * env.pr;
    this.pgeo.attributes.position.needsUpdate = true; this.pgeo.attributes.pcol.needsUpdate = true; this.pgeo.attributes.psz.needsUpdate = true;
  }
}
