"""python tools/climate.py /path/to/kgcpy-1.1.8-py3-none-any.whl (numpy, Pillow).
Gera uma grade de 0,5° com a classe de terra predominante em blocos de 18x18.
Fonte: Rubel et al. (2016), doi:10.1127/metz/2016/0816, via kgcpy 1.1.8.
"""
from base64 import b64encode
from hashlib import sha256
from io import BytesIO
from itertools import groupby
from pathlib import Path
import sys
from zipfile import ZipFile

import numpy as np
from PIL import Image

wheel = Path(sys.argv[1]).read_bytes()
if sha256(wheel).hexdigest() != '8c02fe07a11d2d41b3c08394c3dea260e004c47458d57a26f07f491f09d45576':
    raise ValueError('Esperado kgcpy 1.1.8, wheel oficial do PyPI')
with ZipFile(BytesIO(wheel)) as z:
    license_text = z.read('kgcpy-1.1.8.dist-info/LICENSE.txt').decode()
    grid = np.asarray(Image.open(BytesIO(z.read('kgcpy/kmz_int_reshape.png'))))

cells = np.zeros((360, 720), dtype=np.uint8)
for j, row in enumerate(grid.reshape(360, 18, 12960)):
    # Classes originais de kg_zoneNum.csv, 32 = oceano. Não apagar ilhas pequenas.
    blocks = row.reshape(18, 720, 18)
    counts = np.stack([(blocks == k).sum((0, 2)) for k in range(1, 32)])
    cells[j] = np.where(counts.max(0), counts.argmax(0) + 1, 0)
runs = bytearray()
for value, group in groupby(cells.flat):
    length = len(list(group))
    while length:
        size = min(length, 255)
        runs.extend((size, value))
        length -= size

Path('src/climate-data.js').write_text(
    '/*! Köppen–Geiger, kgcpy 1.1.8, Rubel et al. (2016), doi:10.1127/metz/2016/0816\n'
    + license_text + '\n*/\n// Gerado por tools/climate.py. Pares (comprimento, classe).\n'
    + "export const runs = '" + b64encode(runs).decode() + "';\n")
