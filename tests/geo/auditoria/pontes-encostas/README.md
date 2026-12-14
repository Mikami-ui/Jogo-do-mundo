# Atlas · versão A · pontes, água, nuvens e vegetação

[**Jogar a prévia 8a113abba2**](https://mikami-ui.github.io/Jogo-do-mundo/teste-relevo/?v=8a113abba2) · [Histórico das larguras](../versao-a/README.md) · [Auditoria geográfica anterior](../RELATORIO.md)

Esta rodada dá continuidade à versão A adaptativa. Corrigi falhas de encaixe nas pontes, o reconhecimento da superfície de nado, a continuidade das nuvens locais e a escolha do ponto de apoio das árvores. Conservei a escala em metros, os níveis gráficos e os dados de relevo. Os ensaios de rua, água e mata usam o motor do jogo com entradas controladas. A Sierra Nevada usa elevação medida. Os exemplos de teste não são exceções por coordenada no jogo.

## Encostas e árvores

O filtro anterior estimava a inclinação com quatro amostras vizinhas. Em cristas, os dois lados podiam se anular. Agora leio o declive do mesmo triângulo que apoia o tronco, considerando a diagonal, o espaçamento em metros e o passo de cada nível de detalhe. Mantive o limite de 1,4 m de subida por metro horizontal, assim como a máscara de água, os biomas e os filtros de ruas e casas.

| Antes | Depois |
|---|---|
| ![Escarpa antes](antes/encosta.png) | ![Escarpa depois](depois/encosta.png) |
| [57 árvores na face acima do limite](antes/encosta.json) | [Nenhuma nessa face](depois/encosta.json) |
| ![Sierra antes](antes/game.png) | ![Sierra depois](depois/game.png) |

A primeira linha usa a malha e árvores do Atlas, dois patamares sintéticos, cobertura vegetal uniforme e material de solo neutro. O perfil ficou idêntico. O total do bloco passou de 2.025 para 1.966. Um plantio rejeitado muda a sequência dos sorteios seguintes no mesmo bloco. A segunda linha mostra a cena compilada com o relevo da Sierra Nevada. No ensaio unitário com cristas alternadas, passaram de 16 para zero as árvores em faces de declive 1,6. Em 1,2 as 16 permaneceram.

**Contato com o solo.** No recorte da Sierra Nevada de 1.422 a 2.979 m, conferi 16.129 vértices e 327.680 centros de triângulos de z14 a z17. Zero divergências acima de 1 cm e pouso a 2.979 m. A máscara de mata uniforme aplicada separadamente em z16 produziu os mesmos 65.536 apoios em ambas as versões. O declive máximo nesse recorte foi 0,962. Essa medição verifica a preservação do terreno mais suave e não identifica as espécies reais. [Antes](antes/serra.txt) · [Depois](depois/serra.txt)

**Decisão regional.** Repeti a consulta na Serra do Mar, Pão de Açúcar, Corcovado, Serra Gaúcha, Chapada Diamantina e Pantanal. O túnel HTTP retornou 403 para os blocos AWS e Mapterhorn e para a leitura parcial do Copernicus. [Registro](perfis.json) · [Trajetos e limites de atribuição](../RELEVO.md). Sem dados comparáveis, mantive o Terrarium em todas as regiões. Continuam pendentes a comparação brasileira, os gráficos e os testes de transição entre provedores. Não se pode atribuir o bloqueio a CORS ou à disponibilidade pública dos serviços.

## Pontes e espaço para caminhões

A primeira seção da ponte e a ponta da rua agora compartilham orientação e caimento nas conexões compatíveis. O ajuste transversal decai em até 18 m. Uma entrada estimada curta pode afunilar se houver comprimento suficiente. A laje e os guarda-corpos acompanham a curva do asfalto. A estimativa de altura livre sob viadutos considera a faixa coberta sobre a pista inferior, incluindo a subida e o ângulo de cruzamento. Permanecem os limites de rampa e as restrições conhecidas.

| Medição | Antes | Depois |
|---|---:|---:|
| Pontos sem pista na entrada em curva, de 5.103 | 378 | 0 |
| Maior diferença de altura na junção inclinada em distância de 2 mm | 34,14 cm | 0,078 mm |
| Ponta do acesso curto para tabuleiro de 8,80 m | 12 m | 8,80 m |
| Maior abertura entre colisores do guarda-corpo | 2,336 m | abaixo de 1 mm |
| Vão mínimo com via inferior em aclive de 14% | 4,27 m | 4,928 m |
| Vão mínimo com via plana | 4,90 m | 4,90 m |
| Vão mínimo com restrição de 3,90 m cadastrada | 3,431 m | 3,431 m |

| Antes | Depois |
|---|---|
| ![Entrada antes](antes/entradaCurva.png) | ![Entrada depois](depois/entradaCurva.png) |
| ![Curva antes](antes/ponteCurva.png) | ![Curva depois](depois/ponteCurva.png) |
| ![Vão antes](antes/vaoInclinado.png) | ![Vão depois](depois/vaoInclinado.png) |

[Dados anteriores](antes/pontes.json) · [Dados atuais](depois/pontes.json) · [Duas caixas de teste](depois/dupla.png) · [Fachadas e divisas](depois/bordas.json)

Cada acesso foi amostrado em uma faixa útil de 6,20 m para dois caminhões de 2,60 m mais 25 cm de cada lado de cada veículo. A via local livre continua com 9,50 m, a passagem junto à fachada na divisa com 4,30 m e o beco com 3 m. Os dois últimos não comportam dois caminhões. A altura foi medida com 185 raios por estrutura contra o concreto. O caminhão de 4,40 m tem 52,8 cm de margem no ensaio em aclive. A estrutura restrita continua incompatível, com geometria ainda mais baixa que o limite registrado. Não foi elevada para acomodar o caminhão. O teste estático das junções não certifica a trajetória de carretas em todas as curvas. [Ensaios de manobra anteriores](../vento-vias/README.md). Nenhum veículo ou objeto de diagnóstico entrou na prévia.

## Lagos, rios e pontes

O teste de nado usava o contorno da água mesmo onde a pista recortava a superfície. O personagem agora distingue o asfalto, a calçada e o piso de uma ponte da água disponível embaixo. Nos rios largos em polígono, o nível vem da interpolação dos vértices do triângulo renderizado após os recortes. A consulta tenta primeiro a última face encontrada e reaproveita o mesmo buffer. A vegetação continua consultando só a presença da água.

- No [lago](depois/lago.png), a pista passou de molhada a seca para a física e o centro continuou navegável. A [ilha](depois/ilha.png) ficou seca e o entorno molhado.
- Na [ponte](depois/ponte.png), o piso deixou de disparar nado. Embaixo dele a água continuou disponível.
- Nas seis faces do [rio em desnível](depois/poligono.png), o erro máximo de altura do nado caiu de 8,85 m para menos de 1 mm. O curso manteve o seu desnível.
- A lagoa intermitente permaneceu presente no controle úmido e ausente no árido. O teste não reproduz a imagem de satélite atual do aeroporto de Porto Alegre. A cor, os mosaicos e a classificação das lagoas permaneceram inalterados.

[Água antes](antes/agua.json) · [Água depois](depois/agua.json) · [Ponte antes](antes/vias.json) · [Ponte depois](depois/vias.json)

## Nuvens

A troca da origem local após 20 km de voo causava salto na camada inferior. Os cirros também acompanhavam a câmera. Agora as duas camadas compensam o deslocamento e os aglomerados mantêm a referência ao cruzar 180° em ambos os sentidos. No teste de 20.001 m o salto caiu para zero. Em 1 s de voo a 120 m/s para leste, com vento alto de 20 m/s para oeste, o deslocamento relativo dos cirros passou de 20 para 140 m.

[Do solo](ceu/solo.png) · [Por cima](ceu/alto.png) · [Órbita inicial](ceu/orbita.png) · [Após 12 s](ceu/orbita12.png) · [Resultados](ceu/resultados.txt)

As capturas usam tempo e condições controladas. Na órbita, com câmera parada, ventos opostos deslocaram a formação em 4 pixels para cada lado em 12 s. É animação com vento, sem comprovação de satélite em tempo real. O sistema orbital e as camadas regionais protegidas permaneceram iguais. As capturas do céu foram feitas após a correção das nuvens, antes do ajuste de vegetação.

## Desempenho observado

Chromium com SwiftShader em CPU, tela touch simulada de 720 × 405, qualidade Baixa, céu limpo, câmera a 2.910 m em 37,459°, −119,1515°, 21/06/2025 às 23 UTC. O ensaio local usa o DEM da Sierra Nevada e Blue Marble. A interceptação da rede desliga o cache HTTP. Ordem das execuções [antes 1](antes/game.json), [depois 1](depois/game.json), [depois 2](depois/repeticao.json), [antes 2](antes/repeticao.json). Cada execução descarta dois quadros de aquecimento e mede 12 renderizações com leitura síncrona de um pixel. Demais métricas representam a média das duas execuções de cada versão.

| Medida | Antes | Depois | Diferença |
|---|---:|---:|---:|
| FPS do jogo em aparelho real | indisponível | indisponível | — |
| Renderizações/s no teste isolado | 1,71 | 1,64 | −0,07 |
| Tempo médio de renderização | 585,63 ms | 609,38 ms | +4,1% |
| Mediana | 587 ms | 591 ms | +4 ms |
| Pior amostra | 602 ms | 791 ms | +189 ms |
| Memória JS usada | 13,72 MB | 15,91 MB | +2,20 MB |
| Carga da cena local | 27,18 s | 24,67 s | −2,51 s |
| Bytes de resposta locais | 15.415.384 | 15.418.085 | +2.701 |
| Requisições locais | 578,5 | 575 | −3,5 |
| Bloco de elevação local | 12.975 B | 12.975 B | 0 |
| Carga isolada de relevo e consumo real das nuvens | indisponível | indisponível | — |
| Triângulos na cena da Sierra | 214.860 | 214.860 | 0 |
| Montagem da grade de ruas | 32,75 ms | 28,55 ms | −4,20 ms |
| Vértices da pista na grade | 32.400 | 32.400 | 0 |
| Triângulos da pista na grade | 10.800 | 10.800 | 0 |

**Interpretação.** As médias de renderização por rodada foram 586,25 e 585 ms na base, 641,75 e 577 ms na revisão. Os dois picos acima de 750 ms ocorreram na primeira execução nova. A repetição invertida não reproduziu a piora. A memória variou de 11,71 a 15,72 MB na base e de 15,63 a 16,20 MB na revisão, sem controlar a coleta de lixo. Permanecem em observação os picos e o uso de memória. Não há amostras suficientes para atribuí-los a uma alteração específica. Os tempos não representam FPS no telefone. Ainda faltam aparelho físico, cache quente, voo rápido com carregamento real e aferição da rede móvel.

O [ensaio separado das ruas](grade.json) segue a mesma ordem, com 1.800 segmentos por bloco. A tabela usa a média das medianas de 25 montagens após cinco aquecimentos por rodada. Nos sete cenários de pontes, a soma dos vértices de pista também foi idêntica, 2.058. A variação do tempo de montagem não comprova ganho de desempenho.

## Verificação e entrega

- Base do site 5f56132, revisão anterior da prévia a1c99df e início desta rodada em 5665b48 na branch codex/atlas-relevo-vias-aguas. Código em 55afda1, 742865c, d5d30fc e ac0e374. Ensaio visual em 4d18bb1.
- Mudanças em src/roads.js, world.js, player.js, waterGeometry.js, clouds.js, app.js e terrain.js, com os arquivos gerados pelo build e os testes de regressão. Os mapas, a superfície orbital e os níveis de qualidade ficaram intactos.
- 70 testes aprovados, zero falhas em `node --test tests/geo/*.test.mjs`. Em seguida, `./build.sh` gerou 8a113abba2. A bateria de navegador cobriu sete casos de pontes, seis de água, dez de vias, cinco de bordas e uma escarpa. O viaduto plano aparece em dois grupos.
- [Teste da prévia A](depois/previa.txt) em 844 × 390, 390 × 844 e 667 × 320, com gesto sobre o globo, seleção de voos, isolamento das preferências e passagem pelo Polo Norte. Também passou a opção de vias amplas. Sem erros de console nos testes controlados. Os provedores e as aeronaves da rede pública não foram validados por esse ensaio.
- GitHub Pages confirmou a compilação de [4da5169](https://github.com/Mikami-ui/Jogo-do-mundo/commit/4da5169dcd454e7f96bdfe0054c2327944ecb4cf). Só mudaram game.js, index.html e src/main.js dentro de /teste-relevo/. Os três arquivos remotos coincidiram byte a byte com a cópia local testada. A verificação direta da página retornou 403 pelo ambiente. Sem merge. O site fora da pasta segue idêntico a 5f56132, inclusive /teste/ e /teste-agua-globo/.

Para reproduzir os controles, use as [dependências da auditoria](../RELATORIO.md) e execute a partir da raiz. O DEM é test_proj_windowed_int.tif de topocalc 0.5.0 e o arquivo de imagens é basemap_data 2.0.0. Para repetir a linha de base de cenas e desempenho, substitua o argumento ponto por uma cópia de 5665b48.

```sh
node --test tests/geo/*.test.mjs
./build.sh
node tests/geo/sierra.mjs "$DEM"
for grupo in pontes agua vias bordas encosta grade
do
  python tests/geo/auditoria/cenas.py . /tmp/atlas-cenas "$grupo"
done
python tests/geo/auditoria/ceu.py /tmp/atlas-ceu .
python tests/geo/auditoria/vento.py /tmp/atlas-vento .
python tests/geo/auditoria/bench.py /tmp/atlas-medicao . "$DEM" "$BASEMAP_WHEEL"
python tools/preview.py /tmp/atlas-site/teste-relevo
python tests/geo/preview.py /tmp/atlas-site/teste-relevo /tmp/atlas-toque
```
