# Gate low-poly (v0) — Caixa fabricada com chanfro (fixture fabricado)

- **Veredito:** `PASS`
- **Módulo:** `tools/low-poly/pecas-teste/caixa-fabricada-boa.mjs`
- **Peça:** `fixture/caixa-fabricada-boa/01` · tipo `colmeia` · categoria `fabricado` · fechada: `true`
- **Frase mínima:** módulo fabricado = dois volumes lisos empilhados com chanfro fino de 0,6% H
- **Decisão manual:** tampa superior recuada em degrau com chanfro uniforme de 0,006 H
- **Contagem:** 12 PASS · 0 FAIL · 2 AVISO · 1 HUMANO

| Regra | Status | Medido | Limite |
|---|---|---|---|
| Contrato e Regra 18 (ficha da peça) | **PASS** | colmeia (fabricado) | id, tipo válido, categoria, fraseMinima, decisaoManual, paleta, criarPeca |
| Orçamento de triângulos, chamadas de desenho e degenerados (6.2) | **PASS** | 88 tris, 2 draw call(s), 0 degenerado(s) | 60–140 tris (colmeia); ≤ 25 draw calls; 0 degenerados |
| Soldagem, fendas (bordas), não-manifold e orientação de faces | **PASS** | 0 borda(s), 0 não-manifold, 0 winding inconsistente, 0 casca(s) invertida(s), 52 facetas | 0 bordas (fechada); 0 não-manifold; 0 winding inconsistente; 0 cascas com volume negativo |
| Sombreamento facetado em natureza (Regra 3) | **PASS** | não aplicável a fabricado (Regra 3: fabricado é liso com 1 chanfro) | fabricado não exige flatShading |
| Ângulos entre facetas vizinhas (Regra 4) | **PASS** | 0.0% em 3°–12°; mediana 40.1° (96 arestas) | ≤ 5% em 3°–12° (mediana só para natureza) |
| Distribuição G/M/P (60/30/10) e razão maior/menor (Regra 5) | **AVISO** | G/M/P 83.1/10.0/6.9%; razão 3245.48x (52 facetas) | 60/30/10% em AVISO até A5; razão ≥ 2.5x (FAIL em natureza com ≥ 24 facetas) |
| Contagem de cores-base, famílias e degraus (Regra 7) | **PASS** | 17 cores-base, 5 famílias | 5–7 famílias × 3 degraus; ≤ 24 cores-base |
| ΔL e Δmatiz entre degraus (Regra 8) | **PASS** | 10 pares dentro da faixa | ΔL 0.06–0.12; Δmatiz 6–20° (AVISO se croma < 0.01) |
| Luminosidade OKLCH dos materiais (Regra 11) | **PASS** | L em [0.389, 0.821] (0 violação/ões) | 0.28 ≤ L ≤ 0.94 (salvo exceção declarada: fresta, tela, nucleo-luz) |
| Variação por face em grupos de 2–4 faces (Regra 9) | **PASS** | sem variação por face (cor sólida de paleta) | ΔL ±0.02–0.035; ΔH ±4–8°; grupos 2–4 faces (unitárias ≤ 35%) |
| ΔE OKLab entre faces vizinhas — modelo Anexo A (Regra 10) | **AVISO** | claro: 73.5% ≥ 0,02 (mediana 0.0638); sombra: 83.3% ≥ 0,015 (mediana 0.0312) | ≥ 0.02 (claro) e ≥ 0.015 (sombra) em ≥ 90% das arestas |
| Silhueta (preenchimento, componentes) e detalhe mínimo ≥ 0,5% H (Regra 6) | **PASS** | frente Quarto: 13.9% preenchida, 1 comp.; menor detalhe sub-malha=20.23% H, faceta=0.66% H | preenchimento ≥ 0.5%; nenhum detalhe < 0.5% H |
| Reconhecimento da silhueta em preto em 3 ângulos (Regras 2 e 19) | **HUMANO** | 12 vistas geradas (Quarto e Aproximação, desktop e celular) | 4 de 5 pessoas descrevem o assunto em preto chapado |
| Sem contorno (Line*), textura (map), gradiente ou transparência não declarada (Regra 1) | **PASS** | 0 violações | 0 violações (exceções permitidas: texto-vetorial, tela-pixel) |
| Determinismo e independência de ordem (Regra 15) | **PASS** | buffers idênticos em 2 execuções e independentes da ordem | 0 divergências; sem MathUtils.seededRandom global nem Math.random() |

## Histograma de ângulos entre facetas

| Faixa | Arestas |
|---|---|
| 0°–3° | 0 |
| 3°–12° | 0 |
| 12°–20° | 0 |
| 20°–30° | 0 |
| 30°–45° | 60 |
| 45°–60° | 36 |
| 60°–90° | 0 |
| 90°–180° | 0 |

## Silhuetas geradas

| Câmera | Tela | Quadro (px) | Ângulo | Preenchimento | Componentes | Caixa (px / % H) | Arquivo |
|---|---|---|---|---|---|---|---|
| quarto | desktop | 264×240 | frente | 13.9% | 1 | 110×85 px (45.8×35.4%) | `silhueta-quarto-desktop-frente.png` |
| quarto | desktop | 264×240 | tres-quartos | 14.5% | 1 | 116×107 px (48.3×44.6%) | `silhueta-quarto-desktop-tres-quartos.png` |
| quarto | desktop | 264×240 | lateral | 10.0% | 1 | 72×98 px (30.0×40.8%) | `silhueta-quarto-desktop-lateral.png` |
| quarto | celular | 132×120 | frente | 14.0% | 1 | 56×43 px (46.7×35.8%) | `silhueta-quarto-celular-frente.png` |
| quarto | celular | 132×120 | tres-quartos | 14.6% | 1 | 58×53 px (48.3×44.2%) | `silhueta-quarto-celular-tres-quartos.png` |
| quarto | celular | 132×120 | lateral | 10.1% | 1 | 36×49 px (30.0×40.8%) | `silhueta-quarto-celular-lateral.png` |
| aproximacao | desktop | 825×750 | frente | 13.9% | 1 | 345×267 px (46.0×35.6%) | `silhueta-aproximacao-desktop-frente.png` |
| aproximacao | desktop | 825×750 | tres-quartos | 14.5% | 1 | 361×334 px (48.1×44.5%) | `silhueta-aproximacao-desktop-tres-quartos.png` |
| aproximacao | desktop | 825×750 | lateral | 10.1% | 1 | 225×307 px (30.0×40.9%) | `silhueta-aproximacao-desktop-lateral.png` |
| aproximacao | celular | 341×310 | frente | 14.0% | 1 | 143×111 px (46.1×35.8%) | `silhueta-aproximacao-celular-frente.png` |
| aproximacao | celular | 341×310 | tres-quartos | 14.5% | 1 | 150×138 px (48.4×44.5%) | `silhueta-aproximacao-celular-tres-quartos.png` |
| aproximacao | celular | 341×310 | lateral | 10.1% | 1 | 93×127 px (30.0×41.0%) | `silhueta-aproximacao-celular-lateral.png` |
