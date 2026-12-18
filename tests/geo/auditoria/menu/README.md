# Atlas · Comparação da interface

**Antes à esquerda, depois à direita.** A primeira linha mostra a astronauta e a segunda mostra o robô. As capturas vieram da aba Personagem com a mesma cor de traje e luzes. A montagem apenas agrupa os quadros.

![Modelos na versão 3b27bb79c5 e na versão 43c0401bdb](personagens.jpg)

Chromium com toque simulado em 844 × 390, qualidade baixa, WebGL por software e rede controlada. Os modelos são renderizados localmente. Os testes usam respostas simuladas para os serviços externos e não comprovam a seleção de fotos pela Wikimedia em produção.

Para reproduzir, gere o build, crie uma pasta de prévia nova com `python tools/preview.py /tmp/atlas-menu/teste-relevo` e execute `python tests/geo/preview.py /tmp/atlas-menu/teste-relevo /tmp/capturas --menu`. Sem `--menu`, o mesmo teste cobre o mapa, ampliação, giro e travessia do polo.

## Espaço do globo

[Antes em cima e depois embaixo](mapa-comparacao.png), na aba Mapa em 667 × 320, com o Polo Norte selecionado e o mesmo gesto de giro. A rede e o toque foram simulados. A projeção inicial continua usando 96% da menor dimensão do canvas para o diâmetro. O espaço disponível mudou de 296 × 262 para 365 × 320 pixels CSS, levando o diâmetro de aproximadamente 251 para 307 pixels. O teste de prévia também verifica 844 × 390 e 390 × 844.
