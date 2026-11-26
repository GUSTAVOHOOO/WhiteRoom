# Linha de base — Navbar Parede Rodada 3 (Etapa 1)

- **Commit do gate restaurado:** `7154bb2` (`wip: gate volta às regras de 84c6363`; zero diff em `tools/gauntlet/` contra `84c6363`).
- **Comando:** `node tools/gauntlet/navbar-rodada.mjs` (sem flags; `totalFrames = 210`; duração `728,5 s`).
- **Resultado global:** **FAIL** (`desktop`, `r2Item2Varredura`, `r2Item3Encanto`, `r3Varredura1Grau`).
- **Build & Bytes:** `npm run check` (`19,6 s`) e `npm run build` (`22,6 s`) PASS; `totalHome3d = 284.076 B` (`+4.090 B` vs base `279.986 B`, limite `+4.096 B`, folga de `6 B`).

---

## 1. Resumo por check do gate

| Check | Resultado | Placar / Métrica |
| --- | --- | --- |
| `checkBuild` | PASS | `check=19,6s`, `build=22,6s` |
| `bytes` | PASS | `284.076 B` (`+4.090 B` / `+4.096 B`) |
| `desktop` | **FAIL** | `35/40` (`5` falhas de contraste) |
| `regraNova` | PASS | `10/10` subchecks (`1440x900`) |
| `celular` | PASS | `7/7` (`390x844` e `844x390`) |
| `r2Item1` | PASS | mira (`142 px`), régua Contato (`yaw=19`), Enter duplo |
| `r2Item2Varredura` | **FAIL** | `113/115` + `continuoOk=false` (`maxSaltoHeaderPx=587,0 px > 130 px`, `passosNaoMultiplo12=28`) |
| `r2Item3Encanto` | **FAIL** | `tamanhoV2Ok=true`, `semDuplicataOk=true`, **`paredeMaioriaOk=false` (`3/13` vs `>= 7/13`)** |
| `r2Item4CelularContato` | PASS | `topoDiretoOk`, `regua2ToquesOk`, `conviteOk` (`390x844`) |
| `r2Item5VersaoSimples` | PASS | `1440x900` (`cr=10,98`), `390x844` (`cr=10,98`), `320x568` (`cr=17,15`) |
| `r3Varredura1Grau` | **FAIL** | `493/497` (`4` falhas de contraste) |
| `r3ParedeMaioria` | PASS | `61/61` (`1440`, `1280`, `1635`) e `59/61` (`1103`) |
| `r3SaltoPorQuadro` | PASS | `maxSaltoForaDissolvePx = 6,0 px <= 8,0 px`, `swapsVisiveis = 0` (`totalFrames=210`) |
| `r3Item4SimplesSoQuarto` | PASS | `1440x900` e `390x844` |
| `r3Item6ArrastoRapido` | PASS | `SETAC² 2026` → `Contato` (`yaw=19`, `390x844`) |
| `semJsWebglPerf` | PASS | sem JS, sem WebGL, CPU 4× `p95=0,9 ms` (`211` q), parado `0` |
| `sabotagens` | PASS | `11/11` reprovações detectadas |
| `consoleLimpo` | PASS | `0` erros |

---

## 2. Passou / falhou por tela

| Tela | `desktop` | `celular` | `r2Item2Varredura` | `r2Item3Encanto` | `r2Item5Simples` | `r3Varredura1Grau` | `r3ParedeMaioria` | `r3SaltoPorQuadro` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `1440x900` | **9/11** (`2` FAIL) | — | **22/23** + `continuoOk=false` (`587 px`) | **FAIL** (`3/13` parede completa) | **1/1** PASS | **71/71** PASS | **61/61** (`79,3%` itens) | **PASS** (`5,7 px`, `23` diss.) |
| `1280x720` | 4/4 PASS *(sem pixel)* | — | — | — | — | **70/71** (`1` FAIL) | **61/61** (`76,4%` itens) | **PASS** (`6,0 px`, `28` diss.) |
| `1635x664` | **6/7** (`1` FAIL) | — | **22/23** (`1` FAIL) | — | — | **70/71** (`1` FAIL) | **61/61** (`75,1%` itens) | **PASS** (`3,9 px`, `19` diss.) |
| `1103x848` | **4/6** (`2` FAIL) | — | **23/23** PASS | — | — | **70/71** (`1` FAIL) | **59/61** (`77,0%` itens) | **PASS** (`5,4 px`, `22` diss.) |
| `1920x1080` | 4/4 PASS *(sem pixel)* | — | — | — | — | — | — | — |
| `900x460` | 4/4 PASS *(sem pixel)* | — | — | — | — | — | — | — |
| `2560x1080` | 4/4 PASS *(sem pixel)* | — | — | — | — | — | — | — |
| `390x844` (dpr 3) | — | **4/4** PASS | **23/23** PASS | — *(1 contato)* | **1/1** PASS | **71/71** PASS | — | — |
| `844x390` (dpr 3) | — | **3/3** PASS | **23/23** PASS | — | — | **70/71** (`1` FAIL) | — | — |
| `320x568` (dpr 2) | — | — | — | — | **1/1** PASS | **71/71** PASS | — | — |

*(Observação: `1920x1080`, `900x460` e `2560x1080` só executam no bloco `desktop` sem medição por pixel, totalizando 4 quadros cada; não participam da varredura de 1° nem de `r3SaltoPorQuadro`.)*

---

## 3. Lista exata de cada falha

| # | Check / Regra | Tela | Sala / Estado | Quadro / Alvo | O que colidiu / falhou |
| --- | --- | --- | --- | --- | --- |
| 1 | `desktop` — contraste pixel (`>= 7,0`) | `1440x900` | Obra `clipes` aproximada (menu fechado) | `120 ms + 2 rAF` após `aproximarObra` | Sem colisão/cruzamento (`col=[]`, `cruz=[]`), contraste **`cr = 4,39`** (elemento em dissolve de `215 ms` ainda semitransparente). |
| 2 | `desktop` — contraste pixel (`>= 7,0`) | `1440x900` | Obra `pde` aproximada (menu fechado) | `120 ms + 2 rAF` após `aproximarObra` | Sem colisão/cruzamento (`col=[]`, `cruz=[]`), contraste **`cr = 2,71`** (dissolve de `215 ms` ainda em curso). |
| 3 | `desktop` — contraste pixel (`>= 7,0`) | `1635x664` | Obra `setac2` aproximada (menu fechado) | `120 ms + 2 rAF` após `aproximarObra` | Sem colisão/cruzamento (`col=[]`, `cruz=[]`), contraste **`cr = 6,00`** (dissolve de `215 ms` ainda em curso). |
| 4 | `desktop` — contraste pixel (`>= 7,0`) | `1103x848` | Obra `clipes` aproximada (menu fechado) | `120 ms + 2 rAF` após `aproximarObra` | Sem colisão/cruzamento (`col=[]`, `cruz=[]`), contraste **`cr = 4,39`** (dissolve de `215 ms` ainda em curso). |
| 5 | `desktop` — contraste pixel (`>= 7,0`) | `1103x848` | Obra `pde` aproximada (menu fechado) | `120 ms + 2 rAF` após `aproximarObra` | Sem colisão/cruzamento (`col=[]`, `cruz=[]`), contraste **`cr = 2,68`** (dissolve de `215 ms` ainda em curso). |
| 6 | `r2Item2Varredura` — contraste pixel (`>= 7,0`) | `1440x900` | `aprox-pde-fechado` | `140 ms + 2 rAF` após `aproximarObra` | Sem colisão/cruzamento (`col=[]`, `cruz=[]`), contraste **`cr = 4,93`** (dissolve de `215 ms` ainda ativo). |
| 7 | `r2Item2Varredura` — contraste pixel (`>= 7,0`) | `1635x664` | `aprox-setac2-fechado` | `140 ms + 2 rAF` após `aproximarObra` | Sem colisão/cruzamento (`col=[]`, `cruz=[]`), contraste **`cr = 6,00`** (dissolve de `215 ms` ainda ativo). |
| 8 | `r2Item2Varredura` — `continuoOk` (`maxSaltoHeaderPx <= 130`) | `1440x900` | Quarto (varredura `-30..+30°`) | Transição entre lados do header (`OBRAS`/`CONTATO`) | Sem colisão geométrica; **`maxSaltoHeaderPx = 587,0 px`** (`> 130 px`, `passosNaoMultiplo12 = 28`). Regra da R2 incompatível com a troca por dissolve da R3. |
| 9 | `r2Item3Encanto` — `paredeMaioriaOk` (`>= 7/13` com todos os itens na parede) | `1440x900` | Quarto aberto (`yaw -30..+30°`, passo `5°`) | `10` de `13` ângulos (`paredeCount1440 = 3/13`) | Sem colisão/cruzamento; apenas `3/13` ângulos mantêm **todos** os itens na parede simultaneamente (ex.: `porta` bloqueada em `yaw <= -16°` e itens fora da janela segura vão ao piso). |
| 10 | `r3Varredura1Grau` — contraste pixel (`>= 7,0`) | `1280x720` | Quarto (menu aberto) | `yaw = -23°` | `col=[]`, `cruz=[]`, contraste **`cr = 5,24`** (`esperarYawEDissolve` de `84c6363` retorna antes do próximo rAF iniciar o dissolve e captura o texto durante fade). |
| 11 | `r3Varredura1Grau` — contraste pixel (`>= 7,0`) | `1635x664` | Quarto (menu aberto) | `yaw = -29°` | `col=[]`, `cruz=[]`, contraste **`cr = 1,41`** (captura durante fade do dissolve pela mesma corrida de `esperarYawEDissolve`). |
| 12 | `r3Varredura1Grau` — contraste pixel (`>= 7,0`) | `1103x848` | Quarto (menu aberto) | `yaw = +27°` | `col=[]`, `cruz=[]`, contraste **`cr = 1,88`** (captura durante fade do dissolve). |
| 13 | `r3Varredura1Grau` — contraste pixel (`>= 7,0`) | `844x390` | Quarto (menu aberto) | `yaw = -27°` | `col=[]`, `cruz=[]`, contraste **`cr = 5,24`** (captura durante fade do dissolve). |

---

## 4. Classificação dos 21 arquivos do commit `94894da`

| Arquivo | O que mudou | Classificação |
| --- | --- | --- |
| `src/scripts/quarto/logo-header.ts` | Junta declarações/blocos e aplica `opacity: 0` em loop nos elementos da logo. | Só encurta código |
| `src/scripts/quarto/modo-quarto.ts` | Compacta helpers/callbacks e move o lazy-load de telemetria para `ligarTelemetriaModo`. | Só encurta código |
| `src/scripts/quarto/navegacao/gestos.ts` | Substitui função local `bloqueado()` por `menuBloq()` importado de `interface.ts`. | Só encurta código |
| `src/scripts/quarto/navegacao/historico.ts` | Extrai `ehHome()`/`ligarPop()` e compacta blocos `try/catch` e condicionais. | Só encurta código |
| `src/scripts/quarto/navegacao/index.ts` | Unifica os dois ramos `st.n === 'obra'` (`porta` vs `inst`) em um bloco único. | Só encurta código |
| `src/scripts/quarto/navegacao/interface.ts` | Exporta `menuBloq()` compartilhado e torna `canvas` opcional em `noFade` para reutilizar em `pausar()`. | Só encurta código |
| `src/scripts/quarto/navegacao/teclado.ts` | Troca `emPassagem() \|\| menuAberto()` pelo helper `menuBloq()`. | Só encurta código |
| `src/scripts/quarto/quarto.ts` | Cria helper `mkMat`, remove método `redimensionar` da instância e reagrupa aquecimento. | Só encurta código |
| `src/scripts/quarto/telemetria.ts` | Recebe `ligarTelemetriaModo` (extraída de `modo-quarto.ts`) para carregar módulos de telemetria só em teste. | Só encurta código |
| `src/scripts/rotas/ciclo-pagina.ts` | Remove `TipoPagina` e compacta loops e atribuições de pré-busca/404. | Só encurta código |
| `src/scripts/rotas/palco-ciclo.ts` | Simplifica `pausarQuarto` com `?.` e unifica promessas em `garantirERetomarQuarto`. | Só encurta código |
| `src/scripts/rotas/passagem.ts` | Unifica alvo e controles extras em `animar(els, ...)` com helper `setOp`. | Só encurta código |
| `src/scripts/rotas/roteador.ts` | Converte structs em tuplas, unifica `travChave`/`matar` e remove listener capture de `[data-menu-obras] a[href]`. | **Muda comportamento** *(deixou de fechar `<details data-menu-obras>` no clique em `94894da`, reintegrado depois em `cb8c31d`)* |
| `src/scripts/splash/animacao.ts` | Substitui 10 métodos de debug/telemetria por `_d()`, remove `ultimoSombraNear` e compacta `posicionarPoseFinal`. | Só encurta código |
| `src/scripts/splash/barra.ts` | Adiciona `clrT()` e compacta callbacks/condicionais sem alterar tempos ou estado. | Só encurta código |
| `src/scripts/splash/cena/cubo.ts` | Remove `registrarNoPalco`, `cenaPalco`, `renderizar` e `redimensionar` de `criarCena` (movidos para `debug.ts`). | Só encurta código |
| `src/scripts/splash/cena/debug.ts` | Absorve `criarCena` completo com `cenaPalco`/`renderizar`/`redimensionar`, `paraSvgStringDebug` e `lerPosePecasDebug` via `_d()`. | Só encurta código |
| `src/scripts/splash/cena/linhas/index.ts` | Cria `eq16`, usa `.set()` na matriz cacheada, itera chaves em `definirEstadoAnimacao` e remove `paraSvgString`. | Só encurta código |
| `src/scripts/splash/cena/linhas/svg.ts` | Remove `paraSvgString()` (movido para `debug.ts`). | Só encurta código |
| `src/scripts/splash/cena/linhas/tipos.ts` | Remove `paraSvgString` da interface `LinhasHLR`. | Só encurta código |
| `src/scripts/splash/controlador.ts` | Troca retorno de `aguardarCancelavel` para tupla, adiciona `clr()` e compacta handlers. | Só encurta código |
