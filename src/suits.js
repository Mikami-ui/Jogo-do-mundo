import * as THREE from 'three';

// Perfis em milímetros na pose de referência de hero.glb. Mantemos apenas a
// armação e os clipes do GLB. Cada material resulta em uma malha articulada.
export function buildSuit(model, bones, robot, mats) {
  model.updateMatrixWorld(true);
  const originals = [];
  model.traverse(o => { if (o.isMesh) originals.push(o); });
  for (const mesh of originals) mesh.removeFromParent();
  const joints = Object.values(bones).filter(b => b.isBone);
  const skeleton = new THREE.Skeleton(joints);
  const buffers = new Map();
  function material(name, color, roughness, metalness) {
    const m = new THREE.MeshStandardMaterial({name, color, roughness, metalness});
    buffers.set(m, {p:[], indices:[], skin:[], weights:[]});
    return m;
  }
  const shell = material('Placas', 0xffffff,.38,.32);
  const flex = material('Tecido técnico',0x202b3c,.79,.06);
  const edge = material('Titânio',0x8191a4,.38,.6);
  const glass = material('Viseira',0x091d31,.16,.44);
  // Reflexo suave na curvatura do vidro, sem baixar um mapa de ambiente.
  glass.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 reflection = reflect(-normalize(vViewPosition), normal);
      float sky = smoothstep(-0.18,0.42,reflection.y);
      float rim = pow(1.0-abs(dot(normal,normalize(vViewPosition))),3.0);
      outgoingLight += vec3(.036,.094,.165) * (sky + .75 * rim);
      #include <opaque_fragment>
    `);
  };
  const light = material('Luzes',0xffffff,.28,.22);
  mats.suit.push(shell);
  mats.visor.push(light);

  // Perfil fechado: altura, raios transversal e frontal, deslocamento frontal.
  // Um anel pode usar dois ossos para as zonas flexíveis do traje.
  function loft(mat, bone, x, z, rings, arm = 0, count = 16, power = .84) {
    const {p, indices, skin, weights} = buffers.get(mat);
    const signed = t => Math.sign(t) * Math.pow(Math.abs(t), power);
    const start = p.length / 3;
    rings.forEach(([h, rx, rz, dz = 0, other = bone, mix = 0], i) => {
      const a = joints.indexOf(bones[bone]), b = joints.indexOf(bones[other]);
      if (a < 0 || b < 0) throw Error('Articulação ausente: ' + bone + '/' + other);
      for (let j=0;j<count;j++) {
        const angle = j * 2*Math.PI/count;
        const u = rx*signed(Math.sin(angle)), v = rz*signed(Math.cos(angle));
        p.push((arm ? arm*h : x+u)/1000, (arm ? x-arm*u : h)/1000, (z+dz+v)/1000);
        skin.push(a,b,0,0);
        weights.push(1-mix,mix,0,0);
        const k = start + i*count + j, next = start+i*count+(j+1)%count;
        if (i) indices.push(k-count,next-count,k,k,next-count,next);
        if (j>0 && j<count-1) {
          if (!i) indices.push(start,k+1,k);
          if (i===rings.length-1) indices.push(k-j,k,k+1);
        }
      }
    });
  }
  function panel(mat,bone,x,y,z,w,h,d) {
    const r = Math.min(h*.22,w*.16,d*.35);
    loft(mat,bone,x,z,[[y-h/2,w/2-r,d/2-r],[y-h/2+r,w/2,d/2],
      [y+h/2-r,w/2,d/2],[y+h/2,w/2-r,d/2-r]],0,12,.38);
  }

  const hip='Hips', chest='Spine2', head='Head';
  const width = robot ? 143 : 165;
  loft(flex,hip,0,0,[[905,91,66],[960,width,103],[1010,width,113],[1070,143,103],
    [1140,126,91,0,'Spine',.95],[1245,139,99,0,'Spine1',1],[1345,153,104,0,chest,1]]);
  loft(shell,hip,0,0,[[976,145,94],[1007,width+4,117],[1056,157,113],[1083,144,107]]);
  loft(flex,hip,0,0,[[1055,165,122],[1105,155,113]]);
  panel(edge,hip,0,1080,119,81,48,22);
  panel(glass,hip,0,1080,131,54,30,8);
  panel(light,hip,0,1080,136,31,5,4);
  for (let i=0;i<3;i++) {
    const y=1120+i*47;
    loft(robot ? edge : shell, i===2?'Spine1':'Spine',0,5,
      [[y,127,98],[y+10,133,105],[y+38,132,102],[y+42,128,98]]);
  }
  // Peitoral contínuo, ombreiras articuladas e gola pressurizada.
  loft(shell,chest,0,0,[[1225,123,97],[1260,149,109],[1344,robot?187:163,126,6],
    [1412,robot?201:175,119],[1455,170,102,-9],[1497,89,83,-16]],0,robot?10:20,robot ? .53 : .85);
  loft(flex,'Neck',0,-14,[[1460,76,78],[1520,79,75],[1600,59,62]]);
  loft(edge,chest,0,-14,[[1482,101,98],[1496,108,103],[1517,101,97]]);
  loft(flex,chest,0,-14,[[1517,102,97],[1530,99,95]]);
  panel(flex,chest,0,1356,126,robot?162:109,92,32);
  panel(edge,chest,0,1356,143,robot?141:93,76,9);
  panel(glass,chest,0,1356,150,robot?128:81,64,9);
  panel(light,chest,0,1370,156,robot?88:50,8,5);
  for (let i=-1;i<=1;i++) panel(edge,chest,i*16,1341,156,9,10,4);
  for (const s of [-1,1]) {
    if (robot) {
      // Nervuras laterais e sensores da unidade robótica.
      for (let i=0;i<3;i++) {
        panel(flex,chest,s*(99+i*6),1283+i*18,111,65,13,26);
        panel(light,chest,s*(99+i*6),1286+i*18,125,41,4,4);
      }
      panel(edge,'Spine',s*89,1168,91,32,108,21);
    } else {
      // Cintos, encaixes e tubulações do sistema de pressurização.
      panel(flex,'Spine',s*87,1167,88,29,135,34);
      panel(edge,'Spine',s*87,1141,108,34,25,9);
      panel(flex,chest,s*89,1276,106,33,90,27);
      panel(edge,chest,s*89,1277,122,30,38,12);
      panel(glass,chest,s*89,1277,130,20,20,7);
      panel(edge,chest,s*108,1367,106,27,8,12);
      panel(edge,chest,s*108,1351,106,27,8,12);
    }
    const side=s>0?'Left':'Right';
    const thigh=side+'UpLeg', shin=side+'Leg', foot=side+'Foot';
    const arm=side+'Arm', fore=side+'ForeArm', hand=side+'Hand';
    panel(flex,hip,146*s,1064,45,57,94,112);
    panel(edge,hip,150*s,1080,102,44,12,6);
    panel(flex,chest,108*s,1400,85,36,143,44);
    panel(edge,chest,108*s,1406,110,39,39,12);
    panel(light,chest,108*s,1407,118,22,9,5);
    const x=82*s;
    // Calça, joelheira, caneleira e bota com sola separada.
    loft(flex,thigh,x,5,[[470,49,55,0,shin,1],[536,65,66,0,shin,.45],
      [610,64,70],[750,74,87],[889,86,99],[955,88,92],[1010,74,81,0,hip,.74]]);
    loft(shell,thigh,x,6,[[611,57,67],[642,69,80],[764,80,96],[844,84,101],[880,79,88]]);
    loft(flex,thigh,x,5,[[706,78,94],[738,81,97]]);
    panel(edge,thigh,x,724,103,44,22,8);
    panel(flex,thigh,x+s*72,777,0,43,149,120);
    panel(shell,thigh,x+s*91,783,0,26,124,107);
    panel(edge,thigh,x+s*105,821,0,6,18,88);
    loft(flex,shin,x,0,[[101,53,60,-18],[285,68,81,-20],[393,68,76,-15],[520,56,59],[562,51,56]]);
    loft(shell,shin,x,0,[[139,56,61,-16],[236,65,74,-13],[377,71,83,-9],[450,61,67],[470,52,58]]);
    panel(edge,shin,x,517,62,117,123,59);
    panel(shell,shin,x,520,89,99,99,28);
    panel(light,shin,x,448,68,50,9,8);
    loft(flex,foot,x,0,[[0,65,126,39],[30,70,133,39],[73,69,122,29],[110,63,84,-14],[183,62,68,-16]]);
    loft(shell,foot,x,0,[[26,69,82,93],[65,70,73,92],[84,60,55,87]]);
    loft(edge,foot,x,-17,[[128,67,74],[149,67,73]]);
    // Mangas na pose em T. Luvas com polegar e quatro dedos separados.
    loft(flex,arm,1438,-50,[[111,55,65],[162,78,82],[280,62,67],[412,53,55],
      [451,53,54,0,fore,.8],[516,54,57,0,fore,1],[715,38,44,0,fore,1]],s);
    if (robot) {
      panel(edge,arm,s*194,1518,-49,96,45,141);
      panel(flex,arm,s*199,1498,25,71,33,24);
      panel(light,arm,s*199,1498,39,51,9,6);
    }
    loft(shell,arm,1445,-50,[[133,78,86],[172,94,98],[228,88,85],[258,73,75]],s,robot?10:16);
    loft(light,arm,1444,-50,[[237,85,84],[250,80,81]],s);
    loft(shell,arm,1438,-50,[[276,71,75],[310,72,74],[386,59,65]],s);
    loft(shell,fore,1438,-50,[[465,59,62],[500,71,70],[630,55,57],[677,48,52]],s);
    for(let i=0;i<3;i++) {
      const a=504+i*19;
      loft(flex,fore,1438,-50,[[a,72-i*2,72-i*2],[a+7,72-i*2,72-i*2]],s);
    }
    loft(edge,fore,1438,-50,[[644,55,60],[671,54,57]],s);
    loft(light,fore,1438,-50,[[674,49,54],[686,49,53]],s);
    loft(flex,hand,1438,-50,[[688,39,42],[734,39,49],[793,29,51],[821,23,42]],s);
    for (const [i,name] of ['Index','Middle','Ring','Pinky'].entries()) {
      const finger=hand+name;
      const end=[895,904,892,872][i];
      loft(flex,finger+'1',1434,-22-i*21,[[792,16,12],[822,15,12],
        [end-27,13,11,0,finger+'2',1],[end,9,8,0,finger+'3',1]],s,8);
    }
    loft(flex,hand,1417,-15,[[731,19,19],[764,18,18,10],[812,13,13,34]],s,9);
  }
  // Viseira panorâmica para a astronauta, óptica bipartida e mandíbula para o robô.
  const n=robot?12:24;
  loft(shell,head,0,0,[[1530,61,72],[1564,87,98],[1655,105,116],[1723,98,108],
    [1760,70,84],[1783,25,31]],0,n,robot ? .58 : .94);
  if (robot) {
    loft(flex,head,0,50,[[1533,43,42],[1571,78,69],[1650,102,81],[1703,95,73],[1721,63,56]],0,10,.5);
    panel(glass,head,0,1658,117,182,69,46);
    for (const s of [-1,1]) {
      panel(light,head,s*45,1659,142,66,12,7);
      panel(edge,head,s*68,1606,108,34,54,34);
      panel(shell,head,s*89,1704,58,31,90,59);
      panel(light,head,s*86,1757,-30,10,86,12);
    }
    loft(edge,head,0,100,[[1540,32,24],[1565,55,36],[1612,47,39],[1626,22,37]],0,8,.58);
    for(let i=0;i<3;i++) panel(glass,head,0,1566+i*16,138,46-i*6,7,5);
    panel(shell,head,0,1721,100,42,62,34);
  } else {
    loft(flex,head,0,42,[[1551,56,76],[1588,96,99],[1664,107,106],[1716,94,90],[1742,58,69]],0,n);
    loft(glass,head,0,61,[[1570,52,70],[1598,91,90],[1665,105,97],[1716,87,79],[1733,50,63]],0,n);
    panel(edge,head,0,1559,112,106,31,33);
    panel(flex,head,0,1561,132,78,12,7);
  }
  for(const s of [-1,1]) {
    panel(flex,head,s*99,1642,-14,41,124,109);
    panel(edge,head,s*119,1642,-14,16,96,86);
    panel(light,head,s*129,1642,-14,9,57,17);
    panel(light,head,s*81,1587,84,14,16,21);
  }
  for(const [mat,{p,indices,skin,weights}] of buffers) {
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
    g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(skin,4));
    g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
    g.setIndex(indices);
    g.computeVertexNormals();
    const mesh=new THREE.SkinnedMesh(g,mat);
    mesh.name=(robot?'R':'F')+'-'+mat.name;
    mesh.frustumCulled=false;
    mesh.castShadow=true;
    mesh.bind(skeleton, new THREE.Matrix4());
    model.add(mesh);
  }
}
