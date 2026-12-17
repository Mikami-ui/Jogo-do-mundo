# Arquivo Parquet pequeno no formato do GlobalBuildingAtlas LoD1 do Source Cooperative (mesmas colunas, ZSTD, PLAIN,
# estatísticas min/max por grupo), para testar src/gba.js sem rede: tests/geo/predios.test.mjs.
# 3 grupos de 4 linhas, ordenados no espaço como o original: dois perto de (-48,63; -26,99) e um longe (-48,50; -26,90).
import pyarrow as pa, pyarrow.parquet as pq, sys
def caixa(x, y, w, h): return {'xmin': x, 'ymin': y, 'xmax': x + w, 'ymax': y + h}
L = [  # (altura, caixa)
    (30.0, caixa(-48.6300, -26.9900, 0.0004, 0.0004)),   # torre: 30 m no GBA
    (6.0, caixa(-48.6300, -26.9900, 0.0010, 0.0010)),    # caixa maior em volta da torre (quadra): perde para a menor
    (9.0, caixa(-48.6290, -26.9890, 0.0002, 0.0002)),    # baixo
    (12.0, caixa(-48.6280, -26.9880, 0.0002, 0.0002)),   # no limite da regra
    (50.0, caixa(-48.6270, -26.9870, 0.0003, 0.0003)),
    (2.0, caixa(-48.6260, -26.9860, 0.0001, 0.0001)),
    (11.9, caixa(-48.6250, -26.9850, 0.0002, 0.0002)),
    (80.0, caixa(-48.6240, -26.9840, 0.0004, 0.0004)),
    (99.0, caixa(-48.5000, -26.9000, 0.0004, 0.0004)),   # grupo longe: não deve ser lido para a célula de perto
    (99.0, caixa(-48.4990, -26.8990, 0.0004, 0.0004)),
    (99.0, caixa(-48.4980, -26.8980, 0.0004, 0.0004)),
    (99.0, caixa(-48.4970, -26.8970, 0.0004, 0.0004)),
]
n = len(L)
t = pa.table({
    'source': pa.array(['google'] * n), 'id': pa.array([f'b{i}' for i in range(n)]),
    'height': pa.array([h for h, _ in L], pa.float64()), 'var': pa.array([0.5] * n, pa.float64()), 'region': pa.array(['BRA'] * n),
    'bbox': pa.array([b for _, b in L], pa.struct([('xmin', pa.float64()), ('ymin', pa.float64()), ('xmax', pa.float64()), ('ymax', pa.float64())])),
    'geometry': pa.array([b'\x01\x03\x00\x00\x00' + bytes(40)] * n, pa.binary()),
})
pq.write_table(t, sys.argv[1], row_group_size=4, compression='zstd', use_dictionary=False, write_statistics=True)
