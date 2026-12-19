"""Verifica os arquivos de /teste-relevo/ com rede controlada. Uso: preview.py pasta-do-site saída"""
from pathlib import Path
import sys
from urllib.parse import urlparse,parse_qs
from datetime import datetime,timezone
from playwright.sync_api import sync_playwright

root,out=map(Path,sys.argv[1:3])
wide='--amplas' in sys.argv
out.mkdir(exist_ok=True,parents=True)
now=datetime(2025,3,21,13,0,tzinfo=timezone.utc)
photos=[]; errors=[]; calls=[]; coverage=[]

def serve(route):
    url=urlparse(route.request.url)
    cors={'Access-Control-Allow-Origin':'*'}
    if url.hostname=='localhost':
        path=url.path.removeprefix('/Jogo-do-mundo/teste-relevo/') or 'index.html'
        assert '..' not in path and (root/path).is_file(),path
        return route.fulfill(path=root/path)
    if url.hostname=='en.wikipedia.org' and url.path.startswith('/api/'):
        return route.fulfill(headers=cors,json={'type':'disambiguation'})
    if url.hostname=='en.wikipedia.org':
        titles=parse_qs(url.query)['titles'][0].split('|')
        photos.extend(titles)
        # Resposta sintética para validar a associação e a reserva sem depender da rede.
        pages=[dict(title=t,pageimage='teste.jpg',thumbnail=dict(width=320,height=200,
            source='https://upload.wikimedia.org/wikipedia/commons/teste.jpg'))
            for t in titles if t!='Mount Everest']
        return route.fulfill(headers=cors,json={'query':{'pages':pages}})
    if url.hostname=='commons.wikimedia.org':
        return route.fulfill(headers=cors,json={'query':{'pages':[
            dict(title='File:Scenic panorama.jpg',imageinfo=[dict(width=2400,height=1300,
                 thumburl='https://upload.wikimedia.org/wikipedia/commons/panorama.jpg')])]}})
    if url.hostname=='upload.wikimedia.org':
        if 'Everest_North_Face' in url.path:
            # Arquivo inválido. O Everest deve tentar a consulta e uma foto alternativa.
            return route.fulfill(content_type='image/jpeg',body=b'broken')
        return route.fulfill(headers=cors,path=root/'assets/icon-180.png')
    if url.hostname=='api.open-meteo.com':
        q=parse_qs(url.query)
        if q.get('current')==['cloud_cover']:
            calls.append('grid')
            stamp=int(now.timestamp())
            upper={}
            if wide:
                # Testar a integração automática, sem forçar uniformes do shader.
                assert q.get('forecast_hours')==['1']
                upper={'hourly':{'time':[stamp],'wind_speed_500hPa':[20],'wind_direction_500hPa':[270],
                                 'cloud_cover_mid':[70]},'hourly_units':{'wind_speed_500hPa':'m/s'}}
            return route.fulfill(headers=cors,json=[
              {'current':{'time':stamp,'cloud_cover':100 if float(lon)<-10 else 0},**upper}
              for lon in q['longitude'][0].split(',')])
    if url.hostname in ('opendata.adsb.fi','api.adsb.lol'):
        coverage.append(url.path)
        return route.fulfill(headers=cors,json={'aircraft':[]})
    if url.hostname=='opensky-network.org':
        return route.fulfill(headers=cors,json={'states':[]})
    return route.fulfill(headers=cors,status=204)

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium',
        args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
    p=b.new_page(viewport={'width':844,'height':390},is_mobile=True,has_touch=True)
    p.set_default_timeout(90000)
    p.route('**/*',serve)
    p.on('pageerror',lambda e:errors.append(str(e)[:250]))
    p.on('console',lambda msg:errors.append(msg.text[:500]) if msg.type=='error' else None)
    p.clock.set_fixed_time(now)
    # Limitar a disputa de CPU entre o navegador e o WebGL por software.
    p.add_init_script("""const raf=window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame=cb=>setTimeout(()=>raf(cb),180);
      localStorage.setItem('jdm-settings','{"weather":"snow"}');
      localStorage.setItem('atlas-relevo-jdm-settings','{"quality":"baixa","full":false,"weather":"live"}');""")
    if '--hud' in sys.argv:
        # Em SwiftShader, suspender o loop 3D apenas durante a edição do layout.
        p.add_init_script("""window.renderQueue=[];
          const request=window.requestAnimationFrame.bind(window);
          window.requestAnimationFrame=cb=>window.renderQueue ? window.renderQueue.push(cb) : request(cb);
          window.resumeGame=()=>{const queue=window.renderQueue;window.renderQueue=null;queue.forEach(request)};""")
    p.goto('http://localhost/Jogo-do-mundo/teste-relevo/'+('?vias=amplas' if wide else ''),wait_until='domcontentloaded')
    p.wait_for_function('!!window.__jdm || document.body.innerText.includes("Não foi possível carregar o jogo")')
    print('Abertura',p.evaluate("document.body.innerText.slice(0,120)"),errors,flush=True)
    p.wait_for_function('__jdm.avatar.ready && __jdm.globe.mat.uniforms.uHasDay.value===1')
    assert p.evaluate('__jdm.S.weather')=='live'
    assert not calls
    p.wait_for_timeout(1300)
    p.screenshot(path=out/'inicio.png')
    if '--hud' in sys.argv:
        p.evaluate("__jdm.openTab('controles')")
        p.tap('#edit-hud')
        control = p.locator('[data-control=t-boost]')
        r = control.bounding_box()
        p.mouse.move(r['x']+r['width']/2,r['y']+r['height']/2)
        p.mouse.down()
        p.mouse.move(196,260,steps=4)
        p.mouse.up()
        p.locator('#hud-size').fill('130')
        p.screenshot(path=out/'editor.png')
        moved = control.bounding_box()
        assert abs(moved['width']/r['width']-1.3)<.02 and abs(moved['x']+moved['width']/2-196)<2,moved
        p.tap('#hud-save')
        assert p.evaluate("JSON.parse(localStorage.getItem('atlas-relevo-atlas-hud-v1')).horizontal['t-boost'].scale")==1.3
        p.tap('#edit-hud')
        p.tap('#hud-reset')
        p.tap('#hud-cancel')
        p.tap('#edit-hud')
        assert control.bounding_box()==moved
        p.set_viewport_size({'width':390,'height':844})
        p.wait_for_timeout(900)
        assert control.bounding_box()['x']>240
        p.set_viewport_size({'width':844,'height':390})
        p.wait_for_timeout(900)
        p.tap('#hud-reset')
        p.tap('#hud-save')
        print('Editor OK',errors,flush=True)
        p.evaluate('resumeGame()')
        p.evaluate("__jdm.go(__jdm.PLACES.find(x=>x.n==='Órbita da Terra'))")
        p.wait_for_timeout(4000)
        p.screenshot(path=out/'hud.png')
        level=p.evaluate('__jdm.player.boost')
        p.tap('#t-level')
        assert level!=p.evaluate('__jdm.player.boost')
        assert not errors,errors
        print('HUD OK')
        b.close()
        sys.exit()
    if '--menu' in sys.argv:
        def click(selector):
            p.locator(selector).tap()
            p.wait_for_timeout(420)
        def capture(name):
            print(name,errors,flush=True)
            p.screenshot(path=out/(name+'.png'))
            assert not errors
        click('#earth-next')
        assert p.locator('#st-north').is_visible()
        click('#earth-prev')
        click('#st-places')
        capture('lugares')
        assert p.locator('#menu-places button').count()==p.evaluate('__jdm.PLACES.length')==150
        p.wait_for_selector('#menu-places img[src*="wikimedia"]')
        assert p.locator('#menu-places .place small').first.bounding_box()['width']>100
        assert p.locator('#menu-places .place-photo').count()==150
        assert p.locator('#credits a').count()>0
        p.wait_for_selector('#menu-places img.ready[src$="panorama.jpg"]')
        assert 'Mount Everest' in photos and len(photos)<25
        assert 'Enseada_de_Botafogo' in p.locator('#menu-places .place').filter(has_text='Rio de Janeiro').first.locator('img').get_attribute('src')
        click('#toggle-favs')
        assert p.locator('#fav-add').is_visible()
        click('#toggle-favs')
        click('#tab-lugares .pchips [data-reg=br]')
        assert p.locator('#menu-places .place:visible').count()==p.evaluate("__jdm.PLACES.filter(x=>x.reg==='br').length")
        click('#tab-lugares .pchips [data-reg=""]')
        for section in ['voos','desafios','personagem','ajustes','controles']:
            click('.tabs [data-tab='+section+']')
            capture(section)
            for page in p.locator('#tab-'+section+' .subnav button').all():
                page.tap()
                assert page.get_attribute('aria-pressed')=='true'
            if section=='personagem':
                def portrait():
                    return p.locator('#portrait').evaluate('c=>c.toDataURL()')
                click('#hero-name')
                assert p.locator('#models button:visible').count()==3
                click('#models [data-k=m]')
                assert not p.locator('#models').is_visible()
                before=portrait()
                click('#sw-suit button:nth-child(2)')
                p.wait_for_function('s=>document.querySelector("#portrait").toDataURL()!==s',arg=before)
                capture('vermelho')
                before=portrait()
                old=p.locator('#hero-name').inner_text()
                click('#hero-next')
                assert p.locator('#hero-name').inner_text()!=old
                p.wait_for_function("__jdm.avatar.C.kind==='f'")
                p.wait_for_function('s=>document.querySelector("#portrait").toDataURL()!==s',arg=before)
                before=portrait()
                capture('feminino')
                click('#hero-next')
                p.wait_for_function("__jdm.avatar.C.kind==='r'")
                p.wait_for_function('s=>document.querySelector("#portrait").toDataURL()!==s',arg=before)
                before=portrait()
                assert p.evaluate('__jdm.S.suit')=='#d9dde3'
                capture('robo')
                click('#hero-next')
                assert p.locator('#hero-name').inner_text()==old
                assert p.evaluate('__jdm.S.suit')=='#b3202a'
        click('#menu-close')
        click('#st-opts')
        click('#tab-ajustes .subnav button:first-child')
        click('[data-page=Mundo] .row:nth-child(2) .setting')
        click('#set-ts [data-v="60"]')
        assert float(p.evaluate('__jdm.S.ts'))==60
        p.set_viewport_size({'width':390,'height':844})
        p.wait_for_timeout(600)
        capture('vertical')
        click('#menu-close')
        click('#st-hero')
        assert p.locator('#tab-personagem').is_visible()
        click('#menu-close')
        click('#st-places')
        p.locator('#menu-places .place').filter(has_text="Rio de Janeiro").first.tap()
        p.wait_for_function('!document.querySelector("#hud").classList.contains("hidden")')
        assert not errors,errors
        p.wait_for_timeout(1200)
        click('#btn-menu')
        click('.tabs [data-tab=personagem]')
        click('#hero-prev')
        p.wait_for_function("__jdm.avatar.C.kind==='r'")
        capture('jogando')
        assert p.locator('#portrait').is_visible()
        print('Menu OK')
        b.close()
        sys.exit()
    def tap(selector):
        box=p.locator(selector).bounding_box()
        p.touchscreen.tap(box['x']+box['width']/2,box['y']+box['height']/2)
    tap('#st-globe')
    print('Globo aberto',p.evaluate("document.querySelector('#menu').className"),errors,flush=True)
    p.wait_for_function("!!__jdm.wmap.image && __jdm.globe.cloudMat.uniforms.uGridOn.value===1")
    assert p.evaluate('__jdm.world.wideRoads')==wide
    assert p.evaluate('__jdm.globe.cloudMat.uniforms.uWindOn.value')==int(wide)
    assert p.evaluate('__jdm.globe.weather.windCount')==(266 if wide else 0)
    assert len(calls)==4 and p.evaluate('__jdm.globe.weather.count')==266
    print('Tela inicial, WebGL e Open-Meteo simulado',p.evaluate('__jdm.globe.weather.label'),flush=True)
    p.wait_for_timeout(800)
    p.screenshot(path=out/'globo.png')
    tap('#wmap-n')
    for w,h in [(844,390),(390,844),(667,320)]:
        p.set_viewport_size({'width':w,'height':h})
        p.wait_for_timeout(850)
        p.screenshot(path=out/f'norte-{w}.png')
        size=p.locator('#wmap').bounding_box()
        assert size['height']>h*(.89 if w>h else .58),size
        for id in ('wmap-go','wmap-dest','wmap-expand','menu-close','wmap-me','wmap-s','wmap-n'):
            assert p.evaluate("""id=>{const el=document.getElementById(id),b=el.getBoundingClientRect();
              return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))}""",id),id
        print(w,h,'globo ampliado',size['width'],size['height'],flush=True)
    box=p.locator('#wmap').bounding_box()
    x=box['x']+box['width']/2; y=box['y']+box['height']/2
    cdp=p.context.new_cdp_session(p)
    for action,dy in [('touchStart',0),('touchMove',70),('touchEnd',None)]:
        cdp.send('Input.dispatchTouchEvent',{'type':action,'touchPoints':[] if dy is None else [{'x':x,'y':y+dy,'id':0}]})
    p.wait_for_timeout(750)
    print('Após gesto',p.evaluate('[__jdm.wmap.lat,__jdm.wmap.lon,__jdm.wmap.inverted]'), flush=True)
    assert p.evaluate('__jdm.wmap.inverted && __jdm.wmap.lat<89 && Math.abs(__jdm.wmap.lon)>179.9')
    tap('#wmap-expand')
    p.wait_for_function("!document.querySelector('#menu').classList.contains('map-expanded')")
    p.wait_for_timeout(650)
    p.screenshot(path=out/"aba-mapa.png")
    # O raio inicial é 48% da menor dimensão do canvas, com as abas abertas.
    for w,h in [(667,320),(844,390),(390,844)]:
        p.set_viewport_size({'width':w,'height':h})
        p.wait_for_timeout(650)
        size=p.locator('#wmap').bounding_box()
        diameter=.96*min(size['width'],size['height'])
        print('Diâmetro na aba',w,h,diameter,flush=True)
        assert diameter>=.94*min(w,h)
        for id in ('wmap-go','wmap-dest','wmap-expand','menu-close','wmap-me','wmap-s','wmap-n','wmap-in','wmap-out'):
            assert p.evaluate("""id=>{const el=document.getElementById(id),b=el.getBoundingClientRect();
              return b.bottom<=innerHeight && el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))}""",id),(id,w,h)
    p.set_viewport_size({'width':667,'height':320})
    assert p.locator(".tabs [data-tab=mapa]").is_visible() and p.locator("#tab-mapa h2").is_visible()
    p.locator('#wmap-scope [data-v=world]').tap()
    p.evaluate("()=>{const m=__jdm.wmap;m.center(41,-100,3);m.onFocus(41,-100)}")
    p.wait_for_function("__jdm.planes.src.A.center?.lon===-100 && __jdm.planes.partial")
    assert any(('/41/lon/-100/dist/237' in v or '/41/-100/237' in v) for v in coverage),coverage
    assert p.evaluate("localStorage.getItem('jdm-settings')")=='{"weather":"snow"}'
    print('Giro pelo polo, voos no Nebraska e ajustes isolados',flush=True)
    p.set_viewport_size({'width':844,'height':390})
    tap('#menu-close')
    p.evaluate("""()=>{const a=__jdm;a.go({n:'Atlântico',lat:-22.735,lon:-8.879,alt:6706638,spd:0});a.rig.pitch=-1.45;}""")
    p.wait_for_timeout(2500)
    p.screenshot(path=out/'nuvens-simuladas.png')
    p.evaluate("()=>{__jdm.S.weather='clear';__jdm.applyWeather()}")
    p.wait_for_function('__jdm.globe.cloudMat.uniforms.uGridOn.value===0')
    p.evaluate("""()=>__jdm.goPlace(__jdm.PLACES.find(v=>v.n==='Volta pelos polos'))""")
    p.wait_for_function('__jdm.frame.lon0>130 && __jdm.frame.lat0<89.99',timeout=150000)
    assert p.evaluate('Math.cos(__jdm.rig.yaw)<-.99 && __jdm.player.vz>119900')
    print('Voo contínuo cruzou 90° N',p.evaluate('[__jdm.frame.lat0,__jdm.frame.lon0]'),flush=True)
    assert not errors and not p.locator('#jdm-err').count(),errors
    b.close()
