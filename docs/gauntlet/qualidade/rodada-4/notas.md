# Qualidade automática no celular — Rodada 4

- **Branch:** `GUSTAVOHOOO/galeria-qualidade`
- **Base de bytes e desktop:** `462981d` (`GUSTAVOHOOO/galeria-integra`, não re-mergeada nesta rodada)
- **Ponta anterior (controle R3):** `301997d` (nota `8,2`)
- **Crítica da Rodada 3 arquivada:** `docs/gauntlet/qualidade/rodada-3/critica.md` (`1583dd8`)
- **Porta isolada:** `4425`

---

## 1. Commits da Rodada 4 (um por item, gate primeiro)

1. **`1583dd8`** — `docs(qualidade): arquiva critica da rodada 3`
2. **`3756a14`** — **Gate primeiro** (`test(qualidade): adiciona casos de gate da rodada 4 e prova reprovacao da 301997d`):
   - Adiciona os 3 casos novos da R4 em `tools/gauntlet/qualidade-rodada.mjs` (`r4RecuperacaoEntreMovimentos`, `r4CaudaBorrada`, `r4ExcecaoNoVoo`) e `controleR3Reprova` contra `301997d`.
   - Atualiza `recuperacaoESombraParado` e `r3Recuperacao60HzPulsoVis` para o contrato de recuperação entre movimentos (preservando todas as verificações de queda, sombra parado, pulso e `visibilitychange`).
   - **Prova salva antes dos consertos (`docs/gauntlet/qualidade/rodada-4/controle-r3-reprovacao.json`):** `301997d` **REPROVOU em todos os 3 casos novos**:
     - Item 1 (`r1`): `FAIL` — subia dentro do movimento (`subiuDentroMov = true`), subia em `50 fps` (`2 → 1 → 0`) e `42,8 fps`, e fazia `> 1` subida por visita em `120 Hz`.
     - Item 2 (`r2`): `FAIL` em `15/15` combinações (`enquadrarMovel`: `748,7–773,7 ms`; `swipe`: `740,4–782,0 ms`; `arrastoSolto`: `698,8–748,7 ms`; `voo`: `83,2–91,7 ms`; `trocaLateral`: `99,8–108,4 ms`, todos `> 80 ms`).
     - Item 3 (`r3`): `FAIL` em `3/3` cenários — `voo` (`emMovimento = true`, `emViagem = true`, `width = 780`), `arrasto` (`emMovimento = true`, `width = 780`) e `passagem` (`naVolta`: `emMovimento = true`, `emViagem = true`, `width = 780`).
3. **`2c0debe`** — **Item 1** (`fix(palco): remove subida dentro do movimento e recupera so apos 3 movimentos bons`):
   - Remove completamente a subida durante o movimento em `src/scripts/palco/qualidade.ts` (e `manterSessao`/`retomouJitter` em `src/scripts/palco/palco.ts`): parado é sempre `cheio`; em movimento o degrau **só desce**, nunca sobe.
   - O degrau aprendido vale pela visita inteira; ao encerrar cada movimento em `nivel > 0 && !subiu`, avalia os deltas acumulados (`>= 5` quadros, média `<= 17,2 ms`, `p95 <= 20 ms`, `max <= 34 ms`, sem queda no movimento). Somente após **3 movimentos seguidos bons**, o próximo movimento tenta **1 degrau acima** (`subiu = true`); se cair de novo ou seguir bom, nunca mais tenta subir na visita (`<= 1` subida por visita, zero alternância).
   - Remove código e bytes (`99 insertions, 138 deletions`; delta Home JS caiu para `+1.971 B` gz).
4. **`b66705d`** — **Item 2** (`fix(navegacao): encerra sinal de movimento ao cruzar <0,5 px por 3 quadros sem cauda borrada`):
   - Em `src/scripts/quarto/navegacao/index.ts`, mede o deslocamento em tela por quadro (`checarParada`) e encerra `setMov(false)` com `{ imediato: true }` assim que o deslocamento fica `< 0,5 px` por **3 quadros seguidos** (no quarto com `!arrast`, e na segunda metade de `curva` para evitar falso positivo na aceleração inicial). A animação segue até o fim sem mudar câmera, ritmo nem pose.
   - Em `src/scripts/palco/palco.ts`, extrai `assentarQuadroParado` e permite que `desenharAgora()` consuma `quadroParadoPendente` no mesmo quadro, desenhando o restante subpixel já em `dpr` cheio e sombra `4096` sem desenho duplicado nem engasgo.
5. **`9a04439`** — **Item 3 + bytes** (`fix(navegacao): garante desligamento do sinal de movimento em excecao e enxuga bytes`):
   - Protege `tick()`, `agendar()`, `setMov()`, `reaplicar()` e `destruir()` em `src/scripts/quarto/navegacao/index.ts` (e o desenho síncrono de `sinalizarMovimento(true)` e `assentarQuadroParado` em `src/scripts/palco/palco.ts`) com `try/finally` / `catch` que sempre desliga o sinal de movimento, encerra `curva`/`arrast` e **relança o erro sem engolir** (mantendo-o visível no console/`pageerror`).
   - Enxuga duplicações seguras em `palco.ts` (remove `WeakMap` redundante com `SIMBOLO_PALCO` e atributos WebGL já padrão), `quarto.ts` (restauração de pré-aquecimento e `prepararMomentosAntesDoRender`), `luz.ts` (`comAlvoOffscreen` e `clonarEstadoLuz`) e `modo-quarto.ts` (`concluirEntradaAgora`), reduzindo o delta total para **`+1.962 B` gz** (`-17 B` gz e `-1.062 B` raw frente à R3).

---

## 2. Orçamento de bytes (gzip nível 9, base `462981d`)

| Métrica | Base `462981d` (gz) | HEAD `9a04439` (gz) | Delta | Limite / Alvo |
|---|---:|---:|---:|---|
| **Home JS (teto da qualidade)** | `271.217 B` | **`273.179 B`** | **`+1.962 B`** (`+1.949 B` raw) | Teto `<= 2.048 B` · Alvo `< 1.979 B` (**PASS**, folga `86 B`) |
| **Home 3D total** (`index.html` + `Base.css` + Home JS) | `281.437 B` | **`283.397 B`** | **`+1.960 B`** | Teto Fase 3 `292.149 B` (folga `8.752 B`) |
| **`modo-quarto.js`** | `48.120 B` | **`48.321 B`** | **`+201 B`** | `-190 B` gz vs R3 (`48.511 B`) |

---

## 3. Tabela PASS / FAIL dos gates (porta `4425`)

### 3.1 `qualidade-rodada.mjs 4` — **25/25 PASS** (`660,3 s`)

| Gate | Status | Evidência principal |
|---|---|---|
| `checkBuildConsole` | **PASS** | `npm run check` (`0` erros, `0` avisos) + `npm run build` OK; `0` erros JS/console, `0` avisos WebGL novos (`X4000` pré-existente Q24 isolado) |
| `desktopIntacto` | **PASS** | `1440×900`, `1920×1080 dpr 1,25` (CPU 4×), `400×700` mouse-only: `4096 + momentos`, `0` trocas, **`0,0000%` diff** vs `462981d` |
| `celularEntradaEParado` | **PASS** | Splash `[780]` + descida em `780` (`>= 10` amostras, sem volta, `0` GL ops); `1` quadro em `1170`, `0` draws em `1,5 s`; Exposição `0` draws e volta `1170` (`splashExecucoes = 1`) |
| `celularMovimentoEDegraus` | **PASS** | `780` → picos `0` trocas → `585` (`mov-1.5`) → histerese `4096` → `2048` sem momentos → `1,2 s` a `14 ms` sem zigue-zague |
| `celularParadoPosMovimento` | **PASS** | Jitter `15 ms` `0` trocas; parado `1` quadro `1170`, `0` draws `1,5 s`, próximo mov. `585`, `0` compilações, `glErro = 0` |
| `comparacaoFullSize390` | **PASS** | `1170×2532`, `Δ câmera = 0`, `Δlum` dentro da tolerância, roundtrip = **`0,0000%`** |
| `estabilidade20xEInvariantes` | **PASS** | `20` ciclos memória estável, `0` perdas, `0` compilações; `fixarDimensoes`, `?medir`, `?medir&sombra=leve` e `t=0` (`0,0000%`) OK |
| `dprFracionarioERoundtrip` | **PASS** | `0,0000%` (`0` px) e `gl.VIEWPORT === canvas` em `2,625`, `2,75`, `3` e `3,5` |
| `recuperacaoESombraParado` | **PASS** | Engasgos curtos ignorados; parado restaura `4096 + momentos` (`0,0000%`); `0` subidas dentro do mov., 1 subida após 3 movs bons, máx. `1`/visita, `0` compilações |
| `corridasELacunas` | **PASS** | Lacunas `25..480 ms` `0` trocas; `contextrestored`, `pausar/retomar`, rotação, notebook touch (`ativo = false`) e celular deitado (`ativo = true`) OK |
| `recorte4xPlaqueta` | **PASS** | Prancha 4× gerada, `0` compilações |
| `r3CameraNavegacao` | **PASS** | 4 Obras × 3 perfis móveis, meio do voo, arrasto, `pausar/retomar`, rotação e `contextrestored`: `maxDeltaCam = 0`, `diff = 0,0000%`, `maxInc = 1`, `quadrosNoParar = 1` |
| `r3Recuperacao60HzPulsoVis` | **PASS** | `22 ms` não recupera; `60 Hz` jitter recupera no 4º mov. (`<= 1`/visita); `rAF→draw` cai a `585`; `onVisibilityChange` em `dpr 1,5` restaura `4096 + momentos` |
| `r3LigacaoNavegacao` | **PASS** | `20` voltas = **`40/40`** pares alternados, cancelamento, troca lateral, arrasto+pinça, pausa/destruição e Passagem OK; nunca preso em `true` |
| `r3PousoDprCheioE400ms` | **PASS** | `1×`: **`1` quadro (`8,3 ms`)**, `1` desenho, `0` parado; `4×`: **`1` quadro (`16,6 ms`)**, `1` desenho, `0` parado; `50 ms`: cai no 9º quadro (`450 ms`) |
| `r4RecuperacaoEntreMovimentos` | **PASS** | `60 Hz` (`16,4..17,1`): `0` subidas internas, `[2,2,2,1,1,1,1,1]`; `50 fps` e `42,8 fps`: `0` subidas; `90 Hz` e `120 Hz`: `0` internas, `1` no 4º mov.; engasgo `40 ms` zera sequência; pausa `1200 ms` no meio OK; re-queda bloqueia novas tentativas na visita |
| `r4CaudaBorrada` | **PASS** | `15/15` gestos × 3 perfis (`<= 80 ms`, `0` engasgos): `390×844` (`0 / 0 / 8,4 / 16,6 / 33,2 ms`), `412×915` (`0 / 16,6 / 8,2 / 25,0 / 24,9 ms`), `844×390` (`0 / 0 / 0 / 25,0 / 41,7 ms`) |
| `r4ExcecaoNoVoo` | **PASS** | `quadro()` lançando 1× no voo, no arrasto e na Passagem: erro aparece no console (`pageerror` em 3/3), `emMovimento = false`, `emViagem = false`, `width = 1170`, `4096 + momentos` |
| `bytesHome` | **PASS** | **`+1.962 B` gz** (`<= 2.048 B` gz, `< 1.979 B` alvo); Home 3D total `283.397 B` gz; `modo-quarto` `48.321 B` gz |
| `controleBaseReprova` | **PASS** | Base `462981d` fica em `1170` (`dpr 3`) na descida e movimento → **FAIL** |
| `controleR1Reprova` | **PASS** | R1 `ab459e9` reprova nos 3 casos R2 → **FAIL** |
| `controleR2Reprova` | **PASS** | R2 mesclada `754fee1` reprova nos 4 casos R3 → **FAIL** |
| `controleR3Reprova` | **PASS** | R3 `301997d` reprova nos 3 casos R4 (`50/42,8 fps` sobem, cauda `724–765 ms`, exceção trava `emMovimento = true`) → **FAIL** |
| `sabotagensReais` | **PASS** | **4/4** mutações reais no produto reprovaram o gate |
| `artefatosNoLimite` | **PASS** | `2,05 MB <= 5 MB` |

### 3.2 `integra-rodada.mjs` (porta `4425`, `--sem-build --sem-capturas`) — **8/8 PASS**

| Item | Status | Evidência principal |
|---|---|---|
| `a`–`h` | **8/8 PASS** | `ok: true`, `consoleLimpo: true`, `0` erros, `0` pageErrors; `distPose = 0` nos 3 viewports; `20/20` voltas; `39/39` Esc/Voltar (`0` falhas); ordem única DOM/Tab/Setas/sem-JS OK |

---

## 4. 3 maiores fraquezas atuais

1. **Validação ainda pendente em aparelho real (Redmi Note 9S e iPhone 13):** todas as quedas, recuperação só entre movimentos, fim da cauda borrada em `<= 80 ms` e recuperação de exceção foram provados em Headless Chrome (D3D11 + injeção controlada); a percepção humana da troca para `dpr` cheio nos últimos subpixels, o ganho real de FPS na Adreno 618 e os `400 ms` iniciais antes da 1ª queda só ficam fechados ao rodar `docs/gauntlet/qualidade/roteiro-celular.md` nos aparelhos reais.
2. **Aproximação conservadora de pixels em `checarParada` durante `voo`:** em `st.n === 'quarto'` (rotação pura) o cálculo de pixels em tela é exato, mas durante um `voo` 3D com translação + rotação somamos `|Δp| + |Δa|` (limite superior conservador), podendo atrasar a troca em ~1 quadro em voos de aproximação frontal pura (ainda medido em `16,6–41,7 ms`, com folga até `80 ms`).
3. **Folga do teto de bytes (`+1.962 / 2.048 B` gz, `86 B` livres):** embora tenhamos ficado abaixo do alvo (`< 1.979 B`) e recuperado `17 B` gz frente à R3, a margem até `2.048 B` continua exigindo cuidado em futuras ligações (como Q7/relógio) para não estourar o teto da qualidade.
