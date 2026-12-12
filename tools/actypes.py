#!/usr/bin/env python3
# Gera assets/actypes.bin: código do transponder (hex ICAO) → modelo do avião, só para os modelos que o jogo desenha
# de jeito próprio (jatos comerciais, regionais, executivos, cargueiros, militares). Serve para a OpenSky, que não diz o
# modelo, e para buscar por modelo (A380, 747…) entre os aviões do mundo inteiro.
# Fonte: banco de aeronaves mantido por Mictronics, no formato do tar1090-db:
#   https://github.com/wiedehopf/tar1090-db/raw/refs/heads/csv/aircraft.csv.gz
# Uso: python3 tools/actypes.py aircraft.csv.gz tipos.json   (tipos.json: {"A388": "a380", ...} = modelo → família)
# Formato (depois de descomprimir com gzip): "ACT1", n (2 bytes), n códigos de 4 letras; depois, em ordem de hex,
# (diferença para o hex anterior em varint, índice do modelo em 1 byte).
import gzip, json, struct, sys
KEEP = set('narrow b737 b757 a220 regional bae146 rear biz b767 b777 b787 a330 a350 trijet jumbo quad a380 beluga airlifter c390 c130 prop fighter'.split())
src, tj = sys.argv[1], sys.argv[2]
T = {k: v for k, v in json.load(open(tj)).items() if v in KEEP}
rows = {}
for line in gzip.open(src, 'rt', errors='ignore'):
    f = line.split(';')
    if len(f) > 2 and f[2] in T:
        try: rows[int(f[0], 16)] = f[2]
        except ValueError: pass
codes = sorted(set(rows.values()))
assert len(codes) < 256
idx = {c: i for i, c in enumerate(codes)}
out = bytearray(b'ACT1') + struct.pack('<H', len(codes)) + b''.join(c.ljust(4).encode() for c in codes)
prev = 0
for h in sorted(rows):
    d = h - prev; prev = h
    while d >= 128: out.append((d & 127) | 128); d >>= 7
    out.append(d); out.append(idx[rows[h]])
gz = gzip.compress(bytes(out), 9, mtime=0)
open('assets/actypes.bin', 'wb').write(gz)
print(len(rows), 'aviões,', len(codes), 'modelos,', len(out), 'bytes →', len(gz), 'comprimido')
