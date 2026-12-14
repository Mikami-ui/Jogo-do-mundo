# Atlas · versão A · curvas e fachadas

[**Abrir a prévia 4012031d7c**](https://mikami-ui.github.io/Jogo-do-mundo/teste-relevo/?v=4012031d7c) · [Comparação de larguras anterior](../vento-vias/README.md)

A revisão começa em b5964ac e o código da versão A está em fa1b139, na branch codex/atlas-relevo-vias-aguas. O alvo de 9,50 m para a rua local livre permanece. Nenhum veículo jogável foi incluído.

## Resultados dos controles

| O que foi medido | Antes | Depois |
|---|---:|---:|
| Largura útil junto à casa no bloco vizinho | 9,50 m | 4,30 m |
| Largura calculada pelo bloco responsável pela casa | 4,30 m | 4,30 m |
| Separação do asfalto no trecho paralelo do retorno | sobreposição de 0,50 m | intervalo de 1 m |
| Vértices do piso da calçada dentro da casa estreita, com repetições | 12 | 0 |
| Maior erro de altura nos 24 centros de triângulos da calçada em curva | 50,36 cm | abaixo de 1 mm |

* **Fachadas.** Antes, a rua ignorava o contorno da casa quando o centro ficava no bloco vizinho. Agora aproveita também esses contornos quando vêm nos dados do próprio bloco. O edifício e o colisor continuam sob responsabilidade de um único bloco. Na cena a parede está a 4 m do eixo. Sobram 2,15 m de cada lado para a pista após reservar 1,60 m de passeio e 25 cm de folga. Cabe um caminhão com margem em reta. O cruzamento de dois precisaria de 6,20 m.
* **Retorno.** A proteção entre pistas só considerava linhas diferentes. Agora também considera trechos quase paralelos em sentidos opostos dentro da mesma linha, preservando a continuidade dos segmentos adjacentes. Com eixos a 9 m e pistas de 8 m, resta 1 m entre as bordas do asfalto. A passagem pela curva completa ainda depende do raio e da articulação.
* **Passeios.** Quando a pista já está no mínimo ou tem largura medida, o jogo consulta a posição das fachadas para recortar trechos de passeio sem espaço. Na cena estreita o recorte reduziu o piso em seis triângulos e eliminou a interferência medida. O piso físico passou a consultar os triângulos do próprio desenho, incluindo curvas, variação de largura e interrupções.

| Cena de controle | Antes | Depois |
|---|---|---|
| Fachada além da borda | ![Antes](antes/limite.png) | ![Depois](depois/limite.png) |
| Trecho paralelo no retorno | ![Antes](antes/retorno.png) | ![Depois](depois/retorno.png) |
| Passeio em espaço restrito | ![Antes](antes/justa.png) | ![Depois](depois/justa.png) |

[Dados anteriores](antes/bordas.json) · [Dados atuais](depois/bordas.json) · [Cenas](../cenas.js) · [Testes](../../roads.test.mjs)

Capturas WebGL do motor com entradas sintéticas, mesma câmera e iluminação, 720 × 405. Os blocos bege representam a posição das construções de teste. A cena da divisa reproduz cada lado com coordenadas locais deslocadas pelo tamanho de um bloco. O teste isola o cálculo da pista e não reproduz uma viagem pela rede pública. O catálogo OpenFreeMap retornou HTTP 403. A solução depende da disponibilidade e posição dos contornos. A amostragem de passeios pode perder obstáculos pequenos. A prévia não garante circulação de caminhões em toda rua ou curva.

## Desempenho

[Quatro rodadas por versão](grade.json), alternadas em ordem OAAOOAAO, com O para o código anterior e A para a revisão. Cada rodada usa a cena grade em Baixa e descarta cinco aquecimentos antes de medir 25 montagens do bloco. As medianas das rodadas foram 36,00 ms antes e 33,75 ms depois. O percentil 95 mediano foi de 60,50 ms para 54,70 ms. Os 1.800 segmentos e 32.400 vértices de pista e laterais se mantiveram. Há variação entre rodadas. Não se pode concluir ganho de FPS com estes tempos. A geometria da calçada já carregada é reutilizada pela física.

As medições foram feitas em Chromium com SwiftShader. Faltam medições de FPS, memória e rede em aparelho físico.

## Verificação da prévia

Passaram os 63 testes de `node --test tests/geo/*.test.mjs`. O comando `./build.sh` gerou a versão 4012031d7c. Os grupos bordas, [vias](depois/vias.json) e [água](depois/agua.json) somaram 21 cenas no motor, com renderização em Baixa, Média e Alta. O teste da prévia usou toque simulado em 844 × 390, 390 × 844 e 667 × 320. Verificou o mapa, o isolamento das preferências e o voo pelo Polo Norte, sem erros de console. Os serviços remotos foram simulados nesse ensaio.

O [commit da prévia](https://github.com/Mikami-ui/Jogo-do-mundo/commit/a1c99df8ee21f3ffdc3a8906cf4feab318fe4b6e) só mudou game.js, index.html e src/main.js dentro de /teste-relevo/. Conferi os arquivos do commit remoto byte a byte com o pacote de teste. O jogo principal e as duas prévias antigas permanecem inalterados.

O GitHub Pages informou built para a1c99df. O acesso HTTP direto à página a partir do ambiente retornou 403, então a abertura pública no aparelho permanece sem verificação.
