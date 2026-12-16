# Calibra a largura dos rios por porte, usando rios que já têm o contorno mapeado no OSM (OpenFreeMap / OpenMapTiles).
# porte = menor zoom em que o rio aparece no mapa: z6 (grandes), z8, z9, z12 (os demais)
import sys, math, json, gzip, random
sys.path.insert(0, '../anadem')
from lib import fetch, omt_url, merc
import numpy as np, mapbox_vector_tile as mvt
from shapely.geometry import shape, Point, LineString
from shapely.ops import unary_union
from shapely.prepared import prep
def tile(z, x, y):
    d = fetch(omt_url().replace('{z}', str(z)).replace('{x}', str(x)).replace('{y}', str(y)))
    if d[:2] == b'\x1f\x8b': d = gzip.decompress(d)
    return mvt.decode(d, default_options={'y_coord_down': True})
def names(z, la, lo):
    X, Y = merc(la, lo, z); T = tile(z, int(X), int(Y)); s = set()
    for f in T.get('waterway', {}).get('features', []):
        if f['properties'].get('class') == 'river' and f['properties'].get('name'): s.add(f['properties']['name'])
    return s, T
def lines(g):
    if g['type'] == 'LineString': return [g['coordinates']]
    if g['type'] == 'MultiLineString': return g['coordinates']
    return []
def measure(z, x, y, la, rank_of):
    T = tile(z, x, y); W = T.get('water', {}); ext = W.get('extent', 4096) if W else 4096
    polys = [shape(f['geometry']) for f in W.get('features', []) if f['properties'].get('class') == 'river' and f['geometry']['type'] in ('Polygon', 'MultiPolygon')]
    U = unary_union([p.buffer(0) for p in polys]) if polys else None; PU = prep(U) if U else None
    mpp = 40075016 * math.cos(math.radians(la)) / 2 ** z / ext; out = []
    for f in T.get('waterway', {}).get('features', []):
        p = f['properties']; cl = p.get('class')
        if cl not in ('river', 'canal', 'stream') or p.get('brunnel') == 'tunnel': continue
        ws = []; n_in = n_all = 0
        for L in lines(f['geometry']):
            L = [(a, b) for a, b in L]
            for i in range(1, len(L)):
                (ax, ay), (bx, by) = L[i - 1], L[i]; l = math.hypot(bx - ax, by - ay)
                if l < 1: continue
                for t in np.arange(0.5, l, 100 / mpp) / l:
                    px, py = ax + (bx - ax) * t, ay + (by - ay) * t
                    if not (0 < px < ext and 0 < py < ext): continue
                    n_all += 1
                    if not PU or not PU.contains(Point(px, py)): continue
                    n_in += 1; nx, ny = -(by - ay) / l, (bx - ax) / l; R = 3000 / mpp
                    ray = LineString([(px - nx * R, py - ny * R), (px + nx * R, py + ny * R)])
                    seg = ray.intersection(U)
                    parts = getattr(seg, 'geoms', [seg])
                    for s in parts:
                        if s.length and s.distance(Point(px, py)) < 1e-6:
                            w = s.length * mpp
                            d1 = math.hypot(s.coords[0][0] - px, s.coords[0][1] - py); d2 = math.hypot(s.coords[-1][0] - px, s.coords[-1][1] - py)
                            # a linha tem de correr pelo meio do contorno (afluente ou braço dentro de um rio maior não conta)
                            if abs(d1 - d2) > 0.3 * (d1 + d2): break
                            if not any(c in (0, ext) for c in (s.coords[0][0], s.coords[0][1], s.coords[-1][0], s.coords[-1][1])): ws.append(w)
                            break
        if n_all: out.append(dict(name=p.get('name'), cls=cl, rank=rank_of(p.get('name')) if cl == 'river' else cl,
                                  frac_poly=round(n_in / n_all, 2), width=round(float(np.median(ws)), 1) if ws else None, n=len(ws)))
    return out
REG = [l.split(':') for l in sys.argv[1:]]
for nome, la, lo in REG:
    la, lo = float(la), float(lo)
    try:
        s6, _ = names(6, la, lo); s8, _ = names(8, la, lo); s9, _ = names(9, la, lo); s10, T10 = names(10, la, lo)
    except Exception as e: print(json.dumps({'reg': nome, 'erro': str(e)[:80]})); continue
    rank_of = lambda n: 'r6' if n in s6 else 'r8' if n in s8 else 'r9' if n in s9 else 'r12'
    # tiles z14: um ponto em cada rio do z10 (vários portes), mais 3 ao acaso
    X10, Y10 = merc(la, lo, 10); x10, y10 = int(X10), int(Y10); pts = []
    random.seed(nome)
    feats = [f for f in T10.get('waterway', {}).get('features', []) if f['properties'].get('class') == 'river']
    random.shuffle(feats)
    for f in feats[:7]:
        L = lines(f['geometry'])[0]; a = L[len(L) // 2]; pts.append((x10 * 16 + int(a[0] / 4096 * 16), y10 * 16 + int(a[1] / 4096 * 16)))
    for _ in range(3): pts.append((x10 * 16 + random.randrange(16), y10 * 16 + random.randrange(16)))
    for (x, y) in dict.fromkeys(pts):
        if not (x10 * 16 <= x < x10 * 16 + 16 and y10 * 16 <= y < y10 * 16 + 16): continue
        lat_t = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (y + 0.5) / 2 ** 14))))
        try:
            for r in measure(14, x, y, lat_t, rank_of): r['reg'] = nome; print(json.dumps(r, ensure_ascii=False), flush=True)
        except Exception as e: print(json.dumps({'reg': nome, 'erro': str(e)[:80]}), flush=True)
