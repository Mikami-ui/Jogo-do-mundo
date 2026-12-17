// Alturas do GlobalBuildingAtlas (src/gba.js) × altura do mapa, em 10 cidades, com o MESMO código do jogo.
// Para cada cidade: o tile z14 de prédios do Overture (o que o jogo baixa) e as caixas do GBA da mesma área.
//  - erro: onde o Overture tem altura (height, ou andares × 3,1 + 1), finge que não tem e compara o chute do jogo
//    (pela área; meio da faixa sorteada) e a regra híbrida (gbaPiso) com essa altura. Média entre as cidades do erro
//    mediano, como em PREDIOS.md;
//  - efeito: quantos prédios SEM altura no mapa sobem com o GBA, e o custo em dados (MB) e grupos lidos.
// Uso: node tests/geo/auditoria/predios/gba-cidades.mjs  (precisa de rede: tiles.overturemaps.org e data.source.coop)
import { PMTiles, FetchSource } from '../../../../src/vendor/pmtiles.js';
import { decodeMVT, toPolygons } from '../../../../src/mvt.js';
import { GBA, gbaPiso, gbaQuer, GBA_REGRA } from '../../../../src/gba.js';
import { writeFileSync } from 'node:fs';
const CIDADES = [['sp-paulista', -23.563, -46.655], ['fortaleza-meireles', -3.727, -38.496], ['brasilia-asa-sul', -15.805, -47.89], ['manhattan', 40.707, -74.011], ['poa-centro', -30.03, -51.228], ['copacabana', -22.969, -43.186], ['recife-boa-viagem', -8.125, -34.901], ['balneario-camboriu', -26.992, -48.634], ['bh-savassi', -19.938, -43.935], ['parobe', -29.628, -50.835], ['buenos-aires-centro', -34.603, -58.381], ['cidade-do-mexico', 19.427, -99.167]];
const cat = await (await fetch('https://stac.overturemaps.org/catalog.json')).json();
const pm = new PMTiles(new FetchSource(`https://tiles.overturemaps.org/${cat.latest}/buildings.pmtiles`));
// chute do jogo (world.js buildChunk) no meio da faixa sorteada
const chute = (a) => (a < 45 ? 3.1 : a < 170 ? 3.9 : a < 500 ? 6 : 8.5);
const med = (v) => { if (!v.length) return NaN; const s = [...v].sort((a, b) => a - b); return s[s.length >> 1]; };
const out = { overture: cat.latest, regra: GBA_REGRA, cidades: {} };
const G = new GBA({ maxGroups: 64, maxGroupsCell: 99 });
for (const [nome, lat, lon] of CIDADES) {
  const z = 14, n = 2 ** z, tx = Math.floor((lon + 180) / 360 * n), ty = Math.floor((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n);
  const mpu = 40075016.7 / n * Math.cos(lat * Math.PI / 180), t = await pm.getZxy(z, tx, ty);
  const L = decodeMVT(new Uint8Array(t.data), ['building'], ['height', 'num_floors', 'has_parts', 'min_height']).building;
  const t2l = (x) => x / n * 360 - 180, t2la = (y) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI;
  const b0 = G.bytes, idx = await G.caixa(t2l(tx), t2la(ty + 1), t2l(tx + 1), t2la(ty));
  const R = { grupos: idx.grupos, MB: +((G.bytes - b0) / 1e6).toFixed(2), predios: 0, semAltura: 0, candidatos: 0, sobem: 0, alturaMax: 0, erro: null };
  const ech = [], ehb = [], ech12 = [], ehb12 = [], ech30 = [], ehb30 = [], echB = [], ehbB = [], novas = [];
  for (const ft of L.features) {
    const p = ft.props; if (p.has_parts) continue;
    let a = 0, sx = 0, sy = 0, np = 0;
    for (const poly of toPolygons(ft.geom)) { a += poly.area; for (const q of poly.outer) { sx += q[0]; sy += q[1]; np++; } }
    const area = a * (mpu / L.extent) ** 2; if (area < 7) continue;
    const X = tx + sx / np / L.extent, Y = ty + sy / np / L.extent, h = +p.height || (p.num_floors > 0 ? p.num_floors * 3.1 + 1 : 0);
    R.predios++;
    const hg = idx.match(t2l(X), t2la(Y)), ch = chute(area), hb = Math.max(ch, gbaPiso(hg));
    const r = { h: 0, minH: +p.min_height || 0, area, stone: null };
    if (!(h > 0)) { R.semAltura++; if (gbaQuer(r)) { R.candidatos++; if (gbaPiso(hg) > ch) { R.sobem++; novas.push(hb); } } continue; }
    const usa = gbaQuer(r); // no jogo só esses recebem o GBA
    if (process.env.DUMP) (out.dump ||= []).push([nome, +h.toFixed(1), ch, usa ? +hg.toFixed(2) : -1]);
    const hh = usa ? hb : ch;
    ech.push(Math.abs(ch - h)); ehb.push(Math.abs(hh - h));
    if (h >= 12) { ech12.push(Math.abs(ch - h)); ehb12.push(Math.abs(hh - h)); } else { echB.push(Math.abs(ch - h)); ehbB.push(Math.abs(hh - h)); }
    if (h >= 30) { ech30.push(Math.abs(ch - h)); ehb30.push(Math.abs(hh - h)); }
  }
  R.alturaMax = novas.length ? +Math.max(...novas).toFixed(1) : 0;
  R.alturaMediana = novas.length ? +med(novas).toFixed(1) : 0;
  const f = (v) => (v.length >= 5 ? +med(v).toFixed(1) : null);
  R.comAltura = ech.length;
  R.erro = { todos: [f(ech), f(ehb), ech.length], altos12: [f(ech12), f(ehb12), ech12.length], altos30: [f(ech30), f(ehb30), ech30.length], baixos: [f(echB), f(ehbB), echB.length] };
  out.cidades[nome] = R; console.error(nome, JSON.stringify(R));
}
// média entre as cidades do erro mediano (chute × híbrido), só cidades com ≥ 5 prédios na faixa
const media = (k, i) => { const v = Object.values(out.cidades).map((c) => c.erro[k][i]).filter((x) => x != null); return +(v.reduce((s, x) => s + x, 0) / v.length).toFixed(1); };
out.media = Object.fromEntries(['todos', 'altos12', 'altos30', 'baixos'].map((k) => [k, { chute: media(k, 0), hibrido: media(k, 1) }]));
out.MB = +(G.bytes / 1e6).toFixed(1);
console.error(JSON.stringify(out.media), 'MB', out.MB);
if (process.env.DUMP) { writeFileSync(process.env.DUMP, JSON.stringify(out.dump)); delete out.dump; }
writeFileSync(new URL('./gba-cidades.json', import.meta.url), JSON.stringify(out, null, 1));
