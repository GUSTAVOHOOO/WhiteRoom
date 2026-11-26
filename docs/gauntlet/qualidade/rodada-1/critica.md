# Crítica Rodada 1 — Qualidade automática no celular

- **Alvo:** `GUSTAVOHOOO/galeria-qualidade` (`ab459e9`), base `ece59ee`
- **Veredito:** **FAIL — 7,2 / 10** (PASS exige `>= 8,5` e nenhuma troca perceptível ao visitante)
- **Estado do repositório:** somente leitura confirmado (`git status --short` limpo; porta `4425` livre).

---

## 1. Até 3 falhas (mais grave primeiro)

### 1. Salto de 1 px e divergência de viewport (`1081×2401` vs `1082×2402`) em DPR fracionário do Redmi (`412×915 dpr 2,625`)
- **Evidência:** Em `412×915 dpr 2,625`, um roundtrip puro `cheio (2,625) → mov (2) → cheio (2,625)` (sem acionar `sombra-leve`) alterou **`0,9621%`** (`25.005` px no `pixelmatch`; `65.067` px com `Δ > 5`, `maxD = 86`) — enquanto `390×844 dpr 3` e `844×390 dpr 3` deram **`0,0000%`**. Diagnóstico em `fase2b-out/resumo2b.json`:
  - Antes da troca (`diagAntes`): `canvas = 1081×2401`, `gl.VIEWPORT = [0, 0, 1081, 2401]`.
  - Após `sinalizarMovimento(true) → false` (`diagDepois`): `canvas = 1081×2401` (`Math.floor`), porém `renderer.setSize(412, 915, false)` em `src/scripts/palco/palco.ts:164-165` chama `Three.js` `setViewport` com `.round()`, deixando **`gl.VIEWPORT = [0, 0, 1082, 2402]`**.
  - O recorte 4× `debug-redmi-rt-diff.png` mostra toda a cena 3D deslocada em ~`0,5–1 px` (`y=500 → y=499`), e `crop4x-redmi-412x915-dpr2625-plaqueta.png` / `resumo.json` mostram `bestShiftCenter: "0,-1"` (`shiftScore00: 33.00 → 17.57`) entre `mov-2` (`824×1830`) e `mov-1.5` (`618×1372`). `qualidade-rodada.mjs` só testou `390×844 dpr 3` (múltiplo inteiro) e não pegou este defeito.
- **O que mudar:** Em `src/scripts/palco/palco.ts:147-167` (`aplicarTamanhoRenderer`), sincronizar o viewport/scissor do renderer exatamente para o tamanho físico `Math.floor(w * dpr) × Math.floor(h * dpr)` (ou ajustar `setViewport` após `setSize`) para que `gl.VIEWPORT` coincida `1:1` com `[0, 0, canvas.width, canvas.height]` em DPR fracionário (`2,625` / `2,75`).

### 2. Queda irreversível na sessão degrada a sombra do modo PARADO (`cheio`) para `2048` serrilhado sem momentos
- **Evidência:** Em `src/scripts/palco/qualidade.ts:89, 95, 194-238`, `nivelMovimento` só sobe (`0 → 1 → 2`) sem retorno na sessão, e `ultimaTrocaDegrauMs = -Infinity` permite que apenas `3` quadros seguidos `> 20 ms` (~`61 ms`) condenem todo o movimento restante ao `dpr 1,5`. Mais grave: quando o último degrau (`sombra-leve`, `2048` + `desativarMomentos: true`) dispara em movimento, `src/scripts/quarto/quarto.ts:475-480` e `src/scripts/quarto/luz.ts:321-325` destroem `mapaMomentos` permanentemente. Ao **parar** (`degrau: 'cheio'`, `dpr 3`, onde 1 quadro custa `0` fps), a sombra continua em `2048` sem momentos (`resumo.json`: `tamanhoMapa: 2048, momentosAtivos: false` em `infoParadoDepois` nos 3 perfis). Nos recortes 4× `sombra-setac2-390.png` e `crop4x-paisagem-844x390-dpr3-plaqueta.png` (painel 1 vs painel 4), a penumbra suave `4-MSM` do pedestal branco vira **degraus serrilhados visíveis** para o resto da visita.
- **O que mudar:** Evitar condenar o modo parado pela `sombra-leve` transitória (ou recuperar `4096` + momentos ao assentar parado / após janela sustentada rápida `>= 3–5 s < 14 ms` ou ao trocar de rota), e inicializar `ultimaTrocaDegrauMs` no início do movimento (ou exigir janela curta mínima antes da 1ª queda `2 → 1,5`) para que um engasgo único de `~65 ms` do SO não trave toda a visita em `dpr 1,5`.

### 3. Corridas de ciclo de vida (`webglcontextlost`, `pausar`, toque em notebook `<= 500 px`) e lacuna no contrato Q4
- **Evidência:**
  1. `onContextRestored` (`src/scripts/palco/palco.ts:548-563`) reutiliza `dprAtual` antigo em vez de chamar `redimensionarAgora()`. Testado em `resumo.json` (`ctxPerdidoNoAssento`): perder o contexto durante os `50 ms` de `timerAssentarParado` deixa o Quarto parado preso em `1266 px` (`dpr 1,5`) enquanto `obterQualidade()` diz `degrau: "cheio", dprAlvo: 3`.
  2. `pausar()` (`src/scripts/palco/palco.ts:377-387`) zera a janela mas não chama `qualidade.definirMovimento(false)`: se uma navegação para Exposição interromper um movimento ativo, `retomar()` volta com `emMovimento: true` e `dpr 1,5` (`resumo.json`: `wAposRetomarSemParar: 1266`).
  3. `ehDispositivoCelular` (`src/scripts/palco/qualidade.ts:68-71`) usa `ponteiroGrosso || temToque`, colocando notebooks com touchscreen (`maxTouchPoints > 0`) em modo celular ao estreitar a janela `<= 500 px`.
  4. `registrarQuadro` (`src/scripts/palco/qualidade.ts:168-180`) mede intervalo entre chamadas (`dtMs <= 500 ms`): se a Q4 mantiver `sinalizarMovimento(true)` sem rAF contínuo durante pausas de dedo (`60–499 ms`), esses intervalos serão contados como quadros lentos `> 20 ms`.
- **O que mudar:** Chamar `if (!dimensoesFixas) redimensionarAgora()` em `onContextRestored` (como `retomar()` faz em `palco.ts:399`); limpar `qualidade.definirMovimento(false)` em `pausar()`; exigir `(pointer: coarse)` (ou `any-pointer: coarse` sem `pointer: fine`) em `ehDispositivoCelular`; e garantir na Q4 loop contínuo de rAF enquanto `sinalizarMovimento(true)` estiver ativo (ou medir duração real de quadro no `palco`).

---

## 2. Fase 1 — Análise do código (`ece59ee..ab459e9`)

### Checklist do briefing (`docs/gauntlet/qualidade/briefing.md`)
| Requisito | Status | Arquivo:linha | Observação |
|---|---|---|---|
| Escopo celular `min <= 500`, desktop intacto | Parcial | `src/scripts/palco/qualidade.ts:52,65-72`, `palco.ts:138,195,252-261` | Desktop `1440×900`, `1920×1080`, `400×700` mouse-only `0%` diff; porém `|| maxTouchPoints > 0` pega notebook touch `<= 500 px` |
| Entrada `0..4,34 s` sem troca no meio (`dpr 2`) | Atendida | `src/scripts/quarto/modo-quarto.ts:188,195,207,486`, `quarto.ts:557-559,695-697` | Trava em `dpr 2` (`780×1688`) por `travarDegrau: true` até `4,34 s` |
| Degraus `2 → 1,5 (>20 ms)` com histerese `>= 500 ms` | Atendida | `src/scripts/palco/qualidade.ts:54-62,191-210` | Mediana 5 ou 3 seguidos `> 20 ms`; `ultimaTrocaDegrauMs = -Infinity` permite 1ª queda sem `500 ms` prévios |
| Último degrau `sombra-leve` (`> 28 ms` por `>= 500 ms`) | Parcial | `qualidade.ts:211-238`, `quarto.ts:475-480`, `luz.ts:304-333` | Ativa `2048` sem momentos e 0 erro WebGL, mas permanece `2048` ao parar |
| Parado: `1` quadro em `dpr` cheio e `0` desenhos/s | Atendida | `palco.ts:97,224-236,278-306` | Debounce `50 ms` + troca atômica no rAF + `0` rAFs seguintes |
| Invariantes (`splash`, `t=0`, `fixarDimensoes`, `?medir`) | Atendida | `palco.ts:132,195`, `medidor.ts:15-16,92-101,289-290,352-355`, `quarto.ts:560,698` | `?medir&sombra=leve`, `fixarDimensoes` e `t=0` preservados; nenhum arquivo proibido tocado |

### Perguntas específicas da Fase 1
- **Entrada travada em `dpr 2` (num aparelho `dpr 3`):**
  - **Muda a aparência de hoje (`ece59ee`)?** Sim na descida (`2,60..4,34 s`): em `ece59ee` (`quarto.ts:554,692`), a descida mudava para `POLITICA_DPR_PADRAO` (`dpr 3`, `1170 px`); em `ab459e9`, mantém `dpr 2` (`780 px`) durante toda a entrada e sobe a `dpr 3` ~`72 ms` após `4,34 s` (`~310 ms` após a câmera/Passaporte pousarem em `4,10–4,22 s`). A splash (`0..2,60 s`) já era `dpr 2` (`POLITICA_DPR_SPLASH`).
  - **É o que o dono autorizou?** Sim ("em movimento, dpr até 2" e `briefing.md:15,26`, além da restrição de não trocar resolução no meio dos `4,3 s`).
  - **O salto `2 → 3` no fim da entrada se vê?** Na captura `390-entrada-fim-dpr2.png` vs `390-entrada-pos-dpr3.png`, não há clarão (`Δlum = 0,052`) nem salto de posição (`0,0`), mas no recorte 4× `plaqueta-texto-390-entrada.png` o texto `TraceFarm` ganha nitidez visível (`0,8499%` px, `maxLumDiff = 93,79`) ~`310 ms` depois de a cena 3D já estar parada — olho atento pode notar um leve "estalido" de nitidez na plaqueta.
- **Critério `<= 500 px` com toque:** Tablet (`>= 768 px`) fica fora; celular deitado `844×390` (`min = 390 <= 500`) permanece ativo (`1688×780 → 1266×585 → 2532×1170`); notebook touch estreito `<= 500 px` entra indevidamente; rotação `390×844 ↔ 844×390` funciona parada (`0,0000%` diff na volta) e em movimento (`1688 → 2532`), mas dobrável que cruze `500 px` não restaura `4096 + momentos`.
- **Contrato Q4 (`sinalizarMovimento` / `obterQualidade`):** Pequeno e claro (`InstanciaQuarto` em `quarto.ts:91-92`), com desenho síncrono ao iniciar movimento para evitar clarão, mas vulnerável a lacunas de `60–499 ms` entre eventos caso a Q4 não dirija rAF contínuo.
- **Gate (`qualidade-rodada.mjs`):** Exercita a máquina real via `desenharComTempo(t)` (não é mock), somado a testes reais de entrada, Exposição, 20 ciclos, controle `ece59ee` e 4 sabotagens reais. Lacunas do gate: `relatorio.json` versionado trazia `"commitHead": "ece59ee"` (rodado antes do commit); não testou `412×915 dpr 2,625`, `844×390`, limite exato `20,0 ms`, nem ramo da mediana de 5 sem 3 seguidos; todas as 4 sabotagens mutam apenas `qualidade.ts`.
- **Bytes (`+1.775 B` gz):** Cabe com folga de `273 B` no limite do briefing (`<= 2.048 B` gz: `259.937 → 261.712 B` gz).
- **`q5 8/10` e `q3 9/12` vs `ece59ee`:** Sim, todas as 5 falhas já existiam na `ece59ee` ou decorrem de contenção:
  - Q5 `checkBuildBytes`: `ece59ee` (merge `722eef9` de Q5 + Q23 + Q24) já excede o baseline pré-Q23/Q24 de `q5-rodada.mjs:34-35` (`257.333 + 8.192 B`).
  - Q5 `20x mobile`: pico isolado de `116,5 ms` em `volta-17` com `mediana = 8,3 ms` e `p95 = 8,4 ms` (escalonamento na máquina compartilhada).
  - Q3 `checkBuildConsole`: 6 avisos `warning X4000` pré-existentes em `src/scripts/quarto/materiais.ts:187-199` (introduzidos na Q24 `c16a86f`, registrados em `home-junta/notas.md`).
  - Q3 `telemetriaSobDemanda`: `modoQuarto.gz` já era `46.580 B > 43.630 B` na `home-junta` após a Q24 (`47.037 B` agora).
  - Q3 `custoChamadasEMs`: já falhava na base da Q5 (`q5/rodada-2/notas.md:20`: `42 dc, 0,66 ms / 175%`) por ruído sub-ms em GPU compartilhada.

---

## 3. Veredito do gate e inspeção Fase 2

- **Gate `node tools/gauntlet/qualidade-rodada.mjs 1` (1× no `ab459e9`, porta `4425`):** **11/11 PASS** em `399,8 s` (`commitHead: "ab459e9"`, `+1.775 B gz`, desktop `0,0000%` diff, controle `ece59ee` FAIL, 4/4 sabotagens FAIL).
- **Inspeção dirigida (`critica-fase2.mjs` e `critica-fase2b.mjs`, Chrome D3D11, `waitUntil: 'load'`, RAM inicial `3,6 GB` / `2,1 GB`):**
  - `390×844 dpr 3`: entrada `[780, 1170]`, `0` clarões (`Δlum = 0,052`), `drawsParado = 0`, Exposição `pausado = true` / `0` draws, volta da Exposição completa (`wr:navegacao-fim`) = **`0,0000%`** diff, roundtrip puro `3→2→3` = **`0,0000%`**.
  - `412×915 dpr 2,625` (Redmi): `1081×2401` (`cheio`), `824×1830` (`mov-2`), `618×1372` (`mov-1.5`), porém **`gl.VIEWPORT` muda para `[0, 0, 1082, 2402]`** (`diffRtPuroPct = 0,9621%`, `bestShiftCenter = "0,-1"` em `mov-2→1.5`).
  - `844×390 dpr 3`: `2532×1170` (`cheio`), `1688×780` (`mov-2`), `1266×585` (`mov-1.5`), roundtrip puro `0,0000%`; rotação `390×844 ↔ 844×390` `0,0000%` diff parada e funcionando em movimento (`1688 → 2532`); `sombra-leve` visivelmente serrilhada no pedestal quando para.
  - `1440×900` sem toque: `1440×900`, `ativo: false`, `0` trocas.
  - Limites extras: `20,0 ms` exato manteve `movimento-2`; mediana `[25, 25, 15, 25, 25]` sem 3 seguidos caiu para `movimento-1.5`.

---

## 4. O que só o celular real prova

1. **FPS/p95 real na Adreno 618 (Redmi Note 9S) e A15 (iPhone 13) com as 4 Vitrines:** validar se a descida em `dpr 2` tira o Redmi da margem de `32,2 fps` (`83,5 ms`) e eleva a fluidez sem acionar quedas falsas, após integrar Q4.
2. **Percepção humana em tela OLED pequena (`60/120 Hz`):** se a transição `dpr 2 → 3` ao fim da entrada (`~70 ms` pós-`4,34 s`) ou `2 ↔ 1,5` durante arraste de câmera (Q4) e relógio solar (Q7) causa pop perceptível no texto da plaqueta ou nas linhas em movimento real com dedo.
3. **Efeito térmico / throttling prolongado e eventos reais de SO:** comportamento real sob `visibilitychange` (`hidden`), bloqueio de tela, gesto de voltar no iOS Safari/Chrome e custo de bateria/memória WebGL durante visitas longas com alternância frequente movimento↔parado.
