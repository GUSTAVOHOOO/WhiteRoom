# Q2 + Q3 — A home com Vitrines (Rodada 1)

Integração da chegada real da Q2 (`c6857de`) com o kit de Vitrines da Q3 (`551cbad`) na home (`/`), sem alterar trajetória, duração da câmera (`1,50 s`), luz, sombra do W e do R, linhas do cubo, composição C, blocos, vidro ou header.

## Tabela PASS / FAIL — Gate novo `q23-rodada.mjs` (porta `4419`)

| Critério | Status | Medida |
|---|---|---|
| `checkBuildConsole` | **PASS** | `astro check` 0 erros · `astro build` OK · `0` erros console · `0` avisos WebGL |
| `engasgoIntercalado4x` | **PASS** | 5 voltas intercaladas (`2,5–4,4 s`): desk 1× `16,7 ms` (med `9,0 ms`) · desk 4× `24,9 ms` (med `16,7 ms`) · mob 1× `16,8 ms` (med `16,6 ms`) · mob 4× `49,9 ms` (med `25,0 ms`) · `0` quadros > `50 ms` |
| `zeroCompilacoesETexturas` | **PASS** | `0` `compileShader`, `0` `linkProgram`, `0` `texImage2D`/`texSubImage2D`/`texStorage2D` entre `2,55` e `4,40 s` em desktop e `390×844 dpr 3` (`77/77` pré-aquecidos antes) · `t = 0`: `0,0000%` |
| `contatoSemCaixaEscura` | **PASS** | 33 quadros a `1/60 s` (`0,96–1,50 s`) × 4 Obras: `0` violações de telemetria e pixel (máx. escurecimento sem corpo opaco `1,21 sRGB ≤ 12 sRGB`) · regressão `551cbad` **REPROVOU** como esperado (`45,14 sRGB` na TraceFarm em `1,24–1,28 s`) |
| `passaporteCalmo` | **PASS** | Altura `0,34 m` (≤ `0,45 m`) · duração `0,383 s` (≥ `0,34 s`) · `v_max = 1,666 m/s` · `salto Δ²y = 0,00127 m` (≤ `0,002 m`) · folga mínima sobre o vidro `+0,084 m` (`0` interpenetração) · última parada em `1,617 s` (≤ `1,62 s`), `0` movimento depois, sem sombra solta no ar |
| `excecoesParadoMemoriaA11yFuturas` | **PASS** | 14/14 caminhos de exceção com Vitrines no estado final (5 pulos, reduzido, sem WebGL, falha, 10 s, reload, bfcache `persisted=true`, aba oculta, rotação, perda de contexto `0%`) · parado `0` renders / `0` passes sombra em `1,2 s` · 10 ciclos estáveis (`geom 49→43`, `tex 7→7`, `prog 15→15`) · lista acessível única dentro de `<main>` (`4` Obras, `0` `<nav>` duplicada) · `?futuras` sob demanda (`4` Obras / `7` tex vs `7` Obras / `10` tex) |
| `artefatosAte8Mb` | **PASS** | `1,54 MB` (≤ `8 MB`) |

## Resumo dos gates de regressão (limites originais intactos)

| Gate | Resultado | Detalhes honestos |
|---|---|---|
| `q2-rodada.mjs` (porta `4419`) | **10/11** (`FAIL` em `headerFinalECls`) | `ate260IgualT6` (`0%`), `descidaIgualQ1` (`0%` em `?vazio`), `projecaoELuminancia` (`0,1091 px`, `FE 2,52 / FD 3,03 / Piso 3,91 sRGB`), `semEngasgo4x` (`25,1 ms` desk / `33,3 ms` mob), `14/14` exceções + medidor, `contextoParadoMemoria` e `sabotagens` **PASS**. Em `headerFinalECls`: `CLS = 0`, `header > div = 0%`, `header a = 0%`, mobile `0%`, mas `[data-splash-alvo]` isolado em `1280×800` acusou `0,061%` (1 pixel de AA no recorte do elemento; limite `0 px` mantido). |
| `q3-rodada.mjs` (porta `4419`) | **11/12** (`FAIL` em `custoChamadasEMs`) | Visibilidade (`TF 221,6 px`, `ocl 4,5%`, `WR 63,8%`), luminância (`spread 7,73%`), `0%` manchas fora das Vitrines, `0%` em `t = 0`, `0` compilações (`0,9–1,62 s`), telemetria sob demanda (`-2.294 B gz`), parado `0` draws + memória 20× estável, 5/5 sabotagens e lista HTML **PASS**. Em `custoChamadasEMs`: `42 dc ≤ 60`, porém mediana com 4 Vitrines mediu `0,50 ms` contra `0,16 ms` vazio (limite `0,46 ms` na máquina compartilhada; não afrouxado). |
| `q1-rodada.mjs` (`&vazio`, porta `4409`) | **BLOQUEADO** (cache externo P1 ausente) | `astro check`, `astro build` e `gerar-logo-svg` (`9/9`) **PASS**; aborta na linha 543 por ausência da pasta temporária externa `%TEMP%/wr-p1-ref-capturas/resumo.json` (fora do git). A paridade pixel a pixel de `/?quarto=entrada&vazio` com a Q1 da `main` foi comprovada em `0,0000%` no `q2-rodada.mjs`. |
| `t6-rodada.mjs` (porta `4403`) | **FAIL** (2 falhas pré-existentes da T6b/Q2) | Enquadramento 8/8, `0%` desktop vs T5, `9/9` logos, altura/rolagem, toque (`530 ms`, `0` fantasma), celular reduzido/fallback, regressão T5 `10/10`, barra/Fast 3G/Slow 3G/reload/bfcache/lento/10 s/pular e `CPU 4× p95 = 30,5 ms ≤ 33 ms` **PASS**. Mesmas 2 falhas documentadas na Q2: `rotação 1,0 s` (T6b `power2.in`) e `tempo3dProntoMs` CPU 4× = `2092,5 ms` contra teto legado de `800 ms` (pré-aquecimento de Quarto + Vitrines + 4 plaquetas no carregamento). |

## Engasgo intercalado (`2,5–4,4 s`, 5 voltas) — Q2 (`c6857de`) vs Q2+Q3 (`HEAD`)

| Cenário | Q2 sozinha (`c6857de`) pior máx / mediana | Q2+Q3 (`HEAD`) pior máx / mediana | Quadros > 50 ms (Q2+Q3) |
|---|---:|---:|---:|
| `1440×900 dpr 1` · CPU 1× | `8,5 ms` / `8,5 ms` | `16,7 ms` / `9,0 ms` | **0** |
| `1440×900 dpr 1` · CPU 4× | `24,9 ms` / `16,7 ms` | `24,9 ms` / `16,7 ms` | **0** |
| `390×844 dpr 3` · CPU 1× | `16,6 ms` / `8,6 ms` | `16,8 ms` / `16,6 ms` | **0** |
| `390×844 dpr 3` · CPU 4× | `58,3 ms` / `33,3 ms` | `49,9 ms` / `25,0 ms` | **0** |

## Bytes da home `/` (gzip nível 9) — antes (`c6857de`) vs depois (`HEAD`)

| Artefato | Q2 (`c6857de`) | Q2+Q3 (`HEAD`) | Delta |
|---|---:|---:|---:|
| `index.html` | `5.118 B` | `5.139 B` | `+21 B` |
| CSS global | `3.961 B` | `3.961 B` | `0 B` |
| Controlador splash | `32.568 B` | `32.610 B` | `+42 B` |
| `animacao.*.js` | `4.290 B` | `4.297 B` | `+7 B` |
| Three + `pecas.*.js` | `168.102 B` | `169.990 B` | `+1.888 B` |
| `modo-quarto.*.js` | `24.678 B` | `16.268 B` | `-8.410 B` |
| `vitrines.*.js` | `0 B` | `25.068 B` | `+25.068 B` |
| **Total home `/`** | **`238.717 B`** | **`257.333 B`** | **`+18.616 B`** |
| Telemetria (`?quarto`/`?gate` sob demanda) | `2.952 B` | `8.669 B` | `0 B` na `/` |
| Medidor (`?medir` sob demanda) | `2.908 B` | `2.908 B` | `0 B` na `/` |

## Como o Passaporte entra agora e por quê

Em vez de cair `2,25 m` em `0,18 s` (a `23,4 m/s`), o Passaporte da TraceFarm **nasce crescendo sólido (100% opaco, escala `0 → 1` por `smootherstep` em `0,16 s`) logo acima do topo do vidro, enquanto desce suavemente `0,34 m` em `0,38 s` (`1,24 → 1,62 s`, `v_max = 1,666 m/s`)** pela curva `C²` (`smootherstep`), encerrando o movimento em `1,62 s` (depois da câmera em `1,50 s` e das 4 bases em `1,42 s`).
- **Por que parece físico e não fantasma:** nunca usa transparência (zero aspecto holográfico), nunca atravessa a tampa fechada do vidro (folga mínima constante de `+8,4 cm`, `0` interpenetração), a escala atinge `1,0` em `1,40 s` quando a Vitrine da TraceFarm termina de subir e o objeto percorre os últimos `0,22 s` em tamanho cheio pousando suavemente no ar; a projeção de sombra do Passaporte só liga quando `pDescida >= 0,55` (após `1,44 s`, já sobre a tampa e dentro da sombra do W/R), eliminando qualquer mancha solta no ar no piso ensolarado.

## O que mudou nos gates adaptados (sem afrouxar limites)

- **`tools/gauntlet/q2-rodada.mjs`:** porta parametrizada via `WR_GAUNTLET_PORT` (padrão `4419`, sem tocar em `4413`); `descidaIgualQ1` e `luminancia-60hz` usam `/?quarto=entrada&t=0&vazio` para comparar a sala vazia contra a Q1 da `main`; `medirDistGzip` inclui `vitrines.*.js` no total da home; janela de `engasgo4x` estendida de `2,5–4,2 s` para `2,5–4,4 s` (mais rígida, mantendo teto `50 ms`).
- **`tools/gauntlet/q3-rodada.mjs`:** porta parametrizada via `WR_GAUNTLET_PORT` (padrão `4419`, sem tocar em `4414`) com encerramento por PID da porta; removido o modo extinto `esmaecem` e `comparar-entrada.png`, testando o modo único `sobem` até `1,62 s` com `0` compilações em `0,9–1,62 s`; `medirBytesModulosQuarto` soma os chunks divididos `modo-quarto.*.js + vitrines.*.js` e ambos os chunks lazy `telemetria.*.js`.

## Inspeção visual em tamanho cheio

Foram conferidos em tamanho cheio [`contato-antes-depois.png`](contato-antes-depois.png), [`chegada-1440x900.png`](chegada-1440x900.png), [`chegada-390x844.png`](chegada-390x844.png), [`folha-densa-paisagem.png`](folha-densa-paisagem.png) e [`folha-densa-retrato.png`](folha-densa-retrato.png):
- Em `contato-antes-depois.png` (`1,24–1,28 s`), o retângulo cinza escuro que aparecia dentro do vidro da TraceFarm na `551cbad` sumiu por completo; também desapareceu a sombra solta no piso claro atrás da TraceFarm em `1,32 s`. A sombra de contato só nasce a partir de `1,32 s`, já coberta pela base branca sólida acima do piso.
- Nas folhas densas (`2,40–4,40 s`), a chegada em paisagem e retrato é contínua, o Passaporte pousa calmo após a câmera parar (`4,02–4,20 s`) e o traço da logo do header fecha limpo em `4,34 s`.

## As 3 maiores fraquezas

1. **Tempo de carregamento inicial em CPU 4× (`2,09 s` no gate T6):** pré-aquecer Quarto + 4 Vitrines + 4 texturas de plaquetas `1024×256` + sombra `4096` + momentos antes da montagem garante `0` compilações e `< 50 ms` na descida, mas empurra `tempo3dProntoMs` para `2,09 s` sob CPU 4× (vs `1,35 s` na Q2 sozinha e `0,80 s` no teto legado T6), fazendo a barra de carregamento aparecer em dispositivos lentos.
2. **Margem estreita de CPU 4× em retrato `390×844 dpr 3` (`49,9 ms` vs teto `50 ms`):** embora a mediana seja `25,0 ms` (melhor que os `33,3 ms` da Q2 sozinha), uma das 5 voltas tocou `49,9 ms` em `390×844 dpr 3` sob emulação na máquina compartilhada — validação em hardware real (Redmi Note 9S e iPhone 13 via `/?medir` e `/?medir&sombra=leve`) continua indispensável.
3. **Micro-sensibilidades nos gates legados Q2/Q3:** no `q3-rodada.mjs`, o custo por quadro com 4 Vitrines (`0,50 ms`) excedeu em `0,04 ms` o teto relativo à sala vazia (`0,46 ms` sobre `0,16 ms`), e no `q2-rodada.mjs` o recorte isolado de `[data-splash-alvo]` em `1280×800` acusou 1 pixel de AA (`0,061%`) mesmo com `header > div` e `header a` em `0,0000%` e `CLS = 0`.
