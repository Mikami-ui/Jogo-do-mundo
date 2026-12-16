import { createRequire } from 'module'; import fs from 'fs'; const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');
const [,, mode, sceneF, PORT='8765', OUT='.'] = process.argv; // mode: 10m | 5m
const scenes = JSON.parse(fs.readFileSync(sceneF,'utf8'));
const res = {};
for (const s of scenes) {
  const b = await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-precise-memory-info']});
  const ctx = await b.newContext({viewport:{width:915,height:412}, deviceScaleFactor:2, isMobile:true, hasTouch:true,
    userAgent:'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'});
  await ctx.addInitScript(() => { window.ATLAS_RELEVO5M = 1; window.__lt = []; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true }); } catch (e) {} try { localStorage.setItem('jdm-settings', JSON.stringify({ quality: 'media', season: 'summer', weather: 'clear', now: false, hour: 11 })); } catch (e) {} });
  const p = await ctx.newPage();
  const errs=[]; p.on('pageerror', e=>errs.push(e.message));
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Network.enable');
  const urls = new Map(); let bytes = {}, reqs = {}, counting = false;
  cdp.on('Network.responseReceived', ev => urls.set(ev.requestId, ev.response.url));
  cdp.on('Network.loadingFinished', ev => { if (!counting) return; const u = urls.get(ev.requestId) || ''; let k = 'outros';
    const m = u.match(/tiles\.mapterhorn\.com\/(\d+)\//); if (m) k = 'mapterhorn z' + m[1]; else if (/arcgisonline/.test(u)) k = 'foto (esri)'; else if (/openfreemap|overture|overpass/.test(u)) k = 'mapa/ruas';
    bytes[k] = (bytes[k]||0) + ev.encodedDataLength; reqs[k] = (reqs[k]||0) + 1; });
  await p.goto(`http://localhost:${PORT}/index.html?relevo=${mode}`);
  await p.waitForFunction(()=>window.__jdm, null, {timeout:120000});
  const btn = await p.evaluate(() => document.getElementById('btn-relevo')?.textContent || null);
  counting = true; const t0 = Date.now(); const lt0 = await p.evaluate(()=>performance.now());
  await p.evaluate(async (s)=>{ const J=window.__jdm; await J.go({n:s.n, lat:s.lat, lon:s.lon, alt:null, hd:s.hd, spd:0}); J.S.weather='clear'; J.S.now=false; J.setHour(11); J.applyWeather(); }, s);
  let calm=0, ground=null, tCalm=null, last={};
  while (Date.now()-t0 < 420000 && calm < 4) {
    await p.waitForTimeout(1000);
    last = await p.evaluate((s)=>{ const J=window.__jdm, T=J.terrain; const g=T.heightAt(0,0);
      J.rig.pitch=s.pitch; J.rig.yaw=s.hd*Math.PI/180; J.player.vx=J.player.vy=J.player.vz=0; J.player.x=0; J.player.z=0; if (g.ok) J.player.y=g.h+s.up;
      let fl=0; for (const e of T.elev.map.values()) if (e.fine && e.fine.st==='loading') fl++;
      return {L:T.loading, pend:T.schedE.pending+T.schedI.pending, fl, g:g.ok?g.h:null, fm:T.fineMem()}; }, s);
    const ok = last.L<=3 && last.pend===0 && last.fl===0 && last.fm.n>0;
    calm = ok ? calm+1 : 0; if (ok && calm===1) tCalm = Date.now();
  }
  const tLoad = ((tCalm||Date.now()) - t0)/1000;
  const lt = await p.evaluate((a)=>{ const L=window.__lt.filter(x=>x[0]>=a); return {n:L.length, totalMs:Math.round(L.reduce((s,x)=>s+x[1],0)), maxMs:Math.round(Math.max(0,...L.map(x=>x[1])))}; }, lt0);
  const cpu = await p.evaluate(()=>({ms:+window.__jdm.stats.ms.toFixed(1), tris:window.__jdm.stats.tris, calls:window.__jdm.stats.calls}));
  await p.waitForTimeout(1500);
  await p.screenshot({path: `${OUT}/${mode}-${s.f}.png`});
  // memória: depois de uma coleta de lixo
  await cdp.send('HeapProfiler.collectGarbage');
  const heap = await cdp.send('Runtime.getHeapUsage');
  const info = await p.evaluate(()=>{ const J=window.__jdm, T=J.terrain; let tris=0, n18=0, n18s1=0;
    const w=(n)=>{ if(n.mesh&&n.mesh.visible){ const st=n.gridStep||1; tris+=2*(32/st)**2; if(n.z>=18){ n18++; if(st===1) n18s1++; } } if(n.children) n.children.forEach(w); }; T.roots.forEach(w);
    return {tris, n18, n18s1, fine:T.fineMem(), fstats:T.fineStats, q:J.quality(), dpr:J.renderer.getPixelRatio(), gl:J.renderer.info.memory}; });
  // fluidez parado: câmera girando devagar 8 s
  const still = await p.evaluate(async (s)=>{ const J=window.__jdm, d=[]; let t=performance.now(); const y0=J.rig.yaw;
    await new Promise(r=>{ const f=()=>{ const n=performance.now(); d.push(n-t); t=n; J.rig.yaw=y0+Math.sin(d.length/60)*0.6; if (d.length<32) requestAnimationFrame(f); else r(); }; d.t0=t; requestAnimationFrame(f); });
    J.rig.yaw=y0; return d.slice(2); }, s);
  // fluidez em movimento: 12 s voando baixo a 25 m/s (chegam tiles novos e o detalhe é refeito)
  const b0 = Object.values(bytes).reduce((a,c)=>a+c,0);
  const move = await p.evaluate(async (s)=>{ const J=window.__jdm, T=J.terrain, d=[]; let t=performance.now(); const yaw=s.hd*Math.PI/180;
    let x=0, z=0;
    await new Promise(r=>{ const f=()=>{ const n=performance.now(), dt=Math.min((n-t)/1000, 0.5); d.push(n-t); t=n; x+=-Math.sin(yaw)*25*dt; z+=-Math.cos(yaw)*25*dt; const g=T.heightAt(x,z);
      J.player.x=x; J.player.z=z; if(g.ok) J.player.y=g.h+s.up; J.player.vx=J.player.vy=J.player.vz=0; J.rig.yaw=yaw;
      if (d.length<42) requestAnimationFrame(f); else r(); }; d.t0=t; requestAnimationFrame(f); });
    return d.slice(2); }, s);
  const bMove = Object.values(bytes).reduce((a,c)=>a+c,0) - b0;
  const st = (a)=>{ const q=[...a].sort((x,y)=>x-y); const pc=(v)=>+q[Math.min(q.length-1,Math.floor(v*q.length))].toFixed(1); return {n:a.length, fps:+(1000*a.length/a.reduce((x,y)=>x+y,0)).toFixed(1), med:pc(0.5), p95:pc(0.95), max:+q[q.length-1].toFixed(0), longos:a.filter(v=>v>100).length}; };
  res[s.f] = {mode, btn, tLoad, bytes, reqs, bMove, heapMB:+(heap.usedSize/1048576).toFixed(1), info, lt, cpu, still:st(still), move:st(move), ground:last.g, errs:errs.slice(0,3)};
  console.log(JSON.stringify(res[s.f]));
  await b.close();
}
fs.writeFileSync(`${OUT}/m5-${mode}.json`, JSON.stringify(res, null, 1));
