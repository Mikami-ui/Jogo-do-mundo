"""Usa a câmera e navegador de orbit.py. Máscara sintética deliberada, sem dados de produção."""
from pathlib import Path
base=Path(__file__).resolve().parents[1]/'orbit.py'
s=base.read_text()
s=s.replace("    if 'terrarium/'",'''    if 'colormaps/' in p:
        return route.fulfill(headers=cors,content_type='application/xml',body='<ColorMaps><ColorMapEntry rgb="255,255,255" value="[0]"/><ColorMapEntry rgb="0,0,0" value="[1]"/></ColorMaps>')
    if 'wms.cgi' in p:
        assert 'TIME=2025-03-21' in url.query
        return route.fulfill(headers=cors,content_type='image/png',body=mask)
    if 'terrarium/' ''').replace("with sync_playwright()",'''im=Image.new('RGBA',(1440,720),'white')
im.paste('black',(520,290,680,440))
im.paste((0,0,0,0),(650,320,680,350))
buf=io.BytesIO()
im.save(buf,'PNG')
mask=buf.getvalue()
with sync_playwright()''')
s=s.replace("weather:'clear'","weather:'live'").replace("localhost/index.html","localhost/index.html?nuvens=modis")
s=s.replace(" for v in sys.argv[3:]:", """ page.wait_for_function('__jdm.globe.cloudMat.uniforms.uGridOn.value===2')
 assert page.evaluate("__jdm.globe.modis.count===1440*720-900 && __jdm.globe.modis.date==='2025-03-21'")
 for v in sys.argv[3:]:""")
exec(s)
