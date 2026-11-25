# Gate low-poly (v0) — Pedra Noguchi (TraceFarm)

- **Veredito:** `FAIL`
- **Módulo:** `node_modules/.cache/a4-pedra-gate/pedra.mjs`
- **Peça:** `tracefarm/pedra-grande-1` · tipo `pedra-g` · categoria `natureza` · fechada: `true`
- **Frase mínima:** pedra = bloco baixo assentado no chão + 1 corte plano inclinado que limpa a face
- **Decisão manual:** malha modelada à mão (16 vértices no conjunto B/A; 11 na pequena) lida diretamente do estudo B em três quartos: massa deitada com apoio largo, 1 corte plano longo em diagonal da ponta esquerda ao alto direito, cintura a ~40% H com facetas alternadas viradas para baixo (leve concavidade real que gera a sombra) e base enterrada 0,3% H sem fresta
- **Contagem:** 12 PASS · 1 FAIL · 1 AVISO · 1 HUMANO

| Regra | Status | Medido | Limite |
|---|---|---|---|
| Contrato e Regra 18 (ficha da peça) | **PASS** | pedra-g (natureza) | id, tipo válido, categoria, fraseMinima, decisaoManual, paleta, criarPeca |
| Orçamento de triângulos, chamadas de desenho e degenerados (6.2) | **PASS** | 28 tris, 1 draw call(s), 0 degenerado(s) | 24–60 tris (pedra-g); ≤ 25 draw calls; 0 degenerados |
| Soldagem, fendas (bordas), não-manifold e orientação de faces | **PASS** | 0 borda(s), 0 não-manifold, 0 winding inconsistente, 0 casca(s) invertida(s), 23 facetas | 0 bordas (fechada); 0 não-manifold; 0 winding inconsistente; 0 cascas com volume negativo |
| Sombreamento facetado em natureza (Regra 3) | **PASS** | todas as malhas com flatShading ou normais iguais à normal da face | flatShading=true ou normais de vértice alinhadas à normal da face (< 3°) |
| Ângulos entre facetas vizinhas (Regra 4) | **FAIL** | 0.0% em 3°–12°; mediana 48.8° (37 arestas) | ≤ 5% em 3°–12°; mediana 20–45° |
| Distribuição G/M/P (60/30/10) e razão maior/menor (Regra 5) | **AVISO** | G/M/P 74.0/26.0/0.0%; razão 6.52x (23 facetas) | 60/30/10% em AVISO até A5; razão ≥ 2.5x (FAIL em natureza com ≥ 24 facetas) |
| Contagem de cores-base, famílias e degraus (Regra 7) | **PASS** | 20 cores-base, 6 famílias | 5–7 famílias × 3 degraus; ≤ 24 cores-base |
| ΔL e Δmatiz entre degraus (Regra 8) | **PASS** | 12 pares dentro da faixa | ΔL 0.06–0.12; Δmatiz 6–20° (AVISO se croma < 0.01) |
| Luminosidade OKLCH dos materiais (Regra 11) | **PASS** | L em [0.320, 0.907] (0 violação/ões) | 0.28 ≤ L ≤ 0.94 (salvo exceção declarada: fresta, tela, nucleo-luz) |
| Variação por face em grupos de 2–4 faces (Regra 9) | **PASS** | ΔL≤0.028, ΔH≤4.6°, 5 ilhas (unitárias: 0.0%, mediana=5) | ΔL ±0.02–0.035; ΔH ±4–8°; grupos 2–4 faces (unitárias ≤ 35%) |
| ΔE OKLab entre faces vizinhas — modelo Anexo A (Regra 10) | **PASS** | claro: 90.9% ≥ 0,02 (mediana 0.0885); sombra: 91.7% ≥ 0,015 (mediana 0.0702) | ≥ 0.02 (claro) e ≥ 0.015 (sombra) em ≥ 90% das arestas |
| Silhueta (preenchimento, componentes) e detalhe mínimo ≥ 0,5% H (Regra 6) | **PASS** | frente Quarto: 0.8% preenchida, 1 comp.; menor detalhe sub-malha=9.61% H, faceta=3.84% H | preenchimento ≥ 0.5%; nenhum detalhe < 0.5% H |
| Reconhecimento da silhueta em preto em 3 ângulos (Regras 2 e 19) | **HUMANO** | 12 vistas geradas (Quarto e Aproximação, desktop e celular) | 4 de 5 pessoas descrevem o assunto em preto chapado |
| Sem contorno (Line*), textura (map), gradiente ou transparência não declarada (Regra 1) | **PASS** | 0 violações | 0 violações (exceções permitidas: texto-vetorial, tela-pixel) |
| Determinismo e independência de ordem (Regra 15) | **PASS** | buffers idênticos em 2 execuções e independentes da ordem | 0 divergências; sem MathUtils.seededRandom global nem Math.random() |

## Histograma de ângulos entre facetas

| Faixa | Arestas |
|---|---|
| 0°–3° | 0 |
| 3°–12° | 0 |
| 12°–20° | 3 |
| 20°–30° | 4 |
| 30°–45° | 10 |
| 45°–60° | 5 |
| 60°–90° | 10 |
| 90°–180° | 5 |

## Silhuetas geradas

| Câmera | Tela | Quadro (px) | Ângulo | Preenchimento | Componentes | Caixa (px / % H) | Arquivo |
|---|---|---|---|---|---|---|---|
| quarto | desktop | 264×240 | frente | 0.8% | 1 | 30×22 px (12.5×9.2%) | `silhueta-quarto-desktop-frente.png` |
| quarto | desktop | 264×240 | tres-quartos | 0.8% | 1 | 32×22 px (13.3×9.2%) | `silhueta-quarto-desktop-tres-quartos.png` |
| quarto | desktop | 264×240 | lateral | 0.5% | 1 | 25×22 px (10.4×9.2%) | `silhueta-quarto-desktop-lateral.png` |
| quarto | celular | 132×120 | frente | 0.8% | 1 | 16×10 px (13.3×8.3%) | `silhueta-quarto-celular-frente.png` |
| quarto | celular | 132×120 | tres-quartos | 0.8% | 1 | 16×11 px (13.3×9.2%) | `silhueta-quarto-celular-tres-quartos.png` |
| quarto | celular | 132×120 | lateral | 0.5% | 1 | 12×12 px (10.0×10.0%) | `silhueta-quarto-celular-lateral.png` |
| aproximacao | desktop | 825×750 | frente | 0.8% | 1 | 96×68 px (12.8×9.1%) | `silhueta-aproximacao-desktop-frente.png` |
| aproximacao | desktop | 825×750 | tres-quartos | 0.8% | 1 | 99×68 px (13.2×9.1%) | `silhueta-aproximacao-desktop-tres-quartos.png` |
| aproximacao | desktop | 825×750 | lateral | 0.5% | 1 | 78×72 px (10.4×9.6%) | `silhueta-aproximacao-desktop-lateral.png` |
| aproximacao | celular | 341×310 | frente | 0.8% | 1 | 39×28 px (12.6×9.0%) | `silhueta-aproximacao-celular-frente.png` |
| aproximacao | celular | 341×310 | tres-quartos | 0.8% | 1 | 41×29 px (13.2×9.3%) | `silhueta-aproximacao-celular-tres-quartos.png` |
| aproximacao | celular | 341×310 | lateral | 0.5% | 1 | 32×29 px (10.3×9.3%) | `silhueta-aproximacao-celular-lateral.png` |
