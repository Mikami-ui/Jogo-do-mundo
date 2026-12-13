"""Perfis leste-oeste, centros fixos e passos de 20 m na esfera. Não muda o jogo."""
import math, io, json, sys, urllib.request, statistics
from pathlib import Path
from PIL import Image
from functools import lru_cache

points={'Serra do Mar':(-23.892,-46.485),'Pão de Açúcar':(-22.9486,-43.1566),
'Corcovado':(-22.9519,-43.2105),'Serra Gaúcha':(-29.146,-50.083),
'Chapada Diamantina':(-12.456,-41.472),'Pantanal':(-19.58,-57.01)}
out=Path(sys.argv[1]); out.mkdir(exist_ok=True,parents=True)
def request(url,**headers):
    return urllib.request.urlopen(urllib.request.Request(url,headers={'Origin':'https://mikami-ui.github.io',**headers}),timeout=12)
@lru_cache(32)
def tile(src,x,y):
    key=f'{src}-{x}-{y}'
    file=out/key
    url=(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/13/{x}/{y}.png' if src=='AWS' else
         f'https://tiles.mapterhorn.com/12/{x}/{y}.webp')
    n=256 if src=='AWS' else 512
    if not file.exists():
        with request(url) as r:
            data=r.read()
            if r.headers.get('Access-Control-Allow-Origin') not in ('*','https://mikami-ui.github.io'): raise ValueError('CORS ausente')
        im=Image.open(io.BytesIO(data))
        if im.size!=(n,n): raise ValueError('tamanho')
        im.load()
        file.write_bytes(data)
    return Image.open(file).convert('RGB')
def height(src,x,y):
    n=256 if src=='AWS' else 512
    i,j=math.floor(x),math.floor(y)
    def h(a,b):
        r,g,b=tile(src,a//n,b//n).getpixel((a%n,b%n))
        return r*256+g+b/256-32768
    return sum(h(a,b)*(1-abs(x-a))*(1-abs(y-b)) for a in (i,i+1) for b in (j,j+1))
report={}
for name,(lat,lon) in points.items():
    phi=math.radians(lat)
    px=2*math.pi*6371000*math.cos(phi)/2**21
    x=(lon+180)/360*2**21-.5
    y=(1-math.asinh(math.tan(phi))/math.pi)*2**20-.5
    row=report[name]={'lat':lat,'lon':lon,'m_px':round(px,2),'raio_m':1500}
    for src in ['AWS','Mapterhorn']:
        try:
            z=[height(src,x+d/px,y) for d in range(-1500,1501,20)]
            slopes=[math.degrees(math.atan((a-b)/20)) for a,b in zip(z,z[1:])]
            row[src]=dict(min=min(z),max=max(z),declive_max=max(map(abs,slopes)),perfil=z,desvio=statistics.pstdev(z))
        except Exception as e:row[src]=str(e)
    if all(isinstance(row[k],dict) for k in ('AWS','Mapterhorn')):
        lo=min(row[k]['min'] for k in ('AWS','Mapterhorn')); hi=max(row[k]['max'] for k in ('AWS','Mapterhorn'))
        svg='<svg xmlns="http://www.w3.org/2000/svg" width="860" height="270"><rect width="860" height="270" fill="white"/>'
        for k,col in [('AWS','#086'),('Mapterhorn','#b42')]:
            line=' '.join(f'{65+i*5},{225-180*(a-lo)/max(hi-lo,1)}' for i,a in enumerate(row[k]['perfil']))
            svg+=f'<polyline fill="none" stroke="{col}" stroke-width="2" points="{line}"/>'
        (out/(name+'.svg')).write_text(svg+f'<text x="65" y="22">{name} · AWS verde / Mapterhorn vermelho · {lo:.1f} a {hi:.1f} m</text><text x="65" y="255">Oeste −1500 m</text><text x="690" y="255">Leste +1500 m</text></svg>')
    print(name,px,str(row['AWS'])[:58],str(row['Mapterhorn'])[:58],flush=True)
for k in ('AWS','Mapterhorn'):
    sizes=[f.stat().st_size for f in out.glob(k+'-*')]
    if sizes:report[k+'_bytes']=statistics.mean(sizes)
cog='Copernicus_DSM_COG_10_S23_00_W044_00_DEM'
try:
    with request(f'https://copernicus-dem-30m.s3.amazonaws.com/{cog}/{cog}.tif',Range='bytes=0-16383') as r:
        report['range']=[r.status,r.headers.get('Content-Range'),len(r.read(16384)) if r.status==206 else 0]
except Exception as e: report['range']=str(e)
(out/'perfis.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
