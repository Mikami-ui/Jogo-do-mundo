# escolhe um ponto para a sonda no jogo: o que tem mais células do GEDI com mata corrigida (delta < −3 m) num raio
# de ~2,5 células, longe da borda da caixa (0,1°). Uso: pick_probe.py <nome> <lat> <lon>
import sys, os, math, numpy as np
nome, la0, lo0 = sys.argv[1], float(sys.argv[2]), float(sys.argv[3])
z = np.load(f'cache/g-gedi-{nome}.npz'); g = z['a']; gt = z['t']; nd = z['nd']
v = (g != nd) & np.isfinite(g) & (g > -500)
D = {}
def delta(la, lo):
    n = 2 ** 12; X = (lo + 180) / 360 * n; Y = (1 - math.asinh(math.tan(math.radians(la))) / math.pi) / 2 * n
    x, y = int(X), int(Y); k = (x, y)
    if k not in D: p = f'out2/deltas/{x}_{y}.npy'; D[k] = np.load(p) if os.path.exists(p) else None
    return 0 if D[k] is None else D[k][min(511, int((Y - y) * 512)), min(511, int((X - x) * 512))]
H, W = g.shape; F = np.zeros((H, W))
for j in range(H):
    for i in range(W):
        if v[j, i]:
            la = gt[5] + (j + .5) * gt[4]; lo = gt[2] + (i + .5) * gt[0]
            F[j, i] = np.mean([delta(la + a * 0.0105, lo + b * 0.0105) for a in (-.3, 0, .3) for b in (-.3, 0, .3)])
best = []
for j in range(2, H - 2):
    for i in range(2, W - 2):
        la = gt[5] + (j + .5) * gt[4]; lo = gt[2] + (i + .5) * gt[0]
        if abs(la - la0) > 0.15 or abs(lo - lo0) > 0.15: continue
        best.append(((F[j-2:j+3, i-2:i+3] < -3).sum(), v[j-2:j+3, i-2:i+3].sum(), round(la, 3), round(lo, 3)))
best.sort(reverse=True); print(nome, best[:3])
