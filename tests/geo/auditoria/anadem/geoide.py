# Ondulação do geoide EGM2008 (GeographicLib, grade de 5'): altura do geoide acima do elipsoide WGS84 (m).
# GEDI mede altura sobre o elipsoide; Copernicus/ANADEM/jogo, sobre o geoide: H = h_elipsoide − N.
import numpy as np, os
# grade: https://sourceforge.net/projects/geographiclib/files/geoids-distrib/egm2008-5.tar.bz2 (10 MB), extraída em GEOID
F = os.environ.get('GEOID', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cache', 'geoids', 'egm2008-5.pgm'))
def _load():
    b = open(F, 'rb').read(); hdr = []; p = 0
    while len(hdr) < 4:
        e = b.index(b'\n', p); line = b[p:e].decode(); p = e + 1
        if line.startswith('#'):
            if line.startswith('# Offset'): _load.off = float(line.split()[2])
            if line.startswith('# Scale'): _load.sc = float(line.split()[2])
            continue
        hdr += line.split()
    w, h = int(hdr[1]), int(hdr[2])
    return np.frombuffer(b[p:p + w * h * 2], '>u2').reshape(h, w).astype(np.float64) * _load.sc + _load.off
_G = None
def N(lat, lon):
    global _G
    if _G is None: _G = _load()
    h, w = _G.shape; d = 360 / w
    x = (np.asarray(lon) % 360) / d; y = (90 - np.asarray(lat)) / d
    x0 = np.floor(x).astype(int); y0 = np.clip(np.floor(y).astype(int), 0, h - 2); tx = x - x0; ty = y - y0
    x1 = (x0 + 1) % w; x0 = x0 % w
    return (_G[y0, x0] * (1 - tx) + _G[y0, x1] * tx) * (1 - ty) + (_G[y0 + 1, x0] * (1 - tx) + _G[y0 + 1, x1] * tx) * ty
if __name__ == '__main__':
    for n, a, o in [('São Paulo', -23.55, -46.63), ('Manaus', -3.1, -60.0), ('Brasília', -15.8, -47.9), ('Rio', -22.9, -43.2), ('Greenwich', 51.48, 0.0)]:
        print(n, round(float(N(a, o)), 2))
