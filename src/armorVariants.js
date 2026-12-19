import * as T from 'three';

// Espaço de repouso de Vanguard em centímetros. Z aponta para cima, Y para frente.
export function shapeArmor(model, kind) {
  const female = kind === 'f';
  model.traverse(o => {
    if (!o.isSkinnedMesh) return;
    const g = o.geometry = o.geometry.clone(), p = g.attributes.position;
    const bell = t => Math.exp(-t*t);
    for (let i=0;i<p.count;i++) {
      const x=p.getX(i), y=p.getY(i), z=p.getZ(i), a=Math.abs(x);
      if (female) {
        const waist=bell((z-115)/15), shoulder=bell((z-148)/18);
        const arm=T.MathUtils.smoothstep(a,20,34);
        const slim=1-.32*waist-.23*shoulder-.13*bell((z-64)/30);
        // Aproximar os braços do tronco sem alongar a junta do ombro.
        const shift = T.MathUtils.lerp(x*(slim-1),-x*.085,arm);
        // Preservar o volume do tórax, sem comprimir também os braços
        // na faixa de altura em que eles passam junto aos ombros.
        const depth = T.MathUtils.lerp(1-.09*waist-.045*shoulder-.055*bell((z-68)/30),.92,arm);
        // Duas curvaturas suaves na placa frontal, com transição contínua no centro.
        const center = 9.2; // distância de cada curva ao eixo central, em cm
        const curve = bell((x-center)/7.5) + bell((x+center)/7.5);
        const front = T.MathUtils.smoothstep(y,4,12)*(1-T.MathUtils.smoothstep(a,12,18));
        const t = (z-137)/(11 + 2*T.MathUtils.smoothstep(a,center,13));
        const plate = front * Math.exp(-.55*t*t - .45*t**4) * (9.6*curve + .72*(14-y));
        // Arredondar apenas o flanco externo, mantendo o centro e os braços.
        const flank = T.MathUtils.smoothstep(a,center,14) * (1-T.MathUtils.smoothstep(a,14,20))
          * T.MathUtils.smoothstep(y,2,10) * bell((z-137)/9);
        p.setXYZ(i,x+shift+Math.sign(x)*1.3*flank,y*depth+plate+2.3*flank,z+(148-z)*arm*.14);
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
