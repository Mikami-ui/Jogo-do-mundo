import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Vector3, Box3 } from 'three';
import { Hero } from '../../src/hero.js';
import { scenicScore } from '../../src/placePhotos.js';

test('Lugares favorece panoramas e descarta mapas, satélite e detalhes', () => {
  const photo = (pageimage, width=1600) => ({pageimage, thumbnail:{
    width, height:900, source:'https://upload.wikimedia.org/wikipedia/commons/a/aa/sample.jpg'
  }});
  for (const name of ['Grand Canyon map.jpg','Grand Canyon satellite.jpg','Rock close-up.jpg','Canyon.png']) {
    assert.equal(scenicScore(photo(name)), -1);
  }
  assert.equal(scenicScore(photo('Canyon.jpg',600)), -1);
  assert.ok(scenicScore(photo('Mather Point panorama.jpg')) > scenicScore(photo('Canyon.jpg')));
  assert.equal(scenicScore(undefined), -1);
});

for (const kind of ['f','r']) test('Traje '+kind+': esqueleto, poses e cores', async t => {
  const bytes = readFileSync(new URL('../../assets/hero.glb',import.meta.url));
  t.mock.method(GLTFLoader.prototype, 'loadAsync', function (url) {
    assert.equal(url,'assets/hero.glb');
    return this.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  });
  const hero = new Hero(null,kind);
  await hero.cache[kind];
  assert.equal(hero.C.kind,kind);
  const parts=hero.C.model.children.filter(o=>o.isSkinnedMesh);
  assert.equal(parts.length,5);
  hero.setColors('#007799','#fba300','#eeeeee');
  assert.equal(hero.C.mats.suit[0].color.getHexString(),'007799');
  assert.equal(hero.C.mats.visor[0].emissive.getHexString(),'fba300');
  for(const [mode,speed] of [['walk',0],['walk',1.5],['walk',6],['fly',10],['fly',700],['glide',20],['swim',1]]) {
    for(let i=0;i<45;i++) hero.animate(1/60,{mode,speed,vy:0,air:mode==='fly'||mode==='glide',hover:false,
      turbo:speed>600?1:0,turn:0,landing:0,descend:false,agl:100});
    hero.root.updateMatrixWorld(true);
    const bounds = new Box3(), v = new Vector3();
    for (const part of parts) {
      for(let i=0;i<part.geometry.attributes.position.count;i++) {
        part.getVertexPosition(i,v).applyMatrix4(part.matrixWorld);
        bounds.expandByPoint(v);
      }
    }
    const size=bounds.getSize(v);
    assert.ok(size.length()>1 && size.length()<3,mode+' '+size.toArray());
    if(!speed) {
      assert.ok(size.y>1.6 && size.y<1.92,String(size.y));
      assert.ok(size.x<.95,String(size.x));
    }
  }
});

test('Armaduras usam uma base compartilhada com esqueletos e geometria independentes',async t=>{
  const bytes=readFileSync(new URL('../../assets/hero-m.glb',import.meta.url));
  let loads=0;
  globalThis.self=globalThis;
  t.after(()=>{ delete globalThis.self; });
  t.mock.method(GLTFLoader.prototype,'loadAsync',function(url){
    if(url!=='assets/hero-m.glb') throw new Error('Sem rede');
    loads++;
    this.register(()=>({name:'SemTexturas',loadTexture:async()=>null}));
    return this.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  });
  const hero=new Hero(null,'m');
  const meshes=[];
  for(const k of ['m','f','r']){
    hero.setKind(k);
    await hero.cache[k];
    assert.equal(hero.C.kind,k);
    const parts=[];
    hero.C.model.traverse(o=>{if(o.isSkinnedMesh) parts.push(o);});
    assert.ok(parts.length);
    meshes.push(parts[0]);
    const pack=hero.C.model.getObjectByName('Jetpack');
    assert.equal(pack.parent,hero.C.bones.Spine2);
    const [shell,left,right]=pack.children;
    assert.equal(left.material,hero.C.accMat);
    assert.equal(right.material,hero.C.accMat);
    assert.equal(left.position.x,-right.position.x);
    assert.ok(left.position.y<-.24);
    shell.geometry.computeBoundingBox();
    const size=shell.geometry.boundingBox.getSize(new Vector3());
    assert.ok(size.x>.30 && size.x<.36 && size.y>.44 && size.y<.48);
    hero.setColors('#1c3f9e','#ff6a1a','#eeeeee');
    assert.ok(hero.C.mats.visor.some(m=>m.emissive.getHexString()==='ff6a1a'));
    if(k==='f'){
      const mesh=parts.find(o=>o.name==='vanguard_Mesh');
      const start=meshes[0].geometry.attributes.position.count;
      const {position,skinWeight}=mesh.geometry.attributes;
      assert.ok(position.count>start);
      for(const attr of Object.values(mesh.geometry.attributes)) assert.equal(attr.count,position.count);
      for(let i=start;i<position.count;i++){
        const sum=skinWeight.getX(i)+skinWeight.getY(i)+skinWeight.getZ(i)+skinWeight.getW(i);
        assert.ok(Math.abs(sum-1)<1e-5);
      }
      const v=new Vector3();
      for(const mode of ['walk','fly','glide']){
        for(let i=0;i<30;i++) hero.animate(1/60,{mode,speed:mode==='walk'?2:60,vy:0,air:mode!=='walk',
          hover:false,turbo:0,turn:0,landing:0,descend:false,agl:100});
        hero.root.updateMatrixWorld(true);
        for(let i=start;i<position.count;i++){
          mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld);
          assert.ok(v.length()<2,mode);
        }
      }
    }
    if(k==='r') assert.ok(hero.C.mats.suit.length);
  }
  assert.equal(loads,1);
  assert.equal(new Set(meshes.map(m=>m.skeleton)).size,3);
  assert.equal(new Set(meshes.map(m=>m.geometry)).size,3);
});

import { createHash } from 'node:crypto';
import { covers } from '../../src/placePhotos.js';
import { shapeArmor } from '../../src/armorVariants.js';
import { BufferGeometry, Float32BufferAttribute } from 'three';

test('Capas de destinos usam diretórios do Commons correspondentes aos nomes',()=>{
  for(const path of Object.values(covers)) {
    const [dir,file]=path.split('/');
    assert.equal(createHash('md5').update(file).digest('hex').slice(0,2),dir);
  }
  assert.match(covers['Grand Canyon'],/Pima_Point/);
});
test('Fotos priorizam a vista do próprio destino e descartam detalhes do chão',()=>{
  const rank = pageimage=>scenicScore({pageimage,thumbnail:{
    source:'https://upload.wikimedia.org/wikipedia/commons/teste.jpg',width:500,height:280
  }}, 'Grand Canyon');
  assert.ok(rank('Grand_Canyon_sunset.jpg')>rank('Another_sunset.jpg'));
  for(const name of ['soil','gravel','rock_sample','pavement','ground_texture'])
    assert.equal(rank('Grand_Canyon_'+name+'.jpg'),-1);
});
test('A armadura feminina preserva a profundidade do torso e dos braços',()=>{
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute([0,-10,119, 5,-10,146, 40,-10,146],3));
  const part={geometry:g,isSkinnedMesh:true};
  shapeArmor({traverse:fn=>fn(part)},'f');
  for(let i=0;i<3;i++) assert.ok(Math.abs(part.geometry.attributes.position.getY(i))>9);
  assert.equal(g.attributes.position.getY(0),-10);
});

import { articles } from '../../src/placePhotos.js';
test('Todos os 150 lugares têm referência fotográfica própria',()=>{
  const source = readFileSync(new URL('../../src/app.js',import.meta.url),'utf8');
  const places = source.split('const PLACES = [')[1].split('];')[0];
  const names = [...places.matchAll(/(?:\{ n: |V\(|M\('[^']+', )'([^']+)'/g)].map(m=>m[1]);
  assert.equal(names.length,150);
  assert.deepEqual(names.sort(),Object.keys(articles).sort());
  assert.equal(new Set(Object.values(articles)).size,150);
});
test('Cada lugar tem uma foto real escolhida à mão (sem mapa, bandeira, logo ou montagem)',()=>{
  const titles = new Set(Object.values(articles));
  for(const title of titles) {
    assert.ok(Object.hasOwn(covers,title),'sem foto: '+title);
    assert.match(covers[title],/^[0-9a-f]{2}\/[^/]+\.(jpe?g|png)$/i,title);
    assert.doesNotMatch(covers[title],/map|flag|logo|locator|marker|montaje|montage|collage|thickness|\.svg|\.gif/i,title);
  }
  for(const title of Object.keys(covers)) assert.ok(titles.has(title),'foto sem lugar: '+title);
});
test('Foto vertical só como reserva, mapas continuam excluídos',()=>{
  const rank = (pageimage, flexible)=>scenicScore({pageimage,thumbnail:{
    source:'https://upload.wikimedia.org/wikipedia/commons/teste.jpg',width:320,height:480
  }},'Big Ben',flexible);
  assert.equal(rank('Big Ben.jpg',false),-1);
  assert.equal(rank('Big Ben.jpg',true),0);
  assert.equal(rank('Big Ben map.jpg',true),-1);
});
test('Ajuste de silhueta afina a cintura e curva a placa sem alterar a altura',()=>{
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute([16,0,115, 8,14,137, -8,14,137],3));
  const part={geometry:g,isSkinnedMesh:true};
  shapeArmor({traverse:fn=>fn(part)},'f');
  const p=part.geometry.attributes.position;
  assert.ok(p.getX(0)<11.5);
  assert.ok(p.getY(1)>16 && p.getY(1)<16.7);
  assert.equal(p.getY(1),p.getY(2));
  assert.equal(p.getZ(1),137);
});

test('Peitoral feminino mantém curvas simétricas e separadas no centro',()=>{
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute([-9,14,143,0,14,143,9,14,143],3));
  const part={geometry:g,isSkinnedMesh:true};
  shapeArmor({traverse:fn=>fn(part)},'f');
  const p=part.geometry.attributes.position;
  assert.equal(p.getY(0),p.getY(2));
  assert.equal(p.getX(0),-p.getX(2));
  assert.ok(p.getY(2)>16.8 && p.getY(2)<17.1);
  assert.ok(p.getY(2)-p.getY(1)>3);
});
