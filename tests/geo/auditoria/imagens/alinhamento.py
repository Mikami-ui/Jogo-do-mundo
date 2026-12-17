# As ruas do jogo (OpenStreetMap) caem em cima das ruas da foto de satélite (Esri)?
# Em cada cidade: foto Esri no zoom 18 (4 × 4 tiles, ~600 m de lado) e as ruas pela mesma fonte do jogo (OpenFreeMap,
# zoom 14, camada transportation), desenhadas numa máscara com a largura de cada classe. Correlação cruzada entre a máscara
# e o "escuro" da foto (asfalto e o vão das ruas entre prédios são mais escuros que o entorno): o deslocamento com a maior
# correlação, num raio de 30 m, é o desvio indicativo. Autoteste: a própria máscara movida 10 px a leste e 5 ao sul tem de
# dar exatamente esse desvio. O sinal da foto é ambíguo (sombra de prédio também é escura, prédio alto aparece inclinado),
# por isso o veredito do relatório vem da conferência visual: SALVAR=pasta grava folhas com recortes 1:1 do centro de cada
# cidade e a linha central das ruas do jogo em vermelho, com régua de 10 m. Saída: alinhamento.json
import json, math, os, ssl, sys, hashlib, time, io, urllib.request, urllib.parse
import numpy as np
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__)); CACHE = os.path.join(HERE, 'cache'); os.makedirs(CACHE, exist_ok=True)
ctx = ssl.create_default_context(cafile=os.environ.get('SSL_CERT_FILE'))
Z, N = 18, 4  # zoom da foto e tiles por lado
RAIO = 30.0   # metros
CIDADES = [
 ('São Paulo, Paulista', -23.5613, -46.6560), ('Rio, Copacabana', -22.9711, -43.1863), ('Brasília, Asa Sul', -15.8150, -47.8920),
 ('Belém, centro', -1.4530, -48.4900), ('Manaus, centro', -3.1303, -60.0234), ('Porto Alegre, centro', -30.0300, -51.2200),
 ('Recife, Boa Viagem', -8.1180, -34.9000), ('Salvador, Barra', -13.0050, -38.5250), ('Curitiba, centro', -25.4330, -49.2733),
 ('Fortaleza, Aldeota', -3.7350, -38.5000), ('Goiânia, Setor Bueno', -16.7050, -49.2650), ('Cruzeiro do Sul (AC)', -7.6310, -72.6720),
 ('Nova York, Midtown', 40.7580, -73.9855), ('Paris, 7e', 48.8560, 2.3000), ('Tóquio, Shibuya', 35.6595, 139.7005),
 ('Buenos Aires, centro', -34.6037, -58.3816), ('Cidade do México, centro', 19.4326, -99.1332), ('Lagos, Ikeja', 6.6000, 3.3500),
 ('Mumbai, Dadar', 19.0180, 72.8440), ('Sydney, CBD', -33.8700, 151.2070)]
# largura média (m) por classe de rua, como no jogo (src/roads.js: estimativas por classe)
LARG = {'motorway': 14, 'trunk': 14, 'primary': 12, 'secondary': 11, 'tertiary': 10, 'minor': 7, 'service': 4, 'busway': 7}
OFM = 'https://tiles.openfreemap.org/planet'  # a mesma fonte de ruas do jogo (src/world.js), zoom 14

def get(u, data=None):
    f = os.path.join(CACHE, hashlib.md5((u + (data or '')).encode()).hexdigest())
    if os.path.exists(f): return open(f, 'rb').read()
    for i in range(6):
        try:
            req = urllib.request.Request(u, data=data.encode() if data else None, headers={'User-Agent': 'atlas-auditoria'})
            d = urllib.request.urlopen(req, context=ctx, timeout=120).read(); break
        except Exception as e:
            if i == 5: raise
            time.sleep(3 * 2 ** i)
    open(f + '.tmp', 'wb').write(d); os.replace(f + '.tmp', f); return d

def merc(lat, lon, z):
    n = 2 ** z; return (lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
def inv(X, Y, z):
    n = 2 ** z; return math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * Y / n)))), X / n * 360 - 180

def foto(lat, lon):
    X, Y = merc(lat, lon, Z); x0, y0 = int(X) - N // 2, int(Y) - N // 2
    img = np.zeros((N * 256, N * 256, 3), np.float32); vazio = 0
    for j in range(N):
        for i in range(N):
            b = get(f'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{Z}/{y0+j}/{x0+i}')
            if hashlib.md5(b).hexdigest().startswith('f27d9de7f8'): vazio += 1
            img[j*256:(j+1)*256, i*256:(i+1)*256] = np.asarray(Image.open(io.BytesIO(b)).convert('RGB'), np.float32) / 255
    return img, x0, y0, vazio

def ruas(x0, y0):
    """linhas da camada transportation do OpenFreeMap (o que o jogo desenha), em pixels da foto"""
    import gzip, mapbox_vector_tile
    tpl = json.loads(get(OFM))['tiles'][0]; dz = Z - 14; out = []
    for ty in range(y0 >> dz, ((y0 + N - 1) >> dz) + 1):
        for tx in range(x0 >> dz, ((x0 + N - 1) >> dz) + 1):
            b = get(tpl.replace('{z}', '14').replace('{x}', str(tx)).replace('{y}', str(ty)))
            if b[:2] == b'\x1f\x8b': b = gzip.decompress(b)
            L = mapbox_vector_tile.decode(b, default_options={'y_coord_down': True}).get('transportation')
            if not L: continue
            ext = L['extent']; k = 256 * 2 ** dz / ext
            for f in L['features']:
                p = f['properties']; cl = p.get('class')
                if cl not in LARG or p.get('brunnel') == 'tunnel' or int(p.get('layer') or 0) < 0: continue
                g = f['geometry']; linhas = [g['coordinates']] if g['type'] == 'LineString' else g['coordinates'] if g['type'] == 'MultiLineString' else []
                for ln in linhas:
                    out.append((cl, [((tx * 256 * 2 ** dz + x * k) - x0 * 256, (ty * 256 * 2 ** dz + y * k) - y0 * 256) for x, y in ln]))
    return out

def mascara(els, x0, y0, mpp):
    S = N * 256; m = Image.new('L', (S, S)); d = ImageDraw.Draw(m)
    for cl, pts in els:
        d.line(pts, fill=255, width=max(2, round(LARG[cl] / mpp)))
    return np.asarray(m, np.float32) / 255

def passa_alta(a, s):
    from scipy.ndimage import gaussian_filter
    return a - gaussian_filter(a, s)

def corr(mask, feat, r):
    """correlação normalizada da máscara deslocada (dx, dy) com o sinal, para |d| <= r pixels (via FFT)"""
    S = mask.shape[0]; c = r + 2
    f = np.zeros_like(feat); w = feat[c:S-c, c:S-c]; f[c:S-c, c:S-c] = (w - w.mean()) / (w.std() + 1e-9)
    # soma_x f(x) · m(x - d): a máscara movida de d = (dx, dy) — a borda de f é zero, a volta da FFT não entra
    C = np.real(np.fft.ifft2(np.fft.fft2(f) * np.conj(np.fft.fft2(mask))))
    C = C / (w.size * (mask[c:S-c, c:S-c].std() + 1e-9))
    out = np.full((2*r+1, 2*r+1), np.nan)
    for dy in range(-r, r+1):
        for dx in range(-r, r+1):
            if dx*dx + dy*dy <= r*r: out[dy+r, dx+r] = C[dy % S, dx % S]
    return out

def pico(c, r, mpp):
    j, i = np.unravel_index(np.nanargmax(c), c.shape); dx, dy = i - r, j - r
    zero = c[r, r]; vals = c[~np.isnan(c)]
    # nitidez: pico contra a mediana do disco, em desvios
    nit = (c[j, i] - np.median(vals)) / (vals.std() + 1e-9)
    return dict(leste_m=round(dx * mpp, 1), sul_m=round(dy * mpp, 1), desvio_m=round(math.hypot(dx, dy) * mpp, 1),
                corr_pico=round(float(c[j, i]), 3), corr_zero=round(float(zero), 3), nitidez=round(float(nit), 1),
                na_borda=bool(math.hypot(dx, dy) > r - 1.5))

def main():
    salvar = os.environ.get('SALVAR'); res = {}; recortes = []
    for nome, lat, lon in CIDADES:
        img, x0, y0, vazio = foto(lat, lon)
        mpp = 156543.03392 * math.cos(math.radians(lat)) / 2 ** Z
        els = ruas(x0, y0); m = mascara(els, x0, y0, mpp)
        r = int(round(RAIO / mpp))
        auto = pico(corr(m, np.roll(np.roll(m, 5, 0), 10, 1), r), r, mpp)
        assert abs(auto["leste_m"] - 10 * mpp) < 0.06 and abs(auto["sul_m"] - 5 * mpp) < 0.06, ('autoteste', nome, auto)
        lum = img @ np.array([0.299, 0.587, 0.114], np.float32)
        out = dict(lat=lat, lon=lon, m_por_px=round(mpp, 3), tiles_sem_foto=vazio, ruas=len(els), cobertura=round(float(m.mean()), 3))
        out['escuro'] = pico(corr(m, -passa_alta(lum, 40), r), r, mpp) if vazio < N * N // 2 else None
        res[nome] = out
        print(nome, json.dumps({k: out[k] for k in ('tiles_sem_foto', 'ruas', 'escuro')}, ensure_ascii=False), flush=True)
        if salvar:
            C = 384; im = Image.fromarray((img * 255).astype(np.uint8)); d = ImageDraw.Draw(im)
            for cl, pts in els: d.line(pts, fill=(255, 30, 30), width=2)
            o = (N * 256 - C) // 2; cr = im.crop((o, o, o + C, o + C)); d = ImageDraw.Draw(cr); L = 10 / mpp
            d.rectangle((6, C - 22, 6 + L, C - 16), fill=(255, 255, 255)); d.text((10 + L, C - 26), '10 m', fill=(255, 255, 255))
            d.rectangle((0, 0, C, 16), fill=(0, 0, 0)); d.text((4, 2), nome, fill=(255, 255, 255)); recortes.append(cr)
    if salvar:
        os.makedirs(salvar, exist_ok=True); C = 384
        for k in range(0, len(recortes), 6):
            sh = Image.new('RGB', (3 * C, 2 * C))
            for i, t in enumerate(recortes[k:k + 6]): sh.paste(t, ((i % 3) * C, (i // 3) * C))
            sh.save(os.path.join(salvar, f'alinhamento-{k // 6 + 1}.jpg'), quality=82)
    json.dump(res, open(os.path.join(HERE, 'alinhamento.json'), 'w'), ensure_ascii=False, indent=1)

if __name__ == '__main__': main()
