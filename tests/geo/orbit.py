"""Capturas controladas de alta altitude e dos polos. Veja README.md."""
from pathlib import Path
import io, math, sys
from urllib.parse import urlparse
from datetime import datetime,timezone
from playwright.sync_api import sync_playwright
from PIL import Image
out,root=map(Path,sys.argv[1:3])
out.mkdir(exist_ok=True,parents=True)
earth=Image.open('assets/earth.jpg').convert('RGB')
def tile(z,x,y,elev):
    n = 2**z
    if elev:
        return flat
    yy = lambda v: (0.5-math.atan(math.sinh(math.pi*(1-2*v/n)))/math.pi)*earth.height
    img = earth.transform((256,256),Image.Transform.EXTENT,
        (x/n*earth.width,yy(y),(x+1)/n*earth.width,yy(y+1)),Image.Resampling.BILINEAR)
    buf=io.BytesIO()
    img.save(buf,'PNG')
    return buf.getvalue()

def serve(route):
    url = urlparse(route.request.url)
    p = url.path.lstrip('/')
    if url.hostname=='localhost' and '..' not in p and (root/p).is_file():
        return route.fulfill(path=root/p)
    cors = {'Access-Control-Allow-Origin':'*'}
    if url.hostname=='cdn.jsdelivr.net' and p.endswith('/three.module.min.js'):
        return route.fulfill(path=Path('node_modules/three/build/three.module.min.js'),headers=cors,content_type='application/javascript')
    if 'terrarium/' in p or 'World_Imagery/' in p:
        z,a,b = map(int,p.split('.')[0].split('/')[-3:])
        h = 'terrarium/' in p
        return route.fulfill(body=tile(z,a if h else b,b if h else a,h),content_type='image/png',headers=cors)
    return route.fulfill(status=204,headers=cors)

buf=io.BytesIO()
Image.new('RGB',(256,256),(128,0,0)).save(buf,'PNG')
flat=buf.getvalue()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
 page=b.new_page(viewport={'width':896,'height':405})
 page.route('**/*',serve)
 page.clock.set_fixed_time(datetime(2025,3,21,13,0,tzinfo=timezone.utc))
 errors=[]
 page.on('pageerror',lambda e: errors.append(str(e)))
 page.on('console',lambda msg:errors.append(msg.text[:500]) if msg.type=='error' else None)
 page.add_init_script("""const raf=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=cb=>setTimeout(()=>raf(cb),220); localStorage.setItem('jdm-settings',JSON.stringify({quality:'media',weather:'clear',planes:false,ts:'1',now:true}));""")
 page.goto('http://localhost/index.html',wait_until='domcontentloaded')
 page.wait_for_function('!!window.__jdm',timeout=60000)
 page.evaluate("""()=>{__jdm.go({lat:-22.735,lon:-8.879,n:'Atlântico',alt:6706638,spd:0}); __jdm.rig.pitch=-1.45;document.getElementById('hud').style.display='none'}""")
 page.wait_for_function('!!__jdm.avatar.ready && !!__jdm.globe.mat.uniforms.uHasDay.value',timeout=60000)
 for v in sys.argv[3:]:
  if v=='north' or v=='south':
   page.evaluate("v=>{__jdm.go({lat:v=='north'?90:-90,lon:0,n:v,alt:null,spd:0}); __jdm.rig.pitch=-0.52}",v)
  if v=='map':page.evaluate("()=>__jdm.openTab('mapa')")
  if v=='speed': page.evaluate("()=>{const a=__jdm; a.player.launch(0,0,120000); a.rig.pitch=-.65; a.rig.mode=0;}")
  if v=='hero':page.evaluate("()=>{__jdm.player.y=2885964;__jdm.rig.pitch=-.6; __jdm.rig.mode=1}")
  page.wait_for_timeout(3400)
  assert not errors and not page.locator('#jdm-err').count(),errors
  if v in ('north','south'):
   assert page.evaluate("""()=>{const a=__jdm;
     return Math.abs(a.frame.lat0)===90 && !a.arriving() && a.globe.ice.visible &&
       a.player.ground===(a.frame.lat0>0 ? 0 : 2835);
    }""")
  if v in ('orbit','hero','speed') and root==Path('.'):
   assert page.evaluate("""()=>{const a=__jdm;
     return !a.terrain.group.visible && !a.post.mat.uniforms.uBlur.value &&
      a.avatar.ready && Math.abs(a.avatar.root.position.y)<20 && a.post.foreground.visible;
    }""")
  print(v,page.evaluate("""()=>{let a=__jdm;return [a.frame.lat0,a.player.speed,a.player.y,a.player.ground,a.terrain.rendered.length,a.stats.tris,a.avatar.ready,a.arriving(),a.post.mat.uniforms.uBlur.value,document.querySelector('#jdm-err')?.textContent?.slice(0,160)]}"""),errors[:2],flush=True)
  page.screenshot(path=out/(v+'.png'),timeout=60000)
 b.close()
