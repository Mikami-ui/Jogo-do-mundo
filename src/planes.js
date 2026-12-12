// Aviões de verdade voando agora (ADS-B, dados abertos da comunidade adsb.lol), em tamanho real.
// Cada avião vem com posição, altitude, velocidade, rumo e o tipo (código ICAO: A320, B738, E295…). O tipo escolhe o
// modelo 3D (12 famílias: corredor único, regional, motor na cauda, executivo, widebody, 747, quadrimotor, A380,
// turbo-hélice, monomotor de asa alta e de asa baixa, helicóptero) e as medidas reais (comprimento, envergadura e
// altura); a cor da cauda segue a companhia (prefixo do voo). Entre uma atualização e outra (a cada ~15 s) o avião
// continua andando pela velocidade e pelo rumo, e a correção quando chega o dado novo é suave.
import * as THREE from 'three';
import { DEG, RE, clamp, smooth } from './geo.js';
import { altOffset } from './terrain.js';

const KT = 0.514444, FT = 0.3048, FPM = 0.00508;

// ---------------- tipos: código ICAO → família, nome e medidas reais [comprimento, envergadura (rotor), altura] (m) ----------------
const TYPES = {};
const def = (fam, rows) => { for (const [codes, name, L, S, H] of rows) for (const c of codes.split(' ')) TYPES[c] = { fam, name, L, S, H }; };
def('narrow', [
  ['A318', 'Airbus A318', 31.4, 34.1, 12.6], ['A319 A19N', 'Airbus A319', 33.8, 35.8, 11.8], ['A320 A20N', 'Airbus A320', 37.6, 35.8, 11.8],
  ['A321 A21N', 'Airbus A321', 44.5, 35.8, 11.8], ['B736', 'Boeing 737-600', 31.2, 34.3, 12.6], ['B737', 'Boeing 737-700', 33.6, 35.8, 12.5],
  ['B738', 'Boeing 737-800', 39.5, 35.8, 12.5], ['B739', 'Boeing 737-900', 42.1, 35.8, 12.5], ['B37M', 'Boeing 737 MAX 7', 35.6, 35.9, 12.3],
  ['B38M', 'Boeing 737 MAX 8', 39.5, 35.9, 12.3], ['B39M', 'Boeing 737 MAX 9', 42.2, 35.9, 12.3], ['B3XM', 'Boeing 737 MAX 10', 43.8, 35.9, 12.3],
  ['B752', 'Boeing 757-200', 47.3, 38.1, 13.6], ['B753', 'Boeing 757-300', 54.4, 38.1, 13.6], ['B732 B733 B734 B735', 'Boeing 737 Classic', 33.4, 28.9, 11.1],
  ['BCS1', 'Airbus A220-100', 35.0, 35.1, 11.5], ['BCS3', 'Airbus A220-300', 38.7, 35.1, 11.5], ['C919', 'COMAC C919', 38.9, 35.8, 12.0],
  ['A310', 'Airbus A310', 46.7, 43.9, 15.8],
]);
def('regional', [
  ['E170', 'Embraer 170', 29.9, 26.0, 9.7], ['E75L E75S', 'Embraer 175', 31.7, 26.0, 9.7], ['E190', 'Embraer 190', 36.2, 28.7, 10.6],
  ['E195', 'Embraer 195', 38.7, 28.7, 10.6], ['E290', 'Embraer E190-E2', 36.3, 33.7, 11.0], ['E295', 'Embraer E195-E2', 41.5, 35.1, 10.9],
  ['E275', 'Embraer E175-E2', 32.4, 31.0, 9.9], ['SU95', 'Sukhoi Superjet 100', 29.9, 27.8, 10.3], ['B461 B462 B463', 'BAe 146', 28.6, 26.2, 8.6],
]);
def('rear', [
  ['CRJ1 CRJ2', 'Bombardier CRJ200', 26.8, 21.2, 6.2], ['CRJ7', 'Bombardier CRJ700', 32.5, 23.2, 7.6], ['CRJ9', 'Bombardier CRJ900', 36.2, 24.9, 7.5],
  ['CRJX', 'Bombardier CRJ1000', 39.1, 26.2, 7.5], ['E135 E35L', 'Embraer ERJ 135 / Legacy', 26.3, 20.0, 6.8], ['E145 E45X', 'Embraer ERJ 145', 29.9, 20.0, 6.8],
  ['B712', 'Boeing 717', 37.8, 28.5, 8.9], ['MD81 MD82 MD83 MD87 MD88', 'McDonnell Douglas MD-80', 45.1, 32.9, 9.0], ['MD90', 'McDonnell Douglas MD-90', 46.5, 32.9, 9.4],
  ['F100', 'Fokker 100', 35.5, 28.1, 8.5], ['F70', 'Fokker 70', 30.9, 28.1, 8.5], ['DC93 DC95', 'Douglas DC-9', 36.4, 28.5, 8.4],
]);
def('biz', [
  ['C25A C25B C25C C25M', 'Cessna Citation CJ', 16.3, 15.5, 4.6], ['C510', 'Cessna Citation Mustang', 12.4, 13.2, 4.1], ['C525', 'Cessna CitationJet', 13.0, 14.3, 4.2],
  ['C550 C560 C56X', 'Cessna Citation Excel', 15.8, 17.2, 5.2], ['C680 C68A', 'Cessna Citation Latitude', 19.4, 22.0, 6.2], ['C700', 'Cessna Citation Longitude', 22.3, 20.6, 5.9],
  ['C750', 'Cessna Citation X', 22.0, 19.4, 5.9], ['E50P', 'Embraer Phenom 100', 12.8, 12.3, 4.4], ['E55P', 'Embraer Phenom 300', 15.6, 16.2, 5.1],
  ['E545 E550', 'Embraer Praetor', 19.7, 21.5, 6.4], ['LJ35 LJ31', 'Learjet 35', 14.8, 12.0, 3.7], ['LJ40 LJ45 LJ60 LJ75', 'Learjet 45/75', 17.7, 15.5, 4.3],
  ['PC24', 'Pilatus PC-24', 16.9, 17.0, 5.4], ['HA4T', 'Hawker 4000', 21.1, 18.8, 6.0], ['H25A H25B H25C', 'Hawker 800', 15.6, 15.7, 5.4],
  ['F2TH F2TS', 'Dassault Falcon 2000', 20.2, 21.4, 7.1], ['FA7X FA8X F900 FA6X', 'Dassault Falcon 7X/8X', 23.4, 26.2, 7.9], ['FA50 FA10 FA20', 'Dassault Falcon 50', 18.5, 18.9, 7.0],
  ['GLF4', 'Gulfstream IV', 26.9, 23.7, 7.4], ['GLF5 GVSP', 'Gulfstream G550', 29.4, 28.5, 7.9], ['GLF6 GA6C GA7C GA8C', 'Gulfstream G650', 30.4, 30.4, 7.7],
  ['G280 GALX', 'Gulfstream G280', 20.3, 19.2, 6.5], ['CL30 CL35', 'Bombardier Challenger 350', 20.9, 21.0, 6.1], ['CL60 CL64 CL65', 'Bombardier Challenger 650', 20.9, 19.6, 6.3],
  ['GLEX GL5T GL6T GL7T', 'Bombardier Global', 30.3, 28.7, 7.8], ['SF50', 'Cirrus Vision Jet', 9.4, 11.8, 3.3], ['HDJT', 'HondaJet', 13.0, 12.1, 4.5],
  ['BE40 PRM1', 'Beechcraft Premier / Beechjet', 14.8, 13.3, 4.2],
]);
def('wide', [
  ['A332', 'Airbus A330-200', 58.8, 60.3, 17.4], ['A333', 'Airbus A330-300', 63.7, 60.3, 16.8], ['A338', 'Airbus A330-800neo', 58.8, 64.0, 17.4],
  ['A339', 'Airbus A330-900neo', 63.7, 64.0, 16.8], ['A359', 'Airbus A350-900', 66.8, 64.8, 17.1], ['A35K', 'Airbus A350-1000', 73.8, 64.8, 17.1],
  ['B762 B763', 'Boeing 767-300', 54.9, 47.6, 15.8], ['B764', 'Boeing 767-400', 61.4, 51.9, 16.9], ['B772', 'Boeing 777-200', 63.7, 60.9, 18.5],
  ['B77L', 'Boeing 777-200LR', 63.7, 64.8, 18.6], ['B773', 'Boeing 777-300', 73.9, 60.9, 18.5], ['B77W', 'Boeing 777-300ER', 73.9, 64.8, 18.5],
  ['B778 B779', 'Boeing 777X', 76.7, 71.8, 19.5], ['B788', 'Boeing 787-8', 56.7, 60.1, 17.0], ['B789', 'Boeing 787-9', 62.8, 60.1, 17.0],
  ['B78X', 'Boeing 787-10', 68.3, 60.1, 17.0], ['A306 A30B', 'Airbus A300', 54.1, 44.8, 16.5], ['MD11', 'McDonnell Douglas MD-11', 61.6, 51.7, 17.6],
  ['DC10', 'McDonnell Douglas DC-10', 55.5, 50.4, 17.7], ['KC2Y KC46', 'Boeing KC-46', 50.5, 48.1, 15.9],
]);
def('jumbo', [['B741 B742 B743 B744 B74S', 'Boeing 747-400', 70.7, 64.4, 19.4], ['B748', 'Boeing 747-8', 76.3, 68.4, 19.4], ['B74R', 'Boeing 747SR', 70.7, 59.6, 19.3]]);
def('quad', [
  ['A342 A343', 'Airbus A340-300', 63.7, 60.3, 16.9], ['A345 A346', 'Airbus A340-600', 75.4, 63.5, 17.9], ['IL96', 'Ilyushin Il-96', 55.4, 60.1, 17.6],
  ['C17', 'Boeing C-17 Globemaster', 53.0, 51.8, 16.8], ['A400', 'Airbus A400M', 45.1, 42.4, 14.7],
]);
def('a380', [['A388', 'Airbus A380', 72.7, 79.8, 24.1]]);
def('prop', [
  ['AT43 AT44 AT45 AT46', 'ATR 42', 22.7, 24.6, 7.6], ['AT72 AT73 AT75 AT76', 'ATR 72', 27.2, 27.1, 7.7], ['DH8A DH8B DH8C', 'Dash 8-300', 25.7, 27.4, 7.5],
  ['DH8D', 'De Havilland Dash 8-400', 32.8, 28.4, 8.3], ['C130 C30J', 'Lockheed C-130 Hercules', 29.8, 40.4, 11.8], ['DHC6', 'De Havilland Twin Otter', 15.8, 19.8, 5.9],
  ['L410', 'Let L-410', 14.4, 19.5, 5.8], ['C295 CN35', 'Airbus C295', 24.5, 25.8, 8.7], ['SF34', 'Saab 340', 19.7, 21.4, 6.9], ['E120', 'Embraer Brasília', 20.0, 19.8, 6.4],
  ['BE20 BE30 B350 BE9L BE99', 'Beechcraft King Air', 14.2, 17.7, 4.4], ['PAY2 PAY3 PA31 PA34 BE58 C310 C340 C414 C421 P68', 'Bimotor leve', 10.5, 13.0, 3.8],
]);
def('ga', [
  ['C172 C72R', 'Cessna 172', 8.3, 11.0, 2.7], ['C150 C152', 'Cessna 152', 7.3, 10.2, 2.6], ['C182 C82R', 'Cessna 182', 8.8, 11.0, 2.8],
  ['C206 C207 C210 C10T T206 T210', 'Cessna 206', 8.6, 11.0, 2.9], ['C208', 'Cessna Caravan', 11.5, 15.9, 4.5], ['C177 C170 C180 C185', 'Cessna monomotor', 8.0, 10.9, 2.6],
  ['PC6T', 'Pilatus Porter', 11.0, 15.9, 3.2], ['KODI', 'Daher Kodiak', 10.4, 13.7, 4.7], ['IPAN EMB2', 'Embraer Ipanema', 7.4, 11.7, 2.2],
]);
def('galow', [
  ['P28A P28B P28R P28U P32R PA32', 'Piper Cherokee', 7.3, 10.7, 2.2], ['PA46 P46T M600', 'Piper M500/M600', 8.8, 13.1, 3.4], ['SR20 SR22 S22T', 'Cirrus SR22', 7.9, 11.7, 2.7],
  ['DA40 DA42 DA62 DA20', 'Diamond DA40', 8.0, 11.9, 2.0], ['BE33 BE35 BE36 BE55', 'Beechcraft Bonanza', 8.4, 10.2, 2.6], ['PC12', 'Pilatus PC-12', 14.4, 16.3, 4.3],
  ['TBM7 TBM8 TBM9', 'Daher TBM', 10.7, 12.8, 4.4], ['M20P M20T', 'Mooney M20', 8.1, 11.0, 2.5], ['RV7 RV8 RV10 RV12 RV14', 'Van\'s RV', 6.4, 7.7, 2.4],
  ['T6 TEX2 PC21 PC7 PC9 T27 EMB3 E312 E314', 'Treinador militar', 10.0, 10.2, 3.3],
]);
def('heli', [
  ['AS50 AS55 H125', 'Airbus H125 (Esquilo)', 12.9, 10.7, 3.3], ['EC35 H135', 'Airbus H135', 12.2, 10.2, 3.5], ['EC45 H145 BK17', 'Airbus H145', 13.6, 11.0, 4.0],
  ['EC30 H130', 'Airbus H130', 12.6, 10.7, 3.6], ['EC55 H155 AS65 AS3B', 'Airbus H155 / Dauphin', 14.3, 12.6, 4.4], ['EC75 EC25 H175 H225 AS32', 'Airbus Super Puma', 19.5, 16.2, 4.9],
  ['A109 A119', 'Leonardo AW109', 13.0, 11.0, 3.5], ['A139', 'Leonardo AW139', 16.7, 13.8, 5.0], ['A169', 'Leonardo AW169', 14.7, 12.1, 4.5], ['A189', 'Leonardo AW189', 17.6, 14.6, 5.1],
  ['R22', 'Robinson R22', 8.8, 7.7, 2.7], ['R44', 'Robinson R44', 11.7, 10.1, 3.3], ['R66', 'Robinson R66', 11.6, 10.1, 3.5],
  ['B06 B407 B427 B429 B505', 'Bell 206/407', 12.7, 10.7, 3.6], ['B412 B212 UH1', 'Bell 412', 17.1, 14.0, 4.6], ['S76', 'Sikorsky S-76', 16.0, 13.4, 4.4],
  ['S92', 'Sikorsky S-92', 20.9, 17.2, 5.5], ['H60 S70 UH60', 'Sikorsky Black Hawk', 19.8, 16.4, 5.1], ['MI8 MI17', 'Mil Mi-8', 25.3, 21.3, 5.7],
]);
// categoria ADS-B (quando o tipo é desconhecido): A1 leve, A2 pequeno, A3 grande, A4 757, A5 pesado, A7 helicóptero
const CAT = { A1: 'C172', A2: 'C56X', A3: 'A320', A4: 'B752', A5: 'B77W', A7: 'AS50', B1: 'DA40', B4: 'C152' };

// companhias (prefixo ICAO do voo): nome e cor da cauda
const AIR = {
  GLO: ['Gol', '#ff6a00'], TAM: ['LATAM', '#1b0a7a'], LAN: ['LATAM', '#1b0a7a'], LPE: ['LATAM Peru', '#1b0a7a'], LXP: ['LATAM', '#1b0a7a'], LNE: ['LATAM Equador', '#1b0a7a'], LCO: ['LATAM Cargo', '#1b0a7a'],
  AZU: ['Azul', '#0b4dad'], ACN: ['Azul Conecta', '#0b4dad'], PTB: ['VoePass', '#2b6cb0'], TTL: ['Total Linhas Aéreas', '#1f6f3f'], SID: ['Sideral', '#3a4b8c'], MWM: ['Modern Logistics', '#2a2f8f'],
  FAB: ['Força Aérea Brasileira', '#7b8288'], BRS: ['Força Aérea Brasileira', '#7b8288'],
  ARG: ['Aerolíneas Argentinas', '#79b4e3'], AUT: ['Austral', '#79b4e3'], JAT: ['JetSMART', '#1d3e8f'], JES: ['JetSMART', '#1d3e8f'], SKU: ['Sky Airline', '#4b2a83'], FBZ: ['Flybondi', '#ffc20e'],
  AVA: ['Avianca', '#e20613'], ONE: ['Avianca', '#e20613'], CMP: ['Copa Airlines', '#0a2a5c'], BOV: ['BoA', '#1d4f91'], AMX: ['Aeroméxico', '#0b2240'], VOI: ['Volaris', '#5a2a83'], VIV: ['Viva Aerobus', '#00a650'],
  AAL: ['American Airlines', '#0078d2'], UAL: ['United', '#0a2a6b'], DAL: ['Delta', '#0b2a5b'], SWA: ['Southwest', '#304cb2'], JBU: ['JetBlue', '#0033a0'], ASA: ['Alaska Airlines', '#01426a'],
  NKS: ['Spirit', '#f2d500'], FFT: ['Frontier', '#00704a'], AAY: ['Allegiant', '#1f4e9c'], SKW: ['SkyWest', '#1a3e78'], RPA: ['Republic', '#1a3e78'], ENY: ['Envoy', '#0078d2'], EDV: ['Endeavor', '#0b2a5b'],
  ACA: ['Air Canada', '#111111'], WJA: ['WestJet', '#00a5b5'], FDX: ['FedEx', '#4d148c'], UPS: ['UPS', '#5a3d1e'], GTI: ['Atlas Air', '#1f3b70'], CLX: ['Cargolux', '#e2001a'],
  BAW: ['British Airways', '#1a3c7a'], VIR: ['Virgin Atlantic', '#c8102e'], EZY: ['easyJet', '#ff6600'], RYR: ['Ryanair', '#073590'], WZZ: ['Wizz Air', '#c6007e'],
  AFR: ['Air France', '#1e3a8a'], DLH: ['Lufthansa', '#0a1d3d'], KLM: ['KLM', '#00a1de'], IBE: ['Iberia', '#d7192d'], TAP: ['TAP Air Portugal', '#d71920'], SWR: ['Swiss', '#e2001a'],
  AUA: ['Austrian', '#e2001a'], SAS: ['SAS', '#002b5c'], FIN: ['Finnair', '#0b1560'], EIN: ['Aer Lingus', '#006a4d'], ITY: ['ITA Airways', '#0b3d91'], LOT: ['LOT', '#0b2a59'],
  AEE: ['Aegean', '#0b2a6b'], VLG: ['Vueling', '#f5c400'], EWG: ['Eurowings', '#a6005b'], NAX: ['Norwegian', '#d81939'], NOZ: ['Norwegian', '#d81939'], TRA: ['Transavia', '#00d66b'], TVF: ['Transavia', '#00d66b'],
  ICE: ['Icelandair', '#002f6c'], PGT: ['Pegasus', '#fcb813'], THY: ['Turkish Airlines', '#c70a0c'], ELY: ['El Al', '#0b3d91'], BEL: ['Brussels Airlines', '#00205b'], CFG: ['Condor', '#f6c300'],
  UAE: ['Emirates', '#c8102e'], QTR: ['Qatar Airways', '#5c0632'], ETD: ['Etihad', '#a88a5a'], SVA: ['Saudia', '#0b6e4f'], MSR: ['EgyptAir', '#0b2a6b'], RAM: ['Royal Air Maroc', '#c8102e'],
  ETH: ['Ethiopian', '#2e8540'], KQA: ['Kenya Airways', '#c8102e'], SAA: ['South African', '#0b2a6b'], DTA: ['TAAG Angola', '#c8102e'], AIC: ['Air India', '#c8102e'], IGO: ['IndiGo', '#0b2a6b'],
  SIA: ['Singapore Airlines', '#1d2b6b'], CPA: ['Cathay Pacific', '#00645a'], JAL: ['Japan Airlines', '#e60012'], ANA: ['ANA', '#13448f'], KAL: ['Korean Air', '#62b2e0'], AAR: ['Asiana', '#5b5b5b'],
  CCA: ['Air China', '#c8102e'], CES: ['China Eastern', '#1e3a8a'], CSN: ['China Southern', '#0067b1'], CHH: ['Hainan', '#c8102e'], EVA: ['EVA Air', '#00704a'], CAL: ['China Airlines', '#d7337a'],
  MAS: ['Malaysia Airlines', '#0b2a6b'], GIA: ['Garuda', '#0b4f6c'], PAL: ['Philippine Airlines', '#0038a8'], VJC: ['VietJet', '#e30613'], HVN: ['Vietnam Airlines', '#00577b'], AXM: ['AirAsia', '#e3001b'],
  THA: ['Thai Airways', '#5b2a86'], QFA: ['Qantas', '#e40000'], VOZ: ['Virgin Australia', '#cc0033'], JST: ['Jetstar', '#ff6600'], ANZ: ['Air New Zealand', '#111111'],
};
const PALETTE = ['#1c3f9e', '#b3202a', '#1b1d24', '#1f7a4a', '#d9a514', '#0f8f9e', '#6b6f78', '#e8e8ec', '#7a2a8e', '#c4581b'];
// o que mostrar quando o tipo exato não veio nos dados (o modelo 3D sai da categoria)
const FAM_NAME = { narrow: 'Jato comercial', regional: 'Jato regional', rear: 'Jato regional', biz: 'Jato executivo', wide: 'Jato de dois corredores', jumbo: 'Jumbo', quad: 'Quadrimotor', a380: 'Airbus A380', prop: 'Turbo-hélice', ga: 'Avião leve', galow: 'Avião leve', heli: 'Helicóptero' };
const hashOf = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

// ---------------- construtor de malhas ----------------
// Tudo vira um único BufferGeometry por família (um desenho por família com instâncias). Atributos extras por vértice:
// aK = (cor da cauda, trem de pouso, giro [0 nada, 1 rotor, 2 hélice, 3 rotor de cauda], cabine), aS = centro do giro,
// aW = (altura da fileira de janelas 1, fileira 2, passo das janelas)
class Builder {
  constructor() { this.p = []; this.n = []; this.c = []; this.k = []; this.s = []; this.w = []; }
  add(g, o = {}) {
    if (g.index) g = g.toNonIndexed();
    g.computeVertexNormals(); // normais pela ordem dos triângulos (o material é de dois lados: sempre viram para quem olha)
    const P = g.attributes.position, N = g.attributes.normal, Cc = g.attributes.color, Cb = g.attributes.cab, Tv = g.attributes.tailv;
    const col = new THREE.Color(o.col ?? 0xe9ebee), sc = o.sc || [0, 0, 0], w = o.win || [0, 0, 0];
    for (let i = 0; i < P.count; i++) {
      this.p.push(P.getX(i), P.getY(i), P.getZ(i)); this.n.push(N.getX(i), N.getY(i), N.getZ(i));
      if (Cc) this.c.push(Cc.getX(i), Cc.getY(i), Cc.getZ(i)); else this.c.push(col.r, col.g, col.b);
      this.k.push(Tv ? Tv.getX(i) : o.tail || 0, o.gear || 0, o.spin || 0, Cb ? Cb.getX(i) : 0);
      this.s.push(sc[0], sc[1], sc[2]); this.w.push(w[0], w[1], w[2]);
    }
    g.dispose();
  }
  geometry() {
    const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.n, 3)); g.setAttribute('color', F(this.c, 3));
    g.setAttribute('aK', F(this.k, 4)); g.setAttribute('aS', F(this.s, 3)); g.setAttribute('aW', F(this.w, 3));
    g.computeBoundingSphere();
    return g;
  }
}
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// superfície com perfil de asa (bordo de ataque, dorso, bordo de fuga, ventre) entre estações; t = direção da espessura
function foil(b, st, t, o) {
  const pos = [], quad = (a, c, d, e) => pos.push(a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z, a.x, a.y, a.z, d.x, d.y, d.z, e.x, e.y, e.z);
  const sec = (s) => { const m = s.le.clone().lerp(s.te, 0.32); return [s.le, m.clone().addScaledVector(t, s.th / 2), s.te, m.clone().addScaledVector(t, -s.th / 2)]; };
  const S = st.map(sec);
  for (let i = 0; i + 1 < S.length; i++) for (let j = 0; j < 4; j++) quad(S[i][j], S[i][(j + 1) % 4], S[i + 1][(j + 1) % 4], S[i + 1][j]);
  const e = S[S.length - 1]; pos.push(...[e[0], e[1], e[2], e[0], e[2], e[3]].flatMap((v) => [v.x, v.y, v.z]));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  b.add(g, o);
}
const mirror = (st) => st.map((s) => ({ le: V(-s.le.x, s.le.y, s.le.z), te: V(-s.te.x, s.te.y, s.te.z), th: s.th }));
// fuselagem: perfil girado (nariz em -Z), com nariz caído, cauda subindo, seção oval e corcova (747) opcionais
function fuselage(b, o) {
  const { L, R } = o, sy = o.sy || 1, nose = o.nose ?? 0.1, tail = o.tail ?? 0.72, tailR = o.tailR ?? 0.1, droop = o.droop ?? 0.2, up = o.up ?? 0.85;
  const prof = (t) => {
    if (t < nose) { const u = t / nose; return { r: R * Math.max(Math.pow(1 - Math.pow(1 - u, o.np ?? 2.2), 0.5), 0.03), yc: -droop * R * (1 - u) ** 2 }; }
    if (t <= tail) return { r: R, yc: 0 };
    const v = (t - tail) / (1 - tail), r = R * (1 + (tailR - 1) * Math.pow(v, 1.2)); return { r, yc: (R - r) * up * sy };
  };
  const cab0 = nose + 0.035, cab1 = tail - 0.015, ts = new Set();
  for (const u of [0, 0.012, 0.04, 0.1, 0.2, 0.33, 0.48, 0.64, 0.8, 0.92, 1]) ts.add(u * nose);
  for (let i = 0; i <= 8; i++) ts.add(cab0 + (cab1 - cab0) * i / 8);
  for (const u of [0, 0.14, 0.28, 0.42, 0.56, 0.7, 0.82, 0.92, 1]) ts.add(tail + (1 - tail) * u);
  const T = [...ts].sort((a, c) => a - c);
  const g = new THREE.LatheGeometry(T.map((t) => new THREE.Vector2(prof(t).r, -L / 2 + t * L)), o.seg || 20);
  g.rotateX(Math.PI / 2); // eixo do perfil vira o eixo Z; a emenda fica embaixo
  const P = g.attributes.position, n = P.count, col = new Float32Array(n * 3), cab = new Float32Array(n), tv = new Float32Array(n);
  const body = new THREE.Color(o.body ?? 0xeceef1), belly = new THREE.Color(o.belly ?? 0xa9adb4), glass = new THREE.Color(0x0b0f16);
  for (let i = 0; i < n; i++) {
    const z = P.getZ(i), t = (z + L / 2) / L, pr = prof(t), x = P.getX(i), y0 = P.getY(i);
    const yn = pr.r > 1e-6 ? y0 / pr.r : 0, xn = pr.r > 1e-6 ? x / pr.r : 0;
    let y = pr.yc + y0 * sy;
    if (o.hump && yn > 0) { const bump = smooth(nose * 0.5, nose * 1.6, t) * (1 - smooth(o.hump.end - 0.1, o.hump.end, t)); y += o.hump.h * R * bump * Math.pow(yn, 1.3); }
    P.setY(i, y);
    const c = body.clone().lerp(belly, smooth(-0.3, -0.62, yn));
    if (o.cockpit !== false && t > nose * (o.cpA ?? 0.6) && t < nose * (o.cpB ?? 0.93) && yn > (o.cpY ?? 0.05) && yn < 0.72 && Math.abs(xn) < 0.8) c.copy(glass);
    tv[i] = o.tail1 ? 1 : 0;
    if (o.glass && t < o.glass && yn > -0.35) { c.copy(glass); tv[i] = 0; } // helicóptero: bolha de vidro na frente
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    cab[i] = t >= cab0 - 1e-4 && t <= cab1 + 1e-4 ? 1 : 0;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('cab', new THREE.BufferAttribute(cab, 1)); g.setAttribute('tailv', new THREE.BufferAttribute(tv, 1));
  b.add(g, { win: o.win });
  return prof;
}
// turbofan: nacela aberta, entrada escura com cone e bocal de escape
function fan(b, x, y, z0, r, len) {
  const nac = new THREE.CylinderGeometry(r * 0.82, r, len, 18, 1, true); nac.rotateX(Math.PI / 2); nac.translate(x, y, z0 + len / 2); b.add(nac, { col: 0xd9dce1 });
  const inl = new THREE.CircleGeometry(r * 0.93, 18); inl.translate(x, y, z0 + r * 0.18); b.add(inl, { col: 0x1a1d22 });
  const sp = new THREE.ConeGeometry(r * 0.26, r * 0.5, 10); sp.rotateX(-Math.PI / 2); sp.translate(x, y, z0 + r * 0.05); b.add(sp, { col: 0x8c9096 });
  const ex = new THREE.ConeGeometry(r * 0.55, len * 0.4, 12); ex.rotateX(Math.PI / 2); ex.translate(x, y, z0 + len + len * 0.17); b.add(ex, { col: 0x6d7076 });
}
// hélice: cubo e pás que giram no shader
function prop(b, x, y, z, rad, blades, col = 0x23262b) {
  const sp = new THREE.ConeGeometry(rad * 0.14, rad * 0.35, 10); sp.rotateX(-Math.PI / 2); sp.translate(x, y, z - rad * 0.12); b.add(sp, { col: 0xd9dce1 });
  for (let i = 0; i < blades; i++) {
    const g = new THREE.BoxGeometry(rad * 0.12, rad, rad * 0.03); g.translate(0, rad / 2, 0); g.rotateZ((i / blades) * Math.PI * 2); g.translate(x, y, z);
    b.add(g, { col, spin: 2, sc: [x, y, z] });
  }
}
function gearLeg(b, x, z, yTop, yBot, wr, wheels = 2, retract = true) {
  const st = new THREE.CylinderGeometry(wr * 0.18, wr * 0.18, yTop - yBot, 6); st.translate(x, (yTop + yBot) / 2, z); b.add(st, { col: 0x9a9ea5, gear: retract ? 1 : 0 });
  for (let i = 0; i < wheels; i++) {
    const w = new THREE.CylinderGeometry(wr, wr, wr * 0.55, 12); w.rotateZ(Math.PI / 2);
    w.translate(x + (wheels > 1 ? (i - (wheels - 1) / 2) * wr * 0.8 : 0), yBot + wr, z); b.add(w, { col: 0x1b1c1f, gear: retract ? 1 : 0 });
  }
}

// avião a jato genérico (as famílias mudam as proporções e onde ficam motores e cauda)
function jet(o) {
  const b = new Builder(), { L, S, H, D, gH } = o, R = D / 2, sy = o.sy || 1, zf = (f) => -L / 2 + f * L, Ry = R * sy;
  const win = [o.win[0] * Ry, o.win[1] ? o.win[1] * Ry : 0, o.win[2]]; // fileiras de janelas (frações do raio → metros)
  const prof = fuselage(b, { L, R, sy, nose: o.nose, tail: o.tail, tailR: o.tailR, up: o.up, droop: o.droop, hump: o.hump, win, np: o.np });
  const yGround = -(Ry + gH), finTop = H + yGround;
  // asa
  const W = o.wing, half = S / 2, sw = Math.tan(W.sweep * DEG), dh = Math.tan(W.dih * DEG), y0 = W.y * Ry, zLE = zf(W.z), rc = W.rc * L, tc = W.tc * rc;
  const st = [], at = (s) => {
    const le = zLE + s * half * sw;
    let te; if (W.kink && s < W.kink) te = zLE + rc + s * half * sw * 0.25; else { const k = W.kink || 0, teK = zLE + rc + k * half * sw * 0.25, teT = zLE + half * sw + tc; te = teK + (teT - teK) * ((s - k) / (1 - k)); }
    return { le: V(s * half, y0 + s * half * dh, le), te: V(s * half, y0 + s * half * dh, te), th: (te - le) * (W.t ?? 0.12) * (1 - s * 0.35) };
  };
  for (const s of W.kink ? [0, W.kink, 1] : [0, 1]) st.push(at(s));
  const tip = st[st.length - 1];
  foil(b, st, V(0, 1, 0)); foil(b, mirror(st), V(0, 1, 0));
  // ponta da asa: winglet (sharklet), cerca (A380) ou nada (asa com ponta inclinada, 787/777)
  if (W.tipH) for (const sg of [1, -1]) {
    const c = tip.te.z - tip.le.z, h = W.tipH, out = W.tipOut ?? 0.15;
    const ws = [{ le: V(sg * tip.le.x, tip.le.y, tip.le.z + c * 0.05), te: V(sg * tip.le.x, tip.le.y, tip.te.z), th: c * 0.08 },
      { le: V(sg * (tip.le.x + h * out), tip.le.y + h, tip.le.z + c * 0.05 + h * 0.75), te: V(sg * (tip.le.x + h * out), tip.le.y + h, tip.le.z + c * 0.05 + h * 0.75 + c * 0.42), th: c * 0.04 }];
    foil(b, ws, V(1, 0, 0), { tail: 1 });
    if (W.fence) foil(b, [ws[0], { le: V(sg * tip.le.x, tip.le.y - h * 0.7, tip.le.z + h * 0.4), te: V(sg * tip.le.x, tip.le.y - h * 0.7, tip.le.z + h * 0.4 + c * 0.4), th: c * 0.04 }], V(1, 0, 0), { tail: 1 });
  }
  // motores
  const E = o.eng;
  if (E.type === 'wing') for (const f of E.pos) for (const sg of [1, -1]) {
    const s = at(f), r = E.r * D, len = E.len * L, x = sg * f * half, yw = s.le.y, z0 = s.le.z - len * (E.fwd ?? 0.55), yc = yw - r * 1.12;
    fan(b, x, yc, z0, r, len);
    foil(b, [{ le: V(x, yc + r * 0.7, z0 + len * 0.35), te: V(x, yc + r * 0.7, z0 + len * 1.05), th: r * 0.22 }, { le: V(x, yw, s.le.z + 0.2), te: V(x, yw, s.le.z + (s.te.z - s.le.z) * 0.6), th: r * 0.22 }], V(1, 0, 0));
  }
  if (E.type === 'rear') for (const sg of [1, -1]) {
    const r = E.r * D, len = E.len * L, z0 = zf(E.z), x = sg * (R + r * 1.25), yc = E.y * Ry;
    fan(b, x, yc, z0, r, len);
    foil(b, [{ le: V(sg * R * 0.6, yc, z0 + len * 0.3), te: V(sg * R * 0.6, yc, z0 + len * 0.85), th: r * 0.25 }, { le: V(x, yc, z0 + len * 0.3), te: V(x, yc, z0 + len * 0.85), th: r * 0.25 }], V(0, 1, 0));
  }
  if (E.type === 'prop') for (const f of E.pos) for (const sg of [1, -1]) {
    const s = at(f), r = E.r * D, len = E.len * L, x = sg * f * half, yw = s.le.y, z0 = s.le.z - len * 0.42;
    const nac = new THREE.CylinderGeometry(r * 0.55, r * 0.85, len, 12); nac.rotateX(Math.PI / 2); nac.translate(x, yw - r * 0.55, z0 + len / 2); b.add(nac, { col: 0xdfe2e6 });
    prop(b, x, yw - r * 0.35, z0 - 0.15, E.prop * D, E.blades || 6);
  }
  // deriva (cauda vertical)
  const F = o.fin, fz = zf(F.z), fp = prof(F.z + 0.04), fy = fp.yc + fp.r * sy * 0.9, frc = F.rc * L, fsw = Math.tan(F.sweep * DEG);
  const ftip = { le: V(0, finTop, fz + (finTop - fy) * fsw), te: V(0, finTop, fz + (finTop - fy) * fsw + frc * F.tc), th: frc * F.tc * 0.1 };
  foil(b, [{ le: V(0, fy, fz), te: V(0, fy, fz + frc), th: frc * 0.11 }, ftip], V(1, 0, 0), { tail: 1 });
  // estabilizador horizontal (convencional ou em T, no alto da deriva)
  const Hs = o.hs, hh = Hs.span * S / 2, hsw = Math.tan(Hs.sweep * DEG), hdh = Math.tan(Hs.dih * DEG), hrc = Hs.rc * L;
  let hz, hy; if (Hs.T) { hz = ftip.le.z - hrc * 0.15; hy = finTop - 0.1; } else { hz = zf(Hs.z); const hp = prof(Hs.z + 0.05); hy = hp.yc + (Hs.y ?? 0.1) * hp.r; }
  const hst = [{ le: V(0, hy, hz), te: V(0, hy, hz + hrc), th: hrc * 0.1 }, { le: V(hh, hy + hh * hdh, hz + hh * hsw), te: V(hh, hy + hh * hdh, hz + hh * hsw + hrc * Hs.tc), th: hrc * Hs.tc * 0.09 }];
  foil(b, hst, V(0, 1, 0), { tail: Hs.T ? 1 : 0 }); foil(b, mirror(hst), V(0, 1, 0), { tail: Hs.T ? 1 : 0 });
  // trem de pouso (recolhe em voo)
  const G = o.gear, wr = gH * (G.wr ?? 0.36);
  gearLeg(b, 0, zf(G.nose), -Ry * 0.7, yGround, wr * 0.75, 2);
  for (const sg of [1, -1]) gearLeg(b, sg * G.track * half, zf(G.main), y0 - 0.2, yGround, wr, G.wheels ?? 2);
  if (G.center) gearLeg(b, 0, zf(G.main) + 0.04 * L, -Ry * 0.8, yGround, wr, 2);
  if (o.sponson) for (const sg of [1, -1]) { const sp = new THREE.SphereGeometry(1, 12, 8); sp.scale(R * 0.32, R * 0.35, L * 0.11); sp.translate(sg * R * 0.85, -Ry * 0.72, zf(o.wing.z + 0.06)); b.add(sp, { col: 0xd5d8dc }); }
  return { g: b.geometry(), ref: { L, S, H }, ground: -yGround, R: Ry };
}
// monomotor a hélice (asa alta tipo Cessna 172 ou asa baixa tipo Cirrus)
function single(low) {
  const b = new Builder(), L = low ? 7.9 : 8.3, S = low ? 11.7 : 11.0, H = 2.7, R = 0.6, gH = 0.62, zf = (f) => -L / 2 + f * L;
  const prof = fuselage(b, { L, R, sy: 1.2, nose: 0.16, tail: 0.42, tailR: 0.12, up: 0.92, droop: 0.05, np: 1.6, cpA: 1.02, cpB: 1.5, cpY: -0.05, win: [0, 0, 0] });
  // vidros da cabine (faixa escura dos dois lados e para-brisa)
  const gl = new THREE.BoxGeometry(R * 2.06, R * 0.62, L * 0.2); gl.translate(0, R * 0.55, zf(0.27)); b.add(gl, { col: 0x10151c });
  const yG = -(R * 1.2 + gH), half = S / 2, wy = low ? -R * 0.9 : R * 1.25, wz = zf(low ? 0.25 : 0.23), rc = low ? 1.5 : 1.5;
  const st = [{ le: V(0, wy, wz), te: V(0, wy, wz + rc), th: rc * 0.13 }, { le: V(half, wy + half * (low ? 0.08 : 0.03), wz + 0.1), te: V(half, wy + half * (low ? 0.08 : 0.03), wz + rc * (low ? 0.6 : 0.95)), th: rc * 0.08 }];
  foil(b, st, V(0, 1, 0)); foil(b, mirror(st), V(0, 1, 0));
  if (!low) for (const sg of [1, -1]) foil(b, [{ le: V(sg * R * 0.9, -R * 0.6, wz + 0.4), te: V(sg * R * 0.9, -R * 0.6, wz + 0.62), th: 0.05 }, { le: V(sg * half * 0.5, wy, wz + 0.4), te: V(sg * half * 0.5, wy, wz + 0.62), th: 0.05 }], V(0, 0, 1));
  const fz = zf(0.82), fy = prof(0.84).yc + prof(0.84).r * 1.2 * 0.8, ftop = H + yG;
  foil(b, [{ le: V(0, fy, fz), te: V(0, fy, fz + 1.3), th: 0.12 }, { le: V(0, ftop, fz + (ftop - fy) * 0.6), te: V(0, ftop, fz + (ftop - fy) * 0.6 + 0.75), th: 0.06 }], V(1, 0, 0), { tail: 1 });
  const hs = [{ le: V(0, fy - 0.15, zf(0.86)), te: V(0, fy - 0.15, zf(0.86) + 0.9), th: 0.08 }, { le: V(1.7, fy - 0.1, zf(0.86) + 0.2), te: V(1.7, fy - 0.1, zf(0.86) + 0.8), th: 0.05 }];
  foil(b, hs, V(0, 1, 0)); foil(b, mirror(hs), V(0, 1, 0));
  prop(b, 0, -0.05, zf(0) - 0.05, 0.95, 2);
  gearLeg(b, 0, zf(0.1), -R * 0.8, yG, 0.2, 1, false);
  for (const sg of [1, -1]) gearLeg(b, sg * 1.2, zf(0.36), -R * 0.9, yG, 0.25, 1, false);
  return { g: b.geometry(), ref: { L, S, H }, ground: -yG, R: R * 1.2 };
}
function heli() {
  const b = new Builder(), L = 12.9, S = 10.7, H = 3.3, R = 0.9, zf = (z) => z;
  const prof = fuselage(b, { L: 5.2, R, sy: 1.12, nose: 0.42, tail: 0.6, tailR: 0.32, up: 1.1, droop: 0.15, np: 1.8, cockpit: false, glass: 0.36, tail1: true, win: [0, 0, 0] });
  void prof; void zf;
  const boom = new THREE.CylinderGeometry(0.16, 0.3, 5.6, 10); boom.rotateX(Math.PI / 2); boom.translate(0, 0.45, 2.6 + 2.8); b.add(boom, { tail: 1 });
  const yG = -(R * 1.12 + 0.55), top = R * 1.12;
  foil(b, [{ le: V(0, 0.45, 7.6), te: V(0, 0.45, 8.4), th: 0.1 }, { le: V(0, 2.0, 8.2), te: V(0, 2.0, 8.75), th: 0.06 }], V(1, 0, 0), { tail: 1 });
  const hs = [{ le: V(0, 0.45, 6.6), te: V(0, 0.45, 7.1), th: 0.06 }, { le: V(1.1, 0.45, 6.65), te: V(1.1, 0.45, 7.05), th: 0.04 }]; foil(b, hs, V(0, 1, 0), { tail: 1 }); foil(b, mirror(hs), V(0, 1, 0), { tail: 1 });
  for (const sg of [1, -1]) {
    const sk = new THREE.CylinderGeometry(0.06, 0.06, 3.6, 6); sk.rotateX(Math.PI / 2); sk.translate(sg * 1.05, yG + 0.06, 0.1); b.add(sk, { col: 0x3a3d42 });
    for (const z of [-0.8, 0.9]) { const c = new THREE.CylinderGeometry(0.045, 0.045, 0.9, 6); c.rotateZ(sg * 0.5); c.translate(sg * 0.85, yG + 0.45, z); b.add(c, { col: 0x3a3d42 }); }
  }
  const mast = new THREE.CylinderGeometry(0.12, 0.18, 0.55, 8); mast.translate(0, top + 0.25, 0.25); b.add(mast, { col: 0x3a3d42 });
  const hub = [0, top + 0.55, 0.25];
  for (let i = 0; i < 3; i++) { const g = new THREE.BoxGeometry(S / 2, 0.05, 0.32); g.translate(S / 4, 0, 0); g.rotateY((i / 3) * Math.PI * 2); g.translate(...hub); b.add(g, { col: 0x1f2226, spin: 1, sc: hub }); }
  const th = [0.28, 0.75, 8.55];
  for (let i = 0; i < 2; i++) { const g = new THREE.BoxGeometry(0.04, 0.85, 0.16); g.translate(0, 0.42, 0); g.rotateX(i * Math.PI); g.translate(...th); b.add(g, { col: 0x1f2226, spin: 3, sc: th }); }
  return { g: b.geometry(), ref: { L, S, H }, ground: -yG, R: R * 1.12 };
}
// parâmetros por família (medidas de referência: A320, E195, CRJ900, Challenger 350, 787-9, 747-400, A340-600, A380, ATR 72)
const FAMS = {
  narrow: () => jet({ L: 37.6, S: 35.8, H: 11.8, D: 3.95, gH: 1.75, win: [0.3, 0, 0.53], nose: 0.1, tail: 0.74, tailR: 0.09,
    wing: { z: 0.33, rc: 0.17, tc: 0.27, sweep: 27, dih: 5.5, y: -0.55, kink: 0.33, tipH: 2.4 }, eng: { type: 'wing', pos: [0.33], r: 0.3, len: 0.13 },
    fin: { z: 0.79, rc: 0.17, tc: 0.38, sweep: 37 }, hs: { z: 0.83, span: 0.35, rc: 0.09, tc: 0.4, sweep: 31, dih: 6 }, gear: { nose: 0.13, main: 0.5, track: 0.21 } }),
  regional: () => jet({ L: 38.7, S: 28.7, H: 10.6, D: 3.01, gH: 1.45, win: [0.28, 0, 0.53], nose: 0.1, tail: 0.75, tailR: 0.09,
    wing: { z: 0.36, rc: 0.15, tc: 0.3, sweep: 25, dih: 5, y: -0.6, kink: 0.32, tipH: 1.8 }, eng: { type: 'wing', pos: [0.31], r: 0.34, len: 0.11, fwd: 0.6 },
    fin: { z: 0.78, rc: 0.17, tc: 0.4, sweep: 38 }, hs: { z: 0.84, span: 0.36, rc: 0.08, tc: 0.42, sweep: 30, dih: 6 }, gear: { nose: 0.12, main: 0.52, track: 0.2 } }),
  rear: () => jet({ L: 36.2, S: 24.9, H: 7.5, D: 2.69, gH: 1.1, win: [0.25, 0, 0.53], nose: 0.1, tail: 0.7, tailR: 0.14, up: 0.7,
    wing: { z: 0.42, rc: 0.15, tc: 0.32, sweep: 26, dih: 3, y: -0.62, kink: 0.25, tipH: 1.3 }, eng: { type: 'rear', r: 0.33, len: 0.13, z: 0.71, y: 0.3 },
    fin: { z: 0.8, rc: 0.14, tc: 0.6, sweep: 40 }, hs: { T: true, span: 0.33, rc: 0.08, tc: 0.5, sweep: 32, dih: 2 }, gear: { nose: 0.1, main: 0.57, track: 0.2 } }),
  biz: () => jet({ L: 20.9, S: 21.0, H: 6.1, D: 2.2, gH: 0.85, win: [0.22, 0, 0.95], nose: 0.15, tail: 0.66, tailR: 0.14, up: 0.6, np: 2.6,
    wing: { z: 0.45, rc: 0.16, tc: 0.38, sweep: 28, dih: 3, y: -0.6, tipH: 1.4, tipOut: 0.2 }, eng: { type: 'rear', r: 0.33, len: 0.17, z: 0.67, y: 0.35 },
    fin: { z: 0.78, rc: 0.15, tc: 0.6, sweep: 45 }, hs: { T: true, span: 0.35, rc: 0.085, tc: 0.55, sweep: 33, dih: 0 }, gear: { nose: 0.1, main: 0.58, track: 0.18, wheels: 1 } }),
  wide: () => jet({ L: 62.8, S: 60.1, H: 17.0, D: 5.77, gH: 2.6, win: [0.27, 0, 0.53], nose: 0.085, tail: 0.76, tailR: 0.08,
    wing: { z: 0.33, rc: 0.19, tc: 0.17, sweep: 32, dih: 6, y: -0.5, kink: 0.32, t: 0.11 }, eng: { type: 'wing', pos: [0.33], r: 0.29, len: 0.105, fwd: 0.65 },
    fin: { z: 0.8, rc: 0.15, tc: 0.36, sweep: 40 }, hs: { z: 0.84, span: 0.34, rc: 0.075, tc: 0.38, sweep: 34, dih: 7 }, gear: { nose: 0.12, main: 0.52, track: 0.18, wheels: 2, wr: 0.3 } }),
  jumbo: () => jet({ L: 70.7, S: 64.4, H: 19.4, D: 6.5, gH: 2.8, win: [0.25, 1.16, 0.53], nose: 0.1, tail: 0.75, tailR: 0.08, hump: { end: 0.35, h: 0.55 },
    wing: { z: 0.3, rc: 0.2, tc: 0.2, sweep: 37.5, dih: 7, y: -0.48, kink: 0.32, tipH: 1.9, tipOut: 0.45 }, eng: { type: 'wing', pos: [0.39, 0.69], r: 0.23, len: 0.078, fwd: 0.6 },
    fin: { z: 0.79, rc: 0.15, tc: 0.33, sweep: 45 }, hs: { z: 0.83, span: 0.34, rc: 0.08, tc: 0.33, sweep: 37, dih: 7 }, gear: { nose: 0.1, main: 0.5, track: 0.12, wheels: 2, center: true } }),
  quad: () => jet({ L: 75.4, S: 63.5, H: 17.9, D: 5.64, gH: 2.6, win: [0.27, 0, 0.53], nose: 0.08, tail: 0.78, tailR: 0.08,
    wing: { z: 0.34, rc: 0.17, tc: 0.18, sweep: 31, dih: 6, y: -0.5, kink: 0.3, tipH: 2.7 }, eng: { type: 'wing', pos: [0.38, 0.66], r: 0.22, len: 0.075, fwd: 0.65 },
    fin: { z: 0.81, rc: 0.13, tc: 0.36, sweep: 42 }, hs: { z: 0.85, span: 0.33, rc: 0.065, tc: 0.38, sweep: 33, dih: 7 }, gear: { nose: 0.1, main: 0.53, track: 0.17, center: true } }),
  a380: () => jet({ L: 72.7, S: 79.8, H: 24.1, D: 7.14, gH: 3.0, sy: 1.18, win: [-0.06, 0.56, 0.53], nose: 0.09, tail: 0.72, tailR: 0.09, up: 0.85,
    wing: { z: 0.31, rc: 0.245, tc: 0.17, sweep: 33.5, dih: 5.6, y: -0.5, kink: 0.3, tipH: 2.2, fence: true, tipOut: 0, t: 0.11 }, eng: { type: 'wing', pos: [0.32, 0.6], r: 0.21, len: 0.07, fwd: 0.65 },
    fin: { z: 0.78, rc: 0.18, tc: 0.36, sweep: 40 }, hs: { z: 0.82, span: 0.38, rc: 0.1, tc: 0.38, sweep: 35, dih: 6 }, gear: { nose: 0.11, main: 0.5, track: 0.13, center: true, wheels: 2 } }),
  prop: () => jet({ L: 27.2, S: 27.1, H: 7.7, D: 2.57, gH: 1.1, win: [0.2, 0, 0.75], nose: 0.08, tail: 0.66, tailR: 0.1, up: 1.05, droop: 0.28,
    wing: { z: 0.4, rc: 0.085, tc: 0.55, sweep: 3, dih: 2.5, y: 0.98, t: 0.15 }, eng: { type: 'prop', pos: [0.3], r: 0.42, len: 0.2, prop: 0.76, blades: 6 },
    fin: { z: 0.77, rc: 0.17, tc: 0.55, sweep: 35 }, hs: { T: true, span: 0.27, rc: 0.075, tc: 0.6, sweep: 8, dih: 0 }, gear: { nose: 0.08, main: 0.46, track: 0.07, wheels: 2 }, sponson: true }),
  ga: () => single(false),
  galow: () => single(true),
  heli: () => heli(),
};
const FAM_KEYS = Object.keys(FAMS);
export { FAMS, TYPES };

// ---------------- material ----------------
export function planeMaterial(uTime) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.15, roughness: 0.42, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aK; attribute vec3 aS; attribute vec3 aW; attribute vec3 iTail; attribute float iGear; uniform float uTime; varying vec3 vObj; varying vec3 vW; varying float vCab;')
      .replace('#include <begin_vertex>', `vec3 transformed = vec3(position);
        if (aK.z > 0.5) { float ang = uTime * (aK.z < 1.5 ? 27.0 : aK.z < 2.5 ? 31.0 : 47.0); float cs = cos(ang), sn = sin(ang); vec3 q = transformed - aS;
          if (aK.z < 1.5) q.xz = mat2(cs, -sn, sn, cs) * q.xz; else if (aK.z < 2.5) q.xy = mat2(cs, -sn, sn, cs) * q.xy; else q.yz = mat2(cs, -sn, sn, cs) * q.yz;
          transformed = q + aS; }
        if (aK.y > 0.5 && iGear < 0.5) transformed = vec3(0.0);`)
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb = mix(vColor.rgb, iTail, aK.x); vObj = position; vW = aW; vCab = aK.w;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj; varying vec3 vW; varying float vCab;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vW.z > 0.0 && vCab > 0.985) { // janelas: fileira de quadradinhos escuros (de longe vira uma faixa)
          float hw = 0.16 + vW.z * 0.06;
          float band = 1.0 - smoothstep(hw * 0.6, hw, abs(vObj.y - vW.x));
          if (vW.y != 0.0) band = max(band, 1.0 - smoothstep(hw * 0.6, hw, abs(vObj.y - vW.y)));
          float u = vObj.z / vW.z, f = fract(u), fw = fwidth(u);
          float dash = smoothstep(0.3, 0.42, f) * (1.0 - smoothstep(0.78, 0.9, f));
          dash = mix(dash, 0.5, clamp(fw * 1.6 - 0.3, 0.0, 1.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.02, 0.025, 0.035), band * dash);
        }`);
  };
  m.customProgramCacheKey = () => 'atlas-plane';
  return m;
}
// pontinho redondo (avião longe e luzes de navegação)
function dotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

// ---------------- dados ----------------
const API = 'https://api.adsb.lol/v2';
// Duas fontes ao mesmo tempo (a que responder primeiro vale; as duas se completam):
// 1) adsb.lol: traz o tipo de cada avião (A320, B789…), mas não manda o cabeçalho que libera o navegador a ler a
//    resposta (CORS); por isso passa por um repassador público. Tenta direto uma vez por hora (se um dia liberarem,
//    fica mais rápido) e depois só pelos repassadores, que às vezes demoram ou falham.
// 2) OpenSky Network: o navegador lê direto (rápido), mas não diz o modelo do avião, só a categoria (leve, grande,
//    pesado, helicóptero…). O tipo vem da memória: todo avião que o adsb.lol já identificou fica guardado no aparelho.
const RELAYS = [
  { n: 'direto', u: (url) => url },
  { n: 'allorigins', u: (url) => 'https://api.allorigins.win/raw?url=' + encodeURIComponent(url) },
  // o allorigins falha à toa uma vez a cada duas ou três (erro 5xx), e quase sempre acerta na tentativa seguinte
  { n: 'allorigins', u: (url) => 'https://api.allorigins.win/raw?url=' + encodeURIComponent(url.replace(/_=\d+/, '_=' + (Date.now() % 1e7))) },
  { n: 'codetabs', u: (url) => 'https://api.codetabs.com/v1/proxy/?quest=' + encodeURIComponent(url) },
];
async function getJSON(url, tries, check = (j) => j && Array.isArray(j.ac)) {
  let lastErr = null;
  for (const R of tries) {
    if (R.bad && performance.now() < R.bad) continue;
    const ac = new AbortController(), timer = setTimeout(() => ac.abort(), R.n === 'direto' ? 8000 : 20000);
    try {
      const r = await fetch(R.u(url), { signal: ac.signal, credentials: 'omit', cache: 'no-store' });
      if (r.status === 429) { R.bad = performance.now() + 900000; throw new Error('limite de pedidos'); }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      if (!check(j)) throw new Error('resposta sem aviões');
      R.bad = 0; return { j, via: R.n };
    } catch (e) { lastErr = e; if (!R.bad || R.bad < performance.now()) R.bad = performance.now() + (R.n === 'direto' ? 3.6e6 : 45000); } finally { clearTimeout(timer); }
  }
  throw lastErr || new Error('sem rede');
}
const OSKY = [{ n: 'opensky', u: (url) => url }];
// memória dos tipos (código hexadecimal do avião → modelo), para a OpenSky
let TC = {};
try { TC = JSON.parse(localStorage.getItem('jdm-actype') || '{}') || {}; } catch (e) { /* sem memória */ }
function rememberTypes(list) {
  let n = 0;
  for (const a of list) if (a.hex && a.t && TC[a.hex] !== a.t) { TC[a.hex] = a.t; n++; }
  if (!n) return;
  const keys = Object.keys(TC); if (keys.length > 5000) for (const k of keys.slice(0, keys.length - 4000)) delete TC[k];
  try { localStorage.setItem('jdm-actype', JSON.stringify(TC)); } catch (e) { /* cheio */ }
}
const OS_CAT = { 2: 'A1', 3: 'A2', 4: 'A3', 5: 'A4', 6: 'A5', 7: 'A6', 8: 'A7', 9: 'B1', 12: 'B4' };
// vetor de estado da OpenSky → o mesmo formato do adsb.lol
function fromOpenSky(j) {
  const out = [], t = j.time || Date.now() / 1000;
  for (const v of j.states || []) {
    const cat = v[17] | 0; if (cat >= 13) continue; // veículos de pista, obstáculos, drones
    if (!Number.isFinite(v[5]) || !Number.isFinite(v[6])) continue;
    const cs = (v[1] || '').trim(), hex = v[0];
    out.push({ hex, flight: cs, t: TC[hex], lat: v[6], lon: v[5], alt_baro: v[8] ? 'ground' : Number.isFinite(v[7]) ? v[7] / FT : undefined,
      alt_geom: Number.isFinite(v[13]) && !v[8] ? v[13] / FT : undefined, gs: (v[9] || 0) / KT, track: v[10], geom_rate: Number.isFinite(v[11]) ? v[11] / FPM : 0,
      seen_pos: Math.max(0, t - (v[3] || v[4] || t)), category: OS_CAT[cat] || (/^[A-Z]{3}\d/.test(cs) ? 'A3' : 'A1') });
  }
  return { ac: out, now: t * 1000 };
}
export const typeInfo = (t, cat) => TYPES[t] || TYPES[CAT[cat]] || TYPES.A320;
export function airlineOf(cs) { const m = /^([A-Z]{3})\d/.exec(cs || ''); return m && AIR[m[1]] ? AIR[m[1]][0] : ''; }
function parse(a, now) {
  if (!Number.isFinite(a.lat) || !Number.isFinite(a.lon)) return null;
  const ground = a.alt_baro === 'ground';
  if (/^C/.test(a.category || '') || (ground && !a.t && !a.flight && !TC[a.hex])) return null; // carros de pista e obstáculos (sem tipo, sem voo)
  const altFt = Number.isFinite(a.alt_geom) ? a.alt_geom : Number.isFinite(a.alt_baro) ? a.alt_baro : null;
  if (!ground && altFt == null) return null;
  const cs = (a.flight || '').trim(), type = a.t || TC[a.hex] || '', ti = typeInfo(type, a.category), m = /^([A-Z]{3})\d/.exec(cs);
  const tail = m && AIR[m[1]] ? AIR[m[1]][1] : (ti.fam === 'narrow' || ti.fam === 'wide' || ti.fam === 'regional' ? '#5c6470' : PALETTE[hashOf(a.hex || cs) % PALETTE.length]);
  return {
    hex: a.hex, cs, reg: a.r || '', type, ti, fam: ti.fam, tail: new THREE.Color(tail), desc: TYPES[type] ? ti.name : FAM_NAME[ti.fam],
    lat: a.lat, lon: a.lon, alt: ground ? null : altFt * FT, ground, gs: (a.gs || 0) * KT, trk: Number.isFinite(a.track) ? a.track : Number.isFinite(a.true_heading) ? a.true_heading : 0,
    vr: (Number.isFinite(a.geom_rate) ? a.geom_rate : Number.isFinite(a.baro_rate) ? a.baro_rate : 0) * FPM, rate: Number.isFinite(a.track_rate) ? a.track_rate : null,
    t0: now - (a.seen_pos ?? a.seen ?? 0) * 1000, contrail: hashOf(a.hex || 'x') % 10 < 7,
  };
}
export const fmtAlt = (m) => (m == null ? 'no chão' : m >= 1000 ? new Intl.NumberFormat('pt-BR').format(Math.round(m / 10) * 10) + ' m' : Math.round(m) + ' m');

// ---------------- avião animado no mundo ----------------
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(0, 0, 0, 'YXZ'), tmpP = new THREE.Vector3(), tmpS = new THREE.Vector3(), tmpV = new THREE.Vector3();
const CAP = 40; // aviões desenhados por família (os mais próximos)
export class Planes {
  constructor(scene, frame, terrain, camera) {
    this.frame = frame; this.terrain = terrain; this.camera = camera;
    this.map = new Map(); this.on = true; this.status = 'Aviões ao vivo: aguardando o início do voo';
    this.src = { A: { busy: false, lastT: -1e9, center: null, fails: 0, okAt: 0, every: 15000 }, B: { busy: false, lastT: -1e9, center: null, fails: 0, okAt: 0, every: 20000 } };
    this.sel = null; this.list = []; this.uTime = { value: 0 };
    this.group = new THREE.Group(); this.group.name = 'planes'; scene.add(this.group);
    const mat = planeMaterial(this.uTime);
    this.fams = {};
    for (const k of FAM_KEYS) {
      const M = FAMS[k](), g = M.g;
      const tail = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3), gear = new THREE.InstancedBufferAttribute(new Float32Array(CAP), 1);
      tail.setUsage(THREE.DynamicDrawUsage); gear.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('iTail', tail); g.setAttribute('iGear', gear);
      const im = new THREE.InstancedMesh(g, mat, CAP); im.count = 0; im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.visible = false;
      this.group.add(im);
      this.fams[k] = { im, M, tail, gear, n: 0 };
    }
    // pontos: avião longe (pontinho) e luzes de navegação à noite
    const NP = 1200;
    this.pts = new THREE.BufferGeometry();
    this.pts.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NP * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.pts.setAttribute('color', new THREE.BufferAttribute(new Float32Array(NP * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.pts.setDrawRange(0, 0); this.NP = NP;
    this.dots = new THREE.Points(this.pts, new THREE.PointsMaterial({ size: 4, sizeAttenuation: false, vertexColors: true, map: dotTexture(), transparent: true, depthWrite: false, alphaTest: 0.02 }));
    this.dots.frustumCulled = false; this.dots.renderOrder = 4; this.group.add(this.dots);
    // rastros de condensação (acima de ~8 km): cone longo, transparente, que some no fim
    const cg = new THREE.CylinderGeometry(1, 0.06, 1, 8, 8, true); cg.rotateX(Math.PI / 2); cg.translate(0, 0, 0.5);
    const cc = new Float32Array(cg.attributes.position.count * 4);
    for (let i = 0; i < cg.attributes.position.count; i++) { const z = cg.attributes.position.getZ(i); cc.set([1, 1, 1, smooth(0, 0.04, z) * (1 - smooth(0.25, 1, z)) * 0.7], i * 4); }
    cg.setAttribute('color', new THREE.BufferAttribute(cc, 4));
    this.trails = new THREE.InstancedMesh(cg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, opacity: 0.8 }), 64);
    this.trails.count = 0; this.trails.frustumCulled = false; this.trails.renderOrder = 3; this.group.add(this.trails);
    // nomes dos voos na tela
    this.labelEl = document.getElementById('labels'); this.pool = [];
    for (let i = 0; i < 7; i++) { const d = document.createElement('div'); d.className = 'wl pl'; d.style.display = 'none'; this.labelEl?.appendChild(d); this.pool.push(d); }
    this.time = 0;
  }
  setOn(v) { this.on = v; if (!v) { this.group.visible = false; for (const d of this.pool) d.style.display = 'none'; this.status = 'Aviões ao vivo desligados'; } else { this.group.visible = true; this.src.A.lastT = this.src.B.lastT = -1e9; } }
  // posição prevista agora (anda pelo rumo e pela velocidade desde o último dado; curva se estava virando)
  state(p, now = Date.now()) {
    const dt = clamp((now - p.t0) / 1000, 0, 90);
    let trk = p.trk, n = 0, e = 0;
    const rate = p.rate != null && Math.abs(p.rate) > 0.05 && Math.abs(p.rate) < 6 ? p.rate : 0;
    if (rate && p.gs > 1) {
      const tt = Math.min(dt, 40), w = rate * DEG, r = p.gs / w, a0 = p.trk * DEG, a1 = a0 + w * tt;
      n = r * (Math.sin(a1) - Math.sin(a0)); e = -r * (Math.cos(a1) - Math.cos(a0)); trk = p.trk + rate * tt;
      const rest = dt - tt; if (rest > 0) { n += Math.cos(a1) * p.gs * rest; e += Math.sin(a1) * p.gs * rest; }
    } else { const d = p.gs * dt; n = Math.cos(trk * DEG) * d; e = Math.sin(trk * DEG) * d; }
    const k = Math.exp(-(this.time - (p.fixT ?? -99)) / 2.5); // correção suave depois de um dado novo
    n += (p.en || 0) * k; e += (p.ee || 0) * k;
    const lat = p.lat + n / 111320, lon = p.lon + e / (111320 * Math.cos(p.lat * DEG));
    let alt = p.alt; if (alt != null) alt = Math.max(alt + p.vr * Math.min(dt, 45) + (p.eu || 0) * k, -50);
    return { lat, lon, alt, trk: ((trk % 360) + 360) % 360, gs: p.gs, vr: p.vr, ground: p.ground };
  }
  get(hex) { return this.map.get(hex) || null; }
  adopt(p) { if (!p) return null; const o = this.map.get(p.hex); if (o) return o; p.fixT = -99; p.seenT = Date.now(); this.map.set(p.hex, p); return p; }
  merge(list, now) {
    for (const a of list) {
      const p = parse(a, now); if (!p || !p.hex) continue;
      const o = this.map.get(p.hex);
      if (o) {
        if (p.t0 < o.t0 - 500) { o.seenT = now; continue; } // dado mais velho que o que já temos (a outra fonte foi mais rápida)
        // atualiza: a diferença entre onde ele estava sendo mostrado e o dado novo some em ~2,5 s
        const before = this.state(o, Date.now());
        const keepType = !p.type && o.type; // a OpenSky não sabe o modelo: fica o que já se sabia
        Object.assign(o, { lat: p.lat, lon: p.lon, alt: p.alt, ground: p.ground, gs: p.gs, vr: p.vr, t0: p.t0, cs: p.cs || o.cs, reg: p.reg || o.reg });
        if (!keepType) Object.assign(o, { type: p.type, ti: p.ti, fam: p.fam, tail: p.tail, desc: p.desc });
        if (p.rate != null) o.rate = p.rate; else if (o.trkT != null && p.t0 > o.trkT + 2000) { let d = p.trk - o.trk; d = ((d + 540) % 360) - 180; o.rate = clamp(d / ((p.t0 - o.trkT) / 1000), -4, 4); }
        o.trk = p.trk; o.trkT = p.t0;
        o.en = 0; o.ee = 0; o.eu = 0; o.fixT = this.time;
        const after = this.state(o, Date.now());
        const en = (before.lat - after.lat) * 111320, ee = (before.lon - after.lon) * 111320 * Math.cos(p.lat * DEG);
        if (Math.hypot(en, ee) < 4000) { o.en = en; o.ee = ee; o.eu = before.alt != null && after.alt != null ? before.alt - after.alt : 0; } else o.fixT = -99;
        o.seenT = now;
      } else { p.trkT = p.t0; p.seenT = now; p.fixT = -99; this.map.set(p.hex, p); }
    }
    for (const [h, p] of this.map) if (now - (p.seenT || 0) > 50000 && h !== this.sel) this.map.delete(h);
  }
  // fonte 1: adsb.lol (pelo repassador); fonte 2: OpenSky (direto)
  async refreshA(lat, lon) {
    const S = this.src.A; S.busy = true;
    const la = Math.round(lat * 2) / 2, lo = Math.round(lon * 2) / 2; // posição arredondada (meio grau) no pedido
    try {
      const { j, via } = await getJSON(`${API}/point/${la}/${lo}/120?_=${Date.now() % 1e7}`, RELAYS);
      rememberTypes(j.ac);
      this.merge(j.ac, Number.isFinite(j.now) && Math.abs(j.now - Date.now()) < 120000 ? j.now : Date.now());
      Object.assign(S, { center: { lat: la, lon: lo }, via, fails: 0, okAt: performance.now(), n: j.ac.length });
    } catch (e) { S.fails++; S.err = String(e && e.message || e); } finally { S.busy = false; S.lastT = performance.now(); }
  }
  async refreshB(lat, lon) {
    const S = this.src.B; S.busy = true;
    const la = Math.round(lat * 2) / 2, lo = Math.round(lon * 2) / 2, dLon = Math.min(2 / Math.max(Math.cos(la * DEG), 0.2), 3.1);
    const url = `https://opensky-network.org/api/states/all?lamin=${la - 2}&lomin=${(lo - dLon).toFixed(2)}&lamax=${la + 2}&lomax=${(lo + dLon).toFixed(2)}&extended=1`;
    try {
      const { j } = await getJSON(url, OSKY, (r) => r && 'states' in r);
      const d = fromOpenSky(j);
      this.merge(d.ac, Math.abs(d.now - Date.now()) < 120000 ? d.now : Date.now());
      Object.assign(S, { center: { lat: la, lon: lo }, via: 'opensky', fails: 0, okAt: performance.now(), n: d.ac.length });
    } catch (e) { S.fails++; S.err = String(e && e.message || e); } finally { S.busy = false; S.lastT = performance.now(); }
  }
  // busca no mundo inteiro: por voo (callsign), matrícula, código hexadecimal ou tipo (A388, B748…)
  async search(q) {
    q = q.trim().toUpperCase().replace(/\s+/g, ''); if (!q) return [];
    const urls = [];
    if (/^[A-Z0-9]{2,4}$/.test(q) && TYPES[q]) urls.push(`${API}/type/${q}`);
    if (/^[A-Z0-9]{3,8}$/.test(q)) urls.push(`${API}/callsign/${q}`);
    if (/^[A-Z0-9-]{3,8}$/.test(q)) urls.push(`${API}/reg/${q}`);
    if (/^[0-9A-F]{6}$/.test(q)) urls.push(`${API}/hex/${q.toLowerCase()}`);
    const out = new Map(), now = Date.now();
    for (const u of urls) {
      try { const { j } = await getJSON(u, RELAYS); rememberTypes(j.ac); for (const a of j.ac) { const p = parse(a, now); if (p && !out.has(p.hex)) out.set(p.hex, this.map.get(p.hex) || p); } } catch (e) { /* tenta o próximo */ }
      if (out.size) break;
    }
    return [...out.values()];
  }
  async byTypes(codes) {
    const out = [], now = Date.now();
    for (const c of codes) { try { const { j } = await getJSON(`${API}/type/${c}`, RELAYS); rememberTypes(j.ac); for (const a of j.ac) { const p = parse(a, now); if (p) out.push(this.map.get(p.hex) || p); } } catch (e) { /* segue */ } }
    return out;
  }
  // posição na cena: igual ao relevo (até 20 km plano; depois, rumo e distância de verdade na esfera) e curvatura da Terra
  place(lat, lon, h, C, camLat, camLon, out) {
    const L = this.frame.toLocal(lat, lon);
    let x = L.x - C.x, z = L.z - C.z, d = Math.hypot(x, z);
    const w = smooth(20000, 120000, d);
    if (w > 0) {
      const la1 = camLat * DEG, la2 = lat * DEG; let dl = (lon - camLon) * DEG; dl -= Math.PI * 2 * Math.floor((dl + Math.PI) / (Math.PI * 2));
      const s1 = Math.sin((la2 - la1) / 2), s2 = Math.sin(dl / 2), a = s1 * s1 + Math.cos(la1) * Math.cos(la2) * s2 * s2;
      const dg = 2 * RE * Math.asin(Math.min(Math.sqrt(a), 1));
      const brg = Math.atan2(Math.sin(dl) * Math.cos(la2), Math.cos(la1) * Math.sin(la2) - Math.sin(la1) * Math.cos(la2) * Math.cos(dl));
      x += (Math.sin(brg) * dg - x) * w; z += (-Math.cos(brg) * dg - z) * w; d = Math.hypot(x, z);
    }
    const th = d / RE, s = Math.sin(th), c = Math.cos(th), hs = Math.sin(th / 2), k = d > 1e-3 ? (RE + h) * s / d : 1;
    out.set(x * k, h * c - RE * 2 * hs * hs, z * k);
    return d;
  }
  update(dt, C, camLat, camLon, camAlt, night, active, light) {
    this.time += dt; this.uTime.value = this.time;
    if (!this.on) return;
    const now = Date.now(), pnow = performance.now();
    // baixa os aviões perto de onde o jogador está (a cada 15–20 s, ou já se ele foi para longe)
    let okAt = 0, fails = 0, vias = [];
    for (const k of ['A', 'B']) {
      const S = this.src[k];
      const moved = S.center ? Math.hypot(camLat - S.center.lat, (camLon - S.center.lon) * Math.cos(camLat * DEG)) * 111 : 1e9;
      const wait = S.fails ? Math.min(S.every * 2 ** (S.fails - 1), 120000) : S.every;
      if (active && !S.busy && camAlt < 80000 && (pnow - S.lastT > wait || (moved > 45 && pnow - S.lastT > 4000))) (k === 'A' ? this.refreshA(camLat, camLon) : this.refreshB(camLat, camLon));
      if (S.okAt > okAt) okAt = S.okAt;
      if (S.okAt && pnow - S.okAt < 90000) vias.push(k === 'A' ? 'adsb.lol' : 'OpenSky'); else if (S.fails) fails++;
    }
    const n = this.map.size, age = okAt ? Math.round((pnow - okAt) / 1000) : null;
    this.status = !active ? 'Aviões ao vivo: comece a jogar para ver os voos perto de você'
      : camAlt >= 80000 ? 'Aviões ao vivo: alto demais (os aviões aparecem abaixo de 80 km)'
      : okAt ? `${n} aviões em até 220 km · atualizado há ${age} s · dados: ${vias.join(' + ') || '—'}`
      : fails >= 2 ? 'Não foi possível baixar os voos agora · tentando de novo…' : 'Baixando os voos perto de você…';
    // estados e distâncias
    const list = this.list; list.length = 0;
    for (const p of this.map.values()) {
      const s = this.state(p, now); p.s = s;
      const aoff = altOffset(s.lat, s.lon);
      let y = s.alt != null ? s.alt + aoff : null;
      const L = this.frame.toLocal(s.lat, s.lon), lx = L.x - C.x, lz = L.z - C.z, dh = Math.hypot(lx, lz);
      p.dh = dh; p.lx = L.x; p.lz = L.z;
      // perto: confere o chão (avião no chão fica sobre ele; voando baixo não atravessa o morro)
      if (dh < 25000 && (p.gT == null || this.time - p.gT > 0.7)) { p.gT = this.time; const g = this.terrain.heightAt(L.x, L.z); p.gh = g.ok ? g.h : null; }
      if (dh >= 25000) p.gh = null;
      const M = this.fams[p.fam].M;
      if (s.ground || y == null) y = p.gh != null ? p.gh + M.ground * (p.ti.H / M.ref.H) : null;
      else if (p.gh != null) y = Math.max(y, p.gh + M.ground * (p.ti.H / M.ref.H));
      p.y = y; p.gearDown = s.ground || (y != null && (p.gh != null ? y - p.gh < 900 : s.alt < 700) && s.vr <= 1);
      p.d = y == null ? 1e12 : Math.hypot(dh, y - camAlt);
      list.push(p);
    }
    list.sort((a, b) => a.d - b.d);
    // instâncias
    for (const k of FAM_KEYS) this.fams[k].n = 0;
    const P = this.pts.attributes.position.array, Cc = this.pts.attributes.color.array; let np = 0, nt = 0;
    const day = 1 - night, blink = (this.time % 1.1) < 0.07, beacon = (this.time % 1.3) < 0.12;
    const pushPt = (v, r, g, b) => { if (np >= this.NP) return; P[np * 3] = v.x; P[np * 3 + 1] = v.y; P[np * 3 + 2] = v.z; Cc[np * 3] = r; Cc[np * 3 + 1] = g; Cc[np * 3 + 2] = b; np++; };
    for (const p of list) {
      if (p.y == null || p.d > 230000) continue;
      const s = p.s, F = this.fams[p.fam], M = F.M, ti = p.ti;
      this.place(s.lat, s.lon, p.y, C, camLat, camLon, tmpP);
      p.pos = p.pos || new THREE.Vector3(); p.pos.copy(tmpP);
      // atitude: proa no rumo, nariz pela razão de subida (um pouco para cima na aproximação), asa inclinada na curva
      const pitch = s.ground ? 0 : Math.atan2(s.vr, Math.max(s.gs, 30)) + (p.gearDown ? 0.05 : 0.02);
      const bankT = s.ground || !p.rate ? 0 : clamp(Math.atan(s.gs * p.rate * DEG / 9.81), -0.55, 0.55);
      p.bank = (p.bank || 0) + (bankT - (p.bank || 0)) * Math.min(1, dt * 1.5);
      tmpE.set(pitch, -s.trk * DEG, -p.bank, 'YXZ'); tmpQ.setFromEuler(tmpE);
      const sx = ti.S / M.ref.S, sz = ti.L / M.ref.L, sy = ti.H / M.ref.H; tmpS.set(sx, sy, sz);
      const px = p.d * 0.0012; // tamanho na tela (proporção): só desenha o modelo enquanto ele ocupa ao menos ~1 pixel
      if (p.d < ti.L * 900 && F.n < CAP) {
        tmpM.compose(tmpP, tmpQ, tmpS); F.im.setMatrixAt(F.n, tmpM);
        F.tail.setXYZ(F.n, p.tail.r, p.tail.g, p.tail.b); F.gear.setX(F.n, p.gearDown ? 1 : 0); F.n++;
      }
      void px;
      // pontinho: de longe o avião vira um ponto claro (de dia brilho do sol na fuselagem; à noite as luzes piscando)
      if (p.d > ti.L * 120) {
        const f = clamp((p.d - ti.L * 120) / (ti.L * 200), 0, 1);
        if (night > 0.5) { if (blink) pushPt(tmpP, 3.0 * f, 3.0 * f, 3.0 * f); else if (beacon) pushPt(tmpP, 2.2 * f, 0.2 * f, 0.15 * f); else pushPt(tmpP, 0.9 * f, 0.9 * f, 0.85 * f); }
        else pushPt(tmpP, 0.92 * light * f + 0.05, 0.93 * light * f + 0.05, 0.95 * light * f + 0.06);
      }
      // luzes de navegação de perto à noite: vermelha na asa esquerda, verde na direita, branca na cauda e estroboscópica
      if (night > 0.3 && p.d < 25000 && p.d < ti.L * 900) {
        const hs = ti.S / 2 * 0.98;
        tmpV.set(-hs, 0, 0).applyQuaternion(tmpQ).add(tmpP); pushPt(tmpV, 2.4, 0.15, 0.1);
        tmpV.set(hs, 0, 0).applyQuaternion(tmpQ).add(tmpP); pushPt(tmpV, 0.15, 2.4, 0.5);
        tmpV.set(0, 0, ti.L * 0.5).applyQuaternion(tmpQ).add(tmpP); pushPt(tmpV, 1.6, 1.6, 1.6);
        if (blink) { tmpV.set(-hs, 0, 0).applyQuaternion(tmpQ).add(tmpP); pushPt(tmpV, 4, 4, 4); tmpV.set(hs, 0, 0).applyQuaternion(tmpQ).add(tmpP); pushPt(tmpV, 4, 4, 4); }
        if (beacon) { tmpV.set(0, -M.R * sy, 0).applyQuaternion(tmpQ).add(tmpP); pushPt(tmpV, 3, 0.2, 0.1); }
        if (p.gearDown && !s.ground) for (const sg of [-1, 1]) { tmpV.set(sg * M.R * sx * 1.6, -M.R * sy * 0.6, -ti.L * 0.18).applyQuaternion(tmpQ).add(tmpP); pushPt(tmpV, 6, 6, 5.5); } // faróis de pouso
      }
      // rastro de condensação: avião a jato acima de ~8 km (em 7 de cada 10, como no céu de verdade)
      if (nt < 64 && day > 0.2 && s.alt > 8000 && s.gs > 160 && p.contrail && ti.L > 15 && p.fam !== 'prop' && p.fam !== 'heli' && p.d < 120000) {
        const len = s.gs * 14, r = 2 + ti.S * 0.25;
        tmpV.set(0, 0, ti.L * 0.55).applyQuaternion(tmpQ).add(tmpP);
        tmpS.set(r, r * 0.6, len); tmpM.compose(tmpV, tmpQ, tmpS); this.trails.setMatrixAt(nt++, tmpM);
      }
    }
    for (const k of FAM_KEYS) { const F = this.fams[k]; F.im.count = F.n; F.im.visible = F.n > 0; if (F.n) { F.im.instanceMatrix.needsUpdate = true; F.tail.needsUpdate = true; F.gear.needsUpdate = true; } }
    this.pts.setDrawRange(0, np); this.pts.attributes.position.needsUpdate = true; this.pts.attributes.color.needsUpdate = true;
    this.trails.count = nt; this.trails.visible = nt > 0; if (nt) this.trails.instanceMatrix.needsUpdate = true;
    this.trails.material.opacity = 0.75 * clamp(day * 1.4 - 0.2, 0, 1) * clamp(light * 1.2, 0.2, 1);
    this.labels(camAlt);
  }
  labels(camAlt) {
    if (!this.labelEl) return;
    const cam = this.camera, W = innerWidth, Hh = innerHeight, chosen = [];
    for (const p of this.list) {
      if (chosen.length >= this.pool.length) break;
      if (!p.pos || p.y == null) continue;
      const isSel = p.hex === this.sel;
      if (!isSel && (p.d > 45000 || p.d < 40 || ((p.s.ground || p.s.gs < 25) && p.d > 2500))) continue;
      tmpV.copy(p.pos); tmpV.y += p.ti.H * 0.6; tmpV.applyMatrix4(cam.matrixWorldInverse);
      if (tmpV.z > -1) continue;
      tmpV.applyMatrix4(cam.projectionMatrix);
      const sx = (tmpV.x * 0.5 + 0.5) * W, sy = (-tmpV.y * 0.5 + 0.5) * Hh;
      if (sx < 30 || sx > W - 30 || sy < 40 || sy > Hh - 60) continue;
      if (!isSel && chosen.some((c) => Math.abs(c.sx - sx) < 120 && Math.abs(c.sy - sy) < 34)) continue;
      chosen.push({ p, sx, sy, isSel });
    }
    for (let i = 0; i < this.pool.length; i++) {
      const d = this.pool[i], c = chosen[i];
      if (!c) { if (d.style.display !== 'none') d.style.display = 'none'; continue; }
      const p = c.p, km = p.d >= 1000 ? (p.d / 1000).toFixed(p.d < 10000 ? 1 : 0).replace('.', ',') + ' km' : Math.round(p.d) + ' m';
      const txt = `${p.cs || p.reg || p.hex.toUpperCase()} · ${p.type || p.desc}\n${fmtAlt(p.s.alt)} · ${Math.round(p.s.gs * 3.6)} km/h · ${km}`;
      if (d.dataset.t !== txt) { d.dataset.t = txt; d.textContent = txt; }
      d.classList.toggle('sel', c.isSel);
      d.style.display = 'block';
      d.style.transform = `translate(${c.sx.toFixed(1)}px, ${c.sy.toFixed(1)}px) translate(-50%, -100%)`;
      d.style.opacity = c.isSel ? 1 : clamp(1.4 - p.d / 45000, 0.35, 1).toFixed(2);
    }
  }
}
