# Nuvens do Atlas

[Prévia c70f2ef6d5](https://mikami-ui.github.io/Jogo-do-mundo/teste-relevo/?v=c70f2ef6d5) · base 9c146af · revisão 06f4f46 · site 98009a4 restrito a /teste-relevo/.

A camada contínua e os aglomerados agora compartilham o cálculo de luz direta, luz difusa, luar, espessura e chuva. A passagem da base para o topo da camada contínua é gradual. O efeito do Sol depende da elevação solar e da altitude da camada, sem um acréscimo fixo de azul nos aglomerados.

## Comparação visual

Capturas WebGL da cena de teste na qualidade Baixa. A referência de posição é Parobé, −29,642°, −50,849°, a 93 m, ou 4.300 m na vista superior. A câmera enquadra o céu isolado com luz, nebulosidade e base de nuvem controladas. O teste de chuva varia a intensidade da sombra nas nuvens. Não reproduz a meteorologia histórica da fotografia. Imagens em JPEG para consulta, medições feitas nos PNG originais.

| Cenário | Antes | Depois | Diferença RGB antes → depois |
|---|---|---|---|
| Pôr do sol | ![Antes](poente-antes.jpg) | ![Depois](poente-depois.jpg) | 51,5 → 6,1 |
| Amanhecer | ![Antes](amanhecer-antes.jpg) | ![Depois](amanhecer-depois.jpg) | 50,4 → 6,1 |
| Noite | ![Antes](noite-antes.jpg) | ![Depois](noite-depois.jpg) | 68,8 → 13,8 |
| Dia | ![Antes](dia-antes.jpg) | ![Depois](dia-depois.jpg) | 10,7 → 12,7 |
| Chuva | ![Antes](chuva-antes.jpg) | ![Depois](chuva-depois.jpg) | 14,3 → 15,8 |
| Acima das nuvens | ![Antes](topo-antes.jpg) | ![Depois](topo-depois.jpg) | 35,4 → 33,2 |

A medida compara as médias RGB de dois retângulos fixos pela distância euclidiana. Serve para detectar contraste excessivo nesta cena. Não é um índice de realismo. Durante o dia e sob chuva o contraste aumentou ligeiramente. Nas duas regiões a chuva reduziu o brilho em relação ao dia comum.

## Movimento visto da órbita

A cobertura padrão do Open-Meteo agora acompanha o vento em altitude no tempo decorrido desde a amostra de cada região, limitado a uma hora. O shader projeta o vento na esfera e estima a posição de origem da cobertura. A idade é armazenada em um canal livre da textura existente, em passos de 20 segundos. Sem novas requisições. Os detalhes continuam acelerados para serem visíveis, de 450× para 300× com vento. A grade de 15° limita a precisão e a renovação dos dados pode mudar a posição estimada. A formação e a dissipação de cada nuvem individual continuam simuladas.

A máscara MODIS só é usada com a opção experimental nuvens=modis e dados disponíveis. A projeção pelo vento não desloca essa máscara. O teste de integração usou uma máscara sintética com lacuna. Não houve verificação de uma cena de satélite ao vivo.

## Testes

- `node --test tests/geo/*.test.mjs` passou em 81 testes. Em seguida `./build.sh` concluiu com sucesso.
- `python tests/geo/auditoria/ceu.py /tmp/cores . --cores` gera as seis vistas. Para comparar, substituir o ponto pelo checkout da base compilada e escolher outra pasta de saída.
- `python tests/geo/auditoria/vento.py /tmp/vento .` mediu 3 px em 12 s para leste e −3 px para oeste. Ao congelar o detalhe fino e avançar apenas a idade da cobertura por 30 minutos, a frente sintética alterou o brilho médio em +1,08 e −1,03, conforme a direção. A diferença média na inversão de fase ficou abaixo de 0,004 em escala de 0 a 255.
- `python tests/geo/auditoria/nuvens.py /tmp/modis . orbit` passou em Chromium. A validação em celular físico continua pendente.
- A prévia passou no teste de toque simulado com vento em altitude, três tamanhos de tela, globo, voos e passagem pelo polo. Os três arquivos enviados ao site conferiram byte a byte com os da prévia local.
