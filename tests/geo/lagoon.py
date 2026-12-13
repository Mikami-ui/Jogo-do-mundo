"""Reproject a NASA Blue Marble and GSHHG sample, Lagoa dos Patos, tile 7/45/75."""
import gzip, sys, io
from zipfile import ZipFile
import numpy as np
from PIL import Image
from pathlib import Path

def sample(wheel):
    with ZipFile(wheel) as z:
        mask = np.frombuffer(gzip.decompress(z.read('mpl_toolkits/basemap_data/lsmask_5min_f.bin')), dtype='uint8').reshape(2160,4320)
        photo = Image.open(io.BytesIO(z.read('mpl_toolkits/basemap_data/bmng.jpg'))).convert('RGB')
    def coords(x,y,zoom):
        p=(np.arange(256)+0.5)/256
        lat = np.arctan(np.sinh(np.pi*(1-2*(y+p)/2**zoom)))
        return (x+p)/2**zoom, 0.5-lat/np.pi
    u,v = coords(45,75,7)
    image = photo.transform((256,256),Image.Transform.EXTENT,
        (u.min()*photo.width,v.min()*photo.height,u.max()*photo.width,v.max()*photo.height),Image.Resampling.BILINEAR)
    u,v = coords(11,18,5)
    sea = mask[((1-v)*2160).astype(int)[:,None],(u*4320).astype(int)]
    return image.tobytes()+np.array([1,0,3],dtype='uint8')[sea].tobytes()
