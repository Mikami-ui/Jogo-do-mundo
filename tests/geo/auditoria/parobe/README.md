# Atlas · esquinas, faixas e caminhada

[Prévia 7c8db2e801](https://mikami-ui.github.io/Jogo-do-mundo/teste-relevo/?v=7c8db2e801) · código bc4e7df · base 1151fe0 · publicação df83297 restrita à pasta de teste.

As fotos de Parobé motivaram estes ensaios. A consulta ao OpenFreeMap retornou HTTP 403 neste ambiente. As capturas abaixo mostram o gerador real do Atlas em Chromium WebGL com vias, edifício e terreno controlados. A câmera e a resolução de 720 × 405 são iguais em cada par. A esquina específica das fotos e o comportamento em celular físico continuam sem verificação.

| Antes | Depois |
|---|---|
| ![Encontro das pistas](antes-esquina.png) | ![Encontro corrigido](final-esquina.png) |
| ![Faixa em zigue-zague](antes-fachada.png) | ![Faixa alinhada](final-fachada.png) |

| Medida | [Base](antes-parobe.json) | [Revisão](final-parobe.json) |
|---|---:|---:|
| Distância entre fim da calçada e borda da transversal | 2,571 m | 0,060 m |
| Diferença máxima das alturas das duas pistas na área amostrada | 250 mm | 3 mm |
| Desvio do eixo na diagonal dos triângulos da via estreitada | 550 mm | 0,025 mm |
| Largura junto à fachada e fora dela | 5,7 a 9,5 m | 5,7 a 9,5 m |

Na esquina em T de 12 e 7 m com declive de 15%, cada via calculava sua própria inclinação transversal. Agora há um plano local comum nos nós compartilhados de mesmo nível, com transição até o relevo e uma diferença de 3 mm por ordem de desenho para evitar cintilação. A física consulta esses mesmos vértices. A calçada usa busca binária na fronteira dos trechos bloqueados. O ajuste exclui pontes, trilhos, píeres e perfis especiais. Vias sem nó comum, entre blocos distintos ou em terreno muito irregular podem continuar com diferenças. O ensaio mede as alturas na sobreposição, sem simular o caminhão.

Na fachada, interpolar coordenadas de −1 a 1 entre bordas com larguras diferentes deslocava a pintura. O material agora divide a distância lateral interpolada em metros pela meia largura interpolada. O traçado e a distância das casas ficam preservados.

## Câmera a pé

A câmera acompanhava integralmente as pequenas oscilações verticais dos pés. O filtro só atua com contato no modo de caminhada, com atraso espacial limitado a 16 cm e proteção contra terreno posterior ao filtro. O salto interrompe a suavização. Não houve alteração de altura da malha, física dos pés ou qualidade gráfica.

Desvio vertical RMS da câmera após pousar e começar a andar sobre um perfil senoidal de amplitude 4 cm, em milímetros. O teste descarta o primeiro segundo de caminhada e confere contato, repouso e salto.

| Passos de simulação por segundo | Antes | Depois |
|---|---:|---:|
| 30 | 28,21 | 4,87 |
| 60 | 28,30 | 3,90 |
| 120 | 28,20 | 3,72 |

Essas frequências são entradas de simulação. Não medem FPS. O teste não descarta outras causas de tremor, como cintilação de textura ou irregularidade no tempo dos quadros no aparelho.

## Reprodução

- `node --test tests/geo/*.test.mjs` passou em 80 testes, sem falhas. Depois, `./build.sh` gerou a versão acima.
- `python tests/geo/auditoria/cenas.py . /tmp/atual parobe` verifica o encontro e a faixa. Para a referência, substituir o primeiro argumento pelo checkout de 1151fe0 e usar outra pasta de saída.
- Os grupos `pontes`, `bordas`, `vias`, `agua` e `vias --amplas` do mesmo programa passaram em Chromium com WebGL por software.
- A API do GitHub Pages confirmou a publicação de df83297 e os três arquivos remotos conferiram byte a byte com os do teste local. A conexão direta a github.io retornou 403 no proxy do ambiente.
- Em `tests/geo/preview.py`, a primeira execução da versão final em paralelo com outros testes excedeu 90 segundos esperando o mapa e a camada meteorológica. A repetição isolada passou sem erros no console, com qualidade Baixa, toque simulado, clima controlado, três tamanhos de tela, mapa, voos, armazenamento isolado e travessia polar.
