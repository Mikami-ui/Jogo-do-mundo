// prédios do Overture (arquivo do jogo) no tile z14 de cada ponto: centro (lat, lon), área, altura, andares, fonte
import { PMTiles, FetchSource } from '../../../../../src/vendor/pmtiles.js';
import { decodeMVT, toPolygons } from '../../../../../src/mvt.js';
import { writeFileSync } from 'node:fs'; const cat = await (await fetch('https://stac.overturemaps.org/catalog.json')).json();
const pm = new PMTiles(new FetchSource(`https://tiles.overturemaps.org/${cat.latest}/buildings.pmtiles`));
const P = JSON.parse(process.argv[2]), out = {};
for (const [nome, lat, lon] of P) {
  const z = 14, n = 2 ** z, tx = Math.floor((lon + 180) / 360 * n), ty = Math.floor((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n);
  const mpu = 40075016.7 / n * Math.cos(lat * Math.PI / 180), t = await pm.getZxy(z, tx, ty);
  const L = decodeMVT(new Uint8Array(t.data), ['building'], ['height', 'num_floors', '@geometry_source', 'has_parts', 'min_height']).building, R = [];
  for (const ft of L.features) { let a = 0, sx = 0, sy = 0, np = 0; for (const poly of toPolygons(ft.geom)) { a += poly.area; for (const p of poly.outer) { sx += p[0]; sy += p[1]; np++; } }
    const X = tx + sx / np / L.extent, Y = ty + sy / np / L.extent;
    R.push([+(Math.atan(Math.sinh(Math.PI * (1 - 2 * Y / n))) * 180 / Math.PI).toFixed(7), +(X / n * 360 - 180).toFixed(7), Math.round(a * (mpu / L.extent) ** 2), +ft.props.height || 0, +ft.props.num_floors || 0, ft.props['@geometry_source'], ft.props.has_parts ? 1 : 0]); }
  out[nome] = { lat, lon, tile: [z, tx, ty], b: R }; console.error(nome, R.length);
}
writeFileSync(process.argv[3], JSON.stringify(out));
