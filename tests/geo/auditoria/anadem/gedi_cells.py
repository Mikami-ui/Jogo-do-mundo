# exporta as células do GEDI (altura do chão no geoide) perto de um ponto, para a sonda dentro do jogo
import sys, json, numpy as np, geoide
from gedi import cache
nome, la, lo, raio_km = sys.argv[1], float(sys.argv[2]), float(sys.argv[3]), float(sys.argv[4])
g, gt, gnd = cache('gedi-' + nome, None)
out = []
for j in range(g.shape[0]):
    for i in range(g.shape[1]):
        v = g[j, i]
        if v == gnd or not np.isfinite(v) or v < -500: continue
        cla = gt[5] + (j + 0.5) * gt[4]; clo = gt[2] + (i + 0.5) * gt[0]
        d = np.hypot((cla - la) * 111.32, (clo - lo) * 111.32 * np.cos(np.radians(la)))
        if d > raio_km: continue
        out.append([round(cla, 5), round(clo, 5), round(float(v - geoide.N(cla, clo)), 2), abs(gt[0]), abs(gt[4])])
json.dump(out, open(f'cells-{nome}.json', 'w')); print(nome, len(out), 'células')
