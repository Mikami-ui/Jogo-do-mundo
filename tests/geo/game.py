"""Run the generated game with local Sierra DEM and NASA Blue Marble.
Arguments: output-dir checkout terrain.tif basemap_data-2.0.0-py3-none-any.whl [index.html]
"""
from pathlib import Path
import io, math, sys, json, tempfile, subprocess
from zipfile import ZipFile
from urllib.parse import urlparse
from datetime import datetime, timezone

from playwright.sync_api import sync_playwright
import numpy as np
from PIL import Image

out, root, tif, wheel = map(Path, sys.argv[1:5])
out.mkdir(exist_ok=True, parents=True)
with ZipFile(wheel) as z:
    earth = Image.open(io.BytesIO(z.read('mpl_toolkits/basemap_data/bmng.jpg'))).convert('RGB')
with tempfile.TemporaryDirectory() as td:
    path = Path(td)/'dem.tif'
    s = 2*math.pi*6378137/8192
    left, top = (1378-4096)*s, (4096-3170)*s
    subprocess.run(['gdalwarp','-q','-r','bilinear','-t_srs','EPSG:3857','-te',
                    *map(str,(left,top-s*10,left+s*10,top)),'-ts','2560','2560',tif,path],check=True)
    dem = np.array(Image.open(path),dtype='float32')
    dem[dem < 0] = 0
    dem = Image.fromarray(dem)

def tile(z,x,y,elev):
    n = 2**z
    if elev:
        size = 256*8192/n
        l,t = size*x-1378*256, size*y-3170*256
        h = dem.transform((256,256),Image.Transform.EXTENT,(l,t,l+size,t+size),Image.Resampling.BILINEAR)
        values = np.asarray(h).astype('int32')+32768
        img = Image.fromarray(np.stack((values//256,values%256,values*0),-1).astype('uint8'))
    else:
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

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--enable-unsafe-swiftshader','--use-angle=swiftshader','--enable-precise-memory-info'])
    page=browser.new_page(viewport={'width':720,'height':405})
    page.route('**/*',serve)
    page.clock.set_fixed_time(datetime(2025,6,21,23,0,tzinfo=timezone.utc))
    errors=[]
    page.on('console',lambda m: print(m.text[:250],flush=True) if m.type in ['error','log'] else None)
    page.on('pageerror',lambda err: errors.append(str(err)))
    page.on('console',lambda msg: errors.append(msg.text) if msg.type=='error' else None)
    page.add_init_script("""let seed=73;
    Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
    const raf=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=cb=>setTimeout(()=>raf(cb),200);localStorage.setItem('jdm-settings',JSON.stringify({quality:'baixa',weather:'clear',chao:'foto',now:true,ts:'1'}));""")
    import time
    start=time.monotonic()
    page.goto('http://localhost/'+(sys.argv[5] if len(sys.argv)>5 else 'index.html'),wait_until='domcontentloaded')
    try:
        page.wait_for_function('!!window.__jdm',timeout=90000)
        page.evaluate("""async () => {
            await __jdm.go({n:'Sierra Nevada',lat:37.459,lon:-119.1515,alt:2910,hd:64,spd:0});
            __jdm.rig.mode=2;
        }""")
        page.wait_for_function("""() => {
            const t=__jdm.terrain;
            const zoom = Math.max(...t.rendered.map(n=>n.z));
            if(t.frameNo%15===0)console.log(JSON.stringify([t.frameNo,__jdm.arriving(),zoom,t.loading,t.rendered.length,t.texs.okCount,__jdm.player.ground]));
            return !__jdm.arriving() && zoom>=15 && t.loading===0 && t.rendered.length>=60 && !t.rendered.some(n=>n.texWait)
        }""",timeout=120000)
        load=time.monotonic()-start
        page.wait_for_timeout(2000)
        summary = page.evaluate("""() => {
            const a=__jdm, t=a.terrain;
            return {calls:a.stats.calls,tris:a.stats.tris,ground:a.player.ground,alt:a.player.y,
              yaw:a.rig.yaw,pitch:a.rig.pitch,lat:a.frame.lat0,lon:a.frame.lon0,x:a.player.x,z:a.player.z,
              snow:a.G.uSnowLine.value,tiles:t.rendered.length,pending:t.loading,ok:t.texs.okCount,failed:t.texs.failCount,
              heap:performance.memory.usedJSHeapSize,...a.renderer.info.memory,quality:a.quality(),
              errors:!!document.querySelector('#jdm-err')};
        }""")
        summary["heap"]=page.context.new_cdp_session(page).send("Runtime.getHeapUsage")["usedSize"]
        summary["localLoadSeconds"]=load
        print(summary,flush=True)
        page.screenshot(path=out/'game.png',timeout=60000)
        # Mesma câmera e cena já carregada, sem a espera do agendador de quadros.
        summary['renderMs'] = page.evaluate("""() => {
            const {renderer,post,scene,camera} = __jdm;
            const gl=renderer.getContext(), px=new Uint8Array(4), samples=[];
            for (let i=0; i<14; i++) {
                const start=performance.now();
                post.render(scene,camera);
                gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
                if (i>=2) samples.push(performance.now()-start);
                if (gl.getError()!==gl.NO_ERROR) throw Error('WebGL');
            }
            return samples;
        }""")
        (out/'game.json').write_text(json.dumps(summary,indent=2))
        assert summary['ground']>1000 and summary['quality']=='baixa' and not summary['errors'] and not errors
    finally:
        print('errors',errors[:3])
        browser.close()
