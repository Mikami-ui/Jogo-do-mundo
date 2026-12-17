# Prédios: altura de satélite onde o mapa não mede (17/12/2026, ramo de desenvolvimento e prévia `/teste-imagens/`)

## O problema

- Os prédios do jogo vêm do Overture Maps (contornos do OSM + Google + Microsoft). A altura vem do mapa (`height`, ou
  andares × 3,1 + 1). Onde o mapa não tem, o jogo chuta pela área da planta, no máximo ~11 m.
- **Quanto o mapa mede** (tile z14 do Overture, release de 16/12/2026):

  | Cidade | Prédios com altura |
  |---|---:|
  | São Paulo (Paulista) | 90% |
  | Fortaleza (Meireles) | 92% |
  | Manhattan | 92% |
  | Brasília (Asa Sul) | 69% |
  | Porto Alegre (Centro) | 24% |
  | Copacabana | 23% |
  | Balneário Camboriú | 5% |
  | BH (Savassi) | 1% |
  | Buenos Aires (Centro) | 1% |
  | Recife (Boa Viagem) | 0% |
  | Parobé | 0% |

  Cidades inteiras de torres (Boa Viagem, Balneário, Buenos Aires, BH) ficavam com casinhas de 3 a 11 m.

## A fonte: GlobalBuildingAtlas (GBA)

- **O que é:** altura e contorno de ~2,75 bilhões de prédios do mundo inteiro, estimados de imagens de satélite
  (Universidade Técnica de Munique: Zhu et al. 2025, *Earth System Science Data* 17, 6647,
  doi:10.5194/essd-17-6647-2025).
- **De onde o jogo lê:** a versão LoD1 em Parquet do Source Cooperative
  (`data.source.coop/tge-labs/globalbuildingatlas-lod1/`, 922 arquivos de 5° × 5°, 225 GB). O servidor libera CORS
  e aceita leitura por pedaços (HTTP Range).
- **Licença: CC BY-NC 4.0** (uso não comercial, com crédito; README do repositório `zhu-xlab/GlobalBuildingAtlas`).
  O crédito está nas duas linhas de fontes do jogo (`ui.html`). **Se o jogo um dia for vendido ou tiver anúncio, esta
  fonte tem de sair** (basta não criar `this.gba` em `src/world.js`: o resto volta ao chute).
- **O que ele não resolve:** prédio que nenhum mapa tem. O galpão em L de Parobé (-29,636; -50,868) não está no OSM,
  no Overture nem no GBA. No GBA, ali só há contornos pequenos do Google e da Microsoft, com 0,2 a 1,4 m
  (`validacao/parobe.py`). Para ele aparecer, alguém tem de desenhá-lo no OpenStreetMap.

## Como o jogo lê (`src/gba.js`)

- **Rodapé:** o rodapé do arquivo de 5° (0,6 a 1,1 MB) é baixado uma vez por região. Ele traz, para cada grupo de
  16.384 prédios, a caixa (mín./máx. das colunas `bbox.*`). O arquivo é ordenado no espaço.
- **Grupos:** só as colunas `height` e `bbox` dos grupos que cruzam a célula de 2,4 km (~0,4 MB por grupo; o contorno
  não é baixado). Os grupos lidos ficam guardados (até 24), e a célula vizinha reaproveita.
- **Casamento:** o prédio do mapa casa com a **menor caixa do GBA que contém o centro dele** (a torre dentro da caixa
  da quadra). Comparado com casar pelos contornos, dá o mesmo prédio em mais de 90% dos casos; quando difere, a
  altura difere ~1 m (`validacao/caixa.py`).
- **Quem recebe:** prédio sem altura no mapa, no chão, que não é ruína nem túmulo, com ≥ 100 m² (`gbaQuer`).
- **Ordem e limites:**
  - uma célula por vez, a mais perto primeiro;
  - só célula com ≥ 10 desses prédios;
  - célula que cruza mais de 8 grupos é deixada de lado;
  - desligado na qualidade baixa;
  - rede caiu: tenta de novo 20 s depois.
- **Troca no lugar:** o quarteirão já montado é refeito no mesmo quadro (`ch.redo` em `updateChunks`). O prédio não
  some nem pisca.
- **Leitor:** `hyparquet` + `fzstd`, que somam 69 KB no `game.js`. O fzstd fica ~2× mais lento se receber o buffer de
  saída (compara o buffer com 1, e isso vira um texto do buffer inteiro); o jogo deixa ele alocar.

## A regra: GBA ≥ 12 m → altura = máx(1,4 × GBA, chute); senão fica o chute

- **O GBA erra de jeitos diferentes por altura** (`validacao/valida.py`, `valida.json`):
  - achata os prédios altos: dá 0,37 a 0,66 × a altura do mapa nos prédios de 12 m ou mais (mediana por cidade), em todas as cidades;
  - nos baixos, não ganha do chute pela área.
- **Escolha da regra** (`validacao/hibrido.py`, casando pelos contornos): limiar e fator escolhidos deixando cada
  cidade de fora (10 cidades):

  | Prédios | Chute | Regra |
  |---|---:|---:|
  | Altos (≥ 12 m) | 23,7 m | 12,4 m |
  | Todos | 10,7 m | 6,9 m |
  | Casas (< 12 m) | 2,4 m | 2,9 m |

  Erro mediano por cidade, média entre as cidades.
- **Conferido com o código do jogo** (`gba-cidades.mjs` → `gba-cidades.json`, 12 cidades):
  - usa o tile do Overture que o jogo baixa, o leitor e o casamento por caixa do jogo, e o meio da faixa do chute;
  - onde o mapa mede, finge que não mede e compara:

  | Prédios (altura do mapa) | Chute | Com o GBA |
  |---|---:|---:|
  | Altos (≥ 12 m) | 24,8 m | 15,7 m |
  | Muito altos (≥ 30 m) | 45,6 m | 33,6 m |
  | Todos | 11,6 m | 7,9 m |
  | Casas (< 12 m) | 2,3 m | 2,5 m |

  - **Por cidade:** melhora os altos em todas (Brasília 15,4 → 6,2 m; Copacabana 26 → 13,5 m; Porto Alegre 29 → 17,5 m)
    e fica igual em Fortaleza. Casas iguais, menos Buenos Aires (1,8 → 3,3 m).
  - **Fator 1,8 em vez de 1,4:** ganha um pouco no total, mas fora da amostra (deixando cada cidade de fora) melhora
    5 cidades e piora 6. Ficou o 1,4.
- **Onde o mapa não mede:**

  | Cidade | Prédios que sobem | Mediana | Maior |
  |---|---:|---:|---:|
  | Balneário Camboriú | 931 | 30 m | 133 m |
  | BH (Savassi) | 1.029 | 24 m | 71 m |
  | Copacabana | 818 | 23 m | 56 m |
  | Buenos Aires | 783 | 22 m | 68 m |
  | Boa Viagem | 428 | 30 m | 78 m |
  | Parobé | 3 | — | — |

  Os prédios mais altos de verdade continuam baixos demais (o GBA achata). Melhor que o chute, mas não é a altura
  real: para isso, só o mapa.

## No jogo (celular simulado, 915 × 412, qualidade média)

- **Boa Viagem:** prédios montados com mais de 20 m foram de 99 para 307, com 3,4 MB baixados e sem erro. A orla
  virou um paredão de torres, como é de verdade (`boa-viagem-antes-depois.jpg`).
- **Balneário Camboriú:** foram de 75 para 283, com 4,2 MB nas duas primeiras células e sem erro.
- **Dados:**
  - 1,8 a 4,2 MB na primeira célula de uma região (com o rodapé) e ~0,4 a 1,5 MB nas vizinhas;
  - Manhattan tem só 6 prédios grandes sem altura na célula e não baixa nada;
  - São Paulo tem 203: baixa, e 70 sobem.
- **Processamento** (medido no computador da nuvem, com os dados já baixados):
  - rodapé: 3 a 9 ms;
  - cada grupo: 10 a 15 ms (descompactar, montar as caixas, indexar). Um celular deve levar 3 a 5 vezes isso, em
    pedaços separados por download.

## Testes (`tests/geo/predios.test.mjs`)

- **Nome do arquivo e regra:** nome do arquivo de 5° (meridiano zero e equador inclusive), a regra (12 m, × 1,4) e
  quem pode receber a altura.
- **Índice:** a menor caixa ganha da quadra em volta; caixa que passa da borda entra; caixa fora da área não entra.
- **Leitura:** com um Parquet pequeno no formato do GBA (`gba-fixture.py` → `gba-fixture.parquet`):
  - lê por pedaços só os grupos que cruzam a célula;
  - guarda o que leu (a segunda célula não baixa nada);
  - arquivo que não existe (mar) não trava;
  - célula com grupos demais desiste sem baixar grupo.
- **Rede:** se a rede cai, dá erro e tenta de novo. Um servidor que ignora o pedido de pedaço (mandaria 1 GB) é
  recusado antes de baixar.
- **No mundo:**
  - o prédio sem altura sobe para 1,4 × GBA;
  - baixo no GBA, medido pelo mapa e casinha ficam iguais;
  - o quarteirão montado é trocado no mesmo quadro;
  - não lê a célula de novo;
  - na qualidade baixa, não lê nada.
- **Auditoria:** o resumo da auditoria das 12 cidades tem de manter o ganho nos altos e as casas quase iguais.
