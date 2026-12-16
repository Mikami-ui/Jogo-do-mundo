import { createRequire } from 'module'; const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');
const b = await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});
const st = (p) => p.evaluate(() => ({ botoes: [...document.querySelectorAll('#set-relevo button')].map(x => x.textContent + (x.classList.contains('on') ? '*' : '')).join(' '),
  nota: document.getElementById('set-relevo-v').textContent, modo: window.__jdm.terrain.fineRes, barra: document.getElementById('btn-relevo')?.textContent || '-', salvo: JSON.parse(localStorage.getItem('jdm-settings') || '{}').relevo }));
for (const [nome, mob, mem, cpu, flag] of [['celular comum', true, 4, 8, false], ['celular forte', true, 8, 8, false], ['computador', false, 8, 8, false], ['prévia (celular comum)', true, 4, 8, true]]) {
  const ctx = await b.newContext(mob ? { viewport: { width: 915, height: 412 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript(([mem, cpu, flag]) => { Object.defineProperty(navigator, 'deviceMemory', { get: () => mem }); Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => cpu }); if (flag) window.ATLAS_RELEVO5M = 1; }, [mem, cpu, flag]);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/index.html'); await p.waitForFunction(() => window.__jdm, null, { timeout: 120000 });
  console.log(nome, 'início:', JSON.stringify(await st(p)));
  const alvo = (await st(p)).modo === 2 ? '10' : '5';
  if (flag) await p.evaluate(() => document.getElementById('btn-relevo').click()); else await p.evaluate((v) => [...document.querySelectorAll('#set-relevo button')].find(x => x.dataset.v === v).click(), alvo);
  console.log(nome, 'trocou:', JSON.stringify(await st(p)));
  await p.reload(); await p.waitForFunction(() => window.__jdm, null, { timeout: 120000 });
  console.log(nome, 'recarregou:', JSON.stringify(await st(p)), 'erros', JSON.stringify(errs.slice(0, 2)));
  await ctx.close();
}
await b.close();
