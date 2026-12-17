"""Monta a página isolada de teste em uma pasta nova, sem fazer deploy."""
from pathlib import Path
import shutil, hashlib, sys
out=Path(sys.argv[1])
out.mkdir(parents=True)
(out/'src').mkdir()
shutil.copytree('assets',out/'assets')
shutil.copyfile('node_modules/three/build/three.module.min.js',out/'three-0.170.0.module.min.js')
shutil.copyfile('node_modules/three/LICENSE',out/'LICENSE-three.txt')
game=Path('game.js').read_text()
# Escopo do módulo muda apenas as chaves acessadas por esta página de teste.
header="""// Armazenamento exclusivo do teste. A página inicial mantém os dados anteriores.
const localStorage = {
  getItem(key) { return window.localStorage.getItem('atlas-relevo-' + key) },
  setItem(key,value) { window.localStorage.setItem('atlas-relevo-' + key,value) },
  removeItem(key) { window.localStorage.removeItem('atlas-relevo-' + key) }
};
"""
assert 'window.localStorage' not in game
(out/'game.js').write_text(header+game)
v=hashlib.sha1(game.encode()).hexdigest()[:10]
assert 'game.js?v='+v in Path('src/main.js').read_text()
shutil.copyfile('src/main.js',out/'src/main.js')
h=Path('index.html').read_text().replace('<link rel="manifest" href="manifest.webmanifest">','<meta name="robots" content="noindex">').replace('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js','./three-0.170.0.module.min.js').replace('<title>Atlas</title>', '<title>Atlas · Teste Relevo</title>').replace('Carregando o jogo…','Atlas · Teste Relevo · Carregando…')
(out/'index.html').write_text(h)
print('teste-relevo/',v)
