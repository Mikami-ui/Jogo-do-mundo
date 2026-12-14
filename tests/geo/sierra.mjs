// Compara o contato com a geometria enviada à GPU, sem chamar heightUV como referência.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Scene } from 'three';
import { Frame, tileMinX, tileMaxY, tileSize } from '../../src/geo.js';
import { Player } from '../../src/player.js';
import { Terrain } from '../../src/terrain.js';

function crop(z,x,y) {
  const dir = mkdtempSync(join(tmpdir(),'atlas-sierra-'));
  try {
    const file = join(dir,'dem.bin'), s=tileSize(z), l=tileMinX(z,x), t=tileMaxY(z,y);
    execFileSync('gdalwarp',['-q','-of','ENVI','-ot','Int16','-r','bilinear','-t_srs','EPSG:3857',
      '-te',l,t-s,l+s,t,'-ts','256','256',process.argv[2],file]);
    const buf=readFileSync(file);
    assert.equal(buf.length,256*256*2);
    return {z,x,y,data:Float32Array.from(new Int16Array(buf.buffer,buf.byteOffset,256*256))};
  } finally {
    rmSync(dir,{recursive:true});
  }
}

const coarse=crop(12,692,1587), fine=crop(13,1385,3175);
assert.equal(Math.max(...coarse.data),2979);
assert.equal(Math.min(...coarse.data),1422);
const world={waterAt:()=>null,surfaceAt:()=>null};
const input={mx:0,my:0,jump:()=>false,fly:()=>false,glide:()=>false};
const player=new Player();
// Estresse de declive com máscara integral de mata, sem inferir a flora da Sierra.
const pixels=new Uint8Array(256*256*4);
for(let i=0;i<pixels.length;i+=4) pixels.set([30,80,20,255],i);
const forest={trees:0,cliffs:0,maxSlope:0};
let failures=0;
for(const z of [14,15,16,17]) {
  const f=new Frame(37.45,-119.14), t=new Terrain(null,new Scene(),f,{});
  t.setQuality('baixa');
  const e=z===14?coarse:fine, scale=2**(z-e.z);
  t.elev.map.set(t.elev.key(e.z,e.x,e.y),e);
  const vertices={count:0,failed:0,maxError:0}, triangles={count:0,failed:0,maxError:0};
  let peak;
  for(let j=0;j<scale;j++) for(let i=0;i<scale;i++) {
    const tx=e.x*scale+i, ty=e.y*scale+j;
    let n=t.roots.find(r=>r.x===tx>>(z-2) && r.y===ty>>(z-2));
    for(let bit=z-3;bit>=0;bit--) n=n.ensureChildren()[((tx>>bit)&1)+2*((ty>>bit)&1)];
    n.tex={state:'fail'};
    n.build(e.data,n.elevTile());
    const geo=n.mesh.geometry, pos=geo.attributes.position, idx=geo.index.array;
    function check(stats,u,v,h) {
      const x=f.mercToLocalX(n.minX+n.size*u), z=f.mercToLocalZ(n.maxY-n.size*v);
      const contact=player.probe(t,world,x,z);
      assert.ok(contact.ok && !contact.water);
      const error=Math.abs(contact.ground-h);
      stats.count++;
      if(error>.01) stats.failed++;
      stats.maxError=Math.max(stats.maxError,error);
      if(!peak || h>peak.h) peak={x,z,h};
    }
    if(z===16) {
      const cell=n.size*f.k/32;
      n.tex.pixels=pixels;
      t.treeClass=()=>1;
      t.trees={spacing:()=>cell,pick:(_lat,_lon,_h,_kind,R)=>({v:R(),h:R(),w:R(),r:R()}),trunk:tree=>tree,
        addSet(x,y,k,list) {
          for(const tree of list) {
            const u=tree.x/cell,v=tree.z/cell,i=Math.floor(u),j=Math.floor(v);
            const a=j*33+i, ref=pos.getY(u-i+v-j<=1?a:a+34);
            const slope=Math.hypot(pos.getY(a+1)-ref,pos.getY(a+33)-ref)/cell;
            forest.trees++;
            if(slope>1.4) forest.cliffs++;
            forest.maxSlope=Math.max(forest.maxSlope,slope);
          }
        }
      };
      t.treeStep(n,performance.now()+1000);
      assert.ok(n.treesDone);
    }
    // Sem malha ativa, verificar o apoio provisório nos vértices internos z14.
    if(z===14) for(let row=0;row<32;row++) for(let col=0;col<32;col++) {
      if((!i && !col) || (!j && !row)) continue;
      check(vertices,col/32,row/32,pos.getY(33*row+col));
    }
    n.mesh.visible=true;
    // O baricentro usa as coordenadas dos três índices reais. Excluir as saias.
    for(let k=0;k<idx.length;k+=3) {
      const a=idx[k], b=idx[k+1], c=idx[k+2];
      if(Math.max(a,b,c)>=33*33) continue;
      const mean=axis=>(pos.getComponent(a,axis)+pos.getComponent(b,axis)+pos.getComponent(c,axis))/3;
      check(triangles,mean(0),mean(2),mean(1));
    }
  }
  console.log(JSON.stringify({z,vertices,triangles}));
  assert.equal(triangles.count,z<16?32768:131072);
  failures+=vertices.failed+triangles.failed;
  if(z===14) {
    assert.equal(vertices.count,16129);
    assert.equal(peak.h,2979);
    Object.assign(player,{x:peak.x,z:peak.z,y:peak.h+4,agl:3,mode:'fly',landing:true});
    for(let i=0;i<120 && player.mode==='fly';i++)
      player.update(1/30,input,t,world,{yaw:0,pitch:0});
    assert.equal(player.mode,'walk');
    if(!player.onGround || Math.abs(player.y-1-peak.h)>.01) failures++;
    console.log('Pouso',f.toLatLon(player.x,player.z),player.y-1);
  }
  t.reset();
}
console.log(JSON.stringify(forest));
assert.equal(forest.trees,65536);
assert.equal(forest.cliffs,0);
assert.equal(failures,0,'Contatos fora da tolerância de 1 cm');
