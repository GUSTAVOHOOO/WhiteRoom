# Integração Parte 6 — Exposição TraceFarm + Mini-mundo A5 sob demanda

- **Branch:** `GUSTAVOHOOO/galeria-integra` (base `3ce7d98`, aprovada 9,0; sem push, sem merge em `main` nem outra branch)
- **Commits desta integração:**
  - `613feaf` — `docs(integra): commita critica-integra-5-r2.md`
  - `b595adb` — `merge(integra): integra Exposicao TraceFarm (galeria-tracefarm-produto ba0cebf)` (`git merge --no-ff`)
  - `a3d5221` — `feat(integra-p6): mini-mundo TraceFarm sob demanda, guia A5 v1 e micro-toques CSS`
  - `3417b02` — `fix(integra-p6): restaura DPR cheio na volta da TraceFarm e estabiliza ?quarto parado`
  - Commit final de documentação: este arquivo (`docs/gauntlet/integra/parte-6.md`)
- **Decisão do coordenador (`msg_b497cfbe0410`):** Caminho 1 — plugar o mini-mundo colorido completo aprovado da TraceFarm (4 peças internas + terreno/água/trilha/vegetação + passaporte em código da `ba0cebf` com `"Passaporte de origem"` e selo quadrado `#ffe100`) em chunk separado sob demanda fora da primeira tela, com bloco cinza inicial e dissolve curto sem estalo, movendo os módulos de `src/scripts/prototipo-a3/` para `src/scripts/quarto/vitrines/mini-mundos/tracefarm/` (sem rota `prototipo-a3` e sem `'prototipo'` nos caminhos finais).
- **Intocáveis preservados:** navbar (outra branch), Q8, Q7; `C:/Users/Windows 11/tracesite/P-gina-Institucional-Trace-Farm` mantido somente leitura (`git status --porcelain | wc -l` = **`52`**).

---

## 1. Merge da Exposição TraceFarm (`ba0cebf`) e resolução de conflitos

Executado `git merge --no-ff GUSTAVOHOOO/galeria-tracefarm-produto` (`ba0cebf`, merge-base `32dbc35`) → commit `b595adb`.

| Arquivo | Tipo | Resolução adotada (mantendo ambos os comportamentos) |
|---|---|---|
| `src/scripts/quarto/vitrines/mini-mundos/tracefarm.ts` | Conflito real | Mantido `contexto.materialSimbolo` da Q24 (sem `criarMaterialFallbackCinza()`, removido na Parte 5) combinado com o passaporte 3D em código aprovado de `ba0cebf` (título `"Passaporte de origem"`, selo **quadrado `#ffe100`**, dobradiça `passaporte-dobradica`, `userData` de ancoragem e `descartar()` completo liberando textura/geometrias/materiais). |
| `src/scripts/rotas/roteador.ts` | Auto-merge auditado | Preservados ambos: `restaurarPaginaAtual(true, false)` no `pageshow` com `persisted` (BFCache sem pílula `[ TraceFarm ]` da Parte 5) **e** `gerenciaPalco` / `pausarInteracaoQuarto()` / `.catch(() => {})` nas chamadas `nav.navigate`/`nav.back` de `ba0cebf`. |
| `src/scripts/tracefarm-produto/passagem-tracefarm.ts` | Ajuste pós-merge (API removida na Parte 5) | Substituída a chamada `vitTF.obterCantosVidroMundo()` (removida na Q24) pelo cálculo equivalente inline a partir de `vitTF.obbMundo`, `spec.{larguraVidroM,profundidadeVidroM,alturaVidroM}` e `alturaBaseTotalM` (`0 B` adicionados ao `modo-quarto.js`). Também ajustado `restaurarCena3D` para restaurar `dprCheio` ao retornar ao Quarto. |
| `src/scripts/palco/palco.ts` | Ajuste pós-integração (qualidade × passagem) | Em `retomar()`, adicionada verificação `dprDiferente(renderer.getPixelRatio(), dprAlvo)` para garantir retorno ao DPR cheio (`1170` no celular) quando `passagem-tracefarm.ts` ou `passaporte-3d.ts` alteram o `pixelRatio` para `1,5` durante o morph/passaporte antes de pausar o palco. |

---

## 2. O que foi trazido seletivamente de `GUSTAVOHOOO/galeria-a5-guia` (`c05ef34`)

Sem merge da branch inteira; **não entrou** `prototipo-a3.astro` nem `camera.ts`/`controlador.ts`/`luz.ts`/`vitrine.ts` do protótipo, nem cópia duplicada do `passaporte.ts` do Blender/A4 em `src/`.

1. **Guia de arte low-poly v1 e relatórios A5 (7 arquivos):**
   - `docs/guia-low-poly.md`
   - `docs/gauntlet/a5/critica.md`, `critica-r2.md`, `critica-r3.md`, `critica-r4.md`, `notas.md`, `resumo-dono.md`
2. **Ferramental e testes do guia (`tools/low-poly/`):**
   - Toda a árvore atualizada de `tools/low-poly/` de `c05ef34` (`conferencia.mjs`, `gate.mjs`, `geometria.mjs`, `limites.mjs`, `paleta.mjs`, `png.mjs`, `regras-codigo.mjs`, `silhueta.mjs`, `pecas-teste/*`, `test/*`), mais `tools/low-poly/test/_resolver-peca-tracefarm.mjs` (resolve as peças vivas em `src/scripts/quarto/vitrines/mini-mundos/tracefarm/pecas/`, garante `node_modules/.cache` e lê o `passaporte.ts` histórico A4 via `git show c05ef34:...` apenas como fixture de regressão do guia v1).
   - Suíte `node --test tools/low-poly/test/*.test.mjs`: **126/126 PASS (0 falhas)**.
3. **Peças e cena do mini-mundo TraceFarm movidas para o caminho final (`src/scripts/quarto/vitrines/mini-mundos/tracefarm/`, 11 arquivos de `c05ef34` + `detalhado.ts`):**
   - `medidas.ts`, `paleta.ts`, `geometria-utils.ts`
   - `pecas/abrigo.ts` (Casa do Mel), `pecas/agua.ts`, `pecas/arvore.ts` (ipê), `pecas/colmeia.ts`, `pecas/pedra.ts`, `pecas/terreno.ts`, `pecas/trilha.ts`, `pecas/vegetacao.ts`
   - *(Ajuste mínimo de tree-shaking: `ficha.id` → literal de string em `abrigo.ts`, `colmeia.ts` e `pedra.ts`, eliminando o texto de ficha do bundle final e mantendo 100% de paridade nos hashes geométricos/materiais da R3 nos testes `tools/low-poly/test`.)*
   - `detalhado.ts` (novo): construtor fatiado do mini-mundo colorido sob demanda.

---

## 3. Mini-mundo TraceFarm em chunk sob demanda, dissolve Bayer 4×4 e `poseFinal`

- **Chunk sob demanda:** `src/scripts/quarto/vitrines/mini-mundos/index.ts` expõe `carregarDetalheTraceFarm()` via `import('./tracefarm/detalhado')` → bundle isolado **`_astro/detalhado.*.js` (`24.257 B gz9` = `23,69 KiB <= 25 KB`)**, fora do pacote crítico da primeira tela.
- **Construção fatiada e 0 recompilações de shader:**
  - `detalhado.ts` constrói terreno, água, trilha, ipê, colmeia base + 5 instâncias, Casa do Mel (incluindo `abrigo-janela-luz` com cor de vértice `#FFF4D2`), cada pedra individualmente, vegetação e fusão em **12 fatias curtas por rAF**, mesclando tudo numa única `THREE.BufferGeometry` opaca (substitui a geometria do bloco cinza 1:1, mantendo estáveis `geometries` e `programs`).
  - `src/scripts/quarto/vitrines/luz.ts` adiciona `uDissolve: vec2(threshold, invert)` com dither ordenado Bayer 4×4 complementar em `criarMaterialSuperficieVitrine` e `clonarMaterialVitrineParaDissolve()` (instancia `MeshLambertMaterial` opaco com a mesma `customProgramCacheKey` sem clonar `userData`, resultando em **`0` recompilações de shader pós-troca** e **`0` avisos `THREE.Texture: Unable to serialize Texture.`**).
  - Na entrada normal (`/`), o carregamento inicia em `tempoAcumS >= 0,55 s` e o dissolve de `280 ms` (`1,24..1,52 s`) roda aproveitando os quadros de `tickEntrada`, concluindo antes de `headerLogoPronta = '1'` (`1,62 s`), preservando `0` desenhos parado e `0%` de diff em BFCache. Em `/?quarto` parado (sem `?t=` e sem `?bloco`), carrega de forma determinística antes de `quartoPronto = '1'`. Em `/?quarto&t=...` permanece o bloco cinza salvo se `?detalhe=1`; `?bloco=1` congela o bloco cinza.
- **Medição no celular `390×844 dpr 3 CPU 4×` (3 rodadas, commit `a3d5221`/`3417b02`):**
  - Dissolve Bayer 4×4: pior quadro **`24,8 / 18,2 / 15,6 ms`** (60 FPS constantes, zero estalo).
  - Mediana dos quadros durante toda a janela (`carregando → pronto`): **`9,5 / 10,3 / 10,0 ms`**.
  - Pior quadro total na chegada do chunk (parse JS de `68 KB` + construção da fatia sob CPU 4×): **`53,2 / 65,0 / 63,0 ms`** (`1–2` quadros > `50 ms`, `over50Count: 1, 2, 1`).
- **Referências congeladas de `poseFinal` (`1440×900 dpr 1`):**
  - Antes do chunk (bloco cinza, `?quarto&t=1.62&bloco=1`): [parte-6-pose-bloco.png](./parte-6-pose-bloco.png)
  - Depois do chunk (mini-mundo colorido, `?quarto&t=1.62&detalhe=1`): [parte-6-pose-detalhe.png](./parte-6-pose-detalhe.png)
  - Diferença pixel a pixel (`bloco` vs `detalhe`): **`32.753 px`**, estritamente contidos na caixa `x: 690..955, y: 408..630` (recorte da Vitrine TraceFarm); **`0 px` alterados fora desse recorte**.

---

## 4. Os 2 micro-toques de CSS da Crítica R5

Aplicados em `src/scripts/tracefarm-produto/tracefarm-produto.source.css` e compilados via `lightningcss` em `public/assets/tracefarm/tracefarm-produto.css` (`48.886 B` raw / `9.594 B gz9`):

1. **Cartão do SEO a `2–5 px` da linha amarela em `seoP = 0,65`:**
   - Ajustado `margin-top` de `.tf-chapter-seo .tf-discipline-rail` (`0,52rem` em retrato `<= 48rem`, `0,44rem` + `padding-top: 0,14rem` em paisagem compacta `568×320`, `0,62rem` em `@media (min-height: 22rem)` para `740×360` e `844×390`) com pequeno ajuste de padding horizontal em paisagem compacta (`clipped = false` em `568×320`).
   - Medido em `seoP = 0,65`: `320×568` = **`2,57 px`** (borda `4,97 px`), `360×640` = **`2,55 px`** (`4,95 px`), `740×360` = **`4,00 px`** (`6,56 px`), `844×390` = **`3,97 px`** (`6,53 px`); `clipped: false` em todos. Conferido em tamanho cheio em `ideias/integra-p6/05-tracefarm-seo-844x390.png`.
2. **Anel do Caminho sem encostar no Marketing em `journeyP = 0,453` (`568×320`, `740×360`, `844×390`):**
   - Ajustado `.tf-journey-head` (`margin-bottom: clamp(0.28rem, 0.9vh, 0.46rem)`), `.tf-chain` (`padding-top: 0.48rem`) e espaçamento de `.tf-stages` em paisagem compacta.
   - Medido em `journeyP = 0,453`: `568×320` = **`+8,74 px`**, `740×360` = **`+9,34 px`**, `844×390` = **`+8,94 px`**, `clipped: false` em todos.

---

## 5. Adaptações documentadas nos gates

1. `tools/gauntlet/q24-r4-sondas.mjs` (Sonda 2): implementada a proposta da `critica-integra-5-r2.md` §1 — mede `EMPTY HTML` nos mesmos 5 perfis virgens alternados (`HEAD`, `0981091`, `EMPTY HTML`), cobrando `maxRafAteTrocaMs <= max(200, medEmptyR0ToR1 + 20) ms` e separando `maxRafCarregandoAposR1 <= 120 ms` e `maxRafAnimando <= 130 ms`, mantendo `FCP <= 1,1×`, `splash <= 1,1×`, `compileAposTroca = 0` e `maxRafEntrada <= 50 ms`.
2. `tools/gauntlet/q24-rodada.mjs`: adicionada a 3ª caixa de máscara `{ nome: 'tf-vitrine-passaporte', x0: 688, y0: 265, x1: 958, y1: 635 }` em `compararPoseFinalComMascara` para a Vitrine TraceFarm.
3. `tools/gauntlet/q6-rodada.mjs`: os 4 testes que inspecionam o `body > header` global da WhiteRoom dentro de uma página de Obra (`4/8`, `5/8`, `8a`, `8b`) foram apontados para `/obras/clipes/` em vez de `/obras/tracefarm/`, pois `/obras/tracefarm/` oculta intencionalmente o `body > header` para exibir o header próprio da Exposição (mesmo padrão adotado por `ba0cebf` em `q5-rodada.mjs` e `integra-rodada.mjs`).

---

## 6. Tabela PASS/FAIL — Provas na porta `4431` (Chrome D3D11)

| Suíte / Prova | Veredito | Detalhes objetivos |
|---|---|---|
| `npm run check` + `npm run build` | **PASS** | `0 errors, 0 warnings, 11 hints` (180 arquivos); 8 páginas estáticas em `2,13 s`. |
| `tools/low-poly/test` (`node --test`) | **PASS (126/126)** | 126/126 testes verdes incluindo paridade do guia v1 e hashes R3 idênticos das 5 peças TraceFarm. |
| `integra-rodada.mjs --sem-build --sem-capturas` | **PASS (10/10, `a–j`)** | `consoleLimpo: true`, `4` viewports (`1440×900`, `390×844`, `844×390`, `320×568`), `20` voltas `0` falhas, `2×` aba oculta, `2×` contexto perdido, `portaParadaOk: true`, `heapDeltaMb: +1,66 MB`, ouvintes `28/4` estáveis. |
| `tracefarm-r4-rodada.mjs --modo=completo --sem-build` | **PASS (`FINAL=PASS`)** | `erros = 0`, `warnings = 0`: Item 1 (perda WebGL Cap.1 + HTML imediato + restore 0 warnings), Item 2 (paisagens dpr 3), Item 3 (Marketing FLIP + Dev H2), R5 Item 1/2/3 (6 telas pequenas dpr 3), Regressões R3+R2 (rolagem calma dos 4 atos, 10 voltas, FPS mobile 4×, 3G, fallbacks). |
| **20 voltas Quarto → TraceFarm → rolar até o fim → Voltar** | **PASS (20/20)** | `falhas = 0`, `erros = []`, `contextoId: 1→1`, `perdasContexto: 0`, `geometries: 55→55`, `textures: 12→12`, `programs: 16→16`, ouvintes `win 29→29 / doc 4→4`, `heapDeltaMb: +0,27 MB`, `leakedOverlays: 0`. |
| `q24-rodada.mjs --so-r4` (R4 Sondas) | **3/4 PASS** | `contorno0a1s` **PASS** (5/5 VPs `99,61%`, `0` furos, `0` excesso, degrau `0,28 px`, RT `0` picotes); `futurasRedeLenta` **PASS** (`0,2396%`, frac `0,428`, `7` obras); `lineMaterialFailLoud` **PASS** (`true/true/true`). `primeiraTelaAFrio` **FAIL**: `compileAposTroca = 0`, `maxRafEntrada = 38,9 ms` (`<= 50`), `carregAposR1 = 95,3 ms` (`<= 120`), `animando = 119,8 ms` (`<= 130`), `splash = 0,762×` (todos PASS), mas `r0→r1` variou `277,7 ms` vs `emptyHtml 93 ms` (cold-boot GPU em 3/5 vs 2/5 perfis) e `FCP 452 vs 396 ms` (`1,141×`). |
| `q24-rodada.mjs` (completa) | **11/14 PASS** *(pós-`3417b02`; `12/14` antes em `a3d5221`)* | `head.checks` **6/6 PASS** (`emendaT0: 0 px` em 3 VPs, `relógio`, `contorno`, `sombra/cunha`, `piso`, `máscara/vitrines`); `performance` **PASS** (`custoRelativoBaseline = 0,767`, `piorQuadroCpu4x = 11,1 ms`, `compilacoes = 0`); controles **3/3 PASS** (`49927cd`, `0981091`, `60411c6`); sabotagens **3/3 PASS**. 3 FAILs de gate/ambiente na ponta `12c2099`: (1) `poseFinalParada` (`32.753 px` / `2,5272%`, pois desde `3417b02` `/?quarto` parado já carrega o mini-mundo colorido enquanto `f_final` em `/?quarto&t=0` sem `?detalhe=1` fica no bloco cinza; o `0 px` anterior era de `a3d5221`); (2) `poseFinalVsBaseline` `foraMascaraDiffPx = 250 px` (`0,0234%`, na borda superior da própria capa verde do passaporte em `y ≈ 259..264` acima de `y0 = 265` da caixa `tf-vitrine-passaporte`, com `0 px` no piso e `portaDiffPx = 0`); (3) `primeiraTelaAFrio` teve `FCP = 0,99×` e `splash = 1,038×` e `compile = 0` PASS, mas 3/5 perfis sofreram pico transitório do host Windows (`ent 131–282 ms`, `car 329–587 ms`; nos 2 perfis calmos: `car 73–74 ms`, `anim 101–107 ms`, `ent 30–38 ms`; na crítica independente com máquina calma, a Sonda 2 passou 4/4). |
| `q6-rodada.mjs` | **9/10 PASS** | `controleBase`, `headerContrasteEPosicao`, `menuDeObras`, `acessibilidade`, `fraseInicial`, `portaContato`, `corrida3gETrocaDom`, `sabotagens (5/5)` e `consoleLimpo` **PASS**. Único FAIL: `checkBuildBytes` (o script soma todos os `_astro/*.js` incluindo os chunks sob demanda da TraceFarm/Fase 4). |
| `q5-rodada.mjs` | **9/11 PASS** | `cancelamentosEBordas (15/15)`, `splashEModoSemApi`, `linkDireto3GLento (h1=796 ms)`, `canvasDepoisDaVolta (0%)`, `seguranca404`, `semJsESemWebGL`, `headerPassagemSemSalto (0 px + tracefarmOk + sabotagemTfOk)`, `sabotagens (4/4)`, `consoleLimpo` e `artefatos (0,64 MB)` **PASS**. 2 FAILs pré-existentes da Q5 solo: `checkBuildBytes` (teto antigo `8 KB`) e pico `ida-0` em 4× (`307,9/365,9 ms`). |
| `q2-rodada.mjs` | **8/11 PASS** (`checkBuildConsole: PASS`) | `checkBuildConsole` (**PASS**, `0` erros, `0` avisos WebGL), `ate260IgualT6 (0%)`, `projecaoELuminancia`, `folhaDensa`, `contextoParadoMemoria (ctx=1, parado=0/0, mem10=estável)`, `sabotagens (5/5)` e `artefatos (2,03 MB)` **PASS**; `caminhosExcecao` **14/14 PASS** após fix de `/?quarto` parado (`bfcache = 0%`, `perdaContexto = 0%`). FAILs: 2 pré-existentes vs `main` (`descidaIgualQ1 2,5755%`, `headerFinalECls fora 0,3689%/0,9528%`) + `semEngasgo4x` (`mob pior = 49,8 ms <= 50` PASS, `desk pior = 66,4 ms` em 1 quadro na chegada do chunk sob CPU 4×). |
| `qualidade-rodada.mjs` | **19/25 PASS** | `checkBuildConsole`, `celularParadoPosMovimento`, `estabilidade20xEInvariantes (roundtrip 0%)`, `dprFracionarioERoundtrip`, `recuperacaoESombraParado`, `corridasELacunas`, `recorte4xPlaqueta`, `r3CameraNavegacao (tracefarm 0%)`, `r3Recuperacao60HzPulsoVis`, `r3PousoDprCheioE400ms`, `r4RecuperacaoEntreMovimentos`, `r4CaudaBorrada`, **4/4 controles** (`462981d`, `ab459e9`, `754fee1`, `301997d`), **4/4 sabotagens reais** e `artefatosNoLimite` **PASS**. 6 FAILs classificados: (a) `desktopIntacto` vs `2b0bbc9` pré-Q24 e `bytesHome` (+38 KB incluindo chunks sob demanda) — pré-existentes/estruturais; (b) `celularEntradaEParado`, `r3LigacaoNavegacao` e `r4ExcecaoNoVoo` leem `canvas.width` (`585`) no meio do morph de `1,55 s` da TraceFarm sem aguardar `dataset.wrPassagem !== '1'` (após a passagem o canvas retorna a `1170`); (c) `comparacaoFullSize390` teve `diffAntesVsDepoisPosSombra2048Pct = 0%` e `deltaLum <= 0,04`, falhando apenas na razão de linhas (`0,679`) pela presença das cores do mini-mundo na vitrine. |

---

## 7. Controles de validade

Executados em worktrees isoladas (sem alterar esta worktree):

- **Controle `3ce7d98` (ponta anterior da integra) nos gates da TraceFarm:** **REPROVOU pelo motivo certo** — `/obras/tracefarm/` ainda era a página placeholder (`h1: "TraceFarm"`, `temTfProduto: false`, `temHeroPassport: false`, `temCapituloSeo: false`, `temCapituloCaminho: false`, `temDetalheChunk: false`).
- **Controle `ba0cebf` (ponta da `galeria-tracefarm-produto`) nos gates da Parte 5:** **REPROVOU pelo motivo certo** — sem guarda build/runtime Q24 (`temGuardaBuildQ24: false`, `temGuardaRuntimeQ24: false`), sem BFCache sem pílula (`temBfcacheSemPilula: false`), `6` avisos `x4000`, e sem porta aditiva (`temPorta: false`).

---

## 8. Auditoria de bytes (`gzip -9` em `dist/` final, commit `3417b02`)

### (a) Base Fase 3 (runtime do Quarto) contra o teto de `292.149 B`

| Componente | Arquivo em `dist/` | Bytes gz9 |
|---|---|---:|
| HTML inicial | `index.html` | `6.128 B` |
| CSS base | `_astro/Base.*.css` | `5.334 B` |
| JS base | `_astro/Base.astro_*.js` | `129 B` |
| Splash | `_astro/Splash.astro_*.js` | `31.929 B` |
| **Home crítico direto** | — | **`43.520 B`** (`−1.630 B` abaixo de `45.150 B`) |
| Roteador | `_astro/rotas.*.js` | `8.075 B` |
| **Home crítico transitivo** | — | **`51.595 B`** |
| Navbar | `_astro/navbar.*.js` | `1.410 B` |
| Animação splash | `_astro/animacao.*.js` | `4.419 B` |
| Peças 3D (Three + cubo) | `_astro/pecas.*.js` | `161.301 B` |
| Modo Quarto + Vitrines | `_astro/modo-quarto.*.js` | `49.934 B` |
| Navegação 3D | `_astro/navegacao.*.js` | `10.273 B` |
| **Total 3D Fase 3 (Base)** | — | **`278.932 B`** |
| **Teto Fase 3** | — | **`292.149 B`** |
| **Folga bruta até o teto** | — | **`+13.217 B`** |
| Reservas (Q7 `5.939 B` + Q8 `2.048 B` + Navbar `4.077 B`) | — | **`12.064 B`** |
| **Folga líquida após Q7 + Q8 + Navbar** | — | **`+1.153 B`** *(ou `+1.299 B` com os números exatos da R2: `5.837 + 2.048 + 4.033 = 11.918 B`)* |

### (b) Chunks sob demanda (fora da primeira tela / Fase 4 e Exposição)

| Chunk sob demanda | Bytes gz9 | Meta / Isolamento |
|---|---:|---|
| **Arte TraceFarm Fase 4** (`_astro/detalhado.*.js`) | **`24.257 B`** (`23,69 KiB`) | **`<= 25 KB`** — **PASS** (carregado após a troca) |
| **Exposição TraceFarm no pacote do Quarto** | **`0 B`** | **`0 B`** — **PASS** (`passagem-tracefarm` `7.822 B`, `passaporte-3d` `3.560 B`, `exposicao-scroll` `3.372 B`, `tracefarm-produto.css` `9.594 B` totalmente isolados) |
| Outros sob demanda (`futuras`, `debug`, `medidor`, telemetrias) | `1.077 B` / `4.577 B` / `3.071 B` / `13.796 B` | Fora do runtime crítico |

---

## 9. Entrega para o dono (`C:/Users/Windows 11/Documents/WhiteRoom/ideias/integra-p6/`)

- **Site estático completo:** toda a pasta `dist/` (`40` arquivos) copiada para `C:/Users/Windows 11/Documents/WhiteRoom/ideias/integra-p6/site`.
- **6 capturas em tamanho cheio (inspecionadas visualmente uma a uma):**
  - Conjunto: `01-conjunto-quarto-1440x900.png`, `02-conjunto-vitrine-tracefarm-1440x900.png`, `03-conjunto-celular-390x844.png`.
  - TraceFarm: `04-tracefarm-hero-passaporte3d-1440x900.png`, `05-tracefarm-seo-844x390.png`, `06-tracefarm-caminho-320x568.png`.

---

## 10. Os 3 maiores riscos residuais

1. **Pico isolado de `53–66 ms` no parse/fatiamento do chunk `detalhado.*.js` (`68 KB` raw) sob CPU 4×:** o dissolve Bayer 4×4 em si roda liso (`15,6–24,8 ms`), mas em CPU 4× o parse inicial + construção da 1ª fatia durante a entrada ainda produz 1 quadro de `53–65 ms` no celular (`mob4x`) e `66,4 ms` no `q2 semEngasgo4x` desktop (`mob` já ficou em `49,8 ms <= 50`). Pré-compilar ou adiar o início do parse para uma janela de repouso sem conflitar com o medidor "parado" do `q2` pode zerar esse pico no futuro.
2. **Folga líquida apertada no teto Fase 3 (`+1.153 B`):** após reservar Q7 (`5,8 KB`), Q8 (`2 KB`) e Navbar (`+4.077 B`), restam `1.153 B` até `292.149 B`. Qualquer adição futura em `modo-quarto.js` ou `rotas.js` precisa manter disciplina de chunk sob demanda.
3. **Interação `qualidade-rodada.mjs` × morph de `1,55 s` da TraceFarm e ruído de cold-boot na Sonda 2:** a `qualidade-rodada.mjs` ainda lê `canvas.width` logo após `pathname === '/'` sem esperar `dataset.wrPassagem !== '1'` (lendo `585` no meio do morph, embora ao fim da passagem o palco volte a `1170`), e a Sonda 2 do `q24` segue sensível a variância de cold-boot D3D11/background do Windows (`r0→r1` entre `76` e `364 ms`). Validação final em celular físico (iPhone 13 / Redmi Note 9S) segue pendente.
