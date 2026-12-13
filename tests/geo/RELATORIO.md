# Atlas · Etapa 1 — contato com as montanhas

Revisão do [PR #2](https://github.com/Mikami-ui/Jogo-do-mundo/pull/2) a partir de `278f89d`, na branch `codex/atlas-terra-etapa-1`. Pacote gerado pelo build existente, versão `1e1bbc4a3d`. A [receita de reprodução](README.md) inclui o teste que falha na revisão anterior.

## O que mudou

O jogador consultava a elevação interpolada dos dados de origem. Na tela, a grade preservava alguns cumes e desenhava triângulos com espaçamento variável. Até entre vértices coincidentes, as duas superfícies podiam diferir.

- Em `src/terrain.js`, a consulta de contato segue o bloco visível a partir de z12, a diagonal e o passo dos índices da malha. Durante a carga, a consulta de elevação recupera máximos locais dos dados z10 a z12. A classificação de água e as depressões secas continuam a usar os dados geográficos.
- Em `src/player.js` e `src/app.js`, o jogador e a câmera consultam a superfície local. O estado de apoio usa o fim do passo e acompanha a seleção de detalhe. A corrida acompanha descidas, o salto em subida parte do novo piso e o pouso planado mantém o apoio no quadro de contato. A passagem da água para terra também preserva o apoio.
- A subida a pé usa o mesmo critério de paredão já empregado para a vegetação, 1,4 m de desnível por metro horizontal na direção do passo, cerca de 54,5°. O voo e o planeio verificam cristas entre posições sucessivas e refinam o primeiro contato detectado.
- Os troncos e colisores da vegetação usam a grade local z16 e a máscara de água. Em `src/waterways.js`, pontos consecutivos iguais usam a mesma seção nas curvas do rio, evitando que as margens se separem.

## O que os testes demonstram

### Sierra Nevada

Amostra de elevação do topocalc 0.5.0 reprojetada por GDAL. O ensaio `sierra.mjs` compara a altura consultada pelo jogador com os vértices internos durante a carga e com a média das alturas dos três vértices no centro de cada triângulo visível. Exclui as faces verticais que fecham as bordas. As contagens indicam diferenças superiores a 1 cm.

| Amostra | Pontos | Falhas em 278f89d | Maior diferença anterior | Falhas na revisão |
| --- | ---: | ---: | ---: | ---: |
| Vértices z14, sem malha ativa | 16.129 | 22 | 6,75 m | 0 |
| Centros z14 | 32.768 | 32.382 | 25,50 m | 0 |
| Centros z15 | 32.768 | 31.287 | 4,61 m | 0 |
| Centros z16 | 131.072 | 118.014 | 2,25 m | 0 |
| Centros z17 | 131.072 | 118.014 | 2,25 m | 0 |

No pouso vertical em 37,472133° N, 119,108276° O, os pés ficaram a **2.979 m**, contra 2.972,25 m antes. A cota de referência é a da malha z14 do recorte. A tolerância de 1 cm mede a concordância entre a física e a geometria local antes da projeção gráfica. A precisão geodésica depende da fonte de elevação.

### Regressões

- O build e os 20 testes de `node --test tests/geo/*.test.mjs` passaram. Cobrem os três perfis de qualidade, níveis z12 a z19, caminhada a passos de 1/60 e 1/20 s, salto, ponte, troncos, paredão, colisão em voo, pousos, nado e controles geográficos.
- A grade Köppen–Geiger regenerada de kgcpy 1.1.8 coincidiu byte a byte com a incorporada. Os testes verificaram dez coordenadas de referência, costas, antimeridiano, tipos de vegetação, largura dos rios e máscaras de água. Não houve troca de provedor, aumento de resolução ou alteração dos shaders de satélite, neve e rocha.
- Os dez pares comparados com a base da Etapa 1 (`6b5d186`) passaram em `compare.py`. Frente ao PR anterior (`278f89d`), as nove cenas isoladas mantiveram os mesmos pixels RGB. Na cena completa, a diferença absoluta média foi de 0,915 por canal na escala de 0 a 255. Nos dois casos o navegador desenhou 110 blocos, 116 chamadas e 214.860 triângulos, sem erros registrados.

### Capturas do jogo completo

A câmera está em 37,459° N, 119,1515° O, a 2.910 m, rumo 64°, às 15h do dia 21 de junho de 2025 no jogo. Chromium com SwiftShader, 720 × 405, qualidade baixa e modo foto. As imagens documentam a preservação da cena em voo. O teste numérico acima mede o contato em outro ponto do recorte.

| [Antes no PR](capturas/sierra-278f89d.png) | [Depois](capturas/sierra-1e1bbc4a3d.png) |
| --- | --- |
| ![Sierra no PR anterior](capturas/sierra-278f89d.png) | ![Sierra após a correção de contato](capturas/sierra-1e1bbc4a3d.png) |

## Limites e pontos para revisão

- O isolamento de rede dos testes fica nos scripts de navegador. O ambiente retornou HTTP 403 nas tentativas de acessar os provedores reais. O ensaio usa dados locais de elevação, Blue Marble, GSHHG e controles sintéticos. A grade climática de 0,5° descreve tendências regionais. Microclimas, rios sem largura informada e transições entre mosaicos reais exigem inspeção com rede.
- O voo abaixo de 9.000 m verifica o percurso em intervalos de aproximadamente 5 m, limitados a 48 por passo, com seis refinamentos na entrada. Cristas menores que o intervalo entre amostras ainda podem escapar em alta velocidade. Convém avaliar a sensação da caminhada no limite de inclinação com controles de toque.
- A consulta da superfície e as verificações durante o voo acrescentam trabalho à física. Os limites de detalhe, os recursos gráficos e as otimizações existentes foram mantidos. A igualdade das contagens de desenho não comprova igualdade de FPS. Não houve teste em aparelho físico nem nova rodada de otimização.
