# Atlas · Globo, polos, personagem e voos

Revisão do pacote `38163ee62b` sobre o commit `0fb7228` do [PR #2](https://github.com/Mikami-ui/Jogo-do-mundo/pull/2). [Testes reproduzíveis e fontes geográficas](README.md#globo-polos-e-aviões).

## Como experimentar

Abra **Mapa** e arraste o globo para girar. Use dois dedos ou os botões de zoom. A aproximação preserva o mapa topográfico de ruas dentro da área de cobertura. Os atalhos **Polo Norte** e **Polo Sul** selecionam exatamente 90° N e 90° S. Escolha **Voar para cá agora** ou **Marcar como destino**.

Para consultar aviões em outra região, toque num ponto ou centralize a área e escolha **Estado** ou **País**. O contorno destacado indica a região consultada. **Mundo** volta ao globo completo. Gire para ver o outro hemisfério. A consulta volta a acompanhar o jogador ao fechar o menu.

## Comparação visual

Capturas feitas no Chromium com SwiftShader, 896 × 405, qualidade média, céu limpo e horário fixo. A cena do Atlântico usa 22,735° S e 8,879° O, com os mesmos dados locais de imagem nas duas revisões. O ensaio reproduziu uma área retangular de brilho e irregularidades na borda do oceano. A distribuição exata do quadriculado da foto recebida não foi reproduzida.

| Cena | Antes | Depois |
| --- | --- | --- |
| Atlântico a 6.706.638 m | ![Emenda no reflexo](capturas/globo/orbit-antes.png) | ![Oceano contínuo](capturas/globo/orbit.png) |
| Personagem a 2.885.964 m | ![Corpo alongado](capturas/globo/hero-antes.png) | ![Pose em coordenadas locais](capturas/globo/hero.png) |
| Mapa sem rede externa | ![Mapa anterior sem mosaicos remotos](capturas/globo/map-antes.png) | ![Globo com Blue Marble](capturas/globo/map.png) |

O ensaio de comparação mantém o personagem parado para repetir o enquadramento. A [captura adicional a 432.000 km/h](capturas/globo/speed.png) verifica o movimento rápido.

| [Polo Norte](capturas/globo/north.png) | [Polo Sul](capturas/globo/south.png) |
| --- | --- |
| ![Banquisa](capturas/globo/north.png) | ![Antártida](capturas/globo/south.png) |

[Mapa em pé](capturas/globo/pole-map-390.png) · [Mapa deitado](capturas/globo/pole-map-667.png). Os aviões e as contagens dessas duas capturas são dados de teste.

## Alterações e verificações

- **Escala e oceano.** O jogo usa o raio médio terrestre de 6.371 km. A camada local reduz seu alcance entre 100 e 200 km de altitude. A partir de 200 km, a esfera contínua assume a superfície. O navegador registrou zero blocos locais nas duas cenas orbitais.
- **Personagem.** Acima de 80 km, o esqueleto é calculado perto da câmera para evitar que coordenadas muito grandes deformem o corpo. O efeito de borrão de velocidade fica em zero nessa faixa. As opções de câmera e de borrão em baixa altitude continuam disponíveis.
- **Polos.** A navegação usa distâncias esféricas em altas latitudes. Os testes cobriram a travessia dos polos, a troca de meridiano e o pouso em ambas as superfícies. O navegador confirmou a chegada pelos atalhos e o solo a 0 m no norte e 2.835 m no sul.
- **Mapa.** O teste de toque no Chromium girou o globo e aumentou o zoom sem mudar o ponto marcado. A área útil do mapa mediu 332 px de altura em 896 × 405, 520 px em 390 × 844 e 247 px em 667 × 320. As duas ações do destino ficaram dentro das três telas.
- **Voos.** O teste com quatro posições controladas encontrou um voo em São Paulo, outro em Minas Gerais, três no Brasil e quatro no mundo. A sequência Minas Gerais → Mundo foi repetida sem perder posições nem baixar novamente a consulta mundial. Outros testes cobriram o descarte de respostas antigas e a consulta por aeroportos após falha da OpenSky.
- **Regressão.** Build, 28 testes automatizados e dez comparações visuais da Etapa 1 passaram. Na Sierra Nevada a verificação de 16.129 vértices e 327.680 centros de triângulos continuou sem diferenças acima de 1 cm.

## Limites

A rede do ambiente bloqueou OpenSky, adsb.fi e adsb.lol com HTTP 403. A disponibilidade ao vivo, a cobertura real e os limites de acesso dos provedores precisam de confirmação em rede externa. A busca por aeroportos oferece cobertura parcial. O jogo não gera tráfego fictício.

A camada do Ártico representa a banquisa de forma aproximada, sem dados diários de gelo. A grade antártica deriva do ETOPO20 e tem detalhe regional. A transição com os mosaicos Mercator perto de 85° merece revisão com imagens reais. Os dados locais do Natural Earth incluem 242 países e territórios e 294 subdivisões. Para as subdivisões ausentes permanece a consulta remota ao Nominatim.

O mosaico global local ocupa cerca de 305 kB. Os limites de estado e país são carregados sob demanda, cerca de 672 kB e 790 kB antes da compressão HTTP. Os tamanhos de tela foram emulados. FPS, memória e aquecimento em aparelho físico permanecem sem medição nesta revisão.
