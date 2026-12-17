# valida exatamente o que foi publicado: cada caixa gerada (gen_reg.py) com o ajuste do ANADEM que o gerador usou
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gedi
from candidatas import NOVAS
man = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out2', 'manifest.json')))['regioes']
nome_val = {'Manaus': 'Manaus-cidade', 'Belem': 'Belem-cidade', 'Iguacu': 'Iguacu-cataratas'}
bioma = {n: b for n, _, _, b in gedi.REG}; bioma.update({n: b for n, _, _, b in NOVAS})
REG = []; fixo = {}
for n, r in man.items():
    w, s, e, nn = r['caixa']; v = nome_val.get(n, n)
    REG.append((v, round((s + nn) / 2, 4), round((w + e) / 2, 4), bioma.get(v, bioma.get(n, '?')))); fixo[v] = r['ajuste_m']
os.environ['OFF_FIXO'] = json.dumps(fixo); gedi.REG = REG; gedi.main()
