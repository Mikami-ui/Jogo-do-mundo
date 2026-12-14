## Estado técnico e reprodução

A branch de desenvolvimento codex/atlas-relevo-vias-aguas partiu nesta revisão de 67bb019. A versão anterior de /teste-relevo/ estava em 4da5169 na branch do site ccr-ad938228-x27u8s. Não houve alteração intermediária no jogo oficial.

| Commit | Conteúdo |
|---|---|
| 5bc284d e 2f89cb8 | src/terrain.js, contato em depressões e descarte de dados |
| ffec66a | src/geo.js e src/terrain.js, posições independentes na mata |
| 5f9d48f | src/world.js, src/waterGeometry.js e src/player.js, nível do rio e saída da água |
| 6e7452f | Build 408d18821c, arquivos de distribuição e src/main.js |
| [90bf03d](https://github.com/Mikami-ui/Jogo-do-mundo/commit/90bf03d53ce5a01587334b9de2f232686f138bc0) | Prévia em teste-relevo, somente game.js, index.html e src/main.js |

[77 testes aprovados e zero falhas](depois/testes.txt). Build concluído em seguida. As seis baterias iniciais do Chromium cobriram [sete casos de água](depois/agua.json), [dez de vias](depois/vias.json), [sete de pontes](depois/pontes.json), [cinco de bordas](depois/bordas.json), [uma encosta](depois/encosta.json) e [duas condições de vegetação](depois/mata.json). O viaduto plano é comum aos grupos de vias e pontes. As cenas de vias e água renderizaram em Baixa, Média e Alta. Para a [prévia com toque](depois/toque.txt), simulei 844 × 390, 390 × 844 e 667 × 320. O teste cobre abertura, giro do globo, voo pelo Polo Norte, foco dos voos e isolamento das preferências. Não houve erros de console nos controles locais.

O GitHub Pages confirmou o build de 90bf03d. Os três arquivos do GitHub coincidiram byte a byte com os testados localmente. O endereço público retornou HTTP 403 na rede do ambiente. Não consegui validar o acesso direto pelo telefone nem os provedores de produção. Na branch do site, tudo fora de /teste-relevo/ permanece idêntico a 5f56132, inclusive as prévias antigas. Sem merge ou mudança no jogo principal.

### Como repetir

Use as [dependências já documentadas](../RELATORIO.md) e a raiz da branch de desenvolvimento. BASE é uma cópia de 67bb019. DEM aponta para test_proj_windowed_int.tif do topocalc 0.5.0. BASEMAP_WHEEL é o arquivo do pacote basemap_data 2.0.0. Os dados das cenas ficam fora do jogo distribuído.

```sh
node --test tests/geo/*.test.mjs
./build.sh
node tests/geo/sierra.mjs "$DEM"
export BASEMAP_WHEEL
for rodada in 1 2 3 4
do
  versao=.
  if [ "$rodada" = 1 ] || [ "$rodada" = 4 ]; then versao="$BASE"; fi
  python tests/geo/auditoria/bench.py "/tmp/medida-$rodada" "$versao" "$DEM" "$BASEMAP_WHEEL"
done
for nome in antes depois
do
  versao=.
  if [ "$nome" = antes ]; then versao="$BASE"; fi
  for grupo in mata recarga encosta agua vias pontes bordas
  do
    python tests/geo/auditoria/cenas.py "$versao" "/tmp/cenas-$nome" "$grupo"
  done
  python tests/geo/render.py "/tmp/reg-$nome" "$versao" "$DEM" sierra cliff cloud roof snow tundra water river lagoon
done
python tools/preview.py /tmp/site-mata/teste-relevo
python tests/geo/preview.py /tmp/site-mata/teste-relevo /tmp/toque-mata
```

Para reproduzir o teste de consultas, rode `node tests/geo/auditoria/canais.mjs`. Para o ensaio de memória separado, repita o comando bench.py com a variável `ATLAS_HEAP=1` e pastas de saída distintas. O controle usa HeapProfiler.collectGarbage do Chromium após carregar a cena. Os tempos dessa rodada ficam fora da tabela.
