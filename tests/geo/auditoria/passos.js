async () => {
  const T=await import('three'), {Terrain,Node}=await import('/src/terrain.js');
  const {Frame}=await import('/src/geo.js'), {getTextures}=await import('/src/textures.js');
  const {CameraRig,Player}=await import('/src/player.js');
  const r=new T.WebGLRenderer({logarithmicDepthBuffer:true});
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(65,2,.3,4e7);
  const target=new T.WebGLRenderTarget(320,160);
  r.setRenderTarget(target);
  const G={uDetail:{value:getTextures().detail},uCamAlt:{value:0},uSunDir:{value:new T.Vector3(0,1,0)},
    uSunI:{value:20},uAmbient:{value:new T.Vector3(.2,.25,.35)},uHaze:{value:1},
    uSnowLine:{value:3000},uMaxDist:{value:300000},uFlatD:{value:new T.Vector2(1500,5000)}};
  const terrain=new Terrain(r,scene,new Frame(-29.63,-50.816),G);
  terrain.setQuality('baixa');
  const testHeight=height=>{
    const tile=new Node(terrain,17,47034,76850,null);
    tile.tex={state:'fail'};
    tile.build(new Float32Array(65536).fill(height),tile.elevTile());
    tile.mesh.visible=true;
    const u=tile.mesh.material.uniforms;
    const size=tile.size*terrain.frame.k;
    u.uTileSize.value=size;
    const floor={heightAt:()=>({ok:true,h:height})},world={waterAt:()=>null,surfaceAt:()=>null};
    const lateral={mx:.45+.55*(6-1.7)/4.7,my:0,jump:()=>false,fly:()=>false,glide:()=>false};
    const clock=()=>{ /*CLOCK*/ };
    const run=(delay,yaw=0,direction='lateral')=>{
      const forward=direction==='frente';
      const input=direction==='lateral'?lateral:{...lateral,mx:0,my:forward?lateral.mx:0};
      const elapsed=clock();
      const p=new Player(),rig=new CameraRig(cam);
      rig.pitch=0;rig.yaw=yaw;
      Object.assign(p,{mode:'walk',y:height+2,onGround:false});
      for(let i=0;i<300;i++){
        p.update(1/60,{...input,mx:i<60?0:input.mx,my:i<60?0:input.my},floor,world,rig);
        rig.update(1/60,p,floor);
      }
      p.x=p.z=0;
      let last;
      const shifts=[];
      for(let i=0;i<=40;i++){
        const stamp=i*1000/60, start=stamp+(i%2)*delay;
        const dt=elapsed(stamp,start);
        p.update(dt,input,floor,world,rig);
        const c=rig.update(dt,p,floor);
        G.uCamAlt.value=c.y;
        u.uTileRel.value.set(-size/2-c.x,-size/2-c.z);
        r.render(scene,cam);
        // 58,5 px abaixo do horizonte, a 1,95 m do chão, equivalem a 30 px/m.
        const row=new Uint8Array(320*4*(forward?10:1));
        if(forward) r.readRenderTargetPixels(target,0,6,320,10,row);
        else r.readRenderTargetPixels(target,0,21,320,1,row);
        if(last){
          let best=Infinity,shift;
          for(let k=-2;k<=(forward?7:9);k++){
            let err=0;
            // Ao avançar 10 cm, uma linha a 71,5 px do horizonte se desloca
            // cerca de 2 px. Compensar a expansão horizontal da perspectiva.
            if(forward){
              for(let x=12;x<308;x++){
                const oldX=Math.round(159.5+(x-159.5)*(71.5-k)/71.5);
                err+=(row[(640+x)*4+1]-last[((2+k)*320+oldX)*4+1])**2;
              }
            } else for(let x=12;x<308;x++) err+=(row[x*4+1]-last[(x+k)*4+1])**2;
            if(err<best){best=err;shift=k;}
          }
          shifts.push(shift);
        }
        last=row;
      }
      return shifts;
    };
    const data=height===31?{regular:run(0),atraso:run(6),inverso:run(0,Math.PI),outroEixo:run(0,Math.PI/2),
      parado:run(0,0,'parado'),frente:run(0,0,'frente')}:{altitude:run(0)};
    tile.mesh.visible=false;
    return data;
  };
  return {...testHeight(31),...testHeight(2500)};
}
