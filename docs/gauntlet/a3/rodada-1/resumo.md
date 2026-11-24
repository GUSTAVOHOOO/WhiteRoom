# Resumo do Gate A3 — Rodada 1

Veredito geral: **PASS** · Total de arquivos: **1.31 MB** (limite 8 MB).

## Tabela PASS/FAIL
| Critério | Status | Medido |
|---|---|---|
| astro check (0 erros) | **PASS** | exit 0 |
| astro build (0 erros) | **PASS** | exit 0 |
| Regras de código (sem Math.random, Line*, texturas, transmission) | **PASS** | 0 violações |
| Alturas da tabela (erro <= 2%) | **PASS** | 13/13 ok |
| Vão livre do Passaporte (8% H ± 2%) | **PASS** | 8.00% H (erro 0%) |
| Todas as peças dentro do vidro | **PASS** | 0 fora |
| Peças assentadas no terreno e terreno na base | **PASS** | 12/12 ok |
| Colmeias sem colisão com outras peças | **PASS** | 0 colisões |
| Orçamento Mini-mundo (<= 20k tris, <= 25 draw calls) | **PASS** | 8504 tris / 18 calls |
| analisarGeometria em cada peça (0 degen, 0 inv, 0 fendas) | **PASS** | 13/13 peças ok |
| Determinismo de buffers e 2 carregamentos idênticos | **PASS** | hash=79153ef3, diff=0px |
| Trilha visível na aproximação (>= 85%) | **PASS** | 96.91% |
| Fração de #FFE100 (<= 10%, alvo 5–10%) | **PASS** | 4.8% |
| Interrupção da câmera sem salto | **PASS** | salto=0m |
| Mobile 390×844 sem corte lateral | **PASS** | inteira na largura |
| Console sem erros nem avisos | **PASS** | 0 erros, 0 avisos |
| Prova de sabotagem (3/3 reprovam no gate) | **PASS** | altura=FAIL, faceInvertida=FAIL, colmeiaFlutuando=FAIL |
| Tamanho total da rodada <= 8 MB | **PASS** | 1.31 MB |

## Geometria por peça (`analisarGeometria`)
| Peça | Categoria | Tris | Calls | Degen | Winding | Cascas inv | Fendas | Não-manifold | Status |
|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| terreno | natureza | 156 | 1 | 0 | 0 | 0 | 0 | 0 | **PASS** |
| agua | natureza | 58 | 1 | 0 | 0 | 0 | 0 | 0 | **PASS** |
| trilha-solo | natureza | 608 | 1 | 0 | 0 | 0 | 0 | 0 | **PASS** |
| marcos-lote | fabricado | 396 | 1 | 0 | 0 | 0 | 0 | 0 | **PASS** |
| arvore | natureza | 554 | 1 | 0 | 0 | 0 | 0 | 0 | **PASS** |
| colmeia | fabricado | 616 | 1 | 0 | 0 | 0 | 0 | 0 | **PASS** |
| abrigo | fabricado | 1188 | 2 | 0 | 0 | 0 | 0 | 0 | **PASS** |
| pedra-grande | natureza | 38 | 1 | 0 | 0 | 0 | 0 | 0 | **PASS** |
| vegetacao | natureza | 464 | 1 | 0 | 0 | 0 | 0 | 0 | **PASS** |
| passaporte | fabricado | 1848 | 1 | 0 | 0 | 0 | 0 | 0 | **PASS** |
| base-compacta | fabricado | 132 | 1 | 0 | 0 | 0 | 0 | 0 | **PASS** |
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
| passaporte-espessura | 4.50% | 4.50% | 0.000% | **PASS** |
| base-compacta | 12.00% | 12.00% | 0.000% | **PASS** |
| vidro-altura | 100.00% | 100.00% | 0.000% | **PASS** |
| vidro-largura | 110.00% | 110.55% | 0.500% | **PASS** |
| vidro-profundidade | 85.00% | 85.55% | 0.647% | **PASS** |
| terreno-patamar3 | 38.00% | 38.00% | 0.000% | **PASS** |

## Projeções de câmera (em pixels CSS)
- **Aproximação 1440×900 (giro 12°):** H = 381.9 px · conjunto = 592.8×761.9 px (margem sup 84.7 px, inf 53.4 px)
- **Perto 1440×900:** H = 621.7 px (69.1% da altura da tela)
- **Quarto 3,7m base baixa:** H = 192.2 px · passaporte = 56.4×75.0 px
- **Quarto 3,7m base alta:** H = 199.9 px · passaporte = 57.5×80.5 px
- **Quarto 6,6m base baixa:** H = 110.3 px · passaporte = 31.3×41.9 px
- **Quarto 6,6m base alta:** H = 112.7 px · passaporte = 31.7×43.6 px
- **Mobile 390×844 aproximação:** H = 211.5 px · X ∈ [27.3, 343.4]

## Prova de que o gate reprova (sabotagens controladas)
| Sabotagem | Mutação aplicada | Resultado da função do gate | Gate pegou? |
|---|---|---|---|
| Altura | Casa do Mel escalada em +8% no eixo Y | **FAIL** (erro 8% > 2%) | SIM |
| Face invertida | Winding invertido (v1↔v2) no triângulo 0 da pedra | **FAIL** (windingInconsistente=3) | SIM |
| Colmeia flutuando | Colmeia-1 elevada em +4% H acima do terreno | **FAIL** (erro=0.042 m > tol) | SIM |

