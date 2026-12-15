# Varredura rápida Terrarium × Mapterhorn em muitos lugares (6×6 km, grade de 20 m), procurando defeitos da fonte:
# água ao nível do mar que sobe no Mapterhorn (como a baía de Sydney), picos/buracos isolados, costuras retas entre
# fontes e viés. Uso: python varredura.py LUGARES.json [CACHE]  (LUGARES = {"nome": [lat, lon], ...})
# Gera scan-LUGARES.json e um relevo sombreado lado a lado por lugar (hs-*.png).
import sys, json, math, numpy as np
ARG=sys.argv[1] if len(sys.argv)>1 else "lugares.json"
import os
HERE=os.path.dirname(os.path.abspath(__file__))
src=open(os.path.join(HERE,'relevo_real.py')).read()
CACHE=sys.argv[2] if len(sys.argv)>2 else 'cache-dem'
sys.argv=['x',CACHE,'saida']
exec(src.split("WORLD = {")[0]+src.split("SOURCES = ['Terrarium', 'Mapterhorn', 'Copernicus']")[1].split("def main():")[0])
from scipy import ndimage as ND
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from matplotlib.colors import LightSource
_tile=tile
def tile(s,tx,ty):
    try: return _tile(s,tx,ty)
    except Exception as ex:
        if '404' in str(ex): return np.zeros((TILE_SRC[s]['n'],)*2)
        raise
P=json.load(open(ARG))
out={}; LS=LightSource(315,45)
for name,(la,lo) in P.items():
    try:
        st=20; half=3000; d=np.arange(-half,half,st)
        E_,N_=np.meshgrid(d,-d); LA=la+N_/111320; LO=lo+E_/(111320*math.cos(math.radians(la)))
        T=sample_tiles('Terrarium',LA,LO); M=sample_tiles('Mapterhorn',LA,LO)
        land=(T>1)&(M>1)
        # água: Terrarium plana perto de 0 (janela 5x5 inteira entre -0.6 e 0.6)
        tw=ND.minimum_filter(T,5)>-0.6; tw&=ND.maximum_filter(T,5)<0.6
        wet_up=(tw&(M>1.5)); 
        # picos/buracos isolados: desvio da mediana 5x5 maior que 40 m, comparado com a Terrarium
        sp=lambda A:int((np.abs(A-ND.median_filter(A,5))>40).sum())
        # costuras retas: salto médio de (M-T) entre colunas/linhas vizinhas, só onde há terra nos dois lados
        D=np.where(land,M-T,np.nan)
        cj=np.nanmean(np.diff(D,axis=1),axis=0); rj=np.nanmean(np.diff(D,axis=0),axis=1)
        seam=float(np.nanmax(np.abs(np.concatenate([cj,rj])))) if land.mean()>0.05 else 0.0
        r=dict(terra=round(float(land.mean()),2), vies=round(float(np.median((M-T)[land])),1) if land.any() else None,
               agua_T=round(float(tw.mean()),3), agua_subiu=round(float(wet_up.mean()),4), agua_subiu_max=round(float(M[wet_up].max()),1) if wet_up.any() else 0,
               picos_M=sp(M), picos_T=sp(T), costura=round(seam,2), M_min=round(float(M.min()),1), M_max=round(float(M.max()),1), T_min=round(float(T.min()),1), T_max=round(float(T.max()),1))
        out[name]=r; print(name, json.dumps(r,ensure_ascii=False), flush=True)
        fig,ax=plt.subplots(1,2,figsize=(10,5))
        for a,A,t in zip(ax,[T,M],['Terrarium','Mapterhorn']):
            a.imshow(LS.hillshade(A,vert_exag=2,dx=st,dy=st),cmap='gray'); w=np.ma.masked_where(~(A<0.6),A); a.imshow(w*0,cmap='Blues',alpha=0.35,vmin=-1,vmax=1); a.set_title(f'{name} · {t}',fontsize=9); a.axis('off')
        plt.tight_layout(); plt.savefig('hs-'+name.replace('/','-')+'.png',dpi=55); plt.close()
    except Exception as ex:
        print(name,'ERRO',str(ex)[:120], flush=True); out[name]={'erro':str(ex)[:200]}
json.dump(out,open('scan-'+ARG,'w'),ensure_ascii=False,indent=1)
