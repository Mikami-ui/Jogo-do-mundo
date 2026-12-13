import test from 'node:test';
import assert from 'node:assert/strict';
import { Frame, RE, surfaceOffset, offsetLL, wrapLon } from '../../src/geo.js';
import { Terrain } from '../../src/terrain.js';
import { Player } from '../../src/player.js';
import { Globe } from '../../src/globe.js';
import { Scene, PerspectiveCamera, Vector3 } from 'three';
import { projection } from '../../src/mapGlobe.js';
import { readFileSync } from 'node:fs';
import { inRegion } from '../../src/services.js';

const near=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b);

test('A esfera orbital tem o raio terrestre e não disputa profundidade com os blocos',()=>{
  const scene=new Scene(), t=new Terrain(null,scene,new Frame(),{});
  const globe=new Globe(scene,{}), camera=new PerspectiveCamera();
  for (const y of [400000,2885964,6706638]) {
    const C={x:0,y,z:0};
    globe.update(-22.735,-8.879,y,C);
    t.update(camera,C,y,1e7);
    assert.equal(t.group.visible,false);
    assert.equal(t.rendered.length,0);
    const center=new Vector3().applyMatrix4(globe.mesh.matrix);
    for(const v of [new Vector3(0,0,1),new Vector3(0,1,0),new Vector3(1,0,0)]) {
      near(v.applyMatrix4(globe.mesh.matrix).distanceTo(center),RE);
    }
  }
});

test('Pouso nos dois polos e deslocamento em metros sem singularidade',()=>{
  for(const lat of [90,-90]){
    const f=new Frame(lat,0), t=new Terrain(null,new Scene(),f,{}), p=new Player();
    const h=lat===90?0:2835;
    assert.deepEqual(f.toLatLon(0,0),{lat,lon:0});
    assert.ok(f.k>0);
    for (const [x,z] of [[0,300],[500,0],[-90,-1500]]){
      const ll=f.toLatLon(x,z), local=f.toLocal(ll.lat,ll.lon);
      near(local.x,x);near(local.z,z);
    }
    const world={waterAt:()=>null,surfaceAt:()=>null};
    const inp={mx:0,my:0,jump:()=>false,fly:()=>false,glide:()=>false};
    Object.assign(p,{y:h+3,landing:true,agl:2});
    for (let i=0;i<120 && p.mode==='fly';i++) p.update(1/30,inp,t,world,{yaw:0,pitch:0});
    assert.equal(p.mode,'walk');assert.ok(p.onGround);near(p.y,h+1);
  }
});

test('A travessia de cada polo troca de meridiano e mantém a distância',()=>{
  for(const sign of [-1,1]) {
    const a=sign*89.95, {lat,lon}=offsetLL(a,35,0,-sign*12000);
    near(lon,-145);
    const {x,z}=surfaceOffset(a,35,lat,lon);
    near(x,0);near(z,-sign*12000);
  }
});

test('O toque no globo inverte a projeção e não seleciona o hemisfério oculto',()=>{
  for (const lat of [-90,-45,0,63,90]) {
    const p=projection(840,320,lat,179,1.6);
    assert.equal(p.toLL(0,0),null);
    assert.equal(p.toXY(-lat,-1)[0],Infinity);
    for(const [la,lo] of [[lat,179],[lat*.8,-170],[lat*.7,158]]) {
      const [a,b]=p.toLL(...p.toXY(la,lo));
      near(a,la);if(Math.abs(lat)!==90 || la!==lat) near(wrapLon(b-lo),0);
    }
  }
});

test('Limites geográficos distinguem estados e países sem conexão',()=>{
  const read=scope=>JSON.parse(readFileSync(new URL('../../assets/'+scope+'.json',import.meta.url)));
  const states=read('state'), countries=read('country');
  for (const [lat,lon,name] of [[-23.55,-46.63,'São Paulo'],[-30.04,-51.22,'Rio Grande do Sul'],[-19.92,-43.94,'Minas Gerais'],[-3.1,-60,'Amazonas']]) {
    assert.equal(states.find(r=>inRegion(r,lat,lon)).name,name);
    assert.equal(countries.find(r=>inRegion(r,lat,lon)).name,'Brasil');
  }
  assert.equal(countries.find(r=>inRegion(r,51.51,-.12)).name,'Reino Unido');
});

import { Planes } from '../../src/planes.js';
import { iceHeight } from '../../src/geo.js';

test('O relevo antártico usa elevação regional também fora do polo',()=>{
  for(const lon of [0,90,135,-145]){
    const f=new Frame(-86,lon), t=new Terrain(null,new Scene(),f,{});
    near(t.heightAt(0,0,true).h,iceHeight(-86,lon));
  }
  assert.ok(iceHeight(-86,90)-iceHeight(-86,-145)>1000);
});

function traffic(scope) {
  const p=Object.assign(Object.create(Planes.prototype),{map:new Map(),on:true,hubT:new Map()});
  p.setScope(scope);
  return p;
}

test('Uma resposta de voo atrasada não volta ao mapa após mudar de estado',async t=>{
  let reply;
  const pending=new Promise(resolve=>reply=resolve);
  t.mock.method(globalThis,'fetch',()=>pending);
  const p=traffic('state'), old=p.refreshB([-26,-19,-54,-44],'SP',-23,-46);
  p.setFocus({lat:-19.92,lon:-43.94});
  reply(Response.json({states:[['a00001','TEST1','',null,null,-46.63,-23.55,9000,false,0,45,0]]}));
  await old;
  assert.equal(p.map.size,0);
  assert.equal(p.src.B.busy,false);
  assert.equal(p.src.B.okAt,0);
});

test('A cobertura mundial por aeroportos mantém posições quando a OpenSky falha',async t=>{
  const p=traffic('world');
  p.worldRows=async()=>{throw Error('indisponível');};
  t.mock.method(globalThis,'fetch',async url=>{
    const [la,lo]=url.match(/lat\/(-?[\d.]+)\/lon\/(-?[\d.]+)/).slice(1).map(Number);
    return Response.json({aircraft:[{hex:String(la),lat:la,lon:lo,alt_baro:30000,flight:'TEST1'}]});
  });
  await p.refreshB(null,'world',-23,-46);
  assert.equal(p.src.B.fails,1);
  await p.refreshW(null,-23,-46);
  assert.equal(p.src.W.parts,'3/3');
  assert.equal(p.map.size,3);
});

test('Voltas completas com a física de voo e a câmera em quatro sentidos e em diagonal',()=>{
  const input={mx:0,my:0,fly:()=>false,glide:()=>false,jump:()=>false};
  const world={waterAt:()=>null,surfaceAt:()=>null};
  for (const [lat,angle] of [[88,0],[-88,180],[0,90],[0,-90],[46,32]]) {
    const f=new Frame(lat, -48), terrain=new Terrain(null,new Scene(),f,{});
    const p=new Player(), rig={yaw:angle*Math.PI/180,pitch:-.28};
    p.y=400000;
    p.launch(rig.yaw,0,120000);
    const period=2*Math.PI*(RE+p.y)/p.speed, steps=12000;
    let poles=0;
    for (let i=0;i<steps;i++){
      p.update(period/steps,input,terrain,world,rig);
      if(Math.hypot(p.x,p.z)>20000){
        if(Math.abs(f.rebase(p,rig))>3) poles++;
        near(Math.sin(p.yaw-rig.yaw),0);
      }
    }
    const ll=f.position(p.x,p.z,p.y);
    near(ll.lat,lat,1e-5);near(wrapLon(ll.lon+48),0,1e-5);
    near(p.y,400000);near(p.speed,120000,.01);
    assert.equal(poles,Math.abs(lat)===88?2:0);
  }
});

test('A imagem orbital permanece contínua ao trocar de meridiano em ambos os polos',()=>{
  const g=new Globe(new Scene(),{});
  for (const sign of [-1,1]) {
    const f=new Frame(sign*89.99,75), C={x:0,y:400000,z:0};
    const images=[-1,1].map(distance=>{
      C.z=-sign*(RE*Math.PI/180*.01+distance);
      const ll=f.position(0,C.z,C.y);
      g.update(ll.lat,ll.lon,C.y,C,f,f.turnTo(ll));
      return new Vector3(.5,.5,sign*.707).applyMatrix4(g.mesh.matrix);
    });
    assert.ok(images[0].distanceTo(images[1])<2.1);
  }
});

import { rotateGlobe, invertedProjection } from '../../src/mapGlobe.js';

test('O mapa atravessa os polos, mantém a seleção e completa a rotação vertical',()=>{
  for (const sign of [-1,1]) {
    const view={lat:0,lon:43,inverted:false};
    const angle=val=>val*Math.PI/180*150;
    rotateGlobe(view,0,angle(sign*92),150);
    near(view.lat,sign*88);near(view.lon,-137);
    assert.equal(view.inverted,true);
    const m=invertedProjection(projection(480,300,view.lat,view.lon,1.6),480,300);
    const coords=m.toLL(...m.toXY(sign*82,-68));
    near(coords[0],sign*82);near(coords[1],-68);
    assert.equal(m.toLL(0,0),null);
    for(let i=0;i<4;i++) rotateGlobe(view,0,angle(sign*67),150);
    near(view.lat,0);near(view.lon,43);assert.equal(view.inverted,false);
  }
});

test('Mundo busca o interior dos EUA e desenha voos mesmo sem tipo de avião',async t=>{
  const p=traffic('world'), spots=[];
  p.setFocus({lat:41,lon:-100});
  t.mock.method(globalThis,'fetch',async url=>{
    const [lat,lon,r]=url.match(/lat\/(-?[\d.]+)\/lon\/(-?[\d.]+)\/dist\/(\d+)/).slice(1).map(Number);
    spots.push([lat,lon,r]);
    return Response.json({aircraft:[{hex:'abcd0'+spots.length,lat,lon,alt_baro:30000,flight:'TEST1'}]});
  });
  await p.refreshA(41,-100);
  await p.refreshW(null,41,-100);
  assert.deepEqual(spots[0],[41,-100,237]);
  assert.ok(spots[1][1]<-105 && spots[2][1]>-95);
  assert.equal(p.map.size,4);
  for (const row of p.map.values()) { assert.ok(row.fam); assert.equal(row.type,''); }
  assert.equal(p.hubT.size,1);
});
