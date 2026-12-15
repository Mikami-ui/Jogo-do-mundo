# Relevo · comparação real e decisão regional

**Decisão:** no Brasil o relevo passa a vir do **Copernicus GLO-30 servido pelo Mapterhorn** (zooms 10–13). No resto do
mundo continua a **Terrarium**, que também é a **reserva automática**: se o tile do Mapterhorn falhar, não existir ou
o aparelho alterar as cores da imagem, o jogo usa a Terrarium naquele tile. Código: [`src/glo30.js`](../../../src/glo30.js),
ligado num único ponto de `ElevCache.request` em `src/terrain.js`.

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
  O `peakControl` só age em cumes a partir de 400 m, então o Pão de Açúcar (392 m) fica de fora dele. Não mexi nisso
  nesta etapa; fica como sugestão.
* **Copas de mato:** no Pantanal os capões aparecem como montinhos redondos de alguns metros (é DSM).
* **Copacabana:** nos 4 cumes de referência o resultado ficou misto (o GLO-30 erra mais num, menos noutro).
* Referências do OSM têm erros próprios: 6 dos 32 cumes foram marcados suspeitos.

## Integração no jogo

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
* **Correções antigas:** `DEM_FIXES` (Corcovado) só sobe; `DEM_CUTS`, `DEPRESSOES` e `BACIAS` são fora do Brasil.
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

## Testes

* `tests/geo/glo30.test.mjs`: cobertura (regiões, capitais, divisas, ilhas), países vizinhos fora, faixa de zoom,
  recorte dos quatro quartos com a codificação Terrarium (inclusive alturas negativas), reserva Terrarium sem
  decodificador e a imagem de verificação.
* Suíte completa: 90 testes aprovados (84 antes + 6 novos); build concluído.

## Pendências

* Teste em aparelho físico (decodificação WebP e verificação de cores em celulares reais).
* Fora do Brasil não houve comparação: o Mapterhorn tem fontes nacionais melhores em vários países (até z17 na Europa),
  mas sem medir não troquei.
* `peakControl` para cumes abaixo de 400 m (Pão de Açúcar).
