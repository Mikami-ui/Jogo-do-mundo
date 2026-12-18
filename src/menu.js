import { placePhotos } from './placePhotos.js';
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

export function setupMenu(places, landmarks, imagery) {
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
  for (const id of ['toggle-favs', 'photo-credits', 'hero-name']) {
    const button = document.getElementById(id);
    const panel = document.getElementById(button.getAttribute('aria-controls'));
    button.onclick = () => {
      panel.hidden = !panel.hidden;
      button.setAttribute('aria-expanded', String(!panel.hidden));
    };
  }
  for (const model of models) {
    model.addEventListener('click', () => {
      document.getElementById('models').hidden = true;
      document.getElementById('hero-name').setAttribute('aria-expanded', 'false');
    });
  }
  placePhotos(places, landmarks, imagery);
  worldSettings();
}
