import * as T from 'three';

// Molde do traje feminino num ponto do espaço de repouso (cm): o mesmo que a malha recebe abaixo. O personagem usa
// para achar onde ficaram as juntas dos dedos (a malha da mão anda alguns centímetros em direção ao ombro).
export function femaleShape(x, y, z) {
  const a=Math.abs(x), bell = t => Math.exp(-t*t);
  const waist=bell((z-115)/15), shoulder=bell((z-148)/18);
  const arm=T.MathUtils.smoothstep(a,20,34);
  const slim=1-.32*waist-.23*shoulder-.13*bell((z-64)/30);
  // Aproximar os braços do tronco sem alongar a junta do ombro.
  const shift = T.MathUtils.lerp(x*(slim-1),-x*.085,arm);
  // Preservar o volume do tórax, sem comprimir também os braços
  // na faixa de altura em que eles passam junto aos ombros.
  const depth = T.MathUtils.lerp(1-.09*waist-.045*shoulder-.055*bell((z-68)/30),.92,arm);
  // Perfil elíptico em centímetros no painel do traje original.
  const u=(Math.sqrt(x*x+.16)-9.2)/8.6, v=(z-143)/12.5;
  const r=Math.hypot(u,v);
  const front=T.MathUtils.smoothstep(y,4,11)*(1-T.MathUtils.smoothstep(a,12,18));
  const fade=front*(1-T.MathUtils.smoothstep(r,.68,1.14));
  const cap=4.7*Math.sqrt(Math.max(0,1-.76*r*r));
  const height=T.MathUtils.lerp(y*depth,12.1+cap+.12*(y-13),fade);
  return [x+shift,height,z+(148-z)*arm*.14];
}

// Espaço de repouso de Vanguard em centímetros. Z aponta para cima, Y para frente.
export function shapeArmor(model, kind) {
  const female = kind === 'f';
  model.traverse(o => {
    if (!o.isSkinnedMesh) return;
    const g = o.geometry = o.geometry.clone();
    if (female) refinePlate(g);
    const p = g.attributes.position;
    const bell = t => Math.exp(-t*t);
    for (let i=0;i<p.count;i++) {
      const x=p.getX(i), y=p.getY(i), z=p.getZ(i), a=Math.abs(x);
      if (female) {
        const [nx,ny,nz]=femaleShape(x,y,z);
        p.setXYZ(i,nx,ny,nz);
      } else {
        // Liberar espaço para o conjunto de sensores e destacar as juntas.
        const joint=Math.max(bell((z-57)/6),bell((a-44)/8)*bell((z-148)/14));
        const helmet=T.MathUtils.smoothstep(z,159,166)* (1-T.MathUtils.smoothstep(a,10,14));
        p.setXYZ(i,x*(1-.07*joint),y*(1-.28*joint-.3*helmet),z);
      }
    }
    p.needsUpdate=true;
    g.computeVertexNormals();
    g.computeBoundingSphere();
    if (!female && /visor/i.test(o.name)) o.visible=false;
  });
}

// Geometria rígida presa aos ossos. Agrupar peças por material reduz as chamadas de desenho.
export function robotHardware(bones,mats) {
  const metal = (color,roughness) => new T.MeshStandardMaterial({color,roughness,metalness:.52});
  const black=metal(0x1a222e,.49), steel=metal(0x677587,.38), shell=metal(0xffffff,.48), led=metal(0xffffff,.23);
  mats.suit.push(shell); mats.visor.push(led);
  function assembly(bone, offset, parts) {
    const anchor=new T.Group();
    const pos=bone.getWorldPosition(new T.Vector3()).add(new T.Vector3(...offset));
    const matrix=new T.Matrix4().makeTranslation(pos.x,pos.y,pos.z);
    bone.matrixWorld.clone().invert().multiply(matrix).decompose(anchor.position,anchor.quaternion,anchor.scale);
    bone.add(anchor);
    const buffers=new Map();
    for (const [mat,x,y,z,w,h,d,tilt=0,cylinder=false] of parts) {
      const g=cylinder ? new T.CylinderGeometry(h/2,h/2,w,12).rotateZ(Math.PI/2) : new T.BoxGeometry(w,h,d);
      g.rotateZ(tilt).translate(x,y,-z);
      if (!buffers.has(mat)) buffers.set(mat,{p:[],n:[],ix:[]});
      const {p,n,ix}=buffers.get(mat), base=p.length/3;
      p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array);
      for(const index of g.index.array) ix.push(index+base);
    }
    for(const [mat,{p,n,ix}] of buffers) {
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(p,3));
      g.setAttribute('normal',new T.Float32BufferAttribute(n,3));
      g.setIndex(ix);
      const piece=new T.Mesh(g,mat);
      piece.scale.setScalar(.001);
      piece.castShadow=true;
      anchor.add(piece);
    }
  }
  const face=[
    [black,0,112,-145,158,58,45],[shell,0,149,-132,147,24,54],
    [led,0,113,-169,133,12,5],[steel,0,59,-133,93,62,60],
    [black,0,34,-111,72,32,62]
  ];
  for(let i=0;i<3;i++) face.push([black,0,47+i*14,-165,54+i*4,6,5]);
  for(const s of [-1,1]) {
    face.push([shell,s*63,75,-127,33,60,45,-s*.35],
      [black,s*89,108,-52,39,112,0,0,true],[steel,s*110,108,-52,16,86,0,0,true],
      [shell,s*121,108,-52,9,60,0,0,true],[black,s*97,181,-29,13,111,13],
      [steel,s*97,241,-29,8,56,8],[led,s*97,270,-29,9,22,9]);
    const side=s>0?'Left':'Right';
    for(const limb of ['Leg','ForeArm']) {
      const x=limb==='Leg'?65:0;
      assembly(bones[side+limb],[0,0,0],[
        [black,s*x,0,0,45,113,0,0,true],[steel,s*(x+24),0,0,13,82,0,0,true],
        [black,s*(x+32),0,0,9,53,0,0,true]]);
    }
  }
  assembly(bones.Head,[0,0,0],face);
}

// Os triângulos longos da placa original formavam uma face plana entre
// o colar e o busto. Dividir apenas as arestas dessa região, uma vez na carga.
function refinePlate(g) {
  if (!g.index || !g.attributes.skinWeight) return;
  const {position} = g.attributes;
  const pos = Array.from(position.array), extra = [], edges = new Map(), triangles = [];
  function lengthSq(a,b) {
    const x=(pos[3*a]+pos[3*b])/2, y=(pos[3*a+1]+pos[3*b+1])/2, z=(pos[3*a+2]+pos[3*b+2])/2;
    if (Math.abs(x)>17 || y<8 || z<128 || z>156) return 0;
    return (pos[3*a]-pos[3*b])**2+(pos[3*a+1]-pos[3*b+1])**2+(pos[3*a+2]-pos[3*b+2])**2;
  }
  function split(a,b,c) {
    const ab=lengthSq(a,b), bc=lengthSq(b,c), ca=lengthSq(c,a);
    if (Math.max(ab,bc,ca)<=6.25) { triangles.push(a,b,c); return; }
    if (bc>ab && bc>=ca) [a,b,c]=[b,c,a];
    else if (ca>ab) [a,b,c]=[c,a,b];
    const key=Math.min(a,b)+':'+Math.max(a,b);
    let m=edges.get(key);
    if (m===undefined) {
      m=pos.length/3;
      edges.set(key,m);
      extra.push([a,b]);
      for (let k=0;k<3;k++) pos.push((pos[3*a+k]+pos[3*b+k])/2);
    }
    split(a,m,c);
    split(m,b,c);
  }
  const ix=g.index.array;
  for (let i=0;i<ix.length;i+=3) split(ix[i],ix[i+1],ix[i+2]);
  if (!extra.length) return;
  // Interpolar as UVs e combinar os pesos pelo índice real de cada osso.
  const count=pos.length/3;
  for (const [name,attr] of Object.entries(g.attributes)) {
    const n=attr.itemSize, data=new attr.array.constructor(count*n);
    if (attr.isInterleavedBufferAttribute) {
      for (let i=0;i<attr.count;i++) for(let k=0;k<n;k++)
        data[i*n+k]=attr.array[i*attr.data.stride+attr.offset+k];
    } else data.set(attr.array);
    if (name==='position') data.set(pos);
    else if (name!=='skinIndex' && name!=='skinWeight' && name!=='normal') {
      extra.forEach(([a,b],i)=>{
        for(let k=0;k<n;k++) data[(position.count+i)*n+k]=(data[a*n+k]+data[b*n+k])/2;
      });
    }
    g.setAttribute(name,new T.BufferAttribute(data,n,attr.normalized));
  }
  const joints=g.attributes.skinIndex.array, weights=g.attributes.skinWeight.array;
  extra.forEach(([a,b],i)=>{
    const totals=new Map();
    for (const v of [a,b]) for (let k=4*v;k<4*v+4;k++)
      if (weights[k]) totals.set(joints[k],(totals.get(joints[k])||0)+weights[k]);
    const top=[...totals].sort((u,v)=>v[1]-u[1]).slice(0,4);
    const sum=top.reduce((s,p)=>s+p[1],0);
    top.forEach(([bone,w],k)=>{
      const j=4*(position.count+i)+k;
      joints[j]=bone;
      weights[j]=w/sum;
    });
  });
  g.setIndex(triangles);
}
