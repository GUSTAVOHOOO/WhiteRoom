# Q6 — Navbar, Menu de Obras, Porta "Contato" e Frase Inicial (Rodada 3)

- **Branch:** `GUSTAVOHOOO/galeria-q6-navbar` (após `git merge --no-ff GUSTAVOHOOO/galeria-integra` em `23eb432`, trazendo `e797f78`)
- **Crítica R2 registrada em:** `docs/gauntlet/q6/rodada-2/critica.md` (`cdace16`)
- **Porta isolada:** `4426` · build de produção (`dist/`) · Chrome Playwright (`channel: 'chrome'`, `--use-angle=d3d11`, `waitUntil: 'load'`)
- **Capturas para o dono:** `C:/Users/Windows 11/Documents/WhiteRoom/ideias/q6-r3/`
  - Chegada: `chegada-{1440x900,1920x1080-dpr125,390x844-dpr3,844x390-dpr3,720x450,320x568}.png`
  - Menu aberto: `menu-aberto-{1440x900,1920x1080-dpr125,390x844-dpr3,844x390-dpr3}.png`
  - Cada Obra aproximada em `390×844`: `obra-aproximada-{tracefarm,clipes,pde,setac2}-390x844.png` (+ `obra-aproximada-{1440x900,1920x1080-dpr125,390x844-dpr3,844x390-dpr3}.png`)
  - Porta "Contato": `porta-opcoes.png` (3 intensidades lado a lado em tamanho cheio `1440×900` e `390×844`), `porta-hover-1440x900.png`, `porta-foco-1440x900.png`, `porta-foco-390x844.png`, `porta-repouso-vs-hover.png`, `porta-{1440x900,1920x1080-dpr125,390x844-dpr3,844x390-dpr3}.png`
  - Páginas internas: `exposicao-1440x900.png`, `contato-1440x900.png`

---

## 1. Commits (gate primeiro + 1 commit por item + frase isolada por último)

| Etapa | Hash | Descrição |
|---|---|---|
| Crítica R2 | `cdace16` | `docs(q6): registra critica da rodada 2` |
| Gate primeiro | `4dd58bc` | `test(q6): endurece gate q6-rodada.mjs com casos novos da rodada 3` |
| Item 1 | `921aa7d` | `fix(q6): corrige frase em zoom 200%, Voltar nas 4 Obras e oculta frase em qualquer aproximacao` |
| Item 2 | `321ed4a` | `fix(q6): porta Contato com folha neutra, fresta quente na borda -Z e feixe suave no piso` |
| Merge integra | `23eb432` | `merge: integra atualizacoes de galeria-integra antes do item 3 (Q6 R3)` (`e797f78`) |
| Item 3 | `84e49f7` | `fix(q6): trata Esc e origem pre-navbar em 3G, remove trava 180ms e atualiza marcador na troca do DOM` |
| Orçamento bytes | `9ad1f2b` | `perf(q6): mantem critico direto <= 45150 B e total 3D <= 6144 B sobre e797f78` |
| Re-isolar frase | `ed7110e` | `Revert "feat(q6): define frase inicial recomendada"` |
| **Frase (reversível sozinho)** | **`bef5f34`** | **`feat(q6): define frase inicial recomendada`** (altera somente `src/data/frase-inicial.ts`, `+1/-1` linha) |

Arquivos proibidos (`quarto/{linhas,materiais,geometria,luz,camera,parametros}.ts`, `palco/`, `vitrines/`): **0 modificações**.

---

## 2. Prova do controle (gate R3 rodando sobre `fe1ce35` antes dos consertos e sobre a base `e797f78`)

1. **Base sem Q6 (`e797f78`) reprova:** `temMenuObras=false`, `temFraseInicial=false`, `temPortaInterativa=false`, `/contato/` = HTTP `404`.
2. **Ponta R2 (`fe1ce35`) reprova em TODOS os 3 itens novos antes de qualquer correção:**
   - **Item 1 (`headerContrasteEPosicao: FAIL`):**
     - `720×450` (zoom 200%): `fraseVsBarra = 3.714,9 px²`, `CLS = 0,000021`.
     - `390×844`: `[data-nav-voltar]` sobrepõe `setac2` em **`189,7 px²`**.
     - `320×568`: `[data-nav-voltar]` sobrepõe as 4 Vitrines (`tracefarm: 1.332,6`, `pde: 1.378,6`, `setac2: 527,6`, `clipes: 155,9 px²`).
     - Em **todos os 6 tamanhos × 4 Obras**, a frase continuava visível sobre a Obra aproximada (`!F`).
   - **Item 2 (`portaContato: FAIL`):**
     - `folhaNeutra = false`: o centro da folha virava placa bege chapada (`mediaDelta = 12,36`, `warmShiftMedia = +22,99 sRGB`, `100%` dos pixels tingidos) com `p95 = 12 sRGB` na fresta.
   - **Item 3 (`fraseInicial: FAIL` e `corrida3gETrocaDom: FAIL`):**
     - Clique `< 180 ms` após chegada: `aposCliqueRapido = { visivel: true, dispensada: null, op: 1 }` (engolido por `navbar.ts:83`).
     - Em 3G antes de `navbar.*.js` carregar: `Esc` com menu aberto em `/obras/tracefarm/` expulsou para `/` mantendo `<details open>` (`escAntesNavbar = { path: '/', menuFechado: false }`).
     - Na troca do DOM (`/obras/tracefarm/` -> `/obras/pde/`): antes de `wr:navegacao-fim`, o menu ainda mostrava `TraceFarm` marcado (`pdeAria: null, pdeInd: '→', tfAria: 'page', tfInd: '●'`).

---

## 3. Decisões de projeto nos 3 itens

### Item 1 — Frase, zoom 200% (`720×450`), `Voltar` nas 4 Obras e dispensa permanente
- **Zoom 200% (`720×450`):** `[data-nav-barra-movel]` em `NavegacaoQuarto.astro` encosta à esquerda (`left: 12px`) em `@media (orientation: landscape) and (max-height: 500px)` e `[data-frase-inicial]` fica à direita (`inset-inline: auto 1.5rem; bottom: 1.15rem`), deixando `0 px²` de colisão com barra móvel e Vitrines; o `padding-inline` extra de `header > div` foi restrito a `@media (max-height: 440px) and (min-aspect-ratio: 7/4)`, zerando o `CLS` (`0,000021 -> 0`) em `720×450`.
- **`Voltar` nas 4 Obras em 6 tamanhos:** `[data-nav-voltar]` subiu para `top: calc(... + 65px)` (`1 px` abaixo do header de `64 px`, `ovHeader = 0`) com `right: max(0.75rem, ...)` e padding enxuto (mantendo alvo `>= 44×44 px`).
  - Em `1440×900`, `1920×1080`, `390×844`, `844×390` e `720×450`: **`0 px²`** de sobreposição com as 4 Vitrines inteiras (incluindo `setac2` em `390×844`: `189,7 -> 0 px²`).
  - **Nota honesta sobre `320×568`:** **`0 px²`** sobre peça (mini-mundo/passaporte), **`0 px²`** sobre plaqueta, **`0 px²`** sobre base/pedestal em todas as 4 Obras, e **`0 px²`** mesmo no vidro de `clipes`. Em `tracefarm` (`671 px²`), `pde` (`703 px²`) e `setac2` (`111 px²`), o canto inferior esquerdo de `Voltar` encosta apenas no **canto superior direito do vidro vazio**, porque em `320×568` a área útil acima do vidro tem apenas `29 px` (`6,5%` de `448 px`), menos do que o mínimo WCAG de `44 px` de altura do botão.
- **Frase nunca visível em Obra aproximada e sem retorno na mesma visita:** CSS (`html:has([data-nav-nivel='obra']) [data-frase-inicial]`) + `MutationObserver` em `[data-quarto-nav][data-nav-nivel]` + dispensa imediata em `pointerdown`/`wheel`/`keydown`, `wr:navegacao-menu-obras`, `wr:rota-dom`, `wr:navegacao-fim`, link direto fora de `/` e retorno via `__wrSplashPuladaPorVolta`.

### Item 2 — Porta "Contato": escolha entre 3 intensidades (`ideias/q6-r3/porta-opcoes.png`)
- **Geometria:** dobradiça movida para `+Z` (esquerda na tela) e abertura na borda `-Z` (direita na tela) girando para dentro (`-X`). Assim, sob a câmera de chegada (`+X, +Z`), tanto a fresta vertical quanto o batente `-Z` (normal `+Z`, antes backface-culled!) ficam **voltados diretamente para a câmera** em `1440×900` e também permanecem dentro do quadro em `390×844`.
- **Folha neutra da cor da parede:** `0xe7e8ea -> 0xe9e9e8` (`deltaCentroFolha = 2 sRGB`, `pixelsAlterados = 0`, `warmShiftMedia = 4`), eliminando a placa bege chapada.
- **3 intensidades comparadas em tamanho cheio (`1440×900` e `390×844`) em `porta-opcoes.png`:**
  1. **Opção 1 — Sutil (`12°`, fresta `0,78`, batente `0,56`, piso `0,38`):** elegante, porém tímida no `390×844` em tamanho cheio e com feixe no piso quase imperceptível sobre a faixa clara.
  2. **Opção 2 — Equilibrada (`15,5°`, fresta `0,94`, batente `0,80`, piso `0,62`) [ESCOLHIDA]:** convite imediato e arquitetônico tanto em `1440×900` (`fresta max=211/p95=58 sRGB`, `feixePiso max=34 sRGB / 598 px`) quanto em `390×844` (`max=215 sRGB`), mantendo coerência com a temperatura do sol (`corSol = 1,18 / 1,07 / 0,88`) e a sobriedade da sala, com `0` conflitos geométricos em `progresso = 0..1` e `0` renders parado.
  3. **Opção 3 — Marcante (`18,3°`, fresta `1,00`, batente `0,96`, piso `0,84`):** levemente saturada demais no batente/piso em relação à paleta clara do Quarto.
- **Toque (`gestos.ts`):** `pointerdown` tátil na porta ativa o brilho/abertura suave e `pointercancel`/arrasto desativa suavemente sem navegar.

### Item 3 — 3G pré-`navbar.*.js`, remoção dos `180 ms` e marcador na troca do DOM
- Merge limpo (`23eb432`, 0 conflitos) de `GUSTAVOHOOO/galeria-integra` (`e797f78`).
- Em `roteador.ts`:
  - **1 linha de contrato na troca do DOM:** `window.dispatchEvent(new CustomEvent('wr:rota-dom', { detail: { destino: destinoCaminho } }));` logo após `mainDom.replaceWith(clonado)`, permitindo que `navbar.ts` atualize `aria-current="page"` e `●`/`→` sincronamente na troca do DOM (antes de `wr:navegacao-fim`).
  - `Escape` fecha `[data-menu-obras][open]` e devolve foco ao gatilho antes de `travaPassagem` / `voltarUmNivel()`, mesmo antes de `navbar.*.js` carregar; clique em `[data-menu-obras] a[href]` grava `wrOrigemNavegacao` e fecha `<details>` antes do script carregar, sem duplicar `travaPassagem`.
- Em `navbar.ts`: removida a trava artificial de `180 ms` (gestos durante splash/descida já são ignorados pelas flags de estado), escuta `wr:rota-dom` e `wr:navegacao-fim`.

---

## 4. Tabela PASS / FAIL — Gate `q6-rodada.mjs 3`

| Critério | Status | Medida |
|---|---|---|
| 1. Check, build, 1 script só e bytes (`<= 45.150 B` crítico, `<= +6.144 B` total 3D) | **PASS** | `astro check`: `0` erros, `0` avisos · `umScriptSo=true` · crítico direto **`45.148 B`** (`-2 B` vs R2 `45.150 B`; economia vs R1 `232c831`: **`-1.667 B`**) · total 3D vs `e797f78`: **`+5.947 B <= 6.144 B`** |
| 2. Controle na base `e797f78` (deve reprovar) | **PASS** | `reprovou=true` (`menu=false`, `frase=false`, `porta=false`, `/contato/=404`) |
| 3. Convivência Q4 (6 tamanhos × 4 Obras), contraste `>= 7:1` (parado + descida), logo `0 px`, CLS=0 | **PASS** | `1440×900`, `1920×1080`, `390×844`, `844×390`, `720×450`: `CLS=0`, `deltaLogo=0 px`, `fraseVsBarra=0`, `fraseVsVit=0`, `Voltar` `0 px²` nas 4 Obras, frase oculta nas 4 Obras · `320×568`: `0 px²` peça/plaqueta/base (vidro vazio `671/0/703/111 px²`) · contraste mínimo real `9,48:1` (`10,98/16,27`, `10,98/16,26`, `10,76/16,99`, `9,48/9,48`) |
| 4. Menu de Obras (4 Obras ordem unificada, SPA, marcador vivo + `aria-current`, sem JS) | **PASS** | Ordem `tracefarm, clipes, pde, setac2` OK · `contextoId=1`, `splashExecucoes=1`, sem JS OK |
| 5. Teclado isolado da Q4, Esc prioritário, disclosure sem foco preso, `320×568`, alvos `44 px` | **PASS** | `q4Isolado=true`, `disclosure=true`, `contato320=true`, `alvos44=true`, reduzido OK |
| 6. Frase inicial (timing + `<180 ms` + teclado + toque + menu + link direto + não volta) | **PASS** | `chegada=true`, `<180ms=true`, `tec=true/true`, `menu=true`, `direto=true`, `toque=true/true` |
| 7. Porta "Contato" (folha neutra, fresta quente `-Z`, feixe piso, hover/foco/toque, `1440` + `390`) | **PASS** | `geom=true` (`0` conflitos `0..1`) · `folhaNeutra=true` (`ctrMax=2, warm=4`) · `fresta=true` (`max=211/p95=58`) · `feixePiso=true` (`max=34, px=598`) · `mob=true` (`max=215`, toque `ativou=true/desativou=true`) · janela/W/R `0 px` · parado `0` renders |
| 8. 3G pré-`navbar.*.js` (`Esc` + origem `menu-obras`) e marcador na troca do DOM | **PASS** | `escPreNav=/obras/tracefarm//fechou=true`, `cliquePreNav=menu-obras/fechou=true`, `marcadorNaTroca=page/● (antesFim=true)` |
| 9. Sabotagens reais fortes (5/5 reprovam) | **PASS** | 5/5 detectadas (`bg/contraste`, `esc`, `frase`, `porta`, `janela`) |
| 10. Console limpo | **PASS** | `0` erros, `0` avisos WebGL |

---

## 5. Gates de regressão (`integra` e `q5` — porta `4426`)

- **`integra-rodada.mjs`:** **8/8 PASS** (`a, b, c, d, e, f, g [39/39 casos], h`, `ok: true`, `consoleLimpo: true`, `0` erros; ordem unificada `['tracefarm','clipes','pde','setac2']` verificada em DOM, Tab, setas e sem JS).
- **`q5-rodada.mjs`:** Passo 1/10 (`build OK · home delta critico=+3.354 B <= 8.192 B · obraSemThree=true`, `2 B` menor que na R2). No passo 2/10 (`q5-rodada.mjs:662`), o script antigo da Q5 ainda espera que "Próxima obra" em `/obras/tracefarm/` leve a `/obras/pde/`, mas a unificação de `OBRAS_LANCAMENTO` em `galeria-integra` (`e797f78`) passou a apontar para `/obras/clipes/` (`atual=/obras/clipes/`) — desalinhamento pré-existente do gate Q5 com `e797f78`, não regressão da Q6.

---

## 6. Bytes (gzip nível 9)

| Métrica | Base `e797f78` (sem Q6) | R1 + Q4 (`232c831`) | R2 (`fe1ce35`) | R3 final (`bef5f34`) | Delta vs `e797f78` | Delta vs R2 (`fe1ce35`) |
|---|---:|---:|---:|---:|---:|---:|
| Home crítico direto (`index.html` + CSS + `<script src>`) | `43.572 B` | `46.815 B` | `45.150 B` | **`45.148 B`** | `+1.576 B` | **`-2 B`** (`-1.667 B` vs R1) |
| Home crítico transitivo (+ `rotas.*.js`) | `51.326 B` | `54.132 B` | `52.464 B` | **`53.010 B`** | `+1.684 B` | `+546 B` (`+437 B` vieram da trava de `e797f78` em `roteador.ts` + `+110 B` Q6) |
| Home total 3D runtime (`_astro/` sem telemetria) | `283.227 B` | `288.400 B` | `287.843 B` | **`289.174 B`** | **`+5.947 B <= 6.144 B`** | `+1.331 B` (`+636 B` de `e797f78` + `+695 B` Q6) |
| Scripts `<script src>` em `/obras/tracefarm/` | `1` (`Base`) | `2` (`Header` + `Base`) | `1` (`Base`) | **`1` (`Base`)** | `0` | `0` |

---

## 7. 3 maiores fraquezas

1. **Encosto no vidro vazio em `320×568` (`tracefarm: 671 px²`, `pde: 703 px²`, `setac2: 111 px²`):** embora peça, plaqueta e pedestal fiquem `100%` livres (`0 px²`) e `clipes` fique `0 px²` até no vidro, a altura física de `568 px` menos header (`64 px`) e barra móvel (`58 px`) deixa apenas `29 px` acima do topo do vidro, tornando impossível acomodar um botão `>= 44 px` sem tocar a quina do vidro vazio sem diminuir a aproximação da Q4.
2. **Margem curta de orçamento em `total3d` (`+5.947 B` de `6.144 B`, folga de `197 B`):** a soma do `porta.ts` com 3 texturas procedurais de luz + `navbar.ts` + CSS de menu/frase usa 96,8% do teto de 6 KB sobre `e797f78`; futuras adições em Q7/Q8 precisarão manter seus próprios orçamentos enxutos ou extrair recursos sob demanda.
3. **Sem teste em aparelhos físicos e botão `Fechar` do menu no celular sem JS:** ainda falta conferência em iPhone 13 / Redmi Note 9S reais (`100dvh` e `safe-area-inset-bottom`), e com JS totalmente desligado o botão `<button data-menu-obras-fechar>Fechar</button>` dentro de `<details>` no celular não fecha a gaveta (o visitante fecha pelo próprio `<summary>Obras</summary>`).
