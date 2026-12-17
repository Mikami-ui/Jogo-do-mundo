import math, numpy as np, sys
sys.path.insert(0, '.'); import gba
from shapely import wkb
lat, lon, R = -29.636, -50.868, 250
dlat = R / 111320; dlon = R / (111320 * math.cos(math.radians(lat)))
t, fn, sel = gba.le(lon - dlon, lat - dlat, lon + dlon, lat + dlat)
print(fn, 'blocos', len(sel), 'prédios', t.num_rows)
src = t.column('source').to_pylist(); h = t.column('height').to_numpy(zero_copy_only=False); G = t.column('geometry').to_pylist()
from collections import Counter; print(Counter(src))
k = 111320 * math.cos(math.radians(lat))
for s, hh, g in sorted(zip(src, h, G), key=lambda r: -wkb.loads(r[2]).area)[:15]:
    p = wkb.loads(g); c = p.centroid
    print(f'{s:10s} h {hh:5.1f} área {p.area * k * 111320:7.0f} m²  centro {(c.x - lon) * k:6.0f} {(c.y - lat) * 111320:6.0f} m  vértices {len(p.exterior.coords)}')
