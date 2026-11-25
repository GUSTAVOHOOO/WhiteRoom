# Q24 — Rodada 3: Correção do laudo do crítico (7,8) e vértices/curva da passagem

- **Branch:** `GUSTAVOHOOO/galeria-q24-passagem`
- **Base da rodada 3:** `28d77d6` (Rodada 2 — nota 7,8 do crítico; crítica copiada em `docs/gauntlet/q24/rodada-2/critica.md`)
- **Commit final de código:** `d55ae19`
- **Baselines comparados:** `49927cd` (integração `galeria-q23-home`), `0981091` (aprovado pelo dono), `60411c6` (intermediário A–E), `28d77d6` (controle obrigatório da Rodada 2)
- **Gate:** `tools/gauntlet/q24-rodada.mjs 3` (porta isolada `4421`, build de produção)
- **Veredito geral:** **`PASS`** (`passouGeral: true`, `poseFinalVsBaseline = 0 px / 0,0000%` sem máscara, `portaDiffPx = 0`, `custoRelativoBaseline = 0,949× ± 0,058`, `modo-quarto + vitrines = 42.917 B gz9 <= 43.630 B`, artefatos `3,32 MB <= 8 MB`)

---

## 1. Commits da Rodada 3 (um por item + fechamento)

| Item | Commit | Resumo |
|---|---|---|
| **Crítica R2** | `b61d119` | Copia crítica da Rodada 2 para `docs/gauntlet/q24/rodada-2/critica.md` |
| **0 (Gate)** | `a928715` | Endurece `q24-rodada.mjs`: sonda `subidaVitrinesApoio` (Passaporte e peças soltas nas 4 Vitrines em `1440×900`, `390×844` e `390×666`), sonda `hlrConstrucao` + `hlrHome` na home `/` (`0,006..0,016 s`, `0,051 s`, `0,120 s` e `construcaoSobrePretoPx <= 0`), e sonda `verticesECurvaMeioPx` (Item 7, tolerância `0,5 px CSS` por componente conexa em 4 formatos) |
| **1 (CRÍTICA — Passaporte / Vitrines)** | `419bbd9` | Condiciona Passaporte a `pBase >= 0,999 && topoVisivel`, ancora escala pela base inferior (`PASSAPORTE_ESCALA_INICIO_S = 1,33`, `DURACAO = 0,14 s`, `escala = 1` em `1,47 s < 1,50 s`) e sombra a `pTopo >= 0,999`; elimina Passaporte na emenda parede/chão e peças sem apoio nas 4 Vitrines |
| **7 (Vértices e curva do R)** | `b6efd85` + `d55ae19` | `mixBlendMode = 'darken'` no SVG HLR de construção (`construcaoSobrePreto = 0`, elimina rastro cinza sobre a curva direita do R), descarte exato de arestas traseiras por normais no vertex shader (`aNorm1`/`aNorm2`), filtro de emendas ocultas e recorte da base de `FD`, `ehCurvaR` corrigido, exclusão de miters internos grau-3 e chanfro controlado nas quinas traseiras do W; `d55ae19` preserva `fatorBias = 1,0` nas arestas frontais de `FD` (`maxDiff12Arestas = 0,25 px` em `1440` e `390×844 dpr 3`) |
| **2a (GLSL build)** | `a8789d7` | Plugin de minificação GLSL no build (`astro.config.mjs`), preservando `#include`/`#if`/`#define` e alvos de `.replace()`; `-3.319 B gz9` em `modo-quarto + vitrines` e `-1.192 B` em `pecas.js` (`0 px` diff, `0` avisos) |
| **2b (`futuras.ts` lazy)** | `37cd441` | Carrega `mini-mundos/futuras.ts` sob demanda via `import('./futuras')` apenas com `?futuras` (`definirFuturas` assíncrono + `aguardarFuturas()` em `modo-quarto.ts`); `?futuras` validado com `7` Vitrines ativas (`0 px` diff) |
| **2c (`mergeGeometries`)** | `ea67ff1` | Substitui `BufferGeometryUtils.mergeGeometries` por `fundirPartes()` enxuta (29 linhas) em `geometria-comum.ts`; `-868 B gz9` (`0 px` diff, `0` avisos) |
| **2d (Código morto + DI)** | `5ea91a5` | Injeta construtores/helpers em `criarMiniMundosFuturos` (elimina chunks `geometria-comum.js` e `w.js` mantendo tree-shaking de `pecas.js`), remove código morto (`criarMaterialFallbackCinza`, `obterCantosPedestalMundo`, `subtitulo`, etc.), move helpers de telemetria para `vitrines/telemetria.ts` e reutiliza `GLSL_MASCARA_DIREITA_R_ORTO`; `-1.459 B gz9` (`0 px` diff) |
| **2e (GLSL `LineMaterial`)** | `64332c4` | Estende minificação GLSL no build a `LineMaterial.js` (mantendo `three/addons/lines` intacto) com âncoras regex tolerantes a espaço em `linhas.ts`; `-1.251 B gz9`, fechando abaixo de `43.630 B` (`0 px` diff, `0` avisos) |
| **3 (Benchmark estável)** | `64a3da0` | Substitui benchmark de 2 abas / 5 pares por medição single-context com aquecimento GPU (`>= 220 ms / >= 90` quadros), `2` pares de aquecimento descartados declarados e `16` pares alternados AB/BA (`9 × 20 = 180` quadros/lado), reportando mediana, IQR, IC95% e `estavelNoLimite` (limite `1,10` inalterado) |
| **4 (Sombra SETAC²)** | `11c8ff0` → revertido em `5f37030` | Testado PCF 4× rotacionado + B-spline MSM em `luz.ts` (suavizou SETAC² com `0 px` na porta), mas medição AB/BA provou custo real de **`+9,1% ± 3,5%` no celular (`390×844 dpr 3`)** e **`+5,8% ± 1,9%` no desktop**, além de alterar bordas em Clipes/TraceFarm/Passaporte (`81 / 195 / 374 / 763 px` nos 4 formatos). Revertido conforme orientação explícita do coordenador (`msg_880a947477bc`), mantendo `0 px` na pose final e borda antiga documentada |
| **5 (Máscara do R)** | `d743eb6` | Diagnostica que o salto reportado em `0,839 → 0,840 s` era artefato de escala linear (`5 ms / 5` vs passo `1 ms`; excesso real `+33 px = 0,0025%`) e que `camX` cruza `0,501` em `0,910 s` (`1440`) / `0,942 s` (`390`); suaviza a saída real da máscara de `FD` em ~3–4 quadros (`smootherstep` em `posicao.x ∈ [0,501; 0,641]`) mantendo `uDiscardOmbroR = 1,0` permanente, sem tocar na trajetória nem no encontro W\|R |

**Arquivos protegidos intactos (`git diff --name-only 28d77d6..HEAD`):** `global.css`, `Header.astro`, `logo-header.ts`, `controlador.ts`, `src/scripts/quarto/navegacao/`, `rotas/` — **0 alterações** (`vitrines/luz.ts` também com diff líquido `0` após `5f37030`).

---

## 2. Prova de controle obrigatório (`28d77d6` e baselines no gate endurecido)

Antes de qualquer correção de código (commit `a928715`), o gate endurecido da Rodada 3 foi executado contra a ponta da Rodada 2 (`28d77d6`, `EXIT=1`), reprovando simultaneamente nos itens **0/1** e **7**:

| Alvo de controle | Resultado no gate R3 | Métricas reprovadas |
|---|---|---|
| **`28d77d6` (Rodada 2)** | **FAIL** (obrigatório) | **`subidaVitrinesApoio`:** `1440×900` = `49 px` sem apoio / `8` violações do Passaporte / `4` blocos soltos; `390×844` = `210 px` / `8` viol. / `4` blocos; `390×666` = `133 px` / `8` viol. / `3` blocos (pior `folga = 1,780 m` em `k=75`). **`hlrConstrucao` / `hlrHome`:** `construcaoSobrePreto = 208 px > 0` (`t=33 ms` e home `/`). **`verticesECurvaMeioPx`:** reprovou nos 6 pontos da imagem `pontinhas-r2-splash-vs-sala.png` (`pontinhaTopoTras`, `tocoTopoDireita`, `sobraPeVerticalCentral`, `sobraOlhoR`, `pontaPernaR`, `quebraCurvaR = 59 px` em `1920×1080 dpr 1,25`) |
| **`49927cd` (baseline Q23)** | **FAIL** (`baselineReprovou1a4: true`) | Critérios 1–4 reprovados como obrigatório |
| **`0981091` (commit do dono)** | **FAIL** (`dono0981Reprovou: true`) | Critério 2 reprovado como obrigatório |
| **`60411c6` (intermediário A–E)** | **FAIL** (`intermediario6041Reprovou: true`) | Critérios 2 e 4 reprovados como obrigatório |
| **3 Sabotagens em `HEAD`** | **3/3 FAIL** no critério alvo | `arestaExtra` (`91 px`, `novasLinhasTopo 27 px`), `seloDeVolta` (`23 px`), `mascaraDegrau` (`0,8903% > 0,5%`) |

---

## 3. Tabela PASS/FAIL — Rodada 3 (`d55ae19`)

| Critério / Gate | Limite | `28d77d6` (R2) | `HEAD` (`d55ae19`) | Status |
|---|---|---|---|---|
| **Emenda `t=0`** (`1440`, `1920 dpr 1,25`, `390 dpr 3`) | `0 px (0%)`, desloc. `<= 0,5 px` | `0 / 0 / 0 px` | **`0 / 0 / 0 px`**, desloc. **`0 px`** | **PASS** |
| **Relógio travado home `/`** (4 viewports, 7 regiões) | `<= 8 sRGB`, `0` clarões, `0 px` troca | `PASS` | **`3,62 / 3,26 / 3,16 / 2,97 sRGB`**, `0` clarões, **`0 px`** troca | **PASS** |
| **Item 1 — Apoio na subida das 4 Vitrines e Passaporte** (`1440`, `390×844`, `390×666`) | `0 px`, `0` viol., `0` soltos | `210 px / 8 viol. / 4 soltos` (**FAIL**) | **`0 px / 0 viol. / 0 soltos`** (todos os quadros e 3 viewports) | **PASS** |
| **Item 7 — Vértices e curva do R (`0,5 px CSS`)** (`1440`, `1920 dpr 1,25`, `390×844`, `390×666`) | `0` excesso, `0` falta, `0 px` quebra R | 6 defeitos + `59 px` quebra R (**FAIL**) | **`0` excesso / `0` falta / `0 px` quebra R** nos 4 formatos | **PASS** |
| **HLR contorno + construção (`/?quarto&t=0` e home `/`)** | `0 px` pós-16 ms, `>= 1 px` em 51 ms, `0 px` em 120 ms, `0 px` sobre preto | `208 px` sobre preto (**FAIL**) | **`0 px`** pós-16 ms, **`2.523–2.528 px`** em 51 ms, **`0 px`** em 120 ms, **`0 px`** sobre preto | **PASS** |
| **Encontro W\|R, A–E e uniformidade 12 arestas** | `0 px`, `diff12 <= 0,5`, `degrau <= 0,3`, `fora1px <= 50` | `diff12 0,25`, `fora1px 17/4` | `0 / 0 / 0 / 0`, **`diff12 0,25 / 0,25 px`**, **`fora1px 3 / 0 px`**, **`degrau 0,17 / 0,07 px`** | **PASS** |
| **Vértice em V `390×666 dpr 3`** | `<= 3 px` | `0 px` | **`0 px`** | **PASS** |
| **Uma sombra + cunha + chão contínuo** | `<= 1` trans., queda `<= 12%`, `<= 3 / 0 / 4 sRGB` | `1 / 2,5%`, `0 / 0 / 0` | **`1 / 2,5%`**, **`0 / 0 / 0 sRGB`** | **PASS** |
| **Item 5 — Máscara do R (`0,80..0,90 s` + saída real `0,865..0,910 s`)** | `<= 0,5%`, suave ~4 quadros | `0,3698%` (corte seco em `0,910 s`) | **`0,3691%`** + transição suave ~4 quadros sem tocar trajetória/W\|R | **PASS** |
| **Pose final sem máscara vs `49927cd` (`caixasMascara: []`)** | `0,0000%`, `portaDiffPx = 0` | `0 px / 0 px` | **`0 px (0,0000%)`**, **`portaDiffPx = 0 px`** | **PASS** |
| **Item 2 — Peso `modo-quarto + vitrines` (gz9)** | `<= 43.630 B` (`0 px` diff) | `47.726 B` (**FAIL**) | **`42.917 B`** (`20.600 + 22.317`, **`+713 B`** de folga) | **PASS** |
| **Item 3 — `custoRelativoBaseline` (2 aquec. + 16 pares AB/BA)** | `<= 1,10×`, `IC95 < folga`, CPU 4× `<= 50 ms`, `0` comp. | `0,75..1,58×` instável | **`0,949×`** (`1,657` vs `1,772 ms`), `IQR 0,149`, **`IC95 ±0,058`** (`[0,891; 1,007]`), `folga 0,151`, **`estavelNoLimite: true`**, CPU 4× **`15,6 ms`**, **`0` comp.** | **PASS** |
| **Artefatos `rodada-3/`** | `<= 8,00 MB` | `3,52 MB` | **`3,32 MB`** | **PASS** |
| **`npm run check` e `npm run build`** | `0` erros, `0` avisos | limpo | **`0` erros, `0` avisos** (`101` arquivos) | **PASS** |
| **`Q1 (&vazio)`** (porta `4421`) | logos `9/9`, `0 px` troca, `<= 0,5 px`, `1` ctx, `0/0` parado, `0` vazam. | PASS | **`9/9` IGUAL**, `0 px` / `0,1091 px` (3 vps), `numCtx = 1`, `0/0` parado, mem `15→14 / 3→3 / 11→11`, reduzido ok, `0` erros/avisos | **PASS** |
| **`Q2` (`q2-rodada.mjs`)** | 10/11 (exceção `descidaIgualQ1` pelas 4 Vitrines) | 10/11 | **10/11 PASS** (`0` erros, `0` avisos WebGL, `troca 0,1091 px`, lum `3,09/3,62/3,48 sRGB`, CPU 4× `50,0 / 41,5 ms <= 50 ms`, sabotagens `3/3`) | **PASS** |
| **`Q3` (`q3-rodada.mjs`)** | 12/12 + teto `43.630 B` | 12/12 | **12/12 PASS** (`modo-quarto 20.600 B + vitrines 22.317 B = 42.917 B <= 43.630 B`, `41 dc`, `0,47 ms`, `0` avisos WebGL, mem `42→42 / 7→7 / 17→17`, sabotagens `5/5`, `?futuras` 7 ativas) | **PASS** |

---

## 4. Item 2 — Progressão de bytes por passo (gz9, `0 px` diff provado)

Todos os passos de enxugamento foram validados com `0 px` de diferença contra a referência pré-Item 2 (`b6efd85`) em 7 tempos (`t = 0; 0,033; 0,50; 0,84; 1,30; 1,50; 1,62 s`), `0` avisos WebGL e `?futuras` ativo (`7` Vitrines). **`three/addons/lines` não precisou ser substituído.**

| Etapa | Commit | `modo-quarto` | `vitrines` | Chunk extra | **Total gz9** | Delta passo | `pecas.js` gz9 |
|---|---|---:|---:|---:|---:|---:|---:|
| Rodada 2 (base) | `28d77d6` | 20.529 B | 27.197 B | 0 B | **47.726 B** | — | — |
| Pré-Item 2 (após Itens 1 e 7) | `b6efd85` | 22.146 B | 27.242 B | 0 B | **49.388 B** | +1.662 B | 169.566 B |
| **2a. Minificação GLSL no build** | `a8789d7` | 21.746 B | 24.323 B | 0 B | **46.069 B** | **−3.319 B** | **168.374 B (−1.192 B)** |
| **2b. Lazy-load `futuras.ts`** | `37cd441` | 21.858 B | 22.069 B | 2.468 B (`geometria-comum`) | **46.395 B** | +326 B (split temp.) | 168.374 B |
| **2c. `fundirPartes` própria** | `ea67ff1` | 21.858 B | 22.072 B | 1.597 B (`geometria-comum`) | **45.527 B** | **−868 B** | 168.374 B |
| **2d. Código morto + DI zero-import + telemetria** | `5ea91a5` | 21.827 B | 22.241 B | 0 B (split eliminado) | **44.068 B** | **−1.459 B** | 168.405 B |
| **2e. Minificação GLSL em `LineMaterial.js`** | `64332c4` | 20.577 B | 22.240 B | 0 B | **42.817 B** | **−1.251 B** | 168.405 B |
| Final R3 (Itens 5 e ajuste `FD`) | `d55ae19` | **20.600 B** | **22.317 B** | **0 B** | **42.917 B** | **−4.809 B vs R2** | **168.405 B (−1.161 B)** |

**Efeito em outros pacotes:** a minificação GLSL reduziu `pecas.js` em **`−1.161 B gz9`** (`169.566 → 168.405 B`), e `futuras.js` passou a carregar sob demanda (`1.077 B gz9`) somente quando `?futuras` está presente.

---

## 5. Item 4 (SETAC²) e Item 6 (Primeiro quadro em 3 perfis limpos)

### Item 4 — Avaliação de custo e decisão
O protótipo `11c8ff0` (PCF 4× rotacionado + `wrMomentosBSpline` em `luz.ts`) eliminou o serrilhado na borda oblíqua da base SETAC² com `0 px` na porta, porém:
- **Custo no celular (`390×844 dpr 3`, 2 aquec. + 10 pares AB/BA em `t=1,5 s`):** `4,505 ms` vs `4,135 ms` = **`1,091×` (`+9,1%`, `IQR = 0,071`, `IC95 = ±0,035`, 10/10 pares mais lentos `1,021..1,254×`)**.
- **Custo no desktop (`1440×900 dpr 1`):** `2,338 ms` vs `2,195 ms` = **`1,058×` (`+5,8%`, `IQR = 0,039`, `IC95 = ±0,019`, 10/10 pares mais lentos `1,015..1,136×`)**.
- **Abrangência nos 4 formatos:** por atuar em `wrAmostrarSombraVitrineMsm` (compartilhado), alterou também bordas oblíquas em Clipes, TraceFarm e Passaporte (`81 px` em `1440×900`, `195 px` em `1920×1080 dpr 1,25`, `374 px` em `390×844 dpr 3`, `763 px` em `844×390 dpr 3`).
- **Decisão (`5f37030`):** desfeito integralmente conforme instrução do coordenador (`msg_880a947477bc`), mantendo `0 px (0,0000%)` na pose final e zero custo adicional no celular.

### Item 6 — Primeiro quadro em 3 perfis limpos de Chrome (sem alteração de código)
Medido em 3 diretórios `user-data-dir` virgens no Windows/ANGLE D3D11 (1ª visita com cache de shaders frio vs 2ª visita no mesmo perfil com cache quente):

| Perfil limpo | Frio: `maxRaf` total | Frio: `tPrimeiroPinto` | Frio: `maxRaf` na entrada (`finalizada`) | Quente: `maxRaf` total | Quente: `maxRaf` na entrada |
|---|---:|---:|---:|---:|---:|
| **Perfil 1** | **4.724,5 ms** | 140,1 ms | **16,6 ms** | 432,2 ms | 8,5 ms |
| **Perfil 2** | **3.768,0 ms** | 130,9 ms | **8,6 ms** | 307,6 ms | 8,5 ms |
| **Perfil 3** | **4.258,7 ms** | 109,2 ms | **16,7 ms** | 315,8 ms | 8,5 ms |

**Conclusão:** o visitante de 1ª visita em Chrome/Windows (cache D3D11 vazio) **sente sim** um congelamento único de **`~3,8–4,7 s`** (mediana `4,26 s`) logo em `t ≈ 110–140 ms` durante a compilação fria dos shaders da splash/Quarto (`prepararQuartoAntecipado`), que cai **~12×** (`308–432 ms`) na 2ª visita com cache de disco aquecido. Durante a passagem para a sala e subida das Vitrines (`fase = 'finalizada'`), não há engasgo (`8,5–16,7 ms`). Nenhuma alteração de código foi feita por isso, conforme solicitado.

---

## 6. Inspeção visual (tamanho cheio + 4× + tempo real) e folhas `-r3`

Inspecionados quadros em tamanho cheio e recortes 4× (`HEAD d55ae19` vs `28d77d6` e `0981091`) em `1440×900 dpr 1`, `1920×1080 dpr 1,25`, `390×844 dpr 3`, `390×666 dpr 3` e `844×390 dpr 3`, além da execução em tempo real (`1440×900` e `390×844 dpr 3`: `360` quadros de entrada, `maxDtEntradaMs = 8,5 ms`, `0` erros). Folhas salvas em `C:/Users/Windows 11/Documents/WhiteRoom/ideias/q24/`:

- **`subida-4-vitrines-1440x900-r3.png`**, **`subida-4-vitrines-celular-390x844-r3.png`** e **`subida-4-vitrines-iphone-390x666-r3.png`**: comprovam a eliminação completa do Passaporte flutuando na emenda parede/chão em `tQ = 1,32 s` (presente em `28d77d6`) e subida limpa de todas as 4 Vitrines com o Passaporte emergindo somente após base e tampa chegarem.
- **`pontinhas-splash-vs-sala-r3.png`**: comparação 2× `Splash` vs `28d77d6` vs `HEAD R3`, provando remoção completa de todos os 6 defeitos da imagem `pontinhas-r2-splash-vs-sala.png` (pontinha no topo traseiro, tocos nos vértices internos direitos, sobra no pé vertical central, sobra no olho do R, ponta da perna e rastro cinza na curva direita do R).
- **`encontro-wr-antes-depois-desktop-1440x900-r3.png`** e **`encontro-wr-antes-depois-celular-390x844-r3.png`**: encontro W\|R e aro do R em 4× preservados sem regressões contra `0981091` e `28d77d6`.

### O que ainda se vê
1. **Serrilhado leve na borda oblíqua da sombra na base da SETAC² (e Clipes):** mantido igual à `0981091`/`49927cd` após reverter o PCF 4× por custar `+9,1%` no celular.
2. **Pausa fria inicial de ~3,8–4,7 s na 1ª visita em perfil Chrome virgem (Item 6):** compilação D3D11 dos shaders no início da splash (não alterada por escopo).
3. **Aliasing fino nativo das barras `7 mm` em `dpr 1` e diferença sub-limiar (`~5 sRGB`) na soleira da porta em `Diff ×12`:** idênticos à Rodada 2 e à `0981091` aprovada.

### 3 maiores fraquezas remanescentes
1. **Compilação fria D3D11 de `~3,8–4,7 s` em 1ª visita sem cache de GPU (Item 6):** embora invisível em visitas aquecidas e durante a entrada da sala, impacta o primeiro carregamento em máquinas Windows/ANGLE virgens (potencial tema futuro com `KHR_parallel_shader_compile` ou divisão de compilação em quadros).
2. **Borda oblíqua da sombra 4-MSM + PCF 2×2 nas bases das Vitrines (SETAC² e Clipes):** como a amostragem simples 1× PCF 2×2 alinha aos eixos do shadow map 4096, linhas oblíquas exibem degraus leves em zoom 3×–4×; suavizar por multi-tap sem custo mobile exigiria reengenharia do mapa de momentos ou resolução direcionada.
3. **Acoplamento de regex da minificação GLSL no `LineMaterial.js` (`linhas.ts` + `astro.config.mjs`):** embora seguro e validado com `0 px` diff e `0` avisos na versão atual do Three.js, futuras atualizações major do Three que renomeiem variáveis internas de `LineMaterial.js` exigiriam revisão das âncoras de substituição em `linhas.ts`.
