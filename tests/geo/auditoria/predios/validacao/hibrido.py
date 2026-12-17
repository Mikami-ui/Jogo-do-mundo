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
cid = np.array([r[0] for r in rows]); hg = np.array([r[1] for r in rows]); tr = np.array([r[2] for r in rows]); ar = np.array([r[3] for r in rows])
ch = np.array([chute(a) for a in ar])
def var(T, k): return np.where(hg >= T, np.maximum(hg * k, ch), ch)
cands = [(T, k) for T in (6, 8, 10, 12, 15) for k in (1.0, 1.2, 1.4)]
def score(p, s):  # erro mediano absoluto em todos e nos altos, média entre cidades
    out = []
    for c in set(cid):
        m = (cid == c) & s
        if m.sum() >= 5: out.append(np.median(np.abs(p[m] - tr[m])))
    return np.mean(out)
print('variante (T, ×k): todos | altos≥12 | ≥30 | baixos<12   (média das cidades do erro mediano, m)')
print(f'chute atual       : {score(ch, tr>0):5.1f} | {score(ch, tr>=12):5.1f} | {score(ch, tr>=30):5.1f} | {score(ch, tr<12):5.1f}')
print(f'GBA cru           : {score(hg, tr>0):5.1f} | {score(hg, tr>=12):5.1f} | {score(hg, tr>=30):5.1f} | {score(hg, tr<12):5.1f}')
for T, k in cands:
    p = var(T, k); print(f'T {T:2d} ×{k:.1f}        : {score(p, tr>0):5.1f} | {score(p, tr>=12):5.1f} | {score(p, tr>=30):5.1f} | {score(p, tr<12):5.1f}')
# deixando cada cidade de fora: escolhe (T, k) nas outras pelo erro somado (todos + altos), testa na que ficou
print('\ndeixando cada cidade de fora (escolha de T e k nas outras):')
tot = {'chute': [], 'gba': [], 'hib': []}
for c in sorted(set(cid)):
    tr_m = cid != c
    def sc(p, s):
        out = []
        for cc in set(cid[tr_m]):
            m = (cid == cc) & s
            if m.sum() >= 5: out.append(np.median(np.abs(p[m] - tr[m])))
        return np.mean(out)
    best = min(cands, key=lambda q: sc(var(*q), tr > 0) + sc(var(*q), tr >= 12))
    te = cid == c; p = var(*best)
    f = lambda q, s: np.median(np.abs(q[te & s] - tr[te & s])) if (te & s).sum() >= 5 else np.nan
    print(f'{c:22s} escolha T={best[0]} ×{best[1]} | todos chute {f(ch, tr>0):5.1f} híbrido {f(p, tr>0):5.1f} | altos≥12 chute {f(ch, tr>=12):5.1f} híbrido {f(p, tr>=12):5.1f} | baixos chute {f(ch, tr<12):4.1f} híbrido {f(p, tr<12):4.1f}')
