# Qualidade automática no celular — Rodada 3

- **Branch:** `GUSTAVOHOOO/galeria-qualidade`
- **Base mais nova:** `462981d` (`GUSTAVOHOOO/galeria-integra`, com Q4 ligada às rotas + trava de um pedido por Passagem, mergeada em `30d3b63`)
- **Crítica da Rodada 2 arquivada:** `docs/gauntlet/qualidade/rodada-2/critica.md` (`754fee1`)
- **Ponta anterior mesclada à base nova (controle R2):** `754fee1` (`d2e350c` + `462981d`)
- **Porta isolada:** `4425`

---

## 1. Commits da Rodada 3 (um por item, gate primeiro)

1. **`30d3b63`** — `chore(qualidade): merge GUSTAVOHOOO/galeria-integra (462981d)`
2. **`754fee1`** — `docs(qualidade): arquiva critica da rodada 2`
3. **`316ffc2`** — **Gate primeiro** (`test(qualidade): adiciona casos de gate da rodada 3 e prova reprovacao da base`):
   - Adiciona os 4 casos novos da R3 em `tools/gauntlet/qualidade-rodada.mjs` (`r3CameraNavegacao`, `r3Recuperacao60HzPulsoVis`, `r3LigacaoNavegacao`, `r3PousoDprCheioE400ms`), `controleR2Reprova` contra `754fee1`, medição de `home3dTotalGz` e `modoQuartoGz`, e telemetria sob demanda (`matrixWorld`, `projectionMatrix`, `obterHistoricoMovimento` em `src/scripts/quarto/telemetria.ts`, 0 B na home).
   - **Prova salva antes dos consertos (`docs/gauntlet/qualidade/rodada-3/controle-r2-reprovacao.json` e `controleR2Reprova` no relatório final):** `754fee1` **REPROVOU em todos os 4 casos novos**:
     - Item 1: `FAIL` (TraceFarm `390×844` `deltaCam = 0,156889`, `diff = 58,9003%`; arrasto `deltaCam = 0,213..0,247`, `diff` até `45,03%`; `cicloObra = false`).
     - Item 2: `FAIL` (`rec60HzOk = false`, `pulsoInvertidoOk = false`, `visDpr15Ok = false` — ficou em `2048` sem momentos).
     - Item 3: `FAIL` (`voltasOk = false`, `pares20Voltas = 0`, navegação não chamava `sinalizarMovimento`).
     - Item 4: `FAIL` (`pouso1x`: `22` quadros / `183,0 ms` após pouso da câmera; `pouso4x`: `20` quadros / `216,3 ms`).
4. **`c64c821`** — **Item 1 (CRÍTICA)** (`fix(quarto): preserva camera e evita desenho recursivo ao trocar qualidade`):
   - Extrai `sincronizarLuz(estado)` em `src/scripts/quarto/quarto.ts` e faz `aoMudarQualidade` atualizar somente luz, sombra e uniformes (`uniformesBaseLuz` + `vitrines.uniformesLuz`) sem tocar na câmera.
   - Em `cenaPalco.redimensionar`, quando apenas o `dpr` muda (`!mudouCss && ouvintePosSincronizacao`), chama `sincronizarCena(..., preservarCamera = true)` atualizando `linhas3d`, `vitrines` (`uDpr`/`uInflacaoM`) e luz **sem sobrescrever `camera` e sem chamar `reaplicar()`** — eliminando qualquer desenho recursivo ou replanejamento de curva dentro de `trocarDprCena`.
   - Em `aoRestaurarContexto`, quando `ouvintePosSincronizacao` está ativo, marca sombra suja e chama `sincronizarLuz(ultimoEstado)` preservando a pose da navegação.
   - **Prova:** em `390×844 dpr 3`, `412×915 dpr 2,625` e `844×390 dpr 3`, para as 4 Obras aproximadas, no meio do voo, durante arrasto, ao recuperar, em `pausar/retomar`, rotação e `contextrestored`: `maxDeltaCam = 0`, `diff = 0,0000%` (`0` px), `maxIncPorDraw = 1`, `quadrosNoParar = 1`.
5. **`601d366`** — **Item 2** (`fix(palco): recuperacao a 60Hz, pulso invariante a ordem rAF e sombra em visibilitychange`):
   - Eleva `LIMIAR_RECUPERACAO_MS` de `16,5 ms` para **`18 ms`** (zona morta de `2 ms` antes da queda em `20 ms`, mantendo histerese de `500 ms` e máx. `1` recuperação por sessão) e usa `med <= 18` para manter `iniEstavel` vivo durante um quadro perdido isolado (`33,3 ms`) enquanto exige `dt <= 18` no instante da troca. Validado em `60 Hz` com jitter real (`16,4..17,1 ms` + quadro perdido `33,3 ms`), `90 Hz` (`11,1 ms`), `120 Hz` (`8,33 ms`), e confirmado que `22 ms` (e mais) **NÃO** recupera.
   - Simplifica `onPulso` em `src/scripts/palco/palco.ts` para detectar lacunas ociosas puramente pela ausência de desenho entre dois rAFs (`!desenhouDesdePulso`), tornando-o **invariante à ordem `draw → rAF` vs `rAF → draw`** (sem descartar quadros lentos reais mesmo alternando `[26, 26, 0] ms` com `rAF` agendado antes de `desenharAgora()`, e mantendo `0` quedas falsas em lacunas `25..480 ms`).
   - Em `onVisibilityChange`, chama `notificarQualidade()` mesmo quando `!dprDiferente(resolverDpr(), dprAtual)` (`dpr <= 1,5`), restaurando `4096` + momentos ao voltar de aba oculta.
6. **`6000386`** — **Item 3** (`feat(navegacao): liga sinalizarMovimento da qualidade automatica nos gestos e voos`):
   - Liga `quarto.sinalizarMovimento(ativo)` via guarda idempotente `setMov(ativo)` em `src/scripts/quarto/navegacao/index.ts` (apenas `13` linhas, sem mudar câmera, ritmo ou gesto): liga ao agendar movimento ativo (`agendar()` com `precisa()`), desliga ao assentar no `tick()`, em `parar()` (pausa, Passagem, destruição, aba oculta, cancelamento imediato) e ao soltar arrasto/pinça sem loop pendente.
   - **Prova:** `40/40` pares exatos em `20` voltas (`alternadoOk = true`, `width <= 780` no voo, `1170` ao pousar), `2/2` pares em cancelamento no meio do voo, `1/1` em troca lateral móvel, `1/1` em arrasto + pinça, `2/2` em pausa e destruição no meio do voo, e `emMovimento = false` durante e após Passagem para Exposição.
7. **`d829e97`** — **Item 4 + orçamento de bytes** (`perf(palco): assenta dpr cheio em 1 quadro apos pouso da entrada e enxuga bytes`):
   - Adiciona `imediato?: boolean` em `OpcoesMovimentoPalco` e dispara `quartoAtual.sinalizarMovimento(false, { imediato: true })` em `src/scripts/quarto/modo-quarto.ts` no quadro em que `cameraPousou` (`tQ >= durCenaS`, `4,22 s`). Como o último passe de sombra do Passaporte já concluiu naquele quadro, o rAF imediatamente seguinte (`1` quadro depois) apenas realoca o backbuffer para `dpr` cheio e desenha **1 único quadro** com sombra congelada (`0` passes de sombra extras), depois `0` desenhos/s durante o restante do header (`4,23..4,34 s`) e em repouso.
   - Enxuga código próprio em `qualidade.ts`, `palco.ts`, `luz.ts` e `quarto.ts` (sem tocar arquivos proibidos nem alterar o teto), reduzindo o delta de qualidade para **`+1.979 B` gz** (`69 B` de folga abaixo de `2.048 B` gz).

---

## 2. Item 4 — Pouso em `dpr` cheio e medição da janela de `400 ms`

### Pouso da entrada (`390×844 dpr 3`, link `/` limpo)

| Cenário | `754fee1` (R2 mesclada) | Atual `d829e97` (R3) | Critério |
|---|---:|---:|---|
| `1×` — quadros após câmera parar (`4,22 s`) | `21`–`22` quadros (`174,6`–`183,0 ms`) | **`1` quadro (`8,2`–`8,3 ms`)** | `<= 1` quadro |
| `4×` (CPU 4×) — quadros após câmera parar | `20` quadros (`216,3 ms`) | **`1` quadro (`24,8`–`24,9 ms`)** | `<= 1` quadro |
| Desenhos extras até `dpr 3` | `1` quadro | **`1` quadro** | `<= 2` quadros |
| Desenhos em `1,5 s` parado | `0` | **`0`** | `0` |

- Na execução isolada (`r3-item4`), o pior `dt` na transição foi `16,7 ms` (`1×`) e `24,8 ms` (`4×`). Na bateria longa (`qualidade-rodada.mjs 3`), `pouso4x` registrou `24,9 ms` (`0` engasgo) e `pouso1x` registrou `8,2 ms` até o `1170` com um único `dt` de `83,2 ms` de escalonamento da máquina compartilhada no 2º quadro após o pouso (já em `0` desenhos WebGL). O estalido pós-parada de `~190 ms` foi eliminado chegando no `dpr` cheio **1 quadro** após o pouso da câmera.

### Janela de `400 ms` antes da 1ª queda (`2 → 1,5`) sob quadros de `50 ms`

- Medido em `390×844 dpr 3` injetando `t = 1000` (âncora) seguido de `t += 50 ms`:
  - **O visitante vê `8` quadros lentos de `50 ms` em `dpr 2`** (`400 ms` acumulados após o 1º quadro lento; `450 ms` desde a âncora inicial).
  - **No 9º quadro (`t = 1450 ms`, `450 ms`)**, `t - iniLento = 400 ms >= 400 ms` dispara a queda e esse 9º quadro já é desenhado em **`dpr 1,5` (`width = 585`)**.
  - A janela de `400 ms` foi mantida porque garante rejeição de engasgos curtos (`3×25 ms = 75 ms` e pico isolado de `250 ms`), como provado em `recuperacaoESombraParado`; sua percepção real em arraste contínuo deve ser avaliada no Redmi Note 9S.

---

## 3. Orçamento de bytes (gzip nível 9, base `462981d`)

| Métrica | Base `462981d` (gz) | HEAD `d829e97` (gz) | Delta | Limite |
|---|---:|---:|---:|---|
| **Home JS (teto da qualidade)** | `271.217 B` | **`273.196 B`** | **`+1.979 B`** (`+3.011 B` raw) | `<= 2.048 B` (**PASS**, folga `69 B`) |
| **Home 3D total** (`index.html` + `Base.css` + Home JS) | `281.437 B` | **`283.416 B`** | **`+1.979 B`** | Teto Fase 3 `292.149 B` (folga `8.733 B`) |
| **`modo-quarto.js`** | `48.120 B` | **`48.511 B`** | **`+391 B`** | Medido e reportado |
| **Home crítico (Q5)** | `49.760 B` | **`49.764 B`** | **`+4 B`** | `<= 49.986 B` (**PASS**, folga `222 B`) |

---

## 4. Tabela PASS / FAIL dos 4 gates (porta `4425`)

### 4.1 `qualidade-rodada.mjs 3` — **21/21 PASS** (`745,7 s`)

| Gate | Status | Evidência principal |
|---|---|---|
| `checkBuildConsole` | **PASS** | `npm run check` (`0` erros, `0` avisos) + `npm run build` OK; `0` erros JS/console, `0` avisos WebGL novos (`X4000` pré-existente Q24 isolado) |
| `desktopIntacto` | **PASS** | `1440×900`, `1920×1080 dpr 1,25` (CPU 4×), `400×700` mouse-only: `4096 + momentos`, `0` trocas, **`0,0000%` diff** vs `462981d` |
| `celularEntradaEParado` | **PASS** | Splash `[780]` + descida em `780` (`>= 10` amostras, sem volta, `0` GL ops); `1` quadro em `1170`, `0` draws em `1,5 s`; Exposição `0` draws e volta `1170` (`splashExecucoes = 1`) |
| `celularMovimentoEDegraus` | **PASS** | `780` → picos `0` trocas → `585` (`mov-1.5`) → histerese `4096` → `2048` sem momentos → `1,2 s` a `14 ms` sem zigue-zague |
| `celularParadoPosMovimento` | **PASS** | Jitter `15 ms` `0` trocas; parado `1` quadro `1170`, `0` draws `1,5 s`, próximo mov. `585`, `0` compilações, `glErro = 0` |
| `comparacaoFullSize390` | **PASS** | `1170×2532`, `Δ câmera = 0`, `Δlum <= 0,06 sRGB`, roundtrip = **`0,0000%`** |
| `estabilidade20xEInvariantes` | **PASS** | `20` ciclos memória estável (`42/7/17`), `0` perdas, `0` compilações; `fixarDimensoes`, `?medir`, `?medir&sombra=leve` e `t=0` (`0,0000%`) OK |
| `dprFracionarioERoundtrip` | **PASS** | `0,0000%` (`0` px) e `gl.VIEWPORT === canvas` em `2,625`, `2,75`, `3` e `3,5` |
| `recuperacaoESombraParado` | **PASS** | Engasgos curtos ignorados; parado restaura `4096 + momentos` (`0,0000%`); recuperação `2→1` e `1→0` com `<= 1`/sessão e `0` compilações |
| `corridasELacunas` | **PASS** | Lacunas `25..480 ms` `0` trocas; `contextrestored`, `pausar/retomar`, rotação, notebook touch (`ativo = false`) e celular deitado (`ativo = true`) OK |
| `recorte4xPlaqueta` | **PASS** | Prancha 4× gerada, `0` compilações |
| `r3CameraNavegacao` | **PASS** | `390×844 dpr 3`, `412×915 dpr 2,625` e `844×390 dpr 3`: 4 Obras aproximadas, meio do voo, arrasto, recuperar, `pausar/retomar`, rotação e `contextrestored` com `maxDeltaCam = 0`, `diff = 0,0000%`, `maxInc = 1`, `quadrosNoParar = 1` |
| `r3Recuperacao60HzPulsoVis` | **PASS** | `22 ms` não recupera; `60 Hz` (`16,4..17,1` + `33,3 ms` isolado), `90 Hz` (`11,1 ms`) e `120 Hz` (`8,33 ms`) recuperam com 1/sessão; `rAF→draw` cai a `585`; `onVisibilityChange` em `dpr 1,5` restaura `4096 + momentos` |
| `r3LigacaoNavegacao` | **PASS** | `20` voltas = `40/40` pares alternados, cancelamento (`2/2`), troca lateral (`1/1`), arrasto+pinça (`1/1`), pausa/destruição (`2/2`), Passagem OK; nunca preso em `true` |
| `r3PousoDprCheioE400ms` | **PASS** | `1×`: `1` quadro (`8,2 ms`), `1` desenho, `0` parado; `4×`: `1` quadro (`24,9 ms`), `1` desenho, `0` parado; `50 ms`: `8` quadros em `dpr 2` (cai no 9º / `450 ms`) |
| `bytesHome` | **PASS** | `+1.979 B` gz (`<= 2.048 B` gz); Home 3D total `283.416 B` gz; `modo-quarto` `48.511 B` gz |
| `controleBaseReprova` | **PASS** | Base `462981d` fica em `1170` (`dpr 3`) na descida e movimento → **FAIL** |
| `controleR1Reprova` | **PASS** | R1 `ab459e9` reprova nos 3 casos R2 (`Redmi diff 2,0897%`, `engasgo/parado/rec = false`, `lacunas/ctx/pausar/notebook = false`) → **FAIL** |
| `controleR2Reprova` | **PASS** | R2 mesclada `754fee1` reprova nos 4 casos R3 (`deltaCam 0,1569 / diff 58,9%`, `rec60/pulso/vis15 = false`, `pares = 0`, `pouso 22 quadros / 183 ms`) → **FAIL** |
| `sabotagensReais` | **PASS** | **4/4** mutações reais no produto reprovaram o gate |
| `artefatosNoLimite` | **PASS** | `2,06 MB <= 5 MB` |

### 4.2 Gates de regressão (`integra`, `q5`, `q3` — porta `4425`)

| Gate | Placar | O que já reprovava na `462981d` (zero regressão) |
|---|---|---|
| **`integra-rodada.mjs`** (`a`–`h`) | **8/8 PASS** (`ok: true`, `consoleLimpo: true`, `0` erros) | Nenhuma falha; todos os itens `a`–`h` (incluindo 20 voltas, `c1`–`c10`, 39 casos Esc/Voltar e ordem única) passaram. |
| **`q5-rodada.mjs`** | **10/12 PASS** (idêntico à `462981d`) | Passaram: `cancelamentosEBordas` (15/15), `splashEModoSemApi`, `linkDireto3GLento`, `canvasDepoisDaVolta` (`0%` nos 4 cenários), `seguranca404`, `semJsESemWebGL`, `headerPassagemSemSalto` (`0 px`), `sabotagens` (4/4), `consoleLimpo` (`0` erros), `artefatosAte5Mb` (`0,32 MB`), `homeCriticoGz` (`49.764 <= 49.986 B`) e `vinteIdasEVoltas.mobile` (`50,0 ms`, `piorDemais = 41,7 ms`, `meta50Ms: true`). Os 2 FAILs já existiam na `462981d` (`docs/gauntlet/integra/parte-2-r2.md` §5): (1) `checkBuildBytes.deltaTotal3dGz` (`+16.526 B`; já era `+14.702 B > 8.192 B` na `462981d` por Q24+Q4+Q5); (2) `vinteIdasEVoltas.desktop` pico único em `ida-2` frio (`158,1 ms`, med `8,3 ms`, p95 `8,4 ms`; já era `133,1 ms` em `ida-2` na `462981d`, onde desktop tem qualidade inativa). |
| **`q3-rodada.mjs`** | **10/12 PASS** (idêntico à `462981d`) | Passaram: `visibilidadeChegada`, `luminanciaVitrines`, `semManchasForaVitrines`, `custoChamadasEMs` (`41 dc / 9478 tris / 0,29 ms`), `entradaT0ESemInterpenetracao`, `zeroCompilacoes09a16`, `poseParadaEMemoria20x` (`42/7/17`), `sabotagensReprovaram` (5/5), `nomesEmHtml`, `artefatosAte8Mb` (`4,78 MB`). Os 2 FAILs já existiam na `462981d`: (1) `checkBuildConsole` (`X4000` em `materiais.ts` Q24); (2) `telemetriaSobDemanda` (`modo-quarto` já era `48.120 B > 43.630 B` na `462981d` por Q24; agora `48.511 B`, telemetria separada `11.446 B` gz). |

---

## 5. 3 maiores fraquezas atuais

1. **Validação ainda pendente em aparelho real (Redmi Note 9S e iPhone 13):** todas as quedas, recuperações a 60 Hz, pouso em 1 quadro e ligação na Q4 foram provadas em Headless Chrome (D3D11 + injeção controlada); o ganho real de FPS/p95 na Adreno 618, a sensação dos `8` quadros de `50 ms` (`400 ms`) antes da 1ª queda e a percepção humana da troca `2 → 3` em `1` quadro no pouso só ficam fechados ao rodar `docs/gauntlet/qualidade/roteiro-celular.md` nos aparelhos reais.
2. **Folga estreita no teto de bytes da qualidade (`+1.979 / 2.048 B` gz, `69 B` livres):** embora tenha mais que dobrado em relação à R2 (`32 B`), qualquer acréscimo futuro em `palco.ts`/`qualidade.ts` (ou ligação da Q7) exigirá enxugamento equivalente; além disso, o total 3D da home está em `283.416 B` gz (`8.733 B` abaixo do teto `292.149 B` da Fase 3).
3. **`onVisibilityChange` real em Headless Chrome e tempo de inércia de `enquadrarMovel`:** em Headless Chrome o teste de `visibilitychange` em `dpr 1,5` usa evento sintético (`document.hidden` redefinido + `dispatchEvent`), porque Chromium headless não emite `visibilitychange` nativo (mesma limitação documentada em Q5); além disso, em troca lateral móvel (`enquadrarMovel`), a cauda exponencial até `1e-3` mantém `emMovimento = true` por `~1,0 s`, adiando o quadro em `dpr` cheio para logo após o fim visual do pan.
