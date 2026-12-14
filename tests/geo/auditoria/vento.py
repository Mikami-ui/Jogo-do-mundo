"""Valida a direção no jogo com vetores conhecidos, sem depender da rede pública."""
from pathlib import Path
import base64,json
from PIL import Image
import numpy as np
script=Path(__file__).resolve().parents[1]/'orbit.py'
s=script.read_text().split(' for v in sys.argv[3:]:')[0]
s=s.replace("quality:'media'","quality:'baixa'").replace('896','720').replace('()=>raf(cb)','()=>{if(!window.hold)raf(cb)}')
s=s.replace("    if 'terrarium/'", """    if url.hostname=='api.open-meteo.com' and 'forecast_hours=1' in url.query:
        from urllib.parse import parse_qs
        args=parse_qs(url.query)
        h={'time':[1742562000],'cloud_cover_low':[25],'cloud_cover_mid':[50],'cloud_cover_high':[25]}
        units={}
        for level,speed in [('850',10),('500',20),('250',30)]:
            h['wind_speed_'+level+'hPa']=[speed]
            h['wind_direction_'+level+'hPa']=[direction]
            units['wind_speed_'+level+'hPa']='m/s'
        row={'current':{'time':1742562000,'cloud_cover':55},'hourly':h,'hourly_units':units}
        return route.fulfill(headers=cors,json=[row for _ in args['latitude'][0].split(',')])
    if 'terrarium/'""")
exec(s+"""
 page.wait_for_function('!__jdm.arriving()',timeout=90000)
 page.evaluate('window.hold=true')
 page.wait_for_timeout(500)
 for direction in (270,90):
  count=page.evaluate('''async ()=>{
    const g=__jdm.globe,w=g.weather;
    w.cells=[];w.loaded=true;w.next=0;w.update(true);await w.pending;
    g.cloudMat.uniforms.uWindOn.value=1;g.cloudMat.uniforms.uGridOn.value=1;
    return [w.count,w.windCount];
  }''')
  assert count==[266,266],count
  for t in (0,12,63.999,64.001,1800,3600):
   png=page.evaluate('''t=>{
     const {G,post,scene,camera,renderer}=__jdm;
     if(t>=1800){
       // Uma frente de cobertura decrescente de oeste para leste.
       // Congelar o ruído para medir só o transporte do campo meteorológico.
       const g=__jdm.globe,tex=g.weather.map;
       for(let i=0;i<312;i++) tex.image.data[4*i]=i%24<11?255:0;
       tex.needsUpdate=true;
       g.cloudMat.uniforms.uGridElapsed.value=t-1800;
     }
     G.uTime.value=t>=1800?0:t;post.foreground.visible=false;
     post.render(scene,camera);
     if(renderer.getContext().getError())throw Error('WebGL');
     return renderer.domElement.toDataURL().split(',')[1];
   }''',t)
   (out/f'{direction}-{t}.png').write_bytes(base64.b64decode(png))
   assert not errors,errors
 b.close()
""")
def img(d,t):
    return np.asarray(Image.open(out/f'{d}-{t}.png'),dtype=float)[110:290,240:480,:3].mean(axis=2)
for d in [270,90]:
    initial=img(d,0)
    later=img(d,12)
    scores={i:np.abs(initial[:,14:-14]-later[:,14+i:226+i]).mean() for i in range(-10,11)}
    best=min(scores,key=scores.get)
    wrap=np.abs(img(d,63.999)-img(d,64.001)).mean()
    change=(img(d,3600)-img(d,1800)).mean()
    print('variação de brilho na frente',change,flush=True)
    assert change*(1 if d==270 else -1)>0.01
    print('vento de',d,'deslocamento',best,'px, mudança na fase',wrap,flush=True)
    assert best*(1 if d==270 else -1)>0 and wrap<1
