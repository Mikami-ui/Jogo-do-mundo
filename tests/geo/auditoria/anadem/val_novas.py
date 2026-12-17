# roda a validação do gedi.py nas candidatas (candidatas.py); argumentos: nomes (opcional)
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gedi
from candidatas import NOVAS
gedi.REG = NOVAS
gedi.main()
