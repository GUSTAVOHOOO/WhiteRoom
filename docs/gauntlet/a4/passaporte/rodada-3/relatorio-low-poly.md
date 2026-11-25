# Gate low-poly (v0) — Passaporte de origem

- **Veredito:** `FAIL`
- **Módulo:** `node_modules/.cache/a4-passaporte-gate/passaporte-bundle.mjs`
- **Peça:** `tracefarm/passaporte` · tipo `objeto-simbolo` · categoria `fabricado` · fechada: `true`
- **Frase mínima:** passaporte = capa verde-mata dobrada em lombada vincada + miolo aparente + assinatura vetorial
- **Decisão manual:** Capa em canto reto como na capa real (quatro cantos iguais com o mesmo chanfro fino de 0,50% H), folha interna #FFE100 dobrada a 7,8° lida como fita limpa pela abertura de 13° e pela aresta superior em degraus claros sobre o miolo creme recuado e a contracapa reta lógica; capa frontal no grupo dobradica-capa (13°) pronta para a Passagem; assinatura vetorial em relevo chapado redesenhada em zoom 8x sobre a capa original com texto claro #FFF4D2, curvas lisas e selo botânico contínuo.
- **Contagem:** 8 PASS · 4 FAIL · 2 AVISO · 1 HUMANO

| Regra | Status | Medido | Limite |
|---|---|---|---|
| Contrato e Regra 18 (ficha da peça) | **PASS** | objeto-simbolo (fabricado) | id, tipo válido, categoria, fraseMinima, decisaoManual, paleta, criarPeca |
| Orçamento de triângulos, chamadas de desenho e degenerados (6.2) | **FAIL** | 6780 tris, 2 draw call(s), 0 degenerado(s) | 150–1200 tris (objeto-simbolo); ≤ 25 draw calls; 0 degenerados |
| Soldagem, fendas (bordas), não-manifold e orientação de faces | **PASS** | 0 borda(s), 0 não-manifold, 0 winding inconsistente, 0 casca(s) invertida(s), 1970 facetas | 0 bordas (fechada); 0 não-manifold; 0 winding inconsistente; 0 cascas com volume negativo |
| Sombreamento facetado em natureza (Regra 3) | **PASS** | não aplicável a fabricado (Regra 3: fabricado é liso com 1 chanfro) | fabricado não exige flatShading |
| Ângulos entre facetas vizinhas (Regra 4) | **FAIL** | 5.5% em 3°–12°; mediana 90.0° (5278 arestas) | ≤ 5% em 3°–12° (mediana só para natureza) |
| Distribuição G/M/P (60/30/10) e razão maior/menor (Regra 5) | **AVISO** | G/M/P 99.0/0.1/0.9%; razão 123033.10x (1970 facetas) | 60/30/10% em AVISO até A5; razão ≥ 2.5x (FAIL em natureza com ≥ 24 facetas) |
| Contagem de cores-base, famílias e degraus (Regra 7) | **PASS** | 20 cores-base, 6 famílias | 5–7 famílias × 3 degraus; ≤ 24 cores-base |
| ΔL e Δmatiz entre degraus (Regra 8) | **PASS** | 12 pares dentro da faixa | ΔL 0.06–0.12; Δmatiz 6–20° (AVISO se croma < 0.01) |
| Luminosidade OKLCH dos materiais (Regra 11) | **PASS** | L em [0.320, 0.967] (0 violação/ões) | 0.28 ≤ L ≤ 0.94 (salvo exceção declarada: fresta, tela, nucleo-luz) |
| Variação por face em grupos de 2–4 faces (Regra 9) | **FAIL** | ΔL≤0.1072, ΔH≤8.92°, 96 ilhas (unitárias: 0.0%, mediana=14) | ΔL ±0.02–0.035; ΔH ±4–8°; grupos 2–4 faces (unitárias ≤ 35%) |
| ΔE OKLab entre faces vizinhas — modelo Anexo A (Regra 10) | **AVISO** | claro: 87.4% ≥ 0,02 (mediana 0.1152); sombra: 80.4% ≥ 0,015 (mediana 0.0691) | ≥ 0.02 (claro) e ≥ 0.015 (sombra) em ≥ 90% das arestas |
| Silhueta (preenchimento, componentes) e detalhe mínimo ≥ 0,5% H (Regra 6) | **FAIL** | frente Quarto: 7.4% preenchida, 1 comp.; menor detalhe sub-malha=21.94% H, faceta=0.07% H | preenchimento ≥ 0.5%; nenhum detalhe < 0.5% H |
| Reconhecimento da silhueta em preto em 3 ângulos (Regras 2 e 19) | **HUMANO** | 12 vistas geradas (Quarto e Aproximação, desktop e celular) | 4 de 5 pessoas descrevem o assunto em preto chapado |
| Sem contorno (Line*), textura (map), gradiente ou transparência não declarada (Regra 1) | **PASS** | 0 violações | 0 violações (exceções permitidas: texto-vetorial, tela-pixel) |
| Determinismo e independência de ordem (Regra 15) | **PASS** | buffers idênticos em 2 execuções e independentes da ordem | 0 divergências; sem MathUtils.seededRandom global nem Math.random() |

## Histograma de ângulos entre facetas

| Faixa | Arestas |
|---|---|
| 0°–3° | 0 |
| 3°–12° | 290 |
| 12°–20° | 269 |
| 20°–30° | 359 |
| 30°–45° | 231 |
| 45°–60° | 123 |
| 60°–90° | 1755 |
| 90°–180° | 2251 |

## Silhuetas geradas

| Câmera | Tela | Quadro (px) | Ângulo | Preenchimento | Componentes | Caixa (px / % H) | Arquivo |
|---|---|---|---|---|---|---|---|
| quarto | desktop | 264×240 | frente | 7.4% | 1 | 60×84 px (25.0×35.0%) | `silhueta-quarto-desktop-frente.png` |
| quarto | desktop | 264×240 | tres-quartos | 6.0% | 1 | 49×96 px (20.4×40.0%) | `silhueta-quarto-desktop-tres-quartos.png` |
| quarto | desktop | 264×240 | lateral | 3.2% | 1 | 25×96 px (10.4×40.0%) | `silhueta-quarto-desktop-lateral.png` |
| quarto | celular | 132×120 | frente | 7.4% | 1 | 30×42 px (25.0×35.0%) | `silhueta-quarto-celular-frente.png` |
| quarto | celular | 132×120 | tres-quartos | 6.0% | 1 | 24×47 px (20.0×39.2%) | `silhueta-quarto-celular-tres-quartos.png` |
| quarto | celular | 132×120 | lateral | 3.3% | 1 | 12×48 px (10.0×40.0%) | `silhueta-quarto-celular-lateral.png` |
| aproximacao | desktop | 825×750 | frente | 7.4% | 1 | 188×262 px (25.1×34.9%) | `silhueta-aproximacao-desktop-frente.png` |
| aproximacao | desktop | 825×750 | tres-quartos | 6.0% | 1 | 152×299 px (20.3×39.9%) | `silhueta-aproximacao-desktop-tres-quartos.png` |
| aproximacao | desktop | 825×750 | lateral | 3.2% | 1 | 76×298 px (10.1×39.7%) | `silhueta-aproximacao-desktop-lateral.png` |
| aproximacao | celular | 341×310 | frente | 7.4% | 1 | 77×108 px (24.8×34.8%) | `silhueta-aproximacao-celular-frente.png` |
| aproximacao | celular | 341×310 | tres-quartos | 6.0% | 1 | 63×123 px (20.3×39.7%) | `silhueta-aproximacao-celular-tres-quartos.png` |
| aproximacao | celular | 341×310 | lateral | 3.3% | 1 | 32×123 px (10.3×39.7%) | `silhueta-aproximacao-celular-lateral.png` |
