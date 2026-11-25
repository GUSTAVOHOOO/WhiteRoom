# Integração Fase 3 — Parte 4 (`Qualidade Automática` + Home Unificada + `Q4` + `Q5` + `Q6` + Luz na Porta + Cortes de Peso)

- **Branch:** `GUSTAVOHOOO/galeria-integra`
- **Base antes da parte 4:** `4ea7185` (Parte 3 — aprovada 9,0)
- **Branch integrada:** `GUSTAVOHOOO/galeria-qualidade` @ `3691076` (Rodada 4 — aprovada 9,3; merge-base `462981d`)
- **Críticas registradas:** [critica-qualidade-r4.md](./critica-qualidade-r4.md) · [critica-integra-3.md](./critica-integra-3.md) (`a90e62b`)
- **Merge commit (`--no-ff`):** `379ed49`
- **Porta isolada:** `4431`
- **Capturas para o dono (`C:/Users/Windows 11/Documents/WhiteRoom/ideias/integra-p4/` — todas inspecionadas em tamanho cheio):**
  - `folha-porta-2-3-forte.png` (`2224×1958`) — comparação lado a lado da Porta "Contato" (Opção 2 atual, Opção 3 marcante e versão mais forte que a 3) em `1440×900`, recorte ampliado do vão/piso/parede/SETAC² e `390×844` (foco + recorte 2×).
  - `01-chegada-desktop-1440x900.png` — chegada no Quarto (`1440×900`) limpa sem frase inicial, sem espaço vazio ou salto, header transparente (`Obras ▾`, `Contato`), porta neutra fechada e 4 Vitrines.
  - `02-menu-aberto-celular-390x844.png` — gaveta do Menu de Obras aberta em `390×844` (`dpr 3`) com botão `Fechar` e 4 Obras na ordem única (`TraceFarm → Clipes → PDE Solver Studio → SETAC² 2026`).
  - `03-obra-aproximada-paisagem-844x390.png` — TraceFarm aproximada em paisagem estreita (`844×390` `dpr 3`) com `< Voltar`, barra móvel à esquerda e `0` overflow.
  - `04-obra-aproximada-320x568.png` — TraceFarm aproximada em `320×568` (`dpr 2`) com `< Voltar` livre do diorama/plaqueta e `Contato` dentro do menu.

---

## 1. Merge (`379ed49`) e resolução detalhada de cada conflito

Executado `git merge --no-ff GUSTAVOHOOO/galeria-qualidade` (`3691076`) sobre `a90e62b` (merge-base `462981d`).

### 1.1 `src/scripts/quarto/quarto.ts` (4 trechos de conflito)

1. **`sincronizarCena` (luz + porta):** `galeria-qualidade` extraiu `sincronizarLuz(estado)` (usado também em `prepararMomentosAntesDoRender`, `aoRestaurarContexto` e `aoMudarQualidade`), enquanto `HEAD` chamava `porta.sincronizarEntrada(...)` logo após aplicar os uniformes de luz. **Resolução:** mantido `sincronizarLuz(estado)` seguido imediatamente de `porta.sincronizarEntrada({ t: tEntrada, expansaoQuarto, bordaMinInterna, zPortaCentro, estadoLuz: luz.estado })`. Assim, redimensionamentos de DPR da qualidade automática (`!mudouCss && ouvintePosSincronizacao`) preservam a porta sem sobrescrever a câmera.
2. **`destruir()` (`scene.remove`):** `galeria-qualidade` compactou `scene.remove(...objsPecas, linhas3d.grupo, luz.direcional, luz.direcional.target)`. **Resolução:** incluído `porta.grupo` na mesma chamada (`scene.remove(...objsPecas, linhas3d.grupo, porta.grupo, luz.direcional, luz.direcional.target)`), mantendo `porta.destruir()` e `if (vitrines) scene.remove(vitrines.grupo)`.
3. **Pré-aquecimento em `if (modoPreaquecer)`:** `galeria-qualidade` extraiu `aquecerVitrines(0)`, enquanto `HEAD` chamava `porta.aquecer(renderer, scene, camera)`. **Resolução:** mantido `aquecerVitrines(0); porta.aquecer(renderer, scene, camera);`.
4. **Aquecimento no ramo `else` (`!modoPreaquecer`):** `galeria-qualidade` chamava `aquecerVitrines()` e re-sincronizava `tempoAtual`; `HEAD` aquecia `porta` entre os dois. **Resolução:** mantido `aquecerVitrines(); porta.aquecer(renderer, scene, camera); sincronizarCena(avaliar(tempoAtual, ...), tempoAtual);`.

### 1.2 `src/scripts/quarto/navegacao/index.ts` (2 trechos de conflito + separação câmera × porta)

1. **`precisa()` vs `precisaCam()` e `agendar()`:** `HEAD` incluía `portaAnimando` em `precisa()`, e `galeria-qualidade` chamava `if (precisa()) setMov(true)` dentro de `agendar()`. Se `portaAnimando` disparasse `setMov(true)`, focar/tocar a porta com a câmera parada reduziria o `dpr` de `3 → 2` (borrando a sala inteira parada) e poluíria a contagem `movsBons` da qualidade automática. **Resolução:** separado `precisaCam()` (câmera: `laco-nao-para`, `curva`, `arrast`, inércia `yaw/pit`) de `precisa() => precisaCam() || portaAnimando`. `agendar()` chama `setMov(true)` **somente** quando `precisaCam()` é verdadeiro; `sol()` (fim de arrasto) e o fim de `curva` checam `!precisaCam()` para assentar `setMov(false)` sem atraso pela animação da porta.
2. **`tick()` e `abortarMov()`:** mantido integralmente o `try { ...; erro = false; } finally { if (erro) abortarMov(); }` e `checarParada()` da qualidade automática (`3691076`), integrando o avanço da porta (`if (portaAnimando && porta) { portaAnimando = porta.atualizarAnimacao(dt, false); desenhouPorta = true; }`) no início do `tick` (permitindo fechar a porta suavemente durante voos `curva` e animar entrada/saída com câmera parada em `dpr 3` cheio sem renderizar quando ociosa). Em `abortarMov()`, `portaAnimando = false` também é limpo junto de `arrast = false`, `parar()` e `cancelarV()`.

### 1.3 `src/scripts/quarto/modo-quarto.ts` (auto-merge auditado)

Auditado via `git diff HEAD` e `git diff MERGE_HEAD`: preservou integralmente `iniciarEmMovimento`, `sinalizarMovimento(false, { imediato: true })` no pouso, `aoAssentarParado: notificarConclusao` e `concluirEntradaAgora()` de `galeria-qualidade`, junto com a guarda `[data-menu-obras][open]` em `armarPre` e `Promise.all([import('./telemetria'), import('./porta-telemetria')])` da Q6. Zero linhas órfãs.

### 1.4 Invariantes da Qualidade Automática preservadas

- Em movimento o degrau **só desce** (`movimento-2 → movimento-1.5 → sombra-leve`); nunca sobe dentro de um movimento.
- Parado é **sempre nítido** (`dpr` cheio `1170×2532` em `390×844 dpr 3`, sombra `4096 + momentos`), inclusive ao animar a porta parado.
- Sobe **1 degrau, 1 única vez por visita**, somente após 3 movimentos seguidos bons (entre movimentos).
- Sinal de movimento (`emMovimento`) sai em qualquer exceção (`tick`, `agendar`, `reaplicar`, `destruir`, Passagem) sem engolir o erro.
- Desktop (`1440×900`, `1920×1080`, `400×700` mouse): `ativo = false`, `0` trocas de degrau e `0` trocas de DPR.

---

## 2. Commits por etapa (cada entrega isolada)

| Etapa | Hash | Descrição |
| --- | --- | --- |
| Críticas | `a90e62b` | Registra `critica-qualidade-r4.md` e `critica-integra-3.md` em `docs/gauntlet/integra/`. |
| **1. Merge Qualidade** | `379ed49` | `git merge --no-ff GUSTAVOHOOO/galeria-qualidade` (`3691076`), mantendo todos os comportamentos. |
| **2a. Reversão frase** | `9026418` | `git revert bef5f34` (reverte a definição da frase inicial). |
| **2b. Limpeza frase** | `2b0bbc9` | Remove `FraseInicial.astro`, `frase-inicial.ts`, `iniciarFraseInicial()` em `navbar.ts`, seletores `[data-frase-inicial]` em `global.css` e esperas/workarounds exclusivos dela em `integra-rodada`, `q6-rodada`, `q5-rodada` e `q4-rodada` (economiza **`-621 B gz`**; 0 espaço vazio/salto/código morto). |
| **3a. Porta Opção 3** | `ee97928` | Aplica Opção 3 — Marcante (`18,3°` / `0,32 rad`, fresta `1,00`, batente `0,96`, piso `0,84`), reversível sozinho. |
| **3b. Porta mais forte** | `04120bb` + `32dbc35` | Versão mais forte que a 3 na ponta (`24,6°` / `0,43 rad`, recuo de fundo `-0,146` / batente `0,142`, feixe quente amplo no piso `0,86×0,84` com queda suave e máscara que respeita SETAC² e a quina, mais derramamento quente subindo pela borda `-Z` da parede `0,42×0,80`; `32dbc35` mantém os 3 planos visíveis com opacidade `0` para upload imediato de VBO sem subida tardia `53 → 56` na 1ª abertura). **Custo líquido de (b) vs (a): `+276 B gz` (`0,27 KB <= 0,4 KB`)**, tempo de quadro **`8,3 ms` med / `8,5 ms` max (`0 ms` extra de GPU)**, **`0` px diff em repouso** (`1440×900` e `390×844`). |
| **4a. Corte `SVGLoader`** | `04f0c4e` | Substitui `SVGLoader` (`75,9 KB` raw) em `src/scripts/splash/cena/pecas.ts` por parser direto de `THREE.ShapePath` (`M/H/V/L/C/A/Z` com matemática idêntica de `parseArcCommand`). Economia: **`-9.029 B gz`** em `pecas.js` (`171.234 → 162.205 B`), prova **`0` px diff** (`splash-t259`, `quarto-1440`, `quarto-390`). |
| **4b. Corte `ref-jpg`** | `9b0b349` | Move `data-splash-ref-jpg` de `Splash.astro` para `src/scripts/splash/cena/debug.ts` (sob demanda `?debug`). Economia: **`-48 B gz`** no crítico (`index.html`), prova **`0` px diff**. |
| **4c. Limpeza helpers** | `0e6ba20` | Remove `IDIOMAS_DISPONIVEIS` pré-Fase 6, deduplica `normalizarCaminho` em `MenuObras.astro` (SSR) e remove `escolherVitrinePorRaio` morto em `poses.ts` sem induzir pré-carga cruzada em `Base.js` (testado: importar `rotas/caminho` em `navbar.ts` custava `+66 B` em `Base.js`, revertido antes do commit). Prova **`0` px diff**. |
| **5. Roteiro misto `j`** | `c4003d4` | Adiciona item `j` em `tools/gauntlet/integra-rodada.mjs` (desktop `0` trocas + mobile `390×844 dpr 3`: porta parada não borra, queda `mov-2 → mov-1.5 → sombra-leve`, subida única após 3 movs bons, 20 voltas misturando menu, porta, Voltar, Esc, Passagem, `2×` aba oculta e `2×` perda/restauração WebGL com ouvintes, memória e foco estáveis). |

Arquivos proibidos (`palco/`, `quarto/{linhas,materiais,geometria,luz,camera,parametros}.ts` e `vitrines/`): **0 modificações fora do merge `379ed49`**.

---

## 3. Prova do controle (`4ea7185` reprova no roteiro novo `j`)

Executado `node tools/gauntlet/integra-rodada.mjs --sem-build --sem-capturas --filtro=j` contra build real de `4ea7185` em worktree destacada isolada (`WR_DIST_DIR`, removida ao final):
- **Exit code:** `1` (**FAIL**, `8.073 ms`)
- **Motivo exato:** `desktopZeroTrocas: { ok: false, motivo: "ausencia-api-qualidade" }` e `mobileMisto20: { ok: false, motivo: "ausencia-api-qualidade" }` — reprovou pelo motivo certo (a `4ea7185` não possui qualidade automática integrada).
- Na ponta atual (`32dbc35`), o mesmo item `j` passa (`PASS`, `57,4 s`, `falhas=0`, `consoleLimpo=true`, `ouvintes 28/4/5/3 → 28/4/5/3`, `heapDelta=+1,18 MB`, `perdas/restauracoes=2/2`, `parado=1170` e `4096 + momentos` em todas as 20 voltas).

---

## 4. Tabela PASS / FAIL da verificação final (`32dbc35`, porta `4431`)

| Suite / Critério | Status | Detalhe / Motivo de FAIL |
| --- | --- | --- |
| `npm run check` & `npm run build` | **PASS** | `0 errors, 0 warnings, 9 hints` (138 arquivos); `8` páginas estáticas geradas. |
| `integra-rodada.mjs` (`a`–`j`, 10/10) | **PASS** | **10/10 PASS**, `consoleLimpo: true` (`0` erros, `0` `pageErrors`): `a`–`h` PASS (`distPose=0`, `39/39` Esc/Voltar, ordem única), `i` PASS (`i3` `falhas=0`, `56/12/19 → 56/12/19`, ouvintes `29/4/5/3 → 29/4/5/3`, `heapDelta=+0,44 MB`, 4 viewports `1440×900`, `390×844 dpr 3`, `844×390 dpr 3`, `320×568 dpr 2` com `0` overflow), **`j` PASS** (desktop `0` trocas; mobile `portaParadaOk=true`, `queda=['movimento-2','movimento-1.5','sombra-leve']`, `subida=['sombra-leve'×3,'movimento-1.5'×4]`, 20 voltas `falhas=0`, `2×` aba oculta, `2×` contexto perdido/restaurado, ouvintes `28/4/5/3 → 28/4/5/3`, `heapDelta=+1,18 MB`). |
| `qualidade-rodada.mjs 4` (24/25) | **PASS** (24) / **FAIL** (1 base) | **24/25 PASS** em `643,7 s`: `checkBuildConsole`, `celularEntradaEParado`, `celularMovimentoEDegraus`, `celularParadoPosMovimento`, `comparacaoFullSize390`, `estabilidade20xEInvariantes`, `dprFracionarioERoundtrip`, `recuperacaoESombraParado`, `corridasELacunas`, `recorte4xPlaqueta`, `r3*` (4/4), `r4*` (3/3: recuperação, cauda `<= 80 ms`, exceção), **`bytesHome` PASS (`-771 B <= 2.048 B`)**, 4/4 controles (`462981d`, `ab459e9`, `754fee1`, `301997d`), 4/4 sabotagens reais. Único **FAIL**: `desktopIntacto.diffVsBasePct` (`2,31%` / `2,07%`) contra a base pré-Q6 `462981d` (pelos elementos da Q6: `<nav>` e porta 3D); os 3 viewports desktop passaram `ativo=false`, `trocasDegrau=0`, `trocasDpr=0`, `4096 + momentos`. |
| `q6-rodada.mjs 3` (9/10) | **PASS** (9) / **FAIL** (1 caixa) | **9/10 PASS**: `checkBuildBytes` (`critico=-101 B`, **`total3d=-3.241 B`** vs `e797f78`; economia vs R1 direto `3.344 B`, transitivo `2.967 B >= 1.600 B`), `controleBase`, `headerContrasteEPosicao` (6 tamanhos × 4 Obras, `CLS=0`, `deltaLogo=0 px`, contraste `>= 7:1`), `menuDeObras`, `acessibilidade`, `fraseInicial` (ausência limpa), `corrida3gETrocaDom`, `sabotagens` (5/5), `consoleLimpo`. Único **FAIL**: `portaContato.folhaNeutra` (`ctrMax=195`, `warm=4,02` vs `<= 4,0`) porque na abertura mais larga (`24,6°` da versão forte) a maçaneta escura (`#2a2a27`) entra na borda direita da caixa fixa `0,25..0,65` da Opção 2 — a folha continua neutra (`0xe7e8ea → 0xe9e9e8`), e `geom=true`, `fresta=true (max=212/p95=112)`, `feixePiso=true (max=82, 5.086 px)`, `mob=true (max=215)`, `parado=0` passaram. |
| `q5-rodada.mjs 3` | **PASS** (func.) / **FAIL** (2 solo/4×) | Todos os funcionais **PASS**: `cancelamentosEBordas` (15/15), `splashEModoSemApi`, `linkDireto3GLento` (`h1=679 ms`, `volta1x=16,7 ms`), `canvasDepoisDaVolta` (**0% nos 4 cenários sem workaround da frase**), `seguranca404`, `semJsESemWebGL`, `headerPassagemSemSalto` (`0 px`), `sabotagens` (4/4), `consoleLimpo`, `artefatosAte5Mb` (`0,33 MB`). **FAIL** conhecidos: `checkBuildBytes` (teto solo Q5 `<= 8 KB` vs soma Fase 3 `279.986 B`, `-7.485 B` abaixo da Parte 3; `obraSemThree=true`) e `vinteIdasEVoltas` (mobile **PASS `58,3 ms`**, desktop teve o pico intermitente já documentado de GC+Layout em `ida-2` sob CPU 4×: `199,7 ms`, mediana `8,3 ms`, p95 `8,4 ms`, `0` compiles, `0` drawsExp, `memEstavel=true`). |
| `q4-rodada.mjs 3` | **PASS** (func.) / **FAIL** (5 pré-Q24/solo) | Todos os funcionais **PASS**: `viagens4e7Nos3Tamanhos` (`folgaMin=0,407 m`, `margemMin=[6,50%, 6,50%]`, `angMax=0,000°`), `gestosHistoricoRotacaoAba` (`back10x=10/10`, `40ev=true`), `paradoZeroGlCpu4x50Viagens` (`parado=0/0`, `GL=0`, **`pior4x=24,9 ms`**, `50/12/19 → 50/12/19`, `heapDelta=0,67 MB`), `acessibilidade`, `sabotagens4de4`, `controle47877f8`, `correcoesCriticoR3`, `controleB927ba2`, `artefatosAte8Mb` (`4,92 MB`). **FAIL** idênticos à Parte 3 (pré-Q24/solo): `checkBuildConsole` (`X4000` da Q24 antiga), `chegadaIdentica` (`t0=0%`, `0,515%/0,1727%` da Q24 antiga + porta 3D), `bytesHome*` (teto solo Q4 `12 KB`) e `correcoesCriticoR2` (`c1..c4=true`, `c5=false` pelo teto solo `modo-quarto <= 43.630 B`). |

---

## 5. Bytes honestos (gzip nível 9 em `dist/` de `32dbc35`) e orçamento da Fase 3

| Artefato | Parte 3 (`4ea7185`) | Parte 4 (`32dbc35`) | Delta P3 → P4 | Observação |
| --- | ---: | ---: | ---: | --- |
| `index.html` | 6.232 B | **6.117 B** | −115 B | Remoção frase (`−65 B`) + `data-splash-ref-jpg` movido para `debug.ts` (`−48 B`). |
| `Base.css` | 5.516 B | **5.313 B** | −203 B | Remoção dos seletores `[data-frase-inicial]`. |
| `Base.js` | 130 B | **130 B** | 0 B | Entry sem pré-carga cruzada. |
| `Splash.js` | 31.915 B | **31.911 B** | −4 B | GSAP intocada. |
| **Home crítico direto** | **43.793 B** | **43.471 B** | **−322 B** | **`-1.679 B`** abaixo da meta Q6 (`45.150 B`); **`-3.344 B`** vs Q6 R1. |
| `rotas.js` | 7.694 B | **7.694 B** | 0 B | Intocado. |
| **Home crítico transitivo** | **51.487 B** | **51.165 B** | **−322 B** | **`-2.967 B >= 1.600 B`** vs Q6 R1 (`54.132 B`). |
| `navbar.js` | 1.763 B | **1.410 B** | −353 B | Remoção de `iniciarFraseInicial()`. |
| `animacao.js` | 4.296 B | **4.298 B** | +2 B | Intocado. |
| `pecas.js` | 169.763 B | **162.205 B** | **−7.558 B** | Qualidade (`+1.471 B`) compensada pela troca de `SVGLoader` (`−9.029 B`, 0 px diff). |
| `modo-quarto.js` | 50.196 B | **50.649 B** | +453 B | Qualidade (`+177 B`) + luz forte da porta (b) (`+276 B`, `<= 0,4 KB`). |
| `navegacao.js` | 9.966 B | **10.259 B** | +293 B | `checarParada()` + `try/finally` da qualidade automática. |
| **Total runtime 3D da Home** | **287.471 B** | **279.986 B** | **−7.485 B** | Exclui apenas `debug`/`medidor`/`telemetria`/`porta-telemetria`. |

### Medição real de quanto o menu atual devolve (build isolado em worktree sem `MenuObras` + `navbar.ts` + CSS do menu)

| Peça do menu atual removida | Atual (`32dbc35`) | Sem menu atual | Devolve (gz9) |
| --- | ---: | ---: | ---: |
| `index.html` (`MenuObras.astro`) | 6.117 B | 5.733 B | **−384 B** |
| `Base.css` (seletores do menu) | 5.313 B | 4.790 B | **−523 B** |
| `Base.js` (import dinâmico `navbar`) | 130 B | 64 B | **−66 B** |
| `navbar.js` | 1.410 B | 0 B | **−1.410 B** |
| **Total devolvido pelo menu atual** | **12.970 B** | **10.587 B** | **−2.383 B (`−2,33 KB`)** (`−973 B` crítico + `−1.410 B` lazy) |

### Projeção final da Fase 3 (teto = `257.333 + 34 KB` = **`292.149 B`**)

- **Consumido hoje (`32dbc35`):** `279.986 - 257.333 = 22.653 B` (`22,12 KB`).
- **Sobra bruta atual (sem Q24):** `292.149 - 279.986` = **`12.163 B` (`11,88 KB`)**.
- **Q24 devolve:** **`4,8 a 6,0 KB`** (`4.915 a 6.144 B`) → disponível sobe para **`17.078 a 18.307 B` (`16,68 a 17,88 KB`)**.
- **Demanda restante:**
  - Q7: **`5,7 KB`** (`5.837 B`)
  - Q8: **`2,0 KB`** (`2.048 B`)
  - Navbar nova (`3,0 a 4,8 KB` = `3.072 a 4.915 B`) **no lugar do menu atual (`−2.383 B`)**: custo líquido **`+689 B` (`0,67 KB`) a `+2.532 B` (`2,47 KB`)**
  - **Total líquido restante:** **`8.574 a 10.417 B` (`8,37 a 10,17 KB`)**.
- **Sobra projetada no fechamento da Fase 3:**
  - **Cenário conservador** (Q24 `−4,8 KB`, navbar nova `4,8 KB`): **`+6.661 B` (`+6,50 KB`) de folga**.
  - **Cenário otimista** (Q24 `−6,0 KB`, navbar nova `3,0 KB`): **`+9.733 B` (`+9,50 KB`) de folga**.
  - **Veredito:** **cabe com folga confortável de `6,50 a 9,50 KB` no teto de `34 KB`, sem mexer na GSAP.**

---

## 6. Três maiores riscos atuais

1. **Caixa fixa de `folhaNeutra` em `q6-rodada.mjs` com a porta mais aberta (`24,6°`):** a versão (b) da porta gira a folha mais para dentro (`24,6°` vs `15,5°`), deslocando a maçaneta escura (`#2a2a27`) para dentro da borda direita da caixa fixa `0,25..0,65` em `q6-rodada.mjs:1815`, fazendo `portaContato.folhaNeutra` acusar `ctrMax=195 / warm=4,02` mesmo com a folha neutra (`0xe7e8ea → 0xe9e9e8`). Se o dono aprovar a versão (b), vale atualizar a caixa de amostragem da folha no gate Q6 para excluir a maçaneta.
2. **Pico intermitente em `q5` desktop 20× sob CPU 4× (`ida-2 = 199,7 ms`):** continua reproduzindo o mesmo pico sintético já diagnosticado em `critica-integra-3.md` (coincidência de `Layout` + `aplicarFoco`/`focusin` + `MajorGC` sob 4×), enquanto `mediana = 8,3 ms`, `p95 = 8,4 ms`, mobile 4× = `58,3 ms` (PASS) e CPU 1× real = `16,7 ms`.
3. **Resíduos da Q24 antiga e ausência de hardware físico:** `X4000`, `chegadaIdentica` (`0,515%`) e `modo-quarto` (`+4,5 KB` da Q24 antiga) permanecem até a integração da Q24; e a percepção real da qualidade automática (`roteiro-celular.md`), `100dvh`/`safe-area-inset` e leitor de tela com áudio seguem pendentes de teste em iPhone 13 e Redmi Note 9S físicos.

---

## 7. Rodada 2 — Luz aditiva real na porta Contato e correção dos 2 gates

- **Crítica registrada:** [critica-integra-4.md](./critica-integra-4.md) (`d3109ab`, nota `8,0` — FAIL exclusivo pela porta).
- **Commits da Rodada 2 (isolados, zero alterações em arquivos proibidos):**
  - `d3109ab` — copia `critica-integra-4.md` para `docs/gauntlet/integra/`.
  - `80a7474` — `fix(porta): troca mancha laranja por luz aditiva real sem vazamento na SETAC2` (`src/scripts/quarto/porta.ts` apenas).
  - `9e5490d` — `test(q6): recua borda direita da caixa folhaNeutra para 0,55 sem alterar limites` (`tools/gauntlet/q6-rodada.mjs`).
  - `1165948` — `test(qualidade): compara desktopIntacto com base pos-Q6 2b0bbc9 mantendo limite 0%` (`tools/gauntlet/qualidade-rodada.mjs`).
- **Folhas comparativas em `C:/Users/Windows 11/Documents/WhiteRoom/ideias/integra-p4/r2/` (todas inspecionadas em tamanho cheio):**
  - `folha-comparacao-cheia.png` — Opção 3 (`ee97928`), forte antiga (`32dbc35`) e forte nova (`80a7474`) em `1440×900` e `390×844`.
  - `folha-zoom4x-1440x900.png` — recorte ampliado `4×` da porta + Vitrine da SETAC² em `1440×900`.
  - `folha-zoom4x-390x844.png` — recorte ampliado `4×` da porta + Vitrine da SETAC² em `390×844`.
  - `folha-entrada-6-quadros.png` — abertura progressiva em 6 quadros reais (`p = 0,00 → 0,22 → 0,61 → 0,73 → 0,83 → 0,99`), sem estalo.

### 7.1 Por que `AdditiveBlending` é o melhor caminho e o que mudou em `porta.ts`

1. **Prova física e matemática contra `NormalBlending`, `Multiply` e `Screen`:**
   - `NormalBlending` (`out = src·a + dst·(1-a)`) sempre escurece qualquer canal onde `src < dst`: como luz quente tem azul baixo sobre o piso ensolarado quase branco `(248, 249, 248)`, o blend subtraía até `-23 G` e `-82 B`, tingindo o branco de pêssego/laranja. `MultiplyBlending` só escurece. `Screen` (`dst + (1-dst)·src·a`) atenua em `5×` sobre a sombra `(202, 208, 216)` e desaparece (`+1` sRGB) na soleira ao sol.
   - `THREE.AdditiveBlending` (`out = min(255, dst + src·a)`) soma irradiância real (`E_total = E_sala + E_porta`): nunca escurece um único canal em piso ao sol (`minDeltaRGB = [+3, +1, 0]`, `0` pixels escurecidos), preserva a brancura luminosa `(255, 255, 249)` sem mancha pêssego, e ao cruzar para a sombra azulada do piso `(202, 208, 216)` levanta a luminância em até `+54` sRGB com espectro quente champagne-ouro `(255, 174..192, 6..18)` sem estourar nenhum canal em branco `(255, 255, 255)` (`estourados255 = 0`). Além disso, funciona nativamente em modo noturno quando a Q7 escurecer a cena (hoje há apenas o estado diurno aprovado em `luz.ts`).
2. **Vão (`meshFresta`) e batente (`meshBatenteLuz`):**
   - `meshFresta` permanece `NormalBlending` porque atrás do recorte da porta há vazio transparente do canvas `(0,0,0,0)` sobre o fundo `#FAFAF8` (aditivo ali deixaria alpha `0` e somaria sobre `#FAFAF8` estourando em branco puro); sua paleta passou a ouro-marfim radiante (`#fff7d4` no núcleo) até a verga, eliminando o corte angular superior em `390×844`.
   - `meshBatenteLuz` usa `AdditiveBlending` sobre o batente interno cinza sólido, estendido até `x = -0,0005` com decaimento suave até a quina (`0` linha escura cortando o brilho).
3. **Parede e feixe no piso (`meshParedeLuz` removida; `meshFeixePiso` real):**
   - `meshParedeLuz` foi removida: na projeção real, o vidro esquerdo da SETAC² fica a apenas `2,4–3,2 px` CSS da ombreira da porta, logo qualquer brilho coplanar na parede vazava através do vidro e subia acima da verga. Sem ela, vazamento na SETAC² e acima da verga caem para **`0 px`**.
   - `meshFeixePiso` (`0,86×0,84`, `AdditiveBlending`, abertura mantida em `24,6° / 0,43 rad`, claramente mais forte que a Opção 3 de `18,3°`) nasce estritamente dentro do vão (`zMin = -0,122`, zero vazamento no rodapé), abre em leque seguindo a geometria real da porta em direção à sala/sombra frontal, decai suavemente com a distância (`1 / (1 + 0,65x + 1,55x²)`) e aplica oclusão suave do pedestal da SETAC² para não reaparecer atrás dele.
4. **Interações e repouso:** entrada/saída quadro a quadro suaves (`0 → 0,22 → 0,61 → 0,73 → 0,83 → 0,99` e saída `0,44 → 0,15 → 0,03 → 0`, `diffAposSaida = 0 px`), teclado idêntico ao mouse (`diffTecladoVsMouse = 0 px`), toque em `390×844` abre até `0,992` mantendo `width = 1170` (`dpr 3` nítido) e fecha a `0` no cancelamento, e repouso fechado idêntico à Opção 3 e `2b0bbc9` (`0 px` diff em `1440×900` e `390×844`).

### 7.2 Medidas antes / depois e prova do controle de mancha/vazamento

| Versão | Viewport | Piso ao sol (antes → depois RGB) | Escurecidos (sol) | Min ΔRGB (sol) | Piso na sombra (maxΔ / estourados) | Pixels no vidro SETAC² | Acima da verga | Controle |
| --- | --- | --- | ---: | --- | --- | ---: | ---: | --- |
| Opção 3 (`ee97928`) | `1440×900` | `[248,3, 248,7, 247,6] → [249,3, 246,1, 234,3]` | 577 | `[-1, -9, -47]` | `12 / 0` (7 esc.) | 0 | 0 | **FAIL** |
| Forte antiga (`32dbc35`) | `1440×900` | `[248,7, 249,3, 248,6] → [249,4, 244,9, 232,4]` | **6.916** | **`[-1, -23, -82]`** | `19 / 0` (36 esc.) | **5.159** (`maxΔ=32`) | 12 | **FAIL** |
| Forte antiga (`32dbc35`) | `390×844` | `[248,8, 249,4, 248,8] → [249,4, 245,3, 233,5]` | **34.156** | **`[0, -22, -79]`** | `18 / 0` (120 esc.) | **26.191** (`maxΔ=35`) | 40 | **FAIL** |
| **Forte nova (`80a7474`)** | **`1440×900`** | **`[247,9, 248,5, 247,6] → [254,6, 254,5, 249,2]`** | **0** | **`[+3, +1, 0]`** | **`54 / 0` (`8.976 px`)** | **0** | **0** | **PASS** |
| **Forte nova (`80a7474`)** | **`390×844`** | **`[248,6, 249,2, 248,5] → [254,6, 254,6, 250,1]`** | **0** | **`[+3, +1, 0]`** | **`38 / 0` (`3.558 px`)** | **0** | **0** | **PASS** |

### 7.3 Correção dos 2 gates sem afrouxar limites e controles de sabotagem

1. **`folhaNeutra` (`9e5490d`, `tools/gauntlet/q6-rodada.mjs:1817`):** recuada apenas a borda direita da caixa de amostragem de `0,65` para `0,55` (`x = 433,7..470,1`, mantendo ~`3.100 px` do centro da folha e **todos os limites idênticos**: `p95 <= 5,0`, `media <= 3,5`, `|warm| <= 4,0`). A `24,6°`, a maçaneta escura (`#2a2a27`) gira para `x = 480,3..487,3`, invadindo `0,65` (`482,3`) em `2 px`. **Por que não esconde defeito:** toda a superfície útil central da folha continua medida com os mesmos limiares estritos. **Sabotagem real:** tingir `corFolhaHover` (`0xe9e9e8 → 0xffe49a`) no bundle reprova imediatamente (`maxDelta=80, p95=80, media=80, warm=104,00`, FAIL).
2. **`desktopIntacto` (`1165948`, `tools/gauntlet/qualidade-rodada.mjs`):** separada a referência visual desktop pós-Q6 (`COMMIT_BASE_DESKTOP = 2b0bbc9`, mantendo `COMMIT_BASE = 462981d` para `controleBaseReprova` e `bytesBase`) e mantido o limite exato **`0,0000%`** (`threshold = 0,01`) em `1440×900` e `1920×1080 dpr 1,25`. **Por que não esconde defeito:** `2b0bbc9` é a base pós-Q6 sem frase inicial (exatamente o estado visual desktop esperado); qualquer pixel alterado no desktop continua reprovando com tolerância zero. **Sabotagem real:** alterar `corFolhaRepouso` (`0xe7e8ea → 0xf2dfc0`) no bundle reprova com `29.626 px` (`2,286%` > `0%`, FAIL), além das 4 sabotagens reais da própria suíte (`vaza-para-desktop`, etc.).

### 7.4 Tabela PASS / FAIL final da Rodada 2 (porta `4431`)

| Suite / Critério | Status | Detalhe |
| --- | --- | --- |
| `npm run check` & `npm run build` | **PASS** | `0 errors, 0 warnings, 9 hints` (138 arquivos); 8 páginas estáticas. |
| `integra-rodada.mjs` (`a`–`j`, 10/10) | **PASS** | **10/10 PASS**, `consoleLimpo: true` (`0` erros, `0` `pageErrors`), `j` com 20 voltas (`falhas=0`, `geometries=50`, `textures=11`, `heapDelta=+1,17 MB`). |
| `qualidade-rodada.mjs 4` (25/25) | **PASS** | **25/25 PASS** em `791,3 s`: `desktopIntacto` **PASS** (`0,0000%` vs `2b0bbc9`), `bytesHome` **PASS** (`-940 B <= 2.048 B`), 4/4 controles, 4/4 sabotagens reais. |
| `q6-rodada.mjs 3` (10/10) | **PASS** | **10/10 PASS**: `portaContato` **PASS** (`geom=true`, `folhaNeutra=true (ctrMax=2, warm=4)`, `fresta=true (max=213/p95=103)`, `feixePiso=true (max=54, px=7240)`, `mob=true (max=215)`, `parado=0`), 5/5 sabotagens reais. |
| Controle mancha/vazamento (`r2`) | **PASS** | `32dbc35` **FAIL** (`6.916`/`34.156` escurecidos no sol, `5.159`/`26.191` px no vidro SETAC²); `80a7474` **PASS** (`0` escurecidos, `0` px na SETAC², `0` acima da verga). |

### 7.5 Bytes finais da Rodada 2 (gzip-9 em `dist/`)

- `modo-quarto.js`: `50.649 B` (`32dbc35`) → **`50.477 B`** (**`−172 B gz`** com remoção de `meshParedeLuz`).
- **Home crítico direto:** **`43.473 B`** (`index.html 6.116 + Base.css 5.313 + Base.js 130 + Splash.js 31.914`).
- **Total runtime 3D da Home:** `279.986 B` (`32dbc35`) → **`279.816 B`** (**`−170 B gz` vs `32dbc35`**, **`−7.655 B gz` vs Parte 3**, **`12.333 B` (`12,04 KB`) abaixo do teto de `292.149 B`**).

### 7.6 Três maiores riscos atuais (pós-Rodada 2)

1. **Pico intermitente em `q5` desktop 20× sob CPU 4× (`ida-2 = 108–199 ms`, pré-existente):** não tocado nesta rodada conforme escopo; segue imperceptível em CPU 1× (`16,7 ms`) e fica para rodada dedicada.
2. **Resíduos da Q24 antiga e ausência de modo noturno (Q7):** `X4000`, `chegadaIdentica` (`0,515%`) e `+4,5 KB` em `modo-quarto` permanecem até a integração da Q24; o comportamento noturno da luz aditiva na porta (embora fisicamente compatível por soma) só poderá ser validado visualmente quando a Q7 integrar a troca de hora do dia.
3. **Hardware físico pendente:** conforto visual da qualidade automática, abertura da porta ao toque em tela real, `100dvh`/`safe-area-inset` e leitor de tela com áudio seguem pendentes de validação em iPhone 13 e Redmi Note 9S físicos.
