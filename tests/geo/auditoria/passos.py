"""Rastreia uma linha do piso renderizado em deslocamento lateral constante."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import sys
root=Path(sys.argv[1])
def serve(route):
    name=route.request.url.split('/',3)[-1]
    if not name:
        return route.fulfill(content_type='text/html',body='<script type="importmap">{"imports":{"three":"/three.js"}}</script>')
    path=Path('node_modules/three/build/three.module.min.js') if name=='three.js' else root/name
    content=path.read_text()
    if name=='src/terrain.js':
        content+='\nexport { Node };'
    route.fulfill(content_type='application/javascript',body=content)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
    page=browser.new_page()
    page.route('**/*',serve)
    page.on('console',lambda m:print(m.text[:500]) if m.type=='error' else None)
    page.goto('http://localhost/')
    # Executar o trecho de tempo do jogo com um relógio de teste.
    app=(root/'src/app.js').read_text()
    if 'const clock = new THREE.Clock();' in app:
        timing="let previousFrame; return (stamp,start)=>{const dt=Math.min((start-(previousFrame??start))/1000,.1); previousFrame=start; return dt;};"
    else:
        loop=app[app.index('function loop(stamp)'):app.index('function tick(dt)')]
        timing="let previousFrame, seconds; const tick=dt=>seconds=dt, requestAnimationFrame=()=>{}; "+loop+"; return stamp=>{loop(stamp);return seconds;};"
    result=page.evaluate(Path(__file__).with_suffix('.js').read_text().replace('/*CLOCK*/',timing))
    for key,shifts in result.items():
        expected={'frente':2,'parado':0}.get(key,3)
        print(key,min(shifts),max(shifts),sum(k!=expected for k in shifts),'desvios em',len(shifts))
        if root.resolve()==Path.cwd():
            assert shifts==[expected]*40,shifts
    browser.close()
