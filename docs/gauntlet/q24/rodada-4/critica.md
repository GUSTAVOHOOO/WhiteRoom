# Crítica Independente Q24 — Rodada 4 (WhiteRoom)

- **Alvo avaliado:** branch `GUSTAVOHOOO/galeria-q24-passagem`, ponta `99258fb` (código `d627d1e`), rodada 4 sobre `187981d` (R3, 8,1), comparada contra `187981d`, `0981091` (referência do dono) e `49927cd` (Q23 baseline).
- **Veredito:** **PASS — Nota 9,0 / 10** *(PASS exige nota >= 8,5 e nenhum defeito citado pelo dono visível a olho nu)*.
- **Síntese:** A Rodada 4 eliminou de forma limpa o bloqueante da R3 (**contorno roído** na curva do `R`, olho do `R` e diagonais em `tQ = 0,60..0,85 s`), confirmado quadro a quadro em **4× e 8×** nos 5 viewports e em velocidade real, fechou o micro-entalhe de 1 px na quina do bisel do `W` sem rebarba, implementou fail-loud de build/runtime no `LineMaterial`, suavizou `camFD` e `/?futuras` em rede lenta, e derrubou o travamento a frio da primeira tela de **`7,38 s` (`187981d`) / `2,35 s` (`0981091`) para `1,28 s`** (`FCP 584 ms`, `0` compilações pós-troca). As ressalvas remanescentes não reintroduzem nenhum defeito visual citado pelo dono: (a) regressão agravada em celular `390×844 dpr 3` sob `CPU 4×` logo pós-troca no Q2 (`66,6–149,8 ms`), (b) outliers > 200 ms durante a barra de carga a frio em 2/5 perfis (mascarados pela mediana no gate) e (c) margem de peso de apenas `+136 B` (`43.494 / 43.630 B gz9`).

---

## Principais falhas / fraquezas remanescentes (mais grave primeiro)

1. **Fraqueza 1 [Performance em celular lento · Regressão agravada pela R4] — 1–2 quadros de `66,6–149,8 ms` no celular `390×844 dpr 3` sob `CPU 4×` logo após a troca (`Q2 semEngasgo4x`):**
   - **Diagnóstico (Q2 9/11):** `descidaIgualQ1` é **histórico/esperado** desde Q3+Q24 (compara sala com 4 Vitrines e chão/luz Q24 contra `main`/Q1 vazia; já era exceção na R3). Já o quadro de `116 ms` no celular `CPU 4×` **não é bug do gate** — é uma **regressão agravada pelo commit `d627d1e` sobre margem já apertada**.
   - **Evidência (3 rodadas intercaladas com a sonda exata do Q2 em `medicao-cpu4x.json`):**
     - `HEAD 99258fb`: celular `390×844 dpr 3` **`66,6 / 99,8 / 149,8 ms`** (med **`99,8 ms`**, **3/3 > 50 ms**, sempre em `relS = 2,68..2,83 s`); desktop `1440×900` `41,6 / 49,9 / 182,9 ms` (med `49,9 ms`).
     - `187981d (R3)`: celular **`41,6 / 58,3 / 66,5 ms`** (med **`58,3 ms`**, ~1,7× melhor que HEAD); desktop `25,0 / 41,6 / 158,1 ms`.
     - `0981091 (Dono)`: celular **`41,7 / 74,6 / 224,6 ms`** (med **`74,6 ms`**, 2/3 > 50 ms); desktop `33,3 / 33,3 / 58,2 ms`.
   - **Causa raiz:** Ao remover o pré-aquecimento offscreen de cor (`RT 4×4` linear do `fb3c1a9` recompilava shaders), `d627d1e` só aquece `compileAsync` + `initTexture` + pirâmide de momentos; o primeiro desenho real das Vitrines + `Line2` no framebuffer MSAA `dpr 3` paga o upload inicial de VBO/InputLayout/PSO pós-troca. Sem throttling (a frio) o pior quadro da entrada fica em `21,9–47,5 ms`, e no `q24-rodada.mjs` (desktop `1440×900`) em `15,3 ms`.

2. **Fraqueza 2 [Outliers a frio + pequenas brechas na sonda R4 (`q24-r4-sondas.mjs`)]:**
   - Em **2/5 perfis limpos** na nossa medição fria (`medicao-frio.json`, 4,7 GB livres), o `HEAD` ainda teve 1 quadro > 200 ms antes da troca (`211,4 ms` e `543,8 ms`, mediana `122,9 ms`); e na nossa execução do `q24-rodada.mjs 99`, `2/5` perfis bateram `359,6` e `563,8 ms` antes de `animando` (mediana `197,5 ms`) e `1/5` bateu `81,5 ms` na entrada (mediana `36,6 ms`). O gate aprova porque verifica apenas a **mediana** (`<= 200 ms` / `<= 50 ms`), não o pior perfil.
   - **Janela cega de 1 quadro na sonda (`q24-r4-sondas.mjs:1004,1006`):** `rafsAteTroca` usa `r.t < st.tTrocaMs` e `rafsEntrada` usa `r.t >= st.tTrocaMs + 16`, omitindo o quadro exato da troca (`r.t === st.tTrocaMs`). Medimos esse quadro à parte: **`8,5..13,5 ms`** em 5/5 perfis (sem engasgo na troca real, mas a sonda deveria fechar a lacuna).
   - `detectarPicoteCurvaRImagem` (tempo real) exige cadeia `>= 3` furos em 40 px (pega o picote real de stencil da R3, mas não acusaria 1–2 furos isolados); `maxCompsFuroIntrinseco` (`186` em 1440×900, ruído subpixel de linha fina) é só informativo.

3. **Fraqueza 3 [Margem enxuta de peso e de `futurasRedeLenta`]:**
   - `modo-quarto.BwOFO-Pr.js` (`21.252 B`) + `vitrines.BrzlhztA.js` (`22.242 B`) = **`43.494 B gz9`** contra teto `43.630 B`: folga de apenas **`+136 B`** (`+577 B` sobre os `42.917 B` da R3). Em `futurasRedeLenta`, a nossa rodada do gate registrou `0,3447%` contra teto de `0,35%` (`frac 0,592 <= 0,65`), margem bem apertada.

---

## Avaliação dos 6 focos da Rodada 4 (1 linha por item)

- **(1) Contorno do R liso em `tQ = 0,60..0,85 s` e encontro W\|R (4× e 8×, desktop e celular):** **PASS** — Curva externa, olho do `R`, diagonais e demais linhas da sala 100% contínuas e lisas em 4× e 8× nos 5 viewports e em tempo real; rampa AA (`0,52..0,63 s`) sem escadinha, furo, borda dupla ou degrau (`maxDegrau 0,28 px <= 0,30 px`).
- **(2) Primeira tela a frio (5 perfis limpos alternados, máquina calma):** **PASS (c/ ressalva outliers)** — `HEAD` FCP med **`584 ms`** (`0,286×` vs `0981091` `2.040 ms`), splash início **`1.283 ms`** (`0,547×` vs `0981091` `2.346 ms`, `5,75×` mais rápido que `187981d` `7.379 ms`), `trocaFrame 8,5..13,5 ms`, `0` compilações pós-troca; 2/5 perfis tiveram 1 quadro > 200 ms durante a barra (`211,4 / 543,8 ms`; med `122,9 ms`).
- **(3) Bisel do W, fail-loud e robustez:** **PASS** — Micro-entalhe de 1 px na quina `(0.2815, 0.5, 0.5)` fechado em 8×/12× CSS sem pontinha; fail-loud em build (`astro.config.mjs`) e runtime (`linhas.ts`) verificado; `camFD` em fade suave sem furo de stencil (`0,90..0,967 s`); `/?futuras` rede lenta sem pop (`7` obras, `0` erros); `saltoMascaraR` cobre `0,80..1,00 s` (`0,3799%`); `estavelNoLimite` obrigatório no `passou`.
- **(4) Q2 9/11 (`descidaIgualQ1` + 116 ms celular CPU 4×):** **Diagnóstico fechado** — `descidaIgualQ1` é histórico (4 Vitrines vs Q1 vazia); o quadro > 50 ms no celular `CPU 4×` pós-troca (`66,6 / 99,8 / 149,8 ms`) é regressão real agravada pelo `d627d1e` sobre margem apertada da R3 (`41,6 / 58,3 / 66,5 ms`) e `0981091` (`41,7 / 74,6 / 224,6 ms`), não defeito do gate.
- **(5) Folga de peso `+136 B`:** **PASS (alerta fase 3)** — `43.494 B gz9 <= 43.630 B` (`21.252 + 22.242 B`; `futuras` `1.077 B` lazy; `pecas` `168.455 B`); margem justa para próximas entregas.
- **(6) Auditoria do diff do gate e sabotagens:** **PASS (c/ ressalvas da Fraqueza 2)** — Nenhum dos 44 limiares originais da R3 foi afrouxado; `contarTransicoesSombraFD` manteve `1,8 sRGB/px` e endureceu com a 13ª varredura `FE_Piso_Porta` + guarda estrita ao ocre do R. Sabotagens: 3/3 do Q24 + sabotagem declarada do construtor (`LineMaterial.js`, build falhou) + nossa sabotagem independente (desligar `subidaTardia` em `vitrines/index.ts`: reprovou com `0,582% > 0,35%` e `frac 1,000 > 0,65`).

---

## Regressões obrigatórias (1 linha por item)

- **Encontro W\|R:** **PASS** — Limpo e coeso em 4×/8× desktop e 6×/12× CSS celular (`encontro-wr-bisel-4x-8x-desktop-1440x900.png`, `encontro-wr-bisel-celular-390x844.png`), sem colisão nem micro-entalhe.
- **A (`780,300 180x110`), B (`500,220 200x120` 3ºq), C (`800,325 70x40`), D (`1033,386` / `820,360`):** **PASS** — `verticesECurvaMeioPx = 0/0/0`, `novasLinhasTopo = 0`, `seloCinza = 0`, e curva do `R` em `0,60..0,85 s` agora lisa (antes reprovava em D).
- **E (`420,640` e `720,740` em `4,025..4,180 s`):** **PASS** — Piso ao sol uniforme (`maxDegrauPisoSrgb = 0`, `maxVarPisoSol = 0`).
- **HLR e construção:** **PASS** — `contornoApos16msPx = 0`, construção ativa em `51 ms` (`2525 px`) e zera em `120 ms`.
- **Vértice em V (`390×666`), sombra da porta, SETAC², vidro/peças através do piso, Passaporte/Vitrines, pose final:** **PASS** — `gapV = 0`, `portaDiffPx = 0`, `SETAC²` igual à `0981091`, `maxVidroPecasAtravesPisoPx = 0`, `subidaVitrinesApoio = 0/0/0`, `poseFinalVsBaseline = 0 px (0,0000%)`.
- **Arquivos protegidos (`global.css`, `Header.astro`, `logo-header.ts`, `controlador.ts`, `quarto/navegacao/`, `rotas/`):** **PASS** — 0 alterações no diff `187981d..99258fb`.

---

## Medição fria independente (5 perfis limpos alternados, 4,7 GB RAM livre)

| Versão | FCP med (valores ms) | Splash início med (valores ms) | `maxRafAteTroca` incl. troca (ms) | `trocaFrame` (ms) | `maxRafPosTroca` todos (ms) | Shaders (pós) |
|---|---|---|---|---|---|---|
| **`187981d` (R3)** | `452` (`196, 376, 452, 736, 5820`) | `7.379` (`5584..8688`) | med `6.678` (`80..7399`) | `8,2..10,7` | med `25,8` (`14,2..60,3`) | `42` (`0`) |
| **`0981091` (Dono)** | `2.040` (`424, 456, 2040, 2356, 2420`) | `2.346` (`1974..3278`) | med `18,5` (`16,5..1938`) | `8,2..12,6` | med `25,3` (`16,3..31,0`) | `38` (`0`) |
| **`99258fb` (HEAD R4)** | **`584`** (`432, 520, 584, 604, 656`) | **`1.283`** (`1171..1405`) | med **`122,9`** (`108,2; 114,0; 122,9; 211,4; 543,8`) | **`8,5..13,5`** | med **`24,3`** (`21,9..47,5`) | **`28` (`0`)** |

---

## Veredito dos Gates (executados 1× cada) & Bytes

- **`node tools/gauntlet/q24-rodada.mjs 99` (porta 4421):** **`PASS`** (`passouGeral: true`, `baseline/0981/6041` reprovaram, `sabotagens: 3/3`, `custoRelativoBaseline: 0,819` IC `[0,630; 1,008]`, `estavelNoLimite: true`, `piorQuadroCpu4xMs: 15,3 ms`, `compilacoesNaDescida: 0`, `poseFinal: 0 px`, `r4Sondas.passou: true`: contorno `99,61% / 0 furos / degrau 0,28 px / RT 0`, frio `FCP 660 ms (0,293×) / splash 1.438 ms (0,659×) / medAte 197,5 ms (pior 563,8 ms) / medEnt 36,6 ms (pior 81,5 ms)`, futuras `0,3447% / frac 0,592`, failLoud `true/true/true`, artefatos `2,76 MB`).
- **`node tools/gauntlet/q3-rodada.mjs 99`:** **`PASS`** (`12/12` critérios, `check: PASS`, `build: PASS`, `0sh/0lk/0prog`, `4` Vitrines `41dc/9454tris/0,40ms`, `mem20x 42→42 / 7→7 / 13→13`, `5/5` sabotagens, `5,86 MB`).
- **Bytes (`dist/_astro`, gzip 9):** `modo-quarto.BwOFO-Pr.js` `21.252 B` (`62.605 B raw`) + `vitrines.BrzlhztA.js` `22.242 B` (`66.054 B raw`) = **`43.494 B gz9`** (teto `43.630 B`, folga **`+136 B`**); `futuras.B-U6gxJ_.js` `1.077 B gz9`; `pecas.AnPOoKCv.js` `168.455 B gz9`.

---

## Folhas deixadas para o dono (`C:/Users/Windows 11/Documents/WhiteRoom/ideias/q24/critica-r4/`)

- [curva-r-4x-8x-desktop-1440x900.png](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/q24/critica-r4/curva-r-4x-8x-desktop-1440x900.png) — Curva externa e olho do R (`0981091` vs `187981d` vs `99258fb`, `tQ = 0,60..0,85 s`, auto-centrada em **4× e 8×**).
- [curva-r-celular-390x844-6xcss.png](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/q24/critica-r4/curva-r-celular-390x844-6xcss.png) — Curva e olho do R no celular `390×844 dpr 3` (`0981091` vs `187981d` vs `99258fb`, `tQ = 0,60..0,75 s`, **6× CSS**).
- [encontro-wr-bisel-4x-8x-desktop-1440x900.png](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/q24/critica-r4/encontro-wr-bisel-4x-8x-desktop-1440x900.png) — Encontro W\|R e quina do bisel do W no desktop (`q0..+11q`, **4× e 8×**).
- [encontro-wr-bisel-celular-390x844.png](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/q24/critica-r4/encontro-wr-bisel-celular-390x844.png) — Encontro W\|R e bisel do W no celular `390×844 dpr 3` (`q0, +3q, +7q`, **6× e 12× CSS**).
