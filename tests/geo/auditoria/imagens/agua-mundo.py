# Água pela cor da foto no mundo todo: a regra do chão (src/terrain.js, AGUA_FOTO) só age abaixo de 12 m de altitude,
# então em cada lugar mede só o chão abaixo de 12 m (relevo do próprio jogo: Mapterhorn z13, 512 px). Foto Esri no zoom
# 18 (o do celular de perto), 4 × 4 tiles (~500 m). Três grupos:
#   sombra  — cidade baixa com prédio alto: tudo que vira água é falso (sombra, telhado escuro)
#   escuro  — outras superfícies escuras ou azuladas em terra: placa solar, sombra de morro, lava, estufa
#   agua    — mar, baía, lagoa, canal: o que a regra antiga pegava e a nova tem de continuar pegando
# Para cada lugar: % do chão < 12 m que a regra antiga e a nova pintam de água (e, em "agua", quanto do que a antiga
# pegava a nova mantém). Conta só fora da água do mapa (OSM, camada water do z14): ali o jogo já pinta água e a regra
# da foto nem age; o que ela pinta fora disso é o que aparece como mancha azul em terra (ou água que faltou no mapa).
# Regra atual = cor (pixel, 32 m e 128 m) e fora da cidade pelo mapa (prédio perto: cidade()).
# Figuras dos piores casos em figs/agua-mundo-*.jpg (magenta = regra; azul-esverdeado = água do mapa; escuro = alto).
# Saída: agua-mundo.json
# uso: SSL_CERT_FILE=... python agua-mundo.py [regra]   (regra = nome de uma variante em REGRAS, para comparar)
import sys, os, math, io, json, hashlib, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import alinhamento as A
ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
MT = 'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp'
TERRARIUM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
Z, N, AREA_M, H_MAX = 18, 4, 32, 12.0
LUGARES = [
    # --- cidades baixas com prédio alto (sombra) ---
    ('sombra', 'Manhattan (Financial District)', 40.7075, -74.0110), ('sombra', 'Jersey City', 40.7190, -74.0340),
    ('sombra', 'Boston (Back Bay)', 42.3490, -71.0790), ('sombra', 'Miami (Brickell)', 25.7650, -80.1920),
    ('sombra', 'Miami Beach (Sunny Isles)', 25.9450, -80.1210), ('sombra', 'Fort Lauderdale', 26.1200, -80.1420),
    ('sombra', 'Nova Orleans (CBD)', 29.9510, -90.0710), ('sombra', 'Washington (Crystal City)', 38.8570, -77.0510),
    ('sombra', 'São Francisco (Financial)', 37.7930, -122.3970), ('sombra', 'Vancouver (centro)', 49.2860, -123.1220),
    ('sombra', 'Honolulu (Waikiki)', 21.2800, -157.8300), ('sombra', 'Cidade do Panamá (Punta Paitilla)', 8.9800, -79.5180),
    ('sombra', 'Cartagena (Bocagrande)', 10.4000, -75.5560), ('sombra', 'Rio (Barra da Tijuca)', -23.0050, -43.3200),
    ('sombra', 'Rio (Copacabana)', -22.9690, -43.1860), ('sombra', 'Santos (orla)', -23.9700, -46.3300),
    ('sombra', 'Balneário Camboriú', -26.9900, -48.6350), ('sombra', 'Recife (Boa Viagem)', -8.1250, -34.9010),
    ('sombra', 'Fortaleza (Meireles)', -3.7250, -38.4950), ('sombra', 'João Pessoa (Tambaú)', -7.1150, -34.8260),
    ('sombra', 'Vitória (Praia do Canto)', -20.2960, -40.2930), ('sombra', 'Belém (Umarizal)', -1.4450, -48.4880),
    ('sombra', 'Porto Alegre (centro)', -30.0280, -51.2290), ('sombra', 'Buenos Aires (Puerto Madero)', -34.6110, -58.3630),
    ('sombra', 'Montevidéu (Pocitos)', -34.9120, -56.1500), ('sombra', 'Havana (Vedado)', 23.1400, -82.3900),
    ('sombra', 'Londres (Canary Wharf)', 51.5050, -0.0190), ('sombra', 'Roterdã (Kop van Zuid)', 51.9060, 4.4880),
    ('sombra', 'Hamburgo (HafenCity)', 53.5420, 9.9950), ('sombra', 'Benidorm', 38.5360, -0.1230),
    ('sombra', 'Tel Aviv', 32.0790, 34.7680), ('sombra', 'Dubai (Marina)', 25.0800, 55.1400),
    ('sombra', 'Dubai (Downtown)', 25.1950, 55.2750), ('sombra', 'Abu Dhabi (Corniche)', 24.4760, 54.3480),
    ('sombra', 'Doha (West Bay)', 25.3220, 51.5280), ('sombra', 'Kuwait (centro)', 29.3750, 47.9800),
    ('sombra', 'Jidá (Corniche)', 21.5500, 39.1300), ('sombra', 'Mumbai (Worli)', 19.0100, 72.8180),
    ('sombra', 'Calcutá (centro)', 22.5650, 88.3500), ('sombra', 'Daca (Gulshan)', 23.7930, 90.4140),
    ('sombra', 'Bangcoc (Sathorn)', 13.7220, 100.5300), ('sombra', 'Ho Chi Minh (Distrito 1)', 10.7750, 106.7020),
    ('sombra', 'Singapura (Marina Bay)', 1.2810, 103.8530), ('sombra', 'Jacarta (Sudirman)', -6.2100, 106.8200),
    ('sombra', 'Manila (Makati)', 14.5550, 121.0230), ('sombra', 'Hong Kong (Central)', 22.2820, 114.1590),
    ('sombra', 'Hong Kong (Tsim Sha Tsui)', 22.2990, 114.1720), ('sombra', 'Shenzhen (Futian)', 22.5370, 114.0550),
    ('sombra', 'Xangai (Lujiazui)', 31.2380, 121.5050), ('sombra', 'Tianjin (Binhai)', 39.0230, 117.7000),
    ('sombra', 'Tóquio (Shiodome)', 35.6630, 139.7600), ('sombra', 'Osaka (Umeda)', 34.7030, 135.4960),
    ('sombra', 'Busan (Haeundae)', 35.1600, 129.1600), ('sombra', 'Gold Coast (Surfers Paradise)', -28.0000, 153.4300),
    ('sombra', 'Melbourne (Docklands)', -37.8160, 144.9460), ('sombra', 'Lagos (Victoria Island)', 6.4300, 3.4200),
    # --- outras superfícies escuras em terra baixa ---
    ('escuro', 'Placas solares (Holanda, Midden-Groningen)', 53.1880, 6.7960), ('escuro', 'Placas solares (Bélgica, Kallo)', 51.2620, 4.2730),
    ('escuro', 'Placas solares (Flórida, Babcock)', 26.8100, -81.7300), ('escuro', 'Placas solares (Alemanha, Weesow)', 52.6510, 13.6880),
    ('escuro', 'Estufas (Westland, Holanda)', 51.9900, 4.2200), ('escuro', 'Sombra de morro (Rio, Botafogo)', -22.9480, -43.1840),
    ('escuro', 'Sombra de morro (Hong Kong, Pok Fu Lam)', 22.2630, 114.1360), ('escuro', 'Sombra de penhasco (Funchal)', 32.6450, -16.9200),
    ('escuro', 'Lava (Havaí, Kona)', 19.7300, -156.0400), ('escuro', 'Mangue (Florida Everglades)', 25.2000, -80.8500),
    # --- água de verdade ---
    ('agua', 'Mar de Copacabana', -22.9780, -43.1830), ('agua', 'Baía de Biscayne', 25.7700, -80.1700),
    ('agua', 'Mar aberto (Recife)', -8.0000, -34.7000), ('agua', 'Baía de Sepetiba', -22.9800, -43.8500),
    ('agua', 'Lagoa dos Patos', -30.6000, -51.3500), ('agua', 'Baía de Todos-os-Santos', -12.9000, -38.5800),
    ('agua', 'Laguna de Veneza', 45.4300, 12.3600), ('agua', 'Mar de Wadden', 53.3500, 5.5000),
    ('agua', 'IJsselmeer', 52.7500, 5.3000), ('agua', 'Lago Pontchartrain', 30.1500, -90.1000),
    ('agua', 'Baía de Tampa', 27.7500, -82.6000), ('agua', 'Baía de Galveston', 29.5000, -94.8500),
    ('agua', 'Porto de Sydney', -33.8500, 151.2300), ('agua', 'Baía de Moreton', -27.3000, 153.2500),
    ('agua', 'Porto de Hong Kong', 22.2900, 114.1800), ('agua', 'Baía de Tóquio', 35.5500, 139.8500),
    ('agua', 'Estreito de Singapura', 1.2300, 103.8500), ('agua', 'Baía de Manila', 14.5500, 120.9300),
    ('agua', 'Canal de Dubai (Creek)', 25.2550, 55.3200), ('agua', 'Baía de Doha', 25.3000, 51.5400),
    ('agua', 'Lagoa de Lagos', 6.4700, 3.4000), ('agua', 'Lago Chilika', 19.7000, 85.3500),
    ('agua', 'Delta do Mekong', 10.0300, 105.7800), ('agua', 'Rio Chao Phraya', 13.7250, 100.5100),
]
LUMA = np.array([0.2126, 0.7152, 0.0722])
def lin(a):
    a = a / 255.0
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
def mip(t, k):
    s = 2 ** k; h = 256 // s
    return np.repeat(np.repeat(t.reshape(h, s, h, s, 3).mean(axis=(1, 3)), s, axis=0), s, axis=1)
def antiga(p):
    l = p @ LUMA; return (p[..., 2] > p[..., 0] * 2.2) & (p[..., 2] > p[..., 1] * 0.85) & (l < 0.22)
def nova(p, a, a2, W):  # = fotoAgua (src/terrain.js); a2 = média de ~128 m (2 níveis de mip acima de a)
    l, la = p @ LUMA, a @ LUMA
    r = (antiga(p) & (p[..., 2] < p[..., 1] * W['pxBGmax']) & (l > W['pxLum']) & (a[..., 2] > a[..., 0] * W['arBR'])
         & (a[..., 2] > a[..., 1] * W['arBG']) & (a[..., 2] < a[..., 1] * W['arBGmax']) & (la > W['arLum']) & (la < 0.22))
    return r & (a2[..., 2] > a2[..., 0] * W['lgBR']) if W.get('lgBR') else r
BASE = dict(pxBGmax=2.0, pxLum=0.006, arBR=1.6, arBG=0.8, arBGmax=2.0, arLum=0.006)
REGRAS = {'sem-longe': BASE, 'so-cor': {**BASE, 'lgBR': 1.3}, 'atual': {**BASE, 'lgBR': 1.3, 'cidade': True},
          'longe12': {**BASE, 'lgBR': 1.2}, 'longe15': {**BASE, 'lgBR': 1.5}}
def foto(lat, lon):
    n = 2 ** Z; X = int((lon + 180) / 360 * n) - N // 2; Y = int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n) - N // 2
    with ThreadPoolExecutor(8) as ex:
        b = list(ex.map(lambda ij: A.get(ESRI.format(z=Z, x=X + ij[1], y=Y + ij[0])), [(j, i) for j in range(N) for i in range(N)]))
    T = [[lin(np.asarray(Image.open(io.BytesIO(b[j * N + i])).convert('RGB'), dtype=np.float64)) for i in range(N)] for j in range(N)]
    return T, X, Y
def mt(u):  # Mapterhorn: 404 = sem cobertura ali; responde na hora (e fica anotado), sem as novas tentativas do A.get
    h = hashlib.md5(u.encode()).hexdigest()
    if os.path.exists(os.path.join(A.CACHE, h)): return A.get(u)
    if os.path.exists(os.path.join(A.CACHE, '404-' + h)): raise FileNotFoundError(u)
    try: urllib.request.urlopen(urllib.request.Request(u, method='HEAD', headers={'User-Agent': 'atlas-auditoria'}), context=A.ctx, timeout=60)
    except urllib.error.HTTPError as e:
        if e.code == 404: open(os.path.join(A.CACHE, '404-' + h), 'w').close(); raise FileNotFoundError(u)
    except Exception: pass
    return A.get(u)
def relevo(X, Y):  # altura (m) de cada pixel da foto: Mapterhorn z13 (512 px = 64 px por tile z18 em cada lado)
    out = np.zeros((N * 256, N * 256))
    gx0, gy0 = X * 256, Y * 256
    cache = {}
    zz = 13; f = 2 ** (Z - zz) * 256 // 512  # pixels z18 por pixel do Mapterhorn z13
    gx = gx0 + np.arange(N * 256); gy = gy0 + np.arange(N * 256)
    mx, my = gx // f, gy // f  # pixel global no Mapterhorn
    for ty in np.unique(my // 512):
        for tx in np.unique(mx // 512):
            try: b = mt(MT.format(z=zz, x=int(tx), y=int(ty))); a = np.asarray(Image.open(io.BytesIO(b)).convert('RGB'), float)
            except Exception:  # sem Mapterhorn ali: Terrarium (a reserva do jogo), 256 px ampliado para 512
                b = A.get(TERRARIUM.format(z=zz, x=int(tx), y=int(ty)))
                a = np.asarray(Image.open(io.BytesIO(b)).convert('RGB'), float).repeat(2, axis=0).repeat(2, axis=1)
            cache[(tx, ty)] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    for jj in range(N * 256):
        tyy = my[jj] // 512
        for tx in np.unique(mx // 512):
            sel = (mx // 512) == tx
            out[jj, sel] = cache[(tx, tyy)][my[jj] % 512, mx[sel] % 512]
    return out
OFM = 'https://tiles.openfreemap.org/planet/20261214_190122_pt/14/{x}/{y}.pbf'
def mapa(X, Y):  # água do mapa (OSM, camada water do z14 que o jogo usa): 1 unidade do tile z14 = 1 pixel z18
    import gzip, mapbox_vector_tile as MV
    from PIL import ImageDraw
    out = np.zeros((N * 256, N * 256), bool); f = 2 ** (Z - 14)
    for ty in range(Y // f, (Y + N - 1) // f + 1):
        for tx in range(X // f, (X + N - 1) // f + 1):
            b = A.get(OFM.format(x=tx, y=ty))
            if b[:2] == b'\x1f\x8b': b = gzip.decompress(b)
            L = MV.decode(b, default_options={'y_coord_down': True}).get('water')
            im = Image.new('L', (4096, 4096), 0); dr = ImageDraw.Draw(im)
            for ft in (L or {}).get('features', []):
                g = ft['geometry']; polys = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates'] if g['type'] == 'MultiPolygon' else []
                for poly in polys:
                    dr.polygon([tuple(q) for q in poly[0]], fill=1)
                    for hole in poly[1:]: dr.polygon([tuple(q) for q in hole], fill=0)
            m = np.asarray(im, bool)
            # pedaço deste tile z14 dentro do recorte (pixels z18 globais)
            gx0, gy0 = tx * 4096, ty * 4096; rx0, ry0 = X * 256, Y * 256
            a0, a1 = max(gx0, rx0), min(gx0 + 4096, rx0 + N * 256); b0, b1 = max(gy0, ry0), min(gy0 + 4096, ry0 + N * 256)
            out[b0 - ry0:b1 - ry0, a0 - rx0:a1 - rx0] = m[b0 - gy0:b1 - gy0, a0 - gx0:a1 - gx0]
    return out
def cidade(X, Y):  # = e.urb do jogo (terrain.oceanFixCore + world flatten): quarteirões de prédio do mapa
    # Pixel do tile de altitude z13 (256 px = 32 pixels z18) com a caixa de um prédio a até 2 pixels, mais 1 pixel de folga;
    # só em célula z14 com 40 prédios ou mais. Prédios da camada building do OpenFreeMap (o jogo usa o Overture onde tem)
    import gzip, mapbox_vector_tile as MV
    E = 32; f = 2 ** (Z - 14); n14 = 4096 // E  # 128 pixels de altitude por célula z14
    out = np.zeros((N * 256, N * 256), bool)
    for ty in range(Y // f, (Y + N - 1) // f + 1):
        for tx in range(X // f, (X + N - 1) // f + 1):
            b = A.get(OFM.format(x=tx, y=ty))
            if b[:2] == b'\x1f\x8b': b = gzip.decompress(b)
            L = MV.decode(b, default_options={'y_coord_down': True}).get('building', {}).get('features', [])
            if len(L) < 40: continue
            M = np.zeros((n14, n14), bool)
            for ft in L:
                g = ft['geometry']; polys = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates'] if g['type'] == 'MultiPolygon' else []
                for poly in polys:
                    q = np.array(poly[0], float)
                    if len(q) < 3: continue
                    i0, i1 = max(0, int(q[:, 0].min() // E) - 2), min(n14 - 1, int(q[:, 0].max() // E) + 2)
                    j0, j1 = max(0, int(q[:, 1].min() // E) - 2), min(n14 - 1, int(q[:, 1].max() // E) + 2)
                    M[j0:j1 + 1, i0:i1 + 1] = True
            D = M.copy(); D[1:] |= M[:-1]; D[:-1] |= M[1:]; D2 = D.copy(); D2[:, 1:] |= D[:, :-1]; D2[:, :-1] |= D[:, 1:]
            m = np.repeat(np.repeat(D2, E, axis=0), E, axis=1)
            gx0, gy0 = tx * 4096, ty * 4096; rx0, ry0 = X * 256, Y * 256
            a0, a1 = max(gx0, rx0), min(gx0 + 4096, rx0 + N * 256); b0, b1 = max(gy0, ry0), min(gy0 + 4096, ry0 + N * 256)
            out[b0 - ry0:b1 - ry0, a0 - rx0:a1 - rx0] |= m[b0 - gy0:b1 - gy0, a0 - gx0:a1 - gx0]
    return out
def mede(W):
    res = {}
    for grupo, nome, lat, lon in LUGARES:
        T, X, Y = foto(lat, lon)
        p = np.concatenate([np.concatenate(r, axis=1) for r in T], axis=0)
        mpt = 2 * math.pi * 6378137 * math.cos(math.radians(lat)) / 2 ** Z / 256
        k = int(min(8, max(0, round(math.log2(AREA_M / mpt)))))
        a = np.concatenate([np.concatenate([mip(t, k) for t in r], axis=1) for r in T], axis=0)
        a2 = np.concatenate([np.concatenate([mip(t, min(8, k + 2)) for t in r], axis=1) for r in T], axis=0)
        h = relevo(X, Y); agm = mapa(X, Y)
        baixo = (h < H_MAX) & ~agm  # chão baixo fora da água do mapa: onde a regra da foto decide sozinha
        va, vn = antiga(p) & baixo, nova(p, a, a2, W) & baixo
        if W.get('cidade'): vn &= ~cidade(X, Y)  # no meio da cidade pelo mapa a foto não diz que é água
        nb = max(int(baixo.sum()), 1)
        r = {'grupo': grupo, 'lat': lat, 'lon': lon, 'baixo_pct': round(float(baixo.mean()) * 100, 1), 'mapa_agua_pct': round(float(agm.mean()) * 100, 1),
             'antiga_pct': round(float(va.sum()) / nb * 100, 2), 'nova_pct': round(float(vn.sum()) / nb * 100, 2),
             'mantem_pct': round(float((va & vn).sum()) / max(int(va.sum()), 1) * 100, 1)}
        res[nome] = r
        print(f"{grupo:6s} {nome:44s} mapa {r['mapa_agua_pct']:5.1f}% baixo {r['baixo_pct']:5.1f}%  antiga {r['antiga_pct']:6.2f}%  nova {r['nova_pct']:6.2f}%  mantém {r['mantem_pct']:5.1f}%", flush=True)
        res[nome]['_img'] = (p, va, vn, baixo, agm)
    return res
if __name__ == '__main__':
    W = REGRAS[sys.argv[1] if len(sys.argv) > 1 else 'atual']
    res = mede(W)
    # figuras: os 8 piores falsos (sombra/escuro, regra nova) e as 4 águas que mais perderam
    falsos = sorted([n for n, r in res.items() if r['grupo'] != 'agua'], key=lambda n: -res[n]['nova_pct'])[:8]
    perdas = sorted([n for n, r in res.items() if r['grupo'] == 'agua' and r['antiga_pct'] > 1], key=lambda n: res[n]['mantem_pct'])[:4]
    for nm, L in (('falsos', falsos), ('agua', perdas)):
        if not L: continue
        rows = []
        for n in L:
            p, va, vn, baixo, agm = res[n]['_img']
            s = (np.clip(p, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8); o1, o2 = s.copy(), s.copy()
            o1[va] = [255, 0, 255]; o2[vn] = [255, 0, 255]
            for o in (o1, o2):
                o[~baixo] = (o[~baixo] * 0.55).astype(np.uint8)
                o[agm] = (o[agm] * 0.5 + np.array([0, 90, 128])).astype(np.uint8)  # água do mapa: tom azul-esverdeado
            rows.append(Image.fromarray(np.concatenate([o1, o2], axis=1)).resize((800, 400)))
        sh = Image.new('RGB', (800, 400 * len(rows)))
        for i, r in enumerate(rows): sh.paste(r, (0, 400 * i))
        sh.save(os.path.join(HERE, 'figs', f'agua-mundo-{nm}.jpg'), quality=80)
    for r in res.values(): r.pop('_img')
    json.dump({'regra': W, 'nome_regra': sys.argv[1] if len(sys.argv) > 1 else 'atual', 'zoom': Z, 'area_m': AREA_M, 'altura_max': H_MAX, 'lugares': res}, open(os.path.join(HERE, 'agua-mundo.json'), 'w'), ensure_ascii=False, indent=1)
    for g in ('sombra', 'escuro', 'agua'):
        L = [r for r in res.values() if r['grupo'] == g]
        print(g, 'média antiga', round(np.mean([r['antiga_pct'] for r in L]), 2), 'nova', round(np.mean([r['nova_pct'] for r in L]), 2),
              'pior nova', max(r['nova_pct'] for r in L))
