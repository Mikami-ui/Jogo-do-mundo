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
    const r = await fetch(url);
    if (!r.ok) throw new Error('clima ' + r.status);
    d = await r.json();
    try { localStorage.setItem('jdm-wx', JSON.stringify({ k: key, t: Date.now(), d })); } catch (e) { /* ok */ }
  }
  const h = d.hourly || {}, t = h.time || [];
  const at = (i) => ({ code: h.weather_code?.[i] ?? 0, cover: h.cloud_cover?.[i] ?? 30, temp: h.temperature_2m?.[i] ?? 15, rh: h.relative_humidity_2m?.[i] ?? 60,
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
  const r = await fetch(url, { headers: { 'Accept-Language': 'pt-BR,pt,en' } });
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
  constructor() { this.on = true; this.ctx = null; }
  init() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const ctx = this.ctx;
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let b = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b = 0.97 * b + 0.03 * w; d[i] = w * 0.5 + b * 3; }
    this.noise = buf;
    this.master = ctx.createGain(); this.master.gain.value = this.on ? 0.8 : 0; this.master.connect(ctx.destination);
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
  burst(dur, freq, gain, delay = 0, thump = 0) {
    if (!this.ctx || !this.on) return;
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const s = ctx.createBufferSource(); s.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + dur + 0.1);
    if (thump) {
      const o = ctx.createOscillator(); o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.6);
      const og = ctx.createGain(); og.gain.setValueAtTime(thump, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.8);
      o.connect(og); og.connect(this.master); o.start(t); o.stop(t + 0.9);
    }
  }
  boom() { this.burst(1.6, 500, 1.2, 0, 0.9); this.burst(0.9, 2000, 0.4, 0.05); }
  impact() { this.burst(0.7, 700, 0.9, 0, 0.7); }
  thunder() { this.burst(4 + Math.random() * 2, 260, 0.9, 1 + Math.random() * 3, 0.4); }
  whoosh() { this.burst(0.6, 1500, 0.3); }
}
