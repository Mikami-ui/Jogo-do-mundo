"""Câmera imóvel no jogo compilado, rede de teste de orbit.py. Uso: ceu.py saída checkout"""
from pathlib import Path
import base64,sys
script=Path(__file__).resolve().parents[1]/'orbit.py'
s=script.read_text().split(' for v in sys.argv[3:]:')[0]
s=s.replace("quality:'media'","quality:'baixa'").replace('896','720').replace('()=>raf(cb)','()=>{if(!window.hold)raf(cb)}')
exec(s+"""
 page.wait_for_function('!__jdm.arriving()',timeout=90000)
 page.evaluate('window.hold=true')
 page.wait_for_timeout(500)
 views=[('orbita',6706638,-1.45,.04,0),('orbita12',6706638,-1.45,.04,12),('solo',80,.42,.54,0),('alto',4300,-.9,.54,0),('teto',100,.71,.91,0),('camada',4900,-1.1,.91,0)]
 if '--video' in sys.argv:
  views=[(f'frame{i:03}',6706638,-1.45,.04,i/8) for i in range(97)]
 for name,alt,pitch,cov,t in views:
  result=page.evaluate('''([alt,pitch,cov,t])=>{
    const a=__jdm,{camera,G,clouds,scene,post,renderer,globe}=a;
    const deck=scene.children.find(o=>o.material?.uniforms?.uDeckY);
    const C={x:0,z:0};
    G.uTime.value=t; G.uCamAlt.value=alt;
    camera.position.set(0,alt,0);camera.rotation.set(pitch,0,0,'YXZ');camera.updateMatrixWorld();
    camera.near=alt>5000?100:1;camera.far=25000000;camera.updateProjectionMatrix();
    post.foreground.visible=false;
    const local=alt<10000;
    globe.clouds.visible=!local;globe.cloudMat.uniforms.uCover.value=cov;
    clouds.set(cov,1550,Math.max(0,2*(cov-.6)));
    clouds.dMx=clouds.dMy=0;clouds.update(1,C,{x:0,z:0});
    if(deck){
      deck.visible=cov>.8;
      const u=deck.material.uniforms;u.uA.value=1;u.uCov.value=cov;u.uDark.value=.6;u.uWorld.value.set(0,0);u.uDeckY.value=1810;
    }
    a.sky.update(camera);post.render(scene,camera);
    const gl=renderer.getContext();if(gl.getError())throw Error('WebGL');
    return [renderer.domElement.toDataURL('image/png').split(',')[1],clouds.geo.instanceCount,!!deck];
  }''',[alt,pitch,cov,t])
  (out/(name+'.png')).write_bytes(base64.b64decode(result[0]))
  print(name,result[1:],flush=True)
  assert not errors,errors
 if '--video' not in sys.argv:
  import numpy as np
  def read_image(name): return np.asarray(Image.open(out/name),dtype='float32')[:,:,:3]
  delta=abs(read_image('orbita.png')-read_image('orbita12.png')).mean(axis=2)
  print('Mudança RGB média > 15 em',int((delta>15).sum()),'pixels')
  if root.resolve()==Path.cwd():
   assert (delta>15).sum()>5000
 b.close()
""")
