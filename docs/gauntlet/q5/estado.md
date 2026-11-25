# Q5: rotas com o 3D vivo — estado (parada no teto de 45% de contexto)

## O que está pronto e commitado
- **Páginas reais do Astro** a partir de fonte única (`src/data/obras.ts` lendo `ESPECIFICACOES_OBRAS` de `src/scripts/quarto/vitrines/medidas.ts` só em build-time): `/`, `/obras/{tracefarm,pde,setac2,clipes}/`, `/404.html`. Casca de Exposição (`src/components/ExposicaoCasca.astro`) sem texto inventado; barra discreta de carregamento direto (`src/components/BarraDireta.astro`) que não cobre o `h1`.
- **Roteador próprio** em `src/scripts/rotas/{index,roteador,passagem,palco-ciclo,ciclo-pagina,splash-estado,caminho,tipos}.ts`: Navigation API trocando só `<main>`, `<title>`, `lang` e `meta[name="description"]` com `<canvas>` imóvel; fallback sem API em modo `carga` + `wr_voltar_sem_splash` em `sessionStorage` (sem modo `push`); Passagem neutra (`iniciar`, `promessaTroca`, `promessaFim`, `cancelar`); carregamento ocioso do 3D em link direto para Obra; pré-busca da Obra enquadrada quando rede não é econômica; foco (`h1` na Obra, item em `[data-quarto-obras]` na volta), `aria-live` único, `Esc`.
- **Três erros da P3 resolvidos**:
  1. `origem === destino` na volta: `caminhoAtual` e `obraAtual` mantidos em estado próprio do roteador, atualizados apenas na troca atômica.
  2. Desmontar antes da troca: `cicloPagina.desmontarAtual()` roda somente no instante da substituição do `<main>` (após `fetch` + `promessaTroca` + checagem de aborto); cancelamento preserva a página montada, focada, sem `inert` e clicável.
  3. 404 com HTML montado por texto: usa `/404.html` real (ou criação segura por `createElement`) e sempre `textContent` em `[data-wr-caminho-404]`.
- **Gate** `tools/gauntlet/q5-rodada.mjs` (porta `4424`, limite global de 5 min com fechamento garantido do Chrome/servidor) + evidências em `docs/gauntlet/q5/rodada-1/` (`0,34 MB`, todas inspecionadas em tamanho cheio).

## Por que `src/scripts/palco/{palco,tipos,index}.ts` mudou
- Mudança estritamente aditiva e retrocompatível (sem mexer em assinatura existente da Q4, que não toca `palco/`): adicionados `pausar()`, `retomar()`, `estaPausado()`, `obterEstatisticas()`, `obterPalcoExistente()` e vínculo via `Symbol.for('wr.palco')` no `<canvas>`.
- Motivo: implementar pausa real de 0 draws/s na Exposição (bloqueando `agendarResize`, `visibilitychange`, `pageshow` e `webglcontextrestored` enquanto pausado e redesenhando 1 quadro exato sincronamente em `retomar()` antes de revelar) **e** permitir que `src/scripts/rotas/palco-ciclo.ts` acesse o palco já vivo na home sem importar `three` estaticamente (0 B de Three em `/obras/<slug>/`).
- `controlador.ts` (+32 linhas) e `modo-quarto.ts` (+35 linhas): somente acréscimos (pular splash via `wrVoltaSemSplash`, contagem de splash, encerrar splash se houver navegação, `obterQuartoAtivo()` e `prepararQuartoOcioso()`). Nenhum arquivo proibido foi tocado.

## Diagnóstico do travamento de `/?quarto=parado`
- Não há laço infinito no produto: no script avulso, sair de `/?quarto=parado` para `/obras/tracefarm/` foi SPA, e `history.back()` de volta para `/?quarto=parado` acertou `mudaModoEspecialQuery` (reload intencional de query especial `?quarto=`), derrubando o documento antigo enquanto o `page.evaluate` inline do script avulso aguardava eternamente o evento `wr:navegacao-fim`. O `q5-rodada.mjs` agora tem limite global de 5 min e teardown em `SIGINT`/`SIGTERM`/timeout.

## Resultado honesto da rodada 1 (`q5-rodada.mjs`, porta 4424)
- **PASS (9/10)**: `checkBuildBytes` (`+7.581 B` crítico / `+8.024 B` total 3D <= `8.192 B`; Obra `14.999 B` sem Three), `cancelamentosEBordas` (11/11 incluindo reduzido `122 ms`), `splashEModoSemApi`, `linkDireto3GLento` (`h1 708 ms` < `Three 2386 ms`, volta 1x `33,3 ms`), `canvasDepoisDaVolta` (`0,0%` em normal/aba oculta/rotação/contexto perdido), `seguranca404`, `semJsESemWebGL`, `sabotagens` (4/4), `consoleLimpo` (0 erros), `artefatosAte5Mb` (`0,34 MB`).
- **FAIL (1/10 — CPU 4x em máquina compartilhada com ~20 processos Chrome/Node)**: `vinteIdasEVoltas` passou em todos os invariantes (mesmo `<canvas>`, `contextoId=1`, `0` perdas, `0` compilações novas, `0` draws na Exposição, memória e ouvintes estáveis, foco/anúncio/`history.state.wr`/pré-busca OK, mediana **`8,3 ms`**, p95 **`8,4 ms`**, p99 **`16,6 ms`** em ~3.400 quadros), mas teve picos isolados de **`199,7 ms`** (desk) e **`124,9 ms`** (mob; `58,3 ms` PASS quando a máquina estava menos carregada). Por rastro (`longtask` + offsets): 1 pico de `129 ms` na primeira ida (`ida-0`) ao remover `quarto-ativo` / troca inicial de `<main>` e 1 pico sem `longtask` em `ida-1` (contenção do agendador/compositor com CPU 4x na máquina compartilhada); `volta-0..19` e `ida-2..19` ficaram <= `41 ms`.

## O que falta para o próximo passo
1. Rodar `node tools/gauntlet/q5-rodada.mjs 1` com a máquina livre para confirmar o pior quadro CPU 4x (e, se o pico único de `ida-0` reproduzir sozinho, investigar a remoção de `quarto-ativo` / `scrollbar-gutter` no primeiro swap).
2. Rodar os gates de regressão da base: `q23`, `q2`, `q3`, `t6` e `q1` (`&vazio`) em porta livre (`WR_GAUNTLET_PORT=4424`).
3. Na integração com Q4: passar `aoEntrar: entrarNaObra` e registrar o `pausar`/`retomar` da navegação via `registrarControlavelQuarto(...)` (e opcionalmente `prebuscarObra(obra)` ao enquadrar Vitrine).
