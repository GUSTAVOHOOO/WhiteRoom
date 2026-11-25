# Gate low-poly (v0) — Colmeia Langstroth (TraceFarm)

- **Veredito:** `FAIL`
- **Módulo:** `node_modules/.cache/a4-colmeia-R2blBz/colmeia-bundle.mjs`
- **Peça:** `tracefarm/colmeia/01` · tipo `colmeia` · categoria `fabricado` · fechada: `true`
- **Frase mínima:** colmeia = cavalete fino + fundo com pista de alvado + ninho alto + melgueira baixa + tampa plana
- **Decisão manual:** dobra de papel em bisel único na quina superior frontal do ninho, puxador rebaixado real, fenda escura do alvado cortada na base do ninho com sombra própria, pequenos desencontros de montagem manual entre caixas e chanfro seletivo onde a luz pega mantendo secas as pernas do cavalete
- **Contagem:** 12 PASS · 1 FAIL · 1 AVISO · 1 HUMANO

| Regra | Status | Medido | Limite |
|---|---|---|---|
| Contrato e Regra 18 (ficha da peça) | **PASS** | colmeia (fabricado) | id, tipo válido, categoria, fraseMinima, decisaoManual, paleta, criarPeca |
| Orçamento de triângulos, chamadas de desenho e degenerados (6.2) | **FAIL** | 252 tris, 1 draw call(s), 0 degenerado(s) | 60–140 tris (colmeia); ≤ 25 draw calls; 0 degenerados |
| Soldagem, fendas (bordas), não-manifold e orientação de faces | **PASS** | 0 borda(s), 0 não-manifold, 0 winding inconsistente, 0 casca(s) invertida(s), 117 facetas | 0 bordas (fechada); 0 não-manifold; 0 winding inconsistente; 0 cascas com volume negativo |
| Sombreamento facetado em natureza (Regra 3) | **PASS** | não aplicável a fabricado (Regra 3: fabricado é liso com 1 chanfro) | fabricado não exige flatShading |
| Ângulos entre facetas vizinhas (Regra 4) | **PASS** | 0.0% em 3°–12°; mediana 63.2° (241 arestas) | ≤ 5% em 3°–12° (mediana só para natureza) |
| Distribuição G/M/P (60/30/10) e razão maior/menor (Regra 5) | **PASS** | G/M/P 61.2/15.1/23.7%; razão 839.13x (117 facetas) | 60/30/10% em AVISO até A5; razão ≥ 2.5x (FAIL em natureza com ≥ 24 facetas) |
| Contagem de cores-base, famílias e degraus (Regra 7) | **PASS** | 20 cores-base, 6 famílias | 5–7 famílias × 3 degraus; ≤ 24 cores-base |
| ΔL e Δmatiz entre degraus (Regra 8) | **PASS** | 12 pares dentro da faixa | ΔL 0.06–0.12; Δmatiz 6–20° (AVISO se croma < 0.01) |
| Luminosidade OKLCH dos materiais (Regra 11) | **PASS** | L em [0.320, 0.907] (0 violação/ões) | 0.28 ≤ L ≤ 0.94 (salvo exceção declarada: fresta, tela, nucleo-luz) |
| Variação por face em grupos de 2–4 faces (Regra 9) | **PASS** | sem variação por face (cor sólida de paleta) | ΔL ±0.02–0.035; ΔH ±4–8°; grupos 2–4 faces (unitárias ≤ 35%) |
| ΔE OKLab entre faces vizinhas — modelo Anexo A (Regra 10) | **AVISO** | claro: 84.9% ≥ 0,02 (mediana 0.0805); sombra: 73.6% ≥ 0,015 (mediana 0.0673) | ≥ 0.02 (claro) e ≥ 0.015 (sombra) em ≥ 90% das arestas |
| Silhueta (preenchimento, componentes) e detalhe mínimo ≥ 0,5% H (Regra 6) | **PASS** | frente Quarto: 1.2% preenchida, 1 comp.; menor detalhe sub-malha=15.63% H, faceta=0.56% H | preenchimento ≥ 0.5%; nenhum detalhe < 0.5% H |
| Reconhecimento da silhueta em preto em 3 ângulos (Regras 2 e 19) | **HUMANO** | 12 vistas geradas (Quarto e Aproximação, desktop e celular) | 4 de 5 pessoas descrevem o assunto em preto chapado |
| Sem contorno (Line*), textura (map), gradiente ou transparência não declarada (Regra 1) | **PASS** | 0 violações | 0 violações (exceções permitidas: texto-vetorial, tela-pixel) |
| Determinismo e independência de ordem (Regra 15) | **PASS** | buffers idênticos em 2 execuções e independentes da ordem | 0 divergências; sem MathUtils.seededRandom global nem Math.random() |

## Histograma de ângulos entre facetas

| Faixa | Arestas |
|---|---|
| 0°–3° | 0 |
| 3°–12° | 0 |
| 12°–20° | 14 |
| 20°–30° | 3 |
| 30°–45° | 49 |
| 45°–60° | 49 |
| 60°–90° | 25 |
| 90°–180° | 101 |

## Silhuetas geradas

| Câmera | Tela | Quadro (px) | Ângulo | Preenchimento | Componentes | Caixa (px / % H) | Arquivo |
|---|---|---|---|---|---|---|---|
| quarto | desktop | 264×240 | frente | 1.2% | 1 | 26×38 px (10.8×15.8%) | `silhueta-quarto-desktop-frente.png` |
| quarto | desktop | 264×240 | tres-quartos | 1.6% | 1 | 37×42 px (15.4×17.5%) | `silhueta-quarto-desktop-tres-quartos.png` |
| quarto | desktop | 264×240 | lateral | 1.3% | 1 | 30×37 px (12.5×15.4%) | `silhueta-quarto-desktop-lateral.png` |
| quarto | celular | 132×120 | frente | 1.2% | 1 | 12×18 px (10.0×15.0%) | `silhueta-quarto-celular-frente.png` |
| quarto | celular | 132×120 | tres-quartos | 1.6% | 1 | 19×20 px (15.8×16.7%) | `silhueta-quarto-celular-tres-quartos.png` |
| quarto | celular | 132×120 | lateral | 1.3% | 1 | 15×18 px (12.5×15.0%) | `silhueta-quarto-celular-lateral.png` |
| aproximacao | desktop | 825×750 | frente | 1.2% | 1 | 81×117 px (10.8×15.6%) | `silhueta-aproximacao-desktop-frente.png` |
| aproximacao | desktop | 825×750 | tres-quartos | 1.6% | 1 | 117×130 px (15.6×17.3%) | `silhueta-aproximacao-desktop-tres-quartos.png` |
| aproximacao | desktop | 825×750 | lateral | 1.3% | 1 | 94×115 px (12.5×15.3%) | `silhueta-aproximacao-desktop-lateral.png` |
| aproximacao | celular | 341×310 | frente | 1.2% | 1 | 33×48 px (10.7×15.5%) | `silhueta-aproximacao-celular-frente.png` |
| aproximacao | celular | 341×310 | tres-quartos | 1.6% | 1 | 48×54 px (15.5×17.4%) | `silhueta-aproximacao-celular-tres-quartos.png` |
| aproximacao | celular | 341×310 | lateral | 1.3% | 1 | 39×47 px (12.6×15.2%) | `silhueta-aproximacao-celular-lateral.png` |
