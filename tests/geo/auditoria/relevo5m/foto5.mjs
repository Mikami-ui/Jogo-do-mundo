import { createRequire } from 'module'; import fs from 'fs'; const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');
const poses = JSON.parse(process.argv[2]);
const b = await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const ctx = await b.newContext({viewport:{width:915,height:412}, deviceScaleFactor:2, isMobile:true, hasTouch:true});
await ctx.addInitScript(() => { window.ATLAS_RELEVO5M = 1; try { localStorage.setItem('jdm-settings', JSON.stringify({ quality: 'media', season: 'summer', weather: 'clear', now: false, hour: 11, planes: false })); } catch (e) {} });
const p = await ctx.newPage(); const errs=[]; p.on('pageerror', e=>errs.push(e.message));
await p.goto('http://localhost:8765/index.html?relevo=10m'); await p.waitForFunction(()=>window.__jdm, null, {timeout:120000});
const hold = async (s, want) => { let calm=0; const t0=Date.now();
  while (Date.now()-t0<400000 && calm<3) { await p.waitForTimeout(1000);
    const st = await p.evaluate(([s,want])=>{ const J=window.__jdm, T=J.terrain, F=J.frame; const q=F.toLocal(s.lat,s.lon); const g=T.heightAt(q.x,q.z);
      J.rig.pitch=s.pitch; J.rig.yaw=s.hd*Math.PI/180; J.player.vx=J.player.vy=J.player.vz=0; J.player.x=q.x; J.player.z=q.z; if (g.ok) J.player.y=g.h+s.up;
      let fl=0; for (const e of T.elev.map.values()) if (e.fine && (e.fine.st==='loading'||e.fine.st==='idle')) fl++; const m=T.fineMem();
      return {L:T.loading, fl, m}; }, [s,want]);
    const ok = st.L<=2 && st.fl===0 && st.m.n>0 && (want===5 ? st.m.t5===st.m.n : st.m.t5===0); calm = ok?calm+1:0; }
  await p.waitForTimeout(2000); };
let first=true;
for (const s of poses) {
  await p.evaluate(async (s)=>{ const J=window.__jdm; await J.go({n:s.n, lat:s.lat, lon:s.lon, alt:null, hd:s.hd, spd:0}); }, s);
  for (const mode of (first? [10,5] : [5,10])) {
    const cur = await p.evaluate(()=>document.getElementById('btn-relevo').textContent);
    if (cur !== mode+' m') await p.click('#btn-relevo');
    await hold(s, mode);
    await p.screenshot({path:`foto-${s.f}-${mode}m.png`});
    console.log(s.f, mode, await p.evaluate(()=>[document.getElementById('btn-relevo').textContent, JSON.stringify(window.__jdm.terrain.fineMem())]));
  }
  first=false;
}
console.log('erros', JSON.stringify(errs.slice(0,3)));
await b.close();
