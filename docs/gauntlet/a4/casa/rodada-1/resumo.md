# Gate A4 — Casa do Mel (Rodada 1)

- **Gate da peça:** `PASS` · Tamanho da pasta: **0.90 MB** (limite 3,00 MB)
- **Gate low-poly v0 (`tools/low-poly/gate.mjs`):** `FAIL` (11 PASS · 1 FAIL · 2 AVISO · 1 HUMANO)

## Critérios da peça
| Critério | Status | Medido |
|---|---|---|
| astro check (0 erros) | **PASS** | exit 0 |
| astro build (0 erros) | **PASS** | exit 0 |
| Console sem erros nem avisos | **PASS** | 0 erros, 0 avisos, 0 pageErrors |
| Regras de código em abrigo.ts | **PASS** | 0 violações |
| Triângulos (300–900), chamadas (1–2) e 0 degenerados | **PASS** | 356 tris, 2 calls, 0 degen |
| Topologia fechada (0 bordas, 0 inv, 0 não-manifold) | **PASS** | 0 bordas, 0 não-manifold, 0 winding, 0 cascas inv |
| Altura e caixa declaradas (<= 0,5%) | **PASS** | largura=32.00%H (0%); altura=26.00%H (0%); profundidade=23.95%H (0.215%) |
| Fresta ventilada contínua aberta | **PASS** | frente=65.4%, lateral=81.0% |
| Telhado único plano e beiral de espessura constante | **PASS** | desvio=0.000%H, minCanto=2.09%H, Δ=0.040%H |
| Folgas vidro e copa do ipê (>= 2% H) | **PASS** | vidro=6.50%H, ipê=24.83%H |
| Interpenetração Vitrine inteira (0 violações) | **PASS** | 0 violações em 25 sólidos |
| Regressão de cor vs A3 R3 (só área da Casa + sombra) | **PASS** | aproximacao-cor: μ=0.00032/p99=0.00832; aproximacao-cinza: μ=0.00053/p99=0.01008; perto-cor: μ=0.00067/p99=0.01182; perto-cinza: μ=0.00092/p99=0.01239 |
| Determinismo (2 execuções + 2 carregamentos idênticos) | **PASS** | hash=8b8ea8fe96edd06b, diff=0px |
| Sabotagens (fresta fechada; canto telhado -2% H) | **PASS** | fresta=FAIL, canto=FAIL |
| Tamanho total da rodada (<= 3 MB) | **PASS** | 0.90 MB |

## Regras de `tools/low-poly/gate.mjs` (v0)
| Regra | Status | Medido | Limite |
|---|---|---|---|
| Contrato e Regra 18 (ficha da peça) | **PASS** | construcao-pequena (fabricado) | id, tipo válido, categoria, fraseMinima, decisaoManual, paleta, criarPeca |
| Orçamento de triângulos, chamadas de desenho e degenerados (6.2) | **PASS** | 356 tris, 2 draw call(s), 0 degenerado(s) | 300–900 tris (construcao-pequena); ≤ 25 draw calls; 0 degenerados |
| Soldagem, fendas (bordas), não-manifold e orientação de faces | **PASS** | 0 borda(s), 0 não-manifold, 0 winding inconsistente, 0 casca(s) invertida(s), 178 facetas | 0 bordas (fechada); 0 não-manifold; 0 winding inconsistente; 0 cascas com volume negativo |
| Sombreamento facetado em natureza (Regra 3) | **PASS** | não aplicável a fabricado (Regra 3: fabricado é liso com 1 chanfro) | fabricado não exige flatShading |
| Ângulos entre facetas vizinhas (Regra 4) | **PASS** | 0.0% em 3°–12°; mediana 90.0° (356 arestas) | ≤ 5% em 3°–12° (mediana só para natureza) |
| Distribuição G/M/P (60/30/10) e razão maior/menor (Regra 5) | **AVISO** | G/M/P 79.8/6.2/14.0%; razão 2361.65x (178 facetas) | 60/30/10% em AVISO até A5; razão ≥ 2.5x (FAIL em natureza com ≥ 24 facetas) |
| Contagem de cores-base, famílias e degraus (Regra 7) | **PASS** | 20 cores-base, 6 famílias | 5–7 famílias × 3 degraus; ≤ 24 cores-base |
| ΔL e Δmatiz entre degraus (Regra 8) | **PASS** | 12 pares dentro da faixa | ΔL 0.06–0.12; Δmatiz 6–20° (AVISO se croma < 0.01) |
| Luminosidade OKLCH dos materiais (Regra 11) | **PASS** | L em [0.320, 0.967] (0 violação/ões) | 0.28 ≤ L ≤ 0.94 (salvo exceção declarada: fresta, tela, nucleo-luz) |
| Variação por face em grupos de 2–4 faces (Regra 9) | **FAIL** | ΔL≤0.1072, ΔH≤8.92°, 27 ilhas (unitárias: 0.0%, mediana=6) | ΔL ±0.02–0.035; ΔH ±4–8°; grupos 2–4 faces (unitárias ≤ 35%) |
| ΔE OKLab entre faces vizinhas — modelo Anexo A (Regra 10) | **AVISO** | claro: 94.2% ≥ 0,02 (mediana 0.0814); sombra: 66.7% ≥ 0,015 (mediana 0.128) | ≥ 0.02 (claro) e ≥ 0.015 (sombra) em ≥ 90% das arestas |
| Silhueta (preenchimento, componentes) e detalhe mínimo ≥ 0,5% H (Regra 6) | **PASS** | frente Quarto: 7.7% preenchida, 1 comp.; menor detalhe sub-malha=7.93% H, faceta=0.60% H | preenchimento ≥ 0.5%; nenhum detalhe < 0.5% H |
| Reconhecimento da silhueta em preto em 3 ângulos (Regras 2 e 19) | **HUMANO** | 12 vistas geradas (Quarto e Aproximação, desktop e celular) | 4 de 5 pessoas descrevem o assunto em preto chapado |
| Sem contorno (Line*), textura (map), gradiente ou transparência não declarada (Regra 1) | **PASS** | 0 violações | 0 violações (exceções permitidas: texto-vetorial, tela-pixel) |
| Determinismo e independência de ordem (Regra 15) | **PASS** | buffers idênticos em 2 execuções e independentes da ordem | 0 divergências; sem MathUtils.seededRandom global nem Math.random() |
