# Crítica Rodada 4 — Qualidade automática no celular (WhiteRoom)

- **Veredito:** **PASS — 9,3 / 10** (`PASS` exige `>= 8,5` e nenhuma troca perceptível ao visitante)
- **Alvo:** branch `GUSTAVOHOOO/galeria-qualidade`, ponta `3691076` (rodada 3 em `301997d` = `8,2`; base `462981d`)
- **Worktree:** somente leitura (`git status --short` vazio; porta `4425` livre; saídas e scripts isolados em scratch)
- **Da base (citados, não contados):** `X4000` (`6` avisos pré-existentes em `materiais.ts`, Q24), peso antigo da Q24 em `modo-quarto.js` (`48.120 B > 43.630 B` na `462981d`) e total 3D acima do teto isolado de `8.192 B` na `462981d`.

---

## 1. Análise Fase 1 (`301997d..3691076`, sem navegador)

### 1.1 Causa-raiz das 3 falhas da Rodada 3 (`arquivo:linha`)

| Falha R3 | Status | Causa e correção em `3691076` |
|---|---|---|
| **1. Recuperação com `med <= 18` subia em `50`/`42,8 fps` (`60 Hz`) e repetia entre pausas** | **Consertada na causa** | `src/scripts/palco/qualidade.ts:79-88, 103-145, 170-193` e `src/scripts/palco/palco.ts:321-326`: removidos `recuperacoes`, `iniEstavel`, `manterSessao`/`retomouJitter` e toda subida dentro de `registrarQuadro()`. Em movimento o degrau **só desce**; parado é sempre `cheio`. Ao encerrar movimento (`!ativo && nivel && !subiu && movDts.length`), avalia `movDts` (`n >= 5`, média `<= 17,2 ms`, `p95 <= 20 ms`, `max <= 34 ms`). Só após **3 movimentos seguidos bons**, o início do próximo movimento (`definirMovimento(true)` em `qualidade.ts:172-176`) tenta **1 degrau acima** e fixa `subiu = true` para o restante da visita. |
| **2. Cauda exponencial borrada de ~0,5 s pós-parada visual** | **Consertada na causa** | `src/scripts/quarto/navegacao/index.ts:127, 174-185, 285, 302` e `src/scripts/palco/palco.ts:207-228`: `checarParada()` estima o deslocamento projetado na tela e chama `setMov(false)` com `{ imediato: true }` (`navegacao/index.ts:133`) ao cruzar `< 0,5 px` por **3 quadros seguidos** (protegendo a primeira metade do voo via `t >= curva.dur * 0.5` e o arrasto ativo via `!arrast`). `desenharAgora()` consome `quadroParadoPendente` via `assentarQuadroParado` no mesmo turno sem duplicar desenho; qualquer resto subpixel (`< 0,5 px`) já renderiza nítido em `dpr` cheio e sombra `4096 + momentos`. |
| **3. Exceção em `tick()` deixava `sinalizarMovimento` preso em `true`** | **Consertada na causa** | `src/scripts/quarto/navegacao/index.ts:129-138, 226-231, 248-258, 260-325, 552-577, 681-691` e `src/scripts/palco/palco.ts:214-218, 329-334`: `tick()` usa `let erro = true; try { ...; erro = false; } finally { if (erro) abortarMov(); }`; `agendar()`, `setMov()`, `reaplicar(curva)`, `destruir()` e o desenho síncrono de `sinalizarMovimento(true)` usam `try/catch`/`finally` que limpam `movSinal`, `arrast`, `curva`, `resV` e `pendPop` e **relançam** o erro (`throw err`), sem engolir nada. |

### 1.2 Perguntas específicas de estabilidade e contrato
- **Sobe em movimento ou sobe duas vezes?** Não encontrado nenhum caminho: `registrarQuadro()` só incrementa `nivel`; apenas `definirMovimento(true)` decrementa `nivel` na transição `parado → movimento` (`ativo !== emMovimento` em `qualidade.ts:171-176`), travando `subiu = true` de forma irreversível na instância do palco. Em `sinalizarMovimento(true)`, `qualDefinirMov` roda antes de `trocarDprCena` e `executarQuadro` (`palco.ts:323-330`).
- **Fica presa embaixo sem motivo?**
  - *Engasgo isolado de GC:* se `<= 34 ms` não quebra nada; entre `35..500 ms` zera `movsBons = 0` sem setar `subiu = true` (após 3 movimentos limpos volta a tentar subir), e um único quadro lento não derruba degrau (`dur >= 400 ms` e `segLentos >= 3` ou mediana `> 20 ms`); se `> 500 ms`, `limpar(t)` descarta a lacuna como pausa (`qualidade.ts:111-114`).
  - *Aba que volta (`visibilitychange`):* `navegacao/index.ts:596-603` chama `parar()` ao ocultar e `agendar()` ao voltar se `precisa()`; `palco.ts:491-508` reinicia janela temporal (`qualReiniciar()`) e sincroniza `dpr`/sombra ao voltar, não travando em `sombra-leve` nem subindo indevidamente.
  - *Aparelho que esquentou e esfriou:* se caiu 1 degrau (`0 → 1`), recupera `1 → 0` após 3 movimentos bons; se caiu 2 degraus (`0 → 2`), pela regra da R4 recupera até 1 vez (`2 → 1`), permanecendo em `movimento-1.5` no movimento e sempre `cheio` (`dpr 3`, `4096 + momentos`) quando parado.
- **Limiar `0,5 px` por 3 quadros libera cedo demais em arrasto lento ou inércia (piscada)?** Não. Em arrasto com ponteiro pressionado (`arrast === true`), `checarParada(movSinal && !arrast, !mov)` recebe `ativo = false` (`navegacao/index.ts:302`) e `parados` é zerado (`linha 310`), impedindo qualquer retorno a `cheio` enquanto o dedo/botão não for solto. Após soltar, o decaimento é puramente exponencial (`exp(-9.5 * dt)`) e `tick()` nunca chama `setMov(true)` — logo é impossível ocorrer piscada `nítido → borrado → nítido` dentro de um gesto.
- **Enxugamento de bytes (`9a04439`) tirou proteção?** Não:
  - `palco.ts`: remoção do `WeakMap` redundante com `SIMBOLO_PALCO`, atributos WebGL (`depth: true`, `premultipliedAlpha: true`, `preserveDrawingBuffer: false`, `failIfMajorPerformanceCaveat: false`) já padrão em WebGL2/Three.js, `pronto()` e `stopRaf()`, `assentarQuadroParado` com `try/finally` preservando callbacks mesmo em erro.
  - `qualidade.ts`: remoção de `medianaMs`/`ultimoQuadroMs` (confirmado sem leitores em `src/` e `tools/`) e retorno compartilhado `NADA` (só lido quando `mudouDpr` é falso -> não acessa índice 2).
  - `luz.ts`: `comAlvoOffscreen` passou até a salvar/restaurar `shadowMap.autoUpdate` também no passe de extração de momentos; `clonarEstadoLuz`/`aplicarEstadoLuz` preservam as referências originais dos vetores/cores em `estado`.
  - `quarto.ts` e `modo-quarto.ts`: deduplicação de `prepararMomentosAntesDoRender` (via `sincronizarLuz`, sem sujar sombra pois `assinatura` coincide) e `concluirEntradaAgora`.
- **Convivência com Q24 e Q7:** Limpa. Arquivos centrais de Q24 (`linhas.ts`, `materiais.ts`, `geometria.ts`, `camera.ts`, `parametros.ts`) intactos vs `462981d`. Para Q7 (`docs/gauntlet/q7/briefing.md`), `quarto.definirLuz()` seta `luzExternaSobrescrita = true` (`quarto.ts:598`), portanto `sincronizarLuz(ultimoEstado)` em `aoMudarQualidade` (`quarto.ts:323, 495`) preserva a direção/cores da hora do dia enquanto aplica `2048`/`4096` e momentos normalmente durante o arraste do relógio com `sinalizarMovimento(true/false)`.
- **Auditoria do gate (`qualidade-rodada.mjs`, 25 casos):** Os casos `recuperacaoESombraParado` e `r3Recuperacao60HzPulsoVis` foram atualizados de forma legítima para o novo contrato entre movimentos sem afrouxar checagens de queda, sombra parado, pulso invertido ou `visibilitychange`, e os 3 casos novos R4 (`r4RecuperacaoEntreMovimentos`, `r4CaudaBorrada`, `r4ExcecaoNoVoo`) usam navegação real (`__wrNavegacao`, cliques DOM, `PointerEvent`, `history.back()`, Passagem). O controle `301997d` reprovou nos 3 casos novos pelos motivos corretos (subiu em `50 fps` e dentro do movimento, cauda de `83–782 ms` e `emMovimento = true` preso em exceção).

---

## 2. Até 3 fraquezas atuais (mais grave primeiro)

1. **Limiar de `0,5 px` por quadro sem normalização por `dt` antecipa saída a `120 Hz` (sem piscada):** em `src/scripts/quarto/navegacao/index.ts:177-182`, `px < 0.5` mede deslocamento por quadro e não velocidade (`px/s`). A `120 Hz` (`dt ≈ 8,3 ms`), `0,5 px/quadro` equivale a `~60 px/s` (o dobro da velocidade angular de `60 Hz`), antecipando a troca para `dpr 3` com resto exponencial ainda em `~75–86` quadros (`~625–720 ms` a `120 Hz`), todos já desenhados em `dpr` cheio e `4096 + momentos`, com `0` piscadas e `0` engasgos observados.
2. **Saídas síncronas secundárias fora de `curva` sem guarda local de exceção:** em `src/scripts/quarto/navegacao/index.ts:579-590`, se `aplicarEDesenhar()` lançar dentro de `reaplicar()` com `curva === null` (durante resize em arrasto/inércia), o tratamento depende do próximo `tick`; em `abortarMov()` (`linhas 248-258`), `parar()` precede o `try/finally` de `pendPop`. Os fluxos críticos de exceção (`tick`, `agendar`, `sinalizarMovimento(true)` frame 0 em nível 2, `assentarQuadroParado`, `reaplicar(curva)`, `destruir`, Passagem) estão protegidos e testados.
3. **Validação em GPU real (Adreno 618 / iPhone 13) e teto de tentativa única pós-queda dupla:** após queda até `sombra-leve` (`0 → 2`), um aparelho que esfriar tenta subir apenas 1 degrau (`2 → 1`) na visita por regra do produto (`qualidade.ts:174`), ficando em `movimento-1.5` ao mover (parado sempre cheio). Além disso, resta rodar `roteiro-celular.md` em hardware real para confirmar conforto visual dos `400 ms` iniciais e ganho real de FPS.

---

## 3. Veredito dos gates e bytes (porta `4425`)

- **`node tools/gauntlet/qualidade-rodada.mjs 4`** (executado 1× com `WR_OUT_DIR` em scratch): **25/25 PASS** em **730,4 s**
  - `checkBuildConsole`: PASS (`npm run check` e `npm run build` limpos; `0` erros JS/console; `0` avisos WebGL novos; `6` `X4000` pré-existentes da Q24).
  - `r4RecuperacaoEntreMovimentos`: PASS (`60 Hz` `[2,2,2,1,1,1,1,1]`, `50 fps` `[2,2,2,2,2]`, `42,8 fps` `[2,2,2,2,2]`, `90 Hz` `[1,1,1,0,0]`, `120 Hz` `[2,2,2,1,1,1,1,1]`, engasgo `40 ms`, pausa `1200 ms`, re-queda bloqueando nova tentativa).
  - `r4CaudaBorrada`: PASS (`15/15` <= `80 ms`: `390×844` `0 / 16,7 / 0 / 16,6 / 33,3 ms`; `412×915` `16,7 / 16,5 / 8,3 / 16,7 / 33,2 ms`; `844×390` `0 / 0 / 0 / 24,8 / 41,6 ms`; `0` engasgos).
  - `r4ExcecaoNoVoo`: PASS (`voo`, `arrasto`, `passagem` com `pageerror` capturado, `emMovimento: false`, `emViagem: false`, `width: 1170`, `4096 + momentos`).
  - Controles `462981d`, `ab459e9`, `754fee1`, `301997d`: **4/4 reprovaram** pelos motivos esperados; `sabotagensReais`: **4/4** reprovaram.
- **`integra-rodada.mjs --sem-build --sem-capturas`** (executado 1× na porta `4425`): **8/8 PASS** (`ok: true`, `consoleLimpo: true`, `distPose: 0`, `39/39` Esc/Voltar).
- **Bytes (gzip nível 9 vs `462981d`):**
  - **Home JS:** `271.217 B → 273.179 B` (**`+1.962 B`** gz / `+1.949 B` raw; teto `<= 2.048 B`, folga `86 B`, menor que R3 `+1.979 B`).
  - **Home 3D total:** `281.437 B → 283.397 B` (`+1.960 B`; base já acima do teto isolado).
  - **`modo-quarto.js`:** `48.120 B → 48.321 B` (`+201 B`; base Q24 `48.120 B > 43.630 B`).

---

## 4. Inspeção dirigida no navegador (Chrome D3D11, `waitUntil: 'load'`)

Scripts: `inspect-r4.mjs` e `inspect-r4-extra.mjs` (em scratch, RAM livre inicial `2,53 GB` e `3,20 GB`, limite 5 min, 1 navegador fechado no `finally`).

- **Pouso quadro a quadro (`390×844 dpr 3`):** `513` quadros da splash+descida travados em `780` (`movimento-2`), **`1` quadro (`8,4 ms`)** para `1170` (`4096 + momentos`), **`0` desenhos** em `1,6 s` após pouso, `trocasDegrau: 0`, `trocasDpr: 1`. Plaqueta nítida no recorte 3×.
- **Gestos em `390×844 dpr 3`, `412×915 dpr 2,625`, `844×390 dpr 3`:**
  - Arrasto lento com pausa segurada de `180 ms` no meio: manteve `w = 780` (`emMov: true`) durante toda a pausa, apenas `[780, 1170]`, **0 piscadas**.
  - Arrasto rápido + inércia, parada solta no meio, pinça (2 dedos), setas (botão e teclado), swipe e sequência de voos (`quarto → tracefarm → clipes → pde → setac2 → quarto`):
    - Tempo borrado após último quadro `>= 0,5 px`: **mediana `16,7 ms`**, **pior caso `41,7 ms`** (`412×915`, `vooSetac2`) na bateria principal e **`58,2 ms`** em `vooVolta` (`390×844` em `inspect-r4-extra.mjs`), **0 piscadas** e **0 engasgos pós-cheio**.
- **Queda/subida forçadas, rotação, aba oculta, contexto perdido/restaurado (`390×844 dpr 3`):**
  - Matriz da câmera (`maxDiffArr`): **`0`** em `mov-2` (`780`), `mov-1.5` (`585`), `sombra-leve` (`585`, `2048` sem momentos), `pós-queda parado` (`1170`), `pós-subida parado` (`1170`), `rotação` (`390×844 → 844×390 → 390×844`) e `contextrestored`.
  - Comparação de imagem (`pixelmatch`): **`0` px (`0,0000%`)** em `antes vs pós-queda parado`, `antes vs pós-subida parado`, `rotação` e `contextrestored` (recortes 3× da TraceFarm comprovam restauração exata de nitidez e sombra macia).
  - Exceção síncrona no frame 0 em `nivel = 2`: `WR_R4_BOOM_SYNCH_LVL2` propagado sem engolir, `emMov: false`, `emViagem: false`, `w: 1170`, `4096 + momentos`.
  - Aba oculta no meio do voo em `nivel = 1`: pousa em `pde` com `w: 1170`, `emMov: false`, `4096 + momentos`.
- **Desktop e notebook com toque (`1440×900`, `1280×800 hasTouch: true`, `400×700 maxTouchPoints: 10`):** `ativo: false`, `trocasDegrau: 0`, `trocasDpr: 0`, `4096 + momentos`, **`0,0000%` (`0` px)** de diferença após navegação e estresse de tempo.

---

## 5. O que só o celular real prova (`roteiro-celular.md`)

O [roteiro-celular.md](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-qualidade/docs/gauntlet/qualidade/roteiro-celular.md) **serve muito bem para o dono**: está em português simples, leva cerca de 5 minutos (`1 + 1 + 2 + 1 min`) e pede respostas diretas (capturas, "Copiar resultado" e Sim/Não). Só o aparelho real (**Redmi Note 9S** e **iPhone 13**) confirma:
1. Ganho real de FPS na **Adreno 618** (`?medir` e `?medir&sombra=leve` vs `32,2 fps` anteriores no Redmi e `56 fps` no iPhone 13).
2. Percepção humana na transição para `dpr` cheio nos `< 0,5 px` finais e conforto dos `~400 ms` iniciais antes da 1ª queda no Redmi.
3. Ausência de oscilação visível ou desalinhamento de `1 px` em `60 Hz` reais, troca de app do sistema e rotação retrato ↔ paisagem.
