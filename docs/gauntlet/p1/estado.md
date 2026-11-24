# P1 — Estado do protótipo da entrada no cubo (Rodada 3 + 3b)

Protótipo descartável da entrada na WhiteRoom (`/prototipo-p1`), sem alterar `src/scripts/splash`, componentes, layout, home ou `package.json`. Gate da rodada 3 (`docs/gauntlet/p1/rodada-3/resumo.md`): **11/11 PASS** (`0` erros de check/build, `0` erros/avisos de WebGL).

## Decisões da Rodada 3b (Sala ampla)

- **Sala `mista` como novo padrão** (`?sala=mista`): combina visitante moderadamente menor (`h_olhos = 0,215 u` → `1 u = 7,44 m`) com expansão contínua da planta ancorada na quina frontal (`+0,5, +0,5`), recuando as paredes do fundo em `E = 0,65 u` entre `t = 0,74 s` (W e R já abaixo do meio da tela) e `t = 1,40 s` (antes do fim do levantamento da cabeça).
- **Resultado**: piso útil de **`10,27 × 10,27 m`** e pé-direito de **`7,44 m`** (meta ≥ 9×9 m), `100%` da porta e `100%` da janela visíveis em `1440×900`, **topo aberto visível** em paisagem e retrato, `0,00%` de distorção na proporção de porta/janela (`0%` erro), e **6 Vitrines** (`1,15 × 0,90 × 1,75 m`, passagem mínima `1,65 m`) com `4/4` das primeiras visíveis em `1440×900` e `4/6` (`3/4` das primeiras) em `390×844` + primeiro plano amplo vazio.
- **Comparação dos 4 candidatos** (`rodada-3/comparacao-sala.png`): `cubo` (`4,17 m`, R2) esmaga as vitrines; `menor` (`9,34 m`, `H = 12,8 m`) deixa a janela quase toda cortada (`4%` em 1440) e o topo fora do quadro; `planta` (`9,66 m`, `H = 5,71 m`) funciona bem mas expande `2,3×` e fica mais achatada; **`mista`** preserva o caráter cúbico grandioso de galeria contemporânea com expansão mais suave.

![Comparação dos 4 modos de sala com e sem vitrines](rodada-3/comparacao-sala.png)

## Decisões da Rodada 3 (Luz do sol de verdade)

- **Base única física (B e C removidas)**: nada de letra desenhada no piso ou máscaras da splash misturadas ao Quarto. Em `t = 0` mantém `0%` pixelmatch com a splash; entre `0,16 s` e `0,72 s` mistura continuamente para um **único shader de luz** compartilhado por piso, paredes do fundo, batentes, lintéis, topo, faces internas de W/R e pedestais das vitrines:
  - **Sol direcional quente** (`az = 51°`, `el = 41°`, `N·L` contínuo, sem corte binário);
  - **Luz do céu fria pelo topo aberto** via integral de contorno analítica exata (Lambert/Arvo) do retângulo do teto em `y = +0,5` — mais forte no topo das paredes e no centro do piso, caindo nos cantos e na base;
  - **Rebatimento quente do piso iluminado** (fator de forma analítico do piso) aquecendo o terço inferior das paredes e faces voltadas para baixo (lintéis/verga da janela);
  - **Oclusão de contato curta e suave** nos encontros de planos (respeitando a soleira da porta) + micro-dither sub-LSB anti-banding, sem textura, sem ruído e sem pós-processamento.
- **PCSS sem granulado + `?borda=dura`**: busca de oclusores em 12 amostras fixas + filtro de 24 amostras ponderadas via `textureLod(..., 0.0)` (zero ruído e zero aviso WebGL) com early-out para áreas de sol pleno e umbra. Penumbra medida em topo `1024²`: **`4,5 px` perto → `18,0 px` longe (`4,0×`)**; em `?borda=dura`: **`1,5 px → 1,5 px`**.
- **Projetor fino invisível (`?projetor=fino` padrão vs `?projetor=espesso`)**: malhas reais de `w.svg` e `r.svg` na `layer 1` (só `shadowMap`, zero custo no pass principal), afinando suavemente de `0,135` para `0,020 u` no plano interno das paredes (`0,48..1,12 s`). Eleva o sol direto no piso de `36,2%` para **`50,6%`** (`1440×900`) e **`59,2%`** (`390×844`), abrindo as **4 manchas nomeadas** (2 vales do W, furo do R e vão sob o R) e deixando as duas paredes do fundo com leitura distinta (`Δ = 7,9–9,8 sRGB`).
- **Defeitos da rodada 2 corrigidos**:
  - Salto de luminância em `t ≈ 0,70 s` eliminado: gate 60 Hz (`0..1,5 s`, limite `≤ 6 sRGB/quadro`) mede `4,48 sRGB` (parede esq.), `3,07 sRGB` (parede dir.) e `5,31 sRGB` (piso) — **PASS**;
  - Pontilhado nas emendas coplanares da face ocre do R e do topo branco em `t = 0,75 s` eliminado com selos de `polygonOffset` negativo (`t > 0,018 s`, preservando `0%` em `t = 0`).

![Comparação das 4 versões de luz](rodada-3/comparacao-luz.png)

## Parâmetros finais (Padrão: `mista` · `macia` · `fino`)

| Parâmetro | Valor | Observação |
|---|---|---|
| Duração / espera / pular | `1,5 s` / `0,4 s` / `0,24 s` | Reduzido esmaece em `0,26 s` sem mover câmera |
| Sala (`mista`) | `E = 0,65 u`, `h_olhos = 0,215 u` | Piso `10,27×10,27 m`, pé-direito `7,44 m` (`1 u = 7,44 m`) |
| Pouso / Folga / Pitch / FOV | `(0,270; -0,285; 0,270)` · `0,095 u` · `-6°` · `65°/78°` | Yaw `45°` e Roll `0°` constantes; folga mín. `0,0945 u` |
| Sol splash → Sol final | `(-0,335; 1; 0,26)` → `az 51°, el 41°` | SLERP geodésico; `N·L` paredes `0,475` (esq) vs `0,587` (dir) |
| PCSS / Projetor fino | `tan θ = 0,0155`, `maxUV = 0,0088` · `esp = 0,020 u` | Penumbra `4,5 → 18,0 px` (`4×`); `50,6% / 59,2%` piso ao sol |
| Custo por quadro | `1,3 ms` (`1440×900`) · `8,4 ms` (`390×844 dpr3 CPU 4×`) | Diferença PCSS vs `borda=dura`: `+0,1` a `+0,4 ms` |

## Comparativo dos 4 modos de sala e 4 versões de luz (`t = 1,5 s`)

| Configuração | Piso (m) | Porta / Janela / Topo (1440) | Sol piso (1440 · 390) | Manchas (1440) | Vitrines (1440 · 390) |
|---|---:|---|---:|---|---|
| **Padrão (`mista · macia · fino`)** | **10,27×10,27** | **100% / 100% / sim** | **50,6% · 59,2%** | **4/4** | **4/4 · 4/6** |
| `borda=dura` | 10,27×10,27 | 100% / 100% / sim | 50,6% · 59,2% | 4/4 | 4/4 · 4/6 |
| `projetor=espesso` | 10,27×10,27 | 100% / 100% / sim | 36,2% · 52,3% | 4/4 (R estreito) | 4/4 · 4/6 |
| `sala=cubo` | 4,17×4,17 | 93% / 35% / não | 35,1% · 15,4% | 4/4 | 4/4 (esmagadas) · 1/6 |
| `sala=menor` | 9,34×9,34 | 75% / 4% / não | 37,8% · 13,9% | 4/4 | 4/4 · 4/6 |
| `sala=planta` | 9,66×9,66 | 100% / 100% / sim | 58,7% · 72,6% | 4/4 | 4/4 · 4/6 |

## Três maiores fraquezas visuais (honesto)

1. **Retrato (`390×844`) ainda tem grande área de sombra no primeiro plano inferior**: embora `59,2%` do piso visível receba sol e 3 das 4 manchas entrem no quadro (2 vales do W + borda do furo do R), a metade inferior do celular continua dominada pela sombra do tronco central do W e do R, deixando o vão sob o R fora da margem direita em retrato.
2. **Contraste entre as duas paredes do fundo é sutil na região sem sombra direta (`Δ ≈ 7,9 sRGB`)**: a parede direita recebe a mancha marcante do furo e da perna do R e lê claramente mais clara que a esquerda, mas perto da quina central ambas estão ao sol pleno em ângulos próximos (`az = 51°`), tornando a diferença tonal mais discreta do que em um azimute mais rasante.
3. **Rebatimento do piso é espacialmente uniforme no retângulo do piso**: usa o fator de forma analítico do piso inteiro (ponderado por `L.y`), não o mapa exato de quais regiões do piso estão ao sol, então a base da parede sob uma faixa de sombra recebe quase o mesmo leve aquecimento de bounce que a base adjacente a uma mancha de sol.

## Como rodar

```sh
npm run dev -- --port 4406
# Padrão (mista · macia · fino): http://127.0.0.1:4406/prototipo-p1
# Comparar: ?sala=cubo|menor|planta|mista  ?borda=dura  ?projetor=espesso  ?vitrines  ?camera=topo
node tools/gauntlet/p1-rodada.mjs 3
```
