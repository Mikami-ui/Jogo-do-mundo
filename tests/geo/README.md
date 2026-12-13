# Comparação geográfica

Use Node 24 com as dependências do projeto, Python 3.12 com Playwright, NumPy e Pillow, Chromium em `/usr/bin/chromium` e GDAL com `gdalwarp`. Rode na raiz do repositório. O código do ensaio é o mesmo nas duas versões. A pasta de referência deve conter os arquivos do commit `6b5d186`, inclusive os pacotes gerados.

```sh
npm install --no-package-lock
npm run build
node --test tests/geo/*.test.mjs
tmp=$(mktemp -d)
mkdir "$tmp/ref"
git archive 6b5d186 | tar x -C "$tmp/ref"
python -m pip download --no-deps -d "$tmp" basemap-data==2.0.0
export BASEMAP_WHEEL="$tmp/basemap_data-2.0.0-py3-none-any.whl"
```

Obtenha o arquivo fonte `topocalc-0.5.0.tar.gz` do PyPI (SHA-256 `1d808c6e9fb688ac65043dfa87967c444cf75de6b9db97c38da1c22393de6dac`). Extraia apenas a amostra de elevação.

```sh
tar xOf topocalc-0.5.0.tar.gz topocalc-0.5.0/notebooks/data/test_proj_windowed_int.tif > "$tmp/dem.tif"
node tests/geo/sierra.mjs "$tmp/dem.tif"
for rev in base final; do
  src=.
  if [ "$rev" = base ]; then src="$tmp/ref"; fi
  python tests/geo/game.py "$tmp/$rev" "$src" "$tmp/dem.tif" "$BASEMAP_WHEEL"
  python tests/geo/render.py "$tmp/$rev" "$src" "$tmp/dem.tif" sierra cliff cloud roof snow tundra water river lagoon
done
python tests/geo/compare.py "$tmp/base" "$tmp/final"
```

O ensaio `sierra.mjs` verifica os vértices internos durante a carga, os baricentros dos triângulos visíveis em quatro níveis de detalhe e o pouso no cume. Usa os índices de desenho como referência e uma tolerância de 1 cm. Para reproduzir a falha anterior, rode no mesmo terminal o trecho abaixo. O teste deve falhar em `278f89d`.

```sh
mkdir "$tmp/pr-anterior"
git archive 278f89d | tar x -C "$tmp/pr-anterior"
ln -s "$PWD/node_modules" "$tmp/pr-anterior/node_modules"
cp tests/geo/sierra.mjs "$tmp/pr-anterior/tests/geo/"
node "$tmp/pr-anterior/tests/geo/sierra.mjs" "$tmp/dem.tif"
```

O teste do pacote usa a interface de diagnóstico `window.__jdm`. O navegador recebe Three.js local, relevo da Sierra Nevada reamostrado no formato Terrarium e a composição Blue Marble da NASA. Fora do recorte do DEM a altura é zero. As outras fontes remotas recebem respostas vazias. O teste reduz a frequência de chamadas de animação para dar tempo à entrega dos dados no renderizador por software. Cronometra da navegação até o carregamento do terreno. Não use esse ensaio para inferir FPS ou latência de rede em aparelhos reais.

As cenas isoladas usam Terrain e Post do jogo com câmera e iluminação fixas. A cena Sierra usa o DEM real sem foto. Lagoa dos Patos usa Blue Marble e máscara de terra e água GSHHG do Basemap com altura de terra sintética. Todas as outras cenas usam entradas sintéticas determinísticas. O controle de neve é uma mancha branca perto da linha de neve definida manualmente. A mata densa de controle na tundra é proposital. O teste do rio constrói a camada vetorial de uma célula com largura declarada. O tempo por quadro inclui leitura de um pixel para sincronizar a GPU. São dois aquecimentos e doze amostras. O tempo de preparação de cena inclui geração de dados locais, sem rede.

A grade climática já está incorporada ao jogo. Para gerá-la novamente use `python -m pip download --no-deps kgcpy==1.1.8` e `python tools/climate.py kgcpy-1.1.8-py3-none-any.whl`. O script verifica SHA-256. A referência de Rubel et al. e a licença BSD de três cláusulas estão em `src/climate-data.js` e no pacote gerado.

## Repetições do jogo completo

Para reproduzir as três execuções por versão, continue no mesmo terminal. A ordem do segundo par é invertida. A primeira dupla de pastas contém também as cenas isoladas.

```sh
for rev in final2 base2 base3 final3; do
  src=.
  case "$rev" in base*) src="$tmp/ref" ;; esac
  python tests/geo/game.py "$tmp/$rev" "$src" "$tmp/dem.tif" "$BASEMAP_WHEEL"
done
python tests/geo/compare.py "$tmp/base" "$tmp/final" "$tmp/base2" "$tmp/final2" "$tmp/base3" "$tmp/final3"
```

O ensaio cronometra a renderização da cena carregada com câmera fixa, sem simulação, após dois quadros de aquecimento. O resultado em milissegundos é a mediana das três medianas de 12 quadros. A memória é uma amostra do heap JavaScript, sujeita à coleta de lixo e sem memória gráfica. A duração da carga inclui o preparo local das respostas e a espera do agendador. O custo em SwiftShader pode diferir bastante do custo em GPU de celular.

## Globo, polos e aviões

Execute na raiz com o pacote compilado. Os testes de navegador usam respostas controladas em Chromium e a mesma imagem Blue Marble na referência e na revisão. Para comparar com o PR anterior, extraia o pacote de `0fb7228` em outra pasta.

```sh
tmp=$(mktemp -d)
mkdir "$tmp/anterior"
git archive 0fb7228 | tar x -C "$tmp/anterior"
node --test tests/geo/*.test.mjs
python tests/geo/orbit.py "$tmp/antes" "$tmp/anterior" orbit hero map
python tests/geo/orbit.py "$tmp/depois" . orbit hero map north south
python tests/geo/orbit.py "$tmp/depois" . speed
python tests/geo/navigation.py "$tmp/mapa"
```

O ensaio de órbita fixa o relógio em 21 de março de 2025 às 13h UTC, desliga os aviões e usa relevo a zero nos mosaicos Mercator. O teste de navegação usa quatro vetores de estado de teste no formato OpenSky. O teste de falha do provedor usa respostas ADS-B simuladas no Node. Essas respostas ficam restritas aos testes.

### Origem dos dados

- `assets/earth.jpg` usa [NASA Blue Marble Next Generation](https://earthobservatory.nasa.gov/features/BlueMarble), arquivo `mpl_toolkits/basemap_data/bmng.jpg` do basemap-data 2.0.0. Conversão com GDAL para JPEG 2048 × 1024, reamostragem por média e qualidade 85.
- `assets/state.json` e `assets/country.json` vêm de [Natural Earth](https://github.com/nvkelso/natural-earth-vector/tree/master/geojson), domínio público, escala 1 para 50 milhões. Para gerar os arquivos, baixe `ne_50m_admin_1_states_provinces.geojson` e `ne_50m_admin_0_countries.geojson` e rode `python tools/regions.py DIRETORIO` com GDAL instalado.
- `src/antarctica.js` usa [ETOPO20 nos exemplos do Basemap v1.1.0](https://github.com/matplotlib/basemap/tree/v1.1.0/examples). Baixe `etopo20data.gz`, `etopo20lats.gz` e `etopo20lons.gz` e rode `python tools/antarctica.py DIRETORIO` com NumPy. O passo de 18 km da grade reprojetada não aumenta a resolução dos dados de origem. A célula do Polo Sul adota a altitude de referência de 2.835 m.
