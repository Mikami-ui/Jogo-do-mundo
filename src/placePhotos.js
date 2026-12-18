// Artigos de referência por destino. A ordem do catálogo pode mudar.
const articles = {
  "Chamonix-Mont-Blanc": "Mont Blanc",
  "Rio de Janeiro": "Sugarloaf Mountain",
  "Grand Canyon": "Grand Canyon",
  "Monte Everest": "Mount Everest",
  "Fiorde de Geiranger": "Geirangerfjord",
  "Yosemite": "Yosemite Valley",
  "Monte Fuji": "Mount Fuji",
  "Torres del Paine": "Torres del Paine National Park",
  "Machu Picchu": "Machu Picchu",
  "Dolomitas": "Tre Cime di Lavaredo",
  "Nova York": "Manhattan",
  "Lençóis Maranhenses": "Lençóis Maranhenses National Park",
  "Islândia — Landmannalaugar": "Landmannalaugar",
  "Dubai": "Burj Khalifa",
  "Kilimanjaro": "Mount Kilimanjaro",
  "Paris": "Eiffel Tower",
  "Londres": "Big Ben",
  "Pirâmides de Gizé": "Giza pyramid complex",
  "Tóquio": "Tokyo Skytree",
  "Polo Norte": "North Pole",
  "Polo Sul": "South Pole",
  "Volta pelos polos": "Arctic sea ice",
  "Volta pelo Equador": "The Blue Marble",
  "Órbita da Terra": "Earth",
  "Cristo Redentor": "Christ the Redeemer (statue)",
  "Copacabana": "Copacabana, Rio de Janeiro",
  "Maracanã": "Maracanã Stadium",
  "Cataratas do Iguaçu": "Iguazu Falls",
  "São Paulo — Av. Paulista": "Paulista Avenue",
  "Parque Ibirapuera": "Ibirapuera Park",
  "Brasília": "National Congress Palace",
  "Salvador": "Historic Center of Salvador",
  "Fernando de Noronha": "Fernando de Noronha",
  "Jericoacoara": "Jericoacoara Beach",
  "Olinda e Recife": "Olinda",
  "Chapada Diamantina": "Chapada Diamantina",
  "Chapada dos Veadeiros": "Chapada dos Veadeiros National Park",
  "Encontro das Águas": "Meeting of Waters",
  "Teatro Amazonas": "Amazon Theatre",
  "Floresta Amazônica": "Amazon rainforest",
  "Monte Roraima": "Mount Roraima",
  "Pantanal": "Pantanal",
  "Bonito": "Bonito, Mato Grosso do Sul",
  "Ouro Preto": "Ouro Preto",
  "Curitiba": "Botanical Garden of Curitiba",
  "Florianópolis": "Hercílio Luz Bridge",
  "Balneário Camboriú": "Balneário Camboriú",
  "Serra do Rio do Rastro": "Serra do Rio do Rastro",
  "Cânion Itaimbezinho": "Itaimbezinho",
  "Gramado": "Gramado",
  "Cascata do Caracol": "Caracol Falls",
  "Porto Alegre": "Porto Alegre",
  "Tramandaí": "Tramandaí",
  "Estátua da Liberdade": "Statue of Liberty",
  "Empire State": "Empire State Building",
  "Golden Gate": "Golden Gate Bridge",
  "Washington, D.C.": "Washington Monument",
  "O Pentágono": "The Pentagon",
  "Gateway Arch": "Gateway Arch",
  "Chicago": "Willis Tower",
  "Las Vegas": "Las Vegas Strip",
  "Hollywood": "Hollywood Sign",
  "Monument Valley": "Monument Valley",
  "Yellowstone": "Grand Prismatic Spring",
  "Miami Beach": "Miami Beach, Florida",
  "Denali": "Denali",
  "Cataratas do Niágara": "Niagara Falls",
  "CN Tower": "CN Tower",
  "Lago Moraine": "Moraine Lake",
  "Cidade do México": "Zócalo",
  "Teotihuacán": "Teotihuacan",
  "Chichén Itzá": "Chichen Itza",
  "Cancún": "Cancún",
  "Havana": "Havana",
  "Canal do Panamá": "Panama Canal",
  "Cartagena": "Cartagena, Colombia",
  "Salto Ángel": "Angel Falls",
  "Salar de Uyuni": "Salar de Uyuni",
  "Deserto do Atacama": "Atacama Desert",
  "Vulcão Osorno": "Osorno (volcano)",
  "Buenos Aires": "Obelisco de Buenos Aires",
  "Glaciar Perito Moreno": "Perito Moreno Glacier",
  "Fitz Roy": "Fitz Roy",
  "Coliseu": "Colosseum",
  "Torre de Pisa": "Leaning Tower of Pisa",
  "Vaticano": "St. Peter's Basilica",
  "Veneza": "Piazza San Marco",
  "Costa Amalfitana": "Amalfi Coast",
  "Monte Etna": "Mount Etna",
  "Barcelona": "Sagrada Família",
  "Lisboa": "Belém Tower",
  "Porto": "Dom Luís I Bridge",
  "Santorini": "Santorini",
  "Atenas": "Acropolis of Athens",
  "Matterhorn": "Matterhorn",
  "Neuschwanstein": "Neuschwanstein Castle",
  "Berlim": "Brandenburg Gate",
  "Amsterdã": "Canals of Amsterdam",
  "Praga": "Charles Bridge",
  "Mont-Saint-Michel": "Mont-Saint-Michel",
  "Stonehenge": "Stonehenge",
  "Edimburgo": "Edinburgh Castle",
  "Penhascos de Moher": "Cliffs of Moher",
  "Ilhas Lofoten": "Reine",
  "Moscou": "Saint Basil's Cathedral",
  "Istambul": "Hagia Sophia",
  "Taj Mahal": "Taj Mahal",
  "Muralha da China": "Great Wall of China",
  "Cidade Proibida": "Forbidden City",
  "Xangai": "Pudong",
  "Hong Kong": "Victoria Harbour",
  "Zhangjiajie": "Zhangjiajie National Forest Park",
  "Guilin — Rio Li": "Li River",
  "Quioto": "Fushimi Inari-taisha",
  "Seul": "N Seoul Tower",
  "Singapura": "Marina Bay Sands",
  "Bangkok": "Wat Arun",
  "Angkor Wat": "Angkor Wat",
  "Baía de Ha Long": "Hạ Long Bay",
  "Bali": "Bali",
  "Monte Bromo": "Mount Bromo",
  "K2": "K2",
  "Maldivas": "Maldives",
  "Petra": "Al-Khazneh",
  "Jerusalém": "Old City of Jerusalem",
  "Capadócia": "Cappadocia",
  "Grande Esfinge": "Great Sphinx of Giza",
  "Abu Simbel": "Abu Simbel",
  "Marrakech": "Jemaa el-Fnaa",
  "Deserto do Saara": "Erg Chebbi",
  "Serengeti": "Serengeti",
  "Cratera de Ngorongoro": "Ngorongoro Conservation Area",
  "Zanzibar": "Stone Town",
  "Cataratas Vitória": "Victoria Falls",
  "Deadvlei": "Deadvlei",
  "Cidade do Cabo": "Table Mountain",
  "Avenida dos Baobás": "Avenue of the Baobabs",
  "Ópera de Sydney": "Sydney Opera House",
  "Uluru": "Uluru",
  "Whitehaven Beach": "Whitehaven Beach",
  "Milford Sound": "Milford Sound",
  "Aoraki / Monte Cook": "Aoraki / Mount Cook",
  "Bora Bora": "Bora Bora",
  "Havaí — Waikiki": "Waikiki",
  "Kīlauea": "Kīlauea",
  "Moais da Ilha de Páscoa": "Ahu Tongariki",
  "Antártida": "Paradise Harbour",
  "Svalbard": "Longyearbyen",
  "Groenlândia": "Ilulissat Icefjord",
  "Linha de Kármán": "Kármán line"
};

function satellite(place, imagery) {
  if (!place || Math.abs(place.lat) > 85 || !Number.isFinite(place.lon)) return '';
  const [lat, lon] = place.tgt || [place.lat, place.lon];
  const z = place.alt >= 100000 ? 3 : place.view || place.id ? 15 : 12;
  const n = 2 ** z;
  const x = Math.floor((lon + 180) / 360 * n);
  const y = Math.floor((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n);
  return imagery.url(z, x, y);
}

// Uma consulta por grupo visível. A Wikipédia pode redirecionar um título.
async function thumbnails(group) {
  const query = new URLSearchParams({
    action:'query', format:'json', formatversion:'2', origin:'*', redirects:'1',
    prop:'pageimages', piprop:'name|thumbnail', pilicense:'free', pithumbsize:'320',
    pilimit:String(group.length), titles:group.map(item => item.title).join('|')
  });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const result = await fetch('https://en.wikipedia.org/w/api.php?' + query, {signal:controller.signal});
    if (!result.ok) return;
    const {query:q} = await result.json();
    if (!q?.pages) return;
    for (const item of group) {
      let title = item.title;
      for (const alias of [...(q.normalized || []), ...(q.redirects || [])]) {
        if (alias.from === title) title = alias.to;
      }
      const page = q.pages.find(p => p.title === title);
      if (!page?.pageimage || !/^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\//.test(page.thumbnail?.source)) continue;
      if (!/\.(jpe?g|webp)$/i.test(page.pageimage) || /locator|flag of|\bmap\b/i.test(page.pageimage)) continue;
      item.photo = page;
    }
  } finally { clearTimeout(timer); }
}

export function placePhotos(places, landmarks, imagery) {
  const list = document.getElementById('menu-places');
  const credits = document.getElementById('credits');
  const pending = new Map();
  const rows = new Map();
  let busy = false;
  function show({photo, place, img}) {
    const fallback = () => {
      img.onload = img.onerror = null;
      const url = satellite(place.lm ? landmarks.find(l => l.id === place.lm) : place, imagery);
      if (url) {
        img.onerror = () => img.remove();
        img.alt = 'Vista de satélite';
        img.src = url;
      } else img.remove();
    };
    if (!photo) return fallback();
    img.onerror = fallback;
    img.onload = () => {
      const link = document.createElement('a');
      link.textContent = place.n;
      link.href = 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(photo.pageimage);
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      credits.append(link);
    };
    img.src = photo.thumbnail.source;
  }
  async function flush() {
    if (busy || !pending.size) return;
    busy = true;
    const group = [...pending.values()].slice(0, 20);
    for (const item of group) {
      pending.delete(item.button);
      observer.unobserve(item.button);
      rows.delete(item.button);
    }
    try { await thumbnails(group); } catch { /* reserva por satélite */ }
    group.forEach(show);
    busy = false;
    if (pending.size) setTimeout(flush, 350);
  }
  const observer = new IntersectionObserver(entries => {
    for (const e of entries) {
      if (e.isIntersecting && rows.has(e.target)) pending.set(e.target, rows.get(e.target));
      else pending.delete(e.target);
    }
    if (pending.size && !busy) setTimeout(flush, 100);
  }, {root:document.getElementById('tab-lugares'), rootMargin:'90px 0px'});

  const first = ['Rio de Janeiro', 'Monte Everest', 'Fiorde de Geiranger'];
  [...list.children].forEach((button, i) => {
    const place = places[i];
    const rank = first.indexOf(place.n);
    if (rank >= 0) button.style.order = rank - first.length;
    const frame = document.createElement('span');
    frame.className = 'place-photo';
    frame.textContent = place.tag;
    const img = new Image();
    img.alt = '';
    img.decoding = 'async';
    frame.append(img);
    button.prepend(frame);
    rows.set(button, {button, img, place, title:articles[place.n] || place.n});
    observer.observe(button);
  });
}
