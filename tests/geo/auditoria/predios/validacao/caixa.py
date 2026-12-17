import json, math, sys, numpy as np
sys.path.insert(0, '.'); import gba
from shapely import wkb, points, STRtree
OV = json.load(open('ov.json'))
for nome in ('sp-paulista', 'recife-boa-viagem', 'copacabana', 'balneario-camboriu'):
    C = OV[nome]; z, tx, ty = C['tile']; n = 2 ** z
    lon0, lon1 = tx / n * 360 - 180, (tx + 1) / n * 360 - 180
    lat1 = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * ty / n)))); lat0 = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (ty + 1) / n))))
    t, fn, sel = gba.le(lon0, lat0, lon1, lat1)
    G = [wkb.loads(g) for g in t.column('geometry').to_pylist()]; H = t.column('height').to_numpy(zero_copy_only=False)
    b = t.column('bbox').combine_chunks(); xm, ym, xM, yM = [b.field(i).to_numpy(zero_copy_only=False) for i in range(4)]
    tree = STRtree(G); B = C['b']; P = points([[q[1], q[0]] for q in B]); pi, gi = tree.query(P, predicate='within')
    poly = dict(zip(pi, gi)); same = diff = none = 0; dh = []
    # caixa: a menor caixa do GBA que contém o centro do prédio do Overture
    ba = (xM - xm) * (yM - ym); order = np.argsort(ba)
    for i, q in enumerate(B):
        lat, lon = q[0], q[1]
        m = (xm <= lon) & (xM >= lon) & (ym <= lat) & (yM >= lat)
        idx = np.flatnonzero(m)
        if not len(idx): 
            if i in poly: none += 1
            continue
        g = idx[np.argmin(ba[idx])]
        if i in poly:
            if poly[i] == g: same += 1
            else: diff += 1; dh.append(abs(H[g] - H[poly[i]]))
    print(nome, 'mesma', same, 'outra', diff, f'(dif. altura mediana {np.median(dh) if dh else 0:.1f} m, p90 {np.percentile(dh, 90) if dh else 0:.1f})', 'perdeu', none, 'blocos', len(sel))
