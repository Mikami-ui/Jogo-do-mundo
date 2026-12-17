# Folha de contato: uso: contato.py saida.jpg '[["nome", lat, lon], ...]' [zoom]
# Esri × Sentinel-2 2020 (o do jogo) × Sentinel-2 2025 no zoom 14, 3×3 tiles (~7 km), lado a lado
import sys, math, io, hashlib, os, urllib.request, ssl, json
import numpy as np
from PIL import Image, ImageDraw
ctx = ssl.create_default_context(cafile=os.environ.get('SSL_CERT_FILE'))
C = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cache'); os.makedirs(C, exist_ok=True)
def get(u):
    f = os.path.join(C, hashlib.md5(u.encode()).hexdigest())
    if not os.path.exists(f):
        d = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'atlas-auditoria'}), context=ctx, timeout=60).read(); open(f, 'wb').write(d)
    return open(f, 'rb').read()
SRC = {'Esri': 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
       'S2 2020 (jogo)': 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/g/{z}/{y}/{x}.jpg',
       'S2 2025': 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2025_3857/default/g/{z}/{y}/{x}.jpg'}
P = json.loads(sys.argv[2]); Z = int(sys.argv[3]) if len(sys.argv) > 3 else 14; W = 300
rows = []
for nome, lat, lon in P:
    n = 2 ** Z; X = int((lon + 180) / 360 * n); Y = int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
    row = Image.new('RGB', (W * len(SRC), W + 16)); d = ImageDraw.Draw(row)
    for k, (s, u) in enumerate(SRC.items()):
        m = Image.new('RGB', (768, 768))
        for j in range(3):
            for i in range(3):
                b = get(u.format(z=Z, x=X - 1 + i, y=Y - 1 + j))
                m.paste(Image.open(io.BytesIO(b)).convert('RGB').resize((256, 256)), (i * 256, j * 256))
        row.paste(m.resize((W, W)), (k * W, 16)); d.text((k * W + 4, 2), f'{nome} — {s}', fill=(255, 255, 255))
    rows.append(row)
sh = Image.new('RGB', (W * len(SRC), len(rows) * (W + 16)))
for i, r in enumerate(rows): sh.paste(r, (0, i * (W + 16)))
sh.save(sys.argv[1], quality=88)
