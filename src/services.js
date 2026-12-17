import {windFields,windProfile} from './winds.js';
// Serviços externos: clima ao vivo (Open-Meteo) e nomes de lugares (Nominatim / OpenStreetMap).
export const WMO = {
  0: ['Céu limpo', 'none', 0], 1: ['Predominantemente limpo', 'none', 0], 2: ['Parcialmente nublado', 'none', 0], 3: ['Nublado', 'none', 0],
  45: ['Neblina', 'fog', 0], 48: ['Neblina com geada', 'fog', 0],
  51: ['Garoa fraca', 'rain', 0.2], 53: ['Garoa', 'rain', 0.3], 55: ['Garoa forte', 'rain', 0.45], 56: ['Garoa congelante', 'rain', 0.3], 57: ['Garoa congelante forte', 'rain', 0.5],
  61: ['Chuva fraca', 'rain', 0.4], 63: ['Chuva', 'rain', 0.65], 65: ['Chuva forte', 'rain', 1], 66: ['Chuva congelante', 'rain', 0.5], 67: ['Chuva congelante forte', 'rain', 0.9],
  71: ['Neve fraca', 'snow', 0.4], 73: ['Neve', 'snow', 0.7], 75: ['Neve forte', 'snow', 1], 77: ['Grãos de neve', 'snow', 0.4],
  80: ['Pancadas de chuva', 'rain', 0.5], 81: ['Pancadas de chuva', 'rain', 0.75], 82: ['Pancadas de chuva fortes', 'rain', 1],
  85: ['Pancadas de neve', 'snow', 0.6], 86: ['Pancadas de neve fortes', 'snow', 1],
  95: ['Trovoada', 'rain', 0.9], 96: ['Trovoada com granizo', 'rain', 1], 99: ['Trovoada com granizo', 'rain', 1],
};
export const WEATHER_PRESETS = {
  clear: { code: 0, cover: 4, temp: 18, rh: 45, vis: 60000, wind: 8, windDir: 270, snow: 0 },
  cloudy: { code: 3, cover: 88, temp: 12, rh: 70, vis: 30000, wind: 15, windDir: 250, snow: 0 },
  rain: { code: 63, cover: 98, temp: 9, rh: 92, vis: 8000, wind: 25, windDir: 230, snow: 0 },
  snow: { code: 73, cover: 98, temp: -4, rh: 90, vis: 4000, wind: 15, windDir: 320, snow: 0.4 },
  storm: { code: 95, cover: 100, temp: 16, rh: 95, vis: 5000, wind: 45, windDir: 200, snow: 0 },
  fog: { code: 45, cover: 70, temp: 6, rh: 99, vis: 600, wind: 3, windDir: 0, snow: 0 },
};

const HV = ['temperature_2m', 'relative_humidity_2m', 'weather_code', 'cloud_cover', 'wind_speed_10m', 'wind_direction_10m', 'visibility', 'snow_depth', 'precipitation'];
// clima atual + previsão hora a hora (ontem até depois de amanhã), para o clima acompanhar o relógio do jogo
export async function fetchWeather(lat, lon) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}` +
    `&current=temperature_2m,relative_humidity_2m,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,precipitation` +
    `&hourly=${HV.join(',')}&past_days=1&forecast_days=3&timeformat=unixtime&timezone=auto`;
  // guarda a última resposta por 10 minutos: reabrir o jogo no mesmo lugar não consulta o servidor de novo
  const key = lat.toFixed(1) + ',' + lon.toFixed(1);
  let d = null;
  try { const c = JSON.parse(localStorage.getItem('jdm-wx') || 'null'); if (c && c.k === key && Date.now() - c.t < 600000) d = c.d; } catch (e) { /* sem cache */ }
  if (!d) {
    // Reaproveitar a previsão local, inclusive o cache e o relógio do jogo.
    let r = await fetch(url.replace('&hourly=', '&hourly='+windFields.join(',')+','));
    if (r.status===400 || r.status===422) r=await fetch(url);
    if (!r.ok) throw new Error('clima ' + r.status);
    d = await r.json();
    try { localStorage.setItem('jdm-wx', JSON.stringify({ k: key, t: Date.now(), d })); } catch (e) { /* ok */ }
  }
  const h = d.hourly || {}, t = h.time || [];
  const at = (i) => ({ upperWinds:windProfile(d,i), code: h.weather_code?.[i] ?? 0, cover: h.cloud_cover?.[i] ?? 30, temp: h.temperature_2m?.[i] ?? 15, rh: h.relative_humidity_2m?.[i] ?? 60,
    wind: h.wind_speed_10m?.[i] ?? 5, windDir: h.wind_direction_10m?.[i] ?? 0, vis: h.visibility?.[i] ?? 30000, snow: h.snow_depth?.[i] ?? 0, rain: h.precipitation?.[i] ?? 0 });
  const c = d.current || {};
  const nowI = Math.max(0, t.findIndex((x) => x * 1000 > Date.now()) - 1);
  const cur = { ...at(nowI) };
  if (c.weather_code != null) Object.assign(cur, { code: c.weather_code, cover: c.cloud_cover ?? cur.cover, temp: c.temperature_2m ?? cur.temp, rh: c.relative_humidity_2m ?? cur.rh, wind: c.wind_speed_10m ?? cur.wind, windDir: c.wind_direction_10m ?? cur.windDir, rain: c.precipitation ?? cur.rain });
  return { ...cur, utcOffset: d.utc_offset_seconds ?? null, tz: d.timezone_abbreviation || '', elevation: d.elevation ?? 0,
    // clima no instante `ms` (UTC). Fora da janela de previsão, repete o mesmo horário do dia mais próximo.
    at(ms) {
      if (!t.length) return cur;
      let i = Math.round((ms / 1000 - t[0]) / 3600);
      if (i < 0 || i >= t.length) { i = ((i % 24) + 24) % 24; i = Math.min(i + 24, t.length - 1); }
      return at(i);
    } };
}

let lastNom = 0;
async function nominatim(url) {
  const wait = Math.max(0, lastNom + 1100 - Date.now());
  if (wait) await new Promise((r) => setTimeout(r, wait));
  lastNom = Date.now();
  const r = await fetch(url, { signal: AbortSignal.timeout(10000), headers: { 'Accept-Language': 'pt-BR,pt,en' } });
  if (!r.ok) throw new Error('nominatim ' + r.status);
  return r.json();
}
export async function reverseGeocode(lat, lon, zoom = 10) {
  const d = await nominatim(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}&zoom=${zoom}&accept-language=pt-BR`);
  if (d.error) return null;
  const a = d.address || {};
  const city = a.city || a.town || a.village || a.municipality;
  const local = zoom >= 14 ? (a.neighbourhood || a.suburb || a.quarter || a.city_district || a.hamlet) : null;
  const name = local || city || a.hamlet || a.suburb || a.county || a.state_district || a.state || a.country || (d.name ?? '');
  const parts = [local && city !== name ? city : null, !local && a.county !== name ? a.county : null, a.state !== name ? a.state : null, a.country !== name ? a.country : null].filter(Boolean);
  return { name, sub: parts.join(' · ') };
}
// estado (ou província/região) — ou o país, com lvl = 'country' — onde fica um ponto: nome, caixa e contorno
// simplificado (para as opções de ver os aviões do estado ou do país inteiro). Guarda no aparelho por 30 dias: o
// contorno de um estado não muda.
// Limites Natural Earth carregados apenas no primeiro uso de cada alcance.
// Onde faltam subdivisões, consultar o Nominatim como antes.
const boundaries = {};
export async function regionOf(lat, lon, lvl = 'state') {
  const local = await (boundaries[lvl] ||= fetch('assets/'+lvl+'.json')
    .then(r => r.json()).catch(() => { delete boundaries[lvl]; return []; }));
  const match = local.find(r => inRegion(r, lat, lon));
  if (match) return match;
  let cache = {};
  try { cache = JSON.parse(localStorage.getItem('jdm-regions') || '{}') || {}; } catch (e) { /* sem cache */ }
  for (const r of Object.values(cache)) if ((r.lvl || 'state') === lvl && Date.now() - r.t < 2.6e9 && inRegion(r, lat, lon)) return r;
  const C = lvl === 'country';
  const d = await nominatim(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}&zoom=${C ? 3 : 5}&polygon_geojson=1&polygon_threshold=${C ? 0.04 : 0.01}&accept-language=pt-BR`);
  if (!d || d.error || !d.boundingbox) return null;
  const a = d.address || {}, g = d.geojson || {};
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
  // só os contornos de fora (sem os buracos), com no máximo ~400 pontos cada, arredondados a 0,01° (~1 km); num país
  // cheio de ilhas, só os 40 maiores (para a conta de "está dentro?" continuar rápida com milhares de aviões)
  let rings = polys.map((P) => { const R = P[0], step = Math.max(1, Math.ceil(R.length / 400)); return R.filter((_, i) => i % step === 0).map(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100]); }).filter((R) => R.length > 3);
  if (rings.length > 40) { const size = (R) => { let s = 90, n = -90, w = 180, e = -180; for (const [x, y] of R) { s = Math.min(s, y); n = Math.max(n, y); w = Math.min(w, x); e = Math.max(e, x); } return (n - s) * (e - w); }; rings = rings.map((R) => [size(R), R]).sort((x, y) => y[0] - x[0]).slice(0, 40).map((x) => x[1]); }
  const [s, n, w, e] = d.boundingbox.map(Number);
  const name = C ? a.country || d.name || 'país' : a.state || a.province || a.region || d.name || a.country || 'região';
  const r = { name, lvl, country: a.country || '', bbox: [s, n, w, e], rings, t: Date.now() };
  if (rings.length && !inRegion(r, lat, lon)) r.rings = []; // contorno estranho: fica só a caixa
  try { cache[lvl + '|' + r.name + '|' + r.country] = r; const keys = Object.keys(cache); if (keys.length > 12) delete cache[keys[0]]; localStorage.setItem('jdm-regions', JSON.stringify(cache)); } catch (e) { /* cheio */ }
  return r;
}
// ponto dentro do estado/país: dentro da caixa e (se há contorno) dentro de algum dos contornos (regra par-ímpar); cada
// contorno tem a sua caixa, conferida antes (rápido mesmo com muitos contornos)
const RB = new WeakMap();
export function inRegion(r, lat, lon) {
  const [s, n, w, e] = r.bbox; if (lat < s || lat > n || lon < w || lon > e) return false;
  if (!r.rings || !r.rings.length) return true;
  let bb = RB.get(r);
  if (!bb) { bb = r.rings.map((R) => { let s = 90, n = -90, w = 180, e = -180; for (const [x, y] of R) { s = Math.min(s, y); n = Math.max(n, y); w = Math.min(w, x); e = Math.max(e, x); } return [s, n, w, e]; }); RB.set(r, bb); }
  let inside = false;
  for (let k = 0; k < r.rings.length; k++) {
    const B = bb[k]; if (lat < B[0] || lat > B[1] || lon < B[2] || lon > B[3]) continue;
    const R = r.rings[k];
    for (let i = 0, j = R.length - 1; i < R.length; j = i++) {
      const [xi, yi] = R[i], [xj, yj] = R[j];
      if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}
// busca: pontos turísticos, montanhas, cidades e lugares históricos vêm antes de lojas e supermercados
// (ex.: "Pão de Açúcar" → o morro do Rio, não o mercado); nome curto: lugar, cidade, estado, país
const BONUS = { natural: 0.06, tourism: 0.06, historic: 0.06, man_made: 0.03, waterway: 0.03, place: 0.03, boundary: 0.02, leisure: 0.02 };
const LOJA = new Set(['shop', 'amenity', 'office', 'craft', 'building', 'highway', 'railway', 'healthcare']);
export async function searchPlaces(q) {
  const d = await nominatim(`https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(q)}&limit=10&addressdetails=1&accept-language=pt-BR`);
  const out = [];
  const rank = d.map((r) => ({ r, s: (+r.importance || 0) + (BONUS[r.category] || 0) - (LOJA.has(r.category) ? 0.1 : 0) })).sort((a, b) => b.s - a.s);
  for (const { r } of rank) {
    const a = r.address || {}, nm = r.name || r.display_name.split(',')[0];
    const parts = [nm];
    for (const p of [a.city || a.town || a.village || a.municipality, a.state, a.country]) if (p && !parts.includes(p)) parts.push(p);
    const name = parts.join(', ');
    if (out.some((o) => o.name === name && Math.abs(o.lat - r.lat) < 0.3 && Math.abs(o.lon - r.lon) < 0.3)) continue; // mesmo lugar repetido (limite e ponto)
    out.push({ name, lat: +r.lat, lon: +r.lon, type: r.type, bb: Array.isArray(r.boundingbox) ? r.boundingbox.map(Number) : null }); // bb: tamanho do lugar
  }
  return out.slice(0, 7);
}

// ---------------- som procedural ----------------
export class Sound {
  constructor() { this.on = true; this.ctx = null; this.musicWant = false; }
  init() {
    if (this.ctx) { this.ctx.resume?.(); if (this.musicWant) this.music(true); return; }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const ctx = this.ctx;
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let b = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b = 0.97 * b + 0.03 * w; d[i] = w * 0.5 + b * 3; }
    this.noise = buf;
    this.master = ctx.createGain(); this.master.gain.value = this.on ? 0.8 : 0;
    // compressor suave: vários efeitos juntos não estouram o som
    this.comp = ctx.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 4; this.comp.attack.value = 0.004; this.comp.release.value = 0.2;
    this.master.connect(this.comp); this.comp.connect(ctx.destination);
    // eco curto para os sons do menu e dos poderes (dá corpo sem ficar artificial)
    this.fx = ctx.createGain(); this.fx.gain.value = 1; this.fx.connect(this.master);
    const dl = ctx.createDelay(1); dl.delayTime.value = 0.16; const fb = ctx.createGain(); fb.gain.value = 0.28; const wet = ctx.createGain(); wet.gain.value = 0.22;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
    this.fx.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(wet); wet.connect(this.master);
    const loop = (type, freq, q) => {
      const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = 0.7 + Math.random() * 0.6;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0;
      s.connect(f); f.connect(g); g.connect(this.master); s.start();
      return { f, g };
    };
    this.wind = loop('bandpass', 400, 0.6);
    this.hiss = loop('highpass', 2500, 0.5);
    this.rumble = loop('lowpass', 160, 1.2);
    this.rain = loop('highpass', 1200, 0.3);
    if (this.musicWant) this.music(true);
  }
  setOn(v) { this.on = v; if (this.master) this.master.gain.value = v ? 0.8 : 0; }
  update(speed, rho, boost, precip, windMs = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    // vento do voo ou o vento do lugar (rajadas), o que for mais forte
    const gust = 0.75 + 0.25 * Math.sin(t * 0.9) * Math.sin(t * 2.3);
    const w = Math.max(Math.min(speed / 140, 1.6) ** 1.2 * Math.min(rho * 1.2, 1), Math.max(0, (windMs - 3) / 14) * gust * 0.8);
    this.wind.g.gain.setTargetAtTime(w * 0.35, t, 0.1);
    this.wind.f.frequency.setTargetAtTime(220 + Math.min(speed, 700) * 2.2, t, 0.1);
    this.hiss.g.gain.setTargetAtTime(Math.max(0, Math.min((speed - 150) / 900, 1)) * 0.12 * Math.min(rho * 1.5, 1), t, 0.15);
    this.rumble.g.gain.setTargetAtTime(boost * 0.55, t, 0.08);
    this.rain.g.gain.setTargetAtTime(precip * 0.12, t, 0.5);
  }
  // ruído filtrado com envelope (filtro pode varrer de freq até f2)
  burst(dur, freq, gain, delay = 0, thump = 0, f2 = 0, type = 'lowpass', out) {
    if (!this.ctx || !this.on) return;
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const s = ctx.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); if (f2) f.frequency.exponentialRampToValueAtTime(f2, t + dur * 0.8);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(out || this.master); s.start(t, dur < 1.5 ? Math.random() * (1.9 - dur) : 0); s.stop(t + dur + 0.1);
    if (thump) {
      const o = ctx.createOscillator(); o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.6);
      const og = ctx.createGain(); og.gain.setValueAtTime(thump, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.8);
      o.connect(og); og.connect(this.master); o.start(t); o.stop(t + 0.9);
    }
  }
  // nota com envelope (ataque curto, queda exponencial) e deslize opcional de altura
  tone(freq, dur, gain = 0.1, type = 'sine', delay = 0, to = 0, out) {
    if (!this.ctx || !this.on) return;
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur * 0.85);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out || this.fx); o.start(t); o.stop(t + dur + 0.05);
  }
  boom() { this.burst(1.6, 500, 1.2, 0, 0.9); this.burst(0.9, 2000, 0.4, 0.05); }
  impact() { this.burst(0.7, 700, 0.9, 0, 0.7); }
  thunder() { this.burst(4 + Math.random() * 2, 260, 0.9, 1 + Math.random() * 3, 0.4); }
  whoosh() { this.burst(0.6, 600, 0.32, 0, 0, 2600, 'bandpass'); }
  // ---- personagem ----
  jump() { this.burst(0.2, 900, 0.14, 0, 0, 2400, 'bandpass'); this.tone(240, 0.14, 0.05, 'sine', 0, 420); }
  jump2() { this.burst(0.32, 1400, 0.18, 0, 0, 5000, 'bandpass'); this.tone(520, 0.22, 0.06, 'triangle', 0, 1040); this.tone(780, 0.2, 0.04, 'triangle', 0.05, 1560); }
  land(k = 1) { this.burst(0.16, 380, 0.22 * k); this.tone(110, 0.12, 0.1 * k, 'sine', 0, 60, this.master); }
  step(k = 1) { this.burst(0.07 + Math.random() * 0.03, 260 + Math.random() * 240, 0.09 * k); }
  stroke() { this.burst(0.28, 1800, 0.07, 0, 0, 700, 'bandpass'); }
  superland() { this.burst(1.1, 520, 0.85, 0, 0.9); this.burst(0.5, 2600, 0.22, 0.02, 0, 500); this.tone(95, 0.6, 0.35, 'sine', 0, 38, this.master); this.tone(190, 0.5, 0.05, 'triangle', 0.02, 95); }
  dash() { this.burst(0.42, 500, 0.4, 0, 0, 4200, 'bandpass'); this.tone(160, 0.25, 0.18, 'sine', 0, 70, this.master); this.tone(880, 0.16, 0.03, 'triangle', 0.03, 1760); }
  takeoff() { this.burst(0.9, 300, 0.45, 0, 0, 2400, 'bandpass'); this.tone(140, 0.7, 0.12, 'sawtooth', 0, 420, this.master); this.tone(70, 0.5, 0.25, 'sine', 0, 140, this.master); }
  boostLevel(i) { const f = 330 * 2 ** (i * 2 / 12); this.tone(f, 0.16, 0.07, 'triangle'); this.tone(f * 1.5, 0.22, 0.06, 'triangle', 0.07); this.burst(0.25, 800, 0.08, 0, 0, 3000, 'bandpass'); }
  swap() { this.burst(0.5, 400, 0.2, 0, 0, 5000, 'bandpass'); [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.35, 0.05, 'triangle', i * 0.05)); }
  // ---- interface ----
  uiTap() { this.tone(660, 0.08, 0.05, 'sine', 0, 880); this.burst(0.04, 3000, 0.03, 0, 0, 0, 'highpass'); }
  uiHover() { this.tone(1320, 0.04, 0.012, 'sine'); }
  uiOpen() { this.burst(0.35, 400, 0.12, 0, 0, 3000, 'bandpass'); this.tone(392, 0.2, 0.04, 'triangle', 0.02); this.tone(587, 0.24, 0.035, 'triangle', 0.07); }
  uiClose() { this.burst(0.3, 2800, 0.1, 0, 0, 380, 'bandpass'); this.tone(587, 0.16, 0.035, 'triangle'); this.tone(392, 0.2, 0.03, 'triangle', 0.06); }
  uiTab() { this.tone(880, 0.07, 0.035, 'sine', 0, 990); }
  uiSelect() { [784, 988, 1175].forEach((f, i) => this.tone(f, 0.28, 0.045, 'triangle', i * 0.045)); }
  uiStart() { this.burst(1.2, 250, 0.35, 0.05, 0, 3600, 'bandpass'); [262, 330, 392, 523, 659].forEach((f, i) => this.tone(f, 0.5, 0.06, 'triangle', i * 0.07)); this.tone(65, 1.2, 0.3, 'sine', 0.3, 130, this.master); }
  // ---- música do menu: acordes longos e sinos lentos em escala pentatônica, bem baixinho ----
  music(on) {
    this.musicWant = on;
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    if (on && !this.mus) {
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 2.5);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100; lp.Q.value = 0.4;
      g.connect(lp); lp.connect(this.fx);
      this.mus = { g, i: 0, next: t + 0.1, bell: t + 1.5, timer: null };
      const CH = [[220, 261.6, 329.6], [174.6, 220, 261.6], [130.8, 196, 261.6], [196, 246.9, 293.7]]; // Am F C G
      const PENT = [523.3, 587.3, 659.3, 784, 880, 1046.5];
      const tick = () => {
        const M = this.mus; if (!M) return;
        const now = ctx.currentTime;
        if (M.next < now) M.next = now + 0.05; if (M.bell < now) M.bell = now + 0.3; // relógio atrasado (aba em segundo plano): não acumula notas
        while (M.next < now + 0.5) {
          for (const f of CH[M.i % 4]) for (const det of [-3, 3]) {
            const o = ctx.createOscillator(); o.type = det < 0 ? 'sine' : 'triangle'; o.frequency.value = f; o.detune.value = det;
            const e = ctx.createGain(); e.gain.setValueAtTime(0.0001, M.next); e.gain.exponentialRampToValueAtTime(0.022, M.next + 2.2); e.gain.exponentialRampToValueAtTime(0.0001, M.next + 7.5);
            o.connect(e); e.connect(M.g); o.start(M.next); o.stop(M.next + 7.6);
          }
          M.i++; M.next += 6;
        }
        while (M.bell < now + 0.5) {
          const f = PENT[Math.floor(Math.random() * PENT.length)];
          const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
          const e = ctx.createGain(); e.gain.setValueAtTime(0.0001, M.bell); e.gain.exponentialRampToValueAtTime(0.025, M.bell + 0.01); e.gain.exponentialRampToValueAtTime(0.0001, M.bell + 2.4);
          o.connect(e); e.connect(M.g); o.start(M.bell); o.stop(M.bell + 2.5);
          M.bell += 1.2 + Math.random() * 1.8;
        }
      };
      tick(); this.mus.timer = setInterval(tick, 250);
    } else if (!on && this.mus) {
      const M = this.mus; this.mus = null;
      M.g.gain.cancelScheduledValues(t); M.g.gain.setValueAtTime(Math.max(M.g.gain.value, 0.0001), t); M.g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
      clearInterval(M.timer); setTimeout(() => M.g.disconnect(), 1500);
    }
  }
}
