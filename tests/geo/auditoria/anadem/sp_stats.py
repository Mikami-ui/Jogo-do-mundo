import sys, json, numpy as np
def load(n):
    z = np.load(f'sp-{n}.npz'); return {k: z[k] for k in z.files}
M = load('marte')
openM = np.isin(M['c'], (30, 40, 60)) & (M['tf'] == 0) & np.isfinite(M['L'])
# referência de altura: deslocamento entre o laser (datum de Imbituba?) e o EGM2008 das duas fontes, no gramado do aeroporto
off_mt = float(np.median(M['mt'][openM] - M['L'][openM])); off_an = float(np.median(M['an'][openM] - M['L'][openM]))
print(json.dumps(dict(calib_celulas=int(openM.sum()), desloc_atual=round(off_mt, 2), desloc_anadem=round(off_an, 2))))
off = (off_mt + off_an) / 2
def stats(n, step=30):
    D = load(n); L = D['L']; ok = np.isfinite(L) & np.isfinite(D['an'])
    gy, gx = np.gradient(np.where(np.isfinite(L), L, np.nanmean(L)), step); slope = np.degrees(np.arctan(np.hypot(gx, gy)))
    forest = (D['c'] == 10) & (D['tf'] >= 0.99) & (D['tc'] >= 80) & (D['loss'] == 0) & ok
    opn = np.isin(D['c'], (30, 40, 60)) & (D['tf'] == 0) & ok
    r = dict(janela=n, celulas=int(ok.sum()))
    for nm, m in (('mata', forest), ('campo', opn), ('mata_ingreme', forest & (slope > 20)), ('tudo', ok)):
        if m.sum() < 20: continue
        e1 = D['mt'][m] - off - L[m]; e2 = D['an'][m] - off - L[m]
        r[nm] = dict(n=int(m.sum()), vies_atual=round(float(np.median(e1)), 1), vies_anadem=round(float(np.median(e2)), 1),
                     rmse_atual=round(float(np.sqrt(np.mean(e1 ** 2))), 1), rmse_anadem=round(float(np.sqrt(np.mean(e2 ** 2))), 1))
    # relevo preservado? amplitude (máx − mín) em janelas de ~600 m
    from scipy import ndimage
    def amp(H): Hf = np.where(np.isfinite(H), H, np.nanmean(H)); return ndimage.maximum_filter(Hf, 21) - ndimage.minimum_filter(Hf, 21)
    a = ok & ndimage.binary_erosion(ok, iterations=10)
    if a.sum() > 50:
        r['amplitude_600m'] = dict(laser=round(float(np.median(amp(L)[a])), 1), atual=round(float(np.median(amp(D['mt'])[a])), 1), anadem=round(float(np.median(amp(D['an'])[a])), 1))
    r['pico'] = dict(laser=round(float(np.nanmax(L)), 1), atual=round(float(np.nanmax(np.where(ok, D['mt'] - off, np.nan))), 1), anadem=round(float(np.nanmax(np.where(ok, D['an'] - off, np.nan))), 1))
    return r
for n in sys.argv[1:]: print(json.dumps(stats(n), ensure_ascii=False))

def hibrido(D, sig=1.0):
    from scipy import ndimage
    w = ndimage.gaussian_filter((D['c'] == 10).astype(float) * D['tf'], sig)
    return D['mt'] + w * (D['an'] - D['mt'])
def stats_h(n, step=30):
    D = load(n); L = D['L']; H = hibrido(D); ok = np.isfinite(L) & np.isfinite(H)
    forest = (D['c'] == 10) & (D['tf'] >= 0.99) & (D['tc'] >= 80) & (D['loss'] == 0) & ok
    opn = np.isin(D['c'], (30, 40, 60)) & (D['tf'] == 0) & ok
    r = {'janela': n}
    for nm, m in (('mata', forest), ('campo', opn), ('tudo', ok)):
        if m.sum() < 20: continue
        e = {k: v[m] - off - L[m] for k, v in (('atual', D['mt']), ('anadem', D['an']), ('misto', H))}
        r[nm] = {k: round(float(np.sqrt(np.mean(x ** 2))), 1) for k, x in e.items()}
    return r

def amp_h(n):
    from scipy import ndimage
    D = load(n); L = D['L']; H = hibrido(D); ok = np.isfinite(L) & np.isfinite(D['an'])
    def amp(X): Xf = np.where(np.isfinite(X), X, np.nanmean(X)); return ndimage.maximum_filter(Xf, 21) - ndimage.minimum_filter(Xf, 21)
    a = ok & ndimage.binary_erosion(ok, iterations=10)
    if a.sum() < 50: return {'janela': n}
    return {'janela': n, 'amplitude_600m': {k: round(float(np.median(amp(X)[a])), 1) for k, X in (('laser', L), ('atual', D['mt']), ('anadem', D['an']), ('misto', H))},
            'pico': {k: round(float(np.nanmax(np.where(ok, X - off, np.nan))), 1) for k, X in (('atual', D['mt']), ('anadem', D['an']), ('misto', H))} | {'laser': round(float(np.nanmax(L)), 1)}}
if __name__ == '__main__':
    for n in sys.argv[1:]: print(json.dumps(stats_h(n), ensure_ascii=False)); print(json.dumps(amp_h(n), ensure_ascii=False))
