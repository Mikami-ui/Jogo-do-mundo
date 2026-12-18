# Atlas · Comparação da interface

**Antes à esquerda, depois à direita.** A primeira linha mostra a astronauta e a segunda mostra o robô. As capturas vieram da aba Personagem com a mesma cor de traje e luzes. A montagem apenas agrupa os quadros.

![Modelos na versão 3b27bb79c5 e na versão 43c0401bdb](personagens.jpg)

Chromium com toque simulado em 844 × 390, qualidade baixa, WebGL por software e rede controlada. Os modelos são renderizados localmente. Os testes usam respostas simuladas para os serviços externos e não comprovam a seleção de fotos pela Wikimedia em produção.

Para reproduzir, gere o build, crie uma pasta de prévia nova com `python tools/preview.py /tmp/atlas-menu/teste-relevo` e execute `python tests/geo/preview.py /tmp/atlas-menu/teste-relevo /tmp/capturas --menu`. Sem `--menu`, o mesmo teste cobre o mapa, ampliação, giro e travessia do polo.
