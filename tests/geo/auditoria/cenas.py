"""Cenas de controle do World. Uso: python tests/geo/auditoria/cenas.py checkout saída vias|agua"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,json
root,out=map(Path,sys.argv[1:3])
out.mkdir(parents=True,exist_ok=True)
def serve(route):
    p=route.request.url.split('/',3)[-1]
    if not p or p.startswith('?'):
        return route.fulfill(content_type='text/html',body='<style>body{margin:0}</style><script type="importmap">{"imports":{"three":"/three.js"}}</script>')
    if p=='three.js': f=Path('node_modules/three/build/three.module.min.js')
    elif p in ['cenas.js','sweep.mjs']: f=Path(__file__).with_name(p)
    else: f=root/p
    route.fulfill(path=f,content_type='application/javascript')
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
    page=browser.new_page(viewport={'width':720,'height':405})
    page.route('**/*',serve)
    errors=[]
    page.on('console',lambda m:errors.append(m.text[:500]) if m.type=='error' else None)
    page.on('pageerror',lambda m:errors.append(str(m)))
    wide='--amplas' in sys.argv
    page.goto('http://localhost/'+('?vias=amplas' if wide else ''))
    data={}
    groups={
        'grade':'grade',
        'encosta':'encosta',
        'mata':'mata clareira',
        'recarga':'recarga',
        'pontes':'entradaCurva entradaInclinada entradaCurta ponteCurva vaoInclinado vaoRestrito viaduto',
        'bordas':'limite dono justa retorno cotovelo',
        'parobe':'esquina fachada',
        'vias':'dupla fachada paralelas margem avenida curva viaduto ponte beco ladeira',
        'agua':'lago ilha rio canal poligono umida seca'
    }
    for name in groups[sys.argv[3]].split():
        data[name]=page.evaluate("async name=>(await import('/cenas.js')).run(name)",name)
        print(name,data[name],flush=True)
        page.screenshot(path=out/(name+'.png'))
        assert not errors,errors
    (out/(sys.argv[3]+'.json')).write_text(json.dumps(data,indent=2))
    if root.resolve()==Path.cwd():
        if sys.argv[3]=='recarga':
            trial=data['recarga']
            a,b=trial['totals'][:2]
            assert a>b>0 and trial['totals']==[a,b]*16
            assert trial['sets']==trial['groups']==0
        elif sys.argv[3]=='mata':
            trial=data['clareira']['refresh']
            assert trial['before']-1==trial['after']==trial['retained']
            assert (out/'mata.png').read_bytes()==(out/'clareira.png').read_bytes()
        elif sys.argv[3]=='encosta':
            assert data['encosta']['total']>0 and data['encosta']['cliffs']==0
        elif sys.argv[3]=='parobe':
            corner=data['esquina']['checks']
            assert 0<=corner['gap']<.07 and corner['step']<.004
            assert data['fachada']['checks']['offset']<.001
        elif sys.argv[3]=='vias':
            assert all(row['maxError']<.001 and not row['miss'] for row in data.values())
            assert abs(data['fachada']['range'][0]-5.7)<.01 and data['fachada']['range'][1]==(14.8 if wide else 9.5)
            assert data['paralelas']['range'][1]<=10.01
            assert data['margem']['range'][1]<=8.11
            assert data['beco']['range']==[3,3]
            assert data['viaduto']['clearance']>=4.7 and data['ponte']['water']
            bridge=data['ponte']['checks']
            assert bridge['below']['wet'] and not bridge['above']['wet']
        elif sys.argv[3]=='pontes':
            assert all(row['maxError']<.001 and not row['miss'] for row in data.values())
            measures={k:v['checks'] for k,v in data.items()}
            for key in ['entradaCurva','entradaInclinada','entradaCurta']:
                m=measures[key]
                assert m['gap']==0 and m['total']==5103 and m['step']<.001
                assert m['approach']==m['deck']==8.8
            assert measures['ponteCurva']['seam']<.001 and measures['ponteCurva']['rails']>=20
            for key in ['viaduto','vaoInclinado']:
                assert measures[key]['min']>=4.899 and measures[key]['n']==185
            assert abs(measures['vaoRestrito']['min']-3.4313)<.001
        elif sys.argv[3]=='bordas':
            assert data['limite']['owned']==0 and data['dono']['owned']==1
            assert data['limite']['center']==data['dono']['center']==[4.3,4.3]
            assert data['retorno']['center']==[8,8]
            assert data['justa']['walk']['inside']==0 and data['justa']['walk']['samples']>0
            assert data['cotovelo']['walk']['samples']>=20
            for row in data.values():
                assert row['maxError']<.001 and not row['miss']
                assert row['walk']['error']<.001 and not row['walk']['missing']
        elif sys.argv[3]=='agua':
            lake=data['lago']['checks']
            assert not lake['asphalt']['wet'] and lake['middle']['wet']
            assert not data['ilha']['checks']['island']['wet'] and data['ilha']['checks']['water']['wet']
            for key in ['rio','canal']:
                line=data[key]['checks']
                assert line['deep']['wet'] and abs(line['deep']['level']-1.3)<.001
                assert not line['shallow']['wet'] and not line['outside']['wet']
            canal=data['canal']['checks']
            assert canal['below']['wet'] and not canal['deck']['wet'] and canal['cut'] is None
            river=data['poligono']['checks']
            assert river['levelError']<.001 and river['faces']==6
            assert abs(data['lago']['wet']-8208)<.01 and data['ilha']['wet']==8040
            assert data['poligono']['jump']==data['rio']['jump']==0 and data['umida']['wet']>0 and data['seca']['wet']==0
    browser.close()
