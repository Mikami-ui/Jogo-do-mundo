"""Ensaio negativo isolado. Nenhuma requisição ou classificação no jogo.
Uso: python tests/geo/auditoria/agua_experimental.py /tmp/testeo /tmp/ensaio
"""
import json,sys,time,urllib.request
from pathlib import Path
import numpy as np
from PIL import Image
sha='16dfd957402e0d11de5689fd351322054f955d5a'
base=f'https://raw.githubusercontent.com/sentinel-hub/eo-learn/{sha}/example_data/TestEOPatch/'
cache,out=map(Path,sys.argv[1:3])
for p in (cache,out):p.mkdir(exist_ok=True,parents=True)
def load(name):
    p=cache/Path(name).name
    if not p.exists():urllib.request.urlretrieve(base+name,p)
    return np.load(p,allow_pickle=False) if p.suffix=='.npy' else json.loads(p.read_text())

def classify(a,valid):
    green,red,nir,swir=[a[...,i] for i in (2,3,7,11)]
    # MNDWI > 0,20, NDVI < 0,15 e NIR < 0,16. Não classificar sombra por brilho.
    return valid & (green-swir>.2*(green+swir)) & (nir-red<.15*(nir+red)) & (nir<.16)

a=load('data/BANDS-S2-L1C.npy')
m=load('mask/IS_VALID.npy')[...,0].astype(bool)
land=load('mask_timeless/LULC.npy')[...,0]
dates=load('timestamps.json')
i=11
assert dates[i]=='2016-01-07T10:12:43'
t=time.perf_counter()
for _ in range(100):result=classify(a[i],m[i])
ms=(time.perf_counter()-t)*10
all_dates=classify(a,m)
persistent=(m.sum(0)>=10)&(all_dates.sum(0)>.6*m.sum(0))
print(dict(date=dates[i],pixels=land.size,water=int((land==5).sum()),candidates=int(result.sum()),
           forest=int((result&(land==2)).sum()),persistent=int(persistent.sum()),ms=ms,bytes=a[i].nbytes))
for name,pixels in [('rgb',np.clip(a[i,...,1:4][...,::-1]*850,0,255)),
                    ('indice',result[...,None]*np.array([5,178,243])),
                    ('persistencia',persistent[...,None]*np.array([5,178,243]))]:
    Image.fromarray(pixels.astype(np.uint8)).save(out/(name+'.png'))
