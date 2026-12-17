# Leitura das três fontes num mesmo conjunto de pontos (lat, lon):
#  MT  = relevo atual do jogo (Mapterhorn z12, Terrarium em WebP 512 px; no Brasil é o Copernicus GLO-30)
#  AN  = ANADEM v1 (ANA/UFRGS, 30 m, GeoTIFF por zona UTM × faixa de latitude)
#  WC  = ESA WorldCover 2021 (10 m), cobertura do solo: referência independente de mata × campo × água
import io, math, os, ssl, hashlib, urllib.request, numpy as np
from PIL import Image
import rasterio
from rasterio.windows import from_bounds
os.environ.setdefault('GDAL_HTTP_TIMEOUT', '90'); os.environ.setdefault('GDAL_HTTP_MAX_RETRY', '4')
os.environ.setdefault('CPL_VSIL_CURL_ALLOWED_EXTENSIONS', '.tif'); os.environ.setdefault('GDAL_DISABLE_READDIR_ON_OPEN', 'EMPTY_DIR')
HERE = os.path.dirname(os.path.abspath(__file__)); CACHE = os.path.join(HERE, 'cache'); os.makedirs(CACHE, exist_ok=True)
ctx = ssl.create_default_context(cafile=os.environ.get('SSL_CERT_FILE'))

def fetch(u):
    f = os.path.join(CACHE, hashlib.md5(u.encode()).hexdigest())
    if not os.path.exists(f):
        for i in range(6):  # quedas de conexão do servidor: tenta de novo com espera crescente
            try:
                d = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'atlas-teste'}), context=ctx, timeout=90).read(); break
            except Exception:
                if i == 5: raise
                import time; time.sleep(2 * 2 ** i)
        open(f + '.tmp', 'wb').write(d); os.replace(f + '.tmp', f)
    return open(f, 'rb').read()

_mt = {}
def mt_tile(z, x, y):
    k = (z, x, y)
    if k not in _mt:
        a = np.asarray(Image.open(io.BytesIO(fetch(f'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp'))).convert('RGB')).astype(np.float64)
        _mt[k] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    return _mt[k]

def merc(lat, lon, z):
    n = 2 ** z
    return (lon + 180) / 360 * n, (1 - np.arcsinh(np.tan(np.radians(lat))) / np.pi) / 2 * n

def sample_mt(lat, lon, z=12):
    """bilinear no Mapterhorn z (512 px por tile), centros de pixel como no jogo"""
    X, Y = merc(lat, lon, z); px = X * 512 - 0.5; py = Y * 512 - 0.5
    out = np.empty(np.shape(lat))
    x0 = np.floor(px).astype(int); y0 = np.floor(py).astype(int); tx = px - x0; ty = py - y0
    def val(xx, yy):
        r = np.empty(xx.shape)
        tX, tY = xx // 512, yy // 512
        for (a, b) in set(zip(tX.ravel().tolist(), tY.ravel().tolist())):
            m = (tX == a) & (tY == b); T = mt_tile(z, a, b); r[m] = T[yy[m] - b * 512, xx[m] - a * 512]
        return r
    return val(x0, y0) * (1 - tx) * (1 - ty) + val(x0 + 1, y0) * tx * (1 - ty) + val(x0, y0 + 1) * (1 - tx) * ty + val(x0 + 1, y0 + 1) * tx * ty

BANDS = 'CDEFGHJKLMNPQRSTUVWX'
def anadem_url(lat, lon):
    zone = int((lon + 180) // 6) + 1; band = BANDS[int((lat + 80) // 8)]
    return f'https://metadados.snirh.gov.br/files/anadem_v1_tiles/anadem_v1_{zone}{band}.tif'

def read_raster(url, box, pad=0.003):
    """box = (oeste, sul, leste, norte); devolve (matriz, transform)"""
    w, s, e, n = box
    with rasterio.open('/vsicurl/' + url) as d:
        win = from_bounds(w - pad, s - pad, e + pad, n + pad, d.transform).round_offsets().round_lengths()
        a = d.read(1, window=win, boundless=True, fill_value=d.nodata if d.nodata is not None else 0).astype(np.float64)
        return a, d.window_transform(win), d.nodata

def cached_raster(url, box):
    f = os.path.join(CACHE, hashlib.md5((url + repr(box)).encode()).hexdigest() + '.npz')
    if os.path.exists(f):
        z = np.load(f); return z['a'], tuple(z['t']), float(z['nd'])
    a, t, nd = read_raster(url, box)
    np.savez_compressed(f, a=a, t=np.array(tuple(t)[:6]), nd=np.nan if nd is None else nd)
    return a, tuple(t)[:6], nd

def sample_grid(a, t, lat, lon, nodata=None, nearest=False):
    # t = (a, b, c, d, e, f) do Affine: x = c + col*a ; y = f + row*e
    col = (lon - t[2]) / t[0] - 0.5; row = (lat - t[5]) / t[4] - 0.5
    if nearest:
        c = np.clip(np.round(col).astype(int), 0, a.shape[1] - 1); r = np.clip(np.round(row).astype(int), 0, a.shape[0] - 1)
        return a[r, c]
    c0 = np.clip(np.floor(col).astype(int), 0, a.shape[1] - 2); r0 = np.clip(np.floor(row).astype(int), 0, a.shape[0] - 2)
    tx = col - c0; ty = row - r0
    v = [a[r0, c0], a[r0, c0 + 1], a[r0 + 1, c0], a[r0 + 1, c0 + 1]]
    out = v[0] * (1 - tx) * (1 - ty) + v[1] * tx * (1 - ty) + v[2] * (1 - tx) * ty + v[3] * tx * ty
    if nodata is not None and not np.isnan(nodata):
        bad = np.zeros(out.shape, bool)
        for q in v: bad |= q == nodata
        out[bad] = np.nan
    return out

def sample_an(lat, lon, box):
    url = anadem_url((box[1] + box[3]) / 2, (box[0] + box[2]) / 2)
    a, t, nd = cached_raster(url, box)
    return sample_grid(a, t, lat, lon, nd), url

def wc_url(lat, lon):
    la = int(math.floor(lat / 3) * 3); lo = int(math.floor(lon / 3) * 3)
    return ('https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_'
            f"{'S' if la < 0 else 'N'}{abs(la):02d}{'W' if lo < 0 else 'E'}{abs(lo):03d}_Map.tif")

def sample_wc(lat, lon, box):
    """classe do WorldCover (mais comum na célula de ~30 m) e fração de mata (classe 10)"""
    url = wc_url((box[1] + box[3]) / 2, (box[0] + box[2]) / 2)
    a, t, _ = cached_raster(url, box)
    cls = sample_grid(a, t, lat, lon, nearest=True)
    tree = np.zeros(np.shape(lat)); n = 0
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            c = sample_grid(a, t, lat + dy * t[4], lon + dx * t[0], nearest=True); tree += (c == 10); n += 1
    return cls, tree / n

def grid(box, step_m=30):
    w, s, e, n = box; lat0 = (s + n) / 2
    dlat = step_m / 111320; dlon = step_m / (111320 * math.cos(math.radians(lat0)))
    lats = np.arange(n - dlat / 2, s, -dlat); lons = np.arange(w + dlon / 2, e, dlon)
    LO, LA = np.meshgrid(lons, lats)
    return LA, LO

def box_at(lat, lon, half_km):
    dl = half_km / 111.32; dk = half_km / (111.32 * math.cos(math.radians(lat)))
    return (lon - dk, lat - dl, lon + dk, lat + dl)

def shade(H, m):
    gy, gx = np.gradient(H, m); s = (-gx - gy + 1.4) / np.sqrt(gx ** 2 + gy ** 2 + 1) / np.sqrt(3.96)
    return np.clip(s * 255, 0, 255).astype(np.uint8)

# ---- mapa vetorial do jogo (OpenFreeMap, esquema OpenMapTiles) ----
import json, gzip
_tj = None
def omt_url():
    global _tj
    if _tj is None: _tj = json.loads(fetch('https://tiles.openfreemap.org/planet'))
    return _tj['tiles'][0]
def omt_tile(z, x, y):
    import mapbox_vector_tile as mvt
    d = fetch(omt_url().replace('{z}', str(z)).replace('{x}', str(x)).replace('{y}', str(y)))
    if d[:2] == b'\x1f\x8b': d = gzip.decompress(d)
    return mvt.decode(d)
def omt_lonlat(z, x, y, ext, px, py):
    n = 2 ** z; X = x + px / ext; Y = y + (1 - py / ext) if False else y + py / ext
    lon = X / n * 360 - 180; lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * Y / n))))
    return lat, lon
def peaks_near(lat, lon, z=14):
    X, Y = merc(lat, lon, z); out = []
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            x, y = int(X) + dx, int(Y) + dy; T = omt_tile(z, x, y)
            L = T.get('mountain_peak');
            if not L: continue
            ext = L['extent']
            for f in L['features']:
                g = f['geometry']; c = g['coordinates']
                if g['type'] != 'Point': continue
                px, py = c
                # mapbox_vector_tile devolve y para cima (origem embaixo)
                la, lo = omt_lonlat(z, x, y, ext, px, ext - py)
                out.append((f['properties'].get('name'), la, lo, f['properties'].get('ele')))
    return out

# ---- Hansen/UMD Global Forest Change (30 m): cobertura de árvores em 2000 e ano da perda (0 = nunca) ----
def hansen_url(lat, lon, layer, v='GFC-2024-v1.12'):
    la = int(math.ceil(lat / 10) * 10); lo = int(math.floor(lon / 10) * 10)
    return (f'https://storage.googleapis.com/earthenginepartners-hansen/{v}/Hansen_{v}_{layer}_'
            f"{abs(la):02d}{'N' if la >= 0 else 'S'}_{abs(lo):03d}{'E' if lo >= 0 else 'W'}.tif")
def sample_hansen(lat, lon, box):
    cy, cx = (box[1] + box[3]) / 2, (box[0] + box[2]) / 2; out = []
    for layer in ('treecover2000', 'lossyear'):
        a, t, _ = cached_raster(hansen_url(cy, cx, layer), box)
        out.append(sample_grid(a, t, lat, lon, nearest=True))
    return out
