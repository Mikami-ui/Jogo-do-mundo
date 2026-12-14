# Atlas · estabilidade da vegetação, relevo e margens

[**Jogar a versão A no celular**](https://mikami-ui.github.io/Jogo-do-mundo/teste-relevo/?v=408d18821c) · [Revisão anterior](../pontes-encostas/README.md)

## O que observar

- Em voo baixo, as árvores que ficam fora de uma nova rua ou construção devem permanecer na mesma posição quando o mapa terminar de carregar.
- Em terreno continental abaixo do nível do mar, o personagem deve continuar apoiado no chão visível, inclusive quando os dados de elevação saem do cache.
- Ao sair de um lago, o personagem pode passar por uma margem baixa. Não deve subir instantaneamente um paredão. Nos rios e canais representados por linhas, a passagem por baixo de uma ponte pode ter nado quando há espaço vertical suficiente.

## Vegetação

A posição de cada candidato, sua espécie e sua aparência dependiam da quantidade de árvores aceitas antes dele. Quando um dado de rua, água ou casa retirava um único candidato, isso podia alterar o resto do bloco, incluindo os colisores. Agora cada posição recebe a parte que lhe cabe na sequência original de sorteios. O gerador comum continua sequencial para seus outros usuários. O teste verificou 40.960 sorteios contra a sequência anterior.

Nas imagens abaixo, o jogo recebe uma exclusão de 1 m de raio em torno de um tronco fora da visão da câmera. Compare as duas colunas **na mesma linha**. As cenas usam o gerador e as árvores do Atlas, relevo de controle e cobertura de mata uniforme. A câmera, a luz e os parâmetros gráficos permanecem constantes.

| Versão | Antes de receber a exclusão | Após receber a exclusão |
|---|---|---|
| Anterior | ![Vista inicial antiga](antes/mata.png) | ![Mata alterada](antes/clareira.png) |
| Atual | ![Vista inicial nova](depois/mata.png) | ![Mata estável](depois/clareira.png) |

| Medida | [Anterior](antes/mata.json) | [Atual](depois/mata.json) |
|---|---:|---:|
| Árvores iniciais | 1.966 | 1.968 |
| Árvores finais | 1.966 | 1.967 |
| Árvores completamente preservadas | 1.202 | 1.967 |
| Pixels alterados na vista de 720 × 405 | 43.626 | 0 |
| Árvores em faces acima do limite de declive | 0 | 0 |

A versão nova pode redistribuir árvores uma vez em blocos que já tinham exclusões. No teste unitário com 16 troncos, os 15 vizinhos do ponto bloqueado mudavam de posição. Agora os 15 conservam posição, aparência e colisor. Não alterei densidade, modelos, biomas ou qualidade gráfica.

## Chão e relevo

O contato usava a altura bruta do raster em depressões, mesmo com a malha visível. No teste de 2.048 triângulos com um desnível sintético na região do Vale da Morte, o erro máximo de contato era 8,89 m. Depois da correção ficou abaixo de 1 mm. No ponto central a malha está a −75 m e o dado de origem a −60 m. O teste preserva a consulta bruta para os demais sistemas e cobre o descarte do bloco de elevação, a ausência de malha, o limite mínimo e a máscara de mar. As alturas de controle não constituem levantamento topográfico do local.

Na Sierra Nevada usei o DEM de teste do topocalc 0.5.0, de 1.422 a 2.979 m. Antes e depois foram verificados 16.129 vértices e 327.680 centros de triângulos de z14 a z17, com zero falhas acima de 1 cm. Pouso a 2.979 m. Os 65.536 apoios da máscara uniforme de vegetação permaneceram válidos. O simulador de escolha de espécie agora consome os mesmos quatro sorteios do jogo. [Antes](antes/serra.txt) · [Depois](depois/serra.txt)

A nova tentativa de comparar os seis perfis brasileiros falhou com 403 no túnel HTTP para AWS, Mapterhorn e a leitura parcial do Copernicus. [Registro por local](perfis.json) · [Trajetos e fontes](../RELEVO.md). Sem evidência de ganho, mantive o Terrarium. A origem dos blocos candidatos e os testes de transição entre fontes continuam pendentes.

## Água e deslocamento

[Antes](antes/agua.json) · [Depois](depois/agua.json) · [Lago com rua](depois/lago.png) · [Canal com rua e ponte](depois/canal.png)

O personagem podia permanecer nadando se uma margem dentro do polígono do lago ficasse acima da água. Corrigi a saída e a referência de altura. A 20 e 60 quadros por segundo simulados, o degrau de 25 cm permite sair e o barranco de 8 m interrompe o avanço. O limite no movimento curto é o mesmo degrau de 45 cm usado para os obstáculos.

O mapa também traz cursos d'água em linhas. A física antes só consultava os polígonos. Agora testa as faces dos rios e canais em linha após os recortes pelas ruas, reaproveitando os vértices da renderização. Os contornos de lagos e rios largos têm prioridade. Não criei fundo de rio nem inventei profundidades reais. Para esses trechos em linha adotei nado apenas se o terreno estiver mais de 1 m abaixo da superfície desenhada, a distância dos pés ao centro do personagem. Córregos continuam atravessáveis.

| Controle de física | Antes | Depois |
|---|---|---|
| Canal com leito a 1,30 m da superfície | Caminhada | Nado |
| Mesmo canal com 30 cm | Caminhada | Caminhada |
| Sob a ponte com 1,30 m | Caminhada | Nado |
| Piso da ponte e rua que recorta o canal | Secos | Secos |
| Fora do canal e interior da ilha | Secos | Secos |
| Lagoa intermitente, região úmida / árida | Presente / ausente | Presente / ausente |

Os leitos foram controlados para exercitar profundidades diferentes. Em um lugar real o resultado depende do DEM e dos dados do mapa disponíveis. A ausência de profundidade suficiente continua permitindo caminhar. As cores e os desenhos da água permaneceram iguais. As verificações não atestam individualmente a situação atual das lagoas de Porto Alegre.

## Desempenho na qualidade Baixa

Usei Chromium 156 e SwiftShader em CPU, tela de 720 × 405 com toque emulado. As quatro rodadas usam o mesmo local na Sierra Nevada, a 2.910 m, coordenadas 37,459°, −119,1515°, data fixa de 21/06/2025 às 23 UTC, céu limpo, DEM local e Blue Marble. O ensaio intercepta a rede e desliga o cache HTTP. A carga mede o tempo até estabilizar a cena. A renderização mede 12 quadros com leitura síncrona de pixel após dois de aquecimento. A ordem foi [anterior 1](antes/rodada1.json), [nova 2](depois/rodada2.json), [nova 3](depois/rodada3.json) e [anterior 4](antes/rodada4.json).

| Medida | Antes | Depois | Diferença |
|---|---:|---:|---:|
| FPS em celular real | indisponível | indisponível | — |
| Renderizações/s no ensaio isolado | 1,40 | 1,62 | +0,22 |
| Tempo médio de renderização | 713,08 ms | 618 ms | −95,08 ms |
| Mediana da renderização | 705 ms | 608 ms | −97 ms |
| Maior tempo de renderização | 982 ms | 704 ms | −278 ms |
| Memória JS utilizada após carga | 12,46 MB | 16,24 MB | +3,78 MB |
| Carregamento da cena | 28,43 s | 21,94 s | −6,49 s |
| Média de requisições | 571 | 574,5 | +3,5 |
| Volume local médio | 15.418.085 B | 15.420.311,5 B | +2.226,5 B |
| Bloco local de elevação | 12.975 B | 12.975 B | 0 |
| Triângulos na cena | 214.860 | 214.860 | 0 |

A última rodada da versão anterior demorou 803,75 ms por quadro, contra 622,42 ms na primeira. Na versão nova foram 623 e 613 ms. A dispersão entre execuções impede concluir ganho de FPS ou de velocidade de carga. Os valores de memória são instantâneos e não incluem toda a memória da GPU. O tamanho do arquivo game.js mudou de 768.359 para 769.093 bytes. As alterações não acrescentam chamadas a provedores.

As consultas de canais reaproveitam a malha. Cada segmento de rio ou canal guarda os limites e os índices das faces no bloco de origem. No [teste de concentração](depois/canais.json) com 512 segmentos e 10.240 triângulos, as 102.400 consultas alternando leito e margem acertaram o nível ou a ausência de água. O lote mediano levou 4,06 microssegundos por consulta em Node.js. Não é uma medição de um celular.

### Estabilidade ao receber os blocos

[32 reconstruções do mesmo bloco](depois/recarga.json) em Chromium com as árvores e os colisores do Atlas. A cada rodada alternei entre toda a área e a metade permitida. O total alternou entre 1.968 e 1.019 árvores, com um colisor por árvore. O teste percorreu 114 passos de atualização, sem acumular grupos sobrepostos. Após o descarte da área restaram zero conjuntos ativos de árvores e zero grupos de colisores. Esse controle verifica o ciclo de vida das estruturas, sem medir a memória do dispositivo inteiro.

### Regressão visual

Os [resumos SHA-256](imagens.json) das imagens coincidiram entre a versão anterior e a atual em sete cenários de água e nove controles adicionais. A segunda bateria inclui Sierra Nevada, paredão, nuvem na imagem, telhado, neve, tundra, litoral, rio e [Lagoa dos Patos](depois/lagoon.png). A lagoa usa o recorte local Blue Marble e GSHHG a −30,751278°, −52,03125°. Os outros casos incluem entradas controladas. A igualdade dos arquivos verifica preservação visual da amostra. Não comprova a precisão dos provedores públicos.

[Estado técnico, arquivos, publicação isolada e comandos para repetir os testes](verificacao.md)

### Investigação da memória

Nas quatro execuções normais, o contador de falhas de textura ficou em zero. A média de memória JS usada após a carga subiu 3,78 MB. Fiz outras quatro execuções com coleta de lixo explícita do Chromium, separadas da análise dos tempos.

| Controle | Texturas carregadas / falhas contabilizadas | JS antes da coleta | JS após a coleta |
|---|---:|---:|---:|
| [Anterior 1](antes/heap1.json) | 346 / 3 | 11,74 MB | 11,30 MB |
| [Nova 1](depois/heap1.json) | 346 / 0 | 12,89 MB | 11,22 MB |
| [Anterior 2](antes/heap2.json) | 346 / 0 | 12,70 MB | 11,62 MB |
| [Nova 2](depois/heap2.json) | 345 / 11 | 12,14 MB | 11,41 MB |

Só uma execução de cada versão teve 346 texturas carregadas sem falhas nesses controles. Elas foram feitas em rodadas distintas, com 110 blocos visíveis e 214.860 triângulos. A diferença observada na carga normal não persistiu após a coleta nessa amostra. Os contadores de falha nas outras duas execuções não identificam a causa. Os recursos eram locais, sem acesso direto à rede dos provedores. Nessas vistas em altitude, os contadores registraram zero árvores e zero células vetoriais. Por isso medi separadamente o descarte de árvores e as consultas de canais. Ainda faltam testes de uso prolongado, GPU, movimentação com cache quente e aparelho físico para avaliar a memória total e o FPS em uso real.
