"""Comparação real de fontes de relevo: Terrarium (o que o jogo usa) × Mapterhorn × Copernicus GLO-30.

Não muda o jogo. Uso (precisa de rede para os três provedores e o Overpass):
    pip install rasterio numpy pillow matplotlib scipy
    python tests/geo/auditoria/relevo_real.py CACHE_DIR SAIDA_DIR

As três fontes são amostradas na mesma grade local (10 m) com interpolação bilinear, como o jogo faz:
  * Terrarium z13, PNG 256 px, centros de pixel (o mesmo `- 0.5` de src/terrain.js);
  * Mapterhorn z12, WebP 512 px (mesma densidade de pixels da Terrarium z13);
  * Copernicus GLO-30 (DSM, 1″), lido direto dos COGs públicos na AWS com leitura parcial. O arquivo usa
    AREA_OR_POINT=Point: o valor fica no ponto da grade, sem o meio pixel. As máscaras auxiliares de água (WBM)
    e de erro de altura (HEM) vêm do mesmo produto.
"""
import io, json, math, sys, urllib.request, urllib.parse
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage
import rasterio
from rasterio.windows import Window

CACHE = Path(sys.argv[1]); OUT = Path(sys.argv[2])
CACHE.mkdir(parents=True, exist_ok=True); OUT.mkdir(parents=True, exist_ok=True)
STEP = 10.0  # m entre amostras da grade comum
REGIONS = {
    # nome: (lat, lon, meio-lado em m, observação)
    'Serra do Mar': (-23.892, -46.485, 3000, 'escarpa de Cubatão, vale do Mogi'),
    'Pão de Açúcar': (-22.9486, -43.1566, 1500, 'pontões de granito, Urca e Botafogo'),
    'Corcovado': (-22.9519, -43.2105, 2000, 'crista do Corcovado e Floresta da Tijuca'),
    'Serra Gaúcha': (-29.146, -50.083, 3000, 'cânion Itaimbezinho, paredões de basalto'),
    'Chapada Diamantina': (-12.456, -41.472, 3000, 'Morro do Pai Inácio, mesas e escarpas'),
    'Pantanal': (-19.58, -57.01, 3000, 'planície alagável: controle de ruído'),
    'Copacabana': (-22.972, -43.186, 1200, 'controle urbano: prédios altos em terreno plano'),
    'São Paulo (Paulista)': (-23.5614, -46.6559, 1500, 'controle urbano: espigão da Paulista, prédios altos'),
    'Porto Alegre (Centro)': (-30.0311, -51.2288, 1500, 'controle urbano: centro histórico e orla do Guaíba'),
}
SOURCES = ['Terrarium', 'Mapterhorn', 'Copernicus']


def get(url, path):
    if path.exists():
        return path.read_bytes()
    req = urllib.request.Request(url, headers={'User-Agent': 'atlas-relevo-audit'})
    with urllib.request.urlopen(req, timeout=60) as r:
        data = r.read()
    path.write_bytes(data)
    return data


# ---------- Terrarium / Mapterhorn: mosaico de tiles no zoom fixo ----------
TILE_SRC = {
    'Terrarium': dict(z=13, n=256, url='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'),
    'Mapterhorn': dict(z=12, n=512, url='https://tiles.mapterhorn.com/{z}/{x}/{y}.webp'),
}
_tiles = {}


def tile(src, x, y):
    key = (src, x, y)
    if key not in _tiles:
        s = TILE_SRC[src]
        data = get(s['url'].format(z=s['z'], x=x, y=y), CACHE / f"{src}-{s['z']}-{x}-{y}")
        im = np.asarray(Image.open(io.BytesIO(data)).convert('RGB')).astype(np.float64)
        assert im.shape[:2] == (s['n'], s['n']), (src, im.shape)
        _tiles[key] = im[..., 0] * 256 + im[..., 1] + im[..., 2] / 256 - 32768
    return _tiles[key]


def merc_px(lat, lon, total):
    x = (lon + 180) / 360 * total
    y = (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * total
    return x - 0.5, y - 0.5  # centros de pixel, como no jogo


def sample_tiles(src, lat, lon):
    s = TILE_SRC[src]; n = s['n']; total = n * 2 ** s['z']
    X, Y = merc_px(lat, lon, total)
    x0, y0 = int(np.floor(X.min())) - 1, int(np.floor(Y.min())) - 1
    x1, y1 = int(np.ceil(X.max())) + 2, int(np.ceil(Y.max())) + 2
    mosaic = np.zeros((y1 - y0, x1 - x0))
    for ty in range(y0 // n, (y1 - 1) // n + 1):
        for tx in range(x0 // n, (x1 - 1) // n + 1):
            t = tile(src, tx, ty)
            ax0, ay0 = max(tx * n, x0), max(ty * n, y0)
            ax1, ay1 = min(tx * n + n, x1), min(ty * n + n, y1)
            mosaic[ay0 - y0:ay1 - y0, ax0 - x0:ax1 - x0] = t[ay0 - ty * n:ay1 - ty * n, ax0 - tx * n:ax1 - tx * n]
    return ndimage.map_coordinates(mosaic, [Y - y0, X - x0], order=1, mode='nearest')


# ---------- Copernicus GLO-30 (COG na AWS) ----------
def cop_name(lat, lon, kind='DEM'):
    la, lo = math.floor(lat), math.floor(lon)
    # S23 cobre de −23 a −22 (o nome usa o canto sul-oeste da célula)
    ns = f"N{la:02d}" if la >= 0 else f"S{-la:02d}"
    ew = f"E{lo:03d}" if lo >= 0 else f"W{-lo:03d}"
    base = f'Copernicus_DSM_COG_10_{ns}_00_{ew}_00'
    folder = base + '_DEM'
    f = f'{base}_DEM.tif' if kind == 'DEM' else f'AUXFILES/{base}_{kind}.tif'
    return f'/vsicurl/https://copernicus-dem-30m.s3.amazonaws.com/{folder}/{f}'


def sample_cop(lat, lon, kind='DEM', order=1):
    """Amostra o GLO-30 (ou uma máscara auxiliar) nos pontos dados; junta células de 1° se a região cruzar a divisa.
    O GeoTIFF é AREA_OR_POINT=Point, mas o GDAL já desloca a origem em meio pixel (−44,000139 em vez de −44): no
    transform devolvido o valor do pixel fica no centro, como em qualquer raster de área — por isso o `- 0.5`."""
    out = np.full(lat.shape, np.nan); natives = []
    cells = np.floor(lat).astype(int) * 1000 + np.floor(lon).astype(int)
    for code in np.unique(cells):
        m = cells == code
        la, lo = int(np.floor(lat[m][0])), int(np.floor(lon[m][0]))
        with rasterio.open(cop_name(la + 0.5, lo + 0.5, kind)) as d:
            T = d.transform
            col = (lon[m] - T.c) / T.a - 0.5; row = (lat[m] - T.f) / T.e - 0.5
            c0, r0 = max(0, int(np.floor(col.min())) - 2), max(0, int(np.floor(row.min())) - 2)
            c1, r1 = min(d.width, int(np.ceil(col.max())) + 3), min(d.height, int(np.ceil(row.max())) + 3)
            a = d.read(1, window=Window(c0, r0, c1 - c0, r1 - r0)).astype(np.float64)
        natives.append(a)
        out[m] = ndimage.map_coordinates(a, [row - r0, col - c0], order=order, mode='nearest')
    return out, max(natives, key=lambda a: a.size)


# ---------- métricas ----------
def slope_deg(h, base=30.0):
    k = int(round(base / STEP))
    gy, gx = (h[k:, :] - h[:-k, :]) / base, (h[:, k:] - h[:, :-k]) / base
    m = np.hypot(gx[:-k, :], gy[:, :-k])
    return np.degrees(np.arctan(m))


def stats(d):
    d = d[np.isfinite(d)]
    return dict(media=round(float(d.mean()), 2), mediana=round(float(np.median(d)), 2),
                rmse=round(float(np.sqrt((d ** 2).mean())), 2), p95_abs=round(float(np.percentile(np.abs(d), 95)), 2))


def best_shift(a, b, land, r=60):
    """Deslocamento (m) de `a` que melhor encaixa em `b`: busca em ±r m a cada 5 m (interpolação bilinear)."""
    best = (1e18, 0, 0)
    H, W = a.shape; c = int(r / STEP) + 1
    yy, xx = np.mgrid[c:H - c:2, c:W - c:2].astype(float)  # metade das linhas e colunas: basta para o encaixe
    sb = b[c:H - c:2, c:W - c:2]; m = land[c:H - c:2, c:W - c:2]
    for dy in np.arange(-r, r + 1, 5.0):
        for dx in np.arange(-r, r + 1, 5.0):
            sa = ndimage.map_coordinates(a, [yy + dy / STEP, xx + dx / STEP], order=1)
            d = (sa - sb)[m]; d = d - d.mean()
            e = float((d ** 2).mean())
            if e < best[0]: best = (e, dx, dy)
    d0 = (a[c:H - c:2, c:W - c:2] - sb)[m]; d0 = d0 - d0.mean()
    return dict(leste_m=best[1], sul_m=best[2], rmse_alinhado=round(math.sqrt(best[0]), 2),
                rmse_sem_deslocar=round(float(np.sqrt((d0 ** 2).mean())), 2))


def best_blur(sharp, soft, land):
    """Sigma (m) de suavização gaussiana de `sharp` que mais se aproxima de `soft`: quanto detalhe `soft` perdeu."""
    res = []
    for s in [0, 5, 10, 15, 20, 25, 30, 40, 50, 60, 80]:
        g = ndimage.gaussian_filter(sharp, s / STEP) if s else sharp
        d = (g - soft)[land]; d = d - d.mean()
        res.append((float(np.sqrt((d ** 2).mean())), s))
    return dict(sigma_m=min(res)[1], rmse=round(min(res)[0], 2), curva={s: round(e, 2) for e, s in res})


def roughness(h, land):
    """Detalhe fino: desvio do resíduo após suavizar com σ = 30 m."""
    r = h - ndimage.gaussian_filter(h, 3)
    return round(float(r[land].std()), 2)


def spikes(native, thr=25):
    med = ndimage.median_filter(native, 3)
    return int((np.abs(native - med) > thr).sum())


def hillshade(h, az=315, alt=45):
    from matplotlib.colors import LightSource  # linha 0 = norte, como a grade
    return LightSource(azdeg=az, altdeg=alt).hillshade(h, vert_exag=1, dx=STEP, dy=STEP)


def osm_peaks(bbox):
    """Cumes com altitude (ele) do OpenStreetMap, lidos dos mesmos blocos vetoriais z14 do OpenFreeMap que o jogo usa
    (camada mountain_peak; o jogo corrige topos com eles em src/relief.js)."""
    import mapbox_vector_tile
    s, w, n, e = bbox; z = 14; N = 2 ** z
    tj = json.loads(get('https://tiles.openfreemap.org/planet', CACHE / 'ofm-tilejson.json'))
    url = tj['tiles'][0]
    tx = lambda lon: int((lon + 180) / 360 * N)
    ty = lambda lat: int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * N)
    out = []
    for y in range(ty(n), ty(s) + 1):
        for x in range(tx(w), tx(e) + 1):
            data = get(url.format(z=z, x=x, y=y), CACHE / f'ofm-{z}-{x}-{y}.pbf')
            layers = mapbox_vector_tile.decode(data)
            L = layers.get('mountain_peak')
            if not L:
                continue
            ext = L.get('extent', 4096)
            for f in L['features']:
                pr = f['properties']
                if f['geometry']['type'] != 'Point' or not pr.get('ele'):
                    continue
                px, py = f['geometry']['coordinates']  # origem embaixo (o decodificador inverte o y)
                gx = x + px / ext; gy = y + 1 - py / ext
                lon = gx / N * 360 - 180
                lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * gy / N))))
                if s <= lat <= n and w <= lon <= e:
                    out.append(dict(nome=pr.get('name', '(sem nome)'), lat=round(lat, 6), lon=round(lon, 6), ele=float(pr['ele'])))
    return out


def main():
    import matplotlib; matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    report = {}
    for name, (lat0, lon0, half, note) in REGIONS.items():
        print('==', name, flush=True)
        n = int(2 * half / STEP) + 1
        dn = (np.arange(n) - (n - 1) / 2) * STEP
        mlat = 111320.0; mlon = 111320.0 * math.cos(math.radians(lat0))
        N_, E_ = np.meshgrid(-dn, dn, indexing='ij')  # linha 0 = norte
        lat = lat0 + N_ / mlat; lon = lon0 + E_ / mlon
        H = {'Terrarium': sample_tiles('Terrarium', lat, lon), 'Mapterhorn': sample_tiles('Mapterhorn', lat, lon)}
        H['Copernicus'], native = sample_cop(lat, lon)
        wbm, _ = sample_cop(lat, lon, 'WBM', order=0)
        hem, _ = sample_cop(lat, lon, 'HEM', order=0)
        land = (wbm == 0)
        land[:3, :] = land[-3:, :] = False; land[:, :3] = land[:, -3:] = False
        R = report[name] = dict(lat=lat0, lon=lon0, lado_km=2 * half / 1000, obs=note, terra_pct=round(100 * land.mean(), 1),
                                erro_copernicus_HEM_mediana_m=round(float(np.median(hem[land & (hem >= 0)])), 2) if (land & (hem >= 0)).any() else None)
        for s in SOURCES:
            h = H[s][land]
            sl = slope_deg(H[s])[land[:-3, :-3]]
            R[s] = dict(min=round(float(h.min()), 1), max=round(float(h.max()), 1), rugosidade_m=roughness(H[s], land),
                        declive_p50=round(float(np.percentile(sl, 50)), 1), declive_p95=round(float(np.percentile(sl, 95)), 1),
                        declive_max=round(float(sl.max()), 1), pct_acima_45=round(float(100 * (sl > 45).mean()), 2))
        R['Copernicus']['picos_isolados_nativos'] = spikes(native)
        # terreno suave (declive < 6° depois de suavizar 60 m): o que sobra de rugosidade fina é ruído, copa ou prédio
        flat = land.copy(); sm = ndimage.gaussian_filter(H['Copernicus'], 6)
        flat[:-3, :-3] &= slope_deg(sm) < 6; flat[-3:, :] = False; flat[:, -3:] = False
        R['terreno_suave_pct'] = round(100 * flat.mean(), 1)
        if flat.sum() > 500:
            for s_ in SOURCES:
                r = H[s_] - ndimage.gaussian_filter(H[s_], 6)
                R[s_]['rugosidade_terreno_suave_m'] = round(float(r[flat].std()), 2)
        R['dif_Terrarium_menos_Copernicus'] = stats((H['Terrarium'] - H['Copernicus'])[land])
        R['dif_Mapterhorn_menos_Copernicus'] = stats((H['Mapterhorn'] - H['Copernicus'])[land])
        R['dif_Terrarium_menos_Mapterhorn'] = stats((H['Terrarium'] - H['Mapterhorn'])[land])
        R['alinhamento_Terrarium_sobre_Copernicus'] = best_shift(H['Terrarium'], H['Copernicus'], land)
        R['alinhamento_Mapterhorn_sobre_Copernicus'] = best_shift(H['Mapterhorn'], H['Copernicus'], land)
        R['Terrarium_equivale_a_Copernicus_suavizado'] = best_blur(H['Copernicus'], H['Terrarium'], land)
        R['Mapterhorn_equivale_a_Copernicus_suavizado'] = best_blur(H['Copernicus'], H['Mapterhorn'], land)
        # cumes de referência (OpenStreetMap via OpenFreeMap, ele=) dentro da região: maior valor de cada fonte num raio de 60 m
        peaks = osm_peaks((float(lat.min()), float(lon.min()), float(lat.max()), float(lon.max())))
        rows = []
        for p in peaks:
            i = (lat0 - p['lat']) * mlat / STEP + (n - 1) / 2
            j = (p['lon'] - lon0) * mlon / STEP + (n - 1) / 2
            ii, jj = int(round(i)), int(round(j))
            if not (6 <= ii < n - 6 and 6 <= jj < n - 6):
                continue
            yy, xx = np.ogrid[-6:7, -6:7]; disk = (yy ** 2 + xx ** 2) <= 36
            row = dict(p)
            for s in SOURCES:
                row[s] = round(float(H[s][ii - 6:ii + 7, jj - 6:jj + 7][disk].max()), 1)
            rows.append(row)
        uniq = {}
        for r_ in rows: uniq.setdefault((round(r_['lat'], 4), round(r_['lon'], 4)), r_)
        rows = list(uniq.values())
        for r_ in rows:
            # referência suspeita: as três fontes concordam entre si (±15 m) e todas longe (>40 m) do valor do OSM —
            # ponto fora do cume, cota errada ou pináculo estreito demais para qualquer grade de 30 m
            v = [r_[s_] for s_ in SOURCES]
            r_['suspeita'] = bool(max(v) - min(v) < 15 and min(abs(x - r_['ele']) for x in v) > 40)
        R['cumes_osm'] = rows
        rows = [r_ for r_ in rows if not r_['suspeita']]
        if rows:
            R['cumes_erro_mediano_abs'] = {s: round(float(np.median([abs(r[s] - r['ele']) for r in rows])), 1) for s in SOURCES}
            R['cumes_vies_mediano'] = {s: round(float(np.median([r[s] - r['ele'] for r in rows])), 1) for s in SOURCES}
        # ---- figuras ----
        ext = [-half / 1000, half / 1000, -half / 1000, half / 1000]
        fig, ax = plt.subplots(1, 4, figsize=(20, 5.4))
        for a, s in zip(ax, SOURCES):
            a.imshow(hillshade(H[s]), cmap='gray', extent=ext, vmin=0, vmax=1)
            a.set_title(f'{s}  ({R[s]["min"]:.0f}–{R[s]["max"]:.0f} m)')
        d = np.where(land, H['Terrarium'] - H['Copernicus'], np.nan)
        im = ax[3].imshow(d, cmap='RdBu_r', vmin=-40, vmax=40, extent=ext)
        ax[3].set_title('Terrarium − Copernicus (m), só terra'); fig.colorbar(im, ax=ax[3], fraction=0.046)
        for a in ax: a.set_xlabel('km a leste'); a.axhline(0, color='y', lw=0.6, alpha=0.6)
        fig.suptitle(f'{name} · {note} · centro {lat0}, {lon0} · relevo sombreado, mesma luz (NO, 45°)')
        fig.tight_layout(); fig.savefig(OUT / f'{name}.png', dpi=80); plt.close(fig)
        fig, a = plt.subplots(figsize=(12, 4))
        mid = (n - 1) // 2
        for s, c in zip(SOURCES, ['#08875d', '#c0392b', '#1f4e9c']):
            a.plot(dn / 1000, H[s][mid, :], color=c, lw=1.4, label=s)
        a.set_title(f'{name} · perfil oeste→leste pelo centro'); a.set_xlabel('km a leste do centro'); a.set_ylabel('m'); a.legend(); a.grid(alpha=0.3)
        fig.tight_layout(); fig.savefig(OUT / f'{name}-perfil.png', dpi=80); plt.close(fig)
        print(json.dumps({k: v for k, v in R.items() if k != 'cumes_osm'}, ensure_ascii=False)[:1500], flush=True)
    (OUT / 'resultados.json').write_text(json.dumps(report, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
