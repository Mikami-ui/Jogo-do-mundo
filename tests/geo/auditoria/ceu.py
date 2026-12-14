"""Câmera imóvel no jogo compilado, rede de teste de orbit.py. Uso: ceu.py saída checkout"""
from pathlib import Path
import base64,sys
script=Path(__file__).resolve().parents[1]/'orbit.py'
s=script.read_text().split(' for v in sys.argv[3:]:')[0]
s=s.replace("quality:'media'","quality:'baixa'").replace('896','720').replace('()=>raf(cb)','()=>{if(!window.hold)raf(cb)}')
if '--cores' in sys.argv:
 s=s.replace('lat:-22.735,lon:-8.879','lat:-29.642,lon:-50.849')
exec(s+"""
 page.wait_for_function('!__jdm.arriving()',timeout=90000)
 page.evaluate('window.hold=true')
 page.wait_for_timeout(500)
 views=[('orbita',6706638,-1.45,.04,0),('orbita12',6706638,-1.45,.04,12),('solo',80,.42,.54,0),('alto',4300,-.9,.54,0),('teto',100,.71,.91,0),('camada',4900,-1.1,.91,0)]
 if '--cores' in sys.argv:
  views=[(k,93,.34,.96,0) for k in ['poente','dia','noite','chuva','amanhecer']]+[('topo',4300,-.9,.96,0)]
 if '--video' in sys.argv:
  views=[(f'frame{i:03}',6706638,-1.45,.04,i/8) for i in range(97)]
 for name,alt,pitch,cov,t in views:
  result=page.evaluate('''([alt,pitch,cov,t,name])=>{
    const a=__jdm,{camera,G,clouds,scene,post,renderer,globe}=a;
    const deck=scene.children.find(o=>o.material?.uniforms?.uDeckY);
    const C={x:0,z:0};
    const light={
      poente:[.012,.064,.079,.112],amanhecer:[.055,.092,.113,.158],
      dia:[.72,.24,.31,.42],chuva:[.72,.24,.31,.42],
      noite:[-.3,0,0,0],topo:[.72,.24,.31,.42]
    }[name];
    const dark=name==='chuva'?1.27:2*(cov-.6);
    if(light){
      const [y,r,g,b]=light;
      G.uSunDir.value.set(Math.sqrt(1-y*y),y,0);
      G.uAmbient.value.set(r,g,b);G.uOvercast.value=name==='topo'?0:.85;
      G.uMoon.value.set(.03,.042,.08).multiplyScalar(y<0?1:0);
      G.uHaze.value=1.2;G.uCloudOff.value.set(0,0);G.uCirrus.value=0;
      post.mat.uniforms.uExposure.value=y<0?2.5:1;
      post.mat.uniforms.uTime.value=0;
      camera.fov=62;scene.children.forEach(o=>{if(o!==clouds.mesh&&o!==deck&&o!==a.sky.mesh)o.visible=false;});
    }
    G.uTime.value=t; G.uCamAlt.value=alt;
    camera.position.set(0,alt,0);camera.rotation.set(pitch,0,0,'YXZ');camera.updateMatrixWorld();
    camera.near=alt>5000?100:1;camera.far=25000000;camera.updateProjectionMatrix();
    post.foreground.visible=false;
    const local=alt<10000;
    globe.clouds.visible=!local;globe.cloudMat.uniforms.uCover.value=cov;
    clouds.set(cov,1550,Math.max(0,dark));
    clouds.dMx=clouds.dMy=0;clouds.update(1,C,{x:0,z:0});
    if(deck){
      deck.visible=cov>.8;
      const u=deck.material.uniforms;u.uA.value=1;u.uCov.value=cov;u.uDark.value=light?dark:.6;u.uWorld.value.set(0,0);u.uDeckY.value=1810;
    }
    a.sky.update(camera);post.render(scene,camera);
    const gl=renderer.getContext();if(gl.getError())throw Error('WebGL');
    return [renderer.domElement.toDataURL('image/png').split(',')[1],clouds.geo.instanceCount,!!deck];
  }''',[alt,pitch,cov,t,name])
  (out/(name+'.png')).write_bytes(base64.b64decode(result[0]))
  print(name,result[1:],flush=True)
  assert not errors,errors
 if '--video' not in sys.argv and '--cores' not in sys.argv:
  import numpy as np
  def read_image(name): return np.asarray(Image.open(out/name),dtype='float32')[:,:,:3]
  delta=abs(read_image('orbita.png')-read_image('orbita12.png')).mean(axis=2)
  print('Mudança RGB média > 15 em',int((delta>15).sum()),'pixels')
  if root.resolve()==Path.cwd():
   assert (delta>15).sum()>5000
 b.close()
""")

if '--cores' in sys.argv:
 import numpy as np
 samples={}
 for name in ['poente','amanhecer','noite','dia','chuva','topo']:
  image=np.asarray(Image.open(out/(name+'.png')).convert('RGB').resize((320,180)),float)
  # Duas regiões fixas, uma sobre o tufo, a outra sobre o teto.
  a=image[48:90,65:125].mean((0,1))
  b=image[16:50,2:52].mean((0,1))
  samples[name]=(a,b)
  print(name,'distância RGB',round(np.linalg.norm(a-b),1))
  if root.resolve()==Path.cwd() and name in ['poente','amanhecer','noite']:
   assert np.linalg.norm(a-b)<20
 for i in [0,1]:
  assert samples['chuva'][i].mean()+8 < samples['dia'][i].mean()
