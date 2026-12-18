import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { HEROES } from './hero.js';

// Reutiliza malhas, texturas, materiais e o contexto WebGL do jogo. Só o esqueleto
// da pose de menu é independente, inclusive se o personagem estiver voando.
export function portrait(renderer, canvas) {
  const studio = new THREE.Scene();
  studio.background = new THREE.Color(0x112439);
  const key = new THREE.DirectionalLight(0xfff3e1, 3);
  key.position.set(-3, 4, 3);
  const rim = new THREE.DirectionalLight(0x9ddaff, 4);
  rim.position.set(3, 2, -3);
  studio.add(key, rim, new THREE.HemisphereLight(0xf2f7ff, 0xb8d2ff, 2));
  const camera = new THREE.PerspectiveCamera(30, 1, .05, 15);
  const poses = new Map();
  const viewport = new THREE.Vector4();
  let last = '';
  return (character, settings) => {
    if (!character) return;
    const {kind, model, act} = character;
    const state = [kind, settings.suit, settings.acc].join('/');
    if (last === state) return;
    if (!poses.has(kind)) {
      const pose = clone(model);
      if (act.idle) {
        const mixer = new THREE.AnimationMixer(pose);
        mixer.clipAction(act.idle.getClip()).play();
        mixer.setTime(.35);
      }
      pose.rotation.y -= .32;
      pose.traverse(o => { if (o.material?.blending === THREE.AdditiveBlending) o.visible = false; });
      poses.set(kind, pose);
    }
    const pose = poses.get(kind);
    const height = HEROES[kind].h;
    const y = height * .62 - 1;
    camera.position.set(0, y, height * 1.55);
    camera.lookAt(0, y, 0);
    const size = Math.min(600, renderer.domElement.width, renderer.domElement.height);
    const side = size / renderer.getPixelRatio();
    renderer.getViewport(viewport);
    const colorSpace = renderer.outputColorSpace;
    studio.add(pose);
    try {
      // Antes da passada do jogo, que redesenha o quadro inteiro.
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.setViewport(0, 0, side, side);
      renderer.render(studio, camera);
      canvas.width = canvas.height = size;
      canvas.getContext('2d').drawImage(renderer.domElement, 0, renderer.domElement.height - size, size, size, 0, 0, size, size);
      last = state;
    } finally {
      renderer.outputColorSpace = colorSpace;
      renderer.setViewport(viewport);
      studio.remove(pose);
    }
  };
}
