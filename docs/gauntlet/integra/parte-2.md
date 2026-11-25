# Integração Fase 3, Parte 2 — Navegação (Q4) + Rotas (Q5) sobre a Home Junta

- **Branch:** `GUSTAVOHOOO/galeria-integra` (base parte 1: `04dde46`)
- **Merge:** `50a4942` (`git merge --no-ff GUSTAVOHOOO/galeria-q4-navegacao`, `5448713`)
- **Ligação Q4 ↔ Q5 (1 commit):** `09fddc4` (`src/scripts/splash/controlador.ts`)
- **Consertos da ligação (1 commit por defeito, provados antes/depois em `tools/gauntlet/integra-rodada.mjs`):**
  1. `68aab1f` — `fix(integra): mantem NavegacaoQuarto em Base e liga controle ocioso no link direto`
  2. `b7136e4` — `fix(integra): trava gestos e popstate da Q4 durante Passagem e reconcilia historico na volta`
  3. `803ba5a` — `fix(integra): esmaece controles da Q4 sincronizados com header e canvas na Passagem`
  4. `df3dba0` — `fix(integra): sincroniza barra movel antes da area util ao retomar pose em retrato`
- **Gate novo:** `16a89e1` (`tools/gauntlet/integra-rodada.mjs`)
- **Porta isolada:** `4431`
- **Fora de escopo (intocados):** câmera, ritmo, materiais, vitrines e consertos pendentes da Q24 (`X4000` e peso extra de `modo-quarto`).

---

## 1. Conflitos de merge e comportamentos preservados

### Conflitos textuais de git (2 arquivos)

1. **`src/pages/index.astro`**
   - **Lado `HEAD` (`04dde46` / Q5):** lista estática de Obras vinda de `OBRAS_LANCAMENTO` (`src/data/obras.ts`) com links `<a href={obra.url} data-obra-link={obra.id}>`, sem `getCollection` nem `Image`.
   - **Lado `5448713` (Q4):** adicionava `<NavegacaoQuarto />` no frontmatter e no corpo, mas ainda carregava imports antigos (`Image`, `getCollection`) da base `0981091`.
   - **Resolução:** mantidos os dados/links da Q5 (`OBRAS_LANCAMENTO`) + `<NavegacaoQuarto />` da Q4 (removendo os dois imports mortos). Posteriormente, no Defeito 1 (`68aab1f`), `<NavegacaoQuarto />` subiu para `src/layouts/Base.astro` para existir também ao voltar de um link direto em `/obras/<slug>/`.
2. **`src/scripts/quarto/modo-quarto.ts`**
   - **Bloco 1 (`notificarConclusao`):** `HEAD` chamava `desregistrarPausa()` (limpeza de `__wrEncerrarEntradaQuarto` da parte 1, `98d6611`); `5448713` chamava `iniciarNav()` (início da Q4 no fim da chegada). **Resolução:** preservadas ambas as chamadas (`desregistrarPausa(); iniciarNav();`), e também adicionado `desregistrarPausa()` em `limparModo()`.
   - **Bloco 2 (ouvintes de entrada):** `HEAD` mantinha referências manuais `onVisibilityChangeEntrada`/`onPageShowEntrada`; `5448713` substituiu-as por `acEnt: AbortController` cujo `pageshow` já chama `finalizarEntrada()` → `notificarConclusao()` (executando `desregistrarPausa()` + `iniciarNav()`). **Resolução:** mantido `acEnt` da Q4 com limpeza completa dos dois lados.

### Auto-merges verificados (2 arquivos)
- `src/scripts/quarto/quarto.ts` e `src/scripts/quarto/vitrines/index.ts`: auto-merge limpo mantendo `parametrosNavegacao`, `definirOuvintePosSincronizacao`, `definirAoDestruir`, `definirDestaque` e `reconectarListaObras` da Q4 sobre as melhorias de Q24/Q23/Q5.

---

## 2. Ligação (`09fddc4`) e 4 defeitos da junção provados antes/depois

Na ligação inicial (`09fddc4`), `src/scripts/splash/controlador.ts` passou `aoEntrar: (obra) => entrarNaObra(obra)`, `aoEnquadrar: (obra) => prebuscarObra(obra)` e registrou `registrarControlavelQuarto({ pausar, retomar })` nas três entradas de `iniciarModoQuarto` (`wrVoltaSemSplash`, `?quarto=parado` e `entregarParaQuarto`).

Rodando `tools/gauntlet/integra-rodada.mjs` sobre `09fddc4` **antes** dos consertos, 4 defeitos exclusivos da junção reprovaram e foram corrigidos com 1 commit cada:

| # | Defeito da junção | Caso no gate `integra-rodada.mjs` | Antes (`09fddc4`) | Depois (commit) |
|---|---|---|---|---|
| 1 | Link direto para `/obras/<slug>/` → voltar a `/` deixava o Quarto sem `[data-quarto-nav]` no DOM e sem `ControladorModoQuarto` registrado em `prepararQuartoOcioso()` | `c1` (`linkDireto`) | **FAIL** (`temNavDom: false`, `navEstado: null`, `aproximou: false`, `entrou: false`) | **PASS** (`68aab1f`: `temNavDom: true`, `navEstado: "pronta"`, `splashExec: 0`, `aproximou: true`, `entrou: true`) |
| 2 | Gestos/Esc da Q4 ficavam ativos nos 420 ms de saída e 360 ms de volta da Passagem; `popstate` em `/obras/<slug>/` corrompia `nivel` no `Avançar`; `abort` 3 ms antes de `traverse` chamava `repQ()` sobre `/obras/...` e disparava viagem fantasma no cancelamento | `d` (`gestosPassagem...`), `c3` (`avancar`), `c6` (`cancelarNoMeio`) | **FAIL** (`d`: timeout por Esc sequestrando Passagem; `c3`: `back2` voltou em `quarto` apesar de `history.state` ser `obra: setac2`; `c6`: `emViagem: true` bloqueava reentrada após cancelar ida) | **PASS** (`b7136e4`: `deltaIda: 0`, `deltaExp: 0`, `deltaParado: 0`, `c3` e `c6` `cancelIda`/`cancelVolta` 100% verdes) |
| 3 | Botão Voltar (e barra móvel) da Q4 não esmaecia sincronizado com `<header>` e `<canvas>` na Passagem | `e` (`voltarHeaderTransparenteETroca`) nos 3 tamanhos | **FAIL** (`interIda: 0`, `travadoIda: true`, `interVolta: 0`, `saltoVolta: true` em `1440×900`, `390×844` e `844×390`) | **PASS** (`803ba5a`: `26–27` quadros intermediários na ida e `20–23` na volta nos 3 tamanhos, `travadoIda: false`, `saltoVolta: false`, `btnInlineOp: ""`, `hdrStyle: null`) |
| 4 | Em retrato `390×844`, `reaplicar()` calculava `poseCache` antes de `syncUi()` reexibir `[data-nav-barra-movel]`, caindo no fallback `72 px` em vez de `58 px` (`46 + 12`) e deslocando a câmera na volta | `a` (`390×844` `distPose`) | **FAIL** (`distPose: 0.00441 u`, `y: -0.31130 -> -0.31571`) | **PASS** (`df3dba0`: `distPose: 0` exato bit a bit) |

---

## 3. Tabela de prova dos itens a–f (`tools/gauntlet/integra-rodada.mjs` em `16a89e1`)

Executado em build de produção (`16a89e1`, porta `4431`, Playwright `channel: 'chrome'`, `--use-angle=d3d11`, `waitUntil: 'load'`, RAM livre `3,42 GB`):

| Item | Resultado | Evidência medida |
|---|---|---|
| **a. Níveis e volta (`1440×900`, `390×844 dpr 3`, `844×390 dpr 3`)** | **PASS** | Nos 3 tamanhos: aproximar `tracefarm` → pré-busca `["tracefarm"]` → entrar `/obras/tracefarm/` (`ctxId: 1`) → voltar 1× reaparece no Quarto com `tracefarm` aproximada (`distPose: 0` nos 3 tamanhos, foco em `tracefarm`, `0` repetições de splash) → voltar 2× vai ao Quarto livre (`nivel: "quarto"`, `voltarVis: "0"`) → voltar 3× sai do site (`/bf-outro/`). |
| **b. 20 idas e voltas com navegação viva (`1440×900`)** | **PASS** | `20/20` ciclos sem falhas (`falhasVolta: 0`); ouvintes estáveis (`win 25→25`, `doc 2→2`, `sup 5→5`, `lista 3→3`); WebGL estável (`contextoId: 1`, `perdasContexto: 0`, `geometries 43→43`, `textures 7→7`, `programs 17→17`); heap `+0,35 MB`; teclado (Enter/Esc/setas), lista e foco no item certo após cada volta. |
| **c. Fluxos cruzados e bordas (9 subcasos)** | **PASS** (`9/9`) | `c1` link direto `/obras/tracefarm/` → `/` sem splash (`splashExec: 0`), nav viva (`navEstado: "pronta"`), aproxima e entra em `pde`; `c2` recarregar aproximado reabre em `quarto`; `c3` avançar (`fwd1`/`fwd2`/`fwd3`) preserva níveis; `c4` clique duplo em Obras diferentes termina na última (`clipes` no Quarto, `/obras/pde/` na rota); `c5` Esc recua 1 nível por vez (`/obras/setac2/` → `setac2` aproximada → `quarto` livre com foco em `setac2` → permanece no Quarto); `c6` cancelar ida e cancelar volta no meio deixam página montada, não `inert`, opacidade `1` e interação viva; `c7` `bfcache` (`persisted: 1`, `splashExec: 1`, Esc pós-bfcache funciona); `c8` aba oculta na Exposição (`0` desenhos `126→126`, volta intacta); `c9` rotação `390×844 → 844×390` na Exposição e volta ao Quarto (`canvas 844×390`, barra atracada `x=12`, header `padding-left: 50px`, overlap `0`). |
| **d. Gestos na Passagem e Exposição + 0 desenhos/s** | **PASS** | Durante Passagem de saída: `navAtiva: false`, `navEmViagem: false`, `deltaIda: 0` desenhos; com Exposição aberta (600 ms + ponteiro/roda/teclado): `pausado: true`, `navAtiva: false`, `deltaExp: 0`; durante Passagem de volta: `navAtiva: false`, `obraAtual: "tracefarm"` preservada; parado no Quarto (600 ms): `deltaParado: 0`. |
| **e. Botão Voltar + header transparente + esmaecimento (`3` tamanhos)** | **PASS** | Header `rgba(0, 0, 0, 0)` e sobreposição `0 px²` entre `[data-nav-voltar]` e logo/nome nos 3 tamanhos (`1440×900`: link `232..377` vs voltar `1130..1208`; `390×844`: `24..169` vs `288..366`; `844×390`: `50..195` vs `742..820`). Esmaecimento sincronizado na ida (`27` quadros intermediários) e volta (`23` quadros intermediários), `travadoIda: false`, `saltoVolta: false`, inline limpo ao repousar. |
| **f. Sem Navigation API e sem JS** | **PASS** | Sem Navigation API (`modo: "carga"`): home roda splash (`1`), entra em `/obras/tracefarm/`, volta a `/` sem splash (`puladaPorVolta: true`, `splashExec: 0`, `navAtiva: "1"`). Sem JS: `h1` `WhiteRoom`, `4` links de Obra, `[data-quarto-nav]` oculto (`display: none`), navegação completa `/` → `/obras/tracefarm/` → `/`. |
| **Console** | **PASS** | `0` erros de console, `0` `pageerror`. |

---

## 4. Tabela de gates rodados um de cada vez (porta `4431`)

| Gate | Resultado | Reprovações | Origem (já existia em `04dde46`, `5448713` ou novo?) | Observações |
|---|---|---|---|---|
| `npm run check` | **PASS** | — | — | `0` erros, `0` avisos, `9` hints (`130` arquivos). |
| `npm run build` | **PASS** | — | — | `7` páginas estáticas geradas em `2,27 s`. |
| **`integra`** (`integra-rodada.mjs`) | **PASS** (`6/6`) | — | — | Itens `a`–`f` + console limpo + 4 capturas em `C:/Users/Windows 11/Documents/WhiteRoom/ideias/integra/`. |
| **`q4`** (`q4-rodada.mjs`) | **FAIL** (`8/14` PASS) | `checkBuildConsole` (6 avisos `X4000`); `chegadaIdenticaEPuloToque` (`diffFim 0,4951% / 0,086%` vs `0981091`); `bytesHomeAte12KbGz` & `bytesHomeFolga1KbGz` (`+25.258 B > 12.288 B`); `acessibilidade` e `correcoesCriticoR2` (`c3`, `c4`, `c5`) | `X4000`, diff da chegada vs `0981091` e peso de `modo-quarto` (`c5`): **já na `04dde46`** (Q24 + header transparente Q23). Teto de `12 KB`: **somatório Q24+Q5+Q4** contra teto isolado da Q4. `acessibilidade` e `R2 c3/c4`: **seletor pré-Q5 no script `q4-rodada.mjs`** (busca `[data-obra-botao]` / `tag === 'BUTTON'`, mas a Q5 em `04dde46` trocou os itens estáticos por `<a data-obra-link>` — no próprio JSON, `c3` retornou foco em `tag: "A"`, `obraFocada: "tracefarm"`, `etiquetaVisivel: true`!). | Passaram integralmente: `viagens4e7Nos3Tamanhos` (`folgaMin 0,407 m`, `margem 6,5%`, `ang 0,000°`), `gestosHistoricoRotacaoAba` (`back 10/10`, `40ev`, `mob`), `paradoZeroGlCpu4x50Viagens` (`parado 0/0`, `GL 0`, `pior4x 25 ms`, `mem50 42→42 / 7→7 / 17→17`), `sabotagens4de4`, `correcoesCriticoR3` (`3/3`), `controle47877f8` (`5/5`), `controleB927ba2` (`3/3`), `artefatos 4,81 MB`. |
| **`q5`** (`q5-rodada.mjs`) | **FAIL** (`6/11` PASS) | `checkBuildBytes` (`total +8.403 B > 8.192 B`); `vinteIdasEVoltas` desktop (`ida-1` frio `166,4 ms`, med `8,3 ms`, p95 `8,4 ms`; mobile **PASS** `58,2 ms`); `canvasDepoisDaVolta` (`diff 0,31–1,34%`); `headerPassagemSemSalto` (`atual` **PASS** `0 px`, `antesReprovou` `mutou: false`); `sabotagens` (`sab1/3/4 mutou: false`) | `checkBuildBytes` e pico frio `ida-1`: **já na `04dde46`** (Q24 + shader frio do Chrome em `BrowserRasterWorker`). `canvasDepoisDaVolta` (`1,34%`): **efeito esperado da junção Q4+Q5** — ao voltar para `/`, Q5 foca `a[data-obra-link="tracefarm"]` e Q4 destaca a Vitrine focada em 3D (`+0,34` de luz própria). `antesReprovou` e `sabotagens` (`mutou: false`): **regex do script antigo `q5-rodada.mjs`** não achou os trechos após Vite extrair `rotas.*.js` de `Base.*.js` e após `animar(el, extras)` do Defeito 3 (não são regressões de produto). | Passaram integralmente: `cancelamentosEBordas` (`15/15`), `splashEModoSemApi`, `linkDireto3GLento` (`h1 672 ms` vs `three 2261 ms`, `volta1x 16,7 ms`), `seguranca404`, `semJsESemWebGL`, `headerPassagemSemSalto.atual` (`0 px` em `1440×900` e `844×390`), `consoleLimpo` (`0` erros), `artefatos 0,34 MB`. |
| **`q23`** (`q23-rodada.mjs`) | **FAIL** (timeout `900 s` no Gate 6) | Gate 1 `cpu4x` (`91,5 ms` desk `>50=4`, `99,9 ms` mob `>50=6`); Gate 5 `exceções=13/14`; timeout global `900 s` no Gate 6 | Timeout de `900 s` e `X4000`: **já na `04dde46`**. Gate 1 `cpu4x` (`91,5 / 99,9 ms`): **já existia na `5448713`** (Q4 importa `navegacao.js` em `t = 2,60 s` e executa `iniciarNav()` + `poseCache` das 4 Vitrines em `t = 4,34 s`, ainda dentro da janela `2,55–4,40 s` do Gate 1 da `q23`, que a Q4 não rodava). | Passaram na rodada: Gate 1 `1×` (`16,8 ms` desk / `41,6 ms` mob), Gate 2 (`GL 0/0`, `83/83`, `t=0 0%/0%`), Gate 3 (`2,14 sRGB` vs `45,14`), Gate 4 (`passaporte PASS`), Gate 5 `parado 0/0`, `mem10`, `a11yUnica`, `futuras`. |
| **`q3`** (`q3-rodada.mjs`) | **FAIL** (`10/12` PASS) | `checkBuildConsole` (avisos `X4000`); `telemetriaSobDemanda` (`modo-quarto 43.630 → 48.101 B`, `+4.471 B`) | **Já na `04dde46`** (`X4000` e `+3.153 B` da Q24 em `modo-quarto`; mais `+1.318 B` da integração Q4/`iniciarPausado`). | Passaram `10/12`: visibilidade (`TF 221,6 px`, `ocl 4,5%`, `WR 63,8%`), luminância (`spread 7,8%`), `manchasFora 0%`, custo (`41 dc / 9478 tris / 0,29 ms`), `entradaT0 0%/0%`, `0` compilações, `parado/mem20x 42→42 / 7→7 / 17→17`, `sabotagens 5/5`, `nomesEmHtml`, `artefatos 4,78 MB`. |

---

## 5. Orçamento de bytes (gzip nível 9, build `16a89e1`)

### Inventário exato dos artefatos de `dist/`

| Pacote / Página | Arquivos incluídos | Raw | Gzip lv 9 | Base `0981091` | Delta vs `0981091` |
|---|---|---:|---:|---:|---:|
| **Home crítico (real)** | `index.html` (`5.982`) + `Base.css` (`5.356`) + `Base.js` (`64`) + `rotas.js` (`7.315`) + `Splash.js` (`32.171`) | `122.701 B` | **`50.888 B`** | `41.794 B` | **`+9.094 B`** |
| **Home total 3D (real)** | Crítico (`50.888`) + `animacao.js` (`4.298`) + `pecas.js` (`169.764`) + `modo-quarto.js` (`48.101`) + `navegacao.js` (`9.540`) | `959.482 B` | **`282.591 B`** | `257.333 B` | **`+25.258 B`** |
| **`modo-quarto` (`q3`)** | `modo-quarto.C21CDnd3.js` | `149.906 B` | **`48.101 B`** | `43.630 B` (Q3 R1) | **`+4.471 B`** |
| **Telemetria lazy (fora da home normal)** | `telemetria` quarto+vitrines (`8.246`) + `telemetria` navegação (`2.825`) | `28.072 B` | `11.071 B` | — | Sob demanda (`?quarto`/`?gate`) |
| **Obra crítica (`/obras/tracefarm/`)** | `index.html` (`4.513`) + `Base.css` (`5.356`) + `Base.js` (`64`) + `rotas.js` (`7.315`) | `53.073 B` | **`17.248 B`** | Sem Three.js | `0 B` de Three.js (`obraSemThree: true`) |
| **404 crítica (`/404.html`)** | `404.html` (`4.280`) + `Base.css` (`5.356`) + `Base.js` (`64`) + `rotas.js` (`7.315`) | `52.468 B` | **`17.015 B`** | Sem Three.js | `0 B` de Three.js |

> [!NOTE]
> `q5-rodada.mjs` reportou `homeCriticoGz = 43.573 B` (`+1.779 B`) porque o Rollup/Vite separou `rotas.Csx0MIPw.js` (`7.315 B`) de `Base.*.js` (`64 B`), e o script da Q5 só somava `Base.*.js`. O valor real baixado sincronamente no primeiro carregamento da home é **`50.888 B`** (`43.573 + 7.315`).

### Comparação contra os tetos e quanto sobra para Q6, Q7 e Qualidade

| Escopo de teto | Teto (gzip) | Atual (`16a89e1`) | Saldo / Folga | Situação |
|---|---:|---:|---:|---|
| Teto individual **Q5** (crítico, `+8 KB` sobre `41.794 B`) | `49.986 B` | `50.888 B` | **`-902 B`** | Excedido (Q5 consumia `+8.004 B` e `<NavegacaoQuarto>` da Q4 adicionou `+988 B` no HTML/CSS crítico) |
| Teto individual **Q5** (total 3D, `+8 KB` sobre `257.333 B`) | `265.525 B` | `282.591 B` | **`-17.066 B`** | Incompatível somado (não prevê Q4 nem Q24) |
| Teto individual **Q4** (total 3D, `+12 KB` sobre `257.333 B`) | `269.621 B` | `282.591 B` | **`-12.970 B`** | Incompatível somado (não prevê Q5 nem Q24) |
| Soma **Q5 (`+8 KB`) + Q4 (`+12 KB`)** (`+20 KB = +20.480 B`) | `277.813 B` | `282.591 B` | **`-4.778 B`** | Excesso praticamente igual ao peso pendente da **Q24** (`+3,15 a +5,12 KB` em `04dde46`) |
| **Fase 3 inteira somada:** Q5 (`8 KB`) + Q4 (`12 KB`) + **Q6 (`6 KB`)** + **Q7 (`6 KB`)** + **Qualidade (`2 KB`)** = `+34 KB` (`+34.816 B`) | **`292.149 B`** | **`282.591 B`** | **`+9.558 B` (`9,33 KB`)** | **Sobra hoje `9,33 KB`** para os `14,00 KB` (`14.336 B`) previstos de Q6 + Q7 + Qualidade — faltam `4,67 KB` (`4.778 B`). Quando a Q24 devolver seus `~3–5 KB`, a folga sobe para **`~12,5–14,5 KB`**, praticamente fechando o orçamento de Q6 (`6 KB`) + Q7 (`6 KB`) + Qualidade (`2 KB`). |

### Proposta sobre os tetos (sem alterar nenhum gate)

1. **Separar tetos por tarefa isolada vs teto cumulativo da Fase 3:** manter os tetos individuais (`+8 KB` Q5, `+12 KB` Q4, `+6 KB` Q6, `+6 KB` Q7, `+2 KB` Qualidade) apenas para o delta medido contra a própria base da branch de cada tarefa, e adotar na integração um **orçamento cumulativo único** da Fase 3 sobre `0981091`:
   - **Home total 3D:** `257.333 B + 34 KB = 292.149 B` (e só fechar após o enxugamento da Q24).
   - **Home crítico (sem 3D):** atualizar o teto cumulativo para `41.794 B + 12 KB = 54.082 B` (absorvendo `rotas` + `<NavegacaoQuarto>` + navbar/frase da Q6 + relógio da Q7), corrigindo também o medidor de `q5-rodada.mjs` para seguir o grafo real de `import` de `index.html` (incluindo `rotas.*.js`).
   - **`modo-quarto` (`q3` `telemetriaSobDemanda`):** o teto `43.630 B` (Q3 R1 pré-Q24/Q4) não comporta a camada de ciclo de vida + pré-carga de Q4 + correções da Q24 no mesmo chunk; propor ou manter o teto só para `telemetria` separada (`<= 0 B` de telemetria no chunk normal) + teto cumulativo de `46.500 B` após o conserto da Q24.

---

## 6. Capturas salvas (inspecionadas visualmente)

Salvas em `C:/Users/Windows 11/Documents/WhiteRoom/ideias/integra/`:
1. `01-quarto-aproximado-1440x900.png` — TraceFarm aproximada em `1440×900`, header transparente à esquerda e botão `< Voltar` à direita sem sobreposição.
2. `02-quarto-aproximado-390x844.png` — TraceFarm aproximada em `390×844 dpr 3`, barra móvel centrada na base, `< Voltar` no topo direito e header transparente limpo.
3. `03-quarto-aproximado-844x390.png` — TraceFarm aproximada em `844×390 dpr 3` após rotação dentro da Exposição e volta ao Quarto: recuo `+26 px` (`50 px`) na logo, barra móvel atracada na base esquerda sem tocar a Vitrine, `< Voltar` no topo direito.
4. `04-exposicao-tracefarm-1440x900.png` — Exposição `/obras/tracefarm/` com header sólido (`bg-papel` + borda `parede`), sem vazamento de controles da Q4.

---

## 7. 3 maiores riscos remanescentes

1. **Orçamento apertado na home (`+25.258 B` já usados de `+34 KB` somados da Fase 3; crítico real em `50.888 B`, `+902 B` acima do teto isolado da Q5):** hoje sobram apenas `9,33 KB` para Q6 (`6 KB`) + Q7 (`6 KB`) + Qualidade (`2 KB`) = `14 KB`, e o crítico já passou em `902 B` do teto da Q5 (oculto pelo bug do medidor em `q5-rodada.mjs` que ignorou `rotas.*.js`). Fechar o enxugamento da Q24 (`~3–5 KB`) antes de mergear Q6/Q7/Qualidade é obrigatório.
2. **Interferência da carga/inicialização da Q4 (`carregarNav`/`iniciarNav` + `poseCache`) na janela `2,55–4,40 s` do Gate 1 da `q23` sob CPU 4× (`91,5 ms` desk / `99,9 ms` mob):** `modo-quarto.ts` da Q4 (`5448713`) dispara `import('./navegacao/navegacao')` no início da descida e calcula o cache das 4 poses em `t = 4,34 s` (antes do fim da janela de `4,40 s`), trazendo de volta picos `> 50 ms` sob CPU 4× que haviam sido zerados na parte 1 (`cc5cf6f`). Adiar o pré-cálculo das 4 poses (ou `iniciarNav` quando sem gesto pendente) para `> 100 ms` após `headerLogoPronta === '1'` eliminará o pico sem afetar a responsividade (pois `armarPre` já captura qualquer gesto antes).
3. **Gates legados `q4-rodada.mjs` e `q5-rodada.mjs` dessincronizados da arquitetura integrada (mais pico frio de Chrome em `ida-1` e ausência de teste em aparelhos reais):** `q4-rodada.mjs` ainda busca `[data-obra-botao]`/`BUTTON` (pré-Q5), `q5-rodada.mjs` ainda procura `Base.*.js` em vez de `rotas.*.js` nas sabotagens e espera `0,0%` no `<canvas>` mesmo com o destaque de foco 3D da Q4 ativo, e a experiência integrada ainda não passou pelos aparelhos reais (iPhone 13 e Redmi Note 9S) nem pelo WebKit/Safari real (onde o retry `#r${n}` da Q4 e a ausência de Navigation API exercem caminhos críticos).
