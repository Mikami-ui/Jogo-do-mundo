# Atlas · Globo 2

[Abrir a página de teste](https://mikami-ui.github.io/Jogo-do-mundo/teste/?v=970fa1c511) · [PR #2](https://github.com/Mikami-ui/Jogo-do-mundo/pull/2) · [Comparação anterior do oceano e do personagem](GLOBO.md)

O endereço da página inicial servia a versão `6b5d186`. A revisão `83d03c9` estava no PR em rascunho. A página de teste tem seu próprio carregador, recursos e chaves de armazenamento. O código do jogo é o pacote `970fa1c511` com um prefixo para isolar os dados locais da prévia. O arquivo `index.html` da página inicial permanece intacto.

## Como conferir a versão

Na tela inicial, procure **GLOBO 2 · TERRA 3D**. Toque em **Globo 3D** para entrar no mapa ampliado. Use **Ver abas** para acessar o restante do menu. Os botões **Polo Norte** e **Polo Sul** também funcionam diretamente na tela inicial.

![Início do jogo](capturas/globo2/inicio.png)

| Mapa ampliado | Polo Norte em tela pequena |
| --- | --- |
| ![Mapa aberto no Brasil](capturas/globo2/globo.png) | ![Polo Norte](capturas/globo2/norte-667.png) |

[Mapa em retrato](capturas/globo2/norte-390.png) · [Mapa em paisagem](capturas/globo2/norte-844.png)

## Voar ao redor da Terra

Em **Escolher lugar → Polos e espaço**, abra **Volta pelos polos** ou **Volta pelo Equador**. Os dois atalhos lançam o personagem no voo livre existente. Solte o analógico e o turbo para manter o rumo inicial. A câmera pode olhar para os lados. O primeiro trajeto começa a 88° N e alcança o Polo Norte em aproximadamente dois segundos de simulação.

O raio médio da esfera é 6.371 km. Na superfície, a circunferência é de aproximadamente 40.030 km. A 400 km de altitude, a trajetória mede cerca de 42.544 km. Uma volta a 120 km/s leva cerca de 5 min 55 s de simulação. A velocidade é uma opção do jogo. A Terra é esférica e a trajetória não modela a dinâmica gravitacional de um satélite.

O deslocamento em altitude usa o arco à altura do personagem. A direção do movimento, a câmera, a iluminação e os indicadores acompanham a mudança da base local. O mapa usa projeção ortográfica giratória com transformação inversa para o toque. Ao cruzar um polo, o globo pode ficar com o norte para baixo. O botão de centralização restaura a orientação. Em aproximações de rua, o mapa preserva o detalhe topográfico onde há cobertura.

A banquisa do Ártico representa gelo marinho ao nível do oceano. A extensão e as formas são aproximadas. O Polo Sul usa a grade antártica existente e fica a 2.835 m no jogo.

| Polo Norte | Polo Sul |
| --- | --- |
| ![Banquisa do Ártico](capturas/globo2/north.png) | ![Planalto antártico](capturas/globo2/south.png) |

## Clima e aviões

Com o clima **Ao vivo** e o horário atual, a camada de nuvens de alta altitude consulta a cobertura percentual do [Open-Meteo](https://open-meteo.com/en/docs). A grade de 15° tem 266 pontos distintos, incluindo os dois polos. O jogo distribui as consultas em quatro lotes, reaproveita os resultados e descarta amostras com uma hora ou mais. O horário exibido em UTC é o da amostra válida mais antiga. A forma das nuvens é procedural. A grade não resolve frentes estreitas ou nuvens individuais. O jogo identifica a cobertura parcial e a simulação quando faltam dados.

A quantidade de aviões depende das posições com coordenadas que os provedores entregam, do alcance selecionado e do hemisfério visível. O catálogo reconhece 424 códigos em 37 famílias visuais. O jogo reutiliza os modelos e aceita voos em altitude sem tipo identificado. Com mais de 400 aviões visíveis, os símbolos comuns passam a pontos. Aproxime o mapa para distingui-los.

O modo **Mundo** consulta a OpenSky. Sem a resposta global, a consulta de reserva antes privilegiava aeroportos e a vizinhança do jogador. Agora, ao girar ou tocar no globo, o jogo consulta também o ponto escolhido e setores vizinhos em rodízio. A busca central cobre até 237 milhas náuticas, cerca de 439 km. O indicador distingue o número na tela do total carregado e avisa sobre cobertura parcial. Continuam existindo limites de cota, alcance dos receptores e acesso pelo navegador. Uma área vazia não comprova ausência de tráfego.

## Verificação

- Os 34 testes de Node passaram. As cinco voltas completas usam a física do jogador, 12.000 passos cada, nos sentidos norte, sul, leste e oeste e em diagonal. O ensaio verifica o retorno à origem, a altitude e o alinhamento da câmera. A imagem orbital também foi testada um metro antes e um metro depois de cada polo.
- O ensaio da Sierra Nevada verificou o contato em malhas de diferentes níveis de detalhe. As dez comparações de regressão da Etapa 1 passaram com dados locais isolados.
- No Chromium com SwiftShader, os testes conferiram os dois polos, rotação, pinça, seleção de destino e trocas entre São Paulo, Minas Gerais, Brasil e Mundo. O mapa ampliado mediu 380 px de altura em 844 × 390, 310 px em 667 × 320 e aproximadamente 633 px em 390 × 844. Os botões de destino, localização, fechamento e polos foram verificados pelo ponto central de toque.
- Na cópia de teste, um gesto vertical sobre 90° N chegou a 63,05° N no meridiano oposto. O voo livre cruzou o polo de 48° O para 132° L. O teste também verificou o isolamento das preferências e uma consulta focada em 41° N, 100° O, no Nebraska.
- No [ensaio de nuvens](capturas/globo2/nuvens-simuladas.png), o provedor simulado retornou 100% de cobertura a oeste de 10° O e 0% a leste. Esse contraste deliberado verifica a posição geográfica e a leitura da textura. A captura não retrata o clima real daquele dia.
- As capturas são do jogo executado no navegador. A rede do ambiente bloqueou Open-Meteo, OpenSky e os provedores ADS-B com HTTP 403. Os testes de resposta usam dados controlados apenas no processo de teste. O pacote distribuído acessa os serviços originais. A cobertura real em cada local e o desempenho em celular físico permanecem sem validação.

| Atlântico em órbita | Personagem a 432.000 km/h |
| --- | --- |
| ![Oceano](capturas/globo2/orbit.png) | ![Voo](capturas/globo2/speed.png) |

## Reprodução

A partir da raiz do projeto com as dependências instaladas, Chromium e Playwright disponíveis, execute os comandos abaixo. O script de preparação cria uma pasta nova e não envia arquivos ao servidor. As instruções de terreno e as fontes dos dados estão no [guia de testes](README.md).

```sh
npm run build
node --test tests/geo/*.test.mjs
python tests/geo/navigation.py /tmp/navegacao
python tests/geo/orbit.py /tmp/orbita . orbit hero speed map north south
python tools/preview.py /tmp/atlas-teste
python tests/geo/preview.py /tmp/atlas-teste /tmp/atlas-capturas
```
