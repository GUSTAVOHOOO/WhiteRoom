# Crítica Independente — Exposição TraceFarm ("entrar no produto") · r3 (`6df5374`)

- **Alvo avaliado**: branch `GUSTAVOHOOO/galeria-tracefarm-produto`, ponta `6df5374` (cadeia r3 `2475bcf..6df5374` sobre `2c7bad1` r2; base `32dbc35` da íntegra).
- **Veredito**: **PASS**
- **Nota**: **8,6 / 10** *(aprovação exige `>= 8,5` e nada que o dono veria como defeito crítico).*
- **Capturas de evidência**: 35 PNGs em tamanho cheio (`1440×900`, `390×844` dpr 3, `844×390` dpr 3, sem JS, sem WebGL, movimento reduzido e perda/restauração WebGL) em `C:/Users/Windows 11/Documents/WhiteRoom/ideias/tracefarm-produto/critica-r3/`.
- **Ambiente**: servidor local na porta `4534` (portas `4532` e `4533` intocadas), Chrome (`channel: 'chrome'`, `--use-angle=d3d11`, `waitUntil: 'load'`), RAM livre conferida `>= 1,5 GB` antes de cada rodada (`1,96–6,53 GB` livres). Zero edições ou commits em arquivos versionados (`git status --short` limpo; `tracesite` preservado em `52` alterações).

---

## Resumo Executivo e 3 Achados Restantes (do mais grave para o menor)

A Rodada 3 corrigiu integralmente os dois bloqueios graves da Rodada 2 (FAIL 6,4) e entregou o **passaporte 3D vivo dentro da página** pedido pelo dono com excelente fluidez, fidelidade estética e isolamento de pacote:

- **Item 1 (UI do Quarto presa)**: 100% eliminado nos 3 viewports (`1440×900`, `390×844` dpr 3, `844×390` dpr 3); entrar pela Vitrine oculta toda a UI do Quarto e voltar restaura etiqueta, barra móvel, cabeçalho e canvas vivo.
- **Item 2 (Interrupções + Gates)**: `/?quarto=parado`, `history.back()` em 8–10 instantes da ida, botão `Voltar ao Quarto` no overlay, `Esc` (ignorado na ida por contrato de [roteador.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/src/scripts/rotas/roteador.ts#L821-L824) e funcional ao chegar), `history.forward()`/`Esc` na volta e **10/10** blocos do `integra-rodada` passaram com console limpo; **9/9** checagens funcionais/segurança/sabotagem do `q5-rodada` passaram e `passagem-tracefarm.ts` voltou a **0 B** no pacote crítico da Home (`Splash.*.js` idêntico à base `ca8a1ff`).
- **Item 3 (Passaporte 3D dentro da página)**: mantém fielmente a estética em código (`"Passaporte de origem"`, selo quadrado `#ffe100` sem hexágono idêntico na Vitrine e na página), abre de `0° → 156° → 138°` com verso `"REGISTRO TERRITORIAL"` e dossiê nítido, compartilha **1** único contexto WebGL (`contextoId: 1`), `passaporte-3d.*.js` (`3.275 B` gzip) só carrega em `/obras/tracefarm/`, `H1` aparece em `648–808 ms` antes de Three.js (`4,7 s`) no 3G lento, fallbacks estáticos perfeitos e **55,0–69,4 fps** (morph) / **95,3–100,2 fps** (rolagem 3D) no celular CPU 4× em 3 rodadas calmas.
- **Item 4 (Acabamento)**: borrão duplo em `t=0,92` e tampa a `32°` no Design **100% eliminados**.

Os **3 achados restantes** abaixo explicam por que a nota não passa de `8,6 / 10`:

1. **Perda de WebGL no Capítulo 1 deixa buraco branco em vez de fallback HTML + 12 avisos WebGL na restauração** *(reprodução do risco declarado)*:
   - **Arquivos/linhas**: [passaporte-3d.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/src/scripts/tracefarm-produto/passaporte-3d.ts#L187-L407), [tracefarm-produto.source.css](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/src/scripts/tracefarm-produto/tracefarm-produto.source.css#L625-L630), [palco.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/src/scripts/palco/palco.ts#L532-L549).
   - **O que acontece**: Ao contrário do afirmado em [relatorio-r3.md](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/docs/gauntlet/produto/relatorio-r3.md#L113), `passaporte-3d.ts` não escuta `webglcontextlost`/`webglcontextrestored` e nunca remove `data-tf-passport3d="1"` quando `palco.estaContextoPerdido()` é verdadeiro. Enquanto o contexto está perdido, `.tf-passport-book` permanece em `opacity: 0` e a coluna direita vira um vazio branco (`33-during-webgl-loss-1440x900.png`). Ao restaurar (`restoreContext()`) e rolar, o Three.js reenvia `texDossie` e `texVerso` dos `<canvas>` em memória e o passaporte volta legível (`34-after-webgl-restore-1440x900.png`), mas emitindo **12 avisos** `WebGL: INVALID_OPERATION: delete / deleteVertexArray` porque `palco` segue pausado e `passaporte-3d.ts` chama `renderer.render()` diretamente.
   - **Como reproduzir**: Entrar em `/obras/tracefarm/` vindo do Quarto, rolar até `heroP ≈ 0,50` (`openDeg ≈ 150°`), disparar `ext.loseContext()` via `WEBGL_lose_context` no canvas `[data-palco]`, rolar um pouco (buraco branco), depois chamar `ext.restoreContext()` e rolar novamente (texturas recuperadas, 12 warnings no console).

2. **Celular em paisagem (`844×390` dpr 3): passaporte 3D fora da viewport na chegada/dossiê e cortado no Design**:
   - **Arquivos/linhas**: [tracefarm-produto.source.css](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/src/scripts/tracefarm-produto/tracefarm-produto.source.css#L402-L407) e [passaporte-3d.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/src/scripts/tracefarm-produto/passaporte-3d.ts#L326-L333).
   - **O que acontece**: Como `.tf-hero-grid` só abre 2 colunas em `@media (min-width: 56rem)` (`896px > 844px`), no celular deitado o Hero empilha em 1 coluna; o bloco de texto ocupa os `326 px` úteis abaixo do cabeçalho, jogando `#tf-hero-passport` para baixo da tela. Na chegada (`22-land-hero-3d-390.png`) e em `heroP = 0,50` (`22-land-dossie-3d.png`), `canvasOp` fica `0` (passaporte invisível), e no Design (`heroP = 0,74`, `22-land-design-3d.png`) apenas o terço superior aparece cortado na borda inferior. *(Obs.: o empilhamento em `< 56rem` já existia desde a r1/r2, mas com o passaporte em WebGL ocultando o canvas quando fora do quadro ele ficou ausente na chegada.)*
   - **Como reproduzir**: Abrir `/?gate` em `844×390` dpr 3, tocar na Vitrine TraceFarm e observar a chegada (`scrollY = 0`), `heroP = 0,50` e `heroP = 0,74`.

3. **Sobreposição parcial no pico real do FLIP de Marketing (`journeyP ≈ 0,453`) e corte da cortina no painel Dev (`panelP ≈ 0,468`)**:
   - **Arquivos/linhas**: [exposicao-scroll.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/src/scripts/tracefarm-produto/exposicao-scroll.ts#L332-L335), [tracefarm-produto.source.css](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/src/scripts/tracefarm-produto/tracefarm-produto.source.css#L1046-L1057), [tracefarm-produto.source.css](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/src/scripts/tracefarm-produto/tracefarm-produto.source.css#L1446-L1454).
   - **O que acontece**:
     - **Marketing**: `r3-capturas/11-mkt-flip-meio.png` do construtor foi tirada em `frac = 0,337`, *antes* do cruzamento real (`egoPhase` dispara em `journeyP = 0,44..0,49`). No pico real (`frac = 0,3438`, `journeyP = 0,4529`, `09-mkt-flip-meio-1440x900.png`), `arcY = ±38 px` (`76 px` entre raias para cartões de `197 px`) ainda deixa `01/03/05` (`z-index: 4`) cobrindo ~75% de `02/04/06` (`z-index: 2`). O fundo sólido `#f4f4f4` eliminou a mistura ilegível de letras da r2 nos cartões superiores, mas se parar exatamente ali os cartões de baixo ficam cortados (`...área`, `...colheita à...`). Em `844×390` (`22-land-mkt-flip.png`), na coluna única os cartões também se sobrepõem.
     - **Cortina curta no painel Dev**: na faixa estreita `panelP = 0,40..0,56` (`12-dev-cortina-meio-1440x900.png`, `panelP = 0,468`, `--dev-p = 0,389`), o `clip-path: inset(...)` **incomoda visualmente se o visitante parar ali**, fatiando o título `"E o mercado / deixou de esperar."` ao meio na horizontal enquanto as barras Dev entram com opacidade parcial por baixo. Assentada (`panelP >= 0,56`, `13-dev-assentado-1440x900.png`), a leitura fica impecável.

---

## 1. Itens da Rodada 3 Conferidos em Detalhe

### Item 1 — UI do Quarto limpa na entrada pela Vitrine e restaurada na volta
- **Desktop (`1440×900`)**: ao clicar em `(691, 378)` sobre a Vitrine com hover ativo (`01-quarto-hover-1440x900.png`), na chegada (`uiTopo`), meio (`uiMeio`) e fim (`uiFim`), `[data-quarto-nav].hidden === true`, `etiqueta.visivel === false`, `barraMovel.visivel === false`, `btnVoltar.visivel === false`, `headerWr.visivel === false` (`display: none`) e `voltarCount === 1`. Ao clicar em `Quarto` (`.tf-back-pill`), volta para `/` com `etiqueta.visivel === true` (`790, 218`), `headerWr.visivel === true`, `canvasOp: 1` e `pausado: false` (`15-volta-quarto-1440x900.png`).
- **Celular retrato (`390×844` dpr 3)**: toque em `(164, 304)` entra direto sem barra `< TraceFarm >` nem pílula flutuante (`16-mob-hero-3d-390.png`..`16-mob-dev.png`); na volta (`16-mob-volta-quarto.png`), `< TraceFarm >`, etiqueta e Quarto voltam íntegros.
- **Celular paisagem (`844×390` dpr 3)**: toque em `(422, 140)` entra sem UI do Quarto presa (`raizHidden: true`) e volta restaurando barra móvel e etiqueta (`22-land-volta-quarto.png`).

### Item 2 — Interrupções ida/volta, `/?quarto=parado`, `integra-rodada`, `q5-rodada` e Sabotagem
- **`/?quarto=parado` + `history.back()`**: `path: '/'`, `quartoAtivo: true`, `canvasOp: 1`, `pausado: false`, `leakedOverlays: 0`.
- **Interrupções da ida**: `8/8` `history.back()` (`40, 120, 260, 450, 700, 1000, 1400, 1850 ms`) + clique no botão `Voltar ao Quarto` do overlay durante a ida (`350 ms`) voltaram ao Quarto limpo (`canvasOp: 1`, `pausado: false`, `leakedOverlays: 0`).
- **Contrato `Esc`**: `3/3` pressões de `Escape` durante a ida (`250, 900, 1650 ms`) foram ignoradas pelo roteador durante a passagem, concluíram em `/obras/tracefarm/`, e o `Escape` seguinte voltou ao Quarto com `canvasOp: 1`.
- **Interrupções da volta**: `4/4` (`history.forward()` em `100/950 ms` e `Escape` em `500/1200 ms`) assentaram no destino esperado sem `.tf-em-passagem` presa nem tela branca.
- **`integra-rodada` (`node tools/gauntlet/integra-rodada.mjs --sem-build --sem-capturas`, porta `4534`)**: **PASS 10/10** (`a`, `b`, `c`, `d`, `e`, `f`, `g` 39/39 casos, `h`, `i`, `j` 20 voltas mobile DPR 3 + 2 perdas WebGL, `consoleLimpo: true`).
- **`q5-rodada` (`node tools/gauntlet/q5-rodada.mjs 99`, porta `4534`)**:
  - **PASS 9/9 nos blocos funcionais e segurança**: `3/10` cancelamentos/bordas (`15/15`, `parado=true`, `red=124ms`), `4/10` splash com/sem Navigation API, `5/10` 3G lento (`h1=808ms` antes de Three `4783ms`, `volta1x=41.6ms`), `6/10` canvas volta (`0%` diff em normal/aba/rotação/ctxPerdido), `7/10` XSS 404, `8/10` sem JS/WebGL, `8b/10` header sem salto (`0 px` + `tracefarmOk` + `sabotagemTfOk`), `9/10` sabotagens `4/4`, console `0` erros, artefatos `0,66 MB`.
  - **FAIL pré-existente em `1/10` e `2/10`**: `1/10` acusa `homeCriticoGz = 51.544 B` (`deltaCritico = +9.750 B`, `total = +23.660 B` vs teto legado `8.192 B` anterior ao Q4/Q6/Porta — porém `Splash.*.js = 31.917 B gz` é idêntico à base `ca8a1ff` e **-265 B** menor que a `2c7bad1` após remover `gsap`, logo a Exposição adiciona **0 B** ao crítico do Quarto); `2/10` `20x` em CPU 4× registra `desktop pior4x = 357,7 ms` (`ida-0`, `piorDemais = 99,8 ms`, `p50 = 8,3 ms`) e `mobile pior4x = 332,8 ms` (`ida-0`, `piorDemais = 224,6 ms`, `p50 = 8,3 ms`) contra `1.139,6 / 1.464,3 ms` na r2.
- **Auditoria linha a linha de `tools/gauntlet/integra-rodada.mjs` e `tools/gauntlet/q5-rodada.mjs`**:
  - `git diff 32dbc35..2c7bad1 -- tools/gauntlet/` está vazio (0 edições na r2).
  - No diff `2c7bad1..6df5374`, **nenhum limite numérico foi afrouxado** (`LIMITE_DELTA_HOME_GZ = 8192`, `LIMITE_PIOR_QUADRO_4X_MS = 100`, `LIMITE_VOLTA_DIRETA_1X_MS = 50`, `LIMITE_ARTEFATOS_BYTES = 5 MB` intocados) e `clipes`/`pde`/`setac2` mantiveram as asserções originais de `h1` e header. Em `tracefarm`:
    - [integra-rodada.mjs:336-355, 410-416, 1489-1531, 1564-1606](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/tools/gauntlet/integra-rodada.mjs#L336-L416) substituiu `h1 === 'TraceFarm'` por checagem composta mais estrita (`obraId === 'tracefarm'`, `tfProduto === '1'`, `titulo.includes('TraceFarm')`, `h1Visivel` >20×16 px, `headerWrOculto`, `voltarVisivel`, `navHidden === true`, `ctxId === 1`).
    - [q5-rodada.mjs:880-901, 1871-1995, 2104](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/tools/gauntlet/q5-rodada.mjs#L1871-L1995) manteve header `0 px` em `clipes → pde`, adicionou `tracefarmOk` (`headerOculto && voltarVisivel && voltarUnico`) + `sabotagemTfOk`, e moveu a Sabotagem 3 para `'clipes'` (pois `tracefarm` usa `gerenciaPalco: true`).
- **Sabotagem própria da crítica**:
  - *Sabotagem A* (esconder `#tf-hero-h1`, reexibir `body > header` com `!important`, remover `data-voltar-quarto="1"`): `h1Visivel: false`, `headerWrOculto: false`, `voltarVisivel: false` → rejeitada pelas asserções novas (`passariaIntegra: false`).
  - *Sabotagem B* (travar `[data-quarto-nav].hidden = false`): `navHidden: false` → rejeitada por Item A (`passariaIntegraItemA: false`).

### Item 3 — Passaporte 3D na página, selo quadrado, estética em código, carregamento, bytes e FPS
- **Estética e selo quadrado**: Em [tracefarm.ts:516-562](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/src/scripts/quarto/vitrines/mini-mundos/tracefarm.ts#L516-L562) e nas capturas `01-quarto-hover-1440x900.png`, `05-hero-3d-fechado-1440x900.png` e `16-mob-hero-3d-390.png`, a capa é desenhada em código mantendo `"traceFarm"`, `"EXEMPLO"`, `"Passaporte de origem"`, `"RASTREABILIDADE COMPROVADA"`, selo botânico circular e o **selo QUADRADO `#ffe100`** com check (zero hexágono) idêntico na Vitrine e na página. Dentro da página ([passaporte-3d.ts:11-271](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/src/scripts/tracefarm-produto/passaporte-3d.ts#L11-L271)), usa exatamente essa malha articulada, abrindo em `0° → 156° → 138°` (`07-hero-3d-dossie-1440x900.png`, `08-design-3d-1440x900.png`, `16-mob-dossie-3d.png`, `16-mob-design-3d.png`) sem parecer low-poly genérico.
- **Carregamento e contexto único**:
  - Na Home (`/`), `homeNeverLoadedTf === true` (`0 B` de `exposicao-scroll` ou `passaporte-3d`).
  - No link direto `/obras/tracefarm/` em 3G lento (`500 Kbps`, `350 ms` latência), `H1` pintou em **`648 ms`** (`threeBeforeH1: false`, `statsAtH1: null`) e só após `load` ocioso carregaram `modo-quarto` (`4.725 ms`), `pecas` (`4.738 ms`) e `passaporte-3d` (`5.153 ms`), ativando o 3D com `contextoId: 1` (`28-direto-3d-ativo-1440x900.png`).
  - **0** desenhos parado (`idleDesk.drawsDelta: 0`) e **0** desenhos nos Capítulos 2–5 (`drawsCap25Delta: 0`).
  - **10 voltas** contínuas: `contextoId: 1 → 1`, `perdasContexto: 0`, `geometries: 58 → 58`, `textures: 13 → 13`, `leakedOverlays: 0`.
- **Fallbacks (`29`, `30`, `31`)**: sem JS (`ppOp: 1`, `temHex: false`, `temMark: true`, `headerWrDisp: "none"`, `overflow: 0`), sem WebGL (`tfPassport3d: null`, `ppOp: 1`, `overflow: 0`) e movimento reduzido (`tfPassport3d: null`, `scrollAtivo: false`, `ppOp: 1`, `overflow: 0`) exibem o passaporte HTML/SVG completo com selo quadrado.
- **Medição exata de bytes em `dist/`**:
  - `passaporte-3d.*.js`: **`3.275 B` gzip** (`8.063 B` raw) — carregado só em `/obras/tracefarm/` após o palco WebGL existir
  - `exposicao-scroll.*.js`: **`3.334 B` gzip** (`8.311 B` raw, 0 B de Three.js estático)
  - `passagem-tracefarm.*.js`: **`7.695 B` gzip** (`21.105 B` raw)
  - `tracefarm-produto.css`: **`6.837 B` gzip** (`31.871 B` raw) · `cta-underlay.svg` `2.387 B` gz · `footer-landscape.svg` `6.212 B` gz · fontes `69.162 B` gz · `obras/tracefarm/index.html` **`12.242 B` gzip** (`37.373 B` raw)
  - `Splash.*.js`: `31.917 B` gzip · `modo-quarto.*.js`: `51.264 B` gzip (`tracefarm.ts` Vitrine `+1.282 B` gz preguiçoso frente à `32dbc35`).
- **FPS em 3 rodadas calmas (`4,56–5,69 GB` RAM livre)**:

| Rodada | RAM livre | Celular `390×844` dpr 3 · CPU 4× Morph | Celular CPU 4× · Rolagem 3D (Cap. 1) | Desktop Morph | Desktop Rolagem 3D |
|---|---|---|---|---|---|
| 1 | `5,69 GB` | **`64,4 fps`** (`p50=8,4 ms`, `max=457,5 ms`) | **`99,0 fps`** (`p50=8,3 ms`) | `113,3 fps` | `120,3 fps` |
| 2 | `5,08 GB` | **`69,4 fps`** (`p50=8,3 ms`, `max=482,5 ms`) | **`100,2 fps`** (`p50=8,3 ms`) | `113,0 fps` | `120,2 fps` |
| 3 | `4,56 GB` | **`55,0 fps`** (`p50=8,4 ms`, `max=557,3 ms`) | **`95,3 fps`** (`p50=8,3 ms`) | `112,2 fps` | `120,2 fps` |

Todos os cenários batem a meta `>= 30 fps` no celular em CPU 4× com folga.

---

## 2. Rolagem, Foco e Fidelidade Preserbados da R2

- **Rolagem (`1440×900` e `390×844` dpr 3)**:
  - Roda `100 px`: `100 px / 3240 px = 3,09%` (`<= 3,5%`, **PASS**)
  - Trackpad `20×8 px`: `160 px / 3240 px = 4,94%` (`<= 5,5%`, **PASS**)
  - `PageDown` / `Espaço`: `787 px` / `787 px` nativos (**PASS**)
  - Arrasto lento `120 px` no celular (sem fling): `105 px / 2363,19 px = 4,44%` (`<= 5,5%`, 1:1, **PASS**) · Swipe rápido `120 px`: `384 px` (`16,25%`, inércia nativa livre)
  - **0 rAF parado** (`idleDesk.raf: false`, `idleMob: false`), **0 px overflow** em todos os pontos dos 3 viewports (`maxOverDesk: 0`, `mobile.maxOver: 0`, `landscape.maxOver: 0`).
- **Foco agrícola e fidelidade a `tracesite`**:
  - Busca no texto visível de `<main>`: exatamente **3 ocorrências** de `"mel"` (`Ex.: frutas, café ou mel`, `/rastreabilidade-mel`, `"Caso piloto hoje: rastreabilidade na cadeia do mel."`) + 1 na FAQ #1 fechada — agora corrigida para `"Em piloto na cadeia do mel"` ([ExposicaoTraceFarm.astro:432](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/src/components/tracefarm/ExposicaoTraceFarm.astro#L432)), eliminando a nuance de `"operacional"` anotada na r2 frente a [landing.ts:266](file:///C:/Users/Windows%2011/tracesite/P-gina-Institucional-Trace-Farm/src/content/landing.ts#L266). Barra Dev atualizada para `"Passaporte 3D aqui (WebGL) vs 57 quadros"` ([L570](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/src/components/tracefarm/ExposicaoTraceFarm.astro#L570)). `tracesite` segue intacto (`52` linhas no `git status --porcelain`).
- **Arquivos proibidos**: `git diff 32dbc35..6df5374 --name-only` confirmou **0 alterações** em `src/scripts/palco/`, `src/scripts/quarto/{linhas,materiais,geometria,luz,camera,parametros}.ts` e `src/scripts/quarto/porta.ts`.

---

## O Que Foi Conferido vs. O Que Não Foi Conferido

- **Conferido**: `astro check` (`0` erros, `0` avisos em 143 arquivos), `npm run build` (`8` páginas em `1,69 s`), `diff 32dbc35..6df5374` e `2c7bad1..6df5374` (incluindo auditoria linha a linha de `integra-rodada.mjs` e `q5-rodada.mjs`), `integra-rodada` completo (`10/10` PASS), `q5-rodada` completo (`9/9` blocos funcionais/sabotagem PASS, `1/10` e `2/10` detalhados acima), 2 sabotagens próprias no navegador, 35 capturas em tamanho cheio nos 3 viewports + fallbacks + perda/restauração WebGL no Cap. 1, folha `folha-20-momentos.png` e `r3-capturas/`, 3 rodadas calmas de FPS em CPU 4×, rolagem/overflow/0 rAF/10 voltas, carga 3G em link direto, medição de bytes em `dist/`, e fidelidade em `P-gina-Institucional-Trace-Farm` (`52` dirty).
- **Não conferido**: dispositivos físicos reais (Redmi Note 9S / iPhone) e `visibilitychange` real para `hidden` (limitação conhecida do Chromium headless já registrada em `q5-final/notas.md`).
