# Atlas · vento, largura das vias e continuidade da água

[**Jogar A · adaptativa**](https://mikami-ui.github.io/Jogo-do-mundo/teste-relevo/?v=4533aebacf) · [**Jogar B · mais ampla**](https://mikami-ui.github.io/Jogo-do-mundo/teste-relevo/?v=4533aebacf&vias=amplas)

Recomendo A. Nos trechos livres, duas faixas locais somam 9,50 m, com uma folga total de 3,30 m depois de reservar espaço para dois caminhões e suas margens. Em B, a mesma via pode chegar a 14,80 m, o que muda bastante a escala visual do bairro. B vale só para a URL com `vias=amplas`. Abra os dois links no mesmo local e observe trechos com e sem casas próximas. A diferença pode desaparecer junto de uma fachada ou em vias com medida informada.

## Espaço para veículos

O colisor do jogador mede 0,68 m de diâmetro. Três lado a lado ocupam 2,04 m. Usei essa referência para comparar escalas. O volume externo do caminhão de teste mede 12 × 2,60 × 4,40 m. Reservei 25 cm de cada lado, totalizando 3,10 m por veículo em reta. A largura interna da cabine, assentos e ocupantes ainda precisam de um modelo específico. As caixas de teste só aparecem nas cenas de diagnóstico.

| Pista útil em metros | Prévia anterior | A | B |
|---|---:|---:|---:|
| Local de mão dupla livre | 7,40 | 9,50 | 14,80 |
| Local junto à casa de teste | 5,70 | 5,70 | 5,70 |
| Duas vias paralelas com eixos a 11 m, cada | 7,40 | 9,50 | 10,00 |
| Local a 6 m da margem | 7,40 | 8,10 | 8,10 |
| Secundária em encosta | 8,20 | 11,00 | 16,40 |
| Principal livre | 8,80 | 12,00 | 17,60 |
| Principal com quatro faixas | 14,80 | 18,00 | 20,00 |
| Serviço industrial de mão dupla | 8,50 | 13,00 | 17,00 |
| Ponte principal | 8,80 | 8,80 | 8,80 |
| Beco com medida explícita | 3,00 | 3,00 | 3,00 |

As medidas explícitas e as larguras por faixa têm prioridade. O aumento atua sobre estimativas quando o mapa permite. A função de amostragem considera os edifícios locais, os passeios e a parte externa das curvas. Um índice temporário por bloco limita a expansão junto a vias paralelas e margens conhecidas. A pista afunila nas aproximações alinhadas de pontes com apoio na mesma cota. Não movi construções. Edificações ausentes, eixos mal posicionados, conflitos já existentes e limites entre blocos ainda podem gerar sobreposições. A geometria não certifica circulação em todas as vias.

| Capturas do motor | Anterior | A | B |
|---|---|---|---|
| Caminhões | ![Antes](antes/dupla.png) | ![A](A/dupla.png) | ![B](B/dupla.png) |
| Fachada | ![Antes](antes/fachada.png) | ![A](A/fachada.png) | ![B](B/fachada.png) |
| Curva | ![Antes](antes/curva.png) | ![A](A/curva.png) | ![B](B/curva.png) |
| Canteiro | ![Antes](antes/paralelas.png) | ![A](A/paralelas.png) | ![B](B/paralelas.png) |
| Margem | ![Antes](antes/margem.png) | ![A](A/margem.png) | ![B](B/margem.png) |

Os dez controles viários usam dados sintéticos no World. Nos centroides amostrados, a diferença de altura entre asfalto e piso ficou abaixo de 0,001 m. O vão medido no viaduto foi 4,90 m. A passagem junto à casa fica abaixo dos 6,20 m exigidos para o cruzamento de dois caminhões com margem. Na [simulação de uma curva de 90°](../sweep.mjs) de raio 30 m, o espaço radial ocupado com folgas foi 3,98 m para o caminhão, 4,39 m para o ônibus, 7,62 m para a carreta de 19 m e 14,65 m para a composição de 28 m. O raio, a posição da trajetória e o tráfego oposto continuam determinantes.

[Geometria anterior](antes/vias.json) · [Geometria A](A/vias.json) · [Geometria B](B/vias.json). O campo range indica a largura nas seções medidas e width indica a largura nominal do primeiro eixo.

## Nuvens e vento

Com clima ao vivo e hora atual, o jogo solicita ao [Open-Meteo](https://open-meteo.com/en/docs) ventos nos níveis de 850, 500 e 250 hPa, aproximadamente 1,5, 5,5 e 10,4 km. As nuvens locais usam interpolação pela altitude, e os cirros recebem o vento alto. Na órbita, a cobertura baixa, média e alta pondera os vetores numa malha de 266 pontos. A animação do detalhe é acelerada 450 vezes para ser visível com a câmera parada. A cobertura continua georreferenciada. É uma aproximação com vento de modelo meteorológico, sem rastreamento individual de nuvens por satélite.

O indicador “vento em altitude” sinaliza dados disponíveis em ao menos parte da malha. O vento expira na virada da hora de previsão. Lacunas usam a animação de reserva. Se o serviço recusar os parâmetros com 400 ou 422, o jogo tenta a consulta anterior. A carga normal usa os mesmos quatro lotes orbitais, com mais campos e uma textura RGBA adicional de 1.248 bytes. O shader com vento avalia duas fases para evitar saltos.

| Início | Após 12 s, vento de oeste | Após 12 s, vento de leste |
|---|---|---|
| ![Início](vento/270-0.png) | ![Leste](vento/270-12.png) | ![Oeste](vento/90-12.png) |

[Ensaio de vento](../vento.py) com a câmera fixa no Atlântico a 6.706.638 m, −22,735°, −8,879°, qualidade Baixa e relógio em 21/03/2025 às 13 UTC. Os dados controlados de 10, 20 e 30 m/s têm pesos de 25%, 50% e 25%. O melhor alinhamento no recorte central de 720 × 405 foi de +4 e −4 pixels, respectivamente. A diferença média entre os instantes 31,999 e 32,001 s foi inferior a 0,006 nível de cinza. O teste de integração da prévia conferiu o acionamento automático do vento. A máscara MODIS foi verificada em separado com resposta sintética. O serviço público Open-Meteo retornou HTTP 403 neste ambiente. O vento da data real e o custo de rede continuam sem confirmação.

## Lagos e rios

* No controle de rio largo, faces vizinhas atribuíam alturas diferentes ao mesmo vértice. A nova superfície compartilha as cotas e limita o desnível por aresta. A diferença entre faces no mesmo ponto caiu de 17 m para zero, preservando os 6.432 m² projetados. O teste cobre o interior do polígono. A continuidade entre blocos independentes ainda depende dos dados.
* A calçada parcial recortava a água ao longo de todo o segmento. No teste de 144 m² com 24 m² de asfalto e 9,6 m² de passeio, restavam 100,8 m² de água. Agora restam os 110,4 m² esperados.
* O lago com ilha manteve 8.040 m² e o lago com rua, aproximadamente 8.208 m². O rio linear permaneceu contínuo e a água sob a ponte permaneceu presente. A lagoa intermitente apareceu em clima úmido e ficou seca no teste árido. A classificação automática de lagoas por imagem continua fora do jogo.

| Rio antes | Rio depois |
|---|---|
| ![Antes](antes/poligono.png) | ![Depois](A/poligono.png) |

[Água anterior](antes/agua.json) · [Água A](A/agua.json) · [Água B](B/agua.json) · [Testes de área](../../waterGeometry.test.mjs). As imagens usam geometrias controladas e o renderizador do jogo. Não houve nova confirmação em campo dos lagos reais.

## Medições e entrega

Chromium com SwiftShader, emulação de toque em 844 × 390, 390 × 844 e 667 × 320. Sem aparelho físico. O ensaio de geração usou a [cena grade](../cenas.js) em Baixa, três rodadas por versão intercaladas em ordem OAB, ABO, BOA. Cada rodada descartou cinco aquecimentos e mediu 25 montagens. A tabela mostra medianas das rodadas.

| [Medições](grade.json) | O, anterior | A | B |
|---|---:|---:|---:|
| Montagem do bloco, ms | 32,7 | 34,9 | 31,7 |
| Percentil 95 por rodada, ms | 46,5 | 53,3 | 55,7 |
| Segmentos | 1.800 | 1.800 | 1.800 |
| Vértices do asfalto e laterais | 32.400 | 32.400 | 32.400 |
| Triângulos | 10.800 | 10.800 | 10.800 |

A mediana de A subiu 2,2 ms e a cauda aumentou nos dois modos. O índice temporário acrescenta trabalho durante a montagem. Há variação entre rodadas. Esses números não medem FPS. Faltam medições comparáveis de FPS, memória, carga inicial e transferência real desta revisão em aparelho físico. Nenhum modo gráfico foi reduzido.

A base desta revisão é 6895690 no branch codex/atlas-relevo-vias-aguas. O jogo foi compilado em ae0d357, versão 4533aebacf. O [commit da prévia](https://github.com/Mikami-ui/Jogo-do-mundo/commit/d5bda7e523403d57210903fbd003d223f89db3d4) alterou somente três arquivos em /teste-relevo/. O GitHub Pages informou built e os três arquivos remotos coincidiram byte a byte com os testados. As duas URLs públicas devolveram HTTP 403 neste ambiente. O jogo principal, os mapas, os mosaicos orbitais e as prévias antigas ficaram intactos.

Passaram os 61 testes de `node --test tests/geo/*.test.mjs` e o build com `./build.sh`. Os controles [de cenas](../cenas.py) renderizaram nos três modos gráficos. O [teste da prévia](../../preview.py) usa serviços controlados, percorre controles do globo por toque, checa o isolamento das preferências e cruza o Polo Norte. Para comparar os modos, rode o mesmo comando com e sem `--amplas`.
