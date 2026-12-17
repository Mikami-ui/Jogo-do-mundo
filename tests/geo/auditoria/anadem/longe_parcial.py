# refaz os zooms de longe (8–11) só nos tiles-pai dos tiles de zoom 12 dados (arquivo JSON com a lista "z/x/y"),
# com a média de TODAS as diferenças guardadas (assim um pai que cobre duas regiões fica certo)
import sys, os, json, numpy as np
lista = json.load(open(sys.argv[1])); sys.argv = [sys.argv[0], 'nenhuma']
import gen_reg as G, lib
deltas = {tuple(map(int, f[:-4].split('_'))): os.path.join(G.deltas_p, f) for f in os.listdir(G.deltas_p)}
filhos = {tuple(map(int, k.split('/')[1:])) for k in lista}
for z in range(G.ZMAX - 1, G.ZMIN - 1, -1):
    f = 2 ** (G.ZMAX - z); n = 0
    for (X, Y) in sorted({(x // f, y // f) for (x, y) in filhos}):
        acc = np.zeros((512 * f, 512 * f))
        for (x, y), p in deltas.items():
            if x // f == X and y // f == Y: acc[(y - Y * f) * 512:(y - Y * f + 1) * 512, (x - X * f) * 512:(x - X * f + 1) * 512] = np.load(p)
        Dz = acc.reshape(512, f, 512, f).mean(axis=(1, 3))
        if np.abs(Dz).max() < 0.05: continue
        G.manifest['tiles'][f'{z}/{X}/{Y}'] = G.save(z, X, Y, lib.mt_tile(z, X, Y) + Dz); n += 1
    print('zoom', z, n, 'tiles refeitos', flush=True)
json.dump(G.manifest, open(G.man_p, 'w'))
