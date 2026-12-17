# Relevo de 10 m × 5 m (parte 2)

Prévia: `/teste-relevo-5m/` (botão **10 m / 5 m** na barra de cima). O botão da barra só aparece quando a página define
`window.ATLAS_RELEVO5M`. A opção "Detalhe do relevo" nas configurações (seção abaixo) foi publicada no jogo oficial em
17/12/2026.

## Opção nas configurações

Menu → Ajustes → **Detalhe do relevo**: botões **10 m** e **5 m**, com a explicação de cada um logo abaixo.

* Sem escolha do jogador, vale a do aparelho: computador e celular forte (8 GB de memória e 8 núcleos ou mais, pelo
  que o navegador informa) começam em 5 m; os demais celulares, os iPhones (o Safari não informa a memória) e o modo
  seguro (depois de falta de memória de vídeo) começam em 10 m. A nota diz "Escolhido automaticamente para este
  aparelho".
* Tocou numa opção, ela fica salva (`jdm-settings.relevo`) até ele trocar de novo.
* Nas prévias o botão rápido da barra de cima continua, ligado à mesma opção.
* Testado (`relevo5m/set5.mjs`): celular comum → 10 m, celular forte → 5 m, computador → 5 m; trocar e recarregar
  mantém a escolha nos quatro casos, sem erros.

## Onde existe

| Fonte | Zoom | Pixel (no equador) | Onde |
|---|---|---|---|
| base do jogo | Mapterhorn z12 | ~19 m | mundo todo |
| 10 m (padrão) | Mapterhorn z13 | ~9,6 m | só onde há laser nacional |
| 5 m (prévia) | Mapterhorn z14 | ~4,8 m | os mesmos lugares do 10 m |

Conferido tile a tile (`curl`): Zermatt, Matterhorn, Yosemite, Snowdon e Dolomitas têm z13, z14 e z15. São Paulo, Rio e
Manaus não têm nem o z13 (404): **no Brasil o botão não muda nada**.

O z14 tem detalhe real, não é o z13 ampliado (diferença z14 − z13 ampliado, tile inteiro):

| Lugar | pixel z14 | RMS | máx |
|---|---|---|---|
| Zermatt | 3,3 m | 1,1 m | 54 m |
| Yosemite | 3,8 m | 1,4 m | 38 m |
| Snowdon | 2,9 m | 0,8 m | 16 m |
| Dolomitas | 3,3 m | 1,2 m | 21 m |

## Como funciona

* Para cada tile de altitude z13 do jogo, o modo 5 m baixa os **quatro** filhos z14 (512 px cada) e monta um resíduo de
  1024×1024 (Int16, 2 MB) no lugar do de 512×512 (0,5 MB). Falta algum filho: usa o de 10 m.
* A malha de perto: no z18 e z19 o passo cai para um quarto (~5 m); no z17 continua na metade (a malha tem 32 divisões
  fixas, não dá para afinar mais sem mudar a arquitetura). Na qualidade **Média** (a do celular) o jogo vai até z18, que
  cobre ~200 m em volta do jogador: é aí que o 5 m aparece. Na **Baixa** (até z17) o 5 m só muda a altura do chão onde se
  pisa e onde nascem as árvores, não a malha.
* O resíduo é calculado em faixas de 128 linhas, cedendo a vez entre elas (o de 5 m inteiro levava ~22 ms no PC, o que
  num celular vira um engasgo). Mesmo resultado, testado.
* Trocar o modo descarta o detalhe guardado; as malhas voltam à base e o detalhe novo chega como numa viagem. As malhas
  já montadas pedem o detalhe novo uma vez (`fineAgain`); sem troca, nada disso roda.
* Textura, vegetação, sombra, distância de visão: nada muda entre os modos.

## Precisão (mesmo trecho)

Perfis de 1 km na direção da câmera (três linhas paralelas, a cada 2 m), contra o próprio laser em 1,2 m (Mapterhorn
z16). A referência **não é independente** (é o mesmo levantamento em resolução maior); swisstopo e USGS não são
acessíveis daqui.

| Trecho | base 19 m | 10 m | 5 m |
|---|---|---|---|
| Gornergrat (Zermatt), RMSE | 2,0 m | 1,1 m | **0,6 m** |
| Gornergrat, erro máx | 11,0 m | 8,0 m | 6,5 m |
| El Capitan (Yosemite), RMSE | 18,1 m | 12,4 m | **4,5 m** |
| El Capitan, erro máx | 322 m | 246 m | 99 m |

O ganho grande é em paredão (El Capitan: o pé e o topo da parede ficam no lugar certo). Em encosta comum o ganho existe,
mas é de meio metro.

Script: `relevo5m/perfil.py`; medição `relevo5m/m5.mjs` (resultados em `m5-10m.json` e `m5-5m.json`), figura `perfis-10m-5m.png`.

## Custo (mesma câmera, mesma configuração visual)

Celular **simulado**: Chromium com tela de celular deitado (915×412, toque, pixel 2×), qualidade Média travada,
renderização por software (SwiftShader, sem placa de vídeo). Cada modo num navegador novo, sem cache.

| | Gornergrat 10 m | Gornergrat 5 m | El Capitan 10 m | El Capitan 5 m |
|---|---|---|---|---|
| tiles finos baixados | 4 × z13 | 16 × z14 | 6 × z13 | 24 × z14 |
| dados do relevo fino | 0,61 MB | 2,54 MB | 0,86 MB | 3,51 MB |
| dados da sessão inteira | 23,8 MB | 25,7 MB (+8%) | 23,4 MB | 26,0 MB (+11%) |
| dados em 12 s de voo baixo | 1,05 MB | 1,04 MB | 2,32 MB | 3,16 MB |
| memória do detalhe (4 tiles) | 2 MB | 8 MB | 2 MB | 8 MB |
| memória do detalhe (máx., 8 tiles) | 4 MB | 16 MB | 4 MB | 16 MB |
| heap JS depois de coleta | 16,4 MB | 16,3 MB | 27,8 MB | 28,9 MB |
| triângulos do chão | 290 mil | 337 mil (+16%) | 226 mil | 252 mil (+12%) |
| triângulos desenhados no quadro | 500 mil | 551 mil (+10%) | 596 mil | 636 mil (+7%) |
| malhas z18 com passo de 5 m | 0 de 31 | 31 de 31 | 0 de 17 | 17 de 17 |
| tempo até o relevo assentar | 224 s | 223 s | 261 s | 261 s |
| quadro (mediana / p95), parado | 1328 / 2009 ms | 1373 / 1572 ms | 2296 / 2656 ms | 2372 / 3244 ms |
| quadro (mediana / p95), voando | 1620 / 1923 ms | 1655 / 1832 ms | 2428 / 4783 ms | 2641 / 4603 ms |

Cálculo do resíduo (Node, PC): 10 m 6,9 ms por tile; 5 m 22,4 ms por tile (agora repartido em 8 faixas de ~2,8 ms).

Leitura honesta:

* **Dados**: o relevo fino custa ~4× (é o esperado: 4 tiles no lugar de 1). Na sessão inteira, +8 a +11%, porque as
  fotos de satélite dominam (~12 MB).
* **Memória**: +6 MB com 4 tiles, até +12 MB no máximo (8 tiles guardados). O heap JS não mostra porque o detalhe fica
  em buffers fora dele.
* **Tempo de carregamento e fluidez**: no navegador simulado não deu diferença mensurável; o tempo é dominado pela
  renderização por software (menos de 1 quadro por segundo nos dois modos). **Esses números de quadro não valem para um
  celular de verdade.** O que muda de fato para a placa de vídeo é +7 a +16% de triângulos.
* **Visual**: nas fotos com a mesma câmera (El Capitan de frente e do topo; `elcap-*-10m-cima-5m-baixo.jpg`) a diferença
  é pequena a olho. O ganho medido nos perfis é real, mas no celular, com a malha de 5 m só nos ~200 m em volta, ele
  aparece pouco.
* Não foi possível testar num Android real daqui.

## Teste da prévia montada (`anim/smoke10.mjs`)

Abre `/teste-relevo-5m/`: sem erro na tela, botão em "10 m" e modo 1. Zermatt em 10 m pronto; toque no botão → "5 m",
escolha guardada; Zermatt em 5 m com os 4 tiles em 1024 (16 × z14). São Paulo: 4 tiles sem detalhe (sem laser). Toque de
novo → "10 m". No Brasil o modo 5 m faz 4 pedidos que voltam 404 (17 bytes cada) antes do z13, que também não existe.

## O que ficou sem confirmar

* Fluidez e aquecimento num celular de verdade (por isso o botão: para o teste no Android).
* Referência independente (swisstopo / USGS 3DEP) para os perfis.
* Nos lugares em que só parte dos filhos z14 existe (beira da cobertura nacional), o tile volta para 10 m inteiro.
