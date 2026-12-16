# ANADEM no Brasil · comparação com o relevo atual

**Decisão:** o relevo do mundo continua o mesmo (Mapterhorn; no Brasil é o Copernicus GLO-30). O ANADEM entra **só
numa prévia** e **só em São Paulo**, a única região onde houve referência independente (laser da Prefeitura) e a melhora
foi comprovada. Lá ele é usado **só onde é mata** (relevo "misto"), com rampa de 2 km até o relevo atual na borda da
região. Fora da lista de tiles da prévia, e se um tile dela falhar, o jogo carrega o Mapterhorn como sempre.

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
  vale). A mata ciliar fica nos vales, então a borda não é um teste limpo. **Inconclusivo**: não aplicado.
* Pantanal: o degrau dos capões cai para 1,6–2,4 m (o real é 1–3 m) e o campo fica igual e mais liso. **Plausível, mas
  sem referência independente**: não aplicado. É o próximo candidato se aparecer um laser ou o GEDI.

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
