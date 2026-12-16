# Rios, lagos e lagoas · largura e encaixe da água

## Regra (vale para o mundo todo)

Ponto a ponto de cada rio, canal ou córrego que no mapa é só uma linha ([`src/riverWidth.js`](../../../src/riverWidth.js)):

1. **Contorno mapeado** (o rio já tem o polígono da água): as margens são as do mapa e nada muda ali.
2. **Largura registrada** no OpenStreetMap (`width`): buscada no Overpass por região de ~20 km (o mesmo serviço que o
   jogo já usa para os prédios), vale no trecho daquela via (mesmo nome, até ~20 m de distância).
3. **Estimada** pelo tipo e pelo porte, quando não há nenhum dos dois. Porte = menor zoom em que o rio já aparece no
   mapa (OpenMapTiles, os mesmos tiles do jogo):

| Tipo / porte | Exemplo | Antes | Agora |
|---|---|---|---|
| rio do zoom 6 (principais do continente) | Río Beni, Rio das Velhas | 10 m | **80 m** |
| rio do zoom 8 | Rio Poti, Aare, Isar | 10 m | **50 m** |
| rio com nome do zoom 9 | Río Biata, Rio Corumbataí, Rio Barigui | 10 m | **25 m** |
| rio com nome que só aparece de perto | ribeirões | 10 m | **14 m** |
| rio sem nome | | 10 m | 10 m |
| canal | | 8 m | **12 m** |
| córrego | | 2,6 m | **3 m** |

Rio intermitente continua de fora (como antes). O jogo conta quantos pontos vieram de cada origem
(`world.riverSrc = { contorno, registrada, estimada }`).

### De onde vieram os números (o que é dado e o que é estimativa)

* **Dado (medido):** largura de ~240 rios em 66 regiões do mundo que **têm o contorno mapeado**, medida no polígono, só
  no eixo do rio (descarta braço e afluente): [`rios/calib4.py`](rios/calib4.py), dados em `rios/calib4.jsonl`.
  Medianas: zoom 6 = 324 m (p10 61); zoom 8 = 108 m (p10 46); só no 9 = 43 m (p25 20); com nome só de perto = 28 m
  (p25 15); canal = 23 m (p25 12).
* **Estimativa (escolha):** onde o rio é só uma linha, ninguém desenhou as margens, e quase sempre ele é mais estreito do
  que nos trechos com contorno. Por isso cada valor fica perto do p10–p25 da sua faixa, não na mediana.
* **Conferência com foto de satélite (Esri World Imagery), só linha no mapa:**

| Rio | Porte | Foto | Estimado |
|---|---|---|---|
| Río Biata (Bolívia, o trecho do problema) | zoom 9 | 35–45 m | 25 m (era 10) |
| Rio Candeias (RO), trecho em linha | zoom 9 | ~70 m | 25 m (era 10) |
| Rio Corumbataí (SP) | zoom 9 | 10–15 m | 25 m (era 10) |
| Rio Barigui (Curitiba) | zoom 9 | 12–16 m | 25 m (era 10) |

  O zoom 9 junta rios de 12 a 70 m: a estimativa erra para os dois lados, mas fica mais perto que os 10 m de antes
  nos rios da Amazônia e no máximo 2× nos estreitos. Largura registrada no OSM corrige onde existir; no Brasil ela é rara.
* **Larguras registradas no jogo:** o servidor principal do Overpass não responde daqui e o reserva estava com defeito
  no banco dele no dia do teste. O caminho foi confirmado com uma resposta simulada (Río Biata com `width=42`): o jogo
  pediu 1 região, aplicou 42 m nos 120 pontos do rio e contou `registrada: 120`.

## Água que aparece de verdade

Antes, a faixa de água dos rios em linha ficava **quase toda embaixo do relevo** (o relevo de satélite não desce até a
água num leito estreito): no Río Biata 39 % da água ficava empatada ou abaixo do chão, e o jogador via a foto marrom
do rio com retalhos de água. Agora o relevo desce embaixo da faixa (como já acontecia nos lagos), com estas regras:

* faixa rebaixada = largura do rio + 1 pixel do relevo de cada lado (senão a malha corta a margem da água), no máximo
  8 m; só a faixa do rio é água (pintar a faixa rebaixada inteira deixava o rio 2–3× mais largo: corrigido antes da
  entrega);
* fica de fora: córrego, cidade (casa a menos de ~40 m), perto de rua sem ponte (a rua ficaria no ar);
* o nível de cada pedaço é calculado uma vez e guardado com o tile (como o dos lagos), para não afundar a cada volta.

Sonda no jogo (água a até 400 m do jogador; "escondida" = chão da malha acima da água):

| Rio | Água escondida antes → depois | Mais de 1 m abaixo do chão antes → depois |
|---|---|---|
| Río Biata (Bolívia, só linha) | 33 % → **0 %** | 1 % → 0 % |
| Rio Corumbataí (SP, linha e contorno) | 70 % → **11 %** | 24 % → 3 % |
| Rio Candeias (RO, linha e contorno) | 44 % → **29 %** | 20 % → 20 % (trecho junto de rua, que fica de fora) |

Fotos antes/depois: `rios-*.png` na entrega (inclui vistas de cima do Biata e do Corumbataí). Rio com contorno
(Rio Piracicaba): igual a antes.

## Lagos e lagoas

Contornos preservados (nada mudou na geometria dos lagos). Conferido em 9 margens, com a câmera a ~20 m da água:
Lagoa Rodrigo de Freitas, Pampulha (barragem), Paranoá, Guarapiranga (duas margens), Lagoa da Conceição, lagoas do
aeroporto de Porto Alegre, Braies e Como. Sem água subindo barranco, sem manchas pretas e sem buracos nas fotos.
As lagoas intermitentes perto do aeroporto de Porto Alegre continuam com água (clima úmido); nenhum lago é criado pela
cor da foto.

Sonda da beira (pontos a 5 m dentro e fora do contorno):

| Lago | Água no ar > 0,5 m | > 2 m | Chão cobre a água na beira |
|---|---|---|---|
| Rodrigo de Freitas | 7 % | 0 | 79 % |
| Pampulha | 2 % | 0 | 79 % |
| Paranoá | 0 | 0 | 59 % |
| Guarapiranga (relevo atual) | 24 % | 0 | 50 % |
| Guarapiranga (ANADEM misto) | 24 % | 0 | 54 % |
| Lagoa da Conceição | 0 | 0 | 100 % |
| Aeroporto POA | 36 % | 0 | 40 % |
| Braies | 26 % | 0 | 37 % |
| Como | 0 | 0 | 29 % |

"Chão cobre a água na beira" é o normal de uma margem (o chão sobe para fora d'água). "Água no ar" é a beira da água até
0,7 m acima do chão logo fora do contorno (a água fica 0,7 m acima do ponto mais baixo da margem, regra antiga): não
aparece de cima, nunca passa de 2 m e **não foi mexida** — mudar o nível de todos os lagos sem um defeito visível seria
arriscar manchas pretas no meio deles. Fica anotado como pendência.

Onde a fonte do relevo muda (ANADEM misto em São Paulo), a Guarapiranga foi conferida de novo: mesmo encaixe (tabela
acima e fotos).
