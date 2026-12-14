import test from 'node:test';
import assert from 'node:assert/strict';
import {Player} from '../../src/player.js';
import {Frame,RE} from '../../src/geo.js';
import {vehicles,sweep} from './auditoria/sweep.mjs';
import {alignJunctions,walkIntervals,metres,roadProfile,hasWalk,sampleRoad,limitExpansion,crossSection,pavement,sidewalkHeight,transitions,fitOverpasses} from '../../src/roads.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b);
const width=p=>roadProfile({class:'minor',...p}).width;
test('Metros, unidades imperiais e limites sem conversão ambígua',()=>{
  for(const [v,n] of [['2,7 m',2.7],['340 cm',3.4],['14 ft',4.2672],[`14' 6"`,4.4196]]) near(metres(v),n);
  for(const v of ['2;3','1-2','none',-1,'',null]) assert.equal(metres(v),null);
  const tags={maxheight:'4.2 m',maxlength:12,hgv:'no',access:'private',class:'minor'};
  assert.equal(roadProfile(tags).tags,tags); near(roadProfile(tags).maxheight,4.2);
});
test('Hierarquia e separação das faixas, serviço, rampa, calçada e túnel',()=>{
  near(width({width:5,lanes:2,'width:lanes':'3|3'}),5);
  near(width({'width:lanes':'3|3.5'}),6.5);
  near(width({class:'primary','lanes:forward':2,'lanes:backward':2}),18);
  near(width({class:'motorway',lanes:3,oneway:1}),13.5);
  near(width({class:'motorway',ramp:1}),4);
  near(width({oneway:-1}),4.2);near(width({class:'service',service:'alley'}),3.2);
  near(width({width:10,'parking:right:width':2,'shoulder:left:width':1}),7);
  assert.equal(roadProfile({class:'minor',brunnel:'tunnel'}),null);
  assert.equal(hasWalk({sidewalk:'right'},-1),false);
  assert.equal(hasWalk({sidewalk:'right'},1),true);
});
test('1 unidade local por metro tangente em diferentes latitudes',()=>{
  for(const lat of [-70,-29.99,0,37.75,60,83]) {
    const f=new Frame(lat,10),delta=f.toLatLon(7,0).lon-10;
    near(delta*Math.PI/180*RE*Math.cos(lat*Math.PI/180),7);
  }
});
test('Duas caixas com folga lateral e sete gabaritos em retas',()=>{
  for(const [,w,h] of Object.values(vehicles)) {
    assert.ok((w+.5)*2<=width({class:'primary'})); assert.ok(h+.3<4.9);
  }
  assert.ok((vehicles.truck[1]+.5)*2>5.8);
});
test('Curva completa, ônibus, semi e combinação longa exigem raios diferentes',()=>{
  for(const name of ['bus','trailer','long']) {
    const large=sweep(name,100), small=sweep(name,14,Math.PI);
    assert.ok(small.width>large.width && small.width>4);
    assert.ok(small.steer>large.steer);
    if(name!=='bus') assert.ok(small.articulation>large.articulation);
  }
  assert.ok(sweep('trailer',100).width>4);assert.ok(sweep('trailer',200).width<4);
});
test('A fachada limita a estimativa sem mover a casa ou alterar a medida OSM',()=>{
  const grid=new Map([[0,[{rings:[[[2,2.7],[10,2.7],[10,5],[2,5]]]}]]]);
  const calc=p=>{
    const profile=roadProfile({class:'minor',...p});
    const {widths}=sampleRoad(profile,[[0,0],[12,0]],1,grid);
    return widths?widths[0]*2:profile.width;
  };
  near(calc({}),4.9);near(calc({width:6}),6);
});
test('Curva assimétrica mantém largura normal nas duas tangentes e piso na diagonal',()=>{
  const n=crossSection([[0,0],[20,0],[26,8]],1,3);
  near(n[1],1);near(n[1]*.6-n[0]*.8,1);
  const sg={ax:0,az:0,bx:10,bz:0,na:[0,1],nb:[0,1],wa:4,wb:2,ya:1,yb:3,la:[0,1],lb:[0,2]};
  near(pavement(sg,5,-1),3);assert.equal(pavement(sg,10,3),null);
});
test('Só há transição em eixos conectados e de mesmo nível',()=>{
  const line=(x,hw,layer)=>({hw,profile:{layer},pts:[[x,0],[x+8,0],[x+20,0]],ys:[0,0,0],ns:[[0,1],[0,1],[0,1]],cum:[0,8,20]});
  const a=line(0,3,0),b=line(20,4,1);
  transitions([a,b]);assert.ok(!b.widths);
  b.profile.layer=0;transitions([a,b]);near(b.widths[0],3);near(b.widths[2],4);
});
test('Vão no cruzamento preserva apoios e respeita restrição documentada',()=>{
  const testBridge=maxheight=>{
    const l={profile:{layer:1,tags:{}},bridge:true,pts:[[0,1],[100,1],[200,1]],s0:0,cum:[0,100,200],ys:[.5,4,.5]};
    const segments=[{ax:0,az:1,bx:100,bz:1},{ax:100,az:1,bx:200,bz:1},
      {ax:100,az:0,bx:100,bz:2,ya:.5,yb:.5,hw:4,profile:{layer:0,tags:{maxheight}}}];
    fitOverpasses([l],segments,new Map([[0,[2]]]),300);
    near(l.ys[0],.5);near(l.ys[2],.5);return l.ys[1];
  };
  near(testBridge()-1.03-.5,4.9);near(testBridge('3.5'),4);
});

test('A via recupera largura após uma fachada e não estreita outras ruas da feição',()=>{
  const profile=roadProfile({class:'minor'});
  const grid=new Map([[0,[{rings:[[[4,4.6],[10,4.6],[10,8],[4,8]]]}]]]);
  const {pts,widths}=sampleRoad(profile,[[0,0],[90,0]],1,grid,1.6);
  near(widths[0],2.75);near(widths[1],2.75);near(widths.at(-1),4.75);
  for(let i=1;i<pts.length;i++)assert.ok(Math.abs(widths[i]-widths[i-1])<=(pts[i][0]-pts[i-1][0])/8);
  assert.equal(sampleRoad(profile,[[0,25],[90,25]],1,grid,1.6).widths,undefined);
  assert.equal(profile.width,9.5);
  near(width({class:'primary'}),12);near(width({class:'secondary'}),11);
  near(width({class:'minor',width:3}),3);
  near(width({class:'service',service:'industrial'}),13);
});
test('Esquina externa também reserva espaço e becos continuam estreitos',()=>{
  const grid=new Map([[0,[{rings:[[[12.5,6],[15,6],[15,7.5],[12.5,7.5]]]}]]]);
  const profile=roadProfile({class:'minor'});
  const s=sampleRoad(profile,[[0,10],[10,10],[10,20]],1,grid);
  near(s.widths[2],2.25);
  near(width({narrow:'yes'}),3.2);
  near(width({class:'primary',lanes:2,'width:lanes':'3.1|3.2'}),6.3);
  assert.equal(sampleRoad(roadProfile({class:'minor',brunnel:'bridge'}),s.pts,1,grid).widths,undefined);
});
test('Três cilindros do jogador na largura de referência e duas faixas de caminhão',()=>{
  const player=new Player();let diameter;
  player.phys={resolve(x,z,r){diameter=r*2;return {x,z,floor:0};}};
  player.move(.016,0);
  near(diameter*3,2.04);
  assert.ok(diameter*3+.4<vehicles.truck[1]);
  for(const wide of [false,true]) {
    const profile=roadProfile({class:'minor'},wide);
    assert.ok(profile.width>=2*(vehicles.truck[1]+.5));
    near(profile.width,wide?14.8:9.5);
    for(const tags of [{width:4.2},{'width:lanes':'3|3.1'},{maxwidth:2.3},{narrow:'yes'},{bridge:'yes'},{access:'private'}]){
      const p=roadProfile({class:'minor',...tags},wide);
      near(p.width,p.original);
    }
  }
});
test('Pistas paralelas deixam canteiro e os dois modos respeitam a margem do lago',()=>{
  for(const wide of [false,true]){
    const build=(z,layer=0)=>{
      const p=roadProfile({class:'minor',layer},wide);
      p.samples=[sampleRoad(p,[[0,z],[120,z]],1,new Map())];
      return p;
    };
    const a=build(20),b=build(31),c=build(25,1);
    limitExpansion([a,b,c],{},128,1.6);
    for(const p of [a,b]) near(p.samples[0].widths?.[5]??p.width/2,wide?5:4.75);
    assert.equal(c.samples[0].widths,undefined);
    const d=build(20);
    limitExpansion([d],{water:{extent:128,features:[{props:{class:'lake'},geom:[[[0,0],[120,0],[120,14],[0,14]]]}]}},128,1.6);
    near(d.samples[0].widths[5],4.05);
  }
});
test('Acesso alargado volta à medida da ponte no apoio alinhado, sem modificar o tabuleiro',()=>{
  const line=(x,bridge)=>({bridge,hw:bridge?4.4:6,profile:{layer:+bridge,source:'class'},pts:[[x,0],[x+8,0],[x+32,0]],ys:[0,0,0],ns:[[0,1],[0,1],[0,1]],cum:[0,8,32]});
  const span=line(0,true),approach=line(32,false);
  transitions([span,approach]);
  near(approach.widths?.[0]??approach.hw,4.4);
  assert.ok(approach.widths[1]>4.4&&approach.widths[1]<6);
  near(approach.widths[2],6);
  assert.equal(span.widths,undefined);
});
test('Não ampliar sobre construções pequenas ou já em conflito com o eixo',()=>{
  for(const [z,det] of [[1.2,false],[-2,false],[3,true]]){
    const grid=new Map([[0,[{rings:[[[2,z],[5,z],[5,z+3],[2,z+3]]],det,area:9}]]]);
    const p=roadProfile({class:'minor'},true);
    const s=sampleRoad(p,[[0,0],[12,0]],1,grid);
    assert.ok((s.widths?.[0]??p.width/2)<=p.original/2);
  }
});
test('Retorno de uma única linha respeita o mesmo canteiro que duas vias paralelas',()=>{
  for(const wide of [false,true]){
    const p=roadProfile({class:'minor',sidewalk:'no'},wide);
    const line=sampleRoad(p,[[0,10],[90,10],[95,14.5],[90,19],[0,19]],1,new Map());
    p.samples=[line];
    limitExpansion([p],{},128,1.6);
    near(line.widths[0]+line.widths.at(-1),8);
    near(line.widths[5]+line.widths.at(-6),8);
    assert.ok(line.widths[5]*2>=2*(vehicles.truck[1]+.5));
  }
});
test('Consulta de calçada considera a diagonal e os recortes sem dar piso no vão',()=>{
  const positions=new Float32Array([
    0,1,0, 0,2,1, 2,6,1, 0,1,0, 2,6,1, 2,1,0,
    4,2,0, 4,2,1, 6,2,1, 4,2,0, 6,2,1, 6,2,0]);
  const pieces=[[0,1/3,0],[2/3,1,18]];
  const at=(x,z)=>sidewalkHeight(positions,pieces,x,z);
  near(at(1,.5),3.5);near(at(1.5,.25),2.25);near(at(.5,.75),2.75);
  near(at(4,.5),2);assert.equal(at(3,.5),null);assert.equal(at(1,2),null);
});
test('Cabeceira invertida combina normais e caimento sem mudar a outra ponta',()=>{
  const make=bridge=>({bridge,profile:{layer:+bridge},hw:4,ys:[0,0,0],cum:[0,8,22],
    pts:[[0,0],[bridge?8:-8,0],[bridge?22:-22,0]],ns:[[0,bridge?1:-1],[0,1],[0,1]]});
  const a=make(false),b=make(true);
  a.ns[0]=[.28,-.96];a.lf=[[.3,0,0,0,0,0],[-.1,0,0,0,0,0]];
  transitions([a,b]);
  near(a.ns[0][0],0);near(a.ns[0][1],-1);
  near(b.lf[1][0],.3);near(b.lf[0][0],-.1);near(b.lf[1][4],0);
  const c=make(true);c.ys[0]=4;
  transitions([a,c]);assert.equal(c.lf,undefined);
});

test('Recorte termina do lado livre da esquina e preserva as duas calçadas',()=>{
  const [[a,b],[c,d]]=walkIntervals(9,t=>t<.28 || t>.73);
  assert.equal(a,0);assert.equal(d,1);
  assert.ok(b<.28 && b>.278 && c>.73 && c<.732);
  assert.deepEqual(walkIntervals(9,()=>false),[]);
});

test('Plano de encontro só se aplica ao nó compartilhado no mesmo nível',()=>{
  const make=()=>({pts:[[0,0],[6,0]],cum:[0,6],ys:[1.5,1.5],ns:[[0,1],[0,1]],hw:4,profile:{layer:0}});
  for(const props of [{bridge:true},{profile:{layer:1}},{custom:true},{cl:'rail'},{}]){
    const a=make(),b={...make(),pts:[[0,0],[0,6]],ys:[1.5,2.4],ns:[[-1,0],[-1,0]],...props};
    alignJunctions([a,b],(_,z)=>1+.15*z,1.6);
    if(Object.keys(props).length) assert.ok(!a.lf && !b.lf);
    else {near(a.lf[0][0],-.6);near(a.lf[1][0],.6);}
  }
});
