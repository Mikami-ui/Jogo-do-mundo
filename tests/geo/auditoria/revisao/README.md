# Atlas · ruas e nuvens em movimento

[**Abrir a prévia no celular**](https://mikami-ui.github.io/Jogo-do-mundo/teste-relevo/?v=8d42409187) · [Vídeo da órbita em MP4](orbita.mp4)

A base é a prévia anterior, commit 088e37c. As alterações do jogo estão em 73ccbe8, versão 8d42409187. A atualização do site em a12dc94 contém somente o HTML, o carregador e o pacote JavaScript de /teste-relevo/. A página inicial, as prévias antigas, o mapa 3D do menu, o minimapa, as texturas e os mosaicos regionais da superfície orbital continuam intactos.

## Pistas

A largura anterior era limitada pela fachada mais próxima de qualquer via agrupada na mesma feição do mapa. Bastava uma casa perto de um trecho para estreitar muitos outros. A versão nova mede o espaço ao longo de cada linha, incluindo a parte externa das curvas. Se necessário, a pista estimada estreita e depois recupera a largura à razão de até um metro de cada lado por oito metros percorridos. A largura variável segue para o corte no terreno, o piso, as bordas, as calçadas e a consulta física.

| Referência sem medidas explícitas | Antes | Agora, com espaço |
|---|---:|---:|
| Local de mão dupla | 6,40 m | 7,40 m |
| Local de mão única | 3,80 m | 4,20 m |
| Terciária | 7,00 m | 7,80 m |
| Secundária | 7,20 m | 8,20 m |
| Principal | 7,40 m | 8,80 m |
| Principal com quatro faixas indicadas | 14,00 m | 14,80 m |
| Serviço industrial de mão dupla | 7,00 m | 8,50 m |

São estimativas, não medidas de ruas específicas. Larguras explícitas continuam prioritárias. O beco de 3 m permaneceu com 3 m. O ensaio de cruzamento usa dois volumes de 12 × 2,60 × 4,40 m e reserva 25 cm de cada lado, totalizando 6,20 m para os dois. Com a pista de 7,40 m, sobram 1,20 m ao todo. Isso não garante circulação de carretas em curvas ou vias estreitas.

Na cena com fachada, a calçada de 1,60 m e uma folga de 25 cm ficam entre a pista e a construção. A largura útil caiu localmente para 5,70 m e voltou a 7,40 m. Os limites dependem da presença e posição das construções nos dados de origem. Eixos que cruzem edificações, divergências entre blocos e medidas explícitas incompatíveis ainda podem gerar interferências. Não foram removidas casas para abrir passagem.

| Controle do motor | Antes | Depois |
|---|---|---|
| Caminhões lado a lado | ![Antes](antes/dupla.png) | ![Depois](depois/dupla.png) |
| Recuo junto à fachada | ![Antes](antes/fachada.png) | ![Depois](depois/fachada.png) |
| Avenida com ônibus | ![Antes](antes/avenida.png) | ![Depois](depois/avenida.png) |

[Medidas anteriores](antes/vias.json) · [Medidas atuais](depois/vias.json). As cenas de controle usam vetores sintéticos no World do jogo. Os volumes aparecem apenas nos testes.

## Nuvens

A base ganhou iluminação difusa e variação de densidade. Os topos têm sombras internas e franjas mais claras. A camada encoberta desaparece gradualmente durante a subida. A órbita já tinha um pequeno deslocamento linear. Agora as formações acompanham correntes em direções diferentes conforme a latitude e mudam de forma ao longo do tempo, mesmo com o jogador parado.

A animação é acelerada para ser perceptível no celular. A cobertura meteorológica de referência permanece georreferenciada. O movimento não representa uma sequência de satélite ou ventos medidos. A leitura opcional da NASA segue experimental. A Terra e as coordenadas do jogador não são movidas para criar o efeito.

| Câmera de teste | Antes | Depois |
|---|---|---|
| Olhando para cima a 80 m | ![Antes](antes/solo.png) | ![Depois](depois/solo.png) |
| Sobre as nuvens a 4.300 m | ![Antes](antes/alto.png) | ![Depois](depois/alto.png) |
| Céu encoberto por baixo | ![Antes](antes/teto.png) | ![Depois](depois/teto.png) |
| Céu encoberto por cima | ![Antes](antes/camada.png) | ![Depois](depois/camada.png) |
| Órbita no início | ![Antes](antes/orbita.png) | ![Depois](depois/orbita.png) |
| Mesma órbita 12 segundos depois | ![Antes](antes/orbita12.png) | ![Depois](depois/orbita12.png) |

Capturas do jogo em qualidade Baixa, câmera fixa sobre o Atlântico, −22,735° e −8,879°, relógio de teste em 21/03/2025 às 13 UTC, relevo plano e imagens locais. Em 720 × 405, a diferença média absoluta dos canais RGB passou de 15 níveis em 2.079 pixels na versão anterior e em 38.603 pixels na nova, entre 0 e 12 segundos. Essa comparação indica mudança visível, sem medir a velocidade meteorológica. O vídeo usa 97 quadros do motor amostrados a cada 0,125 s de animação. A taxa de gravação não mede o desempenho no celular.

## Validação

* 50 testes Node aprovados, zero falhas. Build concluído.
* Oito cenas viárias controladas. Vão de 4,90 m na passagem de teste, sem perda de contato nos centroides amostrados.
* [Cinco controles de água](depois/agua.json) passaram. A área de água no lago com rua ficou em 8.208 m², o lago com ilha em 8.040 m² e a junção do rio sem salto. As duas lagoas intermitentes respeitaram o clima seco ou úmido. A ponte manteve água contínua. O código de água permaneceu inalterado.
* O teste de navegador abriu a prévia em 844 × 390, 390 × 844 e 667 × 320, girou o mapa por toque, confirmou o isolamento de preferências e cruzou o Polo Norte em voo. O teste de máscara MODIS usou resposta controlada.
* A validação foi em Chromium com WebGL por software. Não há medição desta revisão em celular físico ou validação das fachadas e lagoas reais com serviços públicos.

[Script das câmeras](../ceu.py) · [Cenas viárias e hidrográficas](../cenas.js) · [Ensaios de geometria](../../roads.test.mjs)
