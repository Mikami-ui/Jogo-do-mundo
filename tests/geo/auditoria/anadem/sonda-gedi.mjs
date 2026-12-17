// Dentro do jogo: média do chão (heightAt) em cada célula do GEDI perto do jogador, com o relevo da prévia (misto) ou
// com ?relevo=atual. Também conta a fonte que carregou nos tiles de altitude e tira a foto na mesma posição.
import { createRequire } from 'module'; import http from 'http'; import fs from 'fs'; import path from 'path';
const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');
const [,, modo, probesF, OUT] = process.argv; // modo: misto | atual
const probes = JSON.parse(fs.readFileSync(probesF, 'utf8'));
const ROOT=process.env.SITE||'site', T={'.js':'text/javascript','.html':'text/html','.json':'application/json','.webp':'image/webp','.glb':'model/gltf-binary','.png':'image/png'};
const srv=http.createServer((q,s)=>{let u=decodeURIComponent(q.url.split('?')[0]); if(u.endsWith('/')) u+='index.html'; fs.readFile(ROOT+u,(e,d)=>{if(e){s.writeHead(404);s.end();return;} s.writeHead(200,{'content-type':T[path.extname(u)]||'application/octet-stream'}); s.end(d);});}).listen(8767);
const b = await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const ctx = await b.newContext({viewport:{width:915,height:412}, deviceScaleFactor:2, isMobile:true, hasTouch:true});
await ctx.addInitScript(() => { Object.defineProperty(navigator, 'deviceMemory', { get: () => 4 }); try { localStorage.setItem('atlas-anadem-br-jdm-settings', JSON.stringify({ quality: 'media', weather: 'clear', now: false, hour: 11, planes: false })); } catch (e) {} });
const p = await ctx.newPage(); const errs=[]; p.on('pageerror', e=>errs.push(e.message));
await p.goto('http://localhost:8767/teste-anadem-brasil/' + (modo === 'atual' ? '?relevo=atual' : '')); await p.waitForFunction(()=>window.__jdm, null, {timeout:120000});
const res = {};
for (const pr of probes) {
  const cells = JSON.parse(fs.readFileSync(pr.cells, 'utf8'));
  await p.evaluate(async (pr)=>{ await window.__jdm.go({n:pr.n, lat:pr.lat, lon:pr.lon, alt:null, spd:0}); }, pr);
  let calm=0; const t0=Date.now();
  while (Date.now()-t0<360000 && calm<3) { await p.waitForTimeout(1500);
    const st = await p.evaluate((pr)=>{ const J=window.__jdm, T=J.terrain; const g=T.heightAt(0,0); J.rig.pitch=pr.pitch; J.rig.yaw=pr.hd*Math.PI/180; J.player.vx=J.player.vy=J.player.vz=0; J.player.x=0; J.player.z=0; if (g.ok) J.player.y=g.h+pr.up; return {L:T.loading}; }, pr);
    calm = st.L<=3 ? calm+1 : 0; }
  await p.waitForTimeout(1500);
  await p.screenshot({path:`${OUT}/${modo}-${pr.f}.png`});
  const r = await p.evaluate(([cells])=>{ const J=window.__jdm, F=J.frame, T=J.terrain, out=[];
    for (const [la, lo, g, dlo, dla] of cells) { let s=0, n=0, tot=0;
      for (let a=-0.5+1/60; a<0.5; a+=1/30) for (let o=-0.5+1/60; o<0.5; o+=1/30) { tot++; const q=F.toLocal(la+a*dla, lo+o*dlo); const h=T.heightAt(q.x,q.z); if (h.ok && h.z>=13 && !h.water) { s+=h.h; n++; } }
      out.push([la, lo, g, n/tot>0.8 ? s/n : null, n/tot]); }
    const src={}; for (const e of T.elev.map.values()) if (e.data && e.z>=12) src[e.z+':'+e.src]=(src[e.z+':'+e.src]||0)+1;
    return {cells: out, src}; }, [cells]);
  res[pr.f] = r; console.log(modo, pr.f, JSON.stringify(r.src), 'células com chão carregado:', r.cells.filter(c=>c[3]!=null).length, '/', cells.length);
}
fs.writeFileSync(`${OUT}/sonda-gedi-${modo}.json`, JSON.stringify(res));
console.log('erros', JSON.stringify(errs.slice(0,3)));
await b.close(); srv.close();
