# leitura do GlobalBuildingAtlas LoD1 (Parquet no Source Cooperative) só nos blocos (row groups) que cruzam uma caixa
import io, os, struct, ssl, urllib.request, hashlib, math
import pyarrow.parquet as pq, pyarrow as pa
ctx = ssl.create_default_context(cafile=os.environ.get('SSL_CERT_FILE'))
BASE = 'https://data.source.coop/tge-labs/globalbuildingatlas-lod1/'
CACHE = os.environ.get('GBA_CACHE', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cache')); os.makedirs(CACHE, exist_ok=True)
def nome(lon, lat):
    x0 = math.floor(lon / 5) * 5; y1 = math.floor(lat / 5) * 5 + 5
    f = lambda v, p, n: (p if v >= 0 else n) + f'{abs(v):03d}' if p in 'ew' else (p if v >= 0 else n) + f'{abs(v):02d}'
    return f"{f(x0,'e','w')}_{f(y1,'n','s')}_{f(x0+5,'e','w')}_{f(y1-5,'n','s')}.parquet"
def rng(u, a, b):
    k = os.path.join(CACHE, hashlib.md5(f'{u}|{a}|{b}'.encode()).hexdigest())
    if os.path.exists(k): return open(k, 'rb').read()
    for i in range(5):
        try: d = urllib.request.urlopen(urllib.request.Request(u, headers={'Range': f'bytes={a}-{b}', 'User-Agent': 'atlas-auditoria'}), context=ctx, timeout=120).read(); break
        except Exception:
            if i == 4: raise
    open(k, 'wb').write(d); return d
class RF(io.RawIOBase):
    def __init__(s, u, size): s.u, s.size, s.p = u, size, 0
    def seekable(s): return True
    def readable(s): return True
    def seek(s, o, w=0): s.p = o if w == 0 else (s.p + o if w == 1 else s.size + o); return s.p
    def tell(s): return s.p
    def readinto(s, b):
        n = min(len(b), s.size - s.p)
        if n <= 0: return 0
        d = rng(s.u, s.p, s.p + n - 1); b[:len(d)] = d; s.p += len(d); return len(d)
_PF = {}
def arquivo(fn):
    if fn not in _PF:
        u = BASE + fn
        k = os.path.join(CACHE, 'size-' + fn)
        if os.path.exists(k): size = int(open(k).read())
        else:
            size = int(urllib.request.urlopen(urllib.request.Request(u, method='HEAD'), context=ctx, timeout=60).headers['Content-Length']); open(k, 'w').write(str(size))
        _PF[fn] = pq.ParquetFile(io.BufferedReader(RF(u, size), buffer_size=1 << 16))
    return _PF[fn]
def le(lon0, lat0, lon1, lat1, cols=('source', 'height', 'bbox', 'geometry')):
    fn = nome((lon0 + lon1) / 2, (lat0 + lat1) / 2); pf = arquivo(fn); md = pf.metadata
    names = [md.row_group(0).column(c).path_in_schema for c in range(md.row_group(0).num_columns)]
    ix = {n: i for i, n in enumerate(names)}
    sel = []
    for g in range(md.num_row_groups):
        rg = md.row_group(g); s = lambda n: rg.column(ix[n]).statistics
        if s('bbox.xmax').max < lon0 or s('bbox.xmin').min > lon1 or s('bbox.ymax').max < lat0 or s('bbox.ymin').min > lat1: continue
        sel.append(g)
    if not sel: return None, fn, sel
    t = pf.read_row_groups(sel, columns=list(cols))
    b = t.column('bbox').combine_chunks()
    xm, ym, xM, yM = [b.field(i).to_numpy(zero_copy_only=False) for i in range(4)]
    import numpy as np
    m = (xM >= lon0) & (xm <= lon1) & (yM >= lat0) & (ym <= lat1)
    return t.filter(pa.array(m)), fn, sel
