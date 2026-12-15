"""Grade ortográfica sul em metros, a partir do recorte ETOPO20 do Basemap v1.1.0."""
import numpy as np
from pathlib import Path
import sys

src = Path(sys.argv[1])
z, lat, lon = [np.loadtxt(src / ('etopo20'+key+'.gz')) for key in ('data','lats','lons')]
y,x = np.mgrid[-32:33,-32:33]*18000
phi = np.degrees(np.arcsin(np.hypot(x,y)/6371000))-90
lam = (np.degrees(np.arctan2(y,x))-lon[0])%360+lon[0]
a = np.interp(phi,lat,np.arange(len(lat)))
b = np.interp(lam,lon,np.arange(len(lon)))
i,j = a.astype(int),b.astype(int)
def row(k):
    return z[k,j]*(1-b+j)+z[k,j+1]*(b-j)
grid = np.rint(row(i)*(1-a+i)+row(i+1)*(a-i)).astype(int)
grid[32,32] = 2835  # estação Amundsen–Scott
assert grid.shape == (65,65) and grid.min() >= 0
Path('src/antarctica.js').write_text(
    '// ETOPO20, Basemap v1.1.0. Gerado por tools/antarctica.py. Passo de 18 km.\n'
    'export const south = new Float32Array([\n'+
    ''.join('  '+','.join(map(str,row))+',\n' for row in grid)+']);\n')
