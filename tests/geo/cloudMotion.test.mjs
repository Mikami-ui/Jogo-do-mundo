import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Scene,Vector2} from 'three';
import {Clouds,CloudDeck} from '../../src/clouds.js';
import {Frame} from '../../src/geo.js';

function air(lon=0){
  const scene=new Scene(),frame=new Frame(0,lon);
  const G={uCamAlt:{value:1500},uCloudOff:{value:new Vector2()},uCirrusOff:{value:new Vector2()}};
  const clouds=new Clouds(scene,G,frame),deck=new CloudDeck(scene,G);
  clouds.set(.9,2500,.15);
  function step(x,dt=0) {
    const c={x,z:0};
    clouds.update(dt,c,{x:0,z:0},{x:10,z:0},{x:-20,z:0});
    deck.update(dt,c,.9,2500,.15);
    return {low:deck.mat.uniforms.uWorld.value.x,high:-G.uCirrusOff.value.x,
      anchor:clouds.mat.uniforms.uAnchor.value.x,key:clouds.cellKey};
  }
  function shift(x){
    const mx=frame.localToMx(x);
    frame.rebase({x,y:1500,z:0,vx:0,vz:0,dir:{x:1,z:0},yaw:0},{yaw:0});
    clouds.shift?.(x,0,1500,mx);
  }
  return {step,shift};
}
test('O teto mantém a fase quando a origem muda após 20 km de voo',()=>{
  const {step,shift}=air();
  const a=step(20001,1);shift(20001);
  const b=step(0);
  assert.equal(b.low,a.low);
  assert.equal(b.high,a.high);
  assert.equal(step(0,1).low,a.low-10);
});
test('Cirros respondem ao movimento da câmera e ao vento de altitude simultaneamente',()=>{
  const {step}=air();
  const a=step(0),b=step(120,1);
  assert.equal(b.high-a.high,140);
  assert.equal(b.low-a.low,110);
});
test('Nuvens locais mantêm a mesma célula na troca de longitude de 180 graus',()=>{
  for(const sign of [-1,1]) {
    const {step,shift}=air(sign*179.95);
    const a=step(sign*20001,1);shift(sign*20001);
    const b=step(0);
    assert.equal(b.key,a.key);
    assert.ok(Math.abs(a.anchor-b.anchor)<1e-5);
    assert.equal(b.high,a.high);
  }
});
