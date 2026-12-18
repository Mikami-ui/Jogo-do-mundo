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

// Pontos de vista específicos evitam que a foto de um detalhe represente o destino.
const viewpoints = {
  'Grand Canyon': 'Grand Canyon Mather Point',
  'Sugarloaf Mountain': 'Sugarloaf Mountain Rio de Janeiro bay',
  'Mount Everest': 'Mount Everest from Kala Patthar',
  'Geirangerfjord': 'Geirangerfjord Flydalsjuvet',
  'Mont Blanc': 'Mont Blanc Chamonix panorama',
  'Mount Fuji': 'Mount Fuji Lake Kawaguchi',
  'Manhattan': 'Manhattan skyline',
  'Giza pyramid complex': 'Giza pyramids panorama',
  'Yosemite Valley': 'Yosemite Tunnel View',
  'Iguazu Falls': 'Iguazu Falls panorama'
};

export function scenicScore(photo) {
  const name = photo?.pageimage?.replaceAll('_',' ') || '';
  const {source,width,height} = photo?.thumbnail || {};
  if (!/^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\//.test(source) ||
      !/\.(jpe?g|webp)$/i.test(name) ||
      /locator|flag of|\b(map|montage|collage|diagram|logo|stamp|portrait|detail|closeup|sign|plaque|trailhead|parking|selfie)\b|satellite|landsat|sentinel[- ]?2|orthophoto|aerial|close[ -]up/i.test(name)) return -1;
  const ratio = width / height;
  if (!(ratio >= 1.12 && ratio <= 3.6)) return -1;
  return 4 - Math.abs(ratio-1.85) + (/panoram|skyline|sunset|sunrise|view|overlook|point/i.test(name) ? 2 : 0);
}

// Pesquisa apenas miniaturas da área visível. A licença e o autor ficam na página do arquivo.
async function scenicAlternatives(title) {
  const query = new URLSearchParams({
    action:'query', format:'json', formatversion:'2', origin:'*', generator:'search',
    gsrnamespace:'6', gsrlimit:'8', gsrsearch:(viewpoints[title] || title) + ' filetype:bitmap',
    prop:'imageinfo', iiprop:'url|size', iiurlwidth:'320'
  });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(),5000);
  try {
    const response = await fetch('https://commons.wikimedia.org/w/api.php?' + query, {signal:controller.signal});
    if (!response.ok) return [];
    const data = await response.json();
    return (data.query?.pages || []).map(page => {
      const info = page.imageinfo?.[0];
      return {pageimage:page.title.replace(/^File:/,''), thumbnail:{
        source:info?.thumburl, width:info?.width, height:info?.height
      }};
    }).filter(p => scenicScore(p)>=0).sort((a,b) => scenicScore(b)-scenicScore(a));
  } finally { clearTimeout(timer); }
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
      if (scenicScore(page)>=0) item.photo = page;
    }
  } finally { clearTimeout(timer); }
}

export function placePhotos(places) {
  const list = document.getElementById('menu-places');
  const credits = document.getElementById('credits');
  const pending = new Map();
  const rows = new Map();
  let busy = false;
  const queue = [];
  let active = 0;
  function enqueue(item) {
    queue.push(item);
    pump();
  }
  function pump() {
    while (queue.length && active < 2) {
      const item = queue.shift();
      active++;
      show(item).finally(() => { active--; pump(); });
    }
  }
  async function show(item) {
    const {photo, place, img, title} = item;
    const load = candidates => {
      const next = candidates.shift();
      if (!next) {
        if (!searched) return enqueue({...item, photo:null});
        img.remove();
        return;
      }
      img.onerror = () => load(candidates);
      img.onload = () => {
        const link = document.createElement('a');
        link.textContent = place.n;
        link.href = 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(next.pageimage);
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        credits.append(link);
      };
      img.src = next.thumbnail.source;
    };
    const searched = !photo || Object.hasOwn(viewpoints,title);
    const alternatives = searched ? await scenicAlternatives(title).catch(() => []) : [];
    if (photo && !alternatives.some(p => p.pageimage === photo.pageimage)) alternatives.push(photo);
    load(alternatives);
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
    try { await thumbnails(group); } catch { /* consulta direta ao Commons */ }
    group.forEach(enqueue);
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
