# Rodada 3 — Fechamento do Header Transparente (Item 8)

Base: `827eb14` (`GUSTAVOHOOO/galeria-q23-home`). Escopo estrito sem tocar em `quarto/`, `palco/`, `vitrines/` ou `src/layouts/Base.astro`, sem fundo nem sombra atrás da logo, câmera igual e nenhum limite afrouxado.

## O que mudou (um commit por item)

- **Documentação:** parecer crítico da rodada 2 copiado em `docs/gauntlet/q23/rodada-2/critica.md` e texto original do item 8 registrado em `docs/gauntlet/q23/briefing.md`.
- **Item 1 (contraste 7:1 nos pixels reais):** `META_CONTRASTE_HEADER_MIN` elevado de `4.5` para `7.0` em `tools/gauntlet/q2-rodada.mjs` e `tools/gauntlet/q23-rodada.mjs`. A medição deixou a caixa (`bounding box`) e passou a usar os pixels reais rasterizados do traço `[data-logo-camada="contorno"]` e dos glifos de `"WhiteRoom"` (qualquer pixel com cobertura ≥ 16/255 sobre `#FFFFFF`, sem excluir nenhum ponto), nos 4 tamanhos, parado e nos quadros da descida em que o header aparece (`1,12→1,68 s`). Prova visual ampliada salva em `docs/gauntlet/q23/rodada-3/mascara-contraste-ampliada.png`.
- **Item 2 (recorte sem fundo vs `main`, CSS de `header a` e sabotagem):** comparação pixel a pixel RGBA (`omitBackground: true`) do recorte sem fundo de `header a` contra a `main` (`q2-rodada.mjs`) e `0981091` (`q23-rodada.mjs`, `Header.astro` idêntico à `main`), mais o restante da faixa do header sem margem de folga (`margemPx = 0`) contra o Quarto sem header (`0,0000%`). Validação CSS estendida a `header a`, `[data-splash-alvo]` e nome (`backgroundColor`, 4 bordas, `boxShadow`, `textShadow`, `backdropFilter`, `filter`, `color`, `opacity`, `pointerEvents`). Sabotagem nova: aplicar fundo `#fafaf8` em `header a` reprova em CSS e em pixels alpha (`4.839 px` diferentes).
- **Item 3 (clique e arrasto reais na área vazia):** `q23-rodada.mjs` executa `page.mouse.click` e arrasto real (`move → down → move(6 steps) → up`) na área vazia do header. Com `src/layouts/Base.astro` intacto (`<canvas data-palco>` ainda com `pointer-events-none`), os gestos atravessam `<header>` (`0` eventos capturados pelo header) e chegam em `BODY` (`receptorClique: "BODY"`, `receptoresArrasto: ["BODY"]`). Com o `<canvas>` subjacente (`z-index: 0`) interativo apenas no teste (sem alterar `Base.astro`), clique e arrasto chegam ao `<canvas>` (`2` cliques, `8` `pointermove`, `0` eventos no header vazio) enquanto o clique na logo segue chegando em `header a` (`linkClicado: true`).
- **Item 4 (commit separado e reversível sozinho — paisagem estreita):** em `src/styles/global.css`, sob `@media (orientation: landscape) and (max-height: 500px)` e `html.quarto-ativo header > div`, aplicado `padding-inline-start: calc(1.5rem + 26px)` (`+26 px`, o menor recuo na faixa `26–32 px` que leva todos os tamanhos a ≥ 7:1). Fora de `html.quarto-ativo` e fora de paisagem estreita (`1440×900`, `1920×1080 dpr 1,25`, `390×844`, `1280×800`) a diferença é `0,0000%`. Em `844×390`, o fim da splash, o desenho em traço (`1,18→1,68 s`) e a pose final mantêm `x = 50 px` com salto `0,000 px` e `CLS = 0`. Testados também `667×375`, `740×360` e `932×430`.
- **Item 5 (antes/depois em tamanho cheio):** `docs/gauntlet/q23/rodada-3/844x390-antes-depois.png` (`2532×2484 px`, ambas as capturas em tamanho físico cheio `2532×1170 px`).

## Contraste real (pixels de contorno / glifos) — sem item 4 vs com item 4 (`+26 px`)

| Tamanho | Sem item 4 (`dx = 0`) — Parado (contorno / nome) | Sem item 4 — Descida (contorno / nome) | Com item 4 (`dx = +26 px` em `max-height: 500px`) — Parado (contorno / nome) | Com item 4 — Descida (pior) | Meta `7:1` |
| --- | --- | --- | --- | --- | --- |
| `1440×900 dpr 1` | `14,88:1` / `15,13:1` | `14,62:1` / `14,72:1` | `14,88:1` / `15,13:1` (`0,0000%` diff) | `14,62:1` | **PASS** |
| `1920×1080 dpr 1,25` | `15,16:1` / `15,26:1` | `14,72:1` / `14,72:1` | `15,16:1` / `15,26:1` (`0,0000%` diff) | `14,72:1` | **PASS** |
| `390×844 dpr 3` | `17,15:1` / `17,15:1` | `17,15:1` / `17,15:1` | `17,15:1` / `17,15:1` (`0,0000%` diff) | `17,15:1` | **PASS** |
| `844×390 dpr 3` | **`4,11:1` (FAIL)** / `9,28:1` | **`4,11:1` (FAIL)** / `9,28:1` | **`8,78:1`** / **`9,69:1`** | **`8,78:1`** | **PASS** |
| `667×375 dpr 2` (extra) | `9,59:1` / `14,21:1` | — | **`10,01:1`** / **`14,48:1`** | — | **PASS** |
| `740×360 dpr 3` (extra) | `8,68:1` / `9,69:1` | — | **`9,28:1`** / **`10,01:1`** | — | **PASS** |
| `932×430 dpr 3` (extra) | **`4,11:1` (FAIL)** / `9,18:1` | — | **`8,68:1`** / **`9,58:1`** | — | **PASS** |

## Resultados dos gates (porta 4419)

### `npm run check` e `npm run build`
- `npm run check`: **PASS** (`0` erros, `0` avisos, `5` hints pré-existentes).
- `npm run build`: **PASS** (`2` páginas geradas em `2,39 s`).

### `node tools/gauntlet/q2-rodada.mjs` (RAM livre prévia: `2,81 GB`)

| Critério | Resultado | Medida |
| --- | --- | --- |
| `checkBuildConsole` | **PASS** | `0` erros, `0` avisos WebGL, `9/9` logos |
| `ate260IgualT6` | **PASS** | `0,0000%` (14/14 viewports, incluindo `844×390` e `740×360`) |
| `descidaIgualQ1` | **PASS** | `0,0000%` fora o header (`<= 0,1%`) |
| `projecaoELuminancia` | **PASS** | `0,1091 px`; degrau `2,52 / 3,03 / 3,91 sRGB` |
| `folhaDensa` | **PASS** | 35 quadros × 2 orientações |
| `headerFinalECls` | **PASS** | Fora Quarto `0%/0%`; no Quarto: faixa `0/0 px`, recorte sem fundo vs `main` `0/0 px` (`5.945` / `53.505 px`), pos `0/0 px`, contraste real `14,75 / 17,15:1` (`>= 7:1`), `CLS 0/0` |
| `semEngasgo4x` | **FAIL*** | Contenção na máquina compartilhada (`desk 16,7 ms` PASS; `mob 58,2 ms` com 1 quadro acima de 50 ms — registrado sem ajustar código) |
| `caminhosExcecaoEMedidor` | **PASS** | `14/14` exceções (`bfcache 0,0000%`), medidor OK |
| `contextoParadoMemoria` | **PASS** | `1` contexto, `0/0` parado, `10` ciclos estável |
| `sabotagens` | **PASS** | `1px`, `tardio`, `bfRepetida`, `fundoHeader` (`49.185 px`) e `fundoLink` (`4.839 px` alpha) reprovaram |
| `artefatosAte8Mb` | **PASS** | `2,01 MB` (`<= 8 MB`) |

### `node tools/gauntlet/q23-rodada.mjs 3` (RAM livre prévia: `2,73 GB`)

| Critério | Resultado | Medida |
| --- | --- | --- |
| `checkBuildConsole` | **PASS** | `0` erros, `0` avisos WebGL |
| `engasgoIntercalado4x` | **FAIL*** | Contenção na máquina compartilhada (`desk 1× 33,3 ms`, `desk 4× 49,8 ms`, `mob 1× 41,7 ms` PASS; `mob 4× 58,3 ms` med `41,6 ms` vs Q2 `49,8 ms`; na execução imediatamente anterior do mesmo código passou 4/4 com `16,6 / 41,7 / 33,3 / 41,6 ms` — registrado sem ajustar código) |
| `zeroCompilacoesETexturas` | **PASS** | `0` compilações/texturas em `2,55–4,40 s` (`77/77` pré-aquecidos); `t = 0` `0%/0%` |
| `contatoSemCaixaEscura` | **PASS** | HEAD `1,21 sRGB` (`0` viol.); `551cbad` reprovou com `45,14 sRGB` |
| `passaporteCalmo` | **PASS** | `0,3399 m`, `0,3834 s`, `1,666 m/s`, `Δ² = 0,00127 m`, folga `0,084 m`, fim `1,6167 s` |
| `excecoesParadoMemoriaA11yFuturas` | **PASS** | `14/14` exceções, `0/0` parado, `10` ciclos estável, lista única, `?futuras` sob demanda, `238717 → 257584 B gz` |
| `headerTransparente` | **PASS** | 4 tamanhos `>= 7:1` (`14,88 / 15,16 / 17,15 / 8,78:1`), descida 4 tamanhos `>= 7:1` (`14,62 / 14,72 / 17,15 / 8,78:1`), paisagem extras (`667×375`, `740×360`, `932×430`) + continuidade `0,000 px`, `0` clarões (8 fluxos), splash `<= 2,60 s` `0,0000%`, HTML/outras págs `0,0000%`, clique/arrasto reais + `:focus-visible`, sabotagens (fundo header, linha, fundo `header a`) todas reprovaram |
| `artefatosNoLimite` | **PASS** | `1,76 MB` (`<= 3 MB`) |

\* Conforme regra da rodada, engasgo sob contenção da máquina compartilhada é registrado e não gera alteração de código.

## Conferência visual em tamanho cheio

- `docs/gauntlet/q23/rodada-3/mascara-contraste-ampliada.png`: confirma visualmente que todos os pixels do contorno da logo (`524`, `735`, `3.226` px) e todos os pixels dos glifos de `WhiteRoom` (`680`, `1.051`, `4.899` px) entram na máscara, sem exclusão de pontos; em `1920×1080 dpr 1,25`, a linha teto/parede passa acima dos glifos sem tocar tinta.
- `docs/gauntlet/q23/rodada-3/844x390-antes-depois.png`: em tamanho físico cheio (`2532×1170 px` cada painel), o recuo de `+26 px` retira a logo de cima das duas arestas escuras da abertura lateral esquerda, subindo o contorno de `4,11:1` para `8,78:1` sem fundo, sombra ou alteração de câmera.
- `docs/gauntlet/q23/rodada-3/topo-antes-depois-2x.png`: confirma `0,0000%` de alteração em `1440×900` e `390×844`.

## 3 maiores fraquezas atuais

1. **Decisão de layout do item 4 ainda pendente de aprovação do dono:** o recuo de `+26 px` em `@media (orientation: landscape) and (max-height: 500px)` desloca a logo no Quarto em celulares deitados (`x: 24 → 50 px`), o que diverge horizontalmente do header HTML fora do Quarto nesse formato (mantido em commit isolado e reversível para decisão final).
2. **Interação do `<canvas data-palco>` ainda desligada em `Base.astro` (`pointer-events-none`):** na página real sem modificação de teste, cliques e arrastos na área vazia do header atravessam o header corretamente mas terminam em `BODY` até a Q4 habilitar eventos no canvas.
3. **Tempo total e sensibilidade à máquina compartilhada nos gates completos:** `q23-rodada.mjs` executa 4 builds + 40 passagens de engasgo + 6 gates (~11–13 min na máquina compartilhada) e sofre picos esporádicos de `58 ms` sob contenção externa de CPU, exigindo leitura conjunta dos quadros da Q2 isolada.
