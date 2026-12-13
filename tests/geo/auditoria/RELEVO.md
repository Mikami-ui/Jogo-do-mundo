# Relevo · decisão regional

Mantido o Terrarium em todas as áreas. A execução de `python tests/geo/auditoria/relevo.py /tmp/perfis` e sua repetição falharam no túnel HTTP do ambiente antes de qualquer resposta dos provedores. [Registro por ponto](perfis.json). Não se pode concluir que o problema seja CORS ou indisponibilidade pública. O mesmo bloqueio impediu a leitura do Whimsical.

Os perfis seguem paralelos, 1.500 m a oeste e a leste do centro, 151 amostras a cada 20 m, interpolação bilinear. O script valida tamanho e cabeçalho de origem, armazena blocos e produz gráficos apenas com pares completos. O espaçamento da grade abaixo é calculado, sem medir o poder de resolução da fonte.

| Centro | Latitude | Longitude | Célula GLO-30 no catálogo | m por amostra do raster |
|---|---:|---:|---|---:|
| Serra do Mar | −23,892 | −46,485 | S24 W047 | 17,45 |
| Pão de Açúcar | −22,9486 | −43,1566 | S23 W044 | 17,58 |
| Corcovado | −22,9519 | −43,2105 | S23 W044 | 17,58 |
| Serra Gaúcha | −29,146 | −50,083 | S30 W051 | 16,67 |
| Chapada Diamantina | −12,456 | −41,472 | S13 W042 | 18,64 |
| Pantanal | −19,58 | −57,01 | S20 W058 | 17,98 |

O Atlas usa PNG de 256 px no máximo em z13. O [Mapterhorn](https://github.com/mapterhorn/mapterhorn/tree/eca1938781412c27ab67b7adfdec5f5c2bf21297/website/data-access) oferece WebP de 512 px, XYZ e arquivos PMTiles. Em z12 tem a mesma densidade da grade do jogo em z13. Ambos codificam Terrarium, em metros, R × 256 + G + B/256 − 32768. Um bloco de 512 px decodificado exige 1 MiB RGBA e cobre quatro blocos de 256. A adoção exigiria recortar e reaproveitar esse bloco e testar WebP sem conversão de cor, inclusive no caminho que hoje decodifica PNG. Mais subdivisões da malha não recriam detalhes ausentes na amostragem.

O [catálogo do produtor](https://github.com/mapterhorn/mapterhorn/tree/eca1938781412c27ab67b7adfdec5f5c2bf21297/source-catalog/glo30) lista os COGs da AWS para as cinco células. A composição pode usar fontes nacionais e derivados. Não foi possível consultar o índice de cobertura efetiva ou confirmar exclusividade, datum, precisão vertical ou horizontal por ponto. A [FAQ](https://github.com/mapterhorn/mapterhorn/blob/eca1938781412c27ab67b7adfdec5f5c2bf21297/website/faq/index.html) permite uso comercial e cache sob as licenças originais e orienta vincular a [atribuição](https://mapterhorn.com/attribution). Não informa limite ativo de taxa nem garante disponibilidade. Zoom máximo local, estabilidade, CORS no navegador, bytes médios e condições específicas de redistribuição de cada fonte continuam sem validação.

Alternativa independente, o [registro AWS](https://github.com/awslabs/open-data-registry/blob/main/datasets/copernicus-dem.yaml) documenta o GLO-30 público como DSM de 30 m nominal, edição 2021, com lacunas e licença própria. Vegetação e edificações podem causar falsos morros, especialmente nas cidades. A leitura de apenas 16 KiB do cabeçalho com Range não chegou ao servidor. Acesso parcial dependeria de HTTP 206, índice TIFF, blocos comprimidos, recorte, reprojeção e controle de memória. Nenhum arquivo completo foi baixado. Custo de transferência e erro local não medidos.

Não há pares reais para comparar cotas, inclinações, ruído, cristas, vales, edifícios ou capturas. Nenhuma troca de fonte foi introduzida. Ensaios entre provedores, alinhamento vertical, movimentação e falha durante transições permanecem pendentes. A regressão local com DEM da Sierra Nevada verificou a malha e o contato em z14–17, sem falhas. Isso não comprova fidelidade no Brasil.
