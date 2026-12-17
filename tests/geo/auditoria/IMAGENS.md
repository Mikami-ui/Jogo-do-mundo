# Auditoria das imagens de satélite (17/12/2026)

Esta auditoria verificou o seguinte:

- de quando é a foto e com que nitidez;
- até que zoom existe foto de verdade;
- onde o servidor manda o quadro "sem dados";
- se as ruas do jogo caem em cima das ruas da foto;
- nuvens e emendas;
- Esri × Sentinel-2;
- como fica no jogo.

Nada foi mudado no jogo. As correções propostas estão no fim e esperam aprovação.

Os scripts, dados e figuras estão em `imagens/`:

| Arquivo | O que faz |
|---|---|
| `meta.py` → `meta.json` | Data, resolução, precisão e satélite da foto (consulta "identify" do próprio serviço da Esri); até que zoom há foto; resposta do Sentinel-2 |
| `sem_dados.py` → `sem-dados.json` | Onde a Esri devolve o quadro "Map data not yet available" (zooms 12–18) |
| `alinhamento.py` → `alinhamento.json`, `figs/alinhamento-*.jpg` | Ruas do jogo × ruas da foto |
| `contato.py` → `figs/contato-*.jpg` | Esri × Sentinel-2 2020 (o do jogo) × Sentinel-2 2025 |
| `figs/sem-dados-*.jpg`, `figs/jogo-*.jpg` | Capturas dentro do jogo (celular deitado simulado, qualidade média, como no celular) |

## Resumo

1. **As fotos são boas e recentes nas cidades.** A data mediana é de 1,3 anos atrás, a resolução é de 0,1 a 0,5 m e há foto até o zoom 19. As exceções são:
   - Belém: 2023;
   - Grand Canyon: 2021;
   - Pantanal (Poconé): 2021.
2. **No interior, a foto vai até o zoom 17.** Isso vale para mata, Pantanal, Caatinga, Chapada, Bonito, Saara e Cruzeiro do Sul (cidade de 90 mil habitantes). O jogo já trata isso: no zoom 18 ele reconhece o quadro "sem dados" e usa o 17.
3. **Defeito encontrado:** nos zooms 12–17 o jogo aceita o quadro "sem dados" como se fosse foto. Onde a Esri não tem foto, o chão perto do jogador vira a cor cinza-bege desse quadro:
   - a **Groenlândia inteira** (inclusive Nuuk, Ilulissat e Kangerlussuaq);
   - a **Antártida**;
   - o **mar aberto** (a partir de algumas dezenas de km da costa);
   - ilhotas como São Pedro e São Paulo.

   No mar, o resultado é um mar cinza-azulado e apagado no lugar do azul da foto. A proposta de correção está no fim.
4. **As ruas do jogo caem em cima das ruas da foto.** Foram conferidas 19 cidades em recortes 1:1 com régua de 10 m. Em todas, o desvio visível é de poucos metros, dentro da largura da rua.
5. **O Sentinel-2 do jogo é o mosaico de 2020.** O de 2025 existe, tem a mesma licença e é visivelmente mais nítido e com menos névoa (Belém, Manaus, Lagos). De perto, o Sentinel-2 é borrado por natureza (10 m). A Esri continua sendo a escolha certa como padrão.
6. **Nuvens e emendas da Esri aparecem em poucos lugares.** Exemplos:
   - nuvens na Chapada dos Veadeiros;
   - nuvem e emenda na baía de Belém;
   - emenda de cor no Malawi;
   - retalhos em Bonito.

   Não dá para corrigir do nosso lado sem trocar de fonte.

## 1. Data, resolução e precisão (Esri, 33 lugares)

A consulta é o `identify` do serviço World Imagery, que diz qual foto aparece em cada ponto no zoom mais alto. Colunas da tabela:

- **Precisão:** erro de posição declarado pela própria Esri (CE90).
- **Último zoom:** o último zoom em que o tile não é o quadro "sem dados".

| Lugar | Data da foto | Idade (anos) | Resolução (m) | Precisão (m) | Satélite/fonte | Último zoom com foto |
|---|---|---|---|---|---|---|
| São Paulo, Av. Paulista | 29/06/2025 | 1.5 | 0.5 | 8.47 | WV02 (Vantor) | 19 |
| Rio, Copacabana | 25/05/2025 | 1.6 | 0.34 | 8.47 | LG04 (Vantor) | 19 |
| Brasília, Esplanada | 10/10/2025 | 1.2 | 0.31 | 8.47 | WV03 (Vantor) | 19 |
| Belém, Ver-o-Peso | 20/07/2023 | 3.4 | 0.5 | 5.0 | WV02 (Vantor) | 19 |
| Manaus, Teatro Amazonas | 04/03/2026 | 0.8 | 0.34 | 8.47 | LG04 (Vantor) | 19 |
| Porto Alegre, centro | 05/12/2025 | 1.0 | 0.34 | 8.47 | LG01 (Vantor) | 19 |
| Recife, Boa Viagem | 04/03/2025 | 1.8 | 0.5 | 8.47 | WV02 (Vantor) | 19 |
| Salvador, Pelourinho | 09/02/2026 | 0.9 | 0.34 | 8.47 | LG01 (Vantor) | 19 |
| Curitiba, centro | 03/01/2026 | 1.0 | 0.46 | 8.47 | GE01 (Vantor) | 19 |
| Fortaleza, Beira-Mar | 19/09/2025 | 1.2 | 0.46 | 8.47 | GE01 (Vantor) | 19 |
| Cruzeiro do Sul (AC) | 11/07/2025 | 1.4 | 0.34 | 5.0 | LG02 (Vantor) | 17 |
| Amazônia, Humaitá (mata) | 10/07/2024 | 2.4 | 0.31 | 5.0 | WV03 (Vantor) | 17 |
| Pantanal, Poconé | 03/04/2021 | 5.7 | 0.5 | 5.0 | WV02 (Vantor) | 17 |
| Caatinga (BA) | 05/11/2025 | 1.1 | 0.34 | 5.0 | LG01 (Vantor) | 17 |
| Chapada dos Veadeiros | 04/03/2025 | 1.8 | 0.34 | 5.0 | LG01 (Vantor) | 17 |
| Fernando de Noronha | 17/12/2025 | 1.0 | 0.31 | 5.0 | WV03 (Vantor) | 18 |
| Bonito (MS) | 20/01/2026 | 0.9 | 0.34 | 5.0 | LG02 (Vantor) | 17 |
| Nova York, Times Square | 14/03/2024 | 2.8 | 0.15 | 0.6 | Ortofoto da cidade de Nova York | 19 |
| Paris, Torre Eiffel | 12/04/2025 | 1.7 | 0.46 | 8.47 | GE01 (Vantor) | 19 |
| Tóquio, Shibuya | 10/11/2025 | 1.1 | 0.5 | 8.47 | WV02 (Vantor) | 19 |
| Zermatt (Alpes) | 20/08/2023 | 3.3 | 0.1 | 0.15 | SWISSIMAGE 10 cm (swisstopo) | 19 |
| Grand Canyon | 13/11/2021 | 5.1 | 0.5 | 8.47 | WV02 (Vantor) | 19 |
| Saara (Argélia) | 15/01/2026 | 0.9 | 0.34 | 5.0 | LG02 (Vantor) | 17 |
| Lagos (Nigéria) | 15/05/2025 | 1.6 | 0.34 | 8.47 | LG04 (Vantor) | 19 |
| Mumbai | 11/11/2025 | 1.1 | 0.5 | 8.47 | WV02 (Vantor) | 19 |
| Sydney, Ópera | 02/10/2025 | 1.2 | 0.31 | 8.47 | WV03 (Vantor) | 19 |
| Reykjavík | 04/05/2026 | 0.6 | 0.31 | 8.47 | WV03 (Vantor) | 19 |
| Everest, acampamento base | 07/11/2025 | 1.1 | 0.34 | 8.47 | LG05 (Vantor) | 19 |
| Buenos Aires | 20/01/2026 | 0.9 | 0.34 | 8.47 | LG06 (Vantor) | 19 |
| Cidade do México | 24/02/2025 | 1.8 | 0.5 | 8.47 | WV02 (Vantor) | 19 |
| Gizé, pirâmides | 17/04/2025 | 1.7 | 0.5 | 8.47 | WV02 (Vantor) | 19 |
| Malawi (rural) | 14/08/2025 | 1.3 | 0.34 | 5.0 | LG02 (Vantor) | 18 |
| Nuuk (Groenlândia) | 08/09/2012 | 14.3 | 0.5 | — | WV02 (Vantor) | 13 |

Como ler a tabela:

- **Satélites:** "WV", "LG" e "GE" são WorldView, Legion e GeoEye da Vantor (antiga Maxar).
- **Fotos aéreas oficiais:** Nova York e a Suíça usam fotos aéreas oficiais, muito mais precisas.
- **Precisão:** "8,47 m" é a precisão declarada padrão da Esri para mosaicos de satélite. Na prática, o desvio medido contra as ruas é bem menor (seção 3).
- **Data:** é a da foto de zoom alto. De longe (zooms baixos), a Esri usa mosaicos mais antigos e de outra fonte, como em Nuuk, onde só há a camada de 2012 até o zoom 13.

## 2. Onde não há foto: o quadro "sem dados"

Onde não tem foto, a Esri responde com um tile cinza escrito "Map data not yet available". Ele tem sempre os mesmos 2521 bytes (md5 `f27d9de7f8…`) em qualquer zoom. O jogo descarta esse tile só nos zooms 18–19 (`src/terrain.js`: `fetchBitmap(…, z >= 18 ? placeholder : 0)`, que usa o tamanho mínimo de 3600 bytes). Nos zooms menores, o tamanho não serve, porque tile verdadeiro de água pode ter só 700 bytes (Lagoa dos Patos).

Resultado de `sem_dados.py`:

| Situação | Lugares | Primeiro zoom "sem dados" |
|---|---|---|
| Interior, ilhas oceânicas, planaltos | Svalbard, Ellesmere, Tibete, Geórgia do Sul, Kerguelen, Tristão da Cunha, Trindade (BR), Titicaca, Rio Amazonas em Óbidos | 18 (o jogo já trata) |
| Foto até o 18 | Islândia, Barrow, Yakutsk, K2, Atol das Rocas, Lagoa dos Patos, mar a 5 km de Copacabana | — |
| **Groenlândia** | gelo central, Nuuk, Ilulissat, Kangerlussuaq | **14** |
| **Antártida** | Península, McMurdo | **14** |
| **Polo Sul** | | **12** |
| **Mar aberto** | 60 km de Cabo Frio, Pacífico | **14** |
| **Ilhotas** | São Pedro e São Paulo | **14** |

**No jogo:** em Nuuk, com qualidade média (a do celular), o jogo baixou 188 quadros "sem dados" dos zooms 14–17 e os usou como foto. As capturas mostram o efeito:

- `figs/sem-dados-nuuk.jpg`: à esquerda o jogo de hoje, com o chão liso cinza-bege. À direita, o mesmo lugar tratando o quadro como falta: aparece o relevo com a cor da foto de zoom 13. A opção "Chão de perto: Cores lisas" (padrão) não esconde o problema, porque a cor lisa também é tirada da foto.
- `figs/sem-dados-mcmurdo.jpg`: na Antártida acontece o mesmo; com o quadro tratado, a neve ganha sombreado.
- `figs/sem-dados-mar.jpg`: no mar aberto, o jogo hoje mostra um mar cinza-azulado apagado. Só bloquear o quadro deixa o mar azul ao longe. Perto do jogador, porém, sobra **um quadrado escuro sem foto nenhuma**. Isso acontece porque o pedaço de chão de zoom 18 desiste depois de descer 4 zooms (tenta 18, 17, 16, 15 e 14). Quando nenhum deles tem foto, ele monta sem foto, em vez de usar a do pedaço maior que já está carregada. Os pedaços de zoom 17 chegam ao 13 e ficam com foto. Por isso só o quadrado mais perto fica escuro.

**Correção proposta (não aplicada).** São duas partes, e as duas são necessárias:

1. Reconhecer o quadro "sem dados" em qualquer zoom pelo conteúdo, não só pelo tamanho. O jogo veria o tamanho exato de 2521 bytes e conferiria os bytes, o que é barato. Depois trataria o quadro como falta permanente, como já faz no zoom 18.
2. Quando todos os zooms falharem, o pedaço de chão usa a foto de um pedaço maior que já está carregada (`borrowTex`, que já existe no código para outra situação), em vez de ficar sem foto.

Com isso:

- a Groenlândia e a Antártida ficam com a foto de zoom 13 (perto do Polo Sul, com a de zoom menor);
- o mar aberto fica azul e sem quadrado.

Isso não mexe no minimapa, no globo, nas nuvens nem na água fora desse caso.

## 3. As ruas do jogo caem em cima das ruas da foto?

**Método.** `alinhamento.py` faz o seguinte:

- pega a foto Esri no zoom 18, com uns 600 m de lado e 0,3–0,6 m por pixel;
- pega as ruas pela **mesma fonte do jogo** (OpenFreeMap, zoom 14, camada `transportation`, sem túneis), com a largura de cada classe;
- procura o deslocamento, até 30 m, que melhor encaixa as ruas no "escuro" da foto.

Um autoteste confere a conta: a própria máscara deslocada 10 px a leste e 5 px ao sul tem de dar exatamente esse desvio, e deu nas 19 cidades. O Overpass, servidor do OpenStreetMap, estava fora do ar na hora; o OpenFreeMap é o que o jogo usa de qualquer jeito.

**O número automático é só indicativo.** A mediana deu 5 m e o desvio ficou abaixo de 6 m em 10 de 19 cidades. Nas outras, ele erra por motivos conhecidos:

- a sombra de prédio também é escura;
- prédio alto aparece inclinado na foto;
- em Lagos as ruas são claras;
- a grade de quarteirões de Buenos Aires se repete.

Curitiba (25 m), Nova York (13 m) e Buenos Aires (30 m) foram conferidas de perto e estão alinhadas. Por isso **o veredito é visual.** Nas folhas `figs/alinhamento-1..4.jpg`, a linha central das ruas do jogo aparece em vermelho, num recorte 1:1 com régua de 10 m. Nas 19 cidades com foto no zoom 18, a linha cai dentro da rua e o desvio visível é de poucos metros. Nenhuma cidade mostrou ruas do jogo correndo sobre quarteirões.

Cruzeiro do Sul (AC) não tem foto no zoom 18 (4 × 4 tiles "sem dados"), e o jogo usa o 17 ali.

**O que aparece de verdade no jogo** é outra coisa: a **inclinação dos prédios altos** na foto. A foto de satélite é tirada um pouco de lado. Por isso o telhado de um prédio alto aparece deslocado vários metros da base (Paulista, Curitiba, Tóquio, Nova York). O prédio 3D do jogo fica na base certa (o contorno do OpenStreetMap). Com "Chão de perto: Foto", porém, o telhado fotografado aparece no chão ao lado dele. A opção padrão "Cores lisas" evita isso perto do jogador (`figs/jogo-foto-x-cores.jpg`).

## 4. Nuvens, emendas e Sentinel-2 2020 × 2025

As folhas de contato `figs/contato-1..3.jpg` cobrem 12 lugares com uns 7 km de lado no zoom 14. Cada linha mostra Esri, Sentinel-2 2020 (o do jogo) e Sentinel-2 2025.

**Esri:**

- **Nuvens com sombra:** Chapada dos Veadeiros (Alto Paraíso), baía de Belém e uma mancha escura no rio em Cruzeiro do Sul. O jogo já tem um filtro de nuvem no chão, que troca mancha branca e neutra pela foto do zoom anterior quando o entorno é vegetação. Ele não pega nuvem sobre água nem sombra de nuvem.
- **Emendas entre fotos de datas diferentes:** Malawi (corte vertical de cor), Bonito (retalhos), Humaitá (leve) e a água da baía de Belém.
- **Estação do ano:** a Caatinga está na seca (marrom e branco), enquanto o Sentinel-2 está mais verde. As duas são reais, de épocas diferentes.

**Sentinel-2:**

- **2025 × 2020:** o 2025 é mais nítido e tem mais contraste. O de 2020 tem névoa clara em Belém, Manaus e, principalmente, Lagos (poeira do harmatão). O 2025 também mostra mudanças reais, como o meandro do rio em Cruzeiro do Sul e a expansão urbana.
- **Disponibilidade:** os anos de 2017 a 2025 existem no mesmo servidor (`tiles.maps.eox.at`), até o zoom 17. A EOX publica os anos a partir de 2018 com a mesma licença do 2020 (CC BY-NC-SA 4.0, a condição que o jogo já segue); vale conferir na página da EOX antes de trocar.
- **Trocar 2020 → 2025 seria mudar uma linha.** O cuidado é que o **globo do menu usa a mesma URL** (`src/globe.js` lê `IMAGERY[src].url`). Para não mexer no globo, ele teria de continuar apontando para o 2020.
- **No jogo** (`figs/jogo-esri-x-s2.jpg`), o Sentinel-2 é muito borrado perto do chão, porque tem 10 m por pixel e vai só até o zoom 15. Ele serve para quem prefere cores sem nuvem de longe. A **Esri continua sendo o padrão certo.**

## 5. Celular e opções que mudam o que se vê

- **Zoom máximo:** o celular (qualidade média) usa a foto até o zoom 18, com 0,6 m por pixel. A qualidade baixa usa até o 17 e só a alta usa o 19. Nas cidades há foto real no 19, mas a diferença do 18 para o 19 só aparece rente ao chão.
- **Chão de perto:** o padrão "Cores lisas" troca a foto por cores lisas até 1,5 km e volta à foto a partir de 5 km. Com "Foto", a cidade fica mais detalhada, mas aparecem os telhados inclinados da seção 3 e a sombra fotografada dos prédios.

## Recomendações (em ordem)

1. **Corrigir o quadro "sem dados" nos zooms 12–17**, com as duas partes da seção 2. É defeito de verdade e aparece na Groenlândia inteira, na Antártida e no mar aberto. Precisa de teste novo, build e conferência no jogo antes de publicar.
2. **Opcional:** passar o Sentinel-2 de 2020 para 2025 só no chão, mantendo o globo do menu no 2020.
3. **Sem ação nossa:**
   - datas antigas em poucos lugares (Belém 2023, Pantanal e Grand Canyon 2021), porque a Esri atualiza sozinha e o jogo pega a nova automaticamente;
   - nuvens e emendas pontuais;
   - inclinação dos prédios na foto.

## Correção e nova opção (17/12/2026, ramo de desenvolvimento e prévia `/teste-imagens/`)

Pedido: manter as duas opções de antes, corrigir o defeito e acrescentar uma terceira opção com o Sentinel-2 onde a Esri não tem foto.

- **Esri:** o quadro "sem dados" agora é reconhecido em qualquer zoom, pelo tamanho exato e pela soma dos bytes (`isBlankTile`). Quando nenhum zoom tentado tem foto, o pedaço usa a foto já carregada do ancestral mais próximo. Se um ancestral mais próximo ganhar foto depois, ele troca por ela. Onde a Esri tem foto, nada muda: Manaus ficou idêntica pixel a pixel antes e depois.
- **Sentinel-2:** sem mudança (mosaico de 2020).
- **Esri + Sentinel-2 (nova):** é a Esri e, onde ela não tem foto, o Sentinel-2 de 2025 no mesmo tile, até o zoom 15.
  - O servidor manda um quadro de uma cor só onde nem o Sentinel-2 tem foto: PNG de 116 bytes, ou JPEG azul liso de 671 bytes no oceano. Esse quadro conta como falta, e vale a Esri de longe.
  - O globo do menu continua com a Esri.
  - O crédito do Sentinel-2 aparece junto com o da Esri.
- **No jogo (celular deitado simulado, qualidade média):**
  - Nuuk e McMurdo ganharam relevo e foto, sem o chão liso. Em Nuuk, a opção mista mostra mais detalhe das rochas.
  - O mar aberto (Cabo Frio, Pacífico) ficou azul, sem o cinza e sem quadrado escuro, nas duas opções.
  - Cruzeiro do Sul continua usando o zoom 17.
  - A escolha fica salva depois de recarregar.
- **Testes:** `tests/geo/imagens.test.mjs`, com 9 testes que usam o quadro real da Esri (`imagens/esri-sem-dados.jpg`).

## Pentágono e Parobé (17/12/2026, ramo de desenvolvimento e prévia `/teste-imagens/`)

O pedido veio com quatro capturas do jogo: o Pentágono e Pentagon City (Washington), e Parobé (RS).

![Antes e depois no Pentágono](imagens/figs/pentagono-antes-depois.jpg)

### Água falsa nas sombras

- **Causa:** uma regra antiga do chão dizia que pixel azul-escuro na foto, abaixo de 12 m de altitude, é água. Ela foi feita para o mar e as lagoas que o relevo marca 1–4 m acima de zero.
  - A sombra dos prédios também é azul-escura, porque só o céu azul ilumina a sombra.
  - Em Washington, que fica a 5–15 m de altitude, isso virava lagoa no meio da cidade.
- **Medida** (`imagens/agua-foto.py`, fotos reais da Esri no zoom 18):
  - Áreas pegas pela regra antiga: 28% de Crystal City, 16% de Pentagon City e 9% do Pentágono.
  - Essas sombras são quase pretas (luminância linear mediana 0,0005), com o azul estourado sobre o verde pelo ruído do JPEG.
  - O mar e as baías são mais claros (0,02–0,08) e azul-esverdeados.
- **Correção** (`AGUA_FOTO` e `fotoAgua` em `src/terrain.js`; os mesmos números no shader e no teste): o pixel azul-escuro só vira água se:
  - não for quase preto;
  - o azul não estourar o verde;
  - a média de ~32 m em volta (o mipmap da foto) também for azul-escura.

  A sombra se mistura com os telhados e o asfalto claros na média e deixa de ser azul.
- **Resultado:**

  | Lugar | Regra antiga | Regra nova |
  |---|---:|---:|
  | Crystal City | 28,3% | 0,2% |
  | Pentagon City | 16,3% | 0,1% |
  | Pentágono | 9,0% | 0,1% |
  | Centro de Miami | 2,4% | 0,4% |
  | Mar de Copacabana | 91,8% | 91,7% |
  | Baía de Biscayne | 62,5% | 58,6% |
  | Mar aberto (Recife) | 100% | 100% |
  | Baía de Sepetiba | 100% | 100% |

- **Jogador:** o teste de "nadar ou não" antes de o mapa de água chegar usava a mesma regra antiga. Agora usa a nova (`photoWaterAt`). No jogo dá 0,1% de "água" em Crystal City e Pentagon City e 100% no mar de Copacabana e em Sepetiba.

### Pentágono só com lajes finas

- **Causa:** no Overture, o Pentágono é um contorno marcado "tem partes" (`has_parts`), e o jogo desenha só as partes. As únicas partes no mapa são as cumeeiras do telhado, de 23 a 25 m. O corpo do prédio sumia, e sobravam lajes de 2 m voando, com as árvores da foto no lugar dos telhados.
- **Correção** (`partFloors` em `src/world.js`): se nenhuma parte dentro do contorno chega ao chão, o contorno entra do chão até a base da parte mais baixa. No Pentágono isso vai de 0 a 23 m, com os 42 pátios internos.
  - Prédio com parte no chão fica como antes, como a lanchonete do pátio.
  - Contorno sem parte dentro da célula também fica como antes.
- **Árvores:** dentro do prédio continuam proibidas. No pátio interno (furo do contorno) agora podem nascer, e o jardim central do Pentágono mantém as árvores.
- **Teste:** `tests/geo/predios.test.mjs`, com o recorte real do Overture (`imagens/pentagono-overture.json`, release 2026-12-16) e casos sintéticos.

### O que não mudou

- **Pilar marrom debaixo do jogador (Pentagon City, 178 m):** não se reproduziu. Procurei pico isolado no chão com:
  - grade de 2–3 m em seis pontos;
  - um voo pela rota Pentágono → Pentagon City → Crystal City;
  - relevo de 5 m e de 10 m.

  Não houve nenhum pico (máximo de 20 m), nem pico de mapa (`mountain_peak`) por perto.
- **Parobé, foto borrada:** é o limite da fonte. A Esri tem ali a foto Vivid de 2025 (0,31 m), mas o serviço só vai até o zoom 18, com cerca de 0,5 m por pixel; no 19 devolve o quadro "sem dados". A 20–60 m do chão, a foto aparece ampliada 15 vezes ou mais na tela e fica borrada. O jogo já usa o zoom 18 ali, em todos os pedaços em volta.
- **Parobé, casas sem 3D:** o galpão em L ao lado da RS-239 não está no OpenStreetMap nem nas detecções do Microsoft e do Google no Overture. Perto dele só há barracos de 11–18 m² detectados por satélite. Sem contorno não há como levantar o prédio. Mapear o galpão no OpenStreetMap o traria para o jogo quando o OpenFreeMap e o Overture forem atualizados.
- **Testes:** 128 de 128, incluindo os novos de água pela foto e de prédios com partes.

## Água × sombra no mundo todo e o Pentágono na lista (17/12/2026, ramo de desenvolvimento e prévia `/teste-imagens/`)

### Varredura de 91 lugares

- **O que mede** (`imagens/agua-mundo.py`, saída `agua-mundo.json`):
  - foto Esri no zoom 18, 4 × 4 tiles (~500 m) por lugar;
  - só o chão abaixo de 12 m (onde a regra age), pelo relevo do jogo (Mapterhorn z13, Terrarium onde ele não tem);
  - só fora da água do mapa (OSM, camada `water` do z14 do OpenFreeMap). Ali o jogo já pinta água sem olhar a foto; o que a regra pinta fora disso é a mancha azul em terra.
- **Lugares:**
  - 57 centros de cidade baixa com prédio alto, nas Américas, Europa, Oriente Médio, Ásia, Oceania e África;
  - 10 superfícies escuras: placas solares, estufas, mangue, lava, sombra de morro e de penhasco;
  - 24 águas: mar, baía, lagoa, canal e rio.
- **Resultado com a regra do Pentágono (pixel + ~32 m):** a média das cidades caiu de 3,41% para 0,50%. Ainda sobravam manchas nos centros de arranha-céus, onde a sombra é tão larga que a área de 32 m inteira fica azul-escura:

  | Lugar | Regra antiga | Regra do Pentágono |
  |---|---:|---:|
  | Tóquio (Shiodome) | 7,4% | 3,2% |
  | Jacarta (Sudirman) | 15,1% | 3,8% |
  | Fort Lauderdale | 9,8% | 2,3% |
  | Osaka (Umeda) | 6,1% | 2,2% |
  | Miami (Brickell) | 4,5% | 1,3% |

  Canary Wharf e Hamburgo também apareciam, mas parte do que sobrava ali era a borda de cais e canal.

### Correção: a média de ~128 m também tem de ser azul

- **Regra** (`AGUA_FOTO.lgUp`/`lgBR` em `src/terrain.js`): além do pixel e da média de ~32 m, a média de ~128 m (dois níveis de mipmap acima) tem de ter azul > 1,3 × vermelho.
  - Nessa escala, a sombra do arranha-céu já se mistura com telhado e rua e deixa de ser azul.
  - O mar, a baía e a lagoa continuam azuis.
  - O mesmo número vale no shader do chão (uma leitura de textura a mais, só nos pixels que já passaram no teste do pixel) e no teste do jogador (`photoWaterAt`, com a média guardada por foto e bloco).
- **Mundo, depois:**

  | Grupo | Regra antiga | Regra do Pentágono | Agora |
  |---|---:|---:|---:|
  | Cidades (média) | 3,41% | 0,50% | 0,03% |
  | Cidades (pior) | 29,0% (Crystal City) | 6,9% (Canary Wharf) | 1,4% (Tóquio) |
  | Superfícies escuras (média) | 0,51% | 0,00% | 0,00% |

  Água fora do mapa que a foto acerta (Baía de Manila, 8% do quadro): 100% continua água.
- **Água perdida:** toda a que a média de 128 m deixa de pegar (beira de ilha e de cais na Baía de Biscayne e no mar de Copacabana) está dentro da água do mapa, onde o jogo já pinta água. Conferido pixel a pixel.
- **O que sobra:** em Tóquio, um bloco de ~120 m de sombra na praça de Shiodome, com a mesma cor média da água de Benidorm e do IJsselmeer. Só pela cor não dá para separar sem perder água de verdade.
- **No jogo** (celular simulado, 915 × 412, qualidade média), regra do jogador numa grade de ±150 m:

  | Lugar | Água |
  |---|---:|
  | Fort Lauderdale | 0% |
  | Crystal City | 0% |
  | Tóquio (Shiodome) | 3,4% |
  | Mar de Copacabana | 100% |
  | Baía de Manila | 100% |

  Na foto do chão em Tóquio, a maior parte das manchas azuis em volta da estação sumiu (`imagens/figs/agua-toquio-antes-depois.jpg`, antes à esquerda). Figuras da varredura: `figs/agua-mundo-falsos.jpg` e `figs/agua-mundo-agua.jpg` (esquerda regra antiga, direita a de agora; magenta = água pela foto, azul-esverdeado = água do mapa).
- **Testes** (`tests/geo/imagens.test.mjs`):
  - `agua-foto.json` ganhou cinco centros de arranha-céus e a Baía de Manila, a cor de ~128 m de cada amostra e a marca de água do mapa;
  - o teste confere que só com os 32 m a sombra larga passava (≥ 20%) e agora não passa (≤ 3%);
  - confere que a água perdida está toda dentro da água do mapa;
  - um segundo teste lê o resumo da varredura (`agua-mundo.json`) e confere que a regra dela é a do jogo.

### O Pentágono na lista de lugares

- **Onde:** aba Américas, entre Washington, D.C. e Gateway Arch: "O Pentágono — A sede da Defesa dos EUA, com o Potomac e Washington ao fundo".
- **Vista:** de 620 m a sudoeste, 190 m acima do chão. Mostra o prédio inteiro com a lagoa, o Potomac e o obelisco ao fundo.
- **Prédio maior que o quarteirão:** chegando pela lista, o Pentágono aparecia de novo só com as cumeeiras.
  - **Causa:** o jogo monta a malha 3D de cada quarteirão (~380 m) quando a câmera chega a 380 m da borda dele. O corpo do Pentágono (470 m) pertence ao quarteirão do centro, que ficava longe demais; as cumeeiras, de quarteirões mais perto, eram montadas.
  - **Correção** (`chunkReach`/`boxDist` em `src/world.js`): o quarteirão que tem prédio passando da borda usa a distância até a borda do prédio. Os outros quarteirões continuam com a conta de antes.
  - **Teste:** `tests/geo/predios.test.mjs`, com o contorno real do Overture.

## Tóquio: sombra larga não vira água no meio da cidade, e altura dos prédios por satélite (17/12/2026, ramo de desenvolvimento e prévia `/teste-imagens/`)

### Máscara de cidade

- **O que sobrava:** a regra de cor (pixel + ~32 m + ~128 m) ainda pintava água num bloco de ~120 m de sombra na
  praça de Shiodome, em Tóquio. A cor média ali é a mesma da água de Benidorm e do IJsselmeer.
- **O que separa:** a distância até os prédios do mapa.
  - Nos 56 centros da varredura, quase toda a sombra que a cor confunde fica a menos de 60 m de um prédio do mapa.
  - A água de verdade fora do mapa (Baía de Manila) fica longe de prédio.
- **Correção:** a regra da foto não age onde o mapa sabe que é cidade.
  - A máscara (`e.urb` em `src/terrain.js`) é feita da mesma marca que já achata o chão debaixo dos prédios (`flatten`):
    caixa do prédio ± 2 pixels do relevo (pixel de 13 a 19 m, conforme a latitude), só em células com ≥ 40 prédios,
    + 1 pixel.
  - Vale no shader do chão (`vOcn.z`, interpolado por vértice como a marca de mar) e no teste do jogador (`urbAt`).
  - A água do mapa (mar, lagoa, rio) continua sendo pintada pelo mapa, com ou sem cidade.
- **Mundo, depois** (`agua-mundo.py`, regra `atual`):

  | Grupo | Antes da máscara | Com a máscara |
  |---|---:|---:|
  | Cidades (média) | 0,03% | 0,00% |
  | Cidades (pior) | 1,4% (Tóquio) | 0,03% (Shenzhen) |
  | Superfícies escuras | 0,00% | 0,00% |

  A Baía de Manila (água fora do mapa) continua 100% água.
- **No jogo** (celular simulado, 915 × 412, qualidade média), regra do jogador numa grade de ±150 m:

  | Lugar | Água |
  |---|---:|
  | Tóquio (Shiodome) | 0% |
  | Crystal City | 0% |
  | Mar de Copacabana | 100% |
  | Baía de Manila | 100% |

  As manchas azuis em volta da estação sumiram (`imagens/figs/agua-toquio-cidade.jpg`, antes à esquerda).
- **Testes:**
  - `geo.test.mjs`: a máscara sai da marca dos prédios, chega ao vértice e some quando a célula é descarregada;
  - `imagens.test.mjs`: as amostras de Tóquio estão todas na cidade e nenhuma vira água no jogo, e nenhuma amostra
    de água de verdade está na cidade.

### Altura dos prédios

Onde o mapa não informa a altura, o jogo agora usa a do GlobalBuildingAtlas (satélite), com uma regra validada em
12 cidades. Detalhes, números e licença (CC BY-NC 4.0, não comercial) em `predios/PREDIOS.md`.

### O que não deu para resolver

- **Foto borrada de perto em Parobé:** na qualidade alta o jogo já pede a foto no zoom 19 da Esri, mas em Parobé a
  Esri só tem até o 18. Não há foto aberta mais nítida ali.
- **Galpão em L de Parobé:** não está no OpenStreetMap, no Overture nem no GlobalBuildingAtlas. Só aparece se alguém
  desenhá-lo no OpenStreetMap.
