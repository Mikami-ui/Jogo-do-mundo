"""Compare two output directories from game.py and render.py."""
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image

base, final = map(Path, sys.argv[1:3])
def data(folder, name):
    return json.loads((folder/(name+'.json')).read_text())

def image(folder, name):
    return np.asarray(Image.open(folder/(name+'.png')).convert('RGB'),dtype=float)

def bright(im):
    return (im.min(2)>200).sum()

def stripe(im):
    return im.mean((1,2)).std()

for name in ['game','sierra','cliff','cloud','roof','snow','tundra','lagoon','water','river']:
    a,b = data(base,name),data(final,name)
    before,after = image(base,name),image(final,name)
    assert before.shape==after.shape==(405,720,3)
    assert (a['lat'],a['lon']) == (b['lat'],b['lon'])
    if name=='game':
        for key in ['x','z','alt','pitch','yaw','quality','ground']:
            assert a[key]==b[key],key
        for run in (a,b):
            assert not run['errors'] and not run['failed'] and not run['pending'] and run['ok']>0
        assert a['tris']==b['tris']
    elif name!='tundra':
        assert a['triangles']==b['triangles']
    if name=='sierra':
        assert a['peak']<b['peak']==2979
    if name=='cliff':
        assert stripe(after)<0.6*stripe(before)
    if name=='cloud':
        assert bright(before)>10000 and bright(after)<0.1*bright(before)
    if name in ['roof','snow']:
        assert bright(before)>100 and bright(after)>0.9*bright(before)
    if name=='tundra':
        assert a['trees']>0 and b['trees']==0
    if name=='river':
        assert a['hw']==5 and b['hw']==17
    if name in ['lagoon','water']:
        # Bordas abruptas produzem grandes saltos entre pixels vizinhos.
        def edge(im):
            return np.percentile(np.abs(np.diff(im,axis=1)).mean(2),99.9)
        assert edge(after)<edge(before)*0.7
        print('edge',round(edge(before),2),round(edge(after),2))
    if name=='water':
        river=after[120:280,360:480].mean((0,1))
        sea=after[120:280,630:680].mean((0,1))
        assert river[0]>river[1]>river[2] and sea[0]<sea[1]<sea[2]
    print(name,'MAE',round(np.abs(before-after).mean(),3),'bright',bright(before),bright(after),
          'row SD',round(stripe(before),2),round(stripe(after),2))

# Opcionalmente inclua pares adicionais de execuções do jogo completo.
if len(sys.argv) > 3:
    from statistics import median
    folders = list(map(Path, sys.argv[1:]))
    assert len(folders) % 2 == 0, 'Forneça pares de pastas antes/depois'
    ref = data(base, 'game')
    for version, paths in [('antes', folders[::2]), ('depois', folders[1::2])]:
        runs = [data(path, 'game') for path in paths]
        for run in runs:
            assert not run['errors'] and not run['failed'] and not run['pending'] and run['ok'] > 0
            for key in ('lat', 'lon', 'x', 'z', 'alt', 'pitch', 'yaw', 'quality', 'ground', 'tiles', 'calls', 'tris'):
                assert ref[key] == run[key], (version, key)
            assert len(run['renderMs']) == 12
        for label, values in [
            ('render ms', [median(r['renderMs']) for r in runs]),
            ('heap MiB', [r['heap']/2**20 for r in runs]),
            ('carga s', [r['localLoadSeconds'] for r in runs]),
            ('texturas', [r['textures'] for r in runs]),
        ]:
            print(version, label, 'mediana', round(median(values), 2), 'amostras', [round(v, 2) for v in values])
