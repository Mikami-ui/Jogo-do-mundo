# Relevo · comparação real e decisão

**Decisão (atual):** o relevo do **mundo inteiro** vem do **Mapterhorn** (zooms 1–13). A base dele é o Copernicus GLO-30
(30 m, todos os continentes, Antártida inclusive), trocado pela fonte nacional onde ela existe (151 fontes de 0,5–20 m:
EUA, Canadá, quase toda a Europa, Japão, Austrália, Nova Zelândia, Islândia, Groenlândia… lista em
`download.mapterhorn.com/attribution.json`). A **Terrarium** continua como **reserva automática**: se o tile do
Mapterhorn falhar, não existir (mar aberto) ou o aparelho alterar as cores da imagem, o jogo usa a Terrarium naquele tile.
Código: [`src/mapterhorn.js`](../../../src/mapterhorn.js), ligado num único ponto de `ElevCache.request` em `src/terrain.js`.

Histórico: primeiro só o Brasil (9 regiões medidas, abaixo). Depois a comparação foi feita em **31 lugares do mundo**
e o jogo foi testado em 13 deles (seção "Mundo"): o ganho se repetiu e a troca foi estendida ao mundo todo.

A versão anterior deste relatório (Codex) não teve dados: o ambiente recusava os provedores (HTTP 403). Desta vez os três
responderam e a comparação é com dados reais.

## Como foi medido

Script reprodutível: [`relevo_real.py`](relevo_real.py) (`python relevo_real.py CACHE SAIDA`). As três fontes são lidas
na **mesma grade de 10 m** com interpolação bilinear, como o jogo:

| Fonte | O que é | Como foi lida |
|---|---|---|
| Terrarium z13 | O que o jogo usava. No Brasil vem do SRTM (radar de 2000) | PNG 256 px, centro de pixel (o mesmo `- 0,5` de `terrain.js`) |
| Mapterhorn z12 | Mosaico aberto; no Brasil é o GLO-30 recodificado | WebP **sem perdas** (VP8L) 512 px, codificação Terrarium |
| Copernicus GLO-30 | DSM de 30 m (TanDEM-X), edição pública na AWS | COG lido por partes direto da AWS, com as máscaras de água (WBM) e de erro (HEM) |

Cuidados que mudaram o resultado:
* O GLO-30 é `AREA_OR_POINT=Point`, mas o GDAL já desloca a origem em meio pixel (−44,000139 em vez de −44). Sem o
  `- 0,5` aparecia um deslocamento falso de ~15 m em todas as regiões. Corrigido; depois disso o Mapterhorn encaixa no
  Copernicus com deslocamento **0 m**.
* As diferenças são medidas **só em terra** (máscara de água do próprio GLO-30).
* Cumes de referência: altitudes (`ele`) do OpenStreetMap lidas dos mesmos blocos vetoriais z14 do OpenFreeMap que o
  jogo usa (o Overpass estava fora do ar). Para cada cume, o maior valor de cada fonte num raio de 60 m. Referências
  em que as três fontes concordam entre si (±15 m) e todas ficam a mais de 40 m do OSM foram marcadas **suspeitas**
  (cume fora do lugar, cota errada ou pináculo estreito demais para qualquer grade de 30 m) e ficam fora da mediana.

## Resultados (9 regiões)

As 6 regiões pedidas e 3 controles urbanos. Detalhes por ponto em [`relevo-real/resultados.json`](relevo-real/resultados.json);
relevo sombreado lado a lado e perfis em [`relevo-real/`](relevo-real/).

| Região | T−C viés / RMSE (m) | M−C RMSE (m) | Terrarium ≈ Copernicus borrado σ | Rugosidade em terreno suave T / C (m) | Declive máx. T / C | Cumes OSM (n: erro mediano T / M / C, m) |
|---|---|---|---|---|---|---|
| Serra do Mar | 0,7 / 5,3 | 1,0 | 30 m | 3,6 / 4,3 | 65,9° / 60,1° | — |
| Pão de Açúcar | −3,6 / 16,2 | 1,3 | 30 m | 5,0 / 4,8 | 76,9° / 71,4° | 5: **15,5 / 3,9 / 4,5** |
| Corcovado | 1,0 / 7,4 | 1,0 | 25 m | 6,2 / 4,5 | 77,4° / 73,4° | 15: 6,3 / 5,5 / 6,3 |
| Serra Gaúcha (Itaimbezinho) | 2,8 / 14,1 | 0,7 | **80 m** | 2,7 / 3,1 | 79,0° / 76,3° | — |
| Chapada Diamantina | 0,2 / 4,9 | 0,7 | 10 m | 2,6 / 2,7 | 81,0° / 75,3° | 1: 9,3 / 9,6 / 8,9 |
| Pantanal | 0,8 / 1,6 | 0,2 | 40 m | 0,9 / 0,9 | 12,7° / 22,4° | — |
| Copacabana (urbano) | 0,2 / 8,5 | 1,0 | 20 m | 5,3 / 4,7 | 72,9° / 61,2° | 4: 9,1 / 10,5 / 7,7 |
| São Paulo, Paulista (urbano) | **7,1** / 9,3 | 0,6 | 25 m | **4,0 / 2,8** | 45,0° / 31,5° | — |
| Porto Alegre, Centro (urbano) | 2,8 / 4,7 | 0,6 | 30 m | 2,4 / 2,4 | 51,1° / 28,1° | 1: **13,9 / 2,5 / 3,5** |

T = Terrarium, M = Mapterhorn, C = Copernicus GLO-30. "Terrarium ≈ Copernicus borrado σ": a suavização gaussiana do
Copernicus que mais se parece com a Terrarium (quanto detalhe a Terrarium perdeu). Alinhamento horizontal: nenhuma
fonte está fora do lugar (melhor encaixe ≤ 20 m, ganho de RMSE desprezível).

### O que as imagens mostram

* **Itaimbezinho:** na Terrarium o cânion sai quebrado, com bordas serrilhadas, e o fundo fica **até 40 m mais alto**
  (meio entupido). No GLO-30 o cânion é contínuo e fundo. É o maior ganho do estudo.
* **Pão de Açúcar e Copacabana:** a Terrarium tem **degraus na linha da costa** (fundo do mar misturado à terra: −36 m em
  terra) e **emendas retas** (uma linha vertical e uma horizontal atravessando a Urca). O GLO-30 é limpo.
* **Mar perto da costa:** a 300 m da areia de Copacabana a Terrarium dá **+21 m** (o "mar falso" que o `oceanMask` do jogo
  combate); a 2 km, −16 m; na Lagoa, −13 m. O GLO-30 dá 0 no mar e superfície plana nas lagoas. O `oceanMask` continua
  valendo igual.
* **Cidades:** em São Paulo a Terrarium fica em média 7 m acima, com manchas de +10 a +30 m sobre os grupos de prédios
  altos (máx. 868 m contra 848 m). Como o jogo põe os prédios 3D por cima, a Terrarium contava o prédio duas vezes. O
  GLO-30 tem menos isso. O receio anterior (o GLO-30 ser pior nas cidades por ser DSM) **não se confirmou**: as duas fontes
  são modelos de superfície, e o SRTM pega mais prédio.
* **Pantanal:** a Terrarium é uma "lixa" de ruído que esconde os rios; o GLO-30 mostra meandros e lagoas de meandro.
* **Serra do Mar, Corcovado, Chapada:** parecidos; a Terrarium é mais ruidosa e um pouco mais lisa nas cristas.

### Limites (o GLO-30 também erra)

* **Pináculos estreitos:** nenhuma fonte chega no topo do Corcovado (710 m; no raio de 300 m: T 649, C 632) nem no do
  Pão de Açúcar (392–396 m; T 304, C 328). A correção do jogo para picos (`DEM_FIXES` do Corcovado, `peakControl` com a
  cota do OSM) continua necessária e continua ativa — só sobe o chão onde ele estiver mais baixo.
  O `peakControl` agia só em cumes a partir de 400 m e deixava o Pão de Açúcar de fora; hoje vale a partir de 100 m
  (ver "Terceira rodada" abaixo).
* **Copas de mato:** no Pantanal os capões aparecem como montinhos redondos de alguns metros (é DSM).
* **Copacabana:** nos 4 cumes de referência o resultado ficou misto (o GLO-30 erra mais num, menos noutro).
* Referências do OSM têm erros próprios: 6 dos 32 cumes foram marcados suspeitos.

## Integração no jogo (etapa do Brasil; hoje vale para o mundo, sem a grade do país)

* **Onde:** tiles z10–z13 que tocam o Brasil com ~20 km de folga (grade de 0,25° gerada de `assets/country.json`, 1,5 KB)
  mais as ilhas oceânicas (Noronha, Rocas, Trindade, São Pedro e São Paulo). Zoom menor (longe) continua Terrarium:
  um tile grande misturaria países.
* **Como:** o tile z12 de 512 px do Mapterhorn tem exatamente os pixels dos quatro tiles z13 de 256 px; cada um pega seu
  quarto. Um download serve os quatro; os últimos 6 tiles decodificados ficam guardados.
* **Segurança das cores:** o jogo lê a Terrarium com um decodificador PNG próprio porque alguns aparelhos alteram as
  cores no caminho pelo canvas. WebP não passa por ele, então na primeira vez o jogo decodifica uma WebP de 4×4 com
  cores conhecidas: se **qualquer** byte vier diferente, o aparelho fica na Terrarium (uma unidade no vermelho seriam
  256 m de erro). Além disso, alturas fora de −12 000…9 000 m descartam o tile.
* **Divisa entre fontes:** a emenda de bordas que o jogo já faz (`seamFix`, média do pixel da beira com o do vizinho) deixa
  o chão contínuo onde um tile GLO-30 encosta num Terrarium.
* **Correções antigas:** `DEM_FIXES` (Corcovado) só sobe; `DEM_CUTS`, `DEPRESSOES` e `BACIAS` conferidas na seção "Mundo".
* **Dados:** 75 KB por tile de 512 px contra 4 × 29,6 KB = 118 KB na Terrarium para a mesma área (−36%), 1 pedido em
  vez de 4. CORS liberado e cache de 7 dias no servidor.
* **Créditos:** adicionados na tela inicial, nos ajustes e no README (texto exigido pela licença do Copernicus e link
  de atribuição do Mapterhorn).

## Verificação no jogo

Jogo completo no Chromium (Playwright), mesma posição, câmera, hora (12h) e tempo (céu limpo). "Antes" = Mapterhorn
bloqueado no navegador, o que também testa a **reserva**: os 36 pedidos foram recusados e todos os tiles caíram
sozinhos na Terrarium, sem erro. "Depois" = normal: 36 downloads do Mapterhorn, 0 falhas, 0 erros; tiles z10–z13
marcados `glo30`, z ≤ 9 continuam `terrarium`. A verificação de cores passou no Chromium.

Altura do chão medida dentro do jogo (`terrain.heightAt`) a cada 20 m num perfil oeste→leste, comparada com a fonte
crua (RMSE, só terra):

| Lugar | Pontos | Antes × Terrarium | Depois × Mapterhorn |
|---|---:|---:|---:|
| Itaimbezinho | 121 | 0,02 m | 0,01 m |
| Pão de Açúcar | 66 | 7,0 m | 3,1 m |
| Copacabana | 60 | 3,0 m | 3,1 m |

O jogo desenha a fonte escolhida; as diferenças de 3 m nas cidades são os ajustes próprios do jogo (máscara de mar,
nivelamento de ruas), iguais nas duas versões.

Capturas lado a lado: [Itaimbezinho](relevo-real/jogo-itaimbezinho.png) (paredões do cânion rasgados, com "dentes",
na Terrarium; contínuos no GLO-30), [Pão de Açúcar](relevo-real/jogo-paodeacucar.png) (o pão sai arredondado e baixo
na Terrarium; com o formato real no GLO-30), [Copacabana](relevo-real/jogo-copacabana.png) (chão do bairro a 10 m na
Terrarium e 7 m no GLO-30 — o real é 3–5 m; praia, mar e ruas sem mudança visível).

## Mundo (31 lugares)

`python relevo_real.py CACHE SAIDA mundo`. Resultados em [`relevo-mundo/resultados.json`](relevo-mundo/resultados.json),
relevo sombreado e perfis em [`relevo-mundo/`](relevo-mundo/). Fora do Brasil o Mapterhorn usa a fonte nacional
quando existe, então "M−C" não é zero.

| Lugar | O que mostrou |
|---|---|
| Islândia (Þingvellir) | Terrarium **65 m acima** em média, cumes errados em 63 m (M: 4 m). Fonte nacional islandesa. |
| Groenlândia (Nuuk) | Terrarium 27,5 m acima. |
| Antártida (Port Lockroy) | Terrarium é um borrão de 1–201 m; o real vai a 692 m (GLO-30). No jogo, os picos aparecem. |
| Matterhorn | Cumes: T erra 66 m, M 9 m. Pico de 4 469 m (real 4 478; T 4 354). swissALTI3D. |
| Fuji · Yosemite · Grand Canyon | Cumes T 14,2 / 5,5 / 6,3 m contra M 2,8 / 4,6 / 2,9 m. |
| Manhattan · Tóquio · Hong Kong · Sydney | Prédio deixa de virar morro: rugosidade no plano 8,7→1,1 · 3,8→1,2 · 8,5→4,2; Sydney máx. 115 m (prédios) → 45 m. |
| Lisboa · La Paz · Coliseu · Tóquio | T 8–14 m acima em média (SRTM pega casa e árvore). |
| Mar Morto | Espelho a −432 m (real ~−435 m em 2024); T −412 m. |
| Everest · Kilimanjaro · Mauna Kea · Table Mountain | Misto: nenhuma fonte chega aos cumes estreitos (o `peakControl` do jogo sobe o pico pela cota do OSM, igual antes). |
| Baku (Cáspio) | Igual (−28 m), o ajuste `BACIAS` continua certo. |

Água ao nível do mar (36 portos, baías, rios e lagos medidos): o Mapterhorn dá 0 ou perto de 0 em quase todos, e onde
difere da Terrarium é para melhor (Helsinque: T 16,8 m na água; Copenhague 2,2; Veneza 6,5). **Uma exceção: a baía de
Sydney** (Port Jackson). Ali o lidar australiano preencheu a água com triângulos de 1 a 15 m. Como o mapa de ruas trata a
baía como lago, o jogo tirava o nível da água desse chão e cada tile ficava com uma lâmina numa altura (mancha visível).
Correção (`WATER_PATCH` em `mapterhorn.js`): só nessa caixa o jogo também baixa a Terrarium e, onde ela é água com 2
pixels de folga, fica o menor dos dois; a terra continua do Mapterhorn (sem costura de fonte). No jogo a água voltou a
0 m nos 5 pontos medidos e a mancha sumiu. Outras 17 águas australianas (Botany, Pittwater, Brisbane, Melbourne,
Perth, Hobart…) estão certas.

Dependências conferidas com os valores do Mapterhorn: `DEM_CUTS` (anel em volta de Quéops 59 m × alvo 58; Quéfren 69 × 70;
Miquerinos 72 × 72; Coliseu 32 × 28,5 e Ópera 3,0 × 3,5, que só abaixam; Taj 158 × 165, o mesmo degrau de antes com
outra medida), `DEPRESSOES` (pisos abaixo dos valores novos: Mar Morto −432 > −440) e `BACIAS` (Cáspio −28).

### No jogo, mundo

13 lugares, mesma câmera, hora e tempo; "antes" com o Mapterhorn bloqueado no navegador. Antes: **600 pedidos
recusados, todos os tiles caíram na Terrarium, 0 erros** (reserva funcionando). Depois: **604 downloads, 0 falhas,
0 erros**, todos os tiles z10–13 do Mapterhorn. Altura do chão no jogo (`heightAt`, perfil de 20 em 20 m):

| Lugar | Depois − antes (média) | Comentário |
|---|---:|---|
| Islândia | −65,6 m | a Terrarium estava alta; um espigão falso à beira do lago Þingvallavatn sumiu |
| Matterhorn | −0,3 m (até 229 m no cume) | pirâmide com o formato real, arestas nítidas |
| Mar Morto | −20 m | espelho a −432 m |
| Everest | −7,8 m | parecido |
| Gizé · Taj · Coliseu · Baku · Manhattan · Grand Canyon · Sydney | −2,8 a +2,4 m | sem mudança visível nos monumentos |

Capturas lado a lado (antes em cima): [Islândia](relevo-mundo/jogo-islandia.jpg), [Matterhorn](relevo-mundo/jogo-matterhorn.jpg),
[Antártida](relevo-mundo/jogo-antartida.jpg), [Sydney](relevo-mundo/jogo-sydney.jpg) (com a correção da baía),
[Everest](relevo-mundo/jogo-everest.jpg), [Gizé](relevo-mundo/jogo-gize.jpg), [Golden Gate](relevo-mundo/jogo-goldengate.jpg),
[Mar Morto](relevo-mundo/jogo-marmorto.jpg), [Manhattan](relevo-mundo/jogo-manhattan.jpg), [Coliseu](relevo-mundo/jogo-coliseu.jpg),
[Taj Mahal](relevo-mundo/jogo-taj.jpg), [Baku](relevo-mundo/jogo-baku.jpg), [Grand Canyon](relevo-mundo/jogo-grandcanyon.jpg).

Visto de cima (9–60 km de altura: [Alpes](relevo-mundo/jogo-alto-alpes.jpg), [Andes](relevo-mundo/jogo-alto-andes.jpg),
[Islândia](relevo-mundo/jogo-alto-islandia.jpg), [Rio](relevo-mundo/jogo-alto-rio.jpg)): zooms 1–13 todos do Mapterhorn
(z0, o globo inteiro, continua Terrarium), 103 downloads, 0 falhas, sem degrau entre níveis de detalhe. Os retângulos
mais claros no mar do Rio aparecem igual antes e depois: vêm do mosaico de fotos, não do relevo.

Zooms de longe (1–9) também vêm do Mapterhorn: com a Terrarium longe e o Mapterhorn perto, lugares como a Islândia
(65 m de diferença) teriam degrau entre os níveis de detalhe. No mar aberto o Mapterhorn não tem tile (404) ou dá 0; a
malha já punha todo fundo de mar em 0, então nada muda no desenho.

## Segunda rodada: varredura de 75 lugares e mais 12 no jogo

Script: [`varredura.py`](varredura.py) (`python varredura.py LUGARES.json [CACHE]`). Para cada lugar, 6×6 km em grade
de 20 m nas duas fontes, procurando os defeitos que importam no jogo: água ao nível do mar que sobe no Mapterhorn (como
a baía de Sydney), picos ou buracos isolados, costuras retas entre fontes e viés. Lugares escolhidos onde o Mapterhorn
troca de fonte (Japão, Noruega, Nova Zelândia, Holanda, Reino Unido, França, Espanha, Itália, Alemanha, Áustria, Suíça,
Escandinávia, Canadá, EUA, Israel, Taiwan, Ruanda, Letônia, Polônia, Tchéquia, Faroé, Svalbard, Groenlândia), em
divisas (Zugspitze, Niagara, Lago Kivu, Gibraltar) e água (portos, lagos, maré, gelo). Lista e números em
[`relevo-varredura/`](relevo-varredura/).

* **Nenhum defeito novo do tipo Sydney.** A água subiu acima de 1,5 m em no máximo 2,3% da área (Vancouver, Oslo,
  Marselha: píeres, molhes e aterros que existem de verdade). Mont-Saint-Michel aparece com a areia da maré (lidar
  francês); no jogo a baía continua água, porque o mapa de ruas marca o mar ali.
* **"Picos" e "costuras" sinalizados eram paredões de verdade:** Dolomitas, Mont Blanc, Lofoten e Zugspitze. O
  Mapterhorn mostra as paredes de rocha que a Terrarium apagava; a Terrarium é que tinha blocos quadrados nas Dolomitas
  ([imagem](relevo-varredura/dolomitas.jpg), [montanhas](relevo-varredura/montanhas.jpg)).
* **Onde a Terrarium estava errada:** Reykjavík −67 m (a Terrarium tinha espigões e penhascos falsos de centenas de
  metros na cidade), Faroé −53 m, Svalbard −30 m, Ilulissat −24 m, Helsinque −19 m (a Terrarium tinha 17 m na água),
  Taroko −16 m, Barcelona −11 m.

No jogo (antes com o Mapterhorn bloqueado; depois normal), mais 12 lugares: Dolomitas, Mont-Saint-Michel, Vancouver,
Oslo, Wellington, Tóquio (Odaiba), Reykjavík, Diamond Head (Havaí), Helsinque, Jerusalém, Lofoten e Mont Blanc. Antes:
457 pedidos recusados, tudo na Terrarium, 0 erros. Depois: 475 downloads, 0 falhas, 0 erros, nenhum defeito visível.
Capturas: [Reykjavík](relevo-varredura/jogo-reykjavik.jpg), [Dolomitas](relevo-varredura/jogo-dolomitas.jpg),
[Mont Blanc](relevo-varredura/jogo-chamonix.jpg), [Mont-Saint-Michel](relevo-varredura/jogo-montsaintmichel.jpg),
[Helsinque](relevo-varredura/jogo-helsinque.jpg).

Voo rápido (~400 m/s, 90 s cada, Alpes, Rio e Noruega): 0 falhas e 0 erros, 132 tiles diferentes do Mapterhorn. Memória
do navegador 322 MB contra 304 MB só com a Terrarium (+18 MB: os 10 tiles de 512 px já decodificados que ficam
guardados).

## Revisão geral: o mundo inteiro de uma vez

Script: [`varredura-global.py`](varredura-global.py). Compara os 1024 tiles do mundo (Mapterhorn z5 contra Terrarium z6,
~2,4 km por ponto) e marca três coisas: terra que sumiu (virou mar), mar que subiu (virou terra) e diferença grande em
terra. Mapa da diferença: [`mapa-diferenca-mundo.jpg`](relevo-mundo/mapa-diferenca-mundo.jpg).

* **Quase tudo branco (as duas fontes iguais).** As manchas se explicam: Groenlândia e Antártida (nos zooms baixos a
  Terrarium tem a rocha debaixo do gelo, centenas de metros abaixo do mar; o Mapterhorn tem o gelo, 3.200 m no meio da
  Groenlândia, igual ao que a Terrarium mostra de perto: chegar perto não faz mais o gelo "pular"); acima de 60° N
  (onde a Terrarium troca de fonte e tem blocos); Lago Superior (a Terrarium tinha o fundo do lago nos zooms baixos e a
  superfície, 183 m, de perto; o Mapterhorn tem 183 m em todos); vales do Tibete (buracos do radar antigo).
* **"Terra que sumiu" fora dos polos (138 pontos, 736 km² no total):** conferidos de perto. Era a Terrarium borrando a
  costa e os fiordes (Escócia, Colúmbia Britânica, Chile, Labrador, Fujian); na Samoa Americana a ilha está certa no
  Mapterhorn ([no jogo](relevo-mundo/jogo-tutuila.jpg)). Nenhuma ilha ou costa de verdade sumiu.
* **"Mar que subiu" (140 pontos):** ilhas que a Terrarium não tinha (Banaba, Okushiri, Torishima, Galápagos, Sandwich do
  Sul, ilhas do mar interior do Japão) e pôlderes. Na Zelândia (Holanda) a Terrarium punha 0 m e o jogo mostrava os
  pôlderes alagados; com o Mapterhorn é chão seco ([no jogo](relevo-mundo/jogo-zelandia.jpg)).
* **Borda sul do mapa (85° S):** as últimas ~3 linhas de pixels do Mapterhorn são 0. Fica na beira do mundo, atrás do
  polo sul; não mexi.
* **Defeito achado e corrigido: minas a céu aberto.** O Mapterhorn tem o fundo das cavas atualizado, abaixo do nível do
  mar: Hambach −321 m, Fushun −328 m, Palabora −257 m, Aitik −125 m, Batu Hijau −121 m, Mir −112 m, Garzweiler −104 m,
  Neyveli −94 m, Bełchatów −74 m. O jogo trata altura negativa fora das `DEPRESSOES` como mar, então o fundo da cava
  virava lago (Fushun e parte de Hambach já viravam com a Terrarium; Mir, Aitik, Batu Hijau e Bełchatów passaram a
  virar). As nove entraram nas `DEPRESSOES` (o mesmo jeito do Mar Morto e do Vale da Morte), com piso pouco abaixo do
  fundo medido. No jogo: [Hambach](relevo-mundo/jogo-mina-hambach.jpg), [Fushun](relevo-mundo/jogo-mina-fushun.jpg);
  Neyveli também ficou seca. Minas menores pelo mundo podem ter o mesmo caso.
* **Depressões naturais que já eram lago antes (não mexi):** Bajo del Gualicho (Argentina, −72 m), Sabkhat Ghuzayyil
  (Líbia, −47 m), Sebkha Tah (Marrocos, −55 m), Karagiye (Cazaquistão, −132 m), lago Afrera (Etiópia). Iguais nas duas
  fontes; podem entrar nas `DEPRESSOES` depois, se quiser.

## Terceira rodada: mais fiel (detalhe do lidar e picos baixos)

### Detalhe fino onde há lidar

O Mapterhorn tem z13–z17 nos países com lidar (Europa, EUA, Japão, Nova Zelândia, Austrália, parte do Canadá). Não há
no Brasil, nos Andes, no Himalaia, no México nem na África. O jogo continua com a base de antes (z12, ~19 m) e, perto
do jogador (malha z16 em diante), soma por cima o **resíduo** do tile z13 (512 px, ~10 m): `fino − base interpolada`.
Medido: a base z12 é a média exata 2×2 do z13, sem deslocamento.

Erro contra o lidar de 2–5 m (z15), RMSE em metros:

| Lugar | Hoje (z12, 19 m) | Com o z13 (~10 m) | z14 (~5 m) |
|---|---|---|---|
| Matterhorn | 5,9 | 3,3 | 1,8 |
| Yosemite | 4,7 | 2,2 | 1,0 |
| Nova Zelândia (Aoraki) | 3,8 | 2,0 | 0,9 |
| Dolomitas | 1,9 | 0,7 | 0,2 |
| Snowdon | 1,0 | 0,5 | 0,2 |
| Fuji | 1,2 | 0,6 | 0,3 |

O z13 corta o erro mais ou menos à metade. O z14 seria melhor ainda, mas são 4× mais downloads e memória; fica para
depois de um teste em celular.

Onde o detalhe **não** entra (fica a base de antes, igual ao jogo anterior):

* pixels que o jogo mexeu (mar, praia, lago, cidade aplainada);
* ruas aplainadas e a faixa de rios e córregos em linha (senão o chão aparecia em retalhos por baixo da água);
* a beira de cada tile (o vizinho tem outro resíduo);
* cortes e correções feitas à mão (`DEM_CUTS`, `DEM_FIXES`);
* fontes que não são o Mapterhorn puro (Terrarium de reserva, correção de água de Sydney).

Nesses lugares, a malha de perto (agora com o dobro de vértices) reproduz exatamente a superfície da malha grossa de
antes, e a pintura de mar, lago, rio e praia no chão segue a grade de antes em todo lugar. Na primeira versão, com o
dobro de vértices, um rio estreito do mapa (1–2 pixels) virava uma fila de losangos pintados de água no leito
(Zermatt). A água em si estava igual nas duas versões (sondado no jogo: 1.007 triângulos de água, mesma altura). O
teste de regressão pega os dois casos.

O detalhe é baixado só para os tiles z13 perto do jogador (até 8 na memória, ~0,6 MB cada), sem travar o resto: as ruas
esperam por ele no máximo como já esperavam pela base. Se o tile não existe (404, fora do lidar), nada muda.

**Geleira do Aoraki:** o "zigue-zague" na geleira é um campo de fendas de verdade (conferido no lidar de 1,7 m). Alisar
o resíduo ([1,2,1] e outros) perdia boa parte do ganho, então ficou o resíduo inteiro.

No jogo, versão antiga × nova (mesmas cenas):

* Mapterhorn: 0 falhas; os únicos "erros" são os 404 esperados do z13 fora do lidar. 0 erros na página.
* Triângulos perto do jogador onde há lidar: Matterhorn 458 mil → 494 mil, Zermatt 457 → 515, Aoraki 435 → 493,
  Snowdon 427 → 485 (+8 a +13%). No Brasil não muda (368 mil no Pão de Açúcar). Memória igual.
* Imagens (antes em cima, depois embaixo): [Matterhorn](relevo-detalhe/jogo-matterhorn.jpg),
  [Dolomitas](relevo-detalhe/jogo-dolomitas.jpg), [Aoraki](relevo-detalhe/jogo-aoraki.jpg),
  [El Capitan](relevo-detalhe/jogo-elcapitan.jpg) (paredões e sulcos mais nítidos). Cidades sem mudança:
  [Lucerna](relevo-detalhe/jogo-lucerna.jpg) (lago, píeres e ruas iguais), Edimburgo, São Francisco. Rio de Zermatt
  depois da correção, igual ao de antes: [antes à esquerda, depois à direita](relevo-detalhe/jogo-zermatt-rio.jpg).

### Picos a partir de 100 m

`PEAK_MIN` caiu de 400 m para 100 m: o `peakControl` sobe o cume pela cota do OSM também em morros baixos e íngremes.
As travas continuam (sobe no máximo 150 m, só onde o chão está mais baixo que a cota, só em pico com cara de pico).

| Cume | Real | Antes | Agora |
|---|---|---|---|
| Pão de Açúcar | 396 | 298,7 (−97) | 378,4 (−18) |
| Morro da Urca | 220 | 205,8 | 205,8 |
| Matterhorn | 4.478 | 4.478 | 4.476,1 |
| Snowdon | 1.085 | 1.082,6 | 1.084,7 |
| Aoraki | 3.724 | 3.712,1 | 3.716,4 |
| Half Dome | 2.693 | 2.694 | 2.696,4 |

No jogo, visto de Botafogo (antes em cima, depois embaixo): [Pão de Açúcar](relevo-detalhe/jogo-pao-de-acucar.jpg).

## Testes

* `tests/geo/mapterhorn.test.mjs`: cobertura no mundo (Brasil, Alpes, Himalaia, polos, ilhas, antimeridiano) em todos os
  zooms 1–13, z0 e z14+ fora, URL do tile pai, recorte dos quatro quartos com a codificação Terrarium (inclusive alturas
  negativas), reserva Terrarium sem decodificador, imagem de verificação, caixa da baía de Sydney e a correção da água
  (miolo abaixa, margem e terra ficam, nunca sobe).
* `tests/geo/depressoes.test.mjs`: pisos das depressões antigas, as nove minas dentro das caixas (piso até 30 m
  abaixo do fundo medido) e mar e cidades vizinhas fora delas.
* `tests/geo/detalhe.test.mjs`: resíduo do lidar, mistura com o pico, altura no jogo (lidar na crista e na vala; base
  no mar, na rua, no rio e na beira do tile; volta ao lidar quando o rio sai), malha de perto com o dobro de vértices,
  malha igual à antiga no leito do rio, pedido do detalhe só sobre o Mapterhorn e `peakControl` a partir de 100 m.
* Suíte completa: 102 testes aprovados; build concluído.

## Pendências

* Teste em aparelho físico (decodificação WebP e verificação de cores em celulares reais).
* O detalhe fino usa o z13 (~10 m). O z14 (~5 m) corta o erro de novo à metade, mas precisa de teste em celular.
* Outras fontes nacionais podem ter defeitos locais como o de Sydney que os 36 pontos de água não pegaram.
