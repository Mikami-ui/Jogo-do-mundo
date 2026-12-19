"""python tests/geo/catalog.py [--live] — exercita o catálogo e a segunda abertura sem rede."""
from pathlib import Path
import sys
from urllib.parse import urlparse, parse_qs, quote
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[2]
live='--live' in sys.argv
network=[]
offline=False
def serve(route):
    u=urlparse(route.request.url)
    if u.hostname=='localhost':
        if u.path=='/placePhotos.js':
            return route.fulfill(path=root/'src/placePhotos.js',content_type='text/javascript')
        return route.fulfill(content_type='text/html',body="""<!doctype html>
          <meta charset="utf-8"><div id="credits"></div><div id="tab-lugares">
          <div id="menu-places"></div></div><style>#credits {display:none}
          #menu-places {display:grid;grid-template-columns:repeat(10,1fr)}
          button {height:38px} img {width:24px;height:16px}</style>
          <script type="module">
          import {articles,placePhotos} from './placePhotos.js';
          const places=Object.keys(articles).map(n=>({n,tag:''}));
          for(const p of places) document.querySelector('#menu-places').append(document.createElement('button'));
          placePhotos(places);
          </script>""")
    network.append(u.hostname)
    if offline: return route.abort()
    if live: return route.continue_()
    cors={'Access-Control-Allow-Origin':'*'}
    if u.hostname=='upload.wikimedia.org':
        # Forçar a reserva para o Everest.
        if 'Everest_North_Face' in u.path: return route.fulfill(status=404,headers=cors)
        return route.fulfill(path=root/'assets/icon-180.png',headers=cors)
    if u.path.startswith('/api/'):
        return route.fulfill(headers=cors,status=404)
    q=parse_qs(u.query)
    if u.hostname=='commons.wikimedia.org':
        return route.fulfill(headers=cors,json={'query':{'pages':[]}})
    assert u.hostname=='en.wikipedia.org'
    pages=[]
    for title in q['titles'][0].split('|'):
        src='https://upload.wikimedia.org/wikipedia/commons/'+quote(title)+'.jpg'
        if 'generator' in q:
            pages.append(dict(title='File:'+title+'.jpg',imageinfo=[dict(thumburl=src,width=600,height=400)]))
        elif title!='Mount Everest':
            pages.append(dict(title=title,pageimage=title+'.jpg',thumbnail=dict(
                width=300 if title=='Big Ben' else 600,height=400,source=src)))
    return route.fulfill(headers=cors,json={'query':{'pages':pages}})

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    p=b.new_page(viewport={'width':1400,'height':900})
    p.route('**/*',serve)
    for offline in (False,True):
        network.clear()
        p.goto('http://localhost/')
        try:
            p.wait_for_function("document.querySelectorAll('img.ready').length===150",timeout=240000 if live else 25000)
        finally:
            print('Sem rede' if offline else 'Real' if live else 'Simulado',p.locator('img.ready').count(),flush=True)
        assert p.evaluate("Array.from(document.images).every(i=>i.naturalWidth>0)")
        assert p.locator('#credits a').count()==150
        assert p.evaluate("new Set(Array.from(document.links,a=>a.href)).size===150")
        if offline: assert not network
        else: p.wait_for_function("async()=> (await (await caches.open('atlas-places-v1')).keys()).length===150")
    b.close()
