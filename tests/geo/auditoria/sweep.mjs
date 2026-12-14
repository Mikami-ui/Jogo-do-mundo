// Caixas de teste em metros. Comprimento, largura, altura, entre-eixos,
// balanço dianteiro, distância entre pino e eixo do semirreboque.
export const vehicles={
  auto:[4.5,1.85,1.5,2.7,.9], pickup:[5.5,2,1.9,3.3,1],
  van:[6,2.1,2.8,3.6,1.1], truck:[12,2.6,4.4,6,1.5],
  bus:[13,2.6,4.2,6.5,2.6], trailer:[19,2.6,4.4,3.8,1.5,10],
  long:[28,2.6,4.4,4.1,1.5,17]
};
export function sweep(model,R,angle=Math.PI/2) {
  const [length,w,,wheel,nose,tow]=vehicles[model], half=w/2+.25;
  const front=wheel+nose, back=length-front;
  const steps=Math.ceil(angle*R/.05);
  let min=Infinity,max=0,heading=0,articulation=0;
  // O eixo motriz (pino) segue o arco. Integração do eixo rebocado sem deriva.
  // Para o raio interno, incluir a projeção sobre a lateral, além dos cantos.
  function box(x,z,yaw,a,b) {
    const X=x*Math.cos(yaw)+z*Math.sin(yaw),Z=z*Math.cos(yaw)-x*Math.sin(yaw);
    min=Math.min(min,Math.hypot(Math.max(0,X-b,-X-a),Math.max(0,Math.abs(Z)-half)));
    max=Math.max(max,Math.hypot(Math.max(Math.abs(X+a),Math.abs(X-b)),Math.abs(Z)+half));
  }
  for(let i=0;i<=steps;i++) {
    const t=i*angle/steps, x=R*Math.sin(t),z=-R*Math.cos(t);
    if(tow) {
      if(i) heading+=R*angle/steps*Math.sin(t-.5*angle/steps-heading)/tow;
      articulation=Math.max(articulation,t-heading);
      box(x,z,heading,0,back);
    }
    box(x,z,t,front,tow?1:back);
  }
  return {min,max,width:max-min,steer:Math.atan(wheel/R),articulation,heading};
}
