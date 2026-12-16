# Tiles de relevo "misto" para a prévia: Mapterhorn (atual) onde é aberto, ANADEM onde é mata (WorldCover 2021),
# só dentro da região validada com o laser (São Paulo), com rampa de 2 km até a fonte atual (sem degrau).
# Saída: out/{z}/{x}/{y}.webp (Terrarium, WebP sem perdas, 512 px, mesma grade do Mapterhorn) + out/manifest.json
import sys, os, io, json, math, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib
from PIL import Image
from scipy import ndimage
BOX = (-46.83, -23.97, -46.36, -23.36)     # oeste, sul, leste, norte (município de São Paulo, cobertura do laser)
TAPER = 2000.0                              # m
OFF = (-0.11) - (-0.99)                     # ANADEM fica 0,88 m abaixo do atual no campo (calibração no Campo de Marte)
ZMAX, ZMIN = 12, 8
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')
lat0 = (BOX[1] + BOX[3]) / 2; KLAT = 111320.0; KLON = 111320.0 * math.cos(math.radians(lat0))
def region_w(lat, lon):
    dx = np.maximum(np.maximum(BOX[0] - lon, lon - BOX[2]), 0) * KLON
    dy = np.maximum(np.maximum(BOX[1] - lat, lat - BOX[3]), 0) * KLAT
    d = np.hypot(dx, dy); t = np.clip(1 - d / TAPER, 0, 1)
    return t * t * (3 - 2 * t)              # suave
def tile_ll(z, x, y):
    n = 2 ** z; i = (np.arange(512) + 0.5) / 512
    lon = (x + i) / n * 360 - 180; Y = (y + i) / n
    lat = np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * Y))))
    LO, LA = np.meshgrid(lon, lat); return LA, LO
def tiles_for(z, pad_m):
    pl = pad_m / KLAT; po = pad_m / KLON
    X0, Y0 = lib.merc(BOX[3] + pl, BOX[0] - po, z); X1, Y1 = lib.merc(BOX[1] - pl, BOX[2] + po, z)
    return [(x, y) for x in range(int(X0), int(X1) + 1) for y in range(int(Y0), int(Y1) + 1)]
def encode(h):
    v = h + 32768.0; R = np.floor(v / 256); G = np.floor(v - R * 256); B = np.clip(np.round((v - np.floor(v)) * 256), 0, 255)
    # arredondar B para 256 cai fora: já limitado a 255 (erro ≤ 1/256 m)
    return Image.fromarray(np.stack([R, G, B], -1).astype(np.uint8), 'RGB')
def save(z, x, y, h):
    d = os.path.join(OUT, str(z), str(x)); os.makedirs(d, exist_ok=True)
    f = os.path.join(d, f'{y}.webp'); encode(h).save(f, 'WEBP', lossless=True, quality=100, method=6)
    a = np.asarray(Image.open(f).convert('RGB')).astype(np.float64); back = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    err = float(np.abs(back - h).max()); assert err < 0.01, (z, x, y, err)
    return os.path.getsize(f)
an_url = lib.anadem_url(lat0, (BOX[0] + BOX[2]) / 2)
pad = TAPER / KLAT + 0.01
an_a, an_t, an_nd = lib.cached_raster(an_url, (BOX[0] - pad, BOX[1] - pad, BOX[2] + pad, BOX[3] + pad))
deltas = {}; manifest = {'fonte': os.path.basename(an_url), 'regiao': BOX, 'rampa_m': TAPER, 'tiles': {}}
rep = []
for (x, y) in tiles_for(ZMAX, TAPER):
    LA, LO = tile_ll(ZMAX, x, y); R = region_w(LA, LO)
    if R.max() <= 0: continue
    mt = lib.mt_tile(ZMAX, x, y)
    an = lib.sample_grid(an_a, an_t, LA, LO, an_nd) + OFF
    # mata: WorldCover 10 m → fração de mata suavizada (~30 m) no pixel do tile
    w0, s0, e0, n0 = LO.min(), LA.min(), LO.max(), LA.max()
    # o tile pode cruzar a divisa de dois arquivos do WorldCover (3°): soma a parte de cada um (fora dele vem 0)
    w = np.zeros(LA.shape)
    for u in sorted({lib.wc_url(a, o) for a in (s0, n0) for o in (w0, e0)}):
        wc, wt, _ = lib.cached_raster(u, (w0, s0, e0, n0))
        la0, la1 = sorted((wt[5], wt[5] + wt[4] * wc.shape[0])); lo0, lo1 = wt[2], wt[2] + wt[0] * wc.shape[1]
        tree = ndimage.gaussian_filter((wc == 10).astype(np.float64), 3.2)
        # só os pixels que esse arquivo cobre de fato (o resto da janela veio preenchido com 0)
        fa, fo = math.floor(s0 / 3) * 3, math.floor(w0 / 3) * 3
        m = np.zeros(LA.shape, bool)
        for a in (s0, n0):
            for o in (w0, e0):
                if lib.wc_url(a, o) == u: g0 = math.floor(a / 3) * 3; h0 = math.floor(o / 3) * 3; m |= (LA >= g0) & (LA < g0 + 3) & (LO >= h0) & (LO < h0 + 3)
        w[m] = lib.sample_grid(tree, wt, LA[m], LO[m])
    k = R * np.clip(w, 0, 1); k[~np.isfinite(an)] = 0; an = np.where(np.isfinite(an), an, mt)
    h = mt + k * (an - mt); D = h - mt
    if np.abs(D).max() < 0.05: continue
    deltas[(x, y)] = D
    sz = save(ZMAX, x, y, h); manifest['tiles'][f'{ZMAX}/{x}/{y}'] = sz
    rep.append(dict(tile=f'{ZMAX}/{x}/{y}', kb=round(sz / 1024), mata=round(float((w > 0.5).mean()), 2), rebaixo_medio_mata=round(float(-D[k > 0.5].mean()) if (k > 0.5).any() else 0, 1), max=round(float(-D.min()), 1)))
    print(json.dumps(rep[-1]), flush=True)
# zooms de longe: média da diferença (misto − atual) do zoom 12, somada ao tile do Mapterhorn daquele zoom
for z in range(ZMAX - 1, ZMIN - 1, -1):
    f = 2 ** (ZMAX - z); seen = {(x // f, y // f) for (x, y) in deltas}
    for (X, Y) in seen:
        acc = np.zeros((512 * f, 512 * f))
        for (x, y), D in deltas.items():
            if x // f == X and y // f == Y: acc[(y - Y * f) * 512:(y - Y * f + 1) * 512, (x - X * f) * 512:(x - X * f + 1) * 512] = D
        Dz = acc.reshape(512, f, 512, f).mean(axis=(1, 3))
        if np.abs(Dz).max() < 0.05: continue
        sz = save(z, X, Y, lib.mt_tile(z, X, Y) + Dz); manifest['tiles'][f'{z}/{X}/{Y}'] = sz
        print(json.dumps(dict(tile=f'{z}/{X}/{Y}', kb=round(sz / 1024), max=round(float(-Dz.min()), 1))), flush=True)
json.dump(manifest, open(os.path.join(OUT, 'manifest.json'), 'w'))
print('total', len(manifest['tiles']), 'tiles', round(sum(manifest['tiles'].values()) / 1048576, 1), 'MB')
