# calibração da altura do GBA (que achata os prédios altos) pela altura medida no mapa, validada deixando cada cidade de fora
import json, math, sys, numpy as np
sys.path.insert(0, '.'); import gba
from shapely import wkb, points, STRtree
OV = json.load(open('ov.json')); rows = []
def chute(a): return 3.1 if a < 45 else 3.9 if a < 170 else 6.0 if a < 500 else 8.5
for nome, C in OV.items():
    z, tx, ty = C['tile']; n = 2 ** z
    lon0, lon1 = tx / n * 360 - 180, (tx + 1) / n * 360 - 180
    lat1 = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * ty / n)))); lat0 = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (ty + 1) / n))))
    t, fn, sel = gba.le(lon0, lat0, lon1, lat1)
    G = [wkb.loads(g) for g in t.column('geometry').to_pylist()]; H = t.column('height').to_numpy(zero_copy_only=False)
    tree = STRtree(G); B = C['b']; pi, gi = tree.query(points([[b[1], b[0]] for b in B]), predicate='within')
    for p, g in zip(pi, gi):
        b = B[p]; tr = b[3] if b[3] > 0 else (b[4] * 3.1 + 1 if b[4] > 0 else None)
        if tr and not b[6]: rows.append((nome, H[g], tr, b[2]))
R = np.array([(r[1], r[2], r[3]) for r in rows]); cid = np.array([r[0] for r in rows])
print('pares', len(R), {c: int((cid == c).sum()) for c in sorted(set(cid))})
BINS = [0, 3, 5, 7, 10, 13, 16, 20, 25, 30, 40, 60, 1e9]
def fit(m):  # mediana da altura medida em cada faixa de altura do GBA
    out = []
    for a, b in zip(BINS[:-1], BINS[1:]):
        s = m & (R[:, 0] >= a) & (R[:, 0] < b); out.append(np.median(R[s, 1]) if s.sum() >= 15 else np.nan)
    out = np.array(out)
    for i in range(len(out)):  # faixa sem dado: a de baixo (monótona)
        if np.isnan(out[i]): out[i] = out[i - 1] if i else 3.5
    return np.maximum.accumulate(out)
def pred(cal, hg):  # interpolação linear entre os centros das faixas
    cs = np.array([1.5, 4, 6, 8.5, 11.5, 14.5, 18, 22.5, 27.5, 35, 50, 70]); return np.interp(hg, cs, cal)
print('\nfaixa GBA → mediana medida (todas as cidades):')
cal_all = fit(np.ones(len(R), bool))
for (a, b), v in zip(zip(BINS[:-1], BINS[1:]), cal_all): print(f'  {a:>4}–{b if b < 1e8 else "∞":>4} m: {v:5.1f} m  (n={int(((R[:,0]>=a)&(R[:,0]<b)).sum())})')
print('\ndeixando cada cidade de fora (erro mediano absoluto, m):')
print(f'{"cidade":22s} {"n":>5} | todos: chute  gba  calib | altos≥12: chute  gba  calib | ≥30: chute gba calib')
for c in sorted(set(cid)):
    te = cid == c; cal = fit(~te); hg, tr, ar = R[te, 0], R[te, 1], R[te, 2]
    pc = pred(cal, hg); ch = np.array([chute(a) for a in ar])
    def mae(p, s): return np.median(np.abs(p[s] - tr[s])) if s.sum() >= 5 else np.nan
    al = np.ones(len(tr), bool); t12 = tr >= 12; t30 = tr >= 30
    print(f'{c:22s} {te.sum():5d} | {mae(ch,al):10.1f} {mae(hg,al):4.1f} {mae(pc,al):6.1f} | {mae(ch,t12):14.1f} {mae(hg,t12):4.1f} {mae(pc,t12):6.1f} | {mae(ch,t30):9.1f} {mae(hg,t30):4.1f} {mae(pc,t30):5.1f}')
json.dump({'bins': BINS[:-1], 'cal': [round(float(v), 1) for v in cal_all]}, open('calib.json', 'w'))
