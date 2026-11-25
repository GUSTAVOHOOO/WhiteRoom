# Q2 — Rodada 1: A Chegada de Verdade

- **Gate:** `node tools/gauntlet/q2-rodada.mjs 1` (porta `4413`, build de produção)
- **Resultado:** **APROVADO (11/11 critérios PASS)** · `0` erros de console · `0` avisos WebGL · `1,65 MB` em `docs/gauntlet/q2/rodada-1/` (limite `8 MB`).

## Tabela PASS / FAIL (Gate Q2)

| # | Critério | Medido | Meta | Status |
|---|---|---|---|---|
| 1 | Check, build, gerador de logos (9/9) e console | `0` erros, `0` avisos WebGL, 9/9 byte-a-byte | `0` erros/avisos | **PASS** |
| 2 | Até `2,60 s` vs T6/T6b (desktop + celulares) | `0,0000%` (14/14 verificações) | `0,0000%` | **PASS** |
| 3 | `2,60–4,10 s` vs `/?quarto=entrada` da Q1 (`main`) | `0,0000%` (7 tempos × 2 viewports, fora header) | `<= 0,1%` | **PASS** |
| 4 | Troca de projeção e luminância 60 Hz | `0,1091 px` físico (`t=0` diff `0%`); `FE 2,52 / FD 3,03 / Piso 3,91 sRGB` | `<= 0,5 px`; `<= 6 sRGB` | **PASS** |
| 5 | Folha densa `2,40–4,40 s` (passo `0,06 s`) | 35 quadros × 2 orientações (paisagem e retrato) | Gerada e inspecionada | **PASS** |
| 6 | Header final vs `main`, CLS e acessibilidade | `0,0000%` desktop e celular; `CLS = 0`; link/nome `WhiteRoom` e `<main>` desde o início | `0,0000%`; `CLS = 0` | **PASS** |
| 7 | Sem engasgo na troca (CPU 4×, `2,5–4,2 s`) + rede | Desktop pior `25,1 ms`, celular pior `33,3 ms`; Quarto antes da montagem; `0 B` de telemetria/medidor na `/` | `<= 50 ms`; `0` acima | **PASS** |
| 8 | Caminhos de exceção (14/14) + medidor (`?medir`) | 5 pulos (0 fantasma), reduzido, sem WebGL, falha, 10 s, reload, bfcache (`persisted=true`, `diff=0%`), aba oculta, rotação, perda de contexto + `?medir` e `?medir&sombra=leve` | Todos OK + clique | **PASS** |
| 9 | Contexto único, `0` desenhos parado e memória 10× | `1` contexto WebGL, `0` renders / `0` passes sombra parado, 10 ciclos estáveis (`15/3/10`) | `1`, `0/0`, estável | **PASS** |
| 10 | Sabotagens (header 1 px, Quarto tardio, bfcache repetido) | 3/3 reprovaram como esperado (`374 px` no desvio de 1 px) | 3/3 detectadas | **PASS** |
| 11 | Tamanho dos artefatos da rodada | `1,65 MB` | `<= 8 MB` | **PASS** |

## Bytes da home (gzip) — antes (`main`) e depois (`Q2`)

| Recurso | `main` (gzip) | `Q2` (gzip) | Observação |
|---|---:|---:|---|
| `index.html` | `5 653 B` (`28 064 B` bruto) | `5 118 B` (`12 262 B` bruto) | `-15,8 KB` brutos sem SVGs duplicados de voo/troca |
| `index.*.css` | `3 972 B` | `3 938 B` | `-34 B` |
| `Splash.astro` (controlador) | `35 968 B` | `32 568 B` | `-3,40 KB` sem código de voo/pouso/SVG swap |
| `animacao.*.js` | `5 296 B` | `4 290 B` | `-1,01 KB` (duração `2,60 s`, sem voo/troca) |
| `pecas.*.js` (Three + peças) | `167 956 B` | `168 102 B` | `+146 B` |
| `modo-quarto.*.js` | `24 759 B` *(só `?quarto`, c/ telemetria)* | `24 678 B` *(carregado na `/` antes da montagem)* | Sem `telemetria.ts`, inclui `logo-header.ts` |
| `telemetria.*.js` | *(embutido em `modo-quarto`)* | `2 952 B` *(lazy só `?quarto`/`?gate`)* | **`0 B` na `/`** |
| `medidor.*.js` | `0 B` | `2 908 B` *(lazy só `?medir`)* | **`0 B` na `/`** |
| `debug.*.js` | `4 660 B` | `4 524 B` | **`0 B` na `/`** |
| **Total que chega antes da montagem** | **`243 604 B`** *(em `/?quarto=entrada`)* / `218 845 B` *(na `/` antiga)* | **`238 694 B`** *(na `/` completa com Quarto)* | **`-4 910 B` vs `/?quarto=entrada` da `main`** |

## Pior quadro CPU 4× (`2,5–4,2 s`) — antes e depois

- **Antes das otimizações de transição (1ª medição Q2):** desktop `41,5 ms`, celular `390×844 dpr 3` `108,6 ms` (com picos até `232,9 ms` por recálculos repetidos do HLR em `0..0,115 s`, `sincronizarCena` duplicado em `ativar()` e troca no mesmo rAF do `onComplete` da GSAP).
- **Depois (`hlrSujo` + `ativar()` enxuto + pré-aquecimento `[0.25, 0]` + `getTotalLength` adiado + entrega no rAF seguinte):** desktop **`25,1 ms`**, celular `390×844 dpr 3` **`33,3 ms`** (`0` quadros acima de `50 ms`).

## Medidor para celular (`?medir` vs `?medir&sombra=leve`) e recomendação

Medido em emulação `390×844 dpr 3` (GPU host AMD Radeon D3D11):
- **Padrão (`4096×4096` + momentos HalfFloat 512):** descida `81,2–116,0 fps` (pior quadro `41,6 ms` limpo / `249,6 ms` sob contenção), `0` perdas de contexto, `0` erros de shader.
- **Sombra leve (`2048×2048`, sem momentos):** descida `116,7–118,8 fps` (pior quadro **`25,0 ms`** consistente), `0` perdas de contexto, `0` erros de shader.
- **Recomendação:** manter o **padrão (`4096` + momentos)** até o dono rodar `/?medir` e `/?medir&sombra=leve` no **iPhone 13** e no **Redmi Note 9S** por túnel. A margem do modo leve (`25,0 ms` vs `41,6 ms` na descida) sugere que o Redmi Note 9S (Adreno 618) pode precisar do mapa `2048` caso fique abaixo de 30 fps ou apresente engasgos `> 50 ms`; o padrão não foi alterado nesta entrega.

## Inspeção visual das folhas densas (tamanho cheio)

- **`folha-densa-paisagem.png` (`1440×900`, 35 quadros `2,40→4,40 s`):** cubo estático e nítido em `2,40–2,58 s`, passagem em `2,60 s` sem salto, flash ou diferença perceptível de traço; descida suave até `4,10 s`; header entra limpo no topo (`3,72–3,90 s`) sobre faixa `bg-papel` legível; logo desenha contornos (`3,78–4,08 s`) e depois preenchimentos (`4,14–4,32 s`) terminando idêntica ao header estático.
- **`folha-densa-retrato.png` (`390×844 dpr 3`, 35 quadros):** cubo centralizado e nítido até `2,58 s`, transição imperceptível em `2,60 s`, descida limpa com porta e janela bem enquadradas abaixo do header; traço da logo desenhado com nitidez a `dpr 3` sem cobrir a arquitetura da sala.
- **`caminhos-excecao.png` (16 quadros):** todos os 5 pulos e o modo reduzido terminam no Quarto pousado com header pronto; sem WebGL, `?splash=falha` e timeout `10 s` caem limpos para a página HTML visível e rolável; bfcache, aba oculta, rotação `844×390` e perda de contexto restauram perfeitamente; os dois painéis do medidor exibem letras grandes e os botões "Copiar resultado" e "De novo".

## Regressão nos gates T5 e T6 adaptados

- **`t5-rodada.mjs`:** 9/10 testes aprovados (`0%` fidelidade SVG 1024, `0%` pose `2,4 s`, HLR `1,62 ms`/`2,14 ms`, favicons e fluxos reais). Única falha: `estabilidadePosImpacto` em `1220–1240 ms` (pré-existente da T6b, que moveu o encaixe do R de `1,22 s` para `1,25 s`).
- **`t6-rodada.mjs`:** enquadramento 8/8 OK, `0%` desktop vs T5, toque OK, regressão T5 10/10 OK, barra/3G/reload/bfcache/lento/10 s/pular OK, `p95` CPU 4× `23,5 ms` (`<= 33 ms`). Duas falhas esperadas sem mexer nos limites: (1) `rotacao em 1,0s` pré-existente da T6b (em `power2.in`, o R ainda está fora da tela em `1,0 s`); (2) `tempo3dProntoMs` CPU 4× em `1350 ms` (limite legado T6 era `800 ms`, antes do pré-aquecimento obrigatório do Quarto na Q2).
