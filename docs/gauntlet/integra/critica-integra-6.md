# Crítica Independente — Integração Parte 6 (`12c2099`)

- **Alvo:** branch `GUSTAVOHOOO/galeria-integra`, ponta `12c2099` (`b595adb` merge de `ba0cebf` sobre `3ce7d98` / `main` `e450c7c`, + `a3d5221`, `3417b02`, `12c2099`; peças/guia de `c05ef34` sem `prototipo-a3`).
- **Veredito:** **PASS — 8,9 / 10** *(critério: `>= 8,5` e nenhuma falha perceptível pelo visitante)*.
  - O conjunto aprovado (`3ce7d98`, primeira tela, curva do `R`, porta aditiva, qualidade automática, BFCache, rotas, Q6) e a Exposição TraceFarm aprovada (`ba0cebf` + 2 micro-toques de CSS da R5) funcionam juntos sem regressões visíveis ao visitante. O mini-mundo colorido completo (ipê, colmeias, pedras, Casa do Mel, terreno em 3 patamares, água, trilha, vegetação) chega em chunk sob demanda (`24.257 B gz9`, **0 B** no crítico e **0 B** da Exposição no Quarto), dissolve via Bayer 4×4 sem estalo nem recompilação de shader (`16,7 ms` pior quadro a `1×`, `66,6 ms` a `4×`), e o passaporte em código com `"Passaporte de origem"` e selo quadrado `#ffe100` compõe a mesma mão da sala.
  - Descontos sem bloqueador visual: pico isolado de `66,6–74,9 ms` na chegada/fatiamento do chunk sob CPU `4×`, folga líquida justa (`+1.153 B`) até o teto da Fase 3, e imprecisões documentais em [parte-6.md](./parte-6.md) (notadamente `poseFinalParada PASS 0 px` desatualizado pós-`3417b02` e diagnóstico errado da origem dos `250 px` do passaporte).

---

## 1. Vitrine TraceFarm na sala, chunk sob demanda, dissolve e entrada no produto

- **Inspeção visual em tamanho cheio** ([critica/](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/integra-p6/critica/)):
  - `1440×900 dpr 1` ([01-quarto-chegada-1440x900.png](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/integra-p6/critica/01-quarto-chegada-1440x900.png), [02-quarto-vitrine-tf-aproximada-1440x900.png](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/integra-p6/critica/02-quarto-vitrine-tf-aproximada-1440x900.png)), `390×844 dpr 3` ([03](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/integra-p6/critica/03-quarto-390x844-dpr3.png), [04](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/integra-p6/critica/04-quarto-vitrine-tf-390x844-dpr3.png)) e `844×390 dpr 3` ([05](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/integra-p6/critica/05-quarto-844x390-dpr3.png), [06](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/integra-p6/critica/06-quarto-vitrine-tf-844x390-dpr3.png)), além de `1103×848` ([07](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/integra-p6/critica/07-quarto-1103x848.png)), `1635×664` ([08](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/integra-p6/critica/08-quarto-1635x664.png)) e `320×568 dpr 2` ([09](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/integra-p6/critica/09-quarto-320x568-dpr2.png)): todas as peças ficam contidas dentro da redoma de vidro, iluminação de museu e sombras coerentes com a sala ("da mesma mão"); o passaporte verde acima do vidro exibe `"traceFarm"`, `"EXEMPLO"`, `"Passaporte de origem"`, `"RASTREABILIDADE COMPROVADA"`, selo botânico e selo quadrado `#ffe100` nítidos.
- **Dissolve Bayer 4×4 e tempos de quadro** ([10-dissolve-inicio.png](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/integra-p6/critica/10-dissolve-inicio.png), [11-dissolve-meio.png](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/integra-p6/critica/11-dissolve-meio.png), [12-dissolve-pronto.png](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/integra-p6/critica/12-dissolve-pronto.png)):
  - Em `390×844 dpr 3` com CPU `1×`: pior quadro na janela do chunk **`16,7 ms`**, dissolve **`<= 8,4 ms`**, `0` quadros `> 50 ms`, `p50 = 8,3 ms`.
  - Em `390×844 dpr 3` com CPU `4×`: pior quadro na chegada/fatiamento **`66,6 ms`** (`2` quadros `> 50 ms`: `66,6 ms` e `58,3 ms` em `carregando`), enquanto o dissolve ficou em **`<= 24,9 ms`** (`p50 = 8,3 ms`). Compatível com os `53–65 ms` declarados e sem estalo visual.
- **1 clique na Vitrine → Exposição TraceFarm e 2 micro-toques CSS:**
  - Clique direto sobre a Vitrine TraceFarm no canvas em `1440×900` inicia imediatamente o morph 3D e entra em `/obras/tracefarm/` ([13](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/integra-p6/critica/13-tf-hero-1440x900.png), [14](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/integra-p6/critica/14-tf-hero-390x844-dpr3.png), [15](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/integra-p6/critica/15-tf-hero-844x390-dpr3.png)).
  - **Micro-toques R5 verificados em tamanho cheio:** cartão SERP no SEO em `seoP = 0,65` mantém folga limpa da linha amarela (`gapCardToRailPx = 6,53 px` em `844×390`, `21,93 px` em `568×320`, `4,97 px` em `320×568`; `0 px` de corte — [16-844x390](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/integra-p6/critica/16-tf-seo-844x390-dpr3.png), [16-568x320](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/integra-p6/critica/16-tf-seo-568x320-dpr3.png), [16-320x568](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/integra-p6/critica/16-tf-seo-320x568-dpr3.png)); barra `07` do Caminho separada da faixa `02 · MARKETING` em `journeyP = 0,453` com `overflowX = false` ([19-844x390](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/integra-p6/critica/19-tf-caminho-844x390-dpr3.png), [19-568x320](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/integra-p6/critica/19-tf-caminho-568x320-dpr3.png)).

---

## 2. Gates executados na porta `4431` (Chrome D3D11)

| Verificação | Resultado observado | Observações |
|---|---|---|
| `npm run check` & `npm run build` | **PASS** | `0 errors, 0 warnings, 11 hints` (180 arquivos) |
| `node --test tools/low-poly/test/*.test.mjs` | **PASS (126/126)** | `0` falhas; paridade do guia v1 e peças TraceFarm intactas |
| `integra-rodada.mjs --sem-build --sem-capturas` | **PASS (10/10, `a–j`)** | `consoleLimpo: true`, 20 voltas `0` falhas (`geo 52→52`, `tex 12→12`, `prog 16→16`, `+0,86 MB`), `abaOculta: 2×`, `ctxPerdido: 2×`, `portaParadaOk: true` |
| `tracefarm-r4-rodada.mjs --modo=completo --sem-build` | **PASS (`FINAL=PASS`)** | `erros=0`, `warnings=0`, Items 1–3, R5 Items 1–3, rolagem calma, 10 voltas (`geo 51→51`), 3G (`h1=753 ms < Three 4759 ms`), fallbacks |
| `q24-rodada.mjs` (completa + Sondas R4) | **11/14 (`Sondas R4: 4/4 PASS`)** | **Sonda 2 PASSOU 100%** (`FCP 0,818×`, `splash 0,676×`, `r0→r1 270,2 <= 310,7 ms`, `carregAposR1 73 ms`, `animando 98 ms`, `entrada 34,1 ms`). `curva R = 0 px`, `emendaT0 = 0 px`, `performance 0,806×`, `3/3` sabotagens PASS. 2 FAILs explicados na §3. |
| `q6-rodada.mjs` | **9/10 PASS** | `controleBase`, header 6 VPs, menu, a11y, sem frase, porta Contato ([21](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/integra-p6/critica/21-porta-repouso-1440x900.png), [22](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/integra-p6/critica/22-porta-hover-1440x900.png)), 3G+DOM e `5/5` sabotagens PASS; só `checkBuildBytes` FAIL. |
| `q5-rodada.mjs` | **9/11 PASS** | `15/15` cancelamentos/bordas, splash, 3G, BFCache `0%`, XSS 404, noJS/noGL, header `0 px`, `4/4` sabotagens PASS; 2 FAILs na §3. |
| `q2-rodada.mjs` | **8/11 PASS** | `checkBuildConsole`, `ate260IgualT6 0%`, `projecaoELuminancia`, `folhaDensa`, `14/14` exceções, `contextoParadoMemoria`, `5/5` sabotagens PASS; 3 FAILs na §3. |
| `qualidade-rodada.mjs --sem-build` | **19/25 PASS** | `4/4` controles (`462981d`, `ab459e9`, `754fee1`, `301997d`) e `4/4` sabotagens PASS; 6 FAILs na §3. |

---

## 3. Veredito com prova para cada FAIL declarado (e divergência encontrada)

1. **`q24` · `poseFinalVsBaseline` (`foraMascaraDiffPx = 250 px`, `0,0234%`):**
   - **Classificação:** **Gate com caixa curta (`5 px`) para o passaporte novo** (não é defeito do site, mas **a explicação em `parte-6.md` está incorreta**).
   - **Prova:** `parte-6.md` §6 atribuiu os `250 px` à *"sombra do novo passaporte em código sobre o piso vs 49927cd"*. Inspecionando diretamente o PNG gerado `mascara-pose-final.png`, há **0 px vermelhos no piso** — todos os `250 px` vermelhos estão na **borda superior da própria capa verde do passaporte** (`y ≈ 259..264`), que sobe `~5 px` acima do limite superior `y0 = 265` da caixa `tf-vitrine-passaporte`.
2. **`q24` · Divergência não declarada — `poseFinalParada` (`32.753 px` / `2,5272%` → `criterio5MascaraEVitrines: FAIL`):**
   - **Classificação:** **Relato desatualizado em `parte-6.md` + gate comparando modos distintos pós-`3417b02`** (não é defeito visual no site).
   - **Prova:** `parte-6.md` §6 declara `poseFinalParada PASS (0 px)` (`12/14`). Na ponta `12c2099`, `q24-rodada.mjs` reprova `poseFinalParada` com exatos **`32.753 px`** porque o commit `3417b02` passou a carregar o mini-mundo colorido em `/?quarto` parado (`parada.png`), enquanto `f_final.png` (`/?quarto&t=0` avançado até `1,75 s` sem `?detalhe=1`) permanece no bloco cinza.
3. **`q24` · Sonda 2 (`primeiraTelaAFrio`):**
   - **Classificação:** **Variância de cold-boot no host na execução do integrador — sem regressão**.
   - **Prova:** na nossa execução com máquina calma (`5,38 GB` livres), a Sonda 2 **PASSOU 100%** (`FCP 0,818×`, `splash 0,676×`, `r0→r1 270,2 ms <= 310,7 ms` do `emptyHtml`, `carregandoAposR1 73,0 ms`, `animando 98,0 ms`, `entrada 34,1 ms`, `compilesAposTroca = 0`).
4. **`q2` · 3 FAILs:**
   - `descidaIgualQ1` (`8,1806%`, não `2,5755%`): **gate com base/parâmetro descasado** — `q2-rodada.mjs` compara `HEAD` em `/?quarto=entrada&t=0&vazio` (sem vitrines) contra `main` (`e450c7c`) em `/?quarto=entrada&t=0` (com vitrines); `t=0..1,00` dá `0%` e `t=1,25..` sobe para `6,73–8,18%`.
   - `headerFinalECls` (`foraDoQuarto = 0%`, `noQuarto.transparenciaFaixa = 567/3796 px`): **gate antigo (Q2 pré-Q6)** — `foraDoQuarto` zerou contra `main` (`e450c7c`), e a falha em `noQuarto` ocorre porque `medirTransparenciaFaixaHeader` só exclui `linkRect` (logo), contando os botões `"Obras v"` e `"Contato"` da Q6.
   - `semEngasgo4x` (**`desk 74,9 ms` em `relS=3,351 s` / `mob 74,8 ms` em `3,409 s`** vs `<= 50 ms`): **efeito novo da Parte 6 sob CPU `4×`** (em `3ce7d98` passava em `24,9 / 25,0 ms`), causado pelo parse/fatiamento inicial de `detalhado.*.js` (`68 KB` raw) em `tQuarto ≈ 0,75–0,87 s`. Imperceptível em CPU `1×` (`16,7 ms`, `0` quadros `> 50 ms`).
5. **`qualidade` · 6 FAILs (`19/25` PASS):**
   - `desktopIntacto` (`3,6673%` e `3,1789%` vs `2b0bbc9`) e `bytesHome` (`+38.235 B` vs `462981d` somando todos `_astro/*`): **gates com base velha**.
   - `celularEntradaEParado`, `r3LigacaoNavegacao`, `r4ExcecaoNoVoo` (`widthNaVolta = 585`): **gate lendo `canvas.width` antes do fim da passagem** (`200–250 ms` após `pathname === '/'`, durante o morph de `1,55 s` da TraceFarm de `ba0cebf`). Prova no `audit-live.mjs` (`390×844 dpr 3`): com `wrPassagem === '1'` (`+250 ms`), `width = 585`; imediatamente após `wrPassagem` limpar, **`width = 1170`** e **`drawsParado800ms = 0`**.
   - `comparacaoFullSize390` (`razaoLinhas2 = 0,679 < 0,80`, `razaoLinhas15 = 0,607 < 0,75`, com `deltaCam = 0`, `deltaLum <= 0,04`, `diffRoundtrip = 0%`): **efeito novo esperado do mini-mundo colorido na métrica do gate** (não é bug de DPR/linhas). Prova A/B controlada em `390×844 dpr 3`: `/?quarto&bloco=1` dá `48 → 42` (**`razao = 0,875` PASS**), enquanto `/?quarto` colorido dá `56 → 38` (**`razao = 0,679`**) pela suavização de bordas finas coloridas do mini-mundo entre `dpr 3` e `dpr 2`.
6. **`q6` · `checkBuildBytes`:**
   - **Gate somando chunks sob demanda** (`medirBytesHome` soma todo `_astro/*.js/.css` exceto debug/medidor/telemetria, incluindo `detalhado`, `futuras` e Exposição TraceFarm). `homeCriticoGz` vs `e797f78` está em `-52 B`.
7. **`q5` · 2 FAILs:**
   - `checkBuildBytes` (`+9.801 / +21.599 B`): **gate com base velha Q5 solo** (`41.794 / 257.333 B`, teto `8.192 B`).
   - `vinteIdasEVoltas` (`ida-0`: `524,1 ms` desk / `465,8 ms` mob em `4×`, mediana `8,3 ms`, `p95 = 16,7 ms`): **herdado da Exposição TraceFarm (`ba0cebf`)**, não da Parte 6 (já media `440–499 ms` em `docs/gauntlet/produto/rodada-3..4/q5-final/`, pelo `drawImage(canvasWebgl)` síncrono + carga inicial de CSS/JS na 1ª entrada sob `4×`). *(Obs.: `parte-6.md` atribuiu à Q5 solo citando `307,9/365,9 ms`.)*

---

## 4. Auditoria de código, conflitos, limites, `prototipo-a3`, sabotagens e bytes

- **Conflitos e preservação:** `tracefarm.ts` combina corretamente `contexto.materialSimbolo` da Q24 com o passaporte em código de `ba0cebf` (`"Passaporte de origem"`, selo quadrado `#ffe100`, `descartar()` completo); `roteador.ts` preserva `restaurarPaginaAtual(true, false)` (BFCache sem pílula) e `gerenciaPalco`/`pausarInteracaoQuarto()`/Navigation API `.catch`; `passagem-tracefarm.ts` substituiu `obterCantosVidroMundo()` via `obbMundo` (`0 B` em `modo-quarto`) e restaura `dprCheio`; `palco.ts` verifica `dprDiferente(renderer.getPixelRatio(), dprAlvo)` no `retomar()`.
- **Gates e `prototipo-a3`:** `git diff 3ce7d98..12c2099 -- tools/gauntlet/` confirma zero afrouxamento de limites (`q24-r4-sondas` implementou `EMPTY HTML` conforme `critica-integra-5-r2.md`; `q24-rodada` adicionou a 3ª caixa da Vitrine TraceFarm; `q6-rodada` apontou os 4 checks de `body > header` para `/obras/clipes/`). `/prototipo-a3/` retorna **`404`**, e `src/` / `public/` não contêm `prototipo-a3` (apenas fixtures históricas via `git show c05ef34:...` nos testes `tools/low-poly/test/`). Repositório da Trace (`P-gina-Institucional-Trace-Farm`) permaneceu intocado (`52` linhas no `git status --porcelain`).
- **Sabotagens próprias executadas (`audit-live.mjs`, sem editar código):**
  1. Abortar `_astro/detalhado*.js` no `/`: Quarto permanece estável no bloco cinza (`detalhe: 'bloco'`, `quartoAtivo: true`) e clique para `/obras/tracefarm/` funciona sem erros.
  2. Abortar `_astro/passagem-tracefarm*.js`: roteador cai limpo em `passagemNeutra`, abre `/obras/tracefarm/` (`tfProduto: '1'`), limpa `wrPassagem` e volta ao Quarto (`quartoAtivo: true`).
- **Bytes verificados em `dist/` (`gzip -9`):**
  - Home crítico direto: `6.128` (`index.html`) + `5.334` (`Base.css`) + `129` (`Base.js`) + `31.929` (`Splash.js`) = **`43.520 B`** (`-1.630 B` abaixo de `45.150 B`).
  - Home crítico transitivo (+ `rotas.js` `8.075`): **`51.595 B`**.
  - Total 3D Fase 3: `+ 1.410` (`navbar`) `+ 4.419` (`animacao`) `+ 161.301` (`pecas`) `+ 49.934` (`modo-quarto`) `+ 10.273` (`navegacao`) = **`278.932 B`** (folga bruta `+13.217 B` até `292.149 B`; após reservas `12.064 B` [Q7 `5.939` + Q8 `2.048` + Navbar `4.077`], folga líquida **`+1.153 B`**; ou `+1.299 B` com `11.918 B` da R2).
  - Chunk sob demanda Fase 4 (`_astro/detalhado.roq21Asr.js`): `68.261 B` raw / **`24.257 B gz9`** (`23,69 KiB <= 25 KB`).
  - **Exposição TraceFarm no Quarto:** **`0 B`** (verificado por grafo de imports em `dist/` e requisições de rede no carregamento de `/`; apenas prefetch HTML `/obras/tracefarm/` `12.243 B gz9` quando enquadrada).

---

## 5. Riscos residuais e o que ficou sem conferir

1. **[MENOR] Pico de `66,6–74,9 ms` na chegada/fatiamento de `detalhado.*.js` em CPU `4×`:** não aparece em CPU `1×` (`16,7 ms`), mas aciona `q2 semEngasgo4x` (`<= 50 ms`).
2. **[MENOR] Folga líquida apertada (`+1.153 B`) até `292.149 B`:** requer manter Q7/Q8/Navbar enxutos ou sob demanda.
3. **[HIGIENE] Gates herdados + relato `parte-6.md`:** `parte-6.md` cita `poseFinalParada PASS 0 px` (desatualizado após `3417b02`), atribui os `250 px` do passaporte ao piso e usa números `q2`/`q5` pré-`e450c7c`/`ba0cebf`. Os gates precisam de atualização em tarefa própria para aguardar `wrPassagem !== '1'` (`qualidade`), excluir chunks sob demanda (`q6`/`qualidade`) e ajustar `y0` da caixa do passaporte (`265 → 257`) + `?detalhe=1` no `seek(1,75)` (`q24`).
4. **Não conferido nesta crítica:** aparelhos físicos reais (iPhone 13 / Redmi Note 9S) e re-execução isolada das worktrees de controle `3ce7d98` e `ba0cebf` (validados pelos controles integrados nos gates + sabotagens próprias em rede).
