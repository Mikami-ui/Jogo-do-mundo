// Open-Meteo informa a direção DE ONDE sopra o vento. Na base local do
// Atlas, +X é leste e +Z é sul. Alturas de pressão são aproximadas.
export const levels=[850,500,250];
const heights=[1500,5500,10400];
const cover=['cloud_cover_low','cloud_cover_mid','cloud_cover_high'];
export const windFields=levels.flatMap(p=>['wind_speed_'+p+'hPa','wind_direction_'+p+'hPa']);
export const orbitalFields=[...windFields,...cover].join(',');
const rad=Math.PI/180;
export function windVector(speed,direction) {
  if(!Number.isFinite(speed)||speed<0||speed>150) return null;
  if(speed===0) return {x:0,z:0};
  if(!Number.isFinite(direction)||direction<0||direction>360) return null;
  return {x:-speed*Math.sin(direction*rad),z:speed*Math.cos(direction*rad)};
}
export function windProfile(row,i) {
  const h=row?.hourly,units=row?.hourly_units;
  return levels.map((level,k)=>{
    const field=windFields[k*2],speed=h?.[field]?.[i],unit=units?.[field];
    if(!Number.isFinite(speed)||!['km/h','m/s'].includes(unit)) return null;
    return windVector(unit==='km/h'?speed/3.6:speed,h?.[windFields[k*2+1]]?.[i]);
  });
}
export function localWind(profile,alt) {
  if(!profile||!Number.isFinite(alt)) return null;
  const i=alt<=heights[1]?0:1;
  const t=Math.max(0,Math.min(1,(alt-heights[i])/(heights[i+1]-heights[i])));
  const a=profile[i],b=profile[i+1];
  if(!a||!b) return t<=.5?a:b;
  return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t};
}

// A casca orbital é única. Ponderar pelo quanto cada andar está coberto.
// Guardar o vetor em coordenadas cartesianas da esfera para que os extremos
// de longitude e os polos se encontrem sem interpolar ângulos de bússola.
export function orbitalWind(row,point) {
  const time=row?.hourly?.time?.[0]*1000;
  if(!Number.isFinite(time)) return null;
  const profile=windProfile(row,0);
  let east=0,north=0,total=0;
  for(let i=0;i<profile.length;i++){
    const v=profile[i],c=row.hourly[cover[i]]?.[0];
    if(!v||!Number.isFinite(c)||c<=0||c>100) continue;
    east+=v.x*c;north-=v.z*c;total+=c;
  }
  if(!total) return null;
  east/=total;north/=total;
  const lat=point.lat*rad,lon=point.lon*rad;
  return {time,v:[-east*Math.sin(lon)-north*Math.sin(lat)*Math.cos(lon),
    east*Math.cos(lon)-north*Math.sin(lat)*Math.sin(lon),north*Math.cos(lat)]};
}
