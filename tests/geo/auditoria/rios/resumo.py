import json, sys, numpy as np, collections
R=[json.loads(l) for l in open(sys.argv[1]) if '"cls"' in l]
g=collections.defaultdict(list); seg=collections.Counter(); segp=collections.Counter()
for r in R:
    k=r['rank']; seg[k]+=1
    if r['width'] and r['frac_poly']>=0.5 and r['n']>=3:
        segp[k]+=1; g[(r['reg'],r['name'] or ('#',r['reg'],len(g)),k)].append(r['width'])
by=collections.defaultdict(list)
for (reg,n,k),v in g.items(): by[k].append(float(np.median(v)))
for k in ('r6','r8','r9','r12','canal','stream'):
    v=np.array(by.get(k,[]))
    print(f"{k:6s} rios {len(v):3d} | " + ('p10 %4.0f p25 %4.0f med %4.0f p75 %4.0f p90 %4.0f'%tuple(np.percentile(v,[10,25,50,75,90])) if len(v) else '-') + f" | trechos com contorno {segp[k]}/{seg[k]}")
