import sys, json, time, numpy as np
from scipy import ndimage
from lib import *
from lidar_sp import pontos, grade
def janela(nome, la, lo, half, maxd=7, step=30):
    b = box_at(la, lo, half); LA, LO = grid(b, step)
    P = pontos(b[1], b[0], b[3], b[2], maxd=maxd)
    L, n = grade(LA, LO, P, step)
    L[n < 3] = np.nan
    mt = sample_mt(LA, LO); an, url = sample_an(LA, LO, b); c, tf = sample_wc(LA, LO, b); tc, loss = sample_hansen(LA, LO, b)
    np.savez_compressed(f'sp-{nome}.npz', L=L, n=n, mt=mt, an=an, c=c, tf=tf, tc=tc, loss=loss, LA=LA, LO=LO)
    return dict(nome=nome, pontos=len(P), celulas=int(np.isfinite(L).sum()), fonte=url.split('/')[-1])
if __name__ == '__main__':
    for a in sys.argv[1:]:
        n, la, lo, h, d = a.split(':'); t = time.time()
        r = janela(n, float(la), float(lo), float(h), int(d)); r['s'] = round(time.time() - t); print(json.dumps(r), flush=True)
