# Relevo "misto" (ANADEM só na mata, WorldCover 2021) nas regiões validadas com o GEDI (ver gedi.py e ANADEM.md).
# Mesmo método do gen_hib.py (São Paulo), com três diferenças: o ANADEM vem do COG único da América do Sul
# (OpenTopography), o ajuste ANADEM × atual é medido no campo de cada região (sem laser) e há várias regiões.
# Saída: out2/{z}/{x}/{y}.webp + out2/manifest.json
import sys, os, io, json, math, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib
from PIL import Image
from scipy import ndimage
from gedi import rd, cache, ANC
REG = [('Manaus', -3.20, -60.00), ('Belem', -1.35, -48.40), ('Ariquemes', -9.75, -63.25), ('Paragominas', -3.25, -47.25),
       ('Sinop', -11.75, -55.25), ('Mamiraua', -2.75, -64.75), ('Pantanal-Pocone', -16.75, -56.75),
       ('Pantanal-Nhecolandia', -19.25, -56.25), ('SulBahia', -15.25, -39.25), ('Iguacu', -25.50, -54.30), ('SerraMar-PR', -25.25, -48.75)]
# 2ª leva (validadas com o GEDI em candidatas.py / gedi-leva2-*.json)
REG.append(('PortoVelho', -8.75, -63.85))
REG.append(('RioBranco', -9.95, -67.80))
REG.append(('Macapa', 0.05, -51.15))
REG.append(('Santarem', -2.55, -54.90))
REG.append(('FlonaTapajos', -3.20, -55.00))
REG.append(('Anavilhanas', -2.55, -60.85))
REG.append(('PresFigueiredo', -2.05, -60.00))
REG.append(('Tefe', -3.35, -64.70))
REG.append(('Parintins', -2.65, -56.70))
REG.append(('Altamira', -3.25, -52.20))
REG.append(('Maraba', -5.35, -49.10))
REG.append(('Carajas', -6.05, -50.15))
REG.append(('Itaituba', -4.25, -56.00))
REG.append(('SaoGabriel', -0.15, -67.05))
REG.append(('CruzeiroSul', -7.60, -72.70))
REG.append(('Humaita', -7.50, -63.05))
REG.append(('AltaFloresta', -9.90, -56.10))
REG.append(('Corumba', -19.00, -57.60))
REG.append(('Caceres', -16.10, -57.65))
REG.append(('PortoJofre', -17.35, -56.80))
REG.append(('Bonito', -21.15, -56.50))
REG.append(('Joinville', -26.30, -48.85))
REG.append(('PortoSeguro', -16.45, -39.10))
REG.append(('Ilheus', -14.65, -39.10))
REG.append(('Sooretama', -19.05, -40.05))
REG.append(('Vitoria', -20.30, -40.35))
REG.append(('Iguape', -24.85, -47.75))
TAPER = 2000.0; ZMAX, ZMIN = 12, 8
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out2')
only = sys.argv[1:]
def encode(h):
    v = h + 32768.0; R = np.floor(v / 256); G = np.floor(v - R * 256); B = np.clip(np.round((v - np.floor(v)) * 256), 0, 255)
    return Image.fromarray(np.stack([R, G, B], -1).astype(np.uint8), 'RGB')
def save(z, x, y, h):
    d = os.path.join(OUT, str(z), str(x)); os.makedirs(d, exist_ok=True)
    f = os.path.join(d, f'{y}.webp'); encode(h).save(f, 'WEBP', lossless=True, quality=100, method=6)
    a = np.asarray(Image.open(f).convert('RGB')).astype(np.float64); back = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    err = float(np.abs(back - h).max()); assert err < 0.01, (z, x, y, err)
    return os.path.getsize(f)
def tile_ll(z, x, y):
    n = 2 ** z; i = (np.arange(512) + 0.5) / 512
    lon = (x + i) / n * 360 - 180; Y = (y + i) / n
    lat = np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * Y)))); LO, LA = np.meshgrid(lon, lat); return LA, LO
def wc_weight(LA, LO, cls):
    """fração (suavizada ~30 m) das classes cls do WorldCover em cada ponto; junta os arquivos de 3° que a área cruza"""
    w0, s0, e0, n0 = LO.min(), LA.min(), LO.max(), LA.max(); out = np.zeros(LA.shape)
    for u in sorted({lib.wc_url(a, o) for a in (s0, n0) for o in (w0, e0)}):
        wc, wt, _ = lib.cached_raster(u, (w0, s0, e0, n0))
        f = ndimage.gaussian_filter(np.isin(wc, cls).astype(np.float64), 3.2)
        m = np.zeros(LA.shape, bool)
        for a in (s0, n0):
            for o in (w0, e0):
                if lib.wc_url(a, o) == u: g0 = math.floor(a / 3) * 3; h0 = math.floor(o / 3) * 3; m |= (LA >= g0) & (LA < g0 + 3) & (LO >= h0) & (LO < h0 + 3)
        out[m] = lib.sample_grid(f, wt, LA[m], LO[m])
    return np.clip(out, 0, 1)
man_p = os.environ.get('MAN') or os.path.join(OUT, 'manifest.json')
manifest = json.load(open(man_p)) if os.path.exists(man_p) else {'fonte': ANC, 'rampa_m': TAPER, 'regioes': {}, 'tiles': {}}
deltas_p = os.path.join(OUT, 'deltas'); os.makedirs(deltas_p, exist_ok=True)
for nome, la, lo in REG:
    if only and nome not in only: continue
    BOX = (lo - 0.25, la - 0.25, lo + 0.25, la + 0.25)
    KLAT = 111320.0; KLON = 111320.0 * math.cos(math.radians(la)); pad = TAPER / KLAT + 0.01
    an_a, an_t, an_nd = cache('gen-' + nome, lambda: rd(ANC, BOX, pad))
    an_a = np.where(an_a == an_nd, np.nan, an_a)
    def region_w(LA, LO):
        dx = np.maximum(np.maximum(BOX[0] - LO, LO - BOX[2]), 0) * KLON; dy = np.maximum(np.maximum(BOX[1] - LA, LA - BOX[3]), 0) * KLAT
        t = np.clip(1 - np.hypot(dx, dy) / TAPER, 0, 1); return t * t * (3 - 2 * t)
    pl = TAPER / KLAT; po = TAPER / KLON
    X0, Y0 = lib.merc(BOX[3] + pl, BOX[0] - po, ZMAX); X1, Y1 = lib.merc(BOX[1] - pl, BOX[2] + po, ZMAX)
    tiles = [(x, y) for x in range(int(X0), int(X1) + 1) for y in range(int(Y0), int(Y1) + 1)]
    # ajuste ANADEM × atual: mediana da diferença no campo aberto da região (grama, lavoura, arbusto, solo)
    dif = []
    for (x, y) in tiles[::3]:
        LA, LO = tile_ll(ZMAX, x, y); inside = region_w(LA, LO) >= 1
        if not inside.any(): continue
        O = wc_weight(LA, LO, [20, 30, 40, 60]); an = lib.sample_grid(an_a, an_t, LA, LO); mt = lib.mt_tile(ZMAX, x, y)
        m = inside & (O > 0.95) & np.isfinite(an); dif.append((an - mt)[m][::7])
    dif = np.concatenate(dif) if dif else np.array([])
    OFF = -float(np.median(dif)) if dif.size > 2000 else 0.0
    rep = dict(caixa=BOX, ajuste_m=round(OFF, 2), pontos_campo=int(dif.size), tiles=0, kb=0)
    for (x, y) in tiles:
        LA, LO = tile_ll(ZMAX, x, y); R = region_w(LA, LO)
        if R.max() <= 0: continue
        mt = lib.mt_tile(ZMAX, x, y); an = lib.sample_grid(an_a, an_t, LA, LO) + OFF
        w = wc_weight(LA, LO, [10])
        k = R * w; k[~np.isfinite(an)] = 0; an = np.where(np.isfinite(an), an, mt)
        h = mt + k * (an - mt); D = h - mt
        if np.abs(D).max() < 0.05: continue
        np.save(os.path.join(deltas_p, f'{x}_{y}.npy'), D.astype(np.float32))
        sz = save(ZMAX, x, y, h); manifest['tiles'][f'{ZMAX}/{x}/{y}'] = sz; rep['tiles'] += 1; rep['kb'] += sz // 1024
    manifest['regioes'][nome] = rep; print(nome, json.dumps(rep), flush=True)
    json.dump(manifest, open(man_p, 'w'))
# zooms de longe (8–11): média da diferença do zoom 12 de todas as regiões, somada ao Mapterhorn daquele zoom
if not only or 'longe' in only:
    deltas = {tuple(map(int, f[:-4].split('_'))): os.path.join(deltas_p, f) for f in os.listdir(deltas_p)}
    for z in range(ZMAX - 1, ZMIN - 1, -1):
        f = 2 ** (ZMAX - z)
        for (X, Y) in {(x // f, y // f) for (x, y) in deltas}:
            acc = np.zeros((512 * f, 512 * f))
            for (x, y), p in deltas.items():
                if x // f == X and y // f == Y: acc[(y - Y * f) * 512:(y - Y * f + 1) * 512, (x - X * f) * 512:(x - X * f + 1) * 512] = np.load(p)
            Dz = acc.reshape(512, f, 512, f).mean(axis=(1, 3))
            if np.abs(Dz).max() < 0.05: continue
            sz = save(z, X, Y, lib.mt_tile(z, X, Y) + Dz); manifest['tiles'][f'{z}/{X}/{Y}'] = sz
    json.dump(manifest, open(man_p, 'w'))
    print('total', len(manifest['tiles']), 'tiles', round(sum(manifest['tiles'].values()) / 1048576, 1), 'MB')
