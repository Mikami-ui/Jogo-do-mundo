# Chão de verdade pelo laser da Prefeitura de São Paulo (2017, EPT no AWS Open Data): pontos classe 2 (chão)
import io, os, json, math, hashlib, urllib.request, numpy as np, laspy
from pyproj import Transformer
from lib import ctx, CACHE
EPT = 'https://ept-m3dc-pmsp.s3.sa-east-1.amazonaws.com/'
TF = Transformer.from_crs('EPSG:4326', 'EPSG:31983', always_xy=True)
_meta = None
def get(u):
    f = os.path.join(CACHE, 'ept-' + hashlib.md5(u.encode()).hexdigest())
    if not os.path.exists(f):
        open(f, 'wb').write(urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'atlas-teste'}), context=ctx, timeout=120).read())
    return open(f, 'rb').read()
def meta():
    global _meta
    if _meta is None: _meta = json.loads(get(EPT + 'ept.json'))
    return _meta
_hier = {}
def hier(key):
    if key not in _hier: _hier[key] = json.loads(get(EPT + f'ept-hierarchy/{key}.json'))
    return _hier[key]
def nodes(win, maxd):
    """chaves D-X-Y-Z que cruzam a janela (xmin, ymin, xmax, ymax) em UTM, até a profundidade maxd"""
    b = meta()['bounds']; out = []
    H = dict(hier('0-0-0-0'))
    def bounds(d, x, y):
        s = (b[3] - b[0]) / 2 ** d
        return b[0] + x * s, b[1] + y * s, b[0] + (x + 1) * s, b[1] + (y + 1) * s
    def walk(d, x, y, z):
        k = f'{d}-{x}-{y}-{z}'
        n = H.get(k)
        if n is None: return
        if n == -1: H.update(hier(k)); n = H.get(k)
        if not n: return
        x0, y0, x1, y1 = bounds(d, x, y)
        if x1 < win[0] or x0 > win[2] or y1 < win[1] or y0 > win[3]: return
        out.append(k)
        if d < maxd:
            for dx in (0, 1):
                for dy in (0, 1):
                    for dz in (0, 1): walk(d + 1, 2 * x + dx, 2 * y + dy, 2 * z + dz)
    walk(0, 0, 0, 0)
    return out
def pontos(lat0, lon0, lat1, lon1, maxd=8, classes=(2,)):
    xs, ys = TF.transform([lon0, lon1, lon0, lon1], [lat0, lat0, lat1, lat1])
    win = (min(xs), min(ys), max(xs), max(ys)); P = []
    for k in nodes(win, maxd):
        las = laspy.read(io.BytesIO(get(EPT + f'ept-data/{k}.laz')))
        m = np.isin(np.asarray(las.classification), classes) if classes else np.ones(len(las.x), bool)
        x, y, z = np.asarray(las.x)[m], np.asarray(las.y)[m], np.asarray(las.z)[m]
        w = (x >= win[0]) & (x <= win[2]) & (y >= win[1]) & (y <= win[3])
        P.append(np.c_[x[w], y[w], z[w]])
    return np.concatenate(P) if P else np.zeros((0, 3))
def grade(lat, lon, P, step=30, how='mean'):
    """média (ou máximo) dos pontos dentro da célula de cada ponto (lat, lon) da grade"""
    X, Y = TF.transform(lon.ravel(), lat.ravel()); X = np.asarray(X).reshape(lat.shape); Y = np.asarray(Y).reshape(lat.shape)
    out = np.full(lat.shape, np.nan); cnt = np.zeros(lat.shape, int)
    if not len(P): return out, cnt
    from scipy.spatial import cKDTree
    T = cKDTree(P[:, :2]); r = step / 2
    for idx in np.ndindex(lat.shape):
        ii = T.query_ball_point((X[idx], Y[idx]), r, p=np.inf)
        if ii:
            v = P[ii, 2]; out[idx] = v.mean() if how == 'mean' else v.max(); cnt[idx] = len(ii)
    return out, cnt
