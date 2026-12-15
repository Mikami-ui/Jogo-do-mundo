// Blue Marble mostra o oceano aberto no centro do Ártico. Representar a
// banquisa da superfície do jogo na mesma posição no mapa e em órbita.
// É uma aproximação visual, sem pretender medir o limite diário do gelo.
import { smooth, hash2, lerp } from './geo.js';

export function withArcticIce(image) {
  const out=document.createElement('canvas');
  const w=out.width=image.naturalWidth, h=out.height=image.naturalHeight;
  const ctx=out.getContext('2d');
  ctx.drawImage(image,0,0);
  const band=ctx.getImageData(0,0,w,Math.ceil(h*7/180));
  const noise=(x,y)=>{
    const i=Math.floor(x),j=Math.floor(y);
    return lerp(lerp(hash2(i,j),hash2(i+1,j),x-i),
                lerp(hash2(i,j+1),hash2(i+1,j+1),x-i),y-j);
  };
  for(let x=0;x<w;x++) {
    const theta=2*Math.PI*((x+.5)/w-.5);
    for(let y=0;y<band.height;y++) {
      const d=180*(y+.5)/h;
      const a=d*Math.cos(theta), b=d*Math.sin(theta);
      const floe=noise(a*3,b*3)+.45*noise(a*9,b*9);
      const edge=4.7+1.5*(noise(a,b)-.5)+.7*(floe-.7);
      const t=(1-smooth(edge-.3,edge+.8,d))*(.5+.48*smooth(.28,.84,floe));
      const k=4*(y*w+x);
      for(let c=0;c<3;c++) band.data[k+c]=lerp(band.data[k+c],215+c*19,t);
    }
  }
  ctx.putImageData(band,0,0);
  return out;
}
