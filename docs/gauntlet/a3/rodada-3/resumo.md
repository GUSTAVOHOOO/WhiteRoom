# Resumo do Gate A3 — Rodada 3

Veredito geral: **PASS** · Total de arquivos: **2.01 MB** (limite 8 MB).

## Tabela PASS/FAIL
| Critério | Status | Medido |
|---|---|---|
| astro check (0 erros) | **PASS** | exit 0 |
| astro build (0 erros) | **PASS** | exit 0 |
| Regras de código (sem Math.random, Line*, texturas, transmission) | **PASS** | 0 violações |
| Alturas da tabela (erro <= 2%) | **PASS** | 13/13 ok |
| Vão livre do Passaporte (8% H ± 2%) | **PASS** | 8.00% H (erro 0%) |
| Todas as peças dentro do vidro | **PASS** | 0 fora |
| Peças assentadas no terreno e terreno na base | **PASS** | 13/13 ok |
| Colmeias sem colisão com outras peças | **PASS** | 0 colisões |
| Sem interpenetração entre sólidos diferentes (tri×tri) | **PASS** | 0 violações (26 sólidos) |
| Continuidade da trilha (1%: Δy<=3%H, giro<=12°, Δlarg<=5%, fresta<=0,3%H) | **PASS** | Δy=2.5%H, giro=5.37°, Δlarg=0.51%, fresta=0.12%H |
| Zero z-fighting (faces coplanares < 0,05% H sobrepostas) | **PASS** | 0 conflitos |
| Orçamento Mini-mundo (<= 20k tris, <= 25 draw calls) | **PASS** | 9714 tris / 24 calls |
| analisarGeometria em cada peça (0 degen, 0 inv, 0 fendas) | **PASS** | 13/13 peças ok |
| Determinismo de buffers e 2 carregamentos idênticos | **PASS** | hash=1dcad195, diff=0px |
| Trilha 48 seções (>=80% larg em >=90%, 0 interrup) | **PASS** | 44/48 (91.67%, média 96.02%, interrup=0) |
| Cor capa Passaporte vs #27553b (ΔE OKLab <= 0,05) | **PASS** | ΔE=0.0192 (rgb 41,79,57) |
| Base branca (frente L >= 0,90 e topo > frente) | **PASS** | frente L=0.9111, topo L=0.9887 |
| Regressão de cor vs Rodada 2 (4 vistas, ΔE μ<=0,01 e p99<=0,03) | **PASS** | quadro μ<=0.00138, p99<=0.015 (cena μ<=0.00611) |
| Fração de #FFE100 (<= 10%) | **PASS** | 1.8% |
| Interrupção da câmera sem salto | **PASS** | salto=0.0429m |
| Mobile 390×844 sem corte lateral | **PASS** | inteira na largura |
| Console sem erros nem avisos | **PASS** | 0 erros, 0 avisos |
| Prova de sabotagem (7/7 reprovam no gate) | **PASS** | altura, faceInv, flutua, interp, continuidade, zFight, sombraVSM = 7/7 FAIL |
| Tamanho total da rodada <= 8 MB | **PASS** | 2.01 MB |

## Geometria por peça (`analisarGeometria`)
| Peça | Categoria | Tris | Calls | Degen | Winding | Cascas inv | Fendas | Não-manifold | Status |
|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| terreno | natureza | 360 | 2 | 0 | 0 | 0 | 0 | 0 | **PASS** |
| agua | natureza | 48 | 1 | 0 | 0 | 0 | 0 | 0 | **PASS** |
| trilha-solo | natureza | 1792 | 4 | 0 | 0 | 0 | 0 | 0 | **PASS** |
| marcos-lote | fabricado | 396 | 1 | 0 | 0 | 0 | 0 | 0 | **PASS** |
| arvore | natureza | 328 | 1 | 0 | 0 | 0 | 0 | 0 | **PASS** |
| colmeia | fabricado | 616 | 1 | 0 | 0 | 0 | 0 | 0 | **PASS** |
| abrigo | fabricado | 1188 | 3 | 0 | 0 | 0 | 0 | 0 | **PASS** |
| pedra-grande | natureza | 38 | 1 | 0 | 0 | 0 | 0 | 0 | **PASS** |
| vegetacao | natureza | 1044 | 1 | 0 | 0 | 0 | 0 | 0 | **PASS** |
| passaporte | fabricado | 1288 | 1 | 0 | 0 | 0 | 0 | 0 | **PASS** |
| base-compacta | fabricado | 124 | 1 | 0 | 0 | 0 | 0 | 0 | **PASS** |
| vidro-arestas | fabricado | 528 | 1 | 0 | 0 | 0 | 0 | 0 | **PASS** |
| degrau | fabricado | 44 | 1 | 0 | 0 | 0 | 0 | 0 | **PASS** |

## Alturas da tabela (tolerância <= 2%)
| Medida | Esperado (% H) | Medido (% H) | Erro (%) | Status |
|---|---:|---:|---:|---|
| colmeia-regua | 13.00% | 13.00% | 0.000% | **PASS** |
| abrigo-casa-do-mel | 26.00% | 26.00% | 0.000% | **PASS** |
| arvore-ipe | 58.00% | 58.00% | 0.000% | **PASS** |
| pedra-grande | 8.00% | 8.00% | 0.000% | **PASS** |
| degrau | 3.00% | 3.00% | 0.000% | **PASS** |
| passaporte-altura | 34.00% | 34.00% | 0.000% | **PASS** |
| passaporte-largura | 24.00% | 24.00% | 0.000% | **PASS** |
| base-compacta | 12.00% | 12.00% | 0.000% | **PASS** |
| vidro-altura | 100.00% | 100.00% | 0.000% | **PASS** |
| vidro-largura | 110.00% | 110.55% | 0.500% | **PASS** |
| vidro-profundidade | 85.00% | 85.55% | 0.647% | **PASS** |
| terreno-patamar3 | 38.00% | 38.00% | 0.000% | **PASS** |
| passaporte-espessura-lombada | 4.50% | 4.50% | 0.000% | **PASS** |

## Projeções de câmera (em pixels CSS)
- **Aproximação 1440×900 (giro 12°):** H = 382.0 px · conjunto = 594.4×765.9 px (margem sup 90.7 px, inf 43.4 px)
- **Perto 1440×900:** H = 621.7 px (69.1% da altura da tela)
- **Quarto 3,7m base baixa:** H = 192.2 px · passaporte = 57.0×75.7 px
- **Quarto 3,7m base alta:** H = 199.9 px · passaporte = 58.1×81.7 px
- **Quarto 6,6m base baixa:** H = 110.3 px · passaporte = 31.6×42.2 px
- **Quarto 6,6m base alta:** H = 112.7 px · passaporte = 32.0×44.1 px
- **Mobile 390×844 aproximação:** H = 232.9 px · X ∈ [9.7, 357.0]

## Contatos permitidos no teste de interpenetração
| Par | Justificativa |
|---|---|
| `terreno-solo` × `base-compacta` | terreno assenta sobre o topo da base branca (y = yTopoBase) |
| `vidro-arestas` × `base-compacta` | moldura do vidro apoia no topo da base branca |
| `terreno-solo` × `arvore-ipe` | base do tronco do ipê assenta no Patamar 2 |
| `terreno-solo` × `abrigo-estrutura` | pilares da Casa do Mel assentam no Patamar 3 |
| `terreno-solo` × `colmeia-*` | pés dos cavaletes das colmeias assentam no solo |
| `terreno-solo` × `pedra-*` | base plana das pedras Noguchi assenta no solo |
| `terreno-solo` × `vegetacao-apoio` | base da vegetação de apoio assenta no solo |
| `terreno-solo` × `marcos-lote` | sapatas dos marcos de lote assentam no solo |
| `abrigo-estrutura` × `abrigo-telhado` | montantes da fresta apoiam o forro da cobertura da Casa do Mel |
| `abrigo-estrutura` × `abrigo-janela-luz` | plano luminoso encaixa na moldura da janela da Casa do Mel |

## Regressão de cor vs Rodada 2 (1440×900, fora da máscara intencional)
Prancha de máscara, diferença e sabotagem VSM: `docs/gauntlet/a3/rodada-3/regressao-cor.png`.
| Vista | Máscara (% quadro) | Quadro μ ΔE (<=0,01) | Quadro p99 ΔE (<=0,03) | Cena μ ΔE (<=0,01) | Cena p99 ΔE | Status |
|---|---:|---:|---:|---:|---:|---|
| Aproximação · Cor | 7.48% | 0.00062 | 0.00760 | 0.00590 | 0.07490 | **PASS** |
| Aproximação · Cinza | 7.48% | 0.00054 | 0.01060 | 0.00510 | 0.10300 | **PASS** |
| Perto · Cor | 17.05% | 0.00138 | 0.01430 | 0.00611 | 0.05560 | **PASS** |
| Perto · Cinza | 17.05% | 0.00095 | 0.01500 | 0.00422 | 0.03640 | **PASS** |

## Prova de que o gate reprova (sabotagens controladas)
| Sabotagem | Mutação aplicada | Resultado da função do gate | Gate pegou? |
|---|---|---|---|
| Altura | Casa do Mel escalada em +8% no eixo Y | **FAIL** (erro 8% > 2%) | SIM |
| Face invertida | Winding invertido (v1↔v2) no triângulo 0 da pedra | **FAIL** (windingInconsistente=3) | SIM |
| Colmeia flutuando | Colmeia-1 elevada em +4% H acima do terreno | **FAIL** (erro=0.042 m > tol) | SIM |
| Interpenetração | Copa intrusa inserida atravessando o telhado da Casa do Mel | **FAIL** (abrigo-estrutura × arvore-sabotada, abrigo-telhado × arvore-sabotada) | SIM |
| Continuidade da trilha | Escada 2 deslocada em +2% H abrindo fresta na emenda | **FAIL** (fresta=16.8% H > 0,3% H) | SIM |
| Z-fighting | Placa coplanar a 0,01% H sobreposta ao Patamar 2 | **FAIL** (terreno-solo × patamar-coplanar-sabotado 16.07cm²) | SIM |
| Sombra VSM (R3a) | `?sombra=vsm` (`VSMShadowMap` onde `vidro-topo-sombra` projeta sombra) | **FAIL** (4/4 vistas FAIL; quadro p99=0.1878 > 0,03; cena μ=0.0402 > 0,01) | SIM |

