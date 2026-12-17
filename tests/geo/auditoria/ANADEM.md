# ANADEM no Brasil · comparação com o relevo atual

**Decisão:** o relevo base continua o Mapterhorn (no Brasil é o Copernicus GLO-30). O ANADEM entra **só onde a melhora
foi comprovada** contra uma referência independente. Publicado no jogo oficial em 17/12/2026 (tiles em `/anadem/` no
site; a prévia `/teste-anadem-brasil/` usa a mesma pasta; `?relevo=atual` volta ao relevo de sempre para comparar):

* São Paulo, com o laser da Prefeitura (seções 1, 4 e 5);
* 38 regiões de 0,5° × 0,5° (cerca de 55 × 55 km cada), com o laser de satélite GEDI da NASA:
  * primeira leva (seção 6): Manaus, Belém, Ariquemes, Paragominas, Sinop, Mamirauá, Pantanal (Poconé e Nhecolândia),
    Sul da Bahia, Foz do Iguaçu e Serra do Mar do Paraná;
  * segunda leva (seção 7): Porto Velho, Rio Branco, Macapá, Santarém, Flona Tapajós, Anavilhanas, Presidente
    Figueiredo, Tefé, Parintins, Altamira, Marabá, Carajás, Itaituba, São Gabriel da Cachoeira, Cruzeiro do Sul, Humaitá,
    Alta Floresta, Corumbá, Cáceres, Porto Jofre, Bonito, Joinville, Porto Seguro, Ilhéus, Sooretama, Vitória e Iguape.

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

## 7. Segunda leva: capitais e lugares conhecidos (33 candidatos)

Mesmo método e mesma regra da seção 6, decididos antes de gerar os tiles. Os candidatos são capitais e lugares
conhecidos dos biomas onde a primeira leva foi aprovada (Amazônia, Pantanal e Mata Atlântica): lista em
[`anadem/candidatas.py`](anadem/candidatas.py), validação com [`anadem/val_novas.py`](anadem/val_novas.py), resultados
em `anadem/gedi-leva2-10.json` (desvio < 10 m dentro da célula) e `anadem/gedi-leva2-30.json` (< 30 m, usado só onde
o filtro de 10 m deixa menos de 40 células de mata, como nas serras da seção 6).

Esclarecimento da regra do campo: ela só vale com 10 células de campo ou mais. Com menos que isso a comparação não
mede nada (na seção 6 já era assim: Serra do Mar PR tinha 1 célula de campo). Nesses casos vale o teste de "todas".

Caixas sem nenhum tile em comum com as da seção 6, com São Paulo ou entre si (conferido com a rampa de 2 km). Ubatuba
dividiria um tile de longe com São Paulo, mas foi reprovada de qualquer jeito.

| Lugar | Bioma | Filtro | Mata: células | Mata | Campo | Todas | Decisão |
|---|---|---|---|---|---|---|---|
| Porto Velho (RO) | Amazônia | < 10 m | 471 | +11,9 / 17,7 → −2,0 / 4,9 | −0,3 / 2,1 → −0,4 / 1,9 (70 cél.) | +5,4 / 9,9 → −1,1 / 4,3 | **aprovada** (−72 %) |
| Rio Branco (AC) | Amazônia | < 10 m | 308 | +10,9 / 16,2 → −0,7 / 5,2 | +1,4 / 6,7 → +1,2 / 6,5 (93 cél.) | +3,8 / 7,3 → +0,4 / 5,0 | **aprovada** (−68 %) |
| Macapá (AP) | Amazônia | < 10 m | 373 | +10,1 / 15,0 → −2,5 / 4,4 | +2,3 / 6,3 → +1,9 / 6,3 (99 cél.) | +3,8 / 6,6 → −1,0 / 3,6 | **aprovada** (−71 %) |
| Santarém e Alter do Chão (PA) | Amazônia | < 10 m | 144 | +10,3 / 15,3 → −3,5 / 6,7 | +1,6 / 2,8 → +1,2 / 3,0 (30 cél.) | −3,8 / 7,4 → −4,4 / 6,9 | **aprovada** (−56 %) |
| Floresta Nacional do Tapajós (PA) | Amazônia | < 10 m | 377 | +18,2 / 27,2 → +2,3 / 7,5 | +0,1 / 6,5 → −1,1 / 6,7 (28 cél.) | +7,6 / 15,2 → −1,7 / 6,3 | **aprovada** (−72 %) |
| Anavilhanas e Novo Airão (AM) | Amazônia | < 10 m | 546 | +11,3 / 16,9 → −4,4 / 8,0 | — | +6,8 / 13,9 → −6,4 / 10,4 | **aprovada** (−53 %) |
| Presidente Figueiredo (AM) | Amazônia | < 10 m | 212 | +11,1 / 17,6 → −0,2 / 11,6 | — | +11,2 / 17,8 → +0,6 / 11,8 | **aprovada** (−34 %) |
| Tefé (AM) | Amazônia | < 10 m | 1151 | +8,6 / 12,9 → −3,0 / 5,1 | — | +6,4 / 10,4 → −3,5 / 5,7 | **aprovada** (−61 %) |
| Parintins (AM) | Amazônia | < 10 m | 405 | +11,8 / 17,6 → −1,0 / 5,5 | +0,8 / 3,6 → +0,1 / 2,3 (4 cél.) | +0,1 / 3,8 → −1,5 / 3,1 | **aprovada** (−69 %) |
| Altamira (PA) | Amazônia | < 10 m | 65 | +8,5 / 13,5 → −3,7 / 7,9 | +1,1 / 8,9 → +1,1 / 8,7 (74 cél.) | −0,4 / 7,7 → −3,3 / 7,6 | **aprovada** (−42 %) |
| Marabá (PA) | Amazônia | < 10 m | 298 | +7,8 / 11,8 → −1,0 / 4,5 | +0,3 / 4,0 → +0,2 / 4,0 (180 cél.) | +1,6 / 5,2 → −0,6 / 4,1 | **aprovada** (−62 %) |
| Carajás (PA) | Amazônia | < 10 m | 53 | +11,5 / 17,2 → +2,8 / 8,1 | −0,2 / 2,8 → −0,2 / 2,7 (18 cél.) | +3,0 / 9,3 → −0,3 / 6,1 | **aprovada** (−53 %) |
| Itaituba (PA) | Amazônia | < 10 m | 124 | +7,5 / 12,6 → −1,8 / 5,5 | +1,6 / 4,8 → +1,0 / 4,6 (48 cél.) | +2,6 / 7,7 → −1,4 / 5,1 | **aprovada** (−56 %) |
| São Gabriel da Cachoeira (AM) | Amazônia | < 10 m | 1154 | +12,1 / 17,9 → +1,7 / 5,5 | — | +11,7 / 17,3 → +1,6 / 5,5 | **aprovada** (−69 %) |
| Cruzeiro do Sul (AC) | Amazônia | < 10 m | 531 | +11,6 / 17,1 → −0,2 / 4,5 | +0,2 / 3,0 → −0,6 / 3,4 (45 cél.) | +8,7 / 13,1 → −0,0 / 4,7 | **aprovada** (−74 %) |
| Humaitá (AM) | Amazônia | < 10 m | 1070 | +14,0 / 20,8 → −0,5 / 3,7 | −0,2 / 0,6 → −0,4 / 0,7 (33 cél.) | +12,6 / 18,7 → −0,5 / 3,5 | **aprovada** (−82 %) |
| Alta Floresta (MT) | Amazônia | < 10 m | 213 | +7,8 / 12,0 → −2,3 / 8,6 | +1,7 / 6,5 → +1,6 / 6,5 (253 cél.) | +2,2 / 7,8 → −0,6 / 7,1 | **aprovada** (−28 %) |
| Soure, Marajó (PA) | Amazônia | < 10 m | 77 | +4,5 / 6,8 → −5,9 / 8,7 | −0,3 / 0,6 → −0,4 / 0,7 (335 cél.) | +0,1 / 1,3 → −0,5 / 1,1 | não: **piora** (mangue e várzea) |
| Corumbá (MS) | Pantanal | < 10 m | 107 | +6,0 / 12,3 → +2,7 / 9,4 | −1,5 / 6,0 → −1,9 / 6,2 (2 cél.) | +0,3 / 1,0 → +0,2 / 0,9 | **aprovada** (−24 %) |
| Cáceres (MT) | Pantanal | < 10 m | 156 | +4,8 / 7,5 → +0,9 / 2,5 | +0,2 / 1,5 → +0,1 / 1,4 (156 cél.) | +1,5 / 3,4 → +0,4 / 1,9 | **aprovada** (−66 %) |
| Porto Jofre, Transpantaneira (MT) | Pantanal | < 10 m | 832 | +5,9 / 8,8 → +1,4 / 2,3 | — | +3,2 / 4,8 → +0,5 / 1,2 | **aprovada** (−74 %) |
| Miranda (MS) | Pantanal | < 10 m | 16 | +1,0 / 5,2 → −1,1 / 4,3 | +0,7 / 4,0 → +0,7 / 3,0 (15 cél.) | +0,3 / 1,0 → −0,2 / 1,0 | não: poucas células de mata |
| Bonito (MS) | Cerrado/Mata Atlântica | < 10 m | 58 | +7,0 / 15,1 → +2,9 / 10,2 | +2,3 / 6,0 → +2,2 / 5,8 (319 cél.) | +2,7 / 8,1 → +2,0 / 7,7 | **aprovada** (−33 %) |
| Curitiba (PR) | Mata Atlântica | < 10 m | 0 | — | −5,5 / 10,8 → −6,4 / 10,4 (28 cél.) | +0,6 / 7,3 → −0,4 / 7,2 | não: sem mata plana; com < 30 m não melhora |
| Joinville (SC) | Mata Atlântica | < 10 m | 198 | +7,5 / 11,2 → +3,3 / 5,8 | −0,7 / 1,1 → −0,7 / 1,2 (18 cél.) | +2,4 / 5,3 → +0,8 / 3,0 | **aprovada** (−48 %) |
| Blumenau (SC) | Mata Atlântica | < 10 m | 0 | — | −1,1 / 5,1 → −1,3 / 4,5 (16 cél.) | −0,1 / 5,0 → −0,9 / 4,9 | não: poucas (desvio < 10 m); ganho de 13 % com < 30 m |
| Porto Seguro (BA) | Mata Atlântica | < 10 m | 177 | +11,8 / 17,4 → +4,1 / 7,0 | +3,0 / 4,5 → +2,1 / 3,9 (38 cél.) | +3,9 / 6,1 → +1,1 / 3,4 | **aprovada** (−60 %) |
| Ilhéus (BA) | Mata Atlântica | < 10 m | 107 | +7,9 / 12,9 → +3,3 / 7,0 | −3,6 / 5,4 → −4,3 / 6,5 (1 cél.) | +1,7 / 5,3 → +0,7 / 3,1 | **aprovada** (−45 %) |
| Sooretama e Linhares (ES) | Mata Atlântica | < 10 m | 266 | +13,2 / 19,6 → +5,6 / 8,4 | +0,3 / 1,0 → +0,3 / 0,9 (68 cél.) | +3,5 / 5,4 → +1,1 / 3,1 | **aprovada** (−57 %) |
| Vitória (ES) | Mata Atlântica | < 30 m | 59 | +10,0 / 14,9 → +5,4 / 8,9 | +2,4 / 9,8 → +1,9 / 9,8 (63 cél.) | +2,9 / 8,4 → +1,9 / 7,6 | **aprovada** (−40 %) |
| Iguape e Cananéia (SP) | Mata Atlântica | < 10 m | 359 | +7,2 / 10,9 → +0,3 / 3,0 | −0,3 / 1,9 → −0,7 / 2,3 (2 cél.) | +3,1 / 5,7 → +0,2 / 2,4 | **aprovada** (−73 %) |
| Ubatuba (SP) | Mata Atlântica | < 10 m | 12 | +4,6 / 12,6 → −0,6 / 3,7 | — | −0,2 / 0,9 → −0,3 / 0,8 | não: poucas; com < 30 m piora |
| Ilha Grande e Paraty (RJ) | Mata Atlântica | < 10 m | 3 | +3,8 / 5,7 → +2,4 / 4,1 | −10,9 / 17,4 → −11,2 / 17,8 (2 cél.) | +0,2 / 1,1 → +0,1 / 1,1 | não: poucas células de mata |


**27 aprovadas, 6 reprovadas.** Nos lugares aprovados o padrão da seção 6 se repete: o relevo atual fica de 5 a 18 m acima do
chão do GEDI na mata, e o misto corta o erro típico de 24 % a 82 % (mediana de 60 %). Ressalvas:

* **Soure (Marajó)**: a mata da ilha (várzea e beira de mangue) piora com o ANADEM: reprovada. É o primeiro lugar de
  Amazônia que piora; por isso a cobertura continua lugar por lugar, sem estender para o bioma inteiro.
* **Corumbá e Bonito**: aprovados pelo filtro de 10 m (−24 % e −33 %), mas com o de 30 m o ganho cai para 12–13 %
  (os morros do Urucum e da Bodoquena). O ganho é real no plano e pequeno no morro.
* **Anavilhanas**: o misto passa do ponto na mata alagada (viés −4,4 m), mas o erro ainda cai pela metade.
* **Curitiba, Blumenau, Ubatuba, Ilha Grande**: relevo acidentado ou pouca mata plana; como Tijuca e Florianópolis, sem
  ganho comprovado.

### Tiles da segunda leva

* Mesmo gerador ([`anadem/gen_reg.py`](anadem/gen_reg.py)), com as 27 caixas aprovadas acrescentadas; rodou em 3 frentes
  com listas de tiles separadas, juntadas depois ([`anadem/longe_parcial.py`](anadem/longe_parcial.py) refaz os zooms
  de longe de uma região só; foi usado em Sooretama, que terminou depois da junção).
* Ajuste do ANADEM medido no campo de cada região: de 0 a 3,1 m. Em Tefé, São Gabriel da Cachoeira, Anavilhanas e
  Porto Jofre quase não há campo aberto (menos de 2000 pontos), e o gerador usa ajuste 0.

| Conjunto | Tiles | Tamanho (degrau de 0,5 m) |
|---|---|---|
| Primeira leva (11 regiões) | 880 | 67 MB |
| Segunda leva (27 regiões) | 2037 | 160 MB |
| São Paulo | 98 | 10 MB |
| **Prévia `/teste-anadem-brasil/`** | **3015** | **238 MB** |

O site inteiro fica com 357 MB, abaixo do limite de 1 GB do GitHub Pages. Quem joga continua baixando só os tiles do
lugar onde está, do mesmo tamanho dos de sempre.

### Validação do que foi publicado

O gerador e a validação medem o ajuste do ANADEM cada um com a sua amostra de campo, e os dois valores diferem um
pouco: mediana de 0,07 m, até 0,9 m em Ilhéus e Tefé, e 4,5 m em São Gabriel (lá a validação achou um pouco de
campo e o gerador, abaixo do mínimo, usou 0). Para não
haver dúvida, a validação foi refeita nas 38 caixas publicadas **com o ajuste que o gerador usou**
([`anadem/val_publicado.py`](anadem/val_publicado.py), `anadem/gedi-publicado-*.json`). Todas continuam aprovadas pela
mesma regra (Nhecolândia, como antes, pelas 2134 células de "todas"). As que mais mudaram: Tefé −61 % → −53 %,
São Gabriel −69 % → −67 %, Anavilhanas −53 % → −48 % (o misto passa um pouco do ponto, viés −4 a −5 m na mata
alagada), Porto Jofre −74 % → −76 %.


### Dentro do jogo (segunda leva)

Mesma sonda da seção 6 ([`anadem/probes-leva2.json`](anadem/probes-leva2.json); pontos escolhidos com
[`anadem/pick_probe.py`](anadem/pick_probe.py): o lugar com mais células do GEDI na mata corrigida, longe da borda),
com os tiles publicados. Belém entrou de novo para conferir que a primeira leva não mudou.

| Lugar | Células com chão | Relevo atual (viés / erro típico) | ANADEM misto | Fonte que carregou |
|---|---|---|---|---|
| Porto Velho (mata) | 21 de 21 | +13,9 / 20,7 m | **+0,2 / 5,0 m** | só anadem-misto × só mapterhorn |
| Cáceres (Pantanal, mata e campo) | 20 de 20 | +4,1 / 6,1 m | **+1,3 / 2,2 m** | idem |
| Iguape (Mata Atlântica) | 21 de 21 | +7,1 / 10,5 m | **−0,6 / 2,1 m** | idem |
| Belém (repetido) | 20 de 20 | +6,7 / 10,0 m | **+3,1 / 4,6 m** (igual à seção 6) | idem |

Nenhum erro na página. Em Iguape o chão sob o jogador desce de 11 m para 3 m (planície costeira; o GEDI confirma o
chão a poucos metros acima do nível do mar).

