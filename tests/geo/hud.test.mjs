import test from 'node:test';
import assert from 'node:assert/strict';
import {layout, hudIcon} from '../../src/hud.js';

test('HUD padrão mantém os oito alvos separados e dentro da tela',()=>{
  for(const [w,h] of [[320,568],[568,320],[844,390],[390,844],[1280,576],[1024,768]]) {
    const keys = Object.values(layout(w,h,{}));
    assert.equal(keys.length,8);
    for (const [i,p] of keys.entries()) {
      assert.ok(p.size>=44);
      assert.ok(Math.min(p.x,w-p.x,p.y,h-p.y)>=p.size/2);
      for (const q of keys.slice(i+1)) assert.ok(Math.hypot(p.x-q.x,p.y-q.y)>(p.size+q.size)/2);
    }
  }
});
test('HUD redimensiona só a tecla escolhida e contém arrastes até a borda',()=>{
  const prefs={'t-boost':{x:0,y:1,scale:1.5}};
  const before=layout(844,390,{}),after=layout(844,390,prefs);
  const p=after['t-boost'];
  assert.equal(p.size,before['t-boost'].size*1.5);
  assert.ok(p.x>=p.size/2 && p.y+p.size/2<=390);
  assert.deepEqual(after['t-a'],before['t-a']);
});
test('Ícones para os comandos de voo e de solo',()=>{
  for (const label of ['BOOST 6','TURBO','PLANAR','FREAR','POUSAR','VOAR','PULAR','ACENAR','CORRER','CANCELAR'])
    assert.match(hudIcon(label),/ d="M/);
});
