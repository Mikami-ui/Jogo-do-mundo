# Degrau de copa na divisa mata × campo (o chão real é contínuo ali) e o que muda no campo aberto.
import sys, json, numpy as np
from scipy import ndimage
from lib import *
def analisa(nome, la, lo, half=4, step=30):
    b = box_at(la, lo, half); LA, LO = grid(b, step)
    mt = sample_mt(LA, LO); an, url = sample_an(LA, LO, b); c, tf = sample_wc(LA, LO, b)
    tc, loss = sample_hansen(LA, LO, b)
    # só o que não mudou desde 2000 (o radar do relevo atual é de 2011–2015; o WorldCover é de 2021)
    tree = (c == 10) & (tf >= 0.99) & (tc >= 90) & (loss == 0)
    opn = np.isin(c, (30, 40, 60)) & (tf == 0) & (tc <= 10) & (loss == 0)
    dT = ndimage.distance_transform_edt(~tree) * step; dO = ndimage.distance_transform_edt(~opn) * step
    bandT = tree & (dO >= 60) & (dO <= 240); bandO = opn & (dT >= 60) & (dT <= 240)
    B = 20; steps = {'MT': [], 'AN': []}
    for i in range(0, LA.shape[0] - B + 1, B):
        for j in range(0, LA.shape[1] - B + 1, B):
            s = (slice(i, i + B), slice(j, j + B)); t, o = bandT[s], bandO[s]
            if t.sum() < 25 or o.sum() < 25: continue
            yy, xx = np.mgrid[0:B, 0:B]
            for k, H in (('MT', mt), ('AN', an)):
                h = H[s]
                ok = o & np.isfinite(h)
                if ok.sum() < 25: break
                A = np.c_[xx[ok], yy[ok], np.ones(ok.sum())]; cf, *_ = np.linalg.lstsq(A, h[ok], rcond=None)
                plane = cf[0] * xx + cf[1] * yy + cf[2]
                if np.hypot(cf[0], cf[1]) / step > 0.05: break   # só blocos planos (campo com menos de 5% de declive)
                r = h - plane; steps[k].append(float(np.nanmedian(r[t]) - np.nanmedian(r[o])))
    n = min(len(steps['MT']), len(steps['AN'])); sM, sA = np.array(steps['MT'][:n]), np.array(steps['AN'][:n])
    far = opn & (dT > 150) & np.isfinite(an); farT = tree & (dO > 300) & np.isfinite(an)
    hp = lambda H: H - ndimage.uniform_filter(np.nan_to_num(H, nan=np.nanmean(H)), 5)
    res = dict(nome=nome, fonte=url.split('/')[-1], mata=round(float(tree.mean()), 2), campo=round(float(opn.mean()), 2), blocos=n,
               degrau_atual=round(float(np.median(sM)), 1) if n else None, degrau_anadem=round(float(np.median(sA)), 1) if n else None,
               campo_dif_med=round(float(np.median(an[far] - mt[far])), 1), campo_dif_p90=round(float(np.percentile(np.abs(an[far] - mt[far]), 90)), 1),
               mata_dif_med=round(float(np.median(an[farT] - mt[farT])), 1) if farT.sum() else None,
               aspereza_campo_atual=round(float(np.std(hp(mt)[far])), 2), aspereza_campo_anadem=round(float(np.std(hp(an)[far])), 2),
               nan=round(float(np.isnan(an).mean()), 3))
    np.savez_compressed(f'res-{nome}.npz', mt=mt, an=an, c=c, tf=tf, tc=tc, loss=loss, LA=LA, LO=LO)
    return res
if __name__ == '__main__':
    for a in sys.argv[1:]:
        n, la, lo = a.split(':'); print(json.dumps(analisa(n, float(la), float(lo)), ensure_ascii=False), flush=True)
