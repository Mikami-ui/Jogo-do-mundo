# Validação do ANADEM com referência independente em todo o Brasil: GEDI L3 (NASA, laser do espaço), altura média do
# chão por célula de 0,01° (~1 km). Para cada região: média por célula do relevo atual (Mapterhorn z12), do ANADEM e do
# misto (ANADEM só na mata), comparada ao GEDI. Datum: um deslocamento por região, medido nas células de campo plano.
import sys, os, json, math, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib, rasterio, geoide
from rasterio.windows import from_bounds
GEDI = 'https://opentopography.s3.sdsc.edu/raster/GEDI_L3/GEDI_L3_be/GEDI03_elev_lowestmode_mean_2019108_2022019_002_03_EPSG4326.tif'
ANC = 'https://opentopography.s3.sdsc.edu/raster/ANADEM/ANADEM_be/anadem_v1_compressed_COG.tif'
REG = [  # nome, lat, lon do centro; caixa de 0,5°
 ('SP-controle', -23.65, -46.60, 'Mata Atlântica'), ('Manaus', -2.75, -59.75, 'Amazônia'), ('Ariquemes', -9.75, -63.25, 'Amazônia'),
 ('Paragominas', -3.25, -47.25, 'Amazônia'), ('Sinop', -11.75, -55.25, 'Amazônia'), ('Belem', -1.25, -48.25, 'Amazônia'),
 ('Mamiraua', -2.75, -64.75, 'Amazônia'), ('Pantanal-Nhecolandia', -19.25, -56.25, 'Pantanal'), ('Pantanal-Pocone', -16.75, -56.75, 'Pantanal'),
 ('SerraMar-PR', -25.25, -48.75, 'Mata Atlântica'), ('SerraOrgaos-RJ', -22.25, -42.75, 'Mata Atlântica'), ('Rio-Tijuca', -22.75, -43.25, 'Mata Atlântica'),
 ('SulBahia', -15.25, -39.25, 'Mata Atlântica'), ('Mantiqueira', -22.25, -45.25, 'Mata Atlântica'), ('Florianopolis', -27.75, -48.75, 'Mata Atlântica'),
 ('Iguacu', -25.25, -54.25, 'Mata Atlântica'), ('Veadeiros', -14.25, -47.75, 'Cerrado'), ('Caatinga-BA', -9.25, -40.75, 'Caatinga'),
 ('Pampa-RS', -30.75, -55.25, 'Pampa'),
 ('Manaus-cidade', -3.20, -60.00, 'Amazônia'), ('Belem-cidade', -1.35, -48.40, 'Amazônia'), ('Iguacu-cataratas', -25.50, -54.30, 'Mata Atlântica')]
def rd(url, box, pad=0.0):
    with rasterio.open('/vsicurl/' + url) as d:
        win = from_bounds(box[0] - pad, box[1] - pad, box[2] + pad, box[3] + pad, d.transform).round_offsets().round_lengths()
        return d.read(1, window=win, boundless=True, fill_value=d.nodata).astype(np.float64), tuple(d.window_transform(win))[:6], d.nodata
def cache(name, f):
    p = os.path.join(lib.CACHE, 'g-' + name + '.npz')
    if os.path.exists(p): z = np.load(p, allow_pickle=True); return z['a'], tuple(z['t']), float(z['nd'])
    a, t, nd = f(); np.savez_compressed(p, a=a, t=np.array(t), nd=nd); return a, t, nd
def main():
    global out
    out = {}
    only = sys.argv[1:]
    for nome, la, lo, bioma in REG:
        if only and nome not in only: continue
        box = (lo - 0.25, la - 0.25, lo + 0.25, la + 0.25)
        g, gt, gnd = cache('gedi-' + nome, lambda: rd(GEDI, box))
        an, at, and_ = cache('anc-' + nome, lambda: rd(ANC, box, 0.002))
        # grade do ANADEM (~28 m) dentro da caixa
        rows = np.arange(an.shape[0]); cols = np.arange(an.shape[1])
        LO = at[2] + (cols + 0.5) * at[0]; LA = at[5] + (rows + 0.5) * at[4]
        LOg, LAg = np.meshgrid(LO, LA)
        A = np.where(an == and_, np.nan, an)
        M = lib.sample_mt(LAg, LOg)
        # WorldCover: a caixa pode cruzar a divisa de arquivos (3°); cada pixel vem do arquivo que o cobre
        from scipy import ndimage
        def frac(cls):
            out = np.zeros(LAg.shape)
            for u in sorted({lib.wc_url(a, o) for a in (box[1], box[3] - 1e-9) for o in (box[0], box[2] - 1e-9)}):
                wc, wt, _ = lib.cached_raster(u, box)
                g0 = None
                for a in (box[1], box[3] - 1e-9):
                    for o in (box[0], box[2] - 1e-9):
                        if lib.wc_url(a, o) == u: g0 = (math.floor(a / 3) * 3, math.floor(o / 3) * 3)
                m = (LAg >= g0[0]) & (LAg < g0[0] + 3) & (LOg >= g0[1]) & (LOg < g0[1] + 3)
                f = ndimage.uniform_filter(np.isin(wc, cls).astype(np.float64), 3)
                out[m] = lib.sample_grid(f, wt, LAg[m], LOg[m])
            return out
        W = np.clip(frac([10]), 0, 1); O = np.clip(frac([20, 30, 40, 60]), 0, 1)
        # calibração ANADEM × atual no campo (como o gerador fará em cada região: sem laser)
        op = (O > 0.95) & np.isfinite(A)
        off = -float(np.median(A[op] - M[op])) if op.sum() > 1000 else 0.0
        fixo = json.loads(os.environ.get('OFF_FIXO', '{}'))
        if nome in fixo: off = float(fixo[nome])  # o ajuste que o gerador usou de fato (valida o que foi publicado)
        X = np.where(np.isfinite(A), M + W * (A + off - M), M)
        Aa = np.where(np.isfinite(A), A + off, M)
        # médias por célula do GEDI
        gi = np.floor((LOg - gt[2]) / gt[0]).astype(int); gj = np.floor((LAg - gt[5]) / gt[4]).astype(int)
        ok = (gi >= 0) & (gj >= 0) & (gi < g.shape[1]) & (gj < g.shape[0])
        key = gj[ok] * g.shape[1] + gi[ok]; n = g.size
        def cm(v): s = np.bincount(key, v[ok], n); c = np.bincount(key, None, n); return s / np.maximum(c, 1), c
        mM, cnt = cm(M); mA, _ = cm(Aa); mX, _ = cm(X); mW, _ = cm(W); mO, _ = cm(O)
        sM = np.sqrt(np.maximum(cm(M * M)[0] - mM ** 2, 0))
        G = g.ravel().copy(); valid = (G != gnd) & np.isfinite(G) & (cnt > 900) & (G > -500)
        # GEDI: altura sobre o elipsoide → sobre o geoide (EGM2008), como o jogo
        jj, ii = np.divmod(np.arange(n), g.shape[1])
        G = G - geoide.N(gt[5] + (jj + 0.5) * gt[4], gt[2] + (ii + 0.5) * gt[0])
        flat = sM < float(os.environ.get('FLAT', '10'))
        opn = valid & flat & (mO > 0.9); frs = valid & flat & (mW > 0.8); mix = valid & flat
        if opn.sum() < 15: opn = valid & flat & (mO > 0.7)
        Copen = float(np.median((mM - G)[opn])) if opn.sum() >= 10 else float('nan'); C = 0.0
        def st(v, m):
            d = v[m] - G[m] - C
            if not m.sum(): return None
            md = float(np.median(d)); nm = 1.4826 * float(np.median(np.abs(d - md)))
            return dict(n=int(m.sum()), vies=round(md, 2), nmad=round(nm, 2), erro_tip=round(1.4826 * float(np.median(np.abs(d))), 2))
        r = dict(bioma=bioma, celulas=int(valid.sum()), planas=int(mix.sum()), campo_n=int(opn.sum()), residuo_campo=round(Copen, 2), off_anadem=round(off, 2),
                 mata_pct=round(float(np.nanmean(W)) * 100), 
                 mata=dict(atual=st(mM, frs), anadem=st(mA, frs), misto=st(mX, frs)),
                 campo=dict(atual=st(mM, opn), anadem=st(mA, opn), misto=st(mX, opn)),
                 tudo=dict(atual=st(mM, mix), anadem=st(mA, mix), misto=st(mX, mix)))
        out[nome] = r; print(nome, json.dumps(r, ensure_ascii=False), flush=True)
        p = os.environ.get('OUT', 'gedi-res.json'); old = json.load(open(p)) if os.path.exists(p) else {}; old.update(out); json.dump(old, open(p, 'w'), ensure_ascii=False, indent=1)

if __name__ == "__main__":
    main()
