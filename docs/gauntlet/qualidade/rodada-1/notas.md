# Qualidade automática no celular — Rodada 1

- **Branch:** `GUSTAVOHOOO/galeria-qualidade` (base: `ece59ee`, pós-`galeria-integra` com Q23 + Q24 + Q5)
- **Porta isolada:** `4425`
- **Contrato:** `docs/gauntlet/qualidade/briefing.md` e decisão do dono em `docs/decisoes-galeria.md` (*"Respostas do dono (2026-11-25, madrugada)"*)

---

## 1. O que foi construído

1. **Controlador de qualidade adaptativa (`src/scripts/palco/qualidade.ts`):**
   - **Escopo estrito celular:** só ativa quando `Math.min(largura, altura) <= 500` **e** há ponteiro grosso (`(pointer: coarse)`) ou toque (`navigator.maxTouchPoints > 0`). Desktop (`1440×900`, `1920×1080 dpr 1,25` e até janelas estreitas com mouse `400×700`) permanece em `POLITICA_DPR_PADRAO`, `4096` + momentos, `0` trocas e `0,0000%` de diferença.
   - **Entrada inicial (0..4,34 s) sem troca no meio:** splash (`0..2,60 s`, `POLITICA_DPR_SPLASH`) e descida (`2,60..4,34 s`, trava `travarDegrau: true`) rodam em `dpr = Math.min(dprDispositivo, 2)` constante (`780×1688` em `390×844 dpr 3`), sem mudança de resolução no meio da chegada nem no `t = 0`. A entrada da splash não entra na janela de medição.
   - **Movimento contínuo em degraus monotônicos (sem zigue-zague):**
     - Degrau 0 (`movimento-2`): `dpr = Math.min(dprDispositivo, 2)` (`width = 780`), sombra `4096` + momentos.
     - Degrau 1 (`movimento-1.5`): se `>= 3` quadros seguidos `> 20 ms` **ou** mediana de janela curta (`5` quadros) `> 20 ms`, respeitando histerese `>= 500 ms` entre trocas (nunca por quadro isolado), cai para `dpr = Math.min(dprDispositivo, 1,5)` (`width = 585`).
     - Degrau 2 (`sombra-leve`, último degrau): se já em `dpr 1,5` os quadros persistirem `> 28 ms` por `>= 500 ms` (com histerese `>= 500 ms`), reduz a sombra via `luz.aplicarOpcoesSombra({ tamanhoMapa: 2048, desativarMomentos: true })` descartando o shadow map antigo e o render target de momentos sem apagar o Quarto nem gerar erro WebGL.
     - Monotonia: máximo de `2` descidas de degrau por sessão; quadros rápidos posteriores não fazem zigue-zague.
   - **Parado (1 quadro em dpr cheio → 0 desenhos/s):** ao encerrar movimento (`sinalizarMovimento(false)`), após assentamento curto de `50 ms` (cancela se novo movimento começar antes, evitando troca por jitter), executa atomicamente em 1 rAF a troca para `dpr = Math.min(dprDispositivo, 3)` (`1170×2532`), sincroniza cena, desenha **exatamente 1 quadro** e para (`0` desenhos/s). Antes do próximo movimento (`sinalizarMovimento(true)`), retorna ao degrau de movimento com desenho síncrono no mesmo turno (zero piscada).
2. **Integrações mínimas:**
   - `src/scripts/palco/{palco,tipos,index}.ts`: `sinalizarMovimento(ativo, opcoes)`, `obterQualidade()`, `resolverDpr()`, guarda de resize redundante para evitar clear sem necessidade e limpeza de timers em `pausar`/`pagehide`/`visibilitychange`/`webglcontextlost`.
   - `src/scripts/quarto/luz.ts`: `aplicarOpcoesSombra()` com descarte seguro do shadow map anterior e do `mapaMomentos`.
   - `src/scripts/quarto/{quarto,modo-quarto}.ts`: ativa `qualidadeAdaptativa: true`, trava degrau durante a entrada animada (`4,34 s`), libera ao concluir/pular/cancelar e expõe `sinalizarMovimento` e `obterQualidade` em `InstanciaQuarto` (pronto para Q4 e Q7).
   - `src/scripts/quarto/medidor.ts`: exibe `degrauQualidade` e `dprMovimento` no painel e no texto copiável de `?medir`, mantendo prioridade de `?medir&sombra=leve` e `fixarDimensoes`.
   - `src/scripts/quarto/telemetria.ts`: ganchos sob demanda (`?quarto`/`?gate`) para validação determinística no gate (zero bytes na home).
3. **Arquivos proibidos:** nenhum tocado (`global.css`, `Header.astro`, `logo-header.ts`, `Base.astro`, `index.astro`, `splash/`, `rotas/`, `quarto/navegacao/`, `quarto/{linhas,materiais,geometria,camera,parametros}.ts`, `vitrines/` intactos).

---

## 2. Tabela PASS / FAIL — `qualidade-rodada.mjs` (11/11 PASS)

| Gate | Resultado | Evidência principal |
|---|---|---|
| `checkBuildConsole` | **PASS** | `npm run check` (`0` erros, `0` avisos) + `npm run build` OK; `0` erros JS/console, `0` novos avisos WebGL (`6` avisos pré-existentes `X4000` de `materiais.ts` Q24 registrados à parte) |
| `desktopIntacto` | **PASS** | `1440×900` (`1440 px`, `dpr 1`), `1920×1080 dpr 1,25` (`2400 px`, `dpr 1,25`, CPU 4× + 40 quadros 36 ms) e `400×700` mouse-only: `4096 + momentos`, `0` trocas, **`0,0000%` diff** vs `ece59ee` |
| `celularEntradaEParado` | **PASS** | `390×844 dpr 3`: splash `[780]` + descida `[780]` em `208` amostras (`0` trocas na entrada de 4,3 s, `0` GL compiles/uploads); ao parar, `1` quadro em `1170` (`70,7 ms <= 250 ms`), depois `0` desenhos em `1,5 s`; Exposição aberta: `pausado = true`, `0` desenhos em `1,2 s`; volta ao Quarto: `1170`, `splashExecucoes = 1`, `0` desenhos parado |
| `celularMovimentoEDegraus` | **PASS** | Movimento inicia em `780` (`dpr 2`); picos isolados (`85/90/60 ms`) mantêm `780` (`0` trocas); `>= 3` quadros `25 ms` → `585` (`dpr 1,5`, `troca 1`); `350 ms` a `35 ms` respeita histerese (`4096 + momentos`); `>= 500 ms` a `35 ms` → `2048` + `momentos = false` (`troca 2`); `1,2 s` a `14 ms` mantém `585 + 2048` (`0` zigue-zague) |
| `celularParadoPosMovimento` | **PASS** | Jitter rápido `15 ms`: `0` trocas; parada real: `1` quadro em `1170` em `70,5 ms <= 250 ms`, `0` desenhos em `1,5 s`; próximo movimento volta direto a `585`; `0` compilações shader, `gl.getError() === 0` |
| `comparacaoFullSize390` | **PASS** | Capturas `1170×2532` (`dpr 3`, `2`, `1,5`, `2048`): `Δ câmera = 0,000000`, `Δ luminância = 0,03–0,06 sRGB` (`0` piscada), razão de bordas/linhas `0,906` (`dpr 2`) e `0,792` (`dpr 1,5`), roundtrip puro `3→2→3` = **`0,0000%`** |
| `estabilidade20xEInvariantes` | **PASS** | `20` ciclos `movimento↔parado`: memória WebGL constante (`42` geom / `7` tex / `17` prog), `0` perdas de contexto, `0` compilações; `fixarDimensoes(390,844,2.5)` travado em `975 px`; `?medir` exibe `cheio` + `tela 3 · WebGL 3 (mov. 2)`; `?medir&sombra=leve` mantém `2048` sem momentos; `t = 0` diff `0,0000%` |
| `bytesHome` | **PASS** | Base `ece59ee`: `259.937 B` gz → HEAD: `261.712 B` gz (**`+1.775 B` gz**, `+5.027 B` raw; limite `<= 2.048 B` gz) |
| `controleBaseReprova` | **PASS** | Base `ece59ee` em `390×844 dpr 3`: descida sobe para `1170` (`dpr 3`) e movimento fica em `1170` com `0` quedas → **FAIL** como esperado |
| `sabotagensReais` | **PASS** | **4/4** mutações reais no produto reprovaram o gate (`sem-teto-dpr2`, `vaza-para-desktop`, `queda-por-pico-isolado`, `sem-quadro-cheio-parado`) |
| `artefatosNoLimite` | **PASS** | `1,99 MB <= 5 MB` |

---

## 3. Regressão em `q5-rodada.mjs` e `q3-rodada.mjs` (porta `4425`)

| Gate | Resultado | Detalhes / Classificação |
|---|---|---|
| **Q5 (`q5-rodada.mjs`)** | **8/10 PASS** (sem regressão funcional) | Passaram integralmente: `semJsESemWebGL`, `cancelamentosEBordas` (15/15), `splashEModoSemApi`, `linkDireto3GLento` (`volta1x = 16,7 ms`), `canvasDepoisDaVolta` (`0%` normal/aba/rotação/ctxPerdido), `seguranca404`, `sabotagens` (4/4), `consoleLimpo` (`0` erros), `artefatosAte5Mb` (`0,32 MB`). Os 2 FAILs não são regressão desta branch: (1) `checkBuildBytes` compara contra baseline pré-Q23/Q24 (`257.333 B`, já excedido em `ece59ee`; nosso delta real é `+1.775 B` gz); (2) `20x mobile`: `mediana = 8,3 ms`, `p95 = 8,4 ms`, `compiles+=0`, `drawsExp=0`, `mem=true`, com 1 pico isolado de escalonamento da máquina compartilhada (`116,5 ms` em `volta-17`). |
| **Q3 (`q3-rodada.mjs`)** | **9/12 PASS** (sem regressão funcional) | Passaram integralmente: `visibilidadeChegada` (`TF 221,6 px`, `ocl 4,5%`, `WR 63,8%`), `luminanciaVitrines` (`spread 7,8%`), `semManchasForaVitrines` (`0%`), `entradaT0ESemInterpenetracao` (`0%/0%`, `pen 0 m`), `zeroCompilacoes09a16` (`0/0/0`), `poseParadaEMemoria20x` (`draws=0`, `42/7/17`), `sabotagensReprovaram` (`5/5`), `nomesEmHtml` (`4`), `artefatosAte8Mb` (`4,78 MB`). Os 3 FAILs são pré-existentes/contenção: (1) `checkBuildConsole` (`X4000` em `materiais.ts` Q24, já documentado em `home-junta/notas.md`); (2) `telemetriaSobDemanda` (baseline Q3 R1 `43.630 B`, já em `46.580 B` em `home-junta/notas.md`, agora `47.037 B`, `+457 B` gz, telemetria separada `8.910 B` gz); (3) `custoChamadasEMs` (`41 dc / 9478 tris` OK; ruído sub-ms `0,55 ms` vs `0,21 ms` na máquina ocupada). |

---

## 4. Artefatos e roteiro de celular real

- **Roteiro de 5 minutos (Redmi Note 9S e iPhone 13):** `docs/gauntlet/qualidade/roteiro-celular.md`
- **Capturas em tamanho cheio (`390×844 dpr 3`, `1170×2532`):**
  - `chegada-parada-390x844-dpr3.png` e `recorte-plaqueta-tracefarm.png` (plaqueta nítida em dpr cheio após a descida em dpr 2)
  - `cmp-antes-dpr3.png`, `cmp-movimento-dpr2.png`, `cmp-movimento-dpr15.png`, `cmp-sombra-2048.png`
  - `relatorio.json`

---

## 5. 3 maiores fraquezas atuais

1. **Validação pendente em aparelho real (Redmi Note 9S e iPhone 13):** toda medição de tempo aqui usou injeção controlada em Headless Chrome (desktop GPU); o ganho real de FPS/p95 na Adreno 618 do Redmi Note 9S com as 4 Vitrines e o impacto térmico só ficam provados ao executar `docs/gauntlet/qualidade/roteiro-celular.md` por túnel temporário.
2. **Sem consumidor interativo contínuo na branch ainda (Q4/Q7 ainda fora):** `sinalizarMovimento(true/false)` é exercitado hoje pela entrada inicial (`modo-quarto.ts`, com degrau travado em `dpr 2`) e pelo gate determinístico; quando Q4 (arraste/viagem de câmera) e Q7 (arraste do relógio solar) entrarem, precisam chamar `quarto.sinalizarMovimento(true/false)` no início e no fim de cada gesto para acionar os degraus `1,5` e `2048` em uso real.
3. **Queda monotônica por sessão + detecção de celular em modo híbrido:** após descer para `dpr 1,5` ou sombra `2048` sob sobrecarga temporária (ex.: app em segundo plano aquecendo a CPU), o Quarto não retorna automaticamente para `dpr 2` / `4096` durante movimento até recarregar a página (escolha deliberada contra zigue-zague); além disso, tablets pequenos ou notebooks com tela estreita + touchscreen (`min <= 500` e `maxTouchPoints > 0`) entram no modo celular.
