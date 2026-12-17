# Máscara de mata sem o WorldCover (o jogo não consegue ler o WorldCover direto): usa o próprio rebaixo do ANADEM.
# Comparado no laser de São Paulo com o misto de verdade (WorldCover).
import numpy as np, json
from scipy import ndimage
import sp_stats as S
def ss(t): t = np.clip(t, 0, 1); return t * t * (3 - 2 * t)
res = {}
for n in ('marte', 'cantareira', 'jaragua', 'sul-parelheiros', 'serra-mar'):
    D = S.load(n); L = D['L']; off = S.off; mt, an = D['mt'], D['an'] - (S.off_an - S.off_mt)  # ANADEM calibrado ao atual no campo
    ok = np.isfinite(L) & np.isfinite(an)
    forest = (D['c'] == 10) & (D['tf'] >= 0.99) & (D['tc'] >= 80) & (D['loss'] == 0) & ok
    opn = np.isin(D['c'], (30, 40, 60)) & (D['tf'] == 0) & ok
    wc = ndimage.gaussian_filter((D['c'] == 10).astype(float) * D['tf'], 1.0)
    V = {'atual': mt, 'anadem': an, 'misto_worldcover': mt + wc * (an - mt)}
    for a, b in ((1, 3), (2, 5), (3, 6)):
        d = ndimage.gaussian_filter(np.where(ok, mt - an, 0), 1.0)
        w = ss((d - a) / (b - a)); V[f'auto_{a}-{b}m'] = mt + w * (an - mt)
    r = {}
    for nm, m in (('mata', forest), ('campo', opn), ('tudo', ok)):
        if m.sum() < 20: continue
        r[nm] = {k: round(float(np.sqrt(np.mean((v[m] - off - L[m]) ** 2))), 2) for k, v in V.items()}
    res[n] = r; print(n, json.dumps(r, ensure_ascii=False))
