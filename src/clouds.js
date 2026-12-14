// Nuvens locais (aglomerados de "puffs" em billboard) e precipitação (chuva/neve) ao redor da câmera.
import * as THREE from 'three';
import { ATMO_GLSL } from './atmosphere.js';
import { hash2, mulberry, MERC_MAX } from './geo.js';

// Mesma luz incidente para a camada contínua e os tufos. A densidade
// altera a transmissão, sem pintar uma das camadas com outra cor.
const CLOUD_LIGHT = /* glsl */`
vec3 cloudLight(float altitude, float direct, float thick, float top, vec3 trans, vec3 air) {
  float storm = clamp(uDark,0.,1.6);
  float sunHeight = smoothstep(-.035,.16,uSunDir.y);
  vec3 sun = sunTransmit(altitude,uSunDir.y)*SUNK;
  float shade = mix(1.07,.76,thick) * mix(1.,1.24,top);
  float attenuation = 1.-storm*mix(.39,.17,top);
  vec3 diffuse = uAmbient + uMoon*mix(.58,.78,top);
  vec3 col = (diffuse*shade + sun*direct*mix(.23,1.,sunHeight))*attenuation;
  return col*trans + air + uMoon*.7*(1.-trans);
}
`;

const CLOUD_VERT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${ATMO_GLSL}
attribute vec3 offset; attribute vec2 sz; attribute vec2 cl;
uniform vec3 uAnchor; uniform float uScale;
varying vec2 vC; varying vec3 vAer; varying vec3 vT; varying float vA; varying float vSeed; varying vec3 vView; varying float vLow;
varying float vWY; varying float vBase; varying float vTop; varying vec3 vR; varying vec3 vU; varying vec3 vF;
void main(){
  vec3 wp = vec3(uAnchor.x + offset.x*uScale, offset.y, uAnchor.z + offset.z*uScale);
  float d = length(wp.xz);
  float drop = d*d/(2.0*ATM_R);
  wp.y -= drop;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  float s = sz.x;
  mv.xy += position.xy * s * 1.3;
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
  // eixos da câmera no mundo: dão a altura de cada ponto do tufo (base reta) e a direção da luz do sol nele
  vR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vF = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  vWY = wp.y + (vR.y * position.x + vU.y * position.y) * s * 1.3;
  vBase = cl.x - drop; vTop = cl.y - drop;
  vC = position.xy * 2.6; vSeed = sz.y;
  vec3 rel = wp - vec3(0.0, uCamAlt, 0.0);
  float L = length(rel);
  vView = rel / L;
  vec3 T; vAer = aerial(uCamAlt, wp.y, L, dot(vView, uSunDir), uSunDir.y, T); vT = T;
  vA = smoothstep(s*0.15, s*0.9, -mv.z) * (1.0 - smoothstep(24000.0, 32000.0, d));
  vLow = cl.x + 260.;
}`;
const CLOUD_FRAG = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${ATMO_GLSL}
uniform float uTime; uniform float uDark; uniform float uOpacity; uniform vec3 uMoon;
varying vec2 vC; varying vec3 vAer; varying vec3 vT; varying float vA; varying float vSeed; varying vec3 vView; varying float vLow;
varying float vWY; varying float vBase; varying float vTop; varying vec3 vR; varying vec3 vU; varying vec3 vF;
${CLOUD_LIGHT}
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
void main(){
  #include <logdepthbuf_fragment>
  // Nuvens — cúmulo: cada nuvem é uma cúpula de tufos com uma base reta só (como as de verdade); em cima as bordas
  // são em couve-flor e bem definidas, embaixo mais macias
  // Amostrar a face visível do volume, inclusive olhando na vertical.
  float r2 = dot(vC,vC);
  if (vA < .001 || r2 > 1.62) discard;
  float phase = vSeed*6.283 + uTime*.035;
  vec2 q = vC + vSeed*13.0;
  vec2 drift = vec2(sin(phase),cos(phase))*.13;
  float lobe = vn(q*2.25+drift);
  float grain = vn(q*5.8 + lobe*.75 - drift);
  float fine = vn(q*13.2 + grain*.6 + drift);
  float noise = lobe*.51 + grain*.32 + fine*.17;
  float edge = sqrt(r2) + (noise-.5)*.78;
  float depth = sqrt(max(0.,1.-edge*edge));
  float height = max(1.,vTop-vBase);
  float y = vWY - vF.y * depth * height * .34;
  float h01 = clamp((y-vBase)/height,0.,1.);
  float under = smoothstep(-.12,.68,vView.y);
  float a = 1.-smoothstep(.49-.16*under,1.,edge);
  a *= smoothstep(-.09,.10,(y-vBase)/height + under*.125 + (grain-.5)*.075);
  a *= 1.-smoothstep(1.04,1.27,max(abs(vC.x),abs(vC.y)));
  if(a<.01) discard;
  vec3 normal = normalize(vR*(vC.x+.32*(grain-.5)) + vU*(vC.y+.34*(lobe-.5))
                     - vF*(.35+depth) + vec3(0.,h01-.28,0.));
  float sunlit = smoothstep(-.45,.86,dot(normal,uSunDir));
  float thickness = clamp(.78*depth + .45*(noise-.25),0.,1.);
  float occl = mix(.31,1.,smoothstep(.02,.84,h01));
  float direct = mix(.23,.91,sunlit)*occl;
  // A base recebe luz difusa e deixa passar luz nas franjas mais finas.
  direct = mix(direct,.12+.16*(1.-thickness)+.05*grain,under);
  // Sombras internas entre tufos, mais visíveis sobre o topo iluminado.
  float cavity = smoothstep(.12,.78,noise*.62+h01*.38);
  direct *= mix(1.,.30+.67*cavity,smoothstep(.0,.75,-vView.y));
  float rim = pow(max(dot(vView,uSunDir),0.),8.) * smoothstep(.38,.96,edge);
  float top = smoothstep(.08,.94,h01);
  float incident = direct*(.59+noise*.66)+rim*.76;
  vec3 col = cloudLight(vLow,incident,thickness,top,vT,vAer);
  gl_FragColor = vec4(col, a * vA * uOpacity);
}`;
export class Clouds {
  constructor(scene, G, frame) {
    this.frame = frame; this.G = G;
    this.MAX = 3200;
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index; g.setAttribute('position', base.attributes.position);
    this.offset = new THREE.InstancedBufferAttribute(new Float32Array(this.MAX * 3), 3);
    this.sz = new THREE.InstancedBufferAttribute(new Float32Array(this.MAX * 2), 2);
    this.cl = new THREE.InstancedBufferAttribute(new Float32Array(this.MAX * 2), 2);
    for (const a of [this.offset, this.sz, this.cl]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('offset', this.offset); g.setAttribute('sz', this.sz); g.setAttribute('cl', this.cl);
    g.instanceCount = 0;
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({ vertexShader: CLOUD_VERT, fragmentShader: CLOUD_FRAG, transparent: true, depthWrite: false,
      uniforms: { ...G, uAnchor: { value: new THREE.Vector3() }, uScale: { value: 1 }, uDark: { value: 0 }, uOpacity: { value: 1 } } });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4;
    scene.add(this.mesh);
    this.cover = -1; this.base = 2000; this.cellKey = ''; this.puffs = []; this.sortT = 0;
    this.CM = 4200; // tamanho da célula em metros Mercator
    this.cirrusX=this.cirrusZ=0;
    this.dMx = 0; this.dMy = 0; // quanto o vento já levou as nuvens (Mercator)
  }
  // Os dois desenhos contínuos usam metros locais. Os aglomerados
  // trabalham em Mercator e só precisam de ajuste na volta de longitude.
  resetOrigin() {
    this.cellKey='';
    this.dMx=this.dMy=this.cirrusX=this.cirrusZ=0;
    this.G.uCloudOff.value.set(0,0);
  }
  shift(dx,dz,alt,oldMx) {
    if(alt>=22000) {this.resetOrigin();return;}
    const low=this.G.uCloudOff.value;
    low.x-=dx;low.y-=dz;
    this.cirrusX-=dx;this.cirrusZ-=dz;
    const cycle=2*MERC_MAX;
    this.dMx+=Math.round((this.frame.omx-oldMx)/cycle)*cycle;
  }
  set(cover, base, dark) {
    if (Math.abs(cover - this.cover) > 0.02 || Math.abs(base - this.base) > 50) { this.cover = cover; this.base = base; this.cellKey = ''; }
    this.mat.uniforms.uDark.value = dark;
  }
  rebuild(mx, my) {
    const CM = this.CM, cx = Math.floor(mx / CM), cy = Math.floor(my / CM);
    const key = cx + ',' + cy;
    if (key === this.cellKey) return;
    this.cellKey = key;
    this.anchorMx = cx * CM; this.anchorMy = cy * CM; this.k0 = this.frame.k;
    const k = this.frame.k, R = 7;
    const puffs = [];
    const cov = this.cover, over = cov > 0.75; // nublado: nuvens largas e achatadas, que se juntam numa camada
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const gx = cx + i, gy = cy + j;
      const hsh = hash2(gx, gy, 7);
      if (hsh > cov * 0.95) continue;
      const rnd = mulberry((gx * 73856093) ^ (gy * 19349663));
      const ccx = (i + rnd()) * CM * k, ccz = -(j + rnd()) * CM * k;
      const W = (450 + rnd() * 1000) * (0.75 + cov * 0.6) * (over ? 1.5 : 1); // raio da nuvem
      const H = W * (over ? 0.32 + rnd() * 0.18 : 0.5 + rnd() * 0.45);        // altura (cúmulo de tempo bom: mais largo que alto)
      const base = this.base + (rnd() - 0.5) * 140;
      const n = Math.min(22, Math.floor(9 + W / 90));
      for (let p = 0; p < n && puffs.length < this.MAX; p++) {
        const ang = rnd() * 6.283, u = Math.sqrt(rnd());
        const ox = ccx + Math.cos(ang) * u * W * 0.9, oz = ccz + Math.sin(ang) * u * W * 0.75;
        const dome = Math.pow(Math.max(0, 1 - u * u), 0.65);             // perfil de cúpula: mais alto no meio
        const s = W * (0.45 + 0.45 * dome) * (0.75 + rnd() * 0.5);        // tufos maiores no meio
        const oy = base + Math.max(H * dome * (0.3 + 0.7 * rnd()), s * 0.38); // os de baixo encostam na base
        puffs.push([ox, oy, oz, s, rnd(), base, base + H + s * 0.25]);
      }
    }
    this.puffs = puffs;
    this.sortT = 0;
  }
  // wind: vento no chão (m/s, x leste, z sul); lá em cima as nuvens andam ~1,8× mais rápido
  update(dt, C, wind, low=null, high=null) {
    const f = this.frame;
    if (wind) {
      const dx=(low?.x ?? wind.x*1.8)*dt,dz=(low?.z ?? wind.z*1.8)*dt;
      this.dMx+=dx/f.k;this.dMy-=dz/f.k;
      this.G.uCloudOff.value.x+=dx;
      this.G.uCloudOff.value.y+=dz;
      this.cirrusX+=(high?.x ?? wind.x*3.96)*dt;
      this.cirrusZ+=(high?.z ?? wind.z*3.96)*dt;
    }
    this.G.uCirrusOff?.value.set(this.cirrusX-C.x,this.cirrusZ-C.z);
    this.rebuild(f.localToMx(C.x) - this.dMx, f.localToMy(C.z) - this.dMy);
    const ax = f.mercToLocalX(this.anchorMx + this.dMx) - C.x, az = f.mercToLocalZ(this.anchorMy + this.dMy) - C.z;
    this.mat.uniforms.uAnchor.value.set(ax, 0, az);
    const sc = f.k / this.k0; this.mat.uniforms.uScale.value = sc;
    this.sortT -= dt;
    if (this.sortT <= 0) {
      this.sortT = 0.25;
      const ps = this.puffs, camY = this.G.uCamAlt.value;
      for (const p of ps) { const dx = ax + p[0] * sc, dz = az + p[2] * sc, dy = p[1] - camY; p.d = dx * dx + dy * dy + dz * dz; }
      ps.sort((a, b) => b.d - a.d);
      const o = this.offset.array, s = this.sz.array, c = this.cl.array;
      for (let i = 0; i < ps.length; i++) { const p = ps[i]; o[i * 3] = p[0]; o[i * 3 + 1] = p[1]; o[i * 3 + 2] = p[2]; s[i * 2] = p[3]; s[i * 2 + 1] = p[4]; c[i * 2] = p[5]; c[i * 2 + 1] = p[6]; }
      this.offset.needsUpdate = true; this.sz.needsUpdate = true; this.cl.needsUpdate = true;
      this.geo.instanceCount = ps.length;
    }
    const alt = this.G.uCamAlt.value;
    this.mat.uniforms.uOpacity.value = 1 - Math.min(Math.max((alt - 14000) / 8000, 0), 1);
    this.mesh.visible = this.puffs.length > 0 && this.mat.uniforms.uOpacity.value > 0.01;
  }
}

// Camada contínua de nuvens (céu encoberto, chuva, tempestade): um teto que acompanha a câmera, com o desenho preso ao
// mundo e levado pelo vento. Visto de baixo é cinza (mais escuro na tempestade); de cima, branco iluminado pelo sol.
const DECK_VERT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${ATMO_GLSL}
uniform float uDeckY; uniform float uR; uniform vec2 uWorld;
varying vec2 vW; varying vec3 vAer; varying vec3 vT; varying float vD; varying vec3 vView;
void main(){
  vec3 wp = vec3(position.x * uR, uDeckY, position.y * uR);
  float d = length(wp.xz);
  wp.y -= d*d/(2.0*ATM_R);
  vD = d; vW = wp.xz + uWorld;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
  vec3 rel = wp - vec3(0.0, uCamAlt, 0.0); float L = length(rel); vView = rel / L;
  vec3 T; vAer = aerial(uCamAlt, wp.y, L, dot(vView, uSunDir), uSunDir.y, T); vT = T;
}`;
const DECK_FRAG = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${ATMO_GLSL}
uniform float uCov; uniform float uDark; uniform float uDeckY; uniform float uR; uniform float uA; uniform vec3 uMoon;
varying vec2 vW; varying vec3 vAer; varying vec3 vT; varying float vD; varying vec3 vView;
${CLOUD_LIGHT}
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
void main(){
  #include <logdepthbuf_fragment>
  vec2 q = vW / 2600.0;
  float cell = vn(q);
  float ridge = vn(q*2.3 + 3.1 + cell);
  float n = cell*.42 + ridge*.29 + vn(q*6.1 + ridge)*.19 + vn(q*17.0 + cell)*.10;
  // cobertura: com 100% fecha tudo; abaixo disso abre buracos onde o ruído é baixo
  float dens = smoothstep(1.0 - uCov - 0.12, 1.0 - uCov + 0.22, n);
  float a = dens * uA * (1.0 - smoothstep(uR*0.72, uR*0.98, vD));
  if (a < 0.01) discard;
  float top = smoothstep(-125.,125.,uCamAlt-uDeckY);
  float thick = .24+.76*smoothstep(.16,.82,n);
  float baseLight = .12+.16*(1.-thick)+.05*ridge;
  float incident = mix(baseLight,.18+.75*smoothstep(.25,.74,n),top);
  vec3 col = cloudLight(uDeckY,incident,thick,top,vT,vAer);
  gl_FragColor = vec4(col, a);
}`;
export class CloudDeck {
  constructor(scene, G) {
    this.G = G;
    const g = new THREE.CircleGeometry(1, 96, 0, Math.PI * 2);
    // anéis mais densos perto do centro (a curvatura da Terra precisa de vértices longe)
    const sub = new THREE.RingGeometry(0.02, 1, 96, 24);
    this.mat = new THREE.ShaderMaterial({ vertexShader: DECK_VERT, fragmentShader: DECK_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { ...G, uDeckY: { value: 2000 }, uR: { value: 34000 }, uWorld: { value: new THREE.Vector2() }, uCov: { value: 0 }, uDark: { value: 0 }, uA: { value: 0 } } });
    g.dispose();
    this.mesh = new THREE.Mesh(sub, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.mesh.visible = false;
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.0205, 24), this.mat); hole.frustumCulled = false; hole.renderOrder = 3; this.mesh.add(hole);
    scene.add(this.mesh);
    this.a = 0;
  }
  // cov 0..1 (já com o mínimo do tempo ruim), base da nuvem (m), dark (0..1,3)
  update(dt, C, cov, base, dark, frame) {
    const target = THREE.MathUtils.smoothstep(cov, 0.62, 0.92);
    this.a += (target - this.a) * Math.min(1, dt * 0.8);
    const U = this.mat.uniforms;
    U.uA.value = this.a; U.uCov.value = Math.min(1, cov + 0.04); U.uDark.value = dark;
    U.uDeckY.value = base + 260;
    U.uWorld.value.set(C.x - this.G.uCloudOff.value.x, C.z - this.G.uCloudOff.value.y);
    const alt = this.G.uCamAlt.value;
    // dentro da camada (perto do teto) ela some um pouco, para não virar um plano cortando a tela
    const inside = 1 - THREE.MathUtils.smoothstep(Math.abs(alt - U.uDeckY.value), 25, 160) ;
    U.uA.value *= (1 - inside * 0.85) * (1 - THREE.MathUtils.smoothstep(alt, 13000, 16000));
    this.mesh.visible = U.uA.value > 0.01 && alt < 16000;
  }
}

// ---------------- precipitação ----------------
// neve: pontos que caem balançando
const PRECIP_VERT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec3 uOff; uniform float uBox; uniform float uTime; uniform vec3 uWind; uniform float uCamY;
varying float vA;
void main(){
  vec3 fall = vec3(sin(uTime*0.7 + position.x*40.0)*0.8, -1.4, cos(uTime*0.5 + position.z*30.0)*0.8) + uWind;
  vec3 p = mod(position*uBox + fall*uTime - uOff, uBox) - uBox*0.5;
  p.y += uCamY;
  vA = 1.0 - smoothstep(uBox*0.3, uBox*0.5, length(p - vec3(0.0, uCamY, 0.0)));
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(90.0 / -mv.z, 1.5, 9.0);
  #include <logdepthbuf_vertex>
}`;
const PRECIP_FRAG = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uCol; uniform float uAmt;
varying float vA;
void main(){
  #include <logdepthbuf_fragment>
  vec2 c = gl_PointCoord - 0.5;
  gl_FragColor = vec4(uCol, vA * uAmt * 0.9 * smoothstep(0.5, 0.15, length(c)));
}`;
// chuva: cada gota é um risco fino (faixa virada para a câmera) inclinado pelo vento e pelo movimento de quem olha.
// Antes eram linhas de 1 pixel e 27 cm, com 35% de opacidade: no celular quase não se via
const RAIN_VERT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 rp; attribute vec2 corner;
uniform vec3 uOff; uniform float uBox; uniform float uTime; uniform vec3 uWind; uniform float uCamY; uniform vec3 uVel; uniform float uLen;
varying float vA; varying float vT;
void main(){
  vec3 fall = vec3(0.0, -9.0, 0.0) + uWind;
  vec3 p = mod(rp*uBox + fall*uTime - uOff, uBox) - uBox*0.5;
  p.y += uCamY;
  vec3 rel = fall - uVel;
  vec3 tail = -normalize(rel) * uLen * clamp(length(rel) / 9.0, 0.6, 2.5);
  vec4 mvA = viewMatrix * vec4(p, 1.0), mvB = viewMatrix * vec4(p + tail, 1.0);
  vec4 mv = corner.y < 0.5 ? mvA : mvB;
  vec2 dir = normalize(mvB.xy - mvA.xy + vec2(1e-5, 0.0));
  vec2 perp = vec2(-dir.y, dir.x);
  mv.xy += perp * corner.x * max(0.006, 0.0016 * -mv.z); // nunca mais fino que ~meio pixel
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
  vA = (1.0 - smoothstep(uBox*0.3, uBox*0.5, length(p - vec3(0.0, uCamY, 0.0)))) * smoothstep(0.6, 3.0, -mvA.z); // gota colada na câmera não vira um risco gigante
  vT = corner.y;
}`;
const RAIN_FRAG = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uCol; uniform float uAmt;
varying float vA; varying float vT;
void main(){
  #include <logdepthbuf_fragment>
  gl_FragColor = vec4(uCol * vec3(0.92, 0.95, 1.0), vA * uAmt * 0.6 * (1.0 - vT * 0.65));
}`;
export class Precip {
  constructor(scene) {
    // neve
    const n = 6000;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) pos[i] = Math.random();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.uniforms = { uOff: { value: new THREE.Vector3() }, uBox: { value: 60 }, uTime: { value: 0 }, uWind: { value: new THREE.Vector3() },
      uCamY: { value: 0 }, uVel: { value: new THREE.Vector3() }, uCol: { value: new THREE.Color(1, 1, 1) }, uAmt: { value: 0 }, uLen: { value: 0.9 } };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: PRECIP_VERT, fragmentShader: PRECIP_FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false }));
    // chuva
    const nr = 7000, q = new THREE.InstancedBufferGeometry();
    q.setAttribute('corner', new THREE.Float32BufferAttribute([-1, 0, 1, 0, 1, 1, -1, 1], 2));
    q.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(12), 3));
    q.setIndex([0, 1, 2, 0, 2, 3]);
    const rp = new Float32Array(nr * 3); for (let i = 0; i < nr * 3; i++) rp[i] = Math.random();
    q.setAttribute('rp', new THREE.InstancedBufferAttribute(rp, 3)); q.instanceCount = nr;
    this.rain = new THREE.Mesh(q, new THREE.ShaderMaterial({ vertexShader: RAIN_VERT, fragmentShader: RAIN_FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    [this.rain, this.points].forEach((m) => { m.frustumCulled = false; m.renderOrder = 6; m.visible = false; scene.add(m); });
    this.t = 0;
  }
  update(dt, C, camY, type, amount, wind, vel, light) {
    this.t += dt;
    const u = this.uniforms;
    const box = type === 'snow' ? 70 : 44;
    u.uBox.value = box; u.uTime.value = this.t % 1000;
    u.uOff.value.set(((C.x % box) + box) % box, ((camY % box) + box) % box, ((C.z % box) + box) % box);
    u.uCamY.value = camY;
    u.uWind.value.copy(wind); u.uVel.value.copy(vel);
    u.uAmt.value = type === 'rain' ? Math.min(1, 0.35 + amount * 0.8) * (amount > 0.01 ? 1 : 0) : amount;
    u.uCol.value.setRGB(light, light, light * 1.05);
    this.rain.visible = type === 'rain' && amount > 0.01;
    this.rain.geometry.instanceCount = Math.round(7000 * Math.min(1, 0.3 + amount * 0.9)); // garoa: poucas gotas; temporal: muitas
    this.points.visible = type === 'snow' && amount > 0.01;
  }
}
