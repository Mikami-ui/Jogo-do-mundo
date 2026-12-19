import * as T from 'three';

// Perfil em milímetros, com o eixo -Z voltado para fora das costas.
// As peças metálicas compartilham uma malha e uma chamada de desenho.
function buildShell() {
  const positions=[], normals=[], colors=[], indices=[];
  const silver=0xc2c9d6, steel=0x8993a5, seam=0x343c49, bright=0xe6eaf2;
  function add(g,x,y,z,tint) {
    const {position:p,normal:n}=g.attributes, offset=positions.length/3;
    const color=new T.Color(tint).multiplyScalar(.51);
    for(let i=0;i<p.count;i++){
      positions.push((p.getX(i)+x)/1000,(p.getY(i)+y)/1000,(p.getZ(i)+z)/1000);
      normals.push(n.getX(i),n.getY(i),n.getZ(i));
      colors.push(color.r,color.g,color.b);
    }
    if(g.index) for(const j of g.index.array) indices.push(offset+j);
    else for(let i=0;i<p.count;i++) indices.push(offset+i);
  }
  function turn(x,z,tint,profile) {
    add(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),20),x,0,z,tint);
  }
  function panel(points,z,depth,color) {
    const shape=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)));
    add(new T.ExtrudeGeometry(shape,{depth,bevelThickness:1.5,bevelSize:1.5,bevelSegments:1}),0,0,z,color);
  }
  const box=(x,y,z,w,h,d,c)=>add(new T.BoxGeometry(w,h,d),x,y,z,c);
  panel([[-117,-138],[-117,112],[-54,144],[54,144],[117,112],[117,-138]],-23,83,steel);
  turn(0,-28,silver,[[0,-137],[39,-137],[44,-134],[44,107],[36,112],[36,160],[25,170],[25,176],[20,182],[0,185]]);
  turn(0,-28,seam,[[25.5,169],[25.5,173]]);
  turn(0,-28,bright,[[44,99],[46,101],[46,107],[44,109]]);
  panel([[-20,-66],[-24,154],[-18,162],[18,162],[24,154],[20,-66]],-78,26,silver);
  turn(0,-28,seam,[[0,-138],[33,-138],[33,-136]]);
  box(0,-68,-71,39,6,13,seam);
  for(const s of [-1,1]){
    const x=134*s;
    box(68*s,4,-27,53,190,11,seam);
    panel([[43,97],[86,97],[86,-78],[43,-78]].map(([a,b])=>[s*a,b]),-40,12,silver);
    for(let i=0;i<10;i++){
      box(s*(49+i*3.7),57,-42,1.4,70,2,steel);
      box(s*(57+i*5),-120,-24,2,30,3,seam);
    }
    turn(x,0,silver,[[0,-151],[21,-151],[24,-145],[24,111],[22,119],[15,125],[0,128]]);
    turn(x,0,seam,[[24,111],[24,114]]);
    panel([[109,102],[156,85],[156,-92],[113,-132]].map(([a,b])=>[s*a,b]),-29,47,silver);
    turn(x,0,bright,[[24,-150],[27,-146],[27,-143],[24,-142]]);
    turn(x,0,seam,[[0,-190],[18,-190],[24,-181],[21,-150],[0,-150]]);
    turn(x,0,steel,[[22,-181],[26,-178],[26,-164],[23,-159]]);
    // Interior oco e borda do bocal.
    turn(x,0,seam,[[13,-199],[29,-275]]);
    turn(x,0,silver,[[29,-275],[33,-275],[33,-270],[31,-269],[14,-190]]);
    turn(x,0,steel,[[31,-267],[31,-264]]);
  }
  const geometry=new T.BufferGeometry();
  for(const [name,array] of Object.entries({position:positions,normal:normals,color:colors}))
    geometry.setAttribute(name,new T.Float32BufferAttribute(array,3));
  geometry.setIndex(indices);
  return new T.Mesh(geometry,new T.MeshPhongMaterial({vertexColors:true,specular:0x667080,shininess:38}));
}

let shell;
export function createJetpack(light) {
  const pack=new T.Group();
  pack.name='Jetpack';
  shell ||= buildShell();
  pack.add(shell.clone());
  const disk=new T.CircleGeometry(.026,20);
  for(const side of [-1,1]){
    const glow=new T.Mesh(disk,light);
    glow.rotation.x=Math.PI/2;
    glow.position.set(side*.134,-.26,0);
    pack.add(glow);
  }
  return pack;
}
