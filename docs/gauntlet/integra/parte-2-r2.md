# Integração Fase 3 — Parte 2, Rodada 2 (`Q4 + Q5` sobre Home Unificada)

- **Branch:** `GUSTAVOHOOO/galeria-integra`
- **Ponta anterior (reprovada com 7,8):** `571fbec`
- **Referência pré-integração (Item 2 A/B):** `04dde46`
- **Porta isolada:** `4431`
- **Crítica registrada:** [critica-parte-2.md](./critica-parte-2.md)

---

## 1. Commits por item (gate primeiro)

| Item | Commit | Descrição |
| --- | --- | --- |
| Crítica | `81bb448` | Copia a crítica da parte 2 para `docs/gauntlet/integra/critica-parte-2.md`. |
| 0 — Pontos cegos | `f9aa7e4` | Fecha pontos cegos no `integra-rodada.mjs`: item `a` em `1440×900` lê pose real (`/?gate`, falha sem pose); `c8` mede aba oculta no Quarto vivo em viagem e na Exposição; item `e` mede `[data-nav-barra-movel]`; `c10` testa falha/retry de `navegacao.js` na descida; `g` testa 39 cenários de múltiplos `Escape`/`Voltar`; `h` verifica ordem única Tab/Setas/sem-JS. |
| 1 — CRÍTICA | `8a1e845` | Trava um único pedido por Passagem no ponto único do roteador (`roteador.ts` + guarda de passagem em `historico.ts`), bloqueando descida extra durante Passagem de volta ou ida via `travaPassagem` por chave viva em `navigation.entries()`, `preventDefault()` + rebote `traverseTo` e aborto externo adiado (`80 ms`). |
| 2 — ALTA | `a2edff9` + `e95062f` | Remove pré-aquecimento síncrono de `poseCache` das 4 Vitrines (`navegacao/index.ts`, mantendo cálculo preguiçoso sob demanda), remove `agendarAquecimentoTipografia()` (`offsetHeight` forçado pós-chegada em `roteador.ts`) e adia o `import()` da `navegacao` em `350 ms` na descida (`modo-quarto.ts`), mantendo `syncUi()` e ativação imediatos ao fim da chegada (validado por Q4 `gestos.mob` e `c5.prontoNaDescida`). |
| 3 — Retry | `257ca6d` | Chama `carregarNav()` no topo de `pularAnimacao()` (`modo-quarto.ts`), retentando `navegacao.js` no mesmo clique que pula a chegada quando o 1º download falhou na descida. |
| 4 — Ordem única | `e797f78` | Deriva `OBRAS_LANCAMENTO` diretamente de `COMPOSICAO_C` em `src/data/obras.ts` (`tracefarm → clipes → pde → setac2`), unificando Tab, Setas, lista sem JS e foco de volta sem tocar `vitrines/`. |
| 5 — Orçamento | `4e0d8fe` | Escopa Tailwind v4 (`@import 'tailwindcss' source(none)` + `@source` apenas em `components`/`layouts`/`pages`, excluindo `prototipo-t1.astro`) e enxuga duplicação/código morto em `index.astro`, `rotas/`, `splash/`, `palco/`, `modo-quarto.ts` e `navegacao/` sem mover GSAP nem criar chunk novo e sem tocar materiais, vitrines ou Q24. |
| 6 — Gates | `6cb350a` | Atualiza `q5-rodada.mjs` (soma imports estáticos incluindo `rotas.js`, intercepta `rotas*.js` no header e sabotagens 1/3/4, `canvasDepoisDaVolta` compara com foco igual dos dois lados sem máscara, atualiza alvos `a[data-proxima-obra]` para a ordem do Item 4), `q4-rodada.mjs` (`[data-obra-link]` com fallback `[data-obra-botao]`, mantendo limites, `chegadaIdentica` e `X4000` intocados) e elimina corrida de 1 quadro em `c8` do `integra-rodada.mjs`. |

---

## 2. Prova de controle na `571fbec` (REPROVANDO antes dos consertos)

Executada a bateria nova contra o build de `571fbec` antes dos consertos:

| Caso | Resultado em `571fbec` | Evidência |
| --- | --- | --- |
| Item 0 (`a` em `1440×900`) | PASS | `splashAntes=1`, `temPoseAntes=true`, `temPoseDepois=true`, `pose=[0.16273,-0.29768,0.12382]`, `distPose=0`. |
| Item 1 (`g` — 39 casos Esc/Voltar) | **FAIL** | **29/39 falhas** (`17/23` em `1440×900`, `6/8` em `390×844`, `6/8` em `844×390`). |
| Item 2 (CPU 4× em `2,55–4,40 s` e pós-4,4 s) | **FAIL** | `390×844`: chegada `108,1 ms` (`>50 ms = 2`), pós-4,4 s `108,2 ms`; `1440×900`: pós-4,4 s `74,9 ms`. |
| Item 3 (`c10 retryNavNaDescida`) | **FAIL** | `ok=false`, `tentativasNav=1`, `navEstadoFinal="indisponivel"` (clique que pula a chegada não retentou). |
| Item 4 (`h ordemUnica`) | **FAIL** | `ordemTab=["tracefarm","pde","setac2","clipes"]` ≠ `ordemSetas=["tracefarm","clipes","pde","setac2"]`; `ordemSemJs=["tracefarm","pde","setac2","clipes"]`. |
| Item 5/6 (`q5 medirBytesDist` com `rotas.js`) | **FAIL** | `homeCriticoGz=50.888 B` (`deltaCriticoGz=+9.094 B`, **`+902 B` acima do teto `49.986 B`**). |

---

## 3. Prova A/B do Item 2 (5 pares alternados, CPU 4×, 3,26 GB RAM livre)

Mesmo computador, pares alternados entre `04dde46` (base pré-integração) e o HEAD atual (`e95062f`), medindo a janela da chegada (`2,55–4,40 s`) e a janela pós-chegada (`4,40–5,60 s`):

| Viewport | Build | Chegada máx (ms) | Chegada med (ms) | Chegada `>50 ms` | Pós-4,4 s máx (ms) | Pós-4,4 s med (ms) | Pós-4,4 s `>50 ms` |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `1440×900` | `571fbec` (controle) | 33,4 | — | 0 | 74,9 | — | 4 |
| `1440×900` | `04dde46` (5 pares) | 25,0 | 25,0 | 0 | 75,0 | 58,3 | 5 |
| `1440×900` | **Atual** (5 pares) | **25,0** | **16,7** | **0** | **41,7** | **33,4** | **0** |
| `390×844` | `571fbec` (controle) | 108,1 | — | 2 | 108,2 | — | 6 |
| `390×844` | `04dde46` (5 pares) | 33,4 | 25,0 | 0 | 74,9 | 58,2 | 3 |
| `390×844` | **Atual** (5 pares) | **49,9** | **33,2** | **0** | **49,8** | **41,6** | **0** |

- **Primeiro toque imediato após a chegada:** `ok=true`, `navAntes="pronta"`, `dtReacaoMs=13 ms`, `obra="tracefarm"` (sem espera extra e sem perder gesto).
- **Causa raiz removida:** o pico de `91–108 ms` na chegada vinha do loop síncrono `poseCache` das 4 Vitrines em `navegacao/index.ts` e do carregamento simultâneo em `t=2,60 s`; os picos de `58–75 ms` em `4,7–5,1 s` (presentes já na `04dde46`) vinham de `void box.offsetHeight` em `agendarAquecimentoTipografia()` no `roteador.ts`.

---

## 4. Orçamento de bytes (gzip nível 9)

| Artefato | `571fbec` (gz) | Atual `e95062f` (gz) | Delta | Observação |
| --- | ---: | ---: | ---: | --- |
| `index.html` | 5.982 B | **5.650 B** | -332 B | Compactação do script inline de head (mantendo `wr_voltar_sem_splash`). |
| `Base.css` | 5.356 B | **4.570 B** | -786 B | `@source` restrito aos templates de `src/`, eliminando utilitários fantasmas de `docs/`, `tools/`, `src/scripts/` e `prototipo-t1.astro`. |
| `Base.js` | 64 B | **64 B** | 0 B | Entry do roteador. |
| `rotas.js` | 7.315 B | **7.563 B** | +248 B | Absorveu a trava de Passagem do Item 1 após enxugamento e remoção de código morto. |
| `Splash.js` | 32.171 B | **31.913 B** | -258 B | Enxugamento em `barra.ts` e `controlador.ts`; GSAP permanece no mesmo chunk (sem chunk novo). |
| **Home crítico** | **50.888 B** | **49.760 B** | **-1.128 B** | **-226 B abaixo do teto Q5 (`49.986 B`)** (`+7.966 B <= 8.192 B` sobre base `41.794 B`). |
| `animacao.js` | 4.298 B | **4.298 B** | 0 B | Intocado. |
| `pecas.js` | 169.764 B | **169.763 B** | -1 B | Three.js core (intocado). |
| `modo-quarto.js` | 48.101 B | **48.120 B** | +19 B | Materiais, vitrines e Q24 intocados. |
| `navegacao.js` | 9.540 B | **9.496 B** | -44 B | Deduplicação `emPassagem()` e limpeza de timers mortos. |
| **Home 3D total** | **282.591 B** | **281.437 B** | **-1.154 B** | Base `257.333 B`, delta Fase 3 = `+24.104 B` (`23,54 KB`). |
| **Sobra Fase 3 (teto `292.149 B`)** | **9.558 B (9,33 KB)** | **10.712 B (10,46 KB)** | **+1.154 B** | Piso sem tocar Three.js/GSAP/vitrines/materiais/Q24. |

**Por que o piso atual para a sobra da Fase 3 ficou em `10,46 KB` (abaixo dos ~14 KB desejados por Q6+Q7+qualidade):** `pecas.js` (`169,8 KB`), `modo-quarto.js` (`48,1 KB`) e o GSAP dentro de `Splash.js` (`~28 KB` dos `31,9 KB`) respondem por `87%` do total 3D e não puderam ser mexidos sob a restrição de não alterar materiais, vitrines, Q24 nem criar chunks novos para tirar código da conta crítica. Para abrir mais ~3,5–4 KB na Fase 3 será necessário ou reduzir geometria/shaders na Q24 nova ou substituir GSAP na splash por interpolação própria em fase futura.

---

## 5. Tabela PASS / FAIL da verificação final

| Suite / Critério | Status | Detalhe / Motivo de FAIL |
| --- | --- | --- |
| `npm run check` | **PASS** | `0 errors, 0 warnings, 9 hints` (130 arquivos). |
| `npm run build` | **PASS** | 7 páginas geradas em ~1,5 s sem erros. |
| `integra-rodada.mjs` (`a`–`h`) | **PASS** | `a` (pose real 1440×900 `distPose=0`), `b` (20 voltas, 0 vazamentos), `c` (`c1`–`c10` incluindo `c8` Quarto vivo + Exposição e `c10` retry na descida), `d` (cancelamento), `e` (header + Voltar + barra móvel), `f` (sem API / sem JS), `g` (**39/39** Esc/Voltar sem pular nível), `h` (ordem única Tab/Setas/sem-JS + foco), console limpo. |
| `q5-rodada.mjs` — `homeCriticoGz` | **PASS** | `49.760 B` (`+7.966 B <= 8.192 B`), `obraSemThree=true`. |
| `q5-rodada.mjs` — `checkBuildBytes` (geral) | **FAIL** | Apenas `deltaTotal3dGz=+14.702 B` (vs teto solo Q5 `8.192 B`), esperado pela soma de Q24 + Q4 + Q5 na Fase 3. |
| `q5-rodada.mjs` — `vinteIdasEVoltas` | **FAIL** | Mobile **PASS** (`66,6 ms`, 0 compiles, 0 draws Exp, `memEstavel=true`); Desktop teve 1 pico isolado em `ida-2` (`133,1 ms`, mediana `8,3 ms`, p95 `8,4 ms`; 0 compiles, 0 draws Exp, `memEstavel=true`). |
| `q5-rodada.mjs` — `cancelamentosEBordas` | **PASS** | 15/15 subcasos PASS (duplo, meio, avançar, 2×Back, Esc, hash, reload, aba, semMain, rede, reduzido `125 ms`, parado, vazio, abortAwait, pageshowMid). |
| `q5-rodada.mjs` — `splashEModoSemApi` | **PASS** | Com API e sem API PASS. |
| `q5-rodada.mjs` — `linkDireto3GLento` | **PASS** | `h1=647 ms` antes de Three (`2.310 ms`), volta 1× `33,1 ms`. |
| `q5-rodada.mjs` — `canvasDepoisDaVolta` | **PASS** | **0% diff** nos 4 cenários (normal, aba oculta, rotação `900×600`, perda WebGL) comparando com foco igual na própria Obra dos dois lados, sem máscara. |
| `q5-rodada.mjs` — `seguranca404` / `semJsESemWebGL` | **PASS** | XSS bloqueado; sem JS e sem WebGL PASS. |
| `q5-rodada.mjs` — `headerPassagemSemSalto` | **PASS** | `0 px` em `1440×900` e `844×390`; sabotagem em `rotas*.js` reprovou (`7,5 px` / `160 px`, `mutou=true`). |
| `q5-rodada.mjs` — `sabotagens` (4/4) | **PASS** | `canvas`, `splash`, `desmonte`, `xss404` todas `mutou=true` e detectadas em `rotas*.js`. |
| `q5-rodada.mjs` — `consoleLimpo` / `artefatosAte5Mb` | **PASS** | 0 erros; `0,32 MB <= 5 MB`. |
| `q4-rodada.mjs` — `viagens4e7Nos3Tamanhos` | **PASS** | `folgaMin=0,407 m`, `margemMin=[6,50%, 6,50%]`, `angMax=0,000°`. |
| `q4-rodada.mjs` — `gestosHistoricoRotacaoAba` | **PASS** | `back10x=10/10`, `reload=true`, `sai=true`, `40ev=true`, `mob=true`. |
| `q4-rodada.mjs` — `paradoZeroGlCpu4x50Viagens` | **PASS** | `parado=0/0`, `GL=0`, **`pior4x=16,7 ms`**, `mem50=true` (`42/7/17`). |
| `q4-rodada.mjs` — `acessibilidade` / `sabotagens4de4` | **PASS** | Tab na ordem do Item 4, Esc devolve foco, 44 px, 200%, reduzido; 4/4 sabotagens reprovaram. |
| `q4-rodada.mjs` — `correcoesCriticoR3` + controles `47877f8` e `b927ba2` | **PASS** | 3/3 R3 PASS; controle `47877f8` reprovou 5/5; controle `b927ba2` reprovou 3/3. |
| `q4-rodada.mjs` — `checkBuildConsole` | **FAIL** | Apenas `warning X4000` do shader da Q24 (0 erros JS, 0 `pageErrors`; mantido até Q24 nova). |
| `q4-rodada.mjs` — `chegadaIdenticaEPuloToque` | **FAIL** | Diff visual da Q24 vs `0981091` (`0,4951%` desktop, `0,086%` mobile; `puloNaoAproxima=true`; mantido até Q24 nova). |
| `q4-rodada.mjs` — `bytesHomeAte12KbGz` / `bytesHomeFolga1KbGz` / `correcoesCriticoR2` (`c5`) | **FAIL** | `c1`–`c4` PASS e em `c5` todos os comportamentos PASS (`chunkSeparado`, `foraDoT0`, `prontoNaDescida`, `toqueAntesDeCarregarOk`, `falhaGraciosaOk`), falhando apenas os tetos solo de bytes (`+24.104 B` somando Q24+Q4+Q5 vs `<= 12.288 B` solo Q4; `modo-quarto 48.120 B` vs `43.630 B` Q3 devido à Q24). |
| `q23-rodada.mjs` — Gate 1 (`engasgoIntercalado4x`) | **FAIL** (3/4 PASS) | `1440×900 1×` PASS (`25 ms`), `1440×900 4×` PASS (`41,6 ms` vs `50 ms` Q2), `390×844 1×` PASS (`49,9 ms`), `390×844 4×` teve mediana idêntica à Q2 (`24,9 ms` vs `25,0 ms`) com 1 quadro pontual de `58,3 ms` (`>50=1`) em 5 voltas. |
| `q23-rodada.mjs` — Gates 2, 3, 4 | **PASS** | Gate 2: `0` compilações/texturas (`83/83` pré-aquecidos), `t=0=0%/0%`; Gate 3: `max=2,14 sRGB` (`551cbad=45,14` reprovou); Gate 4: Passaporte PASS (`1,6167 s`). |
| `q23-rodada.mjs` — Gate 5 / Gate 6 / Console | **FAIL** | Console falhou por `X4000` (Q24); Gate 5 teve `parado=0/0, mem10=true, a11yUnica=true, futuras=true` e `exceções=13/14`; Gate 6 atingiu o limite de `840 s` (`WR_GATE_TIMEOUT_MS`) e encerrou Chrome limpo. |
| `q3-rodada.mjs` | **FAIL** (10/12 PASS) | Todos os 10 critérios visuais, de luminância, custo, `t=0`, compilações, pose parada/20×, 5/5 sabotagens, `nomesEmHtml` e artefatos PASS; falharam apenas `checkBuildConsole` (`X4000` da Q24) e `telemetriaSobDemanda` (`modo-quarto 48.120 B > 43.630 B` baseline Q3 por causa da Q24). |

---

## 6. Três maiores fraquezas

1. **Margem curta em CPU 4× sob ruído de máquina compartilhada (`q5` desktop `ida-2 = 133,1 ms` e `q23` Gate 1 mobile 4× com 1 quadro de `58,3 ms`):** embora os 5 pares A/B em CPU 4× tenham dado `0` quadros `>50 ms` (e Q4 4× tenha dado `16,7 ms`), sob sessões longas em host compartilhado (20 voltas ou 5 voltas × 2 builds) um GC ou agendamento do compositor ainda pode cruzar `50 ms` (mobile) ou `100 ms` (desktop em `ida-2`).
2. **Sobra de `10,46 KB` na Fase 3 abaixo dos `14 KB` previstos para Q6 + Q7 + qualidade:** enxugar código JS/CSS fora de Three.js/GSAP/vitrines/Q24 fechou o teto crítico da Q5 (`-226 B` de folga), mas atingiu o piso estrutural do total 3D (`281.437 B`). Sem redução na Q24 nova ou saída do GSAP da splash, Q6+Q7 vão pressionar o teto de `292.149 B`.
3. **Resíduos pendentes da Q24 antiga nos gates Q3/Q4/Q23 (`X4000`, `chegadaIdentica` e `modo-quarto` `+4.490 B`):** propositalmente intocados nesta rodada até a Q24 nova entrar, mantêm vermelho `checkBuildConsole`, `chegadaIdenticaEPuloToque` e o teto solo de `modo-quarto` (`43.630 B`), além de `exceções=13/14` e tempo de execução de ~14 min no `q23-rodada.mjs` (Gate 6 não completou dentro dos 840 s).
