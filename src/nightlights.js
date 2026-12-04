// Etapa 4 — luzes das cidades vistas do alto, à noite. É a mesma foto noturna da NASA usada no globo (VIIRS Black
// Marble): 3 × 3 quadros de zoom 8 (cada um ~150 km no equador) em volta do jogador viram uma textura só, que o
// terreno soma como brilho alaranjado onde há cidade. Perto do jogador quem ilumina são as ruas, janelas e postes.
import * as THREE from 'three';
import { MERC_MAX, tileSize, tileMinX, tileMaxY } from './geo.js';

const Z = 8, N = 3;
const URL = (x, y) => `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/${Z}/${y}/${x}.png`;

export class NightLights {
  constructor(G) {
    this.G = G;
    this.canvas = document.createElement('canvas'); this.canvas.width = this.canvas.height = 256 * N;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.flipY = false;
    this.tex.minFilter = THREE.LinearFilter; this.tex.magFilter = THREE.LinearFilter; this.tex.generateMipmaps = false;
    this.tex.wrapS = this.tex.wrapT = THREE.ClampToEdgeWrapping;
    G.uLights.value = this.tex;
    this.key = ''; this.box = null; this.busy = false; this.failT = 0;
  }
  // f: referencial local; C: câmera (local); px, pz: jogador (local); night: 0 de dia … 1 de noite
  update(f, C, px, pz, night) {
    const G = this.G;
    if (night > 0.01 && !this.busy && performance.now() > this.failT) {
      const ts = tileSize(Z), n = 2 ** Z, mx = f.localToMx(px), my = f.localToMy(pz);
      const tx = Math.floor((mx + MERC_MAX) / ts), ty = Math.min(n - 1, Math.max(0, Math.floor((MERC_MAX - my) / ts)));
      const key = tx + '/' + ty;
      if (key !== this.key) this.load(tx - 1, ty - 1, key);
    }
    G.uLightsOn.value = this.box ? night : 0;
    if (this.box) {
      const b = this.box;
      G.uLightsBox.value.set(f.mercToLocalX(b.mx0) - C.x, f.mercToLocalZ(b.my0) - C.z, f.mercToLocalX(b.mx1) - C.x, f.mercToLocalZ(b.my1) - C.z);
    }
  }
  async load(tx0, ty0, key) {
    this.busy = true;
    const n = 2 ** Z;
    try {
      const jobs = [];
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const x = (((tx0 + i) % n) + n) % n, y = ty0 + j;
        jobs.push(y < 0 || y >= n ? Promise.resolve(null) : fetch(URL(x, y)).then((r) => (r.ok ? r.blob() : null)).then((b) => (b ? createImageBitmap(b) : null)).catch(() => null));
      }
      const imgs = await Promise.all(jobs);
      if (!imgs.some(Boolean)) throw new Error('sem luzes noturnas');
      const ctx = this.canvas.getContext('2d');
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 256 * N, 256 * N);
      imgs.forEach((im, k) => { if (im) { ctx.drawImage(im, (k % N) * 256, Math.floor(k / N) * 256, 256, 256); im.close?.(); } });
      this.tex.needsUpdate = true;
      this.box = { mx0: tileMinX(Z, tx0), my0: tileMaxY(Z, ty0), mx1: tileMinX(Z, tx0 + N), my1: tileMaxY(Z, ty0 + N) };
      this.key = key;
    } catch (e) { this.failT = performance.now() + 60000; } // sem internet: tenta de novo em 1 minuto
    this.busy = false;
  }
}
