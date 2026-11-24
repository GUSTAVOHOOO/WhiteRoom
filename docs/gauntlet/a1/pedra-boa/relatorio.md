# Gate low-poly (v0) — Pedra boa (fixture natureza)

- **Veredito:** `PASS`
- **Módulo:** `tools/low-poly/pecas-teste/pedra-boa.mjs`
- **Peça:** `fixture/pedra-boa/01` · tipo `pedra-g` · categoria `natureza` · fechada: `true`
- **Frase mínima:** pedra de campo = base deitada + topo inclinado em bloco único
- **Decisão manual:** base achatada em y=0 e topo cortado em plano inclinado explícito
- **Contagem:** 12 PASS · 0 FAIL · 2 AVISO · 1 HUMANO

| Regra | Status | Medido | Limite |
|---|---|---|---|
| Contrato e Regra 18 (ficha da peça) | **PASS** | pedra-g (natureza) | id, tipo válido, categoria, fraseMinima, decisaoManual, paleta, criarPeca |
| Orçamento de triângulos, chamadas de desenho e degenerados (6.2) | **PASS** | 38 tris, 1 draw call(s), 0 degenerado(s) | 24–60 tris (pedra-g); ≤ 25 draw calls; 0 degenerados |
| Soldagem, fendas (bordas), não-manifold e orientação de faces | **PASS** | 0 borda(s), 0 não-manifold, 0 winding inconsistente, 0 casca(s) invertida(s), 30 facetas | 0 bordas (fechada); 0 não-manifold; 0 winding inconsistente; 0 cascas com volume negativo |
| Sombreamento facetado em natureza (Regra 3) | **PASS** | todas as malhas com flatShading ou normais iguais à normal da face | flatShading=true ou normais de vértice alinhadas à normal da face (< 3°) |
| Ângulos entre facetas vizinhas (Regra 4) | **PASS** | 0.0% em 3°–12°; mediana 34.1° (49 arestas) | ≤ 5% em 3°–12°; mediana 20–45° |
| Distribuição G/M/P (60/30/10) e razão maior/menor (Regra 5) | **AVISO** | G/M/P 57.7/42.3/0.0%; razão 13.14x (30 facetas) | 60/30/10% em AVISO até A5; razão ≥ 2.5x (FAIL em natureza com ≥ 24 facetas) |
| Contagem de cores-base, famílias e degraus (Regra 7) | **PASS** | 17 cores-base, 5 famílias | 5–7 famílias × 3 degraus; ≤ 24 cores-base |
| ΔL e Δmatiz entre degraus (Regra 8) | **PASS** | 10 pares dentro da faixa | ΔL 0.06–0.12; Δmatiz 6–20° (AVISO se croma < 0.01) |
| Luminosidade OKLCH dos materiais (Regra 11) | **PASS** | L em [0.389, 0.821] (0 violação/ões) | 0.28 ≤ L ≤ 0.94 (salvo exceção declarada: fresta, tela, nucleo-luz) |
| Variação por face em grupos de 2–4 faces (Regra 9) | **PASS** | ΔL≤0.0293, ΔH≤6.15°, 5 ilhas (unitárias: 0.0%, mediana=6) | ΔL ±0.02–0.035; ΔH ±4–8°; grupos 2–4 faces (unitárias ≤ 35%) |
| ΔE OKLab entre faces vizinhas — modelo Anexo A (Regra 10) | **AVISO** | claro: 66.7% ≥ 0,02 (mediana 0.0227); sombra: 92.9% ≥ 0,015 (mediana 0.0475) | ≥ 0.02 (claro) e ≥ 0.015 (sombra) em ≥ 90% das arestas |
| Silhueta (preenchimento, componentes) e detalhe mínimo ≥ 0,5% H (Regra 6) | **PASS** | frente Quarto: 8.7% preenchida, 1 comp.; menor detalhe sub-malha=30.64% H, faceta=10.09% H | preenchimento ≥ 0.5%; nenhum detalhe < 0.5% H |
| Reconhecimento da silhueta em preto em 3 ângulos (Regras 2 e 19) | **HUMANO** | 12 vistas geradas (Quarto e Aproximação, desktop e celular) | 4 de 5 pessoas descrevem o assunto em preto chapado |
| Sem contorno (Line*), textura (map), gradiente ou transparência não declarada (Regra 1) | **PASS** | 0 violações | 0 violações (exceções permitidas: texto-vetorial, tela-pixel) |
| Determinismo e independência de ordem (Regra 15) | **PASS** | buffers idênticos em 2 execuções e independentes da ordem | 0 divergências; sem MathUtils.seededRandom global nem Math.random() |

## Histograma de ângulos entre facetas

| Faixa | Arestas |
|---|---|
| 0°–3° | 0 |
| 3°–12° | 0 |
| 12°–20° | 4 |
| 20°–30° | 14 |
| 30°–45° | 18 |
| 45°–60° | 8 |
| 60°–90° | 5 |
| 90°–180° | 0 |

## Silhuetas geradas

| Câmera | Tela | Quadro (px) | Ângulo | Preenchimento | Componentes | Caixa (px / % H) | Arquivo |
|---|---|---|---|---|---|---|---|
| quarto | desktop | 264×240 | frente | 8.7% | 1 | 99×72 px (41.3×30.0%) | `silhueta-quarto-desktop-frente.png` |
| quarto | desktop | 264×240 | tres-quartos | 8.6% | 1 | 101×73 px (42.1×30.4%) | `silhueta-quarto-desktop-tres-quartos.png` |
| quarto | desktop | 264×240 | lateral | 8.0% | 1 | 94×73 px (39.2×30.4%) | `silhueta-quarto-desktop-lateral.png` |
| quarto | celular | 132×120 | frente | 8.6% | 1 | 49×36 px (40.8×30.0%) | `silhueta-quarto-celular-frente.png` |
| quarto | celular | 132×120 | tres-quartos | 8.6% | 1 | 50×37 px (41.7×30.8%) | `silhueta-quarto-celular-tres-quartos.png` |
| quarto | celular | 132×120 | lateral | 8.1% | 1 | 47×37 px (39.2×30.8%) | `silhueta-quarto-celular-lateral.png` |
| aproximacao | desktop | 825×750 | frente | 8.7% | 1 | 310×224 px (41.3×29.9%) | `silhueta-aproximacao-desktop-frente.png` |
| aproximacao | desktop | 825×750 | tres-quartos | 8.6% | 1 | 313×230 px (41.7×30.7%) | `silhueta-aproximacao-desktop-tres-quartos.png` |
| aproximacao | desktop | 825×750 | lateral | 8.1% | 1 | 295×228 px (39.3×30.4%) | `silhueta-aproximacao-desktop-lateral.png` |
| aproximacao | celular | 341×310 | frente | 8.7% | 1 | 127×93 px (41.0×30.0%) | `silhueta-aproximacao-celular-frente.png` |
| aproximacao | celular | 341×310 | tres-quartos | 8.6% | 1 | 129×95 px (41.6×30.6%) | `silhueta-aproximacao-celular-tres-quartos.png` |
| aproximacao | celular | 341×310 | lateral | 8.1% | 1 | 121×94 px (39.0×30.3%) | `silhueta-aproximacao-celular-lateral.png` |
