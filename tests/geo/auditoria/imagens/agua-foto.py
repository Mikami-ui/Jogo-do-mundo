# Água pela cor da foto × sombra de prédio (src/terrain.js, AGUA_FOTO). Fotos reais da Esri no zoom 18 (o do jogo de
# perto), 4 × 4 tiles por lugar. Cada pixel em cor linear (a textura é sRGB) e a média da área em volta como o mipmap
# do tile faz (blocos de 2^k px dentro do tile de 256, k = o nível de ~32 m que o shader usa; e k + 2, ~128 m). Mede, em cada lugar, a
# fração da foto que a regra antiga (só o pixel) e a nova (pixel + área) transformam em água, e grava amostras dos
# pixels que a regra antiga pegava (com a cor das duas áreas, 1 se está na água do mapa e 1 se está no meio da cidade
# pelo mapa) para o teste tests/geo/imagens.test.mjs. Saída: agua-foto.json
# uso: SSL_CERT_FILE=... python agua-foto.py [pasta_figuras]
import sys, os, math, io, json
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import alinhamento as A
import importlib.util
_sp = importlib.util.spec_from_file_location('agua_mundo', os.path.join(HERE, 'agua-mundo.py')); AM = importlib.util.module_from_spec(_sp); _sp.loader.exec_module(AM)
ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
Z, N, AREA_M = 18, 4, 32
LUGARES = [  # nome, lat, lon, o que é de verdade onde a regra antiga dizia "água"
    ['pentagon-city', 38.8635, -77.0535, 'sombra'], ['pentagono', 38.8710, -77.0559, 'sombra'],
    ['crystal-city', 38.857, -77.051, 'sombra'], ['miami-centro', 25.774, -80.191, 'sombra'],
    ['manhattan', 40.707, -74.011, 'sombra'], ['recife-boa-viagem', -8.125, -34.901, 'sombra'],
    ['dubai-marina', 25.080, 55.140, 'sombra'], ['copacabana-predios', -22.969, -43.186, 'sombra'],
    ['copacabana-mar', -22.978, -43.183, 'agua'], ['biscayne', 25.77, -80.17, 'agua'],
    ['mar-aberto-recife', -8.0, -34.7, 'agua'], ['sepetiba', -22.98, -43.85, 'agua'],
    ['jacarepagua', -22.985, -43.40, 'agua'], ['tampa-bay', 27.75, -82.60, 'agua'], ['chesapeake', 38.90, -76.40, 'agua'],
    # da varredura do mundo (agua-mundo.py): onde a sombra larga dos arranha-céus ainda passava na área de ~32 m,
    # e água que o mapa não tem e a foto acerta
    ['toquio-shiodome', 35.6650, 139.7600, 'sombra'], ['osaka-umeda', 34.7030, 135.4960, 'sombra'],
    ['fort-lauderdale', 26.1200, -80.1420, 'sombra'], ['miami-brickell', 25.7620, -80.1920, 'sombra'],
    ['jacarta-sudirman', -6.2150, 106.8180, 'sombra'], ['baia-de-manila', 14.5500, 120.9300, 'agua'],
]
LUMA = np.array([0.2126, 0.7152, 0.0722])
def lin(a):
    a = a / 255.0
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
def tiles(lat, lon):
    n = 2 ** Z; X = int((lon + 180) / 360 * n) - N // 2; Y = int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n) - N // 2
    return [[lin(np.asarray(Image.open(io.BytesIO(A.get(ESRI.format(z=Z, x=X + i, y=Y + j)))).convert('RGB'), dtype=np.float64)) for i in range(N)] for j in range(N)]
def mip(t, k):
    s = 2 ** k; h = 256 // s
    return np.repeat(np.repeat(t.reshape(h, s, h, s, 3).mean(axis=(1, 3)), s, axis=0), s, axis=1)
def junta(T): return np.concatenate([np.concatenate(r, axis=1) for r in T], axis=0)
def antiga(c):
    l = c @ LUMA; return (c[..., 2] > c[..., 0] * 2.2) & (c[..., 2] > c[..., 1] * 0.85) & (l < 0.22)
def nova(p, a, a2):  # = fotoAgua (src/terrain.js); a2 = média de ~128 m (lgUp = 2 níveis de mip acima de a)
    l, la = p @ LUMA, a @ LUMA
    return (antiga(p) & (p[..., 2] < p[..., 1] * 2.0) & (l > 0.006) & (a[..., 2] > a[..., 0] * 1.6) & (a[..., 2] > a[..., 1] * 0.8)
            & (a[..., 2] < a[..., 1] * 2.0) & (la > 0.006) & (la < 0.22) & (a2[..., 2] > a2[..., 0] * 1.3))
out = {'regra': 'AGUA_FOTO em src/terrain.js', 'zoom': Z, 'area_m': AREA_M, 'lugares': {}}
fig = sys.argv[1] if len(sys.argv) > 1 else None
rng = np.random.default_rng(7)
for nome, lat, lon, tipo in LUGARES:
    T = tiles(lat, lon); p = junta(T)
    mpt = 2 * math.pi * 6378137 * math.cos(math.radians(lat)) / 2 ** Z / 256
    k = int(min(8, max(0, round(math.log2(AREA_M / mpt)))))
    a = junta([[mip(t, k) for t in r] for r in T]); a2 = junta([[mip(t, min(8, k + 2)) for t in r] for r in T])
    va, vn = antiga(p), nova(p, a, a2)
    n = 2 ** Z; X0 = int((lon + 180) / 360 * n) - N // 2; Y0 = int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n) - N // 2
    agm = AM.mapa(X0, Y0)  # água do mapa (OSM) onde o jogo já pinta água sem olhar a foto
    urb = AM.cidade(X0, Y0)  # cidade pelo mapa (prédio perto): ali a foto não pinta água
    idx = np.flatnonzero(va.ravel()); idx = rng.choice(idx, min(150, len(idx)), replace=False) if len(idx) else idx
    P, Aa, A2 = p.reshape(-1, 3)[idx], a.reshape(-1, 3)[idx], a2.reshape(-1, 3)[idx]
    out['lugares'][nome] = {'lat': lat, 'lon': lon, 'tipo': tipo, 'nivel_mip': k,
        'antiga_pct': round(float(va.mean()) * 100, 2), 'nova_pct': round(float(vn.mean()) * 100, 2),
        'mapa_pct': round(float(agm.mean()) * 100, 1), 'cidade_pct': round(float(urb.mean()) * 100, 1),
        'amostras': [[*[[float(f'{v:.4g}') for v in X[i]] for X in (P, Aa, A2)], int(agm.ravel()[idx[i]]), int(urb.ravel()[idx[i]])] for i in range(len(idx))]}
    print(f'{nome:20s} {tipo:6s} mip {k}  antiga {va.mean()*100:5.1f}%  nova {vn.mean()*100:5.1f}%', flush=True)
    if fig:
        s = (np.clip(p, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8); o1, o2 = s.copy(), s.copy()
        o1[va] = [255, 0, 255]; o2[vn] = [255, 0, 255]
        Image.fromarray(np.concatenate([o1, o2], axis=1)).resize((1200, 600)).save(os.path.join(fig, f'agua-foto-{nome}.jpg'), quality=82)
json.dump(out, open(os.path.join(HERE, 'agua-foto.json'), 'w'), separators=(',', ':'))
