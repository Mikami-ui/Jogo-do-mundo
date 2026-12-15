"""Produz limites para os filtros de voo. Natural Earth 1:50m, domínio público.
Passe o diretório que contém os dois GeoJSON de natural-earth-vector/geojson.
"""
import json
from pathlib import Path
import subprocess
import sys

for level, name in [('country','admin_0_countries'),('state','admin_1_states_provinces')]:
    src = Path(sys.argv[1])/f'ne_50m_{name}.geojson'
    raw = subprocess.check_output(['ogr2ogr','-f','GeoJSON','-simplify','0.025',
                                   '-lco','COORDINATE_PRECISION=3','/vsistdout/',src])
    regions = []
    for feature in json.loads(raw)['features']:
        p = {k.lower():v for k,v in feature['properties'].items()}
        g = feature['geometry']
        polys = g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']]
        rings = [ring for poly in polys for ring in poly if len(ring)>3]
        if not rings:
            continue
        xs,ys = zip(*(pt for ring in rings for pt in ring))
        regions.append(dict(name=p.get('name_pt') or p['name'],country=p['admin'],lvl=level,
                            bbox=[min(ys),max(ys),min(xs),max(xs)], rings=rings))
    out = Path('assets')/f'{level}.json'
    out.write_text(json.dumps(regions,ensure_ascii=False,separators=(',',':'))+'\n')
    print(level,len(regions),out.stat().st_size)
