# Q3 — Kit de Vitrines no Quarto (Rodada 2)

Ajustes solicitados em `briefing-r2.md`, preservando intactos os blocos, a composição C, a luz própria e o vidro aprovados na Rodada 1.

## Tabela PASS / FAIL (`node tools/gauntlet/q3-rodada.mjs 2`)

| Critério | Status | Medida |
|---|---|---|
| `checkBuildConsole` | **PASS** | `astro check` 0 erros · `astro build` OK · 0 erros/avisos WebGL |
| `visibilidadeChegada` | **PASS** | 1440×900: TF 221,6 px · PDE 173,3 px · Clipes 143,5 px · SETAC² 141,1 px · ocl 4,5% · pass 1,42/1,42 m · W/R 63,8% · 390×844: TF 160,4 px inteira, ocl 0,0% |
| `luminanciaVitrines` | **PASS** | TF 193,20 · SETAC² 189,77 · Clipes 182,70 · PDE 178,27 sRGB · spread 7,73% (≤ 12%) · 0% estourado |
| `semManchasForaVitrines` | **PASS** | 0,0000% pixels alterados fora das Vitrines e sombras (vs `&vazio`) |
| `custoChamadasEMs` | **PASS** | 0 = 14 dc / 0,16 ms · 4 = 42 dc / 0,39 ms · 7 = 60 dc / 0,39 ms |
| `entradaT0ESemInterpenetracao` | **PASS** | `t = 0`: 0,0000% em paisagem e retrato nos 2 modos · 26 passos (0,06 s): interpenetração 0 m |
| `zeroCompilacoes09a16` | **PASS** | **0 `compileShader` / 0 `linkProgram` / 0 novos `programs`** de 0,9 a 1,6 s em `sobem` e `esmaecem` (paisagem e retrato) |
| `telemetriaSobDemanda` | **PASS** | `vitrines/telemetria` em `import()` só com `?quarto`; sabotagens removidas do produto |
| `poseParadaEMemoria20x` | **PASS** | 0 draws/s parada · 0 shadow passes em 5 redesenhos · 20 ciclos: geom 43→43, tex 7→7, prog 15→15 |
| `sabotagensReprovaram` | **PASS** | semSombra (+13,41 sRGB) · 3cm (7,92%) · luz3x (p99 255) · atras (ocl 100%) · **`needsUpdate` em 1,4 s (+2 sh / +1 lk / +1 prog)** |
| `nomesEmHtml` | **PASS** | `<nav data-quarto-obras>` sincronizado apenas quando a lista muda |
| `artefatosAte8Mb` | **PASS** | 6,09 MB (≤ 8 MB), incluindo 4 folhas densas 0,06 s e `comparar-entrada.png` |

## Bytes do módulo do Quarto (gzip nível 9)

| Artefato (`dist/_astro/`) | Rodada 1 (antes) | Rodada 2 (depois) | Delta |
|---|---:|---:|---:|
| `modo-quarto.*.js` (produto) | 43.630 B gz (135.571 B raw) | **40.446 B gz** (126.475 B raw) | **-3.184 B gz** (-9.096 B raw) |
| `telemetria.*.js` (lazy só com `?quarto`) | incluso no `modo-quarto` | **5.468 B gz** (13.355 B raw) | fora do produto |

## Recomendação de modo de entrada: **`sobem`** (`?vitrines=sobem`)

Recomendo **`sobem`** (da porta/fundo para o visitante, em `inOut`, prontas até `1,46 s`, com o Passaporte pousando por último entre `1,28` e `1,46 s`) por quatro razões visíveis lado a lado em [`comparar-entrada.png`](comparar-entrada.png):
1. **Solidez arquitetônica sem fantasmas:** as Vitrines emergem opacas do plano do piso (`discard` limpo em `y = -0,5`), preservando proporções rígidas e linguagem de museu, sem o aspecto translúcido/holográfico do `esmaecem` entre `1,02` e `1,26 s`.
2. **Sombra fisicamente coerente:** como a parte abaixo do piso fica atrás dele para o sol, a sombra 4-MSM cresce organicamente junto com cada peça em vez de aparecer inteira no chão antes do pedestal existir.
3. **Coreografia guiando o olho até a TraceFarm:** subir em onda da porta (`SETAC² → Clipes → PDE → TraceFarm`) acompanha a expansão das Paredes do fundo e culmina na TraceFarm em primeiro plano coroada pelo pouso final do Passaporte.
4. **Custo menor em repouso:** todas as superfícies sólidas permanecem `transparent: false` o tempo todo (zero overdraw de mistura alfa e zero recompilação de shader).
