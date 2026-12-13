"""Run from repo root after npm install. Requires playwright, Chromium, Pillow, numpy, GDAL.
Pass output directory, source checkout and path to topocalc 0.5.0 notebooks/data/test_proj_windowed_int.tif.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image
import subprocess, math, sys, tempfile, json, os
import numpy as np
from lagoon import sample

out, root, tif = map(Path, sys.argv[1:4])
out.mkdir(exist_ok=True, parents=True)
with tempfile.TemporaryDirectory() as td:
    dest = Path(td)/'dem.tif'
    s = 2 * math.pi * 6378137 / 4096
    a, b = (692-2048)*s, (2048-1587)*s
    subprocess.run(['gdalwarp','-q','-r','bilinear','-t_srs','EPSG:3857','-te',
                    *map(str,(a,b-s,a+s,b)),'-ts','256','256',tif,dest],check=True)
    dem = np.asarray(Image.open(dest)).astype('<f4')
    assert dem.max() == 2979 and dem.min() == 1422

def serve(route):
    p = route.request.url.split('/',3)[-1].split('?')[0]
    if not p:
        return route.fulfill(content_type='text/html', body='<style>body{margin:0}</style><script type="importmap">{"imports":{"three":"/three.js"}}</script>')
    if p == 'lagoon':
        return route.fulfill(body=sample(os.environ['BASEMAP_WHEEL']), content_type='application/octet-stream')
    if p == 'dem':
        return route.fulfill(body=dem.tobytes(), content_type='application/octet-stream')
    if p == 'three.js':
        file = Path('node_modules/three/build/three.module.min.js')
    elif p == 'render.js':
        file = Path(__file__).with_name(p)
    elif p.startswith('src/') and '..' not in p:
        file = root/p
    else:
        return route.fulfill(status=404)
    route.fulfill(path=file,content_type='application/javascript')

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--enable-unsafe-swiftshader','--use-angle=swiftshader','--enable-precise-memory-info'])
    print(browser.version)
    for name in sys.argv[4:] or ['sierra','cliff','cloud','tundra','water','river']:
        page = browser.new_page(viewport={'width':720,'height':405})
        page.route('**/*',serve)
        errs = []
        page.on('pageerror',lambda err: errs.append(str(err)))
        page.on('console',lambda msg: errs.append(msg.text) if msg.type=='error' else None)
        page.goto('http://localhost/')
        data = page.evaluate("async name => (await import('/render.js')).run(name)",name)
        page.screenshot(path=out/(name+'.png'))
        assert not errs,errs
        image=np.asarray(Image.open(out/(name+'.png'))).mean(axis=2)
        assert data['calls']>=2 and data['triangles']>=769
        # A parede ocupa todo o quadro e tem baixo contraste. A cor do fundo
        # sem terreno seria clara em todo o centro, mesmo com a vinheta.
        assert np.std(image)>4 and image[120:290,240:480].mean()<210, name
        print(name,data,flush=True)
        (out/(name+'.json')).write_text(json.dumps(data,indent=2))
        page.close()
    browser.close()
