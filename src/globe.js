// Globo inteiro (visto da órbita), camada global de nuvens e céu físico.
import * as THREE from 'three';
import { ATMO_GLSL } from './atmosphere.js';
import { RE, DEG, smooth, latToMy, MERC_MAX } from './geo.js';
import { withArcticIce } from './arctic.js';
import { Modis } from './modis.js';
import { OrbitalWeather } from './orbitalWeather.js';
import { south } from './antarctica.js';
import { IMAGERY } from './terrain.js';

function sphereGeometry(w, h) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= h; j++) {
    const lat = (j / h - 0.5) * Math.PI;
    for (let i = 0; i <= w; i++) {
      const lon = (i / w - 0.5) * 2 * Math.PI;
      pos.push(Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat));
      uv.push(i / w, j / h);
    }
  }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const a = j * (w + 1) + i, b = a + 1, c = a + w + 1, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

const DET_N = 8; // blocos por lado do detalhe regional da órbita
// monta textura equirretangular a partir de tiles Web Mercator
async function mercatorToEquirect(urlFn, z, W, base = null) {
  const n = 2 ** z, T = 256;
  const merc = document.createElement('canvas'); merc.width = merc.height = n * T;
  const mc = merc.getContext('2d');
  let ok = 0;
  const jobs = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    jobs.push(fetch(urlFn(z, x, y), { mode: 'cors' }).then((r) => { if (!r.ok) throw 0; return r.blob(); })
      .then((b) => createImageBitmap(b)).then((bmp) => { mc.drawImage(bmp, x * T, y * T); ok++; }).catch(() => {}));
  }
  await Promise.all(jobs);
  if (ok < (n * n) / 2) return null;
  const out = document.createElement('canvas'); out.width = W; out.height = W / 2;
  const oc = out.getContext('2d');
  // O mosaico local cobre os polos e os blocos que não chegaram da rede.
  if (base) oc.drawImage(base, 0, 0, W, W / 2);
  for (let r = 0; r < W / 2; r++) {
    const lat = 90 - ((r + 0.5) / (W / 2)) * 180;
    if (Math.abs(lat) > 85) continue;
    const my = latToMy(lat);
    const sy = ((MERC_MAX - my) / (2 * MERC_MAX)) * n * T;
    oc.drawImage(merc, 0, Math.floor(sy), n * T, 1, 0, r, W, 1);
  }
  return out;
}

const GLOBE_VERT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vUv; varying vec3 vUp; varying vec3 vWp;
void main(){
  vUv = uv;
  vUp = normalize(mat3(modelMatrix) * position);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWp = wp.xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}`;
const GLOBE_FRAG = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${ATMO_GLSL}
uniform sampler2D uDay; uniform sampler2D uNight; uniform float uHasDay; uniform float uHasNight;
uniform sampler2D uDet0; uniform float uHasDet0; uniform vec4 uDetBox0;
uniform sampler2D uDet1; uniform float uHasDet1; uniform vec4 uDetBox1;
varying vec2 vUv; varying vec3 vUp; varying vec3 vWp;
// detalhe regional (blocos Mercator de zoom alto em volta de quem joga), com borda suave para a textura global
vec3 detail(vec3 alb, sampler2D tex, vec4 box, float my){
  float n = box.z, S = box.w;
  float dx = mod(vUv.x * n - box.x, n), dy = my * n - box.y;
  vec2 q = clamp(vec2(dx, dy), 0.0, S);
  vec4 det = texture2D(tex, vec2(q.x / S, 1.0 - q.y / S));
  float e = min(min(dx, S - dx), min(dy, S - dy));
  return mix(alb, det.rgb, smoothstep(0.0, 0.7, e) * det.a);
}
void main(){
  #include <logdepthbuf_fragment>
  vec3 up = normalize(vUp);
  float mu = dot(up, uSunDir);
  vec3 alb = uHasDay > 0.5 ? texture2D(uDay, vUv).rgb : mix(vec3(0.01,0.03,0.08), vec3(0.06,0.08,0.04), smoothstep(0.90, 1.0, abs(vUv.y*2.0-1.0)));
  if (uHasDet0 + uHasDet1 > 0.5) {
    float lat = clamp((vUv.y - 0.5) * PI, -1.4835, 1.4835);
    float my = 0.5 - log(tan(PI * 0.25 + lat * 0.5)) / (2.0 * PI);
    if (uHasDet1 > 0.5) alb = detail(alb, uDet1, uDetBox1, my); // anel largo (um zoom abaixo), até o horizonte
    if (uHasDet0 > 0.5) alb = detail(alb, uDet0, uDetBox0, my); // miolo nítido
  }
  vec3 ts = sunTransmit(0.0, mu);
  vec3 light = ts * SUNK * (0.3 + 0.85*max(mu, 0.0)) + vec3(0.02,0.03,0.05)*smoothstep(-0.2, 0.2, mu);
  vec3 col = alb * light;
  if (uHasNight > 0.5) {
    vec3 nl = texture2D(uNight, vUv).rgb;
    col += nl * nl * 0.25 * smoothstep(0.05, -0.12, mu) * vec3(1.0, 0.8, 0.55);
  }
  vec3 rel = vWp - vec3(0.0, uCamAlt, 0.0);
  float L = length(rel);
  vec3 T;
  vec3 aer = aerial(uCamAlt, 0.0, L, dot(rel/L, uSunDir), mu, T);
  gl_FragColor = vec4(col*T + aer, 1.0);
}`;

const CLOUD_FRAG = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${ATMO_GLSL}
uniform sampler2D uCloudGrid; uniform float uGridOn;
uniform float uGridElapsed; uniform sampler2D uWindGrid; uniform float uWindOn;
uniform float uCover; uniform float uFadeShell; uniform float uTime;
varying vec2 vUv; varying vec3 vUp; varying vec3 vWp; varying vec3 vE;
float h31(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(h31(i), h31(i+vec3(1,0,0)), f.x), mix(h31(i+vec3(0,1,0)), h31(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i+vec3(0,0,1)), h31(i+vec3(1,0,1)), f.x), mix(h31(i+vec3(0,1,1)), h31(i+vec3(1,1,1)), f.x), f.y), f.z); }
float cloudField(vec3 air) {
  float flow = n3(air*4. + vec3(0.,0.,.28*sin(.022*uTime)));
  vec3 p = air*8.5;
  p.z = p.z*1.55 + (flow-.5)*2.4;
  p.xy += vec2(flow,-flow)*.85;
  float f = .21*flow, a = .39;
  for (int i = 0; i < 5; i++) {
    float layer = n3(p);
    f += a*layer;
    p = p.yzx*2.17 + vec3(1.7,9.2,3.1) + (layer-.5)*.84;
    a *= .53;
  }
  return f;
}
void main(){
  #include <logdepthbuf_fragment>
  // Correntes zonais na esfera. Movimento visual acelerado, sem deslocar
  // a cobertura observada nem depender do movimento do jogador.
  vec3 earth = normalize(vE);
  float lat = abs(earth.z);
  float jet = smoothstep(.22,.65,lat) - smoothstep(.72,.97,lat);
  // A componente diferencial é limitada para não esticar a nuvem
  // indefinidamente em sessões longas.
  float angle = .00165*uTime - .155*jet*sin(.030*uTime+earth.z);
  float cs = cos(angle), sn = sin(angle);
  vec3 air = vec3(mat2(cs,sn,-sn,cs)*earth.xy,earth.z);
  float f;
  vec3 flow=vec3(0.);
  if (uWindOn > .5) {
    vec4 sampleWind=texture2D(uWindGrid,vec2(vUv.x,(vUv.y*12.+.5)/13.));
    // Decodificar só as células válidas e projetar a velocidade na tangente.
    vec3 velocity=sampleWind.rgb*255./max(.001,sampleWind.a)-128.;
    velocity-=earth*dot(velocity,earth);
    vec3 drift=velocity*(300./6371000.);
    // Duas fases se alternam antes que a diferença de ventos entre
    // células estique o detalhe fino. A cobertura usa outro relógio.
    float phase=fract(uTime/128.);
    float t0=(phase-.5)*128.,t1=(fract(phase+.5)-.5)*128.;
    float strength=smoothstep(0.,.9,sampleWind.a);
    flow=velocity*(strength/6371000.);
    vec3 origin=mix(air,earth,strength);
    f=mix(cloudField(normalize(origin-drift*t1*strength)),
          cloudField(normalize(origin-drift*t0*strength)),smoothstep(0.,.5,min(phase,1.-phase)));
  } else f=cloudField(air);
  float band = .04*cos(lat*9.) + .038*jet;
  float thr = mix(.555,.36,clamp(uCover,0.,1.)) - band;
  float d = smoothstep(thr-.055,thr+.17,f);
  if (uGridOn > 1.5) {
    vec4 sampleGrid=texture2D(uCloudGrid,vUv);
    // Alfa zero significa falta de observação. Não preencher com ruído.
    float coverage=sampleGrid.r/max(sampleGrid.a,.001);
    float rank=clamp(smoothstep(.255,.73,f),.06,.94);
    d=sampleGrid.a*smoothstep(.95,1.05,rank+coverage);
  } else if (uGridOn > .5) {
    // Colunas centradas em -172,5° ... 172,5°. As linhas extremas
    // ficam nos polos. O alfa indica amostras válidas na interpolação.
    vec4 grid=texture2D(uCloudGrid,vec2(vUv.x,(vUv.y*12.+.5)/13.));
    // Retroceder na esfera com o vento da coluna e a idade do modelo.
    // Não transportar a máscara MODIS, nem preencher lacunas de cobertura.
    if(grid.a>.001 && dot(flow,flow)>0.){
      float age=clamp(uGridElapsed+20.*(255.*grid.g/grid.a-45.),0.,3600.);
      vec3 src=normalize(earth-flow*age);
      float lon=length(src.xy)<.00001 ? 0. : atan(src.y,src.x);
      vec2 uv=vec2(.5+lon/(2.*PI),.5+asin(clamp(src.z,-1.,1.))/PI);
      vec4 advected=texture2D(uCloudGrid,vec2(uv.x,(uv.y*12.+.5)/13.));
      grid.r=mix(grid.r,advected.r*grid.a/max(.001,advected.a),smoothstep(.5,1.,advected.a));
    }
    float cover=grid.r/max(grid.a,.001);
    float rank=clamp(smoothstep(.255,.73,f),.06,.94);
    float mask=smoothstep(.95,1.05,rank+cover);
    d=mix(d,mask,grid.a);
  }
  vec3 up = normalize(vUp);
  float mu = dot(up, uSunDir);
  vec3 ts = sunTransmit(7000.0, mu);
  float relief = smoothstep(.39,.74,f);
  vec3 albedo = mix(vec3(.50,.56,.65),vec3(.99,.99,.98),relief);
  vec3 col = albedo * (ts * SUNK * (0.3 + 0.7*max(mu, 0.0)) + vec3(0.01,0.015,0.03));
  vec3 rel = vWp - vec3(0.0, uCamAlt, 0.0); float L = length(rel); vec3 T;
  vec3 aer = aerial(uCamAlt, 7000.0, L, dot(rel/L, uSunDir), mu, T);
  gl_FragColor = vec4(col*T + aer, d * 0.85 * uFadeShell);
}`;
const CLOUD_VERT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vUv; varying vec3 vUp; varying vec3 vWp; varying vec3 vE;
void main(){
  vUv = uv;
  vE = position;
  vUp = normalize(mat3(modelMatrix) * position);
  vWp = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}`;

// Banquisa e planalto fora da cobertura dos tiles. A grade é mais densa
// perto dos pés. A altura da superfície é a mesma usada pela física.
function iceCap(G) {
  const geo = new THREE.PlaneGeometry(2, 2, 80, 80);
  const heights = new THREE.DataTexture(south,65,65,THREE.RedFormat,THREE.FloatType);
  heights.needsUpdate = true;
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...G, uSouthDEM: { value: heights }, uOrigin: { value: new THREE.Vector4() }, uOffset: { value: new THREE.Vector2() } },
    vertexShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      ${ATMO_GLSL}
      varying float vIce;
      uniform vec2 uOffset;
      uniform vec4 uOrigin;
      uniform sampler2D uSouthDEM;
      varying vec3 vLocal;
      float elevation(vec2 q) {
        if (uOrigin.y > 0.) return 0.;
        float d=length(q)/ATM_R;
        vec2 en=q*(d>0.?sin(d)/d:1.);
        float meridian=ATM_R*uOrigin.x*cos(d)+uOrigin.y*en.y;
        vec2 xy=clamp(32.+(uOrigin.zw*meridian+vec2(-uOrigin.w,uOrigin.z)*en.x)/18000.,0.,63.99999);
        ivec2 a=ivec2(xy); vec2 t=fract(xy);
        return mix(mix(texelFetch(uSouthDEM,a,0).r,texelFetch(uSouthDEM,a+ivec2(1,0),0).r,t.x),
                   mix(texelFetch(uSouthDEM,a+ivec2(0,1),0).r,texelFetch(uSouthDEM,a+ivec2(1,1),0).r,t.x),t.y);
      }
      void main(){
        vec2 p = position.xy * position.xy * position.xy * 1200000.;
        float a = length(p)/ATM_R;
        float s = sin(a*.5);
        vIce = elevation(uOffset+vec2(p.x,-p.y));
        vLocal = vec3(p.x, vIce - 2.*(ATM_R + vIce)*s*s, -p.y);
        vLocal.xz *= a > 0. ? sin(a)/a : 1.;
        gl_Position = projectionMatrix * viewMatrix * vec4(vLocal,1.);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_fragment>
      ${ATMO_GLSL}
      varying float vIce;
      uniform vec2 uOffset;
      uniform vec2 uCamLL;
      varying vec3 vLocal;
      float grain(vec2 p) {
        vec3 q = fract(p.xyx * vec3(.1031,.1030,.0973));
        q += dot(q, q.yzx + 33.33);
        return fract((q.x+q.y)*q.z);
      }
      float drift(vec2 p) {
        vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(grain(i),grain(i+vec2(1,0)),f.x),
                   mix(grain(i+vec2(0,1)),grain(i+1.),f.x),f.y);
      }
      void main(){
        #include <logdepthbuf_fragment>
        vec3 up = normalize(vLocal + vec3(0,ATM_R,0));
        float pole = up.y*sin(uCamLL.x) - up.z*cos(uCamLL.x);
        if (abs(pole) < sin(radians(85.045))) discard;
        vec3 rel = vLocal-vec3(0,uCamAlt,0);
        float d = length(rel), mu = dot(up,uSunDir);
        vec2 p = vLocal.xz + uOffset;
        float wind = drift(p*vec2(.035,.18))*(1.-smoothstep(30.,450.,d));
        float snow = .62 + .15*drift(p*.0007) + .09*drift(p*.008) + .08*wind;
        vec3 albedo = mix(vec3(.48,.75,.9),vec3(.94,.97,1.),snow);
        if (pole>0.) {
          float floe=drift(p*.0018)+.31*drift(p*.008)+.13*drift(p*.028)+.06*drift(p*.077);
          albedo *= mix(vec3(.42,.62,.76),vec3(1),smoothstep(.33,.62,floe));
        }
        vec3 T;
        vec3 air = aerial(uCamAlt,vIce,d,dot(rel/d,uSunDir),mu,T);
        vec3 light = sunTransmit(vIce,mu)*SUNK*max(mu,0.) + uAmbient + vec3(.014,.02,.035);
        gl_FragColor = vec4(albedo * snow * light * T + air,1.);
      }`
  });
  const mesh = new THREE.Mesh(geo,mat);
  mesh.frustumCulled=false;
  return mesh;
}

export class Globe {
  constructor(scene, G) {
    this.G = G;
    const geo = sphereGeometry(256, 128);
    this.mat = new THREE.ShaderMaterial({ vertexShader: GLOBE_VERT, fragmentShader: GLOBE_FRAG,
      uniforms: { ...G, uDay: { value: null }, uNight: { value: null }, uHasDay: { value: 0 }, uHasNight: { value: 0 },
        uDet0: { value: null }, uHasDet0: { value: 0 }, uDetBox0: { value: new THREE.Vector4(0, 0, 1, DET_N) },
        uDet1: { value: null }, uHasDet1: { value: 0 }, uDetBox1: { value: new THREE.Vector4(0, 0, 1, DET_N) } } });
    this.dl = [{ det: null, job: null }, { det: null, job: null }];
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.matrixAutoUpdate = false; this.mesh.frustumCulled = false; this.mesh.renderOrder = -5;
    scene.add(this.mesh);
    this.weather = new OrbitalWeather();
    if (typeof location!=='undefined' && new URLSearchParams(location.search).get('nuvens')==='modis') this.modis=new Modis();
    this.cloudMat = new THREE.ShaderMaterial({ vertexShader: CLOUD_VERT, fragmentShader: CLOUD_FRAG, transparent: true, depthWrite: false,
      uniforms: { ...G, uGridElapsed:{value:0}, uWindGrid:{value:this.weather.wind}, uWindOn:{value:0}, uGridOn: {value:0}, uCloudGrid: {value:this.weather.map}, uCover: { value: 0.5 }, uFadeShell: { value: 0 } } });
    this.clouds = new THREE.Mesh(sphereGeometry(192, 96), this.cloudMat);
    this.clouds.matrixAutoUpdate = false; this.clouds.frustumCulled = false; this.clouds.renderOrder = 5;
    scene.add(this.clouds);
    this.rot = new THREE.Matrix4(); this.tmp = new THREE.Matrix4();
  }
  async loadTextures(src = 'esri') {
    const request = this.request = {};
    this.src = src;
    this.dl.forEach((L, k) => { L.det = null; L.job = null; this.mat.uniforms['uHasDet' + k].value = 0; });
    const base = new Image();
    base.src = 'assets/earth.jpg';
    const setDay = (img) => {
      const t = new THREE.CanvasTexture(img);
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping;
      this.mat.uniforms.uDay.value?.dispose();
      this.mat.uniforms.uDay.value = t; this.mat.uniforms.uHasDay.value = 1;
    };
    await base.decode().catch(() => {});
    if (request !== this.request) return;
    const earth=base.naturalWidth ? withArcticIce(base) : null;
    if (earth && !this.mat.uniforms.uDay.value) setDay(earth);
    const day = await mercatorToEquirect(IMAGERY[src].url, 3, 4096, earth);
    if (request !== this.request) return;
    if (day) setDay(day);
    if (this.mat.uniforms.uHasNight.value) return;
    const night = await mercatorToEquirect((z, x, y) => `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/${z}/${y}/${x}.png`, 3, 2048);
    if (night && request === this.request) {
      const t = new THREE.CanvasTexture(night); t.colorSpace = THREE.SRGBColorSpace;
      this.mat.uniforms.uNight.value = t; this.mat.uniforms.uHasNight.value = 1;
    }
  }
  update(lat, lon, camAlt, C, frame, viewTurn = 0, live = false) {
    const showIce = Math.abs(lat) >= 84 && camAlt < 200000;
    if (showIce && !this.ice) { this.ice = iceCap(this.G); this.mesh.parent.add(this.ice); }
    if (this.ice) {
      this.ice.visible = showIce;
      const phi=frame.lat0*DEG, lam=frame.lon0*DEG;
      this.ice.material.uniforms.uOrigin.value.set(Math.cos(phi),Math.sin(phi),Math.cos(lam),Math.sin(lam));
      this.ice.material.uniforms.uOffset.value.set(C.x, C.z);
    }
    const p = lat * DEG, l = lon * DEG;
    const sp = Math.sin(p), cp = Math.cos(p), sl = Math.sin(l), cl = Math.cos(l);
    // linhas: leste, cima, sul
    this.rot.set(-sl, cl, 0, 0, cp * cl, cp * sl, sp, 0, sp * cl, sp * sl, -cp, 0, 0, 0, 0, 1);
    if (viewTurn) this.rot.premultiply(this.tmp.makeRotationY(viewTurn));
    const place = (mesh, r) => {
      mesh.matrix.makeTranslation(0, -RE, 0).multiply(this.rot).multiply(this.tmp.makeScale(r, r, r));
      mesh.matrixWorldNeedsUpdate = true;
    };
    // Na superfície o fundo fica atrás do terreno. Em órbita só a esfera
    // contínua é desenhada, com o raio médio terrestre em metros.
    place(this.mesh, RE - 1500 * (1 - smooth(100000, 200000, camAlt)));
    place(this.clouds, RE + 7000);
    const fade = Math.min(Math.max((camAlt - 9000) / 14000, 0), 1);
    this.cloudMat.uniforms.uFadeShell.value = fade;
    this.clouds.visible = fade > 0.01;
    this.weather.update(live && this.clouds.visible);
    this.modis?.update(this.weather.enabled);
    const observed=this.weather.enabled && this.modis?.texture;
    this.cloudMat.uniforms.uGridElapsed.value=this.weather.elapsed();
    this.cloudMat.uniforms.uWindOn.value=this.weather.enabled && this.weather.windCount ? 1 : 0;
    this.cloudMat.uniforms.uCloudGrid.value=observed || this.weather.map;
    this.cloudMat.uniforms.uGridOn.value=observed ? 2 : this.weather.enabled && this.weather.count ? 1 : 0;
    this.detailUpdate(lat, lon, camAlt);
  }
  // Vista da órbita: a textura do mundo inteiro tem ~10 km por pixel e fica borrada a poucas centenas de km de altura.
  // Em volta do ponto embaixo de quem joga entram dois mosaicos de 8×8 blocos: o miolo no zoom que bate com a altura
  // (~1 km por pixel a 550 km) e um anel com o dobro do tamanho, um zoom abaixo, que chega perto do horizonte.
  // Eles acompanham o voo e se desfazem suavemente na borda.
  detailUpdate(lat, lon, camAlt) {
    if (!this.src || camAlt < 15000) return;
    const zf = Math.log2(40075016 * Math.max(0.2, Math.cos(lat * DEG)) / (256 * camAlt / 700));
    const cur = this.dl[0].det;
    const zn = Math.max(4, Math.min(10, cur && zf > cur.z - 0.25 && zf < cur.z + 1.25 ? cur.z : Math.floor(zf)));
    // o miolo primeiro: o anel só baixa quando o miolo não está baixando nada
    if (!this.detailLayer(0, zn, lat, lon) && zn > 4) this.detailLayer(1, zn - 1, lat, lon);
  }
  detailLayer(k, z, lat, lon) {
    const L = this.dl[k];
    if (L.job) return true;
    const n = 2 ** z, cx = (lon + 180) / 360 * n, cy = (0.5 - Math.log(Math.tan(Math.PI / 4 + Math.max(-85, Math.min(85, lat)) * DEG / 2)) / (2 * Math.PI)) * n;
    const cur = L.det;
    if (cur && cur.z === z) {
      const ddx = ((cx - (cur.x0 + DET_N / 2)) % n + n * 1.5) % n - n / 2;
      if (Math.abs(ddx) < 1.5 && (Math.abs(cy - (cur.y0 + DET_N / 2)) < 1.5 || cur.y0 === 0 || cur.y0 === n - DET_N)) return false;
    }
    if (cur && cur.fail && performance.now() < cur.fail) return false;
    const url = IMAGERY[this.src]?.url;
    if (!url) return false;
    const x0 = Math.round(cx - DET_N / 2), y0 = Math.max(0, Math.min(n - DET_N, Math.round(cy - DET_N / 2)));
    const job = L.job = { z, x0, y0 }, request = this.request;
    const cv = document.createElement('canvas'); cv.width = cv.height = DET_N * 256;
    const g = cv.getContext('2d');
    let ok = 0; const jobs = [];
    for (let j = 0; j < DET_N; j++) for (let i = 0; i < DET_N; i++) {
      const tx = (((x0 + i) % n) + n) % n;
      jobs.push(fetch(url(z, tx, y0 + j), { mode: 'cors' }).then((r) => { if (!r.ok) throw 0; return r.blob(); })
        .then((b) => createImageBitmap(b)).then((bmp) => { g.drawImage(bmp, i * 256, j * 256); bmp.close?.(); ok++; }).catch(() => {}));
    }
    Promise.all(jobs).then(() => {
      if (this.request !== request || L.job !== job) return;
      L.job = null;
      // sem internet: tenta de novo em 8 s, mantendo o que já estava na tela
      if (!ok) { if (L.det) L.det.fail = performance.now() + 8000; else L.det = { z: -1, fail: performance.now() + 8000 }; return; }
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      const u = this.mat.uniforms;
      u['uDet' + k].value?.dispose();
      u['uDet' + k].value = t; u['uDetBox' + k].value.set(x0, y0, n, DET_N); u['uHasDet' + k].value = 1;
      L.det = job;
    });
    return true;
  }
}

// ---------------- céu (triângulo de tela cheia) ----------------
const SKY_VERT = /* glsl */`
uniform mat4 uInvProj; uniform mat4 uCamWorld;
varying vec3 vDir;
void main(){
  vec4 v = uInvProj * vec4(position.xy, -1.0, 1.0);
  vDir = (uCamWorld * vec4(v.xyz / v.w, 0.0)).xyz;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;
const SKY_FRAG = /* glsl */`
${ATMO_GLSL}
uniform vec3 uOverCol; uniform float uFlash; uniform vec3 uMoon; uniform vec3 uMoonDir; uniform float uSouth; uniform float uCirrus; uniform vec2 uCirrusOff;
float ch21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float cvn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(ch21(i), ch21(i+vec2(1,0)), f.x), mix(ch21(i+vec2(0,1)), ch21(i+vec2(1,1)), f.x), f.y); }
varying vec3 vDir;
// mares da lua (manchas escuras do "homem na lua"), na face vista do hemisfério norte com o norte para cima
float lunarMaria(vec2 q) {
  float m = 0.0;
  m = max(m, smoothstep(0.24, 0.13, length(q - vec2(-0.33, 0.42)))); // Mar da Chuva
  m = max(m, smoothstep(0.17, 0.09, length(q - vec2(0.14, 0.38))));  // Mar da Serenidade
  m = max(m, smoothstep(0.20, 0.10, length(q - vec2(0.33, 0.12))));  // Mar da Tranquilidade
  m = max(m, smoothstep(0.10, 0.05, length(q - vec2(0.68, 0.28))));  // Mar das Crises
  m = max(m, smoothstep(0.33, 0.16, length(q - vec2(-0.55, 0.02)))); // Oceano das Tempestades
  m = max(m, smoothstep(0.20, 0.10, length(q - vec2(-0.18, -0.38)))); // Mar das Nuvens
  m = max(m, smoothstep(0.14, 0.07, length(q - vec2(0.52, -0.15))));  // Mar da Fecundidade
  return m;
}
float h31(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
void main(){
  vec3 rd = normalize(vDir);
  float hit;
  vec3 col = skyRadiance(rd, uCamAlt, hit);
  // Etapa 4 — céu de luar: azul-escuro, mais claro perto do horizonte (antes ficava preto); as estrelas continuam
  col += uMoon * (0.25 + 0.75 * pow(1.0 - clamp(rd.y, 0.0, 1.0), 4.0)) * 0.7 * (1.0 - smoothstep(15000.0, 60000.0, uCamAlt));
  // cirros: véus altos e finos (9 km), riscados pelo vento; aparecem em céu parcialmente nublado
  if (hit < 0.5 && rd.y > 0.015 && uCirrus > 0.01) {
    float t = (9000.0 - uCamAlt) / rd.y;
    if (t > 0.0) {
      vec2 p = (rd.xz * t - uCirrusOff) / 2600.0;
      p = vec2(p.x * 0.35 + p.y * 0.2, p.y * 1.6 - p.x * 0.3);
      float cn = cvn(p) * 0.55 + cvn(p * 2.3 + 5.1) * 0.3 + cvn(p * 5.7 + 1.7) * 0.15;
      float ca = smoothstep(0.55, 0.85, cn) * uCirrus * smoothstep(0.015, 0.2, rd.y);
      vec3 cc = sunTransmit(9000.0, uSunDir.y) * SUNK * 0.045 + uAmbient * 1.2 + uMoon * 0.6;
      col = mix(col, cc, ca * 0.6);
    }
  }
  // lua: esfera iluminada pelo sol de verdade (a fase sai sozinha: crescente, meia, cheia), com mares e um halo à noite.
  // Raio aparente ~3,5× o real (no tamanho real seria 3 pixels no celular)
  if (hit < 0.5) {
    const float MR = 0.019;
    vec3 mz = uMoonDir, mx = normalize(cross(vec3(0.0, 1.0, 0.0), mz) + vec3(1e-5, 0.0, 0.0)), my = cross(mz, mx);
    vec2 q = vec2(dot(rd, mx), dot(rd, my)) / MR;
    float r = length(q), cosE = dot(uMoonDir, uSunDir), illum = 0.5 - 0.5 * cosE;
    float night = smoothstep(0.1, -0.12, uSunDir.y);
    if (dot(rd, mz) > 0.0 && r < 1.0) {
      vec3 n = normalize(q.x * mx + q.y * my - sqrt(max(1.0 - r * r, 0.0)) * mz);
      float lit = smoothstep(-0.04, 0.10, dot(n, uSunDir));
      vec2 face = uSouth > 0.5 ? -q : q; // no hemisfério sul a lua aparece de cabeça para baixo
      vec3 alb = vec3(0.93, 0.92, 0.89) * (1.0 - 0.32 * lunarMaria(face));
      vec3 mc = alb * (lit * 0.22 + 0.004 * night); // a parte escura recebe só o brilho da Terra
      col += mc * smoothstep(1.0, 0.93, r) * (1.0 - uOvercast * 0.9);
    }
    // halo suave em volta, só à noite e mais forte com a lua cheia
    col += vec3(0.010, 0.012, 0.018) * illum * night * exp(-1.6 * max(r - 1.0, 0.0)) * step(0.0, dot(rd, mz)) * (1.0 - uOvercast);
  }
  float lum = dot(col, vec3(0.3, 0.6, 0.1));
  if (hit < 0.5) {
    vec3 d = rd * 260.0; vec3 c = floor(d);
    float h = h31(c);
    if (h > 0.975) {
      vec3 sp = c + 0.5 + (vec3(h31(c+3.1), h31(c+7.7), h31(c+1.3)) - 0.5)*0.7;
      float b = smoothstep(0.09, 0.0, length(d - sp)) * pow((h - 0.975)/0.025, 3.0);
      float vis = clamp(1.0 - lum*25.0, 0.0, 1.0) * (1.0 - uOvercast*step(uCamAlt, 6000.0));
      col += b * vis * mix(vec3(0.8, 0.85, 1.0), vec3(1.0, 0.85, 0.7), h31(c+5.0)) * 1.5;
    }
  }
  float below = 1.0 - smoothstep(4000.0, 9000.0, uCamAlt);
  col = mix(col, uOverCol, uOvercast * below * smoothstep(-0.3, 0.1, rd.y) * 0.92);
  col += uFlash * vec3(0.7, 0.75, 1.0);
  gl_FragColor = vec4(col, 1.0);
}`;
export class Sky {
  constructor(scene, G) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.mat = new THREE.ShaderMaterial({ vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, depthTest: false, depthWrite: false,
      uniforms: { ...G, uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() }, uOverCol: { value: new THREE.Vector3() }, uFlash: { value: 0 } } });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -10;
    scene.add(this.mesh);
  }
  update(camera) {
    this.mat.uniforms.uInvProj.value.copy(camera.projectionMatrixInverse);
    this.mat.uniforms.uCamWorld.value.copy(camera.matrixWorld);
  }
}
