"""Navegação e voos no pacote compilado, com respostas isoladas no Playwright."""
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright
import sys

out = Path(sys.argv[1])
out.mkdir(exist_ok=True, parents=True)
samples = [('a00001', -23.55, -46.63), ('a00002', -19.92, -43.94),
           ('a00003', -30.04, -51.22), ('a00004', 51.51, -.12)]
errors = []
calls = []

def serve(route):
    url = urlparse(route.request.url)
    path = Path(url.path.lstrip('/'))
    cors = {'Access-Control-Allow-Origin': '*'}
    if url.hostname == 'localhost' and '..' not in path.parts and path.is_file():
        return route.fulfill(path=path)
    if url.hostname == 'cdn.jsdelivr.net' and path.name == 'three.module.min.js':
        return route.fulfill(path=Path('node_modules/three/build/three.module.min.js'),
                             headers=cors, content_type='application/javascript')
    if url.hostname == 'opensky-network.org':
        q = parse_qs(url.query)
        calls.append('area' if 'lamin' in q else 'world')
        def inside(lat, lon):
            return 'lamin' not in q or (float(q['lamin'][0]) <= lat <= float(q['lamax'][0])
                                       and float(q['lomin'][0]) <= lon <= float(q['lomax'][0]))
        return route.fulfill(headers=cors, json={'states': [
            [hexid,'TEST'+hexid[-1],'',None,None,lon,lat,9000,False,0,45,0]
            for hexid,lat,lon in samples if inside(lat,lon)]})
    if url.hostname in ['opendata.adsb.fi','api.adsb.lol']:
        return route.fulfill(headers=cors, json={'ac':[]})
    return route.fulfill(status=204, headers=cors)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium',
        args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
    page = browser.new_page(viewport={'width':896,'height':405},has_touch=True)
    page.route('**/*',serve)
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('console',lambda msg:errors.append(msg.text[:500]) if msg.type=='error' else None)
    page.add_init_script("""localStorage.setItem('jdm-settings',JSON.stringify({
        quality:'baixa', weather:'clear', planes:true, full:false}));""")
    page.goto('http://localhost/index.html',wait_until='domcontentloaded')
    page.wait_for_function('!!window.__jdm',timeout=60000)
    # Simular com o mapa aberto acima de 80 km. Não há dependência de mosaicos de terreno.
    page.evaluate("""()=>{const a=__jdm; a.go({lat:-23.55,lon:-46.63,n:'SP',alt:400000,spd:0});
        a.openTab('mapa')}""")
    page.wait_for_function('!!__jdm.wmap.m?.radius')
    def scope(key):
        page.evaluate("k=>document.querySelector('#wmap-scope [data-v='+k+']').click()",key)

    def expect(name, ids):
        page.wait_for_function("""([name,ids])=>{const p=__jdm.planes;
          return (p.region?.name||'')===name && p.list.filter(x=>x.s).map(x=>x.hex).sort().join()==ids}""",
          arg=[name,','.join('a0000'+i for i in ids)],timeout=30000)
        print(name or 'Mundo',ids,flush=True)

    scope('state')
    expect('São Paulo','1')
    # Tocar em Belo Horizonte sem teletransportar o jogador.
    x,y=page.evaluate("""()=>{ const m=__jdm.wmap, c=m.c, r=c.getBoundingClientRect();
        const [x,y]=m.m.toXY(-19.92,-43.94);
        if(x<0||x>r.width||y<0||y>r.height) throw Error('ponto fora do mapa');
        return [r.left+x,r.top+y] }""")
    page.touchscreen.tap(x,y)
    expect('Minas Gerais','2')
    scope('country')
    expect('Brasil','123')
    scope('world')
    expect('','1234')
    scope('state')
    expect('Minas Gerais','2')
    scope('world')
    expect('','1234')
    assert calls.count('world')==1, calls
    # Deslizar e abrir dois dedos sem marcar um destino acidental.
    box = page.locator('#wmap').bounding_box()
    x,y = box['x'] + box['width']/2, box['y'] + box['height']/2
    start = page.evaluate('[__jdm.wmap.lon,__jdm.wmap.zoom,__jdm.wmap.pin]')
    cdp = page.context.new_cdp_session(page)
    def touch(action, xs):
        cdp.send('Input.dispatchTouchEvent', {'type':action, 'touchPoints':[
            {'x':x+offset,'y':y,'id':i} for i,offset in enumerate(xs)]})
    touch('touchStart',[0])
    touch('touchMove',[55])
    touch('touchEnd',[])
    touch('touchStart',[-25,25])
    touch('touchMove',[-55,55])
    touch('touchEnd',[])
    after = page.evaluate('[__jdm.wmap.lon,__jdm.wmap.zoom,__jdm.wmap.pin]')
    assert abs(after[0]-start[0])>5 and after[1]>start[1]+.5 and after[2]==start[2],(start,after)
    print('Gestos',start,after,flush=True)
    page.evaluate("()=>document.querySelector('#wmap-n').click()")
    page.wait_for_function('__jdm.wmap.lat===90 && __jdm.wmap.pin[0]===90')
    for width,height in [(896,405),(390,844),(667,320)]:
        page.set_viewport_size({'width':width,'height':height})
        page.wait_for_timeout(800)
        dims=page.evaluate("""()=>{const box=id=>document.getElementById(id).getBoundingClientRect();
            return [box('wmap').height,box('wmap-go').bottom,box('wmap-dest').bottom,box('menu-close').right]}""")
        print(width,height,dims,flush=True)
        assert dims[0]>height*.50 and max(dims[1:3])<=height and dims[3]<=width
        page.screenshot(path=out/f'pole-map-{width}.png',timeout=60000)
    page.evaluate("()=>document.querySelector('#wmap-go').click()")
    page.wait_for_function('__jdm.frame.lat0===90 && !__jdm.arriving()')
    page.evaluate("()=>__jdm.openTab('mapa')")
    page.wait_for_timeout(700)
    page.evaluate("()=>{document.querySelector('#wmap-s').click();document.querySelector('#wmap-go').click()}")
    page.wait_for_function('__jdm.frame.lat0===-90 && !__jdm.arriving() && __jdm.player.ground===2835')
    assert not errors and not page.locator('#jdm-err').count(), errors
    print('OK',calls,flush=True)
    browser.close()
