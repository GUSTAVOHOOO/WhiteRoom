# P1 Rodada 2 — Resumo do Gate

Gerado em: 2026-11-24T20:29:24.374Z

## Tabela PASS / FAIL

| Gate | Status |
|---|---|
| astro check e astro build sem erros | **PASS** |
| Troca ortográfica → perspectiva (≤ 0,5 px físico + pixelmatch) | **PASS** |
| Continuidade do contorno 0..0,6 s @ 60 Hz (degrau máx. ≤ 12%) | **PASS** |
| Telemetria (≥ 180 amostras: yaw/roll/pitch/fov/folga/continuidade/HLR) | **PASS** |
| Legibilidade Variante C (padrão): ≥85% piso/quadro em 3 formatos, sem toque | **PASS** |
| Pular em ≤ 300 ms com quadro final idêntico (desktop + celular) | **PASS** |
| prefers-reduced-motion sem movimento de câmera e quadro final idêntico | **PASS** |
| Console sem erro nem aviso de WebGL | **PASS** |

## Troca ortográfica → perspectiva (t = 0)

| Viewport | FOV inicial | Desvio máx. (px físico) | Pixelmatch (%) | Status |
|---|---:|---:|---:|---|
| 1440×900 dpr 1 | 0.250° | 0.109 px | 0% | PASS |
| 1920×1080 dpr 2 | 0.104° | 0.109 px | 0% | PASS |
| 390×844 dpr 3 | 0.301° | 0.109 px | 0% | PASS |

## Continuidade do contorno (0 a 0,60 s @ 60 Hz, 37 amostras)

- Pixels de contorno: t=0,00 s → `25208` px | t=0,12 s → `22723` px | t=0,25 s → `22506` px | t=0,60 s → `20613` px
- Maior degrau entre quadros consecutivos de 1/60 s: **8.34%** (em t=0.0833 s; limite ≤ 12%) → **PASS**

## Telemetria da trajetória (201 amostras)

| Viewport | Yaw Δ | Roll Δ | Pitch | FOV | FOV @ HLR=0 | Folga mín. sólidos | Vel. máx. | Acel. máx. |
|---|---:|---:|---|---|---:|---:|---:|---:|
| 1440x900 | 0° | 0° | 33.371° → 7° (monót.) | 0.2498° → 68° (monót.) | 0.3015° | 0.06 u (t=1.5s) | 2230.7 px/s | 17611.1 px/s² |
| 1920x1080 | 0° | 0° | 33.371° → 7° (monót.) | 0.2081° → 68° (monót.) | 0.2599° | 0.06 u (t=1.5s) | 2676.8 px/s | 21133.4 px/s² |
| 390x844 | 0° | 0° | 33.371° → 7° (monót.) | 0.3015° → 80° (monót.) | 0.3659° | 0.0483 u (t=1.133s) | 1701.4 px/s | 12442.4 px/s² |

## Legibilidade das sombras no piso (t = 1,5 s — 3 variantes)

### Variante C — Sombra coreografada oblíqua (PADRÃO JULGADO)

| Viewport | Letra | Fração no piso | Fração no quadro | Altura (px) | Vãos abertos | Sobrep. W∩R | Piso tela | Porta / Janela | Status |
|---|---|---:|---:|---:|---|---:|---:|---|---|
| 1440x900 | W | 100.0% | 100.0% | 286.2 px | sim | 0 | 37.6% | 93% / 35% | PASS |
| 1440x900 | R | 100.0% | 100.0% | 276.6 px | sim | 0 | 37.6% | 93% / 35% | PASS |
| 1920x1080 | W | 100.0% | 100.0% | 343.5 px | sim | 0 | 37.6% | 93% / 35% | PASS |
| 1920x1080 | R | 100.0% | 100.0% | 331.9 px | sim | 0 | 37.6% | 93% / 35% | PASS |
| 390x844 | W | 100.0% | 100.0% | 215.8 px | sim | 0 | 40.1% | 43% / 41% | PASS |
| 390x844 | R | 100.0% | 100.0% | 208.5 px | sim | 0 | 40.1% | 43% / 41% | PASS |

### Variante A — 1 sol real físico (comparativo)

| Viewport | Letra | Fração no piso | Fração no quadro | Altura (px) | Vãos abertos | Sobrep. W∩R | Piso tela | Porta / Janela | Status |
|---|---|---:|---:|---:|---|---:|---:|---|---|
| 1440x900 | W | 54.4% | 60.7% | 284.4 px | NÃO | 648 | 37.6% | 93% / 35% | FAIL |
| 1440x900 | R | 49.1% | 70.5% | 303.3 px | NÃO | 648 | 37.6% | 93% / 35% | FAIL |
| 1920x1080 | W | 54.4% | 61.3% | 341.3 px | NÃO | 648 | 37.6% | 93% / 35% | FAIL |
| 1920x1080 | R | 49.1% | 71.2% | 363.9 px | NÃO | 648 | 37.6% | 93% / 35% | FAIL |
| 390x844 | W | 54.4% | 42.1% | 290.5 px | NÃO | 648 | 40.1% | 43% / 41% | FAIL |
| 390x844 | R | 49.1% | 41.7% | 304.7 px | NÃO | 648 | 40.1% | 43% / 41% | FAIL |

### Variante B — Sombra desenhada alinhada à tela (comparativo)

| Viewport | Letra | Fração no piso | Fração no quadro | Altura (px) | Vãos abertos | Sobrep. W∩R | Piso tela | Porta / Janela | Status |
|---|---|---:|---:|---:|---|---:|---:|---|---|
| 1440x900 | W | 100.0% | 100.0% | 168 px | sim | 0 | 37.6% | 93% / 35% | PASS |
| 1440x900 | R | 100.0% | 100.0% | 168 px | sim | 0 | 37.6% | 93% / 35% | PASS |
| 1920x1080 | W | 100.0% | 100.0% | 201.6 px | sim | 0 | 37.6% | 93% / 35% | PASS |
| 1920x1080 | R | 100.0% | 100.0% | 201.6 px | sim | 0 | 37.6% | 93% / 35% | PASS |
| 390x844 | W | 100.0% | 97.4% | 126.6 px | sim | 0 | 40.1% | 43% / 41% | PASS |
| 390x844 | R | 100.0% | 98.6% | 126.6 px | sim | 0 | 40.1% | 43% / 41% | PASS |

## Pular e movimento reduzido

- Pular desktop (Esc): 243.4 ms (wall 247 ms), diff vs final = 0% → **PASS**
- Pular celular (toque): 247.5 ms (wall 267 ms), diff vs final = 0% → **PASS**
- Movimento reduzido: detectado=true, câmera moveu=false, diff vs final = 0% → **PASS**

## Artefatos visuais

- Folha de contato 1440×900 (Variante C): `docs/gauntlet/p1/rodada-2/folha-contato-1440x900.png`
- Folha de contato 390×844 (Variante C): `docs/gauntlet/p1/rodada-2/folha-contato-390x844.png`
- Capturas finais C: `docs/gauntlet/p1/rodada-2/capturas/1440x900-t-1.50s.png`, `docs/gauntlet/p1/rodada-2/capturas/1920x1080-t-1.50s.png`, `docs/gauntlet/p1/rodada-2/capturas/390x844-t-1.50s.png`
- Câmera de cima: `docs/gauntlet/p1/rodada-2/topo-sombras-variante-c.png` (C), `docs/gauntlet/p1/rodada-2/topo-sombras-sol-real.png` (A), `docs/gauntlet/p1/rodada-2/topo-sombras-variante-b.png` (B)
- Comparação dos 3 enquadramentos: `docs/gauntlet/p1/rodada-2/comparacao-enquadramentos.png`
- Console: 0 erro(s), 0 pageerror(s), 0 aviso(s) WebGL
