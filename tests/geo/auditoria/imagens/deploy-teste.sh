#!/bin/bash
# monta /teste-imagens/ no worktree do site a partir do build atual (não mexe em outras pastas nem no jogo oficial):
# armazenamento separado (as escolhas da prévia não vão para o jogo oficial) e o mesmo relevo ANADEM do oficial (../anadem/)
set -e
REPO=${REPO:-$(git rev-parse --show-toplevel)}; SITE=${SITE:?worktree do branch do site}; D=$SITE/teste-imagens
mkdir -p $D/src
cp $SITE/teste-relevo/LICENSE-three.txt $SITE/teste-relevo/three-0.170.0.module.min.js $D/
rm -rf $D/assets; cp -r $REPO/assets $D/assets
{ cat <<'W'
// Armazenamento exclusivo do teste. A página inicial mantém os dados anteriores.
const localStorage = {
  getItem(key) { return window.localStorage.getItem('atlas-imagens-' + key) },
  setItem(key,value) { window.localStorage.setItem('atlas-imagens-' + key,value) },
  removeItem(key) { window.localStorage.removeItem('atlas-imagens-' + key) }
};
W
cat $REPO/game.js; } > $D/game.js
cp $REPO/src/main.js $D/src/main.js
V=$(grep -o 'main.js?v=[0-9a-f]*' $REPO/index.html | cut -d= -f2)
python3 - "$SITE/teste-anadem-brasil/index.html" "$D/index.html" "$V" <<'PY'
import sys, re
src, dst, v = sys.argv[1:]
s = open(src).read()
assert 'Atlas · Teste ANADEM Brasil' in s and '"base":"../anadem/"' in s
s = s.replace('Atlas · Teste ANADEM Brasil', 'Atlas · Teste Imagens')
s = re.sub(r'main\.js\?v=[0-9a-f]+', 'main.js?v=' + v, s)
open(dst, 'w').write(s)
PY
node --check $D/game.js && node --check $D/src/main.js
diff <(tail -n +7 $D/game.js) $REPO/game.js && echo "corpo do game.js igual ao build ($V)"
du -sh $D
