# Atlas · revisão de relevo, nuvens, vias e águas

[**Jogar a prévia**](https://mikami-ui.github.io/Jogo-do-mundo/teste-relevo/?v=263e3799e0) · [Ensaio MODIS](https://mikami-ui.github.io/Jogo-do-mundo/teste-relevo/?v=263e3799e0&nuvens=modis) · [Alterações de código](https://github.com/Mikami-ui/Jogo-do-mundo/compare/5f56132...580d5bb)

## Decisão para revisão

As correções de pista, contato e água estão na prévia. As medições abaixo demonstram ganhos em cenas reproduzíveis do motor. Ainda é preciso validá-las com os blocos reais das cidades e no celular. Não recomendo promover esta versão ao jogo oficial antes dessas verificações.

* ~~Mantive o Terrarium. Nenhuma região teve ganho comprovado com outra fonte.~~ **Atualizado:** a comparação com dados reais (ver [RELEVO.md](RELEVO.md)) mostrou ganho no Brasil; lá o relevo passou a vir do Copernicus GLO-30 via Mapterhorn, com a Terrarium no resto do mundo e como reserva.
* Separei a leitura de nuvens MODIS, disponível por parâmetro. O modo normal conserva as nuvens anteriores. Não houve verificação de uma observação real da NASA.
* Corrigi divergências de largura e contato com o piso, transições de vias alinhadas, parte dos vãos de viadutos e três problemas de geometria de água.
* Preservei a escala terrestre, os perfis gráficos, a fonte viária, o Open-Meteo terrestre, as malhas de terreno, os mapas do menu e do canto, a lógica das lagoas intermitentes e a composição das imagens da superfície orbital. As duas prévias antigas mantiveram as mesmas árvores Git.
* Os ensaios com volumes, sensores e dados locais existem apenas em testes. Não há veículos jogáveis, mudança de arquitetura, substituição de provedores ou detecção automática de lagoas.

## Como interpretar as evidências

O proxy deste ambiente recusou a conexão com os servidores geográficos por HTTP 403, inclusive nas tentativas com permissões ampliadas. Isso não testa CORS e não permite concluir que os provedores estejam fora do ar. Os [registros viários](acesso-vias.json) e [hidrográficos](acesso-agua.json) contêm coordenadas, identificadores dos blocos de relevo e falhas. O catálogo do OpenFreeMap falhou antes de fornecer o endereço dos vetores. Não houve validação local de ruas por imagens dos municípios.

As imagens comparativas foram capturadas no Chromium com WebGL por software. Nas tabelas de controle, [cenas.js](cenas.js) chama o World real com uma célula de teste, geometria conhecida, relevo analítico e luz fixa. Câmeras, feições e volumes são iguais nas duas versões de cada par. Os volumes coloridos são gabaritos de diagnóstico. A placa verde e as caixas de fachada são referências geométricas. Não representam fotos das cidades. Não foram usadas imagens geradas por IA.

## 1. Relevo

> **Atualizado:** o bloqueio HTTP 403 descrito abaixo não ocorreu na nova rodada. A comparação real das três fontes em 9 regiões e a decisão estão em [RELEVO.md](RELEVO.md) e [relevo_real.py](relevo_real.py). O texto a seguir é o registro da tentativa anterior.

O [estudo das fontes](RELEVO.md) inclui documentação, escala, cobertura conhecida, licenças, custos e limitações. Os [seis trajetos](perfis.json) abrangem Serra do Mar, Pão de Açúcar, Corcovado, Serra Gaúcha, Chapada Diamantina e Pantanal. Cada perfil mede 3 km de oeste a leste. É possível repetir o [ensaio](relevo.py) em rede com acesso aos provedores. O catálogo Mapterhorn lista GLO-30 nas células, mas não prova a procedência de cada pixel. O ponto de acesso AWS para leitura parcial do GeoTIFF também foi bloqueado.

Não existem pares válidos para gerar gráficos, comparar picos, medir ruído ou mostrar capturas da fonte candidata. Não houve troca de altitude, datum, malha ou física. Caminhada, voo e reserva entre duas fontes não se aplicam à versão entregue. Para uma troca futura, faltam verificar datum local, viés urbano do DSM, perfis em ambas as direções, transição entre blocos e falhas com o personagem em movimento.

Na amostra real local da Sierra Nevada, o teste de contato não encontrou erros em 16.129 vértices e 327.680 triângulos de z14 a z17. Pouso no ponto de 2.979 m. A amostra não responde à comparação brasileira.

## 2. Nuvens orbitais

O [produto diurno](https://github.com/nasa-gibs/worldview/blob/main/config/default/common/config/metadata/layers/modis/terra/MODIS_Terra_Cloud_Fraction_Day.md) e o [noturno](https://github.com/nasa-gibs/worldview/blob/main/config/default/common/config/metadata/layers/modis/terra/MODIS_Terra_Cloud_Fraction_Night.md) do instrumento MODIS no Terra são MODIS_Terra_Cloud_Fraction_Day e MODIS_Terra_Cloud_Fraction_Night. A fração do MOD06_L2 provém da classificação da máscara MOD35. A agregação de 5 × 5 amostras de 1 km inclui classificações prováveis. A imagem de visualização do serviço e a grade global de teste de 0,25° não têm o detalhe de uma máscara de 1 km. A fração não fornece certeza por pixel, geometria exata de cada nuvem ou hora individual da passagem.

Com a meteorologia ao vivo na órbita, o ensaio solicita legendas e mapas diários GIBS por WMS em EPSG:4326. Usa primeiro o dia UTC corrente, preenche ausências com o produto noturno da mesma data e só tenta a véspera se nenhuma amostra servir. Não mistura datas. A consulta pode ser renovada após uma hora. Dados de dois dias civis atrás são descartados. O rótulo mostra a data solicitada e a cobertura parcial. O serviço ainda precisa confirmar a data efetiva de aquisição.

A leitura exige cores presentes na legenda numérica. Branco ou brilho do solo não indicam nuvem. Zero válido significa céu claro. Transparência, cor desconhecida ou ambígua ficam sem cobertura MODIS. Uma textura geográfica única acompanha a Terra, repete a longitude, mantém a iluminação anterior e usa a fração para modular a forma procedural das nuvens. Se todo o produto falhar, o jogo sinaliza a indisponibilidade e continua no sistema anterior. Os mosaicos regionais de 8 × 8 não participam da leitura.

| Referência anterior com céu limpo | Teste de máscara controlada |
|---|---|
| ![Órbita anterior](evidencias/base.png) | ![Máscara de controle](evidencias/mascara.png) |

Câmera em −22,735°, −8,879°, altitude 6.706.638 m, 21/03/2025 às 13 UTC no relógio de teste, qualidade Média. A [resposta simulada](nuvens.py) inverte as cores usuais, com preto indicando 100%, branco indicando 0% e 900 amostras ausentes. O teste verifica leitura, lacunas e integração, sem equivaler a uma comparação meteorológica. **Nenhuma data de observação real foi confirmada.** Faltam validar as legendas e respostas públicas, fusos de passagem, polos, deserto, salares, neve, frentes tropicais, oceanos e lacunas em uma mesma data.

## 3. Infraestrutura viária

### Escala e dados

Uma unidade local equivale a um metro na tangente à esfera de 6.371.000 m. Frame corrige os metros de Mercator multiplicando por cos(latitude) × 6.371.000 / 6.378.137. O [teste de escala](escala.json) mediu distâncias entre 3 e 21 m em todas as 27 referências de vias e águas com erro abaixo de 0,000001 m na origem local. Isso não elimina distorções longe da origem. Personagem, edifícios, árvores e estradas seguem usando as unidades locais. Não foi medida a escala de cada modelo 3D.

O [esquema de transporte OpenMapTiles](https://github.com/openmaptiles/openmaptiles/blob/master/layers/transportation/transportation.yaml) expõe categorias e parte das informações de sentido, acesso, rampas, túneis e nível. Não garante que as medidas originais de OSM cheguem no bloco. Os novos cálculos consomem as tags disponíveis, sem buscar um segundo mapa. As medidas precisas de quatro faixas e do beco no ensaio foram fornecidas como dados de controle.

[roads.js](../../../src/roads.js) prioriza largura plausível, larguras individuais, contagem de faixas e inferência por tipo e sentido. Entende metros, centímetros, pés e polegadas. Desconta medidas laterais explícitas compatíveis e mantém calçadas separadas. Preserva as tags de acesso, gabarito, peso e comprimento que chegam. O limite legal não equivale à altura construída. Estimativas podem ser reduzidas junto às fachadas, sem mover prédios. As pistas de sentidos separados são calculadas individualmente. Não há preenchimento de canteiros.

| Caso de controle | Antes | Depois | Critério e resultado |
|---|---:|---:|---|
| Rua local | 5,80 m | 6,40 m | Duas caixas de 2,60 m com 25 cm por lado exigem 6,20 m |
| Avenida | 9,60 m | 14,00 m | Quatro faixas de 3,50 m. Ônibus cabe em reta |
| Via principal sem faixas | 9,60 m | 7,40 m | Estimativa de duas faixas. Ponte mantém as duas |
| Secundária em encosta | 8,40 m | 7,20 m | Duas faixas estimadas e piso amostrado nos triângulos |
| Beco | 5,80 m | 3,00 m | Largura explícita. Não comporta o perfil pesado com folga |
| Acesso de autoestrada | 13,00 m | 4,00 m | Rampa sem contagem, faixa única estimada |
| Autoestrada com três faixas | 13,00 m | 10,80 m | Três vezes 3,60 m sem duplicar sentidos |

### Contato, curvas e passagens

A seção de uma curva usa a bissetriz de direções normalizadas, com limite para evitar pontas. Onde duas extremidades alinhadas de mesmo nível se encontram, a pista estimada mais larga pode afinar gradualmente. Não se conectam por simples cruzamento. O recorte do relevo e o piso partem do mesmo perfil. A consulta de contato usa as duas faces desenhadas, inclusive a inclinação das bordas. Nos centroides das faces da ladeira o maior erro caiu de 0,57667 m para 0,000011 m. Na ponte, de 0,18382 m para 0,0000035 m.

O vão de controle passou de 4,061 m a 4,900 m, descontando 1,03 m da estrutura. A inferência só se aplica a travessias reconhecidas na mesma célula, com espaço para rampa, sem altura informada e sem tratamento especial de monumento. Não se elevam estruturas limitadas por medida conhecida. Túneis identificados não aparecem sobre a montanha. Escavação tridimensional, vãos reais e ligações entre células ainda exigem investigação.

O [ensaio de trajetória](sweep.mjs) usa sete perfis de 4,5 a 28 m, 25 cm de margem de cada lado e 30 cm em altura. Mede o envelope radial de uma curva com passos de até 5 cm, balanços, eixo motriz no arco e integração do eixo rebocado. A articulação é única, inclusive no exemplo longo. A largura ocupada não assegura que o conjunto esteja centrado em uma faixa.

| Veículo | 90° a 35 m | Volta completa a 35 m | 90° a 100 m |
|---|---:|---:|---:|
| Ônibus de 13 m | 4,22 m | 4,22 m | 3,51 m |
| Carreta de 19 m | 7,02 m | 7,04 m | 4,52 m |
| Conjunto de 28 m | 13,37 m | 13,81 m | 6,99 m |

A infraestrutura está parcialmente preparada para testes futuros em retas. Uma faixa de 3,5 m não garante a curva de um ônibus ou de uma carreta. Faltam trajetórias de entrada e saída reais, múltiplas articulações, espaço vertical ao longo de todo o veículo, concordância de rampas, barreiras e obstáculos fora da célula. A adaptação regional é limitada aos atributos recebidos. O algoritmo não conhece todas as zonas industriais, separadores, faixas laterais ou normas nacionais. A redução de uma estimativa vale pela feição e pode estreitar um trecho além da fachada. Não há roteamento ou autorização de circulação.

### Capturas de controle

| Situação | Antes | Depois |
|---|---|---|
| Caminhões lado a lado | ![Caminhões lado a lado antes](evidencias/antes/dupla.png) | ![Caminhões lado a lado depois](evidencias/depois/dupla.png) |
| Ônibus na avenida | ![Ônibus na avenida antes](evidencias/antes/avenida.png) | ![Ônibus na avenida depois](evidencias/depois/avenida.png) |
| Carreta em curva | ![Carreta em curva antes](evidencias/antes/curva.png) | ![Carreta em curva depois](evidencias/depois/curva.png) |
| Passagem sob viaduto | ![Passagem sob viaduto antes](evidencias/antes/viaduto.png) | ![Passagem sob viaduto depois](evidencias/depois/viaduto.png) |
| Ponte sobre rio | ![Ponte sobre rio antes](evidencias/antes/ponte.png) | ![Ponte sobre rio depois](evidencias/depois/ponte.png) |
| Encosta | ![Encosta antes](evidencias/antes/ladeira.png) | ![Encosta depois](evidencias/depois/ladeira.png) |
| Beco entre fachadas | ![Beco entre fachadas antes](evidencias/antes/beco.png) | ![Beco entre fachadas depois](evidencias/depois/beco.png) |

As referências de vias foram Botafogo, Santa Teresa, Marginal Pinheiros, Ponte do Guaíba, Gramado, São Francisco, Serra do Rio do Rastro, BR-116, porto de Santos, I-5 em Los Angeles e centro de Lisboa. O [registro de coordenadas](acesso-vias.json) discrimina as tentativas. A correção anterior das encostas foi mantida. A regressão específica em Botafogo ainda requer o DEM e os vetores locais.

## 4. Mares, rios, lagos e lagoas

[waterGeometry.js](../../../src/waterGeometry.js) corrige três falhas reproduzidas no World. São regras gerais, sem exceções de latitude ou cidade.

| Ensaio | Resultado anterior | Resultado atual |
|---|---|---|
| Lago de 120 × 72 m atravessado por via de 3,6 m | O centroide sobre a rua eliminava uma face inteira. Restavam 4.320 m² | Subtração da pista pela grade de segmentos. Restam 8.208,003 m² para 8.208 esperados |
| Lago com ilha de 600 m² e anéis fechados | A remoção do último ponto pela triangulação deslocava índices. Soma de faces sobrepostas de 12.360 m² | Contornos normalizados. Área de 8.040 m² para 8.040 esperados |
| Rio linear com queda abrupta | Duas alturas para a mesma seção. Abertura de 17 m | Uma cota por seção e limite de 6 m por intervalo nos dois sentidos. Abertura zero, preservados os níveis distantes |
| Ponte sobre rio | 6 vértices de água | 6 vértices e 12.760 m² de água contínua no controle |
| Lagoa intermitente de teste | Presente em clima úmido e ausente no árido | Mantido em −29,991°, −51,151° e no controle seco de 24°, 18° |

| Situação | Antes | Depois |
|---|---|---|
| Lago e rua | ![Lago antes](evidencias/antes/lago.png) | ![Lago após](evidencias/depois/lago.png) |
| Ilha | ![Ilha antes](evidencias/antes/ilha.png) | ![Ilha após](evidencias/depois/ilha.png) |
| Rio com queda | ![Rio antes](evidencias/antes/rio.png) | ![Rio após](evidencias/depois/rio.png) |

A subtração é visual. O leito e a consulta de água continuam usando o polígono completo. Em calçadas parciais o recorte usa a extensão do segmento que as contém. Ainda há risco de diferenças locais perto de cruzamentos, curvas muito agudas, margens entre blocos e grandes rios poligonais. A regra de queda compartilhada trata rios lineares e não garante continuidade entre feições distintas. O lago recortado passou de 3 para 102 vértices de água no caso de controle. O acréscimo depende do número de interseções. A ilha e o rio conservaram 24 e 162 vértices.

As [tentativas hidrográficas](acesso-agua.json) cobrem Guanabara, Copacabana, Ipanema, Niterói, Enseada de Botafogo, Lagoa dos Patos, Guaíba, as duas referências do aeroporto, Tramandaí e Imbé, Manaus, Foz do Iguaçu, Veneza, Titicaca, Geiranger e Aruba. A simulação climática prova o filtro úmido, sem confirmar os polígonos atuais do aeroporto. Não houve alteração em praias, cor dos mares, shader de oceano ou composição orbital. A comparação com dados locais não permite excluir emendas entre mosaicos reais da Esri nem certificar todas as margens. Qualquer futura alteração dessas camadas requer aprovação separada.

### Experimento isolado com água fora do OSM

Na posição −29,992°, −51,157° o acesso à API OSM e ao catálogo Earth Search Sentinel-2 foi recusado. A possível classificação como grama veio do relato e não foi confirmada. Não usei a imagem Esri para extração automática. Seria necessário verificar autorização para análise e uso dos resultados.

Como controle negativo, usei a [amostra Sentinel-2 L1C do eo-learn](https://github.com/sentinel-hub/eo-learn/tree/16dfd957402e0d11de5689fd351322054f955d5a/example_data/TestEOPatch), na Eslovênia, aquisição de 07/01/2016 às 10h12min43s conforme o arquivo. Contém dados Copernicus Sentinel modificados, 2016. O [exemplo de classificação de uso do solo](https://github.com/sentinel-hub/eo-learn/blob/16dfd957402e0d11de5689fd351322054f955d5a/examples/land-cover-map/SI_LULC_pipeline.ipynb) indica classe 2 para floresta e 5 para água. O mapa de referência não tem pixels da classe 5. Não é uma classificação OSM.

| RGB de referência | Candidatos em azul | Exigindo persistência |
|---|---|---|
| ![RGB Sentinel-2](evidencias/rgb.png) | ![Máscara de uma data](evidencias/indice.png) | ![Máscara temporal vazia](evidencias/persistencia.png) |

O [script experimental](agua_experimental.py) combina MNDWI acima de 0,20, NDVI abaixo de 0,15 e infravermelho próximo abaixo de 0,16. De 10.100 pixels, 1.516 foram candidatos em uma data, dos quais 1.120 rotulados como floresta. Com pelo menos dez observações válidas e persistência acima de 60% entre 68 datas, sobraram zero. A persistência pode perder lagoas sazonais legítimas. Não há amostra positiva para estimar sensibilidade. Sombras, asfalto, telhados, solo úmido, reflexos e vegetação aquática ainda exigem exemplos rotulados.

O cálculo NumPy levou em média 0,164 ms por recorte em 100 repetições no servidor. Cada data usa 525.200 bytes de bandas já decodificadas. A série completa tem cerca de 35,7 MB, fora máscaras e temporários. Esse custo exclui transferência, correção atmosférica, alinhamento e vetorização. O experimento permanece fora da prévia e aguarda dados locais e aprovação para qualquer integração.

## 5. Desempenho

[Dados brutos de quatro execuções](baixa.json) em ordem base, nova, nova, base. Chromium 156 com SwiftShader em CPU, janela móvel emulada de 720 × 405, toque, qualidade Baixa inalterada, céu limpo, foto, câmera em 37,459°, −119,1515°, 2.910 m, 21/06/2025 às 23 UTC. O [ensaio](bench.py) usa o DEM local da Sierra Nevada e imagens Blue Marble reamostradas. A interceptação Playwright desliga o cache HTTP e devolve respostas vazias aos demais serviços. Não há aparelho físico, rede móvel ou blocos urbanos reais nesse ensaio.

| Métrica | Antes | Depois | Diferença |
|---|---:|---:|---:|
| FPS equivalente de renderização estática | 1,453 | 1,364 | −0,089 |
| Tempo médio de renderização | 688,42 ms | 733,00 ms | +44,58 ms |
| Percentil 95 | 931,55 ms | 910,10 ms | −21,45 ms |
| Quadro mais lento | 974 ms | 1.132 ms | +158 ms |
| Heap JS médio amostrado | 13.952.648 B | 12.251.174 B | −1.701.474 B |
| Carga inicial até estabilizar | 30,62 s | 31,97 s | +1,35 s |
| Corpos das respostas locais por execução | 15.393.775 B | 15.407.686 B | +13.911 B |
| Requisições médias incluindo respostas vazias | 572 | 577,5 | +5,5 |
| Blocos de elevação locais | 51 | 51 | 0 |
| Tamanho médio de PNG de elevação local | 12.975 B | 12.975 B | 0 |
| Tempo isolado de carregamento do relevo e novos blocos | Indisponível | Indisponível | — |
| MODIS, modo normal | 0 B | 0 B | 0 B |
| MODIS opcional, textura RGBA sem mipmaps | 0 B | 4.147.200 B | +4.147.200 B |
| Soma das medianas de montagem das sete cenas viárias | 4,20 ms | 4,70 ms | +0,50 ms |
| Vértices das malhas de asfalto nas sete cenas | 3.108 | 3.108 | 0 |
| Triângulos de asfalto nas sete cenas | 1.036 | 1.036 | 0 |

FPS aqui é 1.000 dividido pela média de 24 renderizações por versão, após dois aquecimentos por execução, com leitura de pixel sincronizada. Não mede o loop interativo. O agendamento normal foi espaçado igualmente para conter disputa de CPU no servidor. As médias individuais foram 783,42 e 593,42 ms na base, 769,42 e 696,58 ms na nova versão. As cargas foram 33,58 e 27,67 s contra 40,04 e 23,90 s. O acréscimo médio de 6,5% por quadro foi menor que a dispersão entre execuções, com 116 chamadas e 214.860 triângulos nas quatro execuções. A amostra não isola regressão na GPU, nas ruas ou no MODIS. Não reduzi qualidade.

A textura MODIS também ocupa memória na CPU e há buffers temporários de decodificação. São duas consultas de legenda e até quatro imagens por atualização, sem volume real de rede medido. Não há valores de memória total ou GPU, cache HTTP quente, latência de dados públicos, FPS de voo rápido com blocos reais ou consumo em um aparelho físico. [Medições das vias na base](evidencias/antes/vias.json) e [na versão nova](evidencias/depois/vias.json) incluem todo o World.build, com 25 amostras após cinco aquecimentos. Elas não isolam o custo do asfalto.

### Regressão visual e geográfica

Os [resumos SHA-256](regressao.json) das nove capturas da base e da versão nova coincidiram byte por byte. O ensaio abrangeu Sierra Nevada, paredão, nuvem na textura, telhado, neve, tundra, costa, rio e [Lagoa dos Patos](evidencias/patos.png). A última usa Blue Marble e GSHHG locais a −30,751278°, −52,03125°. As demais entradas incluem dados controlados. Na costa, os seis resumos do recorte de 64 × 64 também coincidiram entre versões com sol, céu nublado, parâmetros de chuva, entardecer, noite e amanhecer. São controles de shader e câmera entre 15 e 435 m. Eles não reproduzem uma tempestade completa nem comprovam os limites dos mosaicos orbitais reais.

O [teste do pacote](../preview.py) abriu a tela inicial e o mapa, validou gestos nos polos, consultou voos simulados no Nebraska, conferiu isolamento das preferências e cruzou 90° N em alta velocidade. Resoluções de 844 × 390, 390 × 844 e 667 × 320. Sem erro de console nessas execuções. Também foram exercitados os modos Baixa, Média e Alta nas cenas controladas. Isso não certifica a disponibilidade de NASA, Esri, OpenFreeMap ou outros serviços públicos.

### Investigação de custo urbano

Uma grade artificial com 18 eixos, 81 fachadas e 1.800 segmentos mostrou aumento na primeira rodada. A média das medianas de montagem foi de 22,35 para 39,20 ms. A amostragem do perfil de CPU mostrou trabalho concentrado em World.build, consultas de proximidade, emissão de faces e calçadas. Repeti o ensaio alternando três versões no mesmo navegador, com páginas novas e duas séries por página. O [registro da grade](grade.json) contém ambas as rodadas. A é a base, B é o jogo entregue e C foi um experimento local com limites de busca ajustados às normais e cálculo direto de posições de calçadas.

Na repetição com seis séries por versão, as médias das medianas foram 30,18 ms em A, 30,03 ms em B e 34,28 ms em C. A primeira diferença não se confirmou de modo consistente. Descartei C. As três produziram 32.400 vértices, ou 10.800 triângulos de pista. A dispersão e as durações acima de 16,7 ms justificam medir carregamento de células densas no celular, sobretudo em cidades com muitos canais e cruzamentos.

## 6. Estado técnico

| Item | Registro |
|---|---|
| Base verificada | ccr-ad938228-x27u8s em [5f56132](https://github.com/Mikami-ui/Jogo-do-mundo/commit/5f56132fa9c5b709c0e3deb655cc2c203edbce40) |
| Desenvolvimento | [codex/atlas-relevo-vias-aguas](https://github.com/Mikami-ui/Jogo-do-mundo/tree/codex/atlas-relevo-vias-aguas) |
| Último commit do jogo | [580d5bb](https://github.com/Mikami-ui/Jogo-do-mundo/commit/580d5bb6b892f2dbe4f47d77c74040e29c1bde69), versão 263e3799e0. A revisão posterior contém apenas testes, relatório e evidências |
| Site | [eb55d7d](https://github.com/Mikami-ui/Jogo-do-mundo/commit/eb55d7ddf0a135029798f59060e19e5ce2a3d4b9), 17 arquivos novos exclusivamente em teste-relevo |
| Testes | node --test tests/geo/*.test.mjs · 48 aprovados, 0 reprovados, 0 ignorados |
| Build | ./build.sh passou. A repetição em cópia isolada produziu o mesmo JavaScript ao descontar o horário de compilação |
| Implantação | GitHub Pages informou built para eb55d7d. HTML, carregador e pacote remoto conferidos byte a byte via GitHub. A requisição ao domínio Pages pelo proxy do ambiente retornou 403 |

Alterações no desenvolvimento incluem src/app.js, src/globe.js apenas na camada de nuvens, src/modis.js, src/roads.js, src/scenery.js, src/world.js e src/waterGeometry.js. O build atualizou game.js, src/main.js, index.html, jogar.html e jogo-do-mundo.html na branch de desenvolvimento. O empacotamento e os ensaios estão em tools/preview.py, tests/geo/preview.py, tests/geo/render.js, tests/geo/modis.test.mjs, tests/geo/roads.test.mjs, tests/geo/waterGeometry.test.mjs e neste diretório.

A prévia utiliza módulos relativos, cópia local licenciada da Three.js e chaves de preferências com prefixo atlas-relevo-. O diff do commit do site fora de teste-relevo está vazio. Não houve merge ou substituição do jogo da página inicial. A branch principal recebeu somente a pasta autorizada.

### Reprodução

Executar da raiz com as dependências do projeto, Chromium, Playwright, NumPy, Pillow e GDAL. Para os ensaios externos, o diretório BASE deve ser uma cópia do commit 5f56132 e DEM deve apontar para test_proj_windowed_int.tif do topocalc 0.5.0. BASEMAP_WHEEL é o pacote basemap_data 2.0.0. Cada par usa os mesmos arquivos e relógio.

```bash
node --test tests/geo/*.test.mjs
./build.sh
node --no-warnings tests/geo/sierra.mjs "$DEM"
D=tests/geo/auditoria
node --no-warnings "$D/escala.mjs"
python "$D/relevo.py" /tmp/perfis
python "$D/amostras.py" vias /tmp/amostras
python "$D/amostras.py" agua /tmp/amostras
python "$D/agua_experimental.py" /tmp/testeo /tmp/experimento
python "$D/nuvens.py" /tmp/modis . orbit
export BASEMAP_WHEEL
for v in antes depois
do
  p=.
  if [ "$v" = antes ]; then p="$BASE"; fi
  python "$D/cenas.py" "$p" "/tmp/$v" vias
  python "$D/cenas.py" "$p" "/tmp/$v" agua
  python "$D/cenas.py" "$p" "/tmp/$v" grade
  python tests/geo/render.py "/tmp/$v/reg" "$p" "$DEM" sierra cliff cloud roof snow tundra water river lagoon
  python "$D/bench.py" "/tmp/$v/carga" "$p" "$DEM" "$BASEMAP_WHEEL"
done
python tools/preview.py /tmp/site-novo/teste-relevo
python tests/geo/preview.py /tmp/site-novo/teste-relevo /tmp/check
```

### Antes de aprovar

1. Repetir os perfis brasileiros e conferir licenças e origem por ponto antes de considerar outra elevação.
2. Verificar o produto e a legenda GIBS em navegador com acesso direto, confrontar a máscara em várias latitudes e datar as passagens antes de habilitar o ensaio por padrão.
3. Revisar vias, água, vãos e entradas de pontes nos locais indicados com os vetores e DEM públicos. Validar quedas de FPS, memória e cache em aparelho real.
4. Obter imagem multiespectral e cadastro OSM do aeroporto para o experimento separado. Nenhuma autorização de integração de água detectada foi presumida.
