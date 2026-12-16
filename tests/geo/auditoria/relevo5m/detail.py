import math,io,urllib.request,numpy as np,sys,ssl
from PIL import Image
from scipy.ndimage import zoom
ctx=ssl.create_default_context(cafile='/root/.ccr/ca-bundle.crt')
def get(z,x,y):
    b=urllib.request.urlopen(urllib.request.Request(f'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp',headers={'User-Agent':'curl/8'}),context=ctx).read()
    a=np.asarray(Image.open(io.BytesIO(b)).convert('RGB')).astype(np.float64)
    return a[...,0]*256+a[...,1]+a[...,2]/256-32768, len(b)
def tile(la,lo,z):
    n=2**z; return int((lo+180)/360*n), int((1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*n)
for nome,la,lo in [('Zermatt',46.0186,7.7468),('Yosemite',37.7456,-119.5936),('Snowdon',53.0685,-4.0763),('Dolomitas',46.6186,12.3034)]:
    x,y=tile(la,lo,14)
    e14,b14=get(14,x,y)
    e13,b13=get(13,x//2,y//2)
    q=e13[(y%2)*256:(y%2)*256+256,(x%2)*256:(x%2)*256+256]
    up=zoom(q,2,order=1)
    d=e14-up
    e15s=[]
    # z15 vs z14
    e15,b15=get(15,2*x,2*y); q2=e14[:256,:256]; d2=e15-zoom(q2,2,order=1)
    px=40075016.7*math.cos(math.radians(la))/2**14/512
    print(f'{nome}: px14={px:.2f}m  z14-z13up RMS={d.std():.2f}m max={abs(d).max():.1f}  | z15-z14up RMS={d2.std():.2f}  bytes z13={b13} z14={b14}')
