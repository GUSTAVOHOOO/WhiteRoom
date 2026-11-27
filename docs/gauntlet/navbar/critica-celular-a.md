# Crítica Independente — Navbar do Celular (Opção A: Folha de Galeria) + Gates (`286ba78..837b247`)

- **Veredito:** **FAIL**
- **Nota:** **7,5 / 10**
- **Branch / HEAD revisado:** `GUSTAVOHOOO/galeria-navbar-celular` (`837b247`, diff sobre `286ba78`)
- **Resumo executivo:** A Opção A (`folha-movel.ts`, `navbar.ts`, `global.css`), o recuo geométrico de porta em `poses.ts`, o dissolve sincronizado com `rAF`, os gates desktop/celular/integração, os tetos de bytes e o desempenho em CPU 4× passaram com folga. Porém, seletores `header` sem escopo em [`src/scripts/interface/folha-movel.ts`](../../../src/scripts/interface/folha-movel.ts#L19-L23) (e [`src/styles/global.css`](../../../src/styles/global.css#L85)) vazam `height: 3.75rem` (`60 px`) para o `<header id="tf-header">` da exposição TraceFarm no celular, causando **regressão real em `tools/gauntlet/tracefarm-r4-rodada.mjs` (`R5 Item 3: FAIL` em `320×568`, `568×320` e `360×640`)**, que passava em `286ba78`.

---

## 1. Regras/tetos dos gates antes vs. depois (`navbar-rodada.mjs` e `integra-rodada.mjs`)

- **Computador (`≥ 600 px && > 440 px` de altura):** **100% idêntico.** Nenhuma regra, tolerância ou sabotagem desktop (`1..15`) foi removida, afrouxada ou trocada:
  - `VIEWPORTS_DESK` mantém as mesmas 7 janelas (`1440×900`, `1635×664`, `1103×848`, `1920×1080`, `1280×720`, `900×460`, `2560×1080`; a menor altura é `460 > 440`, logo `isMobVp` é `false` em todas).
  - Permanecem intactos: `desktop` (`40/40`), `regraNova` (`9/9`), `r2Item1` (mira + Enter duplo), `r2Item2Varredura` (desktop `5°` e `2°`), `r2Item3ColunaSemDuplicata` (`tfBox1440`, `setacBox1440`), `r2Item5VersaoSimples` (`1440×900`), `r3Varredura1Grau` (4 telas desktop, `71/71`), `r3SaltoPorQuadro` (`≤ 8,0 px`, header `≤ 0,05 px`, `swapsVisiveis === 0`), `r3Item4SimplesSoQuarto`, `r4CabecalhoFixo`, `r5HomeParede` (contraste `≥ 7:1` e `cruzaAresta=false`), `r4ListaColunas` (2 colunas nas obras, `≤ 1` troca), `r4VersaoSimples` (recuo `≥ 12 px`), `semJsWebglPerf` (`p95 ≤ 1,0 ms`), e `sabotagens` `1..15`.
  - *(Observação de código sem efeito funcional: [`navbar-rodada.mjs`](../../../tools/gauntlet/navbar-rodada.mjs#L886-L893) deixou um laço morto `if (!mob)` vazio após substituir o antigo laço por `grupoHdr` nas linhas `871–877`.)*
- **Reclassificação de `844×390`:** antes (`w >= 600`), `844×390` era tratado como desktop/coluna no piso (onde falhava em `r2Item2`/`r3Var` por cruzar a sombra da TraceFarm). Com `isMobVp(vp) = vp.width < 600 || vp.height <= 440`, `844×390` passou para o modo celular (gaveta lateral direita), deixando `r5HomeParede` e `r4ListaColunas` restritos às 7 janelas desktop e passando a auditar `844×390` pelas regras da Opção A (`33/33`, `71/71`, flick lateral e `r4CabecalhoFixo`).
- **Comparativo regra a regra no celular (`390×844`, `320×568`, `844×390`):**

| Regra / Bloco | Antes (`286ba78`) | Agora (`837b247`, Opção A) | Avaliação (rigor) |
|---|---|---|---|
| `celular` (`auditarEstado`, `verificarFolhaMovelDom`) | 7 checks em `390×844` e `844×390`: chegada, arrasto na régua `[data-wr-mob-trilho]` girando `yaw`, aberto e obra. Retrato pulava alinhamento de header (`!modoRetrato`). | **33 checks** em **`390×844`, `320×568` e `844×390`**: geometria de folha/gaveta, `aria-expanded` / `aria-controls`, 4 obras `data-modo="folha"`, selo `ATUAL`, alvos `≥ 44 px`, contraste `≥ 7:1` no pixel real contra papel/pílula, trava de foco (`Tab`/`Shift+Tab`), retorno em `Esc`/`✕`, fechamento por scrim e arrasto, `prefers-reduced-motion`, zero colisão com vitrines e porta/fresta, e alinhamento vertical no header retrato (`≤ 4,5 px`). | **Endurecido** (substituição de UX + cobertura muito maior, inclusive `320×568`). |
| `r2Item1` (celular `390×844`) | Clicava `[data-nav-ant]` até `Contato` conferindo `yaw > 10`. | Abre folha, escolhe `SETAC²`, confirma parada na vitrine, reabre folha conferindo `data-ativa="1"` + selo `ATUAL` + `CONTATO` oculto no header, e abre `/contato/` via `[data-folha-contato]`. | **Equivalente à Opção A.** |
| `r2Item2Varredura` / `r2Item3` (`contatos390`) | Exigia `contatosVis === 1` tanto na Home aberta quanto na obra aberta. | Dentro da obra exige `contatosHeaderVis === 0 && contatosFolhaVis === 1 && contatosVis === 1`. Na **Home aberta**, adaptou para `contatosFolhaVis === 1 && contatosHeaderVis === 1` (aceita `CONTATO` aparecer **2×** na tela: no header + no rodapé da folha). | **Afrouxamento pontual na Home aberta** (reflexo do desenho da Opção A que mantém `CONTATO` no `.wmf-foot` mesmo na Home). |
| `r2Item4CelularContato` | `390×844`: topo direto + régua `2` toques com `[data-wr-convite-porta] >= 44 px`. | `390×844` topo direto + dentro da obra (`390×844`) e na porta (`320×568`) via `[data-folha-contato]` (`≥ 44×44 px`) com header oculto. | **Equivalente à Opção A** (e inclui `320×568`). |
| `r2Item5VersaoSimples` & `r3Item4SimplesSoQuarto` | Exigia `.ws` solta no celular (`recuo >= 6/8 px`, `cr >= 7:1`) e oculta fora do Quarto. | Proíbe `.ws` solta (`!dom.simples`) e exige `[data-folha-simples]` (`href="/?simples=1"`, `≥ 44 px`, sem corte, `cr >= 7:1`) na folha só com Quarto ativo (`/` vs `/obras/clipes/` e `/contato/`). | **Equivalente/estrito para Opção A** (`44 px` em vez de recuo livre). |
| `r3Item6ArrastoRapido` | Arrasto `54 px / 30 ms` na régua do piso (`390×844`). | Arrasto curto (`18 px / 120 ms`) mantém aberta e flick rápido (`42 px / 30 ms`) fecha tanto folha (`390×844`) quanto gaveta (`844×390`). | **Endurecido** (testa falso-positivo curto + dois eixos). |
| `r4CabecalhoFixo` (celular) | Único bucket para Home + obra (`cabPos`). | Separa Home (`cabPos`: Logo \| OBRAS + CONTATO) e obra (`cabPosObra`: `VOLTAR` \| `OBRAS` em `< 600 px`, `VOLTAR` \| `CONTATO + OBRAS` em `844×390`), mantendo `±1 px` e `salto = 0 px` em cada estado. | **Adaptação necessária** (header muda intencionalmente entre Home e obra). |
| `integra-rodada.mjs` (`a`, `c9`, `i5`) | `a`/`c9` clicavam `[data-nav-nome-movel]`; `c9` comparava `VOLTAR` à direita de `header a`; `i5` clicava `[data-menu-contato]` em `< 380 px`. | `a`/`c9` abrem folha e clicam `[data-menu-obra="tracefarm"]`; `c9` valida `VOLTAR` à esquerda (`rBtn.right < rObras.left` e `< rContato.left`, `overlap = 0`); `i5` checa `[data-folha-contato]` e abre `/contato/` pela folha em `< 600 px`. | **Equivalente à Opção A** (sem afrouxamento). |

---

## 2. Sabotagens `16–22`

Todas as 7 novas sabotagens (mais as 15 de desktop) foram aprovadas no `navbar-rodada.mjs` completo (`22/22 PASS`) **e validadas de forma independente** em Chromium (`390×844`):

| Sabotagem | O que injeta | Evidência medida (reprovação confirmada) |
|---|---|---|
| **Sab 16** | Força `CONTATO` visível no header dentro da obra e move `VOLTAR` para `top: 760 px` | `contatoVis: true`, `voltarBottom: 804` (`> 64.5` → dispara `contato-no-cabecalho-dentro-obra-<600` e `fora-cabecalho:VOLTAR`). |
| **Sab 17** | Empurra pílula `OBRAS` sobre a vitrine `TraceFarm` | `areaPx2: 4515` (`> 1 px²` → dispara `navbar-sobre-vitrine:OBRASxtracefarm`). |
| **Sab 18** | Encolhe `[data-folha-fechar]` (`✕`) para `28×28 px` | `28×28 px` (`< 43.5 px` → dispara `alvosPequenos: FOLHA_FECHAR:28x28`). |
| **Sab 19** | Altera cor de `TraceFarm` na folha para `#9e9e9e` | Contraste real no pixel contra papel fosco caiu para **`2,50:1`** (`< 7,0:1` → reprova `pixel.ok`). |
| **Sab 20** | Define `aria-expanded="false"` e `data-ativa="0"` | `ariaExpanded: "false"`, `tfAtiva: "0"` → dispara `aria-expanded` e `obra-atual-nao-destacada`. |
| **Sab 21** | Intercepta `Tab` jogando foco para `[data-nav-voltar]` | `focoDentro: false`, foco escapou para `BUTTON[data-nav-voltar]` → trava de foco reprova. |
| **Sab 22** | Em `reducedMotion: 'reduce'`, força `animation: wmfUp 0.3s ease` na `.wp` | `animationName: "wmfUp"` (`!== 'none'` → verificador `movimento-reduzido` reprova). |

---

## 3. Análise de `poses.ts` (`calcularPoseAproximacaoPorta`)

Em [`src/scripts/quarto/navegacao/poses.ts`](../../../src/scripts/quarto/navegacao/poses.ts#L267-L279):
```ts
const { x: px, z: pz } = porta.grupo.position, r = au[5] > au[4], f = r ? cfg[6] : cfg[5];
const dTopo = r
	? 0.335 / (Math.tan(MU.degToRad(f) * 0.5) * Math.max(0.45, 1 - (2 * au[1]) / Math.max(1, au[5]))) - 0.04
	: 0;
const x = px + Math.min(cfg[1] - MARGEM_PAREDE * cfg[2] - px, Math.max(r ? 0.44 : 0.41, dTopo)), y = Y_PISO + 0.28;
```
- **É geral (deriva da geometria/FOV), sem números mágicos por tela, sala ou yaw:**
  - `0.335` vem da geometria da porta: em [`parametros.ts`](../../../src/scripts/quarto/parametros.ts#L7), `PORTA_ALTURA = 0.675` (topo em `Y_PISO + 0.675 = +0.175`) e o alvo da câmera está em `Y_PISO + 0.34 = -0.16`, resultando exatamente em `0.175 - (-0.16) = 0.335` acima do alvo.
  - `1 - (2 * au[1]) / Math.max(1, au[5])` calcula a fração útil vertical abaixo do cabeçalho (`au[1]` = altura do cabeçalho em px, `au[5]` = altura da janela), multiplicada por `tan(fov / 2)` (`f = cfg[6] = 78°` em retrato), com trava `0.45` contra divisão excessiva e recuo constante `- 0.04` limitado pela parede oposta (`cfg[1] - MARGEM_PAREDE * cfg[2] - px`).
- **Efeito medido nas telas (incluindo retrato desktop `500×900` como contraprova):**

| Viewport | `r` (`h > w`) | `fov` | `dxPorta` (`x - px`) | `hdrBot` / `obrasBot` | `portaTopPx` (topo da porta) | Alterou vs `286ba78`? |
|---|---:|---:|---:|---:|---:|---|
| `1440×900` (desktop) | `false` | `64°` | `0.41000` | `64` / `53.5` | `-65.7 px` | **Não** (`0.41` idêntico) |
| `1103×848` (desktop) | `false` | `64°` | `0.41000` | `64` / `53.5` | `-61.9 px` | **Não** (`0.41` idêntico) |
| `844×390` (paisagem) | `false` | `64°` | `0.41000` | `60` / `51.5` | `-28.5 px` | **Não** (`0.41` idêntico) |
| `390×844` (retrato) | `true` | `78°` | `0.44765` | `60` / `51.5` | `73.3 px` (`+21.8 px` livre) | Sim (`+0.00765` sobre `0.44`) |
| `320×568` (retrato) | `true` | `78°` | `0.49404` | `60` / `51.5` | `67.2 px` (`+15.7 px` livre) | Sim (`+0.05404` sobre `0.44`) |
| `500×900` (desk retrato) | `true` | `78°` | `0.44228` | `60` / `51.5` | `74.6 px` | Sim (prova fórmula geral) |

---

## 4. Gates completos e orçamento de bytes (`dist/` gzip-9)

- **`npm run check`:** **PASS** (`0 errors`, `0 warnings`, `11 hints`, `182` arquivos).
- **`npm run build`:** **PASS** (`8` páginas estáticas em `2,45 s`).
- **`tools/gauntlet/navbar-rodada.mjs --sem-build`:** **PASS** (`934,3 s`, `0` erros de console):
  - `desktop`: `40/40 PASS`
  - `regraNova`: `PASS` (`9/9`)
  - `celular`: `33/33 PASS`
  - `r2Item1`: `PASS` · `r2Item2Varredura`: `115/115 PASS`, `maxSalto=0.00 px` · `r2Item3ColunaSemDuplicata`: `PASS` · `r2Item4CelularContato`: `PASS` · `r2Item5VersaoSimples`: `PASS` (`cr=10.31` desk / `19.58` mob)
  - `r3Varredura1Grau`: `71/71` em todas as 7 telas (`497/497 PASS`) · `r3SaltoPorQuadro`: `4/4 PASS` (`1440×900: 6.8 px`, `1280×720: 5.3 px`, `1635×664: 5.2 px`, `1103×848: 5.1 px`, `swapsVisiveis=0`) · `r3Item4`: `PASS` · `r3Item6`: `PASS`
  - `r4CabecalhoFixo`: `10/10 PASS` (`salto=0 px`) · `r5HomeParede`: `7/7 PASS` · `r4ListaColunas`: `7/7 PASS` · `r4VersaoSimples`: `10/10 PASS`
  - `semJsWebglPerf`: `PASS` (`p95 = 0.6 ms ≤ 1.0 ms`, `perfParado = 0`)
  - `sabotagens`: **`22/22 PASS`**
- **`tools/gauntlet/integra-rodada.mjs --sem-build --sem-capturas`:** **PASS** (`a` a `j` todos `true`, `consoleLimpo: true`, `erros: 0`, `pageErrors: 0`; `c9` `voltarX=16`, `overlap=0`).
- **Orçamento de bytes (`dist/` gzip-9 medido diretamente):**
  - `index.html` (`5.926 B`) + `Base.*.css` (`5.013 B`) + `Base.astro_*.js` (`196 B`) + `Splash.astro_*.js` (`31.911 B`) = **`criticoDireto: 43.046 B`** vs teto Q6 **`45.150 B`** → folga **`+2.104 B`** (**PASS**).
  - `+ rotas.*.js` (`7.977 B`) + `navbar.*.js` (`6.751 B`) + `animacao.*.js` (`3.655 B`) + `pecas.*.js` (`161.095 B`) + `modo-quarto.*.js` (`49.743 B`) + `navegacao.*.js` (`10.670 B`) = **`totalHome3d: 282.937 B`**:
    - vs base navbar `279.986 B` (`+4.096 B` = `284.082 B`): **`+2.951 B`** → folga **`+1.145 B`** (**PASS**).
    - vs teto Fase 3 **`292.149 B`**: folga bruta **`+9.212 B`** (`+1.225 B` líquida após reservas Q7/Q8) (**PASS**).
  - Chunk sob demanda celular `folha-movel.*.js`: **`3.720 B`** (vs `2.012 B` da `regua-movel.*.js` em `286ba78`, `+1.708 B`; mesmo somado ao total daria `286.657 B < 292.149 B`).

---

## 5. Inspeção visual e acessibilidade (celular e computador)

Todas as 15 capturas foram geradas em Chrome D3D11 sobre `dist/` e inspecionadas em [`docs/gauntlet/navbar/critica-celular-a/`](./critica-celular-a/):

- **Celular (`390×844`, `320×568`, `844×390`):**
  - **Visão geral fechada** ([01-mob-390x844-geral-fechado.png](./critica-celular-a/01-mob-390x844-geral-fechado.png), [05-mob-320x568-geral-fechado.png](./critica-celular-a/05-mob-320x568-geral-fechado.png), [09-mob-844x390-geral-fechado.png](./critica-celular-a/09-mob-844x390-geral-fechado.png)): `Logo + WhiteRoom | OBRAS ▾ + CONTATO`, piso 100% livre, régua SVG e `.ws` ocultos, zero colisão.
  - **Visão geral aberta** ([02-mob-390x844-geral-folha.png](./critica-celular-a/02-mob-390x844-geral-folha.png), [06-mob-320x568-geral-folha.png](./critica-celular-a/06-mob-320x568-geral-folha.png)): folha inferior legível, sem overflow, todos os alvos `≥ 44 px` (`✕: 44×44`, itens `52 px` de altura, `CONTATO`/`VERSÃO SIMPLES: 44 px`); observa-se apenas a duplicação de `CONTATO` (header acima do scrim + rodapé da folha).
  - **Dentro de obra / porta fechado** ([03-mob-390x844-obra-fechado.png](./critica-celular-a/03-mob-390x844-obra-fechado.png), [07-mob-320x568-obra-porta-fechado.png](./critica-celular-a/07-mob-320x568-obra-porta-fechado.png), [10-mob-844x390-obra-tracefarm-fechado.png](./critica-celular-a/10-mob-844x390-obra-tracefarm-fechado.png)): `< 600 px` exibe apenas `← VOLTAR` e pílula `◇ OBRAS ▾`; `320×568` porta mantém a moldura e a fresta quente inteiramente livres abaixo da pílula; `844×390` exibe `← VOLTAR` à esquerda e `CONTATO` + `◇ OBRAS ▾` à direita com base 100% livre.
  - **Dentro de obra aberto** ([04-mob-390x844-obra-folha.png](./critica-celular-a/04-mob-390x844-obra-folha.png), [08-mob-320x568-obra-folha.png](./critica-celular-a/08-mob-320x568-obra-folha.png), [11-mob-844x390-obra-gaveta.png](./critica-celular-a/11-mob-844x390-obra-gaveta.png)): destaque amarelo + selo `ATUAL` em `TRACEFARM`; gaveta lateral (`271 px` útil / `304 px` externa) em `844×390` deixa `← VOLTAR` acessível à esquerda.
  - **Acessibilidade auditada nas 3 telas móveis:**
    - `aria-expanded` (`"true"`/`"false"`), `aria-controls="wr-menu-obras-painel"`, `aria-label="Menu de obras"`, `aria-label="Fechar menu"`.
    - Trava de foco `Tab` percorre `[btnX → 4 obras → contato → simples → btnX]` e `Shift+Tab` de `btnX` retorna para `simples` sem vazar da `.wp`.
    - `Esc` e clique em `✕` fecham e devolvem foco ao gatilho `[data-menu-obras-gatilho]`.
    - Alvos todos `≥ 44×44 px` (itens `52 px` em retrato / `46 px` em paisagem; `✕` `44×44`; `CONTATO` e `VERSÃO SIMPLES` altura `44 px`, largura `132–175 px`).
    - Contraste real medido no pixel: `✕` `19,43–19,75:1`; `VERSÃO SIMPLES` `19,58:1`; itens/cabeçalho todos `≥ 7:1` no gate.
    - `prefers-reduced-motion: reduce`: `animationName === "none"` e `transitionDuration === "0s"` em `.wp`, `[data-folha-scrim]` e `.wmf-chev`.
- **Computador (`1440×900` e `1103×848`):** ([12-desk-1440x900-geral-aberto.png](./critica-celular-a/12-desk-1440x900-geral-aberto.png), [13-desk-1440x900-obra-aberto.png](./critica-celular-a/13-desk-1440x900-obra-aberto.png), [14-desk-1103x848-geral-aberto.png](./critica-celular-a/14-desk-1103x848-geral-aberto.png), [15-desk-1103x848-obra-aberto.png](./critica-celular-a/15-desk-1103x848-obra-aberto.png)) idêntico ao aprovado: Modo Parede 3D na Home, Modo 2 Colunas nas obras e redimensionamento celular → desktop (`1440×900`) oculta todos os elementos `.wmf-*` (`display: none`).

---

## 6. Desempenho TraceFarm (`tracefarm-r4-rodada.mjs`) — regressão vs. ruído

1. **Execução completa (`--modo=completo`) na mesma máquina:**
   - **`286ba78` (base):** **`FINAL=PASS`** (`erros=0`), `R5 Item 3: PASS`, `Regressoes R3+R2: PASS` (`mobMorph4x: 56,2 FPS`, `p50=8,4 ms`, `max=807 ms`; `mobScroll3d4x: 78,9 FPS`).
   - **`837b247` (HEAD):** **`FINAL=FAIL`** (`erros=0`), `R5 Item 3: FAIL`, `Regressoes R3+R2: FAIL` (`mobMorph4x: 17,8 FPS`, `p50=25 ms`, `max=1896,6 ms`; `mobScroll3d4x: 53,8 FPS`).
2. **Benchmark alternado 3×3 (`837b247` vs `286ba78`) na mesma sessão (`FreeGB ≈ 2,5 GB`):**

| Rodada | `837b247` `mobMorph4x` | `837b247` `mobScroll3d4x` | `286ba78` `mobMorph4x` | `286ba78` `mobScroll3d4x` |
|---|---|---|---|---|
| 1 | `62,7 FPS` (`p50=8,4 ms`, `max=673,7 ms`) | `67,6 FPS` | `46,8 FPS` (`p50=8,4 ms`, `max=906,7 ms`) | `57,1 FPS` |
| 2 | `58,4 FPS` (`p50=8,4 ms`, `max=756,8 ms`) | `97,2 FPS` | `44,5 FPS` (`p50=16,6 ms`, `max=964,9 ms`) | `70,1 FPS` |
| 3 | `51,7 FPS` (`p50=8,4 ms`, `max=865,1 ms`) | `85,2 FPS` | `57,6 FPS` (`p50=8,4 ms`, `max=790,3 ms`) | `94,8 FPS` |
| **Mediana** | **`58,4 FPS`** (`p50=8,4 ms`) | **`85,2 FPS`** | **`46,8 FPS`** | **`70,1 FPS`** |

- **Conclusão de desempenho:** os `21,8/26,8 FPS` vistos pelo crítico anterior (e os `17,8 FPS` da rodada longa com pico isolado de `1896,6 ms`) são **ruído / contenção de RAM e CPU da máquina**, e **não regressão da branch**. A única regressão real em `tracefarm-r4-rodada.mjs` é o **CSS de `R5 Item 3`**, detalhado abaixo.

---

## 7. Defeitos encontrados (do mais grave ao menos grave)

1. **[BLOQUEANTE · Regressão em `/obras/tracefarm/` (`R5 Item 3: FAIL`)]** [`src/scripts/interface/folha-movel.ts#L19-L23`](../../../src/scripts/interface/folha-movel.ts#L19-L23), [`folha-movel.ts#L91-L93`](../../../src/scripts/interface/folha-movel.ts#L91-L93) e [`src/styles/global.css#L85`](../../../src/styles/global.css#L85)
   - **Problema:** `folha-movel.ts` injeta regras sem escopo para `header { height: 3.75rem; }` (`60 px`) e `header > div { padding-inline: 1rem; gap: .5rem; }` em todas as páginas no celular (`loadM()` roda via `navbar.ts:257` mesmo com `body > header` oculto na TraceFarm). Isso força `<header class="tf-header" id="tf-header">` para `60 px` (em vez de `--tf-header-h: 3.15rem / 3.05rem` ≈ `50 px` definidos em [`tracefarm-produto.source.css#L662`](../../../src/scripts/tracefarm-produto/tracefarm-produto.source.css#L662) e [`#L2508`](../../../src/scripts/tracefarm-produto/tracefarm-produto.source.css#L2508)) e injeta `padding-inline: 1rem` dentro de `.tf-header-inner`. Como `.tf-sticky` segue `top: var(--tf-header-h)`, `P.tf-stage`, `P.tf-eyebrow` e `P.tf-sub-kicker` (`top: 55–58 px`) ficam cobertos sob `#tf-header` (`hdrBot = 60 px`) em `320×568`, `568×320` e `360×640` (`R5 Item 3: FAIL`, enquanto `286ba78` passa `100%`).
   - **O que fazer:** Escopar todos os seletores de cabeçalho em `folha-movel.ts` (`L19–23`, `L91–93`) e `global.css` (`L85`, e idealmente `L94`) para `body > header` (mesma convenção de `tracefarm-produto.source.css:25`) ou `[data-wr-header]`.

2. **[MENOR · Duplicação visual de `CONTATO` e header não esmaecido na Home mobile com folha aberta]** [`src/scripts/interface/folha-movel.ts#L25`](../../../src/scripts/interface/folha-movel.ts#L25), [`#L39`](../../../src/scripts/interface/folha-movel.ts#L39), [`#L160`](../../../src/scripts/interface/folha-movel.ts#L160) e [`tools/gauntlet/navbar-rodada.mjs#L2001`](../../../tools/gauntlet/navbar-rodada.mjs#L2001)
   - **Problema:** Na Home (`/` sem `data-obra='1'`) em `390×844` e `320×568` com a folha aberta, `CONTATO` aparece 2× visível e interativo (no header `z-index: 39`, acima do scrim `z-index: 38`, e em `.wmf-foot`), exigindo adaptar a checagem de duplicata na Home em `navbar-rodada.mjs:2001`.
   - **O que fazer:** Decidir com o dono se `CONTATO` fica só em um lugar na Home aberta (ex.: ocultar `[data-folha-contato]` quando `header:not([data-obra='1'])`, ou colocar o scrim sobre `CONTATO` do header quando a folha modal estiver aberta).

3. **[MENOR · Semântica ARIA modal na folha/gaveta + resíduos inócuos no gate]** [`src/scripts/interface/folha-movel.ts#L142`](../../../src/scripts/interface/folha-movel.ts#L142) e [`tools/gauntlet/navbar-rodada.mjs#L886-L893`](../../../tools/gauntlet/navbar-rodada.mjs#L886-L893), [`#L1967`](../../../tools/gauntlet/navbar-rodada.mjs#L1967)
   - **Problema:** Quando aberta no celular com scrim e trava de foco `Tab`, `.wp` usa apenas `aria-label="Menu de obras"` sem `role="dialog"` / `aria-modal="true"`. No gate, `navbar-rodada.mjs:886-893` tem um laço `if (!mob)` vazio remanescente e `navbar-rodada.mjs:1967` loga `item1ReguaInfo.stContato?.nome` (`undefined`).
   - **O que fazer:** Aplicar `role="dialog"` e `aria-modal="true"` em `pnl` quando `ativo && aberto` em `folha-movel.ts` (removendo ao voltar ao desktop) e limpar as duas linhas residuais em `navbar-rodada.mjs`.
