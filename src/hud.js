const icons = {
  BOOST: 'M5 11V6l7-6 7 6v5l-7-6z M5 22v-5l7-6 7 6v5l-7-6z',
  FREAR: 'M1 19L9 5h6L7 19zm9 0 8-14h6l-8 14z',
  POUSAR: 'M10 1h4v11l5-4v4l-7 6-7-6V8l5 4zM2 20h20v3H2z',
  PLANAR: 'M10 4a2 2 0 1 1 4 0 2 2 0 0 1-4 0M1 8l8-2h6l8 2v2l-5-1-3 6v8h-2l-1-6-1 6H9v-8L6 9l-5 1z',
  TURBO: 'M1 22l5-7 3-4-4 1 1-2 7-3 3 1 6-7 1 2-7 9-3 2-2 5-2-1 1-3-7 8zM14 5a2 2 0 1 1 4 0 2 2 0 0 1-4 0',
  CANCELAR: 'M4 6l2-2 6 6 6-6 2 2-6 6 6 6-2 2-6-6-6 6-2-2 6-6z',
  VOAR: 'M2 14L12 2l10 12-8-4v12h-4V10z',
  PULAR: 'M3 12l9-10 9 10h-5l-4-5-4 5zM10 11h4v7h-4zM4 20h16v3H4z',
  ACENAR: 'M5 14V5h2v6h1V2h2v9h1V1h2v10h1V4h2v11l4-4 2 2-7 9H9z',
  CORRER: 'M14 4a2 2 0 1 1 4 0 2 2 0 0 1-4 0M4 12l2-5 7-1 4 4h5v2h-6l-3-2-2 4 5 2v7h-3v-5l-6-2-2 4H0v-3h4l5-8-2 1-1 3z'
};
export function hudIcon(label) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" d="${icons[label.split(' ')[0]]}"/></svg>`;
}

const key = 'atlas-hud-v1';
const clamp = (x, lo, hi) => Math.max(lo, Math.min(x, hi));
export function layout(w, h, prefs) {
  const upright = w < h;
  const d = upright ? clamp(w*.14,44,62) : clamp(Math.min(w*.063,h*.14),44,86);
  const t = clamp(w*.047,44,64);
  const result = {};
  function add(id, x, y, base) {
    const p = prefs[id] || {};
    const size = Math.max(40, base*(p.scale || 1)), edge = size/2+3;
    result[id] = {size, x:clamp((p.x ?? x/w)*w,edge,w-edge), y:clamp((p.y ?? y/h)*h,edge,h-edge)};
  }
  const bottom = h - (upright ? 110 : 0);
  add('t-boost', w-1.46*d, bottom-1.58*d, d*1.6);
  add('t-a', w-3.22*d, bottom-1.36*d, d);
  add('t-fly', w-4.68*d, bottom-1.36*d, d);
  add('t-x', w-4.23*d, bottom-2.95*d, d);
  add('t-level', w-2.78*d, bottom-2.95*d, d);
  ['btn-menu','btn-cam','btn-photo'].forEach((id,i)=>add(id,w-t*(.83+i*1.18),t*.85+(upright?14:0),t));
  return result;
}

export function setupHUD() {
  const $ = id => document.getElementById(id);
  const editor = $('hud-editor'), range = $('hud-size');
  const copies = {};
  let saved = {}, draft, selected = 't-boost', drag;
  try { saved = JSON.parse(localStorage.getItem(key)) || {}; } catch {}
  const bounds = () => $('hud-bounds').getBoundingClientRect();
  function profile() {
    const {width,height} = bounds();
    const state = draft || saved;
    return state[width < height ? 'vertical' : 'horizontal'] ??= {};
  }
  function draw() {
    const {left,top,width,height} = bounds(), prefs = profile();
    const positions = layout(width,height,prefs);
    for (const [id,p] of Object.entries(positions)) {
      const b = draft ? copies[id] : $(id);
      b.style.left = left+p.x+'px';
      b.style.top = top+p.y+'px';
      b.style.setProperty('--size',p.size+'px');
      b.classList.toggle('selected',!!draft && id === selected);
    }
    if (!draft) return;
    range.value = Math.round((prefs[selected]?.scale || 1)*100);
    $('hud-percent').textContent = range.value+'%';
    const points = Object.values(positions);
    const overlap = points.some((p,i)=>points.slice(i+1).some(q=>
      Math.hypot(p.x-q.x,p.y-q.y)<(p.size+q.size)*.46));
    $('hud-save').disabled = overlap;
    $('hud-help').textContent = overlap ? 'Separe os botões' : 'Arraste os botões';
  }
  for (const [id,txt] of Object.entries({'btn-menu':'Menu','btn-photo':'Foto','btn-cam':'Câmera'})) $(id).append(txt);
  for (const id of Object.keys(layout(800,400,{}))) {
    const original = $(id);
    original.classList.add('hud-key');
    // As cópias não têm os eventos de voo, captura de foto ou navegação.
    const b = copies[id] = original.cloneNode(true);
    b.removeAttribute('id');
    b.dataset.control = id;
    editor.append(b);
    b.onpointerdown = e => {
      if (drag) return;
      selected = id;
      const r = b.getBoundingClientRect();
      drag = {pointer:e.pointerId, dx:e.clientX-r.x-r.width/2, dy:e.clientY-r.y-r.height/2};
      b.setPointerCapture(e.pointerId);
      draw();
    };
    b.onpointermove = e => {
      if (drag?.pointer !== e.pointerId) return;
      const r = bounds(), p = profile()[id] ??= {};
      p.x = clamp((e.clientX-drag.dx-r.left)/r.width,0,1);
      p.y = clamp((e.clientY-drag.dy-r.top)/r.height,0,1);
      draw();
    };
    b.onlostpointercapture = e => { if (drag?.pointer === e.pointerId) drag = null; };
  }
  $('edit-hud').onclick = () => {
    draft = JSON.parse(JSON.stringify(saved));
    for (const [id,b] of Object.entries(copies)) b.innerHTML = $(id).innerHTML;
    document.body.classList.add('editing-hud');
    editor.classList.remove('hidden');
    draw();
  };
  range.oninput = () => { (profile()[selected] ??= {}).scale = +range.value/100; draw(); };
  $('hud-reset').onclick = () => { const p = profile(); for (const id in p) delete p[id]; draw(); };
  $('hud-flip').onclick = () => $('hud-tools').classList.toggle('bottom');
  function close() {
    draft = drag = null;
    editor.classList.add('hidden');
    document.body.classList.remove('editing-hud');
    draw();
    $('edit-hud').focus();
  }
  $('hud-save').onclick = () => {
    try { localStorage.setItem(key,JSON.stringify(draft)); }
    catch { $('hud-help').textContent = 'Falha ao salvar'; return; }
    saved = draft;
    close();
  };
  $('hud-cancel').onclick = close;
  window.addEventListener('keydown',e=>{
    if (draft && e.key === 'Escape') { e.stopImmediatePropagation(); close(); }
  },true);
  new ResizeObserver(draw).observe($('hud-bounds'));
  draw();
}
