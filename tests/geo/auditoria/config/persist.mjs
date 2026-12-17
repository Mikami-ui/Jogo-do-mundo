// Uso: sirva a raiz do projeto em http://localhost:8765 e rode node persist.mjs
// Testa se cada configuração escolhida continua escolhida depois de fechar e abrir o jogo de novo (celular simulado)
import { createRequire } from 'module'; const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');
const b = await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});
const ctx = await b.newContext({viewport:{width:915,height:412}, isMobile:true, hasTouch:true});
const p = await ctx.newPage(); const errs=[]; p.on('pageerror', e=>errs.push(e.message));
const URL='http://localhost:8765/index.html';
await p.goto(URL); await p.waitForFunction(()=>window.__jdm, null, {timeout:120000});
const ler = () => p.evaluate(() => {
  const segs = {}; document.querySelectorAll('#set .seg, .seg').forEach(el => { if (!el.id) return; const on = el.querySelector('button.on'); segs[el.id] = on ? on.textContent : '(nenhum)'; });
  const chks = {}; document.querySelectorAll('input[type=checkbox][id^="set-"]').forEach(el => chks[el.id] = el.checked);
  const sw = {}; document.querySelectorAll('.sw[data-key]').forEach(el => { const on = el.querySelector('button.on'); sw[el.dataset.key] = on ? on.dataset.c : '(nenhum)'; });
  return { segs, chks, sw, hora: document.getElementById('set-hour')?.value, sens: document.getElementById('set-sens')?.value, img: window.__jdm.terrain.imgSrc, salvo: localStorage.getItem('jdm-settings') };
});
const antes = await ler();
// escolhe em cada grupo um botão diferente do atual, inverte cada caixa, muda hora e sensibilidade e as cores
const escolhas = await p.evaluate(() => {
  const out = {};
  document.querySelectorAll('.seg').forEach(el => { if (!el.id) return; const bs = [...el.querySelectorAll('button')]; const alvo = bs.find(x => !x.classList.contains('on') && !/auto/i.test(x.dataset.v || '')) || bs.find(x => !x.classList.contains('on')); if (alvo) { alvo.click(); out[el.id] = alvo.textContent; } });
  document.querySelectorAll('input[type=checkbox][id^="set-"]').forEach(el => { if (el.id === 'set-full') return; el.checked = !el.checked; el.dispatchEvent(new Event('change')); out[el.id] = el.checked; });
  const h = document.getElementById('set-hour'); if (h) { h.value = 7; h.dispatchEvent(new Event('input')); out['set-hour'] = '7'; }
  const s = document.getElementById('set-sens'); if (s) { s.value = 1.6; s.dispatchEvent(new Event('input')); out['set-sens'] = s.value; }
  document.querySelectorAll('.sw[data-key]').forEach(el => { const bs = [...el.querySelectorAll('button')]; const alvo = bs.find(x => !x.classList.contains('on')); if (alvo) { alvo.click(); out['cor:' + el.dataset.key] = alvo.dataset.c; } });
  return out;
});
await p.waitForTimeout(1500);
await p.reload(); await p.waitForFunction(()=>window.__jdm, null, {timeout:120000}); await p.waitForTimeout(1500);
const depois = await ler();
let ok = 0, falha = [];
for (const [k, v] of Object.entries(escolhas)) {
  let agora;
  if (k.startsWith('cor:')) agora = depois.sw[k.slice(4)];
  else if (k === 'set-hour') agora = depois.hora; else if (k === 'set-sens') agora = depois.sens;
  else if (k in depois.segs) agora = depois.segs[k]; else agora = depois.chks[k];
  if (String(agora) === String(v)) ok++; else falha.push(`${k}: escolhi ${v}, voltou ${agora}`);
}
console.log('escolhas', Object.keys(escolhas).length, 'mantidas', ok); console.log('não mantidas:', JSON.stringify(falha, null, 1));
console.log('imagem em uso depois:', depois.img, '| botão:', depois.segs['set-img']);
console.log('erros', JSON.stringify(errs.slice(0, 3)));
await b.close();
