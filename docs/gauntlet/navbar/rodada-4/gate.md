# Gate da Navbar — Rodada 4 (Direção Nova)

- **Branch:** `GUSTAVOHOOO/galeria-navbar`
- **Base de código auditada:** `c13c755` (`src/` intocado nesta etapa)
- **Commit do gate:** `e0c8e7b` (`tools/gauntlet/navbar-rodada.mjs`)
- **Execução completa:** `node tools/gauntlet/navbar-rodada.mjs` (`822,2 s`, veredito global: **FAIL**, relatório bruto em [`relatorio.json`](./relatorio.json))
- **Declaração de rigor:** **Nenhuma regra fora da direção antiga foi afrouxada.** Permanecem intactos: contraste `7:1` (e `4,5:1` em `Versão simples`), detector de cruzamento com arestas/sombras 3D por pixel (`maxGrad > 16 || (span > 22 && maxGrad > 4.0)`), régua da quina `<= 1,0 px`, distância `VOLTAR ↔ logo >= 24 px`, baseline `<= 4,5 px`, alvos de toque `>= 44 px` (agora sem exceção de parede), sem caixas proibidas, cortes/overflow, orçamento de bytes (`<= +4.096 B`), desempenho CPU 4× (`p95 <= 1,0 ms`), `r3SaltoPorQuadro` (`totalFrames = 210`, `<= 8,0 px`, `swapsVisiveis = 0`), console limpo (`0` erros), todos os fluxos de celular e todas as sabotagens (`14/14 PASS`).

---

## 1. Diff de regras (antiga → nova)

### 1.1 Regras retiradas ou trocadas (exclusivamente direção antiga "itens na parede" / cabeçalho deslizante)

| Regra antiga (`84c6363`) | Por que deixa de valer (direção nova do dono, 26/11) | O que entra no lugar (`e0c8e7b`) |
| --- | --- | --- |
| **`r3ParedeMaioria`** (`olharesMaioriaParede > 30/61` e `itensParedeSoma > 152/305` com `modo === 'parede'` em `1440x900`, `1280x720`, `1635x664`, `1103x848`) | Os itens de obra não são mais projetados na parede 3D (`data-modo="parede"`); pela direção nova, ficam sempre em 2 colunas laterais fixas (`data-modo="coluna"`). | **`r4ListaColunas`** nas 8 telas `>= 600 px`: 4 itens sempre em no máximo 2 valores fixos de `x` (`±1 px`), mesma altura e alinhamento entre lados, `<= 1` troca de lado por mudança de obra e zero sobreposição com a vitrine em foco. |
| **`r2Item3Encanto`** — sub-regras **`paredeMaioriaOk`** (`paredeCount1440 >= 7/13` com todos na parede) e **`tamanhoV2Ok`** (`h >= 30 px` de texto projetado na parede v2). *(Sub-regra `semDuplicataOk` em `390x844` **preservada**.)* | O texto grande projetado na parede (`1.1875rem` / `alturaMundo=0.1`, `h >= 30 px`) foi substituído pelos itens de coluna lateral (`0.8125rem` = `13 px`, `h ≈ 17 px`, alvo clicável `44 px`). A checagem de duplicata de `CONTATO` no `390x844` não depende da parede e foi mantida. | **`r2Item3ColunaSemDuplicata`**: verifica legibilidade da coluna (`modo === 'coluna'`, `fontSize >= 12 px`, `w >= 68/72 px`, `h >= 12 px` em TraceFarm e SETAC²) **+** `semDuplicataOk` (`contatosVis390Aberto === 1`). **Sabotagem 7** atualizada para validar que `fontSize = 8px` continua reprovando nesta regra. |
| **`auditarEstado.paredeUniformeOk`** (uniformidade de `alturaMundo` e `yMundo` quando `modo === 'parede'`) + exceção `it.modo !== 'parede'` em `alvosPequenos` | Não existem mais itens `modo === 'parede'`; a regra havia virado código morto e a exceção de alvo `44 px` só existia para texto na parede. | **`auditarEstado.colunaUniformeOk`**: em todo quadro com `modo === 'coluna'`, exige mesmo `left` (`±1 px`), mesmo `textRect.left` (`±1 px`), mesma altura de linha (`±1 px`) e passo vertical uniforme e crescente (`±1 px`). Exceção em `alvosPequenos` removida: **todos** os itens devem ter `>= 44 px`. |
| **`r2Item2Varredura.continuoOk`** (`maxSaltoHeaderPx <= 130 px` e `passosNaoMultiplo12 > 0`) | O cabeçalho não desliza mais para desviar de arestas; na direção nova o cabeçalho é absolutamente fixo (`salto = 0 px`). | **Endurecida** para **`cabecalhoSaltoZeroOk`** (`maxSaltoHeaderPx <= 0,05 px`, i.e., `0,0 px`) em `r2Item2Varredura`, **+** **`maxSaltoHeaderSweepPx <= 0,05 px`** durante os 210 quadros rAF de `r3SaltoPorQuadro`, **+** **`r4CabecalhoFixo`** em todas as 10 telas. |

### 1.2 Regras novas acrescentadas para a direção nova

1. **`r4CabecalhoFixo`** (todas as 10 telas: `1440x900`, `1635x664`, `1103x848`, `1920x1080`, `1280x720`, `900x460`, `2560x1080`, `844x390`, `390x844`, `320x568`):
   - Amostra 19 estados por tela: Home fechado, Home aberto, Home `yaw = -30°, -20°, -10°, 0°, +10°, +20°, +30°`, 4 obras (`tracefarm`, `clipes`, `pde`, `setac2`) fechado/aberto e `porta` fechado/aberto.
   - Exige posição idêntica (`dx <= 1,0 px`, `dy <= 1,0 px`) de `logo`, `OBRAS`, `CONTATO` (em `>= 360 px`) e `VOLTAR` (inclusive caixa reservada na Home), ordem esquerda→direita idêntica e sem sobreposição (`logo < OBRAS < CONTATO < VOLTAR` em `>= 600 px`; `logo < OBRAS < CONTATO` em `390x844`; `logo < OBRAS` em `320x568`), e salto máximo do cabeçalho `= 0 px` (`<= 0,05 px`).
2. **`r4ListaColunas`** (8 telas `>= 600 px`: 7 desktop + `844x390` paisagem):
   - Exige exatamente 4 itens `modo === 'coluna'` em todos os estados abertos, sempre em no máximo 2 valores fixos de `x` (`±1 px`, esquerda `< w/2` e direita `> w/2`).
   - Exige mesma altura (`dyTopPx <= 1,0 px`, `dyBotPx <= 1,0 px`) e mesmo alinhamento à esquerda (`dAlignPx <= 1,0 px`) entre esquerda e direita.
   - Exige que nenhum item cubra a `bboxTela` real (projetada pela câmera Three.js em `__wrVitrines.medirChegada()`) da vitrine em foco (`areaInter <= 1 px²`).
   - Executa 5 transições animadas (`home -> tracefarm -> clipes -> pde -> setac2 -> home`) monitoradas por rAF + `380 ms` de assentamento e exige **no máximo 1 troca de lado por mudança de obra** (`maxTrocasPorMudanca <= 1`).
3. **`r4VersaoSimples`** (todas as 10 telas × 19 estados):
   - Exige visibilidade no Quarto, ausência de corte interno (`scrollWidth <= clientWidth + 1`, `scrollHeight <= clientHeight + 1`), caixa e texto 100% dentro de `[0..w] × [0..h]`, e **recuo seguro** em todas as 4 bordas (`>= 12 px` em `>= 600 px`; `>= 8 px` texto / `>= 6 px` caixa em `< 600 px`), além de posição fixa (`±1 px`) em telas `>= 600 px`.
4. **Novas sabotagens (`14/14` total, preservando `Sab 1..11`):**
   - **Sab 12:** desloca `OBRAS` em `+3 px` → detector de cabeçalho fixo (`±1 px`) reprova.
   - **Sab 13:** move item da coluna sobre a `bboxTela` da vitrine em foco → `verificarColunaEstado` reprova (`cobreVitrine = true`).
   - **Sab 14:** encosta `Versão simples` em `left: 2px` (`< 12 px`) → `verificarVersaoSimplesRecuo` reprova.

---

## 2. Resultado global por suíte (`822,2 s`)

| Suíte | Status | Resumo |
| --- | --- | --- |
| `checkBuild` | **PASS** | `npm run check` (`0` erros) + `npm run build` OK |
| `bytes` | **PASS** | `281.954 B` (`+1.968 B <= +4.096 B`) |
| `regraNova` | **PASS** | 9/9 interações mouse/teclado/vitrine/porta/Exposição |
| `r2Item1` | **PASS** | Mira (`op=1`, `559 px`), régua Contato, Enter duplo |
| `r2Item3ColunaSemDuplicata` | **PASS** | `tf=99×17` (`13 px`), `setac=103×17` (`13 px`), `contatos390=1` |
| `r2Item4CelularContato` | **PASS** | Topo direto + régua 2 toques + convite |
| `r2Item5VersaoSimples` | **PASS** | `1440x900`, `390x844`, `320x568` (estado inicial) |
| `r3SaltoPorQuadro` | **PASS** | `maxForaDissolve = 0,0 px <= 8,0 px`, `maxHeader = 0,0 px`, `swapsVisiveis = 0`, `4` dissolves/tela (`totalFrames = 210`) |
| `r3Item4SimplesSoQuarto` | **PASS** | Visível na Home, oculta em `/obras/*` e `/contato/` |
| `r3Item6ArrastoRapido` | **PASS** | `54 px / 30 ms`: `SETAC² 2026` → `Contato` (`yaw=19°`) |
| `r4CabecalhoFixo` | **PASS** | **10/10 telas** (`dx=0`, `dy=0`, `maxSaltoCabPx=0,0 px`) |
| `semJsWebglPerf` | **PASS** | Sem JS, sem WebGL, CPU 4× `p95 = 0,5 ms <= 1,0 ms`, parado `0` chamadas |
| `sabotagens` | **PASS** | **14/14** sabotagens reprovadas pelo gate |
| `consoleLimpo` | **PASS** | `0` erros de console/pageerror |
| `desktop` | **FAIL** | `24/40` PASS (16 falhas: cruzamento 3D + 1 contraste `< 7:1`) |
| `celular` | **FAIL** | `4/7` PASS (`390x844` `4/4` PASS; `844x390` `0/3` FAIL por cruzamento 3D) |
| `r2Item2Varredura` | **FAIL** | `35/115` PASS (`maxSaltoHeaderPx = 0,0 px` PASS; 80 falhas por cruzamento 3D / contraste) |
| `r3Varredura1Grau` | **FAIL** | `160/497` PASS nos 7 viewports (cruzamento 3D + contraste `< 7:1` em `844x390`) |
| `r4ListaColunas` | **FAIL** | **0/8 telas** — `2` colunas fixas, altura/alinhamento `0 px` e `0` cobertura de vitrine passam, mas `maxTrocasPorMudanca = 2` (oscilação durante voo) |
| `r4VersaoSimples` | **FAIL** | **9/10 telas** PASS; falha em `320x568` (cortada `10 px` fora da borda direita em `porta` e `bottom = 2 px` nas obras) |

---

## 3. Tabela Passou / Falhou por tela

| Tela | `desktop` | `celular` | `r2Item2` (`5°`+aprox) | `r3Var1°` (`1°`+aprox) | `r3Salto` (`210q`) | `r4Cabecalho` (`±1px / 0px`) | `r4Colunas` (`2 cols / <=1 troca`) | `r4Simples` (inteira+recuo) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **`1440x900`** | **FAIL** (2/11) | — | **FAIL** | **FAIL** (11/71) | **PASS** (`0/0 px`) | **PASS** (`0 px`) | **FAIL** (`xs=[36,1234]`, `maxTrocas=2`) | **PASS** (`dx=0,dy=0`) |
| **`1635x664`** | **FAIL** (4/7) | — | **FAIL** | **FAIL** (6/71) | **PASS** (`0/0 px`) | **PASS** (`0 px`) | **FAIL** (`xs=[41,1424]`, `maxTrocas=2`) | **PASS** (`dx=0,dy=0`) |
| **`1103x848`** | **FAIL** (2/6) | — | **FAIL** | **FAIL** (6/71) | **PASS** (`0/0 px`) | **PASS** (`0 px`) | **FAIL** (`xs=[28,905]`, `maxTrocas=2`) | **PASS** (`dx=0,dy=0`) |
| **`1920x1080`** | **PASS** (4/4)* | — | — | — | — | **PASS** (`0 px`) | **FAIL** (`xs=[48,1702]`, `maxTrocas=2`) | **PASS** (`dx=0,dy=0`) |
| **`1280x720`** | **PASS** (4/4)* | — | — | **FAIL** (7/71) | **PASS** (`0/0 px`) | **PASS** (`0 px`) | **FAIL** (`xs=[32,1078]`, `maxTrocas=2`) | **PASS** (`dx=0,dy=0`) |
| **`900x460`** | **PASS** (4/4)* | — | — | — | — | **PASS** (`0 px`) | **FAIL** (`xs=[24,706]`, `maxTrocas=2`) | **PASS** (`dx=0,dy=0`) |
| **`2560x1080`** | **PASS** (4/4)* | — | — | — | — | **PASS** (`0 px`) | **FAIL** (`xs=[48,2342]`, `maxTrocas=2`) | **PASS** (`dx=0,dy=0`) |
| **`844x390`** | — | **FAIL** (0/3) | **FAIL** | **FAIL** (3/71) | — | **PASS** (`0 px`) | **FAIL** (`xs=[24,650]`, `maxTrocas=2`) | **PASS** (`dx=0,dy=0`) |
| **`390x844`** | — | **PASS** (4/4) | **FAIL** | **FAIL** (65/71) | — | **PASS** (`0 px`) | — *(piso `<600px`)* | **PASS** (`dx=0,dy=12`) |
| **`320x568`** | — | — | — | **FAIL** (67/71) | — | **PASS** (`0 px`) | — *(piso `<600px`)* | **FAIL** (`porta` fora `-10 px`, obras `b=2 px`) |

*\*Nos 4 viewports `full: false` (`1920x1080`, `1280x720`, `900x460`, `2560x1080`), o bloco `desktop` roda sem medição de pixel (`medirPixel: false`).*

---

## 4. Defeitos reais que sobram (para a próxima etapa)

Todos os defeitos abaixo foram confirmados na execução completa com `0` erros de console, `0` colisões de UI (`col=[]`), `0` alvos pequenos (`alv=[]`), `0` caixas proibidas (`cx=[]`) e `colunaUniformeOk = true`.

### Defeito 1 — Oscilação dupla de lado da coluna durante mudança animada de obra (`r4ListaColunas`)
- **Regra:** `r4ListaColunas` (`<= 1` troca de lado por mudança de obra)
- **Telas:** Todas as 8 telas `>= 600 px` (`1440x900`, `1635x664`, `1103x848`, `1920x1080`, `1280x720`, `900x460`, `2560x1080`, `844x390`)
- **Quadros:**
  - `setac2 -> home`: `trocas = 2 (R -> L -> R)` em todas as 8 telas.
  - `pde -> setac2`: `trocas = 2 (R -> L -> R)` em `1440x900` e `1103x848`.
  - `clipes -> pde`: `trocas = 2 (L -> R -> L)` em `1920x1080`, `2560x1080` e `844x390`.
- **Causa:** Em `src/scripts/interface/navbar.ts`, `upd()` continua recalculando `scoreL`/`scoreR` e disparando `go(sCol, des, ...)` durante os quadros intermediários da viagem de câmera (`emV === true`); ao atravessar outras vitrines/arestas no trajeto, a coluna troca de lado no meio do voo e volta ao lado original ao chegar.

### Defeito 2 — `Versão simples` cortada fora da tela e sem recuo seguro em `320x568` (`r4VersaoSimples`)
- **Regra:** `r4VersaoSimples` (sempre inteira dentro da tela e recuo seguro `>= 6 px` caixa / `>= 8 px` texto em `< 600 px`)
- **Tela:** `320x568`
- **Quadros:**
  - `obra-porta-f` e `obra-porta-a`: caixa em `(l=258, t=60, r=330, b=104)` — **10 px cortada fora da borda direita** (`330 > 320`).
  - `obra-tracefarm-f/a`, `obra-clipes-f/a`, `obra-pde-f/a`, `obra-setac2-f/a`: `bottom = 2,0 px` (`recuo-caixa < 6 px`) e recuo inferior do texto `6,0 px < 8 px`.
- **Causa:** Regras legadas de `< 360 px` em `src/scripts/interface/regua-movel.ts`: `[data-obra='1'] .ws` fixa `inset: auto auto 2px 182px; width: 72px` (encostando na borda inferior) e `sk === 'P'` aplica `translate3d(76px, -462px, 0)`, somando `182 + 76 + 72 = 330 px > 320 px` na aproximação da porta.

### Defeito 3 — Contraste abaixo de `7:1` em telas estreitas/baixas com menu aberto (`desktop`, `r3Varredura1Grau`)
- **Regra:** Contraste por pixel `>= 7,0`
- **Telas e quadros:**
  - `1103x848:aberto` (`desktop`): `cr = 5,60 < 7,0`.
  - `844x390:y-25`, `y-24`, `y-23`, `y-22`, `y-21` (`r3Varredura1Grau`): `cr = 6,02..6,04 < 7,0`.
- **Causa:** Com menu aberto na Home em telas mais estreitas/baixas, quando há vitrines próximas às bordas laterais, itens da coluna lateral caem sobre a borda/vidro acinzentado de uma vitrine não focada, reduzindo o contraste de luminância real abaixo de `7:1`.

### Defeito 4 — Cruzamento de pixels com arestas/sombras 3D no cabeçalho fixo, na coluna lateral e em `Versão simples` (`desktop`, `celular`, `r2Item2Varredura`, `r3Varredura1Grau`)
- **Regra:** `pixel.cruzaAresta` (`maxGrad > 16 || (span > 22 && maxGrad > 4.0)`) — preservada intacta sem afrouxamento.
- **Telas e quadros:**
  - **Cabeçalho fixo (`OBRAS`, `CONTATO`, `VOLTAR`) sobre quina/teto/moldura/vitrine:**
    - `1440x900`: `chegada`, `aberto`, `apontado-tracefarm`, `volta-quarto`, `obra-tracefarm` (`OBRAS g=99`), `obra-clipes` (`OBRAS g=102,9`, `CONTATO g=110,2`, `VOLTAR g=54,6`), `obra-pde` (`OBRAS g=52,7`), `extremo-esq` (`OBRAS g=79,1`, `CONTATO g=31,1`), além de 60/71 quadros em `r3Varredura1Grau` (`11/71 PASS`).
    - `1635x664`: `obra-tracefarm` (`VOLTAR g=57,4`), `obra-clipes` (`OBRAS g=110,2`), `obra-pde` (`CONTATO g=4,4, s=34,4`), e `65/71` quadros em `r3Varredura1Grau` (`6/71 PASS`).
    - `1103x848`: `chegada`, `aberto`, `obra-tracefarm` (`OBRAS g=91,8..99`), `obra-clipes` (`CONTATO g=110,2`), e `65/71` quadros em `r3Varredura1Grau` (`6/71 PASS`).
    - `1280x720`: `64/71` quadros em `r3Varredura1Grau` (`7/71 PASS`).
    - `844x390`: `chegada`, `aberto`, `obra-tracefarm` (`celular` `0/3`), e `68/71` quadros em `r3Varredura1Grau` (`3/71 PASS`).
    - `390x844`: `aprox-clipes-f/a` (`OBRAS g=66,1`, `CONTATO g=67,9`) e `aprox-pde-f/a` (`OBRAS g=71,2`) (`65/71 PASS`).
    - `320x568`: `aprox-pde-f/a` (`OBRAS g=49,7`) e `aprox-setac2-f/a` (`OBRAS g=84,7`) (`67/71 PASS`).
  - **Coluna lateral (`.wi`) sobre quinas verticais, sombras e vitrines vizinhas:**
    - `1440x900:aberto` e `y-20..y20`, `1103x848:aberto` e `y-30..y-28`, `1280x720:y-30`, `1635x664:y-30..y-28`, `844x390:aberto` e `y-30..y-28` (`item:*` cruzando aresta/sombra com `g=5,7..119,8`, `s=33,7..135,7`), além de `390x844:aprox-porta-a` (`item:clipes g=21,1`, `item:setac2 g=24,7`).
  - **`Versão simples` (`.ws`) sobre aresta do piso/batente:**
    - `1440x900:obra-setac2` (`SIMPLES g=4,4, s=43,8`), `1440x900:yaw10..20` (`g=34,4..89,7`), `844x390:chegada/aberto` (`g=36,2, s=45,5`), `390x844:aprox-porta-f/a` (`g=73,6, s=72,5`).
- **Causa:** Na direção nova, o cabeçalho e `Versão simples` ficam em posições fixas e a coluna lateral ocupa uma de duas posições laterais fixas (`xL`/`xR`) sem faixa/fundo ou desvio de quinas; sempre que uma aresta da sala, batente da porta, moldura da janela, sombra dura ou vitrine não focada passa atrás dessas regiões fixas, o detector de cruzamento por pixel acusa `cruzaAresta = true`.
