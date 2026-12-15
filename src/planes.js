// Aviões de verdade voando agora (ADS-B, dados abertos da comunidade adsb.lol), em tamanho real.
// Cada avião vem com posição, altitude, velocidade, rumo e o tipo (código ICAO: A320, B738, E295…). O tipo escolhe o
// modelo 3D (36 famílias: A320, 737, 757, A220, E-Jet, BAe 146, motor na cauda, executivo, 767, 777, 787, A330, A350,
// trijato, 747, A340, A380, Beluga, cargueiros militares, C-130, turbo-hélices, bimotores, monomotores, planador, balão,
// caça e quatro tipos de helicóptero) e as medidas reais (comprimento, envergadura e altura); a cor da cauda segue a
// companhia (prefixo do voo). Entre uma atualização e outra o avião segue a rota prevista, e quando chega o dado novo
// ele vai até lá suavemente (nunca para trás, sem zigue-zague).
import * as THREE from 'three';
import { DEG, RE, clamp, smooth, offsetLL } from './geo.js';
import { altOffset } from './terrain.js';
import { regionOf, inRegion } from './services.js';

const KT = 0.514444, FT = 0.3048, FPM = 0.00508;

// ---------------- tipos: código ICAO → família, nome e medidas reais [comprimento, envergadura (rotor), altura] (m) ----------------
const TYPES = {};
const def = (fam, rows) => { for (const [codes, name, L, S, H] of rows) for (const c of codes.split(' ')) TYPES[c] = { fam, name, L, S, H }; };
// jatos comerciais de um corredor
def('narrow', [
  ['A318', 'Airbus A318', 31.4, 34.1, 12.6], ['A319 A19N', 'Airbus A319', 33.8, 35.8, 11.8], ['A320 A20N', 'Airbus A320', 37.6, 35.8, 11.8],
  ['A321 A21N', 'Airbus A321', 44.5, 35.8, 11.8], ['C919', 'COMAC C919', 38.9, 35.8, 12.0],
]);
def('b737', [
  ['B736', 'Boeing 737-600', 31.2, 34.3, 12.6], ['B737', 'Boeing 737-700', 33.6, 35.8, 12.5], ['B738', 'Boeing 737-800', 39.5, 35.8, 12.5],
  ['B739', 'Boeing 737-900', 42.1, 35.8, 12.5], ['B37M', 'Boeing 737 MAX 7', 35.6, 35.9, 12.3], ['B38M', 'Boeing 737 MAX 8', 39.5, 35.9, 12.3],
  ['B39M', 'Boeing 737 MAX 9', 42.2, 35.9, 12.3], ['B3XM', 'Boeing 737 MAX 10', 43.8, 35.9, 12.3], ['B732', 'Boeing 737-200', 30.5, 28.4, 11.3],
  ['B733 B734 B735', 'Boeing 737 Classic', 33.4, 28.9, 11.1], ['P8', 'Boeing P-8 Poseidon', 39.5, 37.6, 12.8],
]);
def('b757', [['B752', 'Boeing 757-200', 47.3, 38.1, 13.6], ['B753', 'Boeing 757-300', 54.4, 38.1, 13.6]]);
def('a220', [['BCS1', 'Airbus A220-100', 35.0, 35.1, 11.5], ['BCS3', 'Airbus A220-300', 38.7, 35.1, 11.5]]);
def('regional', [
  ['E170', 'Embraer 170', 29.9, 26.0, 9.7], ['E75L E75S', 'Embraer 175', 31.7, 26.0, 9.7], ['E190', 'Embraer 190', 36.2, 28.7, 10.6],
  ['E195', 'Embraer 195', 38.7, 28.7, 10.6], ['E290', 'Embraer E190-E2', 36.3, 33.7, 11.0], ['E295', 'Embraer E195-E2', 41.5, 35.1, 10.9],
  ['E275', 'Embraer E175-E2', 32.4, 31.0, 9.9], ['SU95', 'Sukhoi Superjet 100', 29.9, 27.8, 10.3], ['AJ27', 'COMAC ARJ21', 33.5, 27.3, 8.4],
]);
def('bae146', [['B461 RJ70', 'BAe 146-100 / Avro RJ70', 26.2, 26.2, 8.6], ['B462 RJ85', 'BAe 146-200 / Avro RJ85', 28.6, 26.2, 8.6], ['B463 RJ1H', 'BAe 146-300 / Avro RJ100', 31.0, 26.2, 8.6]]);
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
// dois corredores
def('b767', [
  ['B762', 'Boeing 767-200', 48.5, 47.6, 15.8], ['B763', 'Boeing 767-300', 54.9, 47.6, 15.8], ['B764', 'Boeing 767-400', 61.4, 51.9, 16.9],
  ['KC46 KC2Y', 'Boeing KC-46', 50.5, 48.1, 15.9], ['A310', 'Airbus A310', 46.7, 43.9, 15.8], ['A306 A30B', 'Airbus A300', 54.1, 44.8, 16.5],
]);
def('b777', [
  ['B772', 'Boeing 777-200', 63.7, 60.9, 18.5], ['B77L', 'Boeing 777-200LR', 63.7, 64.8, 18.6], ['B773', 'Boeing 777-300', 73.9, 60.9, 18.5],
  ['B77W', 'Boeing 777-300ER', 73.9, 64.8, 18.5], ['B778', 'Boeing 777-8', 69.8, 71.8, 19.5], ['B779', 'Boeing 777-9', 76.7, 71.8, 19.5],
]);
def('b787', [['B788', 'Boeing 787-8', 56.7, 60.1, 17.0], ['B789', 'Boeing 787-9', 62.8, 60.1, 17.0], ['B78X', 'Boeing 787-10', 68.3, 60.1, 17.0]]);
def('a330', [
  ['A332', 'Airbus A330-200', 58.8, 60.3, 17.4], ['A333', 'Airbus A330-300', 63.7, 60.3, 16.8], ['A338', 'Airbus A330-800neo', 58.8, 64.0, 17.4],
  ['A339', 'Airbus A330-900neo', 63.7, 64.0, 16.8],
]);
def('a350', [['A359', 'Airbus A350-900', 66.8, 64.8, 17.1], ['A35K', 'Airbus A350-1000', 73.8, 64.8, 17.1]]);
def('trijet', [['MD11', 'McDonnell Douglas MD-11', 61.6, 51.7, 17.6], ['DC10', 'McDonnell Douglas DC-10', 55.5, 50.4, 17.7], ['L101', 'Lockheed L-1011 TriStar', 54.2, 47.3, 16.9]]);
def('jumbo', [['B741 B742 B743 B744 B74S', 'Boeing 747-400', 70.7, 64.4, 19.4], ['B748', 'Boeing 747-8', 76.3, 68.4, 19.4], ['B74R', 'Boeing 747SR', 70.7, 59.6, 19.3], ['BLCF', 'Boeing 747 Dreamlifter', 71.7, 64.4, 21.5]]);
def('quad', [['A342 A343', 'Airbus A340-300', 63.7, 60.3, 16.9], ['A345 A346', 'Airbus A340-600', 75.4, 63.5, 17.9], ['IL96', 'Ilyushin Il-96', 55.4, 60.1, 17.6]]);
def('a380', [['A388', 'Airbus A380', 72.7, 79.8, 24.1]]);
def('beluga', [['A3ST', 'Airbus Beluga', 56.2, 44.8, 17.2], ['A337', 'Airbus BelugaXL', 63.1, 60.3, 18.9]]);
// cargueiros militares
def('airlifter', [
  ['C17', 'Boeing C-17 Globemaster III', 53.0, 51.8, 16.8], ['IL76', 'Ilyushin Il-76', 46.6, 50.5, 14.8], ['A124', 'Antonov An-124 Ruslan', 69.0, 73.3, 20.8],
  ['A225', 'Antonov An-225 Mriya', 84.0, 88.4, 18.1], ['C5 C5M', 'Lockheed C-5 Galaxy', 75.3, 67.9, 19.8], ['Y20', 'Xian Y-20', 47.0, 50.0, 15.0],
]);
def('c390', [['E390 KC39 C390', 'Embraer C-390 Millennium', 35.2, 35.1, 11.8]]);
def('c130', [['C130', 'Lockheed C-130 Hercules', 29.8, 40.4, 11.8], ['C30J', 'Lockheed C-130J Super Hercules', 34.4, 40.4, 11.8], ['A400', 'Airbus A400M Atlas', 45.1, 42.4, 14.7], ['AN12', 'Antonov An-12', 33.1, 38.0, 10.5]]);
// hélices
def('prop', [
  ['AT43 AT44 AT45 AT46', 'ATR 42', 22.7, 24.6, 7.6], ['AT72 AT73 AT75 AT76', 'ATR 72', 27.2, 27.1, 7.7], ['DH8A DH8B DH8C', 'Dash 8-300', 25.7, 27.4, 7.5],
  ['DH8D', 'De Havilland Dash 8-400', 32.8, 28.4, 8.3], ['C295 CN35', 'Airbus C295', 24.5, 25.8, 8.7], ['C27J', 'Leonardo C-27J Spartan', 22.7, 28.7, 9.6],
  ['D328', 'Dornier 328', 21.1, 21.0, 7.2], ['F50', 'Fokker 50', 25.3, 29.0, 8.3], ['AN24 AN26', 'Antonov An-24/26', 23.5, 29.2, 8.3],
]);
def('kingair', [
  ['BE20', 'Beechcraft King Air 200', 13.3, 16.6, 4.6], ['BE30 B350', 'Beechcraft King Air 350', 14.2, 17.7, 4.4], ['BE9L BE9T BE10', 'Beechcraft King Air 90/100', 10.8, 15.3, 4.3],
  ['BE99', 'Beechcraft 99', 13.6, 14.0, 4.4], ['PAY1 PAY2 PAY3 PAY4', 'Piper Cheyenne', 10.6, 13.0, 3.9], ['E120', 'Embraer Brasília', 20.0, 19.8, 6.4],
  ['JS31 JS32', 'BAe Jetstream 31', 14.4, 15.9, 5.4], ['JS41', 'BAe Jetstream 41', 19.3, 18.4, 5.7], ['SW4', 'Fairchild Metroliner', 18.1, 17.4, 5.1],
  ['SF34', 'Saab 340', 19.7, 21.4, 6.9], ['SB20', 'Saab 2000', 27.3, 24.8, 7.7], ['P180', 'Piaggio P.180 Avanti', 14.4, 14.0, 4.0],
]);
def('pistontwin', [
  ['BE58 BE55 BE95', 'Beechcraft Baron', 9.1, 11.5, 3.0], ['PA34', 'Piper Seneca', 8.7, 11.9, 3.0], ['PA44', 'Piper Seminole', 8.4, 11.8, 2.6],
  ['PA23 PA30 PA27', 'Piper Aztec / Twin Comanche', 9.2, 11.3, 3.1], ['PA31 PA3T', 'Piper Navajo', 9.9, 12.4, 4.0], ['C310 C320', 'Cessna 310', 9.7, 11.3, 3.2],
  ['C340 C414 C421 C303', 'Cessna bimotor', 11.1, 13.5, 3.5], ['DA42', 'Diamond DA42', 8.6, 13.4, 2.5], ['DA62', 'Diamond DA62', 9.2, 14.6, 2.8],
  ['AEST', 'Piper Aerostar', 10.6, 10.4, 3.0], ['P06T', 'Tecnam P2006T', 8.7, 11.4, 2.9],
]);
def('utilitytwin', [
  ['DHC6', 'De Havilland Twin Otter', 15.8, 19.8, 5.9], ['L410', 'Let L-410', 14.4, 19.5, 5.8], ['BN2P BN2T', 'Britten-Norman Islander', 10.9, 14.9, 4.2],
  ['C212', 'CASA C-212 Aviocar', 16.2, 20.3, 6.6], ['D228', 'Dornier 228', 16.6, 17.0, 4.9], ['P68', 'Vulcanair P68', 9.4, 12.0, 3.4],
  ['AN28 M28', 'PZL M28 Skytruck', 13.1, 22.1, 4.9], ['Y12', 'Harbin Y-12', 14.9, 17.2, 5.6],
]);
def('caravan', [
  ['C208', 'Cessna Caravan', 11.5, 15.9, 4.5], ['KODI', 'Daher Kodiak', 10.4, 13.7, 4.7], ['PC6T PC6P', 'Pilatus Porter', 11.0, 15.9, 3.2],
  ['DHC2 DH2T', 'De Havilland Beaver', 9.2, 14.6, 2.7], ['DHC3 DH3T', 'De Havilland Otter', 12.8, 17.7, 3.8], ['GA8', 'GippsAero Airvan', 8.9, 12.4, 3.9],
]);
def('pc12', [['PC12', 'Pilatus PC-12', 14.4, 16.3, 4.3]]);
def('turbosingle', [
  ['TBM7 TBM8 TBM9', 'Daher TBM', 10.7, 12.8, 4.4], ['P46T M600', 'Piper M500/M600', 9.0, 13.1, 3.4], ['E314', 'Embraer Super Tucano', 11.4, 11.1, 4.0],
  ['T27 EMB3 E312', 'Embraer Tucano', 9.9, 11.1, 3.4], ['T6 TEX2', 'Beechcraft T-6 Texan II', 10.2, 10.2, 3.3], ['PC21', 'Pilatus PC-21', 11.2, 9.1, 3.8],
  ['PC7 PC9', 'Pilatus PC-7/PC-9', 10.2, 10.2, 3.3], ['AT8T AT5T AT6T AT3T AT3P', 'Air Tractor', 10.9, 15.6, 3.4],
]);
def('ga', [
  ['C172 C72R', 'Cessna 172', 8.3, 11.0, 2.7], ['C150 C152', 'Cessna 152', 7.3, 10.2, 2.6], ['C182 C82R', 'Cessna 182', 8.8, 11.0, 2.8],
  ['C206 C207 C210 C10T T206 T210', 'Cessna 206', 8.6, 11.0, 2.9], ['C177 C170 C180 C185', 'Cessna monomotor', 8.0, 10.9, 2.6],
  ['PA18 J3 CUB', 'Piper Cub', 6.9, 10.7, 2.0], ['C162 C42', 'Avião ultraleve', 6.9, 9.4, 2.4], ['A210 A22', 'Aquila / Aeroprakt', 7.3, 10.3, 2.4],
]);
def('galow', [
  ['P28A P28B P28R P28U P32R PA32', 'Piper Cherokee', 7.3, 10.7, 2.2], ['PA46', 'Piper Malibu', 8.8, 13.1, 3.4], ['SR20 SR22 S22T', 'Cirrus SR22', 7.9, 11.7, 2.7],
  ['DA40 DA20', 'Diamond DA40', 8.0, 11.9, 2.0], ['BE33 BE35 BE36', 'Beechcraft Bonanza', 8.4, 10.2, 2.6], ['M20P M20T', 'Mooney M20', 8.1, 11.0, 2.5],
  ['RV7 RV8 RV10 RV12 RV14', 'Van\'s RV', 6.4, 7.7, 2.4], ['IPAN EMB2', 'Embraer Ipanema', 7.4, 11.7, 2.2], ['TOBA TB20 TB21', 'Socata Tobago', 7.7, 9.8, 3.0],
  ['PA25', 'Piper Pawnee', 7.6, 11.0, 2.2],
]);
def('glider', [['GLID ASK2 AS21 AS29 AS31 AS32 AS33 DG80 DG1T DG40 DISC DUOD VENT ARCP JANU NIMB LS4 LS8 PIK2 G103', 'Planador', 8.4, 17.0, 1.6]]);
def('balloon', [['BALL', 'Balão de ar quente', 17.0, 17.0, 26.0]]);
// militares a jato
def('fighter', [
  ['F16', 'Lockheed F-16', 15.0, 9.8, 5.0], ['F18 F18S', 'Boeing F/A-18', 17.1, 12.3, 4.7], ['F15', 'Boeing F-15', 19.4, 13.0, 5.6], ['F35', 'Lockheed F-35', 15.7, 10.7, 4.4],
  ['F22', 'Lockheed F-22', 18.9, 13.6, 5.1], ['EUFI', 'Eurofighter Typhoon', 16.0, 11.0, 5.3], ['RFAL', 'Dassault Rafale', 15.3, 10.9, 5.3],
  ['GRIF GRIP JS39', 'Saab Gripen', 14.1, 8.4, 4.5], ['MIR2', 'Dassault Mirage 2000', 14.4, 9.1, 5.2], ['F5 T38', 'Northrop F-5 / T-38', 14.5, 8.1, 4.1],
  ['AMX', 'AMX A-1', 13.2, 8.9, 4.6], ['M346 L39 HAWK T45 A4', 'Jato de treinamento', 11.5, 9.7, 4.8], ['SU27 SU30 MG29', 'Sukhoi / MiG', 21.9, 14.7, 5.9],
]);
// helicópteros
def('heli', [
  ['AS50 AS55 H125', 'Airbus H125 (Esquilo)', 12.9, 10.7, 3.3], ['EC35 H135', 'Airbus H135', 12.2, 10.2, 3.5], ['EC45 H145 BK17', 'Airbus H145', 13.6, 11.0, 4.0],
  ['EC30 H130', 'Airbus H130', 12.6, 10.7, 3.6], ['EC20 H120', 'Airbus H120', 11.5, 10.0, 3.4], ['A109 A119', 'Leonardo AW109', 13.0, 11.0, 3.5],
  ['A169', 'Leonardo AW169', 14.7, 12.1, 4.5], ['B06 B407 B427 B429 B505', 'Bell 206/407', 12.7, 10.7, 3.6], ['MD52 MD60 H500', 'MD 500', 9.4, 8.1, 2.7],
  ['B412 B212 UH1', 'Bell 412', 17.1, 14.0, 4.6],
]);
def('helilight', [['R22', 'Robinson R22', 8.8, 7.7, 2.7], ['R44', 'Robinson R44', 11.7, 10.1, 3.3], ['R66', 'Robinson R66', 11.6, 10.1, 3.5], ['H269 B47G G2CA EN28 EN48', 'Helicóptero leve', 9.4, 8.2, 2.7]]);
def('helitwin', [
  ['EC55 H155 AS65 AS3B', 'Airbus H155 / Dauphin', 14.3, 12.6, 4.4], ['EC75 EC25 H175 H225 AS32', 'Airbus Super Puma', 19.5, 16.2, 4.9],
  ['A139', 'Leonardo AW139', 16.7, 13.8, 5.0], ['A189', 'Leonardo AW189', 17.6, 14.6, 5.1], ['S76', 'Sikorsky S-76', 16.0, 13.4, 4.4],
  ['S92', 'Sikorsky S-92', 20.9, 17.2, 5.5], ['H60 S70 UH60', 'Sikorsky Black Hawk', 19.8, 16.4, 5.1], ['MI8 MI17', 'Mil Mi-8', 25.3, 21.3, 5.7],
  ['NH90', 'NHIndustries NH90', 19.6, 16.3, 5.3], ['EH10', 'Leonardo AW101', 22.8, 18.6, 6.6], ['S61', 'Sikorsky S-61', 22.2, 18.9, 5.1],
]);
def('tandem', [['H47 CH47', 'Boeing CH-47 Chinook', 30.1, 18.3, 5.7]]);
// categoria ADS-B (quando o tipo é desconhecido): A1 leve, A2 pequeno, A3 grande, A4 757, A5 pesado, A6 alto desempenho,
// A7 helicóptero, B1 planador, B2 balão, B4 ultraleve
const CAT = { A1: 'C172', A2: 'C56X', A3: 'A320', A4: 'B752', A5: 'B77W', A6: 'F16', A7: 'AS50', B1: 'GLID', B2: 'BALL', B4: 'C152' };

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
const FAM_NAME = { narrow: 'Jato comercial', b737: 'Jato comercial', b757: 'Jato comercial', a220: 'Jato comercial', regional: 'Jato regional', bae146: 'Jato regional',
  rear: 'Jato regional', biz: 'Jato executivo', b767: 'Jato de dois corredores', b777: 'Jato de dois corredores', b787: 'Jato de dois corredores', a330: 'Jato de dois corredores',
  a350: 'Jato de dois corredores', trijet: 'Trijato', jumbo: 'Jumbo', quad: 'Quadrimotor', a380: 'Airbus A380', beluga: 'Cargueiro gigante', airlifter: 'Cargueiro militar',
  c390: 'Cargueiro militar', c130: 'Cargueiro militar', prop: 'Turbo-hélice', kingair: 'Bimotor turbo-hélice', pistontwin: 'Bimotor leve', utilitytwin: 'Bimotor utilitário',
  caravan: 'Monomotor turbo-hélice', pc12: 'Monomotor turbo-hélice', turbosingle: 'Monomotor turbo-hélice', ga: 'Avião leve', galow: 'Avião leve', glider: 'Planador',
  balloon: 'Balão', fighter: 'Caça', heli: 'Helicóptero', helilight: 'Helicóptero leve', helitwin: 'Helicóptero bimotor', tandem: 'Helicóptero de dois rotores' };
// famílias a jato (rastro de condensação) e de companhia aérea (cauda cinza quando a companhia é desconhecida)
const JETS = new Set(['narrow', 'b737', 'b757', 'a220', 'regional', 'bae146', 'rear', 'biz', 'b767', 'b777', 'b787', 'a330', 'a350', 'trijet', 'jumbo', 'quad', 'a380', 'beluga', 'airlifter', 'c390', 'fighter']);
const LINERS = new Set(['narrow', 'b737', 'b757', 'a220', 'regional', 'bae146', 'b767', 'b777', 'b787', 'a330', 'a350', 'trijet', 'jumbo', 'quad', 'a380']);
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
    const col = new THREE.Color(o.col ?? this.defCol ?? 0xe9ebee), sc = o.sc || [0, 0, 0], w = o.win || [0, 0, 0];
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
    if (o.hump && yn > 0) { const bump = smooth(o.hump.a ?? nose * 0.5, o.hump.b ?? nose * 1.6, t) * (1 - smooth(o.hump.end - 0.1, o.hump.end, t)); y += o.hump.h * R * bump * Math.pow(yn, 1.3); }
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
// turbofan: nacela aberta, entrada escura com cone e bocal de escape (sy < 1 achata, como no 737)
function fan(b, x, y, z0, r, len, sy = 1) {
  const put = (g, col) => { g.scale(1, sy, 1); g.translate(x, y, 0); b.add(g, { col }); };
  const nac = new THREE.CylinderGeometry(r * 0.82, r, len, 18, 1, true); nac.rotateX(Math.PI / 2); nac.translate(0, 0, z0 + len / 2); put(nac, 0xd9dce1);
  const inl = new THREE.CircleGeometry(r * 0.93, 18); inl.translate(0, 0, z0 + r * 0.18); put(inl, 0x1a1d22);
  const sp = new THREE.ConeGeometry(r * 0.26, r * 0.5, 10); sp.rotateX(-Math.PI / 2); sp.translate(0, 0, z0 + r * 0.05); put(sp, 0x8c9096);
  const ex = new THREE.ConeGeometry(r * 0.55, len * 0.4, 12); ex.rotateX(Math.PI / 2); ex.translate(0, 0, z0 + len + len * 0.17); put(ex, 0x6d7076);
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
const GLASS = 0x10151c;

// avião a jato genérico (as famílias mudam as proporções, onde ficam motores, cauda e asa, a cor e os detalhes)
function jet(o) {
  const b = new Builder(), { L, S, H, D, gH } = o, R = D / 2, sy = o.sy || 1, zf = (f) => -L / 2 + f * L, Ry = R * sy;
  if (o.body) b.defCol = o.body;
  const win = [o.win[0] * Ry, o.win[1] ? o.win[1] * Ry : 0, o.win[2]]; // fileiras de janelas (frações do raio → metros)
  const cp = o.cp || {};
  const prof = fuselage(b, { L, R, sy, nose: o.nose, tail: o.tail, tailR: o.tailR, up: o.up, droop: o.droop, hump: o.hump, win, np: o.np, body: o.body, belly: o.belly, cpA: cp.a, cpB: cp.b, cpY: cp.y });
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
  // ponta da asa: winglet (sharklet), winglet curvo (A350), duplo (737 MAX, A380) ou nada (asa com ponta inclinada, 787/777)
  if (W.tipH) for (const sg of [1, -1]) {
    const c = tip.te.z - tip.le.z, h = W.tipH, out = W.tipOut ?? 0.15;
    const ws = [{ le: V(sg * tip.le.x, tip.le.y, tip.le.z + c * 0.05), te: V(sg * tip.le.x, tip.le.y, tip.te.z), th: c * 0.08 },
      { le: V(sg * (tip.le.x + h * out), tip.le.y + h, tip.le.z + c * 0.05 + h * 0.75), te: V(sg * (tip.le.x + h * out), tip.le.y + h, tip.le.z + c * 0.05 + h * 0.75 + c * 0.42), th: c * 0.04 }];
    foil(b, ws, V(1, 0, 0), { tail: 1 });
    if (W.fence) foil(b, [ws[0], { le: V(sg * tip.le.x, tip.le.y - h * 0.7, tip.le.z + h * 0.4), te: V(sg * tip.le.x, tip.le.y - h * 0.7, tip.le.z + h * 0.4 + c * 0.4), th: c * 0.04 }], V(1, 0, 0), { tail: 1 });
  }
  // motores (pode haver mais de um grupo: o trijato tem dois na asa e um na cauda)
  let finBase = null;
  for (const E of Array.isArray(o.eng) ? o.eng : [o.eng]) {
    if (E.type === 'wing') for (const f of E.pos) for (const sg of [1, -1]) {
      const s = at(f), r = E.r * D, len = E.len * L, x = sg * f * half, yw = s.le.y, z0 = s.le.z - len * (E.fwd ?? 0.55), yc = yw - r * (E.drop ?? 1.12) * (E.sy ?? 1);
      fan(b, x, yc, z0, r, len, E.sy ?? 1);
      const up = yc + r * 0.7 * (E.sy ?? 1) < yw; // pilone (asa alta: o motor fica pendurado embaixo; asa baixa idem)
      if (up) foil(b, [{ le: V(x, yc + r * 0.7 * (E.sy ?? 1), z0 + len * 0.35), te: V(x, yc + r * 0.7 * (E.sy ?? 1), z0 + len * 1.05), th: r * 0.22 }, { le: V(x, yw, s.le.z + 0.2), te: V(x, yw, s.le.z + (s.te.z - s.le.z) * 0.6), th: r * 0.22 }], V(1, 0, 0));
    }
    if (E.type === 'rear') for (const sg of [1, -1]) {
      const r = E.r * D, len = E.len * L, z0 = zf(E.z), x = sg * (R + r * 1.25), yc = E.y * Ry;
      fan(b, x, yc, z0, r, len);
      foil(b, [{ le: V(sg * R * 0.6, yc, z0 + len * 0.3), te: V(sg * R * 0.6, yc, z0 + len * 0.85), th: r * 0.25 }, { le: V(x, yc, z0 + len * 0.3), te: V(x, yc, z0 + len * 0.85), th: r * 0.25 }], V(0, 1, 0));
    }
    if (E.type === 'tail') { // motor central em cima da fuselagem, na base da deriva (MD-11, DC-10)
      const r = E.r * D, len = E.len * L, z0 = zf(E.z), pr = prof(E.z + E.len * 0.5), yc = pr.yc + pr.r * sy * 0.55 + r;
      fan(b, 0, yc, z0, r, len);
      finBase = yc + r * 0.8;
    }
    if (E.type === 'prop') for (const f of E.pos) for (const sg of [1, -1]) {
      const s = at(f), r = E.r * D, len = E.len * L, x = sg * f * half, yw = s.le.y, z0 = s.le.z - len * 0.42;
      const nac = new THREE.CylinderGeometry(r * 0.55, r * 0.85, len, 12); nac.rotateX(Math.PI / 2); nac.translate(x, yw - r * 0.55, z0 + len / 2); b.add(nac, { col: 0xdfe2e6 });
      prop(b, x, yw - r * 0.35, z0 - 0.15, E.prop * D, E.blades || 6);
    }
  }
  // deriva (cauda vertical)
  const F = o.fin, fz = zf(F.z), fp = prof(F.z + 0.04), fy = finBase ?? fp.yc + fp.r * sy * 0.9, frc = F.rc * L, fsw = Math.tan(F.sweep * DEG);
  const ftip = { le: V(0, finTop, fz + (finTop - fy) * fsw), te: V(0, finTop, fz + (finTop - fy) * fsw + frc * F.tc), th: frc * F.tc * 0.1 };
  foil(b, [{ le: V(0, fy, fz), te: V(0, fy, fz + frc), th: frc * 0.11 }, ftip], V(1, 0, 0), { tail: 1 });
  if (F.dorsal) foil(b, [{ le: V(0, fp.yc + fp.r * sy * 0.85, fz - frc * F.dorsal), te: V(0, fp.yc + fp.r * sy * 0.85, fz + frc * 0.3), th: frc * 0.06 }, { le: V(0, fy + (finTop - fy) * 0.18, fz + (finTop - fy) * 0.18 * fsw), te: V(0, fy + (finTop - fy) * 0.18, fz + frc * 0.3), th: frc * 0.05 }], V(1, 0, 0), { tail: 1 });
  // estabilizador horizontal (convencional ou em T, no alto da deriva)
  const Hs = o.hs, hh = Hs.span * S / 2, hsw = Math.tan(Hs.sweep * DEG), hdh = Math.tan(Hs.dih * DEG), hrc = Hs.rc * L;
  let hz, hy; if (Hs.T) { hz = ftip.le.z - hrc * 0.15; hy = finTop - 0.1; } else { hz = zf(Hs.z); const hp = prof(Hs.z + 0.05); hy = hp.yc + (Hs.y ?? 0.1) * hp.r; }
  const hst = [{ le: V(0, hy, hz), te: V(0, hy, hz + hrc), th: hrc * 0.1 }, { le: V(hh, hy + hh * hdh, hz + hh * hsw), te: V(hh, hy + hh * hdh, hz + hh * hsw + hrc * Hs.tc), th: hrc * Hs.tc * 0.09 }];
  foil(b, hst, V(0, 1, 0), { tail: Hs.T ? 1 : 0 }); foil(b, mirror(hst), V(0, 1, 0), { tail: Hs.T ? 1 : 0 });
  if (Hs.plates) for (const sg of [1, -1]) { const t = hst[1]; foil(b, [{ le: V(sg * t.le.x, t.le.y - hrc * 0.5, t.le.z), te: V(sg * t.le.x, t.le.y - hrc * 0.5, t.te.z), th: hrc * 0.05 }, { le: V(sg * t.le.x, t.le.y + hrc * 0.9, t.le.z + hrc * 0.3), te: V(sg * t.le.x, t.le.y + hrc * 0.9, t.te.z), th: hrc * 0.04 }], V(1, 0, 0), { tail: 1 }); }
  // trem de pouso (recolhe em voo); truque de 2 ou 3 eixos nos grandes
  const G = o.gear, wr = gH * (G.wr ?? 0.36), rows = G.rows || 1;
  gearLeg(b, 0, zf(G.nose), -Ry * 0.7, yGround, wr * 0.75, 2);
  for (const sg of [1, -1]) for (let i = 0; i < rows; i++) gearLeg(b, sg * G.track * half, zf(G.main) + (i - (rows - 1) / 2) * wr * 2.3, y0 - 0.2, yGround, wr, G.wheels ?? 2);
  if (G.center) gearLeg(b, 0, zf(G.main) + 0.04 * L, -Ry * 0.8, yGround, wr, 2);
  if (o.sponson) for (const sg of [1, -1]) { const sp = new THREE.SphereGeometry(1, 12, 8); sp.scale(R * 0.32, R * 0.35, L * (o.sponson.l ?? 0.11)); sp.translate(sg * R * 0.85, -Ry * 0.72, zf(o.sponson.z ?? o.wing.z + 0.06)); b.add(sp, { col: o.belly ?? 0xd5d8dc }); }
  return { g: b.geometry(), ref: { L, S, H }, ground: -yGround, R: Ry };
}
// monomotor (asa alta tipo Cessna, asa baixa tipo Cirrus/TBM, turbo-hélice, planador): medidas de referência de cada família
function single(o = {}) {
  const low = !!o.low, b = new Builder(), L = o.L ?? (low ? 7.9 : 8.3), S = o.S ?? (low ? 11.7 : 11.0), H = o.H ?? 2.7, k = L / 8.3;
  const R = o.R ?? 0.6, sy = 1.2, gH = o.gH ?? 0.62, zf = (f) => -L / 2 + f * L;
  const prof = fuselage(b, { L, R, sy, nose: o.nose ?? 0.16, tail: o.tailF ?? 0.42, tailR: 0.12, up: 0.92, droop: 0.05, np: o.np ?? 1.6, cpA: 1.02, cpB: 1.5, cpY: -0.05, win: o.win ? [o.win[0] * R * sy, 0, o.win[1]] : [0, 0, 0] });
  // vidros da cabine (faixa escura dos dois lados e para-brisa) ou a capota do planador
  if (o.glider) { const cn = new THREE.SphereGeometry(1, 12, 8); cn.scale(R * 0.85, R * 0.75, L * 0.14); cn.translate(0, R * 0.65, zf(0.2)); b.add(cn, { col: GLASS }); }
  else { const gl = new THREE.BoxGeometry(R * 2.06, R * 0.62, L * (o.glassL ?? 0.2)); gl.translate(0, R * 0.55, zf(o.glassZ ?? 0.27)); b.add(gl, { col: GLASS }); }
  const yG = -(R * sy + gH), half = S / 2, wy = o.wy ?? (low ? -R * 0.9 : R * 1.25), wz = zf(o.wz ?? (low ? 0.25 : 0.23)), rc = o.rc ?? 1.5 * k;
  const tipC = o.tipC ?? (low ? 0.6 : 0.95), dih = o.dih ?? (low ? 0.08 : 0.03);
  const st = [{ le: V(0, wy, wz), te: V(0, wy, wz + rc), th: rc * 0.13 }, { le: V(half, wy + half * dih, wz + 0.1 * k), te: V(half, wy + half * dih, wz + rc * tipC), th: rc * 0.08 }];
  foil(b, st, V(0, 1, 0)); foil(b, mirror(st), V(0, 1, 0));
  if (!low && !o.glider) for (const sg of [1, -1]) foil(b, [{ le: V(sg * R * 0.9, -R * 0.6, wz + 0.4 * k), te: V(sg * R * 0.9, -R * 0.6, wz + 0.62 * k), th: 0.05 * k }, { le: V(sg * half * 0.5, wy, wz + 0.4 * k), te: V(sg * half * 0.5, wy, wz + 0.62 * k), th: 0.05 * k }], V(0, 0, 1));
  const fz = zf(0.82), fy = prof(0.84).yc + prof(0.84).r * 1.2 * 0.8, ftop = H + yG, fc = (o.finC ?? 1.3) * k;
  const ftip = { le: V(0, ftop, fz + (ftop - fy) * 0.6), te: V(0, ftop, fz + (ftop - fy) * 0.6 + fc * 0.58), th: 0.06 * k };
  foil(b, [{ le: V(0, fy, fz), te: V(0, fy, fz + fc), th: 0.12 * k }, ftip], V(1, 0, 0), { tail: 1 });
  const hsx = (o.hsSpan ?? 1.7) * k, hc = 0.9 * k;
  const hz = o.T ? ftip.le.z - hc * 0.1 : zf(0.86), hy = o.T ? ftop - 0.05 * k : fy - 0.15 * k;
  const hs = [{ le: V(0, hy, hz), te: V(0, hy, hz + hc), th: 0.08 * k }, { le: V(hsx, hy + 0.05 * k, hz + 0.2 * k), te: V(hsx, hy + 0.05 * k, hz + 0.8 * k), th: 0.05 * k }];
  foil(b, hs, V(0, 1, 0), { tail: o.T ? 1 : 0 }); foil(b, mirror(hs), V(0, 1, 0), { tail: o.T ? 1 : 0 });
  if (o.glider) { // uma roda embaixo da fuselagem
    gearLeg(b, 0, zf(0.3), -R * 0.9, yG, 0.2 * k, 1, false);
  } else {
    prop(b, 0, -0.05 * k, zf(0) - 0.05 * k, o.propR ?? 0.95, o.blades ?? 2);
    const fixed = o.fixed ?? true;
    gearLeg(b, 0, zf(0.1), -R * 0.8, yG, 0.2 * k, 1, !fixed);
    for (const sg of [1, -1]) gearLeg(b, sg * 1.2 * k, zf(0.36), -R * 0.9, yG, 0.25 * k, 1, !fixed);
  }
  return { g: b.geometry(), ref: { L, S, H }, ground: -yG, R: R * 1.2 };
}
// bimotor a hélice (King Air, Baron, Twin Otter): asa baixa ou alta, cauda em T ou convencional, trem fixo ou não
function twin(o) {
  const b = new Builder(), { L, S, H, R } = o, sy = o.sy ?? 1.1, Ry = R * sy, gH = o.gH, zf = (f) => -L / 2 + f * L, half = S / 2;
  const prof = fuselage(b, { L, R, sy, nose: o.nose ?? 0.13, tail: o.tailF ?? 0.62, tailR: 0.1, up: o.up ?? 0.85, droop: o.droop ?? 0.12, np: o.np ?? 1.8, win: [o.winY ?? 0.15 * Ry, 0, o.winP ?? 0.8], cpA: 0.5, cpB: 1.0, cpY: -0.05 });
  const yG = -(Ry + gH), wy = o.high ? Ry * 0.92 : -Ry * 0.72, wz = zf(o.wz ?? 0.34), rc = o.rc ?? L * 0.12, tc = o.tc ?? 0.6, dih = o.high ? 0.01 : 0.07;
  const tipLE = wz + rc * (1 - tc) * 0.3;
  const st = [{ le: V(0, wy, wz), te: V(0, wy, wz + rc), th: rc * 0.15 }, { le: V(half, wy + half * dih, tipLE), te: V(half, wy + half * dih, tipLE + rc * tc), th: rc * tc * 0.12 }];
  foil(b, st, V(0, 1, 0)); foil(b, mirror(st), V(0, 1, 0));
  if (o.struts) for (const sg of [1, -1]) foil(b, [{ le: V(sg * Ry * 0.95, -Ry * 0.55, wz + rc * 0.3), te: V(sg * Ry * 0.95, -Ry * 0.55, wz + rc * 0.45), th: 0.06 }, { le: V(sg * half * 0.42, wy, wz + rc * 0.3), te: V(sg * half * 0.42, wy, wz + rc * 0.45), th: 0.06 }], V(0, 0, 1));
  for (const sg of [1, -1]) {
    const x = sg * o.nacPos * half, yw = wy + o.nacPos * half * dih, nr = o.nacR, nl = o.nacLen, z0 = wz - nl * 0.42, yc = o.high ? yw - nr * 0.45 : yw + nr * 0.2;
    const nac = new THREE.CylinderGeometry(nr * 0.72, nr, nl, 12); nac.rotateX(Math.PI / 2); nac.translate(x, yc, z0 + nl / 2); b.add(nac, { col: 0xdfe2e6 });
    const tl = new THREE.ConeGeometry(nr, nl * 0.55, 12); tl.rotateX(Math.PI / 2); tl.translate(x, yc, z0 + nl + nl * 0.27); b.add(tl, { col: 0xdfe2e6 });
    prop(b, x, yc, z0 - 0.08, o.propR, o.blades);
    if (!o.high && !o.fixed) gearLeg(b, x, wz + rc * 0.4, yc - nr * 0.6, yG, gH * 0.32, 1, true); // trem principal sob os motores
  }
  const fz = zf(o.finZ ?? 0.8), fp = prof(Math.min((o.finZ ?? 0.8) + 0.04, 0.99)), fy = fp.yc + fp.r * sy * 0.85, ftop = H + yG, frc = o.finC ?? L * 0.17, fsw = Math.tan((o.finSweep ?? 35) * DEG);
  const ftip = { le: V(0, ftop, fz + (ftop - fy) * fsw), te: V(0, ftop, fz + (ftop - fy) * fsw + frc * 0.6), th: frc * 0.05 };
  foil(b, [{ le: V(0, fy, fz), te: V(0, fy, fz + frc), th: frc * 0.1 }, ftip], V(1, 0, 0), { tail: 1 });
  const hh = (o.hsSpan ?? 0.36) * half, hrc = o.hsC ?? L * 0.1;
  let hz, hy; if (o.T) { hz = ftip.le.z - hrc * 0.1; hy = ftop - 0.05; } else { hz = zf(0.85); const hp = prof(0.87); hy = hp.yc + hp.r * 0.25; }
  const hst = [{ le: V(0, hy, hz), te: V(0, hy, hz + hrc), th: hrc * 0.1 }, { le: V(hh, hy, hz + hrc * 0.15), te: V(hh, hy, hz + hrc * 0.8), th: hrc * 0.06 }];
  foil(b, hst, V(0, 1, 0), { tail: o.T ? 1 : 0 }); foil(b, mirror(hst), V(0, 1, 0), { tail: o.T ? 1 : 0 });
  const wr = gH * 0.33;
  gearLeg(b, 0, zf(0.1), -Ry * 0.6, yG, wr * 0.8, 1, !o.fixed);
  if (o.fixed || o.high) for (const sg of [1, -1]) {
    gearLeg(b, sg * Ry * 1.35, wz + rc * 0.5, -Ry * 0.5, yG, wr, 1, !o.fixed);
    const arm = new THREE.CylinderGeometry(0.06, 0.06, Ry * 0.5, 6); arm.rotateZ(Math.PI / 2); arm.translate(sg * Ry * 1.1, -Ry * 0.5, wz + rc * 0.5); b.add(arm, { col: 0x9a9ea5, gear: o.fixed ? 0 : 1 });
  }
  return { g: b.geometry(), ref: { L, S, H }, ground: -yG, R: Ry };
}
// caça: nariz fino, capota em bolha, asa em delta cortado, entrada de ar embaixo, uma deriva, bocal escuro
function fighter() {
  const b = new Builder(), L = 15.0, S = 9.8, H = 5.0, R = 0.72, gH = 1.15, zf = (f) => -L / 2 + f * L, gray = 0x8f969e;
  b.defCol = gray;
  fuselage(b, { L, R, sy: 1.0, nose: 0.32, tail: 0.9, tailR: 0.72, up: 0, droop: 0.02, np: 3.2, win: [0, 0, 0], cockpit: false, body: gray, belly: 0xa6acb3 });
  const cn = new THREE.SphereGeometry(1, 14, 10); cn.scale(R * 0.62, R * 0.62, L * 0.11); cn.translate(0, R * 0.72, zf(0.27)); b.add(cn, { col: 0x1b2633 });
  const ik = new THREE.BoxGeometry(R * 1.25, R * 0.75, L * 0.3); ik.translate(0, -R * 0.82, zf(0.52)); b.add(ik);
  const ikm = new THREE.PlaneGeometry(R * 1.15, R * 0.65); ikm.translate(0, -R * 0.82, zf(0.37) - 0.01); b.add(ikm, { col: 0x101215 });
  const noz = new THREE.CylinderGeometry(R * 0.62, R * 0.7, L * 0.07, 14, 1, true); noz.rotateX(Math.PI / 2); noz.translate(0, 0, zf(0.99)); b.add(noz, { col: 0x3b3e43 });
  const half = S / 2, wz = zf(0.46), rc = L * 0.34, tipC = L * 0.07, sw = Math.tan(40 * DEG), wy = -R * 0.1;
  const st = [{ le: V(0, wy, wz), te: V(0, wy, wz + rc), th: rc * 0.05 }, { le: V(half, wy - 0.12, wz + half * sw), te: V(half, wy - 0.12, wz + half * sw + tipC), th: tipC * 0.06 }];
  foil(b, st, V(0, 1, 0)); foil(b, mirror(st), V(0, 1, 0));
  const lx = [{ le: V(0, wy, zf(0.3)), te: V(0, wy, wz + rc * 0.3), th: 0.08 }, { le: V(R * 1.6, wy, wz), te: V(R * 1.6, wy, wz + rc * 0.3), th: 0.06 }]; foil(b, lx, V(0, 1, 0)); foil(b, mirror(lx), V(0, 1, 0)); // extensão da raiz da asa
  for (const sg of [1, -1]) { const ms = new THREE.CylinderGeometry(0.08, 0.08, 2.9, 6); ms.rotateX(Math.PI / 2); ms.translate(sg * (half + 0.05), wy - 0.1, wz + half * sw + 0.4); b.add(ms, { col: 0xe8e8e8 }); } // mísseis nas pontas
  const yG = -(R + gH), fTop = H + yG, fz = zf(0.7), fy = R * 0.75, frc = L * 0.2, fsw = Math.tan(47 * DEG);
  foil(b, [{ le: V(0, fy, fz), te: V(0, fy, fz + frc), th: frc * 0.06 }, { le: V(0, fTop, fz + (fTop - fy) * fsw), te: V(0, fTop, fz + (fTop - fy) * fsw + frc * 0.35), th: frc * 0.03 }], V(1, 0, 0), { tail: 1 });
  const hz = zf(0.86), hh = half * 0.58, hsw = Math.tan(40 * DEG), hc = L * 0.12;
  const hs = [{ le: V(R * 0.6, -R * 0.05, hz), te: V(R * 0.6, -R * 0.05, hz + hc), th: hc * 0.05 }, { le: V(hh, -R * 0.2, hz + (hh - R * 0.6) * hsw), te: V(hh, -R * 0.2, hz + (hh - R * 0.6) * hsw + hc * 0.35), th: hc * 0.03 }];
  foil(b, hs, V(0, 1, 0)); foil(b, mirror(hs), V(0, 1, 0));
  gearLeg(b, 0, zf(0.24), -R * 0.6, yG, 0.25, 1, true);
  for (const sg of [1, -1]) gearLeg(b, sg * R * 1.25, zf(0.6), -R * 0.6, yG, 0.33, 1, true);
  return { g: b.geometry(), ref: { L, S, H }, ground: -yG, R };
}
// helicóptero: cabine com bolha de vidro, cone de cauda, rotor principal (2 a 5 pás) e de cauda; esqui ou rodas
function heli(o = {}) {
  const b = new Builder(), L = o.L ?? 12.9, S = o.S ?? 10.7, H = o.H ?? 3.3, R = o.R ?? 0.9, cab = o.cab ?? 5.2, k = o.k ?? 1, bl = o.boom ?? 5.6;
  fuselage(b, { L: cab, R, sy: 1.12, nose: o.noseF ?? 0.42, tail: 0.6, tailR: 0.32, up: 1.1, droop: 0.15, np: 1.8, cockpit: false, glass: o.glass ?? 0.36, tail1: true, win: [0, 0, 0] });
  const zT = cab / 2 + bl, by = 0.45 * k;
  const boom = new THREE.CylinderGeometry(o.boomR0 ?? 0.16 * k, o.boomR1 ?? 0.3 * k, bl, 10); boom.rotateX(Math.PI / 2); boom.translate(0, by, cab / 2 + bl / 2 - 0.0); b.add(boom, { tail: 1 });
  const yG = -(R * 1.12 + (o.gH ?? 0.55)), top = R * 1.12;
  foil(b, [{ le: V(0, by, zT - 0.6 * k), te: V(0, by, zT + 0.2 * k), th: 0.1 * k }, { le: V(0, by + 1.55 * k, zT), te: V(0, by + 1.55 * k, zT + 0.55 * k), th: 0.06 * k }], V(1, 0, 0), { tail: 1 });
  const hs = [{ le: V(0, by, zT - 1.6 * k), te: V(0, by, zT - 1.1 * k), th: 0.06 * k }, { le: V(1.1 * k, by, zT - 1.55 * k), te: V(1.1 * k, by, zT - 1.15 * k), th: 0.04 * k }]; foil(b, hs, V(0, 1, 0), { tail: 1 }); foil(b, mirror(hs), V(0, 1, 0), { tail: 1 });
  if (o.wheels) { // rodas (os grandes recolhem)
    gearLeg(b, 0, -cab * 0.33, -R * 0.7, yG, 0.25 * k, 2, true);
    for (const sg of [1, -1]) gearLeg(b, sg * R * 1.2, cab * 0.12, -R * 0.7, yG, 0.32 * k, 1, true);
  } else for (const sg of [1, -1]) {
    const sk = new THREE.CylinderGeometry(0.06 * k, 0.06 * k, cab * 0.7, 6); sk.rotateX(Math.PI / 2); sk.translate(sg * R * 1.17, yG + 0.06 * k, 0.1 * k); b.add(sk, { col: 0x3a3d42 });
    for (const z of [-cab * 0.15, cab * 0.17]) { const c = new THREE.CylinderGeometry(0.045 * k, 0.045 * k, -yG - R * 0.4, 6); c.rotateZ(sg * 0.5); c.translate(sg * R * 0.95, (yG - R * 0.4) / 2 + 0.05, z); b.add(c, { col: 0x3a3d42 }); }
  }
  const mast = new THREE.CylinderGeometry(0.12 * k, 0.18 * k, 0.55 * k, 8); mast.translate(0, top + 0.25 * k, 0.25 * k); b.add(mast, { col: 0x3a3d42 });
  const hub = [0, top + 0.55 * k, 0.25 * k], nb = o.blades ?? 3;
  for (let i = 0; i < nb; i++) { const g = new THREE.BoxGeometry(S / 2, 0.05 * k, (o.chord ?? 0.32) * k); g.translate(S / 4, 0, 0); g.rotateY((i / nb) * Math.PI * 2); g.translate(...hub); b.add(g, { col: 0x1f2226, spin: 1, sc: hub }); }
  const th = [0.28 * k, by + 0.3 * k, zT + 0.35 * k], tr = o.tr ?? 0.85 * k, tb = o.tblades ?? 2;
  for (let i = 0; i < tb; i++) { const g = new THREE.BoxGeometry(0.04 * k, tr, 0.16 * k); g.translate(0, tr / 2, 0); g.rotateX((i / tb) * Math.PI * 2); g.translate(...th); b.add(g, { col: 0x1f2226, spin: 3, sc: th }); }
  return { g: b.geometry(), ref: { L, S, H }, ground: -yG, R: R * 1.12 };
}
// Chinook: fuselagem comprida, dois rotores de três pás (o de trás mais alto), quatro rodas
function tandem() {
  const b = new Builder(), L = 30.1, S = 18.3, H = 5.7, R = 1.85, cab = 15.5, zf = (f) => -cab / 2 + f * cab;
  b.defCol = 0x6f7564;
  fuselage(b, { L: cab, R, sy: 1.05, nose: 0.12, tail: 0.86, tailR: 0.55, up: 1.0, droop: 0.2, np: 1.5, cockpit: false, glass: 0.07, body: 0x6f7564, belly: 0x5d6354, win: [0, 0, 0] });
  const pyl = new THREE.BoxGeometry(1.0, 2.2, 3.2); pyl.translate(0, R * 1.05 + 0.6, zf(0.92)); b.add(pyl, { tail: 1 });
  const yG = -(R * 1.05 + 0.75);
  for (const z of [0.18, 0.75]) for (const sg of [1, -1]) gearLeg(b, sg * R * 0.9, zf(z), -R * 0.8, yG, 0.45, 1, false);
  for (const [hz, hy] of [[zf(0.08), R * 1.05 + 0.7], [zf(0.93), R * 1.05 + 1.9]]) {
    const mast = new THREE.CylinderGeometry(0.2, 0.3, 0.7, 8); mast.translate(0, hy - 0.3, hz); b.add(mast, { col: 0x3a3d42 });
    const hub = [0, hy, hz];
    for (let i = 0; i < 3; i++) { const g = new THREE.BoxGeometry(S / 2, 0.07, 0.64); g.translate(S / 4, 0, 0); g.rotateY((i / 3) * Math.PI * 2); g.translate(...hub); b.add(g, { col: 0x1f2226, spin: 1, sc: hub }); }
  }
  return { g: b.geometry(), ref: { L, S, H }, ground: -yG, R: R * 1.05 };
}
// balão de ar quente: envelope em gomos (cor da "cauda" alternando com creme), cesto e cabos
function balloon() {
  const b = new Builder(), Rr = 8.5, pts = [];
  for (let i = 0; i <= 20; i++) { const y = (i / 20) * 22, r = y < 14 ? 1.6 + (Rr - 1.6) * Math.pow(Math.sin(Math.PI / 2 * y / 14), 0.8) : Rr * Math.sqrt(Math.max(0, 1 - ((y - 14) / 8.2) ** 2)); pts.push(new THREE.Vector2(Math.max(r, 0.01), y)); }
  const g = new THREE.LatheGeometry(pts, 24).toNonIndexed(), P = g.attributes.position, n = P.count, tv = new Float32Array(n), col = new Float32Array(n * 3), cream = new THREE.Color(0xf3ead2);
  for (let i = 0; i < n; i += 3) {
    const x = (P.getX(i) + P.getX(i + 1) + P.getX(i + 2)) / 3, z = (P.getZ(i) + P.getZ(i + 1) + P.getZ(i + 2)) / 3, gore = Math.floor(((Math.atan2(x, z) / (Math.PI * 2)) + 1) * 12) % 2;
    for (let j = 0; j < 3; j++) { tv[i + j] = gore ? 1 : 0; col.set([cream.r, cream.g, cream.b], (i + j) * 3); }
  }
  g.setAttribute('tailv', new THREE.BufferAttribute(tv, 1)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  b.add(g);
  const bk = new THREE.BoxGeometry(1.5, 1.1, 1.5); bk.translate(0, -3.55, 0); b.add(bk, { col: 0x6b4a2b });
  const bu = new THREE.BoxGeometry(0.8, 0.5, 0.8); bu.translate(0, -2.0, 0); b.add(bu, { col: 0x55585e });
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const c = new THREE.CylinderGeometry(0.03, 0.03, 3.3, 4); c.rotateZ(sx * 0.17); c.rotateX(-sz * 0.17); c.translate(sx * 1.0, -1.45, sz * 1.0); b.add(c, { col: 0x2b2b2b }); }
  return { g: b.geometry(), ref: { L: 17, S: 17, H: 26.1 }, ground: 4.1, R: 1 };
}
// parâmetros por família (medidas de referência: o modelo do meio de cada família)
const FAMS = {
  narrow: () => jet({ L: 37.6, S: 35.8, H: 11.8, D: 3.95, gH: 1.75, win: [0.3, 0, 0.53], nose: 0.1, tail: 0.74, tailR: 0.09,
    wing: { z: 0.33, rc: 0.17, tc: 0.27, sweep: 27, dih: 5.5, y: -0.55, kink: 0.33, tipH: 2.4 }, eng: { type: 'wing', pos: [0.33], r: 0.3, len: 0.13 },
    fin: { z: 0.79, rc: 0.17, tc: 0.38, sweep: 37 }, hs: { z: 0.83, span: 0.35, rc: 0.09, tc: 0.4, sweep: 31, dih: 6 }, gear: { nose: 0.13, main: 0.5, track: 0.21 } }),
  // 737: baixinho, motor achatado bem à frente da asa, nariz mais fino, barbatana dorsal e winglet duplo (MAX)
  b737: () => jet({ L: 39.5, S: 35.8, H: 12.5, D: 3.76, gH: 1.2, win: [0.3, 0, 0.53], nose: 0.1, tail: 0.75, tailR: 0.09, np: 2.7,
    wing: { z: 0.37, rc: 0.17, tc: 0.25, sweep: 25, dih: 6, y: -0.6, kink: 0.3, tipH: 2.3, tipOut: 0.22, fence: true }, eng: { type: 'wing', pos: [0.31], r: 0.3, len: 0.115, fwd: 0.9, sy: 0.82, drop: 0.8 },
    fin: { z: 0.78, rc: 0.19, tc: 0.36, sweep: 35, dorsal: 0.5 }, hs: { z: 0.85, span: 0.37, rc: 0.08, tc: 0.4, sweep: 30, dih: 7 }, gear: { nose: 0.12, main: 0.53, track: 0.16 } }),
  // 757: comprido e fino, trem alto, nariz caído, motores grandes e asa sem winglet
  b757: () => jet({ L: 47.3, S: 38.1, H: 13.6, D: 3.76, gH: 2.05, win: [0.3, 0, 0.53], nose: 0.085, tail: 0.77, tailR: 0.09, droop: 0.32,
    wing: { z: 0.35, rc: 0.15, tc: 0.27, sweep: 25, dih: 5, y: -0.55, kink: 0.32 }, eng: { type: 'wing', pos: [0.34], r: 0.34, len: 0.105, fwd: 0.6 },
    fin: { z: 0.8, rc: 0.15, tc: 0.38, sweep: 38 }, hs: { z: 0.85, span: 0.37, rc: 0.075, tc: 0.4, sweep: 31, dih: 7 }, gear: { nose: 0.1, main: 0.5, track: 0.19, rows: 2 } }),
  // A220: motores enormes para o tamanho, nariz arredondado, ponta da asa inclinada
  a220: () => jet({ L: 38.7, S: 35.1, H: 11.5, D: 3.7, gH: 1.55, win: [0.3, 0, 0.53], nose: 0.09, tail: 0.74, tailR: 0.09, np: 1.9,
    wing: { z: 0.36, rc: 0.17, tc: 0.24, sweep: 25, dih: 5, y: -0.55, kink: 0.3, tipH: 1.2, tipOut: 1.1 }, eng: { type: 'wing', pos: [0.32], r: 0.36, len: 0.12, fwd: 0.65 },
    fin: { z: 0.78, rc: 0.18, tc: 0.4, sweep: 38 }, hs: { z: 0.84, span: 0.36, rc: 0.085, tc: 0.4, sweep: 30, dih: 6 }, gear: { nose: 0.12, main: 0.52, track: 0.18 } }),
  regional: () => jet({ L: 38.7, S: 28.7, H: 10.6, D: 3.01, gH: 1.45, win: [0.28, 0, 0.53], nose: 0.1, tail: 0.75, tailR: 0.09,
    wing: { z: 0.36, rc: 0.15, tc: 0.3, sweep: 25, dih: 5, y: -0.6, kink: 0.32, tipH: 1.8 }, eng: { type: 'wing', pos: [0.31], r: 0.34, len: 0.11, fwd: 0.6 },
    fin: { z: 0.78, rc: 0.17, tc: 0.4, sweep: 38 }, hs: { z: 0.84, span: 0.36, rc: 0.08, tc: 0.42, sweep: 30, dih: 6 }, gear: { nose: 0.12, main: 0.52, track: 0.2 } }),
  // BAe 146 / Avro RJ: asa alta caída (anédrica), quatro motores pequenos, cauda em T
  bae146: () => jet({ L: 28.6, S: 26.2, H: 8.6, D: 3.56, gH: 0.95, win: [0.25, 0, 0.53], nose: 0.1, tail: 0.72, tailR: 0.12, up: 1.0,
    wing: { z: 0.36, rc: 0.17, tc: 0.33, sweep: 15, dih: -3, y: 0.92, t: 0.13 }, eng: { type: 'wing', pos: [0.22, 0.42], r: 0.24, len: 0.12, fwd: 0.5 },
    fin: { z: 0.76, rc: 0.2, tc: 0.55, sweep: 38 }, hs: { T: true, span: 0.4, rc: 0.09, tc: 0.5, sweep: 20, dih: 0 }, gear: { nose: 0.1, main: 0.47, track: 0.12 }, sponson: { z: 0.47, l: 0.12 } }),
  rear: () => jet({ L: 36.2, S: 24.9, H: 7.5, D: 2.69, gH: 1.1, win: [0.25, 0, 0.53], nose: 0.1, tail: 0.7, tailR: 0.14, up: 0.7,
    wing: { z: 0.42, rc: 0.15, tc: 0.32, sweep: 26, dih: 3, y: -0.62, kink: 0.25, tipH: 1.3 }, eng: { type: 'rear', r: 0.33, len: 0.13, z: 0.71, y: 0.3 },
    fin: { z: 0.8, rc: 0.14, tc: 0.6, sweep: 40 }, hs: { T: true, span: 0.33, rc: 0.08, tc: 0.5, sweep: 32, dih: 2 }, gear: { nose: 0.1, main: 0.57, track: 0.2 } }),
  biz: () => jet({ L: 20.9, S: 21.0, H: 6.1, D: 2.2, gH: 0.85, win: [0.22, 0, 0.95], nose: 0.15, tail: 0.66, tailR: 0.14, up: 0.6, np: 2.6,
    wing: { z: 0.45, rc: 0.16, tc: 0.38, sweep: 28, dih: 3, y: -0.6, tipH: 1.4, tipOut: 0.2 }, eng: { type: 'rear', r: 0.33, len: 0.17, z: 0.67, y: 0.35 },
    fin: { z: 0.78, rc: 0.15, tc: 0.6, sweep: 45 }, hs: { T: true, span: 0.35, rc: 0.085, tc: 0.55, sweep: 33, dih: 0 }, gear: { nose: 0.1, main: 0.58, track: 0.18, wheels: 1 } }),
  // 767: dois corredores médio, asa sem winglet
  b767: () => jet({ L: 54.9, S: 47.6, H: 15.8, D: 5.03, gH: 2.4, win: [0.27, 0, 0.53], nose: 0.085, tail: 0.76, tailR: 0.08,
    wing: { z: 0.34, rc: 0.18, tc: 0.22, sweep: 31, dih: 6, y: -0.52, kink: 0.32 }, eng: { type: 'wing', pos: [0.33], r: 0.3, len: 0.1, fwd: 0.6 },
    fin: { z: 0.79, rc: 0.16, tc: 0.36, sweep: 40 }, hs: { z: 0.84, span: 0.36, rc: 0.075, tc: 0.38, sweep: 34, dih: 7 }, gear: { nose: 0.11, main: 0.51, track: 0.19, rows: 2 } }),
  // 777: comprido, motores gigantes, ponta da asa inclinada, truque de três eixos
  b777: () => jet({ L: 73.9, S: 64.8, H: 18.5, D: 6.2, gH: 2.8, win: [0.27, 0, 0.53], nose: 0.075, tail: 0.78, tailR: 0.08, np: 1.9,
    wing: { z: 0.34, rc: 0.17, tc: 0.18, sweep: 31.6, dih: 6, y: -0.5, kink: 0.3, t: 0.11 }, eng: { type: 'wing', pos: [0.32], r: 0.37, len: 0.095, fwd: 0.7 },
    fin: { z: 0.81, rc: 0.14, tc: 0.36, sweep: 40 }, hs: { z: 0.85, span: 0.33, rc: 0.07, tc: 0.38, sweep: 34, dih: 7 }, gear: { nose: 0.1, main: 0.53, track: 0.17, rows: 3 } }),
  // 787: asa flexível bem arqueada com ponta inclinada (era a família "wide")
  b787: () => jet({ L: 62.8, S: 60.1, H: 17.0, D: 5.77, gH: 2.6, win: [0.27, 0, 0.53], nose: 0.085, tail: 0.76, tailR: 0.08, np: 2.4,
    wing: { z: 0.33, rc: 0.19, tc: 0.17, sweep: 32, dih: 7.5, y: -0.5, kink: 0.32, t: 0.11 }, eng: { type: 'wing', pos: [0.33], r: 0.31, len: 0.105, fwd: 0.65 },
    fin: { z: 0.8, rc: 0.15, tc: 0.36, sweep: 40 }, hs: { z: 0.84, span: 0.34, rc: 0.075, tc: 0.38, sweep: 34, dih: 7 }, gear: { nose: 0.12, main: 0.52, track: 0.18, wheels: 2, wr: 0.3, rows: 2 } }),
  // A330: winglet alto, motores médios
  a330: () => jet({ L: 63.7, S: 60.3, H: 16.8, D: 5.64, gH: 2.6, win: [0.27, 0, 0.53], nose: 0.08, tail: 0.77, tailR: 0.08,
    wing: { z: 0.34, rc: 0.17, tc: 0.18, sweep: 30, dih: 6, y: -0.5, kink: 0.3, tipH: 2.7 }, eng: { type: 'wing', pos: [0.32], r: 0.3, len: 0.1, fwd: 0.65 },
    fin: { z: 0.81, rc: 0.13, tc: 0.36, sweep: 42 }, hs: { z: 0.85, span: 0.33, rc: 0.065, tc: 0.38, sweep: 33, dih: 7 }, gear: { nose: 0.1, main: 0.52, track: 0.17, rows: 2 } }),
  // A350: winglet curvo para fora e a "máscara" escura em volta das janelas da cabine
  a350: () => jet({ L: 66.8, S: 64.8, H: 17.1, D: 5.96, gH: 2.7, win: [0.27, 0, 0.53], nose: 0.085, tail: 0.77, tailR: 0.08, np: 2.3, cp: { a: 0.5, b: 0.97, y: -0.12 },
    wing: { z: 0.33, rc: 0.19, tc: 0.17, sweep: 31.9, dih: 6.5, y: -0.5, kink: 0.31, tipH: 3.4, tipOut: 0.5, t: 0.11 }, eng: { type: 'wing', pos: [0.33], r: 0.31, len: 0.1, fwd: 0.65 },
    fin: { z: 0.8, rc: 0.15, tc: 0.36, sweep: 40 }, hs: { z: 0.84, span: 0.34, rc: 0.075, tc: 0.38, sweep: 34, dih: 7 }, gear: { nose: 0.11, main: 0.52, track: 0.17, rows: 2 } }),
  // trijato (MD-11, DC-10): terceiro motor em cima, na base da deriva
  trijet: () => jet({ L: 61.6, S: 51.7, H: 17.6, D: 6.0, gH: 2.6, win: [0.27, 0, 0.53], nose: 0.085, tail: 0.8, tailR: 0.18, up: 0.5,
    wing: { z: 0.33, rc: 0.18, tc: 0.2, sweep: 35, dih: 6, y: -0.5, kink: 0.3, tipH: 2.0 }, eng: [{ type: 'wing', pos: [0.32], r: 0.28, len: 0.1, fwd: 0.6 }, { type: 'tail', r: 0.27, len: 0.12, z: 0.82 }],
    fin: { z: 0.85, rc: 0.12, tc: 0.45, sweep: 40 }, hs: { z: 0.86, span: 0.36, rc: 0.075, tc: 0.38, sweep: 35, dih: 7, y: 0 }, gear: { nose: 0.1, main: 0.52, track: 0.16, center: true } }),
  jumbo: () => jet({ L: 70.7, S: 64.4, H: 19.4, D: 6.5, gH: 2.8, win: [0.25, 1.16, 0.53], nose: 0.1, tail: 0.75, tailR: 0.08, hump: { end: 0.35, h: 0.55 },
    wing: { z: 0.3, rc: 0.2, tc: 0.2, sweep: 37.5, dih: 7, y: -0.48, kink: 0.32, tipH: 1.9, tipOut: 0.45 }, eng: { type: 'wing', pos: [0.39, 0.69], r: 0.23, len: 0.078, fwd: 0.6 },
    fin: { z: 0.79, rc: 0.15, tc: 0.33, sweep: 45 }, hs: { z: 0.83, span: 0.34, rc: 0.08, tc: 0.33, sweep: 37, dih: 7 }, gear: { nose: 0.1, main: 0.5, track: 0.12, wheels: 2, center: true } }),
  quad: () => jet({ L: 75.4, S: 63.5, H: 17.9, D: 5.64, gH: 2.6, win: [0.27, 0, 0.53], nose: 0.08, tail: 0.78, tailR: 0.08,
    wing: { z: 0.34, rc: 0.17, tc: 0.18, sweep: 31, dih: 6, y: -0.5, kink: 0.3, tipH: 2.7 }, eng: { type: 'wing', pos: [0.38, 0.66], r: 0.22, len: 0.075, fwd: 0.65 },
    fin: { z: 0.81, rc: 0.13, tc: 0.36, sweep: 42 }, hs: { z: 0.85, span: 0.33, rc: 0.065, tc: 0.38, sweep: 33, dih: 7 }, gear: { nose: 0.1, main: 0.53, track: 0.17, center: true } }),
  a380: () => jet({ L: 72.7, S: 79.8, H: 24.1, D: 7.14, gH: 3.0, sy: 1.18, win: [-0.06, 0.56, 0.53], nose: 0.09, tail: 0.72, tailR: 0.09, up: 0.85,
    wing: { z: 0.31, rc: 0.245, tc: 0.17, sweep: 33.5, dih: 5.6, y: -0.5, kink: 0.3, tipH: 2.2, fence: true, tipOut: 0, t: 0.11 }, eng: { type: 'wing', pos: [0.32, 0.6], r: 0.21, len: 0.07, fwd: 0.65 },
    fin: { z: 0.78, rc: 0.18, tc: 0.36, sweep: 40 }, hs: { z: 0.82, span: 0.38, rc: 0.1, tc: 0.38, sweep: 35, dih: 6 }, gear: { nose: 0.11, main: 0.5, track: 0.13, center: true, wheels: 2 } }),
  // Beluga: a corcova gigante de carga em cima da fuselagem do A300, sem janelas, com placas nas pontas do estabilizador
  beluga: () => jet({ L: 56.2, S: 44.8, H: 17.2, D: 5.64, gH: 2.4, win: [0, 0, 0], nose: 0.09, tail: 0.76, tailR: 0.1, hump: { end: 0.8, h: 1.25, a: 0.03, b: 0.16 },
    wing: { z: 0.36, rc: 0.17, tc: 0.25, sweep: 28, dih: 5, y: -0.55, kink: 0.3 }, eng: { type: 'wing', pos: [0.33], r: 0.29, len: 0.1, fwd: 0.6 },
    fin: { z: 0.8, rc: 0.15, tc: 0.4, sweep: 40 }, hs: { z: 0.84, span: 0.38, rc: 0.08, tc: 0.4, sweep: 32, dih: 6, plates: true }, gear: { nose: 0.1, main: 0.52, track: 0.19, rows: 2 } }),
  // cargueiro militar a jato (C-17, Il-76, An-124): asa alta caída, quatro motores, cauda em T, traseira levantada, cinza
  airlifter: () => jet({ L: 53, S: 51.8, H: 16.8, D: 6.9, gH: 1.4, win: [0, 0, 0], nose: 0.1, tail: 0.68, tailR: 0.2, up: 1.25, droop: 0.15, body: 0x8a9097, belly: 0x7b8188,
    wing: { z: 0.33, rc: 0.19, tc: 0.3, sweep: 25, dih: -3, y: 0.95, kink: 0.3, tipH: 2.6 }, eng: { type: 'wing', pos: [0.26, 0.47], r: 0.21, len: 0.08, fwd: 0.6 },
    fin: { z: 0.75, rc: 0.2, tc: 0.55, sweep: 40 }, hs: { T: true, span: 0.38, rc: 0.1, tc: 0.45, sweep: 28, dih: 0 }, gear: { nose: 0.1, main: 0.45, track: 0.12 }, sponson: { z: 0.45, l: 0.16 } }),
  // Embraer C-390 Millennium: asa alta, dois jatos, cauda em T
  c390: () => jet({ L: 35.2, S: 35.1, H: 11.8, D: 4.4, gH: 0.95, win: [0, 0, 0], nose: 0.12, tail: 0.68, tailR: 0.2, up: 1.2, droop: 0.12, body: 0x8a9097, belly: 0x7b8188,
    wing: { z: 0.36, rc: 0.15, tc: 0.35, sweep: 20, dih: -1, y: 0.93, kink: 0.3, tipH: 1.4 }, eng: { type: 'wing', pos: [0.3], r: 0.3, len: 0.13, fwd: 0.6 },
    fin: { z: 0.73, rc: 0.21, tc: 0.55, sweep: 38 }, hs: { T: true, span: 0.38, rc: 0.1, tc: 0.45, sweep: 25, dih: 0 }, gear: { nose: 0.1, main: 0.47, track: 0.12 }, sponson: { z: 0.47, l: 0.15 } }),
  // C-130 / A400M: asa alta reta, quatro hélices, cauda alta convencional, traseira com rampa, cinza
  c130: () => jet({ L: 29.8, S: 40.4, H: 11.8, D: 4.3, gH: 0.85, win: [0, 0, 0], nose: 0.1, tail: 0.65, tailR: 0.15, up: 1.3, droop: 0.3, body: 0x8a9097, belly: 0x7b8188,
    wing: { z: 0.36, rc: 0.15, tc: 0.55, sweep: 2, dih: 1, y: 0.97, t: 0.15 }, eng: { type: 'prop', pos: [0.27, 0.53], r: 0.24, len: 0.19, prop: 0.47, blades: 4 },
    fin: { z: 0.76, rc: 0.22, tc: 0.5, sweep: 30 }, hs: { z: 0.84, span: 0.33, rc: 0.1, tc: 0.55, sweep: 8, dih: 0, y: 0.85 }, gear: { nose: 0.1, main: 0.46, track: 0.09, wheels: 2 }, sponson: { z: 0.46, l: 0.16 } }),
  prop: () => jet({ L: 27.2, S: 27.1, H: 7.7, D: 2.57, gH: 1.1, win: [0.2, 0, 0.75], nose: 0.08, tail: 0.66, tailR: 0.1, up: 1.05, droop: 0.28,
    wing: { z: 0.4, rc: 0.085, tc: 0.55, sweep: 3, dih: 2.5, y: 0.98, t: 0.15 }, eng: { type: 'prop', pos: [0.3], r: 0.42, len: 0.2, prop: 0.76, blades: 6 },
    fin: { z: 0.77, rc: 0.17, tc: 0.55, sweep: 35 }, hs: { T: true, span: 0.27, rc: 0.075, tc: 0.6, sweep: 8, dih: 0 }, gear: { nose: 0.08, main: 0.46, track: 0.07, wheels: 2 }, sponson: true }),
  kingair: () => twin({ L: 14.2, S: 17.7, H: 4.4, R: 0.78, gH: 0.85, T: true, nacPos: 0.32, nacR: 0.42, nacLen: 3.3, blades: 4, propR: 1.25, winP: 0.55 }),
  pistontwin: () => twin({ L: 9.1, S: 11.5, H: 3.0, R: 0.6, gH: 0.7, nacPos: 0.33, nacR: 0.33, nacLen: 2.2, blades: 3, propR: 0.97, finC: 1.6, winP: 0.5, nose: 0.16, tailF: 0.5 }),
  utilitytwin: () => twin({ L: 15.8, S: 19.8, H: 5.9, R: 0.85, sy: 1.15, gH: 1.25, high: true, fixed: true, struts: true, nacPos: 0.3, nacR: 0.4, nacLen: 2.9, blades: 3, propR: 1.3, nose: 0.11, np: 1.4, winP: 0.9, tailF: 0.66 }),
  caravan: () => single({ L: 11.5, S: 15.9, H: 4.5, R: 0.8, gH: 0.85, blades: 3, propR: 1.3, nose: 0.2, np: 1.8, glassZ: 0.255, glassL: 0.07, win: [0.35, 0.7], tailF: 0.5 }),
  pc12: () => single({ L: 14.4, S: 16.3, H: 4.3, R: 0.82, gH: 0.95, low: true, T: true, blades: 4, propR: 1.33, nose: 0.2, np: 2.0, fixed: false, glassZ: 0.245, glassL: 0.06, win: [0.3, 0.75], tailF: 0.55, finC: 1.6 }),
  turbosingle: () => single({ L: 10.7, S: 12.8, H: 4.4, R: 0.68, gH: 0.95, low: true, blades: 4, propR: 1.15, nose: 0.22, np: 2.2, fixed: false, glassZ: 0.3, glassL: 0.11, win: [0.3, 0.7], tailF: 0.5 }),
  ga: () => single({ low: false }),
  galow: () => single({ low: true }),
  glider: () => single({ glider: true, L: 8.4, S: 17, H: 1.6, R: 0.45, gH: 0.25, wy: 0.25, wz: 0.32, rc: 1.05, tipC: 0.45, dih: 0.05, T: true, nose: 0.16, np: 2.2, tailF: 0.32, finC: 1.0, hsSpan: 1.6 }),
  balloon: () => balloon(),
  fighter: () => fighter(),
  heli: () => heli(),
  helilight: () => heli({ L: 11.7, S: 10.1, H: 3.3, R: 0.68, cab: 3.4, k: 0.7, boom: 5.2, blades: 2, chord: 0.36, glass: 0.55, noseF: 0.5, boomR0: 0.07, boomR1: 0.12, gH: 0.45, tr: 0.75 }),
  helitwin: () => heli({ L: 16.7, S: 13.8, H: 5.0, R: 1.2, cab: 8.4, k: 1.25, boom: 5.6, blades: 5, chord: 0.42, glass: 0.24, noseF: 0.3, wheels: true, gH: 0.6, tblades: 4, tr: 1.0 }),
  tandem: () => tandem(),
};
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
// De onde vêm os aviões (o primeiro caminho que responder vale; as fontes se completam):
// 1) OpenSky Network: o navegador lê direto. Uma chamada traz uma caixa inteira (perto, estado, país) ou o mundo todo,
//    mas não diz o modelo do avião, só a categoria (leve, grande, pesado, helicóptero…).
// 2) adsb.fi e adsb.lol: dizem o modelo e a matrícula, a leitura direta depende de CORS. Se falhar, passam por
//    um repassador público (allorigins), que às vezes demora, falha ou corta a resposta — por isso vão em corrida.
// O modelo de quem vem só da OpenSky sai da memória do aparelho (aviões que o ADS-B já identificou) e de uma tabela com
// ~80 mil aviões comerciais, executivos e militares (assets/actypes.bin, gerada por tools/actypes.py).
const LOL = 'https://api.adsb.lol/v2', FI = 'https://opendata.adsb.fi/api/v2', OSK = 'https://opensky-network.org/api/states/all', AO = 'https://api.allorigins.win/';
const VIA = {}; // saúde de cada caminho: evitar até (bad), acertos seguidos (ok), tempo médio (ms), falhas seguidas
const health = (k) => VIA[k] || (VIA[k] = { bad: 0, ok: 0, ms: 4000, fails: 0 });
const ADS = {
  point: { fi: (la, lo, r) => `${FI}/lat/${la}/lon/${lo}/dist/${r}`, lol: (la, lo, r) => `${LOL}/point/${la}/${lo}/${r}` },
  callsign: { fi: (q) => `${FI}/callsign/${q}`, lol: (q) => `${LOL}/callsign/${q}` },
  reg: { fi: (q) => `${FI}/registration/${q}`, lol: (q) => `${LOL}/reg/${q}` },
  hex: { fi: (q) => `${FI}/hex/${q}`, lol: (q) => `${LOL}/hex/${q}` },
  type: { lol: (q) => `${LOL}/type/${q}` },
};
// resposta do ADS-B (os dois servidores usam nomes diferentes): { ac: [...], now: ms }
function normAds(j) {
  const ac = j && (j.ac || j.aircraft);
  if (!Array.isArray(ac)) throw new Error('resposta sem aviões');
  let now = +j.now; if (now && now < 1e11) now *= 1000;
  return { ac, now: Number.isFinite(now) && Math.abs(now - Date.now()) < 120000 ? now : Date.now() };
}
// uma tentativa: pelo repassador (raw: a resposta como veio; get: dentro de {contents}) ou direto
async function attempt(c, signal) {
  const H = health(c.k), t0 = performance.now();
  const u = c.how === 'raw' ? AO + 'raw?url=' + encodeURIComponent(c.url) : c.how === 'get' ? AO + 'get?url=' + encodeURIComponent(c.url) : c.url;
  try {
    const r = await fetch(u, { signal, credentials: 'omit', cache: 'no-store' });
    if (r.status === 429) { H.bad = performance.now() + 60000; throw new Error('limite de pedidos'); }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    let tx = await r.text();
    if (c.how === 'get') { const w = JSON.parse(tx); if (w.status && w.status.http_code >= 400) throw new Error('HTTP ' + w.status.http_code); tx = w.contents || ''; }
    if (/^\s*rate limit/i.test(tx)) { H.bad = performance.now() + 600000; throw new Error('limite de pedidos'); }
    const out = c.norm(JSON.parse(tx)); // resposta cortada no meio dá erro aqui
    H.ok++; H.fails = 0; H.bad = 0; H.ms = H.ms * 0.6 + (performance.now() - t0) * 0.4;
    return out;
  } catch (e) {
    if (c.lost) throw e; // perdeu a corrida para outro caminho: não conta como falha
    // o repassador falha à toa e acerta na seguinte: pausa curta (5 s, 10 s, 20 s, no máximo 30 s)
    H.fails++; H.ok = 0;
    if (!(H.bad > performance.now())) H.bad = performance.now() + Math.min(5000 * 2 ** (H.fails - 1), 30000);
    throw e;
  }
}
// corrida: começa pelo caminho que anda melhor e, se ele demorar ou falhar, abre o seguinte; vale o primeiro que responder
function race(cands, hedge = 1500, timeout = 12000) {
  const now = performance.now();
  let list = cands.filter((c) => !(health(c.k).bad > now));
  if (!list.length) list = cands.slice().sort((a, b) => health(a.k).bad - health(b.k).bad); // todos em pausa: tenta assim mesmo, do que volta antes
  list.sort((a, b) => (health(b.k).ok > 0) - (health(a.k).ok > 0) || health(a.k).ms - health(b.k).ms);
  return new Promise((resolve, reject) => {
    let i = 0, failed = 0, done = false, timer = 0, lastErr = null;
    const running = [];
    const next = () => {
      clearTimeout(timer);
      if (done || i >= list.length) return;
      const c = { ...list[i++] }, ac = new AbortController(), to = setTimeout(() => ac.abort(), timeout);
      running.push([c, ac]);
      attempt(c, ac.signal).then((v) => {
        if (done) return; done = true; clearTimeout(timer);
        for (const [o, a] of running) if (o !== c) { o.lost = true; a.abort(); }
        resolve({ ...v, via: c.n });
      }, (e) => { lastErr = e; if (++failed >= list.length && !done) { done = true; reject(lastErr); } else next(); }).finally(() => clearTimeout(to));
      if (!done) timer = setTimeout(next, hedge);
    };
    next();
  });
}
function ads(kind, ...args) {
  const P = ADS[kind], bust = kind === 'point' ? '?_=' + (Date.now() % 1e7) : '', cands = [];
  for (const how of ['direct', 'raw', 'get']) for (const s of ['fi', 'lol']) if (P[s]) cands.push({ k: s + how, n: s === 'fi' ? 'adsb.fi' : 'adsb.lol', how, url: P[s](...args) + bust, norm: normAds });
  return race(cands, 1500, kind === 'point' ? 15000 : 10000);
}
// OpenSky: direto (bb = [sul, norte, oeste, leste]; sem bb = o mundo inteiro). O acesso sem conta tem uma cota diária
// de créditos: caixa até 25 graus² custa 1, até 100 custa 2, até 400 custa 3, maior ou o mundo inteiro custa 4.
const OS = { bad: 0, fails: 0, why: '', blocked: 0 };
// se a OpenSky não deixar o navegador ler a resposta (CORS), o jogo para de tentar por 6 h (guardado no aparelho): cada
// tentativa bloqueada ainda baixa a resposta e gasta a cota dela à toa
try { const t = +localStorage.getItem('jdm-osky-off') || 0; if (Date.now() - t < 2.16e7) { OS.bad = performance.now() + (2.16e7 - (Date.now() - t)); OS.why = 'a OpenSky não deixa o navegador ler os dados'; } } catch (e) { /* sem memória */ }
const oskyCost = (bb) => { if (!bb) return 4; const a = (bb[1] - bb[0]) * (bb[3] - bb[2]); return a <= 25 ? 1 : a <= 100 ? 2 : a <= 400 ? 3 : 4; };
async function osky(bb) {
  if (OS.bad > performance.now()) throw new Error(OS.why || 'OpenSky em pausa');
  const url = OSK + (bb ? `?lamin=${bb[0].toFixed(2)}&lomin=${bb[2].toFixed(2)}&lamax=${bb[1].toFixed(2)}&lomax=${bb[3].toFixed(2)}&extended=1` : '?extended=1');
  const ac = new AbortController(), to = setTimeout(() => ac.abort(), bb ? 15000 : 25000);
  try {
    const r = await fetch(url, { signal: ac.signal, credentials: 'omit', cache: 'no-store' });
    if (r.status === 429) { OS.bad = performance.now() + 900000; OS.why = 'a OpenSky pediu uma pausa (limite diário de pedidos)'; throw new Error(OS.why); }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json(); if (!j || !('states' in j)) throw new Error('resposta sem aviões');
    OS.fails = 0; OS.blocked = 0; OS.why = ''; return fromOpenSky(j);
  } catch (e) {
    OS.fails++;
    // "Failed to fetch" antes do tempo acabar: o navegador bloqueou (CORS) ou não há rede; duas vezes seguidas = bloqueio
    if (e instanceof TypeError && !ac.signal.aborted && navigator.onLine !== false) {
      if (++OS.blocked >= 2) { OS.bad = performance.now() + 2.16e7; OS.why = 'a OpenSky não deixa o navegador ler os dados'; try { localStorage.setItem('jdm-osky-off', String(Date.now())); } catch (e2) { /* sem memória */ } }
    } else OS.blocked = 0;
    if (OS.fails >= 3 && !(OS.bad > performance.now())) { OS.bad = performance.now() + Math.min(60000 * (OS.fails - 2), 600000); OS.why = OS.why || 'a OpenSky não respondeu'; }
    throw e;
  } finally { clearTimeout(to); }
}
// tabela de modelos (hex → modelo): ~100 KB comprimidos, baixada uma vez quando os aviões ligam
let DBH = null, DBT = null, DBC = null, dbP = null, dbFail = 0;
export function loadTypeDB() {
  if (DBH) return Promise.resolve(true);
  if (dbP) return dbP;
  if (typeof DecompressionStream === 'undefined' || performance.now() < dbFail) return Promise.resolve(false);
  return (dbP = (async () => {
    const r = await fetch(new URL('assets/actypes.bin', document.baseURI)); if (!r.ok) throw new Error('HTTP ' + r.status);
    const b = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    if (String.fromCharCode(b[0], b[1], b[2], b[3]) !== 'ACT1') throw new Error('tabela estranha');
    const n = b[4] | (b[5] << 8), codes = []; let o = 6;
    for (let i = 0; i < n; i++, o += 4) codes.push(String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]).trim());
    const H = new Uint32Array(b.length >> 1), T = new Uint8Array(b.length >> 1); let k = 0, h = 0;
    while (o < b.length) { let d = 0, s = 0, x; do { x = b[o++]; d += (x & 127) * 2 ** s; s += 7; } while (x & 128); h += d; H[k] = h; T[k++] = b[o++]; }
    DBH = H.subarray(0, k); DBT = T.subarray(0, k); DBC = codes; return true;
  })().catch(() => { dbFail = performance.now() + 120000; return false; }).finally(() => { dbP = null; }));
}
function dbType(hex) {
  if (!DBH || !hex) return '';
  const v = parseInt(hex, 16); if (!Number.isFinite(v)) return '';
  let lo = 0, hi = DBH.length - 1;
  while (lo <= hi) { const m = (lo + hi) >> 1, x = DBH[m]; if (x === v) return DBC[DBT[m]]; if (x < v) lo = m + 1; else hi = m - 1; }
  return '';
}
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
const typeOf = (hex) => TC[hex] || dbType(hex);
const OS_CAT = { 2: 'A1', 3: 'A2', 4: 'A3', 5: 'A4', 6: 'A5', 7: 'A6', 8: 'A7', 9: 'B1', 10: 'B2', 12: 'B4' };
// vetor de estado da OpenSky → o mesmo formato do adsb.lol
function fromOpenSky(j) {
  const out = [], t = j.time || Date.now() / 1000;
  for (const v of j.states || []) {
    const cat = v[17] | 0; if (cat >= 13) continue; // veículos de pista, obstáculos, drones
    if (!Number.isFinite(v[5]) || !Number.isFinite(v[6])) continue;
    const cs = (v[1] || '').trim(), hex = v[0];
    out.push({ hex, flight: cs, t: typeOf(hex), lat: v[6], lon: v[5], alt_baro: v[8] ? 'ground' : Number.isFinite(v[7]) ? v[7] / FT : undefined,
      alt_geom: Number.isFinite(v[13]) && !v[8] ? v[13] / FT : undefined, gs: Number.isFinite(v[9]) ? v[9] / KT : undefined, track: Number.isFinite(v[10]) ? v[10] : undefined, geom_rate: Number.isFinite(v[11]) ? v[11] / FPM : 0,
      seen_pos: Math.max(0, t - (v[3] || v[4] || t)), category: OS_CAT[cat] || (/^[A-Z]{3}\d/.test(cs) ? 'A3' : 'A1') });
  }
  return { ac: out, now: t * 1000 };
}
export const typeInfo = (t, cat) => TYPES[t] || TYPES[CAT[cat]] || TYPES.A320;
export function airlineOf(cs) { const m = /^([A-Z]{3})\d/.exec(cs || ''); return m && AIR[m[1]] ? AIR[m[1]][0] : ''; }
function parse(a, now) {
  if (!Number.isFinite(a.lat) || !Number.isFinite(a.lon)) return null;
  const ground = a.alt_baro === 'ground';
  if (/^C/.test(a.category || '') || (ground && !a.t && !a.flight && !typeOf(a.hex))) return null; // carros de pista e obstáculos (sem tipo, sem voo)
  // altitude: a geométrica (GPS) quando vem; senão a barométrica (as duas diferem algumas centenas de metros, e cada
  // fonte manda uma: quem junta as duas é o merge, que guarda a diferença para não fazer o avião pular para cima e para baixo)
  const altG = Number.isFinite(a.alt_geom) ? a.alt_geom * FT : null, altB = Number.isFinite(a.alt_baro) ? a.alt_baro * FT : null;
  if (!ground && altG == null && altB == null) return null;
  const cs = (a.flight || '').trim(), type = a.t || typeOf(a.hex) || '', ti = typeInfo(type, a.category), m = /^([A-Z]{3})\d/.exec(cs);
  const tail = m && AIR[m[1]] ? AIR[m[1]][1] : (LINERS.has(ti.fam) ? '#5c6470' : PALETTE[hashOf(a.hex || cs) % PALETTE.length]);
  return {
    hex: a.hex, cs, reg: a.r || '', type, ti, fam: ti.fam, tail: new THREE.Color(tail), desc: TYPES[type] ? ti.name : FAM_NAME[ti.fam],
    lat: a.lat, lon: a.lon, alt: ground ? null : altG ?? altB, altG, altB, ground,
    // velocidade e rumo que não vieram ficam nulos (antes viravam 0: o avião parava ou virava para o norte do nada)
    gs: Number.isFinite(a.gs) ? a.gs * KT : null, trk: Number.isFinite(a.track) ? a.track : Number.isFinite(a.true_heading) ? a.true_heading : null,
    vr: (Number.isFinite(a.geom_rate) ? a.geom_rate : Number.isFinite(a.baro_rate) ? a.baro_rate : 0) * FPM, rate: Number.isFinite(a.track_rate) ? a.track_rate : null,
    t0: now - (a.seen_pos ?? a.seen ?? 0) * 1000, contrail: hashOf(a.hex || 'x') % 10 < 7,
  };
}
export const fmtAlt = (m) => (m == null ? 'no chão' : m >= 1000 ? new Intl.NumberFormat('pt-BR').format(Math.round(m / 10) * 10) + ' m' : Math.round(m) + ' m');

// ---------------- avião animado no mundo ----------------
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(0, 0, 0, 'YXZ'), tmpP = new THREE.Vector3(), tmpS = new THREE.Vector3(), tmpV = new THREE.Vector3();
const CAP = 40; // aviões desenhados por família (os mais próximos)
// grade de círculos que cobre a caixa do estado (só os que tocam o contorno), com o raio que cobre cada célula
export function coverPoints(R) {
  const [s, n, w, e] = R.bbox, cl = Math.cos(((s + n) / 2) * DEG);
  const hKm = (n - s) * 111.32, wKm = (e - w) * 111.32 * cl;
  let rows = Math.max(1, Math.ceil(hKm / 640)), cols = Math.max(1, Math.ceil(wKm / 640));
  while (rows * cols > 12) { if (rows > cols) rows--; else cols--; }
  const ch = (n - s) / rows, cw = (e - w) / cols, rnm = Math.min(250, Math.ceil(Math.hypot(hKm / rows, wKm / cols) / 2 / 1.852 + 8));
  const out = [];
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const la = s + (i + 0.5) * ch, lo = w + (j + 0.5) * cw;
    let hit = false; for (const a of [-0.5, 0, 0.5]) for (const b of [-0.5, 0, 0.5]) if (!hit && inRegion(R, la + a * ch, lo + b * cw)) hit = true;
    if (hit || rows * cols === 1) out.push([la.toFixed(2), lo.toFixed(2), rnm]);
  }
  return out.length ? out : [[((s + n) / 2).toFixed(2), ((w + e) / 2).toFixed(2), rnm]];
}
// país inteiro: células de ~600 km (cada uma cabe num círculo de 237 milhas náuticas) que tocam o contorno
export function gridPoints(R) {
  const [s, n, w, e] = R.bbox, cl = Math.max(Math.cos(((s + n) / 2) * DEG), 0.25);
  const rows = Math.max(1, Math.ceil(((n - s) * 111.32) / 600)), cols = Math.max(1, Math.min(60, Math.ceil(((e - w) * 111.32 * cl) / 600)));
  const ch = (n - s) / rows, cw = (e - w) / cols, out = [];
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const la = s + (i + 0.5) * ch, lo = w + (j + 0.5) * cw;
    let hit = false; for (const a of [-0.5, 0, 0.5]) for (const b of [-0.5, 0, 0.5]) if (!hit && inRegion(R, la + a * ch, lo + b * cw)) hit = true;
    if (hit) out.push([+la.toFixed(2), +lo.toFixed(2), 237]);
  }
  return out.length ? out : [[+((s + n) / 2).toFixed(2), +((w + e) / 2).toFixed(2), 237]];
}
// mundo inteiro sem a OpenSky: em volta dos aeroportos mais movimentados (círculos de 150 milhas náuticas)
const HUBS = [[51.47, -0.45], [49.0, 2.55], [50.03, 8.57], [52.3, 4.76], [40.47, -3.56], [41.8, 12.25], [41.26, 28.74], [55.97, 37.41], [25.25, 55.36], [25.27, 51.61],
  [30.12, 31.41], [28.56, 77.1], [19.09, 72.87], [13.69, 100.75], [1.36, 103.99], [22.31, 113.91], [31.14, 121.8], [40.08, 116.58], [37.46, 126.44], [35.55, 139.78],
  [-33.94, 151.18], [-26.13, 28.24], [-23.43, -46.47], [-22.81, -43.25], [-34.82, -58.54], [-33.39, -70.79], [-12.02, -77.11], [4.7, -74.15], [19.44, -99.07], [25.79, -80.29],
  [33.64, -84.43], [40.64, -73.78], [41.98, -87.9], [32.9, -97.04], [39.86, -104.67], [33.94, -118.41], [37.62, -122.38], [47.45, -122.31], [43.68, -79.63]].map(([a, b]) => [a, b, 150]);
// os maiores aeroportos internacionais (onde mais aparecem A380, 747, 777, 787, A350): Dubai, Londres, Doha, Frankfurt,
// Singapura, Hong Kong, Seul, Tóquio, Paris, Sydney, Nova York, Los Angeles, Amsterdã, Istambul, Bangkok, Pequim, São Paulo
const INTL = [8, 0, 9, 2, 14, 15, 18, 19, 1, 20, 31, 35, 3, 6, 13, 17, 22];
// a base de cada companhia (prefixo do voo): BAW procura primeiro em volta de Londres, UAE em Dubai, e assim por diante
const HOME = (() => {
  const o = {}, L = { 0: 'BAW VIR EZY SHT', 1: 'AFR', 2: 'DLH CFG EWG', 3: 'KLM TRA', 4: 'IBE VLG AEA', 5: 'ITY', 6: 'THY PGT', 7: 'AFL SDM', 8: 'UAE FDB ETD SVA',
    9: 'QTR', 10: 'MSR', 11: 'AIC IGO VTI', 12: 'AXB', 13: 'THA AIQ', 14: 'SIA TGW', 15: 'CPA HKE EVA CAL', 16: 'CES CSH', 17: 'CCA CSN', 18: 'KAL AAR',
    19: 'JAL ANA', 20: 'QFA VOZ JST', 21: 'SAA', 22: 'GLO TAM AZU LXP', 23: 'GLO', 24: 'ARG FBZ', 25: 'LAN SKU JAT', 26: 'LPE', 27: 'AVA', 28: 'AMX VOI VIV',
    29: 'AAL', 30: 'DAL', 31: 'JBU', 32: 'UAL', 33: 'AAL SWA', 34: 'UAL FFT SWA', 35: 'ASA', 36: 'UAL', 37: 'ASA', 38: 'ACA WJA' };
  for (const [i, v] of Object.entries(L)) for (const c of v.split(' ')) (o[c] = o[c] || []).push(HUBS[+i]);
  return o;
})();
// os aeroportos na ordem que espalha pelo mundo: Nova York, Dubai, Tóquio, São Paulo, Singapura, Los Angeles, Joanesburgo,
// Sydney, Hong Kong, Délhi, Cidade do México, Moscou, Chicago, Buenos Aires, Pequim, Cairo, Londres, Bogotá, Seul, Miami...
const SPREAD = [31, 8, 19, 22, 14, 35, 21, 20, 15, 11, 28, 7, 32, 24, 17, 10, 0, 27, 18, 29, 13, 25, 2, 33, 12, 26, 9, 38, 16, 23, 30, 6, 37, 4, 34, 1, 36, 5, 3];
const BIG = new Set(['a380', 'jumbo', 'quad', 'b777', 'b787', 'a350', 'a330', 'b767', 'trijet', 'beluga', 'airlifter']);
const kmTo = (la1, lo1, la2, lo2) => { const dl = (((lo2 - lo1 + 540) % 360) - 180) * Math.cos(((la1 + la2) / 2) * DEG); return Math.hypot(la2 - la1, dl) * 111.32; };
// caixa de ±2° em volta do jogador (1 crédito da OpenSky)
const nearBox = (lat, lon) => { const la = Math.round(lat * 2) / 2, lo = Math.round(lon * 2) / 2, dLon = Math.min(2 / Math.max(Math.cos(la * DEG), 0.2), 3.1); return [Math.max(-90,la - 2), Math.min(90,la + 2), Math.max(-180,+(lo - dLon).toFixed(2)), Math.min(180,+(lo + dLon).toFixed(2))]; };
const NUMF = new Intl.NumberFormat('pt-BR');
const SCOPE_NAME = { near: 'em até 220 km', state: 'no estado inteiro', country: 'no país inteiro', world: 'no mundo inteiro' };
function sources() {
  const job = () => ({ busy: false, lastT: -1e9, center: null, fails: 0, okAt: 0 });
  return { A: job(), W: job(), B: job(), L: job() };
}
export class Planes {
  constructor(scene, frame, terrain, camera) {
    this.frame = frame; this.terrain = terrain; this.camera = camera;
    this.map = new Map(); this.on = true; this.status = 'Aviões ao vivo: aguardando o início do voo';
    // A: ADS-B em volta do jogador; W: ADS-B no resto do estado/país/mundo (em grade); B: OpenSky (a caixa toda numa chamada);
    // L: OpenSky em volta do jogador quando o alcance é grande e o ADS-B não responde
    this.src = sources();
    this.focus = null;
    this.sel = null; this.list = []; this.near = []; this.uTime = { value: 0 };
    this.world = { rows: null, t: 0, now: 0, p: null }; this.hubT = new Map(); this.hubC = new Map(); // fotografia do mundo inteiro (OpenSky), para a busca e o alcance "Mundo"
    // alcance: 'near' (até 220 km de quem joga), 'state' (o estado inteiro), 'country' (o país inteiro) ou 'world'
    this.scope = 'near'; this.region = null; this.regionT = -Infinity; this.regionBusy = false; this.regionFail = 0; this.fN = 0; this.me = null;
    this.group = new THREE.Group(); this.group.name = 'planes'; scene.add(this.group);
    this.mat = planeMaterial(this.uTime);
    this.fams = {}; this.famList = []; // cada família só é montada quando aparece o primeiro avião dela (são 36)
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
  fam(k) {
    let F = this.fams[k]; if (F) return F;
    const M = (FAMS[k] || FAMS.narrow)(), g = M.g;
    const tail = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3), gear = new THREE.InstancedBufferAttribute(new Float32Array(CAP), 1);
    tail.setUsage(THREE.DynamicDrawUsage); gear.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iTail', tail); g.setAttribute('iGear', gear);
    const im = new THREE.InstancedMesh(g, this.mat, CAP); im.count = 0; im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.visible = false;
    this.group.add(im);
    F = this.fams[k] = { im, M, tail, gear, n: 0 }; this.famList.push(F);
    return F;
  }
  setScope(v) {
    this.scope = ['state','country','world'].includes(v) ? v : 'near';
    this.resetCoverage();
  }
  setFocus(point) {
    const prev = this.focus;
    this.focus = point;
    if (!prev && !point) return;
    if (this.scope !== 'state' && this.scope !== 'country') return;
    const target = point || this.me;
    if (target && this.region && inRegion(this.region,target.lat,target.lon)) return;
    this.resetCoverage();
  }
  resetCoverage() {
    // Cada consulta só pode escrever na geração em que foi iniciada.
    // A fotografia mundial continua em cache, mas precisa ser filtrada novamente.
    this.src = sources();
    this.regionBusy = false; this.regionFail = 0; this.regionT = -Infinity;
    this.region = null;
    this.purgeFar = this.scope === 'near';
    if (this.scope !== 'world') {
      for (const h of this.map.keys()) if (h !== this.sel && h !== this.pin) this.map.delete(h);
      this.list = []; this.hot = []; this.dirty = true;
    }
    if (this.on) this.status = 'Consultando voos…';
  }
  // tira da lista quem está fora do estado/país (menos o avião escolhido e o que o jogador acompanha)
  purge() { const R = this.region; if (!R) return; for (const [h, p] of this.map) if (h !== this.sel && h !== this.pin && !inRegion(R, p.lat, p.lon)) this.map.delete(h); this.dirty = true; }
  async loadRegion(lat,lon) {
    const src=this.src;
    this.regionBusy=true;
    try {
      const r=await regionOf(lat,lon,this.scope);
      if (this.src!==src) return;
      if (r && inRegion(r,lat,lon)) {
        this.region=r; this.regionFail=0;
        src.W.lastT=src.B.lastT=-Infinity;
        this.purge();
      } else this.regionFail++;
    } catch (e) { if (src===this.src) this.regionFail++; }
    finally {
      if (src===this.src) { this.regionBusy=false; this.regionT=performance.now(); }
    }
  }
  // está dentro do alcance escolhido? (para a busca mostrar primeiro o que é do estado/país/perto)
  inScope(p) {
    const sc = this.scope, lat = p.s ? p.s.lat : p.lat, lon = p.s ? p.s.lon : p.lon;
    if (sc === 'world') return true;
    if (sc === 'near') return !!this.me && kmTo(this.me.lat, this.me.lon, lat, lon) <= 220;
    return !!this.region && inRegion(this.region, lat, lon);
  }
  setOn(v) { this.on = v; if (!v) { this.group.visible = false; for (const d of this.pool) d.style.display = 'none'; this.status = 'Aviões ao vivo desligados'; } else { this.group.visible = true; for (const S of Object.values(this.src)) S.lastT = -1e9; } }
  // Onde o último dado diz que o avião está agora: segue pelo rumo e pela velocidade e, se está virando, faz uma curva
  // que vai se desfazendo (no máximo 60° até o próximo dado) — nunca um círculo sem fim. (A versão anterior seguia a
  // curva adivinhada por até 40 s sem parar; com o ruído dos rumos e duas fontes misturadas, isso fazia o avião andar
  // em círculos, dar meia-volta e voltar.)
  target(p, now = Date.now()) {
    let dt = clamp((now - p.t0) / 1000, 0, 900), gs = p.gs || 0;
    let n = 0, e = 0, trk = p.trk || 0, rt = 0;
    // pouso previsto: na aproximação final os receptores costumam perder o avião antes do chão. Em vez de seguir
    // deslizando na velocidade de aproximação (antes ele "pousava" a 250 km/h e atravessava o aeroporto), toca o chão
    // quando a descida chega na altura do terreno e freia na pista (≈2 m/s², até parar)
    const hL = p.alt != null && p.landAlt != null ? p.alt - p.landAlt : null; let landT = 0;
    if (!p.ground && hL != null && hL < 450 && p.vr < -0.8 && gs > 25 && gs < 110) {
      const tl = Math.max(0, hL / -p.vr) + 5; // +5 s: o arredondamento antes do toque
      landT = tl;
      if (dt > tl) {
        const tr = dt - tl, B = 2, stop = gs / B, roll = tr < stop ? gs * tr - 0.5 * B * tr * tr : gs * gs / (2 * B);
        const d = gs * tl + roll, a = trk * DEG;
        return { lat: p.lat + Math.cos(a) * d / 111320, lon: p.lon + Math.sin(a) * d / (111320 * Math.cos(p.lat * DEG)), alt: null, trk, gs: Math.max(0, gs - B * tr), vr: 0, ground: true, rt: 0, landed: true };
      }
    }
    const rate = !p.ground && gs > 1 && p.rate != null && Math.abs(p.rate) > 0.1 && Math.abs(p.rate) < 5 ? p.rate : 0;
    if (rate) {
      const TAU = 10, turn = (t) => clamp(rate * TAU * (1 - Math.exp(-t / TAU)), -60, 60);
      const tEnd = Math.min(dt, TAU * 4), N = Math.min(12, Math.max(1, Math.ceil(tEnd / 4))), h = tEnd / N;
      for (let i = 0; i < N; i++) { const a = (trk + turn((i + 0.5) * h)) * DEG; n += Math.cos(a) * gs * h; e += Math.sin(a) * gs * h; }
      trk += turn(tEnd); if (Math.abs(turn(tEnd)) < 60) rt = rate * Math.exp(-dt / TAU);
      const rest = dt - tEnd; if (rest > 0) { n += Math.cos(trk * DEG) * gs * rest; e += Math.sin(trk * DEG) * gs * rest; }
    } else { const d = gs * dt; n = Math.cos(trk * DEG) * d; e = Math.sin(trk * DEG) * d; }
    const lat = p.lat + n / 111320, lon = p.lon + e / (111320 * Math.cos(p.lat * DEG));
    let alt = p.alt; if (alt != null) alt = landT ? Math.max(alt + p.vr * dt, p.landAlt) : Math.max(alt + p.vr * Math.min(dt, 30), -50);
    return { lat, lon, alt, trk: ((trk % 360) + 360) % 360, gs, vr: p.vr, ground: p.ground, rt };
  }
  // O que aparece na tela: um "piloto" que persegue a posição prevista acima. Nunca dá ré, não faz zigue-zague e não
  // pula: muda a velocidade (de 55% a 160% da real) para alcançar ou esperar o ponto previsto, e corrige o desvio
  // lateral apontando o nariz aos poucos para a rota, com curva limitada como a de um avião de verdade. Quando chega um
  // dado novo, o ponto previsto muda e o avião simplesmente vai até lá; só teletransporta se o erro passar de vários km.
  display(p, now = this.clock()) {
    const T = this.target(p, now); let D = p.D;
    const snap = () => (p.D = { lat: T.lat, lon: T.lon, alt: T.alt, trk: T.trk, gs: T.gs, vr: T.vr, ground: T.ground, v: T.gs, rate: 0, at: now });
    if (!D) return snap();
    const dt = (now - D.at) / 1000;
    if (dt <= 0) return D;
    if (dt > 3) return snap(); // a página ficou parada (aba em segundo plano): não dá para "voar" o intervalo
    D.at = now; D.gs = T.gs; D.ground = T.ground;
    const cosL = Math.cos(T.lat * DEG), en = (T.lat - D.lat) * 111320, ee = (T.lon - D.lon) * 111320 * cosL;
    // erro de vários km (o avião fez uma curva enquanto os receptores estavam sem sinal): corrige de uma vez e conta,
    // para quem voa junto ser avisado
    if (Math.hypot(en, ee) > Math.max(4000, T.gs * 25)) { p.fix = (p.fix || 0) + 1; return snap(); }
    if (!T.ground) { D.air = true; D.ground0 = 0; } else if (D.air) { D.air = false; if (D.v > 12) D.ground0 = now; } // acabou de tocar o chão: começa a rolagem
    if (T.ground && D.ground0) { // rolagem na pista: segue reto no rumo e só freia (nunca acelera nem dá ré)
      const h = D.trk * DEG, along = en * Math.cos(h) + ee * Math.sin(h), ce = -en * Math.sin(h) + ee * Math.cos(h);
      const want = clamp(T.gs + along / 4, 0, D.v); // à frente do dado: freia mais; atrás: mantém
      D.v = Math.max(want, D.v - 4.5 * dt); D.rate = 0;
      const dh = ((T.trk - D.trk + 540) % 360) - 180; D.trk = (D.trk + clamp(dh, -3 * dt, 3 * dt) + 360) % 360;
      const lat = clamp(ce * (1 - Math.exp(-dt / 2)), -2 * dt, 2 * dt), a = D.trk * DEG; // corrige o lado devagar (≤2 m/s)
      D.lat += (Math.cos(a) * D.v * dt - Math.sin(a) * lat) / 111320; D.lon += (Math.sin(a) * D.v * dt + Math.cos(a) * lat) / (111320 * cosL);
      if (Math.hypot(en, ee) > 600 || D.v < 7 || (T.gs < 15 && D.v <= T.gs + 1 && Math.abs(along) < 40)) D.ground0 = 0; // já freou: taxiando
    } else if (T.ground) { // taxiando: anda como um veículo até o ponto (vira para ele e segue em frente, sem ré nem
      // deslizar de lado; se o dado novo ficou para trás, para e espera em vez de voltar de ré a 100 km/h)
      const dist = Math.hypot(en, ee), wantH = dist > 25 ? Math.atan2(ee, en) / DEG : T.trk;
      const dh = ((wantH - D.trk + 540) % 360) - 180;
      D.trk = (D.trk + clamp(dh, -20 * dt, 20 * dt) + 360) % 360;
      const al = Math.cos((((wantH - D.trk + 540) % 360) - 180) * DEG);
      const v = dist > 2 ? clamp(Math.max(T.gs, dist / 3), 0, Math.max(15, T.gs * 1.5)) * Math.max(0, al) : 0;
      D.v += (v - D.v) * Math.min(1, dt * 1.5); D.rate = 0; D.ground0 = 0;
      const a = D.trk * DEG; D.lat += Math.cos(a) * D.v * dt / 111320; D.lon += Math.sin(a) * D.v * dt / (111320 * cosL);
    } else if (T.gs < 8) { // pairando (helicóptero): vai direto ao ponto, sem pressa
      const k = 1 - Math.exp(-dt / 1.2), dh = ((T.trk - D.trk + 540) % 360) - 180;
      D.lat += (T.lat - D.lat) * k; D.lon += (T.lon - D.lon) * k;
      D.trk = (D.trk + clamp(dh, -25 * dt, 25 * dt) + 360) % 360; D.v = T.gs; D.rate = 0;
    } else {
      const h = T.trk * DEG, along = en * Math.cos(h) + ee * Math.sin(h), cross = -en * Math.sin(h) + ee * Math.cos(h);
      // erro pequeno (ruído dos dados): corrige devagar, sem balançar; erro grande (curva, dado atrasado): corrige rápido
      const g = smooth(150, 800, Math.hypot(en, ee));
      const v = clamp(T.gs + along / (8 - 4 * g), T.gs * 0.55, T.gs * 1.6); // atrás acelera, na frente segura (sempre para a frente)
      // desvio lateral pequeno: o avião escorrega de leve para o lado (até ~5°, como um avião de verdade corrigindo vento
      // de través) em vez de apontar o nariz para a rota e depois voltar, que na tela vira um zigue-zague
      const ck = 0.09 * v + 0.3, drift = clamp(cross / 6, -ck, ck);
      const cx = Math.sign(cross) * Math.max(0, Math.abs(cross) - 700); // só desvio grande (curva perdida) vira o nariz
      const lim = 25 + 10 * g, want = T.trk + clamp(Math.atan2(cx, Math.max(T.gs * (12 - 7 * g), 120)) / DEG, -lim, lim); // volta para a rota
      // curva de até ~45° de inclinação (e sempre um pouco mais rápida que a do ponto previsto, para conseguir alcançá-lo)
      const maxRate = Math.max(clamp(9.81 / T.gs / DEG, 3, 15), Math.abs(T.rt) + 2.5 + 2 * g);
      const dh = ((want - D.trk + 540) % 360) - 180;
      let rr = clamp(T.rt + dh / (6 - 4.8 * g), -maxRate, maxRate); // diferença pequena: acerta o rumo com calma; grande: rápido
      // sem desvirar: numa curva longa a previsão às vezes vira um pouco além do avião; quando o dado novo chega, em vez
      // de voltar alguns graus (o avião de verdade não fez isso), segura o rumo até a curva real alcançar
      if (Math.abs(D.rate) > 0.5) { D.dir = Math.sign(D.rate); D.dirT = now; }
      const dir = Math.abs(p.rate || 0) > 0.3 ? Math.sign(p.rate) : D.dir && now - D.dirT < 20000 ? D.dir : 0;
      if (dir && Math.sign(rr) === -dir && Math.abs(dh) < 20) rr = 0;
      D.rate += (rr - D.rate) * Math.min(1, dt * (2 + 2 * g));
      // baixo (aproximação): a velocidade muda no máximo 3 m/s² (antes pulava de 74 para 48 m/s num quadro com o dado novo)
      const low = p.landAlt != null && D.alt != null && D.alt - p.landAlt < 400;
      D.trk = (((D.trk + D.rate * dt) % 360) + 360) % 360; D.v = low && D.v ? D.v + clamp(v - D.v, -3 * dt, 3 * dt) : v;
      const a = D.trk * DEG, sh = Math.sin(h), chh = Math.cos(h);
      D.lat += (Math.cos(a) * D.v - sh * drift) * dt / 111320; D.lon += (Math.sin(a) * D.v + chh * drift) * dt / (111320 * cosL);
    }
    if (T.alt == null) { D.alt = null; D.vr = 0; }
    else if (D.alt == null) { D.alt = T.alt; D.vr = T.vr; }
    else { const lim = Math.max(12, Math.abs(T.vr) * 1.5), vrT = T.vr + clamp((T.alt - D.alt) / 5, -lim, lim); D.vr += (vrT - D.vr) * Math.min(1, dt / 1.5); D.alt += D.vr * dt; } // razão de subida sem degraus a cada dado
    return D;
  }
  // mesmo relógio para o quadro inteiro (a formação e o desenho do avião usam a mesma posição)
  clock() { return this._now || (this._now = Date.now()); }
  state(p, now) { return p.D || this.target(p, now); }
  get(hex) { return this.map.get(hex) || null; }
  adopt(p) { if (!p) return null; const o = this.map.get(p.hex); if (o) return o; p.trk = p.trk ?? 0; p.gs = p.gs ?? 0; p.seenT = Date.now(); this.map.set(p.hex, p); this.dirty = true; return p; }
  merge(list, now, src = 'A') {
    const cnow = Date.now(), key = 'seen' + src, R = this.scope === 'state' || this.scope === 'country' ? this.region : null;
    this.dirty = true;
    for (const a of list) {
      const p = parse(a, now); if (!p || !p.hex) continue;
      const o = this.map.get(p.hex);
      if (R && !inRegion(R, p.lat, p.lon)) { if (o && p.hex !== this.sel && p.hex !== this.pin) this.map.delete(p.hex); continue; } // fora do estado/país
      if (!o) {
        if (p.altG != null && p.altB != null) p.gOff = p.altG - p.altB;
        p.trk = p.trk ?? 0; p.gs = p.gs ?? 0; if (p.rate != null) p.rateT = p.t0; p.hist = [{ t: p.t0, trk: p.trk }];
        p.seenT = cnow; p[key] = cnow; this.map.set(p.hex, p); continue;
      }
      o.seenT = cnow; o[key] = cnow; o.miss = 0;
      if (p.t0 <= o.t0 + 300) continue; // o mesmo dado (ou mais velho) que a outra fonte já trouxe
      if (p.altG != null && p.altB != null) o.gOff = p.altG - p.altB;
      const alt = p.ground ? null : p.altG ?? (p.altB != null ? p.altB + (o.gOff ?? 0) : null);
      const keepType = !p.type && o.type; // a OpenSky não sabe o modelo: fica o que já se sabia
      Object.assign(o, { lat: p.lat, lon: p.lon, alt, ground: p.ground, vr: p.vr, t0: p.t0, cs: p.cs || o.cs, reg: p.reg || o.reg });
      if (p.gs != null) o.gs = p.gs;
      if (p.trk != null) o.trk = p.trk;
      // curva: a que o avião informa (track_rate) ou a estimada pelos rumos, comparando com um dado de pelo menos 6 s
      // antes (com intervalo curto, o ruído do rumo vira curva falsa) e contando como reto o que mudou menos de 6° (ou 0,5°/s)
      const H = o.hist || (o.hist = []);
      if (p.rate != null) { o.rate = p.rate; o.rateT = p.t0; }
      else if (!(o.rateT && p.t0 - o.rateT < 20000)) {
        let ref = null; for (let i = H.length - 1; i >= 0; i--) if (H[i].t <= p.t0 - 6000) { ref = H[i]; break; }
        if (ref && p.trk != null && p.t0 - ref.t < 45000) { const d = ((p.trk - ref.trk + 540) % 360) - 180; const r = d / ((p.t0 - ref.t) / 1000); o.rate = Math.abs(d) < 6 || Math.abs(r) < 0.5 ? 0 : clamp(r, -4, 4); } else o.rate = null;
      }
      if (p.trk != null) { H.push({ t: p.t0, trk: p.trk }); if (H.length > 6) H.shift(); }
      if (!keepType) Object.assign(o, { type: p.type, ti: p.ti, fam: p.fam, tail: p.tail, desc: p.desc });
    }
  }
  // Quem sai da lista: o avião que a fonte respondeu duas vezes sem ele (e que ninguém vê há mais de 1 min), para a área que ela cobre (pousou e desligou,
  // saiu do alcance) — a não ser que a outra fonte o tenha visto há pouco. Falha do repassador não apaga ninguém. Quem
  // ninguém cobre mais some depois de 3 min (5 min no país e no mundo, que são atualizados aos poucos). O avião
  // escolhido e o que o jogador acompanha em formação ficam até 15 min seguindo reto sem dado novo.
  sweep(area, start, src) {
    const key = 'seen' + src, other = src === 'A' ? 'seenB' : 'seenA', cnow = Date.now();
    for (const [h, p] of this.map) {
      if (h === this.sel || h === this.pin || (p[key] || 0) >= start) continue;
      if (area.c) { if (kmTo(area.c[0], area.c[1], p.lat, p.lon) > area.c[2]) continue; }
      else if (area.b) { const [s, n, w, e] = area.b; if (p.lat < s || p.lat > n || p.lon < w || p.lon > e) continue; }
      if (cnow - (p[other] || 0) < 45000) continue;
      if ((p.miss = (p.miss || 0) + 1) >= 2 && cnow - (p.seenT || 0) > 60000) { this.map.delete(h); this.dirty = true; }
    }
  }
  expire(now) {
    const lim = this.scope === 'world' ? 420000 : this.scope === 'country' ? 300000 : 180000;
    for (const [h, p] of this.map) { const keep = h === this.sel || h === this.pin; if (now - (p.seenT || 0) > (keep ? 900000 : lim)) { this.map.delete(h); this.dirty = true; } }
  }
  // ADS-B perto do jogador ou do ponto de interesse ao consultar o mapa.
  async refreshA(lat, lon) {
    const S = this.src.A; S.busy = true; const start = Date.now();
    const la = Math.round(lat * 2) / 2, lo = Math.round(lon * 2) / 2; // posição arredondada (meio grau) no pedido
    try {
      const radius = this.scope === 'world' && this.focus ? 237 : 120;
      const d = await ads('point', la, lo, radius);
      if (S !== this.src.A) return;
      rememberTypes(d.ac); this.merge(d.ac, d.now, 'A'); this.sweep({ c: [la, lo, radius * 1.852 * 0.92] }, start, 'A');
      Object.assign(S, { center: { lat: la, lon: lo }, via: d.via, fails: 0, okAt: performance.now(), n: d.ac.length });
    } catch (e) { S.fails++; S.err = String(e && e.message || e); } finally { S.busy = false; S.lastT = performance.now(); }
  }
  // A consulta mundial de reserva divide os três pedidos entre a área
  // em foco e outras regiões. A busca por modelo conserva a lista de hubs.
  async refreshW(R, lat, lon) {
    const S = this.src.W, sc = this.scope; S.busy = true;
    let pts;
    if (sc === 'state') pts = coverPoints(R);
    else if (sc === 'country') {
      if (S.gridKey !== R.name) { S.grid = gridPoints(R); S.gridKey = R.name; S.rr = 0; }
      const sorted=S.grid.slice().sort((a,b)=>kmTo(lat,lon,...a)-kmTo(lat,lon,...b));
      pts=Array.from({length:Math.min(4,sorted.length)},(_,i)=>sorted[(S.rr+i)%sorted.length]);
      S.rr=(S.rr+pts.length)%sorted.length;
    } else {
      S.center={lat,lon};
      const i=S.rr||0;
      pts=[];
      if (this.focus) {
        // O centro já é consultado por refreshA. Completar o entorno
        // em seis setores, inclusive no interior e longe dos aeroportos.
        for (const sign of [-1,1]) {
          const a=i*Math.PI/3;
          const p=offsetLL(lat,lon,sign*670000*Math.cos(a),sign*670000*Math.sin(a));
          pts.push([+p.lat.toFixed(2),+p.lon.toFixed(2),237]);
        }
      } else pts.push([+lat.toFixed(2),+lon.toFixed(2),237]);
      let j=S.hub||0;
      while(pts.length<3) pts.push(HUBS[SPREAD[j++%SPREAD.length]]);
      S.hub=j; S.rr=(i+1)%3;
    }
    const q = pts.slice(); let ok = 0, n = 0, via = null, err = null;
    const worker = async () => {
      while (q.length && S === this.src.W) {
        const area = q.shift(), [la, lo, rnm] = area, start = Date.now();
        try {
          const d = await ads('point', la, lo, rnm);
          if (sc === 'world' && HUBS.includes(area)) this.hubT.set(area,Date.now());
          if (this.src.W !== S) break; // mudou de região ou alcance
          rememberTypes(d.ac); this.merge(d.ac, d.now, 'A'); this.sweep({ c: [+la, +lo, rnm * 1.852 * 0.92] }, start, 'A');
          ok++; n += d.ac.length; via = d.via;
        } catch (e) { err = e; }
      }
    };
    try {
      await Promise.all([worker(), worker()]);
      if (ok) Object.assign(S, { via, fails: 0, okAt: performance.now(), n, key: R ? R.name : sc, parts: ok + '/' + pts.length });
      else { S.fails++; S.err = String(err && err.message || err); }
    } finally { S.busy = false; S.lastT = performance.now(); }
  }
  // OpenSky: a caixa toda numa chamada (perto, estado, país) ou o mundo inteiro
  async refreshB(bb, key, lat, lon, S = this.src.B) {
    S.busy = true; const start = Date.now();
    try {
      let d;
      if (bb) d = await osky(bb);
      else { const rows = await this.worldRows(45000); if (S.mergedT === this.world.t) return; S.mergedT = this.world.t; d = { ac: rows, now: this.world.now }; }
      if (S !== this.src.B && S !== this.src.L) return;
      if (!bb && !d.ac.length) throw new Error('OpenSky sem posições mundiais');
      this.merge(d.ac, Math.abs(d.now - Date.now()) < 120000 ? d.now : Date.now(), 'B'); this.sweep(bb ? { b: bb } : {}, start, 'B');
      Object.assign(S, { center: { lat, lon }, key, via: 'OpenSky', fails: 0, okAt: performance.now(), n: d.ac.length });
    } catch (e) { S.fails++; S.err = String(e && e.message || e); } finally { S.busy = false; S.lastT = performance.now(); }
  }
  // fotografia do mundo inteiro (uma chamada à OpenSky, ~10 mil aviões); reaproveitada por até maxAge ms
  async worldRows(maxAge = 90000) {
    const W = this.world;
    if (W.rows?.length && Date.now() - W.t < maxAge) return W.rows;
    if (!W.p) W.p = loadTypeDB().then(() => osky(null)).then((d) => { W.rows = d.ac; W.now = d.now; W.t = Date.now(); return d.ac; }).finally(() => { W.p = null; });
    return W.p;
  }
  // deixa a busca pronta (baixa a tabela de modelos e a fotografia do mundo, se estiver velha)
  warm() { if (!this.on) return; loadTypeDB(); this.worldRows(180000).catch(() => {}); }
  // Busca rápida: na hora, o que já está carregado; ao mesmo tempo, a fotografia do mundo inteiro (OpenSky + tabela de
  // modelos) e o adsb.fi/adsb.lol pelo repassador. Cada resposta que chega já aparece (onUpdate); no máximo 14 s.
  // q: voo (GLO1404 ou só GLO), matrícula, hex, modelo (A388) ou companhia; codes: lista de modelos (botões rápidos)
  async find(q, codes, onUpdate) {
    q = (q || '').trim().toUpperCase();
    const out = new Map(), Qc = q.replace(/[\s-]+/g, '');
    const heli = !!codes && codes.some((c) => /^heli/.test((TYPES[c] || {}).fam || ''));
    const set = codes ? new Set(codes) : TYPES[Qc] ? new Set([Qc]) : null;
    const text = (cs, reg, hex, t, name) => `${cs} ${reg} ${(hex || '').toUpperCase()} ${t} ${name} ${airlineOf(cs)}`.toUpperCase();
    const okPlane = (p) => codes ? set.has(p.type) || (heli && /^heli/.test(p.fam)) : !!q && (text(p.cs, p.reg, p.hex, p.type, p.desc).includes(q) || (Qc.length >= 3 && (p.cs + (p.reg || '').replace(/-/g, '') + p.type).includes(Qc)));
    const okRow = (a) => {
      const t = a.t || typeOf(a.hex), cs = (a.flight || '').trim();
      if (codes) return set.has(t) || (heli && a.category === 'A7');
      return text(cs, a.r || '', a.hex, t, (TYPES[t] || {}).name || '').includes(q) || (Qc.length >= 3 && (cs + (a.r || '').replace(/-/g, '') + t).includes(Qc));
    };
    const add = (p) => { if (p && p.hex && !out.has(p.hex)) out.set(p.hex, this.map.get(p.hex) || p); };
    let stop = false, emit = () => !stop && onUpdate?.([...out.values()], ''); // depois do fim, resposta atrasada não mexe mais na tela
    if (!codes && q.length < 2) return [];
    for (const p of this.map.values()) if (okPlane(p)) add(p);
    emit();
    // sem a fotografia do mundo (a OpenSky costuma não deixar o navegador ler), procura em volta dos maiores aeroportos,
    // 3 de cada vez (modelos grandes: primeiro os internacionais; o resto: primeiro os mais perto) e para com 40 achados
    let hubsDone = 0, hubsN = 0, okN = 0, errN = 0, hubErr = 0; const again = new Set();
    const scanHubs = async () => {
      const me = this.me || { lat: 0, lon: 0 }, big = set && [...set].some((c) => BIG.has((TYPES[c] || {}).fam));
      const near = HUBS.slice().sort((a, b) => kmTo(me.lat, me.lon, a[0], a[1]) - kmTo(me.lat, me.lon, b[0], b[1]));
      // texto (voo, companhia): intercala os mais perto com os internacionais (GLO acha perto; BAW e UAE, em Londres e Dubai)
      const home = HOME[(/^[A-Z]{3}/.exec(Qc) || [''])[0]] || [];
      const order = big ? INTL.map((i) => HUBS[i]) : [...home, near[0], HUBS[INTL[0]], HUBS[INTL[1]], near[1], HUBS[INTL[2]], HUBS[INTL[3]], near[2], ...INTL.slice(4).map((i) => HUBS[i]), ...near.slice(3, 5)];
      // os aeroportos que o alcance Mundo carregou há menos de 3 min já estão na memória (e já entraram na busca acima)
      const q = [...new Set(order)].filter((h) => !(Date.now() - (this.hubT.get(h) || 0) < 180000)).slice(0, 12); hubsN = q.length;
      const fresh = (h) => Date.now() - (this.hubC.get(h)?.t || 0) < 120000; q.sort((a, b) => fresh(b) - fresh(a)); // os guardados primeiro
      const worker = async () => {
        while (q.length && !stop && out.size < 40) {
          const h = q.shift(), [la, lo] = h, c = this.hubC.get(h);
          try {
            // a resposta de cada aeroporto fica guardada 2 min: a busca seguinte (BAW, depois VIR) sai na hora
            const d = c && Date.now() - c.t < 120000 ? c.d : await ads('point', la, lo, 150);
            if (d !== c?.d) { this.hubC.set(h, { t: Date.now(), d }); rememberTypes(d.ac); }
            okN++; for (const a of d.ac) if (okRow(a)) add(parse(a, d.now));
          } catch (e) { errN++; hubErr++; if (!again.has(h)) { again.add(h); q.push(h); hubsN++; } } // falhou: tenta de novo uma vez, no fim da fila
          hubsDone++; emit();
        }
      };
      await Promise.all([worker(), worker(), worker()]);
    };
    // a fotografia do mundo e, se ela falhar ou demorar mais de 4 s, a varredura dos aeroportos (uma vez só)
    let scan = null; const hubs = () => scan || (scan = codes || !/^[0-9A-F]{6}$/.test(Qc) ? scanHubs() : Promise.resolve());
    let gotWorld = false;
    const world = this.worldRows(180000).then((rows) => { gotWorld = true; okN++; const now = this.world.now; for (const a of rows) if (okRow(a)) add(parse(a, now)); }, () => hubs());
    const jobs = [world, new Promise((r) => setTimeout(r, 4000)).then(() => (gotWorld ? null : hubs()))];
    const remote = (kind, v) => jobs.push(ads(kind, v).then((d) => { okN++; rememberTypes(d.ac); for (const a of d.ac) if (!codes || okRow(a)) add(parse(a, d.now)); }, (e) => { errN++; throw e; }));
    if (!codes) {
      if (/^[A-Z0-9]{3,8}$/.test(Qc)) remote('callsign', Qc);
      if (/^[A-Z0-9]{2,6}-?[A-Z0-9]{1,5}$/.test(q) && /\d|-/.test(q)) remote('reg', q);
      if (/^[0-9A-F]{6}$/.test(Qc)) remote('hex', Qc.toLowerCase());
    }
    if (set) for (const c of [...set].slice(0, 2)) remote('type', c);
    emit = () => !stop && onUpdate?.([...out.values()], hubsN ? `procurando em volta dos maiores aeroportos (${hubsDone} de ${hubsN})` : '');
    for (const j of jobs) j.then(emit, () => {});
    await Promise.race([Promise.allSettled(jobs), new Promise((r) => setTimeout(r, 40000))]);
    stop = true; this.lastFind = { ok: okN, err: errN, hubs: hubsDone, hubErr };
    return [...out.values()];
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
  update(dt, C, camLat, camLon, camAlt, night, active, light, browsing = false) {
    this.time += dt; this.uTime.value = this.time;
    const now = this.clock(); this._now = 0;
    if (!this.on) return;
    const pnow = performance.now();
    if (this.time - (this.gcT || 0) > 2) { this.gcT = this.time; this.expire(now); }
    if (active && !this.dbAsked) { this.dbAsked = true; loadTypeDB(); }
    this.me = { lat: camLat, lon: camLon };
    const sc = this.scope, needR = sc === 'state' || sc === 'country', wide = sc === 'country' || sc === 'world';
    const altOK = browsing || camAlt < 80000 || wide;
    const {lat,lon} = (needR || (sc==='world' && browsing)) && this.focus ? this.focus : this.me;
    if (needR && this.region && !inRegion(this.region,lat,lon)) this.resetCoverage();
    const R = needR ? this.region : null;
    if (needR && !R && active && altOK && !this.regionBusy &&
        pnow-this.regionT > (this.regionFail ? 20000 : 0)) this.loadRegion(lat,lon);
    const { A, W, B, L } = this.src;
    if (active && altOK && (!needR || R || this.regionFail)) {
      const movedKm = (S) => (S.center ? kmTo(lat, lon, S.center.lat, S.center.lon) : 1e9);
      // depois de uma falha tenta de novo logo (o repassador falha à toa e acerta na seguinte); espera no máximo 60 s
      const due = (S, every) => !S.busy && pnow - S.lastT > (S.fails ? Math.min(every * (1 + (S.fails - 1) * 0.5), 60000) : every);
      // 1) ADS-B em volta do jogador (a cada 15–20 s, ou já se ele foi para longe)
      if ((browsing || camAlt < 80000) && !A.busy && (due(A, sc === 'near' ? 15000 : 20000) || (movedKm(A) > 45 && pnow - A.lastT > 4000))) this.refreshA(lat, lon);
      // 2) Cobertura regional ou aeroportos enquanto não há posições mundiais.
      if (R && (sc === 'state' || sc === 'country') && (due(W, sc === 'state' ? 40000 : 30000) || (W.key !== R.name && !W.busy && pnow - W.lastT > 4000))) this.refreshW(R, lat, lon);
      if (sc === 'world' && (B.fails || OS.bad > pnow || (!B.okAt && !this.world.rows?.length))
          && (due(W, 30000) || (browsing && !W.busy && movedKm(W)>420 && pnow-W.lastT>12000))) this.refreshW(null, lat, lon);
      // 3) OpenSky: intervalo conforme o custo da caixa (para a cota diária durar): perto 24 s, estado 30–72 s, país e mundo ~90 s
      const nearby = sc === 'near' || (needR && !R);
      const bb = nearby ? nearBox(lat, lon) : sc === 'world' ? null : R.bbox, key = nearby ? 'near' : sc === 'world' ? 'world' : R.name;
      const every = sc === 'near' ? 24000 : sc === 'world' ? 90000 : Math.max(30000, oskyCost(bb) * 24000);
      if (due(B, every) || (!B.busy && pnow - B.lastT > 4000 && (B.key !== key || (sc === 'near' && movedKm(B) > 45)))) this.refreshB(bb, key, lat, lon);
      // 4) alcance grande e o ADS-B perto não responde: a caixa pequena da OpenSky em volta do jogador, a cada 45 s
      else if (sc !== 'near' && (browsing || camAlt < 80000) && A.fails >= 2 && (due(L, 45000) || (!L.busy && movedKm(L) > 45 && pnow - L.lastT > 4000))) this.refreshB(nearBox(lat, lon), 'near', lat, lon, L);
    }
    let okAt = 0, fails = 0; const vias = new Set();
    for (const S of [A, W, B, L]) { if (S.okAt > okAt) okAt = S.okAt; if (S.okAt && pnow - S.okAt < 120000) vias.add(S.via); else if (S.fails) fails++; }
    const n = this.map.size, age = okAt ? Math.round((pnow - okAt) / 1000) : null;
    this.partial = sc !== 'near' && !(B.okAt && !B.fails && pnow - B.okAt < 180000);
    const where = sc === 'world' && this.partial ? 'com cobertura parcial da região e de aeroportos'
      : R ? `${SCOPE_NAME[sc]} (${R.name})` : SCOPE_NAME[sc];
    const regWord = sc === 'country' ? 'do país' : 'do estado';
    this.status = !active ? 'Aviões ao vivo: comece a jogar para ver os voos perto de você'
      : !altOK ? 'Aviões ao vivo: alto demais (os aviões aparecem abaixo de 80 km; no alcance País ou Mundo o mapa continua atualizando)'
      : needR && !R ? (this.regionFail ? `Sem limite ${regWord} · consultando só a área próxima` : `Procurando o contorno ${regWord}…`)
      : sc === 'world' && !B.okAt && B.fails && !n ? 'Cobertura parcial · buscando voos na região'
      : okAt ? `${NUMF.format(n)} aviões ${where} · atualizado há ${age} s · dados: ${[...vias].join(' + ') || '—'}`
      : fails >= 2 ? `Não foi possível baixar os voos agora (o repassador público do adsb.fi/adsb.lol não respondeu${OS.why ? ' e ' + OS.why : ''}) · tentando de novo…` : sc === 'world' ? 'Baixando os voos do mundo inteiro…' : 'Baixando os voos…';
    this.fN++;
    if (this.purgeFar) { this.purgeFar = false; for (const [h, p] of this.map) if (h !== this.sel && h !== this.pin && kmTo(camLat, camLon, p.lat, p.lon) > 240) this.map.delete(h); this.dirty = true; } // voltou para "perto de mim"
    // A lista toda (para o mapa e a aba Voos) é refeita e ordenada pela distância de vez em quando (com milhares de
    // aviões, no máximo uma vez por segundo); nessa hora separa os "quentes" (até 300 km, o escolhido e o acompanhado),
    // que são atualizados a cada quadro. Os de longe (no país ou no mundo podem ser milhares) vão em rodízio, ~1/40 da
    // lista por quadro, sem percorrer a lista inteira todo quadro.
    let list = this.list, hot = this.hot || (this.hot = []);
    const N = this.map.size, since = this.time - (this.sortT || 0);
    if ((this.dirty && since > (N > 2000 ? 1 : N > 300 ? 0.5 : 0)) || since > (N > 2000 ? 1.5 : 0.5)) {
      this.dirty = false; this.sortT = this.time; list = this.list = [...this.map.values()]; hot = this.hot = [];
      for (const p of list) {
        // O mapa precisa de todas as posições já na primeira atualização.
        p.s ||= this.state(p, now);
        p.km = kmTo(camLat, camLon, p.lat, p.lon); if (p.km < 300 || p.hex === this.sel || p.hex === this.pin) hot.push(p); }
      list.sort((a, b) => a.km - b.km);
    }
    const upd = (p) => {
      const s = this.display(p, now); p.s = s;
      const aoff = altOffset(s.lat, s.lon);
      let y = s.alt != null ? s.alt + aoff : null;
      const L = this.frame.toLocal(s.lat, s.lon), lx = L.x - C.x, lz = L.z - C.z, dh = Math.hypot(lx, lz);
      p.dh = dh; p.lx = L.x; p.lz = L.z;
      // perto: confere o chão (avião no chão fica sobre ele; voando baixo não atravessa o morro)
      if (dh < 25000 && (p.gT == null || this.time - p.gT > 0.7)) { p.gT = this.time; const g = this.terrain.heightAt(L.x, L.z); p.gh = g.ok ? g.h : null; }
      if (dh >= 25000) p.gh = null;
      let gY = null; // altura do avião com as rodas no chão (o modelo da família só é montado quando o avião está perto)
      if (p.gh != null) { const M = this.fam(p.fam).M; gY = p.gh + M.ground * (p.ti.H / M.ref.H); }
      if (p.gh != null) { p.landAlt = p.gh - aoff; p.landAt = now; } else if (p.landAt && now - p.landAt > 120000) p.landAlt = null;
      if (s.ground || y == null) y = gY;
      else if (gY != null) y = Math.max(y, gY);
      // arredondamento (flare): nos últimos ~12 m a descida vai diminuindo até tocar a pista a menos de 1 m/s, em vez de
      // bater no chão na razão de descida da aproximação (ou cair de uma vez quando o dado passa a dizer "no chão")
      const yPrev = p.yS;
      if (y != null && gY != null && yPrev != null && Math.abs(yPrev - y) < 400 && dt > 0) {
        const h = yPrev - gY, diff = y - yPrev;
        if (diff < 0 && h < 30) y = yPrev + Math.max(diff, -(0.5 + Math.max(h, 0) * 0.3) * dt);
      }
      p.vyS = yPrev != null && y != null && dt > 0 ? (p.vyS || 0) + (clamp((y - yPrev) / dt, -40, 40) - (p.vyS || 0)) * Math.min(1, dt * 3) : 0;
      p.yS = y; p.agl = y != null && gY != null ? y - gY : null;
      if (p.agl != null && p.agl < 0.3 && p.wasAir && dt > 0) { p.touchT = this.time; p.wasAir = false; } // toque na pista
      else if (p.agl != null && p.agl > 8) p.wasAir = true;
      p.y = y; p.gearDown = s.ground || (y != null && (p.gh != null ? y - p.gh < 900 : s.alt < 700) && s.vr <= 1);
      p.d = y == null ? 1e12 : Math.hypot(dh, y - camAlt);
    };
    for (const p of hot) upd(p);
    const nl = list.length;
    if (nl > hot.length) {
      const budget = Math.min(nl, Math.max(120, Math.ceil(nl / 40))); let c = (this.cur || 0) % nl;
      for (let k = 0; k < budget; k++) { const p = list[c]; c = c + 1 === nl ? 0 : c + 1; if (!(p.km < 300 || p.hex === this.sel || p.hex === this.pin)) upd(p); }
      this.cur = c;
    }
    const near = this.near; near.length = 0;
    for (const p of hot) if (p.d < 232000) near.push(p);
    near.sort((a, b) => a.d - b.d);
    // instâncias
    for (const F of this.famList) F.n = 0;
    const P = this.pts.attributes.position.array, Cc = this.pts.attributes.color.array; let np = 0, nt = 0;
    const day = 1 - night, blink = (this.time % 1.1) < 0.07, beacon = (this.time % 1.3) < 0.12;
    const pushPt = (v, r, g, b) => { if (np >= this.NP) return; P[np * 3] = v.x; P[np * 3 + 1] = v.y; P[np * 3 + 2] = v.z; Cc[np * 3] = r; Cc[np * 3 + 1] = g; Cc[np * 3 + 2] = b; np++; };
    for (const p of near) {
      if (p.y == null || p.d > 230000) continue;
      const s = p.s, F = this.fam(p.fam), M = F.M, ti = p.ti;
      this.place(s.lat, s.lon, p.y, C, camLat, camLon, tmpP);
      p.pos = p.pos || new THREE.Vector3(); p.pos.copy(tmpP);
      // atitude: proa no rumo, nariz pela razão de subida (um pouco para cima na aproximação), asa inclinada na curva
      // perto do chão a atitude segue a descida que aparece na tela: nariz levanta no arredondamento (~6°), toca com as
      // rodas de trás e só depois abaixa o nariz na rolagem
      const low = p.agl != null && p.agl < 60, onRw = p.agl != null ? p.agl < 0.3 : s.ground;
      const fl = low && !onRw && p.gearDown ? clamp(1.2 - p.agl / 14, 0, 1) : 0;
      const pitchT = onRw ? (this.time - (p.touchT ?? -9) < 2.5 ? 0.09 : 0) : Math.atan2(low ? p.vyS : s.vr, Math.max(s.gs, 30)) + (p.gearDown ? 0.05 : 0.02) + fl * 0.1;
      p.pitch = p.pitch == null ? pitchT : p.pitch + (pitchT - p.pitch) * Math.min(1, dt * (onRw ? 1.6 : 2.5));
      const pitch = p.pitch;
      const bankT = s.ground || onRw ? 0 : clamp(Math.atan(s.v * s.rate * DEG / 9.81), -0.55, 0.55); // inclina na curva que está fazendo na tela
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
      // fumacinha dos pneus no toque (pontos claros que ficam para trás na pista e somem)
      const tt = this.time - (p.touchT ?? -9);
      if (tt < 1.4 && p.d < 6000) for (let i = 0; i < 6; i++) { const u = tt * 0.7 + i * 0.1, sg = i % 2 ? 1 : -1; tmpV.set(sg * ti.S * 0.08 * (1 + u), u * 1.5 - M.R * sy, ti.L * 0.05 + u * 16).applyQuaternion(tmpQ).add(tmpP); const c = 0.9 * (1 - tt / 1.4) * (0.4 + 0.6 * light); pushPt(tmpV, c, c, c); }
      // luzes de navegação de perto à noite: vermelha na asa esquerda, verde na direita, branca na cauda e estroboscópica
      if (night > 0.3 && p.d < 25000 && p.d < ti.L * 900) {
        const hs = ti.S / 2 * 0.98;
        tmpV.set(-hs, 0, 0).applyQuaternion(tmpQ).add(tmpP); pushPt(tmpV, 2.4, 0.15, 0.1);
        tmpV.set(hs, 0, 0).applyQuaternion(tmpQ).add(tmpP); pushPt(tmpV, 0.15, 2.4, 0.5);
        tmpV.set(0, 0, ti.L * 0.5).applyQuaternion(tmpQ).add(tmpP); pushPt(tmpV, 1.6, 1.6, 1.6);
        if (blink) { tmpV.set(-hs, 0, 0).applyQuaternion(tmpQ).add(tmpP); pushPt(tmpV, 4, 4, 4); tmpV.set(hs, 0, 0).applyQuaternion(tmpQ).add(tmpP); pushPt(tmpV, 4, 4, 4); }
        if (beacon) { tmpV.set(0, -M.R * sy, 0).applyQuaternion(tmpQ).add(tmpP); pushPt(tmpV, 3, 0.2, 0.1); }
        if (p.gearDown && !onRw) for (const sg of [-1, 1]) { tmpV.set(sg * M.R * sx * 1.6, -M.R * sy * 0.6, -ti.L * 0.18).applyQuaternion(tmpQ).add(tmpP); pushPt(tmpV, 6, 6, 5.5); } // faróis de pouso
      }
      // rastro de condensação: avião a jato acima de ~8 km (em 7 de cada 10, como no céu de verdade)
      if (nt < 64 && day > 0.2 && s.alt > 8000 && s.gs > 160 && p.contrail && ti.L > 15 && JETS.has(p.fam) && p.d < 120000) {
        const len = s.gs * 14, r = 2 + ti.S * 0.25;
        tmpV.set(0, 0, ti.L * 0.55).applyQuaternion(tmpQ).add(tmpP);
        tmpS.set(r, r * 0.6, len); tmpM.compose(tmpV, tmpQ, tmpS); this.trails.setMatrixAt(nt++, tmpM);
      }
    }
    for (const F of this.famList) { F.im.count = F.n; F.im.visible = F.n > 0; if (F.n) { F.im.instanceMatrix.needsUpdate = true; F.tail.needsUpdate = true; F.gear.needsUpdate = true; } }
    this.pts.setDrawRange(0, np); this.pts.attributes.position.needsUpdate = true; this.pts.attributes.color.needsUpdate = true;
    this.trails.count = nt; this.trails.visible = nt > 0; if (nt) this.trails.instanceMatrix.needsUpdate = true;
    this.trails.material.opacity = 0.75 * clamp(day * 1.4 - 0.2, 0, 1) * clamp(light * 1.2, 0.2, 1);
    this.labels(camAlt);
  }
  labels(camAlt) {
    if (!this.labelEl) return;
    const cam = this.camera, W = innerWidth, Hh = innerHeight, chosen = [];
    for (const p of this.near) {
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
      const age = (Date.now() - p.t0) / 1000; // sem dado novo há muito tempo: a posição é estimada, e o rótulo diz isso
      const txt = `${p.cs || p.reg || p.hex.toUpperCase()} · ${p.type || p.desc}\n${fmtAlt(p.s.alt)} · ${Math.round(p.s.gs * 3.6)} km/h · ${km}${age > 30 ? `\nsem sinal há ${Math.round(age / 5) * 5} s · posição estimada` : ''}`;
      if (d.dataset.t !== txt) { d.dataset.t = txt; d.textContent = txt; }
      d.classList.toggle('sel', c.isSel);
      d.style.display = 'block';
      d.style.transform = `translate(${c.sx.toFixed(1)}px, ${c.sy.toFixed(1)}px) translate(-50%, -100%)`;
      d.style.opacity = c.isSel ? 1 : clamp(1.4 - p.d / 45000, 0.35, 1).toFixed(2);
    }
  }
}
