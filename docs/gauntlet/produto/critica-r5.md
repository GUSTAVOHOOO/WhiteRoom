# Crítica Independente — Exposição TraceFarm ("entrar no produto") · r5 (`ba0cebf`)

- **Alvo avaliado**: branch `GUSTAVOHOOO/galeria-tracefarm-produto`, ponta `ba0cebf` (cadeia r5 `0a1e696..ba0cebf` sobre `f5a74ed`, que levou FAIL `8,2` em [rodada-4/critica.md](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/docs/gauntlet/produto/rodada-4/critica.md)).
- **Veredito**: **PASS**
- **Nota**: **8,8 / 10** *(aprovação exige `>= 8,5` e nada que o dono veria como defeito).*
- **Capturas de evidência**: 150 PNGs em tamanho cheio (folha de 20 momentos, gate r4/r5 e probe independente nos 6 viewports pequenos `dpr 3` + `1440×900`, com WebGL perdido/restaurado, sem JS e movimento reduzido) em `C:/Users/Windows 11/Documents/WhiteRoom/ideias/tracefarm-produto/critica-r5/`.
- **Ambiente e integridade**: servidor local exclusivo na porta `4534` (portas `4532` e `4533` intocadas), Chrome (`channel: 'chrome'`, `--use-angle=d3d11`, `waitUntil: 'load'`), RAM livre medida `>= 1,5 GB` antes de cada build ou navegador (`1,81–3,95 GB` livres), um navegador por vez. Zero edições ou commits na árvore principal (`git status --short` apenas com este arquivo não rastreado; `folha-20-momentos.png` restaurada após o gate; nenhuma worktree temporária deixada; `tracesite` preservado em `52` alterações).

---

## Resumo Executivo — Os 3 Itens da r4 Resolvidos + 2 Micro-observações de Acabamento

A Rodada 5 corrigiu integralmente os **3 defeitos de CSS em telas pequenas** da r4 nas **6 resoluções móveis** (`320×568`, `568×320`, `360×640`, `390×844`, `740×360` e `844×390`, todas em `dpr 3`), sem regressões no desktop `1440×900` nem no pacote crítico do Quarto:

1. **Item 1 (`.tf-spec-tag` × `.tf-ruler-cap span` em telas pequenas)**: **PASS**
   - Em [tracefarm-produto.source.css:493-505, 647-710, 2541-2568](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/src/scripts/tracefarm-produto/tracefarm-produto.source.css#L647-L710), `.tf-ruler-cap span` recebeu `line-height: 1.1..1.15` explícito e folga vertical em `.tf-stage-wrap` / `.tf-h1-wrap`.
   - Conferido em `320×568`, `568×320`, `360×640`, `390×844`, `740×360`, `844×390` (`dpr 3`) nos momentos `heroP = 0, 0,32, 0,50, 0,74, 0,86`, sem JS e com movimento reduzido: **`0 px²`** de sobreposição entre `.tf-spec-tag` e `.tf-ruler-cap span` e **`0 px²`** entre `.tf-stage` e `.tf-ruler-cap span` (contra `929 px²` em `568×320` na `f5a74ed`). Confirmado visualmente em tamanho cheio (`vp-568x320-hero-074.png`, `r5-320x568-design.png`, `vp-390x844-hero-074.png`).
   - *Observação menor em `1440×900`*: o ajuste base `top: -1.08rem` em [tracefarm-produto.source.css:496](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/src/scripts/tracefarm-produto/tracefarm-produto.source.css#L496) gera `604 px²` (`~2 px`) de toque de box-padding contra `.tf-stage`, mas visualmente em `vp-1440x900-hero-074.png` resta ~`2 px` de respiro entre a linha amarela e o texto `Bitter 500`.

2. **Item 2 (Reserva HTML `.tf-pp-page` e capas sem vazar QR/rodapé)**: **PASS**
   - Em [tracefarm-produto.source.css:787-820, 1936-2101, 2618-2703](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/src/scripts/tracefarm-produto/tracefarm-produto.source.css#L1936-L2101), os overrides do retrato foram movidos para depois das regras base, `.tf-pp-page` recebeu `overflow: hidden` com escala proporcional, `.tf-pp-lot` ganhou `white-space: nowrap; flex-shrink: 0` e `.tf-passport-dims` afastou-se da capa aberta.
   - Conferido nas 6 telas `dpr 3` e `1440×900` em **sem JS**, **movimento reduzido** (passaporte aberto em `148°`) e **WebGL perdido** (`loseContext()` em `heroP = 0,50` e `0,74`): `maxOver <= 0`, `scrollOverH = 0`, `scrollOverW = 0`, `lotUmaLinha = true`, `coverOk = true`, `backOk = true`, `backVisibleLeftOk = true` (aba esquerda visível inteira dentro da tela), `overflowX = 0`, restauração 3D + retorno ao Quarto com **`0` warnings WebGL**. Confirmado em tamanho cheio (`r5-320x568-nojs.png`, `r5-568x320-nojs.png`, `wgl-lost-320x568-074.png`, `wgl-lost-568x320-074.png`, `reducedMotion-320x568-hero.png`).

3. **Item 3 (Caminho, SEO, Painel/Dev e Fechamento sem cortes em telas pequenas)**: **PASS com 2 ressalvas de micro-acabamento**
   - Em [tracefarm-produto.source.css:2104-3023](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/src/scripts/tracefarm-produto/tracefarm-produto.source.css#L2104-L3023), `.tf-split-panel` em 2 colunas foi estendido a toda paisagem compacta (`568×320`, `740×360`, `844×390`), e Caminho (`2×3` / `3×2`), SEO (`2×2` em `<= 43.99rem` e coluna em `>= 44rem`) e Painel cabem inteiros dentro da altura útil (`clippedCount = 0`, `overflowX = 0`, `twoColsPanel = true`, `0 px²` entre cards, `0` `clip-path`, `0` fantasma Dev).
   - **2 micro-observações reais vistas nas capturas em tamanho cheio (não bloqueantes; nenhum texto cortado ou ilegível)**:
     - **(a) `SEO` (`seoP = 0,65`) em `320×568`, `360×640`, `740×360` e `844×390` (`dpr 3`)**: em [tracefarm-produto.source.css:728, 2586](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/src/scripts/tracefarm-produto/tracefarm-produto.source.css#L2586), `.tf-discipline-rail` foi comprimido para `margin-top: 0.08rem` (`~1,3 px`); enquanto `.tf-serp-card` ainda desliza `+3,3 px` em `seoP = 0,65` (`seoSerp = 0,77` em [exposicao-scroll.ts:364](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/src/scripts/tracefarm-produto/exposicao-scroll.ts#L364)), a borda inferior preta e a sombra amarela de `0,15–0,18rem` do card SERP tocam a linha amarela superior de `03 · SEO` (`gapBorderPx = -2 px`, `gapWithShadowPx = -5 px`, visível em `vp-740x360-seo-065.png` e `vp-844x390-seo-065.png`). Todo o texto segue 100% legível.
     - **(b) Marketing FLIP (`journeyP = 0,453`) em `568×320`, `740×360` e `844×390`**: na saída breve antes da troca de slots (`egoPhase <= 0,45`), [exposicao-scroll.ts:330](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/src/scripts/tracefarm-produto/exposicao-scroll.ts#L330) desloca os cartões `-10 px` para cima (`nudgeY = -10 * outP`), enquanto [tracefarm-produto.source.css:2725, 2743](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/src/scripts/tracefarm-produto/tracefarm-produto.source.css#L2725-L2743) reduziu `margin-bottom` de `.tf-journey-head` e zerou `padding-top` de `.tf-chain`. Por isso, apenas em `0,453` o anel amarelo dos números `01/02/03` encosta na base da linha de cortes (`.tf-mkt-cuts`: `91 px²` / `-1 px` em `568×320`, `82 px²` / `0 px` em `844×390`, visível em `vp-568x320-mkt-0453.png` e `vp-844x390-mkt-0453.png`), assentando limpo em `0,55` e `0,75`. *(Nota: os quadros breves de `opacity: 0` nas trocas `egoPhase 0,45..0,55` e `devP 0,44..0,56` já existiam na `f5a74ed` e foram preservados conforme o briefing r5.)*

---

## Auditoria do Diff (`f5a74ed..ba0cebf`), Controle, Sabotagem e Regressões

- **Diff `f5a74ed..ba0cebf`**:
  - **0 alterações** em arquivos proibidos (`src/scripts/palco/`, `src/scripts/quarto/`, `passaporte-3d.ts`, `exposicao-scroll.ts`, `ExposicaoTraceFarm.astro`) nem nos gates anteriores (`integra-rodada.mjs`, `q5-rodada.mjs`, `tracefarm-r3-rodada.mjs`). Apenas `tracefarm-produto.source.css`, `public/assets/tracefarm/tracefarm-produto.css` (`48.672 B`, idêntico em `dist/`), `tools/gauntlet/tracefarm-r4-rodada.mjs` e artefatos de relatório.
  - **Auditoria do gate [tracefarm-r4-rodada.mjs](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/tools/gauntlet/tracefarm-r4-rodada.mjs)**: **nenhum limiar afrouxado**. Ao contrário, apertou `740×360` e `568×320` de `dpr: 2` para `dpr: 3` ([L516-L517](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/tools/gauntlet/tracefarm-r4-rodada.mjs#L516-L517)), estendeu a checagem de rolagem para os 4 atos (`hero`, `journey`, `seo`, `panel`, [L962-L999](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/tools/gauntlet/tracefarm-r4-rodada.mjs#L962-L999)) e adicionou `testarR5Item1/2/3` cobrindo as 6 telas `dpr 3`.
- **Controle na `f5a74ed`** (worktree isolada temporária, porta `4534`, gate da `ba0cebf`):
  - `ok: false` — `r5Item1: FAIL` (`929 px²` em `568×320` `0,74`), `r5Item2: FAIL` (`+39 px` em `568×320` sem JS), `r5Item3: FAIL` (`11` cortes em `568×320` `panel 0,72`), confirmando que a base anterior reprova.
- **`tracefarm-r4-rodada.mjs --modo=completo`** (na `ba0cebf`, porta `4534`):
  - **PASS** em `item1` (`warnings=0`), `item2`, `item3`, `r5Item1`, `r5Item2`, `r5Item3`, `regressaoR3R2` e `consoleLimpo: true`, com todas as 6 sabotagens embutidas reprovando (`881 px²` em `r5Item1`; `+106/+9 px` em `r5Item2`; `panel72Clipped=4, jrn25Clipped=6` em `r5Item3`).
- **Sabotagem própria da crítica** (worktree isolada sobre `ba0cebf`, build próprio, porta `4534`):
  - Injetar regressões reais no CSS compilado (voltar `.tf-ruler-cap span` para `top: -0.92rem` + zerar `margin-bottom` de `.tf-stage-wrap`, remover `overflow: hidden` + inflar `.tf-pp-fields` em retrato curto, e retornar `.tf-split-panel` para `1fr` em paisagem) fez **R5 Item 1 (`239 px²`), R5 Item 2 (`+80 px` em `320×568` sem JS) e R5 Item 3 (`3` cortes em `568×320` `panel 0,72`) reprovarem (`ok: false`)**.
- **`integra-rodada.mjs --sem-build --sem-capturas`** (porta `4534`):
  - **PASS 10/10** (`a`–`j` todos `ok: true`, `20` voltas mobile DPR 3 com `falhas: 0`, `glEstavel: true`, `consoleLimpo: true`).

---

## Medições Independentes e Regressões (`ba0cebf`, porta `4534`)

- **`npm run check` (`astro check`)**: `0` erros, `0` avisos (`144` arquivos).
- **Rolagem por ato (`1440×900` e `390×844` dpr 3)**:
  - `hero`, `journey`, `seo`, `panel`: roda `100 px` = **`3,09%`** (`<= 3,5%`), trackpad `20×8 px` = **`4,94%`** (`<= 5,5%`), `PageDown` = **`787 px`** nativos.
  - Arrasto lento `120 px` sem fling em `390×844` (probe independente): **`4,44%`** (`105 px / 2363 px`); repouso `500 ms`: `rafPending: false`, `drawsDelta: 0`.
- **FPS celular `390×844` dpr 3 CPU 4× em máquina calma**:
  - Gate `tracefarm-r4-rodada` (`3,95 GB` livres): Morph **`76,7 fps`** (`p50 = 8,3 ms`, `max = 382,6 ms`), Rolagem 3D **`95,7 fps`**; Desktop Morph `109,6 fps`, Scroll `120,2 fps`.
  - Probe independente rodada 1 (`3,06 GB`): Morph **`37,5 fps`** (`p50 = 16,6 ms`, `max = 565,7 ms`), Rolagem 3D **`92,5 fps`**.
  - Probe independente rodada 2 (`1,81 GB`): Morph **`41,1 fps`** (`p50 = 16,6 ms`, `max = 607,3 ms`), Rolagem 3D **`72,5 fps`**.
- **Robustez, 3G, pacote e cópia do dono**:
  - `10` voltas contínuas: `contextoId: 1 → 1`, `perdasContexto: 0`, `geometries: 52 → 52`, `textures: 13 → 13`, `leakedOverlays: 0`.
  - Link direto 3G lento: `H1` em **`720 ms`** antes de Three (`4.691 ms`).
  - `Splash.*.js` (`82.830 B` raw): `0` referências à Exposição TraceFarm.
  - Cópia do dono `C:/Users/Windows 11/Documents/WhiteRoom/ideias/tracefarm-produto/r1/site`: **38/38 arquivos com SHA-256 idêntico** ao `dist/` de `ba0cebf`.

---

## O Que Foi Conferido vs. O Que Não Foi Conferido

- **Conferido**: `npm run check`, `npm run build` (via gate), paridade SHA-256 `dist/` vs `r1/site` (`38/38`), `git diff f5a74ed..ba0cebf`, controle na `f5a74ed`, sabotagem própria em worktree isolada, `tracefarm-r4-rodada.mjs --modo=completo`, `integra-rodada.mjs` (`10/10`), probe independente nos **6 viewports pequenos `dpr 3` + `1440×900`** (todos os atos, sem JS, movimento reduzido e `loseContext`/`restoreContext`), rolagem nos 4 atos + arrasto mobile + `0` rAF parado, 3 medições de FPS celular CPU 4×, `Splash.*.js`, folha de 20 momentos + inspeção visual em tamanho cheio de todas as capturas em `critica-r5/`, e `tracesite` (`52` alterações).
- **Não conferido**: reexecução direta de `tools/gauntlet/q5-rodada.mjs` (não houve alteração em TS/Astro/bundle desde `f5a74ed`), dispositivos móveis físicos reais e `visibilitychange` real para `hidden` (limitação conhecida do Chromium headless).
