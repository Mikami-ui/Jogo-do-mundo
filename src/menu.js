// Apresentação do menu. Os controles originais continuam responsáveis pelo estado do jogo.
function arrows(id, step) {
  document.getElementById(id + '-prev').onclick = () => step(-1);
  document.getElementById(id + '-next').onclick = () => step(1);
}

function pages(tab) {
  const sections = [...tab.querySelectorAll('section[data-page]')];
  if (!sections.length) return;
  const nav = document.createElement('nav');
  nav.className = 'subnav';
  nav.ariaLabel = tab.querySelector('h2').textContent;
  const select = page => {
    sections.forEach((section, i) => {
      section.hidden = section !== page;
      nav.children[i].setAttribute('aria-pressed', String(section === page));
    });
  };
  for (const page of sections) {
    const button = document.createElement('button');
    button.textContent = page.dataset.page;
    button.onclick = () => select(page);
    nav.append(button);
  }
  sections[0].before(nav);
  select(sections[0]);
}

function worldSettings() {
  for (const row of document.querySelectorAll('[data-page="Mundo"] .row')) {
    const label = row.querySelector('label'), options = row.querySelector('.ctl');
    const toggle = document.createElement('button');
    toggle.className = 'setting';
    const value = document.createElement('span');
    toggle.append(label.textContent, value);
    label.replaceWith(toggle);
    const expand = open => {
      options.classList.toggle('hidden', !open);
      toggle.setAttribute('aria-expanded', String(open));
    };
    toggle.onclick = () => expand(options.classList.contains('hidden'));
    expand(false);
    if (options.id) {
      const refresh = () => {
        const text = options.querySelector('.on')?.textContent;
        value.textContent = text === 'Auto' ? 'Automática' : text;
      };
      refresh();
      options.addEventListener('click', e => {
        if (e.target.closest('button')) { refresh(); expand(false); }
      });
    } else {
      value.append(document.getElementById('set-hour-v'));
      options.querySelector('input[type=range]').ariaLabel = 'Hora local';
    }
  }
}

// Pequenas paisagens vetoriais, sem downloads extras no celular.
const scenes = [
  ['Rio de Janeiro', 'Brasil', '<path fill="#294c54" d="M75 77Q112 67 130 35T176 42Q187 69 235 77Z"/><path fill="#62906a" d="M0 45L32 65 62 60 135 91 80 100H0Z"/><path stroke="#fee4bc" stroke-width="7" stroke-dasharray="4 2" d="M0 65L110 91 84 99"/>'],
  ['Monte Everest', 'Nepal / China', '<path fill="#374c68" d="M0 85L55 51 72 57 146 5 210 60 232 44 300 80V100H0Z"/><path fill="#fff7eb" d="M53 77L146 5 212 62 159 31 175 63 139 33 102 71 118 36Z"/><path fill="#95adc6" d="M0 60L97 90 162 68 201 83 268 52 300 67V100H0Z"/>'],
  ['Fiorde de Geiranger', 'Noruega', '<path fill="#275560" d="M0 0L70 21 80 53 136 70 43 95 0 100ZM300 3L248 13 207 59 167 73 279 100H300Z"/><path fill="#73945b" d="M0 16L36 25 67 64 124 72 0 86ZM300 10L258 56 199 70 300 91Z"/>'],
];

function featured() {
  const list = document.getElementById('featured');
  const places = [...document.querySelectorAll('#menu-places .place')];
  for (const [name, region, art] of scenes) {
    const place = places.find(b => b.querySelector('b').textContent === name);
    if (!place) continue;
    const b = document.createElement('button');
    b.innerHTML = `<svg viewBox="0 0 300 100" aria-hidden="true"><path fill="#c3e1ef" d="M0 0H300V100H0Z"/>
      <path fill="#7794a9" d="M0 61L54 31 97 48 124 32 178 49 208 36 241 47 300 24V100H0Z"/>
      <path fill="#4a9cbb" d="M0 65H300V100H0Z"/>${art}</svg><span><b>${name}</b><small>${region}</small></span>`;
    b.onclick = () => place.click();
    list.append(b);
  }
}

export function setupMenu() {
  const destinations = [...document.querySelectorAll('#st-earth div button')];
  arrows('earth', step => {
    const index = destinations.findIndex(b => !b.classList.contains('hidden'));
    const next = (index + step + destinations.length) % destinations.length;
    destinations.forEach((b, i) => b.classList.toggle('hidden', i !== next));
  });
  const models = [...document.querySelectorAll('#tab-personagem .hcard')];
  arrows('hero', step => {
    const i = models.findIndex(b => b.classList.contains('on'));
    models[(i + step + models.length) % models.length].click();
  });
  for (const b of document.querySelectorAll('.tabs button')) {
    const tab = document.getElementById('tab-' + b.dataset.tab);
    if (b.dataset.tab !== 'mapa') {
      const title = document.createElement('h2');
      title.textContent = b.textContent;
      tab.prepend(title);
      pages(tab);
    }
    b.addEventListener('click', () => {
      tab.scrollTop = 0;
      b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  }
  window.addEventListener('resize', () => {
    if (!document.getElementById('menu').classList.contains('hidden')) {
      document.querySelector('.tabs button.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  });
  featured();
  worldSettings();
}
