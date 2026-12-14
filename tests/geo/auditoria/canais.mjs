// Consulta no motor com rios sintéticos, sem rede ou temporizadores de renderização.
// Cada célula tem 16 fileiras de canais, 32 seções por fileira e 10 quadras por seção.
import {World} from '../../../src/world.js';
import assert from 'node:assert/strict';
const c={channels:[],waterPositions:null}, positions=[];
for(let row=0;row<16;row++)for(let col=0;col<32;col++){
  const x0=col*60,z0=row*120;
  const start=positions.length;
  for(let j=0;j<10;j++){
    const x=x0+j*6,z=z0,y=5+row;
    positions.push(x,y,z,x,y,z+8,x+6,y,z+8,x,y,z,x+6,y,z+8,x+6,y,z);
  }
  c.channels.push({x0,x1:x0+60,z0,z1:z0+8,river:{start,end:positions.length}});
}
c.waterPositions=Float32Array.from(positions);
const world=Object.create(World.prototype);
world.cellAt=function(x,z){ this._lx=x; this._lz=z; return c; };
const batches=[];
for(let b=0;b<25;b++){
  const start=performance.now();
  let hits=0, wrong=0;
  for(let i=0;i<4096;i++){
    const row=i>>1&15, wet=i%2===0;
    const hit=world.waterAt((i*53)%1920+.7,row*120+(wet?4:24));
    if(hit) hits++;
    if(wet?hit?.level!==row+5:hit!==null) wrong++;
  }
  const elapsed=performance.now()-start;
  assert.equal(wrong,0);
  assert.equal(hits,2048);
  if(b>=5)batches.push(elapsed/4096*1000);
}
batches.sort((a,b)=>a-b);
console.log(JSON.stringify({runtime:process.version,segments:c.channels.length,faces:positions.length/9,
  checked:4096*25,errors:0,medianMicroseconds:batches[10],batches},null,2));
