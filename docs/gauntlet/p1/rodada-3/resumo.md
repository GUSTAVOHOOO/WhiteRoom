# P1 Rodada 3 — Resumo do Gate (Sala Ampla + Sol Real)

Gerado em: 2026-11-24T21:19:14.390Z

## Tabela PASS / FAIL

| Gate | Status |
|---|---|
| astro check e astro build sem erros | **PASS** |
| Troca ortográfica → perspectiva em t=0 (≤ 0,5 px físico + 0% pixelmatch) | **PASS** |
| Continuidade do contorno 0..0,6 s @ 60 Hz (degrau ≤ 12%) | **PASS** |
| Luminância contínua por plano 0..1,5 s @ 60 Hz (degrau ≤ 6 sRGB) | **PASS** |
| Telemetria + cantos 60 Hz + proporção porta/janela (erro ≤ 1%) + folga sólidos | **PASS** |
| Sala ampla padrão (≥ 9×9 m, FOV ≤ 68°/80°, vitrines 4/4 paisagem e ≥ 2 retrato) | **PASS** |
| Luz do sol real (≥ 35% piso sol em 2 formatos, 4 manchas nomeadas, contraste e paredes distintas) | **PASS** |
| Penumbra PCSS abre com a distância (longe > 1,4× perto; borda=dura nítida) | **PASS** |
| Pular em ≤ 300 ms com quadro final idêntico (desktop + celular) | **PASS** |
| prefers-reduced-motion sem movimento de câmera e quadro final idêntico | **PASS** |
| Console sem erro nem aviso de WebGL | **PASS** |

## Troca ortográfica → perspectiva (t = 0)

| Viewport | FOV inicial | Desvio máx. (px físico) | Pixelmatch (%) | Status |
|---|---:|---:|---:|---|
| 1440×900 dpr 1 | 0.250° | 0.109 px | 0% | PASS |
| 1920×1080 dpr 2 | 0.104° | 0.109 px | 0% | PASS |
| 390×844 dpr 3 | 0.301° | 0.109 px | 0% | PASS |

## Continuidade 60 Hz (contorno e luminância por plano)

- Contorno (0..0,60 s): degrau máx. **8.46%** (t=0.0833 s, limite ≤ 12%) → **PASS**
- Luminância por plano (0..1,50 s, limite ≤ 6 sRGB/quadro):
  - Parede esquerda: máx. **4.48** sRGB (t=0.4167 s)
  - Parede direita: máx. **3.07** sRGB (t=0.0333 s)
  - Piso: máx. **5.31** sRGB (t=0.4333 s)

## Telemetria da trajetória e crescimento da sala (201 amostras + cantos 60 Hz)

| Viewport | Pitch | FOV | Folga mín. | Cantos 60 Hz (salto máx.) | Erro prop. porta/janela |
|---|---|---|---|---:|---|
| 1440x900 | 33.371° → 6° | 0.2498° → 65° | 0.0945 u (t=1.133s) | 33.16 px | 0% / 0% |
| 1920x1080 | 33.371° → 6° | 0.2081° → 65° | 0.0945 u (t=1.133s) | 39.79 px | 0% / 0% |
| 390x844 | 33.371° → 6° | 0.3015° → 78° | 0.0812 u (t=1.133s) | 24.12 px | 0% / 0% |

## Comparação dos 4 modos de sala (t = 1,5 s)

| Sala | Piso útil (m) | Pé-direito (m) | Porta / Janela (1440) | Topo aberto | Vitrines (1440 · 390) | Sol piso (1440 · 390) |
|---|---:|---:|---|---|---|---:|
| Cubo (4,2×4,2 m · R2) | 4.17×4.17 m | 5.71 m | 93% / 35% | não | 4/4 · 1/6 | 35.1% · 15.4% |
| Menor (9,3×9,3 m · H 12,8 m) | 9.34×9.34 m | 12.8 m | 75% / 4% | não | 4/4 · 4/6 | 37.8% · 13.9% |
| Planta (9,7×9,7 m · H 5,7 m) | 9.66×9.66 m | 5.71 m | 100% / 100% | sim | 4/4 · 4/6 | 58.7% · 72.6% |
| Mista (padrão · 10,3×10,3 m · H 7,4 m) | 10.27×10.27 m | 7.44 m | 100% / 100% | sim | 4/4 · 4/6 | 50.6% · 59.2% |

## Luz do sol real, manchas nomeadas, contraste e penumbra (padrão)

| Viewport | Sol direto piso | Manchas nomeadas (W1/W2/FuroR/SobR) | Contraste piso (p90−p10) | Paredes Esq vs Dir (sRGB) |
|---|---:|---|---:|---|
| 1440x900 | **50.6%** | **4/4** (358/698/459/443) | 49.42 sRGB (195.51→244.93) | 222.5 vs 230.36 (Δ=7.86) |
| 1920x1080 | **51.0%** | **4/4** (358/698/459/561) | 49.42 sRGB (195.51→244.93) | 220.74 vs 228.92 (Δ=8.18) |
| 390x844 | **59.2%** | **3/4** (76/698/85/0) | 45.63 sRGB (200.3→245.93) | 226.81 vs 236.6 (Δ=9.79) |

- Penumbra (câmera de topo 1024²):
  - Padrão (PCSS): perto = **4.5 px** → longe = **18 px** (**4×**)
  - `?borda=dura`: perto = **1.5 px** → longe = **1.5 px**

### Comparação das 4 versões de luz

| Versão | Sol piso 1440×900 | Sol piso 390×844 | Manchas nomeadas (1440) |
|---|---:|---:|---|
| Padrão (mista · macia · fino) | 50.6% | 59.2% | 4/4 (W1:358, W2:698, FuroR:459, SobR:443) |
| borda=dura (mesma luz, borda dura) | 50.6% | 59.2% | 4/4 (W1:358, W2:698, FuroR:459, SobR:443) |
| projetor=espesso (parede 0,135) | 36.2% | 52.3% | 4/4 (W1:345, W2:534, FuroR:138, SobR:140) |
| sala=cubo (luz nova no cubo R2) | 35.1% | 15.4% | 4/4 (W1:108, W2:646, FuroR:211, SobR:715) |

## Custo por quadro (GPU + CPU)

- 1440×900 dpr1 (normal): PCSS **1.3 ms** mediana (p95 2 ms) vs borda=dura **1.2 ms**
- 390×844 dpr3 (CPU 4× mais lenta): PCSS **8.4 ms** mediana (p95 12.8 ms) vs borda=dura **8 ms**

## Pular e movimento reduzido

- Pular desktop (Esc): 246.6 ms (diff 0%) → **PASS**
- Pular celular (toque): 248.2 ms (diff 0%) → **PASS**
- Movimento reduzido: detectado=true, moveu=false, diff=0% → **PASS**

## Artefatos visuais

- Folha de contato 1440×900: `docs/gauntlet/p1/rodada-3/folha-contato-1440x900.png`
- Folha de contato 390×844: `docs/gauntlet/p1/rodada-3/folha-contato-390x844.png`
- Prancha salas (cubo/menor/planta/mista × vitrines): `docs/gauntlet/p1/rodada-3/comparacao-sala.png`
- Prancha luz (padrão/dura/espesso/cubo): `docs/gauntlet/p1/rodada-3/comparacao-luz.png`
- Câmera de topo: `docs/gauntlet/p1/rodada-3/topo-luz-padrao.png`, `docs/gauntlet/p1/rodada-3/topo-luz-borda-dura.png`, `docs/gauntlet/p1/rodada-3/topo-luz-espesso.png`
- Console: 0 erro(s), 0 pageerror(s), 0 aviso(s) WebGL
