# alturas do GlobalBuildingAtlas × altura medida no mapa (Overture/OSM) × o chute atual do jogo (pela área)
import json, math, sys, numpy as np
sys.path.insert(0, '.'); import gba
from shapely import wkb, points, STRtree
OV = json.load(open('ov.json'))
def chute(a): return 3.1 if a < 45 else 3.9 if a < 170 else 6.0 if a < 500 else 8.5
res = {}
for nome, C in OV.items():
    z, tx, ty = C['tile']; n = 2 ** z
    lon0, lon1 = tx / n * 360 - 180, (tx + 1) / n * 360 - 180
    lat1 = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * ty / n)))); lat0 = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (ty + 1) / n))))
    t, fn, sel = gba.le(lon0, lat0, lon1, lat1)
    G = [wkb.loads(g) for g in t.column('geometry').to_pylist()]; H = t.column('height').to_numpy(zero_copy_only=False); S = t.column('source').to_pylist()
    tree = STRtree(G)
    B = C['b']; P = points([[b[1], b[0]] for b in B])
    pi, gi = tree.query(P, predicate='within')
    hg = np.full(len(B), np.nan); hg[pi] = H[gi]
    true = np.array([b[3] if b[3] > 0 else (b[4] * 3.1 + 1 if b[4] > 0 else np.nan) for b in B]); area = np.array([b[2] for b in B])
    ch = np.array([chute(a) for a in area]); has = ~np.isnan(true); m = has & ~np.isnan(hg)
    r = {'n': len(B), 'gba_blocos': len(sel), 'gba_predios': t.num_rows, 'com_gba': float((~np.isnan(hg)).mean()), 'com_altura_mapa': float(has.mean()), 'sem_altura_com_gba': float((~has & ~np.isnan(hg)).sum() / max((~has).sum(), 1))}
    for nm, sel_ in (('todos', m), ('baixos<12', m & (true < 12)), ('altos>=12', m & (true >= 12)), ('altos>=30', m & (true >= 30))):
        if sel_.sum() < 5: continue
        e_g = hg[sel_] - true[sel_]; e_c = ch[sel_] - true[sel_]
        r[nm] = {'n': int(sel_.sum()), 'gba_mae': round(float(np.median(np.abs(e_g))), 1), 'gba_vies': round(float(np.median(e_g)), 1), 'chute_mae': round(float(np.median(np.abs(e_c))), 1),
                 'gba_r': round(float(np.corrcoef(hg[sel_], true[sel_])[0, 1]), 2) if sel_.sum() > 5 else None, 'gba_rel_mediana': round(float(np.median(hg[sel_] / true[sel_])), 2)}
    # cidade sem altura: distribuição do que o GBA daria
    nh = ~has & ~np.isnan(hg) & (area > 400)
    if nh.sum(): r['sem_altura_>400m2_gba_p50_p90_max'] = [round(float(np.percentile(hg[nh], q)), 1) for q in (50, 90, 100)]
    res[nome] = r; print(nome, json.dumps(r, ensure_ascii=False), flush=True)
json.dump(res, open('valida.json', 'w'), ensure_ascii=False, indent=1)
