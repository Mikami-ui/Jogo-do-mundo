# Revisão do mundo inteiro: Mapterhorn z5 (512 px) × Terrarium z6 (256 px) na mesma grade (~2,4 km no equador).
import io, json, math, os, ssl, sys, urllib.request, numpy as np
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
from scipy import ndimage as ND
CTX = ssl.create_default_context(cafile=os.environ.get('SSL_CERT_FILE'))
import os, hashlib
os.makedirs('tiles', exist_ok=True)
def get(url):
    f = 'tiles/' + hashlib.md5(url.encode()).hexdigest()
    if os.path.exists(f): b = open(f, 'rb').read(); return None if b == b'404' else b
    b = get0(url); open(f, 'wb').write(b'404' if b is None else b); return b
def get0(url):
    for k in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'relevo-auditoria'}), context=CTX, timeout=60) as r: return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 404: return None
        except Exception: pass
    raise RuntimeError('falhou ' + url)
def dec(b, n):
    if b is None: return None
    a = np.asarray(Image.open(io.BytesIO(b)).convert('RGB')).astype(np.float32)
    assert a.shape[0] == n, a.shape
    return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
Z = 5; N = 2 ** Z; S = 64  # mapa-múndi de saída: 64 px por tile (2048×2048)
DM = np.zeros((N * S, N * S), np.float32); MM = np.zeros_like(DM); TM = np.zeros_like(DM)
clusters = []
def latlon(ty, tx, j, i):
    X = (tx * 512 + i + 0.5) / (N * 512); Y = (ty * 512 + j + 0.5) / (N * 512)
    return math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * Y)))), X * 360 - 180
def work(t):
    tx, ty = t
    mb = get(f'https://tiles.mapterhorn.com/{Z}/{tx}/{ty}.webp')
    M = dec(mb, 512)
    if M is None: M = np.full((512, 512), np.nan, np.float32)  # sem tile (404): o jogo usa a Terrarium
    T = np.zeros((512, 512), np.float32)
    for qy in range(2):
        for qx in range(2):
            T[qy*256:(qy+1)*256, qx*256:(qx+1)*256] = dec(get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z+1}/{2*tx+qx}/{2*ty+qy}.png'), 256)
    return tx, ty, M, T, mb is None
tiles = [(x, y) for y in range(N) for x in range(N)]
done = 0
with ThreadPoolExecutor(24) as ex:
    for tx, ty, M, T, miss in ex.map(work, tiles):
        done += 1
        miss404 = np.isnan(M); M = np.where(miss404, T, M)  # 404 → Terrarium no jogo
        land = (T > 0.5) | (M > 0.5)
        D = np.where(land, M - T, 0)
        R = ND.maximum_filter(T, 3) - ND.minimum_filter(T, 3)
        flags = {
            'diferenca': land & (np.abs(D) > np.maximum(40, 0.3 * R)),
            'sumiu_terra': (T > 30) & (M <= 0.5) & (ND.minimum_filter(T, 3) > 10),
            'mar_subiu': (ND.maximum_filter(T, 3) < -5) & (M > 3),
        }
        for kind, F in flags.items():
            lab, n = ND.label(F)
            if not n: continue
            for k, sl in enumerate(ND.find_objects(lab), 1):
                cnt = int((lab[sl] == k).sum())
                if cnt < (4 if kind == 'diferenca' else 2): continue
                jj, ii = ND.center_of_mass(lab == k)
                la, lo = latlon(ty, tx, jj, ii)
                sel = lab == k
                clusters.append(dict(tipo=kind, lat=round(la, 3), lon=round(lo, 3), px=cnt, km2=round(cnt * (2 * math.pi * 6378.137 / (N * 512) * math.cos(math.radians(la))) ** 2),
                                     dif_media=round(float(D[sel].mean()), 1), M=round(float(M[sel].mean()), 1), T=round(float(T[sel].mean()), 1)))
        sm = lambda A: A.reshape(S, 512 // S, S, 512 // S).mean(axis=(1, 3))
        DM[ty*S:(ty+1)*S, tx*S:(tx+1)*S] = sm(D); MM[ty*S:(ty+1)*S, tx*S:(tx+1)*S] = sm(M); TM[ty*S:(ty+1)*S, tx*S:(tx+1)*S] = sm(T)
        if done % 64 == 0: print('tiles', done, '/', len(tiles), 'achados', len(clusters), flush=True)
np.save('DM.npy', DM); np.save('MM.npy', MM); np.save('TM.npy', TM)
json.dump(clusters, open('achados.json', 'w'), ensure_ascii=False, indent=0)
print('FIM', len(clusters))
