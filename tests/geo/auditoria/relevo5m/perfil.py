import math,io,urllib.request,ssl,json,numpy as np
from PIL import Image
from functools import lru_cache
ctx=ssl.create_default_context(cafile='/root/.ccr/ca-bundle.crt')
@lru_cache(None)
def get(z,x,y):
    b=urllib.request.urlopen(urllib.request.Request(f'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp',headers={'User-Agent':'curl/8'}),context=ctx).read()
    a=np.asarray(Image.open(io.BytesIO(b)).convert('RGB')).astype(np.float64)
    return a[...,0]*256+a[...,1]+a[...,2]/256-32768
def h(z,la,lo):
    n=2**z*512; X=(lo+180)/360*n-0.5; Y=(1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*n-0.5
    i,j=int(math.floor(X)),int(math.floor(Y)); tx,ty=X-i,Y-j
    def p(a,b): return get(z,a//512,b//512)[b%512,a%512]
    return (p(i,j)*(1-tx)+p(i+1,j)*tx)*(1-ty)+(p(i,j+1)*(1-tx)+p(i+1,j+1)*tx)*ty
out={}
for nome,la,lo,hd in [('gornergrat',45.9836,7.7846,250),('yosemite',37.7300,-119.6330,350)]:
    rows=[]
    for side in (-100,0,100):   # três linhas paralelas de 1 km na direção da câmera
        a=math.radians(hd); px,py=math.cos(a),-math.sin(a)
        for d in range(0,1001,2):
            e=math.sin(a)*d+px*side; n_=math.cos(a)*d+py*side
            L=la+n_/111320; O=lo+e/(111320*math.cos(math.radians(la)))
            rows.append([d,side,h(12,L,O),h(13,L,O),h(14,L,O),h(16,L,O)])
    R=np.array(rows); ref=R[:,5]
    st={k:float(np.sqrt(np.mean((R[:,c]-ref)**2))) for k,c in (('base19m',2),('10m',3),('5m',4))}
    st.update({k+'_max':float(np.max(abs(R[:,c]-ref))) for k,c in (('base19m',2),('10m',3),('5m',4))})
    # declividade: rugosidade (desvio da segunda diferença) — quanto do relevo fino cada um mostra
    for k,c in (('10m',3),('5m',4),('ref',5)):
        m=R[:,1]==0; v=R[m,c]; st['rug_'+k]=float(np.std(np.diff(v,2)))
    out[nome]={'stats':st,'prof':R[R[:,1]==0][:,[0,3,4,5]].tolist()}
    print(nome,{k:round(v,2) for k,v in st.items()})
json.dump(out,open('perfil.json','w'))
