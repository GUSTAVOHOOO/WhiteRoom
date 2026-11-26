# Integração Fase 3, Parte 1 — Home Junta (Q23 + Q24) + Rotas (Q5)

- **Branch:** `GUSTAVOHOOO/galeria-integra` (nascida de `GUSTAVOHOOO/galeria-home-junta` em `00f4d15`)
- **Merge:** `722eef9` (`git merge --no-ff GUSTAVOHOOO/galeria-q5-rotas`, `8ae0c78`)
- **Crítica Q5 R2 (9,0) copiada:** `docs/gauntlet/q5/rodada-2/critica.md` (`ece59ee`)
- **Porta isolada usada:** `4431` (exceto `t6`, que fixa `4403`)
- **Fora de escopo (intocados):** Q4 (parte 2), consertos da Q24 (`X4000` e peso extra de `modo-quarto`), câmera, materiais, vitrines e `scrollbar-gutter`.

---

## 1. Conflitos de merge e comportamentos integrados

- **Conflitos textuais de git:** **0** (`src/scripts/splash/controlador.ts` fez auto-merge limpo preservando header transparente da Q23, entrada da Q24 e rotas/volta sem splash da Q5).
- **Conflitos comportamentais descobertos na junção (1 commit cada):**
  1. **`98d6611` (`fix(integra)` — `modo-quarto.ts`, `palco-ciclo.ts`):** ao sair do Quarto durante a entrada do header (`quarto-entrada-header`), `pausarQuarto()` removia a classe, mas `tickEntrada` de `modo-quarto.ts` continuava rodando e reescrevia `quarto-entrada-header` + `header.style.opacity = 0.4312` sobre a Exposição (além de manter ouvintes de captura na `window`). Corrigido registrando `__wrEncerrarEntradaQuarto` durante a entrada para concluir `logoHeader`, travar a pose final e remover ouvintes ao pausar/navegar; também reforçado `restaurarVisualQuartoAposCancelamento` para nunca deixar `quarto-ativo` preso fora do Quarto.
  2. **`b3edaab` (`fix(rotas)` — `passagem.ts`, `roteador.ts`, `splash-estado.ts`, `palco-ciclo.ts`):** na `passagemNeutra`, o `<header>` permanecia em `opacity: 1` enquanto `html.quarto-ativo` alternava no meio da Passagem, causando salto horizontal visível de `7,5 px` em `1440×900` (Windows `scrollbar-gutter: stable` 1425 px vs `auto` 1440 px) e `26 px` em `844×390` (recuo Q23 só no Quarto). Conforme decisão do coordenador, `passagemNeutra` passou a esmaecer `<header>` (somente `opacity`, mesma curva/instante, sem alongar 0,8 s / 0,6 s / reduzido) apenas nas trocas que cruzam o Quarto (`saindo || voltando`), trocando estado e posição em `opacity: 0`, limpando `style` ao terminar/cancelar/bfcache e mantendo `<header>` 100% intocado entre páginas que não são o Quarto.
  3. **`1ceba70`, `51fd920`, `ac872d5` (`test(q5)` — `tools/gauntlet/q5-rodada.mjs`):** devolveu `vinteIdasEVoltas` para **antes** de `semJsESemWebGL` (sem mudar o limite de 100 ms) e adicionou o gate `8b` (`headerPassagemSemSalto`) com amostragem quadro a quadro (`opacity > 0,02`, salto `0 px` em `1440×900` e `844×390`) e prova negativa contra a versão anterior.
  4. **`cc5cf6f` (`fix(rotas)` — `src/scripts/rotas/roteador.ts`):** regressão nova da junção Q23+Q5 detectada no Gate 1 da `q23`: `agendarAquecimentoTipografia()` disparava `void box.offsetHeight` assim que `[data-splash-overlay]` sumia (`~3,1 s`), no meio da janela `2,5–4,4 s` da chegada do Quarto (causando `91,5 ms` desk 4× e `99,8 ms` mob 4× em 5/5 voltas). Adiado para `dataset.headerLogoPronta === '1'` + `250 ms`, derrubando a chegada 4× para `16,8 ms` desk e `33,3 ms` mob (`0/5 > 50 ms`).

---

## 2. O que o Item 2 mostrou (Playwright `channel: 'chrome'`, `--use-angle=d3d11`, `waitUntil: 'load'`)

Verificado em `1440×900` (dpr 1), `390×844` (dpr 3) e `844×390` (dpr 3, paisagem com recuo de `+26 px`):
- **Header transparente só no Quarto (`rgba(0,0,0,0)`, borda transparente, `pointer-events: none` no header e `auto` no link, `padding-left: 50 px` em `844×390` e `24 px` nos demais):** PASS no Quarto inicial, na volta de Exposição, na volta de 404, no cancelamento da ida, no `bfcache` (`persisted=true`) e após link direto + pré-carga ociosa + volta.
- **Header normal na Exposição e no 404 (`rgb(250,250,248)`, borda `1px solid rgb(235,234,230)`, `pointer-events: auto`, `padding-left: 24 px` inclusive em `844×390`):** PASS na ida, entre obras (`0,0000%` intocado em 69–85 amostras/viewport), no 404, no cancelamento da volta, no `bfcache` (`persisted=true`), no link direto antes/depois do preload ocioso e ao navegar durante `quarto-entrada-header`.
- **Primeiro quadro da volta e salto da logo com `opacity > 0,02`:** `0 px` em `1440×900`, `390×844` e `844×390` (normal, link direto e movimento reduzido `139–164 ms`), `0` faixas visíveis na volta, `visibility: visible`, `display !== none`, `aria-hidden: null`, `header.getAttribute('style') === null` no repouso/cancelamento/bfcache. **Prova negativa (antes de `b3edaab`):** reprovou com salto de `7,5 px` em `1440×900` e `26 px` (ida) / `160 px` (volta rolada) em `844×390`.
- **Foco e `aria-live`:** na Exposição e no 404, foco cai em `main h1` e `#wr-anuncio` (`aria-live="polite"`, `aria-atomic="true"`) anuncia `Página aberta: ...` / `Página não encontrada: ...`; na volta ao Quarto, foco retorna ao link da Obra de origem (`[data-obra-link]`) e `#wr-anuncio` anuncia `Página aberta: WhiteRoom Software House`.

---

## 3. Diagnóstico do pico frio no `q5-rodada.mjs` (Item 3)

Com `20x` devolvido para **antes** de `semJsESemWebGL` (`1ceba70`), o pico reapareceu exatamente em `ida-1` (`/obras/pde/`, `"PDE Solver Studio — WhiteRoom"`, `> 26` caracteres): `116,5 ms` no trace CDP e `133,1 ms` na rodada `q5` (enquanto `ida-5-pde` no mesmo Chrome caiu para `8,4 ms` e `20x mobile` passou com `16,7 ms`).

- **Trace CDP (`devtools.timeline,blink,cc,gpu,toplevel,v8`, CPU 4×, 1º Chrome frio):**
  - **Culpado (100% raster do navegador, não da página):** `GPU Process / CrGpuMain` → `BrowserRasterWorker` → `RasterDecoderImpl::DoEndRasterCHROMIUM::Flush` (`129,4 ms`) + `GPU Process / ThreadPoolForegroundWorker` → `DawnPlatformImpl::RunWorkerTask` (`124,9 ms`) — compilação única por processo Chrome do shader D3D11 Skia Graphite/Dawn de truncamento de título da barra de abas.
  - **Página (`Renderer / CrRendererMain`):** pior evento em todas as 12 trocas sob CPU 4× foi **`27,1 ms`** (`ProxyMain::BeginMainFrame`).
- **Proposta (sem mudar o visual nem o limite de 100 ms):** manter `20x` antes de `semJsESemWebGL` e o teto de `100 ms`; registrar no gate `q5` (em próxima rodada de gate) um 2º contexto limpo separado para validar o renderer da página sem o shader único do processo Chrome, ou coletar simultaneamente `longtask`/CDP `CrRendererMain` distinguindo atraso do `GPU Process / BrowserRasterWorker` do custo real da página.

---

## 4. Tabela de gates (rodados um de cada vez)

| Gate / Etapa | Resultado | Reprovações | Já reprovava antes ou novo? | Observação / evidência |
|---|---|---|---|---|
| `npm run check` | **PASS** | — | — | `0` erros, `0` avisos, `6` hints (`117` arquivos) |
| `npm run build` | **PASS** | — | — | `7` páginas estáticas geradas em `1,92–2,66 s` |
| **`q5`** (`4431`) | **FAIL** (`9/11` PASS) | `checkBuildBytes` (`totalHome3dGz +13.310 B > 8.192 B`); `vinteIdasEVoltas` (`ida-1` frio `133,1 ms` / contenção `ida-8` `357,7 ms` / `volta-12` `174,8 ms`; med `8,3 ms`, p95 `8,4 ms`; na 1ª rodada `mobile` passou em `16,7 ms`) | `totalHome3dGz`: **já na `00f4d15`** (peso extra de `modo-quarto`+`vitrines` da Q24; não na `8ae0c78`). Pico frio `ida-1`: **já na `8ae0c78`** sem pré-aquecimento (`91,6–124,8 ms`, crítica Q5 R2 §2). Contenção pontual em `ida-8`/`volta-12` de máquina compartilhada | Passaram **9/11**: `cancelamentosEBordas`, `splashEModoSemApi`, `linkDireto3GLento` (`volta1x 8,5–16,6 ms`), `canvasDepoisDaVolta` (`0%` × 4), `seguranca404`, `semJsESemWebGL`, **`headerPassagemSemSalto` (`0 px` em `1440×900` e `844×390`, antes reprovou `7,5 px` e `26/160 px`)**, `sabotagens` (`4/4`), `consoleLimpo` (`0` erros), `artefatosAte5Mb` (`0,34 MB`) |
| **`q23`** (`4431`) | **FAIL** (parcial + reteste Gate 1 PASS) | Na rodada completa (antes de `cc5cf6f`): Gate 1 `4×` (`91,5 / 99,8 ms`, 5/5 > 50 ms) e timeout global de 900 s logo após imprimir Gate 6 PASS; `checkBuildConsole` X4000 | Gate 1 `4×` era **regressão nova** da junção Q5 (`agendarAquecimentoTipografia`) — **corrigida em `cc5cf6f`** e revalidada em `verificar-q23-gate1.mjs`: desk 4× `16,8 ms` máx (`0/5 > 50 ms`), mob 4× `33,3 ms` máx (`0/5 > 50 ms`). `X4000` **já reprovava na `00f4d15`** (Q24) | Passaram integralmente na rodada completa: Gate 1 `1×` (`41,5 / 16,8 ms`), Gate 2 (`0/0` GL, `83/83`, `t=0 0%/0%`), Gate 3 (`2,14 sRGB` vs `45,14`), Gate 4 (`passaporte PASS`), Gate 5 (`14/14`, `0/0`, `mem10`, `a11y`, `futuras`), **Gate 6 Header transparente (`4tamanhos`, `descida`, `paisagemExtras`, `claroes`, `splash260`, `html/outras`, `ponteiro/foco`, `sabotagem` = todos `true`)** |
| **`q3`** (`4431`) | **FAIL** (`10/12` PASS) | `checkBuildConsole` (2 avisos WebGL `X4000`); `telemetriaSobDemanda` (`modoQuarto.gz 43.630 → 46.783 B`, `+3.153 B`, telemetria separada `8.669 B gz`) | Ambos **já reprovavam na `00f4d15`** (Q24; não na `8ae0c78`) | Passaram `10/12`: visibilidade (`TF 221,6 px`, `ocl 4,5%`, `WR 63,8%`), luminância (`spread 7,8%`), `semManchasFora` (`0%`), `custoChamadasEMs` (`41 dc / 9478 tris / 0,51 ms`), `entradaT0` (`0%/0%`), `0` compilações, `parado/mem20x`, `sabotagens 5/5`, `nomesEmHtml`, `artefatos 4,78 MB` |
| **`t6`** (`4403`) | **FAIL** | `console` (`X4000`); `rotação t=1,0 s`; `desempenhoCelular 4×` (`pronto=2084,8 ms > 800 ms`, `p95=36,2 ms > 33 ms`) | `console`: **já na `00f4d15`** (Q24). `rotação t=1,0 s` e `CPU 4× pronto/p95`: **já na `00f4d15` e na `8ae0c78`** (regra pré-Q2/T6b + contenção da máquina) | Passaram: `check`, `build`, `gerar-logo-svg 9/9`, `enquadramento 8/8`, `diff desktop vs T5 0%/0%`, `altura dinâmica`, `toque` (`0` fantasma), `reduzido/fallback`, `regressão T5 10/10`, `barra/3G/bfcache/lento/10s/pular` |

---

## 5. Bytes contra os tetos (build final `cc5cf6f`)

| Métrica | Medido (gzip lv 9) | Base / Teto | Folga / Delta | Status |
|---|---:|---:|---:|---|
| Home crítico (`index.html` + `Base.js` + `Base.css` + `Splash.js` + `preload-helper`) | `49.798 B` | Base `41.794 B`, teto `+8.192 B` (`49.986 B`) | `+8.004 B` (**folga `188 B`**) | **PASS** |
| Home total 3D (crítico + `animacao` + `pecas` + `modo-quarto` + `vitrines`) | `270.643 B` | Base `257.333 B`, teto `+8.192 B` (`265.525 B`) | `+13.310 B` (`-5.118 B`, peso extra Q24 em `modo-quarto`+`vitrines`) | **FAIL (Q24)** |
| `modo-quarto` + `vitrines` (`q3` `telemetriaSobDemanda`) | `46.783 B` | Base Q3 R1 `43.630 B` | `+3.153 B` (telemetria separada `8.669 B gz`) | **FAIL (Q24)** |
| Obra crítica (`/obras/tracefarm/`) | `15.326 B` | Sem Three.js | `0 B` de Three (`obraSemThree: true`) | **PASS** |
| Página `/404.html` crítica | `15.067 B` | Sem Three.js | `0 B` de Three | **PASS** |
| Capturas em `docs/gauntlet/integra/` | `1,11 MB` (`1.165.691 B`) | `<= 2,00 MB` | Folga `0,89 MB` | **PASS** |

---

## 6. Capturas em `docs/gauntlet/integra/` (`1,11 MB <= 2 MB`)

- `volta-quarto-1440x900.png`, `volta-quarto-390x844.png`, `volta-quarto-844x390.png`: Quarto após volta de Exposição (header transparente, recuo `+26 px` em `844×390`, 0 faixa).
- `exposicao-1440x900.png`, `exposicao-390x844.png`, `exposicao-844x390.png`: Exposição com header normal (`bg-papel` + borda `parede`, `padding-left: 24 px`).
- `404-1440x900.png`: 404 com header normal e caminho escapado em `textContent`.
- `folha-ida.png`, `folha-volta.png`, `folha-cancelamento.png`: folhas de 6 quadros da `passagemNeutra` já com esmaecimento sincronizado do `<header>`.

---

## 7. 3 maiores riscos

1. **Folga estreita no bundle crítico da home (`+8.004 / 8.192 B`, só `188 B` de folga) e excesso de `5,1 KB` no total 3D vindo da Q24:** qualquer adição futura em `Base.astro`/`rotas/` (como Q6/Q8) ultrapassará o teto crítico se não houver enxugamento prévio; e o total 3D + avisos `X4000` continuam dependendo do fechamento da correção da Q24 antes do merge na `main`.
2. **Pico único do raster do Chrome frio em `ida-1` (`116–133 ms`, `BrowserRasterWorker` / `DawnPlatformImpl`) + contenção de máquina compartilhada em testes CPU 4×:** com `20x` antes de `semJsESemWebGL` e o limite de `100 ms` mantido, o gate `q5` segue reprovando em `ida-1` no 1º Chrome frio por causa do shader do tab-strip (embora a página em `CrRendererMain` fique em `<= 27,1 ms`), e `q23`/`t6` ainda precisam de reexecução em máquina ociosa (além do teste real em iPhone 13 e Redmi Note 9S).
3. **Integração pendente com a Q4 (parte 2) e bordas menores documentadas na crítica Q5 R2:** `wr:quarto-remontado` / `retomar(listaObras)` ainda não está ligado à navegação da Q4; e permanecem para depois da parte 1 as bordas menores anotadas na crítica Q5 R2 (`document.fonts?.ready` no aquecimento tipográfico quando entrarem web fonts na fase 4, `/?vazio` → `/` via SPA e restauração de rolagem pós-fade).
