# Crítica Independente — Integração 7 (`main` com TraceFarm + Navbar nova)

- **Commit auditado:** `286ba78` (branch `GUSTAVOHOOO/galeria-integra-7`, merge `93b06dd` de `19fd0e7` sobre `7fe5e0f`, pós-merge `bd35317` e `5ee0bcf`)
- **Escopo do crítico:** somente leitura de `src/` e `tools/`; build, 4 gates principais e 8 capturas (+ 2 diagnósticas) executados de forma independente em Chrome D3D11.
- **Veredito:** **`PASS COM AJUSTES`** — **Nota: `8,0 / 10`**
- **Declaração explícita sobre afrouxamento de testes:** **NENHUM teste, limite, orçamento de bytes ou sabotagem foi afrouxado** nos commits da integração 7 (`93b06dd`, `bd35317`, `5ee0bcf`). A única mudança pós-merge em gate (`5ee0bcf` em `tools/gauntlet/integra-rodada.mjs:1109-1117`) apenas acompanha o código que mudou de lugar (botão `VOLTAR` reposicionado da esquerda para a direita do cabeçalho fixo).

---

## 1. Auditoria dos 7 conflitos do merge `93b06dd` (+ auxiliar e auto-merged)

Todos os 7 arquivos com conflito real, o arquivo auxiliar `telemetria.ts` e os 4 arquivos resolvidos por auto-merge em `93b06dd` foram conferidos contra ambos os pais (`7fe5e0f` `main` e `19fd0e7` `galeria-navbar`). **Nada da TraceFarm nem da navbar nova foi perdido.**

| # | Arquivo | Linhas auditadas | Veredito | Conferência técnica |
|---|---|---|---|---|
| 1 | `src/scripts/quarto/modo-quarto.ts` (+ `src/scripts/quarto/telemetria.ts`) | `modo-quarto.ts:741-766`, `telemetria.ts:737-801` | **OK** | Manteve `m.ligarTelemetriaModo(...)` da navbar (`19fd0e7`) recebendo o 9º parâmetro `aguardarDetalheTf = !params.has('bloco') && (params.has('detalhe') \|\| (opcoes.modo === 'parado' && tempoUrl === null))` da `main`. Em `telemetria.ts:760-764`, o `Promise.all` preserva `aguardarFuturas()` e `aguardarDetalheTraceFarm()` antes de marcar `quartoPronto = '1'`. |
| 2 | `src/scripts/quarto/quarto.ts` | `quarto.ts:841-851` | **OK** | Combinou a guarda única `if (!palco.estaContextoPerdido())` da navbar com o aquecimento sob demanda `garantirPorta().aquecer(renderer, scene, camera)` da `main` (evitando voltar ao antigo `porta.aquecer` síncrono). Semântica idêntica nos dois ramos (`vitrines` presente ou ausente). |
| 3 | `src/scripts/rotas/ciclo-pagina.ts` | `ciclo-pagina.ts:44-63` | **OK** | Manteve a vinculação enxuta de `a[data-proxima-obra]` da navbar e preservou integralmente a montagem sob demanda da Exposição TraceFarm da `main` (`obraId === 'tracefarm'`, classe `tf-exposicao-ativa`, `import('../tracefarm-produto/exposicao-scroll')`, guarda `signal.aborted \|\| !mainEl.isConnected` e `montarExposicaoTraceFarm(mainEl)`). |
| 4 | `src/scripts/rotas/roteador.ts` | `roteador.ts:229-238, 373, 464, 502, 515-538, 709-725` | **OK** | Preservou todos os comportamentos da `main`: `preferirLinkObra = true` em `garantirFoco` (`:229-238`), `restaurarPaginaAtual(true, false)` no `pageshow` BFCache (`:725`, sem pílula `[ TraceFarm ]`), guarda `!passagem.gerenciaPalco` (`:464`), `pausarInteracaoQuarto()` (`:373, 502`) e `silenciarNav` com `.committed/.finished.catch(() => {})` (`:515-535`), mantendo a estrutura enxuta da navbar. |
| 5 | `src/scripts/splash/animacao.ts` | `animacao.ts:84-100, 380-430` | **OK** | Preservou a assinatura e implementação de `prepararShadersAsync?: () => Promise<void>` (e seu `await` em `criarAnimacao`) da `main` junto ao getter de debug `_d` e helper `posicionarPoseFinal()` da navbar. |
| 6 | `tools/gauntlet/integra-rodada.mjs` | `integra-rodada.mjs:329-350, 405-412, 1475-1584` | **OK** | Preservou todas as asserções da Exposição TraceFarm da `main` (`obraId === 'tracefarm'`, `tfProduto === '1'`, `h1Visivel`, `headerWrOculto`, `voltarVisivel`, `navHidden === true`) em `testarItemA` e `testarItemF` (`semApi` e `semJs`), combinadas com `entrarViaLista(page, 'tracefarm')` da regra nova da navbar. |
| 7 | `tools/gauntlet/q6-rodada.mjs` | `q6-rodada.mjs:1227-1290, 1387, 1532, 1671, 1815, 2056-2195` | **OK** | Preservou o redirecionamento para `/obras/clipes/` nos testes de `body > header` global (pois `/obras/tracefarm/` oculta intencionalmente o header WhiteRoom) + `rectFolhaCentro` (`pw * 0.25`, linha `1815`, da `main` Q24), combinados com o fluxo de dois passos da navbar nova. |
| *Extra* | 4 arquivos auto-merged (`navegacao/index.ts`, `palco-ciclo.ts`, `passagem.ts`, `splash/controlador.ts`) | `passagem.ts:111-145`, `palco-ciclo.ts:69`, `controlador.ts:325-328, 532-558` | **OK** | `provedorComTraceFarm` (`gerenciaPalco: true`), evento `wr:quarto-ocioso-pronto`, `aguardarProximoQuadro()`, `setTimeout(liberarSplash, 80)` e ponte `window.__wrPonte` todos intactos. |

---

## 2. Auditoria dos commits pós-merge (`bd35317` e `5ee0bcf`) e rigor dos gates

1. **`bd35317` (`src/scripts/interface/navbar.ts:349`, `src/scripts/quarto/navegacao/index.ts:724-727, 773, 798-801`):**
   - Adiciona flag `silencioso` em `regPonte(null, !total && emPassagem())` durante `desligarTodos(false)` para desacoplar `pg.a` sem disparar `ativa = false` no meio do morph de `1,55 s` da TraceFarm, concluindo `regPonte(null)` quando `pausar()` é chamado ao fim da passagem (`!emPassagem()`).
   - Em `navbar.ts:349`, protege o ocultamento de `btnV` com `vVis || root.dataset.wrPassagem !== '1'` (e `navbar.ts:565` já bloqueia cliques durante `wrPassagem === '1'`).
   - **Avaliação:** correção legítima e limpa de integração; cobre ida, volta, passagem neutra (`/obras/clipes/`) e cancelamento sem efeitos colaterais.
2. **`5ee0bcf` (`tools/gauntlet/integra-rodada.mjs:1109-1117`):**
   - No subteste `c9` (`rotacaoNaExposicao`, `844×390`), trocou `aposRot.voltarX >= 0 && aposRot.voltarX <= 24 && aposRot.headerPadLeft === '50px'` por `aposRot.rBtn !== null && aposRot.rBtn.left >= 0 && aposRot.rBtn.right <= 844 && aposRot.rHdr !== null && aposRot.rBtn.left > aposRot.rHdr.right && overlap === 0`.
   - **Avaliação:** **mudança justificada, sem afrouxamento.** Na navbar nova (`19fd0e7`, `src/components/Header.astro:49`), `VOLTAR` mudou fisicamente da esquerda (`padding-left: 50px`) para a direita do cabeçalho fixo (`padding-left: 24px`). O teste continua exigindo presença integral dentro de `0..844 px`, separação à direita da logo e `overlap === 0`.
3. **Integridade dos demais gates:**
   - `git diff 19fd0e7..286ba78 -- tools/gauntlet/navbar-rodada.mjs` → **vazio** (contraste `>= 7:1`, `cruzaAresta`, orçamento `+4.096 B`, `totalFrames = 210`, `15/15` sabotagens 100% intocados).
   - `git diff 7fe5e0f..286ba78 -- tools/gauntlet/tracefarm-r4-rodada.mjs` → **vazio**.
   - `tools/gauntlet/q6-rodada.mjs` → **não alterado pós-merge** (manteve `maxDeltaLogoPx === 0`, `checkBuildBytes` e `5/5` sabotagens sem relaxamento).

---

## 3. Reexecução independente dos gates vs esperado

| Suíte | Esperado (`parte-6.md §6` / `navbar/estado.md`) | Relatado (`parte-7.md`) | Obtido pelo crítico | Veredito / Diagnóstico |
|---|---|---|---|---|
| `npm run check` | PASS (`0` erros, `0` warnings) | PASS (`182` arqs) | **PASS** (`0 errors, 0 warnings, 11 hints`, `182` arqs) | Confirmado. |
| `npm run build` | PASS (`8` páginas) | PASS (`2,06 s`) | **PASS** (`8` páginas em `3,03 s`) | Confirmado. |
| `integra-rodada.mjs --sem-build --sem-capturas` | **10/10 PASS** (`a–j`) | **10/10 PASS** | **10/10 PASS** (`a–j`, `consoleLimpo: true`) | Confirmado integralmente. |
| `q6-rodada.mjs` | **9/10 PASS** (`checkBuildBytes` estrutural) | **8/10 PASS** | **8/10 PASS** (`controleBase`, `menuDeObras`, `acessibilidade`, `fraseInicial`, `portaContato`, `corrida3gETrocaDom`, `sabotagens 5/5`, `consoleLimpo` PASS; FAIL apenas em `checkBuildBytes` e `headerContrasteEPosicao` em `844x390-dpr3` com `deltaLogo=26px`, `CLS=0`, `voltar4Obras=true`, contraste `18.09/7.92:1`) | **Consequência aceitável (não é defeito).** Detalhado abaixo. |
| `navbar-rodada.mjs --sem-build` | **20/20 PASS** (em `19fd0e7`, pré-TraceFarm/Q24) | **18/20 PASS** | **17/20 PASS** (`1039,5 s`, `consoleErros: 0`, `sabotagens: 15/15`, `bytes: PASS`, `desktop: 40/40`, `celular: 7/7`, `r4CabecalhoFixo: 10/10`, `r5HomeParede: 8/8`, `r4ListaColunas: 8/8`, `r4VersaoSimples: 10/10`, `semJsWebglPerf: PASS p95=0.8ms`). **3 FAILs:** (1) `r2Item2Varredura` (`114/115` em `844x390:aprox-tracefarm-aberto`), (2) `r3Varredura1Grau` (`844x390` `70/71` + `320x568` `70/71` em `320x568:aprox-porta-a`), (3) **`r3SaltoPorQuadro`** em `1103x848` (`maxForaDissolve=15.4px > 8px`, `swapsVisiveis=1`, `f=44`, `yaw=-17.4`, `wi:tracefarm`, `dx=15.4`). | **2 defeitos reais de integração + 1 fragilidade de timing no dissolve.** Detalhado na §6. |
| `tracefarm-r4-rodada.mjs --modo=completo --sem-build` | **PASS** (`FINAL=PASS`) | **PASS** (`FINAL=PASS`) | **FAIL** apenas em `regressaoR3R2.mobile4x` (`mobMorph4x.fps=21.8`, `p50Ms=24.9ms`, pico isolado `maxMs=1314.3ms`; `mobScroll3d4x.fps=26.8`; `idleMob=false`, `maxOverMob=0`). Todos os demais itens (Itens 1–3, R5 Itens 1–3, `desktop` `95.3/120.2 FPS`, `voltas10` `10/10`, `linkDireto` `h1=698ms`, `fallbacks`, `erros=0`, `consoleLimpo=true`) **PASS**. | **Alerta de desempenho / jitter de host** (`p50=24.9ms` = 40 FPS mediano derrubado por 1 stall de `1,31 s` com RAM livre em ~3–5 GB); reconfirmar em máquina calma após ajustes. |

### Classificação objetiva dos desvios relatados pelo integrador

1. **`q6` `headerContrasteEPosicao` (`deltaLogo=26px` em `844x390-dpr3`) → Consequência esperada e aceitável (NÃO é defeito nem regressão):**
   - Verificado em `git show e797f78:src/styles/global.css`: a baseline pré-navbar (`e797f78`) tinha a regra `@media (orientation: landscape) and (max-height: 500px) { html.quarto-ativo header > div { padding-inline-start: calc(1.5rem + 26px); } }` (`50 px`) unicamente para empurrar a logo para a direita e abrir espaço para o antigo botão `VOLTAR` à esquerda.
   - Com a navbar nova (`Header.astro:49`), `VOLTAR` fica à direita no cabeçalho fixo e o padding artificial de `+26 px` foi removido, restaurando o alinhamento consistente `px-6` (`24 px`, logo `|24 - 50| = 26 px`). `CLS = 0`, `voltar4Obras = true` e contraste `18.09/7.92:1` provam que a UI está melhor, não pior. Não mexer em `src/`.
2. **`navbar` `320x568:aprox-porta-a` (`r3Varredura1Grau` `70/71`, `item:clipes(g=40.3,s=37.3)`, `item:porta(g=39.5,s=35.5)`) → DEFEITO REAL DE INTEGRAÇÃO + REGRESSÃO VISUAL:**
   - Na inspeção visual da tela `320×568` com a Porta aproximada e `OBRAS` aberto, **`CLIPES` (letra `S`) e `CONTATO` (letra `O` + sublinhado ocre) ultrapassam a borda direita da folha da porta aberta e cortam diretamente sobre a fresta quente da Porta Q24**.
   - **Causa no código (parcialmente omitida pelo relatório):** não é apenas "iluminação aditiva da Porta da `main`". Em `src/scripts/interface/regua-movel.ts:91-102`, o layout para `w < 360 && vVis` ainda usa **coordenadas hardcoded** (`['clipes', 252 - bw, 452]`, `['porta', 252 - bw, 474]`), fixando a borda direita em `x = 252 px` quando a borda da folha aberta termina em `x ≈ 232 px`. Além disso, `src/scripts/interface/navbar.ts:353` restringe explicitamente a projeção dinâmica dos batentes da porta a `w >= 360` (`if (noQ && mob && ab && vVis && w >= 360)`).
3. **`navbar` `844x390:aprox-tracefarm-a` (`r2Item2Varredura` `114/115` e `r3Varredura1Grau` `70/71`, `item:pde(g=12.1,s=43.4)`, `cr=10.74`) → DEFEITO REAL NO GATE (severidade visual baixa, diagnóstico impreciso no relatório):**
   - O relatório (`parte-7.md:52`) atribuiu a falha à *"sombra/gradiente da vitrine TraceFarm colorida"*. **A inspeção visual da tela `844×390` contradiz esse diagnóstico:** a vitrine TraceFarm está no centro e projeta sua sombra para a esquerda; `PDE SOLVER STUDIO` está no canto inferior direito (`xR = 679 px`) sobre a **transição diagonal sol/sombra vinda da janela e da vitrine futura à direita** (adicionada na `main` em Q24/Parte 5 e não listada em `alvosCache` em `src/scripts/quarto/navegacao/index.ts:109`).
   - Visualmente o texto é totalmente legível (`cr=10.74:1`, `g=12.1 <= 16`, sem colisão com vitrine; disparou apenas a regra secundária `span > 22 && maxGrad > 4.0`). Ainda assim, quebra 2 suítes do gate da navbar e precisa de ajuste limpo para fechar o gate em `20/20`.

---

## 4. Auditoria independente de bytes (`gzip -9` em `dist/`)

Todos os números do relatório `parte-7.md §4` foram recalculados diretamente sobre o nosso `dist/` recém-compilado e **bateram no byte exato**:

| Métrica / Chunk | Relatado (`parte-7.md`) | Medido pelo crítico | Teto | Folga / Status |
|---|---:|---:|---:|---|
| `index.html` | `5.925 B` | `5.925 B` | — | OK |
| `_astro/Base.*.css` | `5.079 B` | `5.079 B` | — | OK |
| `_astro/Base.astro_*.js` | `196 B` | `196 B` | — | OK |
| `_astro/Splash.astro_*.js` | `31.911 B` | `31.911 B` | — | OK |
| **Home crítico direto** | **`43.111 B`** | **`43.111 B`** | `45.150 B` (Q6) | **`+2.039 B`** — **PASS** |
| `_astro/rotas.*.js` | `7.977 B` | `7.977 B` | — | OK |
| **Home crítico transitivo** | **`51.088 B`** | **`51.088 B`** | — | OK |
| `navbar` + `animacao` + `pecas` + `modo-quarto` + `navegacao` | `6.684 + 3.654 + 161.095 + 49.743 + 10.627` | idêntico (`231.803 B`) | — | OK |
| **Total 3D Fase 3 (Base)** | **`282.891 B`** | **`282.891 B`** | `292.149 B` | **`+9.258 B` bruta** (`+1.271 B` líquida após Q7 `5.939 B` + Q8 `2.048 B`) — **PASS** |
| **Delta Navbar vs `6a9af92` (`279.986 B`)** | **`+2.905 B`** | **`+2.905 B`** | `+4.096 B` | **`+1.191 B`** — **PASS** |
| **Arte TraceFarm Fase 4 (`detalhado.*.js`)** | **`24.255 B`** | **`24.255 B`** (`23,69 KiB`) | `25.600 B` (`25 KiB`) | **`+1.345 B`** — **PASS** |
| **Exposição TraceFarm no pacote base do Quarto** | **`0 B`** | **`0 B`** *(apenas `import()` dinâmico em `rotas.*.js`)* | `0 B` | **`0 B`** — **PASS** |
| Chunks sob demanda (`passagem-tracefarm`, `passaporte-3d`, `exposicao-scroll`, `tracefarm-produto.css`, `regua-movel`, `futuras`, `medidor`, `debug`, telemetrias) | `7.833 / 3.558 / 3.369 / 9.594 / 2.012 / 1.077 / 3.071 / 5.650 / 14.084 B` | **idêntico em todos** | fora da 1ª tela | **PASS** |

---

## 5. Inspeção visual (`docs/gauntlet/integra/critica-7/`)

As 8 capturas independentes foram geradas em Chrome D3D11 a partir de `dist/` e inspecionadas em tamanho real:

| Arquivo | Resolução | Observação visual |
|---|---|---|
| [1440x900-01-home.png](./critica-7/1440x900-01-home.png) | `1440×900` | **Limpa.** Cabeçalho fixo (`OBRAS`, `CONTATO`), mini-mundo colorido TraceFarm + Passaporte 3D vivo, `VERSÃO SIMPLES` no canto inferior esquerdo, sem cortes nem artefatos. |
| [1440x900-02-home-obras.png](./critica-7/1440x900-02-home-obras.png) | `1440×900` | **Limpa.** Modo 1 na parede (`PDE SOLVER STUDIO` em 2 linhas, `SETAC² 2026`, `TRACEFARM`, `CLIPES`), régua no teto, zero colisão com logo, porta, janela, passaporte ou vitrines. |
| [1440x900-03-tracefarm-foco.png](./critica-7/1440x900-03-tracefarm-foco.png) | `1440×900` | **Limpa.** TraceFarm em foco, `○ VOLTAR` à direita do cabeçalho fixo, Modo 2 em coluna no piso inferior direito com `TRACEFARM` destacado em ocre, `VERSÃO SIMPLES` livre. |
| [1440x900-04-tracefarm-entrada.png](./critica-7/1440x900-04-tracefarm-entrada.png) | `1440×900` | **Limpa.** Header WhiteRoom oculto, header próprio (`Quarto` + `traceFarm`), H1, CTA amarelo e Passaporte 3D com selo quadrado `#ffe100` íntegros. |
| [390x844-01-home.png](./critica-7/390x844-01-home.png) | `390×844` (`dpr 3`) | **Limpa.** Mini-mundo e Passaporte nítidos em `dpr 3`, `VERSÃO SIMPLES` e régua deslizante livres no piso. |
| [390x844-02-home-obras.png](./critica-7/390x844-02-home-obras.png) | `390×844` (`dpr 3`) | **Limpa.** Régua oculta e grade 2×2 no piso inferior abaixo de `VERSÃO SIMPLES`, bem espaçada e sem cortes. |
| [390x844-03-tracefarm-foco.png](./critica-7/390x844-03-tracefarm-foco.png) | `390×844` (`dpr 3`) | **Limpa.** Vitrine TraceFarm em foco, `VERSÃO SIMPLES` e `○ VOLTAR` livres no piso inferior. |
| [390x844-04-tracefarm-entrada.png](./critica-7/390x844-04-tracefarm-entrada.png) | `390×844` (`dpr 3`) | **Limpa.** Exposição TraceFarm mobile íntegra com header próprio, H1, CTA e Passaporte 3D completos na dobra. |

**Resumo visual:** **Nada quebrado à vista nas 8 telas de `1440×900` e `390×844`.** O único defeito visual real apareceu na captura diagnóstica de `320×568` na aproximação da Porta com `OBRAS` aberto (Defeito 1 abaixo).

---

## 6. Lista de defeitos (mais grave primeiro) e o que corrigir

1. **[MÉDIO — Defeito visual real + falha de gate] `320×568:aprox-porta-a` cruza borda da folha e fresta luminosa da Porta (`r3Varredura1Grau` `70/71`)**
   - **Onde:** `src/scripts/interface/regua-movel.ts:91-102` e `src/scripts/interface/navbar.ts:353-361`.
   - **Problema:** Coordenadas fixas (`252 - bw`) empurram `CLIPES` e `CONTATO` para fora da folha da porta aberta, cortando a fresta quente Q24 (`g=40.3/39.5, s=37.3/35.5`).
   - **O que fazer:** Remover o limite hardcoded `252` em `regua-movel.ts:91-102` (ou estender a projeção de batentes de `navbar.ts:353` para `w < 360`) de modo que a coluna direita termine estritamente dentro da folha da porta (`<= ~222 px` ou em coluna única/faixa livre abaixo da folha).
2. **[MÉDIO-BAIXO — Falha de gate da navbar + diagnóstico impreciso] `844×390:aprox-tracefarm-a` cruza sombra/feixe da janela e vitrine futura (`r2Item2Varredura` `114/115`, `r3Varredura1Grau` `70/71`)**
   - **Onde:** `src/scripts/interface/navbar.ts:470-505` e `src/scripts/quarto/navegacao/index.ts:109` (e `docs/gauntlet/integra/parte-7.md:52`).
   - **Problema:** Em `844×390`, `alvosCache` não considera as vitrines futuras adicionadas na `main` (Q24) nem a faixa de sombra no piso direito; `item:pde` cai sobre a transição luz/sombra (`g=12.1, s=43.4`, `cr=10.74`). O relatório atribuiu erroneamente à TraceFarm colorida.
   - **O que fazer:** Ajustar o cálculo da coluna em `navbar.ts:470-505` (ex.: recuar `colY`/`xR` ou penalizar a faixa de sombra/vitrines futuras) para fechar `r2Item2Varredura` (`115/115`) e `r3Varredura1Grau` (`71/71`) em `844×390`, e corrigir a explicação no relatório.
3. **[BAIXO — Fragilidade intermitente no dissolve] `r3SaltoPorQuadro` em `1103×848` acusou `15.4 px` / `1 swap` sob carga**
   - **Onde:** `src/scripts/interface/navbar.ts:99-115` (`go()`).
   - **Problema:** `go()` desliga `data-wr-dissolve` via `setTimeout(100)` + `setTimeout(115)` desacoplado de `rAF`; sob jitter de quadro durante a varredura de 210 quadros, `wi:tracefarm` reaparece em `yaw=-17.4` com salto acumulado (`15.4 px > 8.0 px`, `swapsVisiveis=1`).
   - **O que fazer:** Sincronizar o desligamento de `data-wr-dissolve = '0'` com 1 `requestAnimationFrame` após o término do fade-in (ou contar quadros em vez de `setTimeout` puro) para eliminar a corrida `setTimeout` × `rAF`.
4. **[ALERTA — Desempenho mobile 4×] `tracefarm-r4-rodada` falhou em `regressaoR3R2.mobile4x` (`21.8 / 26.8 FPS`) na nossa rodada**
   - **Onde:** `tracefarm-r4-rodada.mjs` (`mobile4x`: `mobMorph4x.fps=21.8`, `p50Ms=24.9ms`, `maxMs=1314.3ms`; `mobScroll3d4x.fps=26.8`).
   - **Problema:** Todos os testes funcionais e de layout da TraceFarm passaram (`0` erros), e a mediana do morph (`24.9 ms` = `40 FPS`) indica provável pico de carga/RAM da máquina (`1,31 s` em um quadro), mas o gate fechou `FINAL=FAIL` na execução independente.
   - **O que fazer:** Reexecutar `tracefarm-r4-rodada.mjs --modo=completo --sem-build` isolado após aplicar os ajustes 1–3 para confirmar `>= 30 FPS` em `mobile4x` sem stall.
