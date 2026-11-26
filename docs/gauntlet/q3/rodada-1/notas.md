# Q3 — Kit de Vitrines no Quarto (Rodada 1)

Composição C aprovada pelo dono (**Caminho até a porta, com pedestal**: `0,36`, `0,60`, `0,80` e `1,02 m`), 4 Obras de lançamento em blocos cinza escultóricos + 5ª Obra e 2 Vitrines da casa sob `?futuras` (fundo aliviado).

## Tabela PASS / FAIL (`node tools/gauntlet/q3-rodada.mjs 1`)

| Critério | Status | Medida |
|---|---|---|
| `checkBuildConsole` | **PASS** | `astro check` 0 erros · `astro build` OK · 0 erros/avisos WebGL |
| `visibilidadeChegada` | **PASS** | 1440×900: 4 Obras, ocl 4,5%, pass 1,42/1,42 m, porta/janela 100%, W/R 63,8% · 390×844: TF 160,4 px inteira, SETAC² convidando, ocl 0,0% |
| `luminanciaVitrines` | **PASS** | Spread 7,8% (≤ 12%), TraceFarm mais clara (193,36 sRGB), 0% estouro de branco |
| `semManchasForaVitrines` | **PASS** | 0,0000% pixels alterados fora das Vitrines e sombras (vs `&vazio`) |
| `custoChamadasEMs` | **PASS** | 42 chamadas (≤ 60) · +0,10 ms sobre sala vazia (`0,26 → 0,36 ms`) |
| `entradaT0ESemInterpenetracao` | **PASS** | `t = 0`: 0,0000% diff vs `&vazio` · 26 passos (0,06 s): interpenetração 0 m |
| `poseParadaEMemoria20x` | **PASS** | 0 draws/s parada · 0 passes sombra em 5 redesenhos · 20 ciclos: geom 43→43, tex 7→7, prog 15→15 |
| `sabotagensReprovaram` | **PASS** | semSombra (+13,41 sRGB) · 3cm (7,66%) · luz3x (spread 21,96%, p99 255) · atras (ocl 100%) |
| `nomesEmHtml` | **PASS** | `<nav data-quarto-obras>` presente com as Obras ativas |
| `artefatosAte8Mb` | **PASS** | 4,81 MB (≤ 8 MB) |
| `q1VazioRegressao` | **PASS** | `/?quarto&vazio` 0,0000% pixelmatch (limiar 0,0) contra `q1/rodada-1` em 1440×900 e 390×844; splash 0%, contexto único, 60 Hz e memória 20× PASS |

## Altura do vidro e luminância por Obra (1440×900 · 390×844)

| Obra | Pedestal | Vidro 1440×900 | Vidro 390×844 | Lum. sem luz própria | Lum. com luz própria | p99 / estourados |
|---|---:|---:|---:|---:|---:|---:|
| **TraceFarm** | 0,36 m | 221,6 px | 160,4 px (inteira) | 144,29 sRGB | **193,36 sRGB** | 241,4 / 0% |
| **SETAC² 2026** | 1,02 m | 141,1 px | visível (convida) | 189,81 sRGB | 189,81 sRGB | 232,9 / 0% |
| **Clipes** | 0,60 m | 143,5 px | — | 174,30 sRGB | 182,72 sRGB | 231,0 / 0% |
| **PDE Solver Studio** | 0,80 m | 173,3 px | — | 157,19 sRGB | 178,27 sRGB | 229,2 / 0% |

## Custo (1440×900, build de produção)

| Cenário | Chamadas | Triângulos | Mediana (ms/quadro) |
|---|---:|---:|---:|
| **0 Vitrines (`&vazio`)** | 14 | 5.368 | 0,26 ms |
| **4 Vitrines (padrão)** | 42 | 9.504 | 0,36 ms |
| **7 Vitrines (`?futuras`)** | 60 | 10.676 | 0,80 ms |

## Escolha técnica da plaqueta

Optou-se por **textura tipográfica em `CanvasTexture` 1024×256** com mipmaps, filtragem trilinear (`LinearMipmapLinearFilter`) e anisotropia `8×`, aplicada sob o mesmo shader de luz real do Quarto + luz própria da Vitrine (em vez de glifos 3D extrudados). A escolha preserva nitidez completa em dpr 3 inclusive em acentos e sobrescrito (`SETAC² 2026`) ao custo de apenas 2 triângulos e 1 chamada por Vitrine, sem serrilhado de geometria fina em ângulo rasante e sem carregar parser/fonte vetorial pesada. Os nomes também ficam montados em HTML acessível (`<nav data-quarto-obras>`), prontos para a Q6.
