# Crítica — Integração Fase 3, Parte 3 (`Q6` sobre Home Unificada + `Q4` + `Q5`)

**Veredito:** **PASS — 9,0 / 10** *(PASS exige ≥ 8,5 e nenhuma falha que o visitante perceba).*  
**Alvo:** `GUSTAVOHOOO/galeria-integra` @ `4ea7185` (merge `1fbc942` de `462981d` + `9e02cfa`, correções `abe63af..ca8a1ff`, porta `4431`).  
**`git status --short` final:** limpo (idêntico ao início; `docs/gauntlet/q6/rodada-3/resumo.json` restaurado após execução de `q6-rodada.mjs 3`).  
**Nota de escopo (citados, não contados):** avisos WebGL `X4000`, `chegadaIdentica` e peso extra da Q24 antiga em `modo-quarto` permanecem aguardando integração de `GUSTAVOHOOO/galeria-q24-passagem`.

---

## Fase 1 — Auditoria estática (`1fbc942` e `abe63af..ca8a1ff`)

### 1. Conflitos do merge `1fbc942` (comparados arquivo a arquivo com `462981d` e `9e02cfa`)

Comparação direta das diferenças entre `(e797f78..9e02cfa)` e `(462981d..1fbc942)` em `src/`:

| Arquivo | Preserva os dois lados? | Evidência verificada |
| --- | --- | --- |
| [gestos.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/quarto/navegacao/gestos.ts) | **Sim (100%)** | Mantém `emPassagem` e `ouvir` de `./interface`, `dePre`/`pre`, `ok`/`bloqAte` e `roda-sem-trava` de `462981d`, junto com `PortaInterativa`, `escolherAlvoQuartoPorRaio(..., st.n === 'quarto' ? porta : null)`, `AlvoQuarto`, `bloqueado()` (que inclui `[data-menu-obras][open]`) e hover touch na porta de `9e02cfa`. Diff líquido contra os dois lados: 0 perdas. |
| [teclado.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/quarto/navegacao/teclado.ts) | **Sim (100%)** | Mantém `emPassagem` e `ouvir` de `./interface` (`462981d`), junto com `ehLinkPorta`, `menuAberto()`, `onFocoPorta`/`onAtivarPorta`, ouvintes em `linkPorta` (`focusin`, `focusout`, `click`) e limpeza de `focoPorta` em `limpar()` (`9e02cfa`), acrescido de `e.defaultPrevented` em `abe63af`. |
| [roteador.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/rotas/roteador.ts) | **Sim (100%)** | Mantém `travaPassagem`, `armarRebote`/`aguardarRebote`, coalescimento de `Back` e compactação (`root`) de `462981d`, junto com evento `wr:rota-dom`, ouvinte em captura para `[data-menu-obras] a[href]` (`wrOrigemNavegacao` + fecha menu) e fallback de `Escape` fechando `[data-menu-obras][open]` de `9e02cfa` (somado `stopImmediatePropagation()` em `abe63af`). |
| [modo-quarto.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/quarto/modo-quarto.ts) | **Sim (100%)** | Mantém remoção de `quartoAtivoGlobal` (`4e0d8fe`), remoção de `timerAtivarNav` (`e95062f`), atraso `350 ms` em `carregarNav()` e retry no pulo de `462981d`, junto com imports `JANELA_*`/`PORTA_*`, guarda `[data-menu-obras][open]` em `armarPre` e `Promise.all([import('./telemetria'), import('./porta-telemetria')])` de `9e02cfa`. As 2 linhas órfãs de `quartoAtivoGlobal` reinseridas no auto-merge foram removidas corretamente. |

### 2. Itens `2a` a `2e`: causa raiz, controle real e integridade dos limites

- **2a (`abe63af` + `d98a44a`):** Consertado na causa. [roteador.ts:810](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/rotas/roteador.ts#L810) chama `evento.stopImmediatePropagation()` ao fechar `[data-menu-obras][open]`, e [teclado.ts:51](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/quarto/navegacao/teclado.ts#L51) checa `e.defaultPrevented`. Controle real em `d98a44a` (`q6-rodada.mjs` `8a-quarto` e `integra-rodada.mjs` `i1`, retendo `navbar*.js` com Obra aproximada) reprovava em `1fbc942` e passa em `4ea7185` sem afrouxar limites.
- **2b (`47748b9` + `d98a44a`):** Consertado na causa. [MenuObras.astro:37](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/components/MenuObras.astro#L37) marca `button[data-menu-obras-fechar]` com `hidden`, [global.css:164-166](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/styles/global.css#L164-L166) aplica `[data-menu-obras-fechar][hidden] { display: none; }` e [navbar.ts:216-221](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/interface/navbar.ts#L216-L221) seta `fecharBtn.hidden = false` após ligar o ouvinte. Controle real em `d98a44a` (`q6-rodada.mjs` `menuDeObras` e `integra-rodada.mjs` `i2` em `390×844` sem JS vs com JS) sem afrouxar limites.
- **2c (`7893a1f`):** Consertado na causa. [q5-rodada.mjs:356](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/tools/gauntlet/q5-rodada.mjs#L356) agora soma `navegacao.`, `navbar.` e `porta.` em `totalHome3dGz`, e [q6-rodada.mjs:2507](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/tools/gauntlet/q6-rodada.mjs#L2507) restaura `economiaCriticoTransitivoVsR1Gz >= 1600`. Nenhum limite foi afrouxado.
- **2d (`4e7854b` + `d98a44a`):** Consertado na causa. `ESPECIFICACOES_OBRAS` ([medidas.ts:74-172](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/quarto/vitrines/medidas.ts#L74-L172)) alinhada à ordem `tracefarm → clipes → pde → setac2`, `IDS_OBRAS_LANCAMENTO` ([medidas.ts:178-180](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/quarto/vitrines/medidas.ts#L178-L180)) derivada por `.filter().map()` e `OBRAS_LANCAMENTO` ([q3-rodada.mjs:54-62](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/tools/gauntlet/q3-rodada.mjs#L54-L62)) derivada de `composicao.ts` + `medidas.ts`. Controle real em `integra-rodada.mjs:1858-1880` (`fontesUnicas`).
- **2e (`3c1d813` + `ca8a1ff`):** Consertado na causa e sem afrouxar limites. `q23-rodada.mjs` ajusta seletor da logo (`header > div > a`), exclui apenas o rect de `header > div > nav` na faixa transparente/paridade HTML contra `0981091` e move pontos vazios entre logo e `<nav>`; `q4-rodada.mjs` mascara apenas `nav` e `[data-frase-inicial]` visíveis contra `0981091` (limite `0,00%` intacto); `q5-rodada.mjs` adapta `headerPassagemSemSalto` e em `ca8a1ff` dispensa a frase via `Tab` real (`320 ms`) antes da referência em `canvasDepoisDaVolta` (limite `0,00%` sem máscara no canvas).

### 3. Reversibilidade isolada da frase (`bef5f34`)
Verificada diretamente sobre `4ea7185` via `git show bef5f34 | git apply --reverse --check` (`exit 0`, altera apenas [src/data/frase-inicial.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/data/frase-inicial.ts) `+1/-1` linha para `''`). [FraseInicial.astro:8](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/components/FraseInicial.astro#L8) omite o `<aside>` quando vazia, sem espaço morto ou CLS; inclusive `ca8a1ff` (`Tab` antes de `capturarRefComFoco`) continua seguro pois o foco é movido para `setac2` em seguida.

### 4. Soma honesta de bytes em `dist/` e por rede real no Chrome

Medidos diretamente em `dist/` (gzip nível 9) e confirmados via captura de todas as respostas HTTP em `/` até `navEstado === 'pronta'`:

| Arquivo baixado pela Home (`/`) | Bruto (B) | Gzip-9 (B) | Papel |
| --- | ---: | ---: | --- |
| `/` (`index.html`) | 16.849 | **6.232** | Crítico direto (HTML + `MenuObras` + `FraseInicial`) |
| `/_astro/Base.sd-KPYLM.css` | 21.246 | **5.516** | Crítico direto (Tailwind + estilos navbar/menu/frase) |
| `/_astro/Base.*.js` | 119 | **130** | Crítico direto (inicia rotas + `import('navbar')`) |
| `/_astro/Splash.*.js` | 82.882 | **31.915** | Crítico direto (GSAP + controlador splash) |
| **Subtotal crítico direto** | **121.096** | **43.793** | Meta Q6 `<= 45.150 B` (**PASS**, `-1.357 B`) |
| `/_astro/rotas.*.js` | 20.049 | **7.694** | Import estático de `Base.js` e `Splash.js` |
| **Subtotal crítico transitivo** | **141.145** | **51.487** | Economia vs Q6 R1 (`54.132 B`): `2.645 B >= 1.600 B` (**PASS**) |
| `/_astro/navbar.*.js` | 5.087 | **1.763** | Carregado sob demanda em `Base.astro:41` |
| `/_astro/animacao.*.js` | 12.453 | **4.296** | Animação 3D da splash |
| `/_astro/pecas.*.js` | 652.129 | **169.763** | Three.js core + `splash/cena/materiais` |
| `/_astro/modo-quarto.*.js` | 155.031 | **50.196** | Quarto + Vitrines + `porta.ts` (`~2.076 B`) |
| `/_astro/navegacao.*.js` | 23.048 | **9.966** | Navegação Q4 + raycast/teclado unificados da porta |
| **Total runtime 3D da Home (10 arquivos)** | **988.893** | **287.471** | Bate exatamente com a conta do construtor |

*Observações de rede:*
- Após `navEstado === 'pronta'`, o `ciclo-pagina.ts` dispara prebusca ociosa de `/obras/tracefarm/` (`12.972 B` raw / `5.072 B` gz9 — HTML da próxima rota, somando `292.543 B` gz9 no tráfego de rede inicial).
- `_astro/75bd2ea1...jpg` (`145.296 B` gz9) **não** é baixado na home normal (apenas referenciado em `data-splash-ref-jpg` para `?debug`).
- Os 5 chunks de `?gate`/`?debug`/`?medir` (`debug.` `4.537`, `medidor.` `2.908`, `telemetria.` `8.246 + 2.825`, `porta-telemetria.` `1.906` B gz9) ficam fora do runtime.

### 5. Conferência de orçamento e de onde tirar sem mudar visual nem comportamento

**Conferência da conta (`q5-rodada.mjs` `BASE_HOME_TOTAL_3D_GZ = 257.333 B`, teto Fase 3 `+34 KB` = `292.149 B`):**
- **Consumido hoje:** `287.471 - 257.333 = 30.138 B` (`29,43 KB`).
- **Sobra bruta atual:** `292.149 - 287.471 = 4.678 B` (**`4,57 KB`**) — confere.
- **Com Q24 R3 (`187981d`):**
  - Na projeção do construtor (considerando `~4,9 KB` / `~5.018 B` da Q24 nova): sobra **`~9.696 B` (`~9,47 KB`)** contra demanda `Q7 (5.720..6.144 B) + Q8 (5.120 B) + Qualidade (2.048 B) = 12.888..13.312 B` → **déficit de `3,12 a 3,53 KB` (`3.192..3.616 B`)** — confere.
  - *Nota técnica importante:* Q24 R3 (`28d77d6 → d55ae19`) reduziu `4.809 B` em `modo-quarto + vitrines` **mais** `1.161 B` em `pecas.js` pela minificação GLSL de `splash/cena/materiais.ts` (`5.970 B` somados). Contudo, mesmo somando esse efeito em `pecas.js`, a sobra iria a `~10.648 B` e ainda faltariam **`~2,2–2,7 KB`** sem cortes extras.
- **Rendimento medido da minificação GLSL da Q24 (`astro.config.mjs` de `64332c4`, aplicada ao site todo via build real em cópia temporária de `4ea7185`):**
  - `modo-quarto.js`: `50.196 → 45.854 B` (**`−4.342 B gz9`**)
  - `pecas.js`: `169.763 → 168.563 B` (**`−1.200 B gz9`** — `splash/cena/materiais.ts`)
  - Total líquido no site: **`−5.538 B gz9` (`−5,41 KB`)** (descontados `+4 B` de variação de hash em `index.html`/`animacao.js`).
  - **Atenção dupla:** (1) Esse ganho **não soma em duplicidade** com os `~4,9–5,8 KB` já contabilizados na Q24 R3 (pois a Q24 R3 já inclui `a8789d7` + `64332c4`); (2) aplicar o plugin de `64332c4` (que inclui `LineMaterial.js`) na `galeria-integra` atual exige portar também as regex tolerantes a espaço em [linhas.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/quarto/linhas.ts) de `64332c4`, senão `.replace('#ifdef USE_ALPHA_TO_COVERAGE\s+\/\/ artifacts appear...')` e `'gl_Position = clip;'` falham silenciosamente!

| Opção de corte (sem mudar visual/comportamento) | Economia estimada (gz9) | Risco |
| --- | ---: | --- |
| **Q24 R3 (`187981d`):** minificação GLSL (`−5.538 B` site todo) + lazy `?futuras` + `fundirPartes` + limpeza | **~4.800–5.970 B** *(não somar GLSL 2×)* | **Baixo** (já aprovado 0 px diff; exige regex `64332c4` em `linhas.ts` se portado isolado) |
| **Deduplicar `GLSL_MASCARA_DIREITA_R`** entre `splash/cena/materiais.ts` e `quarto/materiais.ts` | **~350–500 B** | **Baixo–Médio** (cuidar chunking para splash não puxar código do quarto) |
| **Compactar gerador de texturas + `dispose` único em `porta.ts`** (`criarTexCanvas` / tabela de gradientes) | **~300–500 B** | **Médio–Baixo** (exige `0 px` diff em `q6-rodada` `portaContato`) |
| **Deduplicar `normalizarCaminho` / `obraDe` / mapa de setas + limpar `IDIOMAS_DISPONIVEIS` pré-Fase 6** (`navbar.ts`, `caminho.ts`, `modo-quarto.ts`, `teclado.ts`) | **~250–400 B** | **Baixo** (puro refactor de helpers) |
| **Consolidar `Base.css` (`5.516 B`)** (seletores Q6 e media queries) + mover `data-splash-ref-jpg` para `debug.ts` | **~200–450 B** | **Baixo** |
| **Auditoria de tree-shaking / wrappers em `pecas.js` (`169.763 B`) e `navegacao.js` (`9.966 B`)** | **~500–1.200 B** | **Médio** (exige regressão completa `q1`–`q5`) |
| **Última opção — Trocar GSAP (`28.511 B` gz9 em `gsap.min.js`) da splash por timeline `rAF` própria** | **~24.000–26.000 B** | **ALTO** *(ver risco abaixo)* |

**Risco específico da troca do GSAP na splash:**
1. `animacao.ts:1` **também importa `gsap`** (`gsap.timeline`), além de `barra.ts` e `controlador.ts`. Se trocar só na `Splash.js` mantendo `gsap` em `animacao.ts`, o Vite apenas move os ~28 KB para `animacao.*.js` com **economia 0 B** no total 3D.
2. É preciso reescrever em `rAF` todas as curvas (`power1.out`, `power2.in`, `power2.out`, `power4.in`, `elastic.out(1, 0.4)`), `seek(t)`, `pause`/`resume` em `visibilitychange` e `loop` mantendo **0,0% diff** nos quadros de `q1`/`q23`/`q24` (`0..2,60 s`), especialmente nos cortes exatos em `0,70 s`, `1,25 s` e `1,865 s`.

---

## Fase 2 — Gates, condução direta no Chrome e investigação do pico de 124,9 ms

RAM livre medida antes de cada execução: `3,32 GB` (build), `3,68–3,71 GB` (`integra-rodada`), `1,81–1,88 GB` (`q6-rodada`), `2,23 GB` após espera de 60 s (`critic-drive`), `2,71 GB` (`trace-124ms-spike`). Um navegador por vez, `channel: 'chrome'`, `--use-angle=d3d11`, `waitUntil: 'load'`.

### 1. Gates executados uma vez cada (porta `4431`)
- **`npm run check` & `npm run build`:** **PASS** (`0 errors, 0 warnings, 9 hints`, `8` páginas).
- **`integra-rodada.mjs` (`a`–`i`):** **PASS (9/9)**, `consoleLimpo: true`, `heapDeltaMb: 0.41`, ouvintes `29/4/5/3 → 29/4/5/3`, GL `55/11/19 → 55/11/19`, `ctxId: 1`, `perdasContexto: 0`, `39/39` Esc/Voltar, ordem única `tracefarm, clipes, pde, setac2`.
- **`q6-rodada.mjs 3` (porta `4431`):** **PASS (10/10)**, controle `e797f78` reprova, 5/5 sabotagens reprovam, `consoleLimpo: true` (apenas `X4000` conhecido), economia vs R1 direto `3.022 B` e transitivo `2.645 B >= 1.600 B`, `+4.244 B <= 6.144 B` no total 3D.

### 2. Condução própria no Chrome (`critic-drive.mjs` + inspeção visual das capturas PNG)
- **4 viewports (`1440×900`, `390×844 dpr 3`, `844×390 dpr 3`, `320×568 dpr 2`):**
  - Chegada com frase inicial visível e zero colisão com Vitrines/Passaporte/barra móvel; `0` overflow horizontal.
  - Fluxo misto com **Obra aproximada** e **Exposição**: abrir Menu → `Esc` fecha só o menu; aproximar `tracefarm` (frase oculta, `< Voltar` visível sem cobrir diorama/plaqueta nem em `320×568`) → abrir Menu → `Esc` fecha só o menu (permanece em `obra/tracefarm`) → abrir Menu → clicar `PDE Solver Studio` (`/obras/pde/`, `aria-current="page"`) → abrir Menu na Exposição → `Esc` fecha só o menu → `Esc` volta a `obra/tracefarm` → `< Voltar` volta ao Quarto.
- **Porta "Contato" e arrasto:**
  - Hover acende fresta/feixe no piso com `cursor: pointer`; janela mantém cursor `grab`; arrasto começando fora e soltando sobre a porta **ou** começando na porta e saindo gira a câmera sem abrir `/contato/`; clique na posição da porta com Obra aproximada não dispara `/contato/`; clique limpo na porta abre `/contato/` e `goBack()` volta ao Quarto.
- **Esc, Voltar, Passagem, 3G e pré-script:**
  - `Esc` durante Passagem de ida não pula nível; menu aberto e fechado com `Esc` durante Passagem de volta fecha só o menu e conclui volta; clique em `[data-menu-obra="pde"]` durante Passagem de ida navega para `/obras/pde/` com menu fechado e marcador vivo.
  - **Em 3G retendo `navbar*.js`:** em Obra aproximada, 1º `Esc` fecha só o menu (`nivel='obra'`, sem vazar para `teclado.ts`) e 2º `Esc` volta para `'quarto'`; na Exposição, 1º `Esc` fecha só o menu e 2º `Esc` volta ao Quarto; clique no menu navega com `wrOrigemNavegacao="menu-obras"`.
  - **Antes de `rotas*.js` (`commit`):** `<details data-menu-obras>` abre nativamente, `button[data-menu-obras-fechar]` permanece oculto (`display: none`) e clique no link navega nativamente para `/obras/clipes/`.
- **`/contato/` e `404` diretos, movimento reduzido, sem JS, teclado completo e 20 voltas:**
  - `/contato/` direto + `Esc` e `404` (`status 404`) direto + `Esc` retornam ao Quarto sem splash.
  - `reducedMotion: 'reduce'` exibe frase e salta/volta limpo.
  - Sem JS em `320×568`: `Fechar` oculto, `Contato` visível dentro do menu, 4 Obras na ordem única, clique em `Contato` → `/contato/` → `Voltar ao Quarto` → `/`.
  - Teclado completo (`Tab` até `data-porta-contato-link` acendendo visualmente a porta na captura `porta-foco-teclado-1440.png` → `Enter` `/contato/` → `Esc` `/` → `ArrowRight` → `Enter` `/obras/tracefarm/` → `Esc` → `Enter` em `< Voltar>` → Quarto): 100% operacional.
  - **20 voltas mistas próprias:** `heapDeltaMb: +0.37 MB` (`8.66 → 9.03 MB`), `geometries/textures/programs = 55/11/19` constantes, `contextoId: 1`, `perdasContexto: 0`, `0` erros de console/página.

### 3. Investigação do pico de `124,9 ms` (`q5 20x`, desktop, `ida-2`, CPU 4×) em 3 execuções

Reproduzido exatamente o protocolo de `vinteIdasEVoltas` desktop (`1440×900`, CPU 4×) por **3 execuções consecutivas** com `PerformanceObserver('longtask')` e CDP `Tracing` na 3ª execução:

| Execução | Pior quadro (CPU 4×) | Passo do pior | Mediana / p95 | Picos `> 100 ms` | LongTasks (`>= 50 ms`) |
| --- | ---: | --- | ---: | --- | --- |
| **Execução 1** (sem trace) | **249,7 ms** | **`ida-2`** | `8,3 / 16,6 ms` | **6** (`ida-2`: 249,7; `volta-2`: 158,1/133,2; `volta-9`: 141,4; `volta-6`: 133,2; `volta-2`: 108,2) | 30 (até 168 ms) |
| **Execução 2** (sem trace) | **49,9 ms** | `volta-14` | `8,3 / 8,4 ms` | **0** | 1 (52 ms) |
| **Execução 3** (com trace CDP) | **58,2 ms** | `ida-0` | `8,3 / 8,4 ms` | **0** | 2 (66 ms, 51 ms) |

- **Aparece de novo?** **Sim, de forma intermitente (1 de 3 execuções)**, inclusive exatamente em **`ida-2`** na Execução 1 (`249,7 ms`), enquanto mediana e p95 permanecem em `8,3–8,4 ms`.
- **Onde nasce (evidência do trace CDP na Execução 3):**
  1. **`Layout` de documento inteiro (`43,32 ms` em CPU 4×, `dirtyObjects: 25`)** combinado com **`FireAnimationFrame → FunctionCall J` (`aplicarFoco()` em [roteador.ts:526-534](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/rotas/roteador.ts#L526-L534), `37,77 ms` 4×) e `EventDispatch focusin` (`20,98 ms` 4×)** no quadro logo após a troca de `<main>` (`replaceWith`) + alternância de `quarto-ativo`.
  2. **`MajorGC` (`V8.GC_MARK_COMPACTOR`, `41,35 ms` em CPU 4×, heap `15,95 → 8,56 MB`)** limpando nós/documentos das trocas repetidas.
  - Quando `Layout` + `aplicarFoco`/`focusin` + `MajorGC` coincidem no mesmo `rAF` (somados a jitter de compositor/host sob CPU 4×), um único quadro ultrapassa `100 ms`. Em CPU 1× real (`volta1x = 25 ms` no `q5`), não há trava perceptível ao visitante.

---

## Até 3 falhas (mais grave primeiro)

1. **[ALTA — Orçamento Fase 3] Déficit projetado de `~3,1–3,5 KB` no teto de `34 KB` para `Q7 + Q8 + Qualidade`:**
   Mesmo após integrar Q24 R3, faltam `~3,1–3,5 KB` na conta do construtor (ou `~2,2–2,7 KB` considerando `-1.161 B` de `pecas.js` via minificação GLSL) — exigirá cortes combinados (GLSL + deduplicação/`porta.ts`/tree-shaking) ou remoção do GSAP antes de fechar Q7+Q8+Qualidade.
2. **[MÉDIA — Pico intermitente sob CPU 4×] `q5` 20× desktop volta a registrar `> 100 ms` (1 de 3 execuções, `249,7 ms` em `ida-2`):**
   Nascido da coincidência de `Layout` (`#document`) + `aplicarFoco()`/`focusin` (`roteador.ts:526-534`) + `MajorGC` sob estrangulamento sintético 4× após `replaceWith(clonado)`. Imperceptível em CPU 1× (`25 ms`), mas mantém o critério `<= 100 ms` do `q5-rodada` intermitente sob CPU 4×.
3. **[BAIXA — Cobertura física e bordas menores]:**
   Falta validação em hardware móvel real e leitor de tela com áudio; `320×568` encosta o botão `< Voltar` apenas no AABB externo vazio do vidro (`671/703/111 px²`, sem tocar diorama nem plaqueta); e `armarPre()` ainda não captura `focusin`/clique inicial na janela de milissegundos antes de `navegacao.js` carregar.

---

## O que ficou sem conferir
- Aparelhos físicos reais (**iPhone 13 / Safari WebKit** e **Android Redmi Note 9S**) para `100dvh`, `safe-area-inset` reais e `visibilitychange` nativo do SO.
- Leitor de tela real com saída de áudio (**VoiceOver / TalkBack / NVDA**).
- Reexecução completa isolada dos gates legados `q3-rodada.mjs`, `q4-rodada.mjs`, `q5-rodada.mjs` e `q23-rodada.mjs` (o pico de 124,9 ms do `q5` foi investigado diretamente em 3 execuções dedicadas).
