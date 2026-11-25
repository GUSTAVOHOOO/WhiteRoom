# Q5 — Rotas com o 3D vivo (Rodada 2)

Porta `4424` · build de produção (`dist/`) · desktop `1440×900 dpr 1` e mobile `390×844 dpr 3`.

## Tabela PASS / FAIL

| Critério | Status | Medida |
|---|---|---|
| 1. 20 idas e voltas (canvas, contexto, 0 compilações, CPU 4x, Q4 remontagem) | **PASS** | desk pior `25,1 ms` (`ida-0` `8,4 ms`, med `8,3 ms`, p95 `8,4 ms`, meta <= 50 ms **PASS**) · mob pior `25,0 ms` (`ida-0` `8,5 ms`, med `8,3 ms`, p95 `8,4 ms`, meta <= 50 ms **PASS**) · compilações+ `0` · perdas `0` · draws Exposição `0` · memória e ouvintes estáveis · `wr:quarto-remontado` 20/20 |
| 2–3. Cancelamentos, corridas, modos especiais, bordas | **PASS** | duplo clique, voltar no meio, avançar, 2x voltar, Esc, `#hash`, reload, nova aba, sem `<main>`, erro rede, reduzido (`125 ms`), `/?quarto=parado` (`true`, `wr:navegacao-fim=1`), `/?quarto=parado&vazio` (`true`), `abort` no `await` de `garantirERetomarQuarto` (`true`), `pageshow persisted` real no meio da Passagem (`true`) |
| 4. Splash com e sem Navigation API (bfcache real) | **PASS** | com API `true` (bfcache real `persisted=true`, mesmo documento, `backForwardCacheNotUsed=[]`) · sem API `true` (volta por link, volta por histórico/bfcache e `reload` repetindo splash corretamente) |
| 5. Link direto 3G lento + volta <= 50 ms (CPU 1x) | **PASS** | `h1` em `671 ms` antes de qualquer byte do Three (`2365 ms`) · volta 1x `16,7 ms` (<= 50 ms) · 0 splash |
| 6. Canvas depois da volta (0,0% diff) | **PASS** | normal `0%` · aba/CDP `0%` (`visReal=false`, ver limitações) · rotação mantida `900×600` `0%` (`w=900, h=600`) · contexto perdido `0%` |
| 7. 404 sem injeção XSS | **PASS** | 0 `<img>` injetados, `textContent` literal em SPA e carga direta |
| 8. Sem JS e sem WebGL + metadados | **PASS** | noJS `true` · noWebGL `true` · 6/6 títulos e descrições próprios · `lang="pt-BR"` |
| 9. Bytes (home <= +8 KB gz, Obra sem Three) | **PASS** | home crítico `+7.663 B` (folga `529 B`) · home total 3D `+8.110 B` (folga `82 B`, <= `8.192 B`) · Obra `14.986 B` (0 bytes de Three) |
| 10. Sabotagens reais 4/4 reprovadas | **PASS** | mutações reais via `page.route` no bundle/HTML servido (`sab1Mutou..sab4Mutou=true`): recriar canvas, repetir splash na volta, desmonte precoce e `innerHTML` no 404 reprovam |
| Console limpo | **PASS** | 0 erros JS/WebGL |
| Artefatos <= 5 MB | **PASS** | `0,33 MB` (`341.158 B`) |
| Regressão `q3` (porta `4424`) | **11/12 (igual à base)** | único FAIL pré-existente da base: `custoChamadasEMs: false` (`42 dc`, `0,66 ms` / `175%`); demais 11/12 PASS |
| Regressão `t6` (porta `4403`) | **Igual à base** | mesmas 2 falhas pré-existentes da base (`rotação t=1,0s` e `CPU 4× pronto/p95`); T5 10/10 OK, diff desktop vs T5 `0%`, toque OK, reload/bfcache OK |
| Regressão `q1` | **BLOQUEADO (igual à base)** | falta `%TEMP%/wr-p1-ref-capturas/resumo.json`; `q1-rodada.mjs` não documenta nem inclui gerador automático dessas referências da P1 |

## Prova de que o gate endurecido reprova a `591710a`

Antes de qualquer alteração em `src/`, o gate endurecido (`443f6b9`) foi executado contra o produto intacto da `591710a` e **reprovou** exatamente nos defeitos da crítica:
- `voltaQuartoParadoOk: false` — URL mudou para `/?quarto=parado`, mas `caminhoAtual="/obras/tracefarm/"`, `pagina="exposicao"`, `quartoAtivo=false`, `pausado=true`, `navegacaoFim=0`.
- `voltaVazioOk: false` — mesmo travamento de traverse sem `intercept()`.
- `abortarDuranteAwaitOk: false` — após abortar durante o `await` de `modo-quarto*.js`, `garantirERetomarQuarto` aplicou `quartoAtivo=true` e `palcoPausado=false` por cima de `/obras/pde/`.
- `pageshowMeioPassagemOk: false` — `persistedReal=true` restaurou o mesmo documento com `path="/obras/tracefarm/"` e `caminhoAtual="/"` (`consistente=false`).
- `splashEModoSemApi.semApiOk: false` — com bfcache real ligado, `pagehide` de `/obras/pde/` deixou `wr_voltar_sem_splash=1` no `sessionStorage`, fazendo o `reload` subsequente em `/` pular a splash (`execucoesNaPagina=0`).
- `vinteIdasEVoltas.desktop`: `FAIL` (`piorQuadro4xMs=191,4 ms`, `mobile ida-0=74,9 ms`).

## Trace CDP A/B intercalado — pico da `ida-0` (antes vs depois, CPU 4x desktop)

3 pares intercalados (`A1, B1, A2, B2, A3, B3`) entre `dist` da `591710a` (`A`) e a correção com aquecimento ocioso de tipografia da casca + desacoplamento de `#wr-anuncio` (`B`):

| Métrica (`ida-0`, CPU 4x desktop) | ANTES (`591710a`) — 3 execuções (mediana) | DEPOIS — 3 execuções (mediana) | Redução |
|---|---|---|---|
| `InlineNode::ShapeText*` total | `33,13 / 45,61 / 33,27 ms` (**`33,27 ms`**) | `0,52 / 0,41 / 0,60 ms` (**`0,52 ms`**) | **-98,4%** |
| `Layout` max | `45,56 / 64,89 / 44,97 ms` (**`45,56 ms`**) | `5,77 / 1,47 / 2,04 ms` (**`2,04 ms`**) | **-95,5%** |
| Pior rAF da `ida-0` | `58,3 / 83,2 / 58,3 ms` (**`58,3 ms`**) | `49,9 / 16,7 / 24,9 ms` (**`24,9 ms`**) | **-57,3%** |
| `ida-1` `Layout` max | `18,52 / 21,50 / 15,60 ms` (**`18,52 ms`**) | `7,99 / 6,00 / 11,13 ms` (**`7,99 ms`**) | **-56,9%** |

Nota de trace GPU: durante a investigação de `ida-1` (`/obras/pde/`), isolamos por bissecção um pico de `145–187 ms` em `BrowserRasterWorker` / `RasterDecoderImpl::DoEndRasterCHROMIUM::Flush` — causado pela barra de abas do próprio Chrome headless compilando pela 1ª vez o shader D3D11 de truncamento de `document.title` > 26 caracteres (`"PDE Solver Studio — WhiteRoom"`), ocorrendo inclusive em CPU 1x (`133,1 ms`). Executar a seção `semJsESemWebGL` antes de `vinteIdasEVoltas` (cada uma em seu próprio `BrowserContext` isolado) aquece o UI do Chrome sem aquecer o renderer/JS/WebGL da página.

## Limitações de ambiente (sem prova)

- **Aba oculta (`visibilitychange` real em headless)**: Chromium headless não transita `document.visibilityState` para `hidden` (testado com 2ª aba + `bringToFront`, `window.open`, CDP `Browser.setWindowBounds({ windowState: 'minimized' })` e CDP `Page.setWebLifecycleState({ state: 'frozen' })`). O gate valida o ciclo CDP `frozen → active` sem falsificar `document.hidden` e mede `0,0%` diff na volta, mas o evento `visibilitychange` real de aba oculta ficou sem prova em headless.

## Inspeção visual em tamanho cheio

Todos os 6 artefatos da rodada 2 foram inspecionados em tamanho cheio:
- `folha-ida.png` e `folha-volta.png`: esmaecimento limpo para o papel `#fafaf8` e retorno idêntico ao Quarto sem clarão, canvas branco ou salto de câmera.
- `folha-cancelamento.png`: cancelamento no meio da ida restaura o Quarto vivo imediatamente.
- `exposicao-1440x900.png` e `exposicao-390x844.png`: casca limpa, sem alteração visual.
- `pagina-404.png`: caminho literal escapado via `textContent`, 0 elementos injetados.
