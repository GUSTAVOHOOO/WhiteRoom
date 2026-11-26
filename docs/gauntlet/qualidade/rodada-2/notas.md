# Qualidade automática no celular — Rodada 2

- **Branch:** `GUSTAVOHOOO/galeria-qualidade`
- **Base mais nova:** `09fddc4` (`GUSTAVOHOOO/galeria-integra`, com Q23 + Q24 + Q5 + Q4, mergeado em `bcc8905`)
- **Crítica da Rodada 1 arquivada:** `docs/gauntlet/qualidade/rodada-1/critica.md` (`24883fb`)
- **Porta isolada:** `4425`

---

## 1. Commits da Rodada 2 (um por item, gate primeiro)

1. **`bcc8905`** — `chore(qualidade): merge GUSTAVOHOOO/galeria-integra (09fddc4)`
2. **`24883fb`** — `docs(qualidade): arquiva critica da rodada 1`
3. **`a0bc5db`** — **Item 1** (`fix(palco): sincroniza viewport WebGL ao arredondamento do canvas em DPR fracionario`):
   - **Causa raiz:** `THREE.WebGLRenderer.setSize()` define `canvas.width/height` com `Math.floor(w * dpr)`, mas `setViewport()` / `setScissor()` usam `.round()`, enquanto `setRenderTarget(null)` (após o passe de momentos em `luz.ts`) volta a usar `.floor()`. Em `412×915 dpr 2,625`, o roundtrip mudava `gl.VIEWPORT` de `[0, 0, 1081, 2401]` para `[0, 0, 1082, 2402]` (e em `dpr 1,5`, `618×1372` vs `618×1373`), deslocando 1 px vertical.
   - **Correção:** em `src/scripts/palco/palco.ts` (`aplicarTamanhoRenderer`), após `setSize`, sincroniza `setViewport(0, 0, vw, vh)` e `setScissor(0, 0, vw, vh)` com `vw = (fisicoW + 1e-3) / dpr` e `vh = (fisicoH + 1e-3) / dpr`, garantindo que `.round()` e `.floor()` resultem sempre em `[0, 0, canvas.width, canvas.height]`.
   - **Resultado:** **`0,0000%` diff (`0` px)** no roundtrip e `gl.VIEWPORT === canvas` em `dpr 2,625` (`412×915`), `2,75` (`393×873`), `3` (`390×844`) e `3,5` (`412×915`, incluindo `1442×3202`).
4. **`0dc86b3`** — **Item 2** (`fix(palco): janela sustentada antes da queda, sombra cheia parado e recuperacao com histerese`):
   - **Janela sustentada antes da 1ª queda (`2 → 1,5`):** exige `>= 400 ms` sustentados acima de `20 ms` (confirmado por mediana de 5 ou `>= 3` seguidos) + histerese `>= 500 ms`; engasgo curto de `3×25 ms = 75 ms` e pico isolado de `250 ms` não derrubam o degrau.
   - **Parado sempre em dpr cheio + sombra cheia:** `EstadoQualidade.sombraLeve` passa a ser `ativo && emMovimento && nivel >= 2`. Ao parar, o quadro único em `dpr` cheio restaura `4096` + momentos (preservando prioridade de `?medir&sombra=leve`), sem serrilhado no pedestal (`0,0000%` diff vs estado parado inicial) e com **`0` compilações de shader** (em `luz.ts`, `MapaMomentosSombra` libera apenas o `WebGLRenderTarget` ao desativar momentos, mantendo `geomQuad` e `matExtrair` compilados).
   - **Recuperação em movimento sem zigue-zague:** após estabilidade sustentada (`>= 2.000 ms` com quadros e mediana `<= 16,5 ms` + histerese `>= 500 ms`), recupera **1 degrau** (`2 → 1` restaura `4096` + momentos; em nova sessão de movimento, `1 → 0` volta a `dpr 2`), limitada a **no máximo 1 recuperação por sessão de movimento**. Entrada da logo segue travada em `dpr 2` (`780×1688`).
5. **`42b77a8`** — **Item 3** (`fix(palco): corrige corridas de ciclo de vida, deteccao celular e lacunas de movimento`):
   - **`webglcontextrestored`:** recalcula `resolverDpr(cw, ch)`, força `aplicarTamanhoRenderer(..., true)` e sincroniza sombra via `aoMudarQualidade`; não fica mais preso em `dpr 1,5` nem `2048` ao perder contexto durante os `50 ms` de assentamento.
   - **`pausar()` / `retomar()`:** `pausar()` limpa o estado de movimento (`emMovimento = false`) e cancela pulso/timers; `retomar()` volta parado em `dpr` cheio e sombra cheia.
   - **Detecção celular:** `ehDispositivoCelular` exige `Math.min(w, h) <= 500` **e** `(pointer: coarse) and (hover: none)`. Notebook touch em janela estreita (`400×700`, `maxTouchPoints = 10`, ponteiro fino + hover) não entra (`ativo: false`, `0` trocas); celular deitado (`844×390`) entra normalmente (`2532 → 1688 → 1266 → 2532`).
   - **Rotação no meio de um degrau:** `redimensionarAgora()` limpa a janela de medição ao mudar dimensões CSS, preserva o degrau ativo em movimento (`585×1266 → 1266×585`) e assenta limpo ao parar (`2532×1170`, `4096` + momentos).
   - **Lacunas de `20 a 500 ms` do sinal de movimento:** um rAF sentinela leve (`onPulso`) ativo só durante movimento compara o intervalo real de rAF do navegador com o intervalo entre desenhos; lacunas ociosas de `25..480 ms` com GPU livre reiniciam a janela em vez de contar como quadros lentos (`0` quedas falsas).
6. **`6025d17`** — **Item 4 + orçamento de bytes** (`perf(palco): mede salto 2->3 em recorte 4x, mantem 1 quadro cheio e enxuga bundle abaixo de 2 KB gz`):
   - Medição em recorte 4× da plaqueta TraceFarm (`docs/gauntlet/qualidade/rodada-2/recorte-4x-plaqueta-2-25-3.png`) e refatoração interna de `qualidade.ts`, `palco.ts`, `luz.ts`, `quarto.ts` e `modo-quarto.ts` trazendo o delta da home para **`+2.016 B` gz** (`<= 2.048 B` gz).

---

## 2. Item 4 — Medição em recorte 4× do salto `2 → 3` na plaqueta ao parar

Medido em `390×844 dpr 3` (`1170×2532` físico) sobre o recorte exato da plaqueta **TraceFarm** (`220×90` px físicos em `{ left: 690, top: 1645 }`, ampliado 4× nearest-neighbor em `docs/gauntlet/qualidade/rodada-2/recorte-4x-plaqueta-2-25-3.png`):

| Transição na plaqueta (`220×90` px) | `diffPixels` | `diffPct` | `maxLumDiff` (sRGB) | `maeLum` | `px Δlum > 25` | Compilações GL |
|---|---:|---:|---:|---:|---:|---:|
| **Salto direto `2 → 3` (1 quadro)** | `982` | `4,9596%` | `93,79` | `2,571` | `456` | `0` |
| Passo hipotético 1: `2 → 2,5` | `519` | `2,6212%` | `48,93` | `1,475` | `103` | `0` |
| Passo hipotético 2: `2,5 → 3` | `709` | `3,5808%` | `75,21` | `1,934` | `320` | `0` |

**Decisão: manter `1` quadro direto (`2 → 3`) e explicar.**
- Em `dpr 2,5` (`975×2110`), o compositor do navegador ainda aplica reamostragem bilinear não-inteira (`1,2×`) sobre a tela física `1170×2532`, mantendo os glifos borrados e deixando **`80%` do contraste máximo de borda (`75,21 / 93,79` sRGB e `320` pixels > 25 sRGB)** concentrado no 2º salto `2,5 → 3`, quando o backbuffer finalmente alinha `1:1` com a grade física.
- Além disso, um quadro intermediário dura apenas `16,7 ms` a `60 Hz` (`8,3 ms` a `120 Hz`) — abaixo do tempo necessário para um crossfade perceptualmente suave (`~100 ms`, que exigiria `>= 6` quadros + blend em render target extra) — enquanto dobraria a realocação de backbuffer WebGL (`975×2110` seguido de `1170×2532`) no pouso. Portanto, **não é possível suavizar de forma perceptualmente útil sem recompilar nem desenhar mais de 2 quadros**, mantendo-se o quadro único direto em `dpr` cheio.

---

## 3. Contrato da Q4 para sinalizar movimento (10 linhas)

1. Função única já exposta em `InstanciaQuarto` (`quarto.ts`) e `Palco`: `quarto.sinalizarMovimento(ativo: boolean): void`.
2. Chamar `quarto.sinalizarMovimento(true)` ao iniciar qualquer arraste de câmera (`arrast`) ou viagem (`curva`).
3. Chamar `quarto.sinalizarMovimento(false)` somente quando **ambos** arraste e viagem/inércia tiverem parado.
4. É idempotente para o estado atual e dispensa `opcoes` na Q4 (não passar `travarDegrau`, exclusivo da entrada inicial).
5. Durante `ativo = true`, o palco reduz para `dpr <= 2` (ou degrau atual), mede quadros reais e degrada/recupera sozinho.
6. Pausas de dedo (`20–500 ms`) sem `desenharAgora()` são filtradas pelo pulso rAF do palco e não geram quedas falsas.
7. Ao chamar `sinalizarMovimento(false)`, o palco aguarda `50 ms` (cancela sem piscar se novo gesto começar antes).
8. Passados `50 ms`, desenha exatamente `1` quadro em `dpr` cheio + sombra `4096` com momentos e para em `0` desenhos/s.
9. Se a Q5 pausar o Quarto no meio de um gesto, `palco.pausar()` limpa o movimento automaticamente antes de `retomar()`.
10. Em desktop e notebook com tela de toque (`!(pointer: coarse && hover: none)`), a chamada é no-op com `0` trocas e `0,0000%` diff.

---

## 4. Tabela PASS / FAIL — `qualidade-rodada.mjs 2` (16/16 PASS)

| Gate | Resultado | Evidência principal |
|---|---|---|
| `checkBuildConsole` | **PASS** | `npm run check` (`0` erros, `0` avisos) + `npm run build` OK; `0` erros JS/console, `0` avisos WebGL novos (`6` `X4000` pré-existentes de `materiais.ts` Q24) |
| `desktopIntacto` | **PASS** | `1440×900`, `1920×1080 dpr 1,25` (CPU 4×) e `400×700` mouse-only: `4096 + momentos`, `0` trocas, **`0,0000%` diff** vs `09fddc4` |
| `celularEntradaEParado` | **PASS** | `390×844 dpr 3`: splash `[780]` + descida `[780]` (`208` amostras, `0` GL ops); `1` quadro cheio `1170` em `64,7 ms <= 250 ms`; `0` draws em `1,5 s`; Exposição pausada `0` draws e volta `1170` com `splashExecucoes = 1` |
| `celularMovimentoEDegraus` | **PASS** | `780` (`movimento-2`) → picos isolados `0` trocas → sustentado `> 20 ms` cai a `585` (`movimento-1.5`) → histerese `350 ms` mantém `4096` → `>= 500 ms > 28 ms` ativa `2048` sem momentos → `1,2 s` a `14 ms` mantém sem zigue-zague |
| `celularParadoPosMovimento` | **PASS** | Jitter `15 ms`: `0` trocas; parada: `1` quadro em `1170` (`69,1 ms <= 250 ms`), `0` draws em `1,5 s`, próximo mov. `585`, `0` compilações, `glErro = 0` |
| `comparacaoFullSize390` | **PASS** | `1170×2532`: `Δ câmera = 0`, `Δlum = 0,03–0,06 sRGB`, razão linhas `0,906` (`dpr 2`) / `0,792` (`dpr 1,5`), roundtrip pós-`sombra-leve` = **`0,0000%`** |
| `estabilidade20xEInvariantes` | **PASS** | `20` ciclos memória constante (`42/7/17`), `0` perdas, `0` compilações; `fixarDimensoes(390,844,2.5)` = `975`; `?medir` e `?medir&sombra=leve` OK; `t=0` = `0,0000%` |
| `dprFracionarioERoundtrip` | **PASS** | `0,0000%` (`0` px) e `gl.VIEWPORT === canvas` em `2,625` (`1081×2401`, `618×1372`), `2,75` (`1080×2400`, `589×1309`), `3` (`1170×2532`) e `3,5` (`1236×2745`, `1442×3202`) |
| `recuperacaoESombraParado` | **PASS** | Engasgo `3×25 ms` + pico `250 ms` ignorados (`780`); parado restaura `4096 + momentos` (`0,0000%` diff, `1` quadro); sessão 1 recupera `2→1` (`4096`) após `>= 2 s` e trava em 1/sessão; sessão 2 recupera `1→0` (`780`); `0` compilações |
| `corridasELacunas` | **PASS** | Lacunas `25..480 ms`: `0` trocas (`780`); `contextrestored` nos `50 ms`: `1170 + 4096`; `pausar()`: limpa movimento e retoma `1170 + 4096`; notebook touch `400×700`: `ativo = false`; celular deitado `844×390`: `ativo = true`; rotação em `mov-1.5`: `1266×585 → 2532×1170 + 4096` |
| `recorte4xPlaqueta` | **PASS** | Prancha 4× gerada (`2` vs `2,5` vs `3`), `0` compilações, decisão fundamentada (`manter-1-quadro-direto`) |
| `bytesHome` | **PASS** | Base `09fddc4`: `270.676 B` gz → HEAD: `272.692 B` gz (**`+2.016 B` gz**, `+3.960 B` raw; limite `<= 2.048 B` gz) |
| `controleBaseReprova` | **PASS** | Base `09fddc4` em `390×844 dpr 3`: descida e movimento ficam em `1170` (`dpr 3`) com `0` quedas → **FAIL** |
| `controleR1Reprova` | **PASS** | Ponta R1 `ab459e9` **reprovou nos 3 casos novos**: Item 1 FAIL (Redmi `2,0897%` diff, viewport `1082×2402`), Item 2 FAIL (`engasgo: false`, `paradoSombraCheia: false`, `recuperacao: false`), Item 3 FAIL (`lacunas: false`, `ctxRestored: false`, `pausar: false`, `notebookTouch: false`) |
| `sabotagensReais` | **PASS** | **4/4** mutações reais no produto reprovaram o gate |
| `artefatosNoLimite` | **PASS** | `2,04 MB <= 5 MB` |

---

## 5. Regressão em `q5-rodada.mjs` e `q3-rodada.mjs` (porta `4425`)

| Gate | Resultado | Classificação |
|---|---|---|
| **`q5-rodada.mjs`** | **7/12 PASS** (sem regressão desta branch) | Passaram: `cancelamentosEBordas` (15/15), `splashEModoSemApi`, `linkDireto3GLento` (`volta1x = 8,5 ms`), `seguranca404`, `semJsESemWebGL`, `consoleLimpo` (`0` erros), `artefatosAte5Mb` (`0,32 MB`), `20x mobile` (`74,9 ms`, med `8,3 ms`, `compiles+=0`, `drawsExp=0`, `mem=true`), `headerPassagemSemSalto.atual` (`0 px` em `1440×900` e `844×390`). Os 5 FAILs são da base `09fddc4`/máquina: (1) `checkBuildBytes` compara contra baseline pré-Q23/Q24/Q4 (`257.333 B`, já excedido em `09fddc4`); (2) `20x desktop`: pico único em `ida-1` frio (`216,2 ms`, med `8,3 ms`, p95 `8,4 ms`, já diagnosticado em `integra/estado.md` §3); (3) `canvasDepoisDaVolta`: a Q4 em `09fddc4` destaca a vitrine TraceFarm ao receber foco na volta (`1,3383%` diff em `1440×900`, onde nossa qualidade é inativa com `0,0000%` vs `09fddc4`); (4) `headerPassagemSemSalto.antesReprovou` e `sabotagens` (`mutou: false` em 3/4 regexes de mutação do bundle após Q4). |
| **`q3-rodada.mjs`** | **10/12 PASS** (idêntico à `09fddc4`, sem regressão) | Passaram: `visibilidadeChegada` (`TF 221,6 px`, `ocl 4,5%`, `WR 63,8%`), `luminanciaVitrines` (`spread 7,8%`), `semManchasForaVitrines` (`0%`), `custoChamadasEMs` (`41 dc / 9478 tris / 0,36 ms`), `entradaT0ESemInterpenetracao` (`0%/0%`), `zeroCompilacoes09a16` (`0/0/0`), `poseParadaEMemoria20x` (`draws=0`, `42/7/17`), `sabotagensReprovaram` (`5/5`), `nomesEmHtml`, `artefatosAte8Mb` (`4,78 MB`). Os 2 FAILs são pré-existentes da base `09fddc4`: `checkBuildConsole` (`X4000` em `materiais.ts` Q24) e `telemetriaSobDemanda` (baseline Q3 R1 `43.630 B`, já excedido após Q24+Q4; telemetria separada `11.305 B gz`). |

---

## 6. 3 maiores fraquezas atuais

1. **Validação pendente em aparelho real (Redmi Note 9S e iPhone 13):** todas as medições de queda, recuperação e lacunas foram validadas em Headless Chrome (GPU desktop + injeção controlada); o ganho real de FPS/p95 na Adreno 618 do Redmi Note 9S, a sensação de recuperação após 2 s estáveis e a ausência de pop térmico só ficam provados ao executar `docs/gauntlet/qualidade/roteiro-celular.md` em aparelho real.
2. **Q4 ainda não chama `quarto.sinalizarMovimento(true/false)` nesta branch:** `src/scripts/quarto/navegacao/` é arquivo proibido aqui, então o contrato de 1 função está pronto e testado, mas a ligação real em `navegacao/index.ts` (e futuramente em Q7) só entra no passo de integração que pode editar `navegacao/`.
3. **Folga estreita no teto de bytes da home (`+2.016 B` / `2.048 B` gz, sobra de `32 B`) e janela fixa de recuperação (`2 s`):** novas adições no `palco.ts`/`qualidade.ts` exigirão enxugamento equivalente para manter `<= 2.048 B` gz; além disso, em gestos curtos de arraste (`< 2 s` cada), a recuperação `2 → 1 → 0` só dispara em sessões contínuas `>= 2 s` (embora parado sempre restaure `dpr` cheio e sombra `4096` + momentos imediatamente).
