# Estabilidade do chão ao caminhar

[Prévia 4942229264](https://mikami-ui.github.io/Jogo-do-mundo/teste-relevo/?v=4942229264) · base 38e8572 · correção 014ef66 · publicação isolada ad97814.

O teste anterior mediu a altura da câmera em chão ondulado. Desta vez, a câmera permaneceu nivelada e a malha plana. O teste rastreou a textura renderizada pelo shader de terreno do Atlas. Mesmo em velocidade constante, o deslocamento aparente oscilava na versão anterior.

## Causas isoladas

- A projeção calculava a distância horizontal com o seno de um ângulo muito pequeno multiplicado pelo raio terrestre. Substituir temporariamente a projeção por um plano eliminou as variações com intervalos constantes. A correção definitiva preserva a geometria esférica e usa séries para calcular o deslocamento horizontal e a queda por curvatura perto da câmera. A transição para o cálculo anterior ocorre entre 10 e 20 km de distância horizontal. A escala e a malha permanecem iguais.
- Com a projeção corrigida, iniciar a execução 6 ms mais tarde em quadros alternados produzia passos alternados de 4 e 2 pixels. O laço principal agora mede os intervalos entre os instantes fornecidos pelo navegador em requestAnimationFrame. Continua limitado a 100 ms. Isso não recupera quadros perdidos pela GPU.

## Medição

Chromium com SwiftShader, qualidade Baixa, piso plano controlado a 31 m ou 2.500 m, textura de detalhe local sem imagens externas. Player e CameraRig reais passam por queda curta e repouso antes do deslocamento. O teste compara o canal verde de linhas projetadas em um alvo de 320 × 160, antes do pós-processamento. Velocidade de 6 m/s, cadência simulada de 60 Hz. Cada par de quadros recebe a estimativa de deslocamento inteiro de menor erro no intervalo pesquisado. Os números abaixo contam diferenças em relação ao deslocamento esperado. A medição frontal compensa a expansão da perspectiva.

| Cenário | Esperado por quadro | Desvios na base | Desvios na revisão |
|---|---:|---:|---:|
| Lateral | 3 px | 29/40 | 0/40 |
| Lateral com atraso alternado | 3 px | 32/40 | 0/40 |
| Sentido inverso | 3 px | 30/40 | 0/40 |
| Outro eixo | 3 px | 31/40 | 0/40 |
| Repouso | 0 px | 0/40 | 0/40 |
| Frente | 2 px | 38/40 | 0/40 |
| Lateral a 2.500 m | 3 px | 29/40 | 0/40 |

A busca por correspondência tem precisão de pixel inteiro. Não exclui variações menores, travamentos no aparelho ou interferência de imagens e objetos carregados pela rede. O ensaio não mede FPS real.

## Reprodução

- `python tests/geo/auditoria/passos.py .` executa os sete cenários. Para comparar, passar o diretório de um checkout de 38e8572 no lugar do ponto.
- `node --test tests/geo/*.test.mjs` passou em 80 testes, sem falhas. Em seguida `./build.sh` concluiu com sucesso.
- A prévia local passou em `tests/geo/preview.py` com toque e rede simulados, incluindo abertura, mapa e voo polar. Não houve teste em celular físico.
