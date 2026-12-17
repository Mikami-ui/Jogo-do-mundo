# Auditoria das imagens de satélite (Esri World Imagery e Sentinel-2 cloudless da EOX) em lugares do Brasil e do mundo:
# data, resolução, precisão de posição e satélite da foto de cada lugar (consulta "identify" do próprio serviço da Esri),
# até que zoom existe foto de verdade (a Esri devolve uma imagem padrão "sem dados", 2521 bytes, onde não tem) e se o
# Sentinel-2 responde. Saída: meta.json
import json, math, ssl, os, hashlib, urllib.request, urllib.parse, datetime
ctx = ssl.create_default_context(cafile=os.environ.get('SSL_CERT_FILE'))
HERE = os.path.dirname(os.path.abspath(__file__))
LUGARES = [
 ('São Paulo, Av. Paulista', -23.5613, -46.6560), ('Rio, Copacabana', -22.9711, -43.1863), ('Brasília, Esplanada', -15.7998, -47.8645),
 ('Belém, Ver-o-Peso', -1.4530, -48.5040), ('Manaus, Teatro Amazonas', -3.1303, -60.0234), ('Porto Alegre, centro', -30.0277, -51.2287),
 ('Recife, Boa Viagem', -8.1180, -34.8970), ('Salvador, Pelourinho', -12.9714, -38.5100), ('Curitiba, centro', -25.4284, -49.2733),
 ('Fortaleza, Beira-Mar', -3.7250, -38.4950), ('Cruzeiro do Sul (AC)', -7.6310, -72.6720), ('Amazônia, Humaitá (mata)', -7.60, -63.20),
 ('Pantanal, Poconé', -16.70, -56.70), ('Caatinga (BA)', -9.25, -40.75), ('Chapada dos Veadeiros', -14.13, -47.52),
 ('Fernando de Noronha', -3.8547, -32.4245), ('Bonito (MS)', -21.1290, -56.4900),
 ('Nova York, Times Square', 40.7580, -73.9855), ('Paris, Torre Eiffel', 48.8584, 2.2945), ('Tóquio, Shibuya', 35.6595, 139.7005),
 ('Zermatt (Alpes)', 46.0207, 7.7491), ('Grand Canyon', 36.0570, -112.1400), ('Saara (Argélia)', 22.785, 5.523),
 ('Lagos (Nigéria)', 6.4541, 3.3947), ('Mumbai', 19.0760, 72.8777), ('Sydney, Ópera', -33.8568, 151.2153),
 ('Reykjavík', 64.1466, -21.9426), ('Everest, acampamento base', 28.0026, 86.8528), ('Buenos Aires', -34.6037, -58.3816),
 ('Cidade do México', 19.4326, -99.1332), ('Gizé, pirâmides', 29.9792, 31.1342), ('Malawi (rural)', -13.25, 34.30),
 ('Nuuk (Groenlândia)', 64.1814, -51.6941)]
ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer'
S2 = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/g/{z}/{y}/{x}.jpg'
SEM_DADOS = 'f27d9de7f8'  # md5 (10) da imagem "Map data not yet available" da Esri
def get(u):
    r = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'atlas-auditoria'}), context=ctx, timeout=60)
    return r.status, r.read()
def tile(lat, lon, z):
    n = 2 ** z; return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
def meta(lat, lon):
    d = 0.0006  # janela de ~130 m em 256 px: escala do zoom 19
    q = dict(geometry=f'{lon},{lat}', geometryType='esriGeometryPoint', sr=4326, layers='all', tolerance=0,
             mapExtent=f'{lon-d},{lat-d},{lon+d},{lat+d}', imageDisplay='256,256,96', returnGeometry='false', f='json')
    _, b = get(ESRI + '/identify?' + urllib.parse.urlencode(q)); res = json.loads(b)['results']
    best = None
    for r in res:
        a = r['attributes']
        if 'SRC_DATE' not in a: continue  # a camada "SRC_*" é a que traz a resolução de amostragem
        k = (int(a.get('MaxMapLevel') or 0), int(a.get('DrawOrder') or 0))
        if best is None or k > best[0]: best = (k, a)
    a = best[1]
    data = a.get('SRC_DATE') if a.get('SRC_DATE') not in (None, 'Null') else None
    return dict(data=data, res_m=float(a['SRC_RES']), amostra_m=float(a['SAMP_RES']), precisao_m=float(a['SRC_ACC']),
                sensor=a.get('SRC_DESC'), fonte=a.get('NICE_DESC'), nome=a.get('NICE_NAME'), zoom_max_meta=int(a['MaxMapLevel']))
def zooms(lat, lon):
    out = {}
    for z in (19, 18, 17, 16, 15):
        x, y = tile(lat, lon, z); st, b = get(f'{ESRI}/tile/{z}/{y}/{x}')
        out[z] = 'sem dados' if hashlib.md5(b).hexdigest()[:10] == SEM_DADOS else len(b)
    return out
res = {}
for nome, lat, lon in LUGARES:
    m = meta(lat, lon); zs = zooms(lat, lon)
    real = [z for z, v in zs.items() if v != 'sem dados']
    x, y = tile(lat, lon, 15)
    try: st, b = get(S2.format(z=15, x=x, y=y)); s2 = len(b)
    except Exception as e: s2 = str(e)
    idade = None
    if m['data']:
        dt = datetime.date(int(m['data'][:4]), int(m['data'][4:6]), int(m['data'][6:8])); idade = round((datetime.date(2026, 12, 17) - dt).days / 365.25, 1)
    res[nome] = dict(lat=lat, lon=lon, **m, idade_anos=idade, zooms=zs, zoom_real=max(real) if real else None, s2_z15_bytes=s2)
    print(f"{nome:28s} {m['data'] or '—':8s} {idade if idade is not None else '—':>5} anos | res {m['res_m']:5} m precisão {m['precisao_m']:6} m | {m['sensor']:22s} | zoom real até {res[nome]['zoom_real']} {zs} | S2 {s2}", flush=True)
json.dump(res, open(os.path.join(HERE, 'meta.json'), 'w'), ensure_ascii=False, indent=1)
