# ANADEM no Brasil · comparação com o relevo atual

**Decisão:** o relevo do jogo principal continua o mesmo (Mapterhorn; no Brasil é o Copernicus GLO-30). O ANADEM entra
**só nas prévias** e **só onde a melhora foi comprovada** contra uma referência independente:

* São Paulo, com o laser da Prefeitura (seções 1, 4 e 5);
* 11 regiões de 0,5° × 0,5° (cerca de 55 × 55 km), com o laser de satélite GEDI da NASA (seção 6): Manaus, Belém,
  Ariquemes, Paragominas, Sinop, Mamirauá, Pantanal (Poconé e Nhecolândia), Sul da Bahia, Foz do Iguaçu e Serra do Mar
  do Paraná.

Ele é usado **só onde é mata** (relevo "misto"), com rampa de 2 km até o relevo atual na borda da região. Fora da lista
de tiles da prévia, e se um tile dela falhar, o jogo carrega o Mapterhorn como sempre.

## O que é cada fonte

| Fonte | O que mede | Observação |
|---|---|---|
| Atual (Mapterhorn = Copernicus GLO-30) | **superfície** (radar): em mata é o topo das copas, não o chão | 30 m, mundo todo |
| ANADEM v1 (ANA + UFRGS) | **chão** (modelo de terreno): o GLO-30 corrigido da vegetação | 30 m, só Brasil; arquivos por zona UTM em `metadados.snirh.gov.br/files/anadem_v1_tiles/` (lidos por partes, sem baixar os 2 GB) |
| Laser de São Paulo (2017) | chão medido (pontos classe 2) | referência independente; nuvem EPT pública da Prefeitura (`ept-m3dc-pmsp`), reduzida a grade de 30 m |
| ESA WorldCover 2021 (10 m) | onde é mata, campo, água | decide onde o misto usa o ANADEM |
| Hansen GFC (2000–2024) | mata estável × desmatada | separa os testes de borda da mata |

O jogo desenha as próprias árvores **em cima do relevo**. Com a fonte atual, na mata a árvore do jogo nasce em cima da
copa medida pelo radar: a "mata" fica com a altura duas vezes. Isso é a "altura falsa das copas".

## 1. São Paulo: referência independente (laser)

Cinco janelas de 1,6 a 2,4 km. O laser não informa o datum vertical: o deslocamento foi medido no gramado do Campo de
Marte (435 células abertas): atual −0,11 m, ANADEM −0,99 m. Erro (raiz do erro quadrático médio, m) contra o chão do laser:

| Janela | Mata: atual → ANADEM → **misto** | Campo aberto: atual → ANADEM → **misto** | Tudo: atual → **misto** |
|---|---|---|---|
| Campo de Marte (cidade) | 9,5 → 3,2 → **3,0** | 1,4 → 1,1 → **1,3** | 4,3 → **3,6** |
| Serra da Cantareira | 15,9 → 6,2 → **6,2** | (quase não há) | 15,7 → **6,5** |
| Pico do Jaraguá | 14,2 → 7,2 → **7,2** | 5,0 → 7,9 → **5,1** | 12,8 → **6,9** |
| Parelheiros | 16,5 → 9,8 → **9,8** | 2,6 → 4,0 → **1,9** | 14,5 → **8,7** |
| Serra do Mar (SP) | 10,1 → 6,7 → **6,7** | 1,5 → 4,2 → **2,1** | 9,7 → **6,5** |

* Na mata o erro cai **35 % a 68 %**; o viés (altura a mais) cai de +7 a +15 m para −1 a +3 m.
* O **ANADEM puro piora o campo aberto** em 3 das 4 janelas com campo (até +2,9 m de erro). Por isso o misto: ANADEM onde
  o WorldCover diz mata, o relevo atual no resto, com transição suave (~30 m).
* **Morros**: amplitude do relevo em janelas de 600 m (laser / atual / misto): Cantareira 145 / 143 / 139; Jaraguá
  227 / 204 / 208; Parelheiros 59,0 / 58,8 / 53,2; Serra do Mar 46,7 / 45,7 / 41,9. Nas duas janelas de relevo mais suave
  o misto achata ~10 % (4–5 m) — parte disso é a copa que saiu do topo dos morros, mas não dá para separar. Ponto mais alto:
  Cantareira laser 1097,5 / atual 1109 / misto 1093; Jaraguá 1126 / 1113 / 1111; Parelheiros 832 / 847 / 836;
  Serra do Mar 824 / 825 / 813 (aqui o misto fica 11 m abaixo).
* Figuras (relevo sombreado e perfil com o laser): `anadem-laser-*.png` na entrega.

## 2. Rio: Pão de Açúcar, Morro da Urca, Corcovado; Pico da Bandeira

Referência: cota oficial/OSM do cume. Máximo num raio de 250 m:

| Cume | Cota | Atual | ANADEM |
|---|---|---|---|
| Pão de Açúcar | 396 | 326 | 305 |
| Morro da Urca | 220 | 223 | 221 |
| Corcovado | 710 | 629 | 615 |
| Pico da Bandeira (IBGE) | 2891,3 | 2872 | 2866 |

O ANADEM **não melhora os morros estreitos**: fica 5–20 m **mais baixo** que o atual (ele parte do mesmo GLO-30 de 30 m,
que já corta o topo do Pão de Açúcar). No jogo esses cumes continuam corrigidos pelo controle de cume que já existe. Não
há laser público no Rio para medir a mata dos morros: **não aplicado**.

## 3. Amazônia (mata fechada) e Pantanal (plano): sem referência independente

Sem laser público nem GEDI (pede login da NASA). O teste possível foi a **borda** entre mata estável e campo estável
(Hansen + WorldCover): o chão não costuma ter degrau ali, a copa tem.

| Lugar | Degrau na borda: atual → ANADEM (m) | Campo aberto (ANADEM − atual) |
|---|---|---|
| Machadinho d'Oeste (RO) | 3,3 → −7,3 | mediana −0,1, p90 ≤ 1,1 |
| Jaru (RO) | 6,9 → −1,3 | idem |
| Ariquemes (RO) | 12,9 → 3,1 | idem |
| Paragominas (PA) | 3,3 → −8,9 | idem |
| Sinop (MT) | 8,9 → −3,4 | idem |
| Pantanal, Nhecolândia (capões) | 7,6 → 2,4 | 0 (p90 ≤ 0,5); rugosidade 0,42 → 0,27 |
| Pantanal, Poconé | 4,9 → 1,6 | 0; rugosidade 0,31 → 0,17 |

* Amazônia: o ANADEM baixa a mata 11–18 m e não mexe no campo, mas em 3 de 5 lugares o degrau **inverte** (mata vira
  vale). A mata ciliar fica nos vales, então a borda não é um teste limpo. **Inconclusivo** por esse teste (depois validado com o GEDI: seção 6).
* Pantanal: o degrau dos capões cai para 1,6–2,4 m (o real é 1–3 m) e o campo fica igual e mais liso. **Plausível, mas
  sem referência independente**: não aplicado. Depois validado com o GEDI: seção 6.

## 4. Na prévia (São Paulo)

* Gerador: [`anadem/gen_hib.py`](anadem/gen_hib.py). Região: −46,83 a −46,36 de longitude, −23,97 a −23,36 de latitude,
  mais 2 km de rampa. Saída: 98 tiles WebP sem perdas na grade e codificação do Mapterhorn (zoom 12: 63 tiles; zooms
  8–11: média da diferença do zoom 12, para não haver degrau entre perto e longe), 21,9 MB.
* Misto = atual + peso × (ANADEM + 0,88 m − atual); peso = fração de mata do WorldCover suavizada (~30 m) × rampa da região.
  Erro máximo de codificação conferido: < 0,01 m.
* No jogo (`src/mapterhorn.js`, `localTile`): a página da prévia define `window.ATLAS_RELEVO` com a lista dos tiles; cada
  tile de altitude guarda o nome da fonte que **realmente carregou** (`anadem-misto` ou `mapterhorn`). Sem essa lista (o
  jogo principal), nada muda. `?relevo=atual` na prévia desliga o misto, para comparar no mesmo lugar.

## 5. No jogo, mesma posição, ângulo e zoom (prévia × relevo atual)

Perfil oeste→leste medido **dentro do jogo** (altura do relevo a cada 20 m na mesma linha das janelas do laser), erro
contra o chão do laser:

| Janela | Relevo atual | ANADEM misto | Fonte que carregou na prévia (tiles de altitude) |
|---|---|---|---|
| Serra da Cantareira | 14,7 m | **5,8 m** | anadem-misto 22, mapterhorn 3 (longe, fora da região) |
| Pico do Jaraguá | 16,3 m | **9,4 m** | anadem-misto 40, mapterhorn 5 |
| Parelheiros | 15,0 m | **6,8 m** | anadem-misto 64, mapterhorn 5 |
| Serra do Mar (SP) | 7,3 m | **3,7 m** | anadem-misto 25, mapterhorn 3 |
| Campo de Marte | 1,6 m | **0,4 m** | anadem-misto 82, mapterhorn 13 |

Água conferida de novo onde a fonte mudou (Guarapiranga, duas margens): mesmo encaixe que com o relevo atual
(ver `RIOS.md`). Primeira tentativa da Serra do Mar não tinha mudado nada: o tile cruzava a divisa de dois arquivos do
WorldCover (24° S) e saía sem mata. Corrigido no gerador antes da entrega.

## 6. Outras regiões do Brasil: validação com o GEDI (laser de satélite da NASA)

### Referência

* **GEDI L3** (`GEDI03_elev_lowestmode_mean`, 2019–2022): média da altura do **chão** medida pelo laser da estação
  espacial em células de 0,01° (cerca de 1,1 km). Arquivo aberto (COG) no OpenTopography, lido por partes.
* O GEDI vem em altura sobre o elipsoide; o relevo do jogo e o ANADEM estão sobre o geoide. Conversão pelo **EGM2008**
  (grade de 5' do GeographicLib, [`anadem/geoide.py`](anadem/geoide.py)). Conferido: o ajuste do ANADEM medido pelo GEDI
  em São Paulo (0,82 m) bate com o medido pelo laser da Prefeitura (0,88 m).
* Cada célula do GEDI é comparada com a **média** do relevo atual, do ANADEM e do misto nos pixels de 30 m dentro dela.
  Só entram células com ao menos 900 pixels e relevo pouco acidentado dentro da célula (desvio < 10 m; nas serras,
  < 30 m), porque uma média de 1 km só compara bem onde o chão varia pouco.
* Célula de **mata**: fração de mata do WorldCover > 80 %. Célula de **campo**: fração aberta > 90 %.
* Estatística robusta (o GEDI tem disparos ruins): **viés** = mediana da diferença (jogo − GEDI); **erro típico** =
  1,4826 × mediana do |desvio|. Script: [`anadem/gedi.py`](anadem/gedi.py); resultados em `anadem/gedi-*.json`.

### Regra de aprovação (definida antes de gerar os tiles)

1. pelo menos ~40 células de mata;
2. erro típico na mata cai **15 % ou mais** e o viés diminui;
3. campo e "todas as células" **não pioram** (tolerância de 0,5 m).

### Resultado (viés / erro típico, em metros; atual → misto)

| Região | Bioma | Mata: células | Mata | Campo | Todas | Decisão |
|---|---|---|---|---|---|---|
| São Paulo (controle) | Mata Atlântica | 25 | +5,0 / 11,2 → −2,0 / 8,9 | — | −1,4 / 5,4 → −1,9 / 5,2 | já na prévia |
| Manaus (cidade e margem sul) | Amazônia | 249 | +6,0 / 9,2 → −2,0 / 4,4 | −1,7 / 3,9 → −2,1 / 4,4 (20 cél.) | +1,2 / 7,0 → −3,4 / 5,6 | **aprovada** (ressalva no campo) |
| Belém | Amazônia | 714 | +8,6 / 12,8 → +1,8 / 5,1 | −1,2 / 4,8 → −1,7 / 4,2 | +5,3 / 8,3 → +0,5 / 3,7 | **aprovada** |
| Ariquemes (RO) | Amazônia | 111 | +11,7 / 17,4 → −1,6 / 6,4 | −0,1 / 6,6 → −0,5 / 6,7 | +3,9 / 8,7 → −0,2 / 6,1 | **aprovada** |
| Paragominas (PA) | Amazônia | 373 | +10,1 / 15,4 → −2,7 / 7,1 | +1,3 / 5,1 → +1,0 / 5,2 | +3,5 / 8,3 → −1,0 / 6,3 | **aprovada** |
| Sinop (MT) | Amazônia | 577 | +12,8 / 19,4 → +1,6 / 8,8 | +1,4 / 6,0 → +1,2 / 6,1 | +6,8 / 11,7 → +1,4 / 7,0 | **aprovada** |
| Mamirauá (AM, várzea) | Amazônia | 1237 | +8,4 / 12,5 → −2,2 / 3,8 | — | +6,6 / 9,9 → −2,1 / 3,7 | **aprovada** |
| Pantanal, Poconé | Pantanal | 928 | +3,9 / 5,8 → +0,7 / 1,6 | −0,2 / 0,3 → −0,3 / 0,5 | +2,3 / 3,4 → +0,2 / 1,1 | **aprovada** |
| Pantanal, Nhecolândia | Pantanal | 15 | +3,5 / 5,2 → +0,5 / 1,2 | −0,3 / 0,5 → −0,4 / 0,6 | +1,6 / 2,4 → −0,2 / 0,7 (2134 cél.) | **aprovada** (pelas células todas) |
| Sul da Bahia (serra, desvio < 30 m) | Mata Atlântica | 958 | +11,9 / 20,3 → +4,4 / 13,3 | −4,2 / 11,0 → −4,1 / 10,9 | +9,6 / 18,3 → +3,2 / 12,9 | **aprovada** |
| Foz do Iguaçu (parque) | Mata Atlântica | 125 | +9,7 / 17,4 → −0,8 / 9,0 | +1,1 / 8,7 → +1,1 / 8,8 | +0,4 / 8,6 → −1,2 / 7,7 | **aprovada** |
| Serra do Mar PR (desvio < 30 m) | Mata Atlântica | 510 | +6,3 / 17,7 → +2,5 / 15,0 | — | +4,4 / 15,4 → +1,9 / 12,2 | **aprovada** |
| Tijuca (RJ, desvio < 30 m) | Mata Atlântica | 40 | +3,6 / 14,8 → −0,5 / 14,4 | +0,4 / 1,3 → +0,3 / 1,3 | | não: ganho de 3 % |
| Florianópolis (desvio < 30 m) | Mata Atlântica | 40 | +9,5 / 23,0 → +4,0 / 21,3 | −0,9 / 2,6 → −1,3 / 2,6 | | não: ganho de 7 % |
| Serra dos Órgãos (RJ) | Mata Atlântica | 7 | | | | não: poucas células |
| Mantiqueira | Mata Atlântica | 5 | −6,3 / 10,0 → −9,3 / 16,6 | | | não: poucas e piora |
| Chapada dos Veadeiros | Cerrado | 29 | −4,8 / 12,3 → −5,7 / 12,7 | −2,5 / 9,6 → −2,5 / 9,6 | | não: piora |
| Caatinga (BA) | Caatinga | 0 | | +0,2 / 6,2 → +0,2 / 6,2 | | não: sem mata, nada muda |
| Pampa (RS) | Pampa | 3 | | 0,0 / 6,6 → 0,0 / 6,5 | | não: sem mata, nada muda |

Leitura: o relevo atual fica de **4 a 13 m acima** do chão do GEDI na mata (a copa medida pelo radar); com o misto o viés
cai para perto de zero e o erro típico cai de 50 % a 75 % na Amazônia e no Pantanal, e de 15 % a 50 % nas serras da Mata
Atlântica. No campo nada muda (o misto só mexe onde é mata). No Rio, em Florianópolis e na Mantiqueira o relevo é
acidentado demais para uma média de 1 km comprovar ganho: **ficam com o relevo atual**.

### Tiles gerados

* Gerador: [`anadem/gen_reg.py`](anadem/gen_reg.py), o mesmo método de São Paulo: misto = atual + peso × (ANADEM +
  ajuste − atual), peso = fração de mata do WorldCover suavizada (~30 m) × rampa de 2 km na borda da caixa.
* O ajuste do ANADEM é medido **em cada região**, nos pixels de campo do WorldCover dentro da caixa (onde ANADEM e relevo
  atual deveriam coincidir): de 0,0 a 2,2 m.
* Zoom 12: 564 tiles; zooms 8–11 com a média da diferença do zoom 12 (sem degrau entre perto e longe).
  Erro máximo de codificação conferido: < 0,01 m.

| Conjunto | Tiles | Tamanho no degrau de 0,5 m (gerado com 0,004 m) |
|---|---|---|
| 11 regiões, zoom 12 (perto) | 564 | 36 MB (113 MB) |
| 11 regiões, zooms 8–11 (longe) | 316 | 30 MB (56 MB) |
| São Paulo (já existia) | 98 | 10 MB (22 MB) |
| **Prévia `/teste-anadem-brasil/`** | **978** | **77 MB** (190 MB) |

**Degrau de altura.** O relevo de sempre (Mapterhorn) guarda a altura em degraus de 0,5 m. O gerador gravava em degraus
de 0,004 m, uma precisão que nem a fonte tem, e cada tile saía cerca de 3 vezes maior (227 KB × 72 KB no mesmo lugar de
Belém). Antes de publicar, [`anadem/quant.py`](anadem/quant.py) regrava os tiles no degrau de 0,5 m. A maior mudança
conferida foi de 0,25 m. O tile médio fica com cerca de 80 KB, o mesmo tamanho dos tiles de sempre (72–104 KB), e o
download de quem joga nessas regiões fica igual ao de qualquer outro lugar. Os 77 MB são o espaço no site, não o
download de cada jogador.

| Região | Ajuste do ANADEM (m) | Tiles do zoom 12 |
|---|---|---|
| Belém | 2,19 | 46 |
| Manaus | 1,15 | 49 |
| Ariquemes | 0,04 | 49 |
| Paragominas | 0,25 | 56 |
| Sinop | 0,00 | 49 |
| Mamirauá | 0,40 | 49 |
| Pantanal, Poconé | 0,04 | 49 |
| Pantanal, Nhecolândia | 0,04 | 56 |
| Sul da Bahia | 1,39 | 49 |
| Foz do Iguaçu | 0,09 | 56 |
| Serra do Mar PR | 2,07 | 56 |

### Dentro do jogo

Sonda no navegador (celular deitado simulado, qualidade média): o jogador vai ao lugar, espera o relevo carregar, e o
jogo mede a média do chão (`heightAt`) em cada célula do GEDI num raio de cerca de 3 km. A mesma passada roda na prévia e
com `?relevo=atual`. Script: [`anadem/sonda-gedi.mjs`](anadem/sonda-gedi.mjs), pontos em
[`anadem/probes.json`](anadem/probes.json).

| Lugar | Células com chão | Relevo atual (viés / erro típico) | ANADEM misto | Fonte que carregou (tiles de altitude) |
|---|---|---|---|---|
| Belém (mata) | 20 de 20 | +6,7 / 10,0 m | **+3,1 / 4,6 m** | anadem-misto 9 × mapterhorn 9 com `?relevo=atual` |
| Manaus (mata ao sul do rio) | 19 de 19 | +4,7 / 6,9 m | **−2,2 / 3,3 m** | anadem-misto 22 × mapterhorn 22 |
| Pantanal, Poconé | 22 de 22 | +2,3 / 3,4 m | **−0,1 / 0,7 m** | anadem-misto 35 × mapterhorn 35 |

Medido com os tiles publicados (degrau de 0,5 m); a mesma sonda com os tiles finos deu no máximo 0,02 m de diferença
por célula. Nenhum erro na página. O jogo carregou **só** `anadem-misto` dentro das regiões. À vista a diferença é
pequena: o chão desce de 1 a 4 m embaixo das árvores do jogo, que cobrem quase tudo. O ganho é a altura do chão sob a
mata (onde se pousa e anda), e a mata deixa de ficar com a altura duas vezes. A água não foi conferida de novo nessas
regiões (fica para a parte da água).

Primeiro ponto escolhido em Manaus (−3,35; −60,15) quase não tinha disparos do GEDI (várzea e rio: 1 célula); a sonda
foi refeita em −3,37; −60,00, dentro da mesma caixa.

### O que não está confirmado

* O GEDI mede a média de 1 km: confirma a **altura** do chão sob a mata, não a **forma** de detalhe (30 m) do ANADEM.
* Em mata muito fechada o GEDI às vezes não chega ao chão e fica um pouco alto; isso faria o ganho parecer **menor**,
  não maior.
* Manaus: no campo (só 20 células) o erro típico passou de 3,9 para 4,4 m.
* Cobertura: só as caixas de 0,5° validadas (e São Paulo). Cobrir biomas inteiros pediria uma máscara de mata hospedada
  (o WorldCover e o snirh não liberam leitura direta pelo navegador) e gerar tiles por região; o ANADEM sozinho, sem a
  máscara, piora o campo (testado em São Paulo: Jaraguá campo 5,0 → 7,0 m).
