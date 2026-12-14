"""Amostragem de acesso. Falha do catálogo não equivale a uma visita à cidade."""
from urllib.request import urlopen
from pathlib import Path
import sys,json,math
vias={'Botafogo':(-22.958,-43.178),'Santa Teresa':(-22.92,-43.187),'Marginal Pinheiros':(-23.613,-46.699),
'Ponte Guaíba':(-29.998,-51.226),'Gramado':(-29.38,-50.873),'São Francisco':(37.802,-122.419),
'Rio do Rastro':(-28.394,-49.55),'BR-116':(-25.08,-48.62),'Porto de Santos':(-23.96,-46.305),
'I-5 Los Angeles':(34.05,-118.216),'Centro de Lisboa':(38.711,-9.129)}
agua={'Guanabara':(-22.87,-43.15),'Copacabana':(-22.974,-43.185),'Ipanema':(-22.987,-43.207),
'Niterói':(-22.905,-43.13),'Enseada de Botafogo':(-22.948,-43.18),'Lagoa dos Patos':(-30.75,-51.5),
'Guaíba':(-30.054,-51.241),'Aeroporto':(-29.991,-51.151),'Grama':(-29.992,-51.157),
'Tramandaí e Imbé':(-29.977,-50.125),'Manaus':(-3.135,-59.906),'Foz do Iguaçu':(-25.59,-54.59),
'Veneza':(45.437,12.335),'Titicaca':(-15.83,-69.97),'Geiranger':(62.105,7.18),'Praia de Aruba':(12.55,-70.057)}
mode=sys.argv[1]
points=globals()[mode]
cache=Path(sys.argv[2]);cache.mkdir(exist_ok=True,parents=True)
def get(url,name):
    p=cache/name
    if p.exists(): return len(p.read_bytes())
    try:
        with urlopen(url,timeout=10) as r: data=r.read()
        p.write_bytes(data); return len(data)
    except OSError as e: return str(e)
meta=get('https://tiles.openfreemap.org/planet','planet.json')
results={'openfreemap':meta}
for key,(lat,lon) in points.items():
    x=int((lon+180)/360*8192); y=int((1-math.asinh(math.tan(math.radians(lat)))/math.pi)*4096)
    k=f'13/{x}/{y}.png'
    results[key]=dict(lat=lat,lon=lon,terrarium=k,result=get('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+k,k.replace('/','-')))
    if type(meta)==int:
        url=json.loads((cache/'planet.json').read_bytes())['tiles'][0]
        results[key]['mvt']=get(url.format(z=13,x=x,y=y),f'{x}-{y}.pbf')
(cache/(mode+'.json')).write_text(json.dumps(results,indent=2,ensure_ascii=False))
print(meta,results[list(points)[0]])
