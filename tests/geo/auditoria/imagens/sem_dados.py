# Onde a Esri devolve o quadro "Map data not yet available" (2521 bytes, md5 f27d9de7f8…) em vez de foto, do zoom 12 ao 18,
# em lugares remotos, polares, ilhas e mar aberto. Saída: sem-dados.json (o caminho vem no 1º argumento)
import sys, json, math, hashlib, urllib.request, ssl, os
ctx = ssl.create_default_context(cafile=os.environ.get('SSL_CERT_FILE'))
P = [('Svalbard, Longyearbyen', 78.223, 15.65), ('Ellesmere (Canadá)', 80.0, -85.0), ('Groenlândia, gelo central', 72.58, -38.46),
     ('Groenlândia, Ilulissat', 69.22, -51.10), ('Groenlândia, Kangerlussuaq', 67.01, -50.69), ('Islândia, planalto', 64.9, -18.5),
     ('Tibete, planalto', 33.0, 88.0), ('Antártida, Península', -64.8, -62.9), ('Antártida, Polo Sul', -89.9, 0.0),
     ('Geórgia do Sul', -54.28, -36.50), ('Kerguelen', -49.35, 70.22), ('Tristão da Cunha', -37.067, -12.31),
     ('Atlântico, 60 km de Cabo Frio', -23.4, -41.4), ('Atlântico, 5 km de Copacabana', -23.02, -43.17), ('Pacífico aberto', -20.0, -130.0),
     ('Lago Titicaca', -15.8, -69.4), ('Ilha da Trindade (BR)', -20.51, -29.32), ('Atol das Rocas', -3.86, -33.80),
     ('São Pedro e São Paulo', 0.917, -29.346), ('Lagoa dos Patos (meio)', -31.1, -51.2), ('Rio Amazonas (meio, Óbidos)', -1.92, -55.52),
     ('Alasca, Barrow', 71.29, -156.79), ('Sibéria, Yakutsk', 62.03, 129.73), ('Himalaia, K2', 35.88, 76.51)]
def t(lat, lon, z):
    n = 2 ** z; return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
res = {}
for nome, lat, lon in P:
    zs = {}
    for z in (12, 13, 14, 15, 16, 17, 18):
        x, y = t(lat, lon, z)
        b = urllib.request.urlopen(urllib.request.Request(f'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', headers={'User-Agent': 'atlas-auditoria'}), context=ctx, timeout=60).read()
        zs[z] = 'vazio' if hashlib.md5(b).hexdigest().startswith('f27d9de7f8') else len(b)
    real = max([z for z, v in zs.items() if v != 'vazio'] or [0]); prim = min([z for z, v in zs.items() if v == 'vazio'] or [99])
    res[nome] = dict(lat=lat, lon=lon, zooms=zs, ultimo_real=real, primeiro_vazio=prim)
    print(f'{nome:32s} último zoom com foto {real:2d}  primeiro "sem dados" {prim if prim < 99 else "-"}  ', {z: v for z, v in zs.items()}, flush=True)
json.dump(res, open(sys.argv[1], 'w'), ensure_ascii=False, indent=1)
