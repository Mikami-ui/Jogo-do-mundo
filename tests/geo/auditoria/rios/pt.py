import sys, math, json; sys.path.insert(0, sys.argv[1]); import lib
# acha um ponto no meio de um trecho do rio (por nome) num tile z12, e a direção dele
lat, lon, nome = float(sys.argv[2]), float(sys.argv[3]), sys.argv[4]
z=12; n=2**z; x=int((lon+180)/360*n); y=int((1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n)
best=None
for dx in (-1,0,1):
  for dy in (-1,0,1):
    t=lib.omt_tile(z,x+dx,y+dy); L=t.get('waterway',{}); ext=L.get('extent',4096)
    for f in L.get('features',[]):
      if f['properties'].get('name')!=nome: continue
      g=f['geometry']; lines=[g['coordinates']] if g['type']=='LineString' else g['coordinates']
      for ln in lines:
        for i in range(1,len(ln)):
          a=lib.omt_lonlat(z,x+dx,y+dy,ext,ln[i-1][0],ext-ln[i-1][1])[::-1]; b=lib.omt_lonlat(z,x+dx,y+dy,ext,ln[i][0],ext-ln[i][1])[::-1]
          m=((a[0]+b[0])/2,(a[1]+b[1])/2); d=math.hypot((m[0]-lon)*math.cos(math.radians(lat)),m[1]-lat)
          if best is None or d<best[0]:
            hd=math.degrees(math.atan2((b[0]-a[0])*math.cos(math.radians(lat)),b[1]-a[1]))%360
            best=(d,m,hd)
print(json.dumps({'lat':round(best[1][1],5),'lon':round(best[1][0],5),'hd':round(best[2]),'dist_km':round(best[0]*111,2)}))
