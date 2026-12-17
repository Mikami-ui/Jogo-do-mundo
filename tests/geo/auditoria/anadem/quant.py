# Regrava os tiles do ANADEM misto no mesmo degrau de altura do Mapterhorn (0,5 m: o azul só vale 0 ou 128).
# Mais fino que isso é precisão que a fonte não tem e só deixa o tile ~3× maior. Uso: python quant.py <pasta> [manifest.json]
import sys, os, io, json, numpy as np
from multiprocessing import Pool
from PIL import Image
PASSO = 0.5

def um(p):
    a = np.asarray(Image.open(p).convert('RGB')).astype(np.float64)
    if np.isin(a[..., 2], (0, 128)).all(): return p, os.path.getsize(p), os.path.getsize(p), 0.0  # já está no degrau
    h = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    v = np.round(h / PASSO) * PASSO + 32768
    R = np.floor(v / 256); G = np.floor(v - R * 256); B = np.round((v - R * 256 - G) * 256)
    b = io.BytesIO(); Image.fromarray(np.dstack([R, G, B]).astype(np.uint8)).save(b, 'WEBP', lossless=True, quality=100, method=6)
    q = np.asarray(Image.open(io.BytesIO(b.getvalue())).convert('RGB')).astype(np.float64)
    e = float(np.abs(q[..., 0] * 256 + q[..., 1] + q[..., 2] / 256 - 32768 - h).max()); assert e <= PASSO / 2 + 1e-6, (p, e)
    antes = os.path.getsize(p); open(p + '.tmp', 'wb').write(b.getvalue()); os.replace(p + '.tmp', p)
    return p, antes, len(b.getvalue()), e

if __name__ == '__main__':
    pasta = sys.argv[1]; man = sys.argv[2] if len(sys.argv) > 2 else None
    ps = sorted(os.path.join(r, f) for r, _, fs in os.walk(pasta) for f in fs if f.endswith('.webp'))
    with Pool(int(os.environ.get('NPROC', 0)) or None) as pool: res = pool.map(um, ps, chunksize=4)
    if man:
        M = json.load(open(man))
        for p, _, d, _ in res:
            k = os.path.relpath(p, pasta)[:-5]
            if k in M['tiles']: M['tiles'][k] = d
        M['degrau_m'] = PASSO; json.dump(M, open(man, 'w'))
    print(len(res), 'tiles', round(sum(r[1] for r in res) / 1048576, 1), '->', round(sum(r[2] for r in res) / 1048576, 1),
          'MB; maior mudança', round(max(r[3] for r in res), 3), 'm')
