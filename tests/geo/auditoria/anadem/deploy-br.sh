#!/bin/bash
# monta /teste-anadem-brasil/ no worktree do site a partir do build atual (não mexe em outras pastas)
set -e
REPO=${REPO:-$(git rev-parse --show-toplevel)}; SITE=${SITE:?worktree do branch do site}; D=$SITE/teste-anadem-brasil; SP=${SP:?pasta de trabalho com anadem/out e anadem/out2}; PY=${PY:-python3}
mkdir -p $D/src
cp $SITE/teste-relevo/LICENSE-three.txt $SITE/teste-relevo/three-0.170.0.module.min.js $D/
rm -rf $D/assets; cp -r $SITE/teste-relevo/assets $D/assets
rm -rf $D/anadem; mkdir -p $D/anadem
# São Paulo (out) + as regiões validadas com o GEDI (out2), sem os arquivos de trabalho
cp -r $SP/anadem/out/. $D/anadem/ && cp -r $SP/anadem/out2/. $D/anadem/ && rm -rf $D/anadem/deltas $D/anadem/manifest.json
python3 - "$SP/anadem/out/manifest.json" "$SP/anadem/out2/manifest.json" "$D/anadem/manifest.json" <<'PY2'
import json, sys
a = json.load(open(sys.argv[1])); b = json.load(open(sys.argv[2]))
dup = set(a['tiles']) & set(b['tiles']); assert not dup, dup
m = {'fonte': 'ANADEM v1 (ANA/UFRGS) só na mata (WorldCover 2021)', 'sao_paulo': {'regiao': a['regiao']}, 'regioes': b['regioes'], 'tiles': {**a['tiles'], **b['tiles']}}
json.dump(m, open(sys.argv[3], 'w'))
print(len(m['tiles']), 'tiles', round(sum(m['tiles'].values()) / 1048576, 1), 'MB')
PY2
$PY $REPO/tests/geo/auditoria/anadem/quant.py $D/anadem $D/anadem/manifest.json
{ cat <<'W'
// Armazenamento exclusivo do teste. A página inicial mantém os dados anteriores.
const localStorage = {
  getItem(key) { return window.localStorage.getItem('atlas-anadem-br-' + key) },
  setItem(key,value) { window.localStorage.setItem('atlas-anadem-br-' + key,value) },
  removeItem(key) { window.localStorage.removeItem('atlas-anadem-br-' + key) }
};
W
cat $REPO/game.js; } > $D/game.js
cp $REPO/src/main.js $D/src/main.js
V=$(grep -o 'main.js?v=[0-9a-f]*' $REPO/index.html | cut -d= -f2)
python3 - "$SITE/teste-relevo/index.html" "$D/index.html" "$V" "$D/anadem/manifest.json" <<'PY'
import sys, json, re
src, dst, v, man = sys.argv[1:]
s = open(src).read()
s = s.replace('Atlas · Teste Relevo', 'Atlas · Teste ANADEM Brasil')
s = re.sub(r'main\.js\?v=[0-9a-f]+', 'main.js?v=' + v, s)
m = json.load(open(man))
cfg = {'base': 'anadem/', 'nome': 'anadem-misto', 'tiles': {k: 1 for k in m['tiles']}}
tag = "<script>/* relevo ANADEM misto em São Paulo e nas regiões validadas com o GEDI; ?relevo=atual volta ao relevo de sempre */ if(!/[?&]relevo=atual/.test(location.search)) window.ATLAS_RELEVO=" + json.dumps(cfg, separators=(',', ':')) + ";</script>\n"
s = s.replace('<script type="module"', tag + '<script type="module"', 1)
open(dst, 'w').write(s)
PY
node --check $D/game.js && node --check $D/src/main.js
diff <(tail -n +7 $D/game.js) $REPO/game.js && echo "corpo do game.js igual ao build ($V)"
du -sh $D
