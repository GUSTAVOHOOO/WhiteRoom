# Rodada 2 — Item 8: Header transparente no Quarto

Base: `0981091` (`GUSTAVOHOOO/galeria-q23-home`). Escopo estrito em `src/styles/global.css`, `src/components/Header.astro`, `src/scripts/quarto/logo-header.ts` e `src/scripts/splash/controlador.ts` (sem tocar em linhas, materiais, geometria, luz, câmera ou vitrines).

## O que mudou no produto

- `src/styles/global.css`: sob `html.quarto-ativo`, `<header>` usa `background-color: transparent`, `border-bottom-color: transparent` (preserva `border-b` de 1 px e a altura útil de 63 px → deslocamento `0 px`, `CLS = 0`) e `pointer-events: none`, com `pointer-events: auto` apenas em `header a`. Em `html.quarto-entrada-header`, `header a` também fica `pointer-events: none` até o surgimento.
- `src/components/Header.astro`: foco de teclado visível (`rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-carbono`) em `header a` (zero alteração visual sem foco).
- `src/scripts/quarto/logo-header.ts`: passa a controlar `pointer-events` apenas no link `<a>` durante o fade (`1,06→1,28 s`), deixando `<header>` sempre passante; ao concluir a entrada, limpa de forma síncrona a camada compositada da animação de opacidade para manter pintura idêntica ao `/?quarto` e ao `bfcache` (`0 px` de diff, `CLS = 0`).
- `src/scripts/splash/controlador.ts`: `executarFallbackHtml` remove também `quarto-entrada-header` junto de `quarto-ativo` e `quarto-entrada` antes de esmaecer o overlay.

## O que mudou de propósito nos gates (nenhum limite afrouxado)

- `tools/gauntlet/q2-rodada.mjs`:
  - `headerFinalECls`: fora do Quarto (`/?splash=falha`) continua exigindo `0,0000%` pixel a pixel contra a `main`; no Quarto (`/`) passou a exigir transparência real em CSS e em pixels (`0 px` fora de `header a`), posição `0 px` e SVG idêntico à `main`, `CLS = 0`, `pointer-events` (`none`/`auto`) e contraste WCAG `>= 4,5:1`.
  - `sabotagens`: manteve 1 px de desvio (fora do Quarto em pixel e em geometria), carregamento tardio e repetição no bfcache, e adicionou `headerFundoDeVolta` (devolver `#fafaf8`/`#ebeae6` no Quarto precisa reprovar em CSS e pixel).
- `tools/gauntlet/q23-rodada.mjs`:
  - Adicionado Gate 6 (`headerTransparente`) cobrindo itens 1 a 5 (4 tamanhos na pose final, 12 quadros da descida em desktop e celular, monitor frame-a-frame de clarões em 8 fluxos, splash `0,0000%` até `2,60 s`, HTML simples + sem JS + `/prototipo-t1/` `0,0000%`, ponteiro passante + foco `:focus-visible`, sabotagens de fundo e de linha inferior).
  - Na rodada 2, artefatos salvos em `docs/gauntlet/q23/rodada-2/` com limite estrito de `3 MB` (`2,35 MB` medidos). Todos os limites anteriores de Q2+Q3 permaneceram intactos.

## Resultados dos gates (porta 4419)

### `q2-rodada.mjs` (11/11 PASS)

| Critério | Resultado | Medida |
| --- | --- | --- |
| `checkBuildConsole` | **PASS** | 0 erros, 0 avisos WebGL, 9/9 logos |
| `ate260IgualT6` | **PASS** | `0,0000%` |
| `descidaIgualQ1` | **PASS** | `0,0000%` fora o header (`<= 0,1%`) |
| `projecaoELuminancia` | **PASS** | `0,1091 px`; degrau `2,52 / 3,03 / 3,91 sRGB` |
| `folhaDensa` | **PASS** | 35 quadros × 2 orientações |
| `headerFinalECls` | **PASS** | Fora Quarto `0% / 0%`; no Quarto transp `0/0 px`, pos `0/0 px`, contr `14,61 / 17,15:1`, `CLS 0/0` |
| `semEngasgo4x` | **PASS** | CPU 4× desk `41,5 ms`, mob `33,4 ms` (`<= 50 ms`) |
| `caminhosExcecaoEMedidor` | **PASS** | 14/14 exceções (BFCache `0,0000%`), medidor OK |
| `contextoParadoMemoria` | **PASS** | 1 contexto, `0/0` parado, 10 ciclos estável |
| `sabotagens` | **PASS** | 1 px, tardio, bfcache repetida e `fundoDeVolta` reprovaram |
| `artefatosAte8Mb` | **PASS** | `2,01 MB` |

### `q23-rodada.mjs 2`

| Critério | Resultado | Medida |
| --- | --- | --- |
| `checkBuildConsole` | **PASS** | 0 erros, 0 avisos WebGL |
| `engasgoIntercalado4x` | **FAIL** | Contenção externa na máquina compartilhada (até a Q2 sozinha `c6857de` bateu `83,2 ms` desk 4× e `174,7 ms` mob 4×; no `q2-rodada.mjs` logo antes: `41,5 ms` / `33,4 ms`) |
| `zeroCompilacoesETexturas` | **PASS** | `0` compilações/texturas em `2,55–4,40 s` (77 pré-aquecidas); `t=0` `0,0000%` |
| `contatoSemCaixaEscura` | **PASS** | HEAD `1,21 sRGB` (0 viol.); `551cbad` reprovou com `45,14 sRGB` |
| `passaporteCalmo` | **PASS** | `0,3399 m`, `0,3834 s`, `1,666 m/s`, `Δ² = 0,00127 m`, folga `0,084 m`, fim `1,6167 s` |
| `excecoesParadoMemoriaA11yFuturas` | **PASS** | 14/14 exceções (BFCache `0,0000%`), `0/0` parado, 10 ciclos estável, lista única, `?futuras` sob demanda |
| `headerTransparente` | **FAIL** | **FAIL honesto em `844×390 dpr 3` (`4,11:1 < 4,5:1`)**; demais subitens 100% PASS |
| `artefatosNoLimite` | **PASS** | `2,35 MB` (`<= 3 MB`) |

### Detalhe do Gate 6 (`headerTransparente`)

| Subitem | Resultado | Medida |
| --- | --- | --- |
| Pose final `1440×900 dpr 1` | **PASS** | Transp `0/85.455 px`, pos `0 px`, CLS `0`, pior contraste **`14,88:1`** (logo `14,88:1`, nome `15,02:1`) |
| Pose final `1920×1080 dpr 1,25` | **PASS** | Transp `0/181.341 px`, pos `0 px`, CLS `0`, pior contraste **`6,42:1`** (logo `15,13:1`, nome `6,42:1`) |
| Pose final `390×844 dpr 3` | **PASS** | Transp `0/165.322 px`, pos `0 px`, CLS `0`, pior contraste **`17,15:1`** (logo `17,15:1`, nome `17,15:1`) |
| Pose final `844×390 dpr 3` | **FAIL** | Transp `0/426.826 px`, pos `0 px`, CLS `0`, pior contraste **`4,11:1`** na logo (sobre aresta `rgb(119,121,124)` em `(134, 81)` px físicos); nome `9,18:1` |
| 12 quadros da descida (`0,15→1,68 s`) | **PASS** | Pior contraste `14,58:1` (`1440×900`) e `17,15:1` (`390×844`) |
| Zero clarão (8 fluxos) | **PASS** | `0` clarões em `3.101` amostras (`trocaSplashSala`, `pularMontagem`, `pularDescida`, `reduzido`, `reload`, `bfcachePersisted`, `quartoParado`, `quartoEntrada`) |
| Splash até `2,60 s` vs `0981091` | **PASS** | `0,0000%` (8/8 quadros) |
| HTML simples e outras páginas | **PASS** | `0,0000%` em `falha`, `sem-webgl`, `timeout-10s`, `sem-js` e `/prototipo-t1/` |
| Ponteiro e foco de teclado | **PASS** | `header` `pointer-events: none` (3/3 pontos vazios livres), `header a` `auto`, `Tab` → `:focus-visible` `2px solid rgb(23, 23, 23)` offset `4px` |
| Sabotagem fundo/linha de volta | **PASS** | Fundo `#fafaf8` (`53.485 px`) e linha `#ebeae6` (`1.440 px`) reprovaram |

## Conferência visual em tamanho cheio e o que ainda incomoda

- **Faces brancas da logo contra a parede clara:** conferidas em tamanho cheio nas 4 capturas e em `topo-antes-depois-2x.png`. **A logo não some em nenhum dos 4 tamanhos.** Em `1440×900` e `1920×1080 dpr 1,25`, a parede sombreada (`rgb(233–238)`) dá até um pouco mais de destaque à face branca superior (`#FFFFFF`) do que o antigo fundo `#FAFAF8`. Em `390×844`, o teto é `#FAFAF8` (igual ao header anterior), mantendo exatamente a mesma leitura pelo contorno `#171717`, face `W` carbono, face `R` ocre e sombras internas cinzas.
- **O que ainda incomoda (sem inventar fundo nem sombra e sem tocar em linhas/câmera):**
  1. **`844×390 dpr 3` (`chegada-844x390.png`, FAIL `4,11:1`):** pela razão de aspecto muito larga (`2,16:1`), a aresta arquitetônica cinza-escura (`rgb(119, 121, 124)`) da abertura lateral esquerda cruza diretamente atrás do lado esquerdo da logo, derrubando o pior contraste do contorno `#171717` para `4,11:1` (abaixo de `4,5:1`) e poluindo visualmente o recorte da marca. Resolver isso exige decisão de câmera/linhas (escopo Q24) ou de enquadramento da marca em paisagem estreita.
  2. **`1920×1080 dpr 1,25` (`chegada-1920x1080-dpr125.png`, PASS `6,42:1`):** a linha de encontro teto/parede (`rgb(154, 155, 153)`) passa obliquamente atrás do topo das letras finais de `WhiteRoom`. Fica legível (`6,42:1`), mas visualmente tangencia o texto.
